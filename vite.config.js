import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { handleSendSmsHook } from './api/auth/send-sms-hook.js';

function authSmsHookPlugin() {
  return {
    name: 'auth-sms-hook-middleware',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const url = req.url.split('?')[0];

        if (url === '/api/auth/send-sms-hook' && req.method === 'POST') {
          let body = '';
          req.on('data', chunk => { body += chunk; });
          req.on('end', async () => {
            try {
              const json = body ? JSON.parse(body) : {};
              const result = await handleSendSmsHook(json, req.headers);
              res.statusCode = result.status;
              res.setHeader('Content-Type', 'application/json');
              res.end(JSON.stringify(result.body));
            } catch (e) {
              res.statusCode = 500;
              res.setHeader('Content-Type', 'application/json');
              res.end(JSON.stringify({ error: e.message }));
            }
          });
          return;
        }

        next();
      });
    }
  };
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    authSmsHookPlugin()
  ],
  server: {
    proxy: {
      '/functions/v1/ai-chat': {
        target: 'http://localhost:8000',
        changeOrigin: true,
      },
      '/functions/v1/ai-voice': {
        target: 'http://localhost:8000',
        changeOrigin: true,
      },
    },
  },
});
