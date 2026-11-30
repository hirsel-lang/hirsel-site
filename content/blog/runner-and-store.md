+++
title     = "Runner and Store: the backend and its database in one binary"
lede      = "HTTP, WebSockets, live subscriptions, Rooms, scheduled jobs and a durable Store in one executable, with one fenced writer per Place."
published = 2026-11-29
kind      = "platform"
tags      = ["store", "runner", "platform"]
gallery   = "runner-store"

[hero]
diagram = "runner-store"
caption = "One binary holds the Runner routes and the Store. Browsers and generated SDK clients connect over HTTP and WebSockets; S3-compatible storage holds the archive."

[[next]]
label = "Store in the cookbook"
href  = "/docs/#4-store-typed-table-secondary-index-and-transactions"

[[next]]
label = "Launch spec"
href  = "/docs/spec/launch/"

[[next]]
label = "SDK spec"
href  = "/docs/spec/sdk/"
+++
## Three packages, one process

A Hirsel backend is three toolchain packages working together.[^readme]

- **store** is a durable copy-on-write B+tree with typed tables, indexes, TTLs, snapshots, tiered pages, and S3 archival and restore.
- **runner** serves durable calls, live diff subscriptions and Rooms, and generates the TypeScript and Swift SDKs that talk to them.
- **platform** hosts Places and handles cutovers and recovery.

[^readme]: The package lines in the [hirsel-lang/hirsel README](https://github.com/hirsel-lang/hirsel#readme).

All three run in the one binary that serves your routes. There is no separate database server to provision, and no network hop between a request handler and the row it reads.

## The Store

The Store keeps its data in a copy-on-write B+tree with a checksummed journal. Readers get snapshots, and writes are applied by a single writer in one total order. Pages are tiered, so a table can be larger than RAM, and read followers can serve snapshots elsewhere. S3-compatible object storage holds the archive, so the data outlives the local disk.

Tables are typed. You declare them, and their indexes, inside one `store.declare` block, seal the schema, and write rows inside `store.run`. Here is the core of the cookbook's example:

```hirsel
fn accounts(clock: Clock, random: Random) -> Result[(), store.Error] waits {
  let opts = result.unwrap(store.sized(Memory, 67108864u64))
  let mut db = store.memory(clock, random, opts)
  let mut d = store.declare(db, Migrate)?
  let mut td = store.declare_table(mut d, "accounts", std.codec.key_u64(), account_codec())?
  let by_tier = store.index(mut d, mut td, "by_tier", Many, code.describe(account_tiers), std.codec.key_u64())?
  let accounts = store.finish(mut d, take td)?
  let _ = store.seal(mut db, take d)?
  let _ = store.run(mut db, None, store.copy_env(accounts), fn(mut tx, tbl) -> Result[(), store.Error] {
    store.put(mut tx, tbl, 1, Account(id: 1, owner: string.from("ada"), tier: 2))
  })?
  store.close(take db)
}
```

`store.memory` keeps this example in RAM. For durable storage on disk, `store.open(tasks, dir, clock, random, opts)` takes a directory capability instead.[^cookbook]

[^cookbook]: Section 4 of the [cookbook](/docs/#4-store-typed-table-secondary-index-and-transactions), which defines `Account`, its codec and `account_tiers` and then reads the row back through the `by_tier` index.

## Indexes

An index is declared next to its table and maintained in the same transaction as the row. The Store supports:

- secondary and unique keys, and aggregate views;
- vector search, BM25 full-text search and Hilbert spatial lookup;
- row TTLs, which expire rows on their own, and incremental projections.

Schema changes run as transactional migrations, alongside the live subscriptions that read the same tables.

## Runner

Runner puts HTTP/1.1, WebSockets, live diff subscriptions, typed Rooms and scheduled jobs in the same executable as the Store. A subscription sends the client a diff whenever the rows behind it change. `hirsel sdk ts` and `hirsel sdk swift` generate typed clients for the calls and subscriptions a Place exposes.

The [million checkboxes](/gallery/checkboxes/) demo in the gallery is built this way. Its convergence law drives 64 Node SDK clients and one browser, then checks every client's image against an XOR fold of the toggles.[^checkbox]

[^checkbox]: The [checkbox README](https://github.com/hirsel-lang/hirsel/tree/main/core/programs/checkbox): 1,000 toggles per client at 10 per second, with one disconnect per client.

## Operating it

- `hirsel dev` runs a Place locally while you work.
- `hirsel deploy` ships a new version. A failed deploy aborts before cutover, so the running version keeps serving.
- `hirsel store restore` rolls state back to a point in time from the archive.

## The scaling model, stated plainly

Each Place owns one fenced writer authority, by design. Every write to a Place goes through that one writer, which is what gives the Store its single total order. To spread load, you spread it across Places. Durability comes from the S3-compatible archive, and `hirsel store restore` can roll back state written after a cutover.
