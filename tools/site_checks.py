#!/usr/bin/env python3
"""Test your reading: every question on the site and its laws.

This file is the single source of the site's knowledge checks (HOME, DOCS, STD, SPEC_INDEX,
CHAPTERS). Rendering lives in Hirsel (`src/rocket.hirsel`, `src/pages.hirsel`) via typed
`<hirsel-reading-check>` Rocket components and live `GET /_ds/check` one-shot SSE grading.

Usage: tools/site_checks.py --check
"""

from __future__ import annotations

import argparse
import base64
import hashlib
import json
import os
import re
import shlex
import subprocess
import sys
import xml.etree.ElementTree as ET
from dataclasses import dataclass
from pathlib import Path
from typing import Any
from urllib.error import HTTPError, URLError
from urllib.parse import quote, urlsplit
from urllib.request import Request, urlopen

import site_diagrams
import site_profiler
import site_routes
from site_routes import GUIDES

HOME_TRAILS = {
    "stack": ["handler", "places", "store", "reactive", "durable", "packing", "fleet", "simulation", "packages"],
    "language": ["safe", "parallel", "memory", "bounded", "deterministic", "authority", "local", "fast"],
}


@dataclass(frozen=True)
class Q:
    q: str
    o: list[tuple[str, str]]
    c: int


HOME = {
    # H1
    'handler': Q(
        'What can `compute` reach besides the value it is passed?',
        [
            ("The Place's Store, through Runner.", 'It takes no Store handle, so it holds none.'),
            ('Nothing: it takes no capability parameter.', 'Outside effects arrive only through capability arguments, and this function has none.'),
            ('The clock, to time itself.', 'Reading a clock needs a `Clock` argument.'),
        ],
        1,
    ),
    # H2
    'places': Q(
        'The entry is registered with `65536` bytes and `1000` steps. A call needs more steps. What does the caller get?',
        [
            ('A typed fault for that call.', 'A compute call runs under its registered bounds and returns its answer or a typed fault.'),
            ('Nothing: the Place exits.', 'The bounds isolate one call; they do not stop the Place.'),
            ('The answer, late: limits only warn.', 'The bounds are enforced on every call.'),
        ],
        0,
    ),
    # H3
    'store': Q(
        'A Tiered table grows larger than RAM. What does your code see?',
        [
            ('`Capacity` on the next write.', 'Sealed pages move to packs, and RAM keeps a bounded cache.'),
            ('`None` for rows that were evicted.', 'An evicted page is read back from its pack.'),
            ('Nothing different.', 'Eviction is never visible to the program.'),
        ],
        2,
    ),
    # H4
    'reactive': Q(
        'A commit changes a row a subscriber was sent, but no key its query read. What does Runner send?',
        [
            ('The changed rows only.', 'A change inside the cover alone sends those rows and does not rerun the query.'),
            ('The whole result, after rerunning the query.', 'A rerun happens only when a key the query read changes.'),
            ('Nothing until the client asks again.', 'Subscribers are sent changes; they do not poll.'),
        ],
        0,
    ),
    # H5
    'durable': Q(
        'Power fails after a commit is durable but before its reply leaves. After reopen, is the commit there?',
        [
            ('No: a commit with no reply rolls back.', 'Durability decides survival, and the reply only reports it.'),
            ('Yes.', 'Every durable commit is in the recovered history, whether or not its reply was sent.'),
            ('Only if the client retries.', 'Recovery does not depend on the client.'),
        ],
        1,
    ),
    # H6
    'packing': Q(
        "Two customers' Places must run on one machine. What does the packing rule require?",
        [
            ('One pool, with a byte limit for each.', 'Limits bound memory, and a pool still shares side channels.'),
            ('One pool, with code digests checked on each call.', 'A digest is identity, never authority.'),
            ('Separate OS processes.', 'A pack pool has one owner, and that is the supported security boundary.'),
        ],
        2,
    ),
    # H7
    'fleet': Q(
        'The Fleet control plane becomes unreachable. What do Places that are already placed do?',
        [
            ('Stop until it returns.', 'Only new cross-host grants need the control plane.'),
            ('Keep serving under their durable tenure.', 'A holder serves from its own durable record of the head it holds.'),
            ('Elect a controller among themselves.', 'Fleet has no gossip mesh.'),
        ],
        1,
    ),
    # H8
    'simulation': Q(
        'A simulated test fails on seed 41. What does running seed 41 again give?',
        [
            ('The same failure, step for step.', 'Virtual capabilities take every outside input from the seed, so one build repeats exactly.'),
            ('A different schedule each time.', 'The schedule is drawn from the seed and nothing else.'),
            ('Roughly the same failure, timing permitting.', 'Time is virtual too, so timing cannot differ.'),
        ],
        0,
    ),
    # H9
    'packages': Q(
        "A dependency's bytes match the lock, but its code opens a socket and its row has `authority: []`. What happens?",
        [
            ('It builds: matching bytes are enough.', 'The root proves which bytes they are, and the ceiling limits what they reach.'),
            ('It builds, and the connect fails at run time.', 'The reach is found when the workspace is checked.'),
            ('Checking refuses it.', 'An empty ceiling allows no capability kind, and `check` and `audit` both refuse.'),
        ],
        2,
    ),
    # L1
    'safe': Q(
        'In `keep`, why is the final `name` refused?',
        [
            ('`name` was moved into `kept`.', 'After `let kept = name` the value has one owner, `kept`, and `name` is no longer available.'),
            ('A `take` parameter cannot be returned.', 'Returning `kept` would be accepted.'),
            ('`String` values cannot leave a function.', 'An owned `String` moves out freely.'),
        ],
        0,
    ),
    # L2
    'parallel': Q(
        '`Job` is declared `send` and holds an `Rc[String]`. What does the checker do?',
        [
            ('Accepts it and copies the string at spawn.', 'Nothing is copied implicitly to make a type sendable.'),
            ('Accepts it; a race would be caught at run time.', 'Data races are ruled out before the program runs.'),
            ('Refuses the type.', '`Rc` is never `send`, so a `send` type cannot contain one.'),
        ],
        2,
    ),
    # L3
    'memory': Q(
        'Suppose the `region` block returned `t` instead of `text.len(t)`. What happens?',
        [
            ('`t` is copied out to the heap.', 'Nothing leaves a region by implicit copy.'),
            ('It is refused.', 'Region data cannot outlive its region, which is freed when the block ends.'),
            ("It works until the region's memory is reused.", 'That would be use after free, which an accepted program cannot have.'),
        ],
        1,
    ),
    # L4
    'bounded': Q(
        'Inside `bound bytes 64`, code asks for a 100-byte list. What happens?',
        [
            ('The scope evaluates to `Error(Capacity)`.', 'The scope returns `Error` only when its own 64 bytes cannot be reserved.'),
            ('A `Capacity` failure that `isolate` or the joiner catches.', 'The body ran out, and the scope does not catch that.'),
            ('The run stops with exit 102.', '`Capacity` is a failure, and a run stop is a different thing.'),
            ('The list is capped at 64 bytes.', 'An allocation is admitted whole or refused.'),
        ],
        1,
    ),
    # L5
    'deterministic': Q(
        'Which run falls outside the same-build determinism guarantee?',
        [
            ('One that runs out of memory.', 'Where a run runs out of memory is part of what repeats.'),
            ('One that spawns tasks.', 'Task scheduling is inside the guarantee.'),
            ('One that calls native Foreign code.', 'Native code is trusted and unchecked, so the rule excludes it.'),
        ],
        2,
    ),
    # L6
    'authority': Q(
        '`main` takes a `Clock`, and the run is started without granting one. What happens?',
        [
            ('It starts, and clock reads return zero.', 'There is no stand-in capability.'),
            ('It starts, and the first clock read fails.', 'The check happens before any program code runs.'),
            ('It does not start: exit 103, naming `Clock`.', 'A run prints one line per parameter not granted and exits.'),
        ],
        2,
    ),
    # L7
    'local': Q(
        'You edit only a comment inside a function. What happens to its revision?',
        [
            ("It changes, and so do its callers' revisions.", 'A revision names checked code, and comments are not in it.'),
            ('Nothing.', 'Comments, layout and local names leave the revision equal.'),
            ("It changes, but callers' revisions stay.", 'Neither changes.'),
        ],
        1,
    ),
    # L8
    'fast': Q(
        'You change the body of `twice` but not its signature. Which bodies does `hirsel check` recheck?',
        [
            ('`twice` and every function that calls it.', "A caller's check reads the signature of `twice`, which did not change."),
            ('Only `twice`.', 'Checking a body reads that body and the signatures it names.'),
            ('Every body in the package.', 'Unchanged checks are reused.'),
        ],
        1,
    ),
}

DOCS = {
    'language': [
        Q(
            '`read` returns `Result[u64, ReadError]` and calls `half`, which returns `Result[u64, ParseError]`. Which operator propagates the error?',
            [
                ('`?`, which converts between error types.', '`?` returns the error unchanged, so the types must match exactly.'),
                ('`?=> Parse`.', '`?=>` converts the error on the way out, here by wrapping it in a variant.'),
                ('Neither; a `match` is required.', 'A `match` works, and `?=>` does the same in one step.'),
            ],
            1,
        ),
        Q(
            "A function calls `stdout.write`, which `waits`. What must the function's own signature say?",
            [
                ('`waits`.', 'A function is `waits` exactly when it calls something that is.'),
                ('Nothing: the compiler infers it.', 'It is written in the signature, where callers read it.'),
                ('`waits` is optional, and safer to add everywhere.', 'A needless `waits` is refused.'),
            ],
            0,
        ),
    ],
    'cookbook': [
        Q(
            '`isolate` runs `bound bytes 8 { string.from(input) }` on an 18-byte input. What does `isolate` return?',
            [
                ('`Ok(Ok(Error(c)))`: the bound scope refused.', 'The scope returns `Error` only if its own 8 bytes cannot be reserved.'),
                ('`Error(capacity)`: the body never ran.', 'That shape means `isolate` itself could not start.'),
                ('`Ok(Error(causes))`.', 'The body failed with `Capacity`, and `isolate` delivers a failure as a value.'),
            ],
            2,
        ),
    ],
    'recording': [
        Q(
            'What does `hirsel tape replay` need from the host?',
            [
                ('The grants the recorded run had.', 'Replay accepts no grants.'),
                ('Network access to the original services.', 'Their answers are on the tape.'),
                ('Nothing: every outside answer comes from the tape.', 'Replay runs against the recording with no host provider.'),
            ],
            2,
        ),
    ],
    'packages': [
        Q(
            'Your pinned `json 1.4.0` is retired, and the only fix, `1.4.1`, is two hours old. What does a plain `hirsel update` do?',
            [
                ('Takes `1.4.1` at once: fixes skip the wait.', 'Only a fully specified version bypasses the minimum age.'),
                ('Fails before any write and prints the exact upgrade command.', 'You take the young release by naming it: `hirsel update json@1.4.1`.'),
                ('Keeps `1.4.0` and reports nothing.', 'A retired pin with no eligible replacement makes the update fail.'),
            ],
            1,
        ),
    ],
}

STD = [
    Q(
        '`char` is marked `Extends: yes`. How is its `is_letter` operation called?',
        [
            ('`std.char.is_letter(c)`.', 'A module that extends core is written without the `std.` prefix.'),
            ('`c.is_letter()`.', 'Hirsel has no methods.'),
            ('`char.is_letter(c)`.', '`char` extends core, so its members are written bare.'),
        ],
        2,
    ),
]

SPEC_INDEX = [
    Q(
        'Two engines compile the same accepted program. May they disagree about what it means?',
        [
            ('Yes, at higher optimization levels.', 'No optimizer changes meaning.'),
            ('Only where behavior is undefined.', 'An accepted program has no undefined behavior.'),
            ('No.', 'No flag, build mode, optimizer or engine changes what a program means.'),
        ],
        2,
    ),
    Q(
        'An example in the spec carries the comment `// refused: OWN-5`. What does it tell you?',
        [
            ('The one rule that program breaks.', 'Each refusal names exactly one rule and one site.'),
            ('A warning you may suppress.', 'A refused program is not accepted at all.'),
            ('One of several rules, picked arbitrarily.', 'Every refusal names a single rule.'),
        ],
        0,
    ),
]

CHAPTERS = {
    'budgets': [
        Q(
            '`bound steps 1000` wraps a loop that needs 5,000 iterations. What does the scope evaluate to?',
            [
                ('A failure only `isolate` can catch.', '`isolate` does not catch `OutOfTime` while that bound is current.'),
                ('`Error(OutOfTime)`.', 'The scope whose bound ran out catches it and returns it as a value.'),
                ('A run stop.', 'Running out of steps ends the scope, not the run.'),
            ],
            1,
        ),
        Q(
            'Does a deep call stack count against `bound bytes`?',
            [
                ('Yes, each frame is charged.', 'Charges cover allocations.'),
                ('No.', 'Charges exclude the call stack and host memory behind provider operations.'),
                ('Only frames entered inside the scope.', 'No frame is charged.'),
            ],
            1,
        ),
    ],
    'capabilities': [
        Q(
            'Code writes `Dir(fd: 3)` to make its own directory capability. What happens?',
            [
                ('Accepted; the first open fails.', 'The program never gets that far.'),
                ('Refused.', '`Dir` is opaque, so only an entry grant or a provider can make one.'),
                ('Accepted in tests only.', 'Tests follow the same rule.'),
            ],
            1,
        ),
    ],
    'CLIENT-SPEC': [
        Q(
            "A pulled unit's final event is malformed. How much of the unit becomes visible?",
            [
                ('Everything before the bad event.', 'A unit is never partly published.'),
                ('Everything; the bad event is skipped.', 'A malformed part rejects the unit.'),
                ('None of it.', 'The whole unit is validated before any of it is made visible.'),
            ],
            2,
        ),
    ],
    'cli': [
        Q(
            '`hirsel check --json` reports `checked_definitions: 40` and `rechecked: 0`. What happened?',
            [
                ('Nothing was checked, so errors may remain.', '40 definitions were checked, from cache.'),
                ('All 40 checks were reused.', '`rechecked` counts only the bodies recomputed on this request.'),
                ('The package has no bodies.', '`checked_definitions` counts them, cached or not.'),
            ],
            1,
        ),
    ],
    'compute': [
        Q(
            'A compute role is compromised. Can it move a Place to another host?',
            [
                ('Yes, with a valid worker credit.', 'No compute credential carries Place authority.'),
                ('Only Places on its own host.', 'It holds no claim authority for any Place.'),
                ('No.', 'Compute roles hold no `fleet@1` write credential and no Place claim authority.'),
            ],
            2,
        ),
    ],
    'core-crypto': [
        Q(
            '`ed25519.verify` is given a signature of the wrong length. What does it do?',
            [
                ('Returns `false`.', 'Every malformed input gives `false`, and no input makes the call fail.'),
                ('Fails with `Bounds`.', 'Verification never fails; it answers.'),
                ('Returns an error naming the bad field.', 'The answer does not say which check failed.'),
            ],
            0,
        ),
    ],
    'core': [
        Q(
            'A core function has a header and no body. Where is its contract?',
            [
                ('In its header and this chapter.', 'The implementation provides it, and nothing is inferred from a body.'),
                ("In the runtime's source code.", 'The contract is the header and the spec page.'),
                ('It has none until std wraps it.', 'It is an ordinary declaration with a provided body.'),
            ],
            0,
        ),
    ],
    'diagnostics': [
        Q(
            "A value is moved, then used. Where is the refusal's primary site?",
            [
                ('At the move.', 'The move appears as a secondary site.'),
                ('At the later use.', 'The primary site is the construct the rule is about, here the moved use.'),
                ('At the function header.', 'The site is the offending expression.'),
            ],
            1,
        ),
    ],
    'dtls': [
        Q(
            '`poll` has a datagram queued, but the output buffer lacks room for it. What happens?',
            [
                ('The datagram is dropped and counted.', 'Discards are for bad input, not for a full output buffer.'),
                ('A truncated datagram is sent.', 'A datagram is issued whole.'),
                ('`Capacity` is returned and the datagram stays queued.', 'Nothing is issued until there is room.'),
            ],
            2,
        ),
    ],
    'embed': [
        Q(
            "An iOS build's code reaches `Exec`. When is it refused?",
            [
                ('At build.', 'iOS has no `Exec` provider, and a program that reaches one is refused for that target.'),
                ('At the first spawn, as an error value.', 'The program is never built.'),
                ('Never; the call does nothing.', 'No capability is silently stubbed.'),
            ],
            0,
        ),
    ],
    'exec': [
        Q(
            'A `Proc` is dropped while its child still runs. What happens to the child?',
            [
                ('It keeps running, detached.', 'No child outlives its handle unreaped.'),
                ('The drop waits for it to exit.', 'The finalizer never waits.'),
                ("It is killed, and the run's supervisor reaps it.", 'The drop sends SIGKILL through the pidfd.'),
            ],
            2,
        ),
        Q(
            'What confines a child process started through `Exec`?',
            [
                ("The parent's capability grants.", 'Grants bind Hirsel code, and the child is native.'),
                ('Nothing.', 'A child is not contained; it can do what its OS user can.'),
                ("The parent's byte limit.", "Byte limits count the program's own allocations."),
            ],
            1,
        ),
    ],
    'failure': [
        Q(
            'Which of these ends without running cleanup?',
            [
                ('An `Error(e)` returned with `?`.', 'That is an ordinary return, and owners are cleaned.'),
                ('A failure caught by `isolate`.', 'A failure runs cleanup before it is observed.'),
                ('A run stop.', 'A run stop ends the whole run without cleanup.'),
            ],
            2,
        ),
        Q(
            "A closure pushes two items onto a caller's list, then fails inside `isolate`. What does the list hold?",
            [
                ('Both items.', '`isolate` catches the failure without undoing earlier mutations.'),
                ('Nothing: the list is rolled back.', '`isolate` is a catch, not a transaction.'),
                ('One item, depending on timing.', 'The outcome is the same on every run.'),
            ],
            0,
        ),
    ],
    'fleet': [
        Q(
            'A durable Place moves between hosts whose clocks disagree badly. Can both hosts serve it at once?',
            [
                ('Yes, until a lease expires.', 'Durable Places do not use leases for safety.'),
                ('No.', 'For a durable Place the clock is never part of the safety argument.'),
                ('Yes, if drift exceeds the configured bound.', 'That bound matters only for ephemeral workloads.'),
            ],
            1,
        ),
    ],
    'foreign': [
        Q(
            'A run is granted `Foreign[I]`. How much authority does the native archive behind `I` get?',
            [
                ('Only the capabilities passed in each call.', 'Native code is not confined to its arguments.'),
                ("The process's whole authority.", 'Hirsel trusts audited native code and does not contain it.'),
                ('None beyond its arguments.', 'That describes a contained module.'),
            ],
            1,
        ),
        Q(
            'Which foreign module keeps determinism, recording and replay?',
            [
                ('Any audited native archive.', 'Native code is outside all three.'),
                ('None.', 'One kind stays inside.'),
                ('A contained one.', 'It is pinned WebAssembly, run in the embedded engine and trusted with nothing.'),
            ],
            2,
        ),
    ],
    'http': [
        Q(
            "A handler's allocation fails with `Capacity` before the response commits. What does the client receive?",
            [
                ('A 500 with no detail.', 'That is the answer to a returned handler error.'),
                ('A 503.', 'A 503 needs the handler to isolate the work and answer itself.'),
                ('A closed connection, with no status.', 'A handler failure closes without a new status.'),
            ],
            2,
        ),
        Q(
            'Two pipelined requests arrive on one connection. When is the second one parsed?',
            [
                ('At once, on a second handler task.', 'At most one handler runs per connection.'),
                ('After the first response completes.', 'Following bytes are buffered, up to a limit, and parsed afterwards.'),
                ('Never; pipelining is refused.', 'It is allowed within the buffer limit.'),
            ],
            1,
        ),
    ],
    'language': [
        Q(
            'A `match` covers one variant only with a guarded arm, `V if g => …`. Is the `match` exhaustive?',
            [
                ('Yes: the variant has an arm.', 'The guard may be false.'),
                ('No.', 'A guarded arm never counts toward exhaustiveness.'),
                ('Yes, when the guard is true at run time.', 'Exhaustiveness is decided by the checker.'),
            ],
            1,
        ),
        Q(
            '`let x = 7` is followed by `takes_u32(x)`. What does the checker do?',
            [
                ('Infers `u32` from the later call.', 'No later use gives an expression its type.'),
                ('Refuses the literal.', '`7` has no expected type where it is written.'),
                ('Picks a default integer type.', 'There is no default; write `7u32` or annotate `x`.'),
            ],
            1,
        ),
    ],
    'launch': [
        Q(
            'The launcher starts a program in describe mode. Which capabilities does the program hold?',
            [
                ('Its usual grants, read-only.', 'There is no read-only form of a grant.'),
                ('`Stdout` only.', 'The response uses private launcher transport.'),
                ('None.', 'Selecting describe grants no capabilities.'),
            ],
            2,
        ),
    ],
    'memory': [
        Q(
            'A function stores its `Region` parameter in a struct field. What happens?',
            [
                ('Refused.', 'A `Region` can be passed as a parameter, never stored or returned.'),
                ('Accepted; the region lives as long as the struct.', 'A region ends with its block.'),
                ('Accepted; the field dangles after the block.', 'An accepted program has no dangling value.'),
            ],
            0,
        ),
    ],
    'moq': [
        Q(
            'The QUIC connection has no DATAGRAM support. What does MoQ setup do?',
            [
                ('Continues over streams only.', 'The profile requires datagrams.'),
                ('Refuses the connection.', 'Setup refuses when QUIC DATAGRAM is unavailable.'),
                ('Continues and drops datagram objects.', 'Nothing is silently dropped.'),
            ],
            1,
        ),
    ],
    'net': [
        Q(
            'Can two tasks hold the same `Socket` at once?',
            [
                ('Yes, by cloning the handle.', 'A `Socket` is move-only.'),
                ('Yes: any `send` value can be shared.', '`send` lets a value move to a task, not be shared.'),
                ('No.', 'A `Socket` is `send`, move-only and never `shareable`; `net.split` gives two halves to move separately.'),
            ],
            2,
        ),
    ],
    'ownership': [
        Q(
            'What does checking one function body read?',
            [
                ('The bodies of the functions it calls.', 'Only their declarations.'),
                ('Every caller of the function.', 'Callers are checked on their own.'),
                ('That body and the declarations it names.', 'Every rule that refuses a body is decided from those alone.'),
            ],
            2,
        ),
    ],
    'packages': [
        Q(
            'A dependency row leaves out `authority`. What may that package reach?',
            [
                ('Whatever your program was granted.', 'Grants do not flow to dependencies by default.'),
                ('Nothing.', 'Omitting the list gives an empty ceiling.'),
                ('Whatever its own manifest declares.', 'The ceiling is set by the row that depends on it.'),
            ],
            1,
        ),
        Q(
            'You edit a comment in a library and publish again. What changes?',
            [
                ('Nothing: comments are stripped.', 'The library root is taken over the source contents.'),
                ('The library root and every function revision.', 'Revisions name checked code.'),
                ('The library root; function revisions stay.', 'The root identifies source, and a revision ignores comments.'),
            ],
            2,
        ),
    ],
    'packing': [
        Q(
            'A Place loaded into a pack host and the same Place linked standalone: the same program?',
            [
                ('Yes.', 'Nothing about loading changes what a program means.'),
                ('No: loaded code skips some checks.', 'Both run the same checked code.'),
                ('No: loaded code shares its limits.', 'Each Place keeps its own limits and grants.'),
            ],
            0,
        ),
        Q(
            'Should a secret live in a pool shared by several Places?',
            [
                ('Yes: byte limits isolate them.', 'Limits bound memory and say nothing about side channels.'),
                ('Yes, if the code digests match.', 'A digest is identity, never authority.'),
                ('No.', "Places in one pool stay exposed to each other's speculative side channels."),
            ],
            2,
        ),
    ],
    'profiling': [
        Q(
            'Sampled `--mem` mode skips most allocations. How does it estimate totals?',
            [
                ('It reports only what it saw, as a lower bound.', 'It corrects for what it skipped.'),
                ('It weights each sample by the inverse of its inclusion probability.', 'Large allocations are likelier to be sampled, and the weight undoes that.'),
                ('It switches to exact mode after a miss.', 'Exact mode is a separate setting.'),
            ],
            1,
        ),
    ],
    'programs': [
        Q(
            '`code.describe` is given a closure. What happens?',
            [
                ("It captures the closure's environment.", 'A descriptor names code, and holds no data.'),
                ('Refused.', 'It accepts only the name of a top-level function.'),
                ('It returns `None`.', 'The refusal is at checking, not at run time.'),
            ],
            1,
        ),
        Q(
            'Code receives a `StaticFn` for a function that takes a `Dir`. What can it now do?',
            [
                ('Call it with a `Dir` it already holds.', 'A `StaticFn` grants no authority; the function takes its capabilities as arguments.'),
                ('Reach the directory the function was written for.', 'A descriptor carries no capability.'),
                ("Turn the descriptor's bytes into other functions.", 'Nothing turns bytes into a function.'),
            ],
            0,
        ),
    ],
    'provider-operations': [
        Q(
            'A test builds a `Net` with `provide.net`. How does the code under test tell it from a host grant?',
            [
                ('By its distinct type.', 'It has the ordinary `Net` type.'),
                ('It cannot.', 'Callers see nothing new: same type, same operations.'),
                ('Some operations refuse on a virtual `Net`.', 'It supports the same operations.'),
            ],
            1,
        ),
    ],
    'quic': [
        Q(
            '`drive` has output queued and a receive deadline pending. Which happens first?',
            [
                ('It receives until the deadline, then sends.', 'Output goes first.'),
                ('It sends, then waits to receive.', 'Queued output leaves before a receive wait.'),
                ('Whichever the socket reports ready first.', 'The order is fixed.'),
            ],
            1,
        ),
    ],
    'regex': [
        Q(
            'Pattern `a|ab` searches the text `ab`. Which match is returned?',
            [
                ('`ab`: the longest match wins.', 'That is POSIX leftmost-longest, which this engine does not use.'),
                ('`a`.', 'Matching is leftmost-first, and alternatives are preferred in order.'),
                ('Both, as two matches.', 'A search returns one match.'),
            ],
            1,
        ),
        Q(
            'The same search runs under one step bound with a warm cache, then a cold one. Must both finish?',
            [
                ('Yes: steps depend only on pattern and text.', "They also depend on the cache's contents."),
                ('No.', 'A warm cache saves the steps of building states, so one bound can pass one and stop the other.'),
                ('Yes: cache work is not counted.', 'Std code takes steps like any other code.'),
            ],
            1,
        ),
    ],
    'registry': [
        Q(
            'What does a client need in order to verify a release?',
            [
                ('A registry account.', 'Verification needs no identity.'),
                ('A local registry service.', 'The client reads static files.'),
                ('HTTPS GET on the static plane.', 'Everything needed to verify is published as static objects.'),
            ],
            2,
        ),
    ],
    'reserved': [
        Q(
            'A later version adds a feature reserved in this chapter. What happens to an accepted v1 program?',
            [
                ('Nothing.', 'v1 already guarantees what is needed for additions to change no accepted program.'),
                ('It may need a small migration.', 'That is what the reservations exist to prevent.'),
                ('It is accepted with warnings.', 'Its meaning and acceptance are unchanged.'),
            ],
            0,
        ),
    ],
    'rtp': [
        Q(
            'What does the `rtp` package need from the host?',
            [
                ('A clock and a UDP socket.', 'The caller supplies time and bytes.'),
                ('Randomness, for sequence numbers.', 'It needs no randomness.'),
                ('Nothing.', 'It is sans-IO: bytes, time and identities come in, and decisions come out.'),
            ],
            2,
        ),
    ],
    'sdk': [
        Q(
            'A call with an `optimistic` function is made while the client is `Ready`. When do subscribers see the draft?',
            [
                ('After the server commits.', 'The draft shows while the call is queued or in flight.'),
                ('Before `call` returns.', 'The function runs and changed subscriptions are notified before the call returns.'),
                ('When the call leaves the queue.', 'It does not wait for earlier work.'),
            ],
            1,
        ),
    ],
    'semantics': [
        Q(
            '`250u8 + 10u8`: what happens?',
            [
                ('It wraps to 4.', 'Wrapping is opt-in, through `int.wrapping_add`.'),
                ('It saturates at 255.', 'Saturating is opt-in, through `int.saturating_add`.'),
                ('It fails with `Overflow`.', '`+` fails when the result does not fit.'),
            ],
            2,
        ),
        Q(
            'One program is built with Cranelift and again with LLVM. May the two builds take different step counts?',
            [
                ('Yes.', 'Determinism is per build; across builds, step counts and exact charges may vary.'),
                ("No: steps are part of the program's meaning.", 'The result is fixed, and the count of steps is not.'),
                ('Only when the program uses floats.', 'It can vary for any program.'),
            ],
            0,
        ),
    ],
    'settings': [
        Q(
            'A setting is assigned a value above its legal range. What does the owner do?',
            [
                ('Clamps it to the maximum.', 'The owner never clamps a request.'),
                ('Uses the default and warns.', 'The configuration is accepted whole or refused.'),
                ('Refuses the configuration.', 'An out-of-range value refuses before use.'),
            ],
            2,
        ),
        Q(
            'One field is assigned twice at the same level, both times to the same value. Accepted?',
            [
                ('Yes: the values agree.', 'Agreement does not help.'),
                ('No.', 'Assigning a field twice at one level refuses even when both values agree.'),
                ('Yes, the second assignment wins.', 'There is no override order within a level.'),
            ],
            1,
        ),
    ],
    'sframe': [
        Q(
            'A receive key is removed, then installed again. What happens to its replay window?',
            [
                ('It resumes at the old highest counter.', 'The window went with the key.'),
                ('It starts empty.', 'Removing a key discards its window.'),
                ("It is shared with the sender's other keys.", 'Each receiving key has its own window.'),
            ],
            1,
        ),
    ],
    'sfu_cascade': [
        Q(
            "A revoke has completed. May any node still route that participant's media at the fenced epoch?",
            [
                ('Yes, until its link lease expires.', 'Once the revoke completes, no node routes it.'),
                ('Only the home node.', 'The rule covers the home as well.'),
                ('No.', 'A completed revoke covers every node in the room.'),
            ],
            2,
        ),
    ],
    'syntax': [
        Q(
            'A line ends with `a +` and the next line is `b`. One statement or two?',
            [
                ('Two: a newline ends a statement.', 'Only a complete statement ends at a newline.'),
                ('One.', 'While an operand is missing, a newline is whitespace.'),
                ('An error: a semicolon is missing.', 'Hirsel inserts no semicolons and needs none here.'),
            ],
            1,
        ),
        Q(
            'A comment contains a Unicode bidirectional control character. Is the source accepted?',
            [
                ('Yes: comments are not checked.', 'This rule covers comments too.'),
                ('No.', 'Bidi controls are refused everywhere; a string escape can denote one.'),
                ('Yes, with a warning.', 'It is a refusal.'),
            ],
            1,
        ),
    ],
    'tasks': [
        Q(
            'Can a spawned task outlive the task that spawned it?',
            [
                ('Yes, if its handle is dropped.', 'The spawner cannot end until its handles are cleaned.'),
                ('Yes, when it holds only `send` values.', 'What it holds does not change its lifetime.'),
                ('No.', 'A handle stays in its spawner, and a task ends only after cleaning its handles.'),
            ],
            2,
        ),
        Q(
            'A `List` is passed to `task.spawn_unit`. Where is its memory charged?',
            [
                ('To the sender; the unit reads it in place.', 'A unit shares no mutable memory.'),
                ('In the unit, as a copy.', '`List` and `String` cross as copies charged where they arrive.'),
                ('Nowhere: the transfer is free.', 'The copy is an allocation like any other.'),
            ],
            1,
        ),
    ],
    'tls': [
        Q(
            'What can code learn about the bytes inside a `Secret` it holds?',
            [
                ('Their length.', 'No operation returns the length.'),
                ('A plain hash, for logging.', 'No operation returns an unkeyed digest.'),
                ('Nothing.', 'No operation returns the bytes, their length, a digest or a comparison.'),
            ],
            2,
        ),
    ],
    'turn': [
        Q(
            'A client on the direct TCP listener sends a PROXY header naming another address. Which address does the relay use?',
            [
                ('The one in the PROXY header.', 'That listener reads no PROXY header.'),
                ("The accepted connection's own.", "A direct TCP listener uses the accepted connection's addresses."),
                ('Neither; the stream is closed.', ''),
            ],
            1,
        ),
    ],
    'unicode': [
        Q(
            'Could `char.is_letter` give a different answer on another host or engine?',
            [
                ("Yes: it uses the host's Unicode tables.", 'The tables are pinned in std.'),
                ('Yes, between debug and release.', 'Optimization level does not change it.'),
                ('No.', 'Every answer depends on its argument and Unicode 18.0.0 alone.'),
            ],
            2,
        ),
    ],
    'webrtc': [
        Q(
            'A QUIC packet arrives on the media port. What does `classify` do with it?',
            [
                ('Hands it to a QUIC endpoint.', 'The media port admits no QUIC.'),
                ('Drops it and counts it.', 'The port admits only STUN, DTLS, RTP and RTCP.'),
                ('Closes the session.', 'One stray packet affects only a counter.'),
            ],
            1,
        ),
    ],
    'webtransport': [
        Q(
            '`browser_identity` is asked for a certificate valid for three weeks. What happens?',
            [
                ('It is issued; browsers will warn.', 'Nothing is issued.'),
                ('It is issued for two weeks instead.', 'The request is not adjusted.'),
                ('Rejected with `Lifetime`, before a key is made.', 'Browsers cap hash-pinned certificates at two weeks.'),
            ],
            2,
        ),
    ],
}


# ---------- ids and laws ----------

def qid(surface: str, key: str, q: Q) -> str:
    return f"{surface}-{key}-{hashlib.sha256(q.q.encode('utf-8')).hexdigest()[:8]}"


def words(s: str) -> int:
    return len(s.replace("`", "").split())


def laws(trails: dict[str, list[str]] | None = None) -> list[str]:
    trails = trails or HOME_TRAILS
    errs: list[str] = []
    stops = [s for t in trails.values() for s in t]

    def one(where: str, q: Q, n_opts: tuple[int, int]) -> None:
        if words(q.q) > 25:
            errs.append(f"{where}: question over 25 words")
        if not n_opts[0] <= len(q.o) <= n_opts[1]:
            errs.append(f"{where}: {len(q.o)} options, want {n_opts[0]}-{n_opts[1]}")
        if not 0 <= q.c < len(q.o):
            errs.append(f"{where}: correct index {q.c} out of range")
            return
        if not q.o[q.c][1]:
            errs.append(f"{where}: the right option has no why")
        for text, why in q.o:
            if words(text) > 12:
                errs.append(f"{where}: option over 12 words: {text!r}")
            if words(why) > 30:
                errs.append(f"{where}: why over 30 words: {why!r}")
        for s in [q.q, *(x for pair in q.o for x in pair)]:
            if s.count("`") % 2:
                errs.append(f"{where}: unbalanced backtick in {s!r}")
        if len({t for t, _ in q.o}) != len(q.o):
            errs.append(f"{where}: two options read the same")

    def spread(where: str, qs: list[Q]) -> None:
        for pos in range(4):
            n = sum(q.c == pos for q in qs)
            if n * 2 > len(qs):
                errs.append(f"{where}: option {pos + 1} is right in {n} of {len(qs)} questions (over half)")

    if sorted(HOME) != sorted(stops):
        errs.append(f"HOME: want exactly one question per stop; missing {sorted(set(stops) - set(HOME))}, extra {sorted(set(HOME) - set(stops))}")
    for stop, q in HOME.items():
        one(f"home:{stop}", q, (3, 4))
    for t, ss in trails.items():
        spread(f"home trail {t}", [HOME[s] for s in ss if s in HOME])

    docs_pages = {f"docs:{k}": v for k, v in DOCS.items()}
    docs_pages["std"] = STD
    docs_pages["spec-index"] = SPEC_INDEX
    docs_pages.update({f"spec:{k}": v for k, v in CHAPTERS.items()})
    guide_slugs = {r.slug for r in GUIDES if r.kind == "guide"}
    for slug in DOCS:
        if slug not in guide_slugs:
            errs.append(f"DOCS: no docs guide has the slug {slug!r} (tools/site_routes.py GUIDES)")
    for where, qs in docs_pages.items():
        if not 1 <= len(qs) <= 4:
            errs.append(f"{where}: {len(qs)} questions, want 1-4")
        for q in qs:
            one(where, q, (3, 4))
        if len(qs) >= 3:
            spread(where, qs)
    spread("all docs", [q for qs in docs_pages.values() for q in qs])

    ids = [qid("home", s, q) for s, q in HOME.items()]
    ids += [qid("docs", k, q) for k, qs in DOCS.items() for q in qs]
    ids += [qid("std", "std", q) for q in STD] + [qid("spec-index", "spec-index", q) for q in SPEC_INDEX]
    ids += [qid("spec", k, q) for k, qs in CHAPTERS.items() for q in qs]
    if len(ids) != len(set(ids)):
        errs.append("ids: two questions share an id")
    return errs


# ---------- CLI command table, release catalog & internal-link gates ----------

ROOT = Path(__file__).resolve().parents[1]
LIVE_ROUTES = frozenset({
    "/healthz",
    "/datastar/datastar-rocket.js",
    "/datastar/register.js",
    "/_ds/check",
    "/_ds/release",
    "/_ds/theme",
})
SHELL_LANGS = frozenset({"sh", "bash", "shell", "zsh", "console", ""})
CLI_ENTRY_RE = re.compile(
    r'"([a-z0-9][a-z0-9 -]*)"\s*,\s*(?:"(?:\\.|[^"\\])*"\s*)+,\s*(?:"(?:\\.|[^"\\])*"\s*)+;\s*([^;]+);',
    re.S,
)
FENCE_RE = re.compile(r"^\s*(`{3,}|~{3,})(.*)$")
INLINE_CODE_RE = re.compile(r"(?<!`)(?P<ticks>`+)(?!`)(?P<code>[^\n]+?)(?<!`)(?P=ticks)(?!`)")
CLI_STATUS_RE = re.compile(r" \((planned|historical)\)(?=$|[^\w])")
DOC_REF_STATUS_RE = re.compile(
    r"(?P<marker>[ \t]*<!--\s*doc-ref:\s*(?P<status>planned|historical)\s*-->)"
    r"(?: \((?P=status)\))?"
)
RETIRED_CLI_RE = re.compile(r"\bhirsel(?:[ \t]+(?:primer|replay)\b|\.toml\b)")
RETIRED_CLI_MAIN_RE = re.compile(r"\bhirsel(?:[ \t]+primer\b|[ \t]+replay(?=[ \t]+[^\n`]*\.hrt\b)|\.toml\b)")
PLACEHOLDER_RE = re.compile(r"^(?:<.*>|\.\.\.|…|[A-Z][A-Z0-9_-]*|\$[A-Za-z_][A-Za-z0-9_]*)$")


def load_cli_commands(hirsel_repo: Path) -> tuple[set[tuple[str, ...]], set[tuple[str, ...]]]:
    cli_rs = hirsel_repo / "crates" / "hirsel-cli-args" / "src" / "lib.rs"
    if not cli_rs.is_file():
        raise ValueError(f"missing CLI command table: {cli_rs}")
    text = cli_rs.read_text(encoding="utf-8")
    start = text.find("commands! {")
    if start == -1:
        raise ValueError(f"{cli_rs}: missing `commands! {{` block")
    end = text.find("\n}", start)
    if end == -1:
        raise ValueError(f"{cli_rs}: unterminated `commands! {{` block")
    block = text[start:end]
    valid: set[tuple[str, ...]] = set()
    namespaces: set[tuple[str, ...]] = set()
    for match in CLI_ENTRY_RE.finditer(block):
        path = tuple(match.group(1).split())
        body = match.group(2)
        if re.search(r"\bNamespace\s*:", body):
            namespaces.add(path)
        else:
            valid.add(path)
    if not valid:
        raise ValueError(f"{cli_rs}: parsed zero CLI commands")
    return valid, namespaces


def _split_shell_segments(line: str) -> list[str]:
    out: list[str] = []
    cur: list[str] = []
    quote: str | None = None
    i = 0
    n = len(line)
    while i < n:
        ch = line[i]
        if quote:
            cur.append(ch)
            if ch == "\\" and quote == '"' and i + 1 < n:
                cur.append(line[i + 1])
                i += 2
                continue
            if ch == quote:
                quote = None
            i += 1
            continue
        if ch in ("'", '"'):
            quote = ch
            cur.append(ch)
            i += 1
            continue
        if ch == "#" and (i == 0 or line[i - 1].isspace()):
            break
        if ch in (";", "|") or (ch == "&" and i + 1 < n and line[i + 1] == "&"):
            out.append("".join(cur).strip())
            cur = []
            i += 2 if (ch in ("|", "&") and i + 1 < n and line[i + 1] == ch) else 1
            continue
        cur.append(ch)
        i += 1
    tail = "".join(cur).strip()
    if tail:
        out.append(tail)
    return out


def render_cli_status(text: str) -> str:
    """Expose explicit doc-ref status in published prose, keeping the source marker."""
    parts: list[str] = []
    start = 0
    for span in INLINE_CODE_RE.finditer(text):
        code = span["code"]
        if not (code.lstrip().startswith("hirsel ") or RETIRED_CLI_RE.search(code)):
            continue
        if marker := DOC_REF_STATUS_RE.match(text, span.end()):
            parts.append(text[start:span.end()])
            parts.append(f" ({marker['status']}){marker['marker']}")
            start = marker.end()
    parts.append(text[start:])
    return "".join(parts)


def _record_hirsel_invocation(
    where: str,
    raw: str,
    children: dict[tuple[str, ...], set[str]],
    namespaces: set[tuple[str, ...]],
    commands: dict[tuple[str, ...], str],
    errs: list[str],
    *,
    inline: bool = False,
) -> None:
    try:
        tokens = shlex.split(raw)
    except ValueError:
        tokens = raw.split()
    while tokens and (tokens[0] in ("$", "env") or re.match(r"[A-Za-z_]\w*=", tokens[0])):
        tokens.pop(0)
    if not tokens or tokens[0] != "hirsel" or len(tokens) == 1:
        return
    rest = tokens[1:]
    first = rest[0]
    if first.startswith("-") or PLACEHOLDER_RE.fullmatch(first):
        return
    if inline and not re.fullmatch(r"[a-z0-9][a-z0-9-]*", first):
        return  # Domain strings such as `hirsel secret.wrap 2` are data.
    path: tuple[str, ...] = ()
    for word in rest:
        choices = children.get(path, set())
        if word in choices:
            path += (word,)
        else:
            break
    alternatives = rest[len(path)].split("|") if path in namespaces and len(rest) > len(path) else []
    if not path:
        errs.append(f"{where}: unknown hirsel command {raw!r}")
    elif len(alternatives) > 1 and all(a in children.get(path, set()) for a in alternatives):
        for a in alternatives:
            commands.setdefault(path + (a,), where)
    elif path in namespaces and len(rest) > len(path) and not (
        rest[len(path)].startswith(("-", "["))
        or PLACEHOLDER_RE.fullmatch(rest[len(path)])
        or (inline and rest[len(path)].isdigit())
    ):
        invalid = " ".join(rest[:len(path) + 1])
        errs.append(f"{where}: invalid subcommand {invalid!r} in {raw!r}")
    else:
        commands.setdefault(path, where)


# Current copy may cite the old embedded primer as a fallback for installations
# without the signed sidecar. Unqualified instructions send readers to stale docs.
LEGACY_PRIMER = re.compile(r"\bhirsel explain primer\b")
PRIMER_FALLBACK = re.compile(
    r"or `hirsel explain primer` without the bundle|"
    r"On earlier releases without `hirsel docs`, run `hirsel explain primer` offline"
)
STALE_AGENT_COPY = re.compile(
    r"\bhirsel laws check\b|\bresult\.diagnostics\b|"
    r"places\.ensure_from\(\s*p,\s*child_key,\s*fork_at,\s*seed\s*\)"
)


def check_agent_line(where: str, line: str) -> list[str]:
    stale = list(STALE_AGENT_COPY.finditer(line))
    stale += list(LEGACY_PRIMER.finditer(PRIMER_FALLBACK.sub("", line)))
    return [f"{where}: stale agent instruction {match[0]!r}" for match in stale]


def check_agent_budgets(out_dir: Path) -> list[str]:
    errors = []
    for name, limit in (("llms.txt", 7_000), ("llms-full.txt", 45_000)):
        path = out_dir / name
        if not path.is_file():
            errors.append(f"{name}: missing agent document")
        elif (size := path.stat().st_size) > limit:
            errors.append(f"{name}: {size} bytes exceeds {limit}")
    return errors


def check_site_cli_commands(out_dir: Path, site_data: dict[str, Any], hirsel_repo: Path, hirsel: str) -> list[str]:
    valid, namespaces = load_cli_commands(hirsel_repo)
    children: dict[tuple[str, ...], set[str]] = {}
    for path in valid | namespaces:
        children.setdefault(path[:-1], set()).add(path[-1])
    errs: list[str] = []
    commands: dict[tuple[str, ...], str] = {}

    current = site_data.get("ref_name") == "main"
    retired_re = RETIRED_CLI_MAIN_RE if ("replay",) in valid else RETIRED_CLI_RE

    def check_retired(where: str, text: str) -> bool:
        retired = [m[0] for m in retired_re.finditer(text)]
        errs.extend(f"{where}: retired Hirsel spelling {value!r} in current copy" for value in retired)
        return bool(retired)

    def check_code_line(where: str, line: str, shell: bool) -> None:
        if not check_retired(where, line) and shell:
            for seg in _split_shell_segments(line):
                _record_hirsel_invocation(where, seg, children, namespaces, commands, errs)

    def check_inline(where: str, text: str, status: str | None = None) -> None:
        if status:
            if current and status == "planned":
                known: dict[tuple[str, ...], str] = {}
                _record_hirsel_invocation(where, text, children, namespaces, known, [], inline=True)
                if known.keys() & valid:
                    errs.append(f"{where}: shipped command marked planned: {text!r}")
            return
        if not check_retired(where, text):
            _record_hirsel_invocation(where, text, children, namespaces, commands, errs, inline=True)

    def inline_status(line: str, end: int) -> str | None:
        if status := CLI_STATUS_RE.match(line, end):
            return status[1]
        if marker := DOC_REF_STATUS_RE.match(line, end):
            return marker["status"]
        return None

    if current:
        # The server renders template copy at request time, outside site-data.json.
        for template in sorted((ROOT / "src").glob("*.hirsel")):
            for number, line in enumerate(template.read_text(encoding="utf-8").splitlines(), 1):
                where = f"{template.name}:{number}"
                errs.extend(check_agent_line(where, line))
                for span in INLINE_CODE_RE.finditer(line):
                    if status := inline_status(line, span.end()):
                        check_inline(where, span["code"], status)

    def walk(node: Any, where: str, *, status: str | None = None) -> None:
        if isinstance(node, dict):
            if "lang_label" in node and isinstance(node.get("lines"), list):
                shell = node["lang_label"].lower() in SHELL_LANGS and not node.get("is_output")
                for idx, line in enumerate(node["lines"], 1):
                    check_code_line(f"{where}:{idx}", "".join(sp["text"] for sp in line["spans"]), shell)
                return
            if node.get("kind") in {"code", "code_w"} and isinstance(node.get("text"), str):
                check_inline(where, node["text"], status)
            elif node.get("kind") == "text" and isinstance(node.get("text"), str):
                check_retired(where, node["text"])
            for key, value in node.items():
                walk(value, f"{where}.{key}")
        elif isinstance(node, list):
            for idx, item in enumerate(node):
                following = node[idx + 1] if idx + 1 < len(node) else None
                status = None
                if isinstance(following, dict) and following.get("kind") == "text":
                    status = inline_status(following["text"], 0)
                label = item.get("route", idx) if isinstance(item, dict) else idx
                walk(item, f"{where}[{label}]", status=status)

    walk(site_data, "site-data.json")

    editions_dir = ROOT / "editions"
    frozen_prefixes = tuple(
        f"docs/{d.name}/" for d in editions_dir.iterdir() if d.is_dir()
    ) if editions_dir.is_dir() else ()
    for path in sorted([*out_dir.rglob("*.md"), *out_dir.glob("llms*.txt")]):
        rel_posix = path.relative_to(out_dir).as_posix()
        if any(rel_posix.startswith(prefix) for prefix in frozen_prefixes):
            continue
        fence = ""
        shell = False
        for line_num, line in enumerate(path.read_text(encoding="utf-8").splitlines(), 1):
            where = f"{path.relative_to(out_dir)}:{line_num}"
            if current:
                errs.extend(check_agent_line(where, line))
            if match := FENCE_RE.match(line):
                mark, info = match.groups()
                if not fence:
                    fence = mark
                    lang, *attrs = info.split() or [""]
                    shell = lang.lower() in SHELL_LANGS and "output" not in attrs
                elif mark[0] == fence[0] and len(mark) >= len(fence) and not info.strip():
                    fence = ""
                continue
            if fence:
                check_code_line(where, line, shell)
                continue
            for match in INLINE_CODE_RE.finditer(line):
                check_inline(where, match["code"], inline_status(line, match.end()))
            check_retired(where, INLINE_CODE_RE.sub("", line))

    if not commands:
        return errs + ["CLI help: the built site serves no current Hirsel command paths"]
    # When docs track `main` against an older installed release binary, commands newly added in
    # `main`'s `crates/hirsel-cli-args/src/lib.rs` (absent from the installed binary's tag) are
    # already verified against the source command table; only commands expected in the installed
    # release binary must pass `--help`.
    release_paths: set[tuple[str, ...]] | None = None
    tracking_main = site_data.get("ref_name") == "main" and (hirsel_repo / ".git").exists()
    if tracking_main:
        ver = subprocess.run([hirsel, "--version"], capture_output=True, text=True)
        m_ver = re.match(r"hirsel\s+(\S+)", ver.stdout.strip()) if ver.returncode == 0 else None
        if m_ver:
            rel_tag = f"v{m_ver.group(1)}"
            show = subprocess.run(
                ["git", "show", f"{rel_tag}:crates/hirsel-cli-args/src/lib.rs"],
                cwd=hirsel_repo, capture_output=True, text=True,
            )
            if show.returncode == 0:
                start = show.stdout.find("commands! {")
                end = show.stdout.find("\n}", start) if start != -1 else -1
                if start != -1 and end != -1:
                    release_paths = {
                        tuple(m.group(1).split())
                        for m in CLI_ENTRY_RE.finditer(show.stdout[start:end])
                    }
    main_only = 0
    for path, where in sorted(commands.items()):
        # Only tokens in the CLI command table become arguments. Sample arguments and
        # shell syntax are never forwarded, and the subprocess never starts a shell.
        try:
            result = subprocess.run([hirsel, *path, "--help"], capture_output=True, text=True)
        except OSError as error:
            return errs + [f"CLI help: cannot run {hirsel}: {error}"]
        if result.returncode:
            if tracking_main and (release_paths is None or path not in release_paths):
                main_only += 1
                continue
            detail = (result.stderr or result.stdout).strip()
            errs.append(f"{where}: hirsel {' '.join(path)} --help exited {result.returncode}: {detail}")
    if not errs:
        extra = f" (+ {main_only} post-release main-only)" if main_only else ""
        print(f"site_checks: released CLI help passed for {len(commands) - main_only} distinct command paths{extra}")
    return errs


def page_ids(page: dict[str, Any], std_page: dict[str, Any]) -> set[str]:
    """The ids a docs page renders: block and card ids, operation rows and the std index's
    generated sections."""
    ids: set[str] = set()

    def walk(node: Any) -> None:
        if isinstance(node, dict):
            if node.get("kind") in ("heading", "rule", "anchor") and node.get("id"):
                ids.add(node["id"])
            if node.get("kind") == "nav_cards":
                ids.update(c["extra"] for c in node.get("cards", []) if c.get("extra"))
            for v in node.values():
                walk(v)
        elif isinstance(node, list):
            for v in node:
                walk(v)

    walk(page.get("blocks", []))
    ids.update(f"op-{op['name']}" for op in page.get("ops", []))
    if page.get("ops"):
        ids.add("operations")
    if page.get("route") == "/docs/std/":
        ids.update({"modules", "related", "inspect"})
        ids.update(m["anchor"] for m in std_page.get("modules", []))
    return ids


# Fragments the Hirsel docs at the pinned ref name but no longer define (renamed headings or a
# bold label without an anchor). Verified by hand against the sources at cac38d2b; any other
# fragment miss fails the build.
# hirsel.ai/html@2 `html.id` grammar; `blocks.set_id_safe` silently skips anything else.
HTML_ID_RE = re.compile(r"[A-Za-z][A-Za-z0-9_.:-]*")

def check_internal_hrefs(out_dir: Path, site_data: dict[str, Any]) -> list[str]:
    """Every internal href in site-data.json names a route, a built file or a live endpoint,
    and every fragment into a docs page names an id that page renders."""
    pages = {p["route"]: p for p in site_data.get("doc_pages", [])}
    ids = {route: page_ids(p, site_data.get("std_page", {})) for route, p in pages.items()}
    errs_ids = [f"{route}: id {i!r} is not an html@2 id; the renderer would drop it"
                for route, page_ids_ in ids.items() for i in sorted(page_ids_) if not HTML_ID_RE.fullmatch(i)]
    valid_paths: set[str] = {
        "/",
        "/gallery/",
        "/blog/",
        "/releases/",
        *pages,
        *LIVE_ROUTES,
        "/releases/v2/channels.json",
        "/releases/v2/keys.json",
    }
    for gp in site_data.get("gallery_pages", []):
        valid_paths.add(f"/gallery/{gp['slug']}/")
    valid_paths.update(tour_routes())
    for bp in site_data.get("blog_posts", []):
        valid_paths.add(f"/blog/{bp['slug']}/")
    for row in site_data.get("releases", {}).get("rows", []):
        if row.get("has_record"):
            valid_paths.add(f"/releases/v2/tags/{row['tag']}.json")
    for fp in out_dir.rglob("*"):
        if not fp.is_file():
            continue
        rel = fp.relative_to(out_dir).as_posix()
        if rel in ("_headers", "data/site-data.json"):
            continue
        valid_paths.add("/" + rel)
        if rel == "index.html" or rel.endswith("/index.html"):
            valid_paths.add("/" + rel[: -len("index.html")])

    errs: list[str] = errs_ids

    def check_url(where: str, raw: str, here: str) -> None:
        if not raw or raw.startswith("mailto:") or raw.startswith("//"):
            return
        parsed = urlsplit(raw)
        if raw.startswith("#"):
            target = here
        elif parsed.scheme in ("http", "https"):
            if parsed.netloc not in ("hirsel.ai", "www.hirsel.ai"):
                return
            target = parsed.path or "/"
        elif parsed.scheme:
            return
        elif raw.startswith("/"):
            target = parsed.path or "/"
        else:
            errs.append(f"{where}: non-root-relative internal href {raw!r}")
            return
        if not target:
            return
        if target not in valid_paths:
            errs.append(f"{where}: unresolved internal href {raw!r} (path {target!r})")
        elif parsed.fragment and target in ids and parsed.fragment not in ids[target]:
            errs.append(f"{where}: {raw!r} names no id on {target}")

    def walk(node: Any, path: str, here: str) -> None:
        if isinstance(node, dict):
            for key in ("href", "url", "enter_href", "demo_href", "css_href", "js_href", "src", "src_dark"):
                val = node.get(key)
                if isinstance(val, str) and val:
                    check_url(f"{path}.{key}", val, here)
            if node.get("name") == "href" and isinstance(node.get("value"), str):
                check_url(f"{path}.href", node["value"], here)
            for k, v in node.items():
                walk(v, f"{path}.{k}", here)
        elif isinstance(node, list):
            for idx, item in enumerate(node):
                walk(item, f"{path}[{idx}]", here)

    for key, value in site_data.items():
        if key == "doc_pages":
            for idx, page in enumerate(value):
                walk(page, f"site_data.doc_pages[{idx}]({page['route']})", page["route"])
                for t in page.get("toc", []):
                    if t["anchor"] not in ids[page["route"]]:
                        errs.append(f"{page['route']}: contents entry #{t['anchor']} names no id")
        else:
            walk(value, f"site_data.{key}", "")
    return errs


DEAD_GITHUB_LINK_PATTERNS = (
    (
        re.compile(r"https://github\.com/hirsel-lang/hirsel/(?:tree|blob)/[^/\s\"'<>)\]]+/core/programs/(?:mcp|postgres)(?:$|[/?#\"'<>)\]\s])"),
        "stale moved monorepo path (use standalone hirsel-lang/mcp or hirsel-lang/postgres repo)",
    ),
    (
        re.compile(r"https://github\.com/hirsel-lang/(?:dns|nats|redis|websocket)(?:$|[/?#\"'<>)\]\s])"),
        "nonexistent hirsel-lang GitHub repository (404)",
    ),
)


def check_external_github_links(site_data: dict[str, Any] | None = None) -> list[str]:
    errs: list[str] = []

    def scan_text(where: str, text: str) -> None:
        for pat, reason in DEAD_GITHUB_LINK_PATTERNS:
            for m in pat.finditer(text):
                matched = m.group(0).rstrip("\"'<>)] ")
                errs.append(f"{where}: {reason}: {matched}")

    content_root = ROOT / "content"
    if content_root.is_dir():
        for fp in sorted(content_root.rglob("*")):
            if fp.is_file() and fp.suffix in (".md", ".html"):
                rel = fp.relative_to(ROOT).as_posix()
                scan_text(rel, fp.read_text(encoding="utf-8", errors="ignore"))

    if site_data is not None:
        def walk(node: Any, path: str) -> None:
            if isinstance(node, dict):
                for key in ("href", "url", "enter_href", "demo_href"):
                    val = node.get(key)
                    if isinstance(val, str) and "github.com/hirsel-lang/" in val:
                        scan_text(f"{path}.{key}", val)
                if node.get("name") == "href" and isinstance(node.get("value"), str):
                    if "github.com/hirsel-lang/" in node["value"]:
                        scan_text(f"{path}.href", node["value"])
                for k, v in node.items():
                    walk(v, f"{path}.{k}")
            elif isinstance(node, list):
                for idx, item in enumerate(node):
                    walk(item, f"{path}[{idx}]")

        walk(site_data, "site_data")

    return errs


GALLERY_HELD = re.compile(r"/gallery/(?:(?:glass|ramshoot)[a-z0-9-]*|js)(?:/|$)|#(?:glass|ramshoot|js$)", re.I)


def expected_sitemap(ref: str) -> set[str]:
    """The public URL set, from the route manifest and the content directories."""
    man = site_routes.manifest(ref)
    urls = {"/", "/gallery/", "/blog/", "/releases/", "/llms.txt", "/llms-full.txt", "/install.sh",
            site_profiler.ROUTE, *tour_routes()}
    urls |= {r.route for r in man.routes} | set(man.group_routes()) | {r.alt for r in man.alternates()}
    for post in (ROOT / "content" / "blog").glob("*.md"):
        urls |= {f"/blog/{post.stem}/", f"/blog/{post.stem}.md"}
    for page in (ROOT / "content" / "gallery").glob("*/page.html"):
        urls.add(f"/gallery/{page.parent.name}/")
    return {f"https://hirsel.ai{u}" for u in urls}


def check_sitemap(out_dir: Path, site_data: dict[str, Any]) -> list[str]:
    errs: list[str] = []
    sitemap_path = out_dir / "sitemap.xml"
    if not sitemap_path.is_file():
        return [f"missing {sitemap_path}"]
    try:
        tree = ET.parse(sitemap_path)
    except ET.ParseError as err:
        return [f"invalid XML in {sitemap_path}: {err}"]
    root = tree.getroot()
    ns = "http://www.sitemaps.org/schemas/sitemap/0.9"
    if root.tag != f"{{{ns}}}urlset":
        errs.append(f"sitemap.xml unexpected root element {root.tag!r}")
        return errs
    locs: list[str] = []
    for url_el in root.findall(f"{{{ns}}}url"):
        loc_el = url_el.find(f"{{{ns}}}loc")
        if loc_el is None or not (loc_el.text and loc_el.text.strip()):
            errs.append("sitemap.xml contains <url> without <loc>")
            continue
        locs.append(loc_el.text.strip())
    if len(locs) != len(set(locs)):
        errs.append("sitemap.xml contains duplicate <loc> entries")
    want = expected_sitemap(site_data["ref_name"])
    got = set(locs)
    for loc in sorted(got - want):
        errs.append(f"sitemap.xml lists {loc!r}, which is no public route")
    for loc in sorted(want - got):
        errs.append(f"sitemap.xml is missing {loc!r}")
    for loc in sorted(got):
        if "/404" in loc or "/_ds/" in loc or GALLERY_HELD.search(loc):
            errs.append(f"sitemap.xml lists a held or non-page URL {loc!r}")
    robots_path = out_dir / "robots.txt"
    if not robots_path.is_file():
        errs.append(f"missing {robots_path}")
    elif "Sitemap: https://hirsel.ai/sitemap.xml" not in robots_path.read_text(encoding="utf-8"):
        errs.append("robots.txt missing `Sitemap: https://hirsel.ai/sitemap.xml`")
    return errs


def check_alternates(out_dir: Path, site_data: dict[str, Any]) -> list[str]:
    """Every present route's Markdown alternate is on disk, the three published names among them."""
    man = site_routes.manifest(site_data["ref_name"])
    errs = [f"missing Markdown alternate {r.alt} for {r.route}" for r in man.alternates() if not (out_dir / r.alt.lstrip("/")).is_file()]
    for kept in ("primer.md", "cookbook.md", "api-index.md"):
        if not (out_dir / kept).is_file():
            errs.append(f"missing published alternate /{kept}")
    return errs


def check_release_catalog_consistency() -> list[str]:
    errs: list[str] = []
    hist_path = ROOT / "releases" / "history.json"
    history = json.loads(hist_path.read_text(encoding="utf-8"))
    if not history:
        errs.append("releases/history.json is empty")
    pages_path = ROOT / "src" / "pages.hirsel"
    if pages_path.is_file():
        pages_src = pages_path.read_text(encoding="utf-8")
        if "softwareVersion" not in pages_src or "software_version_from_tag" not in pages_src:
            errs.append("src/pages.hirsel missing dynamic JSON-LD softwareVersion derived from data.releases.latest_tag")
        if '"0.4.1-pre"' in pages_src:
            errs.append("src/pages.hirsel contains hardcoded stale version 0.4.1-pre")
    return errs


TOUR_ORIGIN = "https://play.hirsel.ai"
CURRICULUM = ROOT / "play" / "curriculum.json"


def tour_routes() -> list[str]:
    chapters = json.loads(CURRICULUM.read_text(encoding="utf-8"))["chapters"]
    return ["/tour/"] + [f"/tour/{ch['id']}/" for ch in chapters]


def header_rules(text: str) -> list[tuple[str, list[tuple[str, str]]]]:
    """A `_headers` file as src/site.hirsel parse_rules reads it: (pattern, [(name, value)])."""
    rules: list[tuple[str, list[tuple[str, str]]]] = []
    for line in text.splitlines():
        trimmed = line.strip()
        if not trimmed or trimmed.startswith("#"):
            continue
        if not line.startswith((" ", "\t")):
            rules.append((trimmed, []))
        elif rules and ":" in trimmed:
            name, value = trimmed.split(":", 1)
            rules[-1][1].append((name.strip(), value.strip()))
    return rules


def csp_rules(text: str) -> list[tuple[str, str]]:
    return [(pattern, value) for pattern, fields in header_rules(text)
            for name, value in fields if name.lower() == "content-security-policy"]


def tour_policy(global_csp: str, origin: str) -> str:
    """The Tour's policy: the global one with exactly `connect-src 'self';` widened to origin."""
    return global_csp.replace("connect-src 'self';", f"connect-src 'self' {origin};")


def check_tour_csp(where: str, text: str, origin: str, *, allow_editions: bool,
                   own: dict[str, str] | None = None) -> list[str]:
    """The global `/*` policy names no external origin; the Tour's pages, and only they, carry
    one complete override that adds exactly the evaluator's origin to connect-src. A pattern in
    own carries exactly its given policy (the profiler viewer's, derived from the page)."""
    rules = csp_rules(text)
    global_csp = next((v for pattern, v in rules if pattern == "/*"), "")
    if not global_csp:
        return [f"{where}: the /* rule carries no Content-Security-Policy"]
    errs: list[str] = []
    if global_csp.count("connect-src 'self';") != 1:
        errs.append(f"{where}: the global CSP must contain `connect-src 'self';` exactly once")
    want = tour_policy(global_csp, origin)
    tour = {pattern: v for pattern, v in rules if pattern.startswith("/tour")}
    if sorted(tour) != sorted(tour_routes()):
        errs.append(f"{where}: Tour CSP rules {sorted(tour)} != the Tour's pages {tour_routes()}")
    for pattern, value in tour.items():
        if value != want:
            errs.append(f"{where}: {pattern} CSP is not the global policy with connect-src 'self' {origin}")
    own = own or {}
    for pattern, value in rules:
        if pattern == "/*" or pattern.startswith("/tour"):
            continue
        if pattern in own:
            if value != own[pattern]:
                errs.append(f"{where}: {pattern} CSP is not {own[pattern]!r}")
            continue
        if allow_editions and re.fullmatch(r"/docs/v[^/]+/\*", pattern):
            if "http://" in value or "https://" in value:
                errs.append(f"{where}: {pattern} CSP must not allow external origins")
            continue
        errs.append(f"{where}: {pattern} carries a Content-Security-Policy of its own")
    return errs


def check_headers_csp() -> list[str]:
    errs: list[str] = []
    headers_path = ROOT / "site" / "_headers"
    if not headers_path.is_file():
        return ["missing site/_headers"]
    text = headers_path.read_text(encoding="utf-8")
    csp_line = next((v for pattern, v in csp_rules(text) if pattern == "/*"), "")
    if not csp_line:
        return ["site/_headers missing Content-Security-Policy"]
    for required in ("default-src 'none'", "script-src 'self'", "worker-src 'self'", "frame-ancestors 'none'"):
        if required not in csp_line:
            errs.append(f"site/_headers CSP missing {required!r}")
    if "http://" in csp_line or "https://" in csp_line:
        errs.append("site/_headers CSP must not allow external origins")
    layout_path = ROOT / "src" / "layout.hirsel"
    if layout_path.is_file():
        m = re.search(r'THEME_BOOT_JS:\s*FrozenBytes\s*=\s*\n?\s*b"((?:\\.|[^"\\])*)"', layout_path.read_text(encoding="utf-8"))
        if m:
            raw = m.group(1).encode("utf-8").decode("unicode_escape").encode("utf-8")
            want_hash = "'sha256-" + base64.b64encode(hashlib.sha256(raw).digest()).decode("ascii") + "'"
            if want_hash not in csp_line:
                errs.append(f"site/_headers CSP missing THEME_BOOT_JS hash {want_hash}")
    errs.extend(check_tour_csp("site/_headers", text, TOUR_ORIGIN, allow_editions=False))
    return errs



def check_diagram_sources() -> list[str]:
    """Every source diagram is drawn in roles (tools/site_diagrams.py), never in colours."""
    errs: list[str] = []
    for path in sorted(site_diagrams.DIAGRAMS.glob("*.svg")):
        errs.extend(site_diagrams.source_problems(f"content/diagrams/{path.name}", path.read_text(encoding="utf-8")))
        if path.name.endswith(".narrow.svg") and not path.with_name(path.name.replace(".narrow.svg", ".svg")).is_file():
            errs.append(f"content/diagrams/{path.name}: no wide drawing beside it")
    # The ratio bars are drawn from benchmarks.md's tables; a table edit must redraw them.
    try:
        for name, text in site_diagrams.ratio_bars_sources().items():
            path = site_diagrams.DIAGRAMS / name
            if not path.is_file() or path.read_text(encoding="utf-8") != text:
                errs.append(f"content/diagrams/{name}: stale against content/docs/benchmarks.md; run tools/site_diagrams.py --write-ratio-bars")
    except ValueError as e:
        errs.append(str(e))
    return errs


def check_built_diagrams(out_dir: Path) -> list[str]:
    """Each built diagram ships in both themes, and its text reads at AA on its surface there."""
    tokens = site_diagrams.site_tokens()
    built = out_dir / "diagrams"
    errs: list[str] = []
    for light in sorted(p for p in built.glob("*.svg") if not p.name.endswith(".dark.svg")):
        stem = light.name[: -len(".svg")]
        for theme in site_diagrams.THEMES:
            path = built / site_diagrams.built_name(stem, theme)
            if not path.is_file():
                errs.append(f"{out_dir.name}/diagrams/{path.name}: missing ({theme} drawing of {stem})")
                continue
            errs.extend(site_diagrams.built_problems(f"diagrams/{path.name}", path.read_text(encoding="utf-8"), tokens[theme], theme))
    return errs


SOCIAL_TAG_RE = re.compile(
    r'html\.meta_(?:property|name)\(\s*mut h,\s*option\.unwrap\(html\.meta_key\("([a-z:_]+)"\)\),'
    r'\s*"?([^"),]+)"?\s*,?\s*\)'
)


def png_size(data: bytes) -> tuple[int, int] | None:
    """A PNG's (width, height) from its IHDR chunk, or None when data is not a PNG."""
    if data[:8] != b"\x89PNG\r\n\x1a\n" or data[12:16] != b"IHDR":
        return None
    return int.from_bytes(data[16:20], "big"), int.from_bytes(data[20:24], "big")


def check_social_card() -> list[str]:
    """The preview image the page head names is a site PNG of the size the head declares."""
    src = (ROOT / "src" / "layout.hirsel").read_text(encoding="utf-8")
    m = re.search(r'SOCIAL_CARD_URL: String = "([^"]+)"', src)
    if not m:
        return ["src/layout.hirsel: no SOCIAL_CARD_URL"]
    url = urlsplit(m.group(1))
    if url.scheme != "https" or url.netloc != "hirsel.ai":
        return [f"SOCIAL_CARD_URL {m.group(1)!r}: unfurlers need an absolute https://hirsel.ai URL"]
    path = ROOT / "site" / url.path.lstrip("/")
    if not path.is_file():
        return [f"SOCIAL_CARD_URL {m.group(1)!r}: no site/{url.path.lstrip('/')}"]
    size = png_size(path.read_bytes())
    tags = dict(SOCIAL_TAG_RE.findall(src))
    declared = (int(tags.get("og:image:width", "0")), int(tags.get("og:image:height", "0")))
    errs: list[str] = []
    if size is None:
        errs.append(f"site/{path.name}: not a PNG")
    elif size != declared:
        errs.append(f"site/{path.name} is {size[0]}x{size[1]}; the head declares {declared[0]}x{declared[1]}")
    for tag in ("og:image", "twitter:image"):
        if tags.get(tag) != "SOCIAL_CARD_URL":
            errs.append(f"src/layout.hirsel: write_social_meta does not write {tag} = SOCIAL_CARD_URL")
    for tag in ("og:title", "og:description", "og:image:alt", "twitter:card"):
        if not tags.get(tag):
            errs.append(f"src/layout.hirsel: write_social_meta does not write {tag}")
    return errs

def check_built_plates(out_dir: Path, site_data: dict[str, Any]) -> list[str]:
    """Each Field Plate sits in the section site_data.PLATES anchors it to, and every plate block's
    script ships. A renamed heading upstream would otherwise move a plate to the end of a guide."""
    from site_data import PLATES

    def inline_text(inlines: list[dict[str, Any]]) -> str:
        return "".join(i.get("text", "") + inline_text(i.get("children") or []) for i in inlines)

    errs: list[str] = []
    pages = [(p["route"], p["blocks"]) for p in site_data.get("doc_pages", [])]
    pages += [(f"/blog/{p['slug']}/", p["blocks"]) for p in site_data.get("blog_posts", [])]
    placed: dict[tuple[str, str], str] = {}
    for route, blocks in pages:
        heading = ""
        for blk in blocks:
            if blk["kind"] == "heading":
                heading = inline_text(blk["inlines"]).lower()
            elif blk["kind"] == "plate":
                pl = blk["plate"]
                placed[(route, pl["name"])] = heading
                script = out_dir / urlsplit(pl["script_href"]).path.lstrip("/")
                if not script.is_file():
                    errs.append(f"{route}: plate {pl['name']} names {pl['script_href']}, not in {out_dir.name}")
    for name, spec in PLATES.items():
        for route, anchor in spec.get("routes", {}).items():
            if (route, name) not in placed:
                errs.append(f"{route}: plate {name} is missing")
            elif anchor not in placed[(route, name)]:
                errs.append(f"{route}: plate {name} sits under {placed[(route, name)]!r}, not the heading containing {anchor!r}")
    return errs


REGISTRY = "https://pkg.hirsel.ai"
REGISTRY_ADD_RE = re.compile(r"\bhirsel add ([a-z0-9][a-z0-9-]*(?:\.[a-z0-9-]+)+/[a-z0-9_]+)@([0-9A-Za-z.+-]+)")
SEMVER_RE = re.compile(r"(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?")


def registry_versions(name: str) -> list[str] | None:
    """The versions the built-in registry lists for `name`, or None when it lists none."""
    req = Request(f"{REGISTRY}/versions/{quote(name)}", headers={"User-Agent": "Hirsel-Site-Build/1"})
    for attempt in (1, 2):
        try:
            with urlopen(req, timeout=30) as response:
                return [row[0] for row in json.loads(response.read())]
        except HTTPError as error:
            if error.code == 404:
                return None
            if attempt == 2:
                raise
        except URLError:
            if attempt == 2:
                raise
    return None


def check_registry_adds(out_dir: Path) -> list[str]:
    """Current docs and examples name exact versions listed in the live registry.

    Archived editions preserve the instructions published alongside their release, including
    packages that the preview registry has since retired.
    """
    edition_index = out_dir / "docs" / "editions.json"
    editions = json.loads(edition_index.read_text(encoding="utf-8"))["editions"] if edition_index.is_file() else []
    edition_dirs = {out_dir / "docs" / edition["tag"] for edition in editions}
    seen: dict[tuple[str, str], str] = {}
    for path in sorted(out_dir.rglob("*")):
        if not path.is_file() or path.suffix not in {".md", ".txt", ".json"}:
            continue
        if edition_dirs.intersection(path.parents):
            continue
        text = path.read_text(encoding="utf-8", errors="replace")
        for m in REGISTRY_ADD_RE.finditer(text):
            seen.setdefault((m[1], m[2]), path.relative_to(out_dir).as_posix())
    if not seen:
        return ["registry adds: the built site serves no `hirsel add <scope>/<name>@<version>`; the check ran on nothing"]
    errs: list[str] = []
    listed: dict[str, list[str] | None] = {}
    for (name, version), where in sorted(seen.items()):
        if not SEMVER_RE.fullmatch(version):
            errs.append(f"{where}: `hirsel add {name}@{version}` must name an exact version; a major waits for automatic selection")
            continue
        if name not in listed:
            listed[name] = registry_versions(name)
        if listed[name] is None:
            errs.append(f"{where}: `hirsel add {name}@{version}`: {REGISTRY}/versions/{name} lists no versions")
        elif version not in listed[name]:
            errs.append(f"{where}: `hirsel add {name}@{version}`: {REGISTRY} lists {listed[name]}")
    return errs


def check_built_site(out_dir: Path, hirsel_repo: Path, hirsel: str) -> list[str]:
    data_path = out_dir / "data" / "site-data.json"
    if not data_path.is_file():
        return [f"missing built site data: {data_path}"]
    site_data = json.loads(data_path.read_text(encoding="utf-8"))
    errs: list[str] = []
    errs.extend(check_release_catalog_consistency())
    boot_path = ROOT / "releases" / "bootstrap-tag"
    if boot_path.is_file():
        boot_tag = boot_path.read_text(encoding="utf-8").strip()
        data_tag = (site_data.get("releases") or {}).get("latest_tag")
        if data_tag != boot_tag:
            errs.append(f"site-data.json releases.latest_tag={data_tag!r} != releases/bootstrap-tag={boot_tag!r}")
    errs.extend(check_headers_csp())
    headers_text = (out_dir / "_headers").read_text(encoding="utf-8")
    ref = json.loads((out_dir / "search-index.json").read_text(encoding="utf-8"))["ref"]
    profiler = site_profiler.check_built(out_dir, hirsel_repo, ref, header_rules(headers_text))
    errs.extend(profiler)
    own = {} if profiler else {site_profiler.ROUTE: site_profiler.header_policy((out_dir / site_profiler.FILE).read_bytes())}
    errs.extend(check_tour_csp(f"{out_dir}/_headers", headers_text,
                               site_data["tour"]["eval_origin"], allow_editions=True, own=own))
    errs.extend(check_agent_budgets(out_dir))
    errs.extend(check_built_diagrams(out_dir))
    errs.extend(check_built_plates(out_dir, site_data))
    errs.extend(check_external_github_links(site_data))
    errs.extend(check_internal_hrefs(out_dir, site_data))
    errs.extend(check_sitemap(out_dir, site_data))
    errs.extend(check_alternates(out_dir, site_data))
    errs.extend(check_site_cli_commands(out_dir, site_data, hirsel_repo, hirsel))
    errs.extend(check_registry_adds(out_dir))
    return errs


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="check reading questions, CSP headers, diagram sources, the social card, and release catalog consistency")
    parser.add_argument("--check-built", type=Path, metavar="OUT_DIR", help="verify internal hrefs and hirsel CLI commands in a built site directory")
    parser.add_argument("--hirsel-repo", type=Path, default=Path(os.environ["HIRSEL_REPO"]) if os.environ.get("HIRSEL_REPO") else None, help="path to hirsel-lang/hirsel checkout (for CLI command table)")
    parser.add_argument("--hirsel", default=os.environ.get("HIRSEL", "hirsel"), help="release binary to run for each documented command path")
    args = parser.parse_args()
    errs = (laws() + check_release_catalog_consistency() + check_headers_csp() + check_diagram_sources()
            + check_social_card() + check_external_github_links())
    if args.check_built is not None:
        if args.hirsel_repo is None:
            sys.exit("site_checks: --check-built requires --hirsel-repo or HIRSEL_REPO")
        os.environ["HIRSEL_REPO"] = str(args.hirsel_repo.resolve())
        errs.extend(check_built_site(args.check_built, args.hirsel_repo.resolve(), args.hirsel))
    if errs:
        sys.exit("site_checks:\n  " + "\n  ".join(errs))
    extra = f", built site {args.check_built} verified (internal hrefs + external links + sitemap + diagrams + CLI commands + registry adds)" if args.check_built else ""
    print(f"site_checks: ok ({len(HOME)} home + {sum(len(v) for v in DOCS.values()) + len(STD) + len(SPEC_INDEX) + sum(len(v) for v in CHAPTERS.values())} docs questions{extra})")


if __name__ == "__main__":
    main()
