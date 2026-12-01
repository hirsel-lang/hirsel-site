"""Shared HTML shell, editorial CSS, SVG icons, and client script for Hirsel's docs pages.

Colour tokens come from tools/site_theme.py, shared with site/index.html: warm parchment cream
in the light theme and warm sumi in the dark one, one signature vermilion, earth-toned Tree-sitter
syntax highlighting, Archivo Black + Inter, arranged in a crisp left-sidebar developer-docs shell.
"""

from __future__ import annotations

import html
import json

from site_checks import CHECK_CSS, CHECK_JS, DOCS_CHECK_CSS, DOCS_CHECK_JS
from site_search import SEARCH_CSS, SEARCH_JS, SEARCH_TRIGGER_HTML
from site_theme import THEME_BOOT_JS, THEME_COLOR, THEME_CSS, THEME_TOGGLE_HTML, THEME_TOGGLE_JS

ORIGIN = "https://hirsel.ai"
GITHUB_REPO = "https://github.com/hirsel-lang/hirsel"

AGENT_COMMENT = (
    "<!-- For coding agents: https://hirsel.ai/llms.txt | /llms-full.txt | "
    "/primer.md | /cookbook.md | /api-index.md | packages: https://pkg.hirsel.ai — "
    "or run `hirsel explain primer` from your installed binary -->"
)

RAM_MARK_SVG = (
    '<svg class="mark" viewBox="0 0 512 512" width="24" height="24" aria-hidden="true">'
    '<rect width="512" height="512" rx="96" fill="#CB271F"/>'
    '<path d="M96.91,16.08 Q95.84,15.44 94.76,16.07 L27.58,55.01 Q26.50,55.64 26.50,56.89 '
    'L26.50,122.73 Q26.50,123.98 27.54,124.67 L63.64,148.42 Q64.69,149.11 64.69,150.36 '
    'L64.69,204.13 Q64.69,205.38 65.76,206.02 L80.69,214.80 Q81.77,215.44 83.00,215.23 '
    'L86.57,214.64 Q87.80,214.43 87.84,213.18 L88.77,183.52 Q88.81,182.27 90.04,182.45 '
    'L94.60,183.10 Q95.84,183.27 96.88,183.97 L112.89,194.64 Q113.93,195.33 113.93,196.58 '
    'L113.93,231.27 Q113.93,232.52 114.97,233.21 L125.03,239.92 Q125.99,240.56 127.15,240.56 '
    'L129.86,240.56 Q131.01,240.56 131.96,239.90 L140.04,234.24 Q141.06,233.52 141.06,232.27 '
    'L141.06,200.61 Q141.06,199.36 142.15,198.74 L200.64,165.60 Q201.36,165.19 202.06,165.65 '
    'L203.69,166.73 Q204.38,167.19 204.38,168.03 L204.38,202.13 Q204.38,203.38 205.54,203.84 '
    'L208.25,204.92 Q209.40,205.38 210.51,204.81 L227.39,195.92 Q228.50,195.33 228.52,194.09 '
    'L229.48,135.28 Q229.50,134.03 228.44,133.38 L186.27,107.50 Q185.28,106.89 184.13,106.89 '
    'L181.42,106.89 Q180.26,106.89 179.26,107.47 L116.02,143.46 Q114.94,144.08 113.88,143.41 '
    'L63.38,111.36 Q62.67,110.92 62.21,110.22 L61.13,108.59 Q60.66,107.90 60.69,107.07 '
    'L61.64,71.96 Q61.67,70.72 62.73,70.06 L94.78,50.27 Q95.84,49.61 96.93,50.22 '
    'L119.87,63.07 Q120.96,63.68 120.96,64.93 L120.96,80.52 Q120.96,81.77 119.92,82.46 '
    'L106.71,91.28 Q105.89,91.82 105.20,91.13 L103.57,89.50 Q102.88,88.81 102.88,87.82 '
    'L102.88,76.90 Q102.88,75.74 101.95,75.05 L99.78,73.42 Q98.85,72.73 97.72,72.95 '
    'L94.99,73.50 Q93.83,73.73 92.84,74.36 L83.83,80.09 Q82.78,80.77 82.83,82.01 '
    'L83.72,101.63 Q83.78,102.88 84.84,103.54 L101.90,114.32 Q102.88,114.94 104.03,114.94 '
    'L106.74,114.94 Q107.90,114.94 108.89,114.34 L145.02,92.47 Q146.09,91.82 146.09,90.57 '
    'L146.09,46.84 Q146.09,45.59 145.02,44.95 L96.91,16.08 Z" '
    'transform="translate(50 44) scale(1.609375)" fill="#FBF6EC"/></svg>'
)

COPY_ICON = (
    '<svg class="ic-copy" viewBox="0 0 16 16" aria-hidden="true" fill="none" '
    'stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">'
    '<rect x="5.5" y="5.5" width="8" height="8" rx="1.5"/>'
    '<path d="M10.5 5.5V3.5a1 1 0 0 0-1-1h-6a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2"/></svg>'
)

OK_ICON = (
    '<svg class="ic-ok" viewBox="0 0 16 16" aria-hidden="true" fill="none" '
    'stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">'
    '<path d="M3.2 8.4 6.5 11.7 12.8 4.8"/></svg>'
)

X_URL = "https://x.com/hirselai"
# Top nav of the gallery and blog pages; GitHub and X sit at the right of the header as icons.
SITE_NAV = (
    ("docs", "/docs/", "Docs"),
    ("packages", "https://pkg.hirsel.ai", "Packages"),
    ("gallery", "/gallery/", "Gallery"),
    ("releases", "/releases/", "Releases"),
    ("blog", "/blog/", "Blog"),
)
X_ICON = (
    '<svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor">'
    '<path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/></svg>'
)

GITHUB_ICON = (
    '<svg viewBox="0 0 16 16" aria-hidden="true" fill="currentColor">'
    '<path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 '
    '0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53'
    '.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 '
    '0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 '
    '1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 '
    '3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 '
    '8.013 0 0016 8c0-4.42-3.58-8-8-8z"/></svg>'
)

MENU_ICON = (
    '<svg viewBox="0 0 20 20" aria-hidden="true" fill="none" stroke="currentColor" '
    'stroke-width="1.6" stroke-linecap="round">'
    '<path d="M3.5 6h13M3.5 10h13M3.5 14h9"/></svg>'
)

CLOSE_ICON = (
    '<svg viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" '
    'stroke-width="1.6" stroke-linecap="round">'
    '<path d="M3.5 3.5l9 9M12.5 3.5l-9 9"/></svg>'
)

TOPO_ACCENT_SVG = (
    '<svg class="topo" viewBox="0 0 320 110" aria-hidden="true" fill="none">'
    '<path d="M12 104C68 82 114 34 192 26c56-6 92 14 126 30" stroke="currentColor" stroke-width="1"/>'
    '<path d="M38 106C94 84 134 48 206 42c48-4 82 12 112 28" stroke="currentColor" stroke-width="1"/>'
    '<path d="M72 108C124 88 158 62 222 58c40-2 68 10 96 26" stroke="currentColor" stroke-width="1"/>'
    '<path d="M114 108C158 92 186 76 238 74c30-1 54 9 80 22" stroke="currentColor" stroke-width="1"/>'
    '</svg>'
)

DOCS_CSS = THEME_CSS + """
@font-face{font-family:'Archivo Black';font-style:normal;font-weight:400;font-display:swap;src:url(/fonts/archivo-black-latin.woff2) format('woff2')}
@font-face{font-family:'Inter';font-style:normal;font-weight:400 600;font-display:swap;src:url(/fonts/inter-latin.woff2) format('woff2')}
@font-face{font-family:'JetBrains Mono';font-style:normal;font-weight:400 700;font-display:swap;src:url(/fonts/jetbrains-mono-latin.woff2) format('woff2')}
/* Arial (or its metric twin) sized to Inter's width and line box, so text does not rewrap when Inter arrives */
@font-face{font-family:'Inter Fallback';src:local('Arial'),local('Liberation Sans'),local('Arimo'),local('Helvetica');size-adjust:106.59%;ascent-override:90.89%;descent-override:22.63%;line-gap-override:0%}
:root{
  --ease:cubic-bezier(.16,1,.3,1);--t-press:110ms;--t-state:220ms;
  --top:58px;--side:272px;--measure:35em;
  --mono:"JetBrains Mono",ui-monospace,"SF Mono",SFMono-Regular,Menlo,Consolas,"DejaVu Sans Mono","Liberation Mono",monospace;
  --display:"Archivo Black","Arial Black",Inter,system-ui,sans-serif;
  --sans:Inter,"Inter Fallback",system-ui,-apple-system,"Segoe UI",sans-serif;
}
::selection{background:rgb(var(--red-rgb) / .2);color:var(--ink)}
*{box-sizing:border-box}
[hidden]{display:none!important}
html{scroll-behavior:smooth;background:var(--cream);color:var(--ink);-webkit-text-size-adjust:100%}
body{margin:0;min-height:100vh;background:var(--cream);color:var(--body);font:400 16px/1.66 var(--sans);font-kerning:normal;-webkit-font-smoothing:antialiased}
a{color:inherit}
button{font:inherit;color:inherit;background:none;border:0;padding:0;cursor:pointer}
:focus-visible{outline:2px solid var(--ink);outline-offset:2px}
.wmfont{font-family:var(--display);font-weight:400;font-synthesis:none;letter-spacing:-.035em}

/* Sticky top bar */
header.top{
  position:sticky;top:0;z-index:30;height:var(--top);
  display:flex;align-items:center;gap:20px;
  padding:0 24px;
  background:rgb(var(--cream-rgb) / .92);
  -webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px);
  border-bottom:1px solid var(--rule);
}
header.top .menu-btn{
  display:none;align-items:center;justify-content:center;
  width:38px;height:38px;margin-left:-8px;border-radius:8px;color:var(--ink);flex:none;
}
header.top .menu-btn:hover{background:rgb(var(--ink-rgb) / .06)}
header.top .menu-btn svg{width:20px;height:20px;display:block}
header.top .brand{
  display:inline-flex;align-items:center;gap:9px;text-decoration:none;color:var(--ink);flex:none;
}
header.top .brand .mark{width:24px;height:24px;display:block;flex:none}
header.top .brand .wm{font-size:20px;line-height:1}
header.top .nav{display:flex;align-items:center;gap:20px;min-width:0;overflow-x:auto;scrollbar-width:none}
header.top .nav::-webkit-scrollbar{display:none}
header.top .nav a{
  position:relative;font-size:14px;font-weight:500;color:var(--mute);text-decoration:none;
  padding:5px 0 6px;white-space:nowrap;transition:color var(--t-state) var(--ease);flex:none;
}
header.top .nav a::after{
  content:"";position:absolute;left:0;right:0;bottom:0;height:1.5px;background:currentColor;
  transform:scaleX(0);transform-origin:left;opacity:.4;transition:transform var(--t-state) var(--ease),opacity var(--t-state) var(--ease);
}
header.top .nav a:hover,header.top .nav a:focus-visible{color:var(--ink)}
header.top .nav a:hover::after,header.top .nav a:focus-visible::after{transform:scaleX(1)}
header.top .nav a[aria-current="page"]{color:var(--ink)}
header.top .nav a[aria-current="page"]::after{transform:scaleX(1);opacity:1;background:var(--red)}
header.top .right{margin-left:auto;display:flex;align-items:center;gap:10px;flex:none}
@media (max-width:1120px){header.top .pill-copy{display:none}}
.pill-copy{
  position:relative;display:inline-flex;align-items:center;gap:6px;
  font-size:13px;font-weight:500;line-height:1;color:var(--mute);
  padding:6px 11px;border:1px solid var(--rule);border-radius:999px;white-space:nowrap;
  transition:color var(--t-state) var(--ease),border-color var(--t-state) var(--ease),background-color var(--t-state) var(--ease),transform var(--t-press) var(--ease);
}
.pill-copy:hover,.pill-copy:focus-visible{color:var(--ink);border-color:var(--rule-strong);background:rgb(var(--ink-rgb) / .035)}
.pill-copy:active{transform:scale(.97)}
.pill-copy.ok{color:var(--ink);border-color:var(--ink)}
.pill-copy svg{width:13px;height:13px;flex:none}
.pill-copy .ic-ok,.pill-copy.ok .ic-copy{display:none}
.pill-copy.ok .ic-ok{display:block}
.pill-copy .lbl{display:grid;text-align:left}
.pill-copy .lbl span{grid-area:1/1;transition:opacity var(--t-press) var(--ease)}
.pill-copy .lbl .done,.pill-copy.ok .lbl .idle{opacity:0}
.pill-copy.ok .lbl .done{opacity:1}
header.top .gh{
  display:inline-flex;align-items:center;justify-content:center;
  width:34px;height:34px;border-radius:50%;color:var(--ink);opacity:.82;
  transition:opacity var(--t-state) var(--ease),background-color var(--t-state) var(--ease);
}
header.top .gh:hover,header.top .gh:focus-visible{opacity:1;background:rgb(var(--ink-rgb) / .06)}
header.top .gh svg{width:19px;height:19px;display:block}
header.top .gh.x{margin-right:-2px}
header.top .theme-tg{margin:0 -6px 0 -2px}
header.top .gh.x svg{width:15px;height:15px}

/* Two-column docs shell */
.shell{display:flex;align-items:flex-start;max-width:1360px;margin:0 auto}
aside.sidebar{
  flex:0 0 var(--side);width:var(--side);
  position:sticky;top:var(--top);
  height:calc(100vh - var(--top));overflow-y:auto;
  padding:22px 16px 40px 22px;
  border-right:1px solid var(--rule);
  scrollbar-width:thin;scrollbar-color:var(--rule) transparent;
}
aside.sidebar .drawer-head{display:none;align-items:center;justify-content:space-between;padding:0 0 12px;margin-bottom:14px;border-bottom:1px solid var(--rule)}
aside.sidebar .drawer-head .wm{font-size:18px;color:var(--ink)}
aside.sidebar .drawer-close{width:36px;height:36px;display:inline-flex;align-items:center;justify-content:center;border-radius:8px;color:var(--mute)}
aside.sidebar .drawer-close:hover{background:rgb(var(--ink-rgb) / .06);color:var(--ink)}
aside.sidebar .drawer-close svg{width:16px;height:16px}
.side-group{margin-bottom:22px}
.side-label{
  margin:0 0 8px 8px;font:600 11px/1.2 var(--mono);
  letter-spacing:.08em;text-transform:uppercase;color:var(--mute);
}
.side-list{list-style:none;margin:0;padding:0}
.side-list>li{margin:2px 0}
.side-page{
  display:flex;align-items:center;justify-content:space-between;gap:8px;
  padding:6px 10px;border-radius:7px;
  font-size:14px;font-weight:500;color:var(--mute);text-decoration:none;
  transition:color var(--t-state) var(--ease),background-color var(--t-state) var(--ease);
}
.side-page:hover,.side-page:focus-visible{color:var(--ink);background:rgb(var(--ink-rgb) / .04)}
.side-page[aria-current="page"]{color:var(--ink);font-weight:600;background:var(--paper)}
.side-page .tag{font:500 11px/1 var(--mono);color:var(--mute)}
.toc-sub{
  list-style:none;margin:6px 0 10px 10px;padding:0 0 0 10px;
  border-left:1px solid var(--rule);
}
.toc-sub li{margin:1px 0}
.toc-sub a{
  display:block;padding:4px 8px;margin-left:-11px;padding-left:12px;
  border-left:2px solid transparent;
  font-size:13px;line-height:1.38;color:var(--mute);text-decoration:none;
  transition:color var(--t-state) var(--ease),border-color var(--t-state) var(--ease);
}
.toc-sub a:hover,.toc-sub a:focus-visible{color:var(--ink)}
.toc-sub a.active{color:var(--ink);font-weight:600;border-left-color:var(--red)}
a.side-label{display:block;text-decoration:none;padding:4px 8px;margin:0 0 4px;border-radius:6px;transition:color var(--t-state) var(--ease)}
a.side-label:hover,a.side-label:focus-visible{color:var(--ink)}
a.side-label.active{color:var(--red)}
.toc-sub a code{font-family:var(--mono);font-size:.92em;background:none;border:0;padding:0}
.side-foot{margin-top:24px;padding-top:16px;border-top:1px solid var(--rule)}
.side-foot a{
  display:flex;align-items:center;justify-content:space-between;gap:8px;
  padding:8px 10px;border-radius:8px;text-decoration:none;
  font-size:13.5px;font-weight:500;color:var(--mute);
  transition:color var(--t-state) var(--ease),background-color var(--t-state) var(--ease);
}
.side-foot a:hover,.side-foot a:focus-visible{color:var(--ink);background:var(--paper)}
.side-foot .sub{font-size:11.5px;color:var(--mute)}
.backdrop{display:none;position:fixed;inset:0;z-index:35;background:rgb(var(--shade-rgb) / .26)}

/* Main editorial reading column */
main.doc{
  flex:1 1 auto;min-width:0;max-width:820px;
  margin:0 auto;padding:38px 44px 92px;
}
.hero-doc{
  position:relative;overflow:hidden;
  padding:0 0 24px;margin-bottom:28px;border-bottom:1px solid var(--rule);
}
.hero-doc .topo{
  position:absolute;right:-16px;top:-12px;width:280px;height:auto;
  color:rgb(var(--ink-rgb) / .08);pointer-events:none;
}
/* the label is set in capitals; what follows it (a path, a version, a count) keeps its own case */
.eyebrow{
  display:inline-flex;align-items:center;gap:8px;margin:0 0 12px;
  font:500 12px/1 var(--mono);letter-spacing:.01em;color:var(--mute);
}
.eyebrow .lab{letter-spacing:.07em;text-transform:uppercase}
.eyebrow .pip{width:7px;height:7px;border-radius:50%;background:var(--red);flex:none}
.hero-doc h1{
  margin:0 0 12px;font-family:var(--display);font-weight:400;font-synthesis:none;
  font-size:clamp(30px,4.4vw,44px);line-height:1.06;letter-spacing:-.03em;color:var(--ink);
  max-width:20ch;
}
.hero-doc .lead{margin:0;font-size:17px;line-height:1.58;color:var(--body);max-width:60ch;text-wrap:pretty}
.release-note{
  margin:18px 0 24px;padding:12px 16px;border-radius:8px;
  background:var(--paper);border:1px solid var(--rule);border-left:3px solid var(--red);
  font-size:14px;line-height:1.55;color:var(--body);
}
.release-note p{margin:0}

/* Parts of the one docs page: Install, Language, Cookbook */
.part{margin-top:88px;padding-top:30px;border-top:2px solid var(--ink)}
.part.first{margin-top:0;padding-top:0;border-top:0}
.part-no{margin:0 0 6px;font:500 12px/1 var(--mono);letter-spacing:.08em;color:var(--red)}
main.doc h2.part-title{
  margin:0 0 12px;padding:0;border:0;
  font-size:clamp(28px,3.6vw,36px);line-height:1.08;letter-spacing:-.03em;
}
main.doc .part-lead{font-size:16.5px;line-height:1.6;color:var(--body);margin-bottom:22px}

/* Prose */

:where(main.doc) h2{
  position:relative;margin:48px 0 16px;padding-bottom:10px;
  border-bottom:1px solid var(--rule);
  font-family:var(--display);font-weight:400;font-synthesis:none;
  font-size:23px;line-height:1.2;letter-spacing:-.022em;color:var(--ink);
  scroll-margin-top:78px;
}
:where(main.doc) h2 code{font-family:var(--mono);font-size:.82em;font-weight:500;letter-spacing:0}
:where(main.doc) h3{
  margin:30px 0 10px;font:600 18px/1.3 var(--sans);letter-spacing:-.015em;color:var(--ink);
  scroll-margin-top:78px;
}
:where(main.doc) h4{
  margin:22px 0 8px;font:600 15.5px/1.35 var(--sans);color:var(--ink);
  scroll-margin-top:78px;
}
/* a spec rule stated as a paragraph carries its own anchor; the one linked to is marked */
main.doc p.rule{scroll-margin-top:78px}
main.doc :is(h2,h3,h4,p.rule):target{animation:target-flash 2.4s var(--ease)}
@keyframes target-flash{from,30%{background:rgb(var(--red-rgb) / .1);box-shadow:-10px 0 0 rgb(var(--red-rgb) / .1),10px 0 0 rgb(var(--red-rgb) / .1)}}
.spec-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin:16px 0 28px}
.spec-card{
  display:flex;flex-direction:column;gap:3px;padding:12px 15px;border-radius:9px;
  background:var(--paper);border:1px solid var(--rule);text-decoration:none!important;
  transition:border-color var(--t-state) var(--ease),background-color var(--t-state) var(--ease);
}
.spec-card:hover,.spec-card:focus-visible{border-color:var(--ink);background:var(--ground)}
.spec-card .sc-title{font:600 14.5px/1.3 var(--sans);color:var(--ink)}
.spec-card .sc-file{font:400 12px/1.3 var(--mono);color:var(--mute)}
.spec-source{margin:0 0 18px;font-size:13.5px;color:var(--mute)}
@media (max-width:640px){.spec-grid{grid-template-columns:1fr}}
:where(main.doc) .anchor{
  margin-left:8px;color:var(--mute);text-decoration:none;font-family:var(--sans);
  font-weight:400;font-size:.78em;opacity:0;transition:opacity var(--t-state) var(--ease),color var(--t-state) var(--ease);
}
:where(main.doc) :is(h2,h3):is(:hover,:focus-within) .anchor{opacity:.85}
:where(main.doc) .anchor:hover{color:var(--red)}
:where(main.doc) p{margin:0 0 15px;max-width:var(--measure);text-wrap:pretty}
:where(main.doc) :is(ul,ol){margin:0 0 18px;padding-left:22px;max-width:var(--measure)}
:where(main.doc) li{margin:0 0 8px}
:where(main.doc) li>p{margin:0 0 8px}
main.doc li .code-block{margin:10px 0 14px;max-width:none}
:where(main.doc) strong{font-weight:600;color:var(--ink)}
:where(main.doc) a:where(:not(.anchor,.nav-card,.pill-btn,.mod-link)){
  color:var(--ink);text-decoration:underline;text-decoration-color:rgb(var(--red-rgb) / .42);
  text-underline-offset:3px;text-decoration-thickness:1.5px;
  transition:color var(--t-state) var(--ease),text-decoration-color var(--t-state) var(--ease);
}
:where(main.doc) a:where(:not(.anchor,.nav-card,.pill-btn,.mod-link)):hover{color:var(--red);text-decoration-color:var(--red)}
:where(main.doc) hr{border:0;border-top:1px solid var(--rule);margin:36px 0}
:where(main.doc) blockquote{
  margin:18px 0;padding:12px 18px;max-width:var(--measure);
  background:var(--paper);border-left:3px solid var(--red);border-radius:0 8px 8px 0;
  color:var(--body);font-size:15px;
}
:where(main.doc) blockquote p:last-child{margin-bottom:0}
code.w{white-space:normal;overflow-wrap:anywhere}
:where(main.doc) :not(pre)>code{
  font-family:var(--mono);font-size:.86em;white-space:nowrap;-webkit-box-decoration-break:clone;box-decoration-break:clone;
  background:rgb(var(--ink-rgb) / .065);border:1px solid rgb(var(--ink-rgb) / .09);
  padding:.1em .38em;border-radius:5px;color:var(--ink);
}

/* Code blocks with Tree-sitter highlighting */
.code-block{
  margin:16px 0 20px;border-radius:10px;overflow:hidden;
  background:var(--code-bg);border:1px solid rgb(var(--ink-rgb) / .13);
}
.code-block.is-output{background:var(--paper);border-style:dashed;border-color:rgb(var(--ink-rgb) / .22)}
.code-bar{
  display:flex;align-items:center;justify-content:space-between;gap:12px;
  min-height:34px;padding:4px 12px 4px 14px;
  background:rgb(var(--ink-rgb) / .038);border-bottom:1px solid rgb(var(--ink-rgb) / .08);
}
.code-meta{display:inline-flex;align-items:center;gap:8px;min-width:0}
.code-lang{font:500 11.5px/1 var(--mono);letter-spacing:.03em;color:var(--mute)}
.code-badge{
  font:500 11px/1 var(--mono);padding:3px 7px;border-radius:999px;
  background:var(--red-soft);color:var(--red);white-space:nowrap;
}
.code-copy{
  display:inline-flex;align-items:center;gap:5px;
  font:500 11.5px/1 var(--sans);color:var(--mute);
  padding:4px 8px;border-radius:6px;
  transition:color var(--t-state) var(--ease),background-color var(--t-state) var(--ease);
}
.code-copy:hover,.code-copy:focus-visible{color:var(--ink);background:rgb(var(--ink-rgb) / .06)}
.code-copy.ok{color:var(--ink)}
.code-copy svg{width:12.5px;height:12.5px;flex:none}
.code-copy .ic-ok,.code-copy.ok .ic-copy{display:none}
.code-copy.ok .ic-ok{display:block}
.code-block pre{
  margin:0;padding:14px 0;overflow-x:auto;
  font:400 13.5px/1.62 var(--mono);color:var(--ink);
  tab-size:2;font-variant-ligatures:none;
}
/* Lines are inline spans joined by real newlines, so copy and innerText round-trip exactly.
   code is at least as wide as pre and as wide as its longest line, so a refused-line band
   spans the whole scroll width. */
.code-block pre code{display:inline-block;box-sizing:border-box;min-width:100%;background:none;border:0;padding:0 16px;font-size:inherit}
.code-block .ln.no{
  display:inline-block;box-sizing:border-box;width:calc(100% + 32px);margin:0 -16px;padding:0 16px 0 13px;
  background:rgb(var(--red-rgb) / .075);border-left:3px solid var(--red);
}
.code-block .k{font-weight:600;color:var(--ink)}
.code-block .d{font-weight:600;color:var(--umber)}
.code-block .t{color:var(--umber)}
.code-block .v{color:var(--moss)}
.code-block .o{color:var(--faint)}
.code-block .c{color:var(--mute)}
.code-block .ln.no .c{color:var(--red);font-weight:500}
.outcome-note{
  margin:-10px 0 20px;font:500 13px/1.4 var(--mono);color:var(--moss);
}

/* Tables */
.table-wrap{
  margin:18px 0 24px;overflow-x:auto;
  border:1px solid var(--rule);border-radius:10px;background:var(--cream);
}
table{width:100%;border-collapse:collapse;font-size:14.5px;line-height:1.5;font-variant-numeric:tabular-nums}
:is(th,td).num{text-align:right}
thead th{
  background:var(--ground);color:var(--ink);font-weight:600;font-size:13px;
  text-align:left;padding:10px 14px;border-bottom:1px solid var(--rule);white-space:nowrap;
}
tbody td{padding:10px 14px;border-top:1px solid var(--rule);vertical-align:top;color:var(--body)}
tbody tr:first-child td{border-top:0}
tbody tr:hover{background:color-mix(in srgb,var(--ground) 35%,transparent)}
td code{white-space:nowrap}

/* Std library filter & badges */
.std-controls{
  display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin:20px 0 16px;
}
.std-search{
  flex:1 1 240px;min-width:0;padding:9px 14px;border-radius:8px;
  border:1px solid var(--rule-strong);background:var(--cream);color:var(--ink);
  font:400 14.5px/1.3 var(--sans);
}
.std-search::placeholder{color:var(--mute)}
.std-search:focus{outline:2px solid var(--ink);outline-offset:-1px;border-color:var(--ink)}
.std-filters{display:inline-flex;gap:6px}
.pill-btn{
  padding:7px 12px;border-radius:999px;border:1px solid var(--rule);
  font-size:13px;font-weight:500;color:var(--mute);text-decoration:none;
  transition:color var(--t-state) var(--ease),background-color var(--t-state) var(--ease),border-color var(--t-state) var(--ease);
}
.pill-btn:hover{color:var(--ink);border-color:var(--rule-strong)}
.pill-btn[aria-pressed="true"]{color:var(--ink);background:var(--ground);border-color:var(--ink)}
.std-count{font:500 12.5px/1 var(--mono);color:var(--mute);margin:0 0 12px}
.mod-link{font:600 13.5px/1.4 var(--mono);color:var(--ink);text-decoration:none;border-bottom:1px solid rgb(var(--red-rgb) / .4)}
.mod-link:hover{color:var(--red);border-bottom-color:var(--red)}
.ext-badge{
  display:inline-block;padding:2px 7px;border-radius:999px;
  background:var(--ground);color:var(--umber);font:600 11px/1.3 var(--mono);white-space:nowrap;
}
.ops-cell{font:400 12.5px/1.6 var(--mono);color:var(--body);word-break:break-word}
.ops-num{font:500 13px/1.4 var(--mono);color:var(--mute);text-align:right;white-space:nowrap}
#stdTable tr[id]{scroll-margin-top:78px}
#stdTable tr:target td{background:rgb(var(--red-rgb) / .07)}
#stdTable tr:target td:first-child{box-shadow:inset 2px 0 0 var(--red)}

/* Install page cards & source drawer */
.info-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px;margin:18px 0 28px}
.info-card{padding:16px 18px;border-radius:10px;background:var(--paper);border:1px solid var(--rule)}
.info-card h3{margin:0 0 6px;font:600 15px/1.3 var(--sans);color:var(--ink)}
.info-card p{margin:0;font-size:14px;line-height:1.52;color:var(--mute)}
.source-drawer{
  margin:22px 0 0;border:1px solid var(--rule);border-radius:10px;background:var(--paper);overflow:hidden;
}
.source-drawer summary{
  list-style:none;cursor:pointer;padding:13px 16px;
  display:flex;align-items:center;justify-content:space-between;gap:12px;
  font:500 14px/1.3 var(--sans);color:var(--ink);
}
.source-drawer summary::-webkit-details-marker{display:none}
.source-drawer summary .hint{font:500 12px/1 var(--mono);color:var(--mute)}
.source-drawer[open] summary{border-bottom:1px solid var(--rule)}
.source-drawer .code-block{margin:0;border:0;border-radius:0}

/* Prev / next footer */
.doc-pager{
  display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px;
  margin-top:56px;padding-top:24px;border-top:1px solid var(--rule);
}
.nav-card{
  display:flex;flex-direction:column;gap:4px;padding:15px 18px;
  border-radius:10px;border:1px solid var(--rule);background:var(--paper);
  text-decoration:none;transition:border-color var(--t-state) var(--ease),transform var(--t-press) var(--ease);
}
.nav-card:hover,.nav-card:focus-visible{border-color:var(--ink)}
.nav-card.next{text-align:right;align-items:flex-end}
.nav-card .dir{font:500 11.5px/1 var(--mono);text-transform:uppercase;letter-spacing:.06em;color:var(--mute)}
.nav-card .title{font:600 15.5px/1.3 var(--sans);color:var(--ink)}
.doc-footer{
  margin-top:28px;display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;
  font-size:13px;color:var(--mute);
}
.doc-footer a{color:var(--mute);text-decoration:none;border-bottom:1px solid var(--rule)}
.doc-footer a:hover{color:var(--ink);border-bottom-color:var(--ink)}

/* Responsive */
@media (max-width:960px){
  header.top{padding:0 16px;gap:12px}
  header.top .menu-btn{display:inline-flex}
  header.top .nav{display:none}
  aside.sidebar{
    position:fixed;top:0;left:0;bottom:0;z-index:40;width:min(304px,86vw);max-height:none;
    background:var(--cream);padding:16px 16px 32px;
    border-right:1px solid var(--rule);
    transform:translateX(-104%);visibility:hidden;transition:transform 240ms var(--ease),visibility 0s linear 240ms;
  }
  aside.sidebar.open{transform:translateX(0);visibility:visible;box-shadow:12px 0 36px rgb(var(--shade-rgb) / .14);transition:transform 240ms var(--ease)}
  aside.sidebar .drawer-head{display:flex}
  .backdrop.open{display:block}
  main.doc{padding:28px 20px 72px}
}
@media (max-width:640px){
  .pill-copy .lbl{display:none}
  .pill-copy{padding:7px 9px}
  .info-grid,.doc-pager{grid-template-columns:1fr}
  main.doc{padding:22px 16px 64px}
  .code-block pre{font-size:12.5px;padding:12px 0}
  .code-block pre code{padding:0 14px}
  .code-block .ln.no{width:calc(100% + 28px);margin:0 -14px;padding:0 14px 0 11px}
}
/* with the search in the bar, X steps out of the docs header on the narrowest phones; it stays in the footer */
@media (max-width:374px){header.top .right .gh.x{display:none}}
@media (prefers-reduced-motion:reduce){
  html{scroll-behavior:auto}
  aside.sidebar,.pill-copy,.nav-card,header.top .nav a::after{transition:none}
  main.doc :is(h2,h3,h4,p.rule):target{animation:none}
}
""" + CHECK_CSS + DOCS_CHECK_CSS + SEARCH_CSS

DOCS_JS = THEME_TOGGLE_JS + """
const AGENT_TXT = [
  'Hirsel docs and install for coding agents:',
  'Authority rule: Always run `hirsel explain primer` from your installed binary as the exact authority for your installed version.',
  '- Index: https://hirsel.ai/llms.txt',
  '- Full single-file bundle: https://hirsel.ai/llms-full.txt',
  '- Primer (whole language in one page): https://hirsel.ai/primer.md',
  '- Cookbook (tested recipes): https://hirsel.ai/cookbook.md',
  '- Standard library index: https://hirsel.ai/api-index.md',
  '- Specification reference: https://hirsel.ai/docs/spec/',
  '- Package registry: https://pkg.hirsel.ai',
  '- Gallery: https://hirsel.ai/gallery/',
  '- Blog (each post has a .md alternate): https://hirsel.ai/blog/',
  '- Releases, channels and signing keys: https://hirsel.ai/releases/',
  '- Agent skill: https://github.com/hirsel-lang/hirsel/blob/main/skills/hirsel/SKILL.md',
  '- Install (Linux x86_64 with glibc 2.28+, or macOS 26+ on Apple Silicon): curl -fsSL https://hirsel.ai/install.sh | sh',
].join('\\n');

function writeClip(text, done) {
  const fallback = () => {
    const t = document.createElement('textarea');
    t.value = text; t.setAttribute('readonly', '');
    t.style.cssText = 'position:fixed;opacity:0;pointer-events:none';
    document.body.append(t); t.select();
    try { if (document.execCommand('copy')) done(); } finally { t.remove(); }
  };
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(done, fallback);
  } else fallback();
}

const copyAgent = document.getElementById('copyAgent');
if (copyAgent) {
  let timer = 0;
  copyAgent.addEventListener('click', () => {
    writeClip(AGENT_TXT, () => {
      copyAgent.classList.add('ok');
      clearTimeout(timer);
      timer = setTimeout(() => copyAgent.classList.remove('ok'), 1800);
    });
  });
}

document.querySelectorAll('.code-copy').forEach(btn => {
  let timer = 0;
  btn.addEventListener('click', () => {
    const block = btn.closest('.code-block');
    const code = block ? block.querySelector('pre code') : null;
    if (!code) return;
    writeClip(code.innerText.replace(/\\n$/, ''), () => {
      btn.classList.add('ok');
      const txt = btn.querySelector('.txt');
      if (txt) txt.textContent = 'Copied';
      clearTimeout(timer);
      timer = setTimeout(() => {
        btn.classList.remove('ok');
        if (txt) txt.textContent = 'Copy';
      }, 1600);
    });
  });
});

// Mobile sidebar drawer
const sidebar = document.getElementById('sidebar');
const backdrop = document.getElementById('backdrop');
const menuBtn = document.getElementById('menuBtn');
const closeBtn = document.getElementById('drawerClose');
function setDrawer(open) {
  if (!sidebar || !backdrop || !menuBtn) return;
  sidebar.classList.toggle('open', open);
  backdrop.classList.toggle('open', open);
  menuBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
}
if (menuBtn) menuBtn.addEventListener('click', () => setDrawer(!sidebar.classList.contains('open')));
if (closeBtn) closeBtn.addEventListener('click', () => setDrawer(false));
if (backdrop) backdrop.addEventListener('click', () => setDrawer(false));
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') setDrawer(false);
});
if (sidebar) {
  sidebar.querySelectorAll('a').forEach(a => a.addEventListener('click', () => setDrawer(false)));
}

// Scroll-spy for the sidebar: the active entry is the last part or section heading above the top bar.
const tocLinks = Array.from(document.querySelectorAll('#sidebar a[href^="#"]'));
const spy = tocLinks.map(a => [document.getElementById(a.getAttribute('href').slice(1)), a]).filter(p => p[0]);
if (spy.length) {
  let current = null, queued = false;
  const update = () => {
    queued = false;
    let next = spy[0][1];
    for (const [el, a] of spy) {
      if (el.getBoundingClientRect().top <= 96) next = a; else break;
    }
    if (next === current) return;
    if (current) current.classList.remove('active');
    current = next;
    current.classList.add('active');
    // Keep the active entry in view inside the scrolling sidebar.
    const r = current.getBoundingClientRect(), box = sidebar.getBoundingClientRect();
    if (r.top < box.top + 12 || r.bottom > box.bottom - 12) sidebar.scrollTop += r.top - box.top - box.height / 3;
  };
  addEventListener('scroll', () => { if (!queued) { queued = true; requestAnimationFrame(update); } }, { passive: true });
  addEventListener('resize', update);
  // A load with a #fragment jumps after this script runs and may fire no scroll event.
  addEventListener('load', update);
  addEventListener('hashchange', update);
  update();
}

// Sidenotes: in the gutter from 1100px up; below that each number reveals its note in place.
document.querySelectorAll('.sn-ref').forEach(btn => {
  const note = document.getElementById(btn.getAttribute('aria-controls'));
  if (!note) return;
  btn.addEventListener('click', () => {
    const open = !note.classList.contains('open');
    note.classList.toggle('open', open);
    btn.setAttribute('aria-expanded', open ? 'true' : 'false');
  });
});

// Instant filter on /docs/std/
const stdInput = document.getElementById('stdSearch');
if (stdInput) {
  const rows = Array.from(document.querySelectorAll('#stdTable tbody tr[data-mod]'));
  const countEl = document.getElementById('stdCount');
  const btns = Array.from(document.querySelectorAll('.std-filters .pill-btn'));
  let mode = 'all';
  const apply = () => {
    const q = stdInput.value.trim().toLowerCase();
    let shown = 0;
    for (const r of rows) {
      const extOk = mode === 'all' || r.dataset.ext === 'yes';
      const qOk = !q || r.dataset.search.includes(q);
      const show = extOk && qOk;
      r.hidden = !show;
      if (show) shown++;
    }
    if (countEl) countEl.textContent = shown + ' of ' + rows.length + ' modules shown';
  };
  stdInput.addEventListener('input', apply);
  btns.forEach(b => b.addEventListener('click', () => {
    mode = b.dataset.filter;
    btns.forEach(x => x.setAttribute('aria-pressed', x === b ? 'true' : 'false'));
    apply();
  }));
  // a module linked to (the site search names /docs/std/#std-<module>) is never filtered away
  const reveal = () => {
    const row = location.hash && document.getElementById(decodeURIComponent(location.hash.slice(1)));
    if (row && row.hidden && rows.includes(row)) {
      stdInput.value = ''; mode = 'all';
      btns.forEach(x => x.setAttribute('aria-pressed', x.dataset.filter === 'all' ? 'true' : 'false'));
      apply(); row.scrollIntoView();
    }
  };
  addEventListener('hashchange', reveal);
}
""" + CHECK_JS + DOCS_CHECK_JS + SEARCH_JS


# Shared by /gallery/ and /blog/: figure plates, proof strips, callouts and the links row.
CONTENT_CSS = """
.plate{margin:22px 0 24px}
.plate .mat{background:var(--paper);border:1px solid var(--rule);border-radius:10px;padding:8px}
.plate img{display:block;width:100%;height:auto;border-radius:6px;outline:1px solid rgb(var(--ink-rgb) / .08);outline-offset:-1px}
.plate img.shot-dark,:root[data-theme="dark"] .plate img.shot-light{display:none}
:root[data-theme="dark"] .plate img.shot-dark{display:block}
.plate.diagram .mat{padding:18px 16px;color:var(--ink);overflow-x:auto;scrollbar-width:thin;scrollbar-color:var(--rule) transparent}
.plate.diagram svg{display:block;width:100%;height:auto;min-width:540px;margin:0 auto}
.plate.diagram svg [fill="#FBF6EC"]{fill:var(--cream)}
.plate.diagram svg.dg-narrow{display:none;min-width:0;max-width:420px}
.plate figcaption{margin:10px 2px 0;font-size:13.5px;line-height:1.5;color:var(--mute);text-wrap:pretty}
.fig-no{margin-right:8px;font:600 11.5px/1 var(--mono);letter-spacing:.06em;color:var(--red);white-space:nowrap}
.fig-src{font:400 12px/1.5 var(--mono);color:var(--mute)}
.proof{display:grid;gap:1px;margin:20px 0 0;padding:0;background:var(--rule);border-top:1px solid var(--rule);border-bottom:1px solid var(--rule)}
.proof.n1{grid-template-columns:minmax(0,1fr)}
.proof.n2{grid-template-columns:repeat(2,minmax(0,1fr))}
.proof.n3{grid-template-columns:repeat(3,minmax(0,1fr))}
.proof.n4{grid-template-columns:repeat(4,minmax(0,1fr))}
.proof.n5{grid-template-columns:repeat(5,minmax(0,1fr))}
.proof>div{display:flex;flex-direction:column-reverse;justify-content:flex-end;gap:4px;padding:12px 14px 11px;background:var(--cream);min-width:0}
.proof>div:first-child{padding-left:0}
.proof dd{margin:0;font:600 17px/1.2 var(--mono);letter-spacing:-.01em;color:var(--ink);overflow-wrap:anywhere}
.proof dt{font-size:12px;line-height:1.35;color:var(--mute)}
.proof sup{margin-left:3px;font:500 10px/1 var(--mono);color:var(--red);vertical-align:4px}
.proof-src{margin:8px 0 0!important;font:400 11.5px/1.55 var(--mono);color:var(--mute);max-width:none!important}
.proof-src a{color:var(--mute)!important}
.proof-src .src-no{color:var(--red)}
.note{margin:18px 0 22px;padding:12px 16px;max-width:var(--measure);background:var(--paper);border:1px solid var(--rule);border-left:3px solid var(--red);border-radius:0 8px 8px 0;font-size:15px}
.note::before{content:"Note";display:block;margin:2px 0 6px;font:600 11px/1 var(--mono);letter-spacing:.08em;text-transform:uppercase;color:var(--red)}
.note.ffi{border-left-color:var(--umber)}
.note.ffi::before{content:"Foreign boundary";color:var(--umber)}
.note>:last-child{margin-bottom:0}
.links-row{display:flex;flex-wrap:wrap;gap:8px 22px;margin:16px 0 0!important;padding:0!important;list-style:none;font-size:14.5px;font-weight:600}
.links-row li{margin:0}
@media (max-width:640px){
  .proof.n3,.proof.n4,.proof.n5{grid-template-columns:repeat(2,minmax(0,1fr))}
  .proof>div:nth-child(odd){padding-left:0}
  .proof>div:last-child:nth-child(odd){grid-column:1/-1}
  .plate .mat{padding:6px}
  .plate.diagram .mat{padding:14px 12px}
  .plate.diagram svg.dg-wide{display:none}
  .plate.diagram svg.dg-narrow{display:block}
}
"""

GALLERY_CSS = """
html{scroll-behavior:auto}
.side-page.active{color:var(--ink);background:var(--paper);box-shadow:inset 2px 0 0 var(--red)}
.side-tags{display:inline-flex;align-items:center;gap:7px;flex:none}
.side-page .wu{width:10px;font:400 10px/1 var(--mono);color:var(--red);text-align:center}
.side-no{margin-right:4px;color:var(--red)}
.side-more{display:flex;flex-wrap:wrap;gap:0 2px}
.side-more a{flex:0 0 auto}
.side-more+.side-foot{margin-top:4px;padding-top:0;border-top:0}
.gallery .part:first-of-type{margin-top:8px}
.entry{scroll-margin-top:72px;padding-top:40px}
.part .entry:first-of-type{padding-top:20px}
.entry+.entry{margin-top:44px;border-top:1px solid var(--rule)}
.kicker{margin:0 0 6px!important;font:500 12px/1.45 var(--mono);letter-spacing:.02em;color:var(--mute)}
main.doc .entry h3{
  margin:0 0 4px;font-family:var(--display);font-weight:400;font-synthesis:none;
  font-size:clamp(22px,2.6vw,26px);line-height:1.12;letter-spacing:-.025em;color:var(--ink);
}
.entry .summary{margin:0;font-size:16px;line-height:1.62;color:var(--body)}
.entry .plate+.summary,.entry .code-block+.summary{margin-top:0}
.entry h3+.summary{margin-top:12px}
.code-src{margin:-6px 2px 18px!important;font-size:13.5px;line-height:1.5;color:var(--mute);text-wrap:pretty}
.entry-head{display:flex;align-items:flex-end;justify-content:space-between;gap:10px 24px}
.entry-name{min-width:0}
main.doc .entry h3 a.entry-title{color:inherit;text-decoration:none;transition:color var(--t-state) var(--ease)}
main.doc .entry h3 a.entry-title:hover{color:var(--red)}
main.doc .entry a.entry-go{
  display:inline-flex;align-items:center;gap:8px;flex:none;margin-bottom:2px;padding:8px 15px 8px 16px;
  border:1px solid var(--rule-strong);border-radius:999px;background:var(--paper);
  font-size:14.5px;font-weight:600;line-height:1.2;color:var(--ink);text-decoration:none;white-space:nowrap;
  transition:color var(--t-state) var(--ease),border-color var(--t-state) var(--ease),background-color var(--t-state) var(--ease);
}
main.doc .entry a.entry-go .go-arrow{color:var(--red);transition:transform var(--t-state) var(--ease)}
main.doc .entry a.entry-go.live{border-color:rgb(var(--red-rgb) / .45)}
main.doc .entry a.entry-go:hover,main.doc .entry a.entry-go:focus-visible{color:var(--red);border-color:var(--red);background:var(--red-soft)}
main.doc .entry a.entry-go:hover .go-arrow,main.doc .entry a.entry-go:focus-visible .go-arrow{transform:translateX(2px)}
.entry .entry-head+.plate{margin-top:18px}
.entry .entry-head+.code-block{margin-top:18px}
main.doc a.mat-link{
  position:relative;display:block;color:inherit;text-decoration:none;cursor:pointer;
  transition:border-color var(--t-state) var(--ease),transform var(--t-state) var(--ease),box-shadow var(--t-state) var(--ease);
}
.plate.diagram a.mat-link{color:var(--ink)}
.mat-badge{
  position:absolute;top:14px;right:14px;padding:5px 10px 5px 11px;border:1px solid var(--rule-strong);border-radius:999px;
  background:rgb(var(--cream-rgb) / .92);font:600 11.5px/1.2 var(--mono);letter-spacing:.02em;color:var(--ink);white-space:nowrap;
  box-shadow:0 1px 2px rgb(var(--shade-rgb) / .12);pointer-events:none;
  transition:color var(--t-state) var(--ease),border-color var(--t-state) var(--ease),background-color var(--t-state) var(--ease);
}
.plate.diagram .mat-badge{top:10px;right:10px}
main.doc a.mat-link:hover,main.doc a.mat-link:focus-visible{border-color:rgb(var(--red-rgb) / .55);transform:translateY(-2px);box-shadow:0 8px 22px -14px rgb(var(--shade-rgb) / .5)}
main.doc a.mat-link:focus-visible{outline:2px solid var(--ink);outline-offset:3px}
a.mat-link:hover .mat-badge,a.mat-link:focus-visible .mat-badge{color:var(--on-red);border-color:var(--red-fill);background:var(--red-fill)}
@media (max-width:640px){
  .entry-head{flex-direction:column;align-items:flex-start}
  main.doc .entry a.entry-go{margin-top:6px}
  .mat-badge{top:10px;right:10px;font-size:11px}
}
@media (prefers-reduced-motion:reduce){
  main.doc a.mat-link:hover,main.doc a.mat-link:focus-visible{transform:none}
  main.doc .entry a.entry-go:hover .go-arrow,main.doc .entry a.entry-go:focus-visible .go-arrow{transform:none}
}
"""

READING_CSS = """
main.doc.read{display:block;max-width:none;margin:0;padding:0 0 88px}
.read .col{max-width:808px;margin:0 auto;padding:0 24px}
.read.article .col{max-width:calc(44rem + 48px)}
.read .blog-index{padding-top:56px}
.blog-index .hero-doc{margin-bottom:0;border-bottom:0}
.blog-index .lead{text-wrap:pretty}.blog-index .lead a{white-space:nowrap}
.post-list{list-style:none;margin:0!important;padding:0!important;max-width:none!important;border-top:1px solid var(--rule)}
.post-list>li{margin:0;border-bottom:1px solid var(--rule)}
.post-row{display:block;padding:24px 0 22px;color:inherit;text-decoration:none!important}
.post-row:hover,.post-row:focus-visible{color:inherit}
.post-row:focus-visible{outline-offset:4px;border-radius:4px}
.row-meta{display:flex;justify-content:space-between;gap:12px;font:500 12px/1.4 var(--mono);color:var(--mute)}
.chip-gal{color:var(--umber);white-space:nowrap}
.row-title{display:block;margin:8px 0;font-family:var(--display);font-weight:400;font-synthesis:none;font-size:26px;line-height:1.12;letter-spacing:-.025em;color:var(--ink);text-wrap:balance;transition:color var(--t-state) var(--ease)}
.row-lede{display:block;max-width:62ch;font-size:16.5px;line-height:1.55;color:var(--body)}
.row-foot{display:flex;justify-content:space-between;align-items:center;gap:12px;margin-top:12px}
.row-arrow{font-size:17px;line-height:1;color:var(--mute);transition:transform var(--t-state) var(--ease),color var(--t-state) var(--ease)}
.post-row:hover .row-title,.post-row:focus-visible .row-title{color:var(--red)}
.post-row:hover .row-arrow,.post-row:focus-visible .row-arrow{color:var(--red);transform:translateX(3px)}
.tags{display:flex;flex-wrap:wrap;gap:6px;list-style:none;margin:0!important;padding:0!important}
.tags li{margin:0;padding:3px 8px;border:1px solid var(--rule);border-radius:999px;font:500 11.5px/1.2 var(--mono);color:var(--mute);white-space:nowrap}
.post-head{padding:56px 0 30px;margin-bottom:34px;border-bottom:1px solid var(--rule)}
.post-head h1{margin:0 0 14px;max-width:20ch;font-family:var(--display);font-weight:400;font-synthesis:none;font-size:clamp(34px,5vw,52px);line-height:1.04;letter-spacing:-.03em;color:var(--ink);text-wrap:balance}
.post-head .lede{margin:0 0 18px;max-width:38em;font-size:19px;line-height:1.5;color:var(--body);text-wrap:pretty}
.post-meta{display:flex;flex-wrap:wrap;align-items:center;gap:8px 14px;font:500 12px/1.4 var(--mono);color:var(--mute)}
.from-gallery{display:flex;flex-wrap:wrap;align-items:baseline;gap:6px 18px;margin:22px 0 0!important;padding:11px 0;max-width:none!important;border-top:1px solid var(--rule);border-bottom:1px solid var(--rule);font-size:14.5px;font-weight:600}
.from-gallery .fg-label{font:600 11px/1 var(--mono);letter-spacing:.08em;text-transform:uppercase;color:var(--mute)}
.prose{font-size:17px}
.prose>*{max-width:44rem}
.prose>.wide,.prose>.plate.wide{max-width:none}
.prose p,.prose>:is(ul,ol,blockquote){max-width:36em}
.prose>.plate.hero{margin-top:0}
.prose .newthought{font-weight:600;color:var(--ink);letter-spacing:.02em}
.prose>h2:first-child{margin-top:8px}
.prose .table-wrap{font-size:15px}
.prose .from-gallery{margin-top:48px!important}
.next-row{display:flex;flex-wrap:wrap;align-items:baseline;gap:6px 18px;margin-top:44px!important;padding-top:14px;border-top:1px solid var(--rule);font-size:14.5px;font-weight:600}
.next-row .fg-label{font:600 11px/1 var(--mono);letter-spacing:.08em;text-transform:uppercase;color:var(--mute)}
.next-row+.from-gallery{margin-top:0!important;border-top:0}
.sn-ref{display:inline;padding:0 1px 0 2px;font:600 11px/1 var(--mono);color:var(--red);vertical-align:super}
.sidenote{display:none}
.sidenote .sn-no{margin-right:6px;font:600 11px/1 var(--mono);color:var(--red)}
.sidenote.open{display:block;margin:10px 0 14px;padding:10px 14px;background:var(--paper);border-left:3px solid var(--red);border-radius:0 8px 8px 0;font-size:14px;line-height:1.5;color:var(--body)}
.read-end{margin-top:8px}
@media (min-width:1100px){
  .read.article .col{max-width:calc(44rem + 336px)}
  .sidenote,.sidenote.open{display:block;float:right;clear:right;width:240px;margin:3px -288px 14px 0;padding:0;background:none;border:0;border-radius:0;font-size:13.5px;line-height:1.5;color:var(--mute)}
  .sn-ref{pointer-events:none}
}
@media (max-width:1099.98px){
  .sn-ref{margin-left:2px;padding:2px 5px;border-radius:5px;background:var(--red-soft);vertical-align:2px;font-size:11px;line-height:1.2}
  .sn-ref[aria-expanded="true"]{background:var(--red);color:var(--cream)}
}
@media (max-width:960px){body.reading header.top .nav{display:flex}}
/* A phone or small tablet takes the bar in two rows: the brand and the icons, then all five links across the width. */
@media (max-width:720px){
  body.reading header.top{flex-wrap:wrap;height:auto;padding:0 16px;column-gap:12px;row-gap:0}
  body.reading header.top .brand{height:50px}
  body.reading header.top .nav{order:3;flex:1 0 100%;justify-content:space-between;gap:12px;height:40px;margin-top:-4px}
  body.reading header.top .nav a{font-size:13.5px}
  body.reading main.doc :is(h2,h3,section){scroll-margin-top:104px}
}
@media (max-width:640px){
  .read .col{padding:0 16px}
  .read .blog-index{padding-top:36px}
  .post-head{padding:34px 0 24px;margin-bottom:26px}
  .post-head .lede{font-size:17.5px}
  .row-title{font-size:22px}
  .prose{font-size:16.5px}
}
@media (prefers-reduced-motion:reduce){
  .row-title,.row-arrow{transition:none}
  .post-row:hover .row-arrow,.post-row:focus-visible .row-arrow{transform:none}
}
"""


def render_sidebar(
    groups: list,
    *,
    active_page: str = "",
    page_toc: list[tuple[str, str]] = (),
    ref: str = "",
    spec_chapters: list[tuple[str, str]] | None = None,
    active_spec: str | None = None,
    mode: str = "docs",
) -> str:
    """Sidebar across /docs/, /docs/std/, /docs/spec/* and, with mode="gallery", /gallery/.

    Gallery groups are (number, label, [(slug, title, status, has_post)]); entries link to #slug on
    the page, so the shared scroll-spy marks the visible one.
    """
    if mode == "gallery":
        return _gallery_sidebar(groups)

    def sub(items: list[tuple[str, str]]) -> str:
        if not items:
            return ""
        lis = "".join(
            f'<li><a href="#{html.escape(anchor, quote=True)}">{text_html}</a></li>'
            for anchor, text_html in items
        )
        return f'<ul class="toc-sub">{lis}</ul>'

    if active_page == "docs":
        parts = "".join(
            f'<div class="side-group"><a class="side-label" href="#{pid}">{label}</a>{sub(items)}</div>'
            for label, pid, items in groups
        )
    else:
        links = "".join(
            f'<li><a class="side-page" href="/docs/#{pid}"><span>{label}</span></a></li>'
            for label, pid, _items in groups
        )
        parts = f'<div class="side-group"><p class="side-label">Learn</p><ul class="side-list">{links}</ul></div>'

    if active_page == "std":
        std_entry = (
            '<li><a class="side-page" href="/docs/std/" aria-current="page"><span>Standard library</span>'
            f'<span class="tag">std</span></a>{sub(page_toc)}</li>'
        )
    else:
        std_entry = '<li><a class="side-page" href="/docs/std/"><span>Standard library</span><span class="tag">std</span></a></li>'

    spec_cur = ' aria-current="page"' if (active_page == "spec" and active_spec is None) else ""
    spec_entry = f'<li><a class="side-page" href="/docs/spec/"{spec_cur}><span>Spec reference</span><span class="tag">spec</span></a></li>'
    packages_entry = '<li><a class="side-page" href="https://pkg.hirsel.ai"><span>Packages</span><span class="tag">pkg</span></a></li>'
    gallery_entry = '<li><a class="side-page" href="/gallery/"><span>Gallery</span><span class="tag">built</span></a></li>'
    gallery_entry += '<li><a class="side-page" href="/releases/"><span>Releases</span><span class="tag">dl</span></a></li>'
    gallery_entry += '<li><a class="side-page" href="/blog/"><span>Blog</span><span class="tag">posts</span></a></li>'

    spec_group = ""
    if active_page == "spec" and spec_chapters:
        ch_items: list[str] = []
        for stem, title in spec_chapters:
            if stem == active_spec:
                ch_items.append(
                    f'<li><a class="side-page" href="/docs/spec/{html.escape(stem, quote=True)}/" aria-current="page">'
                    f"<span>{html.escape(title)}</span></a>{sub(page_toc)}</li>"
                )
            else:
                ch_items.append(
                    f'<li><a class="side-page" href="/docs/spec/{html.escape(stem, quote=True)}/">'
                    f"<span>{html.escape(title)}</span></a></li>"
                )
        spec_group = (
            f'<div class="side-group"><p class="side-label">Spec chapters</p>'
            f'<ul class="side-list">{"".join(ch_items)}</ul></div>'
        )

    return (
        f'<aside class="sidebar" id="sidebar" aria-label="Documentation navigation">'
        f'<div class="drawer-head"><span class="wm wmfont">hirsel docs</span>'
        f'<button class="drawer-close" id="drawerClose" type="button" aria-label="Close navigation">{CLOSE_ICON}</button></div>'
        f"{parts}"
        f'<div class="side-group"><p class="side-label">Reference</p><ul class="side-list">{std_entry}{spec_entry}{packages_entry}{gallery_entry}</ul></div>'
        f"{spec_group}"
        f'<div class="side-foot"><a href="/"><span>&larr; Home</span><span class="sub">hirsel.ai</span></a></div>'
        f"</aside>"
    )


def _gallery_sidebar(groups: list[tuple[str, str, list[tuple[str, str, str, bool]]]]) -> str:
    parts: list[str] = []
    for number, label, entries in groups:
        items = "".join(
            f'<li><a class="side-page" href="#{html.escape(slug, quote=True)}"><span>{html.escape(title)}</span>'
            f'<span class="side-tags">'
            + (f'<span class="tag">{html.escape(status)}</span>' if status in ("live", "local") else "")
            + ('<span class="wu" role="img" aria-label="has a write-up">&#9998;</span>' if has_post else "")
            + "</span></a></li>"
            for slug, title, status, has_post in entries
        )
        parts.append(
            f'<div class="side-group"><p class="side-label"><span class="side-no">{html.escape(number)}</span> {html.escape(label)}</p>'
            f'<ul class="side-list">{items}</ul></div>'
        )
    return (
        '<aside class="sidebar" id="sidebar" aria-label="Gallery navigation">'
        '<div class="drawer-head"><span class="wm wmfont">hirsel gallery</span>'
        f'<button class="drawer-close" id="drawerClose" type="button" aria-label="Close navigation">{CLOSE_ICON}</button></div>'
        + "".join(parts)
        + '<div class="side-foot side-more"><a href="/blog/"><span>Blog</span></a><a href="/docs/"><span>Docs</span></a>'
        '<a href="/docs/spec/"><span>Spec</span></a><a href="https://pkg.hirsel.ai"><span>Packages</span><span class="sub">pkg</span></a><a href="/releases/"><span>Releases</span></a></div>'
        '<div class="side-foot"><a href="/"><span>&larr; Home</span><span class="sub">hirsel.ai</span></a></div>'
        "</aside>"
    )


def eyebrow_html(text: str) -> str:
    """The line above a page title: "Spec · docs/spec/capabilities.md · v0.4.2-pre".

    The first part is the label, set in capitals by CSS; the rest is data and keeps its case."""
    label, sep, rest = text.partition(" · ")
    tail = f" &middot; {html.escape(rest).replace(' · ', ' &middot; ')}" if sep else ""
    return (
        f'<p class="eyebrow"><span class="pip" aria-hidden="true"></span>'
        f'<span class="lab">{html.escape(label)}</span>{tail}</p>'
    )


def render_page(
    *,
    slug: str,
    title: str,
    description: str,
    eyebrow: str,
    heading: str,
    lead: str,
    body_html: str,
    nav_key: str,
    sidebar_html: str,
    pager: tuple[tuple[str, str] | None, tuple[str, str] | None],
    ref: str,
    markdown_alternates: list[str],
    heading_id: str | None = None,
    shell: str = "docs",
    nav: str = "docs",
    og_type: str = "article",
    jsonld_type: str = "TechArticle",
    jsonld_extra: dict | None = None,
    breadcrumb: list[tuple[str, str]] | None = None,
    article_meta: list[tuple[str, str]] = (),
    head_links: list[str] = (),
    extra_css: str = "",
    main_class: str = "",
) -> str:
    """One page in the docs shell (sidebar + column) or the reading shell (one centred column).

    The reading shell renders body_html as the whole main column: the caller owns its head.
    breadcrumb lists (name, absolute URL) after the Hirsel root; the default is Docs › heading.
    """
    canonical = f"{ORIGIN}{slug}"
    if breadcrumb is None:
        breadcrumb = [("Docs", f"{ORIGIN}/docs/")]
        if slug != "/docs/":
            breadcrumb.append((heading, canonical))
    crumb_items = [{"@type": "ListItem", "position": 1, "name": "Hirsel", "item": f"{ORIGIN}/"}]
    crumb_items += [
        {"@type": "ListItem", "position": i, "name": name, "item": url}
        for i, (name, url) in enumerate(breadcrumb, start=2)
    ]
    jsonld = {
        "@context": "https://schema.org",
        "@graph": [
            {
                "@type": jsonld_type,
                "headline": title,
                "description": description,
                "url": canonical,
                "inLanguage": "en",
                "image": f"{ORIGIN}/og-image.png",
                "isPartOf": {"@id": f"{ORIGIN}/#website"},
                "about": {"@id": f"{ORIGIN}/#language"},
                **(jsonld_extra or {}),
            },
            {
                "@type": "BreadcrumbList",
                "itemListElement": crumb_items,
            },
        ],
    }

    alt_links = [
        f'  <link rel="alternate" type="text/markdown" href="{href}">'
        for href in ["/llms.txt", *markdown_alternates]
    ]

    top_nav_html = "".join(
        f'<a href="{href}"' + (' aria-current="page"' if key == nav_key else "") + f">{label}</a>"
        for key, href, label in (
            ("docs", "/docs/", "Learn"),
            ("cookbook", "/docs/#cookbook", "Cookbook"),
            ("std", "/docs/std/", "Std"),
            ("spec", "/docs/spec/", "Spec"),
            ("packages", "https://pkg.hirsel.ai", "Packages"),
            ("gallery", "/gallery/", "Gallery"),
            ("releases", "/releases/", "Releases"),
            ("blog", "/blog/", "Blog"),
        )
    ) if nav == "docs" else "".join(
        f'<a href="{href}"' + (' aria-current="page"' if key == nav_key else "") + f">{label}</a>"
        for key, href, label in SITE_NAV
    )

    prev_item, next_item = pager
    pager_cards = []
    if prev_item:
        pager_cards.append(
            f'<a class="nav-card prev" href="{prev_item[0]}">'
            f'<span class="dir">&larr; Previous</span>'
            f'<span class="title">{html.escape(prev_item[1])}</span></a>'
        )
    else:
        pager_cards.append("<div></div>")
    if next_item:
        pager_cards.append(
            f'<a class="nav-card next" href="{next_item[0]}">'
            f'<span class="dir">Next &rarr;</span>'
            f'<span class="title">{html.escape(next_item[1])}</span></a>'
        )
    pager_html = (
        f'<nav class="doc-pager" aria-label="Page navigation">{"".join(pager_cards)}</nav>'
        if prev_item or next_item
        else ""
    )

    ref_note = f"Aligned with {ref}" if ref != "main" else "Tracking main"
    footer_html = (
        f'<footer class="doc-footer">'
        f'<span>Hirsel &middot; {html.escape(ref_note)} &middot; Run <code>hirsel explain primer</code> from your binary for exact local authority.</span>'
        f'<span><a href="/docs/">Docs</a> &middot; <a href="https://pkg.hirsel.ai">Packages</a> &middot; <a href="/gallery/">Gallery</a> &middot; <a href="/blog/">Blog</a> &middot; <a href="/docs/spec/">Spec</a> &middot; <a href="/releases/">Releases</a> &middot; <a href="{GITHUB_REPO}">GitHub</a> &middot; <a href="{X_URL}" aria-label="Hirsel on X">X</a></span>'
        f'</footer>'
    )

    escaped_title = html.escape(title, quote=True)
    escaped_desc = html.escape(description, quote=True)

    return "\n".join(
        [
            "<!doctype html>",
            AGENT_COMMENT,
            '<html lang="en">',
            "<head>",
            '<meta charset="utf-8">',
            '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">',
            f"  <title>{html.escape(title)}</title>",
            f'  <meta name="description" content="{escaped_desc}">',
            f'  <meta name="theme-color" content="{THEME_COLOR["light"]}">',
            '  <meta name="color-scheme" content="light dark">',
            '  <link rel="icon" href="/favicon.ico" sizes="any">',
            '  <link rel="icon" href="/favicon.svg" type="image/svg+xml">',
            '  <link rel="apple-touch-icon" href="/apple-touch-icon.png">',
            f'  <link rel="canonical" href="{canonical}">',
            *alt_links,
            *(f"  {link}" for link in head_links),
            f'  <meta property="og:type" content="{og_type}">',
            '  <meta property="og:site_name" content="Hirsel">',
            f'  <meta property="og:title" content="{escaped_title}">',
            f'  <meta property="og:description" content="{escaped_desc}">',
            f'  <meta property="og:url" content="{canonical}">',
            f'  <meta property="og:image" content="{ORIGIN}/og-image.png">',
            '  <meta property="og:image:width" content="1200">',
            '  <meta property="og:image:height" content="630">',
            *(f'  <meta property="{prop}" content="{html.escape(value, quote=True)}">' for prop, value in article_meta),
            '  <meta name="twitter:card" content="summary_large_image">',
            '  <meta name="twitter:site" content="@hirselai">',
            f'  <meta name="twitter:title" content="{escaped_title}">',
            f'  <meta name="twitter:description" content="{escaped_desc}">',
            f'  <meta name="twitter:image" content="{ORIGIN}/og-image.png">',
            '  <script type="application/ld+json">',
            json.dumps(jsonld, indent=2, ensure_ascii=False),
            "  </script>",
            '  <link rel="preload" href="/fonts/archivo-black-latin.woff2" as="font" type="font/woff2" crossorigin>',
            '  <link rel="preload" href="/fonts/inter-latin.woff2" as="font" type="font/woff2" crossorigin>',
            '  <link rel="preload" href="/fonts/jetbrains-mono-latin.woff2" as="font" type="font/woff2" crossorigin>',
            f"<script>{THEME_BOOT_JS}</script>",
            "<style>",
            DOCS_CSS.strip(),
            extra_css.strip(),
            "</style>",
            "</head>",
            '<body class="reading">' if shell == "reading" else "<body>",
            '<header class="top">',
            *(
                []
                if shell == "reading"
                else [f'  <button class="menu-btn" id="menuBtn" type="button" aria-label="Open navigation" aria-controls="sidebar" aria-expanded="false">{MENU_ICON}</button>']
            ),
            f'  <a class="brand" href="/" aria-label="Hirsel home">{RAM_MARK_SVG}<span class="wm wmfont">hirsel</span></a>',
            f'  <nav class="nav" aria-label="{"Documentation" if nav == "docs" else "Site"}">{top_nav_html}</nav>',
            '  <div class="right">',
            f"    {SEARCH_TRIGGER_HTML}",
            f'    <button class="pill-copy" id="copyAgent" type="button" title="Copy Hirsel docs and install links for coding agents" aria-live="polite">{COPY_ICON}{OK_ICON}<span class="lbl"><span class="idle">Copy for agents</span><span class="done" aria-hidden="true">Copied</span></span></button>',
            f'    <a class="gh x" href="{X_URL}" aria-label="Hirsel on X" title="Hirsel on X">{X_ICON}</a>',
            f'    <a class="gh" href="{GITHUB_REPO}" aria-label="Source on GitHub" title="Source on GitHub">{GITHUB_ICON}</a>',
            f"    {THEME_TOGGLE_HTML}",
            "  </div>",
            "</header>",
            *(
[f'<main class="doc read {main_class}">', body_html, f'<div class="col read-end">{pager_html}{footer_html}</div>', "</main>"]
                if shell == "reading"
                else [
                    '<div class="backdrop" id="backdrop"></div>',
                    '<div class="shell">',
                    sidebar_html,
                    '<main class="doc">',
                    '  <div class="hero-doc">',
                    f"    {TOPO_ACCENT_SVG}",
                    f"    {eyebrow_html(eyebrow)}",
                    f'    <h1 id="{html.escape(heading_id, quote=True)}">{html.escape(heading)}</h1>' if heading_id else f"    <h1>{html.escape(heading)}</h1>",
                    f'    <p class="lead">{lead}</p>',
                    "  </div>",
                    body_html,
                    pager_html,
                    footer_html,
                    "</main>",
                    "</div>",
                ]
            ),
            "<script>",
            DOCS_JS.strip(),
            "</script>",
            "</body>",
            "</html>",
            "",
        ]
    )
