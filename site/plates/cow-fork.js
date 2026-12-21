/* Field Plate: cow-fork. A copy-on-write B+tree of 4 KiB `Arc[Page]` nodes: one root, two
   branches, four leaves. Put Key copies the root-to-leaf path (3 pages) and shares the other 4
   with the previous version, whose root stays alive for any open snapshot. Mark Version records a
   `store.Position` label; ForkAt::Cut provisions a child Place from that exact version as a
   resealed copy with its own Store identity. Spill Cold Pack seals clean pages into a PAGE pack
   and turns their edges Cold; a later put that touches a cold page aborts, fetches, and reruns
   with the same result. Schematic sizes. Loaded only where the plate is used. */
(() => {
  'use strict';
  const NAME = 'cow-fork';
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

  // page index: 0 root, 1-2 branches, 3-6 leaves; parent of leaf i is branch 1 + ((i - 3) >> 1)
  const LABEL = ['root', 'a-m', 'n-z', 'a-f', 'g-m', 'n-s', 't-z'];
  const PUTS = [{key: 'b', leaf: 3}, {key: 'p', leaf: 5}, {key: 'h', leaf: 4}, {key: 'w', leaf: 6}];
  const path = leaf => [0, 1 + ((leaf - 3) >> 1), leaf];

  function build(live) {
    const st = {
      v: 1,
      pages: LABEL.map(() => ({v: 1, cold: false})),
      fresh: new Set(),
      ghost: null, // previous root's version and the branch it still shares
      puts: 0,
      mark: null,
      child: null,
      pack: null,
      last: null,
    };
    const root = h('div', {class: 'pl'});
    const mk = (label, fn) => { const b = h('button', {type: 'button', class: 'pl-btn', text: label}); b.addEventListener('click', fn); return b; };
    const bPut = mk('Put key', put), bMark = mk('Mark version', mark), bFork = mk('ForkAt::Cut', fork), bSpill = mk('Spill cold pack', spill), bReset = mk('Reset', reset);
    const ctl = h('div', {class: 'pl-ctl', role: 'group', 'aria-label': 'Store actions'}, bPut, bMark, bFork, bSpill, bReset);
    const svg = s('svg', {class: 'pl-svg', role: 'img'});
    const read = h('dl', {class: 'pl-read'});
    const out = h('p', {class: 'pl-out', role: 'status', 'aria-live': 'polite'});
    root.append(ctl, svg, read, out);
    live.append(root);

    function put() {
      const p = PUTS[st.puts % PUTS.length];
      const pp = path(p.leaf);
      const miss = pp.filter(i => st.pages[i].cold).map(i => LABEL[i]);
      st.ghost = {v: st.v, branch: pp[1] === 1 ? 2 : 1};
      st.v += 1;
      for (const i of pp) st.pages[i] = {v: st.v, cold: false};
      st.fresh = new Set(pp);
      st.puts += 1;
      st.last = {key: p.key, miss, copied: pp.length};
      const tail = miss.length
        ? [' The path touched cold ', ...miss.flatMap((m, k) => k ? [', ', code(m)] : [code(m)]), ': the attempt aborted, fetched those pages into a pin map, and reran. ', h('b', {text: 'Same result.'})]
        : [];
      say(['Put ', code(p.key), ` wrote v${st.v}: copied root, `, code(LABEL[pp[1]]), ' and ', code(LABEL[pp[2]]), ' (3 pages, 12 KiB) and shared the other 4 with v' + (st.v - 1) + '.', ...tail]);
    }
    function mark() {
      st.mark = st.v;
      st.fresh = new Set();
      say([code('store.mark_version'), ` labels v${st.v} as `, code('release'), '. The Position commits with the rows.']);
    }
    function fork() {
      if (st.mark == null) return;
      st.child = {v: st.mark};
      st.fresh = new Set();
      say([code('ForkAt::Cut'), ` provisions Place `, code('staging'), ` from v${st.mark}: a resealed copy under a new Store identity, with its own writer. Later parent writes never reach it.`]);
    }
    function spill() {
      const sealed = [];
      st.pages.forEach((p, i) => { if (i > 0 && !p.cold) { p.cold = true; sealed.push(LABEL[i]); } });
      st.fresh = new Set();
      if (!sealed.length) { say(['Nothing new to seal: every page under the root is already cold.']); return; }
      st.pack = (st.pack || 0) + 1;
      say([`Cut sealed ${sealed.length} pages into PAGE pack ${st.pack}. Their parent edges are now `, code('Cold(PagePtr)'), '. Reads still return the same rows.']);
    }
    function reset() {
      Object.assign(st, {v: 1, pages: LABEL.map(() => ({v: 1, cold: false})), fresh: new Set(), ghost: null, puts: 0, mark: null, child: null, pack: null, last: null});
      say(['Seven 4 KiB pages at v1. Put a key to see what a write copies.']);
    }

    let msg = [];
    function say(m) { msg = m; draw(); }

    let W = 0;
    function draw() {
      W = Math.max(300, Math.round(svg.parentNode.clientWidth));
      const narrow = W < 560;
      const pw = Math.min(118, Math.floor(W / 4) - 8), ph = 40;
      const leafX = i => Math.round((W / 4) * (i - 3) + (W / 4 - pw) / 2);
      const brX = b => Math.round((W / 2) * (b - 1) + (W / 2 - pw) / 2);
      const rootX = Math.round(W / 2 - pw / 2);
      const Y = [0, 74, 148];
      const hasPack = st.pack != null;
      const H = Y[2] + ph + (hasPack ? 58 : 4);
      svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
      svg.setAttribute('width', W);
      svg.setAttribute('height', H);
      svg.replaceChildren();
      const pos = i => i === 0 ? [rootX, Y[0]] : i < 3 ? [brX(i), Y[1]] : [leafX(i), Y[2]];
      const edge = (a, b, cls) => {
        const [ax, ay] = pos(a), [bx, by] = pos(b);
        svg.append(s('line', {x1: ax + pw / 2, y1: ay + ph, x2: bx + pw / 2, y2: by, class: cls}));
      };
      // previous root, kept alive by snapshots, still pointing at the page it shares
      // It sits on the side of the branch it still shares, so its edge never crosses the new path.
      const gap = narrow ? 20 : 48;
      const gx = st.ghost && st.ghost.branch === 2 ? rootX + pw + gap : rootX - pw - gap;
      if (st.ghost && gx >= 0 && gx + pw <= W) {
        svg.append(s('rect', {x: gx, y: Y[0], width: pw, height: ph, rx: 6, class: 'box ghost'}));
        svg.append(s('text', {x: gx + 8, y: Y[0] + 17, class: 'm'}, `root v${st.ghost.v}`));
        svg.append(s('text', {x: gx + 8, y: Y[0] + 32, class: 'm'}, 'snapshot'));
        const [bx, by] = pos(st.ghost.branch);
        svg.append(s('line', {x1: gx + pw / 2, y1: Y[0] + ph, x2: bx + pw / 2, y2: by, class: 'edge dash faint'}));
      }
      const cls = (a, b) => st.fresh.has(a) && st.fresh.has(b) ? 'edge red' : st.pages[b].cold ? 'edge dash' : 'edge';
      for (const b of [1, 2]) edge(0, b, cls(0, b));
      for (let l = 3; l < 7; l++) edge(1 + ((l - 3) >> 1), l, cls(1 + ((l - 3) >> 1), l));
      st.pages.forEach((p, i) => {
        const [x, y] = pos(i);
        const fresh = st.fresh.has(i);
        svg.append(s('rect', {x, y, width: pw, height: ph, rx: 6, class: fresh ? 'box solid' : p.cold ? 'box dash faint' : 'box'}));
        svg.append(s('text', {x: x + 8, y: y + 17, class: fresh ? 'inv b' : p.cold ? 'm b' : 'b'}, LABEL[i]));
        svg.append(s('text', {x: x + 8, y: y + 32, class: fresh ? 'inv' : 'm'}, p.cold ? 'cold' : `v${p.v}${narrow ? '' : fresh ? ' copied' : ' shared'}`));
      });
      if (hasPack) {
        const py = Y[2] + ph + 14;
        svg.append(s('rect', {x: 0, y: py, width: W, height: 36, rx: 6, class: 'box tint'}));
        const cold = st.pages.map((p, i) => p.cold ? LABEL[i] : null).filter(Boolean);
        svg.append(s('text', {x: 10, y: py + 23, class: 'b'}, `PAGE pack ${st.pack}`));
        svg.append(s('text', {x: 10 + 96, y: py + 23, class: 'm'}, narrow ? `${cold.length} cold pages` : `cold: ${cold.join(', ')}`));
      }
      svg.setAttribute('aria-label', `B+tree at v${st.v}. ${st.fresh.size ? 'Pages copied by the last put: ' + [...st.fresh].map(i => LABEL[i]).join(', ') + '. ' : ''}${st.pages.filter(p => p.cold).length} cold pages.`);

      const copied = st.last ? st.last.copied : 0;
      read.replaceChildren(
        h('dt', {text: 'version'}), h('dd', {}, `v${st.v}`, st.mark != null ? h('span', {}, ', label ', code('release'), ` = v${st.mark}`) : ''),
        h('dt', {text: 'last put'}), h('dd', {}, st.last ? `copied ${copied} pages (${copied * 4} KiB), shared ${7 - copied} (${(7 - copied) * 4} KiB). A full copy would be 28 KiB.` : 'none'),
        h('dt', {text: 'child Place'}), h('dd', {}, st.child ? h('span', {}, code('staging'), `: frozen at v${st.child.v}, own Store identity and writer${st.v > st.child.v ? `; parent is at v${st.v}` : ''}`) : 'none'),
        h('dt', {text: 'cold'}), h('dd', {}, hasPack ? `${st.pages.filter(p => p.cold).length} pages in PAGE packs; a read that touches one fetches it and reruns` : 'all pages hot'));
      out.replaceChildren(...msg.map(p => typeof p === 'string' ? p : p.cloneNode(true)));
      bFork.disabled = st.mark == null;
      bReset.disabled = st.v === 1 && st.pack == null && st.mark == null;
    }

    reset();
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
