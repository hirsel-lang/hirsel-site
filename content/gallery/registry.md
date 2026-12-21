+++
title   = "Package registry"
group   = "live"
order   = 20
status  = "live"
kicker  = "live · pkg.hirsel.ai"
summary = "The public package registry runs in Hirsel from `hirsel-lang/registry`, sharing its policy kernel in `core/programs/registry_policy`. Admission checks content roots, compiles public interfaces, and publishes each release's reached capabilities across two signed append-only logs, backed by one Store discovery index for web, CLI (`hirsel search`/`hirsel info`), and MCP."
post    = "package-registry"

[visual]
kind    = "screenshot"
src     = "img/registry/math-package-page.webp"
alt     = "The public API tab for hirsel.ai/math@1, with 321 exports grouped by module, a symbol search and links to the source and versions."
caption = "Browse the 321 exports in math 1.0.3 by module or search for a symbol."
source  = "pkg.hirsel.ai/p/hirsel.ai/math@1, captured 2026-12-21"

[[proof]]
value  = "2"
label  = "signed append-only logs"
source = "[hirsel-lang/registry](https://github.com/hirsel-lang/registry)"

[[proof]]
value  = "0"
label  = "witness quorum"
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
