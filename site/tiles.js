// Homepage feature explorer. The drawings are small, illustrative examples.
// Glyphs: Lucide (ISC), see tiles-LICENSE.txt. Data is supplied by tiles-data.js.
;(function () {
  'use strict'
  const $ = (id) => document.getElementById(id)
  const root = $('tiles'),
    fallback = $('tilesFallback')
  if (!window.HIRSEL_TILES || !root || !fallback) return
  const { cards, chapters, icons } = window.HIRSEL_TILES
  const rail = document.createElement('div')
  rail.id = 'tile-browser'
  rail.innerHTML =
    '<svg width="0" height="0" aria-hidden="true" class="tile-inks"><defs><pattern id="tileHatch" width="4.3" height="4.3" patternUnits="userSpaceOnUse" patternTransform="rotate(32)"><path d="M0 0V5" stroke="var(--tone)" stroke-opacity=".6" stroke-width="1.25"/></pattern><pattern id="tileGrain" width="3" height="3" patternUnits="userSpaceOnUse" patternTransform="rotate(63)"><path d="M0 0V4" stroke="currentColor" stroke-width=".8"/></pattern></defs></svg><div id="topics" role="tablist" aria-label="Categories"></div><div id="category" role="tabpanel"><div id="features" role="tablist" aria-label="Features"></div><div id="focus" role="tabpanel"></div></div>'
  const title = $('tilesTitle')
  title.textContent = 'Interactive features'
  title.classList.add('sr-only')
  fallback.replaceWith(title, rail)
  // Interactive drawings are keyed to stable feature numbers, independent of navigation order.
  const toggles = {
    42: [
      'Shrink the input',
      'Restore the input',
      'A sample law rejects lists containing a negative number.',
      'The smaller list still fails the same law. Only −2 remains.',
    ],
    49: [
      'Grant Clock',
      'Remove Clock',
      'The function cannot read the time without a Clock parameter.',
      'The function can read the clock it was handed.',
    ],
    77: [
      'Edit the callee',
      'Undo the edit',
      'Three callers depend on the function at the left.',
      'New revisions propagate through the call graph. The isolated node keeps its revision.',
    ],
    82: [
      'Edit one partition',
      'Restore inputs',
      'Every partition has a matching build artifact.',
      'Only the changed partition needs compiling. The client links locally.',
    ],
    95: [
      'Apply an edit',
      'Undo the edit',
      'The document has two lines in its current view.',
      'The next view reads three lines from the same machine.',
    ],
    116: [
      'Block direct path',
      'Restore direct path',
      'Two peers can reach each other directly.',
      'The peers use the permitted relay when the direct path is unavailable.',
    ],
    124: [
      'End the block',
      'Enter the block',
      'Four highlighted allocations share one region.',
      'The region releases all four allocations together.',
    ],
  }
  const repeat = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join('')
  const path = (d, c = '') => '<path class="' + c + '" d="' + d + '"/>'
  const circle = (x, y, r, c = 'face') => '<circle class="' + c + '" cx="' + x + '" cy="' + y + '" r="' + r + '"/>'
  const box = (x, y, w, h, c = 'face', r = 1) =>
    '<rect class="' + c + '" x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="' + r + '"/>'
  const label = (x, y, t, c = '') => '<text class="' + c + '" x="' + x + '" y="' + y + '">' + t + '</text>'
  const oval = (x, y, rx, ry, c = 'face') =>
    '<ellipse class="' + c + '" cx="' + x + '" cy="' + y + '" rx="' + rx + '" ry="' + ry + '"/>'
  const group = (x, y, d, scale = 1) =>
    '<g transform="translate(' + x + ' ' + y + ') scale(' + scale + ')">' + d + '</g>'
  const wire = (d, on) => path(d, on ? 'path' : 'soft')
  function db(x, y, v, active = false, s = 1) {
    return group(
      x,
      y,
      path('M-42 0v48a42 13 0 0 0 84 0V0Z', 'face') +
        path('M-42 0v48a42 13 0 0 0 84 0V0Z', 'hatch') +
        repeat(3, (i) => path('M-42 ' + 16 * i + 'a42 13 0 0 0 84 0', 'thin')) +
        (active ? path('M-42 16a42 13 0 0 0 84 0v13a42 13 0 0 1-84 0Z', 'lit new') : '') +
        oval(0, 0, 42, 14) +
        label(0, 6, v, 'amount'),
      s,
    )
  }
  function screen(x, y, v, on) {
    return group(
      x,
      y,
      box(-36, -21, 72, 42, 'face', 3) +
        path('M-36 -12H36M-7 21l-2 6h18l-2-6', 'thin') +
        circle(-29, -16, 1.3, 'lit') +
        label(0, 11, v, 'amount' + (on ? ' accent new' : '')),
    )
  }
  function iso(x, y, w, c) {
    return path('M' + x + ' ' + y + 'l' + w + ' ' + w / 2 + ' -' + w + ' ' + w / 2 + ' -' + w + ' -' + w / 2 + 'Z', c)
  }
  let byte = 36,
    phase = 0,
    childPhase = 0,
    amount = 9,
    row = 6,
    flipped = new Set()

  function diagram(i) {
    const on = flipped.has(i)
    let d = ''
    if (i === 1) d = branchDiagram()
    if (i === 5) d = childDiagram()
    if (i === 15 || i === 19) {
      d =
        label(85, 26, i === 15 ? 'Ada’s orders' : 'source') +
        repeat(
          5,
          (k) =>
            box(28, 38 + k * 32, 116, 27, k === 2 ? 'lit' : 'face') +
            label(57, 56 + k * 32, '0' + (k + 1), k === 2 ? 'ink' : '') +
            label(114, 56 + k * 32, [2, 7, row, 4, 8][k], k === 2 ? 'amount ink' : 'amount'),
        )
      if (i === 15)
        d +=
          wire('M144 116H248', true) +
          circle(199, 116, 18) +
          path('M190 116h18M199 107v18') +
          db(296, 93, row + 21, true, 1.33) +
          label(296, 55, 'total')
      else
        d +=
          repeat(
            3,
            (k) =>
              wire(
                'M144 116H206Q220 116 220 ' +
                  (116 + (k - 1) * 15) +
                  'V' +
                  (116 + (k - 1) * 54) +
                  'Q220 ' +
                  (116 + (k - 1) * 70) +
                  ' 236 ' +
                  (116 + (k - 1) * 70) +
                  'H294',
                true,
              ) + screen(327, 116 + (k - 1) * 70, row, true),
          ) + circle(220, 116, 4, 'lit')
    }
    if (i === 68) {
      d =
        label(200, 24, 'permitted hostnames') +
        ['api.example', 'mail.example', 'cdn.example']
          .map((host, k) => {
            const allowed = !on || k === 0,
              y = 44 + k * 52
            return (
              box(74, y, 252, 42, allowed ? 'face' : 'soft', 3) +
              label(183, y + 27, host, allowed ? 'amount' : '') +
              group(297, y + 21, allowed ? path('M-8 0l6 6 11-13', 'allowed') : path('M-6-6 6 6M-6 6 6-6', 'check no'))
            )
          })
          .join('') +
        label(200, 228, on ? '1 of 3 hosts' : '3 of 3 hosts')
    }
    if (i === 35) {
      d =
        label(200, 46, 'journal byte on simulated disk') +
        byte
          .toString(2)
          .padStart(8, '0')
          .split('')
          .map((v, k) =>
            group(
              60 + k * 40,
              107,
              box(-18, -31, 36, 62, (byte ^ 36) & (128 >> k) ? 'lit' : 'hatch') +
                box(-14, -18, 28, 36) +
                label(0, 6, v, 'amount') +
                label(0, 52, 7 - k),
            ),
          )
          .join('') +
        label(200, 191, byte, 'amount') +
        label(200, 220, byte === 36 ? 'Checksum matches' : 'Checksum mismatch', byte === 36 ? '' : 'mismatch')
    }
    if (i === 42) {
      const vals = [3, 7, -2, 8, 2, 6]
      d =
        label(200, 46, 'input') +
        vals
          .map((v, k) =>
            on && k !== 2
              ? ''
              : group(
                  on ? 200 : 40 + (320 / vals.length) * (k + 0.5),
                  107,
                  box(-18, -31, 36, 62, k === 2 ? 'lit no' : 'hatch') + box(-14, -18, 28, 36) + label(0, 6, v, 'amount'),
                ),
          )
          .join('') +
        label(200, 186, 'failed', 'amount mismatch')
    }
    if (i === 49) {
      d =
        circle(93, 113, 68, 'hatch') +
        circle(93, 113, 60) +
        repeat(12, (k) => '<g transform="rotate(' + k * 30 + ' 93 113)">' + path('M93 60v6') + '</g>') +
        path(on ? 'M93 76v37l34-14' : 'M93 76v37l27 17') +
        circle(93, 113, 4, 'lit') +
        wire('M161 113H263', on) +
        circle(on ? 247 : 182, 113, 7, 'lit') +
        path('M284 60h-20v106h20M348 60h20v106h-20') +
        path(on ? 'M292 114l16 16 31-36' : 'M298 95l36 36m0-36-36 36', on ? 'check' : 'check no') +
        label(93, 212, 'Clock') +
        label(316, 212, on ? 'granted' : 'refused', on ? '' : 'mismatch')
    }
    if (i === 58) {
      const limit = amount,
        x = 25 + limit * 25
      d =
        repeat(14, (k) => box(29 + k * 25, 170 - 10 * k, 16, 24 + 10 * k, k < limit ? 'hatch' : 'thin soft')) +
        path('M19 194H381') +
        path('M' + x + ' 22V207', 'path') +
        path('M' + (x - 8) + ' 16h16l-8 12Z', 'lit') +
        label(200, 226, limit + ' / 14 steps')
    }
    if (i === 77 || i === 116) {
      const coords =
        i === 77
          ? [
              [38, 115],
              [139, 41],
              [139, 115],
              [139, 189],
              [246, 65],
              [246, 165],
              [358, 115],
            ]
          : [
              [48, 150],
              [200, 55],
              [352, 150],
            ]
      d =
        i === 77
          ? wire('M38 115L139 41 246 65 358 115 246 165 139 189 38 115H139L246 65M139 115L246 165', on) +
            circle(358, 193, 15) +
            label(358, 224, 'other')
          : wire('M48 150L200 55 352 150', on) +
            wire('M48 150H352', !on) +
            label(200, 20, 'relay') +
            label(48, 201, 'peer A') +
            label(352, 201, 'peer B')
      d += coords
        .map(([x, y], j) => circle(x, y, 18, 'face') + circle(x, y, 16, on || !j ? 'lit signal' : 'hatch'))
        .join('')
    }
    if (i === 82) {
      d = repeat(3, (k) =>
        group(
          80 + 120 * k,
          30,
          box(-36, 0, 72, 48, 'hatch') +
            box(-28, 8, 56, 32) +
            label(0, 29, 'part ' + (k + 1)) +
            wire('M0 48V122', on && k === 1) +
            circle(0, 86, 17) +
            path(on && k === 1 ? 'M-6 80l12 12m0-12-12 12' : 'M-7 86l5 6 10-12', on && k === 1 ? 'check' : '') +
            db(0, 132, on && k === 1 ? 'miss' : 'hit', on && k === 1, 0.78),
        ),
      )
    }
    if (i === 95) {
      d =
        repeat(3, (k) =>
          group(
            40 + k * 50,
            90 - k * 32,
            box(0, 0, 216, 114, 'face', 4) +
              box(0, 0, 216, 114, 'hatch', 4) +
              box(8, 8, 200, 98) +
              path('M8 25H208', 'thin') +
              circle(19, 16, 2, 'lit') +
              circle(28, 16, 2, 'soft'),
          ),
        ) +
        path('M165 75H241M165 95H323') +
        (on ? path('M165 115H279', 'path') : '') +
        label(210, 230, on ? '3 lines' : '2 lines', 'amount')
    }
    if (i === 124) {
      d =
        repeat(3, (j) =>
          group(0, 40 - j * 15, path('M48 94l152 76 152-76v15l-152 76L48 109Z', 'hatch') + iso(200, 18, 152, 'face')),
        ) +
        repeat(7, (k) =>
          path(
            'M' +
              (67 + 19 * k) +
              ' ' +
              (94.5 - 9.5 * k) +
              'l152 76M' +
              (67 + 19 * k) +
              ' ' +
              (113.5 + 9.5 * k) +
              'l152-76',
            'thin',
          ),
        ) +
        (on
          ? ''
          : [
              [200, 47],
              [143, 75.5],
              [238, 104],
              [181, 132.5],
            ]
              .map(([x, y]) => iso(x, y, 38, 'lit'))
              .join(''))
    }

    return '<svg aria-hidden="true" class="diagram" viewBox="0 -6 400 246">' + d + '</svg>'
  }

  const svg = (d, size = 16) =>
    '<svg viewBox="0 0 ' +
    size +
    ' ' +
    size +
    '" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    d +
    '</svg>'
  function stamp(i) {
    const g = (d) => '<g stroke-width="1.65">' + d + '</g>'
    const shadow = (d) => path(d, 'etch')
    const strata = (x, y, n = 3) => repeat(n, (k) => iso(x, y + 6 * (n - 1 - k), 19, 'face'))
    const cylinder = (x, y) =>
      group(
        x,
        y,
        path('M-16 0v21a16 6 0 0 0 32 0V0Z', 'face') +
          shadow('M-16 0v21a16 6 0 0 0 32 0V0Z') +
          path('M-16 7a16 6 0 0 0 32 0M-16 14a16 6 0 0 0 32 0') +
          oval(0, 0, 16, 6),
      )
    const icons = [
      cylinder(32, 21) + path('M27 21h10', 'thin'),
      repeat(5, (j) => box(13 + j * 8, 40 - 6 * j, 5, 9 + 6 * j, j < 3 ? 'etch' : 'face')) + path('M11 49H54'),
      path('M17 32h10q5 0 5-5v-6q0-5 5-5h7M27 32q5 0 5 5v6q0 5 5 5h7M27 32h17') +
        circle(16, 32, 6, 'etch') +
        repeat(3, (j) => circle(46, 16 + j * 16, 5)),
      repeat(3, (j) => oval(32, 39 - 7 * j, 17, 9, j === 2 ? 'face' : 'etch')) + path('M26 25h12m-6-4v8'),
      repeat(4, (j) => box(11 + j * 11, 18, 8, 28, j === 1 ? 'lit' : 'etch')),
      path('M12 12h40L37 33v13l-10 6V33Z', 'etch') + path('M19 22h26'),
      circle(32, 32, 20, 'etch') + circle(32, 32, 16) + path('M32 20v12l9 5') + circle(32, 32, 1, 'lit'),
      path('M12 44a22 22 0 1 1 40 0') +
        path('M18 41a15 15 0 1 1 28 0') +
        path('M32 39l10-17') +
        circle(32, 39, 3, 'lit'),
      box(16, 26, 32, 24, 'etch', 3) + path('M22 26v-5a10 10 0 0 1 20 0v5') + circle(32, 36, 5) + path('M32 41v4'),
      path('M13 32L32 13 51 32 32 51ZM13 32h38') +
        [
          [13, 32],
          [32, 13],
          [51, 32],
          [32, 51],
          [32, 32],
        ]
          .map(([x, y]) => circle(x, y, 5))
          .join(''),
      strata(32, 12, 4),
      repeat(3, (j) => box(10 + 5 * j, 22 - 5 * j, 33, 27, j < 2 ? 'etch' : 'face', 2)) +
        path('M20 20h33M27 26h11M27 31h18'),
      repeat(
        3,
        (j) =>
          box(12, 12 + 14 * j, 40, 11, 'face', 1.5) +
          circle(19, 17.5 + 14 * j, 1.8, 'lit') +
          path('M28 ' + (17.5 + 14 * j) + 'h18'),
      ),
      iso(32, 8, 11, 'etch') + iso(19, 22, 11, 'face') + iso(45, 22, 11, 'face') + iso(32, 36, 11, 'etch'),
      path('M11 42Q32-4 53 42M11 42H53') + circle(32, 19, 5, 'etch') + circle(14, 42, 5) + circle(50, 42, 5),
      strata(32, 16, 2) + iso(32, 16, 19, 'etch') + path('M22 21l19 9M41 21 22 30'),
      box(11, 14, 42, 29, 'face', 3) + path('M12 21H52M32 43V50M23 50H41M19 28H28M19 34H39'),
      path('M32 17v12M16 40V29h32v11M32 29v11') +
        box(25, 9, 14, 12, 'etch', 2) +
        repeat(3, (j) => box(10 + j * 16, 40, 12, 12, 'face', 2)),
      box(17, 17, 30, 30, 'etch', 3) +
        box(23, 23, 18, 18, 'face') +
        repeat(
          4,
          (j) => group(20 + j * 8, 0, path('M0 11V17M0 47V53')) + group(0, 20 + j * 8, path('M11 0H17M47 0H53')),
        ),
      path('M31 11 50 21 31 31 12 21Z', 'face') +
        path('M12 21 31 31V52L12 42Z', 'face') +
        path('M31 31 50 21V42L31 52Z', 'etch') +
        path('M21.5 16 40.5 26V33') +
        path('M50 31q5 1 6 7') +
        box(51, 38, 9, 12, 'face', 1.5) +
        circle(55.5, 41.5, 1, 'lit'),
    ]
    return svg(g(icons[i]), 64)
  }
  // A Place has its own writer. Only the starting rows come from the parent.
  function childDiagram() {
    const created = childPhase > 0
    const edited = childPhase === 2
    const commit = (x, version, rows) =>
      group(
        x,
        58,
        circle(0, 0, 22, version === 7 ? 'hatch' : 'face') +
          circle(0, 0, 17) +
          label(0, 6, version, 'amount') +
          label(0, -31, rows + ' rows'),
      )
    const parent =
      label(50, 64, 'Parent', 'sceneTitle') +
      path(edited ? 'M83 58H354' : 'M83 58H276') +
      commit(120, 6, 3) +
      commit(198, 7, 4) +
      commit(276, 8, 5) +
      (edited ? commit(354, 9, 6) : '')
    const stem = path('M198 81V149m-5-7 5 7 5-7', created ? 'path' : 'thin soft')
    const child =
      label(50, 180, 'Child', 'sceneTitle') +
      stem +
      (created
        ? db(198, 165, '4 rows', false, 0.91) +
          (edited ? path('M238 181H298m-7-5 7 5-7 5') + db(342, 165, '3 rows', true, 0.91) : '')
        : box(159, 154, 78, 64, 'pending-place', 8) + path('M188 186h20m-10-10v20'))
    return parent + child
  }
  function branchDiagram() {
    const stack = (x, y, title) => {
      const plate = (dy, c) =>
        path('M-69 ' + dy + 'l69 32 69-32v8L0 ' + (dy + 40) + 'l-69-32Z', c) + iso(0, dy - 32, 69, 'face')
      return (
        '<g class="' +
        (title === 'Branch' ? 'branch' : 'main-stack') +
        '">' +
        group(
          x,
          y,
          '<g class="slabs">' +
            repeat(5, (k) => plate((4 - k) * 10, k === 3 ? 'etch layer' : k === 0 ? 'side' : 'etch')) +
            path('M-54 0 0-25 54 0 0 25Z', 'thin soft') +
            '<g transform="translate(-14 -11) scale(.046 .039)"><use href="#animal" fill="currentColor" stroke="none"/></g></g>' +
            label(0, 108, title) +
            label(0, 133, '$12', 'price'),
        ) +
        '</g>'
      )
    }
    return (
      path('M47 196v13h106M353 196v13H247', 'thin soft') +
      label(200, 214, 'One Store', 'sceneTitle') +
      path('M168 83H231m-8-6 8 6-8 6', 'path') +
      stack(93, 50, 'Main') +
      stack(307, 50, 'Branch')
    )
  }
  // Adoption moves main to the branch head and removes the separate branch.
  function updateFork(art) {
    const main = art.querySelector('.main-stack'),
      branch = art.querySelector('.branch')
    for (const stack of [main, branch]) {
      const edited = stack === main ? phase === 2 : phase === 1
      const price = stack.querySelector('.price')
      const text = phase === 2 || (phase === 1 && stack === branch) ? '$15' : '$12'
      if (price.textContent !== text) price.textContent = text
      stack.classList.toggle('updated', edited)
    }
    if (phase !== 0) branch.classList.remove('forking')
    art.classList.toggle('adopted', phase === 2)
    art.querySelector('.path').style.visibility = phase === 0 ? 'visible' : 'hidden'
  }
  const down = matchMedia('(prefers-reduced-motion: reduce)')
  const small = matchMedia('(max-width:720px)')
  let current = 0
  function state(i) {
    if (i === 1)
      return [
        [
          'Change the branch price to $15',
          'A Place’s database is its Store. Tap to try a $15 price on a branch while main keeps serving $12.',
        ],
        ['Adopt the branch', 'Only the branch changed to $15. Main still serves $12. Tap to apply the change to main.'],
        [
          'Reset the price example',
          'Main now serves $15. It adopted the change in one step and the separate branch is gone.',
        ],
      ][phase]
    if (i === 5)
      return [
        [
          'Create a child Place from commit 7',
          'The parent is at commit 8. Tap to start a new Place from commit 7, when it had four rows.',
        ],
        [
          'Add a row to the parent and remove one from the child',
          'The child starts with four rows. Tap to add one row to the parent and remove one from the child.',
        ],
        [
          'Reset the child Place example',
          'The parent now has six rows and the child has three. Each writes to its own Store.',
        ],
      ][childPhase]
    if (i === 15)
      return [
        'Row 3',
        'Ada’s five orders add up to $' +
          (21 + row) +
          '. Editing row 3 updates the sum without rereading all five orders.',
      ]
    if (i === 19)
      return ['Row 3', 'All three subscribers see ' + row + ' in row 3. Each update sends only the changed row.']
    if (i === 35)
      return [
        'Tap a bit to flip it',
        byte === 36
          ? 'The journal stores a checksum for this record. Flip a bit to see how the Store detects damage.'
          : 'The byte changed from 36 to ' + byte + '. The saved checksum no longer matches the record.',
      ]
    if (i === 58)
      return [
        'Steps',
        amount === 14
          ? 'All 14 steps finished within the compute budget.'
          : 'The task stops after ' + amount + (amount === 1 ? ' step' : ' steps') + '. It needs 14 to finish.',
      ]
    if (i === 68)
      return flipped.has(i)
        ? [
            'Reset example',
            'The new grant covers only api.example. The original holder keeps its three permitted hosts.',
          ]
        : [
            'Restrict access to api.example',
            'This key can identify a client to three hosts. Narrow the grant before passing it on.',
          ]
    const k = +flipped.has(i)
    return [toggles[i][k], toggles[i][k + 2]]
  }
  function make(tag, cls = '', txt = '') {
    let e = document.createElement(tag)
    e.className = cls
    if (txt) e.textContent = txt
    return e
  }
  function exhibit(i) {
    const demo = make('section', 'demo')
    const result = make('output')
    result.setAttribute('aria-live', 'polite')
    const range = [15, 19, 58].includes(i),
      bits = i === 35
    const play = make(range || bits ? 'div' : 'button', 'play')
    const art = make('span', 'art')
    play.append(art)
    demo.append(play, result)
    function update() {
      const [action, note] = state(i)
      if (i !== 1 || !art.firstChild) {
        art.querySelector('svg')?.remove()
        art.insertAdjacentHTML('afterbegin', diagram(i))
      }
      if (i === 1) updateFork(art)
      result.textContent = note
      if (!range) {
        if (bits)
          for (const [k, b] of art.querySelectorAll('button').entries())
            b.setAttribute('aria-pressed', Boolean(byte & (128 >> k)))
        if (!bits) play.setAttribute('aria-label', action)
      }
    }

    if (range) {
      const lab = make('label'),
        input = make('input')
      input.type = 'range'
      input.min = 1
      input.max = i === 58 ? 14 : 20
      input.value = i === 58 ? amount : row
      input.setAttribute('aria-label', i === 58 ? 'Step limit' : cards[i - 1].title + ' row 3')
      lab.append(state(i)[0], input)
      play.append(lab)
      input.oninput = () => {
        if (i === 58) amount = +input.value
        else row = +input.value
        update()
      }
    } else if (bits) {
      const keys = make('span', 'bits')
      for (let j = 7; j >= 0; j--) {
        const b = make('button')
        b.setAttribute('aria-label', 'Flip bit ' + j)
        b.onclick = () => {
          byte ^= 1 << j
          update()
        }
        keys.append(b)
      }
      art.append(keys)
      play.append(make('span', 'hint', state(i)[0]))
    } else {
      play.onclick = () => {
        if (i === 1) phase = (phase + 1) % 3
        else if (i === 5) childPhase = (childPhase + 1) % 3
        else if (flipped.has(i)) flipped.delete(i)
        else flipped.add(i)
        update()
      }
    }
    update()
    return demo
  }

  // A scene is either a custom drawing function or an action and two sets of three labels.
  const scenes = {
    2: ['Restart the Store', 'v12', 'Pin', 'Saved', 'v12', 'Pin', 'Retained'],
    3: ['Move main first', 'Main v1', 'Branch v2', 'Adopted', 'Main v3', 'Branch v2', 'Diverged'],
    4: ['Abort the write', 'Rows', 'Label', 'Pending', 'No rows', 'No label', 'Aborted'],
    6: ['Rehearse rename', 'accounts', 'Offline', 'customers?', 'accounts', 'Private copy', 'Rename plan'],
    7: ['Add a default', 'Row v1', 'Read', 'Balance', 'Row v1', 'Read', 'Bonus 7'],
    8: placeScene,
    9: ['Abort transfer', '$30', 'Pending', '$20', '$30', 'Aborted', '$20'],
    10: ['Encode a row', 'Key', 'Value', '—', '42', '“Ada”', 'Row 42'],
    11: ['Find key 8', 'Root', 'Keys 5–9', 'Leaf', 'Root', 'Keys 5–9', 'Row 8'],
    12: ['Insert Ada again', 'Ada', 'Unique', 'Saved', 'Ada', 'Duplicate', 'Conflict'],
    13: ['Sweep expired rows', 'Live', 'Expired', 'Live', 'Live', 'Removed', 'Live'],
    14: ['Append an event', 'Event 1', 'Event 2', '—', 'Event 1', 'Event 2', 'Event 3'],
    16: ['Read cold page', 'Disk', 'Page 7', '—', 'Disk', 'Page 7', 'In RAM'],
    17: placeScene,
    18: placeScene,
    20: ['Leave the room', 'Alice', 'Room', 'Bob', 'Alice', 'Room', 'Offline'],
    21: placeScene,
    22: placeScene,
    23: ['Generate clients', 'Entry', 'Query', 'Schema', 'TypeScript', 'Swift', 'Rust'],
    24: ['Reconcile with server', 'Local 3', 'Predicted', 'Server 2', 'Local 2', 'Synced', 'Server 2'],
    25: workflowScene,
    26: workflowScene,
    27: workflowScene,
    28: workflowScene,
    29: workflowScene,
    30: workflowScene,
    31: workflowScene,
    32: workflowScene,
    33: ['Cut power', 'Synced', 'Unsynced', 'Pending', 'Synced', 'Rolled back', 'Torn'],
    34: ['Tear the write', 'Part 1', 'Part 2', 'Part 3', 'Written', 'Written', 'Old data'],
    36: ['Advance time', '10:00', '10:00', '10:00', '11:00', '11:01', '10:59'],
    37: ['Cut A to B', 'A to B', 'Open', 'B to A', 'Blocked', 'One way', 'Open'],
    38: ['Change seed', 'A', 'B', 'C', 'C', 'A', 'B'],
    39: ['Replay token', 'Step 1', 'Step 2', 'Failure', 'Step 1', 'Step 2', 'Same fault'],
    40: ['Record a call', 'Host', 'Clock', '12:15', 'Host', 'Clock', 'Tape'],
    41: ['Disconnect host', 'Host', 'Tape', '12:15', 'Offline', 'Tape', '12:15'],
    43: ['Check an empty case', 'Cases', 'Law', 'Checked', 'No cases', 'Law', 'Vacuous'],
    44: ['Explore one level', 'Start', 'Depth 0', '1 state', 'Start', 'Depth 1', '3 states'],
    45: ['Check invalid trace', 'A', 'B', 'Allowed', 'A', 'C', 'Rejected'],
    46: ['Include crashes', 'Store', 'Retain', 'Bounded', 'Store', 'Crash', 'Bounded'],
    47: ['Show proof scope', 'CoreIR', 'Ownership', 'Lean 4', 'Model', 'Property', 'Proved'],
    48: ['Move the writer', 'Host A', 'Epoch 1', 'A writes', 'Host B', 'Epoch 2', 'A fenced'],
    50: ['Grant file access', 'File', 'Network', 'Clock', 'Allowed', 'No grant', 'No grant'],
    51: ['Narrow to read only', 'Read', 'Write', 'Directory', 'Read', 'Denied', 'Directory'],
    52: ['Request network', 'Files', 'Files only', 'Allowed', 'Network', 'Files only', 'Refused'],
    53: ['Spawn a task', 'Scope', '8 KiB', '—', 'Scope', '6 KiB', 'Task 2 KiB'],
    54: ['Reach checkpoint', 'Loop', 'Cancel', 'Running', 'Loop', 'Check', 'Stopped'],
    55: ['Trigger a failure', 'Caller', 'Closure', 'Write', 'Caller', 'Error', 'Write stays'],
    56: ['Reserve 4 KiB', 'Parent', '12 KiB', '—', 'Parent', '8 KiB', 'Task 4 KiB'],
    57: ['Request 9 KiB', '8 KiB cap', '4 KiB', 'Allowed', '8 KiB cap', '9 KiB', 'Capacity'],
    59: ['Spend 3 steps', 'Scope 10', 'Child 0', '10 left', 'Scope 10', 'Child 3', '7 left'],
    60: ['Size eight items', '1 item', '4 B each', '4 B', '8 items', '4 B each', '32 B'],
    61: ['Give task 2 KiB', 'Pool', '8 KiB', 'Task 2 KiB', 'Pool', '6 KiB', 'Task 4 KiB'],
    62: ['Take another step', 'Step 5', '5 of 5', 'Done', 'Step 6', '5 of 5', 'OutOfTime'],
    63: ['Spend task bytes', 'Task', '2 KiB left', 'Grant 1 KiB', 'Task', '0 B left', 'From grant'],
    64: ['Allocate in cleanup', 'noalloc', 'Cleanup', 'Allowed', 'noalloc', 'Allocate', 'Refused'],
    65: ['Pass the secret', 'Secret', '••••', 'Caller', 'Caller', '••••', 'Callee'],
    66: ['Try without a grant', 'secret fn', 'Grant', 'Call', 'secret fn', 'No grant', 'Refused'],
    67: ['Format diagnostic', 'Secret', 'Format', '—', 'Secret', 'Format', '[secret]'],
    69: ['Seal the vault', 'Host', 'Empty', 'Offline', 'Host', 'Sealed', 'Ready'],
    70: ['Remove a binding', 'Manifest', 'Vault', 'Match', 'Manifest', 'Missing', 'Mismatch'],
    71: ['Stage next key', 'Key 1', 'Active', 'Process 1', 'Key 2', 'Staged', 'Process 1'],
    72: ['Add recovery key', 'Backup', 'No key', 'Locked', 'Backup', 'Key', 'Recovered'],
    73: ['Change the body', 'Body A', 'Callee', 'Rev A', 'Body B', 'Callee', 'Rev B'],
    74: ['Describe index', 'Declaration', 'Revision', '—', 'Identity', 'Revision', 'Index entry'],
    75: ['Read revision', 'Function', 'Running', '—', 'Function', 'Running', '32 bytes'],
    76: ['Edit a comment', 'Code A', 'Comment', 'Rev A', 'Code A', 'Recheck', 'Rev A'],
    78: ['Edit the body', 'cart.add', 'Body A', 'Rev A', 'cart.add', 'Body B', 'Rev B'],
    79: ['Run another check', 'Inputs', 'Checked', 'Stored', 'Same', 'Unchanged', 'Reused'],
    80: ['Change target', 'Function', 'Target A', 'Reused', 'Function', 'Target B', 'Build'],
    81: ['Build a missing part', 'Client', 'Builder', 'Depot', 'Miss', 'Compile', 'Signed'],
    83: ['Fetch artifact', 'Builder', 'Signed', 'Depot', 'Depot', 'Verify', 'Client'],
    84: ['Send test suite', 'Client', 'Worker A', 'Worker B', 'Tests', 'Run', 'Run'],
    85: ['Edit an input', 'Eligible', 'Same', 'Reused', 'Eligible', 'Changed', 'Rerun'],
    86: ['Explain the plan', '3 tests', 'Explain', '—', '3 tests', 'Plan', 'None run'],
    87: ['Check again', 'Extraction', 'Proved', 'Saved', 'Same key', 'Matched', 'Reused'],
    88: ['Ignore pins', 'Pin', 'Pack kept', 'Readable', 'Pin', 'Retired', 'Violation'],
    89: ['Run in browser', 'Compute', 'Wasm', 'Tab', 'Input 2', 'Double', 'Output 4'],
    90: ['Generate bindings', 'Export', 'Type', '—', 'Export', 'Binding', 'TypeScript'],
    91: ['Start streaming', 'Server', 'Wasm', 'Tab', 'Server', 'Stream', 'Compile'],
    92: ['Request a third page', '64 KiB', '64 KiB', 'Fixed', '64 KiB', '64 KiB', 'Refused'],
    93: ['Recurse again', 'Frame 1', 'Frame 2', 'Limit 2', 'Frame 1', 'Frame 2', 'Stack'],
    94: ['Send 9 KiB', '8 KiB cap', '7 KiB', 'Fits', '8 KiB cap', '9 KiB', 'Too large'],
    96: ['Compare results', 'Input 2', 'Native', 'Wasm', 'Double', '4', '4'],
    97: fleetScene,
    98: fleetScene,
    99: fleetScene,
    100: fleetScene,
    101: fleetScene,
    102: fleetScene,
    103: fleetScene,
    104: fleetScene,
    105: fleetScene,
    106: fleetScene,
    107: fleetScene,
    108: fleetScene,
    109: fleetScene,
    110: fleetScene,
    111: fleetScene,
    112: ['Wait for target', 'Commit', 'Pending', 'Ticket', 'Commit', 'Reached', 'Ready'],
    113: ['Open a connection', 'Peer A', 'iroh', 'Peer B', 'Peer A', 'QUIC', 'Peer B'],
    114: ['Dial known peer', 'Peer A', 'Peer ID', 'Peer B', 'Peer A', 'TLS 1.3', 'Peer B'],
    115: ['Schedule a probe', 'Round 1', 'Waiting', 'Timer', 'Round 1', 'Probe', 'Challenge'],
    117: ['Enable both ends', 'Offered', 'Off', 'One path', 'Offered', 'Offered', 'Multipath'],
    118: ['Add a loss penalty', 'A 12 ms', 'B 15 ms', 'Path A', 'A 22 ms', 'B 15 ms', 'Path B'],
    119: ['Improve B by 1 ms', 'A 20 ms', 'Need 5 ms', 'B 19 ms', 'A 20 ms', 'Need 5 ms', 'B 18 ms'],
    120: ['Select path B', 'Path A', 'Stream', 'B ready', 'A ready', 'Stream', 'Path B'],
    121: ['Use a moved value', 'Owner A', 'Move', 'Owner B', 'Refused', 'Moved', 'Owner B'],
    122: ['Leave scope', 'Scope', 'Resource', 'In use', 'Scope', 'Cleanup', 'Released'],
    123: ['Take ownership', 'Caller', 'View', 'Caller', 'Caller', 'Take', 'Callee'],
    125: ['Compile for development', 'Source', 'Direct', '—', 'Source', 'Direct', 'Native'],
    126: benchmarkScene,
    127: ['Build release', 'Release', 'Direct', '—', 'Release', 'Direct', 'Native'],
    128: benchmarkScene,
    129: packageScene,
    130: packageScene,
    131: packageScene,
    132: packageScene,
    133: packageScene,
    134: packageScene,
    135: packageScene,
    136: packageScene,
    137: packageScene,
  }
  const concise = {
    3: 'A branch can replace main in one step if main has stayed at the original commit since the fork.',
    6: 'Rehearse renaming accounts to customers on a private copy. The offline Store keeps accounts.',
    7: 'A new field with a default can appear when you read an old row, without rewriting the row.',
    8: 'Restore a backup into a new Place. The original keeps its history and identity.',
    10: 'New rows use the declared schema. Older rows can keep their bytes and decode on read.',
    11: 'B+ trees keep keys in order across 4 KiB pages. Large values spill into separate immutable frames.',
    12: 'A duplicate key in a unique index returns a conflict. The transaction must then abort.',
    16: 'Tiered tables can exceed RAM. Read a cold page and the Store brings it in from disk or S3.',
    25: 'Each Place commits locally. After saving its decision, the coordinator sends Commit to Payments and Stock.',
    33: 'Cut power to a simulated mount. Unsynced changes roll back and part of a pending durable write can survive.',
    46: 'TLC explored up to 3,662,469 states in a bounded model of Store retention, including crashes.',
    49: 'A function needs a Clock parameter to read the time. Without one, the checker refuses the call.',
    89: 'Compile a compute function to Wasm and run it inside a browser tab.',
    105: 'Within the preferred tier, Fleet compares completion cost when all hosts have comparable data, otherwise load.',
    108: 'Fleet estimates the cost of moving tightly coupled Places as a group. The operator decides.',
    111: 'Three consecutive 30-second windows of net benefit trigger a recommendation. Placement stays the same.',
    114: 'Dial a known peer by its public key. Both endpoints authenticate over QUIC.',
    115: 'A state machine schedules probes, tracks challenges and decides when to back off.',
    116: 'If a direct connection fails, peers can use a verified relay. Inbound grants still apply.',
    117: 'Both peers have to offer multipath. The application supplies the address of each path.',
  }
  const list = $('topics'),
    features = $('features'),
    focusArea = $('focus')
  const saved = chapters.map((chapter) => chapter.items[0])

  function glyph(c) {
    return (
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      icons[c.icon]
        .map(
          ([t, a]) =>
            '<' +
            t +
            ' ' +
            Object.entries(a)
              .map(([k, v]) => k + '="' + v + '"')
              .join(' ') +
            '/>',
        )
        .join('') +
      '</svg>'
    )
  }
  // Places drawings for #8, #17, #18, #21 and #22. Every Place is the same small fold: a gabled
  // house with a nameplate, a shaded east wall, a fence and one pen nib on the ridge for its single
  // writer. The nib inks in while that Place writes. Uses the tiles.js helpers in scope.
  function placeScene(n, on) {
    const nib = (x, y, c) =>
      group(
        x,
        y,
        path('M0-19 5.5-10.5 4-4H-4L-5.5-10.5Z', c) +
          box(-4.5, -4, 9, 4) +
          path('M0-15v6', 'thin') +
          circle(0, -9, 1.1, 'side'),
      )
    const fence = (x, g, dir) =>
      path('M' + (x + 8 * dir) + ' ' + g + 'v-15M' + (x + 16 * dir) + ' ' + g + 'v-15', 'thin') +
      path('M' + x + ' ' + (g - 6) + 'h' + 20 * dir + 'M' + x + ' ' + (g - 11) + 'h' + 20 * dir, 'thin')
    function fold(x, w, top, ground, rise, o = {}) {
      const cx = x + w / 2,
        ridge = top - rise
      const roof = 'M' + (x - 6) + ' ' + top + 'L' + cx + ' ' + ridge + 'L' + (x + w + 6) + ' ' + top + 'Z'
      if (o.pending)
        return (
          path('M' + Math.max(8, x - 14) + ' ' + ground + 'H' + Math.min(392, x + w + 14), 'thin soft') +
          box(x, top, w, ground - top, 'pending-place', 1) +
          path(roof, 'pending-place')
        )
      let d =
        path('M' + Math.max(8, x - 22) + ' ' + ground + 'H' + Math.min(392, x + w + 22), 'thin') +
        (o.fence?.includes('l') ? fence(x, ground, -1) : '') +
        (o.fence?.includes('r') ? fence(x + w, ground, 1) : '') +
        box(x, top, w, ground - top, 'face', 1) +
        box(x + w - 7, top, 7, ground - top, 'hatch', 0) +
        path(roof, 'face') +
        path('M' + cx + ' ' + ridge + 'L' + (x + w + 6) + ' ' + top + 'H' + cx + 'Z', 'hatch') +
        path(roof)
      if (o.name) {
        const pw = o.name.length * 7.8 + 14
        d += box(cx - pw / 2, top - 25, pw, 19, 'face', 2) + label(cx, top - 10.5, o.name)
      }
      return d + nib(cx, ridge, o.writing ? 'lit new' : 'face')
    }
    // A solid arrowhead pointing right (dir 1) or left (dir -1) with its tip at x, y.
    const head = (x, y, on, dir = 1, still = on ? 'lit new' : 'soft') =>
      path('M' + (x - 7 * dir) + ' ' + (y - 5) + 'L' + x + ' ' + y + 'L' + (x - 7 * dir) + ' ' + (y + 5) + 'Z', still)
    const fresh = (d) => '<g class="new">' + d + '</g>'
    const title = (x, y, t, lit) => label(x, y, t, 'sceneTitle' + (lit ? ' accent new' : ''))
    let art = '',
      action = '',
      note = ''

    if (n === 17) {
      // The Place commits the note before Runner updates the browser’s live query.
      art =
        box(10, 44, 130, 120, 'face', 4) +
        path('M10 58H140', 'thin') +
        repeat(3, (k) => circle(21 + k * 8, 51, 1.8, k ? 'face' : 'lit')) +
        box(20, 70, 110, 32, 'face', 2) +
        (on ? label(75, 91, 'New note') : label(68, 91, 'Buy hay') + path('M101 78v16', 'path')) +
        path('M20 114H130', 'thin') +
        (on ? circle(30, 138, 3.5, 'lit new') + label(76, 143, 'Buy hay', 'accent new') : label(75, 143, 'No notes')) +
        fold(184, 192, 66, 166, 40, { name: 'notes', fence: 'lr', writing: on }) +
        wire('M144 86H188', on) +
        head(195, 86, on) +
        box(196, 78, 84, 48, 'face', 3) +
        path('M196 90H280', 'thin') +
        circle(204, 84, 1.5, 'side') +
        label(238, 115, 'write_note') +
        wire('M280 104H298', on) +
        head(305, 104, on) +
        db(338, 86, '', on, 0.8) +
        label(338, 91, on ? '1 row' : '0 rows', 'sceneTitle' + (on ? ' accent new' : '')) +
        wire('M312 133Q304 142 288 142H154', on) +
        head(147, 142, on, -1) +
        label(232, 158, 'Runner', on ? 'accent new' : '') +
        label(346, 29, 'one writer') +
        label(338, 158, 'Store') +
        title(75, 188, 'browser') +
        title(280, 188, 'Place')
      action = on ? 'Show the draft' : 'Save the note'
      note = on
        ? 'The Place saved “Buy hay” in its Store. After the commit, Runner sent the changed row to the browser’s query.'
        : 'A Place keeps data together with the code that changes it. Its Store has one writer. Here, “Buy hay” is still a draft.'
    }

    if (n === 18) {
      // The Hub records each key once and creates that key's child Place on first sight.
      art =
        circle(26, 120, 11, 'face') +
        circle(26, 120, 4, 'hatch') +
        path('M37 120H76M62 120v8M70 120v10') +
        title(44, 156, 'key A') +
        label(44, 176, 'seed s') +
        wire('M82 120H100', on) +
        head(107, 120, on) +
        fold(110, 104, 76, 166, 40, { name: 'Hub', fence: 'lr', writing: on }) +
        box(121, 90, 78, 24, 'face', 2) +
        label(160, 107, 'key B') +
        (on
          ? fresh(box(121, 122, 78, 24, 'face', 2) + label(160, 139, 'key A', 'accent'))
          : box(121, 122, 78, 24, 'pending-place', 2)) +
        title(162, 188, on ? 'Created' : '1 child', on) +
        path('M214 120H230Q238 120 238 112V78Q238 70 246 70H255', 'thin') +
        head(262, 70, false, 1, 'side') +
        fold(262, 116, 48, 92, 20) +
        label(298, 76, 'key B') +
        db(350, 58, '', false, 0.42) +
        wire('M238 113V156Q238 164 246 164H255', on) +
        head(262, 164, on) +
        (on
          ? fresh(
              fold(262, 116, 142, 186, 20, { writing: true }) +
                label(298, 170, 'key A', 'accent') +
                db(350, 152, '', true, 0.42),
            )
          : fold(262, 116, 142, 186, 20, { pending: true }) + label(320, 170, 'no Place yet'))
      action = on ? 'Before the request' : 'Request key A'
      note = on
        ? 'The Hub created a Place for key A. Retry with seed s to get Exists and the same Place. A different seed for key A returns Conflict.'
        : 'The Hub has one child Place, for key B. A request brings key A with its seed s.'
    }

    if (n === 8) {
      // A sealed point-in-time backup becomes a second Place. The original is never touched.
      art =
        fold(14, 110, 70, 166, 32, { name: 'A', fence: 'r' }) +
        db(66, 90, '', false, 0.8) +
        label(66, 96, 'now', 'amount') +
        circle(38, 154, 3, 'lit') +
        label(74, 159, 'serving') +
        title(69, 188, 'Original') +
        path('M128 110H150', 'thin') +
        head(156, 110, false, 1, 'side') +
        label(200, 74, '12:00', 'amount') +
        box(162, 86, 76, 50, 'face', 2) +
        path('M162 136 192 110M238 136 208 110', 'thin') +
        path('M162 86l38 28 38-28', '') +
        circle(200, 114, 8, 'lit') +
        title(200, 188, 'Backup') +
        wire('M242 110H262', on) +
        head(269, 110, on) +
        (on
          ? fresh(
              fold(276, 110, 70, 166, 32, { name: 'B', fence: 'l', writing: true }) +
                db(328, 90, '', true, 0.8) +
                label(328, 96, '12:00', 'amount accent') +
                label(328, 159, 'new identity'),
            )
          : fold(276, 110, 70, 166, 32, { pending: true })) +
        label(331, 188, 'New Place', 'sceneTitle' + (on ? ' accent new' : ''))
      action = on ? 'Before the restore' : 'Restore to a new Place'
      note = on
        ? 'Place B starts with the noon data in its own Store. Place A keeps its current data and continues serving.'
        : 'Place A keeps serving its current data. A sealed backup holds its Store as it was at 12:00.'
    }

    if (n === 21) {
      // The order and its send_receipt trigger share one transaction, so they land together.
      const table = (x, name, row) =>
        box(x, 96, 68, 56, 'face', 2) +
        path('M' + x + ' 115h68M' + x + ' 133h68', 'thin') +
        label(x + 34, 110, name) +
        box(x + 4, 119, 60, 10, 'hatch', 1) +
        (on ? label(x + 34, 148, row, 'accent new') : '')
      art =
        fold(40, 320, 66, 172, 34, { name: 'orders', fence: 'lr', writing: on }) +
        label(106, 88, 'one transaction') +
        box(46, 96, 120, 62, on ? 'face' : 'pending-place', 3) +
        box(54, 102, 104, 22, 'face', 2) +
        label(106, 118, 'order 42') +
        box(54, 128, 104, 22, 'face', 2) +
        label(106, 144, 'send_receipt') +
        (on ? fresh(circle(164, 156, 9, 'face') + path('M159.5 156l3 3 6-6.5', 'check')) : '') +
        wire('M170 127H187', on) +
        head(194, 127, on) +
        label(274, 88, 'Store', 'sceneTitle') +
        table(198, 'orders', '42') +
        table(282, 'triggers', 'receipt') +
        (on ? path('M198 158v5H350v-5M274 163v4', 'thin new') : '') +
        title(200, 191, on ? 'Committed together' : 'Pending', on)
      action = on ? 'Before the commit' : 'Commit the order'
      note = on
        ? 'Order 42 and its trigger committed together. Had the commit failed, the Store would hold neither.'
        : 'One transaction holds order 42 and its send_receipt trigger. Neither is in the Store yet.'
    }

    if (n === 22) {
      // The serving Place keeps time; each minute's trigger runs send_report and the next one waits.
      const a = ((on ? 6 : 0) * Math.PI) / 180
      const rows = on
        ? [
            ['12:00', 1],
            ['12:01', 2],
            ['12:02', 3],
          ]
        : [
            ['12:00', 1],
            ['12:01', 0],
            ['', 0],
          ]
      art =
        fold(120, 160, 84, 176, 56, { fence: 'lr', writing: on }) +
        circle(200, 64, 15, 'face') +
        repeat(12, (k) => '<g transform="rotate(' + k * 30 + ' 200 64)">' + path('M200 51.5v2.5', 'thin') + '</g>') +
        path('M200 64V57') +
        path(
          'M200 64L' + (200 + 11 * Math.sin(a)).toFixed(2) + ' ' + (64 - 11 * Math.cos(a)).toFixed(2),
          on ? 'check new' : '',
        ) +
        circle(200, 64, 1.6, 'side') +
        box(134, 88, 124, 82, 'face', 2) +
        label(196, 102, 'triggers') +
        path('M134 108H258M134 129H258M134 150H258', 'thin') +
        rows
          .map(([t, s], k) => {
            const y = 123 + k * 21,
              c = on && k === 2 ? ' new' : ''
            return (
              (t ? label(172, y, t, c.trim()) : '') +
              (s === 1 || s === 2
                ? group(228, y - 5, path('M-6 0l4 4 8-8', 'allowed' + (s === 2 ? ' new' : '')))
                : t
                  ? label(228, y, 'next', c.trim())
                  : '')
            )
          })
          .join('') +
        label(62, 112, 'every minute') +
        label(62, 146, on ? '12:01' : '12:00', 'amount' + (on ? ' accent new' : '')) +
        wire('M284 130H303', on) +
        head(310, 130, on) +
        box(312, 100, 60, 70, 'face', 2) +
        path('M322 114h40M322 122h28', 'thin') +
        (on ? '' : label(342, 152, '1', 'amount')) +
        (on
          ? fresh(
              box(320, 92, 60, 70, 'face', 2) +
                path('M330 106h40M330 114h28', 'thin') +
                label(350, 144, '2', 'amount accent'),
            )
          : '') +
        title(200, 192, 'serving Place') +
        title(346, 192, 'send_report')
      action = on ? 'Reset the clock' : 'Advance a minute'
      note = on
        ? 'At 12:01 the Place generated a second report and scheduled the next one for 12:02.'
        : 'This Place runs send_report every minute. The first report is ready and the next one is due at 12:01.'
    }

    return { art, action, note }
  }

  // Workflows #25–32: one checkout told across eight drawings. The Coordinator sits
  // on top; Order, Payments and Stock are separate Places below, each with its own
  // Store. Messages, receipts and decisions travel on the wires between them.
  // Payments starts with $100; the order reserves, then pays or releases, $30.
  function workflowScene(n, on) {
    const legs = [
      ['order', 'Order', 72],
      ['pay', 'Payments', 200],
      ['stock', 'Stock', 328],
    ]
    const wires = {
      order: 'M112 31H86Q72 31 72 45V88',
      pay: 'M200 54V88',
      stock: 'M292 31H314Q328 31 328 45V88',
    }
    const ups = { order: 'M105 26l7 5-7 5Z', pay: 'M195 61l5-7 5 7Z', stock: 'M299 26l-7 5 7 5Z' }
    const downs = { order: 'M67 84h10l-5 6Z', pay: 'M195 84h10l-5 6Z', stock: 'M323 84h10l-5 6Z' }
    const held = { amt: '$70', text: '$30 held', band: true }
    const stockHeld = { text: 'item held', band: true }
    const saved = { stamp: 'commit', text: 'commit saved' }
    const receipt = (t, dir = 'up') => ({ t, kind: 'receipt', dir })
    const msg = (t, dir = 'down') => ({ t, kind: 'msg', dir })
    function spec(k) {
      const s = {
        coord: { stamp: 'none', text: 'waiting' },
        order: { text: 'saved' },
        pay: held,
        stock: stockHeld,
        chips: {},
        live: [],
        focus: [],
      }
      const set = (o) => Object.assign(s, o)
      if (n === 25)
        set(
          k
            ? {
                coord: saved,
                pay: { amt: '$70', text: '$30 paid' },
                stock: { text: 'item sold' },
                order: { text: 'message queued' },
                chips: { pay: msg('Commit'), stock: msg('Commit') },
                focus: ['coord', 'order', 'pay', 'stock'],
              }
            : {
                coord: { stamp: 'none', text: 'deciding' },
                order: { text: 'message queued' },
                focus: ['coord', 'order', 'pay', 'stock'],
              },
        )
      if (n === 26)
        set({
          order: k ? { text: 'both saved', env: 'saved' } : { text: 'pending', env: 'pending' },
          pay: { amt: '$100', text: 'available' },
          stock: { text: 'item available' },
          live: k ? ['order'] : [],
          up: k ? ['order'] : [],
          focus: ['order'],
        })
      if (n === 27)
        set({
          coord: { stamp: 'none', text: k ? 'receipt in' : 'reserving' },
          pay: k ? held : { amt: '$100', text: 'available' },
          chips: { pay: k ? receipt('$30 receipt') : msg('reserve $30') },
          focus: ['pay'],
        })
      if (n === 28)
        set({
          coord: k ? saved : { stamp: 'none', text: 'receipts in' },
          chips: { pay: receipt('$30 receipt'), stock: receipt('receipt') },
          quiet: k,
          focus: ['coord'],
        })
      if (n === 29)
        set(
          k
            ? {
                coord: { stamp: 'commit', text: 'decision loaded' },
                chips: { pay: msg('Commit'), stock: msg('Commit') },
                focus: ['coord'],
              }
            : { coord: { stamp: 'commit', text: 'stopped', down: true }, focus: ['coord'] },
        )
      if (n === 30)
        set({
          coord: { stamp: 'commit', text: k ? 'receipt found' : 'restarted' },
          chips: {
            pay: k ? receipt('original receipt') : { t: 'reserve again?', kind: 'ghost', dir: 'down' },
          },
          focus: ['coord', 'pay'],
        })
      if (n === 31)
        set({
          coord: { stamp: 'commit', text: k ? 'Commit again' : 'Commit sent' },
          pay: { amt: '$70', text: k ? '$30 paid in total' : '$30 paid' },
          stock: { text: 'item sold' },
          chips: { pay: msg('Commit') },
          focus: ['pay'],
        })
      if (n === 32)
        set(
          k
            ? {
                coord: { stamp: 'void', text: 'timed out' },
                pay: { amt: '$100', text: 'released' },
                stock: { text: 'item available' },
                chips: { pay: msg('release'), stock: msg('release') },
                focus: ['coord', 'pay', 'stock'],
              }
            : { coord: { stamp: 'clock', text: 'deadline near' }, focus: ['coord', 'pay', 'stock'] },
        )
      return s
    }
    const now = spec(on),
      was = spec(!on)
    const fresh = (a, b) => (a !== b ? ' new' : '')
    const quiet = (key, d) => (now.focus.includes(key) ? d : '<g class="soft">' + d + '</g>')

    // Wires carry messages down and receipts or the checkout message up.
    let art = ''
    for (const [key] of legs) {
      const chip = now.chips[key],
        live = now.live.includes(key) || (chip && chip.kind !== 'ghost' && !now.quiet)
      if (n === 31 && on && key === 'pay') {
        art += path('M177 54V88', 'path') + path('M172 84h10l-5 6Z', 'lit')
        art += '<g class="retry-receipt">' + path('M223 54V88', 'path upstream') +
          path('M218 63l5-7 5 7Z', 'lit') + label(270, 78, 'receipt') + '</g>'
        continue
      }
      const dir = chip ? chip.dir : now.up && now.up.includes(key) ? 'up' : ''
      art += path(wires[key], live ? (dir === 'up' ? 'path upstream' : 'path') : 'soft')
      if (dir) art += path(dir === 'up' ? ups[key] : downs[key], live ? 'lit' : 'side soft')
    }

    // The Coordinator keeps its decision durably; the stamp survives a stop.
    const c = now.coord,
      p = was.coord
    const stamps = {
      none: circle(134, 31, 13, 'pending-place'),
      commit: circle(134, 31, 13, 'hatch') + circle(134, 31, 9) + path('M129 31l4 4 7-8', 'check'),
      void: circle(134, 31, 13, 'hatch') + circle(134, 31, 9) + path('M130 27l8 8m0-8-8 8', 'check no'),
      clock: circle(134, 31, 13) + path('M134 23v8l5 4') + path('M134 18v-3', 'thin'),
    }
    const mark = c.stamp === p.stamp ? stamps[c.stamp] : '<g class="new">' + stamps[c.stamp] + '</g>'
    art += quiet(
      'coord',
      (c.down ? '' : box(116, 12, 176, 46, 'etch', 3)) +
        box(112, 8, 176, 46, c.down ? 'pending-place' : 'face', 3) +
        mark,
    )
    art += label(214, 27, 'Coordinator', 'sceneTitle') + label(214, 47, c.text, c.text !== p.text ? 'new accent' : '')

    // Each Place is its own Store and commits on its own.
    for (const [key, name, x] of legs) {
      const s = now[key],
        o = was[key]
      const body = 'M-38 0v32a38 11 0 0 0 76 0V0Z'
      const drum =
        path(body, 'face') +
        path(body, 'hatch') +
        (s.band ? path('M-38 12a38 11 0 0 0 76 0v11a38 11 0 0 1-76 0Z', 'lit' + fresh(!!s.band, !!o.band)) : '') +
        oval(0, 0, 38, 11)
      if (s.env === 'pending') art += box(26, 88, 124, 66, 'pending-place', 8)
      art += quiet(key, group(x, 104, drum))
      if (s.amt) art += group(x, 104, label(0, 6, s.amt, 'amount' + (s.amt !== o.amt ? ' accent new' : '')))
      if (s.env)
        art +=
          box(117, 115, 27, 19, s.env === 'pending' ? 'pending-place' : 'face' + fresh(s.env, o.env), 1.5) +
          path('M117 116l13.5 10 13.5-10', 'thin' + fresh(s.env, o.env))
      art += label(x, 168, name, 'sceneTitle') + label(x, 189, s.text, s.text !== o.text ? 'new accent' : '')
    }

    // Messages and receipts sit on their wire, above the wire's line.
    for (const [key, , x] of legs) {
      const chip = now.chips[key]
      if (!chip) continue
      if (n === 31 && on && key === 'pay') {
        art += label(140, 78, 'Commit')
        continue
      }
      const before = was.chips[key],
        change = fresh(chip.t, before?.t)
      const y = 72,
        w = Math.ceil((chip.t.length * 7.6 + 22) / 6) * 6,
        x0 = x - w / 2
      if (chip.kind === 'receipt')
        art += path(
          'M' + x0 + ' ' + (y - 11) + 'h' + w + 'v22' + repeat(w / 6, () => 'l-3-3.5-3 3.5') + 'Z',
          'face' + change,
        )
      else art += box(x0, y - 11, w, 22, (chip.kind === 'ghost' ? 'pending-place' : 'face') + change, 11)
      art += label(x, y + 5, chip.t, change.trim())
    }

    const text = {
      25: [
        'Save the decision',
        'Order queued the checkout message. Payments holds $30 and Stock holds the item while the coordinator decides.',
        'Rewind the decision',
        'The coordinator saved its decision and sent Commit to Payments and Stock. Each settled its hold in its own transaction.',
      ],
      26: [
        'Commit the order',
        'One local transaction holds the new order and its checkout message. Neither exists until it commits.',
        'Rewind the commit',
        'The order and message committed together. Once the write is durable, a worker can send the message.',
      ],
      27: [
        'Reserve $30',
        'Payments has $100 available. The coordinator asks it to reserve $30 for this order.',
        'Release the hold',
        'Payments holds $30 and returns a receipt that records the hold. $70 stays available. Nothing settles until the coordinator decides.',
      ],
      28: [
        'Save the decision',
        'Both receipts have reached the coordinator. The funds and item stay on hold until it decides.',
        'Rewind the decision',
        'The coordinator saved its decision before settlement. Even after a restart it reads that decision and sends Commit to each leg.',
      ],
      29: [
        'Restart coordinator',
        'The decision is saved, but the coordinator stopped before settlement finished. Both legs are still held.',
        'Stop the coordinator',
        'The coordinator reopened the order, read its saved decision and sent Commit to both legs.',
      ],
      30: [
        'Look up the receipt',
        'Payments still holds $30 after the coordinator restarts. How can it recover the missing receipt?',
        'Restart again',
        'The coordinator found the original receipt. The buyer still has one $30 hold and $70 available.',
      ],
      31: [
        'Repeat the Commit',
        'Commit reached Payments, which settled its stored $30 hold and saved a receipt. What if the coordinator sends Commit again after a crash?',
        'Show one settlement',
        'Payments found its saved receipt and returned it. The buyer paid $30 in total, even though Commit arrived twice.',
      ],
      32: [
        'Pass the deadline',
        'Payments holds $30 and Stock holds the item. The coordinator has not reached a decision.',
        'Restore the holds',
        'The deadline passed before a decision. Releasing the $30 hold makes all $100 available again.',
      ],
    }[n]
    return { art, action: text[on ? 2 : 0], note: text[on ? 3 : 1] }
  }

  // Fleet and Placement (#97–111): one cluster drawn across every entry. Hosts A, B and C
  // keep their places. Each entry changes only what its action causes.
  function fleetScene(n, on) {
    const X = [88, 200, 312],
      T = 82,
      H = 80,
      W = 76,
      D = 7
    const fresh = (c, yes = on) => (yes ? c + ' new' : c)
    const head = (x, y, a, c = 'lit') =>
      '<g transform="translate(' + x + ' ' + y + ') rotate(' + a + ')">' + path('M-8-4.5 0 0-8 4.5Z', c) + '</g>'
    const dashed = (d, c = 'thin') => path(d, 'dashed ' + c)
    const tick = (x, y, c = 'allowed') => group(x, y, path('M-7 0l5 5 9-11', c))
    const cross = (x, y, c = 'check no') => group(x, y, path('M-6-6 6 6M-6 6 6-6', c))
    // A Place in a bay: plain, lit (tone fill with cream text), ghost (dashed) or mark (no text).
    function chip(x, y, w, h, p) {
      const t = typeof p === 'string' ? p : p.t,
        k = (p && p.k) || 'plain',
        nw = p && p.new ? ' new' : '',
        cx = x + w / 2,
        ty = y + h / 2 + 5
      if (k === 'lit') return box(x, y, w, h, 'lit' + nw, 2) + label(cx, ty, t, 'ink' + nw)
      if (k === 'ghost') return box(x, y, w, h, 'pending-place' + nw, 2) + (t ? label(cx, ty, t, nw.trim()) : '')
      if (k === 'mark') return box(x, y, w, h, (p.new ? 'side' : 'hatch') + nw, 2)
      return (
        box(x, y, w, h, 'face' + nw, 2) + circle(x + 7, y + h / 2, 2.2, 'side' + nw) + label(cx + 6, ty, t, nw.trim())
      )
    }
    // A host cabinet with a top, a hatched side and its slots. Mode: serve, pending or lost.
    function host(k, o = {}) {
      const cx = X[k],
        x = cx - W / 2,
        slots = o.slots || 3,
        mode = o.mode || 'serve',
        pend = mode === 'pending',
        bh = (66 - 4 * (slots - 1)) / slots
      let g =
        path(
          'M' + x + ' ' + T + 'l' + D + '-' + D + 'h' + W + 'l-' + D + ' ' + D + 'Z',
          pend ? 'pending-place' : 'face',
        ) +
        (pend ? '' : path('M' + (x + W) + ' ' + T + 'l' + D + '-' + D + 'v' + H + 'l-' + D + ' ' + D + 'Z', 'hatch')) +
        box(x, T, W, H, pend ? 'pending-place' : 'face', 2)
      if (o.load != null) {
        const h = 66 * o.load
        g +=
          box(x + 7, T + 7, 62, 66, 'thin', 1.5) +
          box(x + 7, T + 73 - h, 62, h, 'hatch', 1.5) +
          path('M' + (x + 7) + ' ' + (T + 73 - h) + 'h62')
      }
      for (let i = 0; i < slots; i++) {
        const p = (o.fill || [])[i],
          by = T + 7 + i * (bh + 4)
        if (p) g += chip(x + 7, by, 62, bh, p)
        else if (o.load == null) g += box(x + 7, by, 62, bh, 'thin' + (pend ? ' soft' : ''), 1.5)
      }
      if (mode === 'lost')
        g = '<g class="soft">' + g + '</g>' + path('M' + (cx - 24) + ' ' + (T + 16) + 'l48 48m0-48-48 48', 'check no new')
      const name = o.label || (pend ? 'C · new' : 'host ' + 'ABC'[k])
      return (
        (o.wrap ? '<g class="' + o.wrap + '">' + g + '</g>' : g) +
        label(cx, 186, name, 'sceneTitle' + (o.hot ? ' new' + (o.bad ? ' mismatch' : ' accent') : ''))
      )
    }
    const controller = (key) =>
      box(140, 12, 120, 30, 'face', 3) +
      (key ? circle(153, 27, 4.5) + path('M157.5 27H168m-3 0v4m-4-4v3') : '') +
      label(key ? 208 : 200, 32, 'controller')
    const bucket = () =>
      path('M312 14v28a28 7 0 0 0 56 0V14', 'face') +
      path('M312 24a28 7 0 0 0 56 0', 'thin') +
      oval(340, 14, 28, 7) +
      label(340, 43, 'S3')
    const record = (t, hot) =>
      box(198, 14, 102, 28, 'face', 3) +
      label(249, 33, t, hot ? 'new accent' : '') +
      path('M300 28H312', 'thin') +
      label(166, 33, 'holder')
    const ticket = (x, y, t, c = 'face') =>
      path('M' + x + ' ' + y + 'h60v7a5 5 0 0 0 0 10v7h-60v-7a5 5 0 0 0 0-10Z', c) + (t ? label(x + 30, y + 17, t) : '')
    let art = '',
      action = '',
      note = ''

    if (n === 97) {
      art =
        controller() +
        bucket() +
        path('M88 74v-12q0-4 4-4H336q4 0 4-4v-3M200 42V74', 'thin') +
        (on
          ? path('M140 27H76q-12 0-12 12V68', 'path') + head(64, 73, 90)
          : box(24, 14, 80, 26, 'pending-place', 3) + label(64, 32, 'Place')) +
        host(0, { fill: on ? [{ t: 'Place', k: 'lit', new: 1 }] : [], label: on ? 'A · 1 Place' : '', hot: on }) +
        host(1)
      action = on ? 'Clear the assignment' : 'Assign a Place'
      note = on
        ? 'The controller assigned the Place to host A. The shared bucket remains part of the Fleet.'
        : 'A controller and hosts A and B share one S3-compatible bucket. A new Place waits for a host.'
    }
    if (n === 98) {
      art =
        controller() +
        path('M260 27H264', 'thin') +
        ticket(264, 15, on ? 'used' : 'token', on ? 'face soft' : 'face') +
        (on ? path('M324 27h12q8 0 8 8V72', 'thin') : dashed('M324 27h12q8 0 8 8V72')) +
        (on
          ? box(14, 12, 40, 30, 'pending-place new', 3) +
            path('M21 22h26M21 30h26', 'thin new') +
            label(34, 62, 'host D', 'new') +
            group(62, 20, ticket(0, 0, '', 'face new'), 0.55) +
            path('M100 27H120', 'path') +
            cross(130, 27, 'check no new') +
            label(116, 62, 'refused', 'mismatch new')
          : '') +
        host(0, { fill: ['Place'] }) +
        host(1) +
        host(2, on ? { label: 'C · joined', hot: 1 } : { mode: 'pending' })
      action = on ? 'Reset the invitation' : 'Use the token twice'
      note = on
        ? 'Host C joined and used up the token. Host D presented the same token and was refused.'
        : 'The controller issued a single-use token for host C. What if a second host tries to use it?'
    }
    if (n === 99) {
      art =
        controller(true) +
        label(104, 32, 'pinned') +
        path('M200 42V74M200 60H92q-4 0-4 4v10', 'thin') +
        (on
          ? path('M312 72V39q0-12-12-12H266', 'path') + head(262, 27, 180)
          : ticket(282, 15, 'token') + dashed('M312 39V72')) +
        host(0, { fill: ['Place'] }) +
        host(1) +
        host(2, on ? { label: 'C · enrolled', hot: 1 } : { mode: 'pending' })
      action = on ? 'Reset the new host' : 'Join with the token'
      note = on
        ? 'Host C joined the pinned controller. Its slots are empty until the controller assigns work.'
        : 'Host C has an invitation. The token tells C which controller to trust when it joins.'
    }
    if (n === 100) {
      const row = (y, mark, t, c = '') =>
        (mark === 'ok'
          ? tick(272, y - 5, fresh('allowed', c.includes('new')))
          : mark === 'no'
            ? path('M266 ' + (y - 5) + 'h12', 'thin')
            : circle(272, y - 5, 5, 'thin')) + label(286, y, t, 'checklist ' + c)
      art =
        (on
          ? box(24, 16, 80, 28, 'pending-place soft', 3) +
            path('M106 30C170 30 200 38 200 66', 'path') +
            head(200, 72, 90)
          : box(24, 16, 80, 28, 'pending-place', 3) + label(64, 35, 'group')) +
        row(22, 'ok', 'admitted') +
        row(42, on ? 'ok' : 'no', on ? 'Place on B' : 'no host', on ? 'new accent' : '') +
        row(62, 'unknown', 'ready?') +
        host(0, { fill: ['Place'] }) +
        host(1, on ? { fill: [{ t: 'Place', k: 'lit', new: 1 }], label: 'B · assigned', hot: 1 } : {}) +
        host(2)
      action = on ? 'Clear the assignment' : 'Assign to host B'
      note = on
        ? 'The controller assigned the Place to B. Check readiness separately.'
        : 'The catalog admitted the App’s root group. Its Place still needs a host.'
    }
    if (n === 101) {
      art =
        controller() +
        path('M260 30H290', 'thin') +
        box(290, 10, 96, 40, 'face', 3) +
        path('M290 19h96M330 50l-2 6h20l-2-6', 'thin') +
        circle(297, 14.5, 1.6, 'lit') +
        label(338, 41, on ? 'exit 75' : 'exit 0', 'amount' + (on ? ' new accent' : '')) +
        (on
          ? path('M200 74V68M200 48V42', 'soft') + label(200, 63, '?', 'new') + label(250, 63, 'no report', 'new')
          : path('M200 74V42', 'path') +
            box(190, 51, 20, 14, 'face', 1) +
            path('M190 51l10 7 10-7', 'thin') +
            label(238, 63, 'fresh')) +
        host(0, { fill: ['Place'] }) +
        host(1, { fill: ['group'], label: on ? 'B · unknown' : 'B · serving', hot: on }) +
        host(2)
      action = on ? 'Resume the reports' : 'Stop the reports'
      note = on
        ? 'No recent report has come from host B, so the check exits 75. A group known to be unready exits 1.'
        : 'Host B sent a fresh report that the group is serving, so the readiness check exits 0.'
    }
    if (n === 102) {
      const people = repeat(3, (i) => circle(306 + 14 * i, 18, 4) + path('M' + (299 + 14 * i) + ' 33a7 7 0 0 1 14 0'))
      art =
        people +
        label(320, 54, on ? 'clients reconnect' : 'clients', on ? 'new' : '') +
        (on
          ? path('M296 31H264L208 70', 'thin new') +
            label(140, 38, 'controller moves A’s Place', 'new') +
            path('M96 72C116 42 168 42 190 66', 'path') +
            head(193, 70, 52) +
            circle(48, 60, 9, 'face new') +
            path('M43 60h10', 'check new')
          : path('M298 35L98 72', 'thin')) +
        host(0, on ? { label: 'A · drained', hot: 1 } : { fill: ['Place'] }) +
        host(1, on ? { fill: [{ t: 'Place', k: 'lit', new: 1 }] } : {}) +
        host(2)
      action = on ? 'Reset the drain' : 'Drain host A'
      note = on
        ? 'The drain closed admission to host A. The controller moved its Place to B without needing A to answer. Clients reconnect to B.'
        : 'Host A serves the Place and its clients. Hosts B and C each have free slots.'
    }
    if (n === 103) {
      art =
        bucket() +
        record(on ? 'B · epoch 8' : 'A · epoch 7', on) +
        (on
          ? path('M206 72C206 56 238 60 240 48', 'path') + head(240, 44, -90) + label(296, 68, 'expect A · 7', 'new')
          : path('M88 74V40q0-12 12-12H140', 'thin')) +
        host(0, { fill: on ? [] : [{ t: 'writer', k: 'lit' }] }) +
        host(1, on ? { fill: [{ t: 'writer', k: 'lit', new: 1 }], label: 'B · writer', hot: 1 } : {}) +
        host(2)
      action = on ? 'Reset the writer' : 'Move writer to B'
      note = on
        ? 'Host B holds the writer at epoch 8. The Store rejects writes that use A’s old epoch.'
        : 'Host A holds the writer at epoch 7. To take over, B must name both A and epoch 7 in its claim.'
    }
    if (n === 104) {
      art =
        bucket() +
        record('B · epoch 8') +
        path('M206 72C206 56 238 60 240 48', on ? 'thin' : 'path') +
        head(240, 44, -90, on ? 'side' : 'lit') +
        (on
          ? path('M88 72V40q0-12 12-12H120', 'path') +
            cross(130, 28, 'check no new') +
            label(150, 60, '412', 'amount mismatch new')
          : tick(270, 62) + label(322, 68, 'If-Match')) +
        host(0, {
          fill: [{ t: on ? 'fenced' : 'epoch 7', k: 'ghost', new: on }],
          label: on ? 'A · fenced' : '',
          hot: on,
          bad: on,
        }) +
        host(1, { fill: [{ t: 'writer', k: 'lit' }] }) +
        host(2)
      action = on ? 'Reset the example' : 'Try the old writer'
      note = on
        ? 'Host A used an outdated ETag. The bucket rejected its write with HTTP 412. B remains the writer.'
        : 'Host B writes at epoch 8. Its conditional PUT carries the current ETag, so the bucket accepts it.'
    }
    if (n === 105) {
      const load = [0.2, 0.5, 0.8]
      const badge = (k) =>
        on
          ? k === 0
            ? circle(X[k] + 44, 58, 11, 'lit new') + label(X[k] + 44, 63, '1', 'ink new')
            : circle(X[k] + 44, 58, 11, 'face new') + label(X[k] + 44, 63, k + 1, 'new')
          : ''
      art =
        (on
          ? box(160, 12, 80, 26, 'pending-place', 3) +
            label(200, 30, 'Place') +
            path('M158 25H100q-12 0-12 12V68', 'path') +
            head(88, 73, 90)
          : box(160, 12, 80, 26, 'pending-place', 3) + label(200, 30, 'Place')) +
        repeat(
          3,
          (k) =>
            host(k, {
              load: load[k],

              label: on ? 'ABC'[k] + ' · ' + load[k] * 100 + '%' : '',
              hot: on && k === 0,
            }) + badge(k),
        )
      action = on ? 'Clear the ranking' : 'Rank by load'
      note = on
        ? 'Not every host has comparable completion-cost data, so Fleet ranks the whole tier by load. Host A ranks first at 20%.'
        : 'A new Place needs a host. Hosts A, B and C are in the same eligible tier and carry different loads.'
    }
    if (n === 106) {
      art =
        path('M120 8V56M92 74V64q0-6 6-6h16q6 0 6-6', 'thin') +
        label(66, 25, 'B · 12 ms') +
        label(66, 49, 'C · 20 ms') +
        box(120, 12, 108, 16, fresh('thin'), 2) +
        box(120, 36, 180, 16, fresh('thin'), 2) +
        (on
          ? box(120, 12, 108, 16, 'hatch new', 2) +
            box(120, 36, 180, 16, 'hatch new', 2) +
            dashed('M232 20H296', 'thin soft new') +
            path('M300 6V58', 'path') +
            label(348, 24, 'stage') +
            label(348, 52, '20 ms', 'amount new accent')
          : label(348, 24, 'stage') + label(348, 52, '?', 'amount')) +
        host(0, { fill: ['stage'] }) +
        host(1, { fill: [on ? { t: 'done', k: 'lit', new: 1 } : 'call'] }) +
        host(2, { fill: [on ? { t: 'done', k: 'lit', new: 1 } : 'call'] })
      action = on ? 'Restart the stage' : 'Wait for both'
      note = on
        ? 'The stage took 20 ms. Both calls started together, and A had to wait for the slower reply from C.'
        : 'A stage on host A calls B and C in parallel. Its branches take 12 ms and 20 ms.'
    }
    if (n === 107) {
      const m = { k: 'mark' },
        add = on ? { k: 'mark', new: 1 } : null
      art =
        (on
          ? box(150, 12, 48, 24, 'pending-place soft', 3) +
            box(202, 12, 48, 24, 'pending-place soft', 3) +
            path('M200 40V66', 'path') +
            head(200, 72, 90)
          : box(150, 12, 48, 24, 'pending-place', 3) +
            label(174, 29, 'Place') +
            box(202, 12, 48, 24, 'pending-place', 3) +
            label(226, 29, 'Place')) +
        label(340, 30, on ? '4 of 5' : '2 of 5', 'amount' + (on ? ' new accent' : '')) +
        label(340, 52, 'slots used') +
        host(0, { fill: [null, m, m], wrap: 'soft' }) +
        host(1, { slots: 5, fill: [null, add, add, m, m], label: on ? 'B · 1 free' : 'B · 3 free', hot: on }) +
        host(2, { fill: [null, null, m], wrap: 'soft' })
      action = on ? 'Free two slots' : 'Admit two more'
      note = on
        ? 'Both Places were admitted. Four of five slots are occupied, so one remains for the next admission.'
        : 'Host B has five slots and two are occupied. Two more Places ask to be admitted.'
    }
    if (n === 108) {
      art =
        path('M47 91H41V130H47', on ? 'check new' : 'thin') +
        (on
          ? path('M271 91H265V108H271', 'check new') +
            label(76, 64, 'unit 1', 'new accent') +
            label(300, 64, 'unit 2', 'new accent') +
            dashed('M104 74C124 50 164 50 184 70', 'soft new') +
            head(187, 73, 50, 'side soft new') +
            label(144, 44, 'estimate', 'new')
          : '') +
        host(0, { fill: ['cart', 'stock'] }) +
        host(1, {
          fill: on
            ? [
                { t: 'cart', k: 'ghost', new: 1 },
                { t: 'stock', k: 'ghost', new: 1 },
              ]
            : [],
        }) +
        host(2, { fill: ['mail'] })
      action = on ? 'Ungroup the Places' : 'Group by affinity'
      note = on
        ? 'Fleet estimates the cost of moving cart and stock together. Both stay on A until the operator acts.'
        : 'Cart and stock must run together. Mail can run on a different host.'
    }
    if (n === 109) {
      // Only free slots after reservations count; each host is its own failure domain.
      art =
        (on
          ? label(200, 28, '6 − 2 = 4 free slots', 'amount new') + label(200, 52, 'below the minimum of 5', 'mismatch new')
          : label(200, 28, '6 free slots · minimum 5', 'amount') + label(200, 52, 'two free per failure domain')) +
        host(0, { slots: 2, label: 'domain A' }) +
        host(1, { slots: 2, label: 'domain B' }) +
        host(2, on ? { slots: 2, mode: 'lost', label: 'C · lost', hot: 1, bad: 1 } : { slots: 2, label: 'domain C' })
      action = on ? 'Restore the domain' : 'Lose largest domain'
      note = on
        ? 'Losing the largest domain leaves four free slots, below the minimum of five. The plan fails the spare-capacity check.'
        : 'Each failure domain has two free slots after reservations, six in all. The policy needs five to survive the loss of any one domain.'
    }
    if (n === 110) {
      art =
        path('M178 14v24a22 6 0 0 0 44 0V14', 'face') +
        path('M178 24a22 6 0 0 0 44 0', 'thin') +
        oval(200, 14, 22, 6) +
        label(146, 32, 'Store') +
        path('M200 44V74', 'thin') +
        box(318, 12, 64, 24, 'pending-place', 3) +
        label(350, 29, 'Place') +
        (on
          ? path('M300 74V64', 'soft') + path('M300 40V36q0-6-6-6H226', 'soft') + cross(300, 52, 'check no new')
          : path('M300 74V36q0-6-6-6H226', 'thin') +
            tick(284, 56) +
            path('M350 38V68', 'thin') +
            head(350, 73, 90, 'side')) +
        host(0, { fill: ['Place'] }) +
        host(1, { fill: [{ t: 'writer', k: 'lit' }], label: 'B · holder' }) +
        host(2, { label: on ? 'C · ineligible' : 'C · eligible', hot: on, bad: on })
      action = on ? 'Restore the link' : 'Cut storage link'
      note = on
        ? 'Host C lost its link to the Store holder on B. Fleet can no longer place the workload on C.'
        : 'Host B holds the Store this Place needs. Host C can reach it and passes the storage check.'
    }
    if (n === 111) {
      const win = (x, lit) =>
        lit
          ? box(x, 12, 52, 26, fresh('lit', lit === 2), 3) + label(x + 26, 30, '30 s', fresh('ink', lit === 2))
          : box(x, 12, 52, 26, 'pending-place', 3) + label(x + 26, 30, '30 s')
      art =
        label(58, 30, 'net benefit') +
        win(112, 1) +
        win(172, 1) +
        win(232, on ? 2 : 0) +
        (on
          ? path('M287 25H314', 'path') +
            head(318, 25, 0) +
            box(322, 12, 66, 26, 'face new', 3) +
            label(355, 30, 'advice', 'new accent') +
            dashed('M100 74C150 44 250 44 298 70', 'soft new') +
            head(301, 73, 30, 'side soft new')
          : '') +
        host(0, { fill: ['Place'] }) +
        host(1, { fill: ['group'] }) +
        host(2, { fill: on ? [{ t: 'Place', k: 'ghost', new: 1 }] : [] })
      action = on ? 'Rewind 30 seconds' : 'Wait 30 more seconds'
      note = on
        ? 'A third window shows net benefit, so Fleet advises the move. The Place stays on host A until an operator moves it.'
        : 'Two consecutive 30-second windows show net benefit from moving the Place to C. Fleet keeps watching.'
    }
    return { art, action, note }
  }

  // Measured benchmark charts for #126 and #128. Every value comes from
  // content/docs/benchmarks.md. Only medians and ranges are published.
  function benchmarkScene(n, on) {
    const fresh = (c) => (on ? c + ' new' : c)
    const round = (v) => Math.round(v * 10) / 10
    if (n === 128) {
      // Structures suite, Zen 5, commit 0716aa78, 2026-12-03. Hirsel ÷ safe Rust: median, lowest, highest case.
      const rows = on
        ? [
            ['hashmap', 1.03, 0.87, 1.18],
            ['heap', 0.95, 0.88, 0.97],
            ['unionfind', 0.88, 0.79, 1.1],
            ['btree', 0.92, 0.89, 1.03],
            ['radix', 1.03, 0.66, 1.21],
            ['All 30', 0.95, 0.66, 1.21],
          ]
        : [
            ['hashmap', 0.89, 0.78, 1.11],
            ['heap', 1.02, 0.93, 1.21],
            ['unionfind', 0.99, 0.92, 1.08],
            ['btree', 1.01, 0.93, 1.02],
            ['radix', 0.88, 0.54, 0.97],
            ['All 30', 0.94, 0.54, 1.21],
          ]
      const x = (v) => round(104 + (v - 0.5) * (226 / 0.75))
      const one = x(1)
      const row = ([name, mid, low, high], k) => {
        const all = k === 5,
          y = all ? 156 : 40 + k * 22,
          h = all ? 12 : 10,
          left = Math.min(one, x(mid)),
          width = Math.max(round(Math.abs(x(mid) - one)), 1.5)
        return (
          label(56, y + 5, name, all ? 'accent' : '') +
          path(
            'M' +
              x(low) +
              ' ' +
              y +
              'H' +
              x(high) +
              'M' +
              x(low) +
              ' ' +
              (y - 5) +
              'v10M' +
              x(high) +
              ' ' +
              (y - 5) +
              'v10',
            fresh('thin'),
          ) +
          (mid < 1
            ? box(left, y - h / 2, width, h, fresh('side'), 1)
            : box(left, y - h / 2, width, h, fresh('face'), 1) + box(left, y - h / 2, width, h, fresh('hatch'), 1)) +
          label(362, y + (all ? 7 : 5), mid.toFixed(2) + '×', fresh(all ? 'amount accent' : ''))
        )
      }
      return {
        art:
          label(56, 18, on ? 'Instructions' : 'Wall time', fresh('accent')) +
          label(175, 18, on ? 'Fewer than Rust' : 'Hirsel faster') +
          label(320, 18, on ? 'More than Rust' : 'Rust faster') +
          path('M8 141H392', 'thin soft') +
          rows.map(row).join('') +
          path('M' + one + ' 28V174', 'path') +
          [0.6, 0.8, 1.2]
            .map((v) => path('M' + x(v) + ' 170v4', 'thin') + label(x(v), 192, v.toFixed(1) + '×'))
            .join('') +
          label(one, 192, 'Rust 1×', 'accent'),
        action: on ? 'Show wall time' : 'Show instructions',
        note: on
          ? 'The median instruction count was 0.954× Rust’s across the same 30 cases, each run with 100,000 elements.'
          : 'Across 30 matched cases on Zen 5, Hirsel took 0.943× Rust’s time at the median. Thin lines show the full range.',
      }
    }
    if (n === 126) {
      // hirsel 0.4.4-pre, Ryzen 9 5950X, warm cache, median of 7 runs with a source edit before each, 2026-12-04.
      const rows = [
        ['CLI check', 0.14],
        ['CLI test', 0.26],
        ['CLI build', 0.34],
      ].concat(
        on
          ? [
              ['Place check', 0.6],
              ['Place test', 4.67],
            ]
          : [],
      )
      const span = on ? 5 : 0.4,
        x = (v) => round(116 + (v / span) * 210),
        gap = on ? 24 : 38,
        h = on ? 12 : 18,
        ticks = on ? [0, 1, 2, 3, 4, 5] : [0, 0.1, 0.2, 0.3, 0.4]
      const row = ([name, v], k) => {
        const y = (on ? 36 : 48) + k * gap,
          build = k === 2,
          place = k > 2,
          bar =
            name === 'Place test'
              ? box(116, y - h / 2, x(4.61) - 116, h, fresh('face'), 1) +
                box(116, y - h / 2, x(4.61) - 116, h, fresh('hatch'), 1) +
                box(x(4.61), y - h / 2, Math.max(x(4.67) - x(4.61), 2), h, fresh('lit'), 0)
              : build
                ? box(116, y - h / 2, x(v) - 116, h, fresh('side'), 1)
                : box(116, y - h / 2, Math.max(x(v) - 116, 2), h, fresh('face'), 1) +
                  box(116, y - h / 2, Math.max(x(v) - 116, 2), h, fresh('hatch'), 1)
        return (
          label(58, y + 5, name, place ? fresh('') : build ? 'accent' : '') +
          bar +
          label(
            362,
            y + (build && !on ? 7 : 5),
            v.toFixed(2) + ' s',
            fresh(build ? (on ? 'accent' : 'amount accent') : ''),
          )
        )
      }
      return {
        art:
          label(200, 18, '7 runs with source edits · warm cache') +
          path('M116 28V142M116 170H326', 'thin') +
          rows.map(row).join('') +
          label(221, 160, on ? '≈4.6 s compile and link · 0.06 s test' : '1.9 MB stripped release binary', fresh('')) +
          ticks
            .map(
              (v, k) =>
                path('M' + x(v) + ' 170v4', 'thin') +
                label(
                  x(v),
                  192,
                  (on ? String(v) : v ? v.toFixed(1) : '0') + (k === ticks.length - 1 ? ' s' : ''),
                  fresh(''),
                ),
            )
            .join(''),
        action: on ? 'Show the CLI alone' : 'Compare a Place',
        note: on
          ? 'The Place test took 4.67 s. Compiling and linking Store and Runner took about 4.6 s, leaving 0.06 s for the test.'
          : 'The median release build took 0.34 s on a Ryzen 9 5950X. Each bar measures a separate command.',
      }
    }
    return null
  }

  // Packages & distribution #129–137. A library is a taped parcel with a hatched east face;
  // manifests and locks are folded sheets; the registry is a shelf of named releases.
  function packageScene(n, on) {
    const fresh = (d, yes = on) => (yes ? '<g class="new">' + d + '</g>' : d)
    const title = (x, y, t, lit) => label(x, y, t, 'sceneTitle' + (lit ? ' accent new' : ''))
    const head = (x, y, live, dir = 1) =>
      path(
        'M' + (x - 7 * dir) + ' ' + (y - 5) + 'L' + x + ' ' + y + 'L' + (x - 7 * dir) + ' ' + (y + 5) + 'Z',
        live ? 'lit new' : 'soft',
      )
    const arrow = (x1, x2, y, live) => wire('M' + x1 + ' ' + y + 'H' + (x2 - 6), live) + head(x2, y, live)
    const tick = (x, y) => group(x, y, path('M-7 0l5 5 9-11', 'allowed'))
    const cross = (x, y) => group(x, y, path('M-6-6 6 6M-6 6 6-6', 'check no'))
    function parcel(x, y, s = 1, pending = false) {
      const c = pending ? 'pending-place' : 'face',
        east = 'M0 6 22-5V19L0 30Z'
      return group(
        x,
        y,
        path('M0-16 22-5 0 6-22-5Z', c) +
          path('M-22-5 0 6V30L-22 19Z', c) +
          path(east, c) +
          (pending ? '' : path(east, 'hatch') + path('M-11-10.5 11 .5V13', 'thin')),
        s,
      )
    }
    // A sheet with a folded corner and its name. A row is text, [text, class] or null (a blank slot).
    function sheet(x, y, w, name, rows, cols = [w / 2]) {
      const h = 34 + rows.length * 24
      let d =
        path('M' + x + ' ' + y + 'h' + (w - 12) + 'l12 12V' + (y + h) + 'H' + x + 'Z', 'face') +
        path('M' + (x + w - 12) + ' ' + y + 'v12h12', 'thin') +
        label(x + w / 2 - 5, y + 21, name) +
        path('M' + (x + 8) + ' ' + (y + 30) + 'H' + (x + w - 8), 'thin')
      rows.forEach((r, k) => {
        const yy = y + 50 + k * 24
        for (const [j, cell] of (Array.isArray(r) && Array.isArray(r[0]) ? r : [r]).entries()) {
          const cx = x + (cols[j] ?? w / 2)
          if (cell === null) d += path('M' + (cx - 30) + ' ' + (yy - 4) + 'h60', 'thin dashed soft')
          else d += label(cx, yy, Array.isArray(cell) ? cell[0] : cell, Array.isArray(cell) ? cell[1] || '' : '')
        }
      })
      return d
    }
    const padlock = (x, y, c = '') =>
      box(x - 7, y, 14, 11, 'face', 2) + path('M' + (x - 4) + ' ' + y + 'v-3a4 4 0 0 1 8 0v3', c) + circle(x, y + 5.5, 1.3, 'side')
    // One shelf row of the registry: plain, lit (tone fill, cream text) or a blank mark.
    function shelfRow(x, y, w, t, lit) {
      if (!t) return box(x, y, w, 24, 'hatch', 2)
      return lit
        ? box(x, y, w, 24, 'lit new', 2) + label(x + w / 2, y + 17, t, 'ink new')
        : box(x, y, w, 24, 'face', 2) + circle(x + 9, y + 12, 2.2, 'side') + label(x + w / 2 + 5, y + 17, t)
    }
    let art = '',
      action = '',
      note = ''

    if (n === 129) {
      // The registry shelf binds decimal@1 into the manifest and its exact root into the lock.
      art =
        box(14, 50, 112, 112, 'face', 3) +
        shelfRow(24, 62, 92, 'archive') +
        shelfRow(24, 94, 92, 'decimal', on) +
        shelfRow(24, 126, 92, '') +
        title(70, 188, 'registry') +
        wire('M130 106H150', on) +
        wire('M150 106V66Q150 60 156 60H172', on) +
        head(179, 60, on) +
        wire('M150 106V130Q150 136 156 136H172', on) +
        head(179, 136, on) +
        sheet(186, 28, 200, 'hirsel.hdata', [[['std @1'], on ? ['decimal @1', 'accent new'] : null]], [52, 142]) +
        sheet(186, 104, 200, 'hirsel.lock', [[['std'], on ? ['decimal 1.0.2', 'accent new'] : null]], [52, 142]) +
        padlock(357, 112) +
        title(286, 188, 'your package')
      action = on ? 'Before the add' : 'Add decimal@1'
      note = on
        ? 'Hirsel chose Decimal 1.0.2 in this example and pinned its exact root in hirsel.lock.'
        : 'The registry holds hirsel.ai/decimal. This package binds only std.'
    }

    if (n === 130) {
      // search finds the package; info opens its card without touching the package files.
      const rows = ['interface', 'authority', 'dependencies']
      art =
        box(14, 42, 156, 34, 'face', 17) +
        circle(34, 57, 6.5) +
        path('M38.8 61.8 44 67') +
        label(100, 64, 'decimal') +
        box(14, 88, 156, 74, 'face', 3) +
        shelfRow(22, 98, 140, 'hirsel.ai/decimal', on) +
        path('M30 138H130M30 150H104', 'thin soft') +
        title(92, 188, 'search') +
        arrow(176, 212, 118, on) +
        (on
          ? fresh(
              box(216, 34, 170, 132, 'face', 3) +
                label(301, 56, 'decimal@1') +
                path('M224 66H378', 'thin') +
                rows.map((t, k) => label(301, 92 + k * 28, t, 'accent')).join(''),
            )
          : box(216, 34, 170, 132, 'pending-place', 3) +
            label(301, 56, 'decimal@1') +
            rows.map((_, k) => box(244, 80 + k * 28, 114, 14, 'hatch', 2)).join('')) +
        title(301, 188, on ? 'package unchanged' : 'card', on)
      action = on ? 'Close the card' : 'Read the card'
      note = on
        ? 'info shows the public interface, the authority it reaches and its dependencies. Your package files are unchanged.'
        : 'search found hirsel.ai/decimal in the registry. Read its card before you add it.'
    }

    if (n === 131) {
      // The lock pins what the manifest asks for. An unmatched edit fails the frozen check.
      art =
        sheet(18, 30, 150, 'hirsel.hdata', ['std @1', 'decimal @1', on ? ['archive @1', 'accent new'] : null]) +
        sheet(232, 30, 150, 'hirsel.lock', ['std', 'decimal 1.0.2', null]) +
        padlock(357, 38) +
        title(93, 162, 'manifest') +
        title(307, 162, 'lock') +
        wire('M174 84H226', !on) +
        (on ? fresh(cross(200, 84)) : tick(200, 84)) +
        label(200, 196, on ? 'lock --frozen refused' : 'lock --frozen passes', 'sceneTitle' + (on ? ' mismatch new' : ''))
      action = on ? 'Undo the edit' : 'Edit the manifest'
      note = on
        ? 'The lock is missing archive@1. The frozen check stops without writing anything. Run hirsel lock to update the file.'
        : 'The lock matches the manifest. Hirsel can use the toolchain’s std and the pinned version of Decimal.'
    }

    if (n === 132) {
      // One update moves every member that binds archive@1 to the same release.
      const X = [72, 200, 328]
      art =
        parcel(200, 30, 0.8) +
        label(262, 38, '1.0.3', 'amount') +
        path('M200 58V76M72 96V82Q72 76 78 76H322Q328 76 328 82V96M200 76V96', on ? 'path' : 'soft') +
        X.map(
          (x, k) =>
            box(x - 52, 100, 104, 64, 'face', 3) +
            path('M' + (x - 52) + ' 112H' + (x + 52), 'thin') +
            circle(x - 44, 106, 1.5, 'side') +
            label(x, 134, 'archive') +
            label(x, 156, on ? '1.0.3' : '1.0.2', on ? 'accent new' : '') +
            title(x, 188, ['app', 'api', 'cli'][k]),
        ).join('')
      action = on ? 'Before the update' : 'Update to 1.0.3'
      note = on
        ? 'All three members moved to 1.0.3 together after the edited workspace checked. A failed check would have written nothing.'
        : 'Three workspace members bind archive@1 at 1.0.2. Release 1.0.3 is available.'
    }

    if (n === 133) {
      // A fresh clone checks from the committed vendor store when the registry is unreachable.
      art =
        box(24, 60, 150, 92, 'face', 3) +
        path('M24 74H174', 'thin') +
        repeat(3, (k) => circle(33 + k * 7, 67, 1.6, k ? 'face' : 'lit')) +
        label(99, 102, 'fresh clone') +
        label(99, 132, on ? 'check --frozen' : 'check', on ? 'accent new' : '') +
        title(99, 188, 'CI runner') +
        path('M290 76a13 13 0 0 1 2-26 19 19 0 0 1 36-5 15 15 0 0 1 12 31Z', on ? 'face soft' : 'face') +
        label(316, 98, 'registry', on ? 'soft' : '') +
        wire('M178 84H224Q232 84 232 76V70Q232 62 240 62H276', !on) +
        (on ? fresh(cross(232, 73)) : head(282, 62, true)) +
        path('M274 128V172H362V136H322L314 128Z', 'face') +
        path('M274 140H362', 'thin') +
        (on ? fresh(repeat(3, (k) => parcel(296 + k * 22, 152, 0.42))) : repeat(3, (k) => parcel(296 + k * 22, 152, 0.42))) +
        title(318, 196, 'vendor/', on) +
        wire('M178 128H262', on) +
        head(268, 128, on)
      action = on ? 'Restore the network' : 'Cut the network'
      note = on
        ? 'With the network cut, check --frozen reads vendor/ alone. The build inputs are the same as before.'
        : 'A fresh clone fetches its locked libraries from the registry. vendor/ holds the same closure in the repository.'
    }

    if (n === 134) {
      // pack seals the library and its closure; another workspace adds the file directly.
      art =
        sheet(14, 50, 118, 'bytesize', ['lib.hirsel', 'hirsel.hdata']) +
        title(73, 188, 'library') +
        arrow(138, 166, 104, on) +
        parcel(204, 92, 1.35, !on) +
        (on ? fresh(label(204, 158, 'sha256 root')) : '') +
        title(204, 188, 'bytesize.hpkg', on) +
        arrow(240, 266, 104, on) +
        sheet(272, 50, 118, 'hirsel.hdata', ['std @1', on ? ['bytesize @0', 'accent new'] : null]) +
        title(331, 188, 'consumer')
      action = on ? 'Before packing' : 'Pack and add'
      note = on
        ? 'pack wrote bytesize.hpkg with its exact closure and root. The consumer added the file without the registry.'
        : 'The bytesize library has its sources and manifest. No archive exists yet.'
    }

    if (n === 135) {
      // publish signs the release under the scope and the registry log records it.
      art =
        parcel(84, 92, 1.5) +
        (on ? fresh(circle(112, 124, 12, 'lit') + path('M106 124l4 4 8-8', 'ink')) : tick(112, 124)) +
        title(84, 188, 'example.com') +
        arrow(150, 206, 104, on) +
        box(212, 34, 174, 122, 'face', 3) +
        label(299, 56, 'registry log') +
        path('M220 66H378', 'thin') +
        label(299, 90, 'archive 1.0.2') +
        label(299, 116, 'decimal 1.0.2') +
        (on ? label(299, 142, 'bytesize 0.1.0', 'accent new') : path('M264 138h70', 'thin dashed soft')) +
        (on
          ? fresh(label(299, 180, 'exact version: now') + label(299, 200, '@0: after 72 h'))
          : label(299, 188, 'dry run passed'))
      action = on ? 'Before publishing' : 'Publish'
      note = on
        ? 'publish signed 0.1.0 and the registry logged it. An exact version can use it now; a major selector waits out the 72-hour cooldown.'
        : 'publish --dry-run checked bytesize under the enrolled scope example.com without signing it.'
    }

    if (n === 136) {
      // pack app.hirsel gathers the composition, its packages and web files under one root.
      const parts = ['app.hirsel', 'notes Place', 'web/dist']
      art =
        parts
          .map(
            (t, k) =>
              box(18, 46 + k * 42, 150, 32, on ? 'face soft' : 'face', 3) +
              circle(30, 62 + k * 42, 2.2, 'side') +
              label(98, 67 + k * 42, t, on ? 'soft' : ''),
          )
          .join('') +
        title(93, 188, 'App') +
        path('M174 62H186V146H174', on ? 'path' : 'soft') +
        arrow(186, 238, 104, on) +
        parcel(306, 86, 1.75, !on) +
        (on ? fresh(label(306, 160, 'one portable root')) : '') +
        title(306, 188, 'notes.hpkg', on)
      action = on ? 'Before packing' : 'Pack the App'
      note = on
        ? 'The notes.hpkg archive contains the App definition, its packages and web/dist. One root identifies all three.'
        : 'app.hirsel composes the notes Place and its web files.'
    }

    if (n === 137) {
      // The reviewed plan is approved; the paired host switches to the new release.
      const rows = ['destination', 'release', 'grants']
      art =
        sheet(14, 34, 140, 'deploy plan', rows, [58]) +
        (on ? fresh(rows.map((_, k) => tick(126, 80 + k * 24)).join('')) : '') +
        title(84, 188, 'workstation') +
        label(202, 92, 'op decide', on ? 'accent new' : '') +
        arrow(160, 248, 104, on) +
        path('M262 60l8-8h96l-8 8Z', 'face') +
        path('M358 60l8-8v100l-8 8Z', 'hatch') +
        box(262, 60, 96, 100, 'face', 2) +
        box(270, 70, 80, 30, 'face', 2) +
        label(310, 91, 'notes') +
        (on
          ? fresh(box(270, 110, 80, 40, 'lit', 2) + label(310, 136, 'release 2', 'ink'))
          : box(270, 110, 80, 40, 'face', 2) + label(310, 136, 'release 1')) +
        (on ? fresh(label(312, 34, 'notes.example.com', 'accent')) : '') +
        title(310, 188, 'host')
      action = on ? 'Before approval' : 'Approve the plan'
      note = on
        ? 'op decide approved the reviewed plan. The host now serves the new release at notes.example.com.'
        : 'The saved plan names the destination, the release and its grants. The host still serves release 1.'
    }

    return { art, action, note }
  }

  const refusals = new Set(['Aborted', 'Duplicate', 'Conflict', 'Torn', 'Old data', 'Blocked', 'Same fault', 'Vacuous', 'Rejected', 'A fenced', 'No grant', 'Denied', 'Refused', 'Error', 'Capacity', 'OutOfTime', 'Missing', 'Mismatch', 'Violation', 'Stack', 'Too large'])
  function symbolScene(c, on) {
    const scene = scenes[c.n],
      labels = scene.slice(on ? 4 : 1, on ? 7 : 4)
    const plate = (x, y, n, active) =>
      group(
        x,
        y,
        repeat(n, (k) =>
          group(
            0,
            -k * 11,
            path('M-42 0l42 21 42-21v8L0 29l-42-21Z', active && k === n - 1 ? 'lit' : 'etch') + iso(0, -21, 42, 'face'),
          ),
        ),
      )
    const card = (x, y, active) =>
      group(
        x,
        y,
        repeat(3, (j) => group(j * 5 - 5, -j * 6 + 5, box(-30, -31, 60, 70, j === 2 ? 'face' : 'etch', 2))) +
          path('M-14 -18H23M-14 -6H23M-14 6H14M-14 18H20', active ? 'check' : ''),
      )
    const unit = (x, y, active) =>
      group(
        x,
        y,
        box(-39, -28, 78, 56, 'face', 3) +
          box(-39, -28, 78, 56, 'etch', 3) +
          box(-32, -21, 64, 42) +
          repeat(4, (k) => path('M-22 30v7M-22 -30v-7'.replaceAll('-22', -21 + k * 14))) +
          circle(0, 0, 9, active ? 'lit' : 'hatch'),
      )
    const host = (x, y, active) =>
      group(
        x,
        y,
        repeat(
          3,
          (k) =>
            box(-39, -35 + k * 24, 78, 21, 'face', 2) +
            circle(-28, -25 + k * 24, 3, active && k === 2 ? 'lit' : 'hatch') +
            path('M-14 ' + (-25 + k * 24) + 'h41', 'thin'),
        ),
      )
    const node = (x, y, active) =>
      group(
        x,
        y,
        circle(0, 0, 38, 'hatch') +
          circle(0, 0, 30) +
          repeat(3, (j) => circle(-13 + j * 13, 0, 3, active ? 'lit' : 'side')),
      )
    const disk = (x, y, active) => db(x, y - 24, '', active, 0.94)
    const stack = (x, y, active) => plate(x, y + 12, 4, active)
    const kinds = [
      [stack, disk],
      [card, disk],
      [node, stack],
      [card, card],
      [host, host],
      [card, unit],
      [node, unit],
      [unit, unit],
      [node, card],
      [card, stack],
      [unit, host],
      [unit, stack],
      [host, host],
      [host, host],
      [node, node],
      [card, unit],
      [node, card],
      [unit, node],
      [card, unit],
      [card, stack],
    ][chapters[c.ch].art]
    const changed = (k) => on && labels[k] !== scene[k + 1],
      failed = (k) => changed(k) && refusals.has(labels[k])
    const end = (k, x) => {
      const art = kinds[k / 2](x, 101, changed(k))
      return failed(k) ? '<g class="no">' + art + '</g>' : art
    }
    const centre = group(
      200,
      100,
      circle(0, 0, 49, 'etch') +
        circle(0, 0, 43) +
        group(-23, -23, glyph(c).replace('<svg ', '<svg width="46" height="46" ')),
    )
    const lines = repeat(2, (j) => group(j ? 249 : 100, 100, path('M0 0H50m-6-5 6 5-6 5', on ? 'path' : 'soft')))
    const art =
      lines +
      end(0, 51) +
      end(2, 349) +
      centre +
      labels
        .map((v, k) => label([54, 200, 346][k], 190, v, 'sceneTitle' + (failed(k) ? ' new mismatch' : changed(k) ? ' new accent' : '')))
        .join('')
    return {
      art,
      action: on ? 'Reset example' : scene[0],
      note: on ? c.outcome : concise[c.n] || c.what,
      labels: labels.join(', '),
    }
  }

  function study(c) {
    const scene = scenes[c.n],
      custom = typeof scene === 'function',
      demo = make('section', 'demo'),
      play = make('button', 'play'),
      art = make('span', 'art'),
      out = make('output')
    demo.append(play, out)
    play.append(art)
    if (custom) {
      demo.classList.add('story')
      out.id = 'scene-caption'
      play.setAttribute('aria-describedby', out.id)
    }
    function paint() {
      const on = flipped.has(c.n)
      const frame = custom ? scene(c.n, on) : symbolScene(c, on)
      const cue = custom || !on ? label(200, 229, frame.action + (on ? ' ↶' : ' →'), 'action') : ''
      art.innerHTML = '<svg class="diagram" viewBox="0 -6 400 246" aria-hidden="true">' + frame.art + cue + '</svg>'
      play.setAttribute('aria-label', frame.labels ? frame.action + ' · ' + frame.labels : frame.action)
      out.textContent = frame.note
    }
    play.onclick = () => {
      if (flipped.has(c.n)) flipped.delete(c.n)
      else flipped.add(c.n)
      paint()
    }
    paint()
    return demo
  }
  const live = make('div', 'sr-only')
  live.setAttribute('role', 'status')
  root.append(live)
  // Some entries describe a measured result or a model, rather than a code sample.
  const references = new Map([
    [25, 'Checkout sequence'],
    [29, 'Recovery'],
    [31, 'Payment receipt'],
    [46, 'Model check'],
    [47, 'Proof'],
    [48, 'Proof'],
    [63, 'Cleanup budget'],
    [67, 'Diagnostic'],
    [78, 'Public name'],
    [79, 'Incremental checks'],
    [80, 'Object reuse'],
    [83, 'Signed cache'],
    [87, 'Proof cache'],
    [88, 'Model check'],
    [91, 'HTTP response'],
    [92, 'Configuration'],
    [93, 'Configuration'],
    [94, 'Configuration'],
    [104, 'HTTP request'],
    [113, 'Wire protocol'],
    [114, 'Connection'],
    [115, 'Package'],
    [116, 'Packages'],
    [126, 'Measurement'],
    [128, 'Measurement'],
  ])
  let selectedVersion = 'main'
  function sourceInfo(c) {
    const reference = references.get(c.n)
    const command = /^(?:sudo )?hirsel /.test(c.code)
    const kind =
      reference ||
      (c.n === 121
        ? 'Hirsel · rejected example'
        : command
          ? 'Shell'
          : [19, 24, 89, 95].includes(c.n)
            ? 'JavaScript'
            : 'Hirsel')
    const fragment = c.code.includes('…')
    return {
      copy: !reference,
      title: kind + (fragment && !reference ? ' excerpt' : '') + (c.edition ? ' · ' + c.edition : ''),
      alternative: c.alternative,
      text: c.code,
    }
  }
  // Keep text and newlines intact for selection and clipboard recovery.
  function snippet(info) {
    const block = make('div', 'code-block'),
      bar = make('div', 'code-bar')
    const pre = make('pre'),
      code = make('code')
    bar.append(make('span', 'code-lang', info.title))
    if (info.copy) {
      const copy = make('button', 'code-copy', 'Copy')
      copy.setAttribute('aria-live', 'polite')
      const mark = (state) => {
        copy.textContent = state === 'copied' ? 'Copied' : state === 'failed' ? 'Retry copy' : 'Copy'
      }
      copy.onclick = () =>
        copy.dispatchEvent(new CustomEvent('hirsel:copy', { bubbles: true, detail: { fromCode: true, mark } }))
      if (info.alternative) {
        const version = make('select', 'code-version')
        version.setAttribute('aria-label', 'Hirsel CLI version')
        for (const name of ['main', info.alternative.version]) version.add(new Option(name, name))
        version.value = selectedVersion
        version.onchange = () => {
          selectedVersion = version.value
          const next = snippet(info)
          block.replaceWith(next)
          next.querySelector('select').focus({ preventScroll: true })
        }
        bar.append(version)
      }
      bar.append(copy)
      const tokens =
        /(\/\/[^\n]*|#[^\n]*|"(?:[^"\\]|\\.)*"|'[^'\n]*'|\b(?:fn|pub|let|mut|take|match|if|bound|region|secret|import|from|const|await|hirsel)\b|\b(?:[A-Z]\w*|u\d+|\d+)\b)/g
      const text = info.alternative?.version === selectedVersion ? info.alternative.code : info.text
      text.split(tokens).forEach((value, i) => {
        if (i % 2 === 0) code.append(value)
        else
          code.append(
            make(
              'span',
              /^(?:\/\/|#)/.test(value) ? 'c' : /^["']/.test(value) ? 'v' : /^[A-Z0-9]|^u\d/.test(value) ? 't' : 'k',
              value,
            ),
          )
      })
    } else code.textContent = info.text
    pre.append(code)
    block.append(bar, pre)
    return block
  }

  let reading = false
  function share(c) {
    const via = c.ch === current ? '' : '/in/' + chapters[current].id
    const url = '#tile/' + c.id + via + (reading ? '/code' : '')
    if (routing || location.hash === url) return
    // Rapid key repeats can exceed the browser's history update quota.
    try {
      history.replaceState(history.state, '', url)
    } catch (error) {
      if (error.name !== 'SecurityError') throw error
    }
  }
  function show(c) {
    const demo = scenes[c.n] ? study(c) : exhibit(c.n)
    const heading = make('h3', '', c.title)
    const play = demo.querySelector('.play'),
      output = demo.querySelector('output')
    const stage = make('div', 'tile-stage'),
      info = sourceInfo(c)
    const actions = make('div', 'tile-actions'),
      toggle = make('button', 'tile-mode')
    const link = make(
      'a',
      'docs',
      c.doc.endsWith('secret.md') ? 'Read the spec' : c.doc.endsWith('.hirsel') ? 'View source' : 'Read the docs',
    )
    link.insertAdjacentHTML('beforeend', svg(path('M3 13 13 3M4 3h9v9')))
    link.href = c.doc
    link.target = '_blank'
    link.rel = 'noopener'
    stage.id = 'tile-example'
    toggle.setAttribute('aria-controls', stage.id)
    actions.append(toggle, link)
    demo.replaceChildren(heading, stage, output)
    const description = make('p', 'tile-description', c.explanation || concise[c.n] || c.what)
    demo.append(description, actions)
    function mode() {
      stage.replaceChildren(reading ? snippet(info) : play)
      output.hidden = reading
      description.hidden = !reading
      const label = reading ? 'Diagram' : info.copy ? 'Code' : 'Details'
      toggle.replaceChildren(make('span', '', label))
      toggle.insertAdjacentHTML(
        'afterbegin',
        svg(
          path(
            reading
              ? 'M1 8l7-4 7 4-7 4zM1 11l7 4 7-4'
              : info.copy
                ? 'M5 4 1 8l4 4M11 4l4 4-4 4M9 2 7 14'
                : 'M2 3h12M2 8h12M2 13h8',
          ),
        ),
      )
    }
    toggle.onclick = () => {
      reading = !reading
      mode()
      share(c)
      live.textContent = (reading ? info.title : 'Diagram') + ' for ' + c.title
    }
    mode()
    focusArea.setAttribute('aria-labelledby', 'feature' + c.n)
    focusArea.replaceChildren(demo)
  }
  function fade(rail) {
    const pos = small.matches ? rail.scrollLeft : rail.scrollTop,
      total = small.matches ? rail.scrollWidth - rail.clientWidth : rail.scrollHeight - rail.clientHeight
    const size = small.matches ? 22 : 36
    rail.style.setProperty('--top', Math.min(size, Math.max(0, pos)) + 'px')
    rail.style.setProperty('--bottom', Math.min(size, Math.max(0, total - pos)) + 'px')
  }
  function position(rail, b, instant) {
    const horiz = small.matches,
      mid = horiz ? b.offsetLeft + b.offsetWidth / 2 : b.offsetTop + b.offsetHeight / 2
    if (
      !horiz &&
      !instant &&
      b.offsetTop >= rail.scrollTop + 34 &&
      b.offsetTop + b.offsetHeight <= rail.scrollTop + rail.clientHeight - 34
    )
      return
    const dest = mid - (horiz ? rail.clientWidth : rail.clientHeight) / 2
    rail.scrollTo({
      left: horiz ? dest : 0,
      top: horiz ? 0 : dest,
      behavior: instant || down.matches ? 'instant' : 'smooth',
    })
    fade(rail)
  }
  function select(rail, b, keyboard = false, instant = false) {
    for (const el of rail.children) {
      el.tabIndex = el === b ? 0 : -1
      el.setAttribute('aria-selected', el === b)
    }
    if (keyboard) b.focus({ preventScroll: true })
    position(rail, b, instant || keyboard)
  }
  function choose(n, keyboard = false, instant = false) {
    saved[current] = n
    select(features, $('feature' + n), keyboard, instant)
    const c = cards[n - 1]
    show(c)
    share(c)
  }
  function tab(cls, id, controls, on) {
    const b = make('button', cls)
    b.id = id
    b.setAttribute('role', 'tab')
    b.setAttribute('aria-controls', controls)
    b.onclick = () => on(false)
    b.activate = on
    return b
  }
  function category(i, keyboard = false, instant = false) {
    current = i
    select(list, $('topic' + i), keyboard, instant)
    $('category').setAttribute('aria-labelledby', 'topic' + i)
    features.setAttribute('aria-label', chapters[i].name + ' features')
    rail.dataset.family = chapters[i].family
    features.replaceChildren()
    for (const n of [...chapters[i].items, ...chapters[i].also]) {
      const c = cards[n - 1]
      const b = tab('feature', 'feature' + c.n, 'focus', (key) => choose(c.n, key))
      b.innerHTML = glyph(c)
      b.append(make('span', '', c.title))
      features.append(b)
    }
    features.style.setProperty('--count', features.childElementCount)
    choose(saved[i], false, true)
  }
  chapters.forEach(({ name, art, family }, i) => {
    const b = tab('stamp', 'topic' + i, 'category', (key) => category(i, key))
    b.dataset.family = family
    b.innerHTML = '<span class="tile">' + stamp(art) + '</span>'
    b.append(make('span', '', name))
    list.append(b)
  })
  for (const rail of [list, features]) {
    rail.addEventListener('scroll', () => fade(rail), { passive: true })
    rail.onkeydown = (e) => {
      const items = Array.from(rail.children),
        i = items.indexOf(e.target)
      if (e.ctrlKey || e.altKey || e.metaKey || e.shiftKey) return
      const step = small.matches ? ['ArrowLeft', 'ArrowRight'] : ['ArrowUp', 'ArrowDown']
      if (!['Home', 'End', 'ArrowLeft', 'ArrowRight', 'ArrowDown', 'ArrowUp'].includes(e.key)) return
      e.preventDefault()
      const across = small.matches ? ['ArrowUp', 'ArrowDown'] : ['ArrowLeft', 'ArrowRight']
      if (across.includes(e.key)) {
        const target = e.key === across[0] ? list : features
        if (rail !== target) target.querySelector('[aria-selected=true]').focus({ preventScroll: true })
        return
      }
      const next =
        e.key === 'Home'
          ? 0
          : e.key === 'End'
            ? items.length - 1
            : (i + items.length + (e.key === step[0] ? -1 : 1)) % items.length
      items[next].activate(true)
    }
  }
  function adapt() {
    for (const rail of [list, features]) {
      rail.setAttribute('aria-orientation', small.matches ? 'horizontal' : 'vertical')
      position(rail, rail.querySelector('[aria-selected=true]'), true)
    }
  }
  // Resolve old numeric links as well as the human-readable URLs.
  let routing = false
  function route() {
    const [, id, via, mode] = location.hash.match(/^#tile\/([^/]+)(?:\/in\/([^/]+))?(\/code)?$/) || []
    const entry = cards.find((c) => c.id === id) || (/^\d+$/.test(id) ? cards[Number(id) - 1] : null)
    let target = current
    if (entry) {
      const alternate = chapters.findIndex((ch) => ch.id === via && ch.also.includes(entry.n))
      target = alternate === -1 ? entry.ch : alternate
      saved[target] = entry.n
      reading = Boolean(mode)
    }
    routing = true
    category(target, false, true)
    routing = false
    adapt()
    if (entry) {
      root.scrollIntoView({ block: 'start' })
      $('feature' + entry.n).focus({ preventScroll: true })
    }
  }
  route()
  addEventListener('hashchange', () => {
    if (location.hash.startsWith('#tile/')) route()
  })
  // A copy peels off main as the first example enters view.
  if ('IntersectionObserver' in window) {
    const once = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return
        if (!reading && !down.matches && phase === 0) focusArea.querySelector('.branch')?.classList.add('forking')
        once.disconnect()
      },
      { threshold: 0.48 },
    )
    once.observe(focusArea)
  }
  document.fonts.ready.then(adapt)
  addEventListener('resize', adapt)
})()
