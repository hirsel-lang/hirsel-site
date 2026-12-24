# Profiler

`hirsel prof` samples a native Hirsel program and saves a `.hprof` archive. Inspect it on the command line, export timeline JSON for the [browser viewer](/profiler/), or generate a self-contained HTML report.

To find the hottest functions in a CPU profile, start with [Find the hot spot](/docs/cookbook/#find-the-hot-spot). This page covers capturing a profile on `main`, opening it in the viewer, and how rolling capture and slow-event alarms fit in.

## Which toolchain has it

`hirsel prof timeline`, `hirsel prof view`, `hirsel prof stages`, `hirsel prof units`, `hirsel prof losses`, and `hirsel prof snapshot` live on Hirsel `main` in the **HPROF v1** binary format (`HPROF\0\0\1`, a framed single-file archive with 14 typed sections and a trailing CRC-32 checksum, specified in [`core/hosts/prof_image/hprof_format.hirsel`](https://github.com/hirsel-lang/hirsel/blob/main/core/hosts/prof_image/hprof_format.hirsel) and [Profile file](/docs/spec/profiling/#profile-file)).

The published `v0.5.2-pre` and earlier toolchains have none of these commands. They write the retired pre-1.0 SQLite `.hprof` format and query it with `prof top`, `prof tail`, and `prof sql`. The `main` reader refuses SQLite profiles with no migration, and `prof sql` is retired on `main`. Use a toolchain built from `main` for everything below.

The [viewer page](/profiler/) itself needs no toolchain. It opens timeline JSON from a current `main` toolchain, which writes version 3 of the timeline. It refuses timeline files from older toolchains: export those again from their `.hprof`.

## Explore the example

Open the [synthetic example](/profiler/#example). It is a 60 Hz UI with one hitched frame, made up in the page itself:

- **Frames.** Most frames finish in about 5 ms. Frame 10 takes 38.5 ms and is presented two refreshes late. The two frames after it never start. Press `L` to go to the long frame.
- **Tasks.** The frame task runs for 3 ms, then waits 31 ms on a second task, labelled `await decoded thumbnail`. The wait's details link to the task it waited on.
- **Why the decode was late.** The decode task sits *Ready, waiting for a worker* for 4 ms, because the pool worker is busy with an indexer task. Then it runs for 27 ms.
- **CPU.** The worker's stacks show `png_decode` and `inflate`. A 5 ms hole in the middle is five samples the sampler dropped, so coverage reads *partial*. Amber samples are stacks that did not unwind completely.
- **Presentation.** The last frame was submitted but had no presentation callback before the capture was cut, so it is still *pending*.

To load your own file, choose it on the [landing page](/profiler/) or drop it anywhere on the page. Press `?` in the viewer for keyboard and pointer controls.

## Capture a run

On `main`, `hirsel prof run PACKAGE` builds the package with Direct and samples it from exec until exit, writing `app.hprof` when the program exits. Put the program's own arguments after `--`. `--out` does not overwrite an existing file, so move an old capture aside first.

### Full capture

From a package directory (for example, a fresh `hirsel new` package):

```sh
hirsel prof run . --out app.hprof
```

Direct `hirsel prof run` accepts `--package-store DIR`, `--release` (Direct uses optimization `none` for both profiles), `--entry DEFINITION`, `--tasks` (x86-64 Linux only, not together with `--mem`), `--mem`, `--pmu LIST`, `--kernel`, `--debug PATH`, `--json`, and `--set` for `host.prof.cpu_hz`, `host.prof.stack_bytes`, or `host.prof.mem_rate` (with `--mem`).

It rejects `--grant`, `--opt-goal`, `--record`, `--set host.prof.recorder_bytes=...`, and `--set host.prof.snapshot_after_ns=...`.

CPU sampling is on by default (`cycles` at 997 Hz; pass `--no-cpu` to skip CPU sampling). If the host refuses perf events, the capture falls back and records the reason in `hirsel prof summary app.hprof`.

### Add CPU stacks

To tune CPU sampling rate, stack copy size, or PMU events on a Direct `prof run` capture:

```sh
hirsel prof run . --set host.prof.cpu_hz=199 --out sampled.hprof
```

Pass `--pmu LIST` for a comma-separated event list, `--set host.prof.stack_bytes=BYTES` to adjust the Linux stack copy size, or `--kernel` to include Linux kernel frames when host perf permissions allow it.

### Rolling capture

The current Direct `hirsel prof run` CLI does not accept `--set host.prof.recorder_bytes` or `--set host.prof.snapshot_after_ns`. Rolling-buffer capture — keeping recent runtime history inside a fixed memory budget, taking live snapshots with `hirsel prof snapshot <FILE.hprof>`, and inspecting evictions with `hirsel prof losses <FILE.hprof>` — is specified in [Rolling capture](/docs/spec/profiling/#rolling-capture) and supported by the `main` HPROF v1 inspection commands when given a rolling profile, but is not exposed through `prof run` on Direct.

## Save an operation that runs long

A native UI host or a local tool can report timed operations (`frame`, `input`, `layout`, `paint`, `gpu`, `work`, `wait`) to the profiler over a private Unix socket. The program that the profiler starts receives the socket's path in `HIRSEL_PROFILE_EVENTS`. The sender writes one JSON message per line: `hello` first, then `begin`, `end`, and `present`.

A positive `threshold_ns` in `begin` sets an alarm. When the operation's `end` shows that it lasted at least that long, the profiler saves a snapshot of everything recorded up to then, and collection goes on. With `--out app.hprof`, the first snapshot is `app.hprof.1` and the next is `app.hprof.2`; `app.hprof` itself is written at the end. Nothing deletes the snapshots or limits their number.

The check runs only at `end`, so an operation that never ends raises no alarm, and the time from `end` to a presentation callback does not count. A window can have one operation with an alarm open at a time. Rolling captures have no alarms and refuse a `begin` with `threshold_ns`. See [Producer events and slow-event alarms](/docs/spec/profiling/#producer-events-and-slow-event-alarms) for the messages and an example.

## Open a capture in the viewer

A `.hprof` file is a framed binary archive (`HPROF\0\0\1`, format version 1), not something the browser viewer opens directly. Convert a capture to timeline JSON:

```sh
hirsel prof timeline app.hprof --json > timeline.json
```

Drop `timeline.json` onto [hirsel.ai/profiler/](/profiler/), or write a single self-contained offline HTML report with the viewer and timeline embedded:

```sh
hirsel prof view app.hprof -o report.html
```

Both commands accept any HPROF v1 profile: a full capture, a rolling snapshot, or an alarm's snapshot such as `app.hprof.1`. `--start-ns` and `--end-ns` select a half-open monotonic time range. `--limit` sets the row cap per track (1024 by default, at most 4096).

Both commands stay on your machine. The viewer page reads the file in the browser tab, makes no network requests, and stores nothing. The `.hprof` archive itself can hold source snippets, file paths, and the command line, so do not share it. The timeline selection omits command lines, source, paths, raw addresses, window titles, input payloads, and thread names, and replaces unusual symbol names with frame IDs; it keeps function names and producer `correlation` values, so review them before sharing a timeline.

## Read the timeline

**Follow recorded waits.** A wait links to the task it waited on only when the runtime saw that task wake it. The viewer never links a task, sample, or worker to an event just because they overlap in time.

**Check CPU coverage.** If sampling was off, the CPU track is absent, and nothing on the page says whether code was running or waiting. If sampling was on and a range has no samples, that still does not prove a wait. *Partial* coverage means the sampler dropped samples, so hot frames undercount. Amber samples have incomplete stacks. Hatched intervals on the loss row are records that were lost, omitted, or evicted from a rolling buffer.

**Open, pending and presented are different states.** An interval still running when the capture was cut is *open at the cut*, with no end. A frame that was submitted but got no presentation callback before the cut is *pending*. *Presented* needs a positive timestamp from the producer, and only then does the viewer compute display latency. *Missing* means the callback came without a usable timestamp, which does not mean the frame was not shown. *Unavailable* means there is no presentation evidence, for example for a `work` operation. A frame's expected time is the target the producer gave, and overlap with the next refresh does not prove a missed frame.

## Reference

The [profiling specification](/docs/spec/profiling/) defines every command and field: [Profile file](/docs/spec/profiling/#profile-file), [Rolling capture](/docs/spec/profiling/#rolling-capture), [Producer events and slow-event alarms](/docs/spec/profiling/#producer-events-and-slow-event-alarms), and [Offline timeline](/docs/spec/profiling/#offline-timeline).
