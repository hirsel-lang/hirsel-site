# Verification

Hirsel combines five verification layers across its compiler, storage engine, reactive runner, and fleet protocol: Lean 4 soundness proofs, an unbounded-node Veil proof, 19 TLA+ specifications with seeded mutants and live trace validation, deterministic crash simulation, and triple-engine differential testing.

Every count on this page comes from [`proofs/`](https://github.com/hirsel-lang/hirsel/tree/main/proofs) on `main`.

## Lean 4 CoreIR ownership soundness

[`proofs/core-ir/`](https://github.com/hirsel-lang/hirsel/tree/main/proofs/core-ir) models the CoreIR ownership pass (`crates/hirsel-core-ir/src/wf/own.rs`, `own_flow.rs`, and `own_names.rs`) in Lean `v4.35.0` using only Lean's core library. The build enables `warningAsError`, rejects any `sorry`, forbids `native_decide` and custom axioms, and checks every theorem's axiom footprint with `#guard_msgs` over `#print axioms`. Every theorem rests on at most Lean's three standard axioms (`propext`, `Classical.choice`, `Quot.sound`).

The model includes control-flow joins (pointer block parameters that denote different places on different incoming edges, such as `match` lowerings) and proves memory safety with no hypothesis beyond acceptance by the pass:

| Theorem (`Hirsel.CoreIR.Own`) | Guarantee |
| --- | --- |
| `sound` | An `Accepted` body reaches no fault on any path. |
| `no_double_drop` | R1: no reachable `drop` touches a place with an already-dropped part. |
| `no_use_after_drop` | R2: no reachable use touches a place with an already-dropped part. |
| `no_view_drop` | R3: no reachable `drop` drops a `view` parameter's place. |
| `no_dangling_view` | OWN-20: no reachable use or drop touches a view whose anchor was dropped or rewritten. |
| `preservation` | Every step from a described configuration stays described and fault-free. |
| `act_sound`, `enter_sound`, `refine_sound` | Single-instruction, CFG-edge parameter binding, and drop-flag branch refinement preservation. |
| `reach_of_exec` | Any fault found by the executable machine `exec` is reachable in the operational semantics. |

A companion module, `OwnSoundness/Simd.lean`, proves SEM-11 adjacent-pair reductions at 2, 4, and 8 lanes, bounded shuffle indices, and square transpose stage masks.

To keep the Lean model tethered to the Rust compiler, `crates/hirsel-core-ir/src/wf/own_proof.rs` emits `OwnSoundness/ProgFixture.lean` directly from the Rust checker's own tables across 89 test bodies from `tests/own*.rs`. Each accepted body is proved `Accepted` in Lean; each rejected body fails the model's checks where Rust rejects it and executes to the exact fault Rust names (`every_fault_has_canary`).

The proof has clear boundaries. It proves soundness of the ownership analysis and operational model, not that `solve` in Rust computes a fixed point (fixed-point agreement is checked on the generated fixtures), and native [`Foreign`](/docs/foreign/) code sits outside the model.

Run the CoreIR Lean build locally:

```sh
python3 proofs/lean_check.py core-ir
```

## Unbounded-node Fleet fencing in Veil and Quint

Bounded model checking caps the number of hosts and open move permits. To prove Fleet's move-authorization protocol (`FLT-2`) without relying on that cap, [`proofs/fleet/FleetMoveVeil.lean`](https://github.com/hirsel-lang/hirsel/blob/main/proofs/fleet/FleetMoveVeil.lean) formalizes `ClaimAuth`, `ORIGIN`, and Rule F1 in Veil (Lean 4) over an uninterpreted `type node` with unbounded epochs and an unbounded open permit set. `#check_invariants` discharges all 7 safety properties and 8 inductive invariants, and the file audits its own axiom footprint against unexpected axioms.

Beside Veil, [`proofs/fleet/fleet_move.qnt`](https://github.com/hirsel-lang/hirsel/blob/main/proofs/fleet/fleet_move.qnt) encodes the same protocol in Quint for randomized invariant exploration and ITF model-based test generation.

## 19 TLA+ models, mutants, witnesses, and live traces

Store, Runner, and Fleet share 19 TLA+ modules checked with pinned TLC (`tla2tools.jar` v1.8.0 and `CommunityModules-deps.jar`, verified by SHA-256 in `proofs/formal_tools.py`).

| Subsystem | TLA+ modules | Largest state space | Seeded mutants caught | Reachability witnesses | Trace validation |
| --- | ---: | --- | ---: | ---: | --- |
| [Store](https://github.com/hirsel-lang/hirsel/tree/main/proofs/store) | 13 | 26,340,042 distinct states (`StoreStreamPark` `park_twice`, depth 40) | 68 / 68 | 66 distinct witness invariants | `TraceStoreRetention.tla` |
| [Runner](https://github.com/hirsel-lang/hirsel/tree/main/proofs/runner) | 3 | 724,931 distinct states (`RunnerGate`); 632,048 (`RunnerCredit` `credit-giver`) | 10 / 10 (9 TLA+ + 1 trace) | 16 witness invariants | `TraceRunnerGate.tla` |
| [Fleet](https://github.com/hirsel-lang/hirsel/tree/main/proofs/fleet) | 3 | Exhaustive bounded `FleetMove` + `FleetControl` | 2 negative controls | 2 witness configs | `TraceFleetMove.tla` |

### What the TLA+ suite models

- Store covers Tiered pack retention, forks, pins, and Snapshot leases (`StoreRetention`, up to 3,662,469 distinct states with crash); Tiered export catch-up across demotion and rebuild (`StoreCatchUp`); host-stream retirement (`StoreJanitor`); attached Place stream parking and wake (`StoreStreamPark`, 26.3M states on `--deep`); in-place page edits and tended cuts with weak fairness (`StoreInPlace`); Directory and Bucket follower captures (`StoreFollowerCapture`, `StoreBucketFollower`, `StoreBucketCheckpoint`, `StoreBucketResidency`); Bucket reclaim horizons (`StoreHorizon`); and direct pack introduction and replay (`StoreDirectPack`, `StoreDirectReplay`). Seven executable Python crash and stream models in `proofs/store/python/` cross-check journal and damage cuts.
- Runner covers the output durability gate (`RunnerGate`: no byte released before its commit is durable, commitless replies held behind commits they observed, duplicate replies identical across joins and reopens) and the WebSocket call-credit controller (`RunnerCredit`: FIFO head eligibility, credit reclaim, share restoration, idle floors, and temporal liveness `OldestServed` under fairness).
- Fleet covers per-Place move authorization (`FleetMove`: `ClaimAuth`, `ORIGIN` rules O1–O4, Rule F1) and shared controller election (`FleetControl`: observer window, progress-conditioned Adopt CAS, deposed writers).

### Why mutants, witnesses, and traces matter

A passing TLA+ check can still be useless if an invariant is vacuously true or if the implementation drifts from the spec. Three rules close those loopholes:

1. Every model pairs its safety checks with **reachability witnesses** (`NoJoinReleased`, `NoReclaim`, `NoEarlyErase`, and others) that TLC *must* violate, proving the interesting states are actually reachable within the bound.
2. Every subsystem keeps **seeded one-rule mutants** (`mutants.txt` and negative configs) that intentionally break a single protocol rule, such as releasing a group at seal instead of acknowledgement, letting a younger waiter bypass the FIFO head, or keeping an old `ORIGIN` epoch on CAS. The suite fails unless TLC catches the exact named invariant.
3. **NDJSON trace validation** (`TraceStoreRetention.tla`, `TraceRunnerGate.tla`, `TraceFleetMove.tla`) feeds traces emitted by real Hirsel test runs (`test_store_retention_trace`, `test_runner_gate_trace`, and three-host Fleet SM1 runs) directly into TLC. Every row must correspond to a legal model action whose outcome matches what the implementation observed; hand-edited or buggy implementation traces (`retention-trace-f1.ndjson`, `runner-gate-trace-release-at-seal.ndjson`) must be refused at the exact offending step.

Under `STORE-SPEC §3.9`, any specification edit touching Store retention must update these TLA+ models and pass `proofs/store/check_proofs.py` before implementation starts.

Run the model checkers locally (after `python3 proofs/formal_tools.py --fetch`):

```sh
python3 proofs/store/check_proofs.py
python3 proofs/runner/check_proofs.py
python3 proofs/fleet/check_proofs.py
```

## Deterministic simulation, laws, and triple-engine parity

Formal models verify bounded protocols; deterministic simulation and differential testing verify the compiled runtime.

Under `CAP-1`, every external effect enters through explicit capabilities, so Store, Runner, HTTP/2, QUIC, DTLS, and Fleet tests swap real host I/O for virtual disks with seeded power cuts and bit-rot (`std.sim.fs`), virtual packet networks (`std.sim.udp`), virtual S3 (`s3.sim` and `local_bucket`), and virtual clocks. A failing seed repeats step for step on the same build (see [Testing and simulation](/docs/testing-and-simulation/)).

In the recording build, `hirsel test --laws` observes every outermost `std.prop` and `std.model` call and classifies it as `held`, `truncated`, `vacuous`, `closed`, `to depth`, or `conforms`, preventing filtered-out generators from passing silently.

Across backends, the internal CoreIR evaluator, Cranelift development backend, and LLVM release backend execute the same checked CoreIR and must agree on every completed run (`PROG-6`). When a live run does fail, `hirsel tape replay` replays it offline with zero host grants, and `hirsel tape replay --diagnose` runs a second build against the tape to name the first diverging frame.
