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
  const labels = { 1: 'Fork a database', 49: 'Explicit capabilities', 58: 'Limit compute', 19: 'Live queries', 124: 'Region arenas', 77: 'Code identity', 95: 'Stateful Wasm', 87: 'Cache proof runs' }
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
  function drawing(n) {
    let d = ''
    if (n === 1) d = path('M80 90V65Q80 52 65 52H41V36M80 66Q80 52 95 52H119V36') + cylinder(80, 73, 23) + cylinder(41, 10, 22) + cylinder(119, 10, 22) + dot(80, 59, 4, 'lit')
    if (n === 49) d = dot(45, 53, 31, 'hatch') + dot(45, 53, 25, 'clear') + repeat(12, i => `<path transform="rotate(${i * 30} 45 53)" d="M45 31v3"/>`) + path('M45 39V53L56 59') + dot(45, 53, 2, 'lit') + path('M78 53H110', 'dash') + path('M124 15H113V91H124M137 15H148V91H137') + dot(130, 53, 8, 'lit')
    if (n === 58) d = repeat(14, i => path('M' + (13 + i * 10) + ' 80v-' + (11 + i * 4.5), i < 9 ? 'solid' : 'fine dash')) + repeat(9, i => box(11 + i * 10, 69 - i * 4.5, 4, 11 + i * 4.5, 'solid')) + path('M8 80H153M96 16V90', 'red') + path('M92 13h8l-4 5Z', 'lit') + path('M13 90h70', 'fine')
    if (n === 19) d = repeat(5, i => box(12, 21 + i * 14, 48, 10, i === 2 ? 'lit' : 'fine')) + repeat(3, i => path('M60 54H75Q87 54 87 ' + (54 + (i - 1) * 12) + 'V' + (54 + (i - 1) * 20) + 'Q87 ' + (54 + (i - 1) * 30) + ' 99 ' + (54 + (i - 1) * 30) + 'H114') + box(114, 14 + i * 30, 34, 20, 'clear') + path('M118 ' + (24 + i * 30) + 'h26', 'red')) + dot(87, 54, 3, 'solid')
    if (n === 124) d = repeat(4, i => path('M18 ' + (54 + i * 8) + 'l62 -30 62 30v7L80 ' + (91 + i * 8 - 24) + ' 18 ' + (61 + i * 8) + 'Z', 'hatch')) + path('M18 54L80 24L142 54L80 84Z', 'clear') + repeat(7, i => path('M' + (18 + i * 7.75) + ' ' + (54 - i * 3.75) + 'l62 30', 'fine')) + repeat(7, i => path('M' + (18 + i * 7.75) + ' ' + (54 + i * 3.75) + 'l62 -30', 'fine')) + path('M80 46.5l15.5 7.5L80 61.5 64.5 54Z', 'lit')
    if (n === 77) d = path('M16 54L55 18L100 26 143 54 100 82 55 90 16 54H60L100 26M60 54L100 82M55 18L60 54') + path('M100 26V82', 'dash') + [[16, 54], [55, 18], [55, 90], [60, 54], [100, 26], [100, 82], [143, 54]].map(([x, y], i) => dot(x, y, 7, i === 6 ? 'lit' : i === 2 ? 'clear' : 'hatch')).join('')
    if (n === 95) d = repeat(3, i => `<g transform="translate(${16 + i * 18} ${35 - i * 12})">${box(0, 0, 90, 58, i === 2 ? 'clear' : 'hatch')}${path('M0 10H90', 'fine')}${dot(6, 5, 1, 'solid')}${dot(11, 5, 1, 'solid')}</g>`) + path('M83 33L72 45L83 56M111 33L122 45L111 56M101 29L93 59', 'red')
    if (n === 87) d = repeat(4, i => path('M24 ' + (50 + i * 8) + 'l46 -29 56 24 -46 29Z', i === 3 ? 'hatch' : 'clear')) + path('M24 50L70 21 126 45 80 74Z', 'clear') + dot(113, 37, 22, 'clear') + dot(113, 37, 18, 'fine') + path('M103 37l7 7 14 -16', 'red') + repeat(5, i => path('M' + (43 + i * 5) + ' ' + (46 - i * 3) + 'l27 12', 'fine'))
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
  const docHref = c => c.doc

  // ---- build ----
  const hatch = svgEl('svg', { class: 'tiles-defs', width: 0, height: 0, 'aria-hidden': 'true', focusable: 'false' })
  const defs = svgEl('defs', {}), pat = svgEl('pattern', { id: 'tilesHatch', width: 3.8, height: 3.8, patternTransform: 'rotate(32)', patternUnits: 'userSpaceOnUse' })
  pat.append(svgEl('path', { d: 'M0 0V4', 'stroke-width': 1.2 })); defs.append(pat); hatch.append(defs)

  const allBtn = h('button', { type: 'button', class: 'tiles-all', 'aria-expanded': 'false', 'aria-controls': 'tilesCatalog', text: 'All 128 tiles ↓' })
  const samples = h('div', { class: 'tiles-samples' })
  const query = h('input', { type: 'search', class: 'tiles-query', id: 'tilesQuery', placeholder: 'Search features or enter a tile number', 'aria-label': 'Search all 128 tiles', autocomplete: 'off' })
  const matches = h('span', { class: 'tiles-matches', 'aria-live': 'polite' })
  const library = h('ul', { class: 'tiles-library', 'aria-label': 'All tiles' })
  const catalog = h('div', { class: 'tiles-catalog', id: 'tilesCatalog', hidden: true }, h('div', { class: 'tiles-spread' }, query, matches), library)
  const wall = h('div', { class: 'tiles-wall' }, h('div', { class: 'tiles-spread tiles-head' }, title, allBtn), hatch, samples, catalog,
    h('div', { class: 'tiles-foot' }, h('a', { href: '/docs/', text: 'Read the docs →' }), h('a', { href: '/gallery/', text: 'See what people have built →' })))

  const back = h('button', { type: 'button', class: 'tiles-back', text: '← Back to tiles' })
  const prev = h('button', { type: 'button', class: 'tiles-step', text: '← Previous' })
  const next = h('button', { type: 'button', class: 'tiles-step', text: 'Next →' })
  const art = h('figure', { class: 'tiles-art' })
  const tag = h('p', { class: 'tiles-tag' })
  const name = h('h3', { class: 'tiles-name', id: 'tilesDetailName', tabindex: '-1' })
  const copy = h('p', { class: 'tiles-copy' })
  const code = h('code')
  const extra = h('span', { class: 'tiles-extra' })
  const doc = h('a', { class: 'tiles-doc' })
  const scope = h('p', { class: 'tiles-scope' })
  const detail = h('div', { class: 'tiles-detail', role: 'region', 'aria-labelledby': 'tilesDetailName', hidden: true },
    h('div', { class: 'tiles-spread tiles-nav' }, back, h('div', { class: 'tiles-row' }, prev, next)),
    h('div', { class: 'tiles-feature' }, art, h('div', { class: 'tiles-body' }, tag, name, copy, h('pre', { class: 'tiles-code' }, code), h('div', { class: 'tiles-row tiles-links' }, extra, doc), scope)))

  // ---- state ----
  let current = null, launch = null, returnY = null

  for (const n of picks) {
    const c = cards[n - 1]
    samples.append(h('a', { class: 'tiles-sheet', href: '#tile/' + c.id, 'data-n': n, 'aria-label': labels[n] + ', tile ' + number(n) },
      h('i', { text: number(n) }), drawing(n), h('b', { text: labels[n] })))
  }

  function filter() {
    const q = query.value.toLowerCase().trim()
    const hits = cards.filter(c => !q || [c.title, c.what, c.detail, number(c.n), String(c.n), data.chapters[c.ch].name, labels[c.n] || '', statusOf(c)].join(' ').toLowerCase().includes(q))
    matches.textContent = hits.length ? hits.length + ' of ' + cards.length : 'No results. Try “Store” or “budget”.'
    library.replaceChildren(...hits.map(c => {
      const s = statusOf(c)
      return h('li', {}, h('a', { href: '#tile/' + c.id, 'data-n': c.n }, glyph(c.icon),
        h('span', { class: 'tiles-entry' }, h('span', { class: 'tiles-line', text: number(c.n) + (s ? ' · ' + s : '') }), document.createTextNode(c.title))))
    }))
  }
  function expand(open) {
    catalog.hidden = !open
    allBtn.setAttribute('aria-expanded', String(open))
    allBtn.textContent = open ? 'Close index ×' : 'All 128 tiles ↓'
    if (open) { filter(); query.focus({ preventScroll: true }); catalog.scrollIntoView({ block: 'nearest' }) }
  }

  function render(c) {
    const s = statusOf(c), chap = data.chapters[c.ch]
    current = c.n
    tag.textContent = number(c.n) + ' / ' + chap.name + (s ? ' · ' + s : '')
    name.textContent = c.title
    copy.textContent = c.what
    code.textContent = c.code
    scope.textContent = c.note || chap.note || ''
    doc.href = c.n === 1 ? '/docs/place-store/' : docHref(c)
    doc.textContent = c.ext ? 'Inspect source ↗' : 'Read the docs →'
    if (c.ext) { doc.target = '_blank'; doc.rel = 'noopener' } else { doc.removeAttribute('target'); doc.removeAttribute('rel') }
    art.replaceChildren(picks.includes(c.n) ? drawing(c.n) : glyph(c.icon))
    const m = more[c.n]
    extra.replaceChildren(...(m ? [h('a', { class: 'tiles-more', href: m[0], text: m[1] + ' →' })] : []))
    prev.setAttribute('aria-label', 'Previous tile: ' + cards[(c.n + cards.length - 2) % cards.length].title)
    next.setAttribute('aria-label', 'Next tile: ' + cards[c.n % cards.length].title)
  }

  function show(c, focus) {
    render(c)
    wall.hidden = true
    detail.hidden = false
    root.classList.add('tiles-open')
    if (focus) { name.focus({ preventScroll: true }); root.scrollIntoView({ block: 'start' }) }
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
  function go(c) { history.pushState(null, '', '#tile/' + c.id); route(true) }
  function goBack() {
    // Return to the page the reader came from when they opened the tile here; otherwise to #tiles.
    if (history.state && history.state.tilesFrom) history.back()
    else { history.pushState(null, '', '#tiles'); route(true) }
  }

  root.addEventListener('click', e => {
    const a = e.target.closest('a[href^="#tile/"]')
    if (!a || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
    e.preventDefault()
    launch = a
    if (returnY === null) returnY = window.scrollY
    history.pushState({ tilesFrom: true }, '', a.getAttribute('href'))
    route(true)
  })
  allBtn.addEventListener('click', () => expand(catalog.hidden))
  query.addEventListener('input', filter)
  query.addEventListener('keydown', e => {
    if (e.key === 'Enter') { const first = library.querySelector('a'); if (first) { e.preventDefault(); first.click() } }
    else if (e.key === 'Escape' && query.value) { e.preventDefault(); query.value = ''; filter() }
  })
  prev.addEventListener('click', () => go(cards[(current + cards.length - 2) % cards.length]))
  next.addEventListener('click', () => go(cards[current % cards.length]))
  back.addEventListener('click', goBack)
  detail.addEventListener('keydown', e => {
    if (e.key === 'Escape') { e.preventDefault(); goBack() }
    else if (e.key === 'ArrowLeft' && !e.target.closest('pre')) prev.click()
    else if (e.key === 'ArrowRight' && !e.target.closest('pre')) next.click()
  })
  // popstate also fires for typed or linked fragment changes, so it covers hashchange.
  window.addEventListener('popstate', () => route(true))

  // Swap the server-rendered fallback for the live wall; the h2 moves, it is not recreated.
  fallback.replaceWith(wall, detail)
  root.classList.add('tiles-ready')
  const initial = location.hash.slice(1)
  if (initial.startsWith('tile/') || initial === 'tiles') route(true)
})()
