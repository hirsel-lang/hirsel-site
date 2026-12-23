# Install

The Hirsel toolchain bundles the compiler, the standard library, and packages such as `store@1` and `runner@1`. The published `v0.5.2-pre` release uses Cranelift for development builds, LLVM for release builds, and `hirsel.hcfg` manifests. On `main`, [Direct](/docs/building/#build-and-run) compiles both development and release builds, manifests use `hirsel.hdata`, and full suites run with `hirsel test --all`.

## Start locally

Pick a build, platform, and install method below, or verify a signed release on [Releases](/releases/).

@install-matrix

## Your first project

{{project_routes}} `hirsel new` scaffolds `main.hirsel`, `tests.hirsel`, and a package manifest (`hirsel.hcfg` on `v0.5.2-pre`; `hirsel.hdata` on `main`). These commands target the published `v0.5.2-pre` release (use `hirsel test --all` on `main`):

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
{{bootstrap_install}} -s -- --uninstall{{uninstall_flags}}
```

## Read the installer

The full POSIX shell script served at `https://hirsel.ai/install.sh` is shown below. Inspect it before piping to `sh`.

@installer
