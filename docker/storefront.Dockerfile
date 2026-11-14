FROM node:24.21.0-slim AS build
ARG SITE
RUN test -n "$SITE"
RUN corepack enable
WORKDIR /repo
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json tsconfig.base.json ./
RUN pnpm fetch
COPY packages packages
COPY sites/$SITE sites/$SITE
RUN pnpm install --offline --frozen-lockfile --filter "@limans/site-$SITE..."
RUN pnpm --filter "@limans/site-$SITE" build

FROM node:24.21.0-slim
ARG SITE
ENV NODE_ENV=production PORT=3000
WORKDIR /app
COPY --from=build /repo/sites/$SITE/.output .output
USER node
EXPOSE 3000
CMD ["node", ".output/server/index.mjs"]
