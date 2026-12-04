# Path pattern compilation

> Documentation for Hirsel `v0.4.4-pre`. Always run `hirsel explain primer` from your installed binary as the exact authority for your installed version.

[Path pattern grammar and matching](https://hirsel.ai/docs/v0.4.4-pre/std/path.md#patterns). [Glob](https://hirsel.ai/docs/v0.4.4-pre/std/dir.md#glob).

`compile` validates a pattern and records the positions used by the matcher.
`base` returns the byte length of the leading literal path in the source.
`test` reports whether a path matches and whether a descendant can match.
`path.matches` and `dir.glob` share these operations.
