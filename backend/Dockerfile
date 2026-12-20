# Application tier: Node.js REST API (multi-stage, non-root, production deps only).
FROM node:22-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts && npm cache clean --force

FROM node:22-alpine
RUN apk upgrade --no-cache
ENV NODE_ENV=production \
    PORT=5000
WORKDIR /app
# npm/npx/corepack are not needed at runtime: removing them shrinks the image
# and removes their dependencies from the Trivy vulnerability surface.
RUN rm -rf /usr/local/lib/node_modules/npm /usr/local/lib/node_modules/corepack \
           /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack
COPY --from=deps --chown=node:node /app/node_modules ./node_modules
COPY --chown=node:node package.json ./
COPY --chown=node:node src ./src
USER node
EXPOSE 5000
HEALTHCHECK --interval=15s --timeout=3s --start-period=20s --retries=3 \
  CMD wget -q -O /dev/null http://127.0.0.1:5000/api/health/live || exit 1
CMD ["node", "src/server.js"]
