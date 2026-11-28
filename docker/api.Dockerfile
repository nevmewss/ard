FROM node:24.21.0-slim AS build
RUN corepack enable
WORKDIR /repo
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json ./
COPY packages/domain/package.json packages/domain/
COPY apps/api/package.json apps/api/
RUN pnpm install --frozen-lockfile --prod --filter "@limans/api..."
COPY packages/domain packages/domain
COPY apps/api apps/api

FROM node:24.21.0-slim
RUN mkdir -p /data/images && chown node:node /data/images
COPY --from=build /repo /repo
WORKDIR /repo/apps/api
USER node
CMD ["node", "src/index.ts"]
