# Arena

> Documentation for Hirsel `v0.4.4-pre`. Always run `hirsel explain primer` from your installed binary as the exact authority for your installed version.

[API overview](https://github.com/hirsel-lang/hirsel/blob/v0.4.4-pre/core/std/API.md). [Operations and contracts](https://github.com/hirsel-lang/hirsel/blob/v0.4.4-pre/core/std/arena.hirsel).

Explicit region construction has no ambient region or hidden sizing pass.
`batch` runs its producer once in an admitted reservation and publishes with
`finish_trim`. Failure publishes no batch and preserves the admitted region
prefix. `copy_span` and `collect_span` construct spans in the supplied region.
