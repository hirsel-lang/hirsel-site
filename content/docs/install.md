# Install

One toolchain bundles Cranelift, LLVM, the standard library, the simulation runtime, the profiler and a link kit, alongside `store@1` and `runner@1`.

Linux installs Hirsel `v0.4.4-pre` from GitHub, through Homebrew or the release archive. macOS installs `{{bootstrap_tag}}` from the signed release channel until the `v0.4.4-pre` macOS build is qualified.

## Linux

Hirsel `v0.4.4-pre` is available on [GitHub](https://github.com/hirsel-lang/hirsel/releases/tag/v0.4.4-pre) for x86_64 and ARM64 with glibc 2.28 or later.

### Homebrew

The [Hirsel tap](https://github.com/hirsel-lang/homebrew-tap) installs the newest GitHub release, `v0.4.4-pre`, and checks its archive against the release's SHA-256 checksums.

```sh
brew install hirsel-lang/tap/hirsel
```

### Release archive

Download the archive, check it against its GitHub SHA-256 checksum and add it to your `PATH`.

```sh
{{linux_archive_install}}
```

Add the same directory to your shell's `PATH` for future sessions. Run `hirsel --version` to confirm the installed tag. With this archive, the first line reads `hirsel 0.4.4-pre`, followed by the toolchain's provenance digests.

## macOS

The `v0.4.4-pre` macOS build is pending qualification. On Apple Silicon with macOS 26 or later, install `{{bootstrap_tag}}` with the hosted script. Its macOS binaries carry ad-hoc signatures.

```sh
{{bootstrap_install}}
```

## Windows

Windows 11 with Ubuntu on WSL2 is pending a desktop smoke test. Try the Linux toolchain in the guest. The FAQ has the [WSL2 steps](/docs/faq/#ubuntu-on-wsl2).

## Your first project

`hirsel new` scaffolds a package with `hirsel.hcfg`, `main.hirsel` and `tests.hirsel`:

```sh
hirsel new hello && cd hello
hirsel check     # types, ownership, capabilities and bounds
hirsel test      # every @test in its own process
hirsel run       # build a native binary and run it
hirsel build --release --set build.root_limit=67108864 -o hello
```

## Your first Place

Use Hirsel `v0.4.4-pre` or later for this example. Run `hirsel new app --place` to create a Place with a durable notes table, a live browser view, a local issuer for sign-in and tests. The `hirsel dev` command generates the browser SDK and prints a loopback sign-in link.

```sh
hirsel new app --place
cd app
hirsel test
hirsel dev
```

## Hosted installer options

Use these options with the hosted `{{bootstrap_tag}}` installer.

```sh
# Custom install directory (default: $HOME/.hirsel)
curl -fsSL https://hirsel.ai/install.sh | env HIRSEL_VERSION={{bootstrap_tag}} HIRSEL_INSTALL_DIR="$HOME/my hirsel" sh

# Skip editing shell rc files (.bashrc / .zshrc / fish)
{{bootstrap_install}} -s -- --no-modify-path
```

## Uninstall

Remove a Homebrew install with Homebrew. To remove a release archive install, delete the directory you extracted and remove it from your shell's `PATH`. Remove a hosted installer install with the same pinned installer:

```sh
brew uninstall hirsel
```

```sh
{{bootstrap_install}} -s -- --uninstall{{uninstall_flags}}
```

## Read the installer

The installer served at `https://hirsel.ai/install.sh` is shown in full below.

@installer
