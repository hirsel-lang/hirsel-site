"""The diagrams' one colour system: semantic roles in content/diagrams/, site tokens per theme.

A diagram is drawn once, in ink, with roles instead of colours:

    currentColor        ink: strokes, arrows, markers and primary labels (the default)
    class="mute"        secondary text (Mute: the site's captions and labels)
    class="accent"      the one vermilion region (fill Red Fill, no stroke)
    class="on-accent"   type or lines on the accent (On Red: fill on text, stroke on shapes)
    class="knockout"    a shape filled with the plate's own paper, to mask a hatch or a line
    class="moss"        a data mark that favours Hirsel (a ratio under 1.00x); shapes only
    class="umber"       a data mark that favours the comparison (a ratio over 1.00x); shapes only

Stroke opacity may dim a mark (a dead host, a hatch, a refused path); text never carries
opacity, so every word reads at Mute or darker (DESIGN.md, The Faint Rule).

Pages show diagrams as <img>, where `currentColor` cannot see the page's colour and the
page's CSP refuses any <style>. So the build compiles each source into one file per theme:
the role classes become presentation attributes and the root gets the theme's ink as its
`color`, with the values read from the `:root` token blocks of site/site.css. The light file
keeps the source's name; the dark one adds `.dark` (`runner-store.dark.svg`).
"""

from __future__ import annotations

import re
import xml.etree.ElementTree as ET
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DIAGRAMS = ROOT / "content" / "diagrams"
SITE_CSS = ROOT / "site" / "site.css"
SVG_NS = "http://www.w3.org/2000/svg"
ET.register_namespace("", SVG_NS)

THEMES = ("light", "dark")
ROLES = ("mute", "accent", "on-accent", "knockout", "moss", "umber")
# Data-mark roles: shape fills that must read at 3:1 against the plate (WCAG 1.4.11), never text.
MARK_ROLES = ("moss", "umber")
TEXT_TAGS = {"text", "tspan"}
COLOR_ATTRS = ("fill", "stroke", "color", "stop-color", "flood-color", "lighting-color")
# Colour values a source may spell: everything else is a role.
NEUTRAL_PAINT = re.compile(r"none|currentColor|url\(#[A-Za-z0-9_-]+\)")
# The tokens the roles draw on, and the surface diagram type sits on (the plate's mat).
TOKENS = ("ink", "mute", "paper", "red-fill", "on-red", "moss", "umber")


def site_tokens(css: str | None = None) -> dict[str, dict[str, str]]:
    """The light and dark values of TOKENS, from site.css's `:root` and dark-theme blocks."""
    css = SITE_CSS.read_text(encoding="utf-8") if css is None else css
    blocks = {
        "light": re.search(r"^:root\{(--ink:[^}]*)\}", css, re.M),
        "dark": re.search(r'^:root\[data-theme="dark"\]\{([^}]*)\}', css, re.M),
    }
    out: dict[str, dict[str, str]] = {}
    for theme, m in blocks.items():
        if m is None:
            raise ValueError(f"site.css: no {theme} token block")
        decls = dict(re.findall(r"--([a-z-]+):\s*(#[0-9A-Fa-f]{6})", m.group(1)))
        missing = [t for t in TOKENS if t not in decls]
        if missing:
            raise ValueError(f"site.css {theme} block lacks hex {', '.join('--' + t for t in missing)}")
        out[theme] = {t: decls[t].upper() for t in TOKENS}
    return out


def local(tag: str) -> str:
    return tag.rsplit("}", 1)[-1]


def source_problems(name: str, text: str) -> list[str]:
    """Why a source diagram is not drawn in roles; empty when it is."""
    try:
        root = ET.fromstring(text)
    except ET.ParseError as e:
        return [f"{name}: not well-formed XML ({e})"]
    errs: list[str] = []
    if local(root.tag) != "svg" or not root.get("viewBox"):
        errs.append(f"{name}: root must be <svg> with a viewBox")
    if root.find(f"{{{SVG_NS}}}title") is None:
        errs.append(f"{name}: no <title> (it is the image's alt text)")
    for el in root.iter():
        tag = local(el.tag)
        if tag == "style" or el.get("style") is not None:
            errs.append(f"{name}: <{tag}> carries CSS; pages refuse it, so use a role")
        for attr in COLOR_ATTRS:
            v = el.get(attr)
            if v is not None and not NEUTRAL_PAINT.fullmatch(v.strip()):
                errs.append(f"{name}: <{tag} {attr}={v!r}> is a colour; use currentColor or a role ({', '.join(ROLES)})")
        roles = (el.get("class") or "").split()
        for role in roles:
            if role not in ROLES:
                errs.append(f"{name}: <{tag} class={role!r}> is not a role ({', '.join(ROLES)})")
        if len(roles) > 1:
            errs.append(f"{name}: <{tag}> has more than one role")
        if "mute" in roles and tag not in TEXT_TAGS | {"g"}:
            errs.append(f"{name}: <{tag} class=mute>: mute is for text")
        if set(roles) & set(MARK_ROLES) and (tag in TEXT_TAGS or tag == "g"):
            errs.append(f"{name}: <{tag} class={roles[0]}>: data-mark roles are for shapes, never text")
        if tag in TEXT_TAGS and (el.get("opacity") or el.get("fill-opacity")):
            errs.append(f"{name}: <{tag}> fades its text with opacity; use class=mute")
        if tag == "g" and (el.get("opacity") or el.get("fill-opacity")) and any(local(c.tag) in TEXT_TAGS for c in el.iter()):
            errs.append(f"{name}: <g> fades the text it holds with opacity; use class=mute")
    return errs


def compile_svg(text: str, tokens: dict[str, str]) -> str:
    """The source drawn in one theme's tokens: roles become attributes, the root gets ink."""
    root = ET.fromstring(text)
    root.set("color", tokens["ink"])
    for el in root.iter():
        role = el.get("class")
        if role not in ROLES:
            continue
        del el.attrib["class"]
        is_text = local(el.tag) in TEXT_TAGS
        if role == "mute":
            el.set("fill", tokens["mute"])
        elif role == "accent":
            el.set("fill", tokens["red-fill"])
            el.set("stroke", "none")
        elif role == "on-accent":
            el.set("fill" if is_text else "stroke", tokens["on-red"])
        elif role == "knockout":
            el.set("fill", tokens["paper"])
        elif role in MARK_ROLES:
            el.set("fill", tokens[role])
            el.set("stroke", "none")
    return ET.tostring(root, encoding="unicode") + "\n"


def built_name(name: str, theme: str) -> str:
    """`runner-store.narrow` -> `runner-store.narrow.svg` (light) or `runner-store.narrow.dark.svg`."""
    return f"{name}.svg" if theme == "light" else f"{name}.dark.svg"


def write_built(source: Path, out_dir: Path, tokens: dict[str, dict[str, str]] | None = None) -> None:
    tokens = site_tokens() if tokens is None else tokens
    text = source.read_text(encoding="utf-8")
    stem = source.name[: -len(".svg")]
    for theme in THEMES:
        (out_dir / built_name(stem, theme)).write_text(compile_svg(text, tokens[theme]), encoding="utf-8")


def size(text: str) -> tuple[int, int]:
    """The diagram's intrinsic size, from its viewBox."""
    vb = (ET.fromstring(text).get("viewBox") or "").split()
    return (round(float(vb[2])), round(float(vb[3]))) if len(vb) == 4 else (0, 0)


# --- the built files' contrast law -------------------------------------------------------

def luminance(hex_color: str) -> float:
    def channel(c: int) -> float:
        s = c / 255
        return s / 12.92 if s <= 0.03928 else ((s + 0.055) / 1.055) ** 2.4
    r, g, b = (int(hex_color[i:i + 2], 16) for i in (1, 3, 5))
    return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b)


def contrast(a: str, b: str) -> float:
    la, lb = sorted((luminance(a), luminance(b)), reverse=True)
    return (la + 0.05) / (lb + 0.05)


def text_paints(text: str) -> list[tuple[str, str, float]]:
    """(label, resolved fill, inherited fill-opacity × opacity) for every text run in a built SVG.

    Fill inherits down the tree; currentColor resolves to the nearest `color`, and an
    unset `color` is the CSS initial value, black. Opacity multiplies down the tree.
    """
    root = ET.fromstring(text)
    out: list[tuple[str, str, float]] = []

    def walk(el: ET.Element, fill: str, color: str, alpha: float) -> None:
        color = el.get("color", color)
        fill = el.get("fill", fill)
        alpha *= float(el.get("fill-opacity", "1")) * float(el.get("opacity", "1"))
        resolved = color if fill == "currentColor" else fill
        if local(el.tag) in TEXT_TAGS and (el.text or "").strip():
            out.append(((el.text or "").strip(), resolved, alpha))
        for child in el:
            walk(child, fill, color, alpha)

    walk(root, "#000000", "#000000", 1.0)
    return out


def built_problems(name: str, text: str, tokens: dict[str, str], theme: str) -> list[str]:
    """Text in a built diagram that would not read at WCAG AA (4.5:1) on its surface.

    Ink and Mute type sits on the plate's Paper; On Red type sits on Red Fill. Any other
    resolved fill (black from an unthemed currentColor, a stray hex) has no surface it is
    meant for and is refused outright.
    """
    surface_of = {tokens["ink"]: tokens["paper"], tokens["mute"]: tokens["paper"], tokens["on-red"]: tokens["red-fill"]}
    errs: list[str] = []
    for label, fill, alpha in text_paints(text):
        fill = fill.upper()
        where = f"{name} ({theme}) text {label!r}"
        if alpha < 1:
            errs.append(f"{where}: faded to {alpha:.2f}; text reads at Mute or darker")
        surface = surface_of.get(fill)
        if surface is None:
            errs.append(f"{where}: fill {fill} is not ink, mute or on-red for the {theme} theme")
            continue
        ratio = contrast(fill, surface)
        if ratio < 4.5:
            errs.append(f"{where}: {fill} on {surface} is {ratio:.2f}:1, under 4.5:1")
    marks = {tokens[r] for r in MARK_ROLES}
    for el in ET.fromstring(text).iter():
        fill = (el.get("fill") or "").upper()
        if local(el.tag) not in TEXT_TAGS and fill in marks and contrast(fill, tokens["paper"]) < 3:
            errs.append(f"{name} ({theme}) <{local(el.tag)}> mark {fill} on {tokens['paper']} is under 3:1")
    return errs


# --- generated drawings: the benchmark ratio bars ------------------------------------------

BENCHMARKS_MD = ROOT / "content" / "docs" / "benchmarks.md"
RATIO_BARS = "benchmark-ratios"
_RANGE = re.compile(r"([0-9.]+)× \(([0-9.]+)–([0-9.]+)×\)")
_AWFY = re.compile(r"\|\s*Are We Fast Yet\s*\|\s*(Retired user instructions|Wall time)\s*\|\s*([0-9.]+)×\s*\|[^|]*\(([0-9.]+)×\)\s*\|[^|]*\(([0-9.]+)×\)\s*\|")


def ratio_rows(md: str) -> list[tuple[str, tuple[float, float, float], tuple[float, float, float]]]:
    """(label, instructions (median, low, high), wall time (median, low, high)) for each
    Structures row and the AWFY suite, read from the Hirsel ÷ Rust tables in benchmarks.md."""
    rows = []
    for line in md.splitlines():
        cells = [c.strip() for c in line.strip().strip("|").split("|")]
        if len(cells) == 5 and (m1 := _RANGE.fullmatch(cells[3])) and (m2 := _RANGE.fullmatch(cells[4])):
            label = cells[0].strip("`") if cells[0].startswith("`") else cells[0].lower()
            rows.append((label, tuple(map(float, m1.groups())), tuple(map(float, m2.groups()))))
    awfy = {m[1]: (float(m[2]), float(m[3]), float(m[4])) for m in _AWFY.finditer(md)}
    if len(awfy) == 2:
        rows.append(("awfy, 14 kernels", awfy["Retired user instructions"], awfy["Wall time"]))
    if len(rows) != 7:
        raise ValueError(f"benchmarks.md: expected 6 Structures rows and the AWFY pair, found {len(rows)} rows")
    return rows


def _f(x: float) -> str:
    return f"{x:.1f}".rstrip("0").rstrip(".")


def ratio_bars_svg(md: str, narrow: bool) -> str:
    """Horizontal bars centred on 1.00x, one pair (instructions, wall time) per row, each
    with a whisker over its range. Bars under 1.00x are moss (Hirsel ahead), over are umber."""
    rows = ratio_rows(md)
    lo, hi = 0.4, 1.6
    if narrow:
        W, x0, x1, vx, top, gh = 360, 52, 296, 356, 44, 58
    else:
        W, x0, x1, vx, top, gh = 760, 214, 662, 756, 44, 44
    sx = lambda v: x0 + (min(max(v, lo), hi) - lo) / (hi - lo) * (x1 - x0)
    c = sx(1.0)
    H = top + gh * len(rows) + 34
    out = [f'<svg xmlns="{SVG_NS}" viewBox="0 0 {W} {H}" width="{W}" height="{H}" font-family="JetBrains Mono, ui-monospace, monospace" font-size="12" fill="currentColor">',
           "<title>Median Hirsel to safe Rust ratios for retired instructions and wall time, per Structures row and for the AWFY kernels. "
           "Bars left of 1.00x favour Hirsel; bars right of it favour Rust. Whiskers span each row's lowest and highest case.</title>",
           f'<text x="{_f(c - 8)}" y="16" text-anchor="end">← Hirsel ahead</text>',
           f'<text x="{_f(c + 8)}" y="16">Rust ahead →</text>']
    for t in (0.5, 0.75, 1.0, 1.25, 1.5):
        x = _f(sx(t))
        out.append(f'<line x1="{x}" y1="{top - 14}" x2="{x}" y2="{H - 26}" stroke="currentColor" stroke-opacity="{0.6 if t == 1.0 else 0.15}" stroke-width="1"/>')
        out.append(f'<text x="{x}" y="{H - 8}" text-anchor="middle" class="mute">{t:.2f}×</text>')
    for i, (label, ins, wall) in enumerate(rows):
        y = top + i * gh
        if narrow:
            out.append(f'<text x="0" y="{y + 2}">{label}</text>')
            y += 14
        else:
            out.append(f'<text x="0" y="{y + 13}">{label}</text>')
        for k, (name, (med, rlo, rhi)) in enumerate((("instr", ins), ("wall", wall))):
            yy = y + 4 + k * 18
            out.append(f'<text x="{x0 - 10}" y="{yy + 9}" text-anchor="end" class="mute">{name}</text>')
            a, b = sorted((sx(med), c))
            role = "moss" if med < 1 else "umber"
            if b - a >= 0.5:
                out.append(f'<rect x="{_f(a)}" y="{yy}" width="{_f(b - a)}" height="11" class="{role}"/>')
            wl, wh, wy = _f(sx(rlo)), _f(sx(rhi)), _f(yy + 5.5)
            out.append(f'<line x1="{wl}" y1="{wy}" x2="{wh}" y2="{wy}" stroke="currentColor" stroke-opacity="0.55" stroke-width="1"/>')
            for wx in (wl, wh):
                out.append(f'<line x1="{wx}" y1="{yy + 2}" x2="{wx}" y2="{yy + 9}" stroke="currentColor" stroke-opacity="0.55" stroke-width="1"/>')
            out.append(f'<text x="{vx}" y="{yy + 9}" text-anchor="end">{med:.2f}×</text>')
    out.append("</svg>")
    return "\n".join(out) + "\n"


def ratio_bars_sources(md: str | None = None) -> dict[str, str]:
    """The ratio bars' committed sources, keyed by file name in content/diagrams/."""
    md = BENCHMARKS_MD.read_text(encoding="utf-8") if md is None else md
    return {f"{RATIO_BARS}.svg": ratio_bars_svg(md, False), f"{RATIO_BARS}.narrow.svg": ratio_bars_svg(md, True)}


if __name__ == "__main__":
    import sys

    if sys.argv[1:] != ["--write-ratio-bars"]:
        sys.exit("usage: site_diagrams.py --write-ratio-bars")
    for fname, text in ratio_bars_sources().items():
        (DIAGRAMS / fname).write_text(text, encoding="utf-8")
        print(f"wrote content/diagrams/{fname}")
