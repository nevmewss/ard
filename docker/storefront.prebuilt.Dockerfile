FROM node:24.21.0-slim
ARG SITE
RUN test -n "$SITE"
ENV NODE_ENV=production PORT=3000
WORKDIR /app
COPY sites/$SITE/.output .output
USER node
EXPOSE 3000
CMD ["node", ".output/server/index.mjs"]
