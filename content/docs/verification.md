# Verification

Hirsel combines five verification layers across its compiler, storage engine, reactive runner, and fleet protocol: Lean 4 soundness proofs, unbounded-node Veil and Lean induction proofs, TLA+ models with seeded mutants and live trace validation, deterministic crash simulation, and triple-engine differential testing.

Every count on this page comes from [`proofs/`](https://github.com/hirsel-lang/hirsel/tree/main/proofs) on `main`.

## Lean 4 CoreIR ownership soundness

[`proofs/core-ir/`](https://github.com/hirsel-lang/hirsel/tree/main/proofs/core-ir) models ownership over CoreIR bodies in Lean `v4.35.0` using only Lean's core library. The build enables `warningAsError`, rejects any `sorry`, forbids `native_decide` and custom axioms, and checks every theorem's axiom footprint with `#guard_msgs` over `#print axioms`. Every theorem rests on at most Lean's three standard axioms (`propext`, `Classical.choice`, `Quot.sound`).

The model includes control-flow joins (pointer block parameters that denote different places on different incoming edges, such as `match` lowerings) and proves the following properties for bodies accepted by the model.

| Theorem (`Hirsel.CoreIR.Own`) | Guarantee |
| --- | --- |
| `sound` | An `Accepted` body reaches no fault on any path. |
| `no_double_drop` | R1: no reachable `drop` touches a place with an already-dropped part. |
| `no_double_consume` | No reachable consuming use touches a place with an already-dropped part. |
| `no_use_after_drop` | R2: no reachable use touches a place with an already-dropped part. |
| `no_forged_owner` | Owned storage cannot be forged from a borrowed or non-owning value. |
| `no_view_drop` | R3: no reachable `drop` drops a `view` parameter's place. |
| `no_dangling_view` | OWN-20: no reachable use or drop touches a view whose anchor was dropped or rewritten. |
| `no_stale_borrow` | No reachable borrow read or write survives invalidation of its source. |
| `no_dead_element` | No reachable element access reads a dead or invalidated slot. |
| `preservation` | Every step from a described configuration stays described and fault-free. |
| `act_sound`, `enter_sound`, `refine_sound` | Single-instruction, CFG-edge parameter binding, and drop-flag branch refinement preservation. |
| `reach_of_exec` | Any fault found by the executable machine `exec` is reachable in the operational semantics. |

A companion module, `OwnSoundness/Simd.lean`, proves SEM-11 adjacent-pair reductions at 2, 4, and 8 lanes, bounded shuffle indices, and square transpose stage masks.

### What the compiler checks

The [shipping compiler](https://github.com/hirsel-lang/hirsel/blob/main/compiler/hirsel-compiler/check_moves.hirsel) checks moves at the source level. A [compiler test](https://github.com/hirsel-lang/hirsel/blob/main/compiler/hirsel-compiler/tests/ownership_model_laws.hirsel) compares its decisions and the cleanup code it generates against a fixed set of 577 examples. Lean accepts 328 of those bodies in the model and finds a specific fault in 249. The source rules also reject nine cases the model accepts. This comparison tests the connection between the compiler and the model on those examples. The theorem covers the model.

A separate [ownership fixture](https://github.com/hirsel-lang/hirsel/blob/main/proofs/core-ir/OwnSoundness/ProgFixture.lean) contains 98 accepted and 61 refused bodies. Of the 61 refusals, 57 reach a named fault when the model executes them. The other four try to drop a place derived from a view. The checker refuses those drops, but the model has no corresponding runtime fault.

To run the proof locally, follow the [proof checker setup](https://github.com/hirsel-lang/hirsel/tree/main/proofs/gate/check#running-it-locally) and run `proofs_check lean core-ir`.

## Unbounded-node Fleet fencing in Veil and Lean

Bounded model checking caps the number of hosts and open move permits. To prove Fleet's move-authorization protocol (`FLT-2`) without relying on that cap, [`proofs/fleet/FleetMoveVeil.lean`](https://github.com/hirsel-lang/hirsel/blob/main/proofs/fleet/FleetMoveVeil.lean) formalizes `ClaimAuth`, `ORIGIN`, and Rule F1 in Veil (Lean 4) over an uninterpreted `type node` with unbounded epochs and an unbounded open permit set. `#check_invariants` discharges all 10 safety properties and 12 inductive invariants, and the file audits its own axiom footprint against unexpected axioms.

Beside `FleetMoveVeil.lean`, five Lean induction modules in [`proofs/fleet/`](https://github.com/hirsel-lang/hirsel/tree/main/proofs/fleet) (`FleetAuthority`, `FleetProjection`, `FleetReceipts`, `FleetCapacity`, and `FleetEvidenceVeil`, audited by `FleetAudit.lean`) prove abstract authority, transport-to-writer projection, receipt uniqueness, capacity conservation, and independent-evidence safety properties along with reachable counterexamples for negative controls.

<a id="sec-27-tla-modules-mutants-witnesses-and-live-traces"></a>

## TLA+ models, mutants, witnesses, and live traces

Store, Runner, Fleet, and Git publication share 34 `.tla` files (25 model modules and 9 trace wrappers) checked with pinned TLC (`tla2tools.jar` v1.8.0 and `CommunityModules-deps.jar`, verified by SHA-256 in `proofs/gate/check/host.hirsel`).

| Subsystem | TLA+ files | Largest state space | Seeded mutants caught | Reachability witnesses | Trace validation |
| --- | ---: | --- | ---: | ---: | --- |
| [Store](https://github.com/hirsel-lang/hirsel/tree/main/proofs/store) | 16 | 26,340,042 distinct states (`StoreStreamPark` `park_twice`, depth 40) | 72 / 72 | 63 distinct witness invariants | `TraceStoreRetention.tla`, `TraceStoreForkJournal.tla` |
| [Runner](https://github.com/hirsel-lang/hirsel/tree/main/proofs/runner) | 5 | 724,931 distinct states (`RunnerGate`); 632,048 (`RunnerCredit` `credit-giver`) | 10 / 10 (9 TLA+ + 1 trace) | 14 witness invariants | `TraceRunnerGate.tla`, `TraceRunnerCutGroup.tla` |
| [Fleet](https://github.com/hirsel-lang/hirsel/tree/main/proofs/fleet) | 12 | Exhaustive bounded `FleetCredits`, `FleetControl`, `FleetTopology`, `FleetAdmission`, `FleetEvidence`, `FleetIssuer`, `FleetProgress` | 18 negative configs (+ 4 progress/unfair pairs) | 18 witness configs | `TraceFleet.tla` + `TraceFleet{Topology,Admission,Evidence,Issuer}.tla` |
| [Git](https://github.com/hirsel-lang/hirsel/tree/main/proofs/git) | 1 | Bounded `Publication` | — | — | — |

### What the TLA+ suite models

- Store covers Tiered pack retention, forks, pins, and Snapshot leases (`StoreRetention`, up to 3,662,469 distinct states with crash); fork journals and sequence ordering (`StoreForkJournal`, `StoreSequence`); Tiered export catch-up across demotion and rebuild (`StoreCatchUp`); host-stream retirement (`StoreJanitor`); attached Place stream parking and wake (`StoreStreamPark`, 26.3M states on `--deep`); in-place page edits and tended cuts with weak fairness (`StoreInPlace`); Directory and Bucket follower captures (`StoreFollowerCapture`, `StoreBucketFollower`, `StoreBucketCheckpoint`, `StoreBucketResidency`); Bucket reclaim horizons (`StoreHorizon`); and direct pack introduction and replay (`StoreDirectPack`, `StoreDirectReplay`). Executable [Hirsel laws](https://github.com/hirsel-lang/hirsel/tree/main/proofs/store/models) cross-check crash recovery, stream behavior and damage to the journal.
- Runner covers the output durability gate (`RunnerGate`: no byte released before its commit is durable, commitless replies held behind commits they observed, duplicate replies identical across joins and reopens), cut-group coordination (`RunnerCutGroup`), and the WebSocket call-credit controller (`RunnerCredit`: FIFO head eligibility, credit reclaim, share restoration, idle floors, and temporal liveness `OldestServed` under fairness).
- Fleet checks worker credit conservation and prevents stale refunds (`FleetCredits`). It also covers shared controller election (`FleetControl`: observer window, progress-conditioned Adopt CAS, deposed writers, and crash fencing), adaptive path/relay topology (`FleetTopology`), admission and receipt reconciliation (`FleetAdmission`), independent failure-domain evidence (`FleetEvidence`), fenced issuance (`FleetIssuer`), and cyclic progress under fairness (`FleetProgress`), paired with executable Hirsel move-kernel models in `core/programs/fleet_kernel/`.
- Git covers publication ordering (`Publication`).

### Why mutants, witnesses, and traces matter

A passing TLA+ check can still be useless if an invariant is vacuously true or if the implementation drifts from the spec. Three rules close those loopholes:

1. The suites pair safety checks with **reachability witnesses** (`NoJoinReleased`, `NoReclaim`, `NoEarlyErase`, and others) that TLC *must* violate, proving the interesting states are actually reachable within the bound.
2. Store, Runner, and Fleet use **seeded one-rule mutants** (`mutants.txt` and negative configs) that intentionally break a single protocol rule, such as releasing a group at seal instead of acknowledgement, letting a younger waiter bypass the FIFO head, or bypassing a watched Adopt head. The suite fails unless TLC catches the exact named invariant.
3. **NDJSON trace validation** (`TraceStoreRetention.tla`, `TraceRunnerGate.tla`, and `TraceFleet{Topology,Admission,Evidence,Issuer}.tla`) checks NDJSON traces emitted by tests and committed fixtures (`proofs/store/traces/`, `proofs/runner/traces/`, and `proofs/fleet/traces/*.ndjson`) against the TLA+ step relations. Every row must correspond to a legal model action; negative traces (`retention-trace-f1.ndjson`, `runner-gate-trace-release-at-seal.ndjson`, and Fleet fault traces such as `missing-drain.ndjson` or `corrupt-decision.ndjson`) must be refused at the exact offending step.

Follow the [proof checker setup](https://github.com/hirsel-lang/hirsel/tree/main/proofs/gate/check#running-it-locally) to configure the pinned tools and define `proofs_check`. Run each suite from the repository root.

```sh
proofs_check store
proofs_check runner
proofs_check fleet
```

## Deterministic simulation, laws, and triple-engine parity

Formal models verify bounded protocols; deterministic simulation and differential testing verify the compiled runtime.

Under `CAP-1`, every external effect enters through explicit capabilities, so Store, Runner, HTTP/2, QUIC, DTLS, and Fleet tests swap real host I/O for virtual disks with seeded power cuts and bit-rot (`std.sim.fs`), virtual packet networks (`std.sim.udp`), virtual S3 (`s3.sim` and `local_bucket`), and virtual clocks. Replay a closed simulation with its failure token, the same build and the same test settings (see [Testing and simulation](/docs/testing-and-simulation/)).

`hirsel test --all --laws` observes every outermost `std.prop` and `std.model` call and classifies it as `held`, `truncated`, `vacuous`, `closed`, `to depth`, or `conforms`, preventing filtered-out generators from passing silently.

A failed closed simulation prints a token. `hirsel test --all --sim --sim-replay "$REPLAY_TOKEN"` runs it again with the same build and settings. On Linux x86-64, `hirsel run --record` also [records a standalone program](/docs/recording/#recording-builds) that uses only `Clock`, `Tasks` and `Cores`, and `hirsel tape replay` runs it again.
