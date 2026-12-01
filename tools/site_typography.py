"""Typographic marks for prose: straight quotes become typeset quotes and apostrophes.

Shared by the Markdown renderer (tools/site_markdown.py), the blog and gallery copy
(tools/site_content.py), the hand-written gallery pages (tools/site_gallery_pages.py) and the
reading checks (tools/site_checks.py). Code is never changed: callers hand over only the
plain-text runs between code spans, and smart_quotes_html skips code elements itself.
"""

from __future__ import annotations

import re

# a straight quote opens after a space, an opening bracket or a dash, and closes everywhere else
QUOTE_OPENS_AFTER = frozenset(" \t\n\u00a0([{\u2014\u2013-/\u201c\u2018")


def smart_quotes(text: str, before: str = "", after: str = "") -> str:
    """Prose quotes and apostrophes as typeset marks: robot's -> robot\u2019s, "x" -> \u201cx\u201d.

    `before` and `after` are the text either side of `text` (a code span, say), so a quote that
    touches one still turns the right way. Code never passes through here."""
    if "'" not in text and '"' not in text:
        return text
    out = []
    for i, ch in enumerate(text):
        if ch not in "'\"":
            out.append(ch)
            continue
        prev = text[i - 1] if i else before[-1:]
        nxt = text[i + 1] if i + 1 < len(text) else after[:1]
        opens = (not prev or prev in QUOTE_OPENS_AFTER) and bool(nxt) and not nxt.isspace()
        if ch == '"':
            out.append("\u201c" if opens else "\u201d")
        else:
            out.append("\u2018" if opens and not nxt.isdigit() else "\u2019")
    return "".join(out)


def smart_quotes_md(text: str) -> str:
    """smart_quotes over the prose of a string whose `code spans` stay as written."""
    parts = text.split("`")
    last = len(parts) - 1
    return "`".join(
        part if j % 2 else smart_quotes(part, "`" if j else "", "`" if j < last else "")
        for j, part in enumerate(parts)
    )


# a tag, a comment, or the body of an element whose text is code or script
_HTML_RE = re.compile(r"<!--.*?-->|<(pre|code|kbd|samp|script|style|textarea)\b[^>]*>.*?</\1\s*>|<[^>]+>", re.S | re.I)


def smart_quotes_html(markup: str) -> str:
    """smart_quotes over the text of hand-written HTML. Tags, attributes, comments and the
    contents of code, pre, kbd, samp, script, style and textarea elements stay as written; a
    quote beside one (</code>'s) takes its turn from the text it touches."""
    out: list[str] = []
    pos = 0
    last = ""  # the last visible character before the current text run

    def run(text: str, after: str) -> None:
        nonlocal last
        out.append(smart_quotes(text, last, after))
        if text:
            last = text[-1]

    for m in _HTML_RE.finditer(markup):
        run(markup[pos : m.start()], markup[m.end() : m.end() + 1])
        out.append(m.group(0))
        if m.group(1):  # an element whose text is code: its last character is what a quote touches
            inner = re.sub(r"<[^>]+>", "", m.group(0))
            last = inner[-1:] or last
        pos = m.end()
    run(markup[pos:], "")
    return "".join(out)
