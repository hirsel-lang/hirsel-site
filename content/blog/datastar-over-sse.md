+++
title     = "A Datastar SDK for Hirsel: live Place queries over SSE"
lede      = "hirsel.ai/datastar is Hirsel's Datastar SDK, the counterpart of datastar-go and datastar-rust. Runner's generic SSE render hook does the reactive work; the SDK only turns each query batch into Datastar events for stock datastar.js."
published = 2026-11-30
kind      = "library"
tags      = ["datastar", "sse", "runner"]
gallery   = "datastar"

[hero]
diagram = "datastar-sse"
caption = "Store commits produce Caller-scoped query batches. Runner fences each render call inside byte, step and isolation bounds, and streams the resulting Datastar events over SSE."

[[proof]]
value  = "1"
label  = "event per complete batch"
source = "[datastar README](https://github.com/hirsel-lang/datastar#readme)"

[[proof]]
value  = "0"
label  = "raw-HTML entry points"
source = "[datastar.hirsel](https://github.com/hirsel-lang/datastar/blob/main/datastar.hirsel)"

[[proof]]
value  = "0"
label  = "host capabilities reached"
source = "[check-audit.py](https://github.com/hirsel-lang/datastar/blob/main/tools/check-audit.py)"

[[proof]]
value  = "3"
label  = "dependencies: std, store, runner"
source = "[datastar README](https://github.com/hirsel-lang/datastar#readme)"

[[next]]
label = "datastar on GitHub"
href  = "https://github.com/hirsel-lang/datastar"

[[next]]
label = "Datastar"
href  = "https://data-star.dev"

[[next]]
label = "HTTP spec"
href  = "/docs/spec/http/"

[[next]]
label = "Budgets spec"
href  = "/docs/spec/budgets/"
+++
## What it is, and what it is not

[`hirsel.ai/datastar`](https://github.com/hirsel-lang/datastar) is Hirsel's [Datastar](https://data-star.dev) SDK. It plays the role `datastar-go` and `datastar-rust` play in those languages: server code that writes Datastar's SSE events for the stock `datastar.js` client. It is not a framework, and the browser runs nothing Hirsel-specific.

The work splits across two layers:

- **Runner knows nothing about Datastar.** A managed HTTP route can carry a `runner.HttpRenderer`: a function from `HttpRenderBatch` to SSE bytes. That hook could just as well emit HTMX, Turbo Streams or plain JSON events. Runner supplies everything reactive behind it: Place query diffing, `Caller` scoping, withdrawal when a credential expires, `bound bytes`, `bound steps` and `isolate` around each render call, and durable `Idempotency-Key` command streams that run a retried command once.
- **`hirsel.ai/datastar` is a thin adapter.** It is pure Hirsel (`authority: []`, depending only on `std`, `store` and `runner`). It maps `HttpRenderBatch` to `datastar-patch-elements` and `datastar-patch-signals` events, keeps the sorted key list a delta needs, and builds escaped HTML with no raw-HTML entry point.[^pkg]

We built it to show that Runner does not tie an app to Hirsel's TypeScript WebSocket client kernel. An off-the-shelf hypermedia client can read Place queries over plain HTTP and SSE.

[^pkg]: Runner's managed HTTP render hook first shipped in Hirsel `v0.4.2-pre`. See `core/programs/runner/runner-http-render.hirsel` and the [datastar README](https://github.com/hirsel-lang/datastar#readme).

## How a batch becomes SSE

A managed subscription route installs a `runner.HttpRenderer` built by `datastar.renderer(id, render_batch, allowance, steps)`. For every query update, Runner calls `render(batch: runner.HttpRenderBatch, previous: Bytes) -> runner.HttpRendered`.[^batch]

[^batch]: `HttpRenderBatch` holds `{ version: u64, complete: bool, value: Option[View[Bytes]], rows: View[Bytes], events: Option[View[Bytes]] }`. `runner.ctx.rows(batch, visit)` yields each `HttpRenderRow { slot, table, key, value: Option[View[Bytes]] }`.

- **Complete batches (initial load and every repair).** When `batch.complete` is `true`, Runner clears `previous` and `datastar.render` emits **one** `event: datastar-patch-elements` frame containing `<div id="{region}">`, `{region}-value`, and one `{region}-{slot}` container per declared slot with rows in `(slot, key)` order. Datastar morphs by `id`, so absent rows leave the DOM without replay history.
- **Delta batches (later commits).** When `batch.complete` is `false`, `datastar.render` folds changed rows into `previous` and emits one keyed patch per changed row.

Two choices keep deltas small and per-connection memory flat:

1. **Elided query values.** `HttpRenderBatch.value` is an `Option[View[Bytes]]`. When a commit changes rows without changing the query's scalar return value, Runner passes `None` and `datastar.render` skips `{region}-value`.
2. **Key-only connection image.** Between deltas, `image: Bytes` stores only `(slot: u16 LE, key_len: u32 LE, key)` in sorted `(slot, key)` order.

Each row gets a stable ID from `datastar.row_id`: `{region}-{slot}-{lowercase hex of key}`. The ID is fixed for the row's lifetime, so focus, selection and in-progress input survive patches to sibling rows. Each `HttpRenderRow` in a delta maps to one patch:

| Row change | Action in `image` | Datastar SSE frame |
| --- | --- | --- |
| `value: None` | Remove key if present | `mode remove`, `selector #{row_id}` |
| `value: Some` (key present) | Keep key | Default morph on `<div id="{row_id}">` |
| `value: Some` (new, has predecessor) | Insert in key order | `mode after`, `selector #{prev_row_id}` |
| `value: Some` (new, first in slot) | Insert at slot head | `mode prepend`, `selector #{region}-{slot}` |

This differs from idiomatic Datastar, where the server often re-renders a whole region and lets the browser morph it, which leaves layout, grouping and sorting free. Runner's `HttpRenderBatch` carries only changed rows and the server caches no row payloads, so delta mode gives up that freedom: rows sit in flat, key-ordered containers (`{region}-{slot}-{hex_key}`) and patch one at a time. Whole-region morphing remains available through the query's `Value` part or an ordinary HTTP route.

If a delta changes nothing drawn, `datastar.render` emits an SSE comment `:\n\n` (Runner refuses empty events). On the wire, a delta that appends one row, prepends another, and updates a third looks like this:

```text
event: datastar-patch-elements
data: mode after
data: selector #t-0-64
data: elements <div id="t-0-65" title="E"><span>E</span></div>

event: datastar-patch-elements
data: mode prepend
data: selector #t-0
data: elements <div id="t-0-61" title="A"><span>A</span></div>

event: datastar-patch-elements
data: elements <div id="t-0-64" title="D2"><span>D2</span></div>
```

## Safe HTML by construction

`datastar.Html` is an opaque builder with four operations: `open`, `attr`, `text`, and `close`. There is no raw-HTML entry point.

- **Checked names.** `open` and `attr` check every name byte-by-byte: an ASCII letter first, then only `[A-Za-z0-9_.:-]`.
- **Refused raw-text elements.** Instead of regex-sanitizing HTML strings, `open` structurally refuses `script`, `style`, `template`, `plaintext`, `xmp`, `iframe`, `noscript`, `noembed`, and `noframes` (case-insensitively), faulting the render cleanly inside Runner's isolate.
- **Protected root IDs.** `attr` refuses `id` on a `Value` or `Row` root element, so callers cannot collide with key-derived row IDs.
- **Line-safe escaping.** `datastar.escape` escapes `&`, `<`, `>`, `"`, `'`, replaces NUL with U+FFFD, and encodes CR and LF as `&#13;` and `&#10;`, so untrusted text cannot break out of an SSE `data:` line. Any tag left open by `draw` closes automatically when the part ends.

Commands follow the same rule for signals. `datastar.reply(status, signals)` sends one `datastar-patch-signals` SSE response whose strings escape control bytes, quotes, backslashes, `<`, `>` and `&` as `\u00XX`. Signals travel only in the HTTP reply to the command that ran. A write from another user leaves your local `_`-prefixed draft intact.[^signals]

[^signals]: In `examples/dispatch`, the selected ticket (`$_sel`) and draft note (`$_note`) stay in client signals; only `post_note`'s own `datastar.reply` clears `$_note` after commit.

## Auth revocation equals DOM withdrawal

Runner, not the SDK, enforces this. Before it passes a batch to any renderer, and again before the writer flushes bytes, it checks the binding's expiry (`expires_at_ms`), its watched revocation guard (probed on every release and at least every 100 ms while idle), and the session release fence.[^runner-spec]

[^runner-spec]: See "Managed HTTP subscription rendering" and binding watch rules in `core/programs/runner/RUNNER-SPEC.md`.

`datastar.renderer` pre-builds a fixed, data-free withdrawal event via `datastar.withdrawal("board")` and stores it in `HttpRenderer.withdraw`:

```text
event: datastar-patch-elements
data: elements <div id="board" data-withdrawn=""></div>
```

When a credential expires or is revoked, Runner drops the connection's image, delivers `withdraw` under the terminal deadline, and closes the stream. Datastar morphs the empty region onto the page, which clears the private HTML; CSS matching `#board[data-withdrawn]::before` shows the signed-out state.

Query scoping keeps rows out before that. In the dispatch board example, a technician's `board` query covers only their own key range of `assigned`, so another technician's tickets never enter their batches, DOM, or raw stream bytes.

## Bounded rendering inside Runner

Stream admission reserves `allowance` for the life of the connection. Runner charges it for the retained `image` capacity, every staged batch in the queue (including the one being rendered), and the rendered event's capacity until the writer confirms it sent. Whatever remains (`available`) bounds each render call directly:

```hirsel
// From core/programs/runner/runner-http-render.hirsel
fn http_render_batch(
    selected: View[HttpRenderer],
    mut image: Bytes,
    at: u64,
    complete: bool,
    take payload: Arc[Bytes],
    staged: u64,
) -> Result[HttpEventBody, std.json.TypedWriteError] {
    if complete {
        image = list.new()
    }
    let charged = int.saturating_add(wire_round(list.capacity(image)), staged)
    if charged > selected.allowance {
        return Error(LengthOverflow)
    }
    let available = selected.allowance - charged
    let head = http_group_head(payload, complete) ?=> |_| Binary(Invalid(0u64))
    let mut cursor = head.rows_at
    let row_count: u64 = int.widen(std.codec.take_u32(payload, mut cursor) ?=> Binary)
    for _ in 0 .. row_count {
        let _ = http_envelope_row(payload, mut cursor) ?=> |_| Binary(Invalid(0u64))
    }
    let value: Option[View[Bytes]] = match head.value {
        Some(span) => Some(list.slice(payload, span.start, span.end)),
        None => None,
    }
    let events: Option[View[Bytes]] = if complete {
        None
    } else {
        Some(list.slice(payload, cursor, list.len(payload)))
    }
    let batch = HttpRenderBatch(
        version: at,
        complete,
        value,
        rows: list.slice(payload, head.rows_at, cursor),
        events,
    )
    let ran = bound bytes available {
        isolate(
            scoped fn() -> Result[HttpRendered, core.OutOfTime] {
                bound steps selected.steps {
                    (selected.render)(batch, image)
                }
            },
        )
    }
    let Ok(
        Ok(Ok(Ok(HttpRendered(image: take next_image, event: take event_bytes)))),
    ) = take ran else {
        return Error(LengthOverflow)
    }
    let length = list.len(event_bytes)
    let retained = wire_round(list.capacity(event_bytes))
    if length == 0u64 || wire_round(list.capacity(next_image)) > available {
        return Error(LengthOverflow)
    }
    image = take next_image
    let body: std.http.BodyWriter = fn(
        mut _out: Bytes,
        flush: scoped fn(Bytes) -> bool waits,
    ) -> bool waits {
        flush(event_bytes)
    }
    Ok(HttpEventBody(length, retained, body: take body))
}
```

Both the previous and replacement images, the event buffer, and temporary allocations inside `draw` must fit in `available`, while `steps` caps CPU work. If a bad row, runaway loop, refused tag, or oversized payload faults inside `isolate`:

- **Before headers (initial image):** Runner answers `503 {"refused":"reset"}` without sending `text/event-stream` headers or partial HTML.
- **After headers (later delta):** Runner invalidates the image, sends `withdraw`, and closes the stream without affecting the Place. A browser with `retry: 'always'` reconnects and repairs from a fresh complete batch.

## Code walkthrough

Server-side rendering takes three pieces: a `draw` callback for each `datastar.Part`, a `render` wrapper, and a managed `runner.HttpHandlerRoute` whose handler calls `runner.ctx.subscribe`.[^example]

[^example]: Adapted from the [README](https://github.com/hirsel-lang/datastar#readme) and [`examples/dispatch/board.hirsel`](https://github.com/hirsel-lang/datastar/blob/main/examples/dispatch/board.hirsel).

```hirsel
fn draw(part: datastar.Part, mut h: datastar.Html) {
    match part {
        Value(_) => {},
        Row(value, ..) => {
            let codec: std.codec.Codec[Ticket] = std.codec.of()
            let ticket = result.unwrap(std.codec.decode(codec, value))
            datastar.attr(mut h, "class", "ticket")
            datastar.open(mut h, "strong")
            datastar.text(mut h, ticket.title)
            datastar.close(mut h)
        },
    }
}

fn render(batch: runner.HttpRenderBatch, previous: Bytes) -> runner.HttpRendered {
    datastar.render("board", 1, batch, previous, draw)
}
```

Mount `render` on a managed `GET` route:

```hirsel
fn open_board(
    _req: std.http.Request,
    _scratch: Region,
    mut _out: std.http.Responder,
    context: runner.Ctx,
) -> Result[std.http.Outcome, std.http.HandlerError] waits {
    runner.ctx.subscribe(context, board_key(), list.new())
}

fn board_route(allowance: u64) -> runner.HttpHandlerRoute {
    let mut subscriptions: List[Bytes] = list.new()
    list.push(mut subscriptions, board_key())
    let html_renderer = datastar.renderer(
        "board", render, allowance, runner.DEFAULT_STEPS,
    )
    runner.HttpHandlerRoute(
        method: "GET",
        path: "/board",
        handler: open_board,
        calls: list.new(),
        reads: list.new(),
        subscriptions: take subscriptions,
        renderer: Some(take html_renderer),
        stream_bytes: None,
        arg_max: 4096u64,
        body_max: Some(0u64),
        steps: None,
    )
}
```

The page itself needs three lines:

```html
<script type="module" src="/datastar.js"></script>
<div data-init="@get('/board', {retry: 'always'})"></div>
<div id="board"></div>
```

`retry: 'always'` reconnects after any stream end, closing the loop on reset and link-cut repair. Commands (`@post`) send an `Idempotency-Key` naming a Runner stream and position so retries run once, and reply via `datastar.reply` to update local signals.

## Verified from wire to browser

Three test layers verify the package:[^laws]

- **Wire-only DOM laws (`laws/render.hirsel`, `laws/dom.hirsel`).** A reference DOM reads only SSE wire bytes and checks HTML and signal escaping against hand-written HTML-standard bytes, plus folding: a complete batch followed by out-of-order inserts, updates, and deletes produces the exact document and next-delta placement of a fresh complete batch.
- **Served loopback laws (`examples/dispatch/laws/served.hirsel`).** Proves an over-allowance board fails with `503 {"refused":"reset"}` before headers, and a client reconnecting after missed inserts and deletes lands on the exact expected DOM.
- **Two-browser Playwright checks (`examples/dispatch/evidence/browser.mjs`).** Drives two Chromium instances through TCP relays to verify collaboration, restricted visibility in DOM and raw stream bytes, link-cut repair, draft preservation, slow delivery, and expiry withdrawal.

[^laws]: `hirsel test . --locked --test-timeout 300` runs the package laws; `tools/check-packed` runs the served laws and verifies `hirsel audit --json` reports zero reached host authority.

The source and full dispatch board example live at [github.com/hirsel-lang/datastar](https://github.com/hirsel-lang/datastar).
