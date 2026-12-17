+++
title   = "Package registry"
group   = "live"
order   = 20
status  = "live"
kicker  = "live · pkg.hirsel.ai · unwitnessed preview"
summary = "The public package registry runs in Hirsel from `hirsel-lang/registry`, sharing its policy kernel in `core/programs/registry_policy`. Admission checks content roots, compiles public interfaces and lists the capabilities each release reaches; two signed append-only logs record releases and their status."
post    = "package-registry"

[visual]
kind    = "screenshot"
src     = "img/registry/math-package-page.webp"
alt     = "The pkg.hirsel.ai page for hirsel.ai/math@1: the package name, its summary, version 1.0.0 published 29 Nov 2026, section tabs, a search box and the earlier manual trust step from Nov 2026."
caption = "A package page (captured 2026-11-29). Current toolchains ship a built-in pinned route to pkg.hirsel.ai, so no manual trust step is needed."
source  = "pkg.hirsel.ai/p/hirsel.ai/math@1, captured 2026-11-29"

[[proof]]
value  = "2"
label  = "signed append-only logs"
source = "[hirsel-lang/registry](https://github.com/hirsel-lang/registry)"

[[proof]]
value  = "0"
label  = "witness quorum (preview)"
source = "pkg.hirsel.ai root banner, 2026-11-29"

[[proof]]
value  = "pure"
label  = "audit of hirsel.ai/math@1"
source = "[pkg.hirsel.ai/p/hirsel.ai/math@1](https://pkg.hirsel.ai/p/hirsel.ai/math@1), 2026-11-29"

[[links]]
label = "Open pkg.hirsel.ai"
href  = "https://pkg.hirsel.ai"
live  = true

[[links]]
label = "Source"
href  = "https://github.com/hirsel-lang/registry"

[[links]]
label = "Registry spec"
href  = "/docs/spec/registry/"
+++
