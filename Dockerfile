# syntax=docker/dockerfile:1.7
#
# hirsel.ai: typed hirsel.ai/html + hirsel.ai/datastar Rocket v1.0.5 site served by one native
# Hirsel executable. Gallery Wasm playgrounds are built from pinned upstream repos at image build
# time instead of committing prebuilt .wasm binaries.
#
# A plain `docker build .` builds and checks everything from source. The deploy workflow builds and
# checks the same outputs on the runner, then passes them as `--build-context site-outputs=DIR`
# (DIR/_site and DIR/hirsel-site), so the image only packages what was already tested.

# The docs come from HIRSEL_DOCS_REF, at HIRSEL_DOCS_SHA when given.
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
        ca-certificates git gcc libc6-dev python3 python3-cryptography python3-pip \
    && rm -rf /var/lib/apt/lists/* \
    && pip3 install --break-system-packages --no-cache-dir 'tree-sitter==0.25.2'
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
COPY examples/hero/ examples/hero/
COPY examples/home-stage/ examples/home-stage/
COPY tools/check_examples.sh tools/
RUN tools/check_examples.sh

# Replaced wholesale by `--build-context site-outputs=DIR`.
FROM scratch AS site-outputs
COPY --from=server /out/hirsel-site /hirsel-site
COPY --from=site /out/_site /_site

# ---- Runtime: the site and its local release catalog reader --------------------------------
FROM debian:bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates python3-cryptography \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY --from=site-outputs /hirsel-site ./hirsel-site
COPY --from=site-outputs /_site ./_site
COPY tools/site_catalog.py tools/install_matrix.py tools/release_channels.py tools/site_routes.py tools/site_paths.py ./tools/
USER nobody
ENV PORT=8080
EXPOSE 8080
CMD ["python3", "/app/tools/site_catalog.py", "/app/hirsel-site"]
