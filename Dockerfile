# syntax=docker/dockerfile:1.7
#
# hirsel.ai: typed hirsel.ai/html + hirsel.ai/datastar Rocket v1.0.5 site served by one native
# Hirsel executable. Gallery Wasm playgrounds are built from pinned upstream repos at image build
# time instead of committing prebuilt .wasm binaries.

# The GitHub toolchain pin can advance independently of both the hosted bootstrap and the docs ref.
ARG HIRSEL_VERSION=0.5.2-pre
ARG HIRSEL_ARCHIVE_SHA256=3bdfd6aced7f121c259199efb7ca9ed4bca1fdc0d4c52568e412e76272d48103
ARG HIRSEL_DOCS_REF=main
ARG HIRSEL_DOCS_SHA=""
# The hirsel-site commit, shown on the footer's "Inspect this server" card.
ARG SITE_SHA=""

# ---- The installer, independently pinned to its published release -----------------------
FROM python:3.12-slim-bookworm AS installer
WORKDIR /installer
COPY tools/release_channels.py .
COPY releases/bootstrap-tag .
RUN python3 release_channels.py fetch-installer "$(cat bootstrap-tag)" install.sh \
    && sh -n install.sh

# ---- The Hirsel toolchain, from its GitHub release -------------------------------------
FROM debian:bookworm-slim AS toolchain-download
ARG HIRSEL_VERSION
ARG HIRSEL_ARCHIVE_SHA256
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates curl \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /download
RUN set -eu; \
    base="https://github.com/hirsel-lang/hirsel/releases/download/v${HIRSEL_VERSION}"; \
    archive="hirsel-v${HIRSEL_VERSION}-x86_64-unknown-linux-gnu.tar.gz"; \
    curl --proto '=https' --tlsv1.2 --retry 3 -fsSLO "$base/SHA256SUMS"; \
    curl --proto '=https' --tlsv1.2 --retry 3 -fsSLO "$base/$archive"; \
    grep " $archive\$" SHA256SUMS | sha256sum -c -; \
    echo "${HIRSEL_ARCHIVE_SHA256}  ${archive}" | sha256sum -c -; \
    mkdir -p /opt/hirsel; \
    tar -xzf "$archive" -C /opt/hirsel; \
    test -x /opt/hirsel/hirsel

# Replaced wholesale by `--build-context hirsel-toolchain=DIR`.
FROM scratch AS hirsel-toolchain
COPY --from=toolchain-download /opt/hirsel/ /

# ---- The site data & gallery Wasm playgrounds, from HIRSEL_DOCS_REF & pinned repos ------
FROM debian:bookworm-slim AS site
ARG HIRSEL_DOCS_REF
ARG HIRSEL_DOCS_SHA
ARG SITE_SHA
RUN apt-get update && apt-get install -y --no-install-recommends \
        ca-certificates git gcc libc6-dev python3 python3-cryptography python3-pip \
    && rm -rf /var/lib/apt/lists/* \
    && pip3 install --break-system-packages --no-cache-dir 'tree-sitter==0.25.2'
COPY --from=hirsel-toolchain / /opt/hirsel/
ENV PATH=/opt/hirsel:$PATH
RUN test -n "${HIRSEL_DOCS_REF}" \
    && printf 'docs-ref=%s docs-sha=%s\n' "${HIRSEL_DOCS_REF}" "${HIRSEL_DOCS_SHA}" \
    && git clone --quiet --depth 1 --branch "${HIRSEL_DOCS_REF}" https://github.com/hirsel-lang/hirsel /src/hirsel
WORKDIR /work
COPY hirsel.hcfg hirsel.lock ./
COPY tools/ tools/
COPY releases/ releases/
COPY site/ site/
COPY src/ src/
COPY content/ content/
COPY editions/ editions/
COPY play/curriculum.json play/curriculum.json
COPY examples/hero/ examples/hero/
COPY examples/home-stage/ examples/home-stage/
COPY tests/test_site_search.py tests/test_site_cli.py tests/test_install_matrix.py tests/test_live_catalog.py tests/
COPY tests/release-catalog/ tests/release-catalog/
COPY --from=installer /installer/install.sh /installer/install.sh
ENV HIRSEL_REPO=/src/hirsel HIRSEL=/opt/hirsel/hirsel SITE_SHA=${SITE_SHA}
RUN python3 tools/build_site.py --release-tag "${HIRSEL_DOCS_REF}" --installer /installer/install.sh --out /out/_site \
    && SITE_DIR=/out/_site RELEASE_TAG="${HIRSEL_DOCS_REF}" python3 -m unittest tests/test_site_search.py tests/test_site_cli.py tests/test_install_matrix.py tests/test_live_catalog.py

# ---- The server: laws, then a release build ---------------------------------------------
FROM debian:bookworm-slim AS server
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates git libc6-dev \
    && rm -rf /var/lib/apt/lists/*
COPY --from=hirsel-toolchain / /opt/hirsel/
ENV PATH=/opt/hirsel:$PATH
WORKDIR /work
COPY hirsel.hcfg hirsel.lock ./
COPY src/ src/
COPY tests/ tests/
RUN hirsel test --locked --rerun -j 2 \
    && mkdir -p /out \
    && hirsel build --locked --release -o /out/hirsel-site
# The examples the homepage quotes: the hero packages its Verification Loop timings were
# measured on (check and test both, and re-run the Decimal audit against the saved output the page
# quotes, all but the registry's log-status line), and the stage's home-stage package, whose
# native laws replay the seed-42 cuts its Wasm build runs in the browser.
COPY examples/hero/ examples/hero/
COPY examples/home-stage/ examples/home-stage/
RUN set -eu; \
    for ex in cli place; do \
        (cd "examples/hero/$ex" && hirsel check --locked && hirsel test --locked --rerun -j 2); \
    done; \
    (cd examples/hero/audit && hirsel audit --locked > /tmp/audit.txt); \
    grep -v ': active;' examples/hero/audit-decimal.txt > /tmp/audit-saved.txt; \
    grep -v ': active;' /tmp/audit.txt | diff /tmp/audit-saved.txt -; \
    rm -f /tmp/audit.txt /tmp/audit-saved.txt; \
    (cd examples/home-stage && hirsel test --frozen --seed 42 --rerun -j 2 --store /tmp/home-stage-store); \
    rm -rf /tmp/home-stage-store

# ---- Runtime: the site and its local release catalog reader --------------------------------
FROM debian:bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates python3-cryptography \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY --from=server /out/hirsel-site ./hirsel-site
COPY --from=site /out/_site ./_site
COPY tools/site_catalog.py tools/install_matrix.py tools/release_channels.py tools/site_routes.py tools/site_paths.py ./tools/
USER nobody
ENV PORT=8080
EXPOSE 8080
CMD ["python3", "/app/tools/site_catalog.py", "/app/hirsel-site"]
