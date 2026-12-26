# syntax=docker/dockerfile:1.7
#
# hirsel.ai: typed hirsel.ai/html + hirsel.ai/datastar Rocket v1.0.5 site served by one native
# Hirsel executable. Gallery Wasm playgrounds are built from pinned upstream repos at image build
# time instead of committing prebuilt .wasm binaries.
#
# A plain `docker build .` builds and checks everything from source. The deploy workflow builds and
# checks the same outputs on the runner, then passes them as `--build-context site-outputs=DIR`
# (DIR/_site, DIR/hirsel-site, DIR/catalog and DIR/hirsel), so the image only packages what was already tested.

# The docs come from HIRSEL_DOCS_REF, at HIRSEL_DOCS_SHA when given.
ARG HIRSEL_DOCS_REF=main
ARG HIRSEL_DOCS_SHA=""
# The hirsel-site commit, shown on the footer's "Inspect this server" card.
ARG SITE_SHA=""

# ---- The Hirsel toolchain, from its GitHub release as releases/hirsel-toolchain pins it -----
FROM debian:bookworm-slim AS toolchain-download
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates curl \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /download
COPY tools/hirsel_toolchain.sh tools/
COPY releases/hirsel-toolchain releases/
RUN tools/hirsel_toolchain.sh extract /download/archive /opt/hirsel && rm -rf /download/archive

# Replaced wholesale by `--build-context hirsel-toolchain=DIR`.
FROM scratch AS hirsel-toolchain
COPY --from=toolchain-download /opt/hirsel/ /

# ---- The site data & gallery Wasm playgrounds, from HIRSEL_DOCS_REF & pinned repos ------
FROM debian:bookworm-slim AS site
ARG HIRSEL_DOCS_REF
ARG HIRSEL_DOCS_SHA
ARG SITE_SHA
RUN apt-get update && apt-get install -y --no-install-recommends \
        ca-certificates git curl libc6-dev \
    && rm -rf /var/lib/apt/lists/*
COPY --from=hirsel-toolchain / /opt/hirsel/
ENV PATH=/opt/hirsel:$PATH
RUN set -eu; \
    test -n "${HIRSEL_DOCS_REF}"; \
    git clone --quiet --depth 1 --branch "${HIRSEL_DOCS_REF}" https://github.com/hirsel-lang/hirsel /src/hirsel; \
    if [ -n "${HIRSEL_DOCS_SHA}" ]; then \
        git -C /src/hirsel fetch --quiet --depth 1 origin "${HIRSEL_DOCS_SHA}"; \
        git -C /src/hirsel checkout --quiet --detach "${HIRSEL_DOCS_SHA}"; \
    fi; \
    printf 'docs-ref=%s docs-sha=%s\n' "${HIRSEL_DOCS_REF}" "$(git -C /src/hirsel rev-parse HEAD)"
WORKDIR /work
COPY hirsel.hdata hirsel.lock ./
COPY tools/ tools/
COPY releases/ releases/
RUN release=$(sed -n "s/^HIRSEL_RELEASE=//p" releases/hirsel-toolchain) \
    && git -C /src/hirsel fetch --quiet --depth 1 origin "refs/tags/$release:refs/tags/$release"
COPY site/ site/
COPY src/ src/
COPY content/ content/
COPY editions/ editions/
COPY play/curriculum.json play/curriculum.json
COPY examples/hero/ examples/hero/
COPY examples/home-stage/ examples/home-stage/
COPY tests/release-catalog/ tests/release-catalog/
ENV HIRSEL_REPO=/src/hirsel HIRSEL=/opt/hirsel/hirsel SITE_SHA=${SITE_SHA}
RUN mkdir -p /installer /out \
    && tools/catalog-tool fetch-installer "$(cat releases/bootstrap-tag)" /installer/install.sh \
    && sh -n /installer/install.sh \
    && tools/test-tools \
    && tools/build-site --release-tag "${HIRSEL_DOCS_REF}" --installer /installer/install.sh --out /out/_site \
    && tools/catalog-tool build /out/catalog

# ---- The server: laws, then a release build ---------------------------------------------
FROM debian:bookworm-slim AS server
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates git curl libc6-dev \
    && rm -rf /var/lib/apt/lists/*
COPY --from=hirsel-toolchain / /opt/hirsel/
ENV PATH=/opt/hirsel:$PATH
WORKDIR /work
COPY hirsel.hdata hirsel.lock ./
COPY tools/hirsel_toolchain.sh tools/
COPY releases/hirsel-toolchain releases/
COPY src/ src/
COPY tests/ tests/
COPY tools/receipts/ tools/receipts/
COPY tools/test-site tools/
RUN tools/test-site \
    && mkdir -p /out \
    && hirsel build . --frozen --release \
        --approve sha256:ca95c7015d7f6a3a0ebec27b53d036a59e0477a5a5437776235bb475b864441d -o hirsel-site \
    && install -m 755 hirsel-site /out/hirsel-site
COPY examples/hero/ examples/hero/
COPY examples/home-stage/ examples/home-stage/
COPY tools/check_examples.sh tools/
RUN tools/check_examples.sh

# Replaced wholesale by `--build-context site-outputs=DIR`.
FROM scratch AS site-outputs
COPY --from=server /out/hirsel-site /hirsel-site
COPY --from=site /out/_site /_site
COPY --from=site /out/catalog /catalog
COPY --from=hirsel-toolchain /hirsel /hirsel

# ---- Runtime: the site and its local release catalog reader --------------------------------
FROM debian:bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY --from=site-outputs /hirsel-site ./hirsel-site
COPY --from=site-outputs /_site ./_site
COPY --from=site-outputs /catalog ./catalog
COPY --from=site-outputs /hirsel ./hirsel
COPY tools/catalog/start-site ./start-site
USER nobody
ENV PORT=8080
EXPOSE 8080
CMD ["/app/start-site", "/app/catalog", "/app/hirsel-site"]
