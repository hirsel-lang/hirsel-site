# hirsel.ai

The website of the [Hirsel](https://github.com/hirsel-lang/hirsel) programming language, and
the Hirsel program that serves it. It runs on [Fly.io](https://fly.io).

Hirsel installs on Linux x86_64 (glibc 2.28+) and on macOS 26+ on Apple Silicon:

```sh
curl -fsSL https://hirsel.ai/install.sh | sh
```

The toolchain is ad-hoc signed, not notarized; `curl | sh` installs it on macOS with no extra step.

## Layout

| Path | What it is |
| --- | --- |
| `site/` | Hand-written pages and assets: the landing page, fonts, `_headers` |
| `content/` | The gallery and blog: one Markdown file per gallery entry (`content/gallery/`) and per post (`content/blog/`), their WebP images, the diagrams (`content/diagrams/`), and each gallery page (`content/gallery/<slug>/`: its page, Hirsel sources and, for a playable one, its Wasm module). `tools/site_content.py --check` and `tools/site_gallery_pages.py --check` run their laws |
| `tools/` | Python generators that turn a Hirsel checkout's docs into `/docs/`, `/docs/std/`, `/docs/spec/`, `primer.md`, `cookbook.md`, `api-index.md`, `llms.txt`, `llms-full.txt`, `sitemap.xml` and `search-index.json`, and `content/` into `/gallery/` (with its own pages), `/blog/` and the Atom feed |
| `src/main.hirsel` | The server's entry: settings, listener, graceful stop |
| `src/site.hirsel` | Loading the built site, clean-URL resolution, `_headers` rules, the route table |
| `tests/site_laws.hirsel` | The server's laws (`hirsel test`) |
| `tests/test_site_search.py` | The search index's laws, checked against the built site and its sources |
| `hirsel.hcfg` | The package, with the server's limit and grants in `program` |
| `Dockerfile`, `fly.toml`, `.github/workflows/deploy.yml` | The image and its deployment |

## Building the site

The docs come from a checkout of `hirsel-lang/hirsel`, aligned to its newest `v*` tag by default:

```sh
pip install tree-sitter==0.25.2     # and a C compiler and Node.js (for esbuild)
mkdir -p /tmp/hirsel-installer && cd /tmp/hirsel-installer
gh release download v0.4.1-pre --repo hirsel-lang/hirsel -p install.sh -p SHA256SUMS
grep ' install\.sh$' SHA256SUMS | sha256sum -c --strict - && cd -
python3 tools/build_site.py --hirsel-repo ../hirsel --installer /tmp/hirsel-installer/install.sh \
    --release-tag v0.4.1-pre --release-tool /path/to/hirsel-release --out _site
HIRSEL_REPO=../hirsel python3 tools/site_check_links.py --site-dir _site --release-tag v0.4.1-pre
```

`/install.sh` has one source: the `install.sh` asset of the Hirsel release, checked against that
release's `SHA256SUMS`. This repo keeps no copy of it. The build fails if the installer's platform
arms differ from the platforms the site's copy names (`SUPPORTED_TARGETS` in
`tools/build_site.py`); change that copy and the set together.

`--release-tag TAG` picks another tag, and `--release-tag main` uses the checkout's working
tree. `HIRSEL_REPO` can stand in for `--hirsel-repo`. A source check runs in the image build
too: `tools/site_highlight.py --check` (the landing page's highlighted Hirsel proof against the grammar).
Run it without `--check` to regenerate.

## Test your reading

Every knowledge check on the site lives in `tools/site_checks.py`: the homepage's one question per
stop (the "Quiz" reading), the questions at the end of each `/docs/` Part, and those on
`/docs/std/`, `/docs/spec/` and each spec chapter. It also holds the shared option-and-stamp
styles and script. The docs generators import it. The homepage is hand-written, so the tool
writes four marked regions into `site/index.html`: the shared styles, the shared script,
`const CHECKS`, and the noscript list. Run `tools/site_checks.py` after editing a question.
`tools/build_site.py` runs `tools/site_checks.py --check` first. The build fails if a region is
stale, or if a question breaks a law: 3 or 4 options, at most 25 words in a question, 12 in an
option and 30 in a reason, and no more than half of a trail's or page's answers in one position.
Answers are kept in the browser only, under `localStorage["hirsel.checks"]`.

## Light and dark

Every colour on the site is a token, and `tools/site_theme.py` holds them all: each one with its
light (archival paper) and dark (warm sumi) value, the sun/moon switch in the header, and the
boot script. The docs shell (`tools/site_docs_theme.py`) imports it. The homepage is hand-written,
so the tool writes four marked regions into `site/index.html`: the boot script, the palette, the
switch button and its script. Run `tools/site_theme.py` after changing a colour.
`tools/build_site.py` runs `tools/site_theme.py --check`.

The boot script runs in `<head>` before any style, so no page paints in the wrong theme. It reads
the `hirsel_theme` cookie first (`dark` or `light`, set on `.hirsel.ai` so pkg.hirsel.ai shares
it), then `localStorage["hirsel-theme"]`, then the system preference, and sets
`<html data-theme>`. The switch writes both and fires a `hirsel:theme` event; the homepage hill
and the payment ledger repaint their canvases on it. Without script the site stays light and the
switch is hidden.

## Search

`tools/site_search.py` holds the site search: the index builder, the header trigger and the
`⌘K` / `Ctrl+K` / `/` palette (its styles and script). The docs shell imports the palette. The
homepage is hand-written, so the tool writes three marked regions into `site/index.html`: the
styles, the trigger button and the script. Run `tools/site_search.py` after changing the palette.
`tools/build_site.py` runs `tools/site_search.py --check`, then, once every page is generated,
`tools/site_search.py --out-dir`. That step reads the built pages and writes
`/search-index.json`: every page, its headings, every spec rule ID (heading or bold paragraph),
every std module with each operation and its signature (from `core/std` at the release tag), and
the blog and gallery. It then stamps the index's digest into every page as
`/search-index.json?v=DIGEST`, which gives each build a distinct cache key. The index can be
cached for 60 seconds and has an ETag for revalidation. A page loads the index on the first
open of the palette, or when the pointer or focus reaches the
trigger. `tests/test_site_search.py` checks the built index against its sources (spec rule IDs,
`API-INDEX.md`, front matter, the ids each page really has); the image build runs it.

## The server

The server uses only Hirsel's standard library: `std.http` and `std.router` for HTTP/1.1, and
`std.dir` and `std.file` for the site. At startup it walks the granted `_site/` directory once and
keeps every regular file in memory. It never follows a link, so nothing outside `_site/` can be
served. It also reads `_site/_headers`, which it uses but never serves.

- `/healthz` answers `200 ok` with `Cache-Control: no-store`.
- A directory is served at its trailing-slash URL (`/docs/` is `docs/index.html`).
- `/docs` and `/docs/index.html` answer `307` to `/docs/`, and keep the query string.
- A file has no trailing-slash form. Anything else is a `404` with a short text body.
- A path segment that decodes to `.`, `..`, or anything containing NUL, `/` or `\` is a `400`.
- Methods other than `GET` and `HEAD` get `405`. A `HEAD` answers with `GET`'s head and no body.
- Every response carries the fields of each `_headers` rule whose pattern matches its URL path.
- `Content-Type` comes from the file extension unless a rule sets one.
- `Cache-Control` defaults to `public, max-age=0, must-revalidate`.

Its authority is declared in `hirsel.hcfg`:

- `Net=Listen 0.0.0.0/0`
- the `_site` directory
- `Env` for `PORT` (default `8080`), `BUCKET_NAME` and `AWS_ENDPOINT_URL_S3`
- `Clock`, `Tasks`, `Process` (for SIGTERM) and `Stderr`

When Fly attaches a Tigris bucket, `BUCKET_NAME` and `AWS_ENDPOINT_URL_S3` are set and the
server logs them at startup. The static pages never touch the bucket.

```sh
hirsel test                                  # the laws
hirsel build --release -o hirsel-site
PORT=8080 ./hirsel-site                      # serves ./_site
```

## Deploying

A push to `main` runs `.github/workflows/deploy.yml`, which calls `flyctl deploy --remote-only`
with the `FLY_API_TOKEN` secret. The image build:

1. downloads the release's `install.sh` and `SHA256SUMS` from the Hirsel release `HIRSEL_VERSION`
   (default `0.4.1-pre`) and fails unless `sha256sum -c` passes on `install.sh`;
2. clones `hirsel-lang/hirsel` at `HIRSEL_REF` (default `v0.4.1-pre`);
3. checks the source pages, builds `_site` with that installer as `/install.sh`, and checks its links;
4. downloads the Linux x86_64 toolchain from the same release and verifies it against `SHA256SUMS`;
5. runs the laws and builds the server;
6. ships only the executable and `_site/` on `debian:bookworm-slim`.

To build the image with a local toolchain instead of the release download:

```sh
docker build --build-context hirsel-toolchain=$HOME/.hirsel/current -t hirsel-site .
docker run --rm -p 8080:8080 hirsel-site
```

First deploy:

```sh
fly apps create hirsel-site
fly deploy
fly certs add hirsel.ai
fly certs add www.hirsel.ai
```

Then point the DNS records at the app.

## Promote a toolchain release

Follow the [promotion runbook](https://github.com/hirsel-lang/hirsel/blob/main/docs/spec/release-statements.md#promote-v043-pre-and-later-releases).
The signing host supplies a verified envelope, and the first site deployment publishes the
exact tag and payload digest URLs. The host then signs the pointer snapshot and publishes it
in a second deployment. The v1 projection uses the same promoted records. This repo holds
the public authorization and signed bytes, while the signing key stays on the signing host.

Use `tools/release_channels.py --tool /path/to/hirsel-release` for staging, promotion and HTTPS
verification. Pointer signatures expire 30 days after issue. Use `promote --renew` with the
signer path before they expire. Use `--commit-pointers` only with a grant that covers those
selectors. The site keeps each catalog deployment at one sequence. After it is public, repair
any deployment discrepancy with a forward update.

`releases/bootstrap-tag` pins the published installer independently of the channels and the
release used to build the site.
