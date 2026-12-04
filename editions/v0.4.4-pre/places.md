# Places in ten minutes

> Documentation for Hirsel `v0.4.4-pre`. Always run `hirsel explain primer` from your installed binary as the exact authority for your installed version.

A Place runs application code beside a Store. Store owns the durable rows and indexes. Runner handles authenticated calls and pushes updates to subscribers. Start with the notes Place on a toolchain that ships the standalone TypeScript SDK and dev sign-in. [Install a toolchain](https://hirsel.ai/docs/v0.4.4-pre/faq.md#which-release-do-i-install).

```sh
hirsel new notes --place
cd notes
hirsel test
hirsel dev
```

Open the sign-in link printed in your terminal and save a note. Open the link in a second tab. Edit the same numbered note in the first tab and watch it update in the second. Dev generates browser bindings in `web/dist/sdk/`.

## Follow a write into the live view

The starter declares a table keyed by `u32`. Its value codec comes from the `Note` record. The schema keeps the table handle in `Tables`.

```hirsel
type Note: codec + send {
    owner: String,
    text: String,
}

type Tables: shareable + send {
    notes: store.Table[u32, Note],
}

fn schema(mut declaration: store.Declare) -> Result[Tables, store.Error] {
    let codec: std.codec.Codec[Note] = std.codec.of()
    let table = store.declare_table(mut declaration, "notes", std.codec.key_u32(), codec)?
    Ok(Tables(notes: store.finish(mut declaration, take table)?))
}
```

Read `main.hirsel` in the generated project. `write_note` checks the caller through `put_note`, writes the row and emits an edit event in the same transaction. The `notes` query exposes the table through a named slot. The browser subscribes with `api.subscribeDecoded.main.notes(undefined)`. Runner sends initial rows and then diffs when committed writes change the view. The edit feed is a separate subscription for events. See [Store](https://github.com/hirsel-lang/hirsel/blob/v0.4.4-pre/core/programs/store/README.md) and [Runner](https://github.com/hirsel-lang/hirsel/blob/v0.4.4-pre/core/programs/runner/README.md).

## Add a recovered transaction

From the `notes` project, inspect the toolchain packages by their aliases in `hirsel.hcfg`.

```sh
hirsel inspect store --interface
hirsel inspect runner --interface
```

The generated `notes` query receives a `store.Tx` and the `Tables` handles from the schema. `register` already binds the query to the `notes` slot, which lets the browser subscribe to the table.

```hirsel
fn notes(tx: store.Tx, tables: Tables, take _input: ()) -> Result[runner.Answer[()], Capacity] {
    runner.table_answer("notes", tables.notes, Unbounded, Unbounded)
}
```

The starter's `write_note` receives a `runner.EventTx`. It borrows the row transaction with `runner.with_rows`, then emits an event. The shared `put_note` helper checks the caller and validates the edit before writing.

```hirsel
fn write_note(mut tx: runner.EventTx, tables: Tables, caller: runner.Caller, take edit: Edit) ->
    Result[u32, EditError] {
    let id = runner.with_rows(mut tx, scoped fn(mut rows: store.Tx) -> Result[u32, EditError] {
        put_note(mut rows, tables, caller, edit)
    })?
    runner.emit(mut tx, edit_feed(), (), edit) ?=> |_| Store
    Ok(id)
}
```

To save a row without emitting an event, add `save_note` to `main.hirsel`. `runner.transact_recovered` takes a handler with the signature `fn(mut store.Tx, Tables, runner.Caller, take Edit) -> Result[u32, EditError>` for this transaction. It supplies the row transaction directly.

```hirsel
fn save_note(mut tx: store.Tx, tables: Tables, caller: runner.Caller, take edit: Edit) ->
    Result[u32, EditError] {
    put_note(mut tx, tables, caller, edit)
}
```

In `register`, insert the following after `runner.allow_bucket_cutover(mut entries)` and keep the existing registrations. The last two arguments set the handler's byte and step budgets.

```text
runner.transact_recovered(mut entries, code.describe(save_note), 65536u64,
    runner.DEFAULT_STEPS)?
```

In `web/dist/app.js`, change `api.call.main.write_note({id, text: byId('note').value})` to `api.call.main.save_note({id, text: byId('note').value})`. If dev is running, press Ctrl-C in its terminal. Run `hirsel check`, then start `hirsel dev` to generate the updated browser SDK. Open the new sign-in link in two tabs. Save a note in one tab. The other tab's `notes` subscription displays the committed row without reloading.

## Serve a static file from the Place

Create `web/dist/version.txt`.

```sh
printf '%s\n' 'notes v1' > web/dist/version.txt
```

In `main.hirsel`, add this branch at the start of `fn asset`, the route selector for the starter's `web/dist` directory.

```text
if path == b"/version" {
    return Some(std.wsock.Asset(name: "version.txt", content_type: "text/plain; charset=utf-8"))
}
```

Restart `hirsel dev` and open `/version` at the new loopback address it prints. The response is `notes v1`. `/version.txt` returns 404 because the selector maps only `/version` to that file.

## Add a Room or a scheduled job

Use `runner.room` when sessions need to exchange presence or messages. Members with the same room entry and argument join the same Room. Its admission view determines what each caller may do. Keep notes in Store so they outlive a membership. See [Room behavior](https://github.com/hirsel-lang/hirsel/blob/v0.4.4-pre/core/programs/runner/RUNNER-SPEC.md#4-subscriptions).

Use a Runner trigger for scheduled work. For a reminder, use `triggers.write` to record the job and its due time in the transaction that creates the reminder. The serving Place drives pending triggers against its Store and records their outcomes. For a recurring job, see `schedule.every` in the [schedule example](https://github.com/hirsel-lang/hirsel/blob/v0.4.4-pre/core/programs/runner/schedule_laws.hirsel).

## Run the Place on a host

Deploy the same application through Platform. Fleet adds placement and movement across enrolled hosts. Generate new client bindings when you build a release. See [Deploy a Place](https://hirsel.ai/docs/v0.4.4-pre/deploy.md) and [Fleet](https://hirsel.ai/docs/v0.4.4-pre/spec/fleet.md).
