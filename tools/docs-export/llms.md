# Hirsel

A Place serves typed calls and live queries over durable Store transactions. These web docs track `{ref}`.

Start with `hirsel help`.{start} Use `hirsel help COMMAND` for flags. With the offline bundle, run `hirsel docs search QUERY` then `hirsel docs show ID` using an ID from the results. Read `hirsel docs show guide/primer` or `hirsel explain primer` without the bundle.

## Ask your toolchain

The installed toolchain is the authority for its own version. Search its signed offline docs with `hirsel docs search ownership`, and explain a diagnostic with `hirsel explain OWN-7`. `hirsel search jwt` searches built-ins, locked dependencies and the registry (`--local` stays offline). Read a card with `hirsel info std.jwt` or `hirsel info hirsel.ai/decimal@1`.

## Look up a package

Read the [live registry catalog](https://pkg.hirsel.ai/llms.txt) or its [JSON index](https://pkg.hirsel.ai/index.json). A [package card](https://pkg.hirsel.ai/p/hirsel.ai/decimal@1/metadata.json) lists checked exports and authority. Connect an MCP client to the [registry server](https://pkg.hirsel.ai/mcp) for programmatic discovery.

## Guides and references

{guides}

Docs pages serve Markdown with `Accept: text/markdown`. The [full bundle](https://hirsel.ai/llms-full.txt) includes the primer and working examples. See [frozen editions](https://hirsel.ai/docs/editions.json) for historical releases.

The [capability map](https://hirsel.ai/docs/std/capabilities.md) follows.
