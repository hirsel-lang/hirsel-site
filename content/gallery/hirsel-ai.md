+++
title   = "hirsel.ai"
group   = "live"
order   = 30
status  = "live"
kicker  = "live · std.http · std.router"
summary = "This site, served by a Hirsel executable built on `std.http`, `std.router`, `std.dir` and `std.file`. At startup it walks the granted `_site` directory once, never following a link, and serves every asset from memory."

[visual]
kind    = "screenshot"
src     = "img/hirsel-ai/hirsel-home.webp"
alt     = "The Hirsel homepage shows “Good fences make fast systems.” beside a flock on an engraved hillside. A ram with a red saddle has crossed the fence."
caption = "The hirsel.ai homepage, served directly from memory by the Hirsel binary."
source  = "hirsel.ai, captured 2026-12-21"

[[proof]]
value  = "7"
label  = "grants in hirsel.hdata"
source = "[hirsel.hdata](https://github.com/hirsel-lang/hirsel-site/blob/main/hirsel.hdata)"

[[proof]]
value  = "4"
label  = "direct dependencies"
source = "[hirsel.hdata](https://github.com/hirsel-lang/hirsel-site/blob/main/hirsel.hdata)"

[[links]]
label = "Site source"
href  = "https://github.com/hirsel-lang/hirsel-site"

[[links]]
label = "HTTP spec"
href  = "/docs/spec/http/"
+++
