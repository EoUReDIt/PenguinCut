# Self-hosted image for Coolify / any Docker host (Vercel keeps using vercel.json).
# Stage 1: build the Vite SPA with Bun (the lockfile is bun.lock).
FROM oven/bun:1.4 AS build
WORKDIR /app
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile
COPY . .
RUN bun run build

# Stage 2: serve dist/ with nginx and proxy /v1 + /health to the AI gateway
# (same behaviour as the rewrites in vercel.json).
FROM nginx:1.29-alpine
# Override at runtime, e.g. http://<gateway-service>:3000 on the same Coolify network.
ENV GATEWAY_UPSTREAM=https://seedtick-ai-gateway.vercel.app
COPY nginx/default.conf.template /etc/nginx/templates/default.conf.template
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
