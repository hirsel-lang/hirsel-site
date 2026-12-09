---
name: hirsel.ai
description: "Your whole backend in one native binary. Good fences make fast systems."
colors:
  red: "#CB271F"
  red-fill: "#CB271F"
  on-red: "#FBF8F1"
  umber: "#80552A"
  moss: "#4F6A2E"
  ok: "#2F6A4A"
  replay: "#8F6312"
  move: "#5C4F86"
  nvme: "#4C6A88"
  remote: "#2A4665"
  ink: "#11110F"
  body: "#2B2A26"
  body-soft: "#3D3B35"
  mute: "#5E5A50"
  cream: "#FBF6EC"
  paper: "#F4EDE0"
  ground: "#ECE3CF"
  code-bg: "#F2EBD9"
  card: "#FFFDF8"
  blush: "#FAEDE6"
  red-dark: "#EC5A3F"
  ink-dark: "#EEE8DE"
  body-dark: "#D0C8BB"
  mute-dark: "#A69D90"
  cream-dark: "#141311"
  paper-dark: "#1C1A17"
  ground-dark: "#26231F"
typography:
  display:
    fontFamily: "Archivo Black, Archivo Black Fallback, Inter, system-ui, sans-serif"
    fontSize: "clamp(30px, 4.4vw, 44px)"
    fontWeight: 400
    lineHeight: 1.06
    letterSpacing: "-0.03em"
  headline:
    fontFamily: "Archivo Black, Archivo Black Fallback, Inter, system-ui, sans-serif"
    fontSize: "22px"
    fontWeight: 400
    lineHeight: 1.2
    letterSpacing: "-0.022em"
  title:
    fontFamily: "Inter, Inter Fallback, system-ui, sans-serif"
    fontSize: "18px"
    fontWeight: 600
    lineHeight: 1.3
    letterSpacing: "-0.015em"
  body:
    fontFamily: "Inter, Inter Fallback, system-ui, sans-serif"
    fontSize: "16px"
    fontWeight: 400
    lineHeight: 1.66
  prose:
    fontFamily: "Inter, Inter Fallback, system-ui, sans-serif"
    fontSize: "17px"
    fontWeight: 400
    lineHeight: 1.66
  label:
    fontFamily: "JetBrains Mono, ui-monospace, monospace"
    fontSize: "12px"
    fontWeight: 500
    lineHeight: 1.4
    letterSpacing: "0.02em"
rounded:
  mark: "2px"
  small: "4px"
  chip: "6px"
  inset: "7px"
  callout: "8px"
  card: "10px"
  mat: "12px"
  dialog: "14px"
  pill: "999px"
components:
  button-primary:
    backgroundColor: "{colors.red-fill}"
    textColor: "{colors.on-red}"
    rounded: "{rounded.pill}"
    padding: "11px 18px 11px 20px"
  button-pill:
    backgroundColor: "transparent"
    textColor: "{colors.mute}"
    rounded: "{rounded.pill}"
    padding: "7px 12px"
  button-pill-pressed:
    backgroundColor: "{colors.ground}"
    textColor: "{colors.ink}"
    rounded: "{rounded.pill}"
    padding: "7px 12px"
  chip-refusal:
    backgroundColor: "{colors.red-fill}"
    textColor: "{colors.on-red}"
    typography: "{typography.label}"
    rounded: "{rounded.pill}"
    padding: "3px 7px"
  card-nav:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    rounded: "{rounded.card}"
    padding: "15px 18px"
  callout:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.body}"
    rounded: "{rounded.callout}"
    padding: "12px 16px"
---

# Design System: hirsel.ai

> Recorded from the shipped site on 2026-12-01 (scan mode, not interviewed). Tokens are read from
> the `:root` block of `site/site.css`, the one source of colour and type; the north star and named
> rules are inferred from the incumbent design and marked as such. `site/site.css` wins over this
> file if they ever disagree.

## Overview

**Creative North Star: "The Surveyor's Field Notebook"** _(inferred)_

Warm archival paper in light, warm sumi in dark: the site reads like a well-kept field notebook.
It has topographic contour lines, trail stops on the homepage walk, and numbered figures with
dated captions. One vermilion mark is reserved for the thing that matters: a boundary, a refusal,
the current place. The density is calm and editorial: a single reading column, generous measure,
and structure carried by rules, type and the occasional figure instead of boxes and shadows.

The world is flat and tonal. Depth comes from paper layered on cream, with hairline ink rules.
Lift appears only on interactive surfaces under the pointer. The display face is a heavy grotesque
used sparingly against a quiet sans, and mono appears only for code, data and measurement.

**Key Characteristics:**
- Cream page, paper panels, ink type; one vermilion accent.
- Heavy display headings (Archivo Black) over Inter running text, JetBrains Mono for code and data.
- Flat surfaces with 1px ink-tinted rules; shadows only on hover lift, overlays and the command palette.
- One reading column with a sticky sidebar and an on-page contents rail on docs.
- Every figure is numbered and captioned with its source and date.

## Colors

A warm, low-chroma paper palette with one saturated vermilion and a small set of muted
semantic hues for state.

### Primary
- **Hirsel Vermilion** (`red`): the one accent. Links on hover, the active position, the brand
  mark, refusals and killed runs. In dark mode it lifts to `red-dark` for contrast; `red-fill` keeps
  the original vermilion wherever cream type sits on it.

### Secondary
- **Umber** (`umber`): types and definitions in code, and the "foreign boundary" note.
- **Moss** (`moss`): numbers, booleans and progress.

### Tertiary (state hues, used inside demos and diagrams only)
- **Ledger Green** (`ok`): conservation holds, booked, passing.
- **Replay Ochre** (`replay`), **Woke Violet** (`move`), **Local Slate** (`nvme`),
  **Remote Navy** (`remote`): replayed, moved or woke, local tier, remote tier.

### Neutral
- **Ink** (`ink`): headings, strong text, keywords.
- **Body** (`body`): running text. **Soft Body** (`body-soft`): the homepage tagline.
  **Mute** (`mute`): labels, captions, comments, empty states.
- **Cream** (`cream`): the page. **Paper** (`paper`): panels, cards, callouts.
  **Ground** (`ground`): raised fills and table heads. **Code Bed** (`code-bg`): code blocks.
  **Card** (`card`): the gallery stage's cards.
- **Blush** (`blush`): a killed or refused surface, never decoration.
- Rules are ink at low alpha (`rgb(var(--ink-rgb) / .14)`, strong `.26`), so they invert with the theme.
  Faint ink (`rgb(var(--ink-rgb) / .48)`) is for marks, not words.

### Named Rules
**The One Mark Rule.** Vermilion marks one thing per region: the refusal, the boundary or the
current place. It is never a background wash or a decorative stripe. _(inferred)_

**The Faint Rule.** Faint ink marks only what nobody reads: separators, gutter line numbers, code
punctuation and placeholders. Anything a reader reads is Mute or darker, so it holds 4.5:1 on
every surface.

**The Channel Rule.** Every tint is `rgb(var(--X-rgb) / a)` over a channel token, never a
hard-coded rgba, so overlays invert with the theme.

## Typography

**Display Font:** Archivo Black (with a metric-matched Arial Black fallback, then Inter)
**Body Font:** Inter (with a metric-matched Arial fallback)
**Label/Mono Font:** JetBrains Mono (with the platform monospace stack)

**Character:** a blunt, heavy grotesque for titles against a neutral, legible sans. The contrast
is in weight and width, not in style. Mono marks data, never mood.

### Hierarchy
- **Display** (Archivo Black 400, `clamp(30px, 4.4vw, 44px)` on docs heroes and
  `clamp(34px, 5vw, 52px)` on posts, 1.04–1.06, −0.03em): page titles and the wordmark.
- **Headline** (Archivo Black 400, 22px, 1.2, −0.022em, hairline rule beneath): section heads (h2).
- **Title** (Inter 600, 18px, 1.3, −0.015em): sub-sections (h3); Inter 600 at 15px for h4.
- **Body** (Inter 400, 16px/1.66 for UI pages, 17px for long-form prose; measure 35em).
- **Label** (JetBrains Mono 500–600, 11–12px, +0.02 to +0.08em; uppercase only for short tags): meta lines, figure numbers, code badges.

### Named Rules
**The Eleven Sizes Rule.** Every font size is one of the eleven `--fs-*` tokens (11, 12, 13, 14, 15,
16, 17, 18, 22, 26, 30px), plus inline code at .875em of its parent. Display headings that scale
with the viewport are the one exception.

**The Outline Rule.** Heading tags follow the document outline. A heading that must look like a
different level keeps the tag and takes the `as-hN` class.

## Layout

The docs use a fixed top bar (58px), a 272px sticky sidebar and a reading column with an on-page
contents rail at wide sizes. Blog and gallery pages use a single centered column (808px, 24px
side padding), and gallery pages widen their figures beyond it. Paragraphs cap at a 35em
measure. Section rhythm is generous: parts are separated by about 88px and a 2px ink rule,
h2 sections by 48px. The main breakpoints are 1240, 1060, 900, 700, 640 and 420px; on phones
the sidebar becomes a sheet and side gutters drop to 16px. Section jumps are instant (no smooth
scrolling), and a short highlight marks the target heading on arrival.

## Elevation & Depth

Flat by default. Surfaces separate by tone (paper on cream, ground for table heads) and by
1px ink-tinted rules. Shadows have three jobs only.

### Shadow Vocabulary
- **Lift** (`0 10px 26px -16px rgb(var(--shade-rgb) / .5)`): an interactive card or figure under
  the pointer, paired with a 2px upward move.
- **Hairline press** (`0 1px 2px rgb(var(--shade-rgb) / .12–.14)`): filled buttons and floating badges at rest.
- **Overlay** (`0 1px 0 rgb(var(--ink-rgb) / .04), 0 24px 64px -12px rgb(var(--shade-rgb) / .34), 0 8px 20px -8px rgb(var(--shade-rgb) / .18)`): the command palette and dialogs.

### Named Rules
**The Flat-At-Rest Rule.** Nothing floats unless it is an overlay or under the pointer.

## Shapes

Gentle, consistent corners: 10px for cards and code blocks, 8px for callouts, 12px for figure
mats (7px on the image inside, so the gap stays even), 6px for small controls and table chips,
2–4px for tiny marks, 14px for dialogs, and fully rounded (999px) pills for buttons, filters and
badges. Callouts are fully bordered boxes. No surface carries a coloured side stripe; the only
side marks are position indicators (the contents rail's active link, the sidebar's current page,
the flagged-line gutter in code listings).

## Components

### Buttons
- **Shape:** fully rounded pills (999px).
- **Primary:** vermilion fill with cream type, Inter 600 at 15px, 11px × 18–20px padding, hairline
  press shadow. Hover/focus darkens the fill 14%, lifts 1px and deepens the shadow.
- **Pill (secondary/filter):** transparent with a 1px rule, mute type at 13px, 7px × 12px padding.
  Hover moves to ink and a stronger rule. Pressed is a ground fill with an ink border.
- **Focus:** 2px solid ink outline, 2–3px offset, on every interactive element.

### Chips
- **Tags:** small mono or sans labels in a rule-bordered pill, mute type.
- **Refusal badge:** solid vermilion with cream mono type ("refused by checker"). It is the one
  filled chip.

### Cards / Containers
- **Corner Style:** 10px.
- **Background:** paper on cream (or card inside gallery stages).
- **Shadow Strategy:** flat at rest; lift on hover only for linked cards.
- **Border:** 1px rule; hover turns the border ink (nav cards) or vermilion at 55% (figure mats).
- **Internal Padding:** 15–18px.

### Callouts
- Paper box, 1px rule border, 8px corners, 12px × 16px padding, 15px text. A note's kind is a red
  (or umber) mono label above the text. The release banner uses a vermilion-tinted 1px border.

### Inputs / Fields
- The command palette's search field: borderless, 56px tall, Inter at 17px on the palette surface,
  with placeholder in faint ink. Page inputs (gallery demos) use a 1px rule, 8–10px corners and
  the ink focus outline.

### Navigation
- Top bar: wordmark left, 13–14px sans links with an underline that grows on hover, search, theme
  toggle. Docs sidebar: 13px sans links; the current page sits on a paper fill with a 2px vermilion edge. The on-page
  contents rail is a 1px track with a 2px vermilion marker on the active section.

### Figures (signature)
- Screenshots and diagrams sit in a paper mat with 8px padding and 12px corners, both themes'
  captures swapping with the theme. The caption carries a vermilion mono figure number, the
  description and a mono source/date line.
- Diagrams in `content/diagrams/` are drawn in roles, never colours: `currentColor` for ink and
  the classes `mute`, `accent`, `on-accent` and `knockout`. The build compiles one file per theme
  from the `site.css` tokens (`tools/site_diagrams.py`), and `site_checks` refuses colour
  literals, faded text and any label under 4.5:1 in either theme.

## Do's and Don'ts

### Do:
- **Do** take every colour and size from the `:root` tokens in `site/site.css` (`--fs-*`, palette, channels).
- **Do** give every claim on a figure a numbered caption with its source and date.
- **Do** keep tints on channel tokens so both themes stay correct.
- **Do** keep red text on a tint at 4.5:1 or better. On paper or code beds, use the solid vermilion chip instead of a tint.

### Don't:
- **Don't** add kickers or eyebrow labels above headings; the heading carries itself.
- **Don't** put coloured stripes wider than 1px on the side of a card, callout, row or list item.
- **Don't** animate scrolling; jumps are instant.
- **Don't** use mono for mood; it is for code, data and measurement.
- **Don't** add a font size outside the `--fs-*` scale.
