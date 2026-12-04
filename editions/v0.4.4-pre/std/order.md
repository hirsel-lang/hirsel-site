# Order

> Documentation for Hirsel `v0.4.4-pre`. Always run `hirsel explain primer` from your installed binary as the exact authority for your installed version.

[API overview](https://github.com/hirsel-lang/hirsel/blob/v0.4.4-pre/core/std/API.md). [Operations and contracts](https://github.com/hirsel-lang/hirsel/blob/v0.4.4-pre/core/std/order.hirsel).

Comparisons use the `ordered` bound and core's Less, Equal and Greater values.
All six operations declare `noalloc`.
`compare`, `min`, `max`, `reverse` and `then` work over ordered scalars and
compositions. Scalar comparison is constant work; sequence comparison visits the
common prefix until the first difference or the shorter sequence's end.

`clamp[T: ordered + plain](x, lo, hi)` returns lo for x below lo, hi
for x above hi and x otherwise. It fails with `Fail` for inverted bounds
and uses at most three ordered comparisons.
