# HTTP content codings

> Documentation for Hirsel `v0.4.4-pre`. Always run `hirsel explain primer` from your installed binary as the exact authority for your installed version.

[HTTP client Fetch](https://hirsel.ai/docs/v0.4.4-pre/std/http_client.md#fetch) defines the supported operations.
This module implements the gzip, deflate and zstd body decoding that `fetch` applies,
under the fetch's body bound and deadline.
It drives the [flate and zstd step decoders](https://hirsel.ai/docs/v0.4.4-pre/std/flate.md#streaming) and branches on each step's
stop reason: `NeedInput` reads more of the body from the connection, `NeedOutput` with nothing
appended is `NoSpace`, and `Done` starts the next gzip member or zstd frame, if any.
