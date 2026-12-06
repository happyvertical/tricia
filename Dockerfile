# syntax=docker/dockerfile:1.7
# Tricia hosted relay (apps/web, SvelteKit adapter-node).
# apps/desktop is outside the pnpm workspace and is excluded by .dockerignore.
ARG NODE_IMAGE=node:26.10.0-bookworm-slim@sha256:3ffc19ea878019d9e9ae8971732ad4a03cda44f167107173174b60ed7c65bed3
ARG PNPM_VERSION=11.25.0

FROM ${NODE_IMAGE} AS build
ARG PNPM_VERSION
ENV PNPM_HOME=/pnpm PATH=/pnpm:$PATH
RUN npm install --global pnpm@${PNPM_VERSION}
WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/web/package.json apps/web/package.json
COPY tools/screenshots/package.json tools/screenshots/package.json
RUN --mount=type=cache,id=tricia-pnpm,target=/pnpm/store pnpm install --frozen-lockfile
COPY apps/web apps/web
RUN --mount=type=cache,id=tricia-pnpm,target=/pnpm/store pnpm --filter @tricia/web build \
  && pnpm --filter @tricia/web deploy --legacy --prod /prod \
  && rm -rf /prod/build \
  && cp -r apps/web/build /prod/build

FROM ${NODE_IMAGE} AS runtime
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3000
WORKDIR /app/apps/web
RUN groupadd --system tricia && useradd --system --gid tricia --no-create-home tricia
COPY --from=build --chown=tricia:tricia /prod/package.json package.json
COPY --from=build --chown=tricia:tricia /prod/node_modules node_modules
COPY --from=build --chown=tricia:tricia /prod/build build
USER tricia
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'/healthz').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"]
CMD ["node", "build"]
