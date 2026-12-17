# hirsel.ai

The website of the [Hirsel](https://github.com/hirsel-lang/hirsel) programming language, and
the Hirsel program that serves it. It runs on [Fly.io](https://fly.io).

See the [install guide](https://hirsel.ai/docs/install/) for current Linux x86_64 and ARM64
prereleases. The legacy hosted bootstrap script is pinned to `v0.4.2-pre` on Linux x86_64 and
macOS 26+ on Apple Silicon (standalone workflow).

```sh
curl -fsSL https://hirsel.ai/install.sh | env HIRSEL_VERSION=v0.4.2-pre sh
```

## Layout

| Path | What it is |
| --- | --- |
| `src/` | Typed server-side HTML & Datastar Rocket v1.0.5 rendering (`hirsel.ai/html@2` + `hirsel.ai/datastar@3`): `main.hirsel`, `site.hirsel`, `model.hirsel`, `layout.hirsel`, `pages.hirsel`, `blocks.hirsel`, `rocket.hirsel`, `icons.hirsel` |
| `site/` | Static assets only: stylesheets (`site.css`, `home.css`), the site search (`search.js`), the docs drawer, scroll-spy and std filter (`docs.js`), the interactive canvas (`home-hill.js`), fonts, and `_headers` |
| `content/` | The gallery and blog: one Markdown file per gallery entry (`content/gallery/`) and per post (`content/blog/`), their WebP images, the diagrams (`content/diagrams/`), and each gallery page (`content/gallery/<slug>/`: its stage fragment, JS/worker glue). Gallery `.hirsel` sources and Wasm32 SDKs are built from pinned upstream repos at build time |
| `tools/` | Slim Python data extractors (`site_routes.py`, the one docs route manifest; `site_data.py`, `site_checks.py`, `build_site.py`, `release_channels.py`, `site_sync.py`) that produce typed `_site/data/site-data.json`, `_site/search-index.json`, `llms.txt`, `llms-full.txt`, `sitemap.xml`, Atom feed, and compile pinned gallery Wasm SDKs |
| `tests/site_laws.hirsel` | The server's laws (`hirsel test --locked`) covering clean URLs, docs routes and the 404 page, `_headers`, typed HTML + Rocket components, self-hosted `datastar-rocket.js` SHA-256, and live `/_ds/*` SSE endpoints |
| `editions/` | Published docs editions, one directory per release tag, never edited |
| `tests/test_site_search.py` | The search index's laws, checked against the built site data and its sources |
| `hirsel.hcfg` | The package, pinned `html@2` and `datastar@3` libraries, and the server's limit and grants |
| `Dockerfile`, `fly.toml`, `.github/workflows/deploy.yml` | The site image and its deployment |
| `play/`, `.github/workflows/tour.yml` | The Tour evaluator (`play.hirsel.ai`, Fly app `hirsel-play`) and its own build and deployment |
| `releases/hirsel-toolchain` | The one Hirsel toolchain pin (release and archive SHA-256) both images build with |

## Building the site

The release image uses the toolchain pinned in `releases/hirsel-toolchain` and takes its docs
from Hirsel `main`. `tools/hirsel_toolchain.sh extract DIR OUT` downloads and verifies that
toolchain. For a local build, install the pinned toolchain and point `--hirsel-repo`
at a clean checkout of Hirsel `main`. The build verifies and copies frozen editions from
`editions/`. Each edition manifest records the original compiler and site commits.

```sh
pip install tree-sitter==0.25.2 cryptography   # also install a C compiler
installer_dir=$(mktemp -d)
python3 tools/release_channels.py fetch-installer "$(cat releases/bootstrap-tag)" "$installer_dir/install.sh"
python3 tools/build_site.py --hirsel-repo ../hirsel --installer "$installer_dir/install.sh" \
    --release-tag main --out _site
SITE_DIR=_site HIRSEL_REPO=../hirsel RELEASE_TAG=main python3 -m unittest tests/test_site_search.py
```

`docker build .` builds and checks everything from source; pass `--build-arg HIRSEL_DOCS_SHA=…`
to pin the docs commit. To reuse a toolchain you have already unpacked, pass
`--build-context hirsel-toolchain=DIR`.

`/install.sh` comes from the GitHub release named in `releases/bootstrap-tag`. The build checks
its bytes against that release's `SHA256SUMS`. The build fails if the installer's platform
arms differ from the platforms the site's copy names (`SUPPORTED_TARGETS` in
`tools/build_site.py`); change that copy and the set together.

The install selector on `/docs/install/` comes from `tools/install_matrix.py`. It verifies the
signed release catalog at `hirsel.ai` and reads `releases/qualified.json` for the GitHub
pre-release archives and the Homebrew tap. Commands appear only for targets that verify; the rest
are listed with the reason. To render other catalog states, pass `--catalog-fixture DIR` (a local
copy of the catalog tree) and `--now SECONDS` (the clock used for pointer validity).

## Deployment

`deploy.yml` skips pushes to `main` that only change the evaluator under `play/`. The site embeds
`play/curriculum.json`, so curriculum changes deploy both apps. The site also builds on pull
requests, scheduled docs updates and manual dispatch. It restores the compressed toolchain archive from the Actions cache, keyed by runner
platform and the exact pin, and checks it against the release's `SHA256SUMS` and the pinned digest on
every run. It resolves `main` to one docs commit, fetches only that commit and builds from it. The
job runs the laws, the Python tests, `site_checks.py`, the gallery workers, the boot smoke and
`tools/check_examples.sh` on the runner. It then packages the tested `_site/` and static
`hirsel-site` into the image (`--build-context site-outputs=DIR`) and boots that image once. The
deploy job pushes the image with `FLY_API_TOKEN` and runs the post-deploy checks.

`tour.yml` builds the Tour on pull requests that touch it and on manual dispatch. It deploys on pushes
to `main` that change `play/`. Because the toolchain pin is mirrored in `play/Dockerfile` and
`play/curriculum.json` (`tests/test_deploy_pins.py`), a pin bump always changes `play/`. Its build
evaluates chapter one inside the new image. Its deploy job uses its own `FLY_PLAY_API_TOKEN`, a
deploy token scoped to `hirsel-play` (`flyctl tokens create deploy -a hirsel-play`), and fails with
instructions when that token is missing. It then checks the live `/health` and `/eval`
(`tools/smoke_tour.py`).

## Typed HTML, Datastar Rocket & SSE

Every HTML page on the site is rendered directly in Hirsel using `hirsel.ai/html@2` and
`hirsel.ai/datastar@3` (with locally self-hosted vendored `datastar-rocket.js` v1.0.5 at
`/datastar/datastar-rocket.js` and `/datastar/register.js` — zero external CDN scripts).

- At startup, the server loads `_site/data/site-data.json` into typed Hirsel values (`src/model.hirsel`)
  and pre-renders the static HTML routes into in-memory `Arc[Bytes]` buffers.
- The release page, its channel switcher and `/releases/v1/channels.json` read the current signed
  catalog through a loopback-only reader. It revalidates the pointer, root grants and referenced
  tag on each request. Catalog failures leave channels unavailable.
- Interactive components (`<hirsel-theme-toggle>`, `<hirsel-copy-button>`, `<hirsel-code-tabs>`,
  `<hirsel-reading-check>`, `<hirsel-sidenote>`) are declared once via typed
  `datastar.component` / `PropCodec` templates with scoped `$$` signals.
- Reading-check grading (`/_ds/check`), release channel switching (`/_ds/release`), and theme
  persistence (`/_ds/theme`) run as one-shot Datastar SSE patches served straight from the Hirsel
  server.
- Search runs in the browser: `site/search.js` fetches `/search-index.json` on first use and ranks
  it locally inside the server-rendered `<dialog>`. `site/docs.js` owns the docs drawer, the
  section scroll-spy and the std module filter. Every page renders complete without either script.
- Unknown paths get the styled 404 page with `Cache-Control: no-store`. Each docs page and blog
  post advertises its Markdown alternate with a `Link: <…>; rel="alternate"` header, and its
  URL is negotiated: a request whose `Accept` names `text/markdown` at least as highly as
  `text/html` gets the alternate's bytes there (`Content-Location` names the `.md` URL).
  Both representations carry `Vary: Accept` and the page's cache policy; the `.md` URLs
  themselves are not negotiated.
- Each release's docs are an immutable edition at `/docs/<tag>/`: HTML pages, Markdown, search
  data, `llms.txt` and `llms-full.txt`, relocated into the tag's space and frozen file by file in
  `editions/<tag>/manifest.json`. `python3 tools/docs_edition.py publish --site _site --tag TAG
  --hirsel-repo PATH` publishes one from a site built for that tag, once; the build refuses an
  edition whose bytes differ from its manifest, the deploy refuses one that differs from the live
  listing (`/docs/editions.json`), and the post-deploy check fetches every file at the Fly origin
  and through Cloudflare, logging the one beacon script Cloudflare may add to HTML. Site-authored
  guides (install, packages) stay live and are linked, not copied.
- `/profiler/` is the toolchain's `hirsel prof` timeline viewer, copied byte for byte from
  `crates/hirsel-prof/src/viewer.html` at the docs ref (`tools/site_profiler.py`). It opens blank
  and reads a timeline only from a file the visitor picks; nothing is sent anywhere. Its response
  carries the page's own policy (hashed inline script and style, `connect-src 'none'`) plus
  `frame-ancestors 'none'` in place of the site's, and `Cache-Control: …, no-transform` so the
  edge neither rewrites nor injects into it. The build, the boot smoke and the post-deploy smoke
  check the bytes and fields.
- Wasm playgrounds (`/gallery/payment-ledger/` and `/gallery/workflow-engine/`) wrap
  their interactive stages in `data-ignore-morph` so Rocket/Datastar morphing never disturbs live
  worker DOM state.

## Running the server

```sh
hirsel test --locked
hirsel build --release -o hirsel-site
PORT=8080 python3 tools/site_catalog.py ./hirsel-site
```

Its authority is declared in `hirsel.hcfg`:

- `Net=Listen 0.0.0.0/0`, `Net=Connect 127.0.0.1/32`
- the `_site` directory
- `Env` for `PORT` (default `8080`), `BUCKET_NAME`, `AWS_ENDPOINT_URL_S3`, and `RELEASE_CATALOG_PORT`
- `Clock`, `Tasks`, `Process` (for SIGTERM) and `Stderr`
