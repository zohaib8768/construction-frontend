FROM node:22.23.3-bookworm-slim AS dependencies
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY package.json package-lock.json ./
RUN npm ci

FROM dependencies AS checks
COPY . .
CMD ["sh", "-c", "npm run lint && npm run typecheck && npm test -- --maxWorkers=1"]

FROM checks AS build
RUN npm run build

FROM checks AS e2e
RUN npx playwright install --with-deps chromium
CMD ["npm", "run", "test:e2e"]

FROM node:22.23.3-bookworm-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 HOSTNAME=0.0.0.0 PORT=3000
COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
COPY --from=build --chown=node:node /app/public ./public
USER node
CMD ["node", "server.js"]
