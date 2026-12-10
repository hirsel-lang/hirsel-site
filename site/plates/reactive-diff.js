/* Field Plate: reactive-diff. One subscriber watches a `board` query for tech ada. The answer
   covers ada's four `tickets` rows; the query body also reads `techs/ada` (her shift) for the
   header, so that row is in the read set but not covered. Clicking a row commits an edit to it:
   a covered row goes out as one keyed patch with no query run, the read row reruns the query once
   and patches `board-value`, and any other row sends this subscriber nothing. Frame text follows
   `hirsel.ai/datastar` (row id = region-slot-hex(key)). Loaded only where the plate is used. */
(() => {
  'use strict';
  const NAME = 'reactive-diff';
  const h = (tag, attrs, ...kids) => {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v == null || v === false) continue;
      if (k === 'text') e.textContent = v; else e.setAttribute(k, v === true ? '' : String(v));
    }
    e.append(...kids);
    return e;
  };
  const code = t => h('code', {text: t});
  const hex = k => [...k].map(c => c.charCodeAt(0).toString(16).padStart(2, '0')).join('');
  const STATUS = ['open', 'doing', 'done'];
  const SHIFT = ['day', 'night'];

  function build(live) {
    const rows = [
      {table: 'tickets', key: 'T1', what: 'Boiler leak', tech: 'ada', status: 0, role: 'cov'},
      {table: 'tickets', key: 'T2', what: 'Fan noise', tech: 'ada', status: 1, role: 'cov'},
      {table: 'tickets', key: 'T3', what: 'Door sensor', tech: 'ada', status: 0, role: 'cov'},
      {table: 'tickets', key: 'T4', what: 'Lift inspection', tech: 'ada', status: 2, role: 'cov'},
      {table: 'techs', key: 'ada', shift: 0, role: 'rs'},
      {table: 'tickets', key: 'T5', what: 'Roof drain', tech: 'grace', status: 0, role: ''},
      {table: 'tickets', key: 'T6', what: 'Badge reader', tech: 'grace', status: 1, role: ''},
      {table: 'techs', key: 'grace', shift: 1, role: ''},
    ];
    const ada = rows[4];
    const count = {runs: 1, rows: 0, frames: 0, bytes: 0};
    const val = r => r.table === 'techs' ? `shift: ${SHIFT[r.shift]}` : `${r.what} · ${STATUS[r.status]}`;
    const header = () => `ada · ${SHIFT[ada.shift]} shift`;
    const rowId = r => `board-0-${hex(r.key)}`;
    const rowHtml = r => `<div id="${rowId(r)}">${r.key} ${r.what} · ${STATUS[r.status]}</div>`;

    const root = h('div', {class: 'pl'});
    const tbody = h('tbody');
    const table = h('table', {class: 'pl-table'},
      h('caption', {class: 'pl-h', text: 'Committed rows. Click one to edit it.'}),
      tbody);
    const btns = rows.map(r => {
      const b = h('button', {type: 'button', class: 'pl-row'});
      b.addEventListener('click', () => edit(r));
      tbody.append(h('tr', {}, h('td', {}, b)));
      return b;
    });
    const read = h('dl', {class: 'pl-read'});
    const dom = h('ul', {class: 'pl-dom', 'aria-label': 'Subscriber view'});
    const wire = h('pre', {class: 'pl-wire', 'aria-label': 'Last SSE frames to this subscriber'});
    const right = h('div', {},
      read,
      h('p', {class: 'pl-h', text: 'Subscriber view (#board)'}), dom,
      h('p', {class: 'pl-h', text: 'Sent to this subscriber'}), wire);
    const out = h('p', {class: 'pl-out', role: 'status', 'aria-live': 'polite'});
    root.append(h('div', {class: 'pl-two'}, table, right), out);
    live.append(root);

    const domItems = new Map();
    function paintRows(hit) {
      rows.forEach((r, i) => {
        const tag = r.role === 'cov' ? 'covered' : r.role === 'rs' ? 'read set' : 'neither';
        btns[i].className = 'pl-row' + (r === hit ? ' hit' : '');
        btns[i].replaceChildren(
          h('span', {class: 'k', text: `${r.table}/${r.key}`}),
          h('span', {text: val(r)}),
          h('span', {class: 'tag' + (r.role ? ' ' + r.role : ''), text: tag}));
        btns[i].setAttribute('aria-label', `${r.table}/${r.key}, ${val(r)}, ${tag}. Edit.`);
      });
    }
    function paintDom(flash) {
      if (!domItems.size) {
        const head = h('li', {id: null});
        domItems.set('value', head);
        dom.append(head);
        rows.filter(r => r.role === 'cov').forEach(r => { const li = h('li'); domItems.set(r.key, li); dom.append(li); });
      }
      domItems.get('value').replaceChildren(h('span', {class: 'v', text: header()}));
      rows.filter(r => r.role === 'cov').forEach(r => domItems.get(r.key).replaceChildren(h('span', {class: 'k', text: r.key + ' '}), `${r.what} · ${STATUS[r.status]}`));
      for (const [k, li] of domItems) li.classList.toggle('flash', k === flash);
    }
    function paintRead() {
      read.replaceChildren(
        h('dt', {text: 'query runs'}), h('dd', {text: String(count.runs)}),
        h('dt', {text: 'rows pushed'}), h('dd', {text: String(count.rows)}),
        h('dt', {text: 'SSE frames'}), h('dd', {text: `${count.frames} (${count.bytes} bytes)`}));
    }

    function edit(r) {
      let frame = '', flash = null, msg;
      if (r.table === 'tickets') r.status = (r.status + 1) % STATUS.length; else r.shift = (r.shift + 1) % SHIFT.length;
      if (r.role === 'cov') {
        frame = `event: datastar-patch-elements\ndata: elements ${rowHtml(r)}\n\n`;
        count.rows += 1; count.frames += 1; flash = r.key;
        msg = [h('b', {text: 'Covered row.'}), ' Runner sends one keyed row, ', code(`#${rowId(r)}`), ', and runs no query. The value is unchanged, so ', code('board-value'), ' is skipped.'];
      } else if (r.role === 'rs') {
        frame = `event: datastar-patch-elements\ndata: elements <div id="board-value">${header()}</div>\n\n`;
        count.runs += 1; count.frames += 1; flash = 'value';
        msg = [h('b', {text: 'Read-set row.'}), ' The query read ', code('techs/ada'), ', so Runner reruns it once. The covered rows did not change; only ', code('board-value'), ' is patched.'];
      } else {
        msg = [h('b', {text: 'Outside both.'}), ' The board query neither covers nor reads ', code(`${r.table}/${r.key}`), '. Nothing reruns and this subscriber gets 0 bytes.'];
      }
      count.bytes += new TextEncoder().encode(frame).length;
      wire.textContent = frame ? frame.trimEnd() : '0 bytes sent';
      paintRows(r);
      paintDom(flash);
      paintRead();
      out.replaceChildren(...msg);
    }

    paintRows(null);
    paintDom(null);
    paintRead();
    wire.textContent = 'Initial load sent the whole region. Edit a row.';
    out.replaceChildren('One subscriber, one ', code('board'), ' query: four covered ', code('tickets'), ' rows and one read ', code('techs'), ' row.');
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
