# Packages and registry

The preview registry at [`https://pkg.hirsel.ai`](https://pkg.hirsel.ai) serves signed, content-addressed libraries with their public interfaces and declared authority. Its transparency log has no independent witnesses yet.

## Browsing and adding packages

Inspect any library in the browser at `https://pkg.hirsel.ai/p/<name>@<major>`, or search at [`https://pkg.hirsel.ai/search`](https://pkg.hirsel.ai/search). Hirsel's built-in registry route already points at `https://pkg.hirsel.ai`, so there is nothing to configure.

```sh
hirsel add hirsel.ai/archive@1.0.0
hirsel update
```

A major such as `hirsel.ai/archive@1` selects the newest release that has passed the automatic-selection wait (72 hours by default). An exact version takes a newer release now.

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
