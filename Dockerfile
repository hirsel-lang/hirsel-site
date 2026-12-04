# syntax=docker/dockerfile:1.7
#
# hirsel.ai: typed hirsel.ai/html + hirsel.ai/datastar Rocket v1.0.5 site served by one native
# Hirsel executable. Gallery Wasm playgrounds are built from pinned upstream repos at image build
# time instead of committing prebuilt .wasm binaries.

# The GitHub toolchain and docs pin can advance independently of the hosted bootstrap.
ARG HIRSEL_VERSION=0.4.4-pre
ARG HIRSEL_REF=v${HIRSEL_VERSION}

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
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates curl \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /download
RUN set -eu; \
    base="https://github.com/hirsel-lang/hirsel/releases/download/v${HIRSEL_VERSION}"; \
    archive="hirsel-v${HIRSEL_VERSION}-x86_64-unknown-linux-gnu.tar.gz"; \
    curl --proto '=https' --tlsv1.2 --retry 3 -fsSLO "$base/SHA256SUMS"; \
    curl --proto '=https' --tlsv1.2 --retry 3 -fsSLO "$base/$archive"; \
    grep " $archive\$" SHA256SUMS | sha256sum -c -; \
    mkdir -p /opt/hirsel; \
    tar -xzf "$archive" -C /opt/hirsel; \
    test -x /opt/hirsel/hirsel

# Replaced wholesale by `--build-context hirsel-toolchain=DIR`.
FROM scratch AS hirsel-toolchain
COPY --from=toolchain-download /opt/hirsel/ /

# ---- The site data & gallery Wasm playgrounds, from HIRSEL_REF & pinned repos -----------
FROM debian:bookworm-slim AS site
ARG HIRSEL_REF
RUN apt-get update && apt-get install -y --no-install-recommends \
        ca-certificates git gcc libc6-dev python3 python3-cryptography python3-pip \
    && rm -rf /var/lib/apt/lists/* \
    && pip3 install --break-system-packages --no-cache-dir 'tree-sitter==0.25.2'
COPY --from=hirsel-toolchain / /opt/hirsel/
ENV PATH=/opt/hirsel:$PATH
RUN git clone --quiet --depth 1 --branch "${HIRSEL_REF}" https://github.com/hirsel-lang/hirsel /src/hirsel
WORKDIR /work
COPY tools/ tools/
COPY releases/ releases/
COPY site/ site/
COPY content/ content/
COPY editions/ editions/
COPY tests/test_site_search.py tests/test_site_cli.py tests/test_install_matrix.py tests/
COPY tests/release-catalog/ tests/release-catalog/
COPY --from=installer /installer/install.sh /installer/install.sh
ENV HIRSEL_REPO=/src/hirsel HIRSEL=/opt/hirsel/hirsel
RUN python3 tools/build_site.py --release-tag "${HIRSEL_REF}" --installer /installer/install.sh --out /out/_site \
    && SITE_DIR=/out/_site RELEASE_TAG="${HIRSEL_REF}" python3 -m unittest tests/test_site_search.py tests/test_site_cli.py tests/test_install_matrix.py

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
    && hirsel build --release -o /out/hirsel-site

# ---- Runtime: the executable and the site, nothing else --------------------------------
FROM debian:bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY --from=server /out/hirsel-site ./hirsel-site
COPY --from=site /out/_site ./_site
USER nobody
ENV PORT=8080
EXPOSE 8080
CMD ["/app/hirsel-site"]
