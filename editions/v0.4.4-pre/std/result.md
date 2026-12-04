# Result

> Documentation for Hirsel `v0.4.4-pre`. Always run `hirsel explain primer` from your installed binary as the exact authority for your installed version.

[API overview](https://github.com/hirsel-lang/hirsel/blob/v0.4.4-pre/core/std/API.md). [Operations and contracts](https://github.com/hirsel-lang/hirsel/blob/v0.4.4-pre/core/std/result.hirsel).

This module extends core's Result operations. `map_err` converts only the error
through a scoped callback and passes Ok through unchanged. Error propagation
requires the function's exact error type; `?=>` and `match` convert the rest.
