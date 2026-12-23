# Hirsel syntax highlighting

`local/hirsel_highlight` uses only the Hirsel standard library. The module
`hirsel_highlight` accepts a complete UTF-8 string and needs no grants.

```hirsel
let limits = hirsel_highlight.Limits(max_bytes: 4096, max_tokens: 1024, max_depth: 64)
let source = "// π\nfn greet() {}"
let Ok(take spans) = hirsel_highlight.ranges(source, limits) else {
    fail("highlight budget exceeded")
}
assert(spans[1].start == 6 && spans[1].end == 8)
assert(hirsel_highlight.css(spans[1].kind) == "k")
```

## Contract

`ranges(source: String, limits: Limits) -> Result[List[Range], Error]` returns
ordered, nonempty, disjoint half-open byte ranges. Both offsets are UTF-8 scalar
boundaries measured from the beginning of the string. No range includes a CR
or LF. Preserve gaps, including the final gap, as plain source. Renderers must
escape text for their output format.

`css(kind: Kind) -> String` maps each category to a site class.

| Kind | Class | Examples |
| --- | --- | --- |
| Keyword | k | Reserved words, control flow, contextual modes |
| Definition | d | Names declared by `fn` and `type` |
| TypeName | t | Type paths, numeric types, bounds, variant declarations, attributes |
| Value | v | Numbers, booleans, characters, bytes, string fragments, raw lines |
| Operator | o | Operators, delimiters and brackets |
| Comment | c | Line and doc comments |

Limits are inclusive. `ByteLimit` rejects oversized input before scanning.
`TokenLimit` counts lexical tokens including comments, unstyled identifiers
and individual attribute parts. Whitespace costs bytes only. `DepthLimit`
counts simultaneously open brackets, braces, parentheses and interpolation
fields. A refusal returns no prefix. Iterative passes use token positions and
paired delimiter indices. Storage scales with token count and nesting depth.

Run `hirsel test . --all --locked` from this directory. The [laws](tests/laws.hirsel)
cover exact ranges and colors, nested and escaped interpolation, type and
value positions, operators, raw delimiters, recovery and resource boundaries.

## Scope and gaps

The lexer applies Hirsel's physical-line recovery to comments, quotes and
interpolation. Multiline declarations keep their structural context. A
`#|` line is literal text. Only `//` introduces a comment. A format field
highlights its expression and keeps the optional format specifier plain.
The site palette leaves labels, tuple indices and `noalloc` unstyled. Hex
byte literals and the explicit-call `::` token follow the compiler lexer.

The classifier uses surrounding syntax. It has no name resolution, parser
diagnostics, injection queries or incremental editing state. Ambiguous
constructor patterns, callable types, contextual identifiers and incomplete
declarations may differ from a full parse. Single-line attributes with one
argument receive one range. Complex or multiline attribute arguments keep
their own token colors. Malformed snippets still receive local highlighting.
Run the compiler separately to validate source.

## Implementation references

The implementation and examples were written independently. No external
source, fixtures or runtime dependencies are bundled.

* Tree-sitter `74af8ee538ee507602cf77e7d536f667c9f06d66`
  ([MIT](https://github.com/tree-sitter/tree-sitter/blob/74af8ee538ee507602cf77e7d536f667c9f06d66/LICENSE)).
  The [event iterator](https://github.com/tree-sitter/tree-sitter/blob/74af8ee538ee507602cf77e7d536f667c9f06d66/crates/highlight/src/highlight.rs)
  and [highlight tests](https://github.com/tree-sitter/tree-sitter/blob/74af8ee538ee507602cf77e7d536f667c9f06d66/crates/cli/src/tests/highlight_test.rs)
  informed byte offsets, source gaps and tests for nested spans.
* rust-analyzer `9c5e241101c9cabcb764212cab37d56a7dae2ff8`
  ([MIT](https://github.com/rust-lang/rust-analyzer/blob/9c5e241101c9cabcb764212cab37d56a7dae2ff8/LICENSE-MIT)
  or [Apache-2.0](https://github.com/rust-lang/rust-analyzer/blob/9c5e241101c9cabcb764212cab37d56a7dae2ff8/LICENSE-APACHE)).
  See [range flattening](https://github.com/rust-lang/rust-analyzer/blob/9c5e241101c9cabcb764212cab37d56a7dae2ff8/crates/ide/src/syntax_highlighting/highlights.rs),
  [format strings](https://github.com/rust-lang/rust-analyzer/blob/9c5e241101c9cabcb764212cab37d56a7dae2ff8/crates/ide/src/syntax_highlighting/format.rs)
  and [highlight tests](https://github.com/rust-lang/rust-analyzer/blob/9c5e241101c9cabcb764212cab37d56a7dae2ff8/crates/ide/src/syntax_highlighting/tests.rs)
  for nested tokens, raw strings and escapes.
* Hirsel `d911f51055d06c03f47341dbdcb6f7b3fe74a26f`
  ([MIT](https://github.com/hirsel-lang/hirsel/blob/d911f51055d06c03f47341dbdcb6f7b3fe74a26f/LICENSE)).
  The [lexer](https://github.com/hirsel-lang/hirsel/blob/d911f51055d06c03f47341dbdcb6f7b3fe74a26f/crates/hirsel-core-syntax/src/lexer.rs),
  [punctuation table](https://github.com/hirsel-lang/hirsel/blob/d911f51055d06c03f47341dbdcb6f7b3fe74a26f/crates/hirsel-core-syntax/src/lexer_tables.rs)
  and [syntax tests](https://github.com/hirsel-lang/hirsel/blob/d911f51055d06c03f47341dbdcb6f7b3fe74a26f/crates/hirsel-core-syntax/src/tests.rs)
  define lexical boundaries. The [editor grammar](https://github.com/hirsel-lang/hirsel/blob/d911f51055d06c03f47341dbdcb6f7b3fe74a26f/editors/tree-sitter-hirsel/rules.js),
  [highlight query](https://github.com/hirsel-lang/hirsel/blob/d911f51055d06c03f47341dbdcb6f7b3fe74a26f/editors/tree-sitter-hirsel/queries/highlights.scm),
  [scanner corpus](https://github.com/hirsel-lang/hirsel/blob/d911f51055d06c03f47341dbdcb6f7b3fe74a26f/editors/tree-sitter-hirsel/test/corpus/scanner.txt),
  [explicit-call corpus](https://github.com/hirsel-lang/hirsel/blob/d911f51055d06c03f47341dbdcb6f7b3fe74a26f/editors/tree-sitter-hirsel/test/corpus/explicit-calls.txt)
  and [contextual word tests](https://github.com/hirsel-lang/hirsel/blob/d911f51055d06c03f47341dbdcb6f7b3fe74a26f/editors/tree-sitter-hirsel/check-corpus)
  informed the site categories and context rules.
