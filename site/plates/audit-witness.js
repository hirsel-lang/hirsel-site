/* Field Plate: audit-witness. A five-package workspace: app -> billing -> pricing -> decimal, and
   billing -> json. Every dependency row declares `authority: []`. Toggling a rogue `host.connect`
   (kind Net) or `env.get` (kind Env) into decimal makes its reach exceed its row, traces the
   witness path up to app's export, and flips `hirsel audit --since` from exit 0 to exit 2.
   Loaded only on pages whose blocks carry this plate; the static drawing stays if this fails. */
(() => {
  'use strict';
  const NAME = 'audit-witness';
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

  const ROGUE = [
    {key: 'net', call: 'host.connect', kind: 'Net'},
    {key: 'env', call: 'env.get', kind: 'Env'},
  ];
  // The path a reach takes, export first; json sits off the path.
  const PATH = [
    {pkg: 'app', fn: 'checkout', sub: 'workspace · export checkout'},
    {pkg: 'billing', fn: 'charge', sub: 'authority: []'},
    {pkg: 'pricing', fn: 'total', sub: 'authority: []'},
    {pkg: 'decimal', fn: 'round', sub: 'authority: []'},
  ];

  function build(live) {
    const on = new Set();
    const root = h('div', {class: 'pl'});
    const ctl = h('div', {class: 'pl-ctl', role: 'group', 'aria-label': 'Rogue calls in decimal'});
    const btns = ROGUE.map(r => {
      const b = h('button', {type: 'button', class: 'pl-btn atk', 'aria-pressed': 'false'}, '+ ', code(r.call + '()'), ' in decimal');
      b.addEventListener('click', () => {
        if (on.has(r.key)) on.delete(r.key); else on.add(r.key);
        b.setAttribute('aria-pressed', String(on.has(r.key)));
        draw();
      });
      return b;
    });
    ctl.append(h('span', {class: 'pl-lab', text: 'Patch decimal'}), ...btns);
    const svg = s('svg', {class: 'pl-svg', role: 'img'});
    const read = h('dl', {class: 'pl-read'});
    const out = h('p', {class: 'pl-out', role: 'status', 'aria-live': 'polite'});
    root.append(ctl, svg, read, out);
    live.append(root);

    let W = 0;
    function draw() {
      W = Math.max(300, Math.round(svg.parentNode.clientWidth));
      const rogue = ROGUE.filter(r => on.has(r.key));
      const hot = rogue.length > 0;
      const narrow = W < 560;
      const rw = narrow ? 124 : 220, nh = 46, gap = 30;
      const nw = narrow ? W - rw - 14 : 262;
      const cx = narrow ? 0 : Math.round(W * 0.06);
      const rx = narrow ? W - rw : cx + nw + 70;
      const y = i => 4 + i * (nh + gap);
      const H = y(4) + (hot ? 2 : -gap + 6);
      svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
      svg.setAttribute('width', W);
      svg.setAttribute('height', H);
      svg.replaceChildren();
      const arrow = s('marker', {id: 'aw-a', viewBox: '0 0 10 10', refX: 9, refY: 5, markerWidth: 7, markerHeight: 7, orient: 'auto-start-reverse'});
      arrow.append(s('path', {d: 'M0 0L10 5L0 10z', class: 'dot'}));
      const arrowR = s('marker', {id: 'aw-r', viewBox: '0 0 10 10', refX: 9, refY: 5, markerWidth: 6, markerHeight: 6, orient: 'auto-start-reverse'});
      const tipR = s('path', {d: 'M0 0L10 5L0 10z'});
      tipR.setAttribute('class', 'grip');
      arrowR.append(tipR);
      const defs = s('defs');
      defs.append(arrow, arrowR);
      svg.append(defs);

      // dependency edges (downward); the witness path is drawn upward in vermilion
      const mid = cx + nw / 2;
      for (let i = 0; i < 3; i++) {
        if (hot) {
          svg.append(s('line', {x1: mid, y1: y(i + 1) - 2, x2: mid, y2: y(i) + nh + 4, class: 'edge red', 'marker-end': 'url(#aw-r)'}));
        } else {
          svg.append(s('line', {x1: mid, y1: y(i) + nh, x2: mid, y2: y(i + 1) - 2, class: 'edge', 'marker-end': 'url(#aw-a)'}));
        }
      }
      // billing -> json
      const jx = rx, jy = y(2);
      svg.append(s('path', {d: `M${cx + nw} ${y(1) + nh / 2}H${jx + rw / 2}V${jy - 2}`, class: 'edge', 'marker-end': 'url(#aw-a)'}));
      PATH.forEach((n, i) => {
        const bad = hot && n.pkg === 'decimal';
        svg.append(s('rect', {x: cx + 1, y: y(i), width: nw - 2, height: nh, rx: 6, class: bad ? 'box red' : hot ? 'box' : 'box'}));
        svg.append(s('text', {x: cx + 12, y: y(i) + 19, class: 'b'}, n.pkg));
        if (hot) svg.append(s('text', {x: cx + nw - 10, y: y(i) + 19, 'text-anchor': 'end', class: 'r'}, n.fn));
        const sub = bad ? (narrow ? 'authority: [] exceeded' : 'authority: [] · reaches ' + rogue.map(r => r.kind).join(', '))
          : narrow && i === 0 ? 'export checkout' : n.sub;
        svg.append(s('text', {x: cx + 12, y: y(i) + 37, class: bad ? 'r' : 'm'}, sub));
      });
      svg.append(s('rect', {x: jx + 1, y: jy, width: rw - 2, height: nh, rx: 6, class: 'box'}));
      svg.append(s('text', {x: jx + 12, y: jy + 19, class: 'b'}, 'json'));
      svg.append(s('text', {x: jx + 12, y: jy + 37, class: 'm'}, 'authority: []'));
      // the rogue calls, beside decimal
      rogue.forEach((r, k) => {
        const py = y(3) + 2 + k * 24;
        const label = '+ ' + r.call + '()';
        const pw = Math.min(rw, (narrow ? label.length - 2 : label.length) * 7.3 + 20);
        svg.append(s('line', {x1: cx + nw, y1: y(3) + nh / 2, x2: rx, y2: py + 10, class: 'edge red'}));
        svg.append(s('rect', {x: rx, y: py, width: pw, height: 20, rx: 10, class: 'box redfill'}));
        svg.append(s('text', {x: rx + 10, y: py + 14, class: 'on-red b'}, narrow ? '+ ' + r.call : label));
      });
      svg.setAttribute('aria-label', hot
        ? `Dependency graph: decimal calls ${rogue.map(r => r.call).join(' and ')}, and the witness path runs decimal, pricing, billing, app.`
        : 'Dependency graph: app depends on billing, billing on pricing and json, pricing on decimal; every row declares authority [].');

      const kinds = rogue.map(r => r.kind).join(' and ');
      read.replaceChildren(
        h('dt', {text: 'decimal reaches'}),
        h('dd', {}, hot ? h('span', {class: 'bad', text: kinds}) : 'no kind', hot ? ', through ' : '', ...rogue.flatMap((r, k) => k ? [' and ', code(r.call)] : [code(r.call)])),
        h('dt', {text: 'its row'}),
        h('dd', {}, code('authority: []'), hot ? h('span', {class: 'bad', text: ' exceeded'}) : ' holds'),
        h('dt', {text: 'witness'}),
        h('dd', {}, ...(hot ? rogue.flatMap((r, k) => [k ? h('br') : '', code('app.checkout -> billing.charge -> pricing.total -> decimal.round -> ' + r.call)]) : ['none'])),
      );
      out.replaceChildren(code('hirsel audit --since origin/main'), ' ',
        hot ? h('span', {class: 'bad', text: 'exit 2'}) : h('span', {class: 'ok', text: 'exit 0'}),
        hot ? `: checkout newly reaches ${kinds}, and the audit prints the witness path. ` : ': no export reaches a kind it did not reach at origin/main.',
        hot ? h('span', {}, code('hirsel check'), ' refuses the same workspace.') : '');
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
