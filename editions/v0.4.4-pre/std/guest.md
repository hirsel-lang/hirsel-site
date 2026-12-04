# Guest

> Documentation for Hirsel `v0.4.4-pre`. Always run `hirsel explain primer` from your installed binary as the exact authority for your installed version.

[API overview](https://github.com/hirsel-lang/hirsel/blob/v0.4.4-pre/core/std/API.md). [Operations and contracts](https://github.com/hirsel-lang/hirsel/blob/v0.4.4-pre/core/std/guest.hirsel).

`guest.evaluate(k, guest, abi, input, step_limit, byte_limit)` runs one call of
a guest export `fn(I) -> O` through `compiler.evaluate`
([PACK-3](https://hirsel.ai/docs/v0.4.4-pre/spec/packing.md#guest-source)). `I` and `O` are `codec`
types: the caller's `input` is encoded with `codec.of[I]()` and the reply decoded
with `codec.of[O]()`. The worker runs `guest.adapt` over the export on the
validation-hook executor, so decoding the argument and encoding the result count
in the evaluation's steps and bytes, and those steps are charged to the caller's
step bound. An input that does not encode, or a `step_limit` or `byte_limit`
over the designation's `evaluate_steps` or `evaluate_bytes`, returns
`Refused(Limit(Input))`. The canonical stops are `Compute(OutOfTime)` at the step
limit, `Memory` at the byte limit and `Failed` with the guest's cause chain.

`guest.adapt(export, input)` is that adapter: it decodes `input`, calls
`export` and returns the encoded result. An input that does not decode fails
the call. Programs call `evaluate`, not `adapt`.
