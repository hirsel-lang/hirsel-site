+++
title     = "HTTP/2 with every byte reserved up front"
lede      = "hirsel.ai/h2 is a sans-IO HTTP/2 engine that reserves its memory when a connection is created, so nothing a peer sends afterwards can make it allocate."
published = 2026-11-29
kind      = "library"
tags      = ["http/2", "protocols", "bounded memory"]
gallery   = "h2"

[hero]
diagram = "h2-engine"
caption = "Bytes go in and events and outgoing bytes come out. The engine holds no authority; the three conn tasks around it do the I/O."

[[proof]]
value  = "147/147"
label  = "h2spec strict, over TLS and cleartext"
source = "[h2 README](https://github.com/hirsel-lang/h2#readme)"

[[proof]]
value  = "RFC 9113"
label  = "HTTP/2"
source = "[h2 README](https://github.com/hirsel-lang/h2#readme)"

[[proof]]
value  = "RFC 7541"
label  = "HPACK"
source = "[h2 README](https://github.com/hirsel-lang/h2#readme)"

[[proof]]
value  = "0"
label  = "peer-driven allocations after engine.new"
source = "[h2 README](https://github.com/hirsel-lang/h2#readme)"

[[next]]
label = "h2 on GitHub"
href  = "https://github.com/hirsel-lang/h2"

[[next]]
label = "HTTP spec"
href  = "/docs/spec/http/"
+++
## A sans-IO engine

[`hirsel.ai/h2`](https://github.com/hirsel-lang/h2) implements HTTP/2 (RFC 9113) and HPACK (RFC 7541) for Hirsel `std@1`. Its core, `engine`, is the connection state machine for either role. It handles the preface, header-block reassembly, stream states, flow control in both directions, settings, PING, GOAWAY and message validation, and it never touches a socket.

The engine has one function per input: `receive`, `open`, `send_headers`, `send_data`, `consumed`, `reset`, `ping`, `goaway`, `drained` and `tick`. Each one appends wire bytes to an `out` buffer that the caller owns. `receive` returns one `Event`, and DATA comes back as a range of the caller's input, never copied.

## Bounded by construction

`engine.new(role, limits)` reserves every byte the session will ever hold, so nothing a peer sends afterwards can trigger an allocation.[^limits] Floods end in `ENHANCE_YOUR_CALM` once counters cross the ceilings set in `Limits`.

[^limits]: The [h2 README](https://github.com/hirsel-lang/h2#readme). HPACK enforces its own bomb bound: the dynamic table stays bounded, and the invariant tests (laws) check HPACK refusals.

The `conn` drivers keep the same discipline. Each HTTP/2 session runs three tasks: a reader, a coordinator owning the engine, timers, and streams, and a writer. Both the inbox and every stream channel have fixed capacities. When the inbox fills, the reader pauses and TCP backpressure slows the peer; when queued outbound bytes hit their ceiling against a peer that stops reading, the session closes with `GOAWAY(ENHANCE_YOUR_CALM)` still inside its memory cap.

You set those limits explicitly. `Options.task_bytes` funds the coordinator task, and any request whose handler cannot be funded receives `REFUSED_STREAM`. Because the defaults fund fewer than 30 one-MiB handlers while advertising 100 concurrent streams, servers with small handlers should lower `handler_bytes`.[^budgets]

[^budgets]: The README's "Budgets" section. Its interop example uses 4 MiB per connection and 64 KiB per handler.

## The capability row

In the `v0.5.2-pre` manifest format (`hirsel.hcfg`; `hirsel.hdata` on `main`), the library binds with this row:

```hcfg
("h2", Published(package: "hirsel.ai/h2", major: 4, root: "sha256:…", locator: …,
    authority: [Net, Clock, Tasks, Secret])),
```

That ceiling is wider than most modules inside `h2`. The protocol state machine (`h2`, `frame`, `hpack`, and `engine`) touches zero host capabilities. The `conn` drivers require `Net`, `Clock`, and `Tasks`, and only `conn.serve` touches `Secret` for TLS identity keys.[^row] Even if you never serve TLS, you still write the full ceiling because a manifest row covers every capability kind the library's code can reach.

[^row]: `tools/check-packed` packs the library, binds it from `examples/consumer`, and checks the authority card from `hirsel audit --json`: each state-model export must reach nothing, and each `conn` export exactly the kinds above.

## Tested twice

The invariant tests (package laws) run without a real socket:

- RFC 7541 Appendix C, transcribed verbatim.
- A twin of h2spec's 147 cases at `af83a65f` driven straight into `engine`, plus fragmentation invariance across that corpus.
- A [`std.model`](/docs/testing-and-simulation/#built-in-model-checking-stdmodel) reference of the RFC 9113 §5.1 stream state machine, paired with shadow accounting of flow control in both directions.
- `conn` over [`std.sim`](/docs/testing-and-simulation/#deterministic-simulation-hirsel-test---sim-stdsim) sockets: a missed SETTINGS ACK closes at exactly 10 s, and a peer that stops reading while a handler writes 8 MiB is calmed inside the session's byte cap.

After the simulated suite passes, `tools/interop` drives real external tools over live sockets: strict h2spec at `af83a65f` (all 147 cases) on `serve` over TLS and cleartext, h2load at 2,000 requests across 10 connections of 10 streams each on both transports, and the `h2` client speaking to `nghttpd` over cleartext and TLS.[^interop]

[^interop]: The README's "Laws" section. CI runs `tools/interop` after the package laws.

## Left out on purpose

`hirsel.ai/h2` omits h2c upgrade, server push, the RFC 7540 priority tree, extended CONNECT, outbound padding, and tight coupling to `std.http`'s router or `std.http_client`.
