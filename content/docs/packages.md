# Packages and registry

The preview registry at [`https://pkg.hirsel.ai`](https://pkg.hirsel.ai) serves signed, content-addressed libraries with their public interfaces and declared authority. Its transparency log has no independent witnesses yet.

## Browsing and adding packages

Inspect a library's versions and public interface in the browser. For example, open [Decimal 1.0.0](https://pkg.hirsel.ai/p/hirsel.ai/decimal@1/1.0.0) or [search the registry](https://pkg.hirsel.ai/search). Hirsel's built-in registry route points at `https://pkg.hirsel.ai`.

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

`hirsel prepare-closure` verifies the archive and writes a closure ready for guest compilation. `--max-bytes` bounds the complete transfer and `--max-packages` counts the root package and its dependencies.

## Auditing package authority

Every package row in `hirsel.hcfg` declares an `authority` list. Pure libraries work with `authority: []`. Run `hirsel audit` to check the whole closure against its declared ceilings.

```sh
hirsel audit
hirsel audit --json
```

## Enrolling a scope and publishing

Once your scope is enrolled, publish a single member, or a whole workspace in dependency order. Read the [registry specification](/docs/spec/registry/) and the [packages specification](/docs/spec/packages/).

```sh
hirsel publish
hirsel publish --workspace
```
