import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';
import { defineConfig, loadEnv, type Plugin, type ProxyOptions } from 'vite';

const rootDir = fileURLToPath(new URL('.', import.meta.url));

// `/studio` is the production URL for the app. Vercel rewrites it to
// studio.html; this tiny middleware mirrors that behavior in `vite dev`.
// Static hosts also resolve `/ko/` to `/ko/index.html`, so mirror that too.
function studioRewritePlugin(): Plugin {
  const localeIndex = /^\/(ko|ja|zh|es|fr|de)\/?(\?.*)?$/;

  const rewrite = (
    req: { url?: string },
    _res: unknown,
    next: () => void,
  ) => {
    if (req.url === '/studio' || req.url?.startsWith('/studio?')) {
      req.url = '/studio.html';
    } else if (req.url && localeIndex.test(req.url)) {
      const [path, query] = req.url.split('?');
      req.url = `${path.replace(/\/$/, '')}/index.html${query ? `?${query}` : ''}`;
    }
    next();
  };

  return {
    name: 'penguincut-studio-rewrite',
    configureServer(server) {
      server.middlewares.use(rewrite);
    },
    configurePreviewServer(server) {
      server.middlewares.use(rewrite);
    },
  };
}

const GATEWAY_UPSTREAM = 'https://seedtick-ai-gateway.vercel.app';

// 제안 0011: 번들에는 시크릿이 없다. 로컬 dev에서는 접두사 없는 GATEWAY_SECRET(.env.local)이 있으면
// dev 프록시가 Authorization을 붙인다 (Node에서만 읽으므로 번들에 들어가지 않는다).
function gatewayProxy(secret: string): ProxyOptions {
  return {
    target: GATEWAY_UPSTREAM,
    changeOrigin: true,
    configure: (proxy) => {
      if (!secret) return;
      proxy.on('proxyReq', (proxyReq, req) => {
        if (!req.headers.authorization) proxyReq.setHeader('authorization', `Bearer ${secret}`);
      });
    },
  };
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const gatewaySecret = (loadEnv(mode, rootDir, '').GATEWAY_SECRET ?? '').trim();
  return {
    appType: 'mpa',
    plugins: [react(), studioRewritePlugin()],
    build: {
      rolldownOptions: {
        input: {
          landing: `${rootDir}index.html`,
          studio: `${rootDir}studio.html`,
        },
        output: {
          // 무거운 라이브러리를 벤더로 분리해 초기 번들을 줄인다.
          codeSplitting: {
            groups: [
              { name: 'react', test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/, priority: 20 },
              { name: 'supabase', test: /node_modules[\\/]@supabase[\\/]/, priority: 15 },
              { name: 'gsap', test: /node_modules[\\/]gsap[\\/]/, priority: 10 },
            ],
          },
        },
      },
    },
    server: {
      host: '0.0.0.0',
      port: 3000,
      allowedHosts: true,
      proxy: {
        '/v1': gatewayProxy(gatewaySecret),
        '/health': gatewayProxy(''),
      },
    },
    preview: {
      host: '0.0.0.0',
      port: 3000,
      allowedHosts: true,
    },
  };
});
