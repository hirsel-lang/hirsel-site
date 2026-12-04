# First day with Hirsel

> Documentation for Hirsel `v0.4.4-pre`. Always run `hirsel explain primer` from your installed binary as the exact authority for your installed version.

## Install

Follow the [install guide](https://hirsel.ai/docs/install/) for your platform. Confirm that the CLI is on your PATH.

```sh
hirsel version
```

On Windows 11, follow the [Ubuntu WSL2 setup](https://hirsel.ai/docs/v0.4.4-pre/faq.md#ubuntu-on-wsl2). WSL2 is pending a desktop smoke test. Use the first-day instructions that match the release you install.

## Run an application

```sh
hirsel new hello
cd hello
hirsel check
hirsel test
hirsel run
```

You should see `Hello, Hirsel!`. Edit `main.hirsel` and run the same checks to try a change.

## Add a library

From `hello`, add the decimal library and review the resulting authority.

```sh
hirsel add hirsel.ai/decimal@1.0.0
hirsel audit
hirsel test
```

The built-in route resolves this package through the preview registry. An exact version takes a release before the registry's automatic-selection wait has passed. Commit both `hirsel.hcfg` and `hirsel.lock` with the change.

## Develop a Place

From the directory containing `hello`, create a second project. A Place keeps durable state and serves an interface over HTTP.

```sh
hirsel new notes --place && cd notes
hirsel dev
```

Open the loopback sign-in link that dev prints and add a note. Dev generates the
web SDK, rebuilds as you save edits and keeps the last working build serving if
an edit fails. Press Ctrl-C in the dev terminal to stop it. Follow the [Store query and transaction example](https://hirsel.ai/docs/v0.4.4-pre/places/#add-a-recovered-transaction) to extend the starter.

## Deploy a Place

Follow [Deploy a Place](https://hirsel.ai/docs/v0.4.4-pre/deploy.md) to package the web assets and set the HTTPS route. Use a running host and set `HIRSEL_CONTEXT` to the context name or absolute pin file.

```sh
hirsel data check hirsel.hcfg --json
hirsel deploy . --context "$HIRSEL_CONTEXT" --plan --json > deploy-plan.json
hirsel op inspect @deploy-plan.json
hirsel op decide @deploy-plan.json --context "$HIRSEL_CONTEXT" --wait
```

Review the plan before approving it. Review each later held stage before deciding it.

Run `hirsel explain first-day` or `hirsel explain cookbook` to read either guide offline.

To share an archive or prepare a closure for guest compilation, follow [Pack a library offline](https://hirsel.ai/docs/packages/#pack-a-library-offline).

## Publish a library

Create a library with `hirsel new mylib --lib`, enter `mylib`, and set a scoped package name in `hirsel.hcfg`. For an enrolled scope, make your publisher or owner key available to the CLI.

```sh
hirsel test
hirsel publish
```

On the first publish to an unclaimed scope, follow the proof instructions if Hirsel asks you to verify control of the scope. See the [registry CLI reference](https://hirsel.ai/docs/v0.4.4-pre/spec/cli.md#registry-publication-and-routing) for enrollment, recovery and signing details.
