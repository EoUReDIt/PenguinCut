# Self-hosted image for Coolify / any Docker host (Vercel builds this app natively).
FROM node:22-alpine
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY . .

# NEXT_PUBLIC_* values are inlined into the client bundle at build time.
# In Coolify, mark these variables as "Build Variable".
ARG NEXT_PUBLIC_SITE_URL
ARG NEXT_PUBLIC_GTM_ID
ARG NEXT_PUBLIC_GA_ID
ARG NEXT_PUBLIC_ANALYZER_URL
ARG NEXT_PUBLIC_SUPABASE_URL
ARG NEXT_PUBLIC_SUPABASE_ANON_KEY
ARG NEXT_PUBLIC_PORTONE_STORE_ID
ARG NEXT_PUBLIC_PORTONE_CHANNEL_KEY_BILLING
ARG NEXT_PUBLIC_PORTONE_CHANNEL_KEY_ONETIME
ARG NEXT_PUBLIC_PORTONE_CHANNEL_KEY_EASYPAY
ARG NEXT_PUBLIC_PORTONE_CHANNEL_KEY_CARD
ARG NEXT_PUBLIC_ALLOW_DEV_SIMULATION

ENV NEXT_TELEMETRY_DISABLED=1
# next/font/google downloads the fonts during the build, so the build needs internet access.
RUN npm run build

ENV NODE_ENV=production \
    PORT=3000
EXPOSE 3000

# Server-only secrets (SUPABASE_SERVICE_ROLE_KEY, PORTONE_API_SECRET, ...) are read at runtime.
CMD ["sh", "-c", "exec node_modules/.bin/next start -H 0.0.0.0 -p ${PORT:-3000}"]
