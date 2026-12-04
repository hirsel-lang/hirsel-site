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
