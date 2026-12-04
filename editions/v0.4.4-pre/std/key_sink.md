# Ordered key writers

> Documentation for Hirsel `v0.4.4-pre`. Always run `hirsel explain primer` from your installed binary as the exact authority for your installed version.

A hand-written ordered key encoder receives a borrowed `codec.KeySink`.
The unsigned writers append big-endian bytes. The signed writers flip the
sign bit before writing that width. The string and byte writers escape zero
bytes and terminate the field with two zero bytes. A descending component
inverts each emitted byte, including both bytes of the terminator.

The checked encoder may inspect borrowed fields, match variants and call
component writers. An integer transformation declared `@codec_value` may use
scalar arithmetic, local variables and range loops. Its declaration requires
the compiler to check its body before it can participate in an encoding.

[Ordered key format](https://hirsel.ai/docs/v0.4.4-pre/std/codec.md)
