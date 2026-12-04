# json_scan

> Documentation for Hirsel `v0.4.4-pre`. Always run `hirsel explain primer` from your installed binary as the exact authority for your installed version.

Byte scanning for JSON strings. `string_blocks` advances over complete 32-byte
blocks until it reaches a quote, backslash, or control byte. `string_word_prefix`
returns the number of bytes before the first such byte in the eight-byte word at
the supplied offset. Both operations take a byte offset into the input.
