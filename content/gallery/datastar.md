+++
title   = "Datastar over SSE"
group   = "platform"
order   = 20
status  = "library"
kicker  = "library · hirsel.ai/datastar · Server-Sent Events"
summary = "Turns any Place query into Datastar events over SSE. A complete batch goes out as one `datastar-patch-elements` event and later changes as keyed patches on stable row ids. When a credential expires, a withdrawal empties the region. There is no raw-HTML entry point: `script`, `style` and `template` are refused."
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
caption = "From the README. Runner's managed HTTP renderer ships in Hirsel v0.4.2-pre."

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
label  = "dependencies: std, store, runner"
source = "[datastar README](https://github.com/hirsel-lang/datastar#readme)"

[[links]]
label = "Source"
href  = "https://github.com/hirsel-lang/datastar"

[[links]]
label = "Datastar"
href  = "https://data-star.dev"
+++
