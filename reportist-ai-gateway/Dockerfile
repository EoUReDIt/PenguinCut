# Self-hosted image for Coolify / any Docker host (Vercel keeps using vercel.json + api/index.js).
FROM oven/bun:1.4-slim

WORKDIR /app

ENV NODE_ENV=production \
    PORT=3000

COPY package.json bun.lock bunfig.toml ./
RUN bun install --frozen-lockfile --production

COPY tsconfig.json ./
COPY src ./src

EXPOSE 3000

# The slim image has no curl/wget, so probe /health with Bun itself.
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD ["bun", "-e", "fetch('http://127.0.0.1:' + (process.env.PORT || 3000) + '/health').then((r) => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"]

# src/index.ts calls Bun.serve() on $PORT when run as the entry point.
CMD ["bun", "src/index.ts"]
