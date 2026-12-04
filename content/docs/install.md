# Install

One toolchain bundles Cranelift, LLVM, the standard library, the simulation runtime, the profiler and a link kit, alongside `store@1` and `runner@1`.

## Linux

Hirsel `v0.4.4-pre` is available on [GitHub](https://github.com/hirsel-lang/hirsel/releases/tag/v0.4.4-pre) for x86_64 and ARM64 with glibc 2.28 or later. Use the archive and its GitHub SHA-256 checksum. The signed release channel is on `{{bootstrap_tag}}`.

```sh
tag=v0.4.4-pre
install_dir="$HOME/.local/opt/hirsel-$tag"

(
    set -eu
    arch=$(uname -m)
    case "$(uname -s):$arch" in
        Linux:x86_64|Linux:aarch64) ;;
        *) printf 'This release archive requires Linux x86_64 or ARM64\n' >&2; exit 1 ;;
    esac
    archive="hirsel-$tag-$arch-unknown-linux-gnu.tar.gz"
    base="https://github.com/hirsel-lang/hirsel/releases/download/$tag"
    downloads=$(mktemp -d)
    trap 'rm -rf "$downloads"' 0
    cd "$downloads"
    curl -fsSLO "$base/SHA256SUMS"
    curl -fsSLO "$base/$archive"
    awk -v file="$archive" '$2 == file { print; count++ } END { if (count != 1) exit 1 }' \
        SHA256SUMS > archive.sha256
    sha256sum --strict -c archive.sha256
    mkdir -p "$(dirname "$install_dir")"
    mkdir "$install_dir"
    tar -xzf "$archive" -C "$install_dir"
) && export PATH="$install_dir:$PATH"
```

Add the same directory to your shell's `PATH` for future sessions. Run `hirsel version` to confirm the installed tag.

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
hirsel build --release -o hello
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

Use these options with the hosted `{{bootstrap_tag}}` installer. To remove the Linux archive install, remove its directory from your shell's `PATH` and delete the directory you extracted.

```sh
# Custom install directory (default: $HOME/.hirsel)
curl -fsSL https://hirsel.ai/install.sh | env HIRSEL_VERSION={{bootstrap_tag}} HIRSEL_INSTALL_DIR="$HOME/my hirsel" sh

# Skip editing shell rc files (.bashrc / .zshrc / fish)
{{bootstrap_install}} -s -- --no-modify-path
```

```sh
curl -fsSL https://hirsel.ai/install.sh | sh -s -- --uninstall{{uninstall_flags}}
```

## Read the installer

The installer served at `https://hirsel.ai/install.sh` is shown in full below.

@installer
