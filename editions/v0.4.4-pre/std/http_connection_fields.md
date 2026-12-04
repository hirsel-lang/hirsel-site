# HTTP connection fields

> Documentation for Hirsel `v0.4.4-pre`. Always run `hirsel explain primer` from your installed binary as the exact authority for your installed version.

[HTTP server](https://hirsel.ai/docs/v0.4.4-pre/std/http.md). [HTTP head parser](https://hirsel.ai/docs/v0.4.4-pre/std/http1.md).

`valid_authority` checks a Host field for an HTTP authority with an optional
numeric port. `relay_fields(mut out, input, head)` appends end-to-end fields from the source bytes
and their complete parsed request head in receipt order. It uses the same
field policy as `http.relay_fields`.
