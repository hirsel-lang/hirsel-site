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

`engine.new(role, limits)` reserves every byte the connection will ever hold. After that call, no input from the peer can make the engine allocate.[^limits] Floods end in `ENHANCE_YOUR_CALM` after counts taken from `Limits`.

[^limits]: The [h2 README](https://github.com/hirsel-lang/h2#readme). HPACK has its own bomb bound: the dynamic table is bounded, and the laws include HPACK refusals.

The drivers in `conn` keep the same discipline. One connection is three tasks: a reader, a connection task that owns the engine, the timers and every stream, and a writer. The inbox and each stream's channel are bounded. A full inbox stops the reader, and TCP pushes back on the peer. Output waiting for the writer is bounded too, so a peer that never reads cannot grow memory. Its connection ends in `GOAWAY(ENHANCE_YOUR_CALM)`, still inside its budget.

Budgets are explicit. `Options.task_bytes` funds the connection task, and a request whose handler cannot be funded gets `REFUSED_STREAM`. The defaults fund fewer than 30 one-MiB handlers per connection while advertising 100 concurrent streams, so the README tells servers with small handlers to lower `handler_bytes`.[^budgets]

[^budgets]: The README's "Budgets" section. Its interop example uses 4 MiB per connection and 64 KiB per handler.

## The capability row

A consumer binds the package with this row:

```hcfg
("h2", Published(package: "hirsel.ai/h2", major: 1, root: "sha256:…", locator: …,
    authority: [Net, Clock, Tasks, Secret])),
```

The row is wider than most of the package. `h2`, `frame`, `hpack` and `engine` reach nothing. The `conn` drivers reach `Net`, `Clock` and `Tasks`, and only `conn.serve` reaches `Secret`, through the TLS identity keys it is given.[^row] A consumer that never serves TLS still writes the full row, because a binding covers every kind the package reaches.

[^row]: `tools/check-packed` packs the package, binds it from `examples/consumer`, and checks the authority card from `hirsel audit --json`: each state-model export must reach nothing, and each `conn` export exactly the kinds above.

## Tested twice

The package laws run without a socket:

- RFC 7541 Appendix C, transcribed.
- A twin of h2spec's 147 cases at `af83a65f`, run against the engine directly, plus fragmentation invariance over that corpus.
- A `std.model` reference of the RFC 9113 §5.1 stream states, and shadow accounting of flow control in both directions.
- `conn` over `std.sim` sockets: a missed SETTINGS ACK closes the connection at exactly 10 s, and a peer that stops reading while a handler writes 8 MiB is calmed inside the connection's budget.

Then `tools/interop` runs the real tools against a real server. It runs h2spec at `af83a65f` in strict mode, all 147 cases, against `serve` over TLS and over cleartext. It runs h2load with 2,000 requests over 10 connections of 10 streams each, on both transports, and the client against nghttpd over cleartext and TLS.[^interop]

[^interop]: The README's "Laws" section. CI runs `tools/interop` after the package laws.

## Not included, by design

h2c upgrade, server push, the priority tree, extended CONNECT, padding on send, and integration with `std.http`'s router or `std.http_client`.
