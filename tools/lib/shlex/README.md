# local/shlex

Pure Hirsel lexer for shell-like text. It takes a UTF-8 string and needs no grants.
It never expands variables, globs or substitutions, reads other files or executes a command.

```hirsel
let cap = shlex.Limits(input_bytes: 4096, tokens: 64)
let args = result.unwrap(shlex.split("run 'two words' ''", false, cap))
assert(list.len(args) == 3 && args[1] == "two words" && args[2] == "")
let ts = result.unwrap(shlex.lex("a|'|'", shlex.Commands, cap))
assert(ts[1].boundary && !ts[2].boundary && ts[2].text == "|")
```

## API

- `split(input, comments, limits) -> Result[List[String], Problem]` follows
  Python's `shlex.split` with `posix=True`. Space, tab, CR and LF separate
  words. Quoted and unquoted fragments concatenate. Single quotes preserve
  everything inside. A backslash escapes the next scalar outside quotes,
  including LF. In double quotes it escapes only backslash and double quote.
  With comments enabled, an unescaped, unquoted `#` discards the rest of the
  line even in a word. Punctuation stays in the word.
- `lex(input, mode, limits) -> Result[List[Token], Problem]` retains the decoded
  `text`, the half-open UTF-8 byte range `[start, end)` in the original input
  and a `boundary` flag. `Words(comments)` gives the same words as `split`.
  `Commands` recognizes unquoted, unescaped `;`, `|`, `||`, `&`, `&&`
  and LF as separate boundary tokens. It starts comments only at the beginning
  of a word, removes backslash-LF outside single quotes, and also lets backslash
  escape dollar and backtick in double quotes.
- `Limits` sets inclusive maxima for input bytes and emitted tokens, counting
  empty words and boundaries. `Problem.offset` is zero-based. `InputLimit`
  reports the first disallowed byte before scanning, `TokenLimit` the start
  of the excess token, `UnclosedQuote(char)` the opening quote and
  `MissingEscape` the final backslash. Errors return no partial list.

## Scope and references

The lexer has no shell grammar, redirection or here-document support. It does
not group nested substitutions or validate operator sequences. It omits
non-POSIX splitting, quoting for output, joining, source stacks and configurable
punctuation. The site checker stages `shlex.hirsel` as a module, uses
`Words(false)` for inline examples and `Commands` for shell lines joined at
trailing backslashes or inside an open quote in a Hirsel example. It treats inline `hirsel:` diagnostics as data. It checks
examples containing literal `hirsel`, with a limit of 1 MiB and 65,536 tokens
per example. It does not interpret entire scripts.

- CPython [implementation](https://github.com/python/cpython/blob/32b51e34318e6dd355f3fb40b8abf94c205444b1/Lib/shlex.py)
  and [tests](https://github.com/python/cpython/blob/32b51e34318e6dd355f3fb40b8abf94c205444b1/Lib/test/test_shlex.py)
  at `32b51e34318e6dd355f3fb40b8abf94c205444b1` define the word-mode reference.
- Rust shell-words 1.1.1 [implementation](https://github.com/tmiasko/shell-words/blob/8d2868b0edadbd5572acd7ed25b6be890c2781b7/src/lib.rs#L126)
  and [tests](https://github.com/tmiasko/shell-words/blob/8d2868b0edadbd5572acd7ed25b6be890c2781b7/src/lib.rs#L350)
  at `8d2868b0edadbd5572acd7ed25b6be890c2781b7` informed command-mode
  comments, escapes and continuations. Rust keeps CR and a final unquoted
  backslash as data and has no operator tokens. Both Hirsel modes split on
  unquoted CR and reject a dangling escape.

Run `hirsel test . --all --locked --offline --rerun -j 2` in this directory. The laws use independent examples. A separate local comparison matched
all 62 CPython POSIX rows, 1,170 generated CPython cases with comments on and
off, and 348 Rust cases comparing command words after removing boundaries
on the shared syntax. Neither reference is a runtime or test dependency.
