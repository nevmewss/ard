FROM node:24.21.0-slim AS build
RUN corepack enable
WORKDIR /repo
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json tsconfig.base.json ./
RUN pnpm fetch
COPY packages/domain packages/domain
COPY packages/contracts packages/contracts
COPY apps/admin apps/admin
RUN pnpm install --offline --frozen-lockfile --filter "@limans/admin..."
RUN pnpm --filter "@limans/admin" build

FROM node:24.21.0-slim
ENV NODE_ENV=production PORT=3000
WORKDIR /app
COPY --from=build /repo/apps/admin/.output .output
USER node
EXPOSE 3000
CMD ["node", ".output/server/index.mjs"]
