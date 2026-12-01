#!/usr/bin/env python3
"""Test your reading: every question on the site, and the code that asks them.

This file is the single source of the site's knowledge checks. It holds every question (HOME: one
per stop of the hill walk; DOCS: per /docs/ Part; STD, SPEC_INDEX and CHAPTERS for /docs/std/,
/docs/spec/ and each spec chapter), the shared option-and-stamp core (CHECK_CSS, CHECK_JS), and the
no-JS markup.

The docs generators import it (check_html, page_check_html, DOCS_CHECK_CSS via site_docs_theme).
The homepage is hand-written, so this tool writes four generated regions into site/index.html,
each between its own markers: the CHECK_CORE styles, the CHECK_CORE script, `const CHECKS` (next
to CODE_HL) and the noscript list between <!-- CHECKS-NS --> markers.

Each question is Q(question, [(option, why), ...], correct). A why says why that option is right,
or why it is not; the page prefixes "Right." or "Not this one.". Options keep their authored
order; they are never shuffled. Backticks mark code. A question's id is
f"{surface}:{key}:{sha256(question)[:8]}", so an edited question starts unanswered.

--check fails if a generated region is stale or a law below is broken, and also runs the gallery
and blog content laws (tools/site_content.py --check); tools/build_site.py runs it.

Usage: tools/site_checks.py [--check]
"""

from __future__ import annotations

import hashlib
import html
import json
import re
import subprocess
import sys
from dataclasses import dataclass
from pathlib import Path

from site_paths import SITE
from site_typography import smart_quotes, smart_quotes_md

HTML = SITE / "index.html"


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
    'architecture': [
        Q(
            'A program can reach native `Foreign` code. Can its runs be recorded and replayed?',
            [
                ('Yes, like any other run.', 'The tape cannot capture what native code does.'),
                ('No.', 'A program that can reach native code has no recording and no replay.'),
                ('Yes, but replay may diverge.', 'Hirsel refuses to record it at all.'),
            ],
            1,
        ),
    ],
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
    'tooling': [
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
            ('Yes, at higher optimisation levels.', 'No optimiser changes meaning.'),
            ('Only where behaviour is undefined.', 'An accepted program has no undefined behaviour.'),
            ('No.', 'No flag, build mode, optimiser or engine changes what a program means.'),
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
                ('Yes, between debug and release.', 'Optimisation level does not change it.'),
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


# ---------- the shared core: one option-and-stamp component for the homepage and the docs ----------

CHECK_CSS = r"""
.opts{list-style:none;margin:0;padding:0;display:grid;gap:6px}
.opt{position:relative;display:grid;grid-template-columns:auto 1fr 20px;align-items:center;gap:10px;width:100%;
  min-height:38px;padding:7px 10px 8px 12px;border-radius:10px;text-align:left;font-size:var(--fs-ui);line-height:1.35;color:var(--ink);
  box-shadow:inset 0 0 0 1px var(--rule-strong);
  transition:box-shadow var(--t-press) var(--ease),background-color 260ms var(--ease),opacity 260ms var(--ease),color var(--t-press) var(--ease),transform var(--t-press) var(--ease)}
.opt .k{font:500 var(--fs-meta)/1 var(--mono);color:var(--mute);font-variant-numeric:tabular-nums}
.opt code,.fb code,.qq code{font-family:var(--mono);font-size:var(--fs-code-in);color:var(--ink);overflow-wrap:anywhere}
.opt:focus-visible{outline-offset:2px}
.opt:not([aria-disabled]):hover{box-shadow:inset 0 0 0 1px var(--ink)}
.opt:not([aria-disabled]):active{box-shadow:inset 0 0 0 1px var(--ink);transform:translateY(1px)}
.opt[aria-disabled]{cursor:default}
.opt .stamp{width:20px;height:20px;color:var(--ink);opacity:0;transform:rotate(var(--rot,-5deg))}
.opt.ok{background:var(--paper);box-shadow:inset 0 0 0 1px var(--ink)}
.opt.ok .stamp{opacity:1}
.opt.ok.now{animation:ck-press 220ms var(--ease)}
.opt.ok.now .stamp{animation:ck-stamp 240ms var(--ease) both}
.opt.dim{opacity:.5}
.opt.no{color:var(--mute)}
.opt .t{text-decoration:underline 1.5px transparent;text-underline-offset:.32em;text-decoration-skip-ink:none;transition:text-decoration-color 160ms var(--ease)}
.opt.no .t{text-decoration-color:var(--red)}
.opt.no.now{animation:ck-nudge 240ms var(--ease)}
.ck-sr{position:absolute;width:1px;height:1px;margin:-1px;padding:0;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap;border:0}
/* the feedback line is as tall as the longest thing it can say, so an answer moves nothing */
.fb{display:grid;margin:12px 0 0;min-height:3em;font-size:var(--fs-ui);line-height:1.5;color:var(--body,#2b2a26);text-wrap:pretty}
.fb>*{grid-area:1/1;min-width:0}
.fb .fbs{visibility:hidden}
.fb b{font-weight:600;color:var(--ink)}
.fb.no .fbm b{color:var(--red)}
.fb .fbm.now{animation:ck-fb 200ms var(--ease) 60ms both}
.fb .again{display:inline-block;line-height:inherit;margin-left:8px;font-size:var(--fs-small);color:var(--mute);border-bottom:1px solid var(--rule);padding-bottom:1px}
.fb button.again:hover,.fb button.again:focus-visible{color:var(--ink);border-bottom-color:var(--ink)}
@keyframes ck-stamp{0%{opacity:0;transform:rotate(var(--rot)) scale(1.32)}55%{opacity:1;transform:rotate(var(--rot)) scale(.94)}100%{opacity:1;transform:rotate(var(--rot)) scale(1)}}
@keyframes ck-press{35%{transform:translateY(1.5px)}}
@keyframes ck-nudge{25%{transform:translateX(-3px)}60%{transform:translateX(2px)}}
@keyframes ck-fb{from{opacity:0}}
@media not ((hover:hover) and (pointer:fine)){ .opt{grid-template-columns:1fr 20px} .opt .k{display:none} }
@media (max-width:700px){
  .opts{gap:0;border-radius:10px;box-shadow:inset 0 0 0 1px var(--rule-strong)}
  .opt{border-radius:0;box-shadow:none;min-height:40px}
  .opts li+li .opt{box-shadow:inset 0 1px 0 var(--rule)}
  .opt::before{content:"";position:absolute;inset:-2px 0}
  .opts li:first-child .opt{border-radius:10px 10px 0 0}.opts li:last-child .opt{border-radius:0 0 10px 10px}
  .opts .opt.ok{box-shadow:inset 0 0 0 1px var(--ink)}
  .fb{font-size:var(--fs-small)}
}
@media (prefers-reduced-motion:reduce){
  .opt,.opt .t{transition:none}
  .opt.now,.opt.now .stamp,.fb .fbm.now{animation:none!important}
}
""".strip() + "\n"

# CK: the store (localStorage["hirsel.checks"] = {marks, rail}, an in-memory stand-in where storage
# is blocked, re-read on a storage event), wire() (one question: its options, the stamp, the
# feedback line, Ask again) and key() (1-4 press an option). Each surface adds its own adapter.
CHECK_JS = r"""
const CK = (() => {
  const KEY = 'hirsel.checks', subs = [];
  let mem = { marks: {}, rail: '' }, live = true;
  const read = () => {
    if (!live) return;
    try {
      const o = JSON.parse(localStorage.getItem(KEY) || '{}') || {};
      mem = { marks: o.marks && typeof o.marks === 'object' ? o.marks : {}, rail: o.rail === 'open' || o.rail === 'closed' ? o.rail : '' };
    } catch (e) { live = false; }
  };
  const write = () => { if (!live) return; try { localStorage.setItem(KEY, JSON.stringify(mem)); } catch (e) { live = false; } };
  const edit = f => { read(); f(); write(); };
  read();
  addEventListener('storage', e => { if (e.key !== KEY && e.key !== null) return; read(); subs.forEach(f => f()); });
  /* words with `code` marks: the marked runs become <code>, the rest stays text */
  const inl = (el, s) => { el.replaceChildren(...String(s).split('`').map((t, j) => { if (!(j % 2)) return document.createTextNode(t); const c = document.createElement('code'); c.textContent = t; return c; })); return el; };
  const mk = (tag, cls, s) => { const e = document.createElement(tag); if (cls) e.className = cls; if (s != null) inl(e, s); return e; };
  const plain = s => String(s).replace(/`/g, '');
  /* the tally mark: one tick, the ink pooled where its strokes meet, pressed at a turn of its own */
  const SVG = 'http://www.w3.org/2000/svg', stamp = () => {
    const s = document.createElementNS(SVG, 'svg'), p = document.createElementNS(SVG, 'path'), c = document.createElementNS(SVG, 'circle');
    s.setAttribute('class', 'stamp'); s.setAttribute('viewBox', '0 0 20 20'); s.setAttribute('aria-hidden', 'true');
    for (const [k, v] of [['d', 'M4.5 10.6 8.3 14.2 15.6 5.6'], ['fill', 'none'], ['stroke', 'currentColor'], ['stroke-width', '2.1'], ['stroke-linecap', 'round'], ['stroke-linejoin', 'round']]) p.setAttribute(k, v);
    for (const [k, v] of [['cx', '8.3'], ['cy', '14.2'], ['r', '1.55'], ['fill', 'currentColor']]) c.setAttribute(k, v);
    s.append(p, c); return s;
  };
  const rot = id => { let h = 7; for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0; return (-3 - (h % 51) / 10) + 'deg'; };
  const now = el => { el.classList.remove('now'); void el.offsetWidth; el.classList.add('now'); setTimeout(() => el.classList.remove('now'), 320); };
  /* a box that scrolls its own text (the homepage slot, the docs rail card) brings the answer's
     line into view inside itself; the page never moves */
  const reveal = el => {
    for (let sc = el.parentElement; sc && sc !== document.body; sc = sc.parentElement) {
      if (!/auto|scroll/.test(getComputedStyle(sc).overflowY) || sc.scrollHeight <= sc.clientHeight) continue;
      const over = el.getBoundingClientRect().bottom - sc.getBoundingClientRect().bottom;
      if (over > 0) sc.scrollBy(0, Math.ceil(over) + 2);
      return;
    }
  };
  /* one question in a fieldset. d: {id, c, q?, o?, line?, onMark(fresh) -> line, announce(text)}.
     Without d.o the options are read from the fieldset's own list (the docs' no-JS markup). */
  function wire(fs, d) {
    if (!fs.querySelector('legend')) fs.replaceChildren(mk('legend', 'qq', d.q));
    const old = fs.querySelector('.opts'), src = old ? [...old.children].map(li => [[...li.childNodes], li.dataset.why || '']) : d.o;
    if (old) old.remove();
    fs.querySelectorAll('.ans').forEach(x => x.remove());
    const opts = mk('ol', 'opts'), r = rot(d.id), whys = src.map(x => x[1]), wrong = new Set();
    const btns = src.map(([t, why], i) => {
      const b = mk('button', 'opt'), k = mk('span', 'k', String(i + 1)), tx = mk('span', 't');
      b.type = 'button'; b.dataset.i = i; b.style.setProperty('--rot', r); b.setAttribute('aria-keyshortcuts', String(i + 1));
      k.setAttribute('aria-hidden', 'true');
      if (typeof t === 'string') inl(tx, t); else tx.append(...t);
      b.append(k, tx, mk('span', 'ck-sr st'), stamp());
      const li = document.createElement('li'); li.append(b); opts.append(li); return b;
    });
    /* everything the line can say, laid in one cell under the live one */
    const fb = mk('p', 'fb'), fbm = mk('span', 'fbm');
    const say = (el, i, line, live) => {
      el.replaceChildren(); if (i < 0) return;
      const ok = i === d.c;
      el.append(mk('b', '', ok ? 'Right.' : 'Not this one.'));
      if (whys[i]) el.append(' ', mk('span', '', whys[i]));
      if (ok && line) el.append(' ', mk('span', '', line));
      if (ok) { const a = mk(live ? 'button' : 'span', 'again', 'Ask again'); if (live) a.type = 'button'; el.append(a); }
    };
    src.forEach((_, i) => { const s = mk('span', 'fbs'); s.setAttribute('aria-hidden', 'true'); say(s, i, i === d.c ? d.line || '' : '', false); fb.append(s); });
    fb.append(fbm);
    fs.append(opts, fb);
    const paint = right => btns.forEach((b, i) => {
      const ok = right && i === d.c, no = !right && wrong.has(i), dim = right && i !== d.c;
      b.classList.toggle('ok', ok); b.classList.toggle('no', no); b.classList.toggle('dim', dim);
      if (ok || no || dim) b.setAttribute('aria-disabled', 'true'); else b.removeAttribute('aria-disabled');
      b.querySelector('.st').textContent = ok ? ', correct' : no ? ', not this one' : '';
    });
    opts.addEventListener('click', e => {
      const b = e.target.closest('.opt'); if (!b || b.hasAttribute('aria-disabled')) return;
      const i = +b.dataset.i;
      if (i === d.c) {
        wrong.clear(); edit(() => { mem.marks[d.id] = 1; });
        const line = d.onMark ? d.onMark(true) || '' : '';
        paint(true); say(fbm, i, line, true); fb.classList.remove('no');
        if (d.announce) d.announce('Right. ' + plain(whys[i]) + (line ? ' ' + line : ''));
      } else {
        wrong.add(i); paint(false); say(fbm, i, '', true); fb.classList.add('no');
        if (d.announce) d.announce('Not this one. ' + plain(whys[i]));
      }
      now(b); now(fbm); reveal(fb);
    });
    fb.addEventListener('click', e => {
      if (!e.target.closest('button.again')) return;
      edit(() => { delete mem.marks[d.id]; });
      wrong.clear(); paint(false); say(fbm, -1); fb.classList.remove('no');
      if (d.onMark) d.onMark(false);
      btns[0].focus({ preventScroll: true });
    });
    /* answered before (this visit, an earlier one, another tab): shown as answered, without motion */
    const sync = () => {
      if (mem.marks[d.id]) { wrong.clear(); paint(true); if (!btns[d.c].classList.contains('now')) say(fbm, d.c, '', true); fb.classList.remove('no'); }
      else if (btns[d.c].classList.contains('ok')) { paint(false); say(fbm, -1); }
    };
    sync();
    return { sync };
  }
  /* 1-4 press option n of a question */
  function key(e, fs) {
    if (!fs || e.repeat || e.metaKey || e.ctrlKey || e.altKey || !/^[1-4]$/.test(e.key)) return false;
    const b = fs.querySelectorAll('.opt')[+e.key - 1]; if (!b) return false;
    e.preventDefault(); if (fs.contains(document.activeElement)) b.focus({ preventScroll: true }); b.click(); return true;
  }
  /* marks under this page's own prefixes that no question here carries any more are dropped */
  function prune(ids) {
    const pre = id => id.slice(0, id.lastIndexOf(':') + 1), own = new Set(ids.map(pre)), keep = new Set(ids);
    let drop = false;
    for (const id in mem.marks) if (own.has(pre(id)) && !keep.has(id)) { delete mem.marks[id]; drop = true; }
    if (drop) write();
  }
  return {
    wire, key, prune, inl,
    has: id => !!mem.marks[id],
    pref: (k, v) => { if (v === undefined) return mem[k]; edit(() => { mem[k] = v; }); },
    on: f => subs.push(f),
  };
})();
""".strip() + "\n"

# The docs: at >=1280px each check is a sticky card in a right margin rail, inside its own Part;
# below, a closed "Test your reading" row at the Part's end. Without JS: every question, each with
# its own native "Show the answer".
DOCS_CHECK_CSS = r"""
:root{--rail:224px;--rail-gap:36px}
.check{margin:44px 0 0;max-width:var(--measure);border-top:1px solid var(--rule);border-bottom:1px solid var(--rule)}
.check-head{display:flex;align-items:center;gap:12px;min-height:52px;cursor:pointer;list-style:none}
.check-head::-webkit-details-marker{display:none}
.check-title{font:600 var(--fs-aside)/1.3 var(--sans);color:var(--ink)}
.check-count{margin-left:auto;font:500 var(--fs-meta)/1 var(--mono);color:var(--mute);font-variant-numeric:tabular-nums}
.check-count.all::before{content:"";display:inline-block;width:8px;height:4px;margin-right:6px;vertical-align:2px;background:var(--moss);clip-path:polygon(50% 0,100% 50%,50% 100%,0 50%)}
.check .chev{width:12px;height:12px;flex:none;color:var(--mute);transition:transform var(--t-state) var(--ease)}
.check[open] .chev{transform:rotate(180deg)}
.check-body{padding:6px 0 22px}
.check .q{margin:0;padding:0;border:0;min-width:0}
.check .q+.q{margin-top:22px}
.check.on .q+.q{margin-top:0}
.check .qq{float:left;width:100%;padding:0;margin:0 0 12px;font:600 var(--fs-aside)/1.45 var(--sans);color:var(--ink);text-wrap:pretty}
.check .qq+*{clear:both}
:where(main.doc) .check ol.opts{padding-left:0;margin:0;max-width:none}
:where(main.doc) .check ol.opts li{margin:0}
.check:not(.on) ol.opts{list-style:decimal;padding-left:22px;font-size:var(--fs-aside)}
.check:not(.on) ol.opts li+li{margin-top:4px}
.check .ans{margin-top:10px;font-size:var(--fs-ui)}
.check .ans summary{cursor:pointer;color:var(--mute);font-weight:500}
.check .ans p{margin:8px 0 0}
.check-foot{display:flex;align-items:center;justify-content:space-between;margin-top:14px}
.pats{display:flex;gap:2px;margin-left:-6px}
.pat{width:24px;height:24px;display:grid;place-items:center}
.pat::before{content:"";width:12px;height:6px;background:var(--tick);clip-path:polygon(50% 0,100% 50%,50% 100%,0 50%)}
.pat.done::before{background:var(--moss)}
.pat[aria-current]::before{background:var(--ink)}
.check .next{font-size:var(--fs-ui);font-weight:500;color:var(--ink);padding:3px 0 4px;border-bottom:1.5px solid var(--ink)}
.check .next .ar{display:inline-block;transition:transform var(--t-state) var(--ease)}
.check .next:hover .ar,.check .next:focus-visible .ar{transform:translateX(4px)}
a.side-label.done::after{content:"";display:inline-block;width:7px;height:3.5px;margin-left:7px;vertical-align:2px;background:var(--moss);clip-path:polygon(50% 0,100% 50%,50% 100%,0 50%)}
@media (min-width:1280px){
  main.doc:has(.has-check){max-width:calc(820px + var(--rail) + var(--rail-gap));padding-right:calc(44px + var(--rail) + var(--rail-gap))}
  .has-check{display:grid;grid-template-columns:minmax(0,1fr) var(--rail);column-gap:var(--rail-gap);margin-right:calc(-1 * (var(--rail) + var(--rail-gap)))}
  .has-check>.part-body{grid-column:1;min-width:0}
  .has-check>.check{grid-column:2;grid-row:1;align-self:start;position:sticky;top:calc(var(--top) + 28px);
    max-height:calc(100vh - var(--top) - 56px);overflow-y:auto;overscroll-behavior:contain;scrollbar-width:thin;
    margin:0;max-width:none;border:0;padding-top:4px}
  .has-check>.check .check-head{min-height:0;padding:0 0 10px;margin-bottom:14px;border-bottom:1px solid var(--rule)}
  .has-check>.check .check-title{font:500 var(--fs-meta)/1 var(--mono);letter-spacing:.08em;text-transform:uppercase;color:var(--mute)}
  .has-check>.check .qq{font-size:var(--fs-ui)}
  .has-check>.check .opt{font-size:var(--fs-small)}
  .has-check>.check .fb{font-size:var(--fs-small)}
}
@media (max-width:640px){ .check-body{padding-bottom:18px} }
@media (prefers-reduced-motion:reduce){ .check .chev,.check .next .ar{transition:none} }
""".strip() + "\n"

DOCS_CHECK_JS = r"""
// Test your reading: one question at a time; the rail card opens itself at >=1280px unless the
// reader closed it before, and below that stays shut unless the reader opens it.
{
  const cards = [...document.querySelectorAll('details.check')], wide = matchMedia('(min-width:1280px)'), ids = [];
  const views = cards.map(card => {
    const qs = [...card.querySelectorAll('fieldset.q')], count = card.querySelector('.check-count');
    const st = document.createElement('p'); st.className = 'ck-sr'; st.setAttribute('role', 'status'); st.setAttribute('aria-live', 'polite');
    let sayT = 0;
    const announce = t => { st.textContent = ''; clearTimeout(sayT); sayT = setTimeout(() => { st.textContent = t; }, 60); };
    const qid = fs => fs.dataset.id;
    qs.forEach(fs => ids.push(qid(fs)));
    let at = 0, foot = null, pats = [];
    const show = i => {
      at = i; qs.forEach((fs, k) => { fs.hidden = k !== i; });
      pats.forEach((p, k) => { if (k === i) p.setAttribute('aria-current', 'step'); else p.removeAttribute('aria-current'); });
    };
    const mark = () => {
      const n = qs.filter(fs => CK.has(qid(fs))).length;
      count.textContent = n + ' / ' + qs.length; count.classList.toggle('all', n === qs.length);
      pats.forEach((p, k) => { const d = CK.has(qid(qs[k])); p.classList.toggle('done', d); p.setAttribute('aria-label', 'Question ' + (k + 1) + ' of ' + qs.length + (d ? ', answered' : '')); });
      const part = card.dataset.part, lab = part && document.querySelector('#sidebar a.side-label[href="#' + part + '"]');
      if (lab) lab.classList.toggle('done', n === qs.length);
    };
    const wired = qs.map(fs => CK.wire(fs, { id: qid(fs), c: +fs.dataset.c, onMark: () => { mark(); return ''; }, announce }));
    card.classList.add('on');
    if (qs.length > 1) {
      foot = document.createElement('div'); foot.className = 'check-foot';
      const g = document.createElement('span'); g.className = 'pats'; g.setAttribute('role', 'group'); g.setAttribute('aria-label', 'Questions');
      pats = qs.map((_, k) => { const p = document.createElement('button'); p.type = 'button'; p.className = 'pat'; p.addEventListener('click', () => show(k)); g.append(p); return p; });
      const nx = document.createElement('button'); nx.type = 'button'; nx.className = 'next'; nx.innerHTML = 'Next question <span class="ar" aria-hidden="true">&rarr;</span>';
      nx.addEventListener('click', () => { show((at + 1) % qs.length); const o = qs[at].querySelector('.opt'); if (o && card.contains(document.activeElement)) o.focus({ preventScroll: true }); });
      foot.append(g, nx); card.querySelector('.check-body').append(foot);
    }
    card.querySelector('.check-body').append(st);
    show(0); mark();
    card.addEventListener('keydown', e => { if (!e.target.closest('summary')) CK.key(e, qs[at]); });
    /* the reader's own opening and closing: remembered for the rail, kept for this visit below it */
    let want = null, mine = false;
    card.addEventListener('toggle', () => {
      if (want !== null && card.open === want) { want = null; return; }
      want = null;
      if (wide.matches) CK.pref('rail', card.open ? 'open' : 'closed'); else mine = card.open;
    });
    const place = () => { const o = wide.matches ? CK.pref('rail') !== 'closed' : mine; if (card.open !== o) { want = o; card.open = o; } };
    return { place, sync: () => { wired.forEach(w => w.sync()); mark(); } };
  });
  CK.prune(ids);
  const place = () => views.forEach(v => v.place());
  place();
  if (wide.addEventListener) wide.addEventListener('change', place);
  CK.on(() => views.forEach(v => v.sync()));
}
""".strip() + "\n"


# ---------- the questions as markup (no-JS complete) ----------

def qid(surface: str, key: str, q: Q) -> str:
    return f"{surface}:{key}:{hashlib.sha256(q.q.encode('utf-8')).hexdigest()[:8]}"


def inline_html(s: str) -> str:
    parts = s.split("`")
    return "".join(
        f"<code>{html.escape(part, quote=False)}</code>"
        if j % 2
        else html.escape(smart_quotes(part, "`" if j else "", "`" if j < len(parts) - 1 else ""), quote=False)
        for j, part in enumerate(parts)
    )


CHEV = (
    '<svg class="chev" viewBox="0 0 12 12" aria-hidden="true"><path d="M3 4.5 6 7.5l3-3" fill="none" '
    'stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>'
)


def check_html(surface: str, key: str, questions: list[Q]) -> str:
    """One "Test your reading" card: a closed <details> holding every question."""
    if not questions:
        return ""
    n = len(questions)
    fields = []
    for q in questions:
        opts = "".join(
            f'<li data-why="{html.escape(why, quote=True)}">{inline_html(text)}</li>' for text, why in q.o
        )
        text, why = q.o[q.c]
        fields.append(
            f'<fieldset class="q" data-id="{qid(surface, key, q)}" data-c="{q.c}">'
            f'<legend class="qq">{inline_html(q.q)}</legend><ol class="opts">{opts}</ol>'
            f'<details class="ans"><summary>Show the answer</summary>'
            f'<p><b>{q.c + 1}. {inline_html(text.rstrip("."))}.</b> {inline_html(why)}</p></details></fieldset>'
        )
    part = f' data-part="{key}"' if surface == "docs" else ""
    return (
        f'<details class="check"{part}><summary class="check-head"><span class="check-title">Test your reading</span>'
        f'<span class="check-count">{n} question{"s" if n > 1 else ""}</span>{CHEV}</summary>'
        f'<div class="check-body">{"".join(fields)}</div></details>'
    )


def docs_check(part: str) -> str:
    return check_html("docs", part, DOCS.get(part, []))


def page_check(surface: str, key: str) -> str:
    qs = {"std": STD, "spec-index": SPEC_INDEX}.get(surface)
    if surface == "spec":
        qs = CHAPTERS.get(f"{key}", [])
    return check_html(surface, key, qs or [])


def with_check(body_html: str, check: str) -> str:
    """A reference page's whole body with its card in the rail beside it."""
    if not check:
        return body_html
    return f'<div class="has-check"><div class="part-body">{body_html}</div>{check}</div>'


# ---------- the homepage's generated regions ----------

REGIONS = {
    "css": ("/* CHECK_CORE css: generated by tools/site_checks.py; do not edit */\n", "/* end CHECK_CORE css */\n"),
    "js": ("/* CHECK_CORE: generated by tools/site_checks.py; do not edit */\n", "/* end CHECK_CORE */\n"),
    "data": ("/* CHECKS: generated by tools/site_checks.py; do not edit */\n", "/* end CHECKS */\n"),
    "ns": ("<!-- CHECKS-NS: generated by tools/site_checks.py; do not edit -->\n", "<!-- end CHECKS-NS -->\n"),
}


def page_trails(page: str) -> dict[str, list[str]]:
    block = page[page.index("const TRAILS = {"):]
    block = block[: block.index("};")]
    return {t: re.findall(r"'(\w+)'", body) for t, body in re.findall(r"(\w+): \[([^\]]*)\]", block)}


def page_names(page: str) -> dict[str, str]:
    block = page[page.index("const COPY = {"):]
    block = block[: block.index("\n};")]
    return dict(re.findall(r"^  (\w+): \['([^']*)'", block, re.M))


def home_data(trails: dict[str, list[str]]) -> str:
    rows = []
    for t in trails:
        for stop in trails[t]:
            q = HOME[stop]
            d = {"id": qid("home", stop, q), "c": q.c, "q": smart_quotes_md(q.q), "o": [[smart_quotes_md(t) for t in x] for x in q.o]}
            rows.append(f"  {stop}: " + json.dumps(d, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/") + ",\n")
    return "const CHECKS = {\n" + "".join(rows) + "};\n"


def home_noscript(trails: dict[str, list[str]], names: dict[str, str]) -> str:
    items = []
    for t in trails:
        for stop in trails[t]:
            q = HOME[stop]
            text, why = q.o[q.c]
            opts = "".join(f"<li>{inline_html(o)}</li>" for o, _ in q.o)
            items.append(
                f'    <li><p><b>{html.escape(names[stop])}.</b> {inline_html(q.q)}</p><ol type="1">{opts}</ol>'
                f'<details><summary>Show the answer</summary><p><b>{q.c + 1}. {inline_html(text.rstrip("."))}.</b> {inline_html(why)}</p></details></li>\n'
            )
    return '  <h2>Test your reading</h2>\n  <ol class="ns-checks">\n' + "".join(items) + "  </ol>\n"


def render(page: str) -> str:
    trails = page_trails(page)
    bodies = {
        "css": CHECK_CSS,
        "js": CHECK_JS,
        "data": home_data(trails),
        "ns": home_noscript(trails, page_names(page)),
    }
    for name, (begin, end) in REGIONS.items():
        if page.count(begin) != 1 or page.count(end) != 1:
            sys.exit(f"site_checks: site/index.html needs one {begin.strip()} marker pair")
        a, b = page.index(begin) + len(begin), page.index(end)
        page = page[:a] + bodies[name] + page[b:]
    return page


# ---------- laws ----------

def words(s: str) -> int:
    return len(s.replace("`", "").split())


def laws(trails: dict[str, list[str]]) -> list[str]:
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
    for part in DOCS:
        if part not in ("architecture", "language", "cookbook", "tooling", "packages"):
            errs.append(f"DOCS: no /docs/ Part named {part!r} takes questions")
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


def main() -> None:
    check = sys.argv[1:] == ["--check"]
    if sys.argv[1:] not in ([], ["--check"]):
        sys.exit("usage: site_checks.py [--check]")
    page = HTML.read_text(encoding="utf-8")
    errs = laws(page_trails(page))
    if errs:
        sys.exit("site_checks:\n  " + "\n  ".join(errs))
    new = render(page)
    if check:
        if new != page:
            sys.exit("site_checks: site/index.html is stale; run tools/site_checks.py")
        content = subprocess.run([sys.executable, str(Path(__file__).with_name("site_content.py")), "--check"])
        if content.returncode != 0:
            sys.exit(content.returncode)
        return
    if new != page:
        HTML.write_text(new, encoding="utf-8")


if __name__ == "__main__":
    main()
