// Hirsel feature wall: eight illustrated tiles, a searchable index of all 128, and a
// shareable detail view at #tile/<id>. Needs tiles-data.js (window.HIRSEL_TILES) first.
// Glyphs: Lucide (ISC), see tiles-LICENSE.txt.
(function () {
  'use strict'
  const data = window.HIRSEL_TILES
  const root = document.getElementById('tiles')
  const fallback = document.getElementById('tilesFallback')
  const title = document.getElementById('tilesTitle')
  if (!data || !root || !fallback || !title) return

  const SVG = 'http://www.w3.org/2000/svg'
  const cards = data.cards
  const byId = new Map(cards.map(c => [c.id, c]))
  const picks = [1, 49, 58, 19, 124, 77, 95, 87]
  const labels = { 1: 'Fork the database', 49: 'Explicit capabilities', 58: 'Limit compute', 19: 'Live queries', 124: 'Region arenas', 77: 'Code identity', 95: 'Stateful Wasm', 87: 'Cache proof runs' }
  const more = {
    1: ['/docs/place-store/#branches-pins-and-exact-version-forks', 'Try adopting a branch'],
    49: ['/tour/1/', 'Try the clock lesson'],
    58: ['/tour/3/', 'Try the budget lesson'],
    19: ['/blog/datastar-over-sse/', 'Read about live queries'],
    95: ['/gallery/', 'Explore browser demos'],
    29: ['/gallery/payment-ledger/', 'Related ledger demo']
  }

  // ---- custom drawings (fixed literal markup, no user data) ----
  const repeat = (n, fn) => Array.from({ length: n }, (_, i) => fn(i)).join('')
  const path = (d, c = '') => `<path class="${c}" d="${d}"/>`
  const dot = (x, y, r, c = '') => `<circle class="${c}" cx="${x}" cy="${y}" r="${r}"/>`
  const box = (x, y, w, h, c = '') => `<rect class="${c}" x="${x}" y="${y}" width="${w}" height="${h}"/>`
  const cylinder = (x, y, r) => `<g transform="translate(${x} ${y})">${path('M-' + r + ' 0v22a' + r + ' 7 0 0 0 ' + (r * 2) + ' 0V0', 'hatch')}${repeat(3, i => path('M-' + r + ' ' + (i * 7) + 'a' + r + ' 7 0 0 0 ' + (r * 2) + ' 0', 'fine'))}<ellipse rx="${r}" ry="7" class="clear"/></g>`
  // Each pair describes a deliberately small, illustrative example.
  const scenes = {
    1: [['Change branch price', 'Main and the new branch both read $12.'], ['Undo the edit', 'The branch reads $15. Main still reads $12.']],
    49: [['Grant Clock', 'No Clock parameter. The checker refuses the read.'], ['Remove Clock', 'The function can read the clock it was given.']],
    19: [['Update row 3', 'Three subscribers have the same five rows.'], ['Undo the update', 'Only the changed row travels to each subscriber.']],
    124: [['End the block', 'The highlighted allocations share one region.'], ['Enter the block', 'The region releases all its allocations together.']],
    77: [['Edit the dependency', 'The function on the left has three direct callers.'], ['Undo the edit', 'The callers get new revisions. The independent function stays the same.']],
    95: [['Apply an edit', 'The document starts with two lines.'], ['Undo the edit', 'The next view reads three lines from the same machine.']],
    87: [['Change an input', 'The inputs match a trusted run. Reuse its verdict.'], ['Restore inputs', 'The previous verdict no longer applies. Run the proof again.']]
  }
  const group = (cls, body) => `<g class="${cls}">${body}</g>`
  const label = (x, y, text, cls = '') => `<text class="${cls}" x="${x}" y="${y}">${text}</text>`
  function drawing(n) {
    let d = ''
    if (n === 1) {
      d = path('M80 79V63Q80 52 68 52H42Q34 52 34 44V33M80 65Q80 52 92 52H118Q126 52 126 44V33')
        + cylinder(80, 72, 24) + cylinder(34, 11, 23) + cylinder(126, 11, 23)
        + path('M80 66Q80 52 92 52H118Q126 52 126 44V33', 'red flow')
        + dot(80, 54, 4, 'lit') + label(34, 14, '$12')
        + label(126, 14, '$12', 'before') + label(126, 14, '$15', 'after')
        + group('after', path('M103 20a23 7 0 0 0 46 0v8a23 7 0 0 1-46 0Z', 'lit'))
    }
    if (n === 49) {
      d = dot(44, 54, 34, 'hatch') + dot(44, 54, 29, 'clear')
        + repeat(12, i => `<path transform="rotate(${i * 30} 44 54)" d="M44 28v3"/>`)
        + path('M44 54L56 61') + path('M44 54V35', 'hand') + dot(44, 54, 2, 'lit')
        + path('M78 54H118', 'dash') + path('M126 24h-10v60h10M139 24h10v60h-10')
        + path('M126 47l13 14m0-14l-13 14', 'red before') + path('M124 54l6 6 11-13', 'after')
        + dot(89, 54, 5, 'lit grant')
    }
    if (n === 58) {
      d = repeat(14, i => box(10+i*10, 78-i*4.5, 5, 13+i*4.5, 'tiles-bar' + (i < 9 ? ' solid' : ' fine dash')))
        + path('M6 91H154') + group('limit', path('M97 13V99','red') + path('M92 10h10l-5 7Z','lit'))
    }
    if (n === 19) {
      d = repeat(5, i => box(10, 20+i*15, 44, 10, i === 2 ? 'lit' : 'fine'))
        + repeat(3, i => {
          const y = 21+i*34
          return path('M54 55H68Q82 55 82 '+(55+(i-1)*15)+'V'+(55+(i-1)*19)+'Q82 '+y+' 96 '+y+'H111','flow')
            + box(111,y-13,38,26,'clear') + repeat(5, j => path('M116 '+(y-8+j*4)+'h28',j===2?'red':'fine'))
            + box(115,y-2,30,4,'lit after')
        }) + dot(82,55,3,'solid')
    }
    if (n === 124) {
      const slab = path('M14 48l66 32 66-32v8L80 88 14 56Z','hatch') + path('M14 48L80 16l66 32-66 32Z','clear')
      d = '<g transform="translate(0 16)">'+slab+'</g><g transform="translate(0 8)">'+slab+'</g>'+slab
        + repeat(8, i => path('M'+(14+i*8.25)+' '+(48-i*4)+'l66 32M'+(14+i*8.25)+' '+(48+i*4)+'l66 -32','fine'))
        + group('before release', [[80,28],[55.25,40],[88.25,48],[71.75,56]].map(([x,y])=>path('M'+x+' '+y+'l16.5 8-16.5 8-16.5 -8Z','lit')).join(''))
    }
    if (n === 77) {
      d = path('M16 53L58 17 106 29 144 53 106 81 58 89 16 53H58L106 29M58 53L106 81','flow')
        + dot(16,53,8,'lit') + dot(144,53,8,'clear')
        + [[58,17],[58,53],[58,89],[106,29],[106,81]].map(([x,y])=>dot(x,y,8,'hatch')).join('')
        + group('after', [[58,17],[58,53],[58,89],[106,29],[106,81],[144,53]].map(([x,y])=>dot(x,y,8,'lit')).join(''))
        + dot(144,94,7,'clear')
    }
    if (n === 95) {
      d = repeat(3, i => `<g transform="translate(${12+i*18} ${37-i*13})">${box(0,0,100,62,i===2?'clear':'hatch')}${path('M0 11H100','fine')}${dot(7,5,1,'solid')}${dot(12,5,1,'solid')}</g>`)
        + path('M60 34h36M60 44h67') + path('M60 54h46','red after') + path('M60 50v8','red caret')
    }
    if (n === 87) {
      d = repeat(4, i => path('M20 '+(77-i*9)+'l50 -31 62 25 -50 31Z', i===3?'clear':'hatch'))
        + repeat(5, i => path('M'+(40+i*6)+' '+(46-i*3.65)+'l30 12','fine'))
        + path('M52 56l22 9','red after')
        + group('seal', dot(117,35,25,'clear') + dot(117,35,21,'fine') + path('M106 35l8 8 15 -18','red before') + path('M109 27l16 16m0-16l-16 16','red after'))
    }
    const t = document.createElement('template')
    t.innerHTML = `<svg xmlns="${SVG}" class="tiles-sketch" aria-hidden="true" focusable="false" viewBox="0 -3 160 118" stroke="currentColor" fill="none" stroke-width="1.55" stroke-linejoin="round" stroke-linecap="round">${d}</svg>`
    return t.content.firstChild
  }
  function svgEl(tag, attrs) {
    const el = document.createElementNS(SVG, tag)
    for (const k in attrs) el.setAttribute(k, attrs[k])
    return el
  }
  function glyph(icon) {
    const svg = svgEl('svg', { viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': 1.4, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true', focusable: 'false', class: 'tiles-icon' })
    for (const [tag, attrs] of data.icons[icon] || []) svg.append(svgEl(tag, attrs))
    return svg
  }
  function h(tag, props, ...kids) {
    const el = document.createElement(tag)
    for (const k in props || {}) {
      if (k === 'text') el.textContent = props[k]
      else if (k === 'class') el.className = props[k]
      else if (k.startsWith('on')) el.addEventListener(k.slice(2), props[k])
      else if (props[k] !== false && props[k] != null) el.setAttribute(k, props[k] === true ? '' : props[k])
    }
    el.append(...kids.filter(Boolean))
    return el
  }
  const number = n => String(n).padStart(3, '0')
  const statusOf = c => c.status || data.chapters[c.ch].status || ''
  const featured = picks.map(n => cards[n-1])

  // ---- build ----
  const hatch = svgEl('svg', { class: 'tiles-defs', width: 0, height: 0, 'aria-hidden': 'true', focusable: 'false' })
  const defs = svgEl('defs', {}), pat = svgEl('pattern', { id: 'tilesHatch', width: 3.8, height: 3.8, patternTransform: 'rotate(32)', patternUnits: 'userSpaceOnUse' })
  pat.append(svgEl('path', { d: 'M0 0V4', 'stroke-width': 1.2 }))
  const reverse = pat.cloneNode(true)
  reverse.id = 'tilesHatchReverse'
  defs.append(pat, reverse)
  hatch.append(defs)

  const allBtn = h('button', { type: 'button', class: 'tiles-all', 'aria-expanded': 'false', 'aria-controls': 'tilesCatalog', text: 'Browse all 128' })
  const samples = h('div', { class: 'tiles-samples' })
  const query = h('input', { type: 'search', class: 'tiles-query', id: 'tilesQuery', placeholder: 'Search by feature or number', 'aria-label': 'Search all 128 tiles', autocomplete: 'off' })
  const matches = h('span', { class: 'tiles-matches', 'aria-live': 'polite' })
  const library = h('ul', { class: 'tiles-library', 'aria-label': 'All tiles' })
  const catalog = h('div', { class: 'tiles-catalog', id: 'tilesCatalog', hidden: true }, h('div', { class: 'tiles-spread' }, query, matches), library)
  const wall = h('div', { class: 'tiles-wall' }, h('div', { class: 'tiles-spread tiles-head' }, title, allBtn), samples, catalog,
    h('div', { class: 'tiles-foot' }, h('a', { href: '/docs/', text: 'Read the docs →' }), h('a', { href: '/gallery/', text: 'See what people have built →' })))

  const back = h('button', { type: 'button', class: 'tiles-back', text: '← Back to tiles' })
  const prev = h('button', { type: 'button', class: 'tiles-step', text: '← Previous' })
  const next = h('button', { type: 'button', class: 'tiles-step', text: 'Next →' })
  const art = h('figure', { class: 'tiles-art' })
  const tag = h('p', { class: 'tiles-tag' })
  const name = h('h3', { class: 'tiles-name', id: 'tilesDetailName' })
  const copy = h('p', { class: 'tiles-copy' })
  const code = h('code')
  const extra = h('span', { class: 'tiles-extra' })
  const doc = h('a', { class: 'tiles-doc' })
  const scope = h('p', { class: 'tiles-scope' })
  const detail = h('div', { class: 'tiles-detail', role: 'region', 'aria-labelledby': 'tilesDetailName', hidden: true },
    h('div', { class: 'tiles-spread tiles-nav' }, back, h('div', { class: 'tiles-row' }, prev, next)),
    h('div', { class: 'tiles-feature', role: 'group', 'aria-labelledby': 'tilesDetailName', tabindex: '-1' }, art, h('div', { class: 'tiles-body' }, tag, name, copy, h('pre', { class: 'tiles-code' }, code), h('div', { class: 'tiles-row tiles-links' }, extra, doc), scope)))

  // ---- state ----
  let current = null, launch = null, returnY = null

  for (const n of picks) {
    const c = cards[n - 1]
    samples.append(h('a', { class: 'tiles-sheet', href: '#tile/' + c.id, 'data-n': n, 'aria-label': labels[n] + ', tile ' + number(n) },
      h('i', { text: number(n) }), drawing(n), h('b', { text: labels[n] })))
  }

  // Preserve the collection when a reader opens a feature from a filtered index.
  let collection = featured
  const topics = h('select', {class:'tiles-topics','aria-label':'Filter by topic'},
    h('option',{value:'',text:'All topics'}),
    ...data.chapters.map((chapter, i) => h('option',{value:i,text:chapter.name})))
  query.after(topics)
  const strip = h('div', {class:'tiles-strip',role:'group','aria-label':'Illustrated features'})
  for (const n of picks) {
    const link = h('a', {href:'#tile/'+cards[n-1].id, 'data-n':n, 'aria-label':labels[n], title:labels[n]}, drawing(n))
    strip.append(link)
  }
  detail.append(strip)
  function illustration(c) {
    const n = c.n
    art.replaceChildren()
    art.dataset.n = n
    art.classList.remove('changed')
    if (!picks.includes(n)) {
      art.append(glyph(c.icon))
      return
    }
    const svg = drawing(n)
    const result = h('output', { 'aria-live': 'polite' })
    if (n === 58) {
      const range = h('input', {type:'range', min:1, max:14, value:9, 'aria-label':'Step limit'})
      const value = h('span')
      const bars = svg.querySelectorAll('.tiles-bar')
      const marker = svg.querySelector('.limit')
      function limit() {
        const steps = range.valueAsNumber
        value.textContent = 'Step limit · '+steps
        marker.setAttribute('transform','translate('+((steps-9)*10)+' 0)')
        bars.forEach((bar,i) => bar.setAttribute('class',i<steps?'tiles-bar solid':'tiles-bar fine dash'))
        result.textContent = steps === bars.length ? 'All 14 steps finish.' : 'OutOfTime after ' + steps + (steps === 1 ? ' step.' : ' steps.') + ' The task needs 14.'
      }
      range.addEventListener('input', limit)
      limit()
      art.append(svg, h('label', {class:'tiles-limit'}, value, range), result)
    } else {
      const action = h('button', {type:'button',class:'tiles-action'})
      function change(changed) {
        art.classList.toggle('changed', changed)
        const [verb, note] = scenes[n][Number(changed)]
        action.textContent = verb
        result.textContent = note
      }
      action.addEventListener('click', () => change(!art.classList.contains('changed')))
      svg.addEventListener('click', () => action.click())
      change(false)
      art.append(svg, action, result)
    }
  }

  function adjacent(step) {
    const index = collection.findIndex(c => c.n === current)
    return collection[(index + step + collection.length) % collection.length]
  }

  function filter() {
    const q = query.value.toLowerCase().trim()
    const hits = cards.filter(c => (topics.value === '' || c.ch === Number(topics.value)) && (!q || [c.title, c.what, c.detail, number(c.n), String(c.n), data.chapters[c.ch].name, labels[c.n] || '', statusOf(c)].join(' ').toLowerCase().includes(q)))
    matches.textContent = hits.length ? hits.length + ' of ' + cards.length : 'No matches. Change the topic or search term.'
    library.replaceChildren(...hits.map(c => {
      const s = statusOf(c)
      return h('li', {}, h('a', { href: '#tile/' + c.id, 'data-n': c.n }, glyph(c.icon),
        h('span', { class: 'tiles-entry' }, h('span', { class: 'tiles-line', text: number(c.n) + (s ? ' · ' + s : '') }), document.createTextNode(c.title))))
    }))
  }
  function expand(open) {
    catalog.hidden = !open
    samples.hidden = open
    allBtn.setAttribute('aria-expanded', String(open))
    allBtn.textContent = open ? 'Show featured' : 'Browse all 128'
    if (open) { filter(); query.focus({ preventScroll: true }) }
    root.scrollIntoView({ block: 'start' })
  }

  function render(c) {
    const s = statusOf(c), chap = data.chapters[c.ch]
    current = c.n
    tag.textContent = number(c.n) + ' / ' + chap.name + (s ? ' · ' + s : '')
    name.textContent = c.title
    copy.textContent = c.what
    code.textContent = c.code
    scope.textContent = c.note || chap.note || ''
    doc.href = c.n === 1 ? '/docs/place-store/' : c.doc
    doc.textContent = c.ext ? 'Inspect source ↗' : 'Read the docs →'
    if (c.ext) { doc.target = '_blank'; doc.rel = 'noopener' } else { doc.removeAttribute('target'); doc.removeAttribute('rel') }
    illustration(c)
    for (const thumb of strip.children) {
      if (+thumb.dataset.n === c.n) thumb.setAttribute('aria-current','true')
      else thumb.removeAttribute('aria-current')
    }
    const m = more[c.n]
    extra.replaceChildren(...(m ? [h('a', { class: 'tiles-more', href: m[0], text: m[1] + ' →' })] : []))
    prev.setAttribute('aria-label', 'Previous tile: ' + adjacent(-1).title)
    next.setAttribute('aria-label', 'Next tile: ' + adjacent(1).title)
  }

  function show(c, focus) {
    if (!collection.includes(c)) collection = picks.includes(c.n) ? featured : cards
    render(c)
    prev.disabled = next.disabled = collection.length < 2
    wall.hidden = true
    detail.hidden = false
    root.classList.add('tiles-open')
    const selected = strip.querySelector('[aria-current]')
    if (selected) strip.scrollLeft = selected.offsetLeft - (strip.clientWidth-selected.offsetWidth)/2
    if (focus) { detail.querySelector('.tiles-feature').focus({ preventScroll: true }); root.scrollIntoView({ block: 'start' }) }
  }
  function hideDetail(restore) {
    const wasOpen = !detail.hidden
    detail.hidden = true
    wall.hidden = false
    root.classList.remove('tiles-open')
    if (!wasOpen || !restore) return
    const target = launch && launch.isConnected ? launch : samples.querySelector('[data-n="' + current + '"]') || library.querySelector('[data-n="' + current + '"]')
    const y = returnY
    returnY = null
    // Fragment traversal (#tiles) resets focus and scroll after popstate, so apply twice:
    // now, and again on the next frame once the browser is done.
    const put = () => {
      if (y !== null) window.scrollTo(0, y)
      if (target) { target.focus({ preventScroll: y !== null }); if (y === null) target.scrollIntoView({ block: 'center' }) }
    }
    put()
    requestAnimationFrame(put)
  }

  function route(focus) {
    const hash = location.hash.slice(1)
    if (hash.startsWith('tile/')) {
      const c = byId.get(hash.slice(5)) || (/^\d+$/.test(hash.slice(5)) ? cards[+hash.slice(5) - 1] : null)
      if (c) { show(c, focus); return }
    }
    hideDetail(focus)
    if (hash === 'tiles' && focus) root.scrollIntoView({ block: 'start' })
  }
  function go(c) { history.replaceState(history.state, '', '#tile/' + c.id); route(true) }
  function goBack() {
    // Return to the page the reader came from when they opened the tile here; otherwise to #tiles.
    if (history.state && history.state.tilesFrom) history.back()
    else { history.pushState(null, '', '#tiles'); route(true) }
  }

  root.addEventListener('click', e => {
    const a = e.target.closest('a[href^="#tile/"]')
    if (!a || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
    e.preventDefault()
    if (strip.contains(a)) {
      collection = featured
      go(cards[+a.dataset.n - 1])
      return
    }
    collection = samples.contains(a) ? featured : Array.from(library.querySelectorAll('a'), link=>cards[+link.dataset.n-1])
    launch = a
    if (returnY === null) returnY = window.scrollY
    history.pushState({ tilesFrom: true }, '', a.getAttribute('href'))
    route(true)
  })
  allBtn.addEventListener('click', () => expand(catalog.hidden))
  topics.addEventListener('change', filter)
  query.addEventListener('input', filter)
  query.addEventListener('keydown', e => {
    if (e.key === 'Enter') { const first = library.querySelector('a'); if (first) { e.preventDefault(); first.click() } }
    else if (e.key === 'Escape' && query.value) { e.preventDefault(); query.value = ''; filter() }
  })
  prev.addEventListener('click', () => go(adjacent(-1)))
  next.addEventListener('click', () => go(adjacent(1)))
  back.addEventListener('click', goBack)
  detail.addEventListener('keydown', e => {
    if (e.key === 'Escape') { e.preventDefault(); goBack() }
    else if (e.target.closest('input,button,select') && !e.target.matches('.tiles-step')) return
    else if (!e.altKey && !e.ctrlKey && !e.metaKey && !e.target.closest('pre')) {
      if (e.key === 'ArrowLeft') { e.preventDefault(); prev.click() }
      if (e.key === 'ArrowRight') { e.preventDefault(); next.click() }
    }
  })
  // popstate also fires for typed or linked fragment changes, so it covers hashchange.
  window.addEventListener('popstate', () => route(true))

  // Swap the server-rendered fallback for the live wall; the h2 moves, it is not recreated.
  fallback.replaceWith(hatch, wall, detail)
  root.classList.add('tiles-ready')
  const initial = location.hash.slice(1)
  if (initial.startsWith('tile/') || initial === 'tiles') route(true)
})()
