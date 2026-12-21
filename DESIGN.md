---
name: hirsel.ai
description: "Atlas, the Hirsel website and interactive guide."
colors:
  pine: "#184D40"
  ink: "#192522"
  body: "#34403B"
  body-soft: "#43514A"
  mute: "#536059"
  cream: "#F8F6EF"
  paper: "#EFEFE6"
  ground: "#E9EBE3"
  code-bg: "#EFF0E9"
  card: "#FFFEF9"
  ridge: "#304B44"
  sky: "#3E6074"
  sun: "#D74A31"
  vermilion: "#DC4026"
  refusal: "#AB3321"
  ok: "#236242"
  pine-dark: "#A9D8C6"
  ink-dark: "#F3F1E7"
  body-dark: "#DCE1D8"
  mute-dark: "#AFBEB5"
  cream-dark: "#14211E"
  paper-dark: "#1E302B"
  ground-dark: "#203530"
  code-bg-dark: "#1B2C28"
  refusal-dark: "#FF9E86"
  ok-dark: "#A0D9AE"
typography:
  cover:
    fontFamily: "Geist, GeistFallback, system-ui, sans-serif"
    fontSize: "clamp(5rem, min(10.65vw, 17svh), 10.75rem)"
    fontWeight: 590
    lineHeight: 0.97
    letterSpacing: "-0.04em"
  display:
    fontFamily: "Geist, GeistFallback, system-ui, sans-serif"
    fontSize: "clamp(2.25rem, 3.55vw, 3.25rem)"
    fontWeight: 530
    lineHeight: 1.08
    letterSpacing: "-0.032em"
  headline:
    fontFamily: "Geist, GeistFallback, system-ui, sans-serif"
    fontSize: "clamp(1.7rem, 2.2vw, 2.125rem)"
    fontWeight: 510
    lineHeight: 1.15
    letterSpacing: "-0.027em"
  title:
    fontFamily: "Geist, GeistFallback, system-ui, sans-serif"
    fontSize: "1.25rem"
    fontWeight: 550
    lineHeight: 1.25
    letterSpacing: "-0.015em"
  body:
    fontFamily: "Geist, GeistFallback, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.6
    letterSpacing: "-0.008em"
  prose:
    fontFamily: "Geist, GeistFallback, system-ui, sans-serif"
    fontSize: "1.0625rem"
    fontWeight: 400
    lineHeight: 1.6
    letterSpacing: "-0.008em"
  code:
    fontFamily: "JetBrains Mono, ui-monospace, monospace"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.65
rounded:
  inline: "2px"
  control: "3px"
  listing: "3px"
  card: "3px"
components:
  button-primary:
    backgroundColor: "{colors.pine}"
    textColor: "{colors.cream}"
    rounded: "{rounded.control}"
    padding: "0 20px"
  listing:
    backgroundColor: "{colors.code-bg}"
    textColor: "{colors.ink}"
    typography: "{typography.code}"
    rounded: "{rounded.listing}"
    padding: "16px"
  tour-card:
    backgroundColor: "{colors.card}"
    textColor: "{colors.ink}"
    rounded: "{rounded.card}"
    padding: "18px 20px 20px"
---

# Atlas

Hirsel opens on an engraved hillside. A single ram with a red saddle marks a path
through the gate. The visitor can follow that ram through a guided explanation,
go straight to Quickstart or scroll to the illustrated features. The first strip picks a category
and the second picks a feature. They run horizontally on phones. One interactive
drawing sits beside a short explanation and a direct reference. Activate the
drawing itself to change the example. Each category remembers its selection.
Lead with Store for database operations and Places for running applications.
List a feature under both subjects when readers would look for it in either.
Shared links remember the selected category. Search indexes all relevant
category names and offers one result per feature. The optional Code view
keeps its place as you browse and links directly to the snippet. Measurements
and other non-code entries use Details. After a tap, explain what changed
and why. Keep the numbers and names consistent across both views.

Keep the same objects in the same positions across related drawings. In
Workflows, follow one order through checkout. In Fleet, keep each host in
place as the work moves. Name the action inside the drawing and show the
result in the caption, including any refusal. Benchmark charts show the
published sample and units, with the comparison baseline marked.

The category stamp, feature glyph and drawing share a subject colour.
Use pine for storage, blue for applications, ochre for permissions and limits,
plum for testing, sienna for compilation and teal for networking. The selected
stamp reverses its colours and has an outline. Keep the navigation text in pine.

The shared tokens live in `site/site.css`. Check that file first when these notes
and the implementation diverge. The cover and guided walk use `site/home.css`.
The feature index uses `site/tiles.css`. The hands-on language lessons at `/tour/` use `site/tour.css`.

## Cover and illustration

Keep the lowercase wordmark, “Good fences make fast systems.” and the full
homepage description together on the left, above “How Hirsel works” and Quickstart.
Use the same description on the cover and in the page metadata.
The drawing rises to the right, with a clear patch of sky around the sun. On
phones, stack the drawing below the actions. Align the header and wordmark. The engraving fills the viewport.
A chevron over the bottom of the landscape points to the feature gallery and links to it.

Use the paths in `src/icons.hirsel` for the ram silhouettes. Only the leader
wears a saddle. Each other ram has one continuous outline, including the back.
Preserve the proportions of the animals when the landscape stretches. The walk
reuses the silhouette geometry on canvas.

## Colour and depth

Use pine for actions, links and the reader’s current position. Ink carries
headings, body carries prose and mute carries supporting text. Use fine ink
rules to separate sections. Reserve shadows for interactive feedback and
overlays.

Vermilion traces the route on the cover. Use refusal for a failed check and
ok for a successful one. Pair each with a written verdict. Diagrams generated
by `tools/art/svg.hirsel` read the light and dark palettes from the stylesheet.
Use `pine` and `on-pine` for the main operation and its label. Use `pine-wash`
with `pine-line` for related steps and `accent-line` for the active path.
Keep refusal red for the step that actually fails. Older controls still use `--red`
as an alias for the action colour.

## Typography and reading

Set both display type and prose in the locally hosted Geist variable face.
In dark mode, the reading weight rises from 400 to 425 and leading from 1.6
to 1.66. Use JetBrains Mono for source, identifiers and technical data. Keep
amounts in tabular figures and align decimals in comparison tables.

Lead with the subject of each section. Keep explanations next to the example
they describe. In the Gallery, pair the live payment example with its ledger, seed, source
and replay link so readers can check the result. Distinguish recorded runs
from live ones in the visible caption.

Docs use a sticky header and navigation beside one reading column. Body text
runs to 58ch on desktop. Use the extra width for source and figures. On phones,
move navigation into a drawer and wrap long identifiers. Put the experiment
first and provide links in both directions between it and the source.

## Interaction

The leader walks through the gate once when the cover comes into view.
The other rams wander a few steps along the slope between bites. Hover over one ram or tap among
the flock to see the nearest ones react. Pause the scene out of view.
Every so often a gust crosses the hill from the left. It bends the spruces and
carries a cloud shadow over the mountains, then leaves the engraving still. The
fence never moves. A pointer passing through the trees rustles them.
Reduced motion holds the weather still, keeps the leader at the end of the trail and acknowledges
a tap with a change in the shadow under the ram.

Each stop in the guided walk has a URL, a heading and a caption. Keep the
reader’s choice of words, code or quiz when changing stops. Back retraces the
walk and returns focus to “How Hirsel works” on exit. On small screens, keep the
illustration above the text and the stop selector within reach. Use a single
key frame per stop for reduced motion.

Preserve a visible keyboard focus ring and 44px touch targets for primary
actions and mobile navigation. Check both themes at 320px width and on a
wide desktop before changing the layout.
