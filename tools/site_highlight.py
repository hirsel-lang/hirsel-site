#!/usr/bin/env python3
"""Colour the landing page's Hirsel proof with the editor grammar.

Reads the code block between the HIRSEL_PROOF_HL markers in site/index.html, takes its text
(tags dropped, entities decoded), parses it with the Hirsel checkout's editors/tree-sitter-hirsel
(HIRSEL_REPO) and queries/highlights.scm, and writes it back as `<pre><code>` lines of `.k`, `.d`,
`.t`, `.v`, `.o` and `.c` spans, the classes the /docs/ code cards use (tools/site_docs.py). The
page ships plain spans and no parser. The snippet's text is never rewritten; one that does not
parse is reported and nothing is written. To change the proof, edit its text between the markers
(spans may be dropped) and run this script.

Usage: tools/site_highlight.py [--check]
Needs a C compiler and py-tree-sitter 0.25.2 (tools/site_grammar.py).
"""

import html
import re
import sys
import tempfile

from site_grammar import ensure_binding, load_grammar
from site_paths import SITE

HTML = SITE / "index.html"
BEGIN = "<!-- HIRSEL_PROOF_HL -->\n"
END = "\n<!-- end HIRSEL_PROOF_HL -->"


def proof_lines(block: str) -> list[str]:
    """The source text of the generated (or hand-edited) block between the markers."""
    m = re.fullmatch(r"<pre><code>(.*)</code></pre>", block, re.S)
    if not m:
        sys.exit("site_highlight: the HIRSEL_PROOF_HL block must be one <pre><code>...</code></pre>")
    return html.unescape(re.sub(r"<[^>]+>", "", m[1])).split("\n")


def render(lines: list[str], parser, query) -> str:
    from site_docs import highlight_hirsel_html

    try:
        inner, _refusal = highlight_hirsel_html(lines, parser, query, "site/index.html proof")
    except ValueError as error:
        sys.exit(f"site_highlight:\n{error}")
    return f"<pre><code>{inner}</code></pre>"


def main():
    check = sys.argv[1:] == ["--check"]
    if sys.argv[1:] not in ([], ["--check"]):
        sys.exit("usage: site_highlight.py [--check]")
    ensure_binding(__file__)
    page = HTML.read_text(encoding="utf-8")
    if page.count(BEGIN) != 1 or page.count(END) != 1:
        sys.exit("site_highlight: site/index.html needs one HIRSEL_PROOF_HL marker pair")
    a, b = page.index(BEGIN) + len(BEGIN), page.index(END)
    with tempfile.TemporaryDirectory(prefix="site-highlight-") as temp:
        _grammar, parser, query = load_grammar(temp)
        block = render(proof_lines(page[a:b]), parser, query)
    new = page[:a] + block + page[b:]
    if check:
        if new != page:
            sys.exit("site_highlight: site/index.html is stale; run tools/site_highlight.py")
        return
    if new != page:
        HTML.write_text(new, encoding="utf-8")


if __name__ == "__main__":
    main()
