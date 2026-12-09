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
## What it is today

`pkg.hirsel.ai` is an unwitnessed preview: one operator signs its log, no witness countersigns it, and the whole registry can be wiped.[^banner] Using it takes one deliberate step. You trust its pinned route once in `~/.config/hirsel/config.hcfg`, and each package page shows the exact lines to add. Then `hirsel add <scope>/<pkg>@1` binds a package and `hirsel audit` shows what it reaches.

[^banner]: The banner on pkg.hirsel.ai, read on 2026-11-29: "single-operator signed-log wipeable preview (quorum 0), unwitnessed". The setup steps are from the [hirsel-lang/hirsel README](https://github.com/hirsel-lang/hirsel#readme).

The rest of this post is about what the registry already does with every release it accepts.

## What admission checks

The registry is the Hirsel program in [`hirsel-lang/registry`](https://github.com/hirsel-lang/registry) (`core/programs/registry_policy` in the Hirsel repository holds the shared policy kernel). When a release arrives, admission checks its content roots, compiles its public interfaces, and lists exactly which capabilities each release reaches.[^admission] That list goes on the package page, and a consumer's dependency row has to name the same kinds.

[^admission]: [hirsel-lang/registry](https://github.com/hirsel-lang/registry) and [`core/programs/registry_policy`](https://github.com/hirsel-lang/hirsel/tree/main/core/programs/registry_policy) in the Hirsel repository.

![The Authority section of the hirsel.ai/math@1 package page: the word Pure, the explanation that the package reaches nothing outside its own code, and the note that its dependency row needs authority: [].](img/package-registry/math-authority.webp "A package page states the authority a release needs. hirsel.ai/math reaches nothing, so it binds with authority: []. | pkg.hirsel.ai/p/hirsel.ai/math@1, captured 2026-11-29")

A package that reaches nothing, like `hirsel.ai/math`, binds with `authority: []`. A package that talks to the network has to say so. The Redis client's example binding reads:

```hcfg
("redis", Published(package: "hirsel.ai/redis", major: 1, root: "@REDIS_ROOT@",
    locator: Archive("redis.hpkg"), authority: [Net, Clock, Secret])),
```

`hirsel audit --json` prints the package's authority card: what each export reaches, and a verdict that has to equal the binding row.[^audit]

[^audit]: The h2 package's `tools/check-packed` checks exactly this: every state-model export must reach nothing, and the verdict must equal the binding row. See the [h2 README](https://github.com/hirsel-lang/h2#readme).

## Two signed logs

The registry keeps two signed, append-only logs:

- The **release log** records every admitted release.
- The **status log** records what happens to a release later: retirements, takedowns and OSV advisories.

Neither log rewrites an entry. Retiring a release or attaching an advisory adds a new entry to the status log, and the release itself stays as it was.

## One projection for people, scripts and agents

A Store-backed discovery daemon builds one projection from the logs. From it, the registry serves BM25 search, an MCP endpoint, JSON discovery tools and server-rendered HTML pages.[^discovery] A person browsing, a script calling the JSON tools and an agent using MCP all read the same rows.

[^discovery]: The registry's discovery service, in [hirsel-lang/registry](https://github.com/hirsel-lang/registry). Search uses the transactional BM25 index in [hirsel-lang/search](https://github.com/hirsel-lang/search).

## What "preview" leaves out

With a quorum of 0, the signatures prove who wrote the log. They do not yet prove that every client sees the same log. Witnesses close that gap. Until they join, treat the preview as exactly what its banner says it is.
