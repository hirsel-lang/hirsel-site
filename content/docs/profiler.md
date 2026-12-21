# Profiler

`hirsel prof` records what a native Hirsel program did over time: task lifetimes, waits and wakes, CPU stacks, and timed operations reported by a UI or host. The [timeline viewer](/profiler/) lines that evidence up around the moment something went wrong, showing whether a slow frame or request was running, waiting on another task, or waiting for a worker.

To find the hottest functions in a CPU profile, start with [Find the hot spot](/docs/cookbook/#find-the-hot-spot). This page covers task capture, rolling capture, and the timeline viewer.

## Which toolchain has it

Rolling capture, `hirsel prof snapshot`, producer events, `hirsel prof stages`, `hirsel prof units`, `hirsel prof timeline`, `hirsel prof view`, and `hirsel prof losses` live on Hirsel `main` in the **HPROF v1** binary format (`HPROF\0\0\1`, a framed single-file archive with 13 typed sections and a trailing CRC-32 checksum, specified in [`core/hosts/prof_image/hprof_format.hirsel`](https://github.com/hirsel-lang/hirsel/blob/main/core/hosts/prof_image/hprof_format.hirsel) and [Profile file](/docs/spec/profiling/#profile-file)).

The published `v0.5.2-pre` and earlier toolchains have none of these commands. They write the retired pre-1.0 SQLite `.hprof` format and query it with `prof top`, `prof tail`, and `prof sql`. The `main` reader refuses SQLite profiles with no migration, and `prof sql` is retired on `main`. Use a toolchain built from `main` for everything below.

The [viewer page](/profiler/) itself needs no toolchain; it opens timeline JSON written by a `main` toolchain.

## Explore the example

Open the [synthetic example](/profiler/#example). It is a 60 Hz UI with one hitched frame, made up in the page itself:

- **Frames.** Most frames finish in about 5 ms. Frame 10 takes 38.5 ms and is presented two refreshes late. The two frames after it never start. Press `T` to centre on the trigger.
- **Tasks.** The frame task runs for 3 ms, then waits 31 ms on a second task, labelled `await decoded thumbnail`. The wait's details link to the task it waited on.
- **Why the decode was late.** The decode task sits *Ready, waiting for a worker* for 4 ms, because the pool worker is busy with an indexer task. Then it runs for 27 ms.
- **CPU.** The worker's stacks show `png_decode` and `inflate`. A 5 ms hole in the middle is five samples the sampler dropped, so coverage reads *partial*. Amber samples are stacks that did not unwind completely.
- **Presentation.** The last frame was submitted but had no presentation callback before the capture was cut, so it is still *pending*.

To load your own file, choose it on the [landing page](/profiler/) or drop it anywhere on the page. Press `?` in the viewer for keyboard and pointer controls.

## Capture a run

All three captures build the package and run it like `hirsel run`. Pass the same build flags and `--grant` flags, and put the program's own arguments after `--`. Run them from the package directory. `--out` does not overwrite an existing file, so move an old capture aside first.

### Full capture

```sh
hirsel prof run . --tasks --out app.hprof -- 20
```

A full capture records task activity from exec to exit and writes `app.hprof` when the program exits. Check the coverage report for lost events. CPU sampling is on by default. If the host refuses perf events, the capture continues with task evidence only and records the reason.

### Rolling capture

For a long-running program, keep only recent history in a fixed budget and save it when you need it:

```sh
hirsel prof run . --tasks --set host.prof.recorder_bytes=16777216 --out app.hprof
hirsel prof snapshot app.hprof
```

`host.prof.recorder_bytes` turns on rolling capture and caps all of its memory, from 1 MiB up. Run the snapshot from a second terminal. Each one writes a finished profile next to the capture, `app.hprof.1.hprof`, then `app.hprof.2.hprof`, and prints its path. The last retained window goes to `app.hprof` when the program exits. To snapshot every request that stays open too long, add `--set host.prof.snapshot_after_ns=NS`.

Each rolling profile also prints a line on stderr with the retained time range, how many runtime events were retained, evicted or dropped, and a `verdict`. A `degraded` verdict usually means older history was evicted to stay inside the budget. Run `hirsel prof losses app.hprof.1.hprof` to see what the retained history cannot support.

### Add CPU stacks

Rolling capture records tasks only unless you set a sampling rate. Sampling takes half the budget, so raise it too:

```sh
hirsel prof run . --tasks --set host.prof.recorder_bytes=67108864 --set host.prof.cpu_hz=199 --out app.hprof
```

On Linux the budget must also cover 70 pages for each online CPU. 64 MiB is enough for a 32-CPU Linux host with 4 KiB pages. A budget that is too small fails before launch. Rolling capture refuses `--mem`, `--pmu` and `--kernel`.

## Save an operation that runs long

During a rolling capture, a UI or host can report timed operations to the profiler and ask it to save history automatically when one runs too long. You arm an operation by sending its `begin` with a `threshold_ns`. Once that much time has passed, the profiler pins the recent history and cuts the runtime evidence, whether or not the operation has ended. A frame that never finishes is caught as well as one that finishes late.

The profiler listens on a private Unix socket. A host it launched finds the path in `HIRSEL_PROFILE_EVENTS`. In rolling mode, another local tool can connect through `app.hprof.control/events`. Each request is one line of JSON, with one line in reply. This Linux client sets a 200 ms threshold and leaves the operation open. It uses the same monotonic clock as the profiler.

```python
import json, socket, threading, time

with socket.socket(socket.AF_UNIX) as sock:
    sock.connect("app.hprof.control/events")
    reader = sock.makefile("rb")

    def send(**request):
        sock.sendall(json.dumps(request).encode() + b"\n")
        reply = json.loads(reader.readline(2048))
        assert reply["ok"], reply
        return reply

    hello = send(op="hello", version=1)
    if hello["clock"] != "CLOCK_MONOTONIC" or not hello["rolling"]:
        raise RuntimeError("expected a rolling capture on CLOCK_MONOTONIC")
    start = time.monotonic_ns()
    send(op="begin", session=hello["session"], pid=hello["pid"], source=hello["source"],
         window=1, sequence=1, kind="frame", start_ns=start,
         tid=threading.get_native_id(), thread_start_ns=start, threshold_ns=200_000_000)
    time.sleep(1)
```

The incident is saved to `app.hprof.incident.hprof`. The profiler accepts late updates to the operation for 250 ms after it detects the crossing, so a presentation callback that arrives just after can still be recorded. The runtime cut stays where it was. Only one incident is kept, and a later one replaces it. A UI should send these messages from a separate worker with a bounded queue, so the render thread never waits on the socket.

Operation kinds are `frame`, `input`, `layout`, `paint`, `gpu`, `work` and `wait`. Finish an operation with `end`. Report a frame's display with `present`, giving `presented`, `missing` or `unavailable`.

## Open a capture in the viewer

A `.hprof` file is a framed binary archive (`HPROF\0\0\1`, format version 1), not something the browser viewer opens directly. Convert it to timeline JSON first:

```sh
hirsel prof timeline app.hprof.incident.hprof --json > timeline.json
```

Drop `timeline.json` onto [hirsel.ai/profiler/](/profiler/). Or write one offline HTML file with the viewer and the timeline inside:

```sh
hirsel prof view app.hprof.incident.hprof -o incident.html
```

Both commands take any profile: a full capture, a snapshot or an incident. `--start-ns` and `--end-ns` select a half-open time range. `--limit` sets the row cap per track, 1024 by default and at most 4096. `--incident ID` refuses the file if a newer incident has replaced the one you meant. The ID is the `incident.id` field of the timeline JSON.

Both commands stay on your machine. The viewer page reads the file in the browser tab, makes no network requests and stores nothing. The `.hprof` itself can hold source snippets, file paths and the command line, so do not share it. The timeline selection leaves out command lines, source, paths, raw addresses, window titles, input payloads and thread names, and replaces unusual symbol names with frame IDs. It does keep function names and your producer's `correlation` values, so read them before you share a timeline.

## Read the timeline

**Follow recorded waits.** A wait links to the task it waited on only when the runtime saw that task wake it. The viewer never links a task, sample or worker to an event just because they overlap in time.

**Check CPU coverage.** If sampling was off, the CPU track is absent, and nothing on the page says whether code was running or waiting. If sampling was on and a range has no samples, that still does not prove a wait. *Partial* coverage means the sampler dropped samples, so hot frames undercount. Amber samples have incomplete stacks. Hatched intervals on the loss row are records that were lost, omitted or evicted from the rolling buffer.

**Open, pending and presented are different states.** An interval still running when the capture was cut is *open at the cut*, with no end. A frame that was submitted but got no presentation callback before the cut is *pending*. *Presented* needs a positive timestamp from the producer, and only then does the viewer compute display latency. *Missing* means the callback came without a usable timestamp, which does not mean the frame was not shown. *Unavailable* means there is no presentation evidence, for example for a `work` operation. A frame's expected time is the target the producer gave, and overlap with the next refresh does not prove a missed frame.

**Check the incident's own timing first.** An incident separates the threshold crossing, the profiler's detection, the runtime cut and finalization. Compare them with each worker's retained range and the coverage counts before drawing conclusions. Evidence from before the retained window shows as unknown.

## Reference

The [profiling specification](/docs/spec/profiling/) defines every command and field. The parts this guide uses are [Rolling capture](/docs/spec/profiling/#rolling-capture), [Producer events and retained incidents](/docs/spec/profiling/#producer-events-and-retained-incidents), for the full request protocol, and [Offline timeline](/docs/spec/profiling/#offline-timeline), for the JSON format.
