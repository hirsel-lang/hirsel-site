# Install

One toolchain bundles Cranelift, LLVM, the standard library, the simulation runtime, the profiler and a link kit, alongside `store@1` and `runner@1`.

## Start locally

Choose a build, your platform and an install method to get the exact command. Every enabled command was checked against the signed release catalog or its GitHub release when this page was built. These commands select exact versions. See [Releases](/releases/) for the current signed channels.

@install-matrix

## Your first project

The hosted `{{bootstrap_tag}}` installer supports this standalone project.

`hirsel new` scaffolds a package with `hirsel.hcfg`, `main.hirsel` and `tests.hirsel`:

```sh
hirsel new hello && cd hello
hirsel check     # types, ownership, capabilities and bounds
hirsel test      # every @test in its own process
hirsel run       # build a native binary and run it
hirsel build --release --set build.root_limit=67108864 -o hello
```

## Your first Place

Use `{{release_tag}}` for this Place example. In the selector, choose a Linux x86-64 or ARM64 Homebrew or tarball command for that version.

Run `hirsel new app --place` to create a Place with a durable notes table, a live browser view, a local issuer for sign-in and tests. The `hirsel dev` command generates the browser SDK.

```sh
hirsel new app --place
cd app
hirsel test
hirsel dev
```

Open the loopback sign-in link printed by `hirsel dev` and save a note.

## Hosted installer options

Use these options when installing `{{bootstrap_tag}}` for standalone projects.

```sh
# Custom install directory (default: $HOME/.hirsel)
curl -fsSL https://hirsel.ai/install.sh | env HIRSEL_VERSION={{bootstrap_tag}} HIRSEL_INSTALL_DIR="$HOME/my hirsel" sh

# Skip editing shell rc files (.bashrc / .zshrc / fish)
{{bootstrap_install}} -s -- --no-modify-path
```

## Uninstall

Remove a Homebrew install with Homebrew. To remove a tarball install, delete its `$HOME/.local/opt/hirsel-<tag>` directory and remove it from your shell's `PATH`. Remove a hosted installer install with the same pinned installer:

```sh
brew uninstall hirsel
```

```sh
{{bootstrap_install}} -s -- --uninstall{{uninstall_flags}}
```

## Read the installer

The installer served at `https://hirsel.ai/install.sh` is shown in full below.

@installer
