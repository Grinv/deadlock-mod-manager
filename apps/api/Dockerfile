# Build from the repository root: docker build -f apps/api/Dockerfile .

ARG BUN_VERSION=1.4.5
ARG NODE_VERSION=26.13.1
ARG PNPM_VERSION=12.26.0
ARG TURBO_VERSION=2.11.7

FROM oven/bun:${BUN_VERSION} AS prune
ARG TURBO_VERSION
WORKDIR /repo
COPY . .
RUN bunx turbo@${TURBO_VERSION} prune @deadlock-mods/api --docker --out-dir /out

# The parser libraries the API loads through bun:ffi, built on the runtime
# image's Debian release so they link against the same glibc.
FROM rust:1-slim-trixie AS native
WORKDIR /src
COPY --from=prune /out/full/packages/vpk-parser ./vpk-parser
COPY --from=prune /out/full/packages/kv-parser ./kv-parser
RUN cargo build --release --locked --manifest-path vpk-parser/Cargo.toml && \
    cargo build --release --locked --manifest-path kv-parser/Cargo.toml

# The full lockfile, because the lockfile turbo prune (2.11) writes drops
# pnpm settings turbo does not know.
FROM node:${NODE_VERSION}-trixie-slim AS deps
ARG PNPM_VERSION
RUN npm install -g pnpm@${PNPM_VERSION}
WORKDIR /app
COPY --from=prune /out/json/ ./
COPY pnpm-lock.yaml pnpm-workspace.yaml .pnpmfile.mjs ./
# The root postinstall runs this script; it does nothing without .agents.
COPY scripts/link-claude-skills.mjs ./scripts/
RUN pnpm install --frozen-lockfile --prod --filter @deadlock-mods/api...

FROM deps AS app
COPY --from=prune /out/full/ ./
COPY --from=native /src/vpk-parser/target/release/libvpk_parser.so ./packages/vpk-parser/target/release/
COPY --from=native /src/kv-parser/target/release/libkv_parser.so ./packages/kv-parser/target/release/

FROM oven/bun:${BUN_VERSION}-slim AS runtime

RUN apt-get -y update && \
    apt-get -y install --no-install-recommends curl libatomic1 && \
    rm -rf /var/lib/apt/lists/*

RUN groupadd -r appuser && useradd -r -m -g appuser appuser

COPY --from=app --chown=appuser:appuser /app /usr/src/app

USER appuser
WORKDIR /usr/src/app/apps/api

EXPOSE 9000

HEALTHCHECK --interval=30s --timeout=10s --start-period=60s --retries=3 \
  CMD curl -f http://localhost:9000/health/live || exit 1

ARG COMMIT_SHA
ENV COMMIT_SHA=$COMMIT_SHA

# The worker runs this image with `bun run start:worker` (infrastructure/values.yaml).
ENTRYPOINT [ "bun", "run", "start" ]
