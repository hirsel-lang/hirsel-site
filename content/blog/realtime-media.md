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
source = "realtime hirsel.hcfg files at main, 2026-11-29"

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

[`hirsel-lang/realtime`](https://github.com/hirsel-lang/realtime) holds the Hirsel libraries for real-time media transport: RTP, SRTP, SFrame, DTLS, ICE, TURN, QUIC, WebTransport, Media over QUIC, and a WebRTC selective forwarding unit.[^table]

| Layer | Packages |
| --- | --- |
| Media | `media_bits` (codec bitstream parsing), `media_container` (MP4, WebM and Ogg) |
| RTP and security | `rtp`, `srtp`, `sframe`, `dtls` (DTLS 1.2 with the DTLS-SRTP key exporter) |
| Connectivity | `stun_ice`, `turn` |
| QUIC family | `quic` (QUIC v1 with TLS 1.3), `webtransport` (over HTTP/3), `moq` |
| Timing | `rtp_jitter` (jitter buffers and sender-report clock sync) |
| Server | `webrtc_sfu`, `media_record` (recording SFU rooms to media files) |

[^table]: The package table in the [realtime README](https://github.com/hirsel-lang/realtime#readme).

## The SFU

Each package binds `std`. The SFU also binds `store`, `runner` and `lease_directory` from the installed Hirsel toolchain, so it is a Runner application like any other. The workspace holds the SFU service and a WebTransport browser echo next to the libraries.

## No Foreign in the transport

None of the fourteen `hirsel.hcfg` manifests grants `Foreign`.[^foreign] Every byte from the UDP socket to the forwarded packet is handled by Hirsel code, under the same capability and budget rules as the rest of the program.

[^foreign]: Checked with a search of every `hirsel.hcfg` in the repository on 2026-11-29. The [Foreign](/docs/spec/foreign/) chapter of the spec defines the grant.

::: ffi
Codecs are a different matter. The AV1, Opus and H.264 encoders and decoders in [`hirsel-lang/codecs`](/gallery/#codecs) wrap native libraries behind explicit `Foreign` grants, and any package that uses them says so in its dependency row.
:::

## Tested over a simulated network

Each protocol end is a sans-IO state machine, driven by its own task over the virtual network of `std.sim.udp`. A seed fixes the network's ordering and losses, so a failing run replays exactly. The DTLS laws include an adversarial run: for each honest datagram, the receiving task also stands in for an attacker on the path and injects field-mutated copies of it and of an earlier one.[^sim]

[^sim]: From `dtls/vopr_laws.hirsel` and `rtp/net_laws.hirsel` in the repository. QUIC's path, amplification and recovery laws use the same simulated network.

```sh
hirsel fetch rtp --locked
hirsel test rtp --frozen --exact hirsel.ai/rtp@1/laws/bounded_views
```
