# Self-hosted image for Coolify / any Docker host (Vercel keeps using vercel.json).
# Stage 1: build the landing pages + studio with npm (package-lock.json).
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
# VITE_* values are inlined into the client bundle at build time.
# In Coolify, mark these variables as "Build Variable".
ARG VITE_SUPABASE_URL
ARG VITE_SUPABASE_ANON_KEY
ARG VITE_YOUTUBE_API_KEY
ARG VITE_GATEWAY_URL
ARG VITE_GATEWAY_SECRET
ARG VITE_ANALYZER_QUEUE_URL
ARG VITE_ANALYZER_QUEUE_ENABLED
# "npm run build" runs "npm run seo" first (prebuild), then tsc + vite build.
RUN npm run build

# Stage 2: serve dist/ with nginx and proxy /v1 + /health to the AI gateway.
FROM nginx:1.29-alpine
# Override at runtime, e.g. http://<gateway-service>:3000 on the same Coolify network.
ENV GATEWAY_UPSTREAM=https://seedtick-ai-gateway.vercel.app
# Optional same-origin /ollama proxy target (e.g. http://ollama:11434 or http://192.168.1.50:11434).
ENV OLLAMA_UPSTREAM=http://127.0.0.1:11434
COPY nginx/default.conf.template /etc/nginx/templates/default.conf.template
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
