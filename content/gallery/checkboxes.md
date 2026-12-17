+++
title   = "One million checkboxes"
group   = "live"
order   = 2
status  = "live"
kicker  = "live · checkboxes.hirsel.ai · Runner and Store · hirsel sdk ts"
summary = "A shared board of a million checkboxes, served by one native Hirsel binary on Fly with its Store on a local volume. Each toggle commits in a Store transaction and reaches every open tab through a live feed. There is no Node process, separate database, Redis or reverse proxy in the image."

[visual]
kind     = "screenshot"
src      = "img/checkboxes/board.webp"
src_dark = "img/checkboxes/board-dark.webp"
alt      = "The One million checkboxes board: rows of rounded checkboxes, some checked in blue, numbered down the left, with a jump-to-checkbox field, an overview of every box and a list of live flips on the right."
caption  = "The board in a populated local run, about 20,000 of 1,000,000 boxes checked. The public board holds whatever its visitors have checked."
source   = "local run, captured 2026-11-29"

[[proof]]
value  = "1"
label  = "native binary serves pages, WebSockets and the Store"
source = "[Dockerfile at e3b3f1b](https://github.com/hirsel-lang/checkboxes/blob/e3b3f1bfbcfe9d79002ea8b7a71deab0d88ee430/Dockerfile)"

[[proof]]
value  = "78"
label  = "code lines of Hirsel for the Place"
source = "[main.hirsel at e3b3f1b](https://github.com/hirsel-lang/checkboxes/blob/e3b3f1bfbcfe9d79002ea8b7a71deab0d88ee430/main.hirsel#L1-L94)"

[[proof]]
value  = "39,616 B"
label  = "added RSS per subscribed session; Rust/Tokio 213,632 B"
source = "[historical matched run, 2026-11-25 (stale)](/gallery/checkboxes/#bench-title)"

[[proof]]
value  = "1 GB"
label  = "Store volume, Fly, Frankfurt"
source = "[checkboxes README](https://github.com/hirsel-lang/checkboxes/blob/e3b3f1bfbcfe9d79002ea8b7a71deab0d88ee430/README.md#deploy-on-fly)"

[[links]]
label = "Play it live"
href  = "https://checkboxes.hirsel.ai/"
live  = true

[[links]]
label = "Read the write-up"
href  = "/gallery/checkboxes/"

[[links]]
label = "Source"
href  = "https://github.com/hirsel-lang/checkboxes"
+++
