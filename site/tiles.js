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
  const illustrated = [1, 15, 19, 27, 35, 42, 49, 58, 68, 77, 82, 95, 103, 109, 116, 124, 5]
  const toggles = [
    null,
    null,
    null,
    [
      'Reserve $30',
      'Release funds',
      'The buyer has $100 available. Tap to reserve $30 for this order.',
      'The buyer still owns $100. The receipt records the $30 hold, leaving $70 available to spend.',
    ],
    null,
    [
      'Shrink the input',
      'Restore the input',
      'A sample law rejects lists containing a negative number.',
      'The smaller list still fails the same law. Only −2 remains.',
    ],
    [
      'Grant Clock',
      'Remove Clock',
      'The function cannot read the time without a Clock parameter.',
      'The function can read the clock it was handed.',
    ],
    null,
    null,
    [
      'Edit the callee',
      'Undo the edit',
      'Three callers depend on the function at the left.',
      'New revisions propagate through the call graph. The isolated node keeps its revision.',
    ],
    [
      'Edit one partition',
      'Restore inputs',
      'Every partition has a matching build artifact.',
      'Only the changed partition needs compiling. The client links locally.',
    ],
    [
      'Apply an edit',
      'Undo the edit',
      'The document has two lines in its current view.',
      'The next view reads three lines from the same machine.',
    ],
    [
      'Move writer to B',
      'Reset the writer example',
      'In a self-hosted Fleet, host A holds the writer at epoch 7. Tap to move it to B.',
      'Host B holds the writer at epoch 8. The Store rejects writes using A’s old epoch.',
    ],
    [
      'Lose one host',
      'Restore the host',
      'Three hosts offer two slots each. Can five Places still fit if one host fails?',
      'Losing host C leaves four slots for five Places. The plan fails the host-loss check.',
    ],
    [
      'Block direct path',
      'Restore direct path',
      'Two peers can reach each other directly.',
      'The peers use the permitted relay when the direct path is unavailable.',
    ],
    [
      'End the block',
      'Enter the block',
      'Four highlighted allocations share one region.',
      'The region releases all four allocations together.',
    ],
  ]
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
    if (i === 0) d = branchDiagram()
    if (i === 16) d = childDiagram()
    if (i === 1 || i === 2) {
      d =
        label(85, 26, i === 1 ? 'Ada’s orders' : 'source') +
        repeat(
          5,
          (k) =>
            box(28, 38 + k * 32, 116, 27, k === 2 ? 'lit' : 'face') +
            label(57, 56 + k * 32, '0' + (k + 1), k === 2 ? 'ink' : '') +
            label(114, 56 + k * 32, [2, 7, row, 4, 8][k], k === 2 ? 'amount ink' : 'amount'),
        )
      if (i === 1)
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
    if (i === 8) {
      d =
        label(200, 24, 'permitted hostnames') +
        ['api.example', 'mail.example', 'cdn.example']
          .map((host, k) => {
            const allowed = !on || k === 0,
              y = 44 + k * 52
            return (
              box(74, y, 252, 42, allowed ? 'face' : 'soft', 3) +
              label(183, y + 27, host, allowed ? 'amount' : '') +
              group(297, y + 21, allowed ? path('M-8 0l6 6 11-13', 'allowed') : path('M-6-6 6 6M-6 6 6-6', 'check'))
            )
          })
          .join('') +
        label(200, 228, on ? '1 of 3 hosts' : '3 of 3 hosts')
    }
    if (i === 3) {
      const n = 10,
        active = on ? 7 : 10
      d =
        label(200, 40, 'available to spend') +
        repeat(n, (k) => box(42 + (k * 320) / n, 68, 320 / n - 5, 86, k < active ? 'hatch' : 'lit', 3)) +
        label(200, 192, '$' + active * 10 + ' of $100', 'amount') +
        (on ? label(200, 221, 'Receipt · $30 reserved') : '')
    }
    if (i === 4) {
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
    if (i === 5) {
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
                  box(-18, -31, 36, 62, k === 2 ? 'lit' : 'hatch') + box(-14, -18, 28, 36) + label(0, 6, v, 'amount'),
                ),
          )
          .join('') +
        label(200, 186, 'failed', 'amount')
    }
    if (i === 6) {
      d =
        circle(93, 113, 68, 'hatch') +
        circle(93, 113, 60) +
        repeat(12, (k) => '<g transform="rotate(' + k * 30 + ' 93 113)">' + path('M93 60v6') + '</g>') +
        path(on ? 'M93 76v37l34-14' : 'M93 76v37l27 17') +
        circle(93, 113, 4, 'lit') +
        wire('M161 113H263', on) +
        circle(on ? 247 : 182, 113, 7, 'lit') +
        path('M284 60h-20v106h20M348 60h20v106h-20') +
        path(on ? 'M292 114l16 16 31-36' : 'M298 95l36 36m0-36-36 36', 'check') +
        label(93, 212, 'Clock') +
        label(316, 212, on ? 'granted' : 'refused')
    }
    if (i === 7) {
      const limit = amount,
        x = 25 + limit * 25
      d =
        repeat(14, (k) => box(29 + k * 25, 170 - 10 * k, 16, 24 + 10 * k, k < limit ? 'hatch' : 'thin soft')) +
        path('M19 194H381') +
        path('M' + x + ' 22V207', 'path') +
        path('M' + (x - 8) + ' 16h16l-8 12Z', 'lit') +
        label(200, 226, limit + ' / 14 steps')
    }
    if (i === 9 || i === 14) {
      const coords =
        i === 9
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
        i === 9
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
    if (i === 10) {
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
    if (i === 11) {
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
    if (i === 12 || i === 13) {
      d =
        repeat(3, (k) =>
          group(
            38 + k * 120,
            80,
            box(0, 0, 84, 86, 'hatch') +
              repeat(2, (j) =>
                box(
                  6,
                  7 + j * 38,
                  72,
                  34,
                  i === 12
                    ? j === 0 && k === Number(on)
                      ? 'lit'
                      : 'face'
                    : on && k === 2
                      ? 'face'
                      : k === 2 && j === 1
                        ? 'face'
                        : 'lit',
                ),
              ) +
              label(42, 112, 'host ' + 'ABC'[k]),
          ),
        ) +
        wire('M80 80V43H320V80M200 43V80', true) +
        circle(200, 43, 5, 'lit') +
        (i === 12 ? label(200, 225, on ? 'Writer B · epoch 8' : 'Writer A · epoch 7', 'sceneTitle') : '') +
        (i === 13 && on ? path('M274 72l92 104m0-104-92 104', 'path') : '')
    }
    if (i === 15) {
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
    if (i === 0)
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
    if (i === 16)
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
    if (i === 1)
      return [
        'Row 3',
        'Ada’s five orders add up to $' +
          (21 + row) +
          '. Editing row 3 updates the sum without rereading all five orders.',
      ]
    if (i === 2)
      return ['Row 3', 'All three subscribers see ' + row + ' in row 3. Each update sends only the changed row.']
    if (i === 4)
      return [
        'Tap a bit to flip it',
        byte === 36
          ? 'The journal stores a checksum for this record. Flip a bit to see how the Store detects damage.'
          : 'The byte changed from 36 to ' + byte + '. The saved checksum no longer matches the record.',
      ]
    if (i === 7)
      return [
        'Steps',
        amount === 14
          ? 'All 14 steps finished within the compute budget.'
          : 'The task stops after ' + amount + (amount === 1 ? ' step' : ' steps') + '. It needs 14 to finish.',
      ]
    if (i === 8)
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
    demo.dataset.i = i
    const result = make('output')
    result.setAttribute('aria-live', 'polite')
    const range = [1, 2, 7].includes(i),
      bits = i === 4
    const play = make(range || bits ? 'div' : 'button', 'play')
    const art = make('span', 'art')
    play.append(art)
    demo.append(play, result)
    function update() {
      const [action, note] = state(i)
      if (i !== 0 || !art.firstChild) {
        art.querySelector('svg')?.remove()
        art.insertAdjacentHTML('afterbegin', diagram(i))
      }
      if (i === 0) updateFork(art)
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
      input.max = i === 7 ? 14 : 20
      input.value = i === 7 ? amount : row
      input.setAttribute('aria-label', i === 7 ? 'Step limit' : cards[illustrated[i] - 1].title + ' row 3')
      lab.append(state(i)[0], input)
      play.append(lab)
      input.oninput = () => {
        if (i === 7) amount = +input.value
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
        if (i === 0) phase = (phase + 1) % 3
        else if (i === 16) childPhase = (childPhase + 1) % 3
        else if (flipped.has(i)) flipped.delete(i)
        else flipped.add(i)
        update()
      }
    }
    update()
    return demo
  }

  // Each remaining example has one action, three starting labels and three resulting labels.
  const scenes = {
    2: ['Restart the Store', 'v12', 'Pin', 'Saved', 'v12', 'Pin', 'Retained'],
    3: ['Move main first', 'Main v1', 'Branch v2', 'Adopted', 'Main v3', 'Branch v2', 'Diverged'],
    4: ['Abort the write', 'Rows', 'Label', 'Pending', 'No rows', 'No label', 'Aborted'],
    6: ['Rehearse rename', 'Old field', 'Offline', 'Old field', 'Old field', 'Rename', 'Unchanged'],
    7: ['Add a default', 'Row v1', 'Read', 'Balance', 'Row v1', 'Read', 'Bonus 7'],
    8: ['Restore backup', 'Original', 'Backup', '—', 'Original', 'Backup', 'New Place'],
    9: ['Abort transfer', '$30', 'Pending', '$20', '$30', 'Aborted', '$20'],
    10: ['Encode a row', 'Key', 'Value', '—', '42', '“Ada”', 'Row 42'],
    11: ['Find key 8', 'Root', 'Keys 5–9', 'Leaf', 'Root', 'Keys 5–9', 'Row 8'],
    12: ['Insert Ada again', 'Ada', 'Unique', 'Saved', 'Ada', 'Duplicate', 'Conflict'],
    13: ['Sweep expired rows', 'Live', 'Expired', 'Live', 'Live', 'Removed', 'Live'],
    14: ['Append an event', 'Event 1', 'Event 2', '—', 'Event 1', 'Event 2', 'Event 3'],
    16: ['Read cold page', 'Disk', 'Page 7', '—', 'Disk', 'Page 7', 'In RAM'],
    17: ['Save a note', 'Browser', 'Notes app', '0 rows', 'Browser', 'Notes app', '1 row'],
    18: ['Request key A again', 'Key A', 'Hub', 'Created', 'Key A', 'Hub', 'Exists'],
    20: ['Leave the room', 'Alice', 'Room', 'Bob', 'Alice', 'Room', 'Offline'],
    21: ['Commit order', 'Order', 'Job', 'Pending', 'Order', 'Job', 'Saved'],
    22: ['Advance a minute', '12:00', 'Trigger', 'Job 1', '12:01', 'Trigger', 'Job 2'],
    23: ['Generate clients', 'Entry', 'Query', 'Schema', 'TypeScript', 'Swift', 'Rust'],
    24: ['Reconcile with server', 'Local 3', 'Predicted', 'Server 2', 'Local 2', 'Synced', 'Server 2'],
    25: ['Save decision', 'Order', 'Payment', 'Stock', 'Saved', 'Settle', 'Settle'],
    26: ['Commit order', 'Order', 'Outbox', 'Pending', 'Order', 'Outbox', 'Queued'],
    28: ['Save decision', 'Receipts', 'Pending', 'Waiting', 'Receipts', 'Saved', 'Settle'],
    29: ['Restart coordinator', 'Order', 'Decision', 'Offline', 'Order', 'Decision', 'Resume'],
    30: ['Look up receipt', 'Hold $30', 'Restart', '—', 'Hold $30', 'Lookup', 'Receipt'],
    31: ['Repeat settlement', 'Paid $30', 'Receipt', '$30', 'Retry', 'Receipt', '$30'],
    32: ['Pass the deadline', '$70 free', '$30 held', 'Waiting', '$100 free', 'Released', 'Abort'],
    33: ['Cut power', 'Saved', 'Writing', 'Online', 'Saved', 'Interrupted', 'Offline'],
    34: ['Tear the write', '4 KiB', '4 KiB', '4 KiB', 'Written', 'Written', 'Old data'],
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
    63: ['Exhaust task grant', 'Task', '2 left', 'Reserved', 'Task', '0 left', 'Cleanup'],
    64: ['Allocate in cleanup', 'noalloc', 'Cleanup', 'Allowed', 'noalloc', 'Allocate', 'Refused'],
    65: ['Pass the secret', 'Secret', '••••', 'Caller', 'Caller', '••••', 'Callee'],
    66: ['Try without a grant', 'secret fn', 'Grant', 'Call', 'secret fn', 'No grant', 'Refused'],
    67: ['Format diagnostic', 'Secret', 'Format', '—', 'Secret', 'Format', 'Redacted'],
    69: ['Seal the vault', 'Host', 'Empty', 'Offline', 'Host', 'Sealed', 'Ready'],
    70: ['Remove a binding', 'Manifest', 'Vault', 'Match', 'Manifest', 'Missing', 'Mismatch'],
    71: ['Stage next key', 'Key 1', 'Active', 'Process 1', 'Key 2', 'Staged', 'Process 1'],
    72: ['Add recovery key', 'Backup', 'No key', 'Locked', 'Backup', 'Key', 'Recovered'],
    73: ['Change the body', 'Body A', 'Callee', 'Rev A', 'Body B', 'Callee', 'Rev B'],
    74: ['Describe index', 'Function', 'Revision', '—', 'Function', 'Revision', 'Descriptor'],
    75: ['Read revision', 'Function', 'Running', '—', 'Function', 'Running', '32 bytes'],
    76: ['Edit a comment', 'Code A', 'Comment', 'Rev A', 'Code A', 'Recheck', 'Rev A'],
    78: ['Edit the body', 'cart.add', 'Body A', 'Rev A', 'cart.add', 'Body B', 'Rev B'],
    79: ['Run another check', 'Inputs', 'Checked', 'Stored', 'Same', 'Unchanged', 'Reused'],
    80: ['Change target', 'Function', 'Target A', 'Reused', 'Function', 'Target B', 'Build'],
    81: ['Build a missing part', 'Client', 'Builder', 'Depot', 'Miss', 'Compile', 'Signed'],
    83: ['Fetch artifact', 'Builder', 'Signed', 'Depot', 'Depot', 'Verify', 'Client'],
    84: ['Send test suite', 'Client', 'Worker A', 'Worker B', 'Tests', 'Run', 'Run'],
    85: ['Edit an input', 'Eligible', 'Same', 'Reused', 'Eligible', 'Changed', 'Rerun'],
    86: ['Ask why it ran', 'Test', 'Rerun', '—', 'Test', 'Inputs', 'Changed'],
    87: ['Reuse trusted result', 'Lean', 'Checked', 'Saved', 'Lean', 'Matched', 'Reused'],
    88: ['Change the model', 'TLC', 'Same', 'Reused', 'TLC', 'Changed', 'Rerun'],
    89: ['Run in browser', 'Compute', 'Wasm', 'Tab', 'Input 2', 'Double', 'Output 4'],
    90: ['Generate bindings', 'Export', 'Type', '—', 'Export', 'Binding', 'TypeScript'],
    91: ['Start streaming', 'Server', 'Wasm', 'Tab', 'Server', 'Stream', 'Compile'],
    92: ['Request a third page', '64 KiB', '64 KiB', 'Fixed', '64 KiB', '64 KiB', 'Refused'],
    93: ['Recurse again', 'Frame 1', 'Frame 2', 'Limit 2', 'Frame 1', 'Frame 2', 'Stack'],
    94: ['Send 9 KiB', '8 KiB cap', '7 KiB', 'Fits', '8 KiB cap', '9 KiB', 'Too large'],
    96: ['Compare results', 'Input 2', 'Native', 'Wasm', 'Double', '4', '4'],
    97: ['Assign a Place', 'S3', 'Host A', 'Host B', 'S3', 'A · 1 Place', 'Host B'],
    98: ['Reuse invitation', 'Token', 'Join', 'Accepted', 'Token', 'Used', 'Refused'],
    99: ['Join with token', 'New host', 'Token', 'Controller', 'New host', 'Pinned', 'Enrolled'],
    100: ['Assign group', 'Group A', 'Admitted', 'Idle', 'Group A', 'Assigned', 'Host B'],
    101: ['Remove evidence', 'Serving', 'Fresh', 'Exit 0', 'Unknown', 'Missing', 'Exit 75'],
    102: ['Drain host A', 'Host A', 'Place A', 'Host B', 'Closed', 'Move', 'Place A'],
    104: ['Try old writer', 'Epoch 2', 'Writer B', 'Allowed', 'Epoch 2', 'Writer A', 'Fenced'],
    105: ['Rank by load', 'Host A', 'Host B', 'Host C', 'A · 20%', 'B · 50%', 'C · 80%'],
    106: ['Wait for both', '12 ms', '20 ms', 'Stage', 'Done', 'Done', '20 ms'],
    107: ['Admit two more', '5 slots', '2 used', '3 free', '5 slots', '4 used', '1 free'],
    108: ['Group by affinity', 'Place A', 'Place B', 'Place C', 'Unit 1', 'Unit 1', 'Unit 2'],
    110: ['Cut storage link', 'Host', 'Live', 'Holder', 'Host', 'Link lost', 'Holder'],
    111: ['Wait 30 more seconds', 'Benefit', 'Benefit', 'Waiting', 'Benefit', 'Benefit', 'Advise'],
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
    125: ['Compile for development', 'Source', 'Cranelift', '—', 'Source', 'Cranelift', 'Native'],
    126: ['Show the measurement', 'Warm', '7 edits', 'Median', '5950X', '7 runs', '0.34 s'],
    127: ['Build release', 'Source', 'LLVM', '—', 'Source', 'LLVM', 'Native'],
    128: ['Show the median', '0.54×', '30 cases', '1.21×', '0.54×', '0.94×', '1.21×'],
  }
  const concise = {
    3: 'A branch can replace main in one step if main has stayed at the original commit since the fork.',
    6: 'See which fields would change and whether you could roll back. The offline Store stays untouched.',
    7: 'A new field with a default can appear when you read an old row, without rewriting the row.',
    8: 'Restore a backup into a new Place. The original keeps its history and identity.',
    10: 'Declare key and value types once. A codec keeps the stored rows in that shape.',
    11: 'B+ trees keep keys in order across 4 KiB pages. Large values spill into separate immutable frames.',
    12: 'A duplicate key in a unique index returns a conflict. The transaction must then abort.',
    16: 'Tiered tables can exceed RAM. Read a cold page and the Store brings it in from disk or S3.',
    25: 'Each Place commits locally. A saved checkout decision tells all three how to settle.',
    33: 'Give the Store a simulated disk and cut the power halfway through a write.',
    46: 'TLC explored up to 3,662,469 states in a bounded model of Store retention, including crashes.',
    49: 'A function needs a Clock parameter to read the time. Without one, the checker refuses the call.',
    89: 'Compile a compute function to Wasm and run it inside a browser tab.',
    105: 'Fleet ranks eligible hosts by load and, with complete latency data, expected completion time.',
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
  const redraw = new Set()
  function study(c) {
    const scene = scenes[c.n],
      demo = make('section', 'demo'),
      play = make('button', 'play'),
      art = make('span', 'art'),
      out = make('output')
    demo.append(play, out)
    play.append(art)
    function paint() {
      const on = redraw.has(c.n),
        labels = scene.slice(on ? 4 : 1, on ? 7 : 4)
      const plate = (x, y, n, active) =>
        group(
          x,
          y,
          repeat(n, (k) =>
            group(
              0,
              -k * 11,
              path('M-42 0l42 21 42-21v8L0 29l-42-21Z', active && k === n - 1 ? 'lit' : 'etch') +
                iso(0, -21, 42, 'face'),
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
      ][chapters[c.ch].art]
      const end = (k, x) => kinds[k / 2](x, 101, on && labels[k] !== scene[k + 1])
      const centre = group(
        200,
        100,
        circle(0, 0, 49, 'etch') +
          circle(0, 0, 43) +
          group(-23, -23, glyph(c).replace('<svg ', '<svg width="46" height="46" ')),
      )
      const lines = repeat(2, (j) => group(j ? 249 : 100, 100, path('M0 0H50m-6-5 6 5-6 5', on ? 'path' : 'soft')))
      art.innerHTML =
        '<svg class="diagram" viewBox="0 -6 400 246" aria-hidden="true">' +
        (c.n === 105
          ? host(54, 101, on) + host(200, 101, false) + host(346, 101, false)
          : lines + end(0, 51) + end(2, 349) + centre) +
        labels
          .map((v, k) =>
            label([54, 200, 346][k], 190, v, 'sceneTitle' + (on && v !== scene[k + 1] ? ' new accent' : '')),
          )
          .join('') +
        (on ? '' : label(200, 230, scene[0] + ' →', 'action')) +
        '</svg>'
      play.setAttribute('aria-label', (on ? 'Reset example' : scene[0]) + ' · ' + labels.join(', '))
      out.textContent = on ? c.outcome : concise[c.n] || c.what
    }
    play.onclick = () => {
      if (redraw.has(c.n)) redraw.delete(c.n)
      else redraw.add(c.n)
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
    [88, 'Model cache'],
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
      title: kind + (fragment && !reference ? ' excerpt' : ''),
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
      bar.append(copy)
      const tokens =
        /(\/\/[^\n]*|"(?:[^"\\]|\\.)*"|'[^'\n]*'|\b(?:fn|pub|let|mut|take|match|if|bound|region|secret|import|from|const|await|hirsel)\b|\b(?:[A-Z]\w*|u\d+|\d+)\b)/g
      info.text.split(tokens).forEach((value, i) => {
        if (i % 2 === 0) code.append(value)
        else
          code.append(
            make(
              'span',
              value.startsWith('//') ? 'c' : /^["']/.test(value) ? 'v' : /^[A-Z0-9]|^u\d/.test(value) ? 't' : 'k',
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
    const i = illustrated.indexOf(c.n)
    const demo = i === -1 ? study(c) : exhibit(i)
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
