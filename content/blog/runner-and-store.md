+++
title     = "Runner and Store: the backend and its database in one binary"
lede      = "HTTP, WebSockets, live subscriptions, Rooms, scheduled jobs and a pure-Hirsel ACID Store in one executable, with one fenced writer per Place — on local disk or directly on S3."
published = 2026-11-29
updated   = 2026-12-09
kind      = "platform"
tags      = ["store", "runner"]
gallery   = "runner-store"

[hero]
diagram = "runner-store"
caption = "One binary holds the Runner routes and the Store. Browsers and generated SDK clients connect over HTTP and WebSockets; local disks or S3-compatible object storage hold the durable history."

[[next]]
label = "Place Store guide"
href  = "/docs/place-store/"

[[next]]
label = "Store in the cookbook"
href  = "/docs/cookbook/#sec-4-store-typed-table-secondary-index-and-transactions"

[[next]]
label = "Launch spec"
href  = "/docs/spec/launch/"

[[next]]
label = "SDK spec"
href  = "/docs/spec/sdk/"
+++
## Three packages, one process

A Hirsel backend is three toolchain packages running in one native binary.[^readme]

- **`store@1`** is a pure-Hirsel copy-on-write B+tree database with a checksummed write-ahead journal, strict serializable writes, MVCC snapshots, secondary and covering indexes, tiered pages, projectors, and local-disk or S3-direct storage.
- **`runner@1`** serves recovered transactions, live diff subscriptions, HTTP/1.1, WebSockets, typed Rooms and scheduled triggers. The toolchain's `hirsel sdk ts` and `hirsel sdk swift` generate typed clients from Runner's described interface.
- **`platform@1`** hosts Places and manages zero-downtime cutovers, backups and recovery.

[^readme]: The package lines in the [hirsel-lang/hirsel README](https://github.com/hirsel-lang/hirsel#readme) and [STORE-SPEC.md](https://github.com/hirsel-lang/hirsel/blob/main/core/programs/store/STORE-SPEC.md).

All three live in the executable that serves your routes. There is no database server to provision, no connection pool to tune, and no network hop between a handler and the row it reads.

Store is written in pure Hirsel rather than wrapping SQLite or LMDB behind `Foreign` for two reasons: every page, buffer and scan step counts toward the Place's `bound bytes` and `bound steps` budgets, and every disk, object-store and timer operation enters through capabilities that `std.sim` can drive for deterministic crash testing and replay.

## One fenced writer, ACID inside a Place, outbox across Places

Each Place owns one Store with **one fenced writer**. Writes serialize through that writer in a single total commit order (strict serializability). Readers run against immutable copy-on-write `Snapshot`s (MVCC snapshot isolation) without blocking writes, and stay readable even after a writer closes or poisons.

The transaction boundary is deliberate: **full ACID lives inside one Place, and never spans two Places.** `store.run` takes one `Db`. Hirsel deliberately omits cross-Place two-phase commit (2PC). Keeping atomicity inside a Place means every transaction commits in one local journal append or one conditional object PUT — no distributed lock queues, no coordinator stalls when a peer slows down, and no cross-Place deadlocks.

When one Place needs an effect outside its Store — calling an external API or updating another Place — it writes a durable **outbox row** inside the same transaction (or inside a projector's `apply`). A worker reads only committed outbox rows, performs the external call, and deletes the row once acknowledged. Delivery is at-least-once, and the receiver deduplicates by the row's key. To scale write throughput horizontally, you partition state into independent Places (such as one Place per merchant in the [payment ledger](/gallery/payment-ledger/)) and coordinate across them with durable holds and outboxes.

## Durability without S3 — and ACID directly on S3

A common misconception is that Store needs S3 for durability. It does not. Store supports two durable authorities (plus `Memory` for ephemeral state and `sim@1` for deterministic fault injection):

- **Local disk (`Directory`, `log@1`).** A `Directory` Place is fully crash-durable on its own disk with no object storage involved. Each commit appends a checksummed `COMMIT` frame (XXH3-64 bound to store identity, role, sequence and offset) to the write-ahead journal and returns a `store.Ticket`. Calling `store.durable(mut db, ticket)` waits until that frame — and every commit before it — is synced to disk. Before `durable` returns, a crash may lose the commit; if it does, every later commit is lost with it, so recovery always yields an exact prefix of the commit order. `store.acknowledge` and `store.ticket_acknowledged` expose group-commit completion without blocking, and named durability `Level`s (`store.durable_at`) nest strictly from weakest to strongest. Runner's output gate holds replies and subscription diffs until `store.durable` succeeds.
- **Direct S3-compatible object storage (`Bucket` and `StreamedBucket`, `objects@1`).** S3 is not only an archive target: a Bucket Place keeps its live journal entries, immutable packs and manifests directly on any HTTPS S3-compatible store (AWS S3, Cloudflare R2, Tigris, MinIO). Ownership and every head advance are decided by linearizable conditional PUTs on `head` (`If-None-Match: *` at genesis, `If-Match: <ETag>` for claims and advances) with **epoch fencing** (`(epoch, holder)`). If a second writer claims the Place, the deposed holder's next advance fails with `412` and latches `Fenced(epoch)`. **No safety rule reads a clock:** fencing, freshness, staleness and reclaim depend only on epochs, positions and register bytes — never on lease timers or synchronized clocks. At genesis, Store probes the bucket with conditional PUTs and rejects endpoints that ignore `If-None-Match` or `If-Match` (`Endpoint(IgnoresIfNoneMatch | IgnoresIfMatch)`).

## Inside the engine

Tables are typed. You declare tables and their indexes through one `store.Declare` handle, seal the schema in `Migrate` mode, write rows inside `store.run`, and read snapshots through a `store.Reader`. Here is the core of the cookbook's example:[^cookbook]

```hirsel
fn accounts(clock: Clock, random: Random) -> Result[(), store.Error] waits {
  let opts = store.writer_opening(Memory, 67108864u64, store.default_settings())
  let mut db = store.memory(clock, random, opts)?

  let mut d = store.declare(db, Migrate)?
  let mut td = store.declare_table(mut d, "accounts", std.codec.key_u64(), account_codec())?
  let by_tier = store.index(mut d, mut td, "by_tier", Many, code.describe(account_tiers), std.codec.key_u64())?
  let accounts = store.finish(mut d, take td)?
  let _ = store.seal(mut db, take d)?

  let saved = store.run(mut db, None, store.copy_env(accounts), fn(mut tx, tbl) -> Result[(), store.Error] {
    store.put(mut tx, tbl, 1, Account(id: 1, owner: "ada", tier: 2))?
    store.put(mut tx, tbl, 2, Account(id: 2, owner: "grace", tier: 1))
  })?
  let Committed(_) = take saved else {
    fail("transaction did not commit")
  }

  let snap = store.snapshot(db)
  let r = store.reader(db)?
  let Some(ada) = store.get(r, snap, accounts, 1)? else {
    fail("missing account 1")
  }
  let mut rows = store.find(r, snap, by_tier, Included(2), Included(2))?
  let Some(_) = store.next(r, mut rows)? else {
    fail("missing indexed row for tier 2")
  }
  store.close(take db)
}
```

[^cookbook]: Section 4 of the [cookbook](/docs/cookbook/#sec-4-store-typed-table-secondary-index-and-transactions), which defines `Account`, its codec and `account_tiers`. Pass a `Dir` capability to `store.open(tasks, dir, clock, random, opts)` for crash-durable local disk storage, or an `Authority` to `store.open_authority` for a Bucket Place.

Under the hood, four design choices determine how Store behaves under load:

- **Packed 4 KiB pages and the 1,022-byte inline cap.** Every collection is its own copy-on-write B+tree of `Arc[Page]` nodes targeting 4,096 bytes. Logical keys (`collection id || encoded key`) cap at 4,096 bytes. Values stay inline in leaf pages up to the 1,024-byte inline threshold — **`store.INLINE_VALUE_MAX` = 1,022 bytes** after the 2-byte schema number (1,018 bytes for raw `Bytes`, which carries a 4-byte length prefix). A 1,023-byte encoded value spills out of line as its own immutable `BLOB` frame, up to `VALUE_LIMIT` (16,711,680 bytes). A single journaled transaction's `COMMIT` payload fits within `FRAME_LIMIT - 16` (16,777,280 bytes by default).
- **Tiered and Cold storage.** Any disk-backed table, log or index can switch between `Memory` and `Tiered` residency (`store.set_residency`). In a Tiered collection, sealed pages live in immutable class-3 and class-4 packs (indexed by trailing `PACK_INDEX` frames) while RAM holds only dirty pages, a bounded S3-FIFO pager cache, and active call pins carved out of `resident_limit`. When a transaction or `look` hits a Cold page, the attempt aborts, loads the missing frames into its private pin map, and reruns the pure body cleanly (`store.fetch_many` batches Cold misses across keys into a single rerun). **Eviction is never visible to application code.**
- **Four collection primitives.** Beyond `Table[K, V]`, Store ships `SeqTable[V]` (monotone `u64` IDs via `put_next`, backed by a private counter Cell that never reissues deleted IDs), `Cell[V]` (single-value slot stored inline in the collection descriptor up to 256 bytes, eliding no-op writes), and `Log[V]` (dense append-only sequence stream with rightmost append splits, O(height) `trim_before`, and declarative `Keep(n)` retention).
- **Atomic indexes and companion packages.** Indexes are declared next to their table and updated in the same transaction: `Many` and `Unique` secondary keys (a `Unique` collision turns the transaction abort-only with `Conflict(name)`), covering indexes (`covering` and `covering_row` that avoid primary-table joins), `aggregate` count/sum views, and row TTLs (`store.expire_rows` + `store.sweep_expired`). Application-defined spatial keys work directly on `Table` and `Index` key codecs; the separate [`hirsel-lang/search`](https://github.com/hirsel-lang/search) and [`hirsel-lang/vector`](https://github.com/hirsel-lang/vector) packages layer transactional BM25 and vector indexes on top of Store tables and projectors.

## Projectors, exact-version forks and schema evolution

Three mechanisms handle derived state, branching and upgrades without external pipelines:

- **Incremental projectors (`store.projector`).** A projector folds a source table's `changes_page` stream (either `Local` or across Places via a read `Follower`) into immutable, log-merged generations of derived rows, committing both derived writes and cursor state in one transaction. Runner drives registered projectors automatically via `store.tend` on idle turns. Readers combine `store.live` generations with `store.read_tail` for head-consistent answers, and external side effects ride outbox rows written inside `apply`.
- **In-store branches and exact-version Place forks.** Inside one Store, `store.fork`, `store.pin` and fast-forward `store.adopt` create and manage copy-on-write heads (`Diverged` if `main` moved). Across Places, an application can stamp any main-branch commit atomically with `store.mark_version(mut tx, labels, key)?`, resolve it with `runner.fork_at(r, s, labels, key)?`, and materialize an isolated child Place via `places.ensure_from(p, key, seed, parent_key, at)` at `Latest`, `Version(v)` or timestamp `At(t)`.
- **Schema evolution and disk format 22.** Every stored row starts with an append-only `u16` schema number. Compatible changes — such as adding a field with a default — append a new schema number and decode older rows on read without rewriting them. Destructive or structural changes declare their intent explicitly (`store.former`, `store.renamed`, `store.evolve` hops, or `store.former_table` + `store.seed_from_former`). Before deploying, `hirsel store rehearse DIR --release EXE` previews the exact plan, catches incompatible changes (`SE101`/`SE102`) and prints a `rollback:` verdict telling you whether the previous release can still open the Store after activation. Store's current on-disk format word is **22**; opening a Store written by an older format fails fast with `NewStore(FormatWord(..))` before touching a byte.

For the full API tables, sizing formulas, collection signatures and operator reference, read [Place Store](/docs/place-store/).

## Runner

Runner puts HTTP/1.1, WebSockets, live diff subscriptions, typed Rooms and scheduled triggers in the same executable as the Store. Every query declares the tables and key spans it covers; when a commit changes rows, Runner re-evaluates only queries whose read sets were hit and pushes keyed diffs to subscribers after `store.durable` confirms the commit. `hirsel sdk ts` and `hirsel sdk swift` generate typed clients for every call and subscription a Place exposes.

The [million checkboxes](/gallery/checkboxes/) demo in the gallery is built this way. Its convergence law drives 64 Node SDK clients and one browser, then checks every client's image against an XOR fold of the toggles.[^checkbox]

[^checkbox]: The [checkboxes showcase](https://github.com/hirsel-lang/checkboxes): 1,000 toggles per client at 10 per second, with one disconnect per client.

## Operating it

- `hirsel dev` runs a Place locally, regenerates the browser SDK on edits and prints a loopback sign-in link.
- `hirsel deploy` ships a new release; a failed prepare or rehearsal aborts before cutover, so the running version keeps serving.
- `hirsel store backup` captures and seals a verified snapshot (offline or online through a serving host without stopping the Place) and prints a verifiable pointer (`sequence:digest`).
- `hirsel store restore` verifies a sealed backup or Bucket Place source, resolves an exact boundary (`--plan`), and — once approved via `hirsel op decide` — **publishes a fresh child Place** with a new `StoreId` and immutable `RESTORE_ORIGIN` provenance. It never mutates or rolls back the original Place in place.
