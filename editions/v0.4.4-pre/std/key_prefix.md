# Ordered key prefixes

> Documentation for Hirsel `v0.4.4-pre`. Always run `hirsel explain primer` from your installed binary as the exact authority for your installed version.

`matches(full, leading)` reports whether `leading` encodes complete leading
components of `full`. Tuples and generated record keys concatenate their
components, so their grouping does not change the prefix. Strings and bytes
include their terminators, and a `Desc` component matches as a whole. The unit
codec supplies an empty prefix.

The function reads the two [key schemas](https://hirsel.ai/docs/v0.4.4-pre/std/codec.md) and propagates a describer's
`EncodeError`. Hand-written codecs must describe the same ordered format that
they encode.
