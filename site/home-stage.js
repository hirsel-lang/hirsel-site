/* The Gallery journal (#stage): drives examples/home-stage's real Store frame writer and recovery,
   built to Wasm and run in /home-stage/home-stage-worker.js. The page prints the build's recorded
   seed-42 cut; this script replaces it with the worker's own report and runs the fence attacks.
   Replay links are `/gallery/journal/?replay=<seed>` (plus `&naive=0` for Hirsel alone) and re-run the cut. */
(() => {
  const stage = document.getElementById('stage');
  if (!stage) return;
  const $ = id => document.getElementById(id);
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const seedIn = $('stageSeed'), compare = $('stageCompare');
  const cutBtn = $('stageCut'), replayBtn = $('stageReplay'), loopBtn = $('fenceLoop'), netBtn = $('fenceNet');
  const cutOut = $('cutOut'), fenceOut = $('fenceOut'), stackOut = $('stackOut'), netOut = $('fenceNetOut');
  const lines = stage.querySelectorAll('.stage-src .ln');
  const fmt = n => Number(n).toLocaleString('en-US');
  const text = (el, s) => { if (el) el.textContent = s; };
  let ready = false, busy = false, seq = 0, pending = null;
  const waiting = new Map();

  const finish = $('finishWrite'), trial = $('trialText'), cut = $('interrupt'), panel = $('workbench'), summary = $('ledger');
  const offline = 'The live demo is unavailable. Open the ledger for the recorded run.';
  function reveal() {
    if (['#stage', '#atkCut', '#stageSrc'].includes(location.hash)) panel.open = true;
  }
  reveal();
  if (new URLSearchParams(location.search).has('replay')) panel.open = true;
  addEventListener('hashchange', reveal);
  summary.addEventListener('click', () => {
    if (!panel.open) requestAnimationFrame(() => {
      if (panel.open) summary.scrollIntoView({block: 'start', behavior: motion.matches ? 'instant' : 'smooth'});
    });
  });
  function buttons() {
    for (const b of [cut, finish, cutBtn, replayBtn, loopBtn]) {
      b.disabled = !ready || busy;
      b.setAttribute('aria-disabled', String(busy || !ready));
    }
  }
  const chart = document.createElement('div');
  chart.className = 'journal-compare';
  function comparison(r) {
    const box = document.createElement('div');
    const header = document.createElement('div'), label = document.createElement('strong');
    const count = document.createElement('span');
    header.className = 'labels';
    label.textContent = r.mode === 'naive' ? 'Separate receipt' : 'Atomic write';
    count.textContent = r.posting_count + (r.posting_count === 1 ? ' posting' : ' postings');
    count.className = r.invariant_held ? 'held' : 'broken';
    header.append(label, count);
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    const fill = document.createElementNS(svg.namespaceURI, 'rect');
    svg.setAttribute('aria-hidden', 'true');
    fill.setAttribute('width', 100 * r.from_balance / (r.from_balance + r.to_balance) + '%');
    fill.setAttribute('height', '100%');
    svg.append(fill);
    const values = document.createElement('div');
    values.className = 'labels';
    for (const value of ['Sender ' + fmt(r.from_balance), 'Recipient ' + fmt(r.to_balance)]) {
      const field = document.createElement('span');
      field.textContent = value;
      values.append(field);
    }
    box.append(header, svg, values);
    return box;
  }
  cut.addEventListener('click', () => runCut(seedOf() ?? lastSeed, true));
  finish.addEventListener('click', () => runCut(seedOf() ?? lastSeed, true, true));
  text(trial, 'Loading the payment ledger…');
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
    clearTimeout(startup);
    worker?.terminate();
    for (const pending of waiting.values()) pending.reject(new Error(why));
    waiting.clear();
    text(trial, offline);
    text($('rcLive'), ' · live: n/a');
    buttons();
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
        text(trial, 'Cut power during a transfer of 250. Does the retry move the money twice?');
        buttons();
        if (pending) { const p = pending; pending = null; runCut(p.seed, p.compare, p.complete); }
        else runCut(42, true);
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
  let lastSeed = 42, lastComplete = false;
  function seedOf() {
    const n = seedIn.valueAsNumber;
    return Number.isInteger(n) && n >= 0 && n <= 0xffffffff ? n : null;
  }
  async function runCut(seed, both, complete = false) {
    if (busy) return;
    busy = true;
    buttons();

    text(cut.querySelector('span'), 'Retrying…');
    text(trial, complete ? 'Finishing both writes…' : 'Power cut. Retrying the transfer…');
    lastSeed = seed;
    seedIn.value = seed; compare.checked = both;
    syncReset();
    text(cutOut, (complete ? 'Completing the write at seed ' : 'Cutting power at seed ') + seed + '…');
    try {
      const out = [];
      /* Hirsel runs last, so the live machine the fence attacks query is the durable one. */
      for (const mode of both ? ['naive', 'hirsel'] : ['hirsel']) out.push(await ask({kind: complete ? 'finish_write' : 'cut_power', seed, mode}));
      tbody.replaceChildren(...out.map(row));
      const h = out[out.length - 1], n = out.length > 1 ? out[0] : null;
      lastComplete = complete;
      if (!chart.isConnected) $('balances').replaceWith(chart);
      chart.replaceChildren(...out.map(comparison));
      text(cut.querySelector('span'), 'Cut power');
      text(trial, !n ? 'After retry, Hirsel recorded ' + h.posting_count + ' posting.' :
        n.posting_count === 2 && h.invariant_held ? 'Both ledgers total 1,500. The first writer lost the receipt and paid twice. Hirsel discarded the torn write and posted once on retry.' :
        n.invariant_held && h.invariant_held ? 'Both receipts survived. Each writer recognised the retry and paid once.' : 'The payment check failed. Inspect the ledger below.');
      text($('cutCap'), 'Seed ' + seed + (complete ? ', complete write' : ', interrupted write') + ', live in this tab');
      text(cutOut, (n ? 'Naive posted the 250 transfer ' + n.posting_count + ' times (balances ' +
          fmt(n.from_balance) + ' / ' + fmt(n.to_balance) + '); ' : '') +
        'Hirsel posted it ' + (h.posting_count === 1 ? 'once' : h.posting_count + ' times') +
        ' (balances ' + fmt(h.from_balance) + ' / ' + fmt(h.to_balance) + ') and recovered in ' +
        fmt(h.step_count) + ' Wasm steps' + (n ? ' (naive ' + fmt(n.step_count) + ').' : '.'));
    } catch (e) {
      text(cut.querySelector('span'), 'Retry cut');
      if (ready) text(trial, 'The run failed. Open the ledger for details or try again.');
      text(cutOut, 'The cut failed: ' + e.message);
    } finally {
      busy = false;
      buttons();
    }
  }
  cutBtn.addEventListener('click', () => {
    if (busy) return;
    const seed = seedOf();
    if (seed === null) {
      seedIn.value = lastSeed;
      syncReset();
      seedIn.focus();
      return text(cutOut, 'Enter a whole number from 0 to 4294967295. Restored seed ' + lastSeed + '.');
    }
    runCut(seed, compare.checked);
  });
  function syncReset() {
    replayBtn.hidden = seedOf() === 42 && compare.checked;
  }
  seedIn.addEventListener('input', syncReset);
  compare.addEventListener('change', syncReset);
  syncReset();
  replayBtn.addEventListener('click', () => runCut(42, true));

  function replayLink() {
    const u = new URL('/gallery/journal/', location.href);
    u.searchParams.set('replay', String(seedOf() ?? lastSeed));
    if (lastComplete) u.searchParams.set('write', 'full');
    if (!compare.checked) u.searchParams.set('naive', '0');
    return u.href;
  }
  $('stageLink').addEventListener('click', e => {
    const button = e.currentTarget;
    const mark = state => text(button, state === 'copied' ? 'Link copied' : state === 'failed' ? 'Retry copy' : 'Copy replay link');
    button.dispatchEvent(new CustomEvent('hirsel:copy', {bubbles: true, detail: {text: replayLink(), mark}}));
  });

  const params = new URLSearchParams(location.search);
  if (params.has('replay')) {
    const n = params.get('replay').trim() ? Number(params.get('replay')) : NaN;
    if (Number.isInteger(n) && n >= 0 && n <= 0xffffffff) {
      pending = {seed: n, complete: params.get('write') === 'full', compare: params.get('naive') !== '0'};
      seedIn.value = n; compare.checked = pending.compare;
      syncReset();
      const to = matchMedia('(max-width:1120px)').matches ? $('atkCut') : stage;
      requestAnimationFrame(() => to.scrollIntoView({behavior: 'instant', block: 'start'}));
    }
  }

  /* ---- Attack the fence ----------------------------------------------------------------- */
  netBtn.addEventListener('click', async () => {
    netOut.hidden = false;
    const line = netOut.querySelector('.ln.no');
    if (line && !motion.matches) { line.classList.remove('struck'); void line.offsetWidth; line.classList.add('struck'); }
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
    busy = true; buttons();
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
      buttons();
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
    const source = stage.querySelector('.stage-src pre');
    const start = lines[a - 1];
    if (start && source) source.scrollTo({top: start.offsetTop - source.clientHeight * .2, behavior: motion.matches ? 'instant' : 'smooth'});
    const name = box.querySelector('.sv').textContent;
    text(stackOut, name + ' goes: lines ' + (a === b ? a : a + '-' + b) + ' of src/place.hirsel. ' + box.dataset.seam);
  });
})();
