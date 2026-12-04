# HTTP request encoding

> Documentation for Hirsel `v0.4.4-pre`. Always run `hirsel explain primer` from your installed binary as the exact authority for your installed version.

[HTTP client](https://hirsel.ai/docs/v0.4.4-pre/std/http_client.md) defines the supported operations.
This module implements the request-head encoder behind them: it writes a head into
caller-owned fixed storage and marks where each secret goes for `tls.send_secret`.
