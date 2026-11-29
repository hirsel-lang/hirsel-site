// /gallery/payment-ledger/: the live stage, the comparison and the source tabs.
// The world lives in ledger-worker.js as bytes returned by compute.wasm. This script only chooses
// inputs (which transfer, which fault) and draws what the module returns.
(() => {
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  // ---- Source tabs --------------------------------------------------------------------------
  const tabs = $$('.ct-bar [role="tab"]');
  function selectTab(tab, focus) {
    for (const t of tabs) {
      const on = t === tab;
      t.setAttribute('aria-selected', String(on));
      t.tabIndex = on ? 0 : -1;
      document.getElementById(t.getAttribute('aria-controls')).hidden = !on;
    }
    if (focus) tab.focus();
  }
  tabs.forEach((tab, i) => {
    tab.addEventListener('click', () => selectTab(tab, false));
    tab.addEventListener('keydown', e => {
      const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
      if (step) { e.preventDefault(); selectTab(tabs[(i + step + tabs.length) % tabs.length], true); }
    });
  });

  // ---- Comparison ---------------------------------------------------------------------------
  const boxes = $$('#boxes .box');
  const parts = $$('#pcParts li');
  function pick(box) {
    for (const b of boxes) b.setAttribute('aria-pressed', String(b === box));
    for (const p of parts) p.classList.toggle('on', p.dataset.part === box.dataset.part);
    const badge = box.dataset.kind === 'sim' ? '<span class="bdg sim">simulated</span>' : '<span class="bdg native">native</span>';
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
    exports: $('#wExports'),
    auto: $('#bAuto'), burst: $('#bBurst'), step: $('#bStep'), drop: $('#bDrop'), move: $('#bMove'),
    stale: $('#bStale'), kill: $('#bKill'), spill: $('#bSpill'), reset: $('#bReset'),
  };

  // Host cards and merchant rows are built once; rows move between cards when a shard moves.
  const hostEls = HOSTS.map((name, h) => {
    const card = document.createElement('article');
    card.className = 'host';
    card.dataset.online = 'true';
    card.innerHTML = `<div class="h-head"><span>${name}</span><span class="h-idx">${h}</span><span class="h-state">online</span></div>
      <ul class="shards"></ul>
      <div class="pyr"><div class="tier t-mem" title="In-memory batch: pending receipts and memory segments"><span class="tl">Memory</span><span class="cells"></span><span class="tn">0</span></div>
      <div class="tier t-nvme" title="Local NVMe segments"><span class="tl">NVMe</span><span class="cells"></span><span class="tn">0</span></div></div>`;
    el.hostGrid.appendChild(card);
    return {card, state: card.querySelector('.h-state'), shards: card.querySelector('.shards'),
      mem: card.querySelector('.t-mem'), nvme: card.querySelector('.t-nvme')};
  });
  const rowEls = [];
  for (let m = 0; m < 6; m++) {
    const li = document.createElement('li');
    li.className = 'm';
    li.innerHTML = `<button type="button" aria-label="Target merchant M${m}"><span class="m-id">M${m}</span><span class="m-ep">e=1</span><span class="m-posted">0 posted</span>
      <span class="m-bar" aria-hidden="true"><i class="c0"></i><i class="c1"></i><i class="c2"></i></span>
      <span class="m-nums"><span class="c0">10,000</span><span class="c1">5,000</span><span class="c2">0</span></span></button>`;
    li.querySelector('button').addEventListener('click', () => setTarget(m));
    rowEls.push({li, ep: li.querySelector('.m-ep'), posted: li.querySelector('.m-posted'),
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

  worker.onmessage = ({data}) => {
    if (data.kind === 'ready') {
      ready = true;
      cockpit.dataset.ready = 'true';
      el.size.textContent = `${fmt(data.size)} B`;
      el.imports.textContent = `${data.imports} imports`;
      el.exports.textContent = `${data.exports} exports`;
      el.status.textContent = `SHA-256 verified · loaded in ${Math.round(data.loadMs)} ms`;
      act('reset', [['init_world', 0]]).then(() => {
        say('<b>Live.</b> The client submits transfers to each merchant\'s owner host. Every tick flushes each pending batch into a memory segment. Every number on this stage comes back from <code>compute.wasm</code>.');
        startAuto();
      });
      return;
    }
    if (data.kind === 'fatal') {
      fatal = true;
      cockpit.dataset.ready = 'fatal';
      el.status.textContent = 'compute.wasm failed to load';
      say(`<b>The module did not load.</b> ${escapeHtml(data.message)}`, true);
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
    say(`<b>The compute worker stopped.</b> ${escapeHtml(e.message || 'unknown error')}`, true);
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
    syncButtons();
    const job = queue.shift();
    const before = snap;
    try {
      const posted = before ? totalPosted(before) : 0n;
      let ops = job.ops;
      const recycle = job.kind !== 'reset' && posted >= MANUAL_CAP;
      if (recycle) ops = [['init_world', 0], ...ops];
      const result = await send(ops);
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
    if (result.steps.some(s => s.name === 'init_world')) previous.clear();
    snap = result;
    render(result, before);
    animate(result.steps);
    log(result.steps, result);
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
    let sum = 0n;
    for (const m of s.merchants) sum += m.cash + m.clearing + m.reserve;
    el.invSum.textContent = fmt(sum);
    el.invBool.textContent = String(s.conservation);
    el.inv.dataset.ok = String(s.conservation);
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

    online.forEach((up, h) => {
      const H = hostEls[h];
      const was = H.card.dataset.online;
      H.card.dataset.online = String(up);
      H.state.textContent = up ? 'online' : 'killed';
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
      case 'ReplyLost': from = at.row(m); to = at.client(); color = 'red'; opts.die = 0.55; break;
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

  // ---- Auto traffic -------------------------------------------------------------------------
  let auto = false, autoTimer = 0, visible = true, onScreen = true, tickNo = 0;
  function startAuto() { setAuto(true); }
  function setAuto(on) {
    auto = on;
    el.auto.setAttribute('aria-pressed', String(on));
    el.auto.querySelector('.lbl').textContent = on ? 'Auto traffic' : 'Auto paused';
    schedule();
  }
  function schedule() {
    clearTimeout(autoTimer);
    if (auto && visible && onScreen && ready && !fatal) autoTimer = setTimeout(autoTick, TICK_MS);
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
    if (!auto) return;
    if (inFlight || queue.length) { schedule(); return; }
    tickNo++;
    if (snap && totalPosted(snap) >= AUTO_CAP) {
      nextRequest = 10001n;
      await act('reset', [['init_world', 0]], () =>
        say(`<b>Fresh world.</b> Auto traffic re-initialised the world after ${AUTO_CAP} postings, because every read decodes the whole state. Your own actions keep going up to ${MANUAL_CAP}.`));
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
    const online = snap ? onlineHosts(snap) : [true, true, true];
    const up = online.filter(Boolean).length;
    for (const b of [el.auto, el.burst, el.step, el.drop, el.stale, el.spill, el.reset]) b.disabled = !live;
    el.move.disabled = !live || up < 2;
    el.kill.disabled = !live || up < 2;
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
  function inv(result) { return `conservation <code>${result.conservation}</code>`; }

  el.auto.addEventListener('click', () => setAuto(!auto));
  el.step.addEventListener('click', () => act('step', [['step_tick']], (r, b) => {
    const st = stepFor(r, 'step_tick');
    const flushed = st.fresh.filter(p => p.event.tag === 'Flushed');
    const slept = st.fresh.filter(p => p.event.tag === 'Slept').map(p => `M${p.shard}`);
    say(`<b>Tick ${r.overview.tick}.</b> ${flushed.length ? `${flushed.length} pending batch${flushed.length > 1 ? 'es' : ''} flushed into memory segments` : 'Nothing was pending'}${slept.length ? `; ${slept.join(', ')} idled out and packed` : ''}. Packets older than three ticks expired. ${inv(r)}.`);
  }));
  el.burst.addEventListener('click', () => act('burst', [['burst_transfers', 10]], (r, b) => {
    const st = stepFor(r, 'burst_transfers');
    const booked = st.fresh.filter(p => p.event.tag === 'Booked').length;
    const woke = st.fresh.filter(p => p.event.tag === 'Woke').map(p => `M${p.shard}`);
    say(`<b>Burst of 10.</b> <code>burst_transfers</code> sent 10 one-unit transfers across all six merchants. ${booked} were booked${woke.length ? `, and ${woke.join(', ')} woke from packed` : ''}. Σ posted ${fmt(totalPosted(b))} → ${fmt(totalPosted(r))} · ${inv(r)}.`);
  }));
  el.drop.addEventListener('click', () => {
    const m = target;
    const id = nextRequest++;
    act('drop', [['drop_reply_and_retry', id, m, 0, 2, 250n]], (r, b) => {
      const st = stepFor(r, 'drop_reply_and_retry');
      const reply = r.reply.tag === 'Reply' ? r.reply.value : null;
      const was = b.merchants[m].posted, now = r.merchants[m].posted;
      if (!has(st, 'ReplyLost')) {
        say(`<b>No reply to drop.</b> Request #${id} to M${m} was not answered (${st.fresh.map(p => p.event.tag).join(', ')}).`);
        return;
      }
      const outcome = reply && reply.outcome.tag === 'Posted' ? `booked as posting #${reply.outcome.value}` : `declined (${reply ? reply.outcome.value.tag : 'no receipt'})`;
      say(`<b>Request #${id} to M${m}, 250 from cash to reserve, was ${outcome}.</b> Its reply was lost in flight, and the client retried the same <code>request_id</code>. The retry came back <b>${has(st, 'Replayed') ? 'Replayed' : 'not replayed'}</b> from the stored receipt. M${m} posted ${was} → ${now} (+${now - was}, not +2) · ${inv(r)}.`);
    });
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
  el.kill.addEventListener('click', () => {
    const h = owner(target);
    act('kill', [['kill_host', h]], (r, b) => {
      const moved = r.merchants.map((m, i) => [i, m]).filter(([i, m]) => b.merchants[i].host === h);
      const list = moved.map(([i, m]) => `M${i} → ${HOSTS[m.host]} (e=${m.epoch})`).join(', ');
      say(`<b>${HOSTS[h]} killed.</b> ${list || 'It owned no shards'}. Each moved shard flushed its pending batch and took its segments with it. Σ posted ${fmt(totalPosted(b))} before, ${fmt(totalPosted(r))} after: no acknowledged posting lost · ${inv(r)}.`);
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
  el.reset.addEventListener('click', () => {
    nextRequest = 10001n;
    el.log.textContent = '';
    act('reset', [['init_world', 0]], r =>
      say(`<b>World reset.</b> <code>init_world(0)</code>: three hosts online and six merchants at epoch 1, each holding 10,000 cash and 5,000 clearing · ${inv(r)}.`));
  });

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
