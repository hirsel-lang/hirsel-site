# Set

> Documentation for Hirsel `v0.4.4-pre`. Always run `hirsel explain primer` from your installed binary as the exact authority for your installed version.

[API overview](https://github.com/hirsel-lang/hirsel/blob/v0.4.4-pre/core/std/API.md). [Operations and contracts](https://github.com/hirsel-lang/hirsel/blob/v0.4.4-pre/core/std/set.hirsel).

Set[K] owns a Map[K, ()] and preserves insertion order. Storage charges are
the map's with a zero-sized value. Iteration uses the map view returned by
`entries`; Set itself is not a built-in loop source. Membership, insertion and
removal retain the map's key, growth and failure rules. See [Map](https://hirsel.ai/docs/v0.4.4-pre/std/map.md).
