+++
title   = "Package registry"
group   = "live"
order   = 20
status  = "live"
kicker  = "live · pkg.hirsel.ai · unwitnessed preview"
summary = "The public package registry runs in Hirsel from `core/programs/registry`. Admission checks content roots, compiles public interfaces and lists the capabilities each release reaches; two signed append-only logs record releases and their status."
post    = "package-registry"

[visual]
kind    = "screenshot"
src     = "img/registry/math-package-page.webp"
alt     = "The pkg.hirsel.ai page for hirsel.ai/math@1: the package name, its summary, version 1.0.0 published 29 Nov 2026, section tabs, a search box and the first install step, Trust this preview registry (once)."
caption = "A package page. Installing starts by trusting the preview registry's pinned route once."
source  = "pkg.hirsel.ai/p/hirsel.ai/math@1, captured 2026-11-29"

[[proof]]
value  = "2"
label  = "signed append-only logs"
source = "[core/programs/registry](https://github.com/hirsel-lang/hirsel/tree/main/core/programs/registry)"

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
href  = "https://github.com/hirsel-lang/hirsel/tree/main/core/programs/registry"

[[links]]
label = "Registry spec"
href  = "/docs/spec/registry/"
+++
