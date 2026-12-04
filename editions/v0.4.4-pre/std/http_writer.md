# HTTP writer

> Documentation for Hirsel `v0.4.4-pre`. Always run `hirsel explain primer` from your installed binary as the exact authority for your installed version.

Writes an HTTP head and body under one absolute deadline. Fixed-length
responses can reuse the connection's output buffer for measured content.

`date_cache()` creates a per-connection cache. `append_date` writes the Date
field for a wall-clock timestamp in milliseconds and reuses its bytes for
subsequent heads in the same second.
