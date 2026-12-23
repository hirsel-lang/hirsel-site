/* The Gallery journal (#stage): shows what the build recorded when it cut power at each byte of a
   payment's last write (examples/home-stage), and runs the fence attacks in
   /home-stage/home-stage-worker.js. The page prints the cut after byte 42; this script shows the
   others. Links are `/gallery/journal/?byte=<n>` (plus `&naive=0` for Hirsel alone). */
(() => {
  const stage = document.getElementById('stage');
  if (!stage) return;
  const $ = id => document.getElementById(id);
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const byteIn = $('stageByte'), byteOut = $('stageByteAt'), compare = $('stageCompare');
  const loopBtn = $('fenceLoop'), netBtn = $('fenceNet');
  const cutOut = $('cutOut'), fenceOut = $('fenceOut'), stackOut = $('stackOut'), netOut = $('fenceNetOut');
  const lines = stage.querySelectorAll('.stage-src .ln');
  const fmt = n => Number(n).toLocaleString('en-US');
  const text = (el, s) => { if (el) el.textContent = s; };
  let ready = false, busy = false, seq = 0, shorter = Number(byteIn.max);
  const waiting = new Map();

  const finish = $('finishWrite'), trial = $('trialText'), cut = $('interrupt'), panel = $('workbench'), summary = $('ledger');
  const offline = 'The live demo is unavailable. Open the ledger for the recorded run.';
  function reveal() {
    if (['#stage', '#atkCut', '#stageSrc'].includes(location.hash)) panel.open = true;
  }
  reveal();
  if (new URLSearchParams(location.search).has('byte')) panel.open = true;
  addEventListener('hashchange', reveal);
  summary.addEventListener('click', () => {
    if (!panel.open) requestAnimationFrame(() => {
      if (panel.open) summary.scrollIntoView({block: 'start', behavior: motion.matches ? 'instant' : 'smooth'});
    });
  });
  function buttons() {
    for (const b of [cut, finish, loopBtn]) {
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
    count.textContent = r.postings + (r.postings === 1 ? ' posting' : ' postings');
    count.className = r.held ? 'held' : 'broken';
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
  // Any byte before the shorter write ends, so that both writers are interrupted.
  cut.addEventListener('click', () => showCut(1 + Math.floor(Math.random() * (shorter - 1)), true));
  finish.addEventListener('click', () => showCut(Number(byteIn.max), true));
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
    text(cutOut, 'The live stage could not start here (' + why + '). The table shows the recorded cut after byte 42.');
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
        showCut(byteIn.valueAsNumber, compare.checked);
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
    cell(tr, 'th', r.mode === 'naive' ? 'Naive' : 'Hirsel');
    cell(tr, 'td', r.byte === r.bytes ? 'all ' + r.bytes + ' bytes written' : 'after byte ' + r.byte + ' of ' + r.bytes, 'cut');
    cell(tr, 'td', String(r.found), 'found').className = 'num';
    cell(tr, 'td', String(r.postings), 'postings').className = 'num';
    const v = document.createElement('span');
    v.className = r.held ? 'verdict held' : 'verdict broken';
    v.textContent = r.held ? 'PAID ONCE' : 'PAID TWICE';
    cell(tr, 'td', v, 'verdict');
    return tr;
  }
  async function showCut(byte, both) {
    if (busy) return;
    busy = true;
    buttons();
    byteIn.value = byte; compare.checked = both;
    text(byteOut, byte);
    try {
      const out = [];
      for (const mode of both ? ['naive', 'hirsel'] : ['hirsel']) out.push(await ask({kind: 'cut', byte, mode}));
      tbody.replaceChildren(...out.map(row));
      const h = out[out.length - 1], n = out.length > 1 ? out[0] : null;
      if (n) shorter = Math.min(n.bytes, h.bytes);
      if (!chart.isConnected) $('balances').replaceWith(chart);
      chart.replaceChildren(...out.map(comparison));
      const whole = h.byte === h.bytes;
      text(trial, (whole ? 'Both writes finished. ' : 'Power cut after byte ' + byte + '. ') + (
        !n ? 'After the retry, Hirsel had paid once.' :
        !n.held ? 'The first writer had paid but lost the receipt, so the retry paid again. Hirsel paid once.' :
        whole ? 'Each writer recognised the retry and paid once.' :
        'The separate receipt is a shorter write and had already finished, so both writers paid once.'));
      text($('cutCap'), whole ? 'Complete write' : 'Power cut after byte ' + byte);
      text(cutOut, out.map(r => (r.mode === 'naive' ? 'Naive' : 'Hirsel') + ' found ' + r.found +
        (r.found === 1 ? ' posting' : ' postings') + ' after the restart and had ' + r.postings +
        ' after the retry (balances ' + fmt(r.from_balance) + ' and ' + fmt(r.to_balance) + ').').join(' '));
    } catch (e) {
      if (ready) text(trial, 'The result could not be shown. Try again.');
      text(cutOut, 'The result could not be shown: ' + e.message);
    } finally {
      busy = false;
      buttons();
      // The slider may have moved while the result was on its way.
      if (ready && (byteIn.valueAsNumber !== byte || compare.checked !== both)) showCut(byteIn.valueAsNumber, compare.checked);
    }
  }
  const update = () => { text(byteOut, byteIn.value); if (ready) showCut(byteIn.valueAsNumber, compare.checked); };
  byteIn.addEventListener('input', update);
  compare.addEventListener('change', update);

  $('stageLink').addEventListener('click', e => {
    const button = e.currentTarget;
    const link = new URL('/gallery/journal/', location.href);
    link.searchParams.set('byte', byteIn.value);
    if (!compare.checked) link.searchParams.set('naive', '0');
    const mark = state => text(button, state === 'copied' ? 'Link copied' : state === 'failed' ? 'Retry copy' : 'Copy link');
    button.dispatchEvent(new CustomEvent('hirsel:copy', {bubbles: true, detail: {text: link.href, mark}}));
  });

  const params = new URLSearchParams(location.search);
  if (/^\d+$/.test(params.get('byte') ?? '')) {
    byteIn.value = params.get('byte'); compare.checked = params.get('naive') !== '0';
    text(byteOut, byteIn.value);
    const to = matchMedia('(max-width:1120px)').matches ? $('atkCut') : stage;
    requestAnimationFrame(() => to.scrollIntoView({behavior: 'instant', block: 'start'}));
  }

  /* ---- Attack the fence ----------------------------------------------------------------- */
  netBtn.addEventListener('click', async () => {
    netOut.hidden = false;
    const line = netOut.querySelector('.ln.no');
    if (line && !motion.matches) { line.classList.remove('struck'); void line.offsetWidth; line.classList.add('struck'); }
    try {
      const r = await ask({kind: 'attack_fence', attack: 'cap1'});
      text(netOut.querySelector('.fence-err'), r.stderr);
      text(fenceOut, 'Refused at compile time: authority = [] ceiling, exit ' + r.exit_code + '. The pure package never got a binary.');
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
      text(fenceOut, r.fault + ' after ' + fmt(r.step_count) + ' steps. The module still answers: a second call stopped at step ' +
        fmt(r.again) + ' too.');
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
