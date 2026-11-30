#!/usr/bin/env python3
"""Generate /releases/: the toolchain channels, the release trust, and the tagged releases.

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


def when(at: datetime) -> str:
    return f'<time datetime="{at.strftime("%Y-%m-%dT%H:%M:%SZ")}">{at.strftime("%Y-%m-%d %H:%M")} UTC</time>'


def hosts_text(hosts: list[str]) -> str:
    return " · ".join(HOST_NAMES.get(h, h) for h in hosts)


def commit_link(sha: str) -> str:
    return f'<a class="sha" data-f="commit" href="{GITHUB_REPO}/commit/{sha}">{sha[:7]}</a>'


def command_block(label: str, command: str, slot: str = 'data-f="cmd"') -> str:
    return (
        '<div class="code-block cmd">'
        f'<div class="code-bar"><span class="code-meta"><span class="code-lang" data-f="cmdlabel">{esc(label)}</span></span>'
        f'<button class="code-copy" type="button" aria-label="Copy command">{COPY_ICON}{OK_ICON}<span class="txt">Copy</span></button></div>'
        f"<pre><code {slot}>{esc(command)}</code></pre></div>"
    )


def channel_card(selector: str, what: str, builder: str, release: dict | None) -> str:
    """One channel. At build time only `pre` is known (the newest tagged prerelease in the history)."""
    live = release is not None
    if selector == "stable":
        empty = "No stable release yet. Hirsel is in prerelease."
    else:
        empty = "No build published yet."
    if selector in ("canary", "nightly"):
        label, command = "Follow", f"hirsel upgrade --channel {selector}"
    elif live:
        label, command = "Install or upgrade", f"hirsel upgrade --version {release['tag']}"
    else:
        label, command = "Follow", f"hirsel upgrade --channel {selector}"

    def row(key: str, term: str, value: str, shown: bool) -> str:
        return f'<div data-row="{key}"{"" if shown else " hidden"}><dt>{term}</dt><dd>{value}</dd></div>'

    return (
        f'<article class="ch" id="ch-{selector}" data-ch="{selector}" data-state="{"live" if live else "empty"}" aria-labelledby="ch-{selector}-name">'
        f'<div class="ch-head"><h3 class="ch-name" id="ch-{selector}-name">{selector}</h3>'
        f'<span class="ch-state" data-f="state">{"Published" if live else "Empty"}</span></div>'
        f'<p class="ch-what">{esc(what)} <span class="ch-by">{esc(builder)}</span></p>'
        f'<p class="ch-tag" data-f="tag"{"" if live else " hidden"}>{esc(release["tag"]) if live else ""}</p>'
        f'<p class="ch-empty" data-f="empty"{" hidden" if live else ""}>{esc(empty)}</p>'
        '<dl class="ch-facts">'
        + row("commit", "Commit", commit_link(release["commit"]) if live else '<a class="sha" data-f="commit" href="#"></a>', live)
        + row("published", "Published", f'<span data-f="published">{when(release["at"]) if live else ""}</span>', live)
        + row("hosts", "Hosts", f'<span data-f="hosts">{esc(hosts_text(release["hosts"])) if live else ""}</span>', live)
        + row("pointer", "Pointer", '<span data-f="pointer"></span>', False)
        + "</dl>"
        + command_block(label, command)
        + "</article>"
    )


RELEASES_CSS = """
.read .rel{padding-top:56px}
.rel .hero-doc{margin-bottom:8px}
.rel .lead code{font-size:.84em}
.live-line{display:flex;align-items:center;gap:8px;margin:14px 0 0!important;font:500 12px/1.4 var(--mono);color:var(--mute)}
.live-dot{width:7px;height:7px;border-radius:50%;background:var(--tick);flex:none;transition:background-color var(--t-state) var(--ease)}
.live-line[data-state="live"] .live-dot{background:var(--ok);box-shadow:0 0 0 3px rgb(var(--ok-rgb) / .16)}
.live-line[data-state="error"] .live-dot{background:var(--red)}
.rel h2{margin-top:56px}
.rel .install{margin:0 0 6px}
.ch-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px;margin:20px 0 12px}
.ch{display:flex;flex-direction:column;min-width:0;padding:18px 18px 16px;border:1px solid var(--rule);border-radius:12px;background:var(--cream)}
.ch[data-state="live"]{background:var(--paper)}
.ch-head{display:flex;align-items:center;justify-content:space-between;gap:10px}
main.doc .ch-name{margin:0;font:600 13px/1 var(--mono);letter-spacing:.04em;color:var(--ink)}
.ch-name::before{content:"";display:inline-block;width:7px;height:7px;margin-right:8px;border-radius:50%;background:var(--tick);vertical-align:1px}
.ch[data-state="live"] .ch-name::before{background:var(--red)}
.ch-state{padding:3px 8px;border:1px solid var(--rule);border-radius:999px;font:500 11px/1.2 var(--mono);color:var(--mute);white-space:nowrap}
.ch[data-state="live"] .ch-state{border-color:rgb(var(--ok-rgb) / .35);color:var(--ok)}
main.doc .ch-what{margin:10px 0 0;font-size:14px;line-height:1.5;color:var(--mute)}
.ch-by{display:block;margin-top:2px;font:400 11.5px/1.4 var(--mono);color:var(--faint)}
main.doc .ch-tag{margin:16px 0 0;font:600 21px/1.2 var(--mono);letter-spacing:-.02em;color:var(--ink);overflow-wrap:anywhere}
main.doc .ch-empty{margin:16px 0 0;font-size:15px;line-height:1.5;color:var(--body)}
.ch-facts{display:grid;gap:6px;margin:14px 0 16px;font-size:13.5px}
.ch-facts>div{display:grid;grid-template-columns:76px minmax(0,1fr);gap:10px;align-items:baseline}
.ch-facts dt{font:500 11px/1.5 var(--mono);letter-spacing:.06em;text-transform:uppercase;color:var(--mute)}
.ch-facts dd{margin:0;color:var(--body);overflow-wrap:anywhere}
.ch-facts .rel-time{color:var(--mute)}
main.doc a.sha{font-family:var(--mono);font-size:13px}
.ch .cmd{margin:auto 0 0}
.code-block.cmd pre{padding:11px 0;font-size:13px}
.latest-note{margin:0 0 8px!important;font-size:14px;color:var(--mute)}
.keys-wrap{margin-top:18px}
.keys td:first-child{white-space:nowrap}
.keys .fp{font:500 12.5px/1.4 var(--mono);color:var(--ink)}
.keys .grants{display:flex;flex-wrap:wrap;gap:6px;margin:0;padding:0;list-style:none;max-width:none}
.keys .grants li{margin:0;padding:2px 8px;border:1px solid var(--rule);border-radius:999px;font:500 11.5px/1.4 var(--mono);color:var(--body);white-space:nowrap}
.keys .grants li b{font-weight:600;color:var(--mute)}
.keys-meta{margin:10px 0 0!important;font:500 12px/1.5 var(--mono);color:var(--mute)}
main.doc .fp-root{display:block;white-space:normal;margin:0 0 15px;max-width:var(--measure);padding:10px 14px;border:1px solid var(--rule);border-radius:8px;background:var(--paper);font:500 12.5px/1.5 var(--mono);color:var(--ink);overflow-wrap:anywhere}
.fp-root span{display:block;font:500 11px/1.4 var(--mono);letter-spacing:.06em;text-transform:uppercase;color:var(--mute)}
.rel .links-row{display:flex;flex-wrap:wrap;gap:8px 22px;margin:16px 0 22px;padding:0;max-width:none;list-style:none;font-size:14.5px;font-weight:600}
.rel .links-row li{margin:0}
.rel .links-row a{white-space:nowrap}
.hist td{white-space:nowrap}
.hist td.h{white-space:normal;color:var(--mute)}
.hist .tagc{font:600 13.5px/1.4 var(--mono);color:var(--ink)}
.hist .mark{margin-left:8px;padding:1px 6px;border-radius:999px;background:var(--red-soft);font:500 10.5px/1.4 var(--mono);color:var(--red)}
.hist-foot{margin-top:12px!important;font-size:14.5px}
@media (max-width:720px){
  .ch-grid{grid-template-columns:minmax(0,1fr)}
}
@media (max-width:640px){
  .read .rel{padding-top:36px}
  .ch{padding:16px 14px 14px}
  .ch-facts>div{grid-template-columns:70px minmax(0,1fr)}
  .hist .hc,.hist .h{display:none}
}
"""

# The browser half: read the catalog and fill the server-rendered slots in place.
RELEASES_JS = r"""
(() => {
  const root = document.querySelector('.rel');
  if (!root || !window.fetch || !window.crypto || !crypto.subtle) return;
  const BASE = '/releases/v2/';
  const REPO = 'https://github.com/hirsel-lang/hirsel';
  const HOSTS = HOST_NAMES_JSON;
  const NOFLAG = 'LAST_WITHOUT_CHANNEL_FLAG_VALUE';
  const line = document.getElementById('liveLine');
  const lineText = line && line.querySelector('[data-f="live"]');
  const say = (state, text) => { if (line) { line.dataset.state = state; lineText.textContent = text; } };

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
      return JSON.parse(new TextDecoder().decode(raw));
    })());
    return records.get(digest);
  };

  const pad = n => String(n).padStart(2, '0');
  const utc = d => d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate()) + ' ' + pad(d.getUTCHours()) + ':' + pad(d.getUTCMinutes()) + ' UTC';
  const iso = d => d.toISOString().replace(/\.\d{3}Z$/, 'Z');
  const ago = d => {
    const s = Math.round((Date.now() - d.getTime()) / 1000);
    if (s < 90) return 'just now';
    const m = Math.round(s / 60); if (m < 90) return m + ' min ago';
    const h = Math.round(m / 60); if (h < 36) return h + ' h ago';
    return Math.round(h / 24) + ' days ago';
  };
  const timeEl = (d, rel) => {
    const frag = document.createDocumentFragment();
    const t = document.createElement('time');
    t.dateTime = iso(d); t.textContent = utc(d); frag.append(t);
    if (rel) { const r = document.createElement('span'); r.className = 'rel-time'; r.textContent = ' · ' + ago(d); frag.append(r); }
    return frag;
  };
  const ORDER = Object.keys(HOSTS);
  const rank = h => { const i = ORDER.indexOf(h.host); return i < 0 ? ORDER.length : i; };
  const hostNames = hosts => hosts.slice().sort((a, b) => rank(a) - rank(b)).map(h => HOSTS[h.host] || h.host).join(' · ');

  function fill(selector, ptr, rec) {
    const card = document.getElementById('ch-' + selector);
    if (!card) return;
    const f = k => card.querySelector('[data-f="' + k + '"]');
    const show = (k, on) => { const r = card.querySelector('[data-row="' + k + '"]'); if (r) r.hidden = !on; };
    const live = !!(ptr && rec);
    card.dataset.state = live ? 'live' : 'empty';
    f('state').textContent = live ? 'Published' : 'Empty';
    f('tag').hidden = !live; f('empty').hidden = live;
    ['commit', 'published', 'hosts', 'pointer'].forEach(k => show(k, live));
    if (!live) return;
    f('tag').textContent = rec.tag;
    const c = f('commit'); c.href = REPO + '/commit/' + rec.commit; c.textContent = rec.commit.slice(0, 7);
    f('published').replaceChildren(timeEl(new Date(rec.published_at * 1000), true));
    const hs = f('hosts'); hs.textContent = hostNames(rec.hosts);
    hs.title = rec.hosts.map(h => h.host + ': ' + h.targets.join(', ')).join('\n');
    const p = f('pointer'); p.replaceChildren('#' + ptr.sequence + ' · expires ');
    p.append(timeEl(new Date(ptr.expires * 1000), false));
    if (selector === 'stable' || selector === 'pre') {
      f('cmdlabel').textContent = 'Install or upgrade';
      f('cmd').textContent = 'hirsel upgrade --version ' + rec.tag;
    }
  }

  function fillLatest(ptr) {
    const el = document.querySelector('[data-f="latest"]');
    if (el && ptr) el.textContent = ptr.tag;
  }

  function addHistory(rec) {
    const body = document.getElementById('histBody');
    if (!body || body.querySelector('tr[data-tag="' + CSS.escape(rec.tag) + '"]')) return;
    const tr = document.createElement('tr'); tr.dataset.tag = rec.tag;
    const td = (cls, ...kids) => { const c = document.createElement('td'); if (cls) c.className = cls; c.append(...kids); tr.append(c); return c; };
    const a = (href, text, cls) => { const e = document.createElement('a'); e.href = href; e.textContent = text; if (cls) e.className = cls; return e; };
    const tag = a(REPO + '/releases/tag/' + encodeURIComponent(rec.tag), rec.tag, 'tagc');
    const mark = document.createElement('span'); mark.className = 'mark'; mark.textContent = 'new';
    td('', tag, mark);
    td('', timeEl(new Date(rec.published_at * 1000), false));
    td('hc', a(REPO + '/commit/' + rec.commit, rec.commit.slice(0, 7), 'sha'));
    td('h', hostNames(rec.hosts));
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
      const tr = document.createElement('tr');
      const a = document.createElement('td');
      const fp = document.createElement('code'); fp.className = 'fp'; fp.textContent = id.slice(0, 16); fp.title = id + '\n' + pub;
      a.append(fp);
      const b = document.createElement('td');
      const ul = document.createElement('ul'); ul.className = 'grants';
      for (const g of grants) {
        const li = document.createElement('li');
        const role = document.createElement('b'); role.textContent = g.role + ' ';
        li.append(role, g.scope); ul.append(li);
      }
      b.append(ul); tr.append(a, b); rows.push(tr);
    }
    body.replaceChildren(...rows);
    document.getElementById('keysWrap').hidden = false;
    const meta = document.querySelector('[data-f="keysmeta"]');
    if (meta) meta.textContent = 'Authorization #' + auth.sequence + ' · signed by root ' + env.key_id.slice(0, 16) + ' · ' + auth.keys.length + ' grants over ' + byKey.size + ' keys';
  }

  async function channels() {
    const [tagged, canary, nightly] = await Promise.all([
      getJSON('channels.json'), getJSON('rolling/canary.json', true), getJSON('rolling/nightly.json', true),
    ]);
    const pointers = { stable: tagged.stable, pre: tagged.pre, latest: tagged.latest, canary, nightly };
    await Promise.all(Object.entries(pointers).map(async ([sel, env]) => {
      const ptr = env ? payload(env) : null;
      if (ptr && ptr.selector !== sel) throw new Error(sel + ' pointer names ' + ptr.selector);
      if (sel === 'latest') return fillLatest(ptr);
      const rec = ptr ? await record(ptr.record_sha256) : null;
      if (rec && rec.tag !== ptr.tag) throw new Error(sel + ' record tag differs from its pointer');
      fill(sel, ptr, rec);
      if (rec && (sel === 'stable' || sel === 'pre')) addHistory(rec);
    }));
  }

  say('loading', 'Reading the catalog…');
  Promise.all([channels(), keys()]).then(
    () => say('live', 'Live from /releases/v2/ · read ' + utc(new Date())),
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
    cards = "".join(channel_card(sel, what, by, known[sel]) for sel, what, by in CHANNELS)

    hist_rows = "".join(
        f'<tr data-tag="{esc(r["tag"])}">'
        f'<td><a class="tagc" href="{GITHUB_REPO}/releases/tag/{esc(r["tag"])}">{esc(r["tag"])}</a>'
        + (f'<a class="mark" href="{ORIGIN}/releases/v2/tags/{esc(r["tag"])}.json" title="Signed release record">signed</a>' if r["record"] else "")
        + f'</td><td>{when(r["at"])}</td>'
        f'<td class="hc"><a class="sha" href="{GITHUB_REPO}/commit/{r["commit"]}">{r["commit"][:7]}</a></td>'
        f'<td class="h">{esc(hosts_text(r["hosts"]))}</td></tr>'
        for r in history
    )

    install = "curl -fsSL https://hirsel.ai/install.sh | sh"
    pin = f"curl -fsSL https://hirsel.ai/install.sh | HIRSEL_VERSION={latest['tag']} sh"
    verify = "\n".join([
        f"tag={latest['tag']}",
        "base=https://github.com/hirsel-lang/hirsel/releases/download/$tag",
        'curl -fsSLO "$base/SHA256SUMS"',
        "sha256sum SHA256SUMS        # equals sums_sha256 in the signed record",
        'curl -fsSLO "$base/hirsel-$tag-x86_64-unknown-linux-gnu.tar.gz"',
        "sha256sum -c --ignore-missing SHA256SUMS",
    ])

    body = (
        '<div class="col rel">'
        '<div class="hero-doc">'
        f"{TOPO_ACCENT_SVG}"
        '<p class="eyebrow"><span class="pip" aria-hidden="true"></span>Releases</p>'
        "<h1>Releases</h1>"
        '<p class="lead">Every Hirsel toolchain build, by channel. The page reads the signed catalog at '
        "<code>/releases/v2/</code> when it opens, so a new build shows here as soon as it is published.</p>"
        '<p class="live-line" id="liveLine" data-state="static" role="status" aria-live="polite">'
        '<span class="live-dot" aria-hidden="true"></span>'
        '<span data-f="live">Showing the releases known at the last site build</span></p>'
        "</div>"
        '<h2 id="install">Install</h2>'
        "<p>The installer picks the highest tagged release on GitHub, prereleases included, "
        "and checks the archive against that release’s <code>SHA256SUMS</code>. "
        "It runs on Linux x86_64 with glibc 2.28 or later and on macOS 26 or later on Apple Silicon.</p>"
        + command_block("shell", install, 'class="install"')
        + "<p>To install one release, name it in <code>HIRSEL_VERSION</code>:</p>"
        + command_block("shell", pin, 'class="install"')
        + '<h2 id="channels">Channels</h2>'
        "<p>A channel is a signed pointer to one release record. <code>stable</code> and <code>pre</code> "
        "follow Git tags. <code>nightly</code> and <code>canary</code> are rolling builds of main: "
        "their archives are served from <code>dl.hirsel.ai</code>, not GitHub. "
        f'Toolchains after {esc(LAST_WITHOUT_CHANNEL_FLAG)} follow any channel with <code>hirsel upgrade --channel NAME</code>; '
        f'{esc(LAST_WITHOUT_CHANNEL_FLAG)} itself has <code>--prerelease</code>, which follows <code>latest</code> '
        f'(<a href="{CLI_SPEC}">CLI reference</a>).</p>'
        f'<div class="ch-grid">{cards}</div>'
        f'<p class="latest-note"><code>latest</code> points to the newest tagged release, stable or pre: '
        f'<code data-f="latest">{esc(latest["tag"])}</code>.</p>'
        '<h2 id="verify">Verify</h2>'
        "<p>Every channel pointer and release record is signed with Ed25519 by a key that the offline release root authorizes. "
        "The installer and <code>hirsel upgrade</code> check that chain before they unpack anything. The root key’s fingerprint is:</p>"
        f'<code class="fp-root"><span>Release root · SHA-256</span>{ROOT_FINGERPRINT}</code>'
        "<p>The root signs <code>keys.json</code>, which grants each signing key a role and a scope. "
        "The grants below are read from it when the page opens.</p>"
        '<div class="keys-wrap" id="keysWrap" hidden><div class="table-wrap"><table class="keys">'
        "<thead><tr><th>Key</th><th>Grants</th></tr></thead>"
        '<tbody id="keysBody"></tbody></table></div>'
        '<p class="keys-meta" data-f="keysmeta"></p></div>'
        '<ul class="links-row">'
        f'<li><a href="{ORIGIN}/releases/v2/channels.json">channels.json</a></li>'
        f'<li><a href="{ORIGIN}/releases/v2/keys.json">keys.json</a></li>'
        f'<li><a href="{ORIGIN}/releases/v2/tags/{esc(latest["tag"])}.json">{esc(latest["tag"])} record</a></li>'
        f'<li><a href="{SPEC}">Signed release statements</a></li>'
        "</ul>"
        "<p>To check an archive by hand, compare it with the release’s <code>SHA256SUMS</code>. "
        "The SHA-256 of that file is the <code>sums_sha256</code> field of the signed record.</p>"
        + command_block("shell", verify, "")
        + '<h2 id="history">Tagged releases</h2>'
        '<div class="table-wrap"><table class="hist">'
        '<thead><tr><th>Tag</th><th>Published</th><th class="hc">Commit</th><th class="h">Hosts</th></tr></thead>'
        f'<tbody id="histBody">{hist_rows}</tbody></table></div>'
        f'<p class="hist-foot">Release notes, archives and checksums for each tag are on <a href="{GITHUB_REPO}/releases">GitHub</a>.</p>'
        "</div>"
        f"<script>{RELEASES_JS.replace('HOST_NAMES_JSON', json.dumps(HOST_NAMES)).replace('LAST_WITHOUT_CHANNEL_FLAG_VALUE', LAST_WITHOUT_CHANNEL_FLAG)}</script>"
    )
    return render_page(
        slug="/releases/",
        title="Releases — Hirsel",
        description="Hirsel toolchain channels (stable, pre, nightly, canary), the signing keys that authorize them, and every tagged release.",
        eyebrow="",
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
