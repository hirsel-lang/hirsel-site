# Packages and registry

The preview registry at [`https://pkg.hirsel.ai`](https://pkg.hirsel.ai) serves signed, content-addressed libraries with their public interfaces and declared authority. Its transparency log has no independent witnesses yet.

## Browsing and adding packages

Inspect a library's versions and public interface in the browser. For example, open [Decimal 1.0.0](https://pkg.hirsel.ai/p/hirsel.ai/decimal@1/1.0.0) or [search the registry](https://pkg.hirsel.ai/search). Hirsel's built-in registry route points at `https://pkg.hirsel.ai`.

A package release can include a publisher README or usage guide. See [the Analytics README](https://pkg.hirsel.ai/p/hirsel.ai/analytics@1/1.0.2/README.html) for an example. The registry authenticates those bytes with the release. It labels the content as untrusted publisher text.

```sh
hirsel add hirsel.ai/archive@1.0.0
hirsel update
```

A major such as `hirsel.ai/archive@1` selects the newest release that has passed the automatic-selection wait (72 hours by default). An exact version takes a newer release now.

## Pack a library offline

Create the library with a scoped package name. This scaffold writes `example.com/bytesize` into `hirsel.hcfg` and creates the `bytesize` directory. Packing requires a scoped name. Registry enrollment is required for publishing.

```sh
hirsel new example.com/bytesize --lib
cd bytesize
hirsel check
hirsel test
hirsel pack . -o ../bytesize.hpkg
hirsel inspect ../bytesize.hpkg --interface
hirsel prepare-closure ../bytesize.hpkg --output ../bytesize.closure --max-bytes 10000000 --max-packages 10
```

`hirsel check` validates the source. `hirsel test` builds and runs the manifest's test suites with their configured grants and limits. `hirsel pack` writes the package and its exact dependency closure, using locally available dependencies. Keep the `.hpkg` extension so this release recognizes the archive in `hirsel inspect`. To inspect source before packing, use `hirsel inspect . --interface`.

`hirsel inspect ../bytesize.hpkg --interface` prints the archive's public declarations. `hirsel prepare-closure` verifies the archive, exits 0 without printing a receipt and writes the verified bytes to `../bytesize.closure`. To confirm that the files match, run `cmp ../bytesize.hpkg ../bytesize.closure`. Pass the closure bytes to `compiler.closure` for [guest compilation](/docs/spec/packing/#guest-source).

`--max-bytes` bounds the complete transfer and `--max-packages` counts the root package and its dependencies.

To make a packed library an ordinary dependency, put its `.hpkg` in the consumer workspace and run `hirsel add ./bytesize.hpkg` from the consumer directory. Keep the packed library's scoped name.

## Auditing package authority

Every package row in `hirsel.hcfg` declares an `authority` list. Pure libraries work with `authority: []`. Run [`hirsel audit`](/docs/spec/cli/#auditing-dependencies) to compare each external dependency's reachable authority with its declared ceiling. A project that uses only bundled `std` can pass with zero rows.

```sh
hirsel audit
hirsel audit --json
```

## Enrolling a scope and publishing

With a toolchain that supports publisher docs, put `README.md` or `USAGE.md` in the library directory before packing or publishing. The two files share a 64 KiB payload limit, including framing. Hirsel records a separate docs digest. Editing these files leaves the package's code root unchanged.

Once your scope is enrolled, publish a single member, or a whole workspace in dependency order. Read the [registry specification](/docs/spec/registry/) and the [packages specification](/docs/spec/packages/).

```sh
hirsel publish
hirsel publish --workspace
```
