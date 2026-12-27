+++
title     = "Why Hirsel fits AI-written and untrusted code"
lede      = "Local complete signatures, CI authority-gain gates, in-process byte and step bounds, and built-in MCP servers all fall out of one mechanism: explicit capabilities."
published = 2026-12-09
updated   = 2026-12-10
kind      = "platform"
tags      = ["agents", "capabilities", "sandboxing", "mcp"]

[[proof]]
value  = "exit 2"
label  = "when hirsel audit --since finds new authority"
source = "[CLI spec](/docs/spec/cli-tools/#auditing-dependencies)"

[[proof]]
value  = "0"
label  = "containers or Wasm for in-process Hirsel sandboxes"
source = "[Brownout](/blog/brownout/)"

[[proof]]
value  = "1"
label  = "command turns any Place into a scoped MCP server"
source = "[hirsel mcp](/docs/spec/cli/#driving-a-place-from-an-agent)"

[[proof]]
value  = "LANG-8"
label  = "every body checked from its own signatures alone"
source = "[Language spec](/docs/spec/language/#lang-8-signatures)"

[[next]]
label = "Brownout: bots on a step budget"
href  = "/blog/brownout/"

[[next]]
label = "Testing and simulation"
href  = "/docs/testing-and-simulation/"

[[next]]
label = "Foreign code and containment"
href  = "/docs/foreign/"
+++
## Two bills every agent stack pays today

Teams integrating coding agents or running user-submitted logic usually hit two separate walls.

First, reviewing model-written code is noisy because most languages allow ambient authority. A one-line helper buried three modules deep can open an outbound socket, read `ENV`, spawn a subprocess, or import a transitive package that does. Code review has to audit entire call graphs by eye.

Second, executing untrusted or model-generated code safely usually forces an external boundary (Docker containers, microVMs, or Wasm isolates). That adds cold-start latency, serialization glue, and a second runtime to operate.

Hirsel solves both problems with the same design decision: nothing in the language has ambient authority, every function carries its full contract in its signature, and memory and CPU budgets are built into the runtime.

## Local signatures and offline machine-readable docs

Rule `LANG-8` fixes how Hirsel's checker works: checking a function body reads that body and the signatures and type summaries it names, and nothing else. There are no hidden trait instances, no implicit conversions, no ambient imports, and no global type inference.

For a coding agent reading a codebase under a tight context window, that changes what it has to load. One signature shows every parameter's ownership mode (`mut`, `take`, or borrowed view), every capability the function can reach, whether it `waits`, whether it promises `noalloc`, and its exact `Result` error type.

The compiler exposes the same facts in machine-readable form:

```sh
hirsel check --json
hirsel inspect --std --interface
hirsel explain OWN-7
```

From `v0.5.0-pre` (including `v0.5.2-pre`), the toolchain ships a signed offline documentation bundle. Run `hirsel docs search ownership` for matching guides, rule IDs, and symbols, or `hirsel docs show guide/primer` for the language rules matching that installation. In v2 JSON output, read diagnostics from the top-level `diagnostics` array.

From `v0.5.1-pre` (including `v0.5.2-pre`), `hirsel search jwt` searches built-in libraries, locked dependencies, and the registry together, and `hirsel info std.jwt` prints a module card before you add a dependency. Earlier toolchains can read the [live package catalog](https://pkg.hirsel.ai/llms.txt) or connect an MCP client to the [registry server](https://pkg.hirsel.ai/mcp).

## Gate agent PRs with `hirsel audit --since`

Code review catches logic bugs; the compiler should catch authority creep.

Every external dependency in the package manifest (`hirsel.hcfg` on `v0.5.2-pre`, `hirsel.hdata` on `main`) declares an `authority` ceiling (`authority: []` for a pure parser or math package, or `[Net, Clock, Secret]` for a client library). `hirsel check` and `hirsel audit` compute the CoreIR call-graph reach of every dependency and refuse the build if code exceeds its declared ceiling.

For your own workspace, run `hirsel audit --since` in CI against the PR's base revision:

```sh
hirsel audit --since origin/main --json
```

Without touching the checkout, Hirsel compares every exported definition in the workspace against `origin/main`. If an agent's patch causes a previously pure handler or library export to reach `Net`, `Dir`, `Env`, `Exec`, `Secret`, or `Foreign`, `hirsel audit --since` prints the exact witness call path and exits `2`.

@plate(audit-witness)

There is one deliberate limitation to keep in mind: `hirsel audit --since` tracks coarse capability *kinds*. Widening a `Dir` path or adding a host rule under a `Net` capability that an export already reached is reviewed in the launch grant or deploy plan, not in the kind diff.

## Confine untrusted code in-process, without containers or Wasm

When your service needs to run user scripts, plugins, or model-generated code directly, Hirsel's `bound bytes`, `bound steps`, and `isolate` primitives enforce limits natively in the same process.

We put this on the public internet in [Brownout](/blog/brownout/), a 60 Hz multiplayer robot arena where every bot's brain runs inside the single Hirsel server process (`0 containers · 0 Wasm · 1 Hirsel box`):

```hirsel
let r = bound bytes cap {
    bound steps steps {
        isolate(fn() -> (botapi.abi.Cmd, wedge.brain.Memory) {
            wedge.brain.tick(p, s, m)
        })
    }
}
```

Because `wedge.brain.tick` takes no capability parameter, it cannot touch sockets, files, clocks, or other bots' memory. If hostile code loops forever, allocates 8 GiB, or divides by zero, `isolate` returns `OutOfTime`, `Capacity`, or the division failure as an ordinary value while the server keeps ticking.

On `main`, the runtime extends that model to untrusted Hirsel *source code* compiled on the fly (`core/core/compiler.hirsel`, `std.guest`):

- `compiler.evaluate(closure, guest, abi, input, step_limit, byte_limit)` checks guest source against a host-pinned package closure inside a compiler worker, enforces a closed call graph, and runs the entry under the caller's step and byte caps. It takes and returns encoded bytes as `Result[Bytes, EvaluateError]` (use `std.guest.evaluate` for a typed result), with no stored native module and deterministic step counts across hosts.
- `compiler.compile_module(closure, guest, abi)` compiles verified guest source into a `compiler.ExportRef[F]` handle; pass it through `compiler.admit_module` and `code.load` to obtain a cached native `Code[F]` handle when the host wants repeated native-speed calls.

::: ffi
In-process bounds enforce capability confinement, logical memory caps, and step limits for single-owner workloads and plugins. They do not protect against hardware timing side channels across mutually distrusting tenants: two customers' code, or untrusted code that must never share an address space with host `Secret` keys, still belongs in separate OS processes.
:::

On `main`, a Hub can publish a Place from a source tree with `places.publish` and upgrade a child with `places.upgrade` inside the operator's capability ceiling for that class. See the [Launch specification](/docs/spec/launch/).

## Every Place is already an auth-scoped MCP server

When an agent acts as a *client* of a backend rather than its author, teams normally hand-write a separate MCP wrapper, duplicate request schemas, and bolt on ad-hoc auth checks.

With `hirsel mcp`, any running Place is already an MCP server over stdio:

```sh
hirsel mcp --url wss://app.example.com --credential-env AGENT_TOKEN \
    --allow app/notes/save
```

`hirsel mcp` reads the Place's published SDK manifest and derives the MCP surface directly from its registered entries:

- `compute` entries become MCP tools automatically; `transact` and `granted` entries become tools **only** when explicitly named with `--allow`. Every argument is validated against the entry's codec schema before anything hits the network.
- `query` entries become MCP resources (`hirsel://place/ENTRY`, or `hirsel://place/ENTRY{?args}` for parameterized queries). Subscribing keeps the Place query open and pushes `notifications/resources/updated` on every committed diff.
- The session holds only the single credential in `AGENT_TOKEN`, and the Place's own `Caller` authorization decides which rows the agent can read and which writes succeed.
- Tool results return the exact Fate JSON. Drive never auto-retries a call; if a network cut leaves a mutation `InDoubt` or `LocallyUnknown`, the result carries an explicit `guidance` field instructing the agent to read the Place before deciding whether to call again.

One compiler contract (explicit capabilities, typed codecs, and bounded execution) covers all four surfaces. Coding agents read a smaller, unambiguous language, CI gates authority creep mechanically, servers sandbox guest code without containers, and operators expose live durable state to agents with one command.
