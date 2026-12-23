# syntax=docker/dockerfile:1.7

ARG HIRSEL_VERSION=0.5.2-pre
ARG HIRSEL_ARCHIVE_SHA256=3bdfd6aced7f121c259199efb7ca9ed4bca1fdc0d4c52568e412e76272d48103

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

FROM debian:bookworm-slim AS build
RUN apt-get update && apt-get install -y --no-install-recommends gcc libc6-dev \
    && rm -rf /var/lib/apt/lists/*
COPY --from=hirsel-toolchain / /opt/hirsel/
RUN test -x /opt/hirsel/hirsel
WORKDIR /build
COPY hirsel.hdata curriculum.json build.sh ./
COPY emit/ emit/
COPY lesson/ lesson/
COPY src/ src/
RUN mkdir /out && ./build.sh /opt/hirsel/hirsel /out/hirsel-play && chmod a-w /opt/hirsel/hirsel

FROM debian:bookworm-slim
COPY --from=build /opt/hirsel /opt/hirsel
COPY --from=build /out/hirsel-play /app/hirsel-play
# Accepted images are capped at 64 MiB with one staged image capped at 16 MiB.
RUN install -d -o nobody -g nogroup -m 0700 /tmp/hirsel-play
ENV HIRSEL_LAUNCH_COMPILER=/opt/hirsel/hirsel \
    TMPDIR=/tmp/hirsel-play \
    XDG_CACHE_HOME=/tmp/hirsel-play/cache \
    XDG_CONFIG_HOME=/tmp/hirsel-play/config \
    XDG_DATA_HOME=/tmp/hirsel-play/data \
    XDG_STATE_HOME=/tmp/hirsel-play/state
USER nobody
EXPOSE 8080
ENTRYPOINT ["/app/hirsel-play", \
    "--hirsel-compiler-set=host.compiler.workers=1", \
    "--hirsel-compiler-set=host.compiler.queue=0", \
    "--hirsel-compiler-set=host.compiler.evaluate_steps=20000", \
    "--hirsel-compiler-set=host.compiler.evaluate_bytes=65536", \
    "--hirsel-compiler-set=host.registry.check.memory_bytes=268435456", \
    "--hirsel-compiler-set=host.registry.check.cpu_seconds=3", \
    "--hirsel-compiler-set=host.registry.check.wall_ms=5000", \
    "--hirsel-compiler-set=host.registry.check.raw_bytes=65536", \
    "--hirsel-compiler-set=host.registry.check.total_bytes=1048576", \
    "--hirsel-compiler-set=host.registry.check.output_bytes=16777216", \
    "--hirsel-compiler-set=host.registry.check.diagnostics_bytes=8192", \
    "--hirsel-compiler-set=host.registry.check.image_bytes=67108864"]
