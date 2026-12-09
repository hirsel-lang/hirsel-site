"""The diagrams' one colour system: semantic roles in content/diagrams/, site tokens per theme.

A diagram is drawn once, in ink, with roles instead of colours:

    currentColor        ink: strokes, arrows, markers and primary labels (the default)
    class="mute"        secondary text (Mute: the site's captions and labels)
    class="accent"      the one vermilion region (fill Red Fill, no stroke)
    class="on-accent"   type or lines on the accent (On Red: fill on text, stroke on shapes)
    class="knockout"    a shape filled with the plate's own paper, to mask a hatch or a line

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
ROLES = ("mute", "accent", "on-accent", "knockout")
TEXT_TAGS = {"text", "tspan"}
COLOR_ATTRS = ("fill", "stroke", "color", "stop-color", "flood-color", "lighting-color")
# Colour values a source may spell: everything else is a role.
NEUTRAL_PAINT = re.compile(r"none|currentColor|url\(#[A-Za-z0-9_-]+\)")
# The tokens the roles draw on, and the surface diagram type sits on (the plate's mat).
TOKENS = ("ink", "mute", "paper", "red-fill", "on-red")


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
    return errs
