+++
title   = "Datastar SDK"
group   = "platform"
order   = 20
status  = "library"
kicker  = "library · hirsel.ai/datastar · Server-Sent Events"
summary = "Hirsel's Datastar SDK, the counterpart of `datastar-go` and `datastar-rust`. It adapts Runner's framework-agnostic SSE render hook to Datastar's `datastar-patch-elements` and `datastar-patch-signals` events, so stock `datastar.js` can show live Place queries. Runner does the query diffing, `Caller` scoping and auth-expiry withdrawal; the SDK is pure Hirsel with no host authority and builds escaped HTML with no raw-HTML entry point."
post    = "datastar-over-sse"

[visual]
kind    = "code"
lang    = "hirsel"
code    = '''
fn render(batch: runner.HttpRenderBatch, previous: Bytes) -> runner.HttpRendered {
    datastar.render("board", 1, batch, previous, draw)
}

// In the managed route for GET /board:
//   renderer: Some(datastar.renderer("board", render, 1048576, runner.DEFAULT_STEPS))
'''
caption = "From the README. Runner's managed HTTP renderer first shipped in Hirsel v0.4.2-pre."

[[proof]]
value  = "1"
label  = "event per complete batch"
source = "[datastar README](https://github.com/hirsel-lang/datastar#readme)"

[[proof]]
value  = "0"
label  = "raw-HTML entry points"
source = "[datastar README](https://github.com/hirsel-lang/datastar#readme)"

[[proof]]
value  = "3"
label  = "direct dependencies in 3.0.6 (std, runner, html)"
source = "[package manifest](https://github.com/hirsel-lang/datastar/blob/030e67407efe7b4aee47eae80ed7fe3377d2a873/hirsel.hcfg)"

[[links]]
label = "Source"
href  = "https://github.com/hirsel-lang/datastar"

[[links]]
label = "Datastar"
href  = "https://data-star.dev"
+++
