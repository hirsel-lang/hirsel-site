# Benchmarks

Hirsel compiles to native code with no garbage collector. On `main`, [Direct](/docs/building/#build-and-run) compiles both development and release builds; `v0.5.2-pre` and the dated runs below use Cranelift for development builds and LLVM for release builds. Every number on this page comes from a dated run at a pinned commit, alongside the command to reproduce it from that pinned source and the places where Rust or Go still lead.

## Data structures versus safe Rust

The [Structures suite](https://github.com/hirsel-lang/hirsel/tree/0716aa7830d1347404a96375eb90e6c91d9e8b55/bench/structures) (pinned at the measured commit; the `bench/` tree moved out of `hirsel-lang/hirsel` after `v0.5.2-pre`) implements five data structures in native Hirsel and as matched safe-Rust twins: an open-addressed linear-probing hash map, an array binary min-heap, a path-halving union-find, a degree-16 CLRS B-tree over an arena, and a path-compressed byte radix trie. Neither side uses `unsafe`, FFI, SIMD, or prefetch hints. Before measuring, `structures_bench.py check` runs every case at `n = 1`, `17`, and `100,000` and requires identical operation checksums and final structure folds (plus upstream C reference signatures for `radix`).

Measured on Zen 5 (`boat-zen5-4300`, LLVM release backend) at commit [`0716aa78`](https://github.com/hirsel-lang/hirsel/commit/0716aa7830d1347404a96375eb90e6c91d9e8b55) on 2026-12-03, across all 30 cases, the median Hirsel/Rust ratio was **0.95×** (`0.954×`) for retired user instructions (`instructions:u` on gated 100,000-element operation loops) and **0.94×** (`0.943×`) for wall time at full workload size. Ratios below `1.00×` favour Hirsel; ratios above `1.00×` favour Rust.

@diagram(benchmark-ratios "Median Hirsel ÷ safe Rust ratios from the Structures and AWFY tables on this page, centred on 1.00×. Moss bars favour Hirsel, umber bars favour Rust, and each whisker spans that row's lowest and highest case.")

| Structure | Cases | Full size | Instructions median (range) | Wall time median (range) |
| --- | ---: | ---: | ---: | ---: |
| `hashmap` | 5 | 2,000,000 | 1.03× (0.87–1.18×) | 0.89× (0.78–1.11×) |
| `heap` | 5 | 3,000,000 | 0.95× (0.88–0.97×) | 1.02× (0.93–1.21×) |
| `unionfind` | 5 | 4,000,000 | 0.88× (0.79–1.10×) | 0.99× (0.92–1.08×) |
| `btree` | 5 | 4,000,000 | 0.92× (0.89–1.03×) | 1.01× (0.93–1.02×) |
| `radix` | 10 | 1,500,000 | 1.03× (0.66–1.21×) | 0.88× (0.54–0.97×) |
| All 30 cases | 30 | 1.5M–4M | 0.95× (0.66–1.21×) | 0.94× (0.54–1.21×) |

The spread matters as much as the median. Hirsel ran ahead on `radix/scan` (`0.66×` instructions) and `radix/longest_prefix` (`0.54×` wall time), while safe Rust ran ahead on `radix/prefix_count` (`1.21×` instructions), `heap/push_random` (`1.21×` wall time), and `hashmap` retired instructions (`1.03×` median).

Reproduce locally from a checkout at `0716aa78` on Linux with `perf` access:

```sh
python3 bench/structures/structures_bench.py prepare --out /tmp/structures-run
python3 bench/structures/structures_bench.py check --out /tmp/structures-run
python3 bench/structures/structures_bench.py measure --out /tmp/structures-run --perf 'sudo -n perf' --cpu 1
```

## Compute kernels (AWFY)

The [AWFY harness](https://github.com/hirsel-lang/hirsel/tree/5fe07c7cfa650e4942878006458126c2840c5896/bench/awfy) tracks 14 Are We Fast Yet compute kernels against matched Rust and Goose binaries on an Intel Core i9-13900 P-core (`i9-13900-p-core`, LLVM release backend). At commit [`5fe07c7c`](https://github.com/hirsel-lang/hirsel/commit/5fe07c7cfa650e4942878006458126c2840c5896) on 2026-12-04:

| Suite (`awfy/*`, 14 kernels) | Metric | Median Hirsel ÷ Rust | Lowest Hirsel ÷ Rust | Highest Hirsel ÷ Rust |
| --- | --- | ---: | --- | --- |
| Are We Fast Yet | Retired user instructions | 0.79× | `Havlak` (0.46×) | `NBody` (1.13×) |
| Are We Fast Yet | Wall time | 0.92× | `Towers` (0.44×) | `List` (1.16×) |

Nightly paired cycle regressions run across 41 admitted rows (`awfy`, `arena`, `pool`, and `frames` families) on the same P-core hardware via `bench/awfy/receipt.py cycle-pairs`, flagging any row whose median cycle ratio regresses past `1.03×`.

## Store engine: Cranelift dev versus LLVM release

Because [Place Store](/docs/place-store/) is written in pure Hirsel, LLVM release builds (`v0.5.2-pre` and the dated runs below) run the storage engine through the same whole-program pipeline as application code. Two hardware-counter measurements from the internal board show the gap between Cranelift development builds and LLVM release builds:

| Workload | Hardware & commit | Metric | Cranelift (dev) | LLVM (release) | Release reduction |
| --- | --- | --- | ---: | ---: | ---: |
| `store/r1` (in-memory workload) | i9-13900 P-core · [`dc600518`](https://github.com/hirsel-lang/hirsel/commit/dc600518820bbdb8565baf35729b229a30f77779) (2026-12-04) | Retired instructions | 21.80B | 6.77B | 3.22× fewer |
| `store/r1` (in-memory workload) | i9-13900 P-core · [`dc600518`](https://github.com/hirsel-lang/hirsel/commit/dc600518820bbdb8565baf35729b229a30f77779) (2026-12-04) | User cycles | 8.15B | 2.40B | 3.39× fewer |
| `store/r5` (journaled commits, tmpfs) | Zen 5 · [`3008d33f`](https://github.com/hirsel-lang/hirsel/commit/3008d33f4ad71bdfd0f9baf673d46a664ba41926) (2026-12-02) | Instructions per commit | 92,995 | 42,737 | 2.18× fewer |
| `store/r8-load` (bulk load, tmpfs) | Zen 5 · [`3008d33f`](https://github.com/hirsel-lang/hirsel/commit/3008d33f4ad71bdfd0f9baf673d46a664ba41926) (2026-12-02) | Retired instructions | 236.18B | 104.71B | 2.26× fewer |

Sustained real-disk `fsync` throughput (`store/r4/release/fsync`), larger-than-RAM Tiered scan sweeps, and end-to-end Front-multiplexed Metal TPS rows are instrumented in [`bench/perf-sr.md`](https://github.com/hirsel-lang/hirsel/blob/v0.5.2-pre/bench/perf-sr.md) (pinned at `v0.5.2-pre`), but have not yet completed a qualified public board run. We will publish those numbers here once they land on the board.

## HTTP services and serial keep-alive

The `v0.5.2-pre` source tree ships two matched HTTP harnesses:

- [`bench/micro/http`](https://github.com/hirsel-lang/hirsel/tree/v0.5.2-pre/bench/micro/http) measures B1 serial HTTP/1.1 keep-alive instruction cost under Callgrind by subtracting 1,024-request and 8,192-request process totals so startup and teardown cancel out. It compares Hirsel against `Hyper` (with live `Date` header) and a minimal `Tokio + httparse` floor.
- [`bench/http`](https://github.com/hirsel-lang/hirsel/tree/v0.5.2-pre/bench/http) runs concurrent 64-connection sweeps and 12-hour RSS soaks across `/plaintext`, `/json`, and `/store` against Rust (`Hyper + Axum + SQLite WAL synchronous=FULL`) and Go (`net/http + SQLite WAL synchronous=FULL`). Each server runs on one worker thread under a 2 GiB memory cap, and the load generator finds the knee where at least 99% of requests complete within their arrival window at ≤ 3× low-rate p99 latency.

No public board sweep has been published for `bench/http` yet. Run it locally from a `v0.5.2-pre` checkout on Linux with Cargo, Go 1.22+, Valgrind, and `perf`:

```sh
python3 bench/http/run.py --output /tmp/http-results
```

## Memory per Place and wake latency

The [`bench/place-density`](https://github.com/hirsel-lang/hirsel/tree/3f5e5e9c4d067d446f3036a0cb6f4dac5dc04336/bench/place-density) baseline measures 64 idle packed Places running under the production launcher on an AMD Ryzen 9 5950X (4 pinned cores, 5 s settle, 20 s quiet window) at commit [`3f5e5e9c`](https://github.com/hirsel-lang/hirsel/commit/3f5e5e9c4d067d446f3036a0cb6f4dac5dc04336):

| Metric (64 packed Places) | Measured value | Notes |
| --- | ---: | --- |
| Proportional set size (PSS) per Place | 777.2 KiB | Shared libraries amortized across the 64 Places |
| Private dirty memory per Place | 650.8 KiB | Zero swap |
| Idle CPU per Place | 0.0 instructions/s | Quiet window after settle |
| File descriptors per Place | 9.42 | 603 FDs host total packed vs 17 fixed FDs per dedicated Place |
| Warm wake latency | 3.07 ms p50 · 3.35 ms p90 | Waking an idle Place on a live pack host |

Cold startup is still slower than warm wake. In the same baseline, a cold Cranelift probe took `330.2 ms` end to end (`227.0 ms` in pack-host startup and adoption, `1.20 ms` decoding the Store manifest, `0.88 ms` replaying the journal, `3.04 ms` registering with the Front), and waking all 64 Places synchronously in one cold wave took `20.76 s`.

## Live sessions: One Million Checkboxes versus Rust/Tokio

The [One Million Checkboxes](/gallery/checkboxes/) benchmark drives a live Hirsel Place and a hand-written Rust/Tokio reference server (`wire-reference`) with the same 64-session WebSocket load generator (`wire-load`, 12,800 durable toggles with reconnect and full convergence verification).

::: note
This run comes from the 2026-11-25 board against pre-public commit `681605e9` and was marked stale on the November 29 board. Treat these numbers as a historical snapshot until the refreshed public run lands.
:::

| 64 live sessions (2026-11-25 board) | Hirsel | Rust / Tokio | Hirsel ÷ Rust |
| --- | ---: | ---: | ---: |
| Additional server RSS per subscribed session | 39,616 B | 213,632 B | 0.185× (5.39× less) |
| Total loaded RSS (64 subscribed sessions) | 13.62 MB | 17.52 MB | 0.777× |
| Additional server RSS per unsubscribed session | 33,856 B | 29,184 B | 1.160× |
| Throughput (12,800 toggles + reconnect + convergence) | 7,739 /s | 9,227 /s | 0.839× |

Hirsel used 5.39× less added RSS per subscribed session because Runner's shared views keep one copy of covered rows instead of cloning per subscriber. Rust won idle process RSS (about a third of Hirsel's baseline process size), unsubscribed per-session RSS, and raw toggle throughput.

## Binary size and compile-test loop

Measured with `hirsel 0.4.4-pre` on an AMD Ryzen 9 5950X (16 cores, Linux 7.0, load average ~7, warm shared cache, median of 7 runs with a source edit before each, 2026-12-04):

| Operation | Example | Median wall time | Output notes |
| --- | --- | ---: | --- |
| `hirsel check --locked` | Standalone CLI | 0.14 s | Incremental per-body check |
| `hirsel check --locked` | Durable Place | 0.60 s | Types, ownership, capabilities |
| `hirsel audit --locked` | Decimal dependency | 0.25 s | Reached authority card |
| `hirsel test --locked --rerun` | Standalone CLI | 0.26 s | Build + run |
| `hirsel test --locked --rerun` | Durable Place | 4.67 s | 0.06 s simulated power-cut test; ~4.6 s Cranelift compile and link of Store + Runner |
| `hirsel build --release` | Standalone CLI | 0.34 s | 1,897,488 B (1.9 MB) stripped static-pie x86-64 ELF |

The 4.67 s Place test time reflects compiling and linking the embedded Store and Runner into a fresh test binary; the deterministic power-cut test inside that binary finishes in 0.06 s.
