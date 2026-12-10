// /gallery/payment-ledger/: the live stage, the comparison and the source tabs.
// The world lives in ledger-worker.js as bytes returned by compute.wasm. This script only chooses
// inputs (which transfer, which fault, which split) and draws what the module returns.
(() => {
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));


  // ---- Comparison ---------------------------------------------------------------------------
  const boxes = $$('#boxes .box');
  const parts = $$('#pcParts li');
  function pick(box) {
    for (const b of boxes) b.setAttribute('aria-pressed', String(b === box));
    for (const p of parts) p.classList.toggle('on', p.dataset.part === box.dataset.part);
    const badge = {sim: '<span class="bdg sim">simulated</span>', kernel: '<span class="bdg kernel">Fleet kernel</span>'}[box.dataset.kind]
      || '<span class="bdg native">native</span>';
    $('#whyK').innerHTML = `${box.querySelector('.bx-name').textContent} → ${badge}`;
    $('#whyV').innerHTML = box.parentElement.querySelector('template').innerHTML;
  }
  for (const box of boxes) {
    box.addEventListener('click', () => pick(box));
    box.addEventListener('mouseenter', () => { if (matchMedia('(hover: hover)').matches) pick(box); });
  }

  // ---- Cockpit ------------------------------------------------------------------------------
  const cockpit = $('#cockpit');
  if (!cockpit) return;
  const HOSTS = ['host-a', 'host-b', 'host-c'];
  const CLIENT = 3;
  const ACCOUNTS = ['cash', 'clearing', 'reserve'];
  const TICK_MS = 1100;
  const SPLIT_TICK_MS = 700; // Play advances an open split one tick at a time, without other traffic
  const ORDER = 41n;
  const TOTAL = 90000n;
  const PARTS = [0, 2, 5]; // the split's payer, merchant and platform: M0, M2, M5
  const AUTO_CAP = 150n;   // auto traffic re-initialises the world past this many postings
  const MANUAL_CAP = 400n; // so does any action: every read decodes the whole state
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const nf = new Intl.NumberFormat('en-US');
  const fmt = n => nf.format(n);

  const el = {
    status: $('#ckStatus span'), inv: $('#inv'), invSum: $('#invSum'), invBool: $('#invBool'),
    tick: $('#cTick'), posted: $('#cPosted'), rate: $('#cRate'), hosts: $('#cHosts'), packets: $('#cPackets'),
    bytes: $('#cBytes'), cost: $('#cCost'), log: $('#log'), topo: $('#topo'), fx: $('#fx'), client: $('#client'),
    clientLast: $('#clientLast'), hostGrid: $('#hosts'), remote: $('#remote'), remoteCells: $('#remoteCells'),
    remoteN: $('#remoteN'), narr: $('#narr'), target: $('#target'), imports: $('#wImports'), size: $('#wSize'),
    exports: $('#wExports'), spend: $('#invSpend'), flight: $('#invFlight'), js: $('#invJs'),
    split: $('#split'), spDec: $('#spDec'), spHost: $('#spHost'), spEp: $('#spEp'), spHeld: $('#spHeld'),
    spFlight: $('#spFlight'), spDl: $('#spDl'), spLegs: $('#spLegs'),
    auto: $('#bAuto'), burst: $('#bBurst'), step: $('#bStep'), transfer: $('#bTransfer'), drop: $('#bDrop'),
    move: $('#bMove'), stale: $('#bStale'), kill: $('#bKill'), spill: $('#bSpill'), reset: $('#bReset'),
    sSplit: $('#bSplit'), sKill: $('#bSplitKill'), sOver: $('#bSplitOver'), sExpire: $('#bSplitExpire'),
    conflict: $('#bConflict'), drill: $('#bDrill'), replay: $('#bReplay'), proof: $('#ckProof'),
  };

  // Host cards and merchant rows are built once; rows move between cards when a shard moves.
  const hostEls = HOSTS.map((name, h) => {
    const card = document.createElement('article');
    card.className = 'host';
    card.dataset.online = 'true';
    card.innerHTML = `<div class="h-head"><span>${name}</span><span class="h-idx">${h}</span><span class="h-co" hidden>checkout <span></span></span><span class="h-state">online</span></div>
      <ul class="shards"></ul>
      <div class="pyr"><div class="tier t-mem" title="In-memory batch: pending receipts and memory segments"><span class="tl">Memory</span><span class="cells"></span><span class="tn">0</span></div>
      <div class="tier t-nvme" title="Local NVMe segments"><span class="tl">NVMe</span><span class="cells"></span><span class="tn">0</span></div></div>`;
    el.hostGrid.appendChild(card);
    return {card, state: card.querySelector('.h-state'), co: card.querySelector('.h-co'), shards: card.querySelector('.shards'),
      mem: card.querySelector('.t-mem'), nvme: card.querySelector('.t-nvme')};
  });
  const rowEls = [];
  for (let m = 0; m < 6; m++) {
    const li = document.createElement('li');
    li.className = 'm';
    li.innerHTML = `<button type="button" aria-label="Target merchant M${m}"><span class="m-id">M${m}</span><span class="m-ep">e=1</span><span class="m-leg" hidden></span><span class="m-posted">0 posted</span>
      <span class="m-bar" aria-hidden="true"><i class="c0"></i><i class="c1"></i><i class="c2"></i></span>
      <span class="m-nums"><span class="c0">…</span><span class="c1">…</span><span class="c2">…</span></span></button>`;
    li.querySelector('button').addEventListener('click', () => setTarget(m));
    rowEls.push({li, ep: li.querySelector('.m-ep'), leg: li.querySelector('.m-leg'), posted: li.querySelector('.m-posted'),
      bars: $$('.m-bar i', li), nums: $$('.m-nums span', li), host: -1, epoch: -1n});
  }
  const segBtns = [];
  for (let m = 0; m < 6; m++) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = `M${m}`;
    b.setAttribute('aria-pressed', 'false');
    b.addEventListener('click', () => setTarget(m));
    el.target.appendChild(b);
    segBtns.push(b);
  }

  const ACCOUNT_OF_LEG = ['cash', 'clearing', 'reserve'];
  const legEls = PARTS.map((m, i) => {
    const li = document.createElement('li');
    li.className = 'sl';
    li.innerHTML = `<span class="sl-who"><b>M${m}</b> ${ACCOUNT_OF_LEG[i]}</span><span class="sl-amt"></span>`
      + `<span class="sl-st"></span><span class="sl-ack"></span>`;
    el.spLegs.appendChild(li);
    return {li, amt: li.querySelector('.sl-amt'), st: li.querySelector('.sl-st'), ack: li.querySelector('.sl-ack')};
  });

  let target = 0;
  function setTarget(m) {
    target = m;
    segBtns.forEach((b, i) => b.setAttribute('aria-pressed', String(i === m)));
    rowEls.forEach((r, i) => r.li.classList.toggle('sel', i === m));
    syncButtons();
  }

  // ---- The worker ---------------------------------------------------------------------------
  const worker = new Worker('/gallery/payment-ledger/ledger-worker.js', {type: 'module'});
  let ready = false, fatal = false, inFlight = false, nextId = 0;
  const waiting = new Map();
  const queue = [];
  let snap = null;
  const previous = new Map(); // merchant -> {host, epoch} it held before its last move
  let nextRequest = 10001n;
  const costs = [];
  let scripted = false;   // a split scenario is running its own sequence of ticks
  let checked = 0;        // mutations the page has checked with its own BigInt sum
  let lost = new Set();   // split legs whose phase reply was lost and not yet acknowledged
  let resent = new Set(); // legs acknowledged after a lost reply was resent
  let artifact = '';      // the served compute.wasm's SHA-256, as the worker read it
  let tape = [];          // every op the module ran since the last init_world: the replay link
  let tapeBroken = false; // a refused op may have run partway, so the tape no longer reproduces the cut
  let lastReq = null;     // the last request this page sent by hand, for the same-ID conflict

  worker.onmessage = ({data}) => {
    if (data.kind === 'ready') {
      ready = true;
      cockpit.dataset.ready = 'true';
      artifact = data.sha256;
      el.size.textContent = `${fmt(data.size)} B`;
      el.imports.textContent = `${data.imports} imports`;
      el.exports.textContent = `${data.entries} SDK entries`;
      el.status.textContent = `SHA-256 verified · loaded in ${Math.round(data.loadMs)} ms`;
      const link = readReplay();
      if (link && link.ok) {
        nextRequest = link.next;
        setTarget(link.target);
        setAuto(false);
        act('replay', link.tape, r => {
          say(`<b>Replayed ${fmt(link.tape.length)} operations from the link.</b> The world was rebuilt from <code>init_world(0)</code> by the same calls into compute.wasm <code>${artifact.slice(0, 12)}</code>, so this is the cut the sender saw. Play is paused · ${inv(r)}.`);
        });
        return;
      }
      act('reset', [['init_world', 0]]).then(() => {
        if (link) say(link.why, true);
        else say('<b>Live.</b> The client submits transfers to each merchant\'s owner host. Every tick flushes each pending batch into a memory segment. Every number on this stage comes back from <code>compute.wasm</code>. Try <b>Drop the reply &amp; retry</b> below.');
        startAuto();
      });
      return;
    }
    if (data.kind === 'fatal') {
      fatal = true;
      cockpit.dataset.ready = 'fatal';
      el.status.textContent = 'compute.wasm failed to load';
      unavailable();
      say(`<b>The module did not load.</b> ${escapeHtml(data.message)} No number on this stage is shown until it does.`, true);
      syncButtons();
      return;
    }
    const pending = waiting.get(data.id);
    waiting.delete(data.id);
    if (data.kind === 'error') pending.reject(new Error(data.message));
    else pending.resolve(data);
  };
  worker.onerror = e => {
    fatal = true;
    cockpit.dataset.ready = 'fatal';
    el.status.textContent = 'worker failed';
    unavailable();
    say(`<b>The compute worker stopped.</b> ${escapeHtml(e.message || 'unknown error')} No number on this stage is shown until it loads again.`, true);
    syncButtons();
  };

  function send(ops) {
    return new Promise((resolve, reject) => {
      const id = ++nextId;
      waiting.set(id, {resolve, reject});
      worker.postMessage({kind: 'run', id, ops});
    });
  }

  // Actions run one at a time, in order.
  function act(kind, ops, narrate) {
    return new Promise(resolve => {
      queue.push({kind, ops, narrate, resolve});
      pump();
    });
  }
  async function pump() {
    if (inFlight || !queue.length || !ready) return;
    inFlight = true;
    cockpit.dataset.busy = 'true';
    syncButtons();
    const job = queue.shift();
    const before = snap;
    try {
      const posted = before ? totalPosted(before) : 0n;
      let ops = job.ops;
      const fresh = ops.length && ops[0][0] === 'init_world';
      const recycle = !fresh && posted >= MANUAL_CAP && !splitOpen(before);
      if (recycle) ops = [['init_world', 0], ...ops];
      let result;
      try {
        result = await send(ops);
      } catch (error) {
        tapeBroken = true;
        throw error;
      }
      if (ops[0][0] === 'init_world') { tape = ops.slice(); tapeBroken = false; }
      else tape.push(...ops);
      if (recycle) {
        apply(result, null, {});
        say(`<b>Fresh world.</b> The world passed ${MANUAL_CAP} postings, so it was re-initialised before your action ran: every read decodes the whole state. ${inv(result)}.`);
      } else {
        apply(result, before, job);
      }
      job.resolve(result);
    } catch (error) {
      say(`<b>The module refused the action.</b> ${escapeHtml(error.message)}`, true);
      job.resolve(null);
    } finally {
      inFlight = false;
      if (!queue.length && !scripted) cockpit.dataset.busy = 'false';
      syncButtons();
      if (queue.length) pump();
    }
  }

  // ---- Applying a result --------------------------------------------------------------------
  const rateWindow = [];
  function totalPosted(s) { return s.merchants.reduce((a, m) => a + m.posted, 0n); }
  function onlineHosts(s) { return [s.overview.host_a, s.overview.host_b, s.overview.host_c]; }

  function apply(result, before, job) {
    for (let m = 0; m < result.merchants.length; m++) {
      const now = result.merchants[m];
      const was = before && before.merchants[m];
      if (was && (was.host !== now.host || was.epoch !== now.epoch)) previous.set(m, {host: was.host, epoch: was.epoch});
    }
    const fresh = result.steps.some(s => s.name === 'init_world');
    if (fresh) { previous.clear(); lost = new Set(); resent = new Set(); lastReq = null; }
    trackLost(result, fresh ? null : before);
    snap = result;
    checked += result.checks;
    render(result, before);
    renderSplit(result, fresh ? null : before);
    animate(result.steps);
    animateSplit(result, fresh ? null : before);
    log(result.steps, result);
    logSplit(splitNews(result, fresh ? null : before, true), result);
    const cost = result.wasm;
    costs.push(cost.ms / Math.max(1, cost.calls));
    if (costs.length > 40) costs.shift();
    const median = [...costs].sort((a, b) => a - b)[Math.floor(costs.length / 2)];
    el.cost.innerHTML = `Last action: <b>${cost.calls}</b> Wasm calls in <b>${cost.ms.toFixed(1)} ms</b> · median <b>${median.toFixed(2)} ms</b>/call`;
    if (job.narrate) job.narrate(result, before);
  }

  function render(s, before) {
    const o = s.overview;
    const online = onlineHosts(s);
    const c = s.check;
    const ok = s.conservation && c.ok && !s.failed;
    el.invSum.textContent = fmt(c.total);
    setNum(el.spend, fmt(c.spendable));
    setNum(el.flight, fmt(c.inFlight));
    el.inv.dataset.spendable = String(c.spendable);
    el.inv.dataset.flight = String(c.inFlight);
    el.invBool.textContent = String(s.conservation);
    el.inv.dataset.ok = String(ok);
    el.js.textContent = s.failed
      ? `BigInt check failed after ${s.failed.name}`
      : !c.agrees ? 'BigInt sum disagrees with money_totals'
      : checked ? `BigInt sum agrees with money_totals · ${fmt(checked)} check${checked === 1 ? '' : 's'}` : 'BigInt sum agrees with money_totals';
    el.js.dataset.ok = String(!s.failed && c.agrees);
    el.inv.classList.remove('tick'); void el.inv.offsetWidth; el.inv.classList.add('tick');
    const posted = totalPosted(s);
    const now = performance.now();
    if (before && totalPosted(before) > posted) rateWindow.length = 0;
    rateWindow.push([now, posted]);
    while (rateWindow.length && now - rateWindow[0][0] > 10000) rateWindow.shift();
    const [t0, p0] = rateWindow[0];
    const rate = now - t0 > 500 ? Number(posted - p0) / ((now - t0) / 1000) : 0;
    setNum(el.tick, fmt(o.tick));
    setNum(el.posted, fmt(posted));
    el.rate.textContent = rate.toFixed(1);
    setNum(el.hosts, `${online.filter(Boolean).length}/3`);
    el.packets.textContent = String(o.packets);
    el.bytes.textContent = `${fmt(s.bytes)} B`;

    const co = s.split ? s.split.status : null;
    online.forEach((up, h) => {
      const H = hostEls[h];
      const was = H.card.dataset.online;
      H.card.dataset.online = String(up);
      H.state.textContent = up ? 'online' : 'killed';
      H.co.hidden = !co || co.host !== h;
      if (co && co.host === h) H.co.lastChild.textContent = `e=${co.epoch}`;
      if (was === 'true' && !up) { H.card.classList.remove('hit'); void H.card.offsetWidth; H.card.classList.add('hit'); }
    });

    const tiers = HOSTS.map(() => ({pending: 0n, memory: 0n, nvme: 0n}));
    const remote = [];
    s.merchants.forEach((m, i) => {
      const r = rowEls[i];
      const H = hostEls[m.host];
      if (r.li.parentElement !== H.shards) {
        const first = r.li.isConnected ? r.li.getBoundingClientRect() : null;
        const siblings = Array.from(H.shards.children);
        const after = siblings.find(x => rowEls.findIndex(y => y.li === x) > i);
        H.shards.insertBefore(r.li, after || null);
        if (first && !reduced) {
          const last = r.li.getBoundingClientRect();
          r.li.animate([{transform: `translate(${first.left - last.left}px, ${first.top - last.top}px)`}, {transform: 'none'}],
            {duration: 650, easing: 'cubic-bezier(.16,1,.3,1)'});
        }
      }
      if (r.epoch !== -1n && r.epoch !== m.epoch) { r.ep.classList.remove('up'); void r.ep.offsetWidth; r.ep.classList.add('up'); }
      r.host = m.host;
      r.epoch = m.epoch;
      r.ep.textContent = `e=${m.epoch}`;
      r.posted.textContent = `${fmt(m.posted)} posted`;
      const bal = [m.cash, m.clearing, m.reserve];
      bal.forEach((v, k) => {
        r.bars[k].style.flexGrow = String(Number(v));
        r.nums[k].textContent = fmt(v);
      });
      r.li.querySelector('button').title = `M${i}: cash ${fmt(m.cash)} · clearing ${fmt(m.clearing)} · reserve ${fmt(m.reserve)} · pending ${m.pending} · memory ${m.memory} · nvme ${m.nvme} · remote ${m.remote}`;
      r.li.classList.toggle('sleep', !m.active);
      legTag(r, i, s);
      if (before && before.merchants[i].posted !== m.posted) { r.li.classList.remove('flash'); void r.li.offsetWidth; r.li.classList.add('flash'); }
      const t = tiers[m.host];
      t.pending += m.pending; t.memory += m.memory; t.nvme += m.nvme;
      if (m.remote > 0n) remote.push([i, m.remote]);
    });
    tiers.forEach((t, h) => {
      cells(hostEls[h].mem, Number(t.memory), Number(t.pending));
      cells(hostEls[h].nvme, Number(t.nvme), 0);
    });
    const remoteTotal = remote.reduce((a, [, n]) => a + n, 0n);
    el.remoteCells.innerHTML = remote.map(([i, n]) =>
      `<b>M${i}${'<i></i>'.repeat(Math.min(Number(n), 8))}${n > 8n ? `+${n - 8n}` : ''}</b>`).join('');
    el.remoteN.textContent = `${fmt(remoteTotal)} segment${remoteTotal === 1n ? '' : 's'}`;
    if (s.reply && s.reply.tag === 'Reply') {
      const q = s.reply.value.request;
      el.clientLast.textContent = `#${q.request_id} · ${ACCOUNTS[q.debit] || q.debit} → ${ACCOUNTS[q.credit] || q.credit} · ${fmt(q.amount)}`;
    }
  }

  // ---- The split ----------------------------------------------------------------------------
  const stateOf = leg => leg.participant_state.tag === 'Some' ? leg.participant_state.value.tag : null;
  const has1 = o => o.tag === 'Some';
  function splitOpen(s) { return !!(s && s.split && !s.split.status.complete); }
  function legIndex(shard) { return PARTS.indexOf(shard); }

  // A phase reply the module dropped shows as a ReplyLost packet from the merchant to the checkout.
  // It stays "lost" until the checkout's acknowledgement for that leg arrives after the resend.
  function trackLost(s, before) {
    if (!s.split) return;
    for (const step of s.steps) for (const p of step.fresh) {
      if (p.event.tag === 'ReplyLost' && p.target !== CLIENT && legIndex(p.shard) >= 0) lost.add(legIndex(p.shard));
    }
    for (const i of [...lost]) {
      const leg = s.split.legs[i];
      if (leg && has1(leg.acknowledged.terminal_receipt)) { lost.delete(i); resent.add(i); }
    }
  }

  function legTag(r, shard, s) {
    const i = legIndex(shard);
    const leg = s.split && i >= 0 ? s.split.legs[i] : null;
    const st = leg ? stateOf(leg) : null;
    if (!leg || !st) { r.leg.hidden = true; r.leg.removeAttribute('data-s'); return; }
    const amt = fmt(leg.terms.amount), debit = leg.terms.side.tag === 'Debit';
    let text;
    if (st === 'Prepared') text = debit ? `${amt} held` : `+${amt} room`;
    else if (st === 'Committed') text = debit ? `${amt} sent` : `+${amt} posted`;
    else if (st === 'Rejected') text = 'declined';
    else text = 'released';
    if (lost.has(i)) text += ' · ack lost';
    r.leg.hidden = false;
    r.leg.textContent = text;
    r.leg.dataset.s = lost.has(i) ? 'lost' : st;
  }

  function decisionText(status) {
    const d = status.decision;
    if (d.tag === 'Collecting') return 'Collecting reserves';
    if (d.tag === 'CommitDecided') return status.complete ? 'Commit decided · settled' : 'Commit decided';
    const why = d.value.tag === 'Deadline' ? 'deadline' : d.value.tag === 'Refused' ? 'refused' : 'cancelled';
    return status.complete ? `Abort decided · ${why} · voided` : `Abort decided · ${why}`;
  }

  function renderSplit(s, before) {
    if (!s.split) { el.split.hidden = true; el.split.removeAttribute('data-decision'); return; }
    const {status, legs} = s.split;
    el.split.hidden = false;
    el.split.dataset.decision = status.decision.tag;
    el.split.dataset.complete = String(status.complete);
    el.spDec.dataset.d = status.decision.tag + (status.complete ? ' done' : '');
    el.spDec.textContent = decisionText(status);
    el.spHost.textContent = HOSTS[status.host] || `#${status.host}`;
    el.spEp.textContent = `e=${status.epoch}`;
    if (before && before.split && before.split.status.epoch !== status.epoch) pulse(el.spEp, 'up');
    setNum(el.spHeld, fmt(s.check.held));
    setNum(el.spFlight, fmt(s.check.inFlight));
    el.spDl.textContent = `tick ${status.expires_at}`;
    legs.forEach((leg, i) => {
      const L = legEls[i];
      const st = stateOf(leg);
      const debit = leg.terms.side.tag === 'Debit';
      L.amt.textContent = `${debit ? 'debit' : 'credit'} ${fmt(leg.terms.amount)}`;
      L.st.textContent = st ? ({Prepared: debit ? 'Held' : 'Room booked', Committed: 'Posted', Rejected: 'Declined', Voided: 'Released', Expired: 'Expired'})[st] : 'Waiting';
      L.li.dataset.state = st || 'None';
      const acks = [];
      if (has1(leg.acknowledged.reserve_receipt)) acks.push('reserve');
      if (has1(leg.acknowledged.terminal_receipt)) acks.push(leg.acknowledged.terminal_receipt.value.phase.tag === 'Commit' ? 'commit' : 'void');
      L.li.dataset.lost = String(lost.has(i));
      L.li.dataset.resent = String(resent.has(i));
      if (lost.has(i)) L.ack.textContent = 'Commit reply lost · checkout resends';
      else if (resent.has(i)) L.ack.textContent = 'Resent commit answered from its receipt';
      else L.ack.textContent = acks.length ? `Acknowledged: ${acks.join(', ')}` : 'Not acknowledged yet';
    });
  }

  // What changed in the split between two snapshots, in words.
  function splitNews(s, before, stream) {
    if (!s.split) return [];
    const out = [];
    const was = before && before.split ? before.split : null;
    const d0 = was ? was.status.decision.tag : null, d1 = s.split.status.decision.tag;
    s.split.legs.forEach((leg, i) => {
      const old = was ? was.legs[i] : null;
      const m = `M${PARTS[i]}`, amt = fmt(leg.terms.amount), debit = leg.terms.side.tag === 'Debit';
      const a = old ? stateOf(old) : null, b = stateOf(leg);
      if (a !== b) {
        if (b === 'Prepared') out.push(debit ? `${m} moved ${amt} from cash into a hold` : `${m} booked room for ${amt} in ${ACCOUNT_OF_LEG[i]}`);
        else if (b === 'Committed') out.push(debit ? `${m} posted the ${amt} debit` : `${m} posted +${amt} to ${ACCOUNT_OF_LEG[i]}`);
        else if (b === 'Rejected') out.push(`${m} declined the ${amt} debit: insufficient funds`);
        else if (b === 'Voided') out.push(`${m} voided its leg`);
        else if (b === 'Expired') out.push(`${m} released its leg at the deadline`);
      }
      if (old && !has1(old.acknowledged.reserve_receipt) && has1(leg.acknowledged.reserve_receipt)) out.push(`the checkout acknowledged ${m}'s reserve`);
      if (old && !has1(old.acknowledged.terminal_receipt) && has1(leg.acknowledged.terminal_receipt)) {
        out.push(resent.has(i) ? `${m}'s resent commit came back with its original receipt` : `the checkout acknowledged ${m}'s ${leg.acknowledged.terminal_receipt.value.phase.tag === 'Commit' ? 'commit' : 'void'}`);
      }
    });
    if (d0 !== d1) {
      if (d1 === 'CommitDecided') out.push('every leg is prepared, so the checkout recorded <b>Commit decided</b>');
      if (d1 === 'AbortDecided') out.push(`the checkout recorded <b>Abort decided</b> (${s.split.status.decision.value.tag === 'Deadline' ? 'deadline passed' : 'refused'})`);
    }
    // The event stream already shows the ReplyLost packet itself.
    if (!stream) for (const step of s.steps) for (const p of step.fresh) {
      if (p.event.tag === 'ReplyLost' && p.target !== CLIENT) out.push(`M${p.shard}'s reply to the checkout was <b>lost</b>`);
    }
    return out;
  }
  function cells(tier, segments, pending) {
    const shown = Math.min(segments, 14);
    const dots = Math.min(pending, 4);
    tier.querySelector('.cells').innerHTML = '<i class="p"></i>'.repeat(dots) + '<i></i>'.repeat(shown);
    tier.querySelector('.tn').textContent = pending ? `${segments}+${pending}p` : String(segments);
  }

  function setNum(node, text) {
    if (node.textContent === text) return;
    node.textContent = text;
    node.classList.remove('bump'); void node.offsetWidth; node.classList.add('bump');
  }

  // ---- Event stream -------------------------------------------------------------------------
  const ROUTE = i => i === CLIENT ? 'client' : HOSTS[i] || `#${i}`;
  function eventName(e) {
    if (e.tag === 'BusinessRefusal') return `Declined`;
    if (e.tag === 'Spilled') return `Spilled`;
    return e.tag;
  }
  function eventDetail(p, reply) {
    const e = p.event;
    if (e.tag === 'Flushed') return `batch of ${e.value} → memory segment`;
    if (e.tag === 'Spilled') return `segment → ${e.value.tag === 'LocalNvme' ? 'local NVMe' : 'remote object'}`;
    if (e.tag === 'BusinessRefusal') return `${e.value.tag}${reply ? ` · req ${reply.request.request_id}` : ''}`;
    if (e.tag === 'Fenced') return 'stale host or epoch rejected';
    if (e.tag === 'Moved') return `shard M${p.shard} reassigned`;
    if (e.tag === 'HostDown') return `${HOSTS[p.source]} stopped`;
    if (e.tag === 'ReplyLost') return 'reply dropped in flight';
    if (reply && (e.tag === 'Booked' || e.tag === 'Replayed')) {
      const out = reply.outcome.tag === 'Posted' ? `posting #${reply.outcome.value}` : reply.outcome.value.tag;
      return `req ${reply.request.request_id} → ${out}`;
    }
    if (reply && e.tag === 'Submitted') return `req ${reply.request.request_id} · ${fmt(reply.request.amount)}`;
    return '';
  }
  function log(steps, s) {
    const frag = document.createDocumentFragment();
    const rows = [];
    for (const step of steps) {
      const reply = step.reply && step.reply.tag === 'Reply' ? step.reply.value : null;
      const lastIdx = step.name === 'burst_transfers' ? step.fresh.length - 1 : -1;
      step.fresh.forEach((p, i) => {
        const r = step.name === 'burst_transfers' ? (i >= lastIdx - 2 ? reply : null) : reply;
        rows.push([p, r]);
      });
    }
    for (const [p, r] of rows.slice(-24)) {
      const li = document.createElement('li');
      li.className = 'new';
      const epoch = s.merchants[p.shard] ? s.merchants[p.shard].epoch : '';
      const detail = eventDetail(p, r);
      li.innerHTML = `<span class="lt">t${String(p.born).padStart(3, '0')}</span><span class="ls">M${p.shard}</span>`
        + `<span class="lr">${ROUTE(p.source)}→${ROUTE(p.target)} <span class="le ev-${p.event.tag}">${eventName(p.event)}</span></span>`
        + `<span class="lt">e${epoch}</span>`
        + (detail ? `<span class="lq">${escapeHtml(detail)}</span>` : '');
      frag.prepend(li);
    }
    el.log.prepend(frag);
    while (el.log.children.length > 40) el.log.lastChild.remove();
  }

  function logSplit(news, s) {
    for (const text of news) {
      const li = document.createElement('li');
      li.className = 'new l-split';
      li.innerHTML = `<span class="lt">t${String(s.overview.tick).padStart(3, '0')}</span><span class="ls">#41</span>`
        + `<span class="lr">split <span class="le ev-Split">${escapeHtml(text.replace(/<[^>]+>/g, ''))}</span></span>`;
      el.log.prepend(li);
    }
    while (el.log.children.length > 40) el.log.lastChild.remove();
  }

  // ---- Packet animation ---------------------------------------------------------------------
  const ctx = el.fx.getContext('2d');
  const flights = [];
  let raf = 0, dpr = 1, W = 0, H = 0;
  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = el.topo.clientWidth; H = el.topo.clientHeight;
    el.fx.width = Math.round(W * dpr); el.fx.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  new ResizeObserver(resize).observe(el.topo);
  resize();

  // Print inks, read from the stylesheet so the canvas and the legend agree.
  const ink = name => getComputedStyle(el.topo).getPropertyValue(name).trim();
  let COLORS, PAPER;
  function readInks() {
    COLORS = {ink: ink('--ink'), ok: ink('--pl-ok'), replay: ink('--pl-replay'), red: ink('--red'),
      move: ink('--pl-move'), nvme: ink('--pl-nvme'), remote: ink('--pl-remote')};
    PAPER = ink('--cream');
  }
  readInks();
  // The theme switch changes the inks; packets already in flight take the new ones on their next frame.
  addEventListener('hirsel:theme', readInks);

  function box(node) {
    const a = node.getBoundingClientRect(), b = el.topo.getBoundingClientRect();
    return {x: a.left - b.left, y: a.top - b.top, w: a.width, h: a.height};
  }
  const at = {
    client: () => { const r = box(el.client); return {x: r.x + r.w / 2, y: r.y + r.h}; },
    row: m => { const r = box(rowEls[m].li); return {x: r.x + r.w / 2, y: r.y + 1}; },
    host: h => { const r = box(hostEls[h].card); return {x: r.x + r.w / 2, y: r.y + 12}; },
    mem: h => { const r = box(hostEls[h].mem); return {x: r.x + r.w / 2, y: r.y + r.h / 2}; },
    nvme: h => { const r = box(hostEls[h].nvme); return {x: r.x + r.w / 2, y: r.y + r.h / 2}; },
    remote: h => { const r = box(el.remote), c = box(hostEls[h].card); return {x: c.x + c.w / 2, y: r.y + r.h / 2}; },
    checkout: h => {
      const node = hostEls[h].co;
      if (node.hidden) return at.host(h);
      const r = box(node); return {x: r.x + r.w / 2, y: r.y + r.h / 2};
    },
  };

  function launch(p) {
    const e = p.event.tag, m = p.shard;
    const owner = snap && snap.merchants[m] ? snap.merchants[m].host : p.target;
    let from, to, color, opts = {};
    switch (e) {
      case 'Submitted': from = at.client(); to = at.row(m); color = 'ink'; break;
      case 'Woke': from = at.client(); to = at.row(m); color = 'move'; opts.ring = true; break;
      case 'Booked': from = at.row(m); to = at.client(); color = 'ok'; opts.size = 1.25; break;
      case 'BusinessRefusal': from = at.row(m); to = at.client(); color = 'red'; break;
      case 'Replayed': from = at.row(m); to = at.client(); color = 'replay'; opts.size = 1.35; opts.ring = true; break;
      case 'ReplyLost': from = at.row(m); to = p.target === CLIENT ? at.client() : at.checkout(p.target); color = 'red'; opts.die = 0.55; break;
      case 'NoRoute': from = at.client(); to = at.host(p.target < 3 ? p.target : owner); color = 'red'; opts.die = 0.8; break;
      case 'Moved': from = at.host(p.source); to = at.host(p.target); color = 'move'; opts.arc = -80; opts.dur = 1100; opts.size = 1.3; break;
      case 'Fenced': from = at.host(p.source); to = at.host(p.target); color = 'red'; opts.arc = -60; opts.bounce = true; opts.dur = 1200; opts.onHit = () => pulse(hostEls[p.target].card, 'shield'); break;
      case 'HostDown': pulse(hostEls[p.source].card, 'hit'); return;
      case 'Flushed': from = at.row(m); to = at.mem(owner); color = 'red'; opts.dur = 500; opts.onHit = () => pulse(hostEls[owner].mem, 'hot'); break;
      case 'Spilled':
        if (p.event.value.tag === 'LocalNvme') { from = at.mem(owner); to = at.nvme(owner); color = 'nvme'; opts.onHit = () => pulse(hostEls[owner].nvme, 'hot'); }
        else { from = at.nvme(owner); to = at.remote(owner); color = 'remote'; opts.onHit = () => pulse(el.remote, 'hot'); }
        opts.dur = 650; opts.arc = 0; break;
      case 'Slept': return;
      default: return;
    }
    if (reduced) { if (opts.onHit) opts.onHit(); return; }
    flights.push({from, to, color, t0: performance.now(), dur: opts.dur || 760, ...opts});
    if (flights.length > 80) flights.splice(0, flights.length - 80);
    if (!raf) raf = requestAnimationFrame(frame);
  }

  // Split phases carry no packets of their own: draw each leg change the module returned, from the
  // checkout to the merchant, and each acknowledgement back.
  function animateSplit(s, before) {
    if (!s.split || reduced) return;
    const was = before && before.split ? before.split.legs : null;
    const h = s.split.status.host;
    let delay = 0;
    s.split.legs.forEach((leg, i) => {
      const old = was ? was[i] : null;
      const m = PARTS[i];
      const a = old ? stateOf(old) : null, b = stateOf(leg);
      const go = (from, to, color, extra) => {
        setTimeout(() => {
          flights.push({from: from(), to: to(), color, t0: performance.now(), dur: 820, ...extra});
          if (!raf) raf = requestAnimationFrame(frame);
        }, delay);
        delay += 140;
      };
      if (a !== b && b) go(() => at.checkout(h), () => at.row(m), b === 'Rejected' ? 'red' : 'move', {arc: -50});
      const ackR = old && !has1(old.acknowledged.reserve_receipt) && has1(leg.acknowledged.reserve_receipt);
      const ackT = old && !has1(old.acknowledged.terminal_receipt) && has1(leg.acknowledged.terminal_receipt);
      if (ackR || ackT) go(() => at.row(m), () => at.checkout(h), resent.has(i) && ackT ? 'replay' : 'ok', {arc: -50, ring: resent.has(i) && ackT});
    });
  }

  function pulse(node, cls) {
    node.classList.remove(cls); void node.offsetWidth; node.classList.add(cls);
  }

  function point(f, t) {
    const mx = (f.from.x + f.to.x) / 2, my = (f.from.y + f.to.y) / 2;
    const bend = f.arc !== undefined ? f.arc : -Math.min(40, Math.abs(f.to.x - f.from.x) * 0.18);
    const cx = mx, cy = my + bend;
    const u = 1 - t;
    return {x: u * u * f.from.x + 2 * u * t * cx + t * t * f.to.x, y: u * u * f.from.y + 2 * u * t * cy + t * t * f.to.y};
  }
  const ease = t => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

  function frame(now) {
    ctx.clearRect(0, 0, W, H);
    for (let i = flights.length - 1; i >= 0; i--) {
      const f = flights[i];
      const raw = (now - f.t0) / f.dur;
      if (raw < 0) continue;
      if (raw >= 1.25) { flights.splice(i, 1); continue; }
      let t = Math.min(1, raw), alpha = raw > 1 ? 1 - (raw - 1) / 0.25 : 1;
      if (f.bounce) {
        if (t < 0.7) t = ease(t / 0.7) * 0.88;
        else { if (!f.hit) { f.hit = true; f.onHit && f.onHit(); } t = 0.88 - ease((t - 0.7) / 0.3) * 0.5; alpha *= 1 - (raw - 0.7) / 0.55; }
      } else {
        t = ease(t);
        if (raw >= 1 && !f.hit) { f.hit = true; f.onHit && f.onHit(); }
      }
      if (f.die && t > f.die) {
        const k = (t - f.die) / (1 - f.die);
        const p = point(f, f.die);
        ctx.globalAlpha = Math.max(0, 1 - k * 1.6);
        ctx.strokeStyle = COLORS.red;
        ctx.lineWidth = 1.5;
        const s = 4 + k * 5;
        ctx.beginPath(); ctx.moveTo(p.x - s, p.y - s); ctx.lineTo(p.x + s, p.y + s); ctx.moveTo(p.x + s, p.y - s); ctx.lineTo(p.x - s, p.y + s); ctx.stroke();
        continue;
      }
      // A hairline of the path behind the packet, then a solid dot with a paper rim.
      const col = COLORS[f.color];
      const tail = Math.max(0, t - 0.2);
      ctx.strokeStyle = col;
      ctx.lineWidth = 1;
      ctx.globalAlpha = alpha * 0.3;
      ctx.beginPath();
      for (let k = 0; k <= 12; k++) {
        const q = point(f, tail + (t - tail) * k / 12);
        k ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y);
      }
      ctx.stroke();
      const p = point(f, t);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = col;
      ctx.strokeStyle = PAPER;
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(p.x, p.y, 3.5 * (f.size || 1), 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      if (f.ring) {
        ctx.strokeStyle = col;
        ctx.lineWidth = 1;
        ctx.globalAlpha = 0.7 * alpha;
        ctx.beginPath(); ctx.arc(p.x, p.y, 8 + 3 * Math.sin(now / 90), 0, Math.PI * 2); ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
    raf = flights.length ? requestAnimationFrame(frame) : 0;
    if (!raf) ctx.clearRect(0, 0, W, H);
  }

  function animate(steps) {
    let delay = 0;
    const gap = steps.length > 4 ? 70 : 120;
    for (const step of steps) {
      for (const p of step.fresh) {
        setTimeout(() => launch(p), delay);
        delay = Math.min(delay + gap, 1400);
      }
    }
  }

  // ---- Play ---------------------------------------------------------------------------------
  // Play runs random traffic. While a split is open it only advances ticks, so each phase of the
  // split can be read on its own; it pauses when the order completes.
  let auto = false, autoTimer = 0, visible = true, onScreen = true, tickNo = 0;
  let scenario = null;  // which split control started the open order
  let token = 0;        // Reset bumps it, which ends any scripted sequence
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  function startAuto() { setAuto(true); }
  function setAuto(on) {
    auto = on;
    el.auto.dataset.on = String(on);
    el.auto.setAttribute('aria-pressed', String(on));
    el.auto.querySelector('.lbl').textContent = on ? 'Pause' : 'Play';
    schedule();
  }
  function schedule() {
    clearTimeout(autoTimer);
    if (auto && !scripted && visible && onScreen && ready && !fatal) autoTimer = setTimeout(autoTick, splitOpen(snap) ? SPLIT_TICK_MS : TICK_MS);
  }
  function rand(n) { return Math.floor(Math.random() * n); }
  function transfer(shard) {
    const debit = rand(3);
    const credit = (debit + 1 + rand(2)) % 3;
    const amount = BigInt(5 + rand(96) * 5);
    const id = nextRequest++;
    return ['submit_transfer', id, shard, debit, credit, amount];
  }
  async function autoTick() {
    if (!auto || scripted) return;
    if (inFlight || queue.length) { schedule(); return; }
    if (splitOpen(snap)) {
      await act('split-tick', [['step_tick']], splitTickNarration);
      schedule();
      return;
    }
    tickNo++;
    if (snap && totalPosted(snap) >= AUTO_CAP) {
      nextRequest = 10001n;
      await act('reset', [['init_world', 0]], () =>
        say(`<b>Fresh world.</b> Play re-initialised the world after ${AUTO_CAP} postings, because every read decodes the whole state. Your own actions keep going up to ${MANUAL_CAP}.`));
      schedule();
      return;
    }
    // A hot set of merchants rotates, so idle Places pack and later wake.
    const hot = [(tickNo >> 3) % 6, ((tickNo >> 3) + 2) % 6, ((tickNo >> 3) + 3) % 6];
    const ops = [];
    const n = 1 + rand(2);
    for (let i = 0; i < n; i++) ops.push(transfer(hot[rand(3)]));
    if (tickNo % 9 === 0 && snap) {
      const cold = snap.merchants.map((m, i) => [i, m.memory]).sort((a, b) => Number(b[1] - a[1]))[0];
      if (cold && cold[1] >= 3n) ops.push(['spill_cold_tier', cold[0]]);
    }
    ops.push(['step_tick']);
    await act('auto', ops);
    schedule();
  }
  document.addEventListener('visibilitychange', () => { visible = !document.hidden; schedule(); });
  new IntersectionObserver(([e]) => { onScreen = e.isIntersecting; schedule(); }).observe(cockpit);

  // ---- Controls -----------------------------------------------------------------------------
  function syncButtons() {
    const live = ready && !fatal;
    const free = live && !scripted;
    const online = snap ? onlineHosts(snap) : [true, true, true];
    const up = online.filter(Boolean).length;
    for (const b of [el.auto, el.burst, el.step, el.transfer, el.drop, el.conflict, el.drill, el.stale, el.spill,
      el.sSplit, el.sKill, el.sOver, el.sExpire]) b.disabled = !free;
    el.reset.disabled = !live;
    el.replay.disabled = !live || !tape.length || tapeBroken;
    el.replay.title = tapeBroken ? 'An action was refused partway. Reset the world to record a new replay.' : '';
    el.move.disabled = !free || up < 2;
    el.kill.disabled = !free || up < 2;
    el.kill.title = up < 2 ? 'One host is left. Reset the world to bring the others back.' : '';
  }
  function owner(m) { return snap.merchants[m].host; }
  function nextOnline(from) {
    const online = onlineHosts(snap);
    for (let k = 1; k < 3; k++) if (online[(from + k) % 3]) return (from + k) % 3;
    return from;
  }
  function stepFor(result, name) { return result.steps.find(s => s.name === name); }
  function has(step, tag) { return step && step.fresh.some(p => p.event.tag === tag); }
  function inv(result) {
    const c = result.check;
    return `spendable ${fmt(c.spendable)} · in flight ${fmt(c.inFlight)} · total ${fmt(c.total)} · conservation <code>${result.conservation}</code>`;
  }
  const cap = t => t.charAt(0).toUpperCase() + t.slice(1);
  function sentence(parts) { return parts.length ? `${cap(parts.join('; '))}.` : ''; }

  // The closing line of each split scenario, once the checkout reports the order complete.
  function closing(r) {
    const c = r.check, m = r.merchants;
    const tail = `Spendable ${fmt(c.spendable)}, in flight ${fmt(c.inFlight)}, and the page's BigInt sum agreed with <code>money_totals</code> after every call.`;
    if (scenario === 'over') return `<b>Aborted cleanly.</b> M0 holds ${fmt(m[0].cash)} cash, so the 10,001 debit was declined. The checkout decided Abort, and M2 and M5 released the room they had booked. No unit moved. ${tail}`;
    if (scenario === 'expire') return `<b>Voided at the deadline.</b> The deadline passed before the checkout could decide Commit, so it decided Abort. M0's hold of 1,000 went back to cash, and every leg is released. ${tail}`;
    if (scenario === 'kill') return `<b>Settled after the failover.</b> The checkout on ${HOSTS[r.split.status.host]} resent the commit at e=${r.split.status.epoch}. M2 answered from its stored receipt, so the +970 posted once: M2 clearing ${fmt(m[2].clearing)}, M5 reserve ${fmt(m[5].reserve)}. ${tail}`;
    return `<b>Order #41 settled.</b> M0 paid 1,000 from cash, M2 clearing took +970 and M5 reserve took +30. ${tail}`;
  }

  function splitTickNarration(r, b) {
    const news = splitNews(r, b);
    if (r.split && r.split.status.complete && b && splitOpen(b)) {
      setAuto(false);
      say(closing(r));
      scenario = null;
      return;
    }
    say(`<b>Tick ${r.overview.tick}.</b> ${sentence(news) || 'The split is waiting on the next phase.'} ${cap(inv(r))}.`);
  }

  el.auto.addEventListener('click', () => setAuto(!auto));
  el.step.addEventListener('click', () => act('step', [['step_tick']], (r, b) => {
    if (r.split && (splitOpen(b) || splitOpen(r))) { splitTickNarration(r, b); return; }
    const st = stepFor(r, 'step_tick');
    const flushed = st.fresh.filter(p => p.event.tag === 'Flushed');
    const slept = st.fresh.filter(p => p.event.tag === 'Slept').map(p => `M${p.shard}`);
    say(`<b>Tick ${r.overview.tick}.</b> ${flushed.length ? `${flushed.length} pending batch${flushed.length > 1 ? 'es' : ''} flushed into memory segments` : 'Nothing was pending'}${slept.length ? `; ${slept.join(', ')} idled out and packed` : ''}. Packets older than three ticks expired · ${inv(r)}.`);
  }));
  el.transfer.addEventListener('click', () => {
    const m = target, id = nextRequest++;
    act('transfer', [['submit_transfer', id, m, 0, 1, 100n]], (r, b) => {
      const reply = r.reply.tag === 'Reply' ? r.reply.value : null;
      const was = b.merchants[m], now = r.merchants[m];
      const outcome = reply && reply.outcome.tag === 'Posted' ? `booked as posting #${reply.outcome.value}` : `declined (${reply ? reply.outcome.value.tag : 'no receipt'})`;
      if (reply && reply.outcome.tag === 'Posted') lastReq = {id, m, debit: 0, credit: 1, amount: 100n, posting: reply.outcome.value};
      say(`<b>Request #${id} to M${m}, 100 from cash to clearing, was ${outcome}.</b> M${m} cash ${fmt(was.cash)} → ${fmt(now.cash)}, clearing ${fmt(was.clearing)} → ${fmt(now.clearing)} · ${inv(r)}.`);
    });
  });
  el.burst.addEventListener('click', () => act('burst', [['burst_transfers', 20]], (r, b) => {
    const st = stepFor(r, 'burst_transfers');
    const booked = st.fresh.filter(p => p.event.tag === 'Booked').length;
    const woke = st.fresh.filter(p => p.event.tag === 'Woke').map(p => `M${p.shard}`);
    say(`<b>Burst of 20.</b> <code>burst_transfers</code> sent 20 one-unit transfers across all six merchants. ${booked} were booked${woke.length ? `, and ${woke.join(', ')} woke from packed` : ''}. Σ posted ${fmt(totalPosted(b))} → ${fmt(totalPosted(r))} · ${inv(r)}.`);
  }));
  // ---- Prove it: the lost reply, the conflicting payload and the drill ------------------------
  function proof(rows) {
    el.proof.hidden = false;
    el.proof.innerHTML = rows.map(([k, v, cls]) => `<div${cls ? ` class="${cls}"` : ''}><dt>${k}</dt><dd>${v}</dd></div>`).join('');
  }
  function lastStep(result, name) { return result.steps.filter(s => s.name === name).at(-1); }
  function dropAndRetry(m) {
    const id = nextRequest++;
    return act('drop', [['drop_reply_and_retry', id, m, 0, 2, 250n]], (r, b) => {
      const st = stepFor(r, 'drop_reply_and_retry');
      const reply = r.reply.tag === 'Reply' ? r.reply.value : null;
      const was = b.merchants[m], now = r.merchants[m];
      if (!has(st, 'ReplyLost')) {
        say(`<b>No reply to drop.</b> Request #${id} to M${m} was not answered (${st.fresh.map(p => p.event.tag).join(', ')}).`);
        return;
      }
      const posted = reply && reply.outcome.tag === 'Posted';
      if (posted) lastReq = {id, m, debit: 0, credit: 2, amount: 250n, posting: reply.outcome.value};
      proof([
        ['Request ID', `#${id} to M${m}`],
        ['Original posting', posted ? `#${reply.outcome.value}` : `declined (${reply ? reply.outcome.value.tag : 'no receipt'})`],
        ['Retry answer', has(st, 'Replayed') ? 'Replayed from the stored receipt' : 'not replayed'],
        [`M${m} posting count`, `${fmt(was.posted)} → ${fmt(now.posted)} (+${now.posted - was.posted}, not +2)`],
        ['Money moved', `250 once: cash ${fmt(was.cash)} → ${fmt(now.cash)}, reserve ${fmt(was.reserve)} → ${fmt(now.reserve)}`],
      ]);
      say(`<b>Request #${id} to M${m}, 250 from cash to reserve, was ${posted ? `booked as posting #${reply.outcome.value}` : 'declined'}.</b> Its reply was lost in flight, and the client retried the same <code>request_id</code>. The retry came back <b>${has(st, 'Replayed') ? 'Replayed' : 'not replayed'}</b> from the stored receipt, so the money moved once · ${inv(r)}.`);
    });
  }
  async function conflictingRetry() {
    if (!lastReq) await dropAndRetry(target);
    const q = lastReq;
    if (!q) return null;
    const amount = q.amount + 50n;
    return act('conflict', [['submit_transfer', q.id, q.m, q.debit, q.credit, amount]], (r, b) => {
      const st = lastStep(r, 'submit_transfer');
      const refusal = st.fresh.map(p => p.event).find(e => e.tag === 'BusinessRefusal');
      const why = refusal ? refusal.value.tag : null;
      const was = b.merchants[q.m], now = r.merchants[q.m];
      const same = was.posted === now.posted && was.cash === now.cash && was.reserve === now.reserve;
      proof([
        ['Request ID', `#${q.id} to M${q.m}, already receipted as posting #${q.posting}`],
        ['Amount', `${fmt(q.amount)} on the receipt, ${fmt(amount)} on this retry`],
        ['Answer', why ? `<code>${why}</code>` : st.fresh.map(p => p.event.tag).join(', '), why === 'ConflictingPayload' ? 'refused' : ''],
        [`M${q.m} balances`, `${same ? 'unchanged' : 'changed'}: posted ${fmt(now.posted)}, cash ${fmt(now.cash)}, reserve ${fmt(now.reserve)}`],
      ]);
      say(why === 'ConflictingPayload'
        ? `<b>Request #${q.id} came back with a different amount and was refused: <code>ConflictingPayload</code>.</b> A request ID names one payload. The stored receipt still says ${fmt(q.amount)}, and M${q.m}'s balances did not move · ${inv(r)}.`
        : `<b>Request #${q.id} was not refused as a conflict.</b> The module answered ${st.fresh.map(p => p.event.tag).join(', ')} · ${inv(r)}.`, why !== 'ConflictingPayload');
    });
  }
  el.drop.addEventListener('click', () => dropAndRetry(target));
  el.conflict.addEventListener('click', () => conflictingRetry());

  // The drill: eight scripted moves from a fresh world, about 20 seconds end to end. Every one is
  // a call into compute.wasm, and the page re-checks conservation after each.
  el.drill.addEventListener('click', async () => {
    const mine = ++token;
    const live = () => token === mine;
    const finish = () => { if (live()) { scripted = false; cockpit.dataset.busy = 'false'; syncButtons(); } };
    const pause = async () => { await sleep(reduced ? 300 : 2850); return live(); };
    setAuto(false);
    scripted = true;
    syncButtons();
    nextRequest = 10001n;
    el.log.textContent = '';
    const started = performance.now(), checks0 = checked;
    let r = await act('drill', [['init_world', 0], ['burst_transfers', 20], ['step_tick']], x =>
      say(`<b>Drill 1/8 · traffic.</b> A fresh world takes 20 transfers across all six merchants · ${inv(x)}.`));
    if (!r || !await pause()) return finish();
    r = await dropAndRetry(1);
    if (!r || !await pause()) return finish();
    r = await conflictingRetry();
    if (!r || !await pause()) return finish();
    const from = owner(2), to = nextOnline(from), ep = snap.merchants[2].epoch;
    r = await act('drill', [['move_shard', 2, to]], (x, b) => say(`<b>Drill 4/8 · move.</b> M2 moved ${HOSTS[from]} → ${HOSTS[x.merchants[2].host]}, epoch ${b.merchants[2].epoch} → ${x.merchants[2].epoch} · ${inv(x)}.`));
    if (!r || !await pause()) return finish();
    r = await act('drill', [['send_stale_write', 2, from, ep, 500n]], x => {
      const fenced = has(stepFor(x, 'send_stale_write'), 'Fenced');
      say(`<b>Drill 5/8 · stale write.</b> ${HOSTS[from]} wrote 500 to M2 claiming epoch ${ep}: ${fenced ? '<b>Fenced</b>' : 'not fenced'}. M2 posted ${fmt(x.merchants[2].posted)} · ${inv(x)}.`, !fenced);
    });
    if (!r || !await pause()) return finish();
    const h = owner(3);
    r = await act('drill', [['kill_host', h]], (x, b) => {
      const moved = x.merchants.map((m, i) => [i, m]).filter(([i]) => b.merchants[i].host === h);
      say(`<b>Drill 6/8 · host kill.</b> ${HOSTS[h]} went down and its shards moved: ${moved.map(([i, m]) => `M${i} → ${HOSTS[m.host]}`).join(', ')}. Σ posted ${fmt(totalPosted(b))} before, ${fmt(totalPosted(x))} after · ${inv(x)}.`);
    });
    if (!r || !await pause()) return finish();
    const cold = snap.merchants.map((m, i) => [i, m.memory + m.pending]).sort((a, b) => Number(b[1] - a[1]))[0][0];
    r = await act('drill', [['step_tick'], ['step_tick'], ['spill_cold_tier', cold]], (x, b) =>
      say(`<b>Drill 7/8 · cold tier.</b> Two ticks flushed the batches, then M${cold} spilled a segment: NVMe ${b.merchants[cold].nvme} → ${x.merchants[cold].nvme}, remote ${b.merchants[cold].remote} → ${x.merchants[cold].remote} · ${inv(x)}.`));
    if (!r || !await pause()) return finish();
    r = await act('drill', [['burst_transfers', 20], ['step_tick']], x => {
      const ok = x.conservation && x.check.ok && !x.failed;
      say(`<b>Drill 8/8 · done in ${((performance.now() - started) / 1000).toFixed(1)} s.</b> A lost reply, a conflicting payload, a shard move, a stale write, a host kill and a spill: ${ok ? 'the page\'s BigInt sum agreed with <code>money_totals</code>' : 'conservation <b>failed</b>'} after all ${fmt(checked - checks0)} checks. Copy the replay link to send this exact run · ${inv(x)}.`, !ok);
    });
    finish();
  });

  el.move.addEventListener('click', () => {
    const m = target, from = owner(m), to = nextOnline(from);
    act('move', [['move_shard', m, to]], (r, b) => {
      const was = b.merchants[m], now = r.merchants[m];
      say(`<b>M${m} moved ${HOSTS[from]} → ${HOSTS[now.host]}.</b> Its epoch went from ${was.epoch} to ${now.epoch}, and its pending batch was flushed to a segment first. Writes now need ${HOSTS[now.host]} at e=${now.epoch} · posted ${now.posted} · ${inv(r)}.`);
    });
  });
  el.stale.addEventListener('click', () => {
    const m = target, cur = snap.merchants[m];
    const prev = previous.get(m) || {host: nextOnline(cur.host) === cur.host ? (cur.host + 1) % 3 : nextOnline(cur.host), epoch: cur.epoch};
    act('stale', [['send_stale_write', m, prev.host, prev.epoch, 500n]], (r, b) => {
      const st = stepFor(r, 'send_stale_write');
      const now = r.merchants[m];
      const fenced = has(st, 'Fenced');
      say(`<b>${HOSTS[prev.host]} wrote 500 to M${m} claiming epoch ${prev.epoch}.</b> ${fenced ? `It was <b>Fenced</b>: the owner is ${HOSTS[now.host]} at e=${now.epoch}.` : `Result: ${st.fresh.map(p => p.event.tag).join(', ')}.`} Balances are unchanged (posted ${b.merchants[m].posted} → ${now.posted}) · ${inv(r)}.`);
    });
  });
  function checkoutMoved(r, b) {
    const was = b && b.split ? b.split.status : null, now = r.split ? r.split.status : null;
    return was && now && (was.host !== now.host || was.epoch !== now.epoch)
      ? ` The checkout moved ${HOSTS[was.host]} → ${HOSTS[now.host]} at e=${now.epoch}.` : '';
  }
  el.kill.addEventListener('click', () => {
    const h = owner(target);
    act('kill', [['kill_host', h]], (r, b) => {
      const moved = r.merchants.map((m, i) => [i, m]).filter(([i]) => b.merchants[i].host === h);
      const list = moved.map(([i, m]) => `M${i} → ${HOSTS[m.host]} (e=${m.epoch})`).join(', ');
      say(`<b>${HOSTS[h]} killed.</b> <code>fleet_kernel@1</code> moved its shards: ${list || 'it owned none'}.${checkoutMoved(r, b)} Each moved shard flushed its pending batch and took its segments with it. Σ posted ${fmt(totalPosted(b))} before, ${fmt(totalPosted(r))} after: no acknowledged posting lost · ${inv(r)}.`);
    });
  });
  el.spill.addEventListener('click', () => {
    const m = target;
    act('spill', [['spill_cold_tier', m]], (r, b) => {
      const was = b.merchants[m], now = r.merchants[m];
      const st = stepFor(r, 'spill_cold_tier');
      const n = st.fresh.filter(p => p.event.tag === 'Spilled').length;
      say(`<b>M${m} spilled ${n} segment${n === 1 ? '' : 's'} one tier down.</b> Memory ${was.memory}+${was.pending}p → ${now.memory}, NVMe ${was.nvme} → ${now.nvme}, remote ${was.remote} → ${now.remote}. Replays still read through every tier · ${inv(r)}.`);
    });
  });

  // ---- Split controls -----------------------------------------------------------------------
  // Each split starts from a fresh world, so its numbers read the same every time: M0 pays from
  // cash, M2 clearing receives the net and M5 reserve the platform fee.
  function submitSplit(kind, gross, fee, window, lead) {
    nextRequest = 10001n;
    el.log.textContent = '';
    scenario = kind;
    return act('split', [['init_world', 0], ['submit_split', ORDER, 0, 2, 5, gross, fee, window]], r => {
      say(`<b>Fresh world, order #41 submitted.</b> ${lead} The checkout on ${HOSTS[r.split.status.host]} (e=${r.split.status.epoch}) asks each leg to reserve first; the deadline is tick ${r.split.status.expires_at} · ${inv(r)}.`);
    });
  }
  async function playSplit(kind, gross, fee, window, lead) {
    setAuto(false);
    const r = await submitSplit(kind, gross, fee, window, lead);
    if (r) setAuto(true);
  }
  el.sSplit.addEventListener('click', () => playSplit('split', 1000n, 30n, 50n,
    'M0 cash pays 1,000; M2 clearing is to receive 970 and M5 reserve the 30 fee.'));
  el.sOver.addEventListener('click', () => playSplit('over', 10001n, 30n, 50n,
    'M0 cash is asked for 10,001, one more than it holds.'));
  el.sExpire.addEventListener('click', () => playSplit('expire', 1000n, 30n, 6n,
    'The same 1,000 split, with a deadline six ticks away: too close for the checkout to collect every reserve and decide.'));

  // The failover scenario runs its own sequence: tick to the commit decision, kill the checkout's
  // host and drop M2's commit reply, then tick to the partial cut and stop there.
  el.sKill.addEventListener('click', async () => {
    const mine = ++token;
    setAuto(false);
    scripted = true;
    syncButtons();
    const live = () => token === mine;
    const finish = () => { if (live()) { scripted = false; cockpit.dataset.busy = 'false'; syncButtons(); } };
    let r = await submitSplit('kill', 1000n, 30n, 50n, 'M0 cash pays 1,000 to M2 clearing (970) and M5 reserve (30).');
    for (let i = 0; r && live() && r.split.status.decision.tag === 'Collecting' && i < 20; i++) {
      await sleep(reduced ? 120 : 420);
      if (!live()) return;
      r = await act('split-tick', [['step_tick']], splitTickNarration);
    }
    if (!r || !live() || r.split.status.decision.tag !== 'CommitDecided') { finish(); return; }
    await sleep(reduced ? 200 : 900);
    if (!live()) return;
    const h = r.split.status.host;
    r = await act('split-kill', [['kill_host', h], ['drop_next_phase_reply', ORDER, 1, {tag: 'Commit'}]], (x, b) => {
      say(`<b>${HOSTS[h]} killed at Commit decided.</b>${checkoutMoved(x, b)} The new checkout reads the decision from its durable record and carries on. M2's next commit reply is armed to drop · ${inv(x)}.`);
    });
    for (let i = 0; r && live() && r.merchants[2].clearing !== 5970n && i < 20; i++) {
      await sleep(reduced ? 120 : 520);
      if (!live()) return;
      r = await act('split-tick', [['step_tick']], splitTickNarration);
    }
    if (!live()) return;
    if (r && r.merchants[2].clearing === 5970n) {
      const c = r.check, m = r.merchants;
      say(`<b>The partial cut.</b> M0 ${fmt(m[0].cash)} cash, M2 ${fmt(m[2].clearing)} clearing with no acknowledged commit, M5 ${fmt(m[5].reserve)} reserve. M2 posted its +970, but its reply to the checkout was lost. Spendable ${fmt(c.spendable)} and in flight ${fmt(c.inFlight)}: the 30 still owed to M5 is counted, not lost. Press Step or Play to finish.`);
    }
    finish();
  });

  el.reset.addEventListener('click', () => {
    token++;
    scripted = false;
    scenario = null;
    nextRequest = 10001n;
    el.log.textContent = '';
    el.proof.hidden = true;
    act('reset', [['init_world', 0]], r =>
      say(`<b>World reset.</b> <code>init_world(0)</code>: three hosts online and six merchants at epoch 1, each holding 10,000 cash and 5,000 clearing · ${inv(r)}.`));
  });

  // ---- Replay links -------------------------------------------------------------------------
  // #replay=1.<sha256 prefix>.<base64url JSON>: the op tape since init_world, the next request ID
  // and the target. BigInts travel as "123n". A link made against another compute.wasm is named,
  // not replayed.
  const b64 = s => btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const unb64 = s => atob(s.replace(/-/g, '+').replace(/_/g, '/'));
  function replayUrl() {
    const body = JSON.stringify({t: tape, n: nextRequest, m: target}, (_, v) => typeof v === 'bigint' ? `${v}n` : v);
    return `${location.origin}${location.pathname}#replay=1.${artifact.slice(0, 16)}.${b64(body)}`;
  }
  function readReplay() {
    const m = /^#replay=1\.([0-9a-f]{16})\.([A-Za-z0-9_-]+)$/.exec(location.hash);
    if (!location.hash.startsWith('#replay=')) return null;
    if (!m) return {ok: false, why: '<b>This replay link is damaged, so nothing was replayed.</b> The stage started a fresh world instead.'};
    if (m[1] !== artifact.slice(0, 16)) return {ok: false, why: `<b>This replay link was recorded against compute.wasm <code>${m[1]}</code>; this page serves <code>${artifact.slice(0, 16)}</code>.</b> A different module could reach a different cut, so nothing was replayed.`};
    try {
      const body = JSON.parse(unb64(m[2]), (_, v) => typeof v === 'string' && /^-?\d+n$/.test(v) ? BigInt(v.slice(0, -1)) : v);
      if (!Array.isArray(body.t) || !body.t.length || body.t[0][0] !== 'init_world' || typeof body.n !== 'bigint') throw new Error('shape');
      return {ok: true, tape: body.t, next: body.n, target: Math.max(0, Math.min(5, body.m | 0))};
    } catch {
      return {ok: false, why: '<b>This replay link is damaged, so nothing was replayed.</b> The stage started a fresh world instead.'};
    }
  }
  el.replay.addEventListener('click', async () => {
    const url = replayUrl();
    history.replaceState(null, '', url);
    const n = `${fmt(tape.length)} operation${tape.length === 1 ? '' : 's'}`;
    try {
      await navigator.clipboard.writeText(url);
      say(`<b>Replay link copied.</b> It carries the ${n} since <code>init_world(0)</code> and compute.wasm's SHA-256 prefix. Opening it rebuilds this cut with Play paused.`);
    } catch {
      say(`<b>The replay link is in the address bar.</b> It carries the ${n} since <code>init_world(0)</code>; copy it from there.`);
    }
  });

  // No module, no numbers: every counter reads n/a rather than a value the module never returned.
  function unavailable() {
    for (const n of [el.invSum, el.spend, el.flight, el.tick, el.posted, el.rate, el.hosts, el.packets, el.bytes]) n.textContent = 'n/a';
    el.invBool.textContent = 'n/a';
    el.inv.dataset.ok = 'wait';
    el.js.textContent = 'BigInt check: no module to check';
    for (const r of rowEls) for (const n of r.nums) n.textContent = 'n/a';
  }

  function say(html, error) {
    el.narr.innerHTML = html;
    el.narr.classList.toggle('err', !!error);
  }
  function escapeHtml(s) {
    return String(s).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));
  }

  setTarget(0);
  syncButtons();
})();
