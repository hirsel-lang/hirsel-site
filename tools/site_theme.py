#!/usr/bin/env python3
"""The site's two themes: warm archival paper (light) and warm sumi (dark), its type, and the switch.

This file is the single source of every colour and type token (the faces, their fallbacks, the
family stacks and the size scale), the boot script that picks a theme before
the first paint, the top-right toggle (markup, styles, script) and the cross-subdomain contract
that pkg.hirsel.ai shares:

  - The explicit choice lives in the cookie hirsel_theme=dark|light (domain .hirsel.ai on
    hirsel.ai and its subdomains, path /, one year, SameSite=Lax, Secure over https) and in
    localStorage["hirsel-theme"]. The cookie wins.
  - With no explicit choice, the page follows prefers-color-scheme, live.
  - The theme is <html data-theme="dark|light">; color-scheme follows it. Without scripts the
    attribute is absent, the page stays light and the toggle hides.
  - A change dispatches `hirsel:theme` on window (detail: the theme), so canvases repaint.

Type is one role scale: every font size on the site is one of the --fs-* tokens below (display
headings scale with the viewport and are the one exception). See site/fonts/README.md for the
faces and how the fallback metrics were measured.

Colours are tokens on :root. Overlays tinted with ink, cream, red or shadow use the channel
tokens (--ink-rgb, ...) as rgb(var(--ink-rgb) / a), so they invert with the theme.

The docs generators import THEME_CSS, THEME_BOOT_JS, THEME_TOGGLE_HTML and THEME_TOGGLE_JS. The
homepage is hand-written, so this tool writes four regions into site/index.html, each between
its own markers: the boot script, the theme styles, the toggle button and the toggle script.

Usage: tools/site_theme.py [--check]
"""

from __future__ import annotations

import sys
from pathlib import Path

HTML = Path(__file__).resolve().parents[1] / "site" / "index.html"

# name -> (light, dark). Light is hirsel.ai's paper; dark is its sumi counterpart.
PALETTE: dict[str, tuple[str, str]] = {
    "ink": ("#11110F", "#EEE8DE"),          # headings, strong text, keywords
    "body": ("#2B2A26", "#D0C8BB"),         # running text
    "body-soft": ("#3D3B35", "#BDB5A8"),    # the homepage's tagline
    "mute": ("#5E5A50", "#A69D90"),         # labels, captions, comments
    "cream": ("#FBF6EC", "#141311"),        # the page
    "paper": ("#F4EDE0", "#1C1A17"),        # panels, cards, callouts
    "ground": ("#ECE3CF", "#26231F"),       # raised fills, table heads
    "code-bg": ("#F2EBD9", "#1A1815"),      # code blocks
    "card": ("#FFFDF8", "#1F1C19"),         # the gallery stage's cards
    "red": ("#CB271F", "#EC5A3F"),          # Hirsel vermilion: the one refusal, accents
    "red-fill": ("#CB271F", "#CB271F"),     # vermilion under cream type (the brand mark, diagrams)
    "on-red": ("#FBF8F1", "#FBF8F1"),       # type on --red-fill
    "umber": ("#80552A", "#D4A06A"),        # types and definitions
    "moss": ("#4F6A2E", "#A6BF7B"),         # numbers, booleans, progress
    "tick": ("#D3C6A9", "#4A443C"),         # unvisited stop marks
    "tick-soft": ("#DDD2B9", "#3D3833"),
    "blush": ("#FAEDE6", "#2A1814"),        # a killed or refused surface
    "ok": ("#2F6A4A", "#6DBE8C"),           # conservation holds, booked, passing
    "replay": ("#8F6312", "#E0A845"),       # replayed
    "move": ("#5C4F86", "#A898DE"),         # moved, woke
    "nvme": ("#4C6A88", "#7EA6CE"),         # local tier
    "remote": ("#2A4665", "#B4C6DE"),       # remote tier
}
# channel tokens for tinted overlays: rgb(var(--ink-rgb) / .06)
CHANNELS: dict[str, tuple[str, str]] = {
    "ink-rgb": ("17 17 15", "238 232 222"),
    "cream-rgb": ("251 246 236", "20 19 17"),
    "red-rgb": ("203 39 31", "236 90 63"),
    "shade-rgb": ("17 17 15", "0 0 0"),     # shadows and backdrops stay dark in both themes
    "ok-rgb": ("47 106 74", "109 190 140"),
    "replay-rgb": ("143 99 18", "224 168 69"),
    "move-rgb": ("92 79 134", "168 152 222"),
    "nvme-rgb": ("76 106 136", "126 166 206"),
    "remote-rgb": ("42 70 101", "180 198 222"),
    "moss-rgb": ("79 106 46", "166 191 123"),
    "umber-rgb": ("128 85 42", "212 160 106"),
}
DERIVED = {
    "red-soft": "rgb(var(--red-rgb) / .06)",
    "rule": "rgb(var(--ink-rgb) / .14)",
    "rule-strong": "rgb(var(--ink-rgb) / .26)",
    "faint": "rgb(var(--ink-rgb) / .48)",
}
DERIVED_DARK = {"red-soft": "rgb(var(--red-rgb) / .14)", "rule": "rgb(var(--ink-rgb) / .13)", "rule-strong": "rgb(var(--ink-rgb) / .25)", "faint": "rgb(var(--ink-rgb) / .55)"}
THEME_COLOR = {"light": PALETTE["cream"][0], "dark": PALETTE["cream"][1]}


def _block(i: int, derived: dict[str, str]) -> str:
    rows = [f"--{k}:{v[i]}" for k, v in PALETTE.items()] + [f"--{k}:{v[i]}" for k, v in CHANNELS.items()]
    rows += [f"--{k}:{v}" for k, v in derived.items()]
    return ";".join(rows)


SUN_SVG = (
    '<svg class="tg-sun" viewBox="0 0 20 20" aria-hidden="true" fill="none" stroke="currentColor" '
    'stroke-width="1.5" stroke-linecap="round"><circle cx="10" cy="10" r="3.4"/>'
    '<path d="M10 2.2v1.9M10 15.9v1.9M2.2 10h1.9M15.9 10h1.9M4.48 4.48l1.35 1.35M14.17 14.17l1.35 1.35'
    'M4.48 15.52l1.35-1.35M14.17 5.83l1.35-1.35"/></svg>'
)
MOON_SVG = (
    '<svg class="tg-moon" viewBox="0 0 20 20" aria-hidden="true" fill="none" stroke="currentColor" '
    'stroke-width="1.5" stroke-linejoin="round"><path d="M16.2 12.6A6.6 6.6 0 0 1 7.4 3.8a6.6 6.6 0 1 0 8.8 8.8Z"/></svg>'
)
THEME_TOGGLE_HTML = (
    '<button class="theme-tg" id="themeTg" type="button" aria-label="Switch to dark theme" '
    f'title="Switch to dark theme">{MOON_SVG}{SUN_SVG}</button>'
)

# Each fallback face is a local font scaled to the web font's width and line box, so text does not
# rewrap or jump when the web font arrives. Arial Black matches Archivo Black's mean advance over the
# site's headings to 0.01%; only its vertical metrics need overriding.
TYPE_CSS = """@font-face{font-family:'Archivo Black';font-style:normal;font-weight:400;font-display:swap;src:url(/fonts/archivo-black-latin.woff2) format('woff2')}
@font-face{font-family:'Inter';font-style:normal;font-weight:400 600;font-display:swap;src:url(/fonts/inter-latin.woff2) format('woff2')}
@font-face{font-family:'JetBrains Mono';font-style:normal;font-weight:400 700;font-display:swap;src:url(/fonts/jetbrains-mono-latin.woff2) format('woff2')}
@font-face{font-family:'Archivo Black Fallback';src:local('Arial Black'),local('Arial-Black');size-adjust:100%;ascent-override:87.8%;descent-override:21%;line-gap-override:0%}
@font-face{font-family:'Inter Fallback';src:local('Arial'),local('Liberation Sans'),local('Arimo'),local('Helvetica');size-adjust:106.59%;ascent-override:90.89%;descent-override:22.63%;line-gap-override:0%}
:root{
  --display:"Archivo Black","Archivo Black Fallback",Inter,system-ui,sans-serif;
  --sans:Inter,"Inter Fallback",system-ui,-apple-system,"Segoe UI",sans-serif;
  --mono:"JetBrains Mono",ui-monospace,"SF Mono",SFMono-Regular,Menlo,Consolas,"DejaVu Sans Mono","Liberation Mono",monospace;
  /* the role scale: counters and keys, metadata, secondary UI, controls, asides, body, long-form
     prose, leads, subheads, heads, titles; and code set inside running text */
  --fs-micro:11px;--fs-meta:12px;--fs-small:13px;--fs-ui:14px;--fs-aside:15px;--fs-body:16px;
  --fs-prose:17px;--fs-lead:18px;--fs-subhead:22px;--fs-head:26px;--fs-title:30px;--fs-code-in:.875em;
}
/* light type on a dark ground reads tighter and heavier-set: open the tracking a touch (weight stays,
   since grayscale antialiasing already keeps light strokes from blooming) */
:root[data-theme="dark"] body{letter-spacing:.008em}
"""

THEME_CSS = (
    TYPE_CSS
    + f":root{{{_block(0, DERIVED)};color-scheme:light}}\n"
    f':root[data-theme="dark"]{{{_block(1, DERIVED_DARK)};color-scheme:dark}}\n'
    """.theme-tg{position:relative;display:inline-flex;align-items:center;justify-content:center;flex:none;width:34px;height:34px;border-radius:50%;color:var(--ink);opacity:.82;
  transition:opacity var(--t-state) var(--ease),background-color var(--t-state) var(--ease),transform var(--t-press) var(--ease)}
.theme-tg:hover,.theme-tg:focus-visible{opacity:1;background:rgb(var(--ink-rgb) / .07)}
.theme-tg:active{transform:scale(.92)}
.theme-tg svg{position:absolute;left:50%;top:50%;width:18px;height:18px;margin:-9px 0 0 -9px;transition:opacity var(--t-state) var(--ease),transform var(--t-state) var(--ease)}
.theme-tg .tg-sun,:root[data-theme="dark"] .theme-tg .tg-moon{opacity:0;transform:rotate(-40deg) scale(.55)}
:root[data-theme="dark"] .theme-tg .tg-sun{opacity:1;transform:none}
html:not([data-theme]) .theme-tg{display:none}
@media (prefers-reduced-motion:reduce){.theme-tg,.theme-tg svg{transition:none}}
"""
)

# Runs in <head> before any style: picks the theme so the first paint is already right.
THEME_BOOT_JS = (
    "(function(){var d=document.documentElement,t=null;"
    "try{var m=document.cookie.match(/(?:^|;\\s*)hirsel_theme=(dark|light)(?:;|$)/);"
    "t=m?m[1]:localStorage.getItem('hirsel-theme')}catch(e){}"
    "if(t!=='dark'&&t!=='light')t=matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';"
    "d.dataset.theme=t;d.style.colorScheme=t;"
    "var c=document.querySelector('meta[name=\"theme-color\"]');"
    f"if(c)c.content=t==='dark'?'{THEME_COLOR['dark']}':'{THEME_COLOR['light']}'}})();"
)

THEME_TOGGLE_JS = """
(() => {
  const root = document.documentElement, os = matchMedia('(prefers-color-scheme: dark)');
  const COLOR = { light: '%(light)s', dark: '%(dark)s' };
  const saved = () => {
    try {
      const m = document.cookie.match(/(?:^|;\\s*)hirsel_theme=(dark|light)(?:;|$)/);
      if (m) return m[1];
      const v = localStorage.getItem('hirsel-theme');
      if (v === 'dark' || v === 'light') return v;
    } catch (e) {}
    return null;
  };
  const label = t => t === 'dark' ? 'Switch to light theme' : 'Switch to dark theme';
  function apply(t) {
    const was = root.dataset.theme;
    root.dataset.theme = t; root.style.colorScheme = t;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = COLOR[t];
    document.querySelectorAll('.theme-tg').forEach(b => { b.setAttribute('aria-label', label(t)); b.title = label(t); });
    if (was !== t) dispatchEvent(new CustomEvent('hirsel:theme', { detail: t }));
  }
  function store(t) {
    try { localStorage.setItem('hirsel-theme', t); } catch (e) {}
    const h = location.hostname;
    document.cookie = 'hirsel_theme=' + t + '; path=/; max-age=31536000; SameSite=Lax'
      + (h === 'hirsel.ai' || h.endsWith('.hirsel.ai') ? '; domain=.hirsel.ai' : '')
      + (location.protocol === 'https:' ? '; Secure' : '');
  }
  apply(root.dataset.theme === 'dark' ? 'dark' : 'light');
  document.querySelectorAll('.theme-tg').forEach(b => b.addEventListener('click', () => {
    const next = root.dataset.theme === 'dark' ? 'light' : 'dark';
    store(next); apply(next);
  }));
  os.addEventListener('change', () => { if (!saved()) apply(os.matches ? 'dark' : 'light'); });
  /* another tab chose: follow it */
  addEventListener('storage', e => { if (e.key === 'hirsel-theme' && (e.newValue === 'dark' || e.newValue === 'light')) apply(e.newValue); });
})();
""" % THEME_COLOR


# ---------- the homepage's generated regions ----------

REGIONS = {
    "boot": ("<!-- THEME-BOOT: generated by tools/site_theme.py; do not edit -->\n", "<!-- end THEME-BOOT -->\n"),
    "css": ("/* THEME css: generated by tools/site_theme.py; do not edit */\n", "/* end THEME css */\n"),
    "button": ("<!-- THEME-TOGGLE: generated by tools/site_theme.py; do not edit -->\n", "<!-- end THEME-TOGGLE -->\n"),
    "js": ("<!-- THEME-TOGGLE js: generated by tools/site_theme.py; do not edit -->\n", "<!-- end THEME-TOGGLE js -->\n"),
}


def render(page: str) -> str:
    bodies = {
        "boot": f"<script>{THEME_BOOT_JS}</script>\n",
        "css": THEME_CSS,
        "button": f"  {THEME_TOGGLE_HTML}\n",
        "js": f"<script>{THEME_TOGGLE_JS}</script>\n",
    }
    for name, (begin, end) in REGIONS.items():
        if page.count(begin) != 1 or page.count(end) != 1:
            sys.exit(f"site_theme: site/index.html needs one {begin.strip()} marker pair")
        a, b = page.index(begin) + len(begin), page.index(end)
        page = page[:a] + bodies[name] + page[b:]
    boot, style = page.index(REGIONS["boot"][0]), page.find("<style")
    if not 0 <= boot < style:
        sys.exit("site_theme: the THEME-BOOT region must come before the first <style> in site/index.html")
    return page


def main() -> None:
    check = sys.argv[1:] == ["--check"]
    if sys.argv[1:] not in ([], ["--check"]):
        sys.exit("usage: site_theme.py [--check]")
    page = HTML.read_text(encoding="utf-8")
    new = render(page)
    if check:
        if new != page:
            sys.exit("site_theme: site/index.html is stale; run tools/site_theme.py")
        return
    if new != page:
        HTML.write_text(new, encoding="utf-8")


if __name__ == "__main__":
    main()
