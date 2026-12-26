# syntax=docker/dockerfile:1.7

ARG HIRSEL_RELEASE=bootstrap-e53f1099
ARG HIRSEL_ARCHIVE_SHA256=923385bab5cdf76405d241393de6a2aa6586e42a5abf4c587daec54620f95083
ARG HIRSEL_EXECUTABLE_SHA256=a946fd5fc1814beb5b09b2d3f2c29da39931b58da3c69741b3a9a86791cfdf04

FROM debian:bookworm-slim AS toolchain-download
ARG HIRSEL_RELEASE
ARG HIRSEL_ARCHIVE_SHA256
ARG HIRSEL_EXECUTABLE_SHA256
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates curl \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /download
RUN set -eu; \
    base="https://github.com/hirsel-lang/hirsel/releases/download/${HIRSEL_RELEASE}"; \
    case "${HIRSEL_RELEASE}" in \
        bootstrap-*) archive="hirsel-seed-x86_64-unknown-linux-gnu.tar.gz" ;; \
        *) archive="hirsel-${HIRSEL_RELEASE}-x86_64-unknown-linux-gnu.tar.gz" ;; \
    esac; \
    curl --proto '=https' --tlsv1.2 --retry 3 -fsSLO "$base/SHA256SUMS"; \
    curl --proto '=https' --tlsv1.2 --retry 3 -fsSLO "$base/$archive"; \
    grep " $archive\$" SHA256SUMS | sha256sum -c -; \
    echo "${HIRSEL_ARCHIVE_SHA256}  ${archive}" | sha256sum -c -; \
    mkdir -p /opt/hirsel; \
    tar -xzf "$archive" -C /opt/hirsel; \
    if [ -n "${HIRSEL_EXECUTABLE_SHA256}" ]; then \
        echo "${HIRSEL_EXECUTABLE_SHA256}  /opt/hirsel/hirsel" | sha256sum -c -; \
    fi; \
    chmod -R a+rX,go-w /opt/hirsel; \
    chmod 555 /opt/hirsel/hirsel; \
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
RUN mkdir /out && ./build.sh /opt/hirsel/hirsel /out/hirsel-play && chmod -R a+rX,go-w /opt/hirsel && chmod 555 /opt/hirsel/hirsel

FROM debian:bookworm-slim
COPY --from=build /opt/hirsel /opt/hirsel
COPY --from=build /out/hirsel-play /app/hirsel-play
COPY compiler.hdata limits /app/
# Accepted images are capped at 64 MiB with one staged image capped at 16 MiB.
RUN install -d -o nobody -g nogroup -m 0700 /tmp/hirsel-play
ENV TMPDIR=/tmp/hirsel-play \
    XDG_CACHE_HOME=/tmp/hirsel-play/cache \
    XDG_CONFIG_HOME=/tmp/hirsel-play/config \
    XDG_DATA_HOME=/tmp/hirsel-play/data \
    XDG_STATE_HOME=/tmp/hirsel-play/state
EXPOSE 8080
# Starts as root only to set up the cgroup; tour.yml names the rights that takes.
ENTRYPOINT ["/app/limits", "nobody", \
    "/opt/hirsel/hirsel", "launcher", "run", "/app/hirsel-play", "--", \
    "--hirsel-compiler-settings=/app/compiler.hdata"]
