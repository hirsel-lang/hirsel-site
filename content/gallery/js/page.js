// /gallery/js/: the playground and the source tabs.
// js-worker.js owns compute.wasm and makes every js.evaluate call. This script holds the editor and
// the budgets, posts one run at a time, and draws what the worker returns. It never runs your code.
(() => {
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  // ---- Source tabs --------------------------------------------------------------------------
  const tabs = $$('.ct-bar [role="tab"]');
  const foot = $('#ctFoot a');
  function selectTab(tab, focus) {
    for (const t of tabs) {
      const on = t === tab;
      t.setAttribute('aria-selected', String(on));
      t.tabIndex = on ? 0 : -1;
      document.getElementById(t.getAttribute('aria-controls')).hidden = !on;
    }
    if (foot) {
      const file = tab.firstChild.textContent.trim();
      foot.href = foot.href.replace(/(\/blob\/[0-9a-f]+\/).*$/, `$1${file}`);
      foot.textContent = `${file} on GitHub`;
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

  // ---- The playground -----------------------------------------------------------------------
  const stage = $('#stage');
  if (!stage) return;
  const PRESETS = [
    {id: "closures", source: "// Closures keep their own environment; functions are ordinary values.\nconst counter = (start = 0) => {\n  let n = start;\n  return { next: () => ++n, peek: () => n };\n};\nconst compose = (...fns) => (x) => fns.reduceRight((v, f) => f(v), x);\n\nconst ids = counter(100);\nconst tag = compose((s) => `#${s}`, (n) => n.toString(16));\nconst issued = [ids.next(), ids.next(), ids.next()].map(tag);\n\nconsole.log(\"issued\", ids.peek() - 100, \"ids\");\nissued\n"},
    {id: "typescript", source: "// TypeScript runs directly: types are parsed and erased, no transpiler.\nenum Tier { Free = \"free\", Pro = \"pro\", Team = \"team\" }\ninterface Account { id: string; balance: number; tier: Tier }\ntype Result<T, E = string> = { ok: true; value: T } | { ok: false; error: E };\n\nfunction withdraw<A extends Account>(acct: A, amount: number): Result<A> {\n  if (amount <= 0) return { ok: false, error: \"amount must be positive\" };\n  if (acct.balance < amount) return { ok: false, error: `insufficient funds in ${acct.id}` };\n  return { ok: true, value: { ...acct, balance: acct.balance - amount } };\n}\n\nclass Ledger<T extends Account> {\n  private rows: T[] = [];\n  constructor(public readonly name: string) {}\n  add(row: T): this { this.rows.push(row); return this; }\n  total(): number { return this.rows.reduce((sum, r) => sum + r.balance, 0); }\n}\n\nconst acct: Account = { id: \"acct_1\", balance: 120, tier: Tier.Pro };\nconst attempts = [withdraw(acct, 50), withdraw(acct, 500), withdraw(acct, -1)];\nconst ledger = new Ledger(\"main\");\nfor (const r of attempts) if (r.ok) ledger.add(r.value);\n\n({\n  ledger: ledger.name,\n  total: ledger.total(),\n  tier: acct.tier,\n  errors: attempts.filter((r) => !r.ok).map((r) => (r as { error: string }).error),\n})\n"},
    {id: "pipeline", source: "// Parse, reshape, group, and serialize: plain data in, plain JSON out.\nconst raw = `[\n  {\"city\": \"Lisbon\",    \"temps\": [14, 17, 21, 19]},\n  {\"city\": \"Oslo\",      \"temps\": [-3, 2, 6, 1]},\n  {\"city\": \"Singapore\", \"temps\": [27, 28, 31, 29]},\n  {\"city\": \"Denver\",    \"temps\": [2, 11, 19, 8]},\n  {\"city\": \"Cape Town\", \"temps\": [16, 21, 25, 18]}\n]`;\n\nconst rows = JSON.parse(raw).map(({ city, temps }) => ({\n  city,\n  mean: Math.round((temps.reduce((a, b) => a + b, 0) / temps.length) * 10) / 10,\n  range: Math.max(...temps) - Math.min(...temps),\n}));\n\nconst ranked = rows.toSorted((a, b) => b.mean - a.mean);\nconst bands = Object.groupBy(ranked, (r) => (r.mean >= 20 ? \"warm\" : r.mean >= 10 ? \"mild\" : \"cold\"));\n\nconsole.log(`${rows.length} cities, widest range: ${ranked.toSorted((a, b) => b.range - a.range)[0].city}`);\nObject.fromEntries(Object.entries(bands).map(([band, list]) => [band, list.map((r) => r.city)]))\n"},
    {id: "loop", source: "// No watchdog thread or timer: the VM bills every instruction\n// and stops at the step budget with a typed LimitError.\nlet spins = 0;\nwhile (true) {\n  spins++;\n}\n"},
    {id: "memory", source: "// Each turn doubles the string. Allocations are charged before\n// they happen, so the run stops before memory is spent.\nlet s = \"hirsel\";\nfor (;;) {\n  s = s + s;\n  console.log(s.length, \"chars\");\n}\n"},
    {id: "recursion", source: "// Depth counts frames: the script plus each call.\n// At 64, depth(62) fits (63 calls); depth(63) exceeds the limit.\nfunction depth(n) {\n  return n === 0 ? 0 : 1 + depth(n - 1);\n}\n\nconsole.log(\"depth(62) =\", depth(62));\ndepth(63)\n"},
  ];
  const WASM_BYTES = 7496096;
  const SOURCE_MAX = 8192;

  // Each slider picks from a short ladder of round values. The VM accepts depth 1..64. The page
  // keeps charged_bytes at or under 512 KiB: at js@d5fe58e a heap collection above that costs more
  // steps than one evaluate poll grants, so the run would end with Steps, not ChargedBytes.
  const KiB = 1024, MiB = 1024 * KiB;
  const LADDER = {
    steps: [1e3, 2e3, 5e3, 1e4, 2e4, 5e4, 1e5, 2e5, 5e5, 1e6, 2e6, 5e6],
    bytes: [64, 96, 128, 192, 256, 384, 512].map(n => n * KiB),
    hsteps: [1e6, 2e6, 5e6, 1e7, 2e7, 5e7, 1e8, 2e8, 5e8, 1e9, 2e9],
    hbytes: [64 * KiB, 128 * KiB, 256 * KiB, 512 * KiB, MiB, 2 * MiB, 4 * MiB, 8 * MiB, 16 * MiB, 32 * MiB, 64 * MiB, 128 * MiB, 256 * MiB],
  };
  const DEFAULTS = {steps: 5e5, bytes: 256 * KiB, depth: 64, hsteps: 2e9, hbytes: 64 * MiB};

  const el = {
    status: $('#ckStatus span'), bar: $('#jpLoadBar'),
    src: $('#jpSrc'), gut: $('#jpGut'), bytes: $('#jpBytes'), run: $('#bRun'), stop: $('#bStop'),
    out: $('#jpOut'), empty: $('#jpEmpty'), emptyMsg: $('#jpEmptyMsg'), res: $('#jpRes'), v: $('#jpV'), ms: $('#jpMs'),
    mSteps: $('#mSteps'), mBytes: $('#mBytes'),
    err: $('#jpErr'), errBody: $('#jpErrBody'), val: $('#jpVal'), valN: $('#jpValN'), valBody: $('#jpValBody'),
    log: $('#jpLog'), logN: $('#jpLogN'), logBody: $('#jpLogBody'), det: $('#jpDet'), defaults: $('#bDefaults'),
    advHint: $('#jpAdvHint'),
  };
  const sliders = {
    steps: [$('#sSteps'), $('#oSteps')], bytes: [$('#sBytes'), $('#oBytes')], depth: [$('#sDepth'), $('#oDepth')],
    hsteps: [$('#sHSteps'), $('#oHSteps')], hbytes: [$('#sHBytes'), $('#oHBytes')],
  };
  const presetBtns = $$('.jp-p[data-preset]');
  const enc = new TextEncoder();
  const esc = s => String(s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
  const fmt = n => Number(n).toLocaleString('en-US');
  const r1 = n => Math.round(n * 10) / 10;
  const bytesLabel = n => (n >= MiB ? `${fmt(r1(n / MiB))} MiB` : n >= KiB ? `${fmt(r1(n / KiB))} KiB` : `${fmt(n)} B`);
  const short = n => (n >= 1e9 ? `${fmt(n / 1e9)}B` : n >= 1e6 ? `${fmt(n / 1e6)}M` : n >= 1e3 ? `${fmt(n / 1e3)}k` : fmt(n));

  if (/Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent)) {
    const mod = $('.jp-keys .mod');
    if (mod) mod.textContent = '⌘';
  }

  // ---- Budgets ------------------------------------------------------------------------------
  function sliderValue(key) {
    const [input] = sliders[key];
    return key === 'depth' ? Number(input.value) : LADDER[key][Number(input.value)];
  }
  function paintHostHint() {
    if (!el.advHint) return;
    const hs = sliderValue('hsteps'), hb = sliderValue('hbytes');
    el.advHint.textContent = `${short(hs)} steps · ${bytesLabel(hb)}`;
    el.advHint.classList.toggle('changed', hs !== DEFAULTS.hsteps || hb !== DEFAULTS.hbytes);
  }
  function paintSlider(key) {
    const [input, output] = sliders[key];
    const value = sliderValue(key);
    output.textContent = key === 'depth' ? `${value} frames` : key === 'bytes' || key === 'hbytes' ? bytesLabel(value) : fmt(value);
    input.setAttribute('aria-valuetext', output.textContent);
    const span = Number(input.max) - Number(input.min);
    input.style.setProperty('--fill', `${((Number(input.value) - Number(input.min)) / span) * 100}%`);
    if (key === 'hsteps' || key === 'hbytes') paintHostHint();
  }
  function setSlider(key, value) {
    const [input] = sliders[key];
    input.value = key === 'depth' ? String(value) : String(Math.max(0, LADDER[key].indexOf(value)));
    paintSlider(key);
  }
  function budgets() {
    return {
      cell: {steps: String(sliderValue('steps')), charged_bytes: String(sliderValue('bytes')), depth: sliderValue('depth')},
      invocation: {steps: String(sliderValue('hsteps')), bytes: String(sliderValue('hbytes'))},
    };
  }
  for (const key of Object.keys(sliders)) {
    setSlider(key, DEFAULTS[key]);
    sliders[key][0].addEventListener('input', () => paintSlider(key));
  }
  el.defaults.addEventListener('click', () => { for (const key of Object.keys(sliders)) setSlider(key, DEFAULTS[key]); });

  // ---- Editor -------------------------------------------------------------------------------
  let badLine = 0, userActed = false, autoRan = false;
  function paintGutter() {
    const lines = el.src.value.split('\n').length;
    let html = '';
    for (let i = 1; i <= lines; i++) html += i === badLine ? `<span class="bad">${i}</span>` : `<span>${i}</span>`;
    el.gut.innerHTML = html;
    el.gut.scrollTop = el.src.scrollTop;
    const n = enc.encode(el.src.value).length;
    el.bytes.textContent = `${fmt(n)} / ${fmt(SOURCE_MAX)} B`;
    el.bytes.classList.toggle('over', n > SOURCE_MAX);
  }
  el.src.addEventListener('input', () => { userActed = true; badLine = 0; paintGutter(); for (const b of presetBtns) b.setAttribute('aria-pressed', 'false'); });
  el.src.addEventListener('scroll', () => { el.gut.scrollTop = el.src.scrollTop; });

  // Tab indents (Shift+Tab dedents) so code can be typed; Esc releases the next Tab to move focus.
  let tabEscapes = false;
  function replaceRange(start, end, text, selStart, selEnd) {
    el.src.setSelectionRange(start, end);
    if (!document.execCommand || !document.execCommand('insertText', false, text)) {
      el.src.setRangeText(text, start, end, 'end');
    }
    el.src.setSelectionRange(selStart, selEnd);
    el.src.dispatchEvent(new Event('input'));
  }
  el.src.addEventListener('keydown', e => {
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') { e.preventDefault(); userActed = true; run(); return; }
    if (e.key === 'Escape') { tabEscapes = true; return; }
    if (e.key !== 'Tab' || tabEscapes || e.altKey || e.ctrlKey || e.metaKey) { tabEscapes = false; return; }
    e.preventDefault();
    const {value, selectionStart: s, selectionEnd: t} = el.src;
    const lineStart = value.lastIndexOf('\n', s - 1) + 1;
    if (!e.shiftKey && s === t) { replaceRange(s, t, '  ', s + 2, s + 2); return; }
    const end = t > s && value[t - 1] === '\n' ? t - 1 : t;
    const block = value.slice(lineStart, end);
    const lines = block.split('\n');
    const next = e.shiftKey ? lines.map(l => l.replace(/^ {1,2}/, '')) : lines.map(l => `  ${l}`);
    const firstShift = next[0].length - lines[0].length;
    const joined = next.join('\n');
    replaceRange(lineStart, end, joined, Math.max(lineStart, s + firstShift), end + (joined.length - block.length));
  });
  el.src.addEventListener('blur', () => { tabEscapes = false; });

  function loadPreset(id) {
    const preset = PRESETS.find(p => p.id === id);
    if (!preset) return;
    for (const b of presetBtns) b.setAttribute('aria-pressed', String(b.dataset.preset === id));
    el.src.value = preset.source;
    el.src.scrollTop = 0;
    badLine = 0;
    paintGutter();
  }
  for (const b of presetBtns) {
    b.addEventListener('click', () => { userActed = true; loadPreset(b.dataset.preset); if (ready && !running) run(); else if (!ready) { pending = true; startWorker(); } });
  }

  // ---- Worker -------------------------------------------------------------------------------
  let worker = null, ready = false, running = null, nextId = 1;
  const history = new Map();

  function setStatus(state, text) {
    stage.dataset.ready = state;
    el.status.textContent = text;
  }
  function startWorker() {
    if (worker) return;
    ready = false;
    el.run.disabled = true;
    el.bar.style.width = '0%';
    setStatus('loading', 'loading compute.wasm…');
    worker = new Worker('/gallery/js/js-worker.js', {type: 'module'});
    worker.onmessage = ({data}) => {
      if (data.kind === 'progress') {
        el.bar.style.width = `${Math.min(100, (data.received / WASM_BYTES) * 100)}%`;
        setStatus('loading', data.compiling ? 'compiling compute.wasm…' : `loading compute.wasm · ${Math.round((data.received / WASM_BYTES) * 100)}%`);
      } else if (data.kind === 'ready') {
        ready = true;
        el.bar.style.width = '100%';
        el.run.disabled = false;
        setStatus('true', `ready · loaded in ${fmt(Math.round(data.loadMs))} ms`);
        if (pending) {
          pending = false;
          autoRan = true;
          run();
        } else if (!autoRan && !userActed) {
          autoRan = true;
          run();
        } else if (el.emptyMsg) {
          el.emptyMsg.textContent = 'Press Run or pick a preset.';
        }
      } else if (data.kind === 'fatal') {
        setStatus('fatal', `compute.wasm failed to load: ${data.message}`);
        if (el.emptyMsg) el.emptyMsg.textContent = `Could not load compute.wasm: ${data.message}`;
      } else if (running && data.id === running.id) {
        finish(data);
      }
    };
    worker.onerror = e => { setStatus('fatal', `worker failed: ${e.message || 'unknown error'}`); };
  }
  function stopWorker() {
    if (worker) worker.terminate();
    worker = null;
    ready = false;
  }

  // ---- Running ------------------------------------------------------------------------------
  let pending = false, stopTimer = 0;
  function run() {
    if (!ready) { pending = true; startWorker(); return; }
    if (running) return;
    const source = el.src.value;
    const b = budgets();
    running = {id: nextId++, source, budgets: b, started: performance.now()};
    worker.postMessage({kind: 'run', id: running.id, source, ...b});
    el.run.disabled = true;
    el.out.setAttribute('aria-busy', 'true');
    setStatus('running', 'running…');
    // A run that is still going after a moment can be stopped by terminating the worker.
    stopTimer = setTimeout(() => { if (running) el.stop.hidden = false; }, 250);
  }
  el.run.addEventListener('click', () => { userActed = true; run(); });
  el.stop.addEventListener('click', () => {
    if (!running) return;
    const elapsed = performance.now() - running.started;
    stopWorker();
    finish({stopped: true, ms: elapsed});
    startWorker();
  });

  function finish(data) {
    clearTimeout(stopTimer);
    const job = running;
    running = null;
    el.stop.hidden = true;
    el.out.setAttribute('aria-busy', 'false');
    if (ready) {
      el.run.disabled = false;
      setStatus('true', `ready · ${fmt(Math.round(data.ms))} ms`);
    }
    render(job, data);
  }

  function meter(node, used, budget, on, format) {
    node.classList.toggle('off', !on);
    node.classList.toggle('full', on && used >= budget);
    node.querySelector('b').textContent = on ? `${format(used)} / ${format(budget)}` : '—';
    node.querySelector('i').style.width = on ? `${Math.min(100, (used / budget) * 100)}%` : '0';
  }

  // JSON with light colouring: strings, numbers and literals, keys left in ink.
  function prettyJson(text) {
    let pretty;
    try { pretty = JSON.stringify(JSON.parse(text), null, 2); } catch { pretty = text; }
    return esc(pretty).replace(/(&quot;(?:[^&]|&(?!quot;))*?&quot;)(\s*:)?|\b(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?|true|false|null)\b|([{}\[\],])/g,
      (m, str, colon, lit, punct) => (str ? (colon ? `${str}<span class="p">:</span>` : `<span class="s">${str}</span>`) : lit ? `<span class="v">${lit}</span>` : `<span class="p">${punct}</span>`));
  }

  const LIMIT_TEXT = {
    Steps: 'Spent the step budget. Every instruction is charged before it runs.',
    ChargedBytes: 'Next allocation exceeds the memory budget. Strings, arrays, and objects are billed before allocation.',
    Depth: 'Next call exceeds the call-depth budget. Frames are counted before they push.',
    ResultBytes: 'Return value exceeds the 16 KiB JSON limit.',
    Source: 'Source exceeds the 8 KiB limit.',
  };
  function jumpTo(site) {
    el.src.focus();
    el.src.setSelectionRange(site.start_byte_char, Math.max(site.start_byte_char + 1, site.end_byte_char));
    const lineHeight = parseFloat(getComputedStyle(el.src).lineHeight) || 20;
    el.src.scrollTop = Math.max(0, (site.line - 3) * lineHeight);
  }
  // CellSite offsets are UTF-8 bytes; the textarea counts UTF-16 units.
  function charOffset(source, byteOffset) {
    let bytes = 0, i = 0;
    while (i < source.length && bytes < byteOffset) {
      const cp = source.codePointAt(i);
      bytes += cp < 0x80 ? 1 : cp < 0x800 ? 2 : cp < 0x10000 ? 3 : 4;
      i += cp > 0xffff ? 2 : 1;
    }
    return i;
  }

  function render(job, data) {
    el.empty.hidden = true;
    el.res.hidden = false;
    const cell = job.budgets.cell, inv = job.budgets.invocation;
    el.ms.textContent = `${fmt(Math.round(data.ms))} ms`;
    el.err.hidden = el.val.hidden = el.log.hidden = true;
    el.errBody.innerHTML = el.valBody.innerHTML = el.logBody.innerHTML = '';
    badLine = 0;

    if (data.stopped) {
      el.v.dataset.kind = 'stopped';
      el.v.textContent = 'Stopped';
      meter(el.mSteps, 0, Number(cell.steps), false, fmt);
      meter(el.mBytes, 0, Number(cell.charged_bytes), false, bytesLabel);
      el.det.innerHTML = 'Worker terminated mid-run; loading a fresh one. The page stayed responsive.';
      paintGutter();
      return;
    }
    if (data.kind === 'fault') {
      el.v.dataset.kind = 'refused';
      el.v.textContent = 'Loader refused call';
      el.err.hidden = false;
      el.errBody.innerHTML = `<div class="msg">${esc(data.message)}</div>`;
      meter(el.mSteps, 0, Number(cell.steps), false, fmt);
      meter(el.mBytes, 0, Number(cell.charged_bytes), false, bytesLabel);
      el.det.textContent = '';
      paintGutter();
      return;
    }
    if (data.host) {
      // The Hirsel compute ABI ended the call: invocationLimits, not the VM's cellLimits.
      const h = data.host;
      el.v.dataset.kind = 'refused';
      meter(el.mSteps, 0, Number(cell.steps), false, fmt);
      meter(el.mBytes, 0, Number(cell.charged_bytes), false, bytesLabel);
      el.err.hidden = false;
      if (h.tag === 'Failed') {
        const c = h.causes[0] || {};
        el.v.innerHTML = `Host limit <code>${esc(c.kind || 'Failed')}</code>`;
        const why = c.kind === 'OutOfTime'
          ? `Call spent all ${fmt(inv.steps)} host steps before reaching a result or the VM step budget.`
          : c.kind === 'Capacity'
            ? `Call requested ${fmt(c.requested)} B with ${fmt(c.available)} B left of its ${bytesLabel(Number(inv.bytes))} host budget.`
            : 'Hirsel compute ABI stopped the call.';
        el.errBody.innerHTML = `<div class="nm">invocationLimits · ${esc(c.kind || h.tag)}</div><p>${esc(why)} Raise host invocation limits to let VM budgets decide.</p>`;
      } else {
        el.v.innerHTML = `Host limit <code>${esc(h.tag)}</code>`;
        el.errBody.innerHTML = `<div class="msg">${esc(JSON.stringify(h))}</div>`;
      }
      el.det.textContent = '';
      paintGutter();
      return;
    }

    const usage = data.usage;
    const err = data.error;
    meter(el.mSteps, Number(usage.steps), Number(cell.steps), true, fmt);
    meter(el.mBytes, Number(usage.peak_bytes), Number(cell.charged_bytes), true, bytesLabel);
    if (!err) {
      el.v.dataset.kind = 'ok';
      el.v.textContent = 'Returned';
    } else if (err.kind === 'Limit') {
      el.v.dataset.kind = 'refused';
      el.v.innerHTML = `Refused <code>LimitError · ${esc(err.limit)}</code>`;
    } else {
      el.v.dataset.kind = 'error';
      el.v.innerHTML = `Threw <code>${esc(err.name)}</code>`;
    }
    if (err && err.kind === 'Limit' && err.limit === 'Steps') el.mSteps.classList.add('full');
    if (err && err.kind === 'Limit' && err.limit === 'ChargedBytes') el.mBytes.classList.add('full');

    if (err) {
      el.err.hidden = false;
      let html = `<div><span class="nm">${esc(err.name)}</span> <span class="msg">${esc(err.message)}</span></div>`;
      if (err.kind === 'Limit') {
        const budget = err.limit === 'Steps' ? `${fmt(cell.steps)} steps` : err.limit === 'ChargedBytes' ? bytesLabel(Number(cell.charged_bytes)) : err.limit === 'Depth' ? `${cell.depth} frames` : '';
        html += `<p>${esc(LIMIT_TEXT[err.limit] || 'A Code Mode resource limit was reached.')}${budget ? ` Budget: <b>${esc(budget)}</b>.` : ''}</p>`;
      }
      if (err.site) {
        const s = err.site;
        badLine = s.line;
        html += `<p>at <button type="button" class="at" data-site="0">line ${s.line}, column ${s.column}</button></p>`;
      }
      if (err.stack && err.stack.length) {
        html += `<ol>${err.stack.map(f => `<li>${esc(f.function || '(script)')} · ${f.site.line}:${f.site.column}${f.is_async ? ' · async' : ''}</li>`).join('')}</ol>`;
      }
      el.errBody.innerHTML = html;
      const at = $('.at', el.errBody);
      if (at) {
        const s = {...err.site, start_byte_char: charOffset(job.source, err.site.start_byte), end_byte_char: charOffset(job.source, err.site.end_byte)};
        at.addEventListener('click', () => jumpTo(s));
      }
    }
    if (data.value !== null) {
      el.val.hidden = false;
      el.valN.textContent = `${fmt(usage.result_bytes)} B JSON`;
      el.valBody.innerHTML = prettyJson(data.value);
    }
    if (data.logs.length) {
      el.log.hidden = false;
      el.logN.textContent = String(data.logs.length);
      el.logBody.innerHTML = data.logs.map(l => `<li class="${esc(l.level)}"><span class="lv">${esc(l.level)}</span><span class="tx">${esc(l.text)}</span></li>`).join('')
        + (data.truncation && data.truncation.logs ? '<li class="more">Output truncated at 64 entries / 8 KiB.</li>' : '');
    }

    // Determinism: the same source under the same budgets must charge exactly the same.
    const key = JSON.stringify([job.source, job.budgets]);
    const now = `${usage.steps}/${usage.peak_bytes}`;
    const before = history.get(key);
    history.set(key, now);
    el.det.innerHTML = `<b>${fmt(usage.steps)}</b> steps · <b>${fmt(usage.peak_bytes)} B</b> peak heap. `
      + (before === undefined
        ? 'Run again to confirm identical cost.'
        : before === now
          ? '<span class="same">Identical to previous run.</span>'
          : `Differs from previous run (${esc(before)}).`);
    paintGutter();
  }

  // ---- Start --------------------------------------------------------------------------------
  loadPreset('closures');
  // Load the module once the stage is near the viewport; a Run before that loads it at once.
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver(entries => {
      if (entries.some(e => e.isIntersecting)) { io.disconnect(); startWorker(); }
    }, {rootMargin: '200px'});
    io.observe(stage);
  } else {
    startWorker();
  }
})();
