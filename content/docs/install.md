# Install

The Hirsel toolchain includes the compiler, the standard library and packages such as `store@1` and `runner@1`. On `main`, [Direct](/docs/building/#build-and-run) compiles both development and release builds. The v0.5.2-pre release uses Cranelift for development and LLVM for release builds.

## Start locally

Pick your build, platform and install method below; see [Releases](/releases/) for signed channels.

@install-matrix

## Your first project

{{project_routes}} `hirsel new` scaffolds a package with `main.hirsel`, `tests.hirsel` and a package manifest. On `main`, the manifest is `hirsel.hdata`. Use `hirsel test --all` to run the full suite. The commands below use the v0.5.2-pre release, which reads `hirsel.hcfg` and runs the suite with `hirsel test`.

```sh
hirsel new hello && cd hello
hirsel check     # types, ownership, capabilities and bounds
hirsel test      # every @test in its own process
hirsel run       # build a native binary and run it
hirsel build --release --set build.root_limit=67108864 -o hello
```

## Your first Place

Requires `v0.4.4-pre` or later{{place_routes}}. Run `hirsel new app --place` to scaffold a Place with a durable notes table, a live browser view, a local sign-in issuer and tests. `hirsel dev` generates the browser SDK on start:

```sh
hirsel new app --place
cd app
hirsel test
hirsel dev
```

Open the loopback sign-in link printed by `hirsel dev` and save a note.

## Hosted installer options

Use these options when installing `{{bootstrap_tag}}` for standalone projects.{{shell_note}}

```sh
# Custom install directory (default: $HOME/.hirsel)
curl -fsSL https://hirsel.ai/install.sh | env HIRSEL_VERSION={{bootstrap_tag}} HIRSEL_INSTALL_DIR="$HOME/my hirsel" sh

# Skip editing shell rc files (.bashrc / .zshrc / fish)
{{bootstrap_install}} -s -- --no-modify-path
```

## Uninstall

Uninstall Homebrew builds with `brew uninstall hirsel`. For a tarball setup, delete `$HOME/.local/opt/hirsel-<tag>` and drop that directory from your shell's `PATH`. For the hosted script, run the pinned command with `--uninstall`:

```sh
brew uninstall hirsel
```

```sh
{{bootstrap_install}} -s -- --uninstall{{uninstall_flags}}
```

## Read the installer

The full POSIX shell script served at `https://hirsel.ai/install.sh` is shown below. Inspect it before piping to `sh`.

@installer
