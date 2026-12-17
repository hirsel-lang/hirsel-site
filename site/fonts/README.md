# Fonts

Self-hosted so the site makes no third-party requests. Each file is cut from the upstream font in
[google/fonts](https://github.com/google/fonts) (`ofl/<family>/`), SIL Open Font License 1.1.

- `archivo-black-latin.woff2`: Archivo Black 1.006, the display face (headings, the wordmark).
- `inter-latin.woff2`: Inter 4.001 (`Inter[opsz,wght].ttf` with `opsz` pinned at 14, the full
  `wght` axis kept, weights 400 to 600 used), the text face.
- `jetbrains-mono-latin.woff2`: JetBrains Mono 2.211 (`JetBrainsMono[wght].ttf`, `wght` cut to
  400 to 700), the code face, and the face of every label, path and figure set in mono. Its
  x-height (0.550 em) matches Inter's (0.546 em), so inline code sits level with the text round it.

All three keep the same characters: printable ASCII, U+00A0, the typographic marks (quotes,
dashes, ellipsis, bullet, primes, guillemets, ×, ÷, ±, ·, °, §, µ, ², ©, ®, ™, €, £, −), the arrows
the site draws in text (← ↑ → ↓ ↗ ↳ ⌘), ≤ ≥ ‖ Θ and the subscripts ₂ ₒ ₜ. A face that lacks one of
them (Archivo Black has no ↗ ↳ ⌘; JetBrains Mono no ↳) falls back to the next font in its CSS
stack. A copy change that adds a character outside this set must re-cut all three.

Layout features are cut to what the site uses, which keeps Inter's stylistic sets (and the
glyphs only they reach) out: Inter keeps `calt dnom frac kern locl numr pnum tnum`, JetBrains Mono
keeps no ligatures (`ccmp locl` only, so `->` and `!=` stay as typed), and Archivo Black keeps all
of its few. The build copies the checked-in WOFF2 files unchanged.

To reproduce the subset, instantiate the axes above before subsetting. Keep all
name IDs and languages, the .notdef outline and hinting. Retain ccmp, mark and
mkmk for Inter and JetBrains Mono in addition to the features listed above.
Use this Unicode set for every face.

```text
U+0020-007E,U+00A0,U+00A3,U+00A7,U+00A9,U+00AB,U+00AD,U+00AE,U+00B0,U+00B1,U+00B2,U+00B5,U+00B7,U+00BB,
U+00D7,U+00F7,U+0398,U+2002,U+2009,U+2013,U+2014,U+2016,U+2018,U+2019,U+201A,U+201C,U+201D,U+201E,U+2022,
U+2026,U+2032,U+2033,U+2039,U+203A,U+2082,U+2092,U+209C,U+20AC,U+2122,U+2190-2193,U+2197,U+21B3,U+2212,
U+2264,U+2265,U+2318
```

The faces, their fallbacks, the family stacks and the size scale are declared once, in
`site/site.css`, which every generated page and the homepage share.

Each fallback face scales a local font to the web font's width and line box, so text does not
rewrap or jump when the web font arrives. `size-adjust` is the ratio of their mean advance over the
site's own text (prose for Inter, the h1 and h2 headings for Archivo Black), and the ascent and
descent overrides are the web font's `hhea` values divided by it:

- `Inter Fallback`: Arial, or Liberation Sans, its metric twin. `size-adjust:106.59%`.
- `Archivo Black Fallback`: Arial Black (`AriBlk.TTF` from Microsoft's core fonts). Their mean
  advances agree to 0.01%, so `size-adjust:100%` and only the vertical metrics are overridden.
  Linux has no Arial Black, and there the stack falls through to Inter.

Recompute them if a face is re-cut from a different version.
