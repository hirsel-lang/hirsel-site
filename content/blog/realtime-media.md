+++
title     = "Real-time media and WebRTC, transport to SFU"
lede      = "Fourteen Hirsel packages carry media from UDP up to a selective forwarding unit, and none of the transport packages is granted Foreign."
published = 2026-11-29
kind      = "library"
tags      = ["webrtc", "quic", "media"]
gallery   = "realtime"

[hero]
diagram = "realtime-stack"
caption = "The stack from UDP up to the SFU. Every layer is a Hirsel package, and no package in it is granted Foreign."

[[proof]]
value  = "14"
label  = "packages"
source = "[realtime README](https://github.com/hirsel-lang/realtime#readme)"

[[proof]]
value  = "0"
label  = "Foreign grants"
source = "realtime package manifests at main, 2026-11-29"

[[next]]
label = "realtime on GitHub"
href  = "https://github.com/hirsel-lang/realtime"

[[next]]
label = "WebRTC spec"
href  = "/docs/spec/webrtc/"

[[next]]
label = "QUIC spec"
href  = "/docs/spec/quic/"
+++
## The stack

[`hirsel-lang/realtime`](https://github.com/hirsel-lang/realtime) implements Hirsel's real-time transport stack from raw UDP packets up to a WebRTC selective forwarding unit.[^table]

| Layer | Packages | Role |
| --- | --- | --- |
| Framing & containers | `media_bits`, `media_container` | Codec bitstream parsing; MP4, WebM, and Ogg muxing |
| RTP & security | `rtp`, `srtp`, `sframe`, `dtls` | RTP/RTCP, SRTP, SFrame, and DTLS 1.2 with the DTLS-SRTP exporter |
| Connectivity | `stun_ice`, `turn` | ICE-Lite and TURN relay client and server |
| QUIC family | `quic`, `webtransport`, `moq` | QUIC v1 over TLS 1.3, WebTransport over HTTP/3, and Media over QUIC |
| Timing | `rtp_jitter` | Jitter buffers and sender-report clock sync |
| Server | `webrtc_sfu`, `media_record` | Selective forwarding unit and room-to-file recording |

[^table]: Package list from the [realtime README](https://github.com/hirsel-lang/realtime#readme).

## The SFU

Every library binds `std`. The SFU also binds `store`, `runner`, and `lease_directory` from the installed toolchain, running as an ordinary Runner Place alongside a WebTransport browser echo in the same workspace.

## No `Foreign` in the transport

None of the fourteen package manifests grants `Foreign`.[^foreign] Pure Hirsel code processes every byte from the UDP socket to the forwarded packet under the same capability and memory budgets as the rest of your program.

[^foreign]: Checked across every package manifest in the repository on 2026-11-29. See [Foreign code](/docs/foreign/) and the [Foreign spec](/docs/spec/foreign/).

::: ffi
Video and audio codecs are a separate layer. The AV1, Opus, and H.264 bindings in [`hirsel-lang/codecs`](/gallery/#codecs) wrap native C/Rust encoders behind explicit `Foreign` grants, and any package using them declares `Foreign` in its dependency row.
:::

## Tested over a simulated network

Each protocol endpoint is a sans-IO state machine driven by its own task over [`std.sim.udp`](/docs/testing-and-simulation/#deterministic-simulation-hirsel-test---all---sim-stdsim). A seed fixes packet ordering and drops, so a failing run replays step for step. The DTLS invariant tests (laws) add an on-path attacker: for every honest datagram, the receiving task also injects field-mutated copies of both the current packet and an earlier one.[^sim]

[^sim]: From `dtls/vopr_laws.hirsel` and `rtp/net_laws.hirsel` in the repository. QUIC's path, amplification and recovery laws use the same simulated network.

```sh
hirsel fetch rtp --locked
hirsel test rtp --all --frozen --exact hirsel.ai/rtp@1/laws/bounded_views
```
