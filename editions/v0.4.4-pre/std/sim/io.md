# Simulation streams and process stop

> Documentation for Hirsel `v0.4.4-pre`. Always run `hirsel explain primer` from your installed binary as the exact authority for your installed version.

`capture` and `capture_stderr` create separate virtual streams. Run each
`collect(take captured, mut out)` in its own task. It appends the committed
bytes to `out` in order and returns once the run reaches quiescence. Writes withdrawn before reply add no bytes.

`stop_at` starts a task with a virtual clock deadline. At that deadline the
task triggers the process's sticky stop event, as either SIGTERM or SIGINT
does for a host process.
