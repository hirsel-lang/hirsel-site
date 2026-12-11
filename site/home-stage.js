/* The homepage stage (#stage): drives examples/home-stage's real Store frame writer and recovery,
   built to Wasm and run in /home-stage/home-stage-worker.js. The page prints the build's recorded
   seed-42 cut; this script replaces it with the worker's own report and runs the fence attacks.
   Replay links are `/?replay=<seed>` (plus `&naive=0` for Hirsel alone) and re-run the cut. */
(() => {
  const stage = document.getElementById('stage');
  if (!stage || !window.Worker) return;
  const $ = id => document.getElementById(id);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const seedIn = $('stageSeed'), compare = $('stageCompare');
  const cutBtn = $('stageCut'), replayBtn = $('stageReplay'), loopBtn = $('fenceLoop'), netBtn = $('fenceNet');
  const cutOut = $('cutOut'), fenceOut = $('fenceOut'), stackOut = $('stackOut'), netOut = $('fenceNetOut');
  const lines = stage.querySelectorAll('.stage-src .ln');
  const fmt = n => Number(n).toLocaleString('en-US');
  const text = (el, s) => { if (el) el.textContent = s; };
  let ready = false, busy = false, seq = 0, pending = null;
  const waiting = new Map();

  for (const el of stage.querySelectorAll('.stage-live')) el.hidden = false;
  netOut.hidden = true;

  /* ---- worker -------------------------------------------------------------------------- */
  let worker;
  try { worker = new Worker(stage.dataset.worker, {type: 'module'}); } catch { worker = null; }
  const ask = msg => new Promise((resolve, reject) => {
    if (!worker || !ready) return reject(new Error('the stage worker is not running'));
    const id = ++seq;
    waiting.set(id, {resolve, reject});
    worker.postMessage({...msg, id});
  });
  function unavailable(why) {
    ready = false;
    text($('rcSize'), 'n/a'); text($('rcSha'), 'n/a');
    text($('rcLive'), ' · live: n/a');
    for (const b of [cutBtn, replayBtn, loopBtn]) b.disabled = true;
    text(cutOut, 'The live stage could not start here (' + why + '). The table shows the cut the build recorded for seed 42.');
  }
  const startup = setTimeout(() => { if (!ready) unavailable('timed out'); }, 30000);
  if (!worker) unavailable('no module workers');
  else {
    worker.onerror = e => { e.preventDefault?.(); clearTimeout(startup); unavailable('worker error'); };
    worker.onmessage = ({data}) => {
      if (data.kind === 'ready') {
        clearTimeout(startup);
        if (data.sha256 !== stage.dataset.sha) return unavailable('digest mismatch');
        ready = true;
        text($('rcImports'), data.imports + ' imports');
        text($('rcSize'), fmt(data.bytes) + ' B');
        text($('rcSha'), data.sha256.slice(0, 12));
        text($('rcLive'), ' · verified in this tab');
        for (const b of [cutBtn, replayBtn, loopBtn]) b.disabled = false;
        if (pending) { const p = pending; pending = null; runCut(p.seed, p.compare); }
        return;
      }
      if (data.kind === 'fatal') { clearTimeout(startup); return unavailable(data.message); }
      const w = waiting.get(data.id);
      if (!w) return;
      waiting.delete(data.id);
      if (data.kind === 'result') w.resolve(data.result);
      else w.reject(new Error(data.message));
    };
  }

  /* ---- Cut power mid-write -------------------------------------------------------------- */
  const tbody = stage.querySelector('#cutTable tbody');
  function cell(tr, tag, value, key) {
    const c = document.createElement(tag);
    if (key) c.dataset.k = key;
    if (value instanceof Node) c.append(value); else c.textContent = value;
    tr.append(c);
    return c;
  }
  function row(r) {
    const tr = document.createElement('tr');
    tr.dataset.mode = r.mode;
    const held = r.invariant_held === true;
    cell(tr, 'th', r.mode === 'naive' ? 'Naive' : 'Hirsel');
    cell(tr, 'td', 'byte ' + r.frame_offset + ' of ' + r.frame_bytes + ' at offset ' + r.segment_offset, 'cut');
    cell(tr, 'td', String(r.posting_count), 'postings').className = 'num';
    cell(tr, 'td', r.original.ordinal + ' then ' + r.retry.ordinal, 'ordinals');
    const v = document.createElement('span');
    v.className = held ? 'verdict held' : 'verdict broken';
    v.textContent = held ? 'INVARIANT HELD' : 'INVARIANT BROKEN';
    cell(tr, 'td', v, 'verdict');
    return tr;
  }
  function seedOf() {
    const n = Number(seedIn.value);
    return Number.isInteger(n) && n >= 0 && n <= 0xffffffff ? n : null;
  }
  async function runCut(seed, both) {
    if (busy) return;
    busy = true;
    cutBtn.disabled = replayBtn.disabled = loopBtn.disabled = true;
    seedIn.value = seed; compare.checked = both;
    text(cutOut, 'Cutting power at seed ' + seed + '...');
    try {
      const out = [];
      /* Hirsel runs last, so the live machine the fence attacks query is the durable one. */
      for (const mode of both ? ['naive', 'hirsel'] : ['hirsel']) out.push(await ask({kind: 'cut_power', seed, mode}));
      tbody.replaceChildren(...out.map(row));
      text($('cutCap'), 'Seed ' + seed + ', live in this tab');
      const h = out[out.length - 1], n = out.length > 1 ? out[0] : null;
      text(cutOut, (n ? 'Naive posted the 250 transfer ' + n.posting_count + ' times (balances ' +
          fmt(n.from_balance) + ' / ' + fmt(n.to_balance) + '); ' : '') +
        'Hirsel posted it ' + (h.posting_count === 1 ? 'once' : h.posting_count + ' times') +
        ' (balances ' + fmt(h.from_balance) + ' / ' + fmt(h.to_balance) + ') and recovered in ' +
        fmt(h.step_count) + ' Wasm steps' + (n ? ' (naive ' + fmt(n.step_count) + ').' : '.'));
    } catch (e) {
      text(cutOut, 'The cut failed: ' + e.message);
    } finally {
      busy = false;
      if (ready) cutBtn.disabled = replayBtn.disabled = loopBtn.disabled = false;
    }
  }
  cutBtn.addEventListener('click', () => {
    const seed = seedOf();
    if (seed === null) return text(cutOut, 'A seed is a whole number from 0 to 4294967295.');
    runCut(seed, compare.checked);
  });
  replayBtn.addEventListener('click', () => runCut(42, true));

  function replayLink() {
    const u = new URL('/', location.href);
    u.searchParams.set('replay', String(seedOf() ?? 42));
    if (!compare.checked) u.searchParams.set('naive', '0');
    return u.href;
  }
  async function copyLink(btn) {
    const link = replayLink(), label = btn.textContent;
    try { await navigator.clipboard.writeText(link); btn.textContent = 'Link copied'; }
    catch { btn.textContent = 'Copy failed'; prompt('Replay link', link); }
    setTimeout(() => { btn.textContent = label; }, 1600);
  }
  for (const id of ['stageLink', 'rcLink']) $(id).addEventListener('click', e => copyLink(e.currentTarget));

  const params = new URLSearchParams(location.search);
  if (params.has('replay')) {
    const n = Number(params.get('replay'));
    if (Number.isInteger(n) && n >= 0 && n <= 0xffffffff) {
      pending = {seed: n, compare: params.get('naive') !== '0'};
      seedIn.value = n; compare.checked = pending.compare;
      /* one column below 1120px puts the cut under the Place, so go straight to the cut there */
      const to = matchMedia('(max-width:1120px)').matches ? $('atkCut') : stage;
      requestAnimationFrame(() => to.scrollIntoView({behavior: reduced ? 'auto' : 'smooth', block: 'start'}));
    }
  }

  /* ---- Attack the fence ----------------------------------------------------------------- */
  netBtn.addEventListener('click', async () => {
    netOut.hidden = false;
    const line = netOut.querySelector('.ln.no');
    if (line && !reduced) { line.classList.remove('struck'); void line.offsetWidth; line.classList.add('struck'); }
    try {
      const r = await ask({kind: 'attack_fence', attack: 'cap1'});
      text(netOut.querySelector('.fence-err'), r.receipt.stderr);
      text(fenceOut, 'Refused at compile time: authority = [] ceiling, exit ' + r.receipt.exit_code + '. The pure package never got a binary.');
    } catch {
      text(fenceOut, 'Refused at compile time: authority = [] ceiling. The pure package never got a binary.');
    }
  });
  loopBtn.addEventListener('click', async () => {
    if (busy) return;
    busy = true; loopBtn.disabled = true;
    text(fenceOut, 'Running a loop that never returns...');
    try {
      const r = await ask({kind: 'attack_fence', attack: 'infinite_loop'});
      const q = r.query;
      text(fenceOut, r.fault + ' after ' + fmt(r.step_count) + ' steps. The Place kept running: a follow-up query read ' +
        q.posting_count + (q.posting_count === 1 ? ' posting' : ' postings') + ', ' +
        (q.invariant_held ? 'invariant held.' : 'invariant broken.'));
    } catch (e) {
      text(fenceOut, 'The loop attack failed: ' + e.message);
    } finally {
      busy = false;
      if (ready) loopBtn.disabled = false;
    }
  });

  /* ---- Collapse the stack --------------------------------------------------------------- */
  const boxes = stage.querySelectorAll('.stack-box');
  for (const box of boxes) box.addEventListener('click', () => {
    const on = box.getAttribute('aria-pressed') !== 'true';
    for (const b of boxes) b.setAttribute('aria-pressed', 'false');
    for (const ln of lines) ln.classList.remove('hit');
    if (!on) return text(stackOut, '');
    box.setAttribute('aria-pressed', 'true');
    const a = Number(box.dataset.a), b = Number(box.dataset.b);
    for (let i = a; i <= b; i++) lines[i - 1]?.classList.add('hit');
    const name = box.querySelector('.sv').textContent;
    text(stackOut, name + ' goes: lines ' + (a === b ? a : a + '-' + b) + ' of src/place.hirsel. ' + box.dataset.seam);
  });
})();
