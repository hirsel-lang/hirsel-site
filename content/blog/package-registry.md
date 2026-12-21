+++
title     = "pkg.hirsel.ai: a registry that lists what each release can reach"
lede      = "Admission compiles every release's public interface and records the capabilities it reaches, so you can read a package's authority before you add it."
published = 2026-11-29
kind      = "live service"
tags      = ["registry", "capabilities", "supply chain"]
gallery   = "registry"

[hero]
diagram = "registry-pipeline"
caption = "A release is admitted, recorded in the signed release log, and served by one discovery projection. Retirements, takedowns and advisories go to the status log."

[[proof]]
value  = "2"
label  = "signed append-only logs"
source = "[hirsel-lang/registry](https://github.com/hirsel-lang/registry)"

[[proof]]
value  = "0"
label  = "witness quorum (preview)"
source = "pkg.hirsel.ai banner, 2026-11-29"

[[proof]]
value  = "pure"
label  = "audit of hirsel.ai/math@1"
source = "[pkg.hirsel.ai/p/hirsel.ai/math@1](https://pkg.hirsel.ai/p/hirsel.ai/math@1), 2026-11-29"

[[next]]
label = "Registry spec"
href  = "/docs/spec/registry/"

[[next]]
label = "Packages spec"
href  = "/docs/spec/packages/"
+++
## Preview status today

`pkg.hirsel.ai` runs as an unwitnessed preview: one operator signs its log, no independent witness countersigns it, and the index can be wiped.[^banner] At launch on 2026-11-29, using it required pinning its route in `~/.config/hirsel/config.hcfg`; `v0.5.2-pre` and `main` ship that Global `Preview` route built in, so `hirsel search <query>`, `hirsel info <pkg>`, `hirsel add <scope>/<pkg>@1`, and `hirsel audit` work out of the box.

[^banner]: Banner on pkg.hirsel.ai, read 2026-11-29: "single-operator signed-log wipeable preview (quorum 0), unwitnessed". Setup steps come from the [hirsel-lang/hirsel README](https://github.com/hirsel-lang/hirsel#readme).

## What admission checks

The service runs the Hirsel program in [`hirsel-lang/registry`](https://github.com/hirsel-lang/registry), sharing its policy kernel with `core/programs/registry_policy` in the main compiler repository. When a publisher uploads a version, admission verifies its content roots, compiles its public interfaces, and computes the exact capability kinds the code can reach.[^admission] That authority card appears on the package page, and your dependency row must declare a matching ceiling.

[^admission]: [hirsel-lang/registry](https://github.com/hirsel-lang/registry) and [`core/programs/registry_policy`](https://github.com/hirsel-lang/hirsel/tree/main/core/programs/registry_policy).

![The Authority section of the hirsel.ai/math@1 package page: the word Pure, the explanation that the package reaches nothing outside its own code, and the note that its dependency row needs authority: [].](img/package-registry/math-authority.webp "A package page states the authority a release needs. hirsel.ai/math reaches nothing, so it binds with authority: []. | pkg.hirsel.ai/p/hirsel.ai/math@1, captured 2026-11-29")

A pure library such as `hirsel.ai/math` binds with `authority: []`. A library that talks to the network declares that fact up front; in the `v0.5.2-pre` manifest format (`hirsel.hcfg`; `hirsel.hdata` on `main`), the Redis client's binding reads:

```hcfg
("redis", Published(package: "hirsel.ai/redis", major: 1, root: "@REDIS_ROOT@",
    locator: Archive("redis.hpkg"), authority: [Net, Clock, Secret])),
```

`hirsel audit --json` prints the authority card for every locked dependency, showing what each export reaches alongside a verdict that must stay within your binding row.[^audit]

[^audit]: The `h2` package's `tools/check-packed` checks this directly: every state-model export must reach nothing, and the verdict must equal the binding row. See the [h2 README](https://github.com/hirsel-lang/h2#readme).

## Two signed logs

`pkg.hirsel.ai` splits package history across two append-only signed logs. The release log records every admitted version, and the status log records retirements, takedowns, and OSV advisories that arrive later. Neither log rewrites history: retiring a version or attaching an advisory appends a new status entry while the original release entry stays untouched.

## One projection for people, scripts, and agents

A Store-backed discovery daemon projects both logs into one index that serves BM25 search, an MCP endpoint, JSON discovery tools, and server-rendered HTML pages.[^discovery] Whether you browse in a tab, query from a script, or connect an agent over MCP, you read the same rows.

[^discovery]: The discovery service lives in [hirsel-lang/registry](https://github.com/hirsel-lang/registry) and uses the transactional BM25 index in [hirsel-lang/search](https://github.com/hirsel-lang/search).

## What quorum 0 leaves out

At quorum 0, signatures prove who wrote the log, not that every client sees the same log. Independent witnesses close that split-view gap; until they join, treat the preview as wipeable and unwitnessed.
