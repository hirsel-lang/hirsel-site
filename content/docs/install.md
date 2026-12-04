# Install

One toolchain bundles Cranelift, LLVM, the standard library, the simulation runtime, the profiler and a link kit, alongside `store@1` and `runner@1`.

```sh
curl -fsSL https://hirsel.ai/install.sh | sh
```

| Platform | Requirement |
| --- | --- |
| Linux | x86_64 with glibc 2.28 or later. Linux on musl is not supported yet. |
| macOS | Apple Silicon (`aarch64-apple-darwin`), macOS 26 or later. The binaries are ad-hoc signed, so the install needs no extra step. |
| Windows | Windows 11 with Ubuntu on WSL2 is pending a desktop smoke test. Try the Linux toolchain in the guest; the FAQ has the [WSL2 steps](/docs/faq/#ubuntu-on-wsl2). |

## Your first Place

Run `hirsel new app --place` to create a stateful backend with a durable table, a live browser view, local JWT auth, simulated S3 storage and tests. Use `hirsel new hello` when you want a small standalone binary without Runner.

```sh
hirsel new app --place
cd app
hirsel test
hirsel sdk ts . --output .bindings
hirsel dev
```

## Your first project

`hirsel new` scaffolds a package with `hirsel.hcfg`, `main.hirsel` and `tests.hirsel`:

```sh
hirsel new hello && cd hello
hirsel check     # types, ownership, capabilities and bounds
hirsel test      # every @test in its own process
hirsel run       # build a native binary and run it
hirsel build --release -o hello
```

## Pin a version or uninstall

Pin a release, choose an install prefix, or leave your shell rc files alone:

```sh
# Pin a specific release tag
curl -fsSL https://hirsel.ai/install.sh | env HIRSEL_VERSION={{pin_tag}} sh

# Custom install directory (default: $HOME/.hirsel)
curl -fsSL https://hirsel.ai/install.sh | env HIRSEL_INSTALL_DIR="$HOME/my hirsel" sh

# Skip editing shell rc files (.bashrc / .zshrc / fish)
curl -fsSL https://hirsel.ai/install.sh | sh -s -- --no-modify-path
```

```sh
curl -fsSL https://hirsel.ai/install.sh | sh -s -- --uninstall{{uninstall_flags}}
```

## Read the installer

The installer served at `https://hirsel.ai/install.sh` is shown in full below.

@installer
