# CRC-64-AVRO

> Documentation for Hirsel `v0.4.4-pre`. Always run `hirsel explain primer` from your installed binary as the exact authority for your installed version.

[API overview](https://github.com/hirsel-lang/hirsel/blob/v0.4.4-pre/core/std/API.md).

`fingerprint(bytes)` computes the Apache Avro schema fingerprint, with no
allocation. The input bytes use Avro's reflected polynomial
`0xc15d213aa4d7a795`. [Codec schemas](https://hirsel.ai/docs/v0.4.4-pre/std/codec.md)
