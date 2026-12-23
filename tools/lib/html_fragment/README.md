# HTML fragment events

`local/html_fragment@1` is a pure Hirsel package for authored UTF-8 fragments. It needs only the toolchain standard library and no grants. It returns a complete list of events or a problem. It never silently repairs an unbalanced tree.

```hirsel
let events = result.unwrap(html_fragment.parse("<A href=/docs/>R&amp;D</a>"))
```

This produces an `Open` for `a` with `href` equal to `/docs/`, a `Text` containing `R&D`, and a `Close` for `a`. Handle `Error(problem)` instead of unwrapping when processing untrusted input. Parsing does **not** make HTML safe to render.

## API

- `parse(s)` returns `Result[List[Event], Problem]`. Each event has a half-open UTF-8 byte range `[start, end)` in the input and a `token`. Ranges cover the original spelling, including delimiters. A problem carries an absolute byte `offset` and a diagnostic `message`. EOF errors can point one past the last byte.
- `parse_with(s, limits)` uses caller-supplied inclusive limits. `defaults()` allows 1,048,576 input bytes, 65,536 events including comments and closing tags, 128 simultaneously open elements and 128 attributes per tag. Zero means zero. The parser uses an explicit stack and checks duplicate attribute names against earlier names on the same tag. Keep the attribute limit modest because that check is quadratic in the attribute count. The caller still supplies the Hirsel memory budget.
- `unescape(s)` returns `Result[String, Problem]` and applies one pass of the same reference rules to plain text. This helper has no fragment limits. Bound the supplied string separately.

## Token rules

- `Open(Tag)` carries an ASCII-lowercased name, ordered attributes and an `empty` flag. Element names start with an ASCII letter. Attribute names use ASCII case folding too. Bare attributes have value `None`. Both kinds of quoted value and nonempty unquoted values yield `Some(value)`. A slash in an unquoted value belongs to the value. Leave whitespace before `/>` after such a value.
- `Close(name)` matches the most recent nonempty open tag. Explicit `/>` works on any element. The void names are `area base br col embed hr img input link meta param source track wbr`. Neither form of empty element has a closing event.
- `Text` decodes references, as do attributes. A less-than sign followed by anything except an ASCII letter, slash, exclamation mark or question mark is text. `Comment` preserves the body between `<!--` and `-->`.
- `RawText` preserves the body of `script style xmp iframe noembed noframes`. `Rcdata` decodes references in `textarea title` while keeping markup as text. Both stop at their own case-insensitive end tag with a name boundary. Empty bodies produce no text event.
- All 2,125 semicolon-terminated HTML names are case-sensitive, including two-scalar expansions. Decimal and hexadecimal references denote Unicode scalar values directly. A bare ampersand or reference without a semicolon remains literal. Unknown terminated names and invalid numeric references such as zero, surrogates and overflow are errors.

## Scope and gaps

The parser refuses NUL in fragments, duplicate attributes, malformed tag syntax, unsupported declarations, unclosed comments, and missing, mismatched or extra closing tags. It preserves original line endings. There is no browser tree construction, optional-end-tag inference, namespace switching, DOCTYPE, CDATA, script double-escape state, Windows-1252 numeric remapping, legacy semicolon omission, streaming input or malformed HTML recovery. Attribute, element, URL and rendering policy belong to the consumer.

Run `hirsel test . --all --locked --rerun` in this directory. The laws cover spans, ordered attributes, delimiters, raw and escapable text, references, long runs, diagnostic positions and limit boundaries.

## Reference work

I read the following implementations and tests at fixed revisions. The parser and laws were written independently. The named character data is the only imported material.

- [parse5 tokenizer](https://github.com/inikulin/parse5/blob/33bbf0ea0f9df93115421fa2c9825d74a9bee2f3/packages/parse5/lib/tokenizer/index.ts), [tokenizer tests](https://github.com/inikulin/parse5/blob/33bbf0ea0f9df93115421fa2c9825d74a9bee2f3/packages/parse5/lib/tokenizer/index.test.ts) and [location tests](https://github.com/inikulin/parse5/blob/33bbf0ea0f9df93115421fa2c9825d74a9bee2f3/packages/parse5/lib/tokenizer/tokenizer-location-info.test.ts), MIT, `33bbf0ea0f9df93115421fa2c9825d74a9bee2f3`. These informed end-tag lookahead, attribute separators, long runs and source spans.
- [CPython HTMLParser](https://github.com/python/cpython/blob/277c57dec13dc6f6dfd0d9d374501b4156e193c5/Lib/html/parser.py) and [tests](https://github.com/python/cpython/blob/277c57dec13dc6f6dfd0d9d374501b4156e193c5/Lib/test/test_htmlparser.py), PSF license, `277c57dec13dc6f6dfd0d9d374501b4156e193c5`. These informed bare versus empty attributes, slash handling in unquoted URLs and raw versus escapable text.
- [html5lib-tests tokenizer fixtures](https://github.com/html5lib/html5lib-tests/tree/c5495c539ca8a79c3c5107f5f14010bcff9a35d5/tokenizer) and [fixture validator](https://github.com/html5lib/html5lib-tests/blob/c5495c539ca8a79c3c5107f5f14010bcff9a35d5/lint_lib/lint.py), MIT, `c5495c539ca8a79c3c5107f5f14010bcff9a35d5`. The content-model, entity and numeric fixtures informed prefix, ambiguity and overflow cases.

The table in `src/html_fragment_refs.hirsel` derives from [namedEntities.test](https://github.com/html5lib/html5lib-tests/blob/c5495c539ca8a79c3c5107f5f14010bcff9a35d5/tokenizer/namedEntities.test). Its [MIT notice](html5lib-tests.LICENSE) accompanies the package. To rebuild the table, select `tests` entries whose `input` ends in a semicolon. Group by the first letter after the ampersand, preserving file order. Replace the initial ampersand with a vertical bar and append the Unicode scalars of `output[0][1]` as Hirsel escapes. Each bucket forms one string literal. The lookup always reads one scalar before checking for another delimiter, so a literal vertical bar is representable.
