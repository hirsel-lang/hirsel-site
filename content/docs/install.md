# Install

The Hirsel toolchain bundles the compiler, the standard library, and packages such as `store@1` and `runner@1`. [One compiler](/docs/building/#build-and-run), written in Hirsel, makes both development and release builds.

## Start locally

Pick a build, platform, and install method below, or verify a signed release on [Releases](/releases/).

@install-matrix

To try new work from `main` early, see the opt-in [Developer Build](/dev/). It can break, and it is not the recommended install.

## Your first project

`hirsel new` creates a package with `main.hirsel`, `tests.hirsel` and its manifest, `hirsel.hdata`:

```sh
hirsel new hello && cd hello
hirsel check        # types, ownership, capabilities and bounds
hirsel test --all   # every @test in its own process
hirsel run          # build a native binary and run it
hirsel build --release -o hello
```

## Your first Place

A Place is a server with its own durable Store. `hirsel new app --place` creates one with a notes table, a live browser view, local sign-in and tests. The tests need the capabilities they use, so grant each one:

```sh
hirsel new app --place
cd app
hirsel test --all --grant Clock --grant Random --grant Telemetry --grant Tasks --grant Net
hirsel dev
```

`hirsel dev` also generates the browser SDK. Open the sign-in link it prints and save a note.

## Hosted installer options

Use these options when installing `{{bootstrap_tag}}` on Linux.{{shell_note}}

```sh
# Custom install directory (default: $HOME/.hirsel)
curl -fsSL https://hirsel.ai/install.sh | env HIRSEL_VERSION={{bootstrap_tag}} HIRSEL_INSTALL_DIR="$HOME/my hirsel" sh

# Skip editing shell rc files (.bashrc / .zshrc / fish)
{{bootstrap_install}} -s -- --no-modify-path
```

## Uninstall

Uninstall Homebrew builds with `brew uninstall hirsel`. For a tarball setup, delete `$HOME/.local/opt/hirsel-<tag>` and drop that directory from your shell's `PATH`. For the hosted script, stop every Hirsel process that uses the install, then run the pinned command with `--uninstall`:

```sh
brew uninstall hirsel
```

```sh
{{bootstrap_install}} -s -- --uninstall --quiesced
```

## Read the installer

The full POSIX shell script served at `https://hirsel.ai/install.sh` is shown below. Inspect it before piping to `sh`.

@installer
