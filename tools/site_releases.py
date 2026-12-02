#!/usr/bin/env python3
"""Generate /releases/: the install command, the latest release and its archives, every tagged release, and the release trust.

The page is rendered at build time from releases/history.json (the tagged releases, newest
first), so it reads in full without script. In the browser it then reads the signed catalog
the signing host publishes under /releases/v2/ (channels.json, rolling/canary.json,
rolling/nightly.json, keys.json and the digest-addressed records they point to), so a new
canary, nightly or tagged release shows up without a site deployment. The page checks each
record's SHA-256 against the pointer that names it; it does not check signatures. The
installer and `hirsel upgrade` do (docs/spec/release-statements.md).

Usage: tools/site_releases.py --out-dir DIR [--release-tag TAG]
       tools/site_releases.py --check
"""
from __future__ import annotations

import argparse
import html
import json
import re
import sys
from datetime import datetime, timezone
from pathlib import Path

from site_docs_theme import COPY_ICON, GITHUB_REPO, OK_ICON, ORIGIN, READING_CSS, TOPO_ACCENT_SVG, render_page

ROOT = Path(__file__).resolve().parents[1]
HISTORY = ROOT / "releases" / "history.json"
SPEC = f"{GITHUB_REPO}/blob/main/docs/spec/release-statements.md"
CLI_SPEC = f"{GITHUB_REPO}/blob/main/docs/spec/cli.md#toolchain-version-and-upgrade"
# docs/spec/release-statements.md, "Release authority": the offline root's SHA-256 fingerprint.
ROOT_FINGERPRINT = "d729020554d216a9dfe97c453f186219a44b92a70a1f55c1d982d44a95154a0f"
# The newest release whose `hirsel upgrade` has --prerelease in place of --channel.
LAST_WITHOUT_CHANNEL_FLAG = "v0.4.2-pre"
HOST_NAMES = {
    "x86_64-unknown-linux-gnu": "Linux x86_64",
    "aarch64-unknown-linux-gnu": "Linux arm64",
    "aarch64-apple-darwin": "macOS arm64",
}
# (selector, what it selects, built by): docs/spec/release-statements.md, "Records" and "Pointers".
CHANNELS = (
    ("stable", "Tagged releases without a prerelease suffix.", "Release workflow"),
    ("pre", "Tagged prereleases, such as v0.4.2-pre.", "Release workflow"),
    ("nightly", "The newest build of main that has every published host.", "Nightly workflow"),
    ("canary", "The newest build of main the signing host has qualified.", "Signing host"),
)
TAG_RE = re.compile(r"^v(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)(?:-[0-9A-Za-z.-]+)?$")
SHA_RE = re.compile(r"^[0-9a-f]{40}$")


def esc(text: str) -> str:
    return html.escape(text, quote=True)


def load_history() -> list[dict]:
    rows = json.loads(HISTORY.read_text(encoding="utf-8"))
    errors = []
    seen = set()
    previous = None
    for row in rows:
        tag = row.get("tag", "")
        if set(row) != {"tag", "commit", "published", "hosts", "record"}:
            errors.append(f"{tag or row}: fields must be tag, commit, published, hosts, record")
            continue
        if not TAG_RE.match(tag) or tag in seen:
            errors.append(f"{tag}: not a canonical tag, or listed twice")
        seen.add(tag)
        if not SHA_RE.match(row["commit"]):
            errors.append(f"{tag}: commit must be a full lowercase Git commit ID")
        published = datetime.strptime(row["published"], "%Y-%m-%dT%H:%M:%SZ").replace(tzinfo=timezone.utc)
        if previous and published > previous:
            errors.append(f"{tag}: history must be newest first")
        previous = published
        if not row["hosts"] or any(h not in HOST_NAMES for h in row["hosts"]):
            errors.append(f"{tag}: hosts must be known host triples")
        row["at"] = published
    if not rows:
        errors.append("history is empty")
    if errors:
        sys.exit("site_releases: releases/history.json:\n  " + "\n  ".join(errors))
    return rows


INSTALL = "curl -fsSL https://hirsel.ai/install.sh | sh"
# docs/spec/release-statements.md, "Records": asset URLs are the class's fixed base, the tag, the basename.
TAGGED_BASE = f"{GITHUB_REPO}/releases/download/"
CLASS_LABELS = {"stable": "Stable", "pre": "Prerelease", "nightly": "Nightly build of main", "canary": "Canary build of main"}
CHEVRON = (
    '<svg class="chev" viewBox="0 0 12 12" aria-hidden="true" fill="none" stroke="currentColor" '
    'stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M4.5 2.5 8 6l-3.5 3.5"/></svg>'
)
DOWNLOAD_ICON = (
    '<svg class="dl-ic" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" '
    'stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M8 2.5v8M4.5 7 8 10.5 11.5 7M3 13.5h10"/></svg>'
)


def day(at: datetime) -> str:
    return (
        f'<time class="rel-ts" datetime="{at.strftime("%Y-%m-%dT%H:%M:%SZ")}" '
        f'title="{at.strftime("%Y-%m-%d %H:%M:%S")} UTC">'
        f'{at.strftime("%Y-%m-%d")} <span class="tm">{at.strftime("%H:%M")} UTC</span></time>'
    )


def hosts_text(hosts: list[str]) -> str:
    return " · ".join(HOST_NAMES.get(h, h) for h in hosts)


def commit_link(sha: str) -> str:
    return f'<a class="sha" data-f="commit" href="{GITHUB_REPO}/commit/{sha}">{sha[:7]}</a>'


def one_line(command: str, label: str, slot: str = "") -> str:
    """A single command with its copy button: no title bar, one line."""
    return (
        '<div class="code-block one">'
        f"<pre><code{slot}>{esc(command)}</code></pre>"
        f'<button class="code-copy" type="button" aria-label="Copy {esc(label)}">{COPY_ICON}{OK_ICON}<span class="txt">Copy</span></button>'
        "</div>"
    )


def upgrade_command(selector: str, tag: str) -> str:
    # Toolchains up to LAST_WITHOUT_CHANNEL_FLAG have --version but not --channel.
    return f"hirsel upgrade --version {tag}" if selector in ("stable", "pre") else f"hirsel upgrade --channel {selector}"


def archive_rows(tag: str, hosts: list[str]) -> str:
    rows = []
    for host in hosts:
        name = f"hirsel-{tag}-{host}.tar.gz"
        rows.append(
            f'<tr><th scope="row"><a class="plat" href="{TAGGED_BASE}{esc(tag)}/{esc(name)}" download>'
            f"{DOWNLOAD_ICON}{esc(HOST_NAMES.get(host, host))}</a></th>"
            f'<td class="fn">{esc(name)}</td><td class="sz"></td></tr>'
        )
    return "".join(rows)


def details(key: str, summary: str, body: str) -> str:
    return (
        f'<details class="more" id="{key}"><summary>{CHEVRON}<span>{summary}</span></summary>'
        f'<div class="more-body">{body}</div></details>'
    )


def channel_rows(known: dict) -> str:
    rows = []
    for selector, what, builder in CHANNELS:
        rec = known[selector]
        state = esc(rec["tag"]) if rec else ("No stable release yet" if selector == "stable" else "Nothing published yet")
        rows.append(
            f'<div class="chan" data-ch="{selector}"><dt><code>{selector}</code></dt>'
            f'<dd><span class="chan-what">{esc(what)} <span class="chan-by">{esc(builder)}</span></span>'
            f'<span class="chan-now" data-f="now"{"" if rec else " data-empty"}>{state}</span></dd></div>'
        )
    return "".join(rows)


RELEASES_CSS = """
.read .rel{padding-top:60px}
.rel .hero-doc{margin-bottom:0;padding-bottom:8px;border-bottom:0}
.rel .hero-doc h1{margin-bottom:10px}
.rel .hero-doc .lead{margin-bottom:22px}
.code-block.one{display:flex;align-items:center;gap:8px;margin:0;padding-right:8px;max-width:640px}
.code-block.one pre{flex:1;min-width:0;padding:13px 0;font-size:var(--fs-ui)}
.code-block.one .code-copy{flex:none}
.hero-doc .req{max-width:none!important;margin:12px 0 0;font-size:var(--fs-small);color:var(--mute)}
.hero-doc .req code{font-size:var(--fs-meta)}

.sec{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px 16px;margin:64px 0 0;padding-bottom:12px;border-bottom:1px solid var(--rule)}
main.doc .sec h2{margin:0;padding:0;border:0}
.sec.first{margin-top:48px}
.sec-aside{font:500 var(--fs-meta)/1.4 var(--mono);color:var(--mute)}

.chs{display:inline-flex;gap:2px;padding:3px;border:1px solid var(--rule);border-radius:999px;background:var(--paper)}
.chs button{padding:5px 12px;border-radius:999px;font:500 var(--fs-meta)/1.2 var(--mono);color:var(--mute);transition:color var(--t-state) var(--ease),background-color var(--t-state) var(--ease)}
.chs button:hover{color:var(--ink)}
.chs button[aria-pressed="true"]{background:var(--cream);color:var(--ink);box-shadow:0 1px 2px rgb(var(--shade-rgb) / .12),inset 0 0 0 1px var(--rule)}

.cur-tag{margin:22px 0 0!important;font:600 var(--fs-title)/1.1 var(--mono);letter-spacing:-.025em;color:var(--ink);overflow-wrap:anywhere}
.cur-meta{display:flex;flex-wrap:wrap;align-items:baseline;gap:4px 0;margin:10px 0 0!important;font-size:var(--fs-ui);color:var(--mute)}
.cur-meta>*+*::before{content:"·";display:inline-block;margin:0 9px;color:var(--faint)}
main.doc .cur-meta a{color:var(--mute);text-decoration-color:transparent}
main.doc .cur-meta a:hover{color:var(--red);text-decoration-color:var(--red)}
main.doc .cur-meta a.sha{font-family:var(--mono);font-size:var(--fs-small)}

main.doc table.arch{margin:20px 0 0;font-size:var(--fs-ui)}
.arch th,.arch td{padding:15px 0;border-top:1px solid var(--rule);background:none;text-align:left;vertical-align:baseline;white-space:nowrap;line-height:1.4}
.arch tr:first-child th,.arch tr:first-child td{border-top:1px solid var(--rule)}
.arch tr:last-child th,.arch tr:last-child td{border-bottom:1px solid var(--rule)}
.arch tbody tr:hover{background:none}
.arch th{width:1%;padding-right:28px;font-weight:600}
main.doc a.plat{color:var(--ink);text-decoration:none}
main.doc a.plat:hover{color:var(--red)}
.dl-ic{display:inline-block;width:15px;height:15px;margin-right:9px;vertical-align:-2px;color:var(--mute);transition:color var(--t-state) var(--ease),transform var(--t-state) var(--ease)}
a.plat:hover .dl-ic{color:var(--red);transform:translateY(1px)}
.arch .fn{font:400 var(--fs-meta)/1.4 var(--mono);color:var(--mute);overflow:hidden;text-overflow:ellipsis;max-width:0;width:100%}
.arch .sz{padding-left:20px;text-align:right;font:500 var(--fs-meta)/1.4 var(--mono);color:var(--mute);font-variant-numeric:tabular-nums}

.upg{display:flex;align-items:center;flex-wrap:wrap;gap:10px 16px;margin:20px 0 8px}
.upg>span{font-size:var(--fs-ui);color:var(--mute)}
.upg .code-block.one{flex:1 1 320px;max-width:none}
.upg .code-block.one pre{padding:9px 0;font-size:var(--fs-small)}

.more{border-bottom:1px solid var(--rule)}
.more summary{display:flex;align-items:center;gap:10px;padding:13px 0;list-style:none;cursor:pointer;font-size:var(--fs-ui);font-weight:500;color:var(--body);transition:color var(--t-state) var(--ease)}
.more summary::-webkit-details-marker{display:none}
.more summary:hover{color:var(--ink)}
.more summary:focus-visible{outline-offset:4px;border-radius:4px}
.chev{width:12px;height:12px;flex:none;color:var(--mute);transition:transform var(--t-state) var(--ease)}
.more[open] .chev{transform:rotate(90deg)}
.more-body{padding:2px 0 20px 22px;font-size:var(--fs-ui)}
.more-body>:last-child{margin-bottom:0!important}
.more-body p{font-size:var(--fs-ui)}
.more-body .code-block{margin:12px 0 0}

.sums{display:grid;gap:12px;margin:0 0 14px}
.sums div{display:grid;grid-template-columns:minmax(0,max-content) auto;justify-content:start;gap:2px 10px;align-items:center}
.sums dt{grid-column:1/-1;font-size:var(--fs-small);color:var(--mute)}
.sums dd{margin:0;font:400 var(--fs-meta)/1.5 var(--mono);color:var(--ink);overflow-wrap:anywhere}
.cp{display:inline-flex;align-items:center;justify-content:center;width:28px;height:28px;border-radius:6px;color:var(--mute);transition:color var(--t-state) var(--ease),background-color var(--t-state) var(--ease)}
.cp:hover,.cp:focus-visible{color:var(--ink);background:rgb(var(--ink-rgb) / .06)}
.cp svg{width:13px;height:13px}
.cp .ic-ok,.cp.ok .ic-copy{display:none}
.cp.ok .ic-ok{display:block}
.more-body .facts,.more-body .keys-meta{font-size:var(--fs-meta);max-width:none}
.facts{display:flex;flex-wrap:wrap;align-items:baseline;gap:4px 0;margin:0 0 4px!important;font:500 var(--fs-meta)/1.6 var(--mono);color:var(--mute)}
.facts>*+*::before{content:"·";display:inline-block;margin:0 8px;color:var(--faint)}

.chans{display:grid;gap:0;margin:0 0 14px}
.chan{display:grid;grid-template-columns:84px minmax(0,1fr) auto;gap:4px 16px;align-items:baseline;padding:10px 0;border-top:1px solid var(--rule)}
.chan:first-child{border-top:0;padding-top:0}
.chan dt code{font-size:var(--fs-meta)!important}
.chan dd{display:contents}
.chan-what{color:var(--body)}
.chan-by{display:block;color:var(--mute);font-size:var(--fs-small)}
.chan-now{font:500 var(--fs-meta)/1.6 var(--mono);color:var(--ink);white-space:nowrap;text-align:right}
.chan-now[data-empty]{color:var(--mute);font-weight:400}

.live{display:flex;align-items:center;gap:8px;max-width:none!important;margin:18px 0 0!important;font:500 var(--fs-meta)/1.4 var(--mono);color:var(--mute)}
.live-dot{width:6px;height:6px;border-radius:50%;background:var(--tick);flex:none;transition:background-color var(--t-state) var(--ease)}
.live[data-state="live"] .live-dot{background:var(--ok)}
.live[data-state="error"] .live-dot{background:var(--red)}

main.doc table.hist{margin:8px 0 0;font-size:var(--fs-ui)}
.hist thead th{padding:0 18px 8px 0;background:none;border:0;font:500 var(--fs-meta)/1.4 var(--mono);letter-spacing:.04em;text-transform:uppercase;color:var(--mute)}
.hist td{padding:11px 18px 11px 0;border-top:1px solid var(--rule);white-space:nowrap;color:var(--mute);vertical-align:baseline}
.hist tbody tr:first-child td{border-top:1px solid var(--rule)}
.hist tbody tr:hover{background:none}
.hist td:last-child,.hist th:last-child{padding-right:0}
main.doc .hist a.tagc{font:600 var(--fs-small)/1.4 var(--mono);color:var(--ink);text-decoration:none}
main.doc .hist a.tagc:hover{color:var(--red)}
.rel-ts{font-variant-numeric:tabular-nums;white-space:nowrap}
.rel-ts .tm{margin-left:3px;font:400 var(--fs-meta)/1.4 var(--mono);color:var(--faint);font-variant-numeric:tabular-nums}
main.doc .hist a.sha{font:400 var(--fs-meta)/1.4 var(--mono);color:var(--mute);text-decoration-color:transparent}
main.doc .hist a.sha:hover{color:var(--red);text-decoration-color:var(--red)}
main.doc .hist a.rec{margin-left:10px;font:500 var(--fs-micro)/1.4 var(--mono);color:var(--mute);text-decoration:none}
main.doc .hist a.rec:hover{color:var(--red)}
.hist .new{margin-left:10px;font:500 var(--fs-micro)/1.4 var(--mono);color:var(--red)}
.hist-wrap{overflow-x:auto}
.hist-foot{margin:14px 0 0!important;font-size:var(--fs-ui);color:var(--mute)}

.root{display:flex;align-items:center;gap:6px 14px;flex-wrap:wrap;margin:4px 0 18px;padding:12px 0;border-top:1px solid var(--rule);border-bottom:1px solid var(--rule)}
.root .k{font-size:var(--fs-small);color:var(--mute)}
.root code{flex:1;min-width:0;font:500 var(--fs-meta)/1.5 var(--mono);color:var(--ink);overflow-wrap:anywhere;background:none!important;border:0!important;padding:0!important;white-space:normal!important}
.verify-p{margin-top:16px!important}
.keys{margin:0 0 10px}
.keys td{padding:8px 16px 8px 0;border-top:1px solid var(--rule);background:none;vertical-align:baseline}
.keys tr:first-child td{border-top:0}
.keys tbody tr:hover{background:none}
.keys .fp{font:500 var(--fs-meta)/1.4 var(--mono);color:var(--ink);background:none!important;border:0!important;padding:0!important}
.keys .grants{display:flex;flex-wrap:wrap;gap:4px 14px;margin:0;padding:0;list-style:none;max-width:none;font:400 var(--fs-meta)/1.5 var(--mono);color:var(--body)}
.keys .grants li{margin:0}
.keys .grants b{font-weight:500;color:var(--mute)}
.keys-meta{margin:0!important;font:500 var(--fs-meta)/1.5 var(--mono);color:var(--mute)}
.links{display:flex;flex-wrap:wrap;gap:6px 22px;margin:22px 0 0!important;padding:0!important;list-style:none;font-size:var(--fs-ui)}
.links li{margin:0}

@media (max-width:640px){
  .read .rel{padding-top:36px}
  .rel .hero-doc{padding-bottom:28px}
  .code-block.one pre{font-size:var(--fs-meta)}
  .code-block.one pre,.code-block.one pre code{white-space:pre-wrap;overflow-wrap:anywhere}
  .code-block.one pre code{padding:0 12px}
  .code-block.one .code-copy .txt{display:none}
  .cur-tag{font-size:var(--fs-head)}
  .cur-meta{font-size:var(--fs-small)}
  .cur-meta>*+*::before{margin:0 7px}
  .facts{display:grid;gap:2px}
  .facts>*+*::before{content:none}
  .root{display:block}
  .root .k{display:block;margin-bottom:2px}
  .arch .fn{display:none}
  .arch th{width:auto}
  .more-body{padding-left:0}
  .chan{grid-template-columns:72px minmax(0,1fr)}
  .chan-now{grid-column:2;text-align:left}
  .hist .hc,.hist .h{display:none}
}
@media (prefers-reduced-motion:reduce){
  .chev,.dl-ic,.chs button{transition:none}
}
"""

# The browser half: read the signed catalog, then fill and re-render the server-rendered slots.
RELEASES_JS = r"""
(() => {
  const root = document.querySelector('.rel');
  if (!root || !window.fetch || !window.crypto || !crypto.subtle) return;
  const BASE = '/releases/v2/';
  const REPO = 'https://github.com/hirsel-lang/hirsel';
  const TAGGED = REPO + '/releases/download/';
  const ROLLING = 'https://dl.hirsel.ai/assets/';
  const HOSTS = HOST_NAMES_JSON;
  const LABELS = CLASS_LABELS_JSON;
  const ORDER = ['stable', 'pre', 'nightly', 'canary'];
  const COPY = COPY_SVG;
  const line = document.getElementById('liveLine');
  const say = (state, text) => { if (line) { line.dataset.state = state; line.querySelector('[data-f="live"]').textContent = text; } };

  const hex = buf => Array.from(new Uint8Array(buf), b => b.toString(16).padStart(2, '0')).join('');
  const bytes = b64 => Uint8Array.from(atob(b64), c => c.charCodeAt(0));
  const payload = env => JSON.parse(new TextDecoder().decode(bytes(env.payload)));
  const getJSON = async (path, missingOk) => {
    const r = await fetch(BASE + path, { cache: 'no-cache' });
    if (missingOk && r.status === 404) return null;
    if (!r.ok) throw new Error(path + ': HTTP ' + r.status);
    return r.json();
  };
  const records = new Map();
  const record = digest => {
    if (!/^[0-9a-f]{64}$/.test(digest)) return Promise.reject(new Error('bad record digest'));
    if (!records.has(digest)) records.set(digest, (async () => {
      const r = await fetch(BASE + 'records/' + digest + '.json');
      if (!r.ok) throw new Error('record ' + digest.slice(0, 12) + ': HTTP ' + r.status);
      const env = await r.json();
      const raw = bytes(env.payload);
      if (hex(await crypto.subtle.digest('SHA-256', raw)) !== digest) throw new Error('record digest mismatch');
      return { rec: JSON.parse(new TextDecoder().decode(raw)), keyId: env.key_id || '' };
    })());
    return records.get(digest);
  };

  const pad = n => String(n).padStart(2, '0');
  const ymd = d => d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate());
  const hm = d => pad(d.getUTCHours()) + ':' + pad(d.getUTCMinutes());
  const hms = d => hm(d) + ':' + pad(d.getUTCSeconds());
  const iso = d => d.toISOString().replace(/\.\d{3}Z$/, 'Z');
  const el = (tag, props, ...kids) => { const e = document.createElement(tag); Object.assign(e, props || {}); e.append(...kids); return e; };
  const localTitle = d => {
    const utc = ymd(d) + ' ' + hms(d) + ' UTC';
    try {
      const loc = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'medium' }).format(d);
      return loc ? utc + ' (' + loc + ' local)' : utc;
    } catch { return utc; }
  };
  const day = d => el('time', { className: 'rel-ts', dateTime: iso(d), title: localTitle(d) }, ymd(d) + ' ', el('span', { className: 'tm', textContent: hm(d) + ' UTC' }));
  root.querySelectorAll('time.rel-ts[datetime]').forEach(t => {
    const d = new Date(t.dateTime);
    if (!Number.isNaN(d.getTime())) t.title = localTitle(d);
  });
  const link = (href, text, cls) => el('a', { href, textContent: text, className: cls || '' });
  const mb = n => (n >= 1e9 ? (n / 1e9).toFixed(2) + ' GB' : Math.round(n / 1e6) + ' MB');
  const rank = h => { const i = Object.keys(HOSTS).indexOf(h.host); return i < 0 ? 99 : i; };
  const sorted = hosts => hosts.slice().sort((a, b) => rank(a) - rank(b));
  const assetURL = (rec, name) => (rec.class === 'stable' || rec.class === 'pre' ? TAGGED : ROLLING) + encodeURIComponent(rec.tag) + '/' + encodeURIComponent(name);
  const copyBtn = (text, label) => {
    const b = el('button', { type: 'button', className: 'cp', title: 'Copy' });
    b.setAttribute('aria-label', 'Copy ' + label); b.insertAdjacentHTML('beforeend', COPY);
    b.addEventListener('click', () => window.writeClip && writeClip(text, () => { b.classList.add('ok'); setTimeout(() => b.classList.remove('ok'), 1600); }));
    return b;
  };

  const live = {};

  function show(sel) {
    const it = live[sel];
    if (!it) return;
    const { ptr, rec, keyId } = it;
    const f = k => root.querySelector('[data-f="' + k + '"]');
    document.querySelectorAll('#chs button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.ch === sel)));
    f('tag').textContent = rec.tag; f('tag').dataset.ch = sel;
    const when = new Date(rec.published_at * 1000);
    const meta = [el('span', { textContent: LABELS[rec.class] || rec.class }), el('span', {}, day(when)), link(REPO + '/commit/' + rec.commit, rec.commit.slice(0, 7), 'sha')];
    if (rec.class === 'stable' || rec.class === 'pre') meta.push(link(REPO + '/releases/tag/' + encodeURIComponent(rec.tag), 'Release notes'));
    f('meta').replaceChildren(...meta);
    const hosts = sorted(rec.hosts);
    f('arch').replaceChildren(...hosts.map(h => {
      const a = el('a', { className: 'plat', href: assetURL(rec, h.name) }, HOSTS[h.host] || h.host);
      a.setAttribute('download', ''); a.insertAdjacentHTML('afterbegin', DL_SVG);
      const th = el('th', { scope: 'row', title: 'Targets: ' + h.targets.join(', ') }, a);
      return el('tr', {}, th, el('td', { className: 'fn', textContent: h.name }), el('td', { className: 'sz', textContent: mb(h.size) }));
    }));
    f('cmd').textContent = (sel === 'stable' || sel === 'pre') ? 'hirsel upgrade --version ' + rec.tag : 'hirsel upgrade --channel ' + sel;
    f('sums').replaceChildren(
      ...hosts.map(h => el('div', {}, el('dt', { textContent: h.name }), el('dd', { textContent: h.sha256 }), copyBtn(h.sha256, 'SHA-256 of ' + h.name))),
      el('div', {}, el('dt', { textContent: 'SHA256SUMS' }), el('dd', { textContent: rec.sums_sha256 }), copyBtn(rec.sums_sha256, 'SHA-256 of SHA256SUMS')),
    );
    f('facts').replaceChildren(
      link(BASE + 'tags/' + encodeURIComponent(rec.tag) + '.json', 'Signed record'),
      el('span', { textContent: 'signed by key ' + keyId.slice(0, 16) }),
      el('span', { textContent: sel + ' pointer #' + ptr.sequence + ' · expires ' + ymd(new Date(ptr.expires * 1000)) }),
    );
    f('sumsnote').hidden = true;
  }

  function tabs() {
    const sels = ORDER.filter(s => live[s]);
    const box = document.getElementById('chs');
    if (!box) return;
    box.replaceChildren(...sels.map(s => {
      const b = el('button', { type: 'button', textContent: s });
      b.dataset.ch = s; b.addEventListener('click', () => show(s));
      return b;
    }));
    box.hidden = sels.length < 2;
    const shown = root.querySelector('[data-f="tag"]').dataset.ch;
    show(live[shown] ? shown : sels[0]);
  }

  function addHistory(rec) {
    const body = document.getElementById('histBody');
    if (!body || body.querySelector('tr[data-tag="' + CSS.escape(rec.tag) + '"]')) return;
    const tr = el('tr', {},
      el('td', {}, link(REPO + '/releases/tag/' + encodeURIComponent(rec.tag), rec.tag, 'tagc'), el('span', { className: 'new', textContent: 'new' })),
      el('td', {}, day(new Date(rec.published_at * 1000))),
      el('td', { className: 'hc' }, link(REPO + '/commit/' + rec.commit, rec.commit.slice(0, 7), 'sha')),
      el('td', { className: 'h', textContent: sorted(rec.hosts).map(h => HOSTS[h.host] || h.host).join(' · ') }));
    tr.dataset.tag = rec.tag;
    body.prepend(tr);
  }

  async function keys() {
    const env = await getJSON('keys.json');
    const auth = payload(env);
    const byKey = new Map();
    for (const g of auth.keys) {
      if (!byKey.has(g.public_key)) byKey.set(g.public_key, []);
      byKey.get(g.public_key).push(g);
    }
    const body = document.getElementById('keysBody');
    if (!body) return;
    const rows = [];
    for (const [pub, grants] of byKey) {
      const id = hex(await crypto.subtle.digest('SHA-256', bytes(pub)));
      const fp = el('code', { className: 'fp', textContent: id.slice(0, 16), title: id + '\n' + pub });
      const ul = el('ul', { className: 'grants' }, ...grants.map(g => el('li', {}, el('b', { textContent: g.role + ' ' }), g.scope)));
      rows.push(el('tr', {}, el('td', {}, fp), el('td', {}, ul)));
    }
    body.replaceChildren(...rows);
    document.getElementById('keysWrap').hidden = false;
    document.getElementById('keysNote').hidden = true;
    root.querySelector('[data-f="keysmeta"]').textContent = 'Authorization #' + auth.sequence + ' · signed by root ' + env.key_id.slice(0, 16) + ' · ' + auth.keys.length + ' grants over ' + byKey.size + ' keys';
  }

  async function channels() {
    const [tagged, canary, nightly] = await Promise.all([
      getJSON('channels.json'), getJSON('rolling/canary.json', true), getJSON('rolling/nightly.json', true),
    ]);
    const pointers = { stable: tagged.stable, pre: tagged.pre, latest: tagged.latest, canary, nightly };
    await Promise.all(Object.entries(pointers).map(async ([sel, env]) => {
      const ptr = env ? payload(env) : null;
      if (ptr && ptr.selector !== sel) throw new Error(sel + ' pointer names ' + ptr.selector);
      if (sel === 'latest') { const l = root.querySelector('[data-f="latest"]'); if (l && ptr) l.textContent = ptr.tag; return; }
      const got = ptr ? await record(ptr.record_sha256) : null;
      if (got && got.rec.tag !== ptr.tag) throw new Error(sel + ' record tag differs from its pointer');
      const now = root.querySelector('.chan[data-ch="' + sel + '"] [data-f="now"]');
      if (got) {
        live[sel] = { ptr, rec: got.rec, keyId: got.keyId };
        if (now) { now.textContent = got.rec.tag; now.removeAttribute('data-empty'); }
        if (sel === 'stable' || sel === 'pre') addHistory(got.rec);
      } else if (now) {
        now.textContent = sel === 'stable' ? 'No stable release yet' : 'Nothing published yet';
        now.setAttribute('data-empty', '');
      }
    }));
    tabs();
  }

  say('loading', 'Reading the signed catalog…');
  Promise.all([channels(), keys()]).then(
    () => say('live', 'Live from the signed catalog at /releases/v2/ · read ' + hm(new Date()) + ' UTC'),
    err => say('error', 'Could not read the catalog (' + err.message + '). Showing the site build.'),
  );
})();
"""


def render(ref: str) -> str:
    history = load_history()
    newest_pre = next((r for r in history if "-" in r["tag"]), None)
    newest_stable = next((r for r in history if "-" not in r["tag"]), None)
    latest = history[0]
    known = {"stable": newest_stable, "pre": newest_pre, "nightly": None, "canary": None}
    shown_sel = "stable" if newest_stable else "pre"
    shown = known[shown_sel]
    tag = shown["tag"]

    hist_rows = "".join(
        f'<tr data-tag="{esc(r["tag"])}">'
        f'<td><a class="tagc" href="{GITHUB_REPO}/releases/tag/{esc(r["tag"])}">{esc(r["tag"])}</a>'
        + (f'<a class="rec" href="{ORIGIN}/releases/v2/tags/{esc(r["tag"])}.json" title="Signed release record">signed</a>' if r["record"] else "")
        + f'</td><td>{day(r["at"])}</td>'
        f'<td class="hc"><a class="sha" href="{GITHUB_REPO}/commit/{r["commit"]}">{r["commit"][:7]}</a></td>'
        f'<td class="h">{esc(hosts_text(r["hosts"]))}</td></tr>'
        for r in history
    )

    verify_by_hand = "\n".join([
        f"tag={latest['tag']}",
        "base=https://github.com/hirsel-lang/hirsel/releases/download/$tag",
        'curl -fsSLO "$base/SHA256SUMS"',
        "sha256sum SHA256SUMS        # equals sums_sha256 in the signed record",
        'curl -fsSLO "$base/hirsel-$tag-x86_64-unknown-linux-gnu.tar.gz"',
        "sha256sum -c --ignore-missing SHA256SUMS",
    ])

    sums_body = (
        '<dl class="sums" data-f="sums"></dl>'
        f'<p class="sumsnote" data-f="sumsnote">Each archive’s SHA-256 is in the release’s '
        f'<a href="{TAGGED_BASE}{esc(tag)}/SHA256SUMS">SHA256SUMS</a>.</p>'
        '<p class="facts" data-f="facts">'
        + (f'<a href="{ORIGIN}/releases/v2/tags/{esc(tag)}.json">Signed record</a>' if shown["record"] else "")
        + "</p>"
    )
    channels_body = (
        f'<dl class="chans">{channel_rows(known)}</dl>'
        "<p><code>stable</code> and <code>pre</code> follow Git tags; <code>nightly</code> and <code>canary</code> "
        "are rolling builds of main, served from <code>dl.hirsel.ai</code>. "
        f'<code>latest</code> is the newest tagged release, stable or pre: <code data-f="latest">{esc(latest["tag"])}</code>.</p>'
        f"<p>Toolchains after {esc(LAST_WITHOUT_CHANNEL_FLAG)} follow a channel with <code>hirsel upgrade --channel NAME</code>; "
        f'{esc(LAST_WITHOUT_CHANNEL_FLAG)} itself has <code>--prerelease</code>, which follows <code>latest</code> '
        f'(<a href="{CLI_SPEC}">CLI reference</a>).</p>'
    )
    verify_body = (
        "<p>Compare an archive with the release’s <code>SHA256SUMS</code>. "
        "The SHA-256 of that file is the <code>sums_sha256</code> field of the signed record.</p>"
        f'<div class="code-block"><div class="code-bar"><span class="code-meta"><span class="code-lang">shell</span></span>'
        f'<button class="code-copy" type="button" aria-label="Copy commands">{COPY_ICON}{OK_ICON}<span class="txt">Copy</span></button></div>'
        f"<pre><code>{esc(verify_by_hand)}</code></pre></div>"
    )
    keys_body = (
        "<p>The root signs <code>keys.json</code>, which grants each signing key a role and a scope.</p>"
        f'<p id="keysNote">Read the grants in <a href="{ORIGIN}/releases/v2/keys.json">keys.json</a>.</p>'
        '<div id="keysWrap" hidden><table class="keys"><tbody id="keysBody"></tbody></table>'
        '<p class="keys-meta" data-f="keysmeta"></p></div>'
    )

    body = (
        '<div class="col rel">'
        '<div class="hero-doc">'
        f"{TOPO_ACCENT_SVG}"
        "<h1>Releases</h1>"
        f'<p class="lead">Every Hirsel toolchain, signed. The installer fetches the newest release, currently <code>{esc(latest["tag"])}</code>, and checks it before it unpacks anything.</p>'
        + one_line(INSTALL, "install command")
        + '<p class="req">Runs on Linux x86_64 (glibc 2.28+) and macOS 26+ on Apple Silicon. '
        'Set <code>HIRSEL_VERSION</code> to pin a release.</p>'
        "</div>"

        '<section aria-labelledby="latest">'
        '<div class="sec first"><h2 id="latest">Latest release</h2>'
        '<div class="chs" id="chs" role="group" aria-label="Channel" hidden></div></div>'
        f'<p class="cur-tag" data-f="tag" data-ch="{shown_sel}">{esc(tag)}</p>'
        '<p class="cur-meta" data-f="meta">'
        f'<span>{CLASS_LABELS[shown_sel]}</span><span>{day(shown["at"])}</span>{commit_link(shown["commit"])}'
        f'<a href="{GITHUB_REPO}/releases/tag/{esc(tag)}">Release notes</a></p>'
        '<table class="arch" aria-label="Archives">'
        f'<tbody data-f="arch">{archive_rows(tag, shown["hosts"])}</tbody></table>'
        '<div class="upg"><span>Upgrade an installed toolchain</span>'
        + one_line(upgrade_command(shown_sel, tag), "upgrade command", ' data-f="cmd"')
        + "</div>"
        + details("checksums", "Checksums and signature", sums_body)
        + details("channels", "Channels", channels_body)
        + '<p class="live" id="liveLine" data-state="static" role="status" aria-live="polite">'
        '<span class="live-dot" aria-hidden="true"></span>'
        '<span data-f="live">Showing the releases known at the last site build</span></p>'
        "</section>"

        '<section aria-labelledby="history">'
        f'<div class="sec"><h2 id="history">All releases</h2></div>'
        '<div class="hist-wrap"><table class="hist">'
        '<thead><tr><th>Version</th><th>Released</th><th class="hc">Commit</th><th class="h">Platforms</th></tr></thead>'
        f'<tbody id="histBody">{hist_rows}</tbody></table></div>'
        f'<p class="hist-foot">Release notes, archives and checksums for every tag are on <a href="{GITHUB_REPO}/releases">GitHub</a>.</p>'
        "</section>"

        '<section aria-labelledby="verify">'
        '<div class="sec"><h2 id="verify">Verify</h2></div>'
        '<p class="verify-p">Every channel pointer and release record is signed with Ed25519 by a key that the offline release root authorizes. '
        "The installer and <code>hirsel upgrade</code> check that chain before they unpack anything.</p>"
        f'<div class="root"><span class="k">Release root SHA-256</span><code>{ROOT_FINGERPRINT}</code></div>'
        + details("keys", "Signing keys", keys_body)
        + details("by-hand", "Check an archive by hand", verify_body)
        + '<ul class="links">'
        f'<li><a href="{ORIGIN}/releases/v2/channels.json">channels.json</a></li>'
        f'<li><a href="{ORIGIN}/releases/v2/keys.json">keys.json</a></li>'
        f'<li><a href="{SPEC}">Signed release statements</a></li>'
        "</ul>"
        "</section>"
        "</div>"
        "<script>"
        + RELEASES_JS.replace("HOST_NAMES_JSON", json.dumps(HOST_NAMES))
        .replace("CLASS_LABELS_JSON", json.dumps(CLASS_LABELS))
        .replace("COPY_SVG", json.dumps(COPY_ICON + OK_ICON))
        .replace("DL_SVG", json.dumps(DOWNLOAD_ICON))
        + "</script>"
    )
    return render_page(
        slug="/releases/",
        title="Releases — Hirsel",
        description="Install the Hirsel toolchain, download the latest release for Linux and macOS, and verify it against the signed release catalog.",
        heading="",
        lead="",
        body_html=body,
        nav_key="releases",
        nav="site",
        sidebar_html="",
        pager=(None, None),
        ref=ref,
        markdown_alternates=[],
        shell="reading",
        og_type="website",
        jsonld_type="WebPage",
        breadcrumb=[("Releases", f"{ORIGIN}/releases/")],
        extra_css=READING_CSS + RELEASES_CSS,
    )


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    mode = ap.add_mutually_exclusive_group(required=True)
    mode.add_argument("--check", action="store_true", help="check releases/history.json")
    mode.add_argument("--out-dir", type=Path, metavar="DIR", help="write releases/index.html into DIR")
    ap.add_argument("--release-tag", metavar="TAG")
    args = ap.parse_args()
    if args.check:
        print(f"site_releases: ok ({len(load_history())} tagged release(s))")
        return
    out = args.out_dir / "releases" / "index.html"
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(render(args.release_tag or "main"), encoding="utf-8")


if __name__ == "__main__":
    main()
