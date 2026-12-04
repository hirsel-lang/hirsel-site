# SHA-1

> Documentation for Hirsel `v0.4.4-pre`. Always run `hirsel explain primer` from your installed binary as the exact authority for your installed version.

[API overview](https://github.com/hirsel-lang/hirsel/blob/v0.4.4-pre/core/std/API.md). [Operations and contracts](https://github.com/hirsel-lang/hirsel/blob/v0.4.4-pre/core/std/sha1.hirsel).

`hash` returns RFC 3174's twenty network-order digest bytes as an
`Inline[u8, 20]`, the fixed-size result of the [output-buffer rule](https://github.com/hirsel-lang/hirsel/blob/v0.4.4-pre/core/std/API.md#output-buffers).
It borrows the complete input blocks, copies the remaining bytes into at most
two inline padding blocks, and allocates nothing. SHA-1
exists for RFC 6455 accept keys and for protocols that require HMAC-SHA1.
Use [SHA-256](https://hirsel.ai/docs/v0.4.4-pre/std/sha256.md) for new protocols.

`start` and `start_block` prepare a streaming state. `add` takes a checked
byte range, `add_byte` takes one byte, and `finish` returns twenty inline
digest bytes without changing the state. The streaming operations allocate
nothing.

The core compression uses SHA instructions on x86-64 and ARMv8 when available,
with a bit-identical portable implementation. The call takes one step in either
case. Set `HIRSEL_SHA1=portable` to exercise the portable implementation.
