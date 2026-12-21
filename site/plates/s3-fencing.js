/* Field Plate: s3-fencing. Three steps, two systems. Host A holds the write role and pauses (a
   long GC, a frozen VM); Host B takes over; Host A wakes and sends the write it had in flight. A
   clock lease lets that stale write land, so two writers commit. A Bucket Place moves the head by
   compare-and-swap on its ETag, so Host A's PUT carries the old ETag, gets 412, and Host A stops
   as Fenced(epoch 2). Loaded only where the plate is used; the static drawing stays on failure. */
(() => {
  'use strict';
  const NAME = 's3-fencing';
  const NS = 'http://www.w3.org/2000/svg';
  const h = (tag, attrs, ...kids) => {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v == null || v === false) continue;
      if (k === 'text') e.textContent = v; else e.setAttribute(k, v === true ? '' : String(v));
    }
    e.append(...kids);
    return e;
  };
  const s = (tag, attrs, text) => {
    const e = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs || {})) if (v != null) e.setAttribute(k, String(v));
    if (text != null) e.textContent = text;
    return e;
  };
  const code = t => h('code', {text: t});

  const STEPS = ['Pause Host A', 'Host B claims head (epoch 2)', 'Wake Host A'];
  const MODES = [
    {key: 'lease', label: 'Clock lease'},
    {key: 'cas', label: 'Hirsel Bucket Place'},
  ];

  // What each system looks like after `step` steps. `a`/`b` describe hosts, `mid` the store.
  function scene(mode, step) {
    const lease = mode === 'lease';
    const st = {
      a: {state: 'writer', note: lease ? 'holds lease to t=30s' : 'head epoch 1'},
      b: {state: 'standby', note: 'waiting'},
      mid: lease ? ['lease: Host A', 'expires t=30s', 'last write: A'] : ['head', 'epoch 1 · holder A', 'ETag e1'],
      arrow: null, bad: false, good: false,
    };
    if (step >= 1) st.a = {state: 'paused', note: lease ? 'GC pause, clock frozen' : 'paused, holds epoch 1'};
    if (step >= 2) {
      st.b = {state: 'writer', note: lease ? 'took the lease' : 'claimed epoch 2'};
      st.mid = lease ? ['lease: Host B', 'expires t=62s', 'last write: B'] : ['head', 'epoch 2 · holder B', 'ETag e2'];
      st.arrow = {from: 'b', label: lease ? 'lease expired, take it' : 'PUT head If-Match: e1', ok: true};
    }
    if (step >= 3) {
      if (lease) {
        st.a = {state: 'writer', note: 'lease looks valid', bad: true};
        st.mid = ['lease: Host B', 'expires t=62s', 'last write: A (stale)'];
        st.arrow = {from: 'a', label: 'PUT order/41 (lands)', ok: false};
        st.bad = true;
      } else {
        st.a = {state: 'fenced', note: 'Fenced(epoch 2), stops', bad: true};
        st.arrow = {from: 'a', label: 'PUT head If-Match: e1', reply: '412 Precondition Failed', ok: false};
        st.good = true;
      }
    }
    return st;
  }

  const LOG = {
    lease: [
      ['Host A pauses for 40 s. Its clock is frozen, so its lease still looks valid to it.'],
      ['The lease times out on the store. Host B takes it and starts writing.'],
      [h('span', {class: 'bad', text: 'Split brain.'}), ' Host A wakes and its in-flight write lands on top of Host B. Two writers committed; nothing refused either one.'],
    ],
    cas: [
      ['Host A pauses. Head is epoch 1, holder A, ETag e1.'],
      ['Host B swaps head to epoch 2 with ', code('If-Match: e1'), '. The ETag is now e2.'],
      ['Host A wakes and sends ', code('PUT head If-Match: e1'), '. The store answers ', h('span', {class: 'bad', text: '412'}), ', and Host A stops as ', h('span', {class: 'bad', text: 'Fenced(epoch 2)'}), '. ', h('span', {class: 'ok', text: 'No stale write lands.'})],
    ],
  };

  function build(live) {
    let mode = 'cas', step = 0;
    const root = h('div', {class: 'pl'});
    const seg = h('div', {class: 'pl-seg', role: 'group', 'aria-label': 'System'});
    const modeBtns = MODES.map(m => {
      const b = h('button', {type: 'button', class: 'pl-btn', 'aria-pressed': 'false', text: m.label});
      b.addEventListener('click', () => { mode = m.key; step = 0; draw(); });
      b.dataset.mode = m.key;
      return b;
    });
    seg.append(...modeBtns);
    const ctl1 = h('div', {class: 'pl-ctl'}, h('span', {class: 'pl-lab', text: 'System'}), seg);
    const stepBtns = STEPS.map((label, i) => {
      const b = h('button', {type: 'button', class: 'pl-btn', text: `${i + 1}. ${label}`});
      b.addEventListener('click', () => { step = i + 1; draw(); });
      return b;
    });
    const reset = h('button', {type: 'button', class: 'pl-btn', text: 'Reset'});
    reset.addEventListener('click', () => { step = 0; draw(); });
    const ctl2 = h('div', {class: 'pl-ctl', role: 'group', 'aria-label': 'Steps'}, ...stepBtns, reset);
    const svg = s('svg', {class: 'pl-svg', role: 'img'});
    const log = h('ol', {class: 'pl-log', 'aria-live': 'polite'});
    const out = h('p', {class: 'pl-out', role: 'status'});
    root.append(ctl1, ctl2, svg, log, out);
    live.append(root);

    let W = 0;
    function host(x, y, w, name, hs) {
      const g = s('g', {class: hs.bad ? 'no' : null});
      const cls = hs.bad ? 'box red' : hs.state === 'writer' ? 'box red' : hs.state === 'paused' ? 'box dash' : hs.state === 'standby' ? 'box faint' : 'box';
      g.append(s('rect', {x, y, width: w, height: 64, rx: 8, class: cls}));
      g.append(s('text', {x: x + 12, y: y + 22, class: 'b'}, name));
      g.append(s('text', {x: x + w - 12, y: y + 22, 'text-anchor': 'end', class: hs.bad || hs.state === 'writer' ? 'r b' : 'm'}, hs.state));
      g.append(s('text', {x: x + 12, y: y + 46, class: hs.bad ? 'r' : 'm'}, hs.note));
      svg.append(g);
    }
    function draw() {
      W = Math.max(300, Math.round(svg.parentNode.clientWidth));
      const st = scene(mode, step);
      const narrow = W < 600;
      let H, A, B, M;
      if (narrow) {
        // stacked: Host A, store, Host B
        A = {x: 0, y: 0, w: W}; M = {x: 0, y: 128, w: W}; B = {x: 0, y: 284, w: W};
        H = 350;
      } else {
        const hw = Math.min(210, Math.floor(W * 0.27));
        A = {x: 0, y: 30, w: hw}; B = {x: W - hw, y: 30, w: hw};
        M = {x: Math.round(W / 2 - 110), y: 0, w: 220};
        H = 140;
      }
      svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
      svg.setAttribute('width', W);
      svg.setAttribute('height', H);
      svg.replaceChildren();
      host(A.x, A.y, A.w, 'Host A', st.a);
      host(B.x, B.y, B.w, 'Host B', st.b);
      const mh = narrow ? 92 : 124;
      const store = s('g', {class: st.bad ? 'no' : null});
      store.append(s('rect', {x: M.x, y: M.y, width: M.w, height: mh, rx: 8, class: st.bad ? 'box red' : 'box tint'}));
      store.append(s('text', {x: M.x + 12, y: M.y + 20, class: 'm'}, mode === 'lease' ? 'object store + lease' : 'bucket'));
      st.mid.forEach((ln, i) => {
        const stale = st.bad && i === 2;
        store.append(s('text', {x: M.x + 12, y: M.y + (narrow ? 42 : 50) + i * (narrow ? 19 : 24), class: stale ? 'r b' : i === 0 ? 'b' : ''}, ln));
      });
      svg.append(store);
      // the message in flight
      if (st.arrow) {
        const fromA = st.arrow.from === 'a';
        const red = !st.arrow.ok;
        const cls = 'edge red';
        const msg = s('g', {class: red ? 'no' : null});
        let x1, y1, x2, y2, lx, ly, anchor;
        if (narrow) {
          const x = Math.round(W * 0.8);
          if (fromA) { x1 = x; y1 = 64; x2 = x; y2 = 126; } else { x1 = x; y1 = 282; x2 = x; y2 = 222; }
          lx = x - 14; ly = fromA ? 100 : 256; anchor = 'end';
        } else {
          const y = A.y + 32;
          if (fromA) { x1 = A.x + A.w; x2 = M.x - 2; } else { x1 = B.x; x2 = M.x + M.w + 2; }
          y1 = y2 = y;
          // labels sit under the sending host, clear of the store box
          lx = fromA ? A.x + 2 : B.x + B.w - 2; ly = A.y + 86; anchor = fromA ? 'start' : 'end';
        }
        msg.append(s('line', {x1, y1, x2, y2, class: cls}));
        const tip = narrow ? (fromA ? `M${x2 - 6} ${y2 - 9}L${x2} ${y2}L${x2 + 6} ${y2 - 9}` : `M${x2 - 6} ${y2 + 9}L${x2} ${y2}L${x2 + 6} ${y2 + 9}`)
          : (fromA ? `M${x2 - 9} ${y2 - 6}L${x2} ${y2}L${x2 - 9} ${y2 + 6}` : `M${x2 + 9} ${y2 - 6}L${x2} ${y2}L${x2 + 9} ${y2 + 6}`);
        msg.append(s('path', {d: tip, class: cls}));
        msg.append(s('text', {x: lx, y: ly, 'text-anchor': anchor, class: 'r'}, st.arrow.label));
        // the store's refusal back to Host A
        if (st.arrow.reply) msg.append(s('text', {x: lx, y: ly + 18, 'text-anchor': anchor, class: 'r b'}, st.arrow.reply));
        svg.append(msg);
      }
      svg.setAttribute('aria-label', `${mode === 'lease' ? 'Clock lease' : 'Bucket Place'}, step ${step} of 3: Host A ${st.a.state}, Host B ${st.b.state}, store shows ${st.mid.join(', ')}.`);

      modeBtns.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.mode === mode)));
      stepBtns.forEach((b, i) => { b.disabled = i !== step; });
      reset.disabled = step === 0;
      log.replaceChildren(...LOG[mode].slice(0, step).map(parts => h('li', {}, ...parts.map(p => typeof p === 'string' ? p : p.cloneNode(true)))));
      if (step < 3) {
        out.replaceChildren(step === 0 ? 'Step through the takeover. Then switch systems and run it again.' : `Step ${step} of 3.`);
      } else if (mode === 'lease') {
        out.replaceChildren(h('span', {class: 'bad', text: 'Split brain: Host A’s stale write lands.'}), ' A lease trusts every host’s clock.');
      } else {
        out.replaceChildren(h('span', {class: 'bad', text: 'Fenced(epoch 2).'}), ' The store compares ETags, not clocks, so a writer that slept cannot commit. ', h('span', {class: 'ok', text: 'Head stays at epoch 2.'}));
      }
    }

    draw();
    let queued = false;
    new ResizeObserver(() => {
      if (queued) return;
      queued = true;
      requestAnimationFrame(() => { queued = false; if (Math.round(svg.parentNode.clientWidth) !== W) draw(); });
    }).observe(root);
  }

  for (const fig of document.querySelectorAll(`figure.field-plate[data-plate="${NAME}"]`)) {
    const live = fig.querySelector('.plate-live');
    if (!live || fig.classList.contains('pl-on')) continue;
    live.hidden = false;
    try {
      build(live);
      fig.classList.add('pl-on');
    } catch {
      live.replaceChildren();
      live.hidden = true;
    }
  }
})();
