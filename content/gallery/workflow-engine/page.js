// /gallery/workflow-engine/: the live stage and the source tabs.
// The world lives in workflow-worker.js as bytes returned by compute.wasm. This script only chooses
// inputs (step, which fault) and draws what stage_view and audit return. It never invents a status.
(() => {
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));


  // ---- The stage ----------------------------------------------------------------------------
  const stage = $('#stage');
  if (!stage) return;
  const el = {
    status: $('#ckStatus span'), size: $('#wSize'), imports: $('#wImports'), exports: $('#wExports'),
    step: $('#bStep'), play: $('#bPlay'), reset: $('#bReset'),
    tick: $('#sTick'), now: $('#sNow'), due: $('#sDue'), script: $('#sScript'),
    slots: $('#slots'), quota: $('#quotaTxt'), checks: $('#checks'), firstFail: $('#firstFail'),
    jobs: $('#jobs'), job: $('#job'), narr: $('#narr'), log: $('#log'), logCount: $('#logCount'), cost: $('#cCost'),
    replay: $('#bReplay'),
  };
  const faultBtns = $$('#faults button[data-fault]');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const TICK_MS = 340, BURST_TICK_MS = 150;

  const SCRIPT = {Happy: 'Happy path', Crash: 'Worker crash', Poison: 'Poisoned target', Stale: 'Stale webhook', Burst: 'Burst of six', Drift: 'Changed payload'};
  const SCRIPT_FAULT = {Crash: 'crash_psp', Poison: 'poison_analytics', Stale: 'deliver_stale_webhook', Burst: 'burst_six', Drift: 'change_payload_on_replay'};
  const TARGET = {warehouse: 'Warehouse', receipt_email: 'Receipt email', analytics: 'Analytics'};
  const CUR = {EUR: '€', USD: '$', GBP: '£'};

  const esc = s => String(s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
  const fmt = n => Number(n).toLocaleString('en-US');
  const some = o => (o && o.tag === 'Some' ? o.value : null);
  const hex = b => Array.from(b, x => x.toString(16).padStart(2, '0')).join('');
  const utf8 = new TextDecoder();
  const txt = b => (b instanceof Uint8Array ? utf8.decode(b) : String(b));
  const val = x => (x instanceof Uint8Array ? hex(x) : String(x));
  const ver = p => (p ? `v${p.version} ${esc(p.value)}` : '—');
  const ms = n => `${fmt(n)} ms`;
  const plural = (n, one, many) => `${fmt(n)} ${BigInt(n) === 1n ? one : many}`;
  function money(t) {
    const c = txt(t.currency);
    const whole = t.amount / 100n, cents = String(t.amount % 100n).padStart(2, '0');
    return `${CUR[c] || c + ' '}${fmt(whole)}.${cents}`;
  }
  const analytics = j => j.job.targets.find(t => t.name === 'analytics') || null;
  const isDone = j => j.status.startsWith('Completed');

  // ---- The worker ---------------------------------------------------------------------------
  const worker = new Worker('/gallery/workflow-engine/workflow-worker.js', {type: 'module'});
  let ready = false, fatal = false, nextId = 0;
  const waiting = new Map();
  let view = null, audit = null, bytes = 0, chain = Promise.resolve();
  let artifact = '';      // the served compute.wasm's SHA-256, as the worker read it
  let tape = [];          // every action since init_world: the replay link (a refused call rolls back)

  worker.onmessage = ({data}) => {
    if (data.kind === 'ready') {
      ready = true;
      stage.dataset.ready = 'true';
      el.size.textContent = `${fmt(data.size)} B`;
      el.imports.textContent = `${data.imports} imports`;
      el.exports.textContent = `${data.entries} SDK entries`;
      el.status.textContent = `SHA-256 verified · loaded in ${Math.round(data.loadMs)} ms`;
      artifact = data.sha256;
      apply(data, 'reset');
      const link = readReplay();
      if (link && link.ok) {
        act('replay', null, link.tape).then(r => {
          if (r) say(`<b>Replayed ${plural(link.tape.length, 'action', 'actions')} from the link</b> on compute.wasm <code>${artifact.slice(0, 12)}</code>, from <code>init_world</code>: this is the cut the sender saw. ${caption(focusJob(view), view, {})}`);
        });
      } else if (link) say(link.why, true);
      return;
    }
    if (data.kind === 'fatal') { die('compute.wasm failed to load', data.message); return; }
    const pending = waiting.get(data.id);
    waiting.delete(data.id);
    if (!pending) return;
    if (data.kind === 'error') pending.reject(new Error(data.message));
    else pending.resolve(data);
  };
  worker.onerror = e => die('the compute worker stopped', e.message || 'unknown error');

  function die(status, message) {
    fatal = true;
    setPlay(false);
    stage.dataset.ready = 'fatal';
    el.status.textContent = status;
    for (const n of [el.tick, el.now, el.due, el.script]) n.textContent = 'n/a';
    el.quota.textContent = 'n/a';
    for (const n of el.checks.querySelectorAll('.c-w')) n.textContent = 'n/a';
    say(`<b>The live stage is unavailable.</b> ${esc(message)}. The article below and the source tabs still describe exactly what the module does.`, true);
    sync();
  }

  // Actions run one at a time, in the order they were asked for.
  function act(action, name, replay) {
    const run = chain.then(() => new Promise((resolve, reject) => {
      const id = ++nextId;
      waiting.set(id, {resolve, reject});
      worker.postMessage({kind: 'act', id, action, name, tape: replay || []});
    })).then(data => {
      if (action === 'reset') tape = [];
      else if (action === 'replay') tape = replay.slice();
      else if (action !== 'read') tape.push([action, name ?? null]);
      return apply(data, action, name);
    }, error => {
      setPlay(false);
      say(`<b>The module refused that call.</b> ${esc(error.message)}`, true);
      return null;
    });
    chain = run.then(() => undefined);
    return run;
  }

  // ---- Checkpoints: where Play stops so the evidence can be read ----------------------------
  // Each is a test on the module's own view. Play pauses the first time one becomes true.
  const CHECKPOINTS = {
    Happy: [['done', j => isDone(j)]],
    Crash: [['doubt', j => some(j.job.hold)?.tag === 'InDoubt'], ['done', j => isDone(j)]],
    Poison: [['dlq', j => analytics(j)?.disposition.tag === 'DLQ' && j.status === 'Completed with DLQ'],
      ['fixed', j => { const a = analytics(j); return !!a && a.generation >= 1n && a.disposition.tag === 'Acked' && j.status === 'Completed'; }]],
    Stale: [['held', j => !!some(j.job.partner.delayed) && some(j.job.partner.sink)?.version >= 2n],
      ['refused', j => j.job.partner.disposition.tag === 'Stale'], ['done', j => isDone(j)]],
    Burst: [['peak', (j, v) => v.quota.active === v.quota.capacity && v.jobs.filter(x => x.status === 'Queued').length >= 3],
      ['done', (j, v) => v.jobs.every(isDone)]],
    Drift: [['hold', j => some(j.job.hold)?.tag === 'Request']],
  };
  let seen = new Set();
  let selected = null;     // the order the detail panel shows
  let seenEvents = new Set();

  function focusJob(v) {
    const f = some(v.focus_job);
    return v.jobs.find(j => j.id === selected) || v.jobs.find(j => j.id === f) || v.jobs[0] || null;
  }

  function apply(data, action, name) {
    const prev = view;
    view = data.view; audit = data.audit; bytes = data.bytes;
    const fresh = !prev || view.script.tag !== prev.script.tag || view.tick < prev.tick || action === 'reset' || action === 'replay';
    if (fresh) { seen = new Set(); selected = null; }
    const stalled = action === 'step' && prev && view.tick === prev.tick;
    // Checkpoints reached outside Play (a manual step) count as seen.
    let hit = null;
    for (const [id, test] of CHECKPOINTS[view.script.tag] || []) {
      const j = focusJob(view);
      if (j && !seen.has(id) && test(j, view)) { seen.add(id); if (!hit) hit = id; }
    }
    if (data.wasm) el.cost.innerHTML = `Wasm calls: <b>${data.wasm.calls}</b> in <b>${data.wasm.ms.toFixed(1)} ms</b> · state <b>${(bytes / 1024).toFixed(1)} KB</b> · read back with <code>stage_view</code> and <code>audit</code>`;
    render();
    if (hit && playing) setPlay(false);
    if (stalled && playing) setPlay(false);
    say(caption(focusJob(view), view, {stalled, action, name}));
    sync();
    return data;
  }

  // ---- Rendering ----------------------------------------------------------------------------
  function render() {
    const v = view, a = audit;
    el.tick.textContent = fmt(v.tick);
    el.now.textContent = ms(v.now_ms);
    const due = some(v.next_due_ms);
    el.due.textContent = due === null ? '—' : ms(due);
    el.script.textContent = SCRIPT[v.script.tag] || v.script.tag;

    // Slots: shape and text, not colour alone.
    const q = v.quota;
    const marks = [];
    for (let i = 0n; i < q.capacity; i++) marks.push(i < q.active ? 'active' : i < q.active + q.held ? 'held' : 'free');
    el.slots.innerHTML = marks.map(m => `<i data-s="${m}"></i>`).join('');
    el.quota.innerHTML = `<b>${q.free}</b> free · <b>${q.held}</b> held · <b>${q.active}</b> active <span class="q-cap">of ${q.capacity}</span>`;

    // Audit: four independent oracles, with the counts they checked.
    const detail = {
      zero_duplicate_effects: plural(a.duplicates, 'duplicate', 'duplicates'),
      quota_conservation: `${a.held_terms} held + ${a.active_terms} active`,
      monotone_partner_versions: `checked at tick ${fmt(a.checked_cut)}`,
      no_lost_obligations: `${a.admission_count} admitted · ${a.state_count} tracked`,
    };
    for (const li of $$('li', el.checks)) {
      const k = li.dataset.check;
      const ok = String(a[k]);
      if (li.dataset.ok !== 'wait' && li.dataset.ok !== ok && !reduced) { li.classList.remove('flip'); void li.offsetWidth; li.classList.add('flip'); }
      li.dataset.ok = ok;
      $('.c-w', li).textContent = detail[k];
    }
    const ff = some(a.first_failure);
    el.firstFail.hidden = !ff;
    if (ff) el.firstFail.innerHTML = `<b>First failure</b> at tick ${fmt(ff.tick)}, order ${ff.job}, <code>${esc(ff.key)}</code>: expected <code>${esc(ff.expected)}</code>, observed <code>${esc(ff.observed)}</code>.`;

    // Order picker: only when the example has more than one order.
    const j = focusJob(v);
    if (v.jobs.length > 1) {
      const had = document.activeElement && document.activeElement.closest('#jobs') ? document.activeElement.dataset.job : null;
      el.jobs.hidden = false;
      el.jobs.innerHTML = v.jobs.map(x => `<button type="button" data-job="${x.id}" aria-pressed="${x === j}" data-s="${esc(x.status)}"><b>${x.id}</b><span>${esc(x.status)}</span><em>${esc(x.job.slot)}</em></button>`).join('');
      if (had) { const b = $(`button[data-job="${had}"]`, el.jobs); if (b) b.focus(); }
    } else {
      el.jobs.hidden = true;
      el.jobs.innerHTML = '';
    }
    el.job.innerHTML = j ? jobHtml(j, v) : '<p class="job-empty">No orders yet.</p>';
    renderLog(v);
  }

  function stepId(s) {
    return `run ${s.run.store_hi}.${s.run.store_lo} v${s.run.version}#${s.run.index}, step ${s.index}`;
  }

  function jobHtml(j, v) {
    const o = j.job, t = o.terms;
    const sid = some(o.step_id);
    const hold = some(o.hold);
    const out = some(o.terminal_outcome);
    const receipt = some(j.provider_receipt);
    let journal = '<span class="mute">empty</span>';
    if (o.journal.tag === 'Started') journal = `<b>Started</b>, no result<code class="dg">${hex(o.journal.value)}</code>`;
    else if (o.journal.tag === 'Finished') journal = `<b>Finished</b> with receipt${o.journal.values[1].approved ? ' (approved)' : ' (declined)'}<code class="dg">${hex(o.journal.values[0])}</code>`;
    let holdTxt = '<span class="mute">none</span>';
    if (hold && hold.tag === 'InDoubt') holdTxt = `<b class="hold">InDoubt</b> at step ${hold.value.index}`;
    else if (hold && hold.tag === 'Request') holdTxt = `<b class="hold">Request</b> on attempt ${hold.values[0]}, step ${hold.values[1]}`;
    else if (hold) holdTxt = `<b class="hold">${esc(hold.tag)}</b>`;
    const dupCharge = j.psp_charges > 1n;

    let html = `<div class="jd-head">
      <h2>Order ${j.id}</h2><span class="jd-st" data-s="${esc(j.status)}">${esc(j.status)}</span>
      <p class="jd-terms">${esc(txt(t.product))} · ${money(t)} · account <code>${esc(txt(t.account))}</code> · queue position ${o.ordinal} · slot <b>${esc(o.slot)}</b> · next work <code>${esc(o.work.tag)}</code></p>
    </div>
    <div class="jd-cols">
      <div class="jd-col"><h3>Runner step journal</h3><dl class="kv">
        <div><dt>Step</dt><dd>${sid ? esc(stepId(sid)) : '<span class="mute">not scheduled</span>'}</dd></div>
        <div><dt>Attempt</dt><dd>${o.attempt}</dd></div>
        <div><dt>Journal</dt><dd>${journal}</dd></div>
        <div><dt>Hold</dt><dd>${holdTxt}</dd></div>
        <div><dt>Outcome</dt><dd>${out ? esc(out) : '<span class="mute">none yet</span>'}</dd></div>
      </dl></div>
      <div class="jd-col"><h3>Payment provider</h3><dl class="kv">
        <div><dt>Receipt</dt><dd>${receipt ? `<b>${receipt.approved ? 'charged' : 'declined'}</b> under the original key` : '<span class="mute">none</span>'}</dd></div>
        <div><dt>Charge requests</dt><dd data-n="sends">${o.sends}</dd></div>
        <div><dt>Status lookups</dt><dd data-n="lookups">${o.lookups}</dd></div>
        <div><dt>Charges applied</dt><dd data-n="psp" class="${dupCharge ? 'bad' : ''}">${j.psp_charges}</dd></div>
        <div><dt>Original key</dt><dd><details class="key"><summary>${o.provider_key.length} bytes</summary><code class="dg">${hex(o.provider_key)}</code></details></dd></div>
      </dl></div>
    </div>`;
    if (hold && hold.tag === 'Request') {
      html += `<div class="drift"><p><b>Runner held step ${hold.values[1]} before another send.</b> The saved fingerprint and the replay's proposed fingerprint differ.</p>
        <dl class="kv"><div><dt>Saved</dt><dd><code class="dg">${hex(hold.values[2])}</code></dd></div><div><dt>Proposed</dt><dd><code class="dg">${hex(hold.values[3])}</code></dd></div></dl></div>`;
    }
    html += '<h3 class="jd-h">Deliveries</h3>';
    if (o.targets.length) {
      html += `<div class="tg-wrap"><table class="tg"><thead><tr><th scope="col">Target</th><th scope="col">State</th><th scope="col">Gen</th><th scope="col">Sends</th><th scope="col">Attempts</th><th scope="col">Effects</th><th scope="col">Note</th></tr></thead><tbody>`;
      for (const r of o.targets) {
        const notes = [];
        const reason = some(r.reason);
        if (r.disposition.tag === 'DLQ') notes.push(reason ? esc(reason) : 'dead-lettered');
        else if ((r.disposition.tag === 'Due' || r.disposition.tag === 'Sent') && r.due_ms > v.now_ms) notes.push(`retry due at ${ms(r.due_ms)}`);
        else if (reason && r.disposition.tag !== 'Acked') notes.push(esc(reason));
        else if (reason && r.attempts > r.applies) notes.push(`recovered after: ${esc(reason.toLowerCase())}`);
        if (r.dead_history.length) notes.push(plural(r.dead_history.length, 'dead letter', 'dead letters') + ' kept');
        html += `<tr data-t="${esc(r.name)}" data-d="${esc(r.disposition.tag)}"><th scope="row">${esc(TARGET[r.name] || r.name)}</th><td><span class="dsp">${esc(r.disposition.tag)}</span></td><td>g${r.generation}</td><td>${r.sends}</td><td>${r.attempts}</td><td class="${r.applies > 1n ? 'bad' : ''}">${r.applies}</td><td class="note">${notes.join(' · ') || '—'}</td></tr>`;
      }
      html += '</tbody></table></div>';
    } else {
      html += '<p class="jd-none">None staged yet. The charge fold stages all three in the same transaction that releases the slot.</p>';
    }
    const p = o.partner;
    html += `<h3 class="jd-h">Partner status webhook</h3>
    <div class="pt">
      <dl class="kv pt-col"><div><dt>Producer high water</dt><dd>v${p.high_water}</dd></div><div><dt>Pending</dt><dd>${ver(some(p.pending))}</dd></div><div><dt>In flight</dt><dd>${ver(some(p.flight))}</dd></div><div><dt>Delayed copy</dt><dd class="${some(p.delayed) ? 'warn' : ''}">${ver(some(p.delayed))}</dd></div></dl>
      <dl class="kv pt-col"><div><dt>Last attempted</dt><dd>${ver(some(p.last_attempt))}</dd></div><div><dt>Stored at sink</dt><dd><b>${ver(some(p.sink))}</b></dd></div><div><dt>Result</dt><dd><span class="pdsp" data-d="${esc(p.disposition.tag)}">${esc(p.disposition.tag)}</span></dd></div><div><dt>Attempted vs stored</dt><dd>${p.comparisons.length} attempted · ${p.writes.length} stored</dd></div></dl>
    </div>`;
    return html;
  }

  function renderLog(v) {
    const evs = v.events.slice(-10).reverse();
    el.logCount.textContent = `${v.events.length} in stage_view`;
    el.log.innerHTML = evs.map(e => {
      const k = `${e.tick}|${e.job}|${e.kind}`;
      const isNew = !seenEvents.has(k);
      return `<li class="${isNew && !reduced ? 'new' : ''}"><span class="lt">${e.tick}</span><span class="lj">${e.job}</span><span class="lk">${esc(e.kind)}</span><span class="lw">${esc(e.before.tag)} → ${esc(e.after.tag)}</span></li>`;
    }).join('');
    seenEvents = new Set(v.events.map(e => `${e.tick}|${e.job}|${e.kind}`));
  }

  // ---- Captions: read from the view, never invented ----------------------------------------
  function caption(j, v, ctx) {
    if (!j) return '<b>No order.</b>';
    const o = j.job;
    const hold = some(o.hold);
    const an = analytics(j), wh = o.targets.find(t => t.name === 'warehouse');
    const p = o.partner, sink = some(p.sink), delayed = some(p.delayed);
    const tail = ctx.stalled ? ' <span class="mute">The run is waiting for an action on the left.</span>' : '';
    const counts = `${plural(o.sends, 'charge request', 'charge requests')}, ${plural(o.lookups, 'status lookup', 'status lookups')}, ${plural(j.psp_charges, 'charge applied', 'charges applied')}`;
    switch (v.script.tag) {
      case 'Crash':
        if (isDone(j)) return `<b>Completed without a second charge.</b> ${counts}. Every delivery and the partner status come from the one receipt.`;
        if (hold?.tag === 'InDoubt') return `<b>In doubt.</b> The worker died after the provider committed. The journal says <code>Started</code> with no result, and the provider holds a receipt under the original key. Runner parks the run with its slot still active instead of retrying. Press Play to release it for a status lookup.${tail}`;
        if (o.journal.tag === 'Finished' && o.lookups > 0n) return `<b>Recovered by lookup.</b> The lookup under the original key returned the existing receipt: ${counts}.${tail}`;
        if (j.psp_charges > 0n) return `<b>The provider committed the charge.</b> The worker is about to die before the reply reaches it.${tail}`;
        return `<b>Crash during the charge.</b> Order 41 takes a PSP slot and Runner records <code>Started</code> before the request goes out. The worker will die after the provider commits.${tail}`;
      case 'Poison':
        if (an && an.generation >= 1n && an.disposition.tag === 'Acked') return `<b>Repaired.</b> Analytics settled under generation ${an.generation}: ${plural(an.sends, 'send', 'sends')}, ${plural(an.applies, 'effect', 'effects')}, ${plural(an.dead_history.length, 'dead letter', 'dead letters')} kept. Warehouse still has ${plural(wh ? wh.sends : 0, 'send', 'sends')}. The job is ${esc(j.status)}.`;
        if (an && an.generation >= 1n) return `<b>Redriven under generation ${an.generation}.</b> Only the analytics row is due again, with its original receiver key and content. Warehouse and email are not sent anything.${tail}`;
        if (an?.disposition.tag === 'DLQ') return `<b>Analytics is in the DLQ</b> after ${plural(an.attempts, 'attempt', 'attempts')}. Warehouse sent ${plural(wh ? wh.sends : 0, 'time', 'times')} and the job is <b>${esc(j.status)}</b>, not lost. Press <b>Redrive analytics</b> to repair only this row. The redrive names the generation shown here, g${an.generation}, so a stale operator view cannot repeat it.`;
        if (o.targets.length) return `<b>Each target retries on its own budget.</b> Analytics refuses before applying; it has ${plural(an ? an.attempts : 0, 'attempt', 'attempts')} of 3, with backoff on the logical clock.${tail}`;
        return `<b>Poisoned analytics.</b> The analytics receiver will refuse before applying anything. The charge goes through first.${tail}`;
      case 'Stale':
        if (isDone(j)) return `<b>Completed.</b> The partner saw ${ver(sink)} last. The stale copy changed nothing: ${p.comparisons.length} attempted, ${p.writes.length} stored.`;
        if (p.disposition.tag === 'Stale') return `<b>The stale v1 was refused.</b> The sink compared versions and kept ${ver(sink)}: ${p.comparisons.length} attempted, ${p.writes.length} stored. Play continues to v3.${tail}`;
        if (delayed && sink && sink.version >= 2n) return `<b>${ver(sink)} is stored.</b> A copy of ${ver(delayed)} is still held in transit. Press <b>Deliver stale webhook</b> again to release it late.${tail}`;
        if (delayed) return `<b>A copy of ${ver(delayed)} is held in transit.</b> The producer carries on toward v2.${tail}`;
        return `<b>Stale webhook.</b> The transport will hold back a copy of status v1 while newer versions commit.${tail}`;
      case 'Burst': {
        const queued = v.jobs.filter(x => x.status === 'Queued').length;
        const done = v.jobs.filter(isDone).length;
        if (v.jobs.every(isDone)) return `<b>All ${v.jobs.length} orders completed.</b> ${fmt(audit.admission_count)} admissions, ${plural(audit.duplicates, 'duplicate', 'duplicates')}, quota back to ${v.quota.free} free.`;
        return `<b>Six orders at once.</b> ${fmt(audit.admission_count)} admitted, the replay of order 41 answered with its first receipt. ${v.quota.active} active, ${v.quota.held} held, ${queued} queued against a cap of ${v.quota.capacity}; ${done} completed.${tail}`;
      }
      case 'Drift':
        if (hold?.tag === 'Request') return `<b>Held before a second send.</b> Runner compared the saved fingerprint with the replay's and parked step ${hold.values[1]}. The slot stays active and the provider has ${plural(j.psp_charges, 'charge', 'charges')}. An operator decides what happens next.${tail}`;
        return `<b>Changed payload on replay.</b> The first attempt will finish; its replay will propose a different amount.${tail}`;
      default:
        if (isDone(j)) return `<b>Completed.</b> ${counts}; partner at ${ver(sink)}. Pick a fault on the left.`;
        if (o.targets.length) return `<b>Charged.</b> One fold released the slot and staged three deliveries and partner status v2. Targets settle one by one.${tail}`;
        if (j.psp_charges > 0n) return `<b>The provider committed the charge.</b> Runner records <code>Finished</code> with the receipt before the fold.${tail}`;
        return `<b>Order 41 is admitted.</b> Press Play for the happy path, or pick a fault on the left. Each one starts order 41 again.${tail}`;
    }
  }

  function say(html, err) {
    el.narr.innerHTML = html;
    el.narr.classList.toggle('err', !!err);
  }

  // ---- Controls -----------------------------------------------------------------------------
  function sync() {
    const live = ready && !fatal && !!view;
    el.step.disabled = !live;
    el.play.disabled = !live;
    el.reset.disabled = !live;
    el.replay.disabled = !live;
    const ctl = new Map(live ? view.controls.map(c => [c.id, c]) : []);
    const current = live ? SCRIPT_FAULT[view.script.tag] : null;
    for (const b of faultBtns) {
      const c = ctl.get(b.dataset.fault);
      b.disabled = !live || !c || !c.eligible;
      const r = $(`#r-${b.dataset.fault}`);
      r.textContent = c && !c.eligible ? c.reason : '';
      if (current === b.dataset.fault) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current');
    }
  }

  let playing = false, timer = 0, visible = true, onScreen = true;
  function setPlay(on) {
    playing = on;
    el.play.setAttribute('aria-pressed', String(on));
    $('.lbl', el.play).textContent = on ? 'Pause' : 'Play';
    schedule();
  }
  function schedule() {
    clearTimeout(timer);
    if (playing && visible && onScreen && ready && !fatal) {
      timer = setTimeout(async () => { if (playing) { await act('step'); schedule(); } },
        view && view.script.tag === 'Burst' ? BURST_TICK_MS : TICK_MS);
    }
  }

  el.step.addEventListener('click', () => { setPlay(false); act('step'); });
  el.play.addEventListener('click', () => setPlay(!playing));
  el.reset.addEventListener('click', () => { setPlay(false); act('reset'); });
  for (const b of faultBtns) {
    b.addEventListener('click', async () => {
      setPlay(false);
      const f = b.dataset.fault;
      const done = await act(f === 'redrive_analytics' ? 'redrive' : 'fault', f);
      if (done) setPlay(true);
    });
  }
  // ---- Replay links -------------------------------------------------------------------------
  // #replay=1.<sha256 prefix>.<base64url JSON>: the actions since init_world. A link made against
  // another compute.wasm is named, not replayed.
  const KINDS = new Set(['step', 'fault', 'redrive']);
  const b64 = s => btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const unb64 = s => atob(s.replace(/-/g, '+').replace(/_/g, '/'));
  function readReplay() {
    if (!location.hash.startsWith('#replay=')) return null;
    const damaged = {ok: false, why: '<b>This replay link is damaged, so nothing was replayed.</b> The stage loaded order 41 fresh instead.'};
    const m = /^#replay=1\.([0-9a-f]{16})\.([A-Za-z0-9_-]*)$/.exec(location.hash);
    if (!m) return damaged;
    if (m[1] !== artifact.slice(0, 16)) return {ok: false, why: `<b>This replay link was recorded against compute.wasm <code>${m[1]}</code>; this page serves <code>${artifact.slice(0, 16)}</code>.</b> A different module could reach a different cut, so nothing was replayed.`};
    try {
      const body = JSON.parse(unb64(m[2]));
      if (!Array.isArray(body.t) || !body.t.every(a => Array.isArray(a) && KINDS.has(a[0]))) throw new Error('shape');
      return {ok: true, tape: body.t};
    } catch {
      return damaged;
    }
  }
  el.replay.addEventListener('click', async () => {
    const url = `${location.origin}${location.pathname}#replay=1.${artifact.slice(0, 16)}.${b64(JSON.stringify({t: tape}))}`;
    history.replaceState(null, '', url);
    const n = plural(tape.length, 'action', 'actions');
    try {
      await navigator.clipboard.writeText(url);
      say(`<b>Replay link copied.</b> It carries the ${n} since <code>init_world</code> and compute.wasm's SHA-256 prefix. Opening it rebuilds this cut, paused.`);
    } catch {
      say(`<b>The replay link is in the address bar.</b> It carries the ${n} since <code>init_world</code>; copy it from there.`);
    }
  });

  el.jobs.addEventListener('click', e => {
    const b = e.target.closest('button[data-job]');
    if (!b || !view) return;
    selected = BigInt(b.dataset.job);
    render();
    say(caption(focusJob(view), view, {}));
  });
  document.addEventListener('visibilitychange', () => { visible = !document.hidden; schedule(); });
  new IntersectionObserver(([e]) => { onScreen = e.isIntersecting; schedule(); }).observe(stage);
})();
