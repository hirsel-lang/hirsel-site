/* Field Plate: durability-gate. One journal of six commits, three fsync batches and Runner's
   output gate on a timeline, with a power cut the reader drags. A commit is durable once the
   fsync that covers it has finished; Runner releases its reply only then. Recovery keeps an
   exact prefix of commit order and discards a frame torn by the cut (its checksum fails).
   Loaded only on pages whose blocks carry this plate; the static drawing stays if this fails. */
(() => {
  'use strict';
  const NAME = 'durability-gate';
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

  // Time runs 0..100. Each commit's frame is written over [w0, w1]; each fsync starts after the
  // frames it covers are written and finishes at f1, when Runner releases those replies.
  const COMMITS = [
    {id: 'c1', w0: 2, w1: 10}, {id: 'c2', w0: 11, w1: 19}, {id: 'c3', w0: 20, w1: 28},
    {id: 'c4', w0: 32, w1: 40}, {id: 'c5', w0: 41, w1: 49}, {id: 'c6', w0: 52, w1: 60},
  ];
  const SYNCS = [
    {f0: 29, f1: 44, covers: ['c1', 'c2', 'c3']},
    {f0: 50, f1: 64, covers: ['c4', 'c5']},
    {f0: 66, f1: 80, covers: ['c6']},
  ];
  const failing = (...kids) => { const g = s('g', {class: 'no'}); g.append(...kids); return g; };
  const syncOf = id => SYNCS.find(f => f.covers.includes(id));
  const span = ids => ids.length === 0 ? 'none' : ids.length === 1 ? ids[0] : ids[0] + '..' + ids[ids.length - 1];

  function state(t) {
    const out = {durable: [], unsynced: [], torn: [], future: [], released: [], held: []};
    for (const c of COMMITS) {
      const f = syncOf(c.id);
      if (f.f1 <= t) { out.durable.push(c.id); out.released.push(c.id); continue; }
      if (c.w1 <= t) { out.unsynced.push(c.id); out.held.push(c.id); continue; }
      if (c.w0 < t) out.torn.push(c.id); else out.future.push(c.id);
    }
    return out;
  }

  function build(live) {
    const root = h('div', {class: 'pl'});
    const range = h('input', {class: 'pl-range', type: 'range', min: 0, max: 100, step: 1, value: 56,
      id: 'pl-dg-' + Math.random().toString(36).slice(2, 8)});
    const lab = h('label', {class: 'pl-lab', for: range.id, text: 'Power cut'});
    const at = h('output', {class: 'pl-lab', for: range.id});
    const ctl = h('div', {class: 'pl-ctl'}, lab, range, at);
    const svg = s('svg', {class: 'pl-svg', role: 'img'});
    const read = h('dl', {class: 'pl-read'});
    const out = h('p', {class: 'pl-out', role: 'status', 'aria-live': 'polite'});
    root.append(ctl, svg, read, out);
    live.append(root);

    let W = 0, t = Number(range.value);
    const X0 = 10, H = 276, CH = 7.3;
    const x = v => X0 + (W - 2 * X0) * v / 100;
    const tOf = px => Math.max(0, Math.min(100, Math.round((px - X0) / (W - 2 * X0) * 100)));

    function draw() {
      W = Math.max(300, Math.round(svg.parentNode.clientWidth));
      svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
      svg.setAttribute('width', W);
      svg.setAttribute('height', H);
      const st = state(t);
      svg.replaceChildren();
      const cx = x(t);
      const lanes = [[38, W < 420 ? 'journal: COMMIT frames' : 'journal (WAL): checksummed COMMIT frames'],
        [112, 'fsync'], [166, "Runner's output gate"]];
      // The cut runs behind the lanes and breaks around their labels, so every label stays legible.
      let top = 18;
      const cut = failing();
      for (const [y, label] of lanes) {
        svg.append(s('text', {x: X0, y, class: 'm'}, label));
        if (cx < X0 - 4 || cx > X0 + label.length * CH + 4) continue;
        cut.append(s('line', {x1: cx, y1: top, x2: cx, y2: y - 14, class: 'cut'}));
        top = y + 6;
      }
      cut.append(s('line', {x1: cx, y1: top, x2: cx, y2: H - 4, class: 'cut'}));
      svg.append(cut);
      const flip = cx > W - 90;
      svg.append(failing(s('text', {x: flip ? cx - 6 : cx + 6, y: 12, 'text-anchor': flip ? 'end' : 'start', class: 'r b'}, 'power cut')));
      for (const c of COMMITS) {
        const a = x(c.w0), b = x(c.w1), y = 46, hh = 28;
        if (st.durable.includes(c.id)) {
          svg.append(s('rect', {x: a, y, width: b - a, height: hh, rx: 3, class: 'box solid'}));
          svg.append(s('text', {x: (a + b) / 2, y: y + 18, 'text-anchor': 'middle', class: 'b inv'}, c.id));
        } else if (st.unsynced.includes(c.id)) {
          svg.append(s('rect', {x: a, y, width: b - a, height: hh, rx: 3, class: 'box dash'}));
          svg.append(s('text', {x: (a + b) / 2, y: y + 18, 'text-anchor': 'middle', class: 'b'}, c.id));
        } else if (st.torn.includes(c.id)) {
          const g = failing();
          g.append(s('rect', {x: a, y, width: b - a, height: hh, rx: 3, class: 'box faint'}));
          g.append(s('rect', {x: a, y, width: Math.max(1, cx - a), height: hh, rx: 3, class: 'box red'}));
          for (let hx = a + 4; hx < cx - 2; hx += 6) {
            g.append(s('line', {x1: hx, y1: y + hh - 3, x2: Math.min(hx + 8, cx), y2: y + 3, class: 'hatch'}));
          }
          g.append(s('text', {x: cx - 6, y: y + hh + 15, 'text-anchor': 'end', class: 'r b'}, 'torn'));
          svg.append(g);
        } else {
          svg.append(s('rect', {x: a, y, width: b - a, height: hh, rx: 3, class: 'box ghost'}));
          svg.append(s('text', {x: (a + b) / 2, y: y + 18, 'text-anchor': 'middle', class: 'm'}, c.id));
        }
      }
      for (const f of SYNCS) {
        const a = x(f.f0), b = x(f.f1), y = 120;
        const done = f.f1 <= t, running = f.f0 < t && !done;
        svg.append(s('rect', {x: a, y, width: b - a, height: 18, rx: 9, class: done ? 'box solid' : running ? 'box dash' : 'box ghost'}));
        const n = f.covers.length;
        const label = [span(f.covers), n > 1 ? f.covers[0] + '–' + f.covers[n - 1].slice(1) : null]
          .find(l => l && l.length * CH + 10 <= b - a);
        if (label) svg.append(s('text', {x: (a + b) / 2, y: y + 13, 'text-anchor': 'middle', class: done ? 'inv' : running ? '' : 'm'}, label));
      }
      // Runner's output gate: a batch's replies leave when its fsync ends; until then they wait.
      // Pills take the first of three rows where they overlap nothing, so close batches never overprint.
      const rows = [[], [], []];
      const place = (x0, wpx) => {
        const free = rows.findIndex(r => r.every(([a, b]) => x0 + wpx + 10 <= a || x0 >= b + 10));
        const r = free < 0 ? rows.length - 1 : free;
        rows[r].push([x0, x0 + wpx]);
        return 176 + r * 26;
      };
      for (const f of SYNCS) {
        const written = f.covers.filter(id => COMMITS.find(c => c.id === id).w1 <= t);
        if (f.f1 <= t) {
          const label = 'sent ' + span(f.covers);
          const wpx = label.length * CH + 22;
          const x0 = Math.min(x(f.f1), W - X0 - wpx);
          const y = place(x0, wpx);
          svg.append(s('rect', {x: x0, y, width: wpx, height: 20, rx: 10, class: 'box ok'}));
          svg.append(s('circle', {cx: x0 + 10, cy: y + 10, r: 3.5, class: 'dot ok'}));
          svg.append(s('text', {x: x0 + 18, y: y + 14, class: 'ok b'}, label));
        } else if (written.length) {
          const label = 'held ' + span(written);
          const wpx = label.length * CH + 14;
          const x0 = Math.max(X0, cx - 8 - wpx);
          const y = place(x0, wpx);
          svg.append(s('rect', {x: x0, y, width: wpx, height: 20, rx: 10, class: 'box dash'}));
          svg.append(s('text', {x: x0 + wpx / 2, y: y + 14, 'text-anchor': 'middle'}, label));
        }
      }
      svg.append(failing(s('rect', {x: cx - 7, y: H - 20, width: 14, height: 18, rx: 4, class: 'grip'})));
      svg.setAttribute('aria-label', `Journal timeline with a power cut at t=${t}: durable ${span(st.durable)}, ` +
        `written but unsynced ${span(st.unsynced)}, torn ${span(st.torn)}.`);

      at.value = 't = ' + t;
      read.replaceChildren(
        h('dt', {text: 'survives'}), h('dd', {}, st.durable.length ? h('span', {class: 'ok', text: span(st.durable)}) : 'nothing yet', st.durable.length ? ', every commit whose fsync finished before the cut' : ''),
        h('dt', {text: 'not acknowledged'}), h('dd', {text: st.unsynced.length ? span(st.unsynced) + ': written, fsync not finished, reply held. They may survive, but only in commit order after the prefix.' : 'none'}),
        h('dt', {text: 'torn'}), h('dd', {}, st.torn.length ? h('span', {class: 'bad', text: st.torn.join(', ')}) : 'none', st.torn.length ? ': half a frame on disk; its checksum fails and recovery discards it' : ''),
        h('dt', {text: 'replies'}), h('dd', {text: `${st.released.length} released, ${st.held.length} held at the gate`}),
      );
      const kept = st.durable.length ? span(st.durable) : 'an empty journal';
      out.replaceChildren(h('b', {text: 'Recovery: '}), `exact prefix ${kept}. `,
        h('span', {class: 'ok', text: 'Every reply a client saw survives.'}),
        st.released.length === COMMITS.length ? ' All six commits were synced before the cut.' : ' Lost commits were never acknowledged, so losing them breaks no promise.');
    }

    range.addEventListener('input', () => { t = Number(range.value); draw(); });
    let dragging = false;
    const move = ev => {
      const r = svg.getBoundingClientRect();
      const nt = tOf((ev.clientX - r.left) * W / r.width);
      if (nt !== t) { t = nt; range.value = String(t); draw(); }
    };
    svg.addEventListener('pointerdown', ev => {
      const r = svg.getBoundingClientRect();
      const px = (ev.clientX - r.left) * W / r.width;
      // A touch starts a drag only on the cut itself, so scrolling past the plate never moves it.
      if (ev.pointerType !== 'mouse' && Math.abs(px - x(t)) > 28) return;
      dragging = true;
      svg.setPointerCapture(ev.pointerId);
      move(ev);
    });
    svg.addEventListener('pointermove', ev => { if (dragging) move(ev); });
    const stop = () => { dragging = false; };
    svg.addEventListener('pointerup', stop);
    svg.addEventListener('pointercancel', stop);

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
