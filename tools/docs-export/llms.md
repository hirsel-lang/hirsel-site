# Hirsel

A Place serves typed calls and live queries over durable Store transactions. These web docs track `{ref}`.

Start with `hirsel help`.{start} Use `hirsel help COMMAND` for flags. With the offline bundle, run `hirsel docs search QUERY` then `hirsel docs show ID` using an ID from the results. Read `hirsel docs show guide/primer` or `hirsel explain primer` without the bundle.

## Match the docs to your toolchain

| Toolchain | Lookup |
| --- | --- |
| Before v0.5.0-pre | Use `hirsel explain OWN-7` for a diagnostic and `hirsel inspect --std --interface` for installed signatures. |
| v0.5.0-pre | Search the signed offline docs with `hirsel docs search ownership`. Read the installed language rules with `hirsel docs show guide/primer`. |
| v0.5.1-pre and later | Also search built-ins, locked dependencies and the registry with `hirsel search jwt` (`--local` offline), and read cards with `hirsel info std.jwt` or `hirsel info hirsel.ai/decimal@1`. |

## Look up a package

Read the [live registry catalog](https://pkg.hirsel.ai/llms.txt) or its [JSON index](https://pkg.hirsel.ai/index.json). A [package card](https://pkg.hirsel.ai/p/hirsel.ai/decimal@1/metadata.json) lists checked exports and authority. Connect an MCP client to the [registry server](https://pkg.hirsel.ai/mcp) for programmatic discovery.

## Guides and references

{guides}

Docs pages serve Markdown with `Accept: text/markdown`. The [full bundle](https://hirsel.ai/llms-full.txt) includes the primer and working examples. See [frozen editions](https://hirsel.ai/docs/editions.json) for historical releases.

The [capability map](https://hirsel.ai/docs/std/capabilities.md) follows.
