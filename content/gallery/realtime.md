+++
title   = "Real-time media & WebRTC"
group   = "network"
order   = 20
status  = "library"
kicker  = "library · hirsel-lang/realtime · transport to SFU"
summary = "Fourteen packages from RTP and DTLS-SRTP through ICE, TURN, QUIC, WebTransport and Media over QUIC, up to a selective forwarding unit that binds Store, Runner and a lease directory. None of the transport packages is granted `Foreign`."
post    = "realtime-media"

[visual]
kind    = "diagram"
name    = "realtime-stack"
caption = "The stack from UDP up to the SFU. Every layer is a Hirsel package with no Foreign grant."

[[proof]]
value  = "14"
label  = "packages"
source = "[realtime README](https://github.com/hirsel-lang/realtime#readme)"

[[proof]]
value  = "0"
label  = "Foreign grants"
source = "realtime hirsel.hcfg files at main, 2026-11-29"

[[proof]]
value  = "DTLS 1.2"
label  = "with the DTLS-SRTP exporter"
source = "[realtime README](https://github.com/hirsel-lang/realtime#readme)"

[[links]]
label = "Source"
href  = "https://github.com/hirsel-lang/realtime"

[[links]]
label = "WebRTC spec"
href  = "/docs/spec/webrtc/"
+++
