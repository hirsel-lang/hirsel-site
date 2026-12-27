# hirsel.ai

The website of the [Hirsel](https://github.com/hirsel-lang/hirsel) programming language, and
the Hirsel program that serves it. It runs on [Fly.io](https://fly.io).

The [install guide](https://hirsel.ai/docs/install/) has the command for each platform. The
bootstrap script at `/install.sh` is pinned to the release in `releases/bootstrap-tag`.

## Layout

| Path | What it is |
| --- | --- |
| `src/` | Typed server-side HTML & Datastar Rocket v1.0.5 rendering (`hirsel.ai/html@2` + `hirsel.ai/datastar@3`): `main.hirsel`, `site.hirsel`, `model.hirsel`, `layout.hirsel`, `pages.hirsel`, `blocks.hirsel`, `rocket.hirsel`, `icons.hirsel` |
| `site/` | Static assets only: stylesheets (`site.css`, `home.css`), the site search (`search.js`), the docs drawer, scroll-spy and std filter (`docs.js`), the interactive canvas (`home-hill.js`), fonts, and `_headers` |
| `content/` | The gallery and blog: one Markdown file per gallery entry (`content/gallery/`) and per post (`content/blog/`), their WebP images, the diagrams (`content/diagrams/`), and each gallery page (`content/gallery/<slug>/`: its stage fragment, JS/worker glue). Gallery `.hirsel` sources and Wasm32 SDKs are built from pinned upstream repos at build time |
| `tools/` | Hirsel programs that produce typed `_site/data/site-data.json`, `_site/search-index.json`, `llms.txt`, `llms-full.txt`, `sitemap.xml`, Atom feed, and compile pinned gallery Wasm SDKs |
| `tests/site_laws.hirsel` | The server's laws (`tools/test-site`) covering clean URLs, docs routes and the 404 page, `_headers`, typed HTML + Rocket components, self-hosted `datastar-rocket.js` SHA-256, and live `/_ds/*` SSE endpoints |
| `editions/` | Published docs editions, one directory per release tag, never edited |
| `tools/checks/` | The search index's laws, checked against the built site data and its sources |
| `hirsel.hdata` | The package, pinned `html@2` and `datastar@3` libraries, and the server's limit and grants |
| `Dockerfile`, `fly.toml`, `.github/workflows/deploy.yml` | The site image and its deployment |
| `play/`, `.github/workflows/tour.yml` | The Tour evaluator (`play.hirsel.ai`, Fly app `hirsel-play`) and its own build and deployment |
| `releases/hirsel-toolchain` | The Hirsel release that builds the server, the generators, the catalog, the demos and the Tour |

## Building the site

The site takes its docs from Hirsel `main`. `tools/hirsel_toolchain.sh extract DIR OUT` downloads
and verifies the packaged toolchain. For a local build, put that kit on PATH and point `--hirsel-repo`
at a clean checkout of Hirsel `main`. The build verifies and copies frozen editions from
`editions/`. Each edition manifest records the original compiler and site commits.

```sh
installer_dir=$(mktemp -d)
tools/catalog-tool fetch-installer "$(cat releases/bootstrap-tag)" "$installer_dir/install.sh"
tools/build-site --hirsel-repo ../hirsel --installer "$installer_dir/install.sh" \
    --release-tag main --out _site
tools/test-tools
tools/test-site
node tools/gallery_worker_check.mjs --site _site
```

Run the commands from the site root with Bash, Git and the pinned Hirsel kit on PATH.
Node runs the browser workers against the actual Wasm. The Tour HTTP test also uses
OpenBSD netcat to bind a test client's source address. The build stages the static
files, catalog, diagrams, gallery and docs beside the destination. It checks the
generated links, search index and CLI examples before replacing a previous build.

`docker build .` builds and checks everything from source; pass `--build-arg HIRSEL_DOCS_SHA=…`
to pin the docs commit. To reuse a toolchain you have already unpacked, pass
`--build-context hirsel-toolchain=DIR`.

`/install.sh` comes from the GitHub release named in `releases/bootstrap-tag`. The build checks
its bytes against that release's `SHA256SUMS`. The build fails if the installer's platform
arms differ from the hosts in `tools/bundle/rules.hirsel`.

The install selector on `/docs/install/` comes from `tools/catalog/`. It reads the signed
release catalog at `hirsel.ai` and checks each release's `SHA256SUMS` against its record. A
platform gets a command only when the signed record holds a build for it. The one exception is Apple
Silicon, which gets `v0.4.2-pre` while the current release has no macOS build. Homebrew also needs a tap
formula that names the same archive. The page lists the rest with the reason. The build stops when
a signed channel cannot be read or verified. To render other catalog states, pass `--catalog-fixture DIR` (a local
copy of the catalog tree) and `--now SECONDS` (the clock used for pointer validity).

The Ecosystem section shows the server’s direct dependencies from X-Ray. The build collects
the other shelves and search results from the public package index, checking that every page
reports the same registry heads. Run `tools/catalog-tool packages _site/ecosystem.json` to
refresh that snapshot locally. The browser only requests the snapshot from this site.

## Shared libraries

The gallery, profiler and served-page checks use [HTML fragment events](tools/lib/html_fragment/README.md). The gallery and docs share the [Hirsel highlighter](tools/lib/hirsel_highlight/README.md). The CLI example checks use the [shell word lexer](tools/lib/shlex/README.md). Each package documents its limits, upstream references and tests. The launchers stage the same modules into temporary consumer packages. Run `tools/test-tools` to test all three packages, bundle generation, docs exports and signed catalog fixtures.

The TOML front matter and SVG reader use the locked `hirsel.ai/toml@1` and `hirsel.ai/xml@1` packages.

## Deployment

`deploy.yml` skips pushes to `main` that only change the evaluator under `play/`. The site embeds
`play/curriculum.json`, so curriculum changes deploy both apps. The site also builds on pull
requests, scheduled docs updates and manual dispatch. It restores the compressed toolchain archive from the Actions cache, keyed by runner
platform and the exact pin, and checks it against the release's `SHA256SUMS` and the pinned digest on
every run. It resolves `main` to one docs commit, fetches only that commit and builds from it. The
job runs `tools/test-site`, catalog and pin checks, `tools/check-site`, the gallery workers, the boot smoke and
`tools/check_examples.sh` on the runner. It then checks that the native server uses the same glibc ABI as the pinned tasks runtime.
It packages the tested `_site/` and `hirsel-site`, the catalog reader and its Hirsel launcher into the image (`--build-context site-outputs=DIR`) and boots the image with a 512 MiB limit and no swap. The
deploy job pushes the image with `FLY_API_TOKEN` and runs the post-deploy checks.

`tour.yml` builds the Tour on pull requests that touch it and on manual dispatch. It deploys on pushes
to `main` that change `play/`. Because the toolchain pin is mirrored in `play/Dockerfile` and
`play/curriculum.json` (`tools/check-deploy-pins`), a pin bump always changes `play/`. Its build
evaluates chapter one inside the new image. The image starts as root: `play/limits` sets up the cgroup
the compiler workers need and then runs the Tour as `nobody`. Without that cgroup the Tour stays up but
evaluates nothing, and `/health` answers 503. Its deploy job uses its own `FLY_PLAY_API_TOKEN`, a
deploy token scoped to `hirsel-play` (`flyctl tokens create deploy -a hirsel-play`), and fails with
instructions when that token is missing. It then checks the live `/health` and `/eval`
(`tools/smoke-tour`).

## Typed HTML, Datastar Rocket & SSE

Every HTML page on the site is rendered directly in Hirsel using `hirsel.ai/html@2` and
`hirsel.ai/datastar@3` (with locally self-hosted vendored `datastar-rocket.js` v1.0.5 at
`/datastar/datastar-rocket.js` and `/datastar/register.js` — zero external CDN scripts).

- At startup, the server loads `_site/data/site-data.json` into typed Hirsel values (`src/model.hirsel`)
  and pre-renders the static HTML routes into in-memory `Arc[Bytes]` buffers. It decodes one
  documentation page at a time and keeps the questions for interactive grading.
- `/dev/` shows the signed `canary` build. Its age comes from the record's `published_at`, not the
  pointer. After 24 hours, or without a verified pointer, the page shows no
  install command. The command comes from `releases/developer-installer.json`, which names one
  reviewed installer per platform. The site build fails while a row there is unfilled.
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
  `editions/<tag>/manifest.json`. `tools/docs-exporter publish --site _site --tag TAG
  --hirsel-repo PATH` publishes one from a site built for that tag, once; the build refuses an
  edition whose bytes differ from its manifest, the deploy refuses one that differs from the live
  listing (`/docs/editions.json`), and the post-deploy check fetches every file at the Fly origin
  and through Cloudflare, logging the one beacon script Cloudflare may add to HTML. Site-authored
  guides (install, packages) stay live and are linked, not copied.
- `/profiler/` is the toolchain's `hirsel prof` timeline viewer, copied byte for byte from
  `core/hosts/prof_image/viewer.html` at the docs ref (`tools/docs-export/`). Older tags
  use `crates/hirsel-prof/src/viewer.html`. The viewer opens blank and reads only the timeline
  file the visitor picks. The file stays in the browser. The response
  carries the page's own policy (hashed inline script and style, `connect-src 'none'`) plus
  `frame-ancestors 'none'` in place of the site's, and `Cache-Control: …, no-transform` so the
  edge neither rewrites nor injects into it. The build, the boot smoke and the post-deploy smoke
  check the bytes and fields.
- Wasm playgrounds (`/gallery/payment-ledger/` and `/gallery/workflow-engine/`) wrap
  their interactive stages in `data-ignore-morph` so Rocket/Datastar morphing never disturbs live
  worker DOM state.

## Running the server

```sh
tools/test-site
hirsel build . --frozen --release -o hirsel-site
work=$(mktemp -d)
tools/catalog-tool build "$work/catalog"
HIRSEL=$(command -v hirsel) PORT=8080 tools/catalog/start-site "$work/catalog" ./hirsel-site
```

The compiler fetches the pinned MIME, HTML and Datastar sources from GitHub. The frozen build
checks the content roots in `hirsel.hdata` and `hirsel.lock`. X-Ray reads those same files. The catalog launcher passes `PORT` (default 8080), its loopback port and the
optional `BUCKET_NAME` and `AWS_ENDPOINT_URL_S3` settings as arguments. Run the server alone
with `./hirsel-site --port 8080` to omit the catalog.

The manifest grants the server the following capabilities.

- `Net=Listen 0.0.0.0/0`, `Net=Connect 127.0.0.1/32`
- read-only access to the `_site` directory
- `Clock`, `Tasks`, `Process` (for SIGTERM) and `Stderr`
