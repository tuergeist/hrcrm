# One image serves all three roles: the web server, the migration job
# (`npx prisma migrate deploy`) and the scraper (`npm run scraper:bfa`, as a
# CronJob or spawned by the /scraper button). That costs image size - the
# runner carries a full production node_modules instead of Next's traced
# standalone bundle - and buys a single artifact that can't drift between
# roles, plus a scraper that actually works in production.

FROM node:22-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

FROM node:22-alpine AS dev
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
EXPOSE 3000
CMD ["npm", "run", "dev"]

FROM node:22-alpine AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
# `npm run build` runs `prisma generate` first; src/generated/prisma is
# gitignored, so a clean CI checkout has no client until this step.
# Generation reads no database - the placeholder only satisfies
# prisma.config.ts.
ENV DATABASE_URL=postgres://placeholder/placeholder
RUN npm run build

# Runtime dependencies only - keeps eslint, vitest and the type packages out
# of the image, while prisma (CLI, for migrate deploy) and tsx (runs the
# worker) are regular dependencies and stay in.
FROM node:22-alpine AS prod-deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev

FROM node:22-alpine AS runner
# Node 22 bundles an npm copy with cross-spawn 7.0.6. The application
# override cannot patch that separate tree. npm 11.21.3 no longer bundles
# cross-spawn; keep the runtime CLI (start/migrate/scraper) supported.
RUN npm install --global npm@11.21.3 --ignore-scripts --no-audit --no-fund \
  && test "$(npm --version)" = "11.21.3" \
  && npm cache clean --force
WORKDIR /app
ENV NODE_ENV=production
RUN addgroup --system --gid 1001 nodejs \
  && adduser --system --uid 1001 nextjs

COPY --from=prod-deps --chown=nextjs:nodejs /app/node_modules ./node_modules
COPY --from=builder --chown=nextjs:nodejs /app/.next ./.next
COPY --from=builder --chown=nextjs:nodejs /app/public ./public
# src carries the worker and the Prisma client generated into
# src/generated/prisma during the build.
COPY --from=builder --chown=nextjs:nodejs /app/src ./src
COPY --from=builder --chown=nextjs:nodejs /app/prisma ./prisma
COPY --from=builder --chown=nextjs:nodejs \
  /app/package.json /app/package-lock.json /app/next.config.ts \
  /app/tsconfig.json /app/prisma.config.ts ./

USER nextjs
EXPOSE 3000
ENV PORT=3000
CMD ["npm", "run", "start"]
