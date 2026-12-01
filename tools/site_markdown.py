"""The one Markdown renderer for the docs, the gallery and the blog.

render_markdown turns the subset of Markdown the Hirsel docs use (headings with anchors, fenced
code with Tree-sitter highlighting and a copy button, tables, lists, blockquotes, inline code,
emphasis and links) into the docs shell's HTML. tools/site_docs.py and tools/site_spec.py render
the language docs with it; tools/site_content.py renders blog posts with it and turns on the
extensions a post needs through `features`:

  - `![alt](img/x.webp "caption | source")` on its own line, with an optional trailing `{wide}`,
    becomes a figure plate (Features.figure).
  - `@diagram(name)` or `@diagram(name "caption")` inlines a diagram plate (Features.diagram).
  - `[^n]` with a `[^n]: ...` definition line becomes a numbered sidenote (Features.sidenote).
    Definition lines are never rendered in place.
  - `::: note` or `::: ffi`, then `:::`, wraps the blocks between in a callout (Features.callouts).
  - Features.article keeps the first H1, blockquote and paragraph as body text instead of
    lifting them into the page head.
"""

from __future__ import annotations

import html
import re
from dataclasses import dataclass
from typing import Callable

from site_docs_theme import COPY_ICON, GITHUB_REPO, OK_ICON
from site_grammar import tokenize_lines
from site_typography import smart_quotes


@dataclass(frozen=True)
class Features:
    """The Markdown extensions a caller turns on. The default is the plain docs renderer."""

    article: bool = False
    figure: Callable[[str, str, str, str, bool], str] | None = None
    diagram: Callable[[str, str], str] | None = None
    sidenote: Callable[[str], str] | None = None
    callouts: bool = False


PLAIN = Features()
FIGURE_RE = re.compile(r'^!\[([^\]]*)\]\((\S+?)(?:\s+"([^"]*)")?\)\s*(\{wide\})?\s*$')
DIAGRAM_RE = re.compile(r'^@diagram\(([a-z0-9-]+)(?:\s+"([^"]*)")?\)\s*$')
CALLOUT_RE = re.compile(r"^:::\s*(note|ffi)\s*$")
SIDENOTE_DEF_RE = re.compile(r"^\[\^([A-Za-z0-9-]+)\]:\s*(.*)$")
SIDENOTE_REF_RE = re.compile(r"\[\^([A-Za-z0-9-]+)\]")


# Same earth-toned capture classes as site/index.html (tools/site_highlight.py).
CLASS = {
    "keyword": "k",
    "keyword.conditional": "k",
    "keyword.repeat": "k",
    "keyword.return": "k",
    "function": "d",
    "type.definition": "d",
    "type": "t",
    "type.builtin": "t",
    "constructor": "t",
    "attribute": "t",
    "string": "v",
    "character": "v",
    "number": "v",
    "number.float": "v",
    "boolean": "v",
    "operator": "o",
    "punctuation.bracket": "o",
    "punctuation.delimiter": "o",
    "comment": "c",
}

DOC_REF_COMMENT = re.compile(r"\s*<!--\s*doc-ref:[^>]*-->")
FENCE_RE = re.compile(r"^([ \t]*)(`{3,}|~{3,})([^\r\n]*)$")
HEADING_RE = re.compile(r"^(#{1,4})\s+(.*)$")
BULLET_RE = re.compile(r"^- (.*)$")
ORDERED_RE = re.compile(r"^(\d+)\. (.*)$")
TABLE_SEP_RE = re.compile(r"^\|?[\s:-]+\|[\s|:-]*$")
# a spec rule stated as a paragraph, "**GIT-1. The binding.** ...": it gets an anchor like a rule heading's
RULE_PARA_RE = re.compile(r"^\*\*([A-Z][A-Z0-9]*-\d+[a-z]?\. [^*]+?)\.?\*\*")
# a link label may hold a code span with brackets in it: [`Foreign[I]`](foreign.md#...)
INLINE_RE = re.compile(
    r"(`[^`]+`|\*\*[^*]+\*\*|\*[^*\n]+\*|\[\^[A-Za-z0-9-]+\](?!:)|\[(?:`[^`]+`|[^\]`])+\]\([^)]+\))"
)
def slugify(text: str) -> str:
    plain = re.sub(r"`([^`]+)`", r"\1", text)
    plain = re.sub(r"[^a-zA-Z0-9]+", "-", plain).strip("-").lower()
    return plain or "section"


def slugify_github(text: str) -> str:
    plain = re.sub(r"`([^`]+)`", r"\1", text)
    plain = re.sub(r"\[([^\]]+)\]\([^)]+\)", r"\1", plain)
    plain = re.sub(r"[*_]", "", plain).lower()
    plain = re.sub(r"[^a-z0-9 -]+", "", plain).strip()
    plain = re.sub(r" ", "-", plain)
    return plain or "section"


def rewrite_human_href(url: str, ref: str, spec_files: set[str] | None = None) -> str:
    if url in ("PRIMER.md", "https://hirsel.ai/primer.md", "/primer.md"):
        return "/docs/#language"
    if url in ("COOKBOOK.md", "https://hirsel.ai/cookbook.md", "/cookbook.md"):
        return "/docs/#cookbook"
    if url in ("https://hirsel.ai/api-index.md", "/api-index.md"):
        return "/docs/std/"
    if url in ("https://hirsel.ai/install.sh", "/install.sh"):
        return "/docs/#install"
    gh_spec = re.match(
        r"^https://github\.com/hirsel-lang/hirsel/blob/[^/]+/docs/spec/([a-z0-9_-]+\.md)(#.*)?$",
        url,
    )
    if gh_spec:
        fname, frag = gh_spec.group(1), gh_spec.group(2) or ""
        if spec_files is None or fname in spec_files:
            return f"/docs/spec/{frag}" if fname == "index.md" else f"/docs/spec/{fname[:-3]}/{frag}"
    if url.startswith("spec/"):
        path_part, hash_sep, frag = url[5:].partition("#")
        anchor = f"#{frag}" if hash_sep else ""
        if path_part == "index.md":
            return f"/docs/spec/{anchor}"
        if path_part.endswith(".md") and (spec_files is None or path_part in spec_files):
            return f"/docs/spec/{path_part[:-3]}/{anchor}"
        return f"{GITHUB_REPO}/blob/{ref}/docs/{url}"
    if url.startswith("api/") or url == "API.md":
        return f"{GITHUB_REPO}/blob/{ref}/core/std/{url}"
    if url.startswith("../"):
        # A repo path relative to docs/ (e.g. ../core/programs/...): the release's source on GitHub,
        # as site_spec.rewrite_href does for the spec pages.
        return f"{GITHUB_REPO}/blob/{ref}/{url[3:]}"
    return url


def render_inline(text: str, ref: str, href_rewriter=rewrite_human_href, sidenote=None) -> str:
    text = DOC_REF_COMMENT.sub("", text)
    parts: list[str] = []
    pos = 0
    for m in INLINE_RE.finditer(text):
        if m.start() > pos:
            parts.append(html.escape(smart_quotes(text[pos : m.start()], text[pos - 1 : pos] if pos else "", text[m.start() : m.start() + 1]), quote=False))
        tok = m.group(0)
        if tok.startswith("`"):
            body = tok[1:-1]
            # Short inline code never wraps mid-token (`--record`, `mut`); long code may wrap at spaces.
            cls = ' class="w"' if len(body) > 28 else ""
            parts.append(f"<code{cls}>{html.escape(body, quote=False)}</code>")
        elif tok.startswith("**"):
            parts.append(f"<strong>{render_inline(tok[2:-2], ref, href_rewriter, sidenote)}</strong>")
        elif tok.startswith("*"):
            parts.append(f"<em>{render_inline(tok[1:-1], ref, href_rewriter, sidenote)}</em>")
        elif tok.startswith("[^"):
            key = tok[2:-1]
            parts.append(sidenote(key) if sidenote else html.escape(tok, quote=False))
        elif tok.startswith("["):
            split = tok.index("](")
            label = tok[1:split]
            href = href_rewriter(tok[split + 2 : -1], ref)
            parts.append(
                f'<a href="{html.escape(href, quote=True)}">{render_inline(label, ref, href_rewriter, sidenote)}</a>'
            )
        pos = m.end()
    if pos < len(text):
        parts.append(html.escape(smart_quotes(text[pos:], text[pos - 1 : pos] if pos else ""), quote=False))
    return "".join(parts)


def highlight_hirsel_html(lines: list[str], parser, query, label: str) -> tuple[str, bool]:
    ranges = tokenize_lines(parser, query, lines, CLASS, label=label)
    rendered_lines: list[str] = []
    has_refusal = False
    for line, spans in zip(lines, ranges):
        is_no = "// refused:" in line
        if is_no:
            has_refusal = True
        pieces: list[str] = []
        pos = 0
        for start, length, cls in spans:
            if start > pos:
                pieces.append(html.escape(line[pos:start], quote=False))
            pieces.append(
                f'<span class="{cls}">{html.escape(line[start : start + length], quote=False)}</span>'
            )
            pos = start + length
        if pos < len(line):
            pieces.append(html.escape(line[pos:], quote=False))
        inner = "".join(pieces)
        cls_attr = "ln no" if is_no else "ln"
        rendered_lines.append(f'<span class="{cls_attr}">{inner}</span>')
    return "\n".join(rendered_lines), has_refusal


def highlight_shell_html(lines: list[str]) -> str:
    rendered: list[str] = []
    for line in lines:
        if line.lstrip().startswith("#"):
            rendered.append(
                f'<span class="ln"><span class="c">{html.escape(line, quote=False)}</span></span>'
            )
            continue
        comment_idx = None
        in_sq = in_dq = False
        for i, ch in enumerate(line):
            if ch == "'" and not in_dq:
                in_sq = not in_sq
            elif ch == '"' and not in_sq:
                in_dq = not in_dq
            elif ch == "#" and not in_sq and not in_dq and (i == 0 or line[i - 1].isspace()):
                comment_idx = i
                break
        if comment_idx is not None:
            code_part = html.escape(line[:comment_idx], quote=False)
            comm_part = html.escape(line[comment_idx:], quote=False)
            rendered.append(
                f'<span class="ln">{code_part}<span class="c">{comm_part}</span></span>'
            )
        else:
            rendered.append(
                f'<span class="ln">{html.escape(line, quote=False)}</span>'
            )
    return "\n".join(rendered)


def render_code_card(
    lines: list[str],
    info: str,
    parser,
    query,
    label: str,
    *,
    is_output_hint: bool = False,
    tolerant_highlight: bool = False,
) -> str:
    tokens = info.strip().split()
    lang = tokens[0] if tokens else "text"
    extra = tokens[1:] if len(tokens) > 1 else []
    has_refusal = False
    is_output = False
    if lang == "hirsel":
        try:
            inner, has_refusal = highlight_hirsel_html(lines, parser, query, label)
        except ValueError:
            if not tolerant_highlight:
                raise
            rendered_lines: list[str] = []
            for line in lines:
                is_no = "// refused:" in line
                if is_no:
                    has_refusal = True
                cls_attr = "ln no" if is_no else "ln"
                rendered_lines.append(f'<span class="{cls_attr}">{html.escape(line, quote=False)}</span>')
            inner = "\n".join(rendered_lines)
        if "run" in extra:
            lang_label = "hirsel · runnable"
        elif "unbuilt" in extra:
            lang_label = "hirsel · unbuilt"
        elif "core" in extra:
            lang_label = "hirsel · core"
        else:
            lang_label = "hirsel"
    elif lang in ("sh", "bash", "shell"):
        inner = highlight_shell_html(lines)
        lang_label = "sh"
    elif lang == "hcfg":
        inner = "\n".join(
            f'<span class="ln">{html.escape(line, quote=False)}</span>'
            for line in lines
        )
        lang_label = "hirsel.hcfg"
    else:
        inner = "\n".join(
            f'<span class="ln">{html.escape(line, quote=False)}</span>'
            for line in lines
        )
        is_output = is_output_hint or lang == "output"
        lang_label = "output" if is_output else lang

    badge = '<span class="code-badge">refused by checker</span>' if has_refusal else ""
    copy_btn = (
        ""
        if is_output
        else (
            f'<button class="code-copy" type="button" aria-label="Copy code">'
            f'{COPY_ICON}{OK_ICON}<span class="txt">Copy</span></button>'
        )
    )
    extra_cls = " is-output" if is_output else ""
    return (
        f'<div class="code-block{extra_cls}">'
        f'<div class="code-bar"><span class="code-meta">'
        f'<span class="code-lang">{html.escape(lang_label)}</span>{badge}</span>{copy_btn}</div>'
        f"<pre><code>{inner}</code></pre></div>"
    )


# a figure: 42, 1,682, 3.5, -7, ~4.2x, 12 ms, 99.9%, 618 MB (bold or code marks allowed round it)
NUMERIC_CELL_RE = re.compile(
    r"^[*`]*[~≈<>≤≥±+\-\u2212]?\s*\d[\d,._]*(?:\s*(?:%|×|x|ms|µs|us|ns|s|B|KB|KiB|MB|MiB|GB|GiB|/s|k|M))?[*`]*$"
)


def numeric_columns(width: int, rows: list[list[str]]) -> set[int]:
    """The columns whose every filled body cell is a figure; they are set flush right."""
    out = set()
    for j in range(width):
        cells = [r[j].strip() for r in rows if j < len(r) and r[j].strip() not in ("", "-", "\u2014")]
        if cells and all(NUMERIC_CELL_RE.match(c) for c in cells):
            out.add(j)
    return out


def parse_table_row(line: str) -> list[str]:
    stripped = line.strip()
    if stripped.startswith("|"):
        stripped = stripped[1:]
    if stripped.endswith("|"):
        stripped = stripped[:-1]
    return [cell.strip() for cell in stripped.split("|")]


def render_markdown(
    md_text: str,
    *,
    parser,
    query,
    ref: str,
    label: str,
    used_ids: set[str],
    href_rewriter=rewrite_human_href,
    tolerant_highlight: bool = False,
    slug_fn=slugify,
    features: Features = PLAIN,
) -> tuple[str, str, list[tuple[str, str]], str]:
    """Parse Markdown into (lead_html, body_html, toc, release_banner_html).

    With features.article the lead and banner are empty and every block is body text.
    """
    lines = md_text.splitlines()
    idx = 0
    n = len(lines)
    sidenote = features.sidenote

    def inline(text: str) -> str:
        return render_inline(text, ref, href_rewriter, sidenote)

    if features.article:
        lines = [line for line in lines if not (sidenote and SIDENOTE_DEF_RE.match(line))]
        n = len(lines)

    release_banner_html = ""
    lead_html = ""
    if not features.article:
        # Skip H1 (rendered in hero-doc)
        while idx < n and not lines[idx].strip():
            idx += 1
        if idx < n and lines[idx].startswith("# "):
            idx += 1

        release_banner_html = ""
        while idx < n and not lines[idx].strip():
            idx += 1
        if idx < n and lines[idx].startswith("> "):
            bq_lines: list[str] = []
            while idx < n and lines[idx].startswith(">"):
                bq_lines.append(lines[idx][1:].lstrip())
                idx += 1
            release_banner_html = f"<p>{inline(' '.join(bq_lines))}</p>"

        # First intro paragraph before the first ## becomes hero lead
        while idx < n and not lines[idx].strip():
            idx += 1
        lead_lines: list[str] = []
        while (
            idx < n
            and lines[idx].strip()
            and not HEADING_RE.match(lines[idx])
            and not FENCE_RE.match(lines[idx])
            and not lines[idx].startswith("> ")
            and not lines[idx].startswith("|")
            and not BULLET_RE.match(lines[idx])
        ):
            lead_lines.append(lines[idx].strip())
            idx += 1
        lead_html = inline(" ".join(lead_lines))

    out: list[str] = []
    toc: list[tuple[str, str]] = []
    # the page title is the h1; a heading's tag follows the outline, so it never skips a level
    # (a chapter whose rules start at ### gets h2s), and its look keeps the level the author wrote
    outline = 1
    prev_was_runnable = False

    def next_id(raw: str) -> str:
        base = slug_fn(raw)
        cand = base
        k = 2
        while cand in used_ids:
            cand = f"{base}-{k}"
            k += 1
        used_ids.add(cand)
        return cand

    def read_fence(start_idx: int) -> tuple[str, list[str], int]:
        m = FENCE_RE.match(lines[start_idx])
        assert m is not None
        delim = m.group(2)
        info = m.group(3).strip()
        buf: list[str] = []
        j = start_idx + 1
        while j < n:
            end_m = FENCE_RE.match(lines[j])
            if end_m and end_m.group(2).startswith(delim) and not end_m.group(3).strip():
                return info, buf, j + 1
            buf.append(lines[j])
            j += 1
        return info, buf, j

    while idx < n:
        line = lines[idx]
        if not line.strip():
            idx += 1
            continue

        if features.figure and (fm := FIGURE_RE.match(line)):
            caption, _, source = (fm.group(3) or "").partition("|")
            out.append(features.figure(fm.group(1), fm.group(2), caption.strip(), source.strip(), bool(fm.group(4))))
            prev_was_runnable = False
            idx += 1
            continue

        if features.diagram and (dm := DIAGRAM_RE.match(line)):
            out.append(features.diagram(dm.group(1), dm.group(2) or ""))
            prev_was_runnable = False
            idx += 1
            continue

        if features.callouts and (cm := CALLOUT_RE.match(line)):
            close = idx + 1
            while close < n and lines[close].strip() != ":::":
                close += 1
            if close == n:
                raise ValueError(f"{label}:{idx + 1}: `::: {cm.group(1)}` has no closing `:::`")
            inner = "\n".join(lines[idx + 1 : close])
            _, inner_html, _, _ = render_markdown(
                inner, parser=parser, query=query, ref=ref, label=label, used_ids=used_ids,
                href_rewriter=href_rewriter, tolerant_highlight=tolerant_highlight,
                slug_fn=slug_fn, features=features,
            )
            cls = "note ffi" if cm.group(1) == "ffi" else "note"
            out.append(f'<div class="{cls}">{inner_html}</div>')
            prev_was_runnable = False
            idx = close + 1
            continue

        hm = HEADING_RE.match(line)
        if hm:
            level = len(hm.group(1))
            raw = hm.group(2).strip()
            hid = next_id(raw)
            rendered = inline(raw)
            look = max(2, min(level, 4))
            outline = min(look, outline + 1)
            tag = f"h{outline}"
            cls = f' class="as-h{look}"' if look != outline else ""
            out.append(
                f'<{tag} id="{hid}"{cls}>{rendered}'
                f'<a class="anchor" href="#{hid}" aria-label="Link to section">#</a></{tag}>'
            )
            if level == 2:
                toc.append((hid, rendered))
            prev_was_runnable = False
            idx += 1
            continue

        if FENCE_RE.match(line):
            fence_line = idx + 1
            info, buf, idx = read_fence(idx)
            is_out = prev_was_runnable and info.strip() in ("", "text")
            out.append(
                render_code_card(
                    buf,
                    info,
                    parser,
                    query,
                    f"{label}:{fence_line}",
                    is_output_hint=is_out,
                    tolerant_highlight=tolerant_highlight,
                )
            )
            prev_was_runnable = info.strip() == "hirsel run"
            continue

        if line.strip() == "---":
            out.append("<hr>")
            prev_was_runnable = False
            idx += 1
            continue

        if line.startswith("> "):
            bq: list[str] = []
            while idx < n and lines[idx].startswith(">"):
                bq.append(lines[idx][1:].lstrip())
                idx += 1
            out.append(f"<blockquote><p>{inline(' '.join(bq))}</p></blockquote>")
            prev_was_runnable = False
            continue

        if line.lstrip().startswith("|") and idx + 1 < n and TABLE_SEP_RE.match(lines[idx + 1].strip()):
            headers = parse_table_row(line)
            idx += 2
            rows: list[list[str]] = []
            while idx < n and lines[idx].lstrip().startswith("|"):
                rows.append(parse_table_row(lines[idx]))
                idx += 1
            num = numeric_columns(len(headers), rows)
            cell = lambda tag, j, text: f"<{tag} class=\"num\">{inline(text)}</{tag}>" if j in num else f"<{tag}>{inline(text)}</{tag}>"
            ths = "".join(cell("th", j, h) for j, h in enumerate(headers))
            trs = "".join(
                "<tr>" + "".join(cell("td", j, c) for j, c in enumerate(r)) + "</tr>"
                for r in rows
            )
            out.append(
                f'<div class="table-wrap"><table><thead><tr>{ths}</tr></thead>'
                f"<tbody>{trs}</tbody></table></div>"
            )
            prev_was_runnable = False
            continue

        if BULLET_RE.match(line):
            items: list[str] = []
            while idx < n:
                bm = BULLET_RE.match(lines[idx])
                if not bm:
                    break
                item_parts = [bm.group(1).strip()]
                idx += 1
                item_blocks: list[str] = []
                while idx < n:
                    cur = lines[idx]
                    if BULLET_RE.match(cur) or HEADING_RE.match(cur):
                        break
                    if not cur.strip():
                        # Look ahead: is a fenced code block immediately following for this bullet?
                        if idx + 1 < n and FENCE_RE.match(lines[idx + 1]):
                            idx += 1
                            while idx < n and FENCE_RE.match(lines[idx]):
                                fl = idx + 1
                                info, buf, idx = read_fence(idx)
                                item_blocks.append(
                                    render_code_card(
                                        buf,
                                        info,
                                        parser,
                                        query,
                                        f"{label}:{fl}",
                                        tolerant_highlight=tolerant_highlight,
                                    )
                                )
                                while idx < n and not lines[idx].strip():
                                    idx += 1
                            break
                        idx += 1
                        break
                    if cur.startswith("  "):
                        item_parts.append(cur.strip())
                        idx += 1
                    else:
                        break
                item_html = f"<p>{inline(' '.join(item_parts))}</p>" + "".join(item_blocks)
                items.append(f"<li>{item_html}</li>")
            out.append(f"<ul>{''.join(items)}</ul>")
            prev_was_runnable = False
            continue

        if ORDERED_RE.match(line):
            items = []
            while idx < n:
                om = ORDERED_RE.match(lines[idx])
                if not om:
                    break
                parts = [om.group(2).strip()]
                idx += 1
                while idx < n and lines[idx].startswith("  ") and lines[idx].strip():
                    parts.append(lines[idx].strip())
                    idx += 1
                items.append(f"<li>{inline(' '.join(parts))}</li>")
            out.append(f"<ol>{''.join(items)}</ol>")
            prev_was_runnable = False
            continue

        # Paragraph
        para: list[str] = []
        while (
            idx < n
            and lines[idx].strip()
            and not HEADING_RE.match(lines[idx])
            and not FENCE_RE.match(lines[idx])
            and not BULLET_RE.match(lines[idx])
            and not ORDERED_RE.match(lines[idx])
            and not lines[idx].startswith("> ")
            and lines[idx].strip() != "---"
            and not (features.callouts and CALLOUT_RE.match(lines[idx]))
            and not (features.figure and FIGURE_RE.match(lines[idx]))
            and not (features.diagram and DIAGRAM_RE.match(lines[idx]))
            and not (lines[idx].lstrip().startswith("|") and idx + 1 < n and TABLE_SEP_RE.match(lines[idx + 1].strip()))
        ):
            para.append(lines[idx].strip())
            idx += 1
        text = " ".join(para)
        rule = RULE_PARA_RE.match(text)
        if text == "Outcome: success.":
            out.append('<p class="outcome-note">Outcome: success.</p>')
        elif rule:
            out.append(f'<p class="rule" id="{next_id(rule.group(1))}">{inline(text)}</p>')
        else:
            out.append(f"<p>{inline(text)}</p>")
        prev_was_runnable = False

    return lead_html, "\n".join(out), toc, release_banner_html


