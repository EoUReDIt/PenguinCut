# 0015 — Optional Same-Origin `/ollama` Reverse Proxy for HTTPS Self-Hosting

| Field | Value |
|---|---|
| Status | Implemented |
| Area | `PilotPenguin-Highlighters`, Docker / Coolify |
| Proposal PR | none (no PR access) — tracked as `ISS-003` in `docs/ISSUES.md` |
| Implementation PR | — |
| Depends on | `0001` |

## Summary

Adds an optional same-origin `/ollama/` reverse proxy block to the self-hosted nginx config and a one-click **`Use /ollama proxy`** button in Settings → AI Backend so users running PilotPenguin-Highlighters over HTTPS in Coolify or Docker Compose can connect to home-lab Ollama without browser mixed-content or CORS errors.

## Current behavior

- `PilotPenguin-Highlighters/src/services/localAiClient.ts` defaults to `http://localhost:11434`.
- When hosted over HTTPS in Coolify (e.g., `https://studio.home.arpa`), browsers block `fetch('http://192.168.1.x:11434/api/tags')` as mixed content even when `OLLAMA_ORIGINS=*` is configured on Ollama.
- `PilotPenguin-Highlighters/nginx/default.conf.template` proxies `/v1/` and `/health` to `GATEWAY_UPSTREAM`, but has no `/ollama/` proxy route.

## Implementation plan

1. Update `PilotPenguin-Highlighters/nginx/default.conf.template`:
   - Add a `location ^~ /ollama/` block using runtime variable `set $ollama_upstream "${OLLAMA_UPSTREAM}";` + `resolver 127.0.0.11 1.1.1.1 valid=30s ipv6=off;` and `rewrite ^/ollama/(.*)$ /$1 break; proxy_pass $ollama_upstream;` with `proxy_buffering off`, `proxy_read_timeout 300s`, and `client_max_body_size 50m`.
   - Using an nginx variable prevents startup crashes when Ollama is not running or not installed.
2. Update `PilotPenguin-Highlighters/Dockerfile`:
   - Add default `ENV OLLAMA_UPSTREAM=http://127.0.0.1:11434`.
3. Update root `docker-compose.yml`:
   - Pass `OLLAMA_UPSTREAM: ${OLLAMA_UPSTREAM:-http://ollama:11434}` to the `penguincut` service so `docker compose --profile ollama up -d` works via `/ollama` out of the box.
4. Update `PilotPenguin-Highlighters/src/services/localAiClient.ts`:
   - Export `SAME_ORIGIN_OLLAMA_BASE_URL = '/ollama'` and ensure `normalizeBaseUrl('/ollama')` preserves relative same-origin paths cleanly (stripping trailing slashes / `/v1`).
5. Update `PilotPenguin-Highlighters/src/components/studio-v2/AiBackendSettings.tsx` & `src/i18n/ui/en.ts`:
   - Add a one-click **`/ollama 프록시 사용` ("Use /ollama proxy")** button next to the Ollama URL input.
   - Show a specific HTTPS mixed-content hint when the page is loaded over `https:` and the Ollama URL starts with `http://`.
6. Add deterministic checks for `normalizeBaseUrl('/ollama')` and `getLocalChatCompletionsUrl` in `src/eval/projectImprovementsEval.ts`.

## Files to change

| File | Change |
|---|---|
| `PilotPenguin-Highlighters/nginx/default.conf.template` | Add runtime-resolved `/ollama/` reverse proxy block |
| `PilotPenguin-Highlighters/Dockerfile` | Add default `ENV OLLAMA_UPSTREAM=http://127.0.0.1:11434` |
| `docker-compose.yml` | Wire `OLLAMA_UPSTREAM` env var for seamless `--profile ollama` proxy |
| `PilotPenguin-Highlighters/src/services/localAiClient.ts` | Support and export `SAME_ORIGIN_OLLAMA_BASE_URL = '/ollama'` |
| `PilotPenguin-Highlighters/src/components/studio-v2/AiBackendSettings.tsx` | Add one-click `Use /ollama proxy` chip + HTTPS mixed-content hint |
| `PilotPenguin-Highlighters/src/i18n/ui/en.ts` | Add English translations for new proxy button and HTTPS hint |

## Verification

- `npm run typecheck`
- `npm run verify:highlights`
- `npm run build`
- Manual Coolify / Docker Compose check: deploy with `OLLAMA_UPSTREAM=http://<ollama-host>:11434`, click `Use /ollama proxy` → `Find Models`, confirm models load over HTTPS with zero CORS errors.

## Risks & open questions

- On non-Docker nginx setups without `127.0.0.11`, IP literals like `http://192.168.1.50:11434` work without DNS resolution, and `1.1.1.1` fallback handles external hostnames if needed.

## Decision

Proposed and implemented directly under the no-PR workflow (`docs/proposals/README.md`) per user request (`ISS-003`, 2026-11-30).

## Implementation notes

- Added runtime-resolved `/ollama/` reverse proxy block in `PilotPenguin-Highlighters/nginx/default.conf.template`, `ENV OLLAMA_UPSTREAM=http://127.0.0.1:11434` in `Dockerfile`, and `OLLAMA_UPSTREAM` wiring in `docker-compose.yml`.
- Exported `SAME_ORIGIN_OLLAMA_BASE_URL = '/ollama'` and `normalizeLocalBaseUrl` in `localAiClient.ts`, and added one-click **Use /ollama proxy** chip + HTTPS mixed-content guidance in `AiBackendSettings.tsx` (`src/i18n/ui/en.ts`).
- Verified with `npm run typecheck`, `npm run verify:highlights`, and `npm run build`.
