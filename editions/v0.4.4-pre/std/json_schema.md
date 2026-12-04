# JSON Schema

> Documentation for Hirsel `v0.4.4-pre`. Always run `hirsel explain primer` from your installed binary as the exact authority for your installed version.

[JSON](https://hirsel.ai/docs/v0.4.4-pre/std/json.md) prepares a codec plan. `write` renders that plan as a JSON
Schema draft 2020-12 document. Annotations select schema objects by RFC 6901
JSON Pointer and become `description` values. An annotation error leaves the
output unchanged.
