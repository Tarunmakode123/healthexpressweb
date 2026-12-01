import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { handleCreateRazorpayOrder } from './api/create-razorpay-order.js';
import { handleVerifyRazorpayPayment } from './api/verify-razorpay-payment.js';
import { handleRazorpayWebhook } from './api/razorpay-webhook.js';

import { handleSendSmsHook } from './api/auth/send-sms-hook.js';

function createApiResponse(res) {
  const response = {
    status(statusCode) {
      res.statusCode = statusCode;
      return response;
    },
    json(body) {
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify(body));
      return response;
    },
    end() {
      res.end();
    },
    setHeader(name, value) {
      res.setHeader(name, value);
    }
  };
  return response;
}

function razorpayApiPlugin() {
  return {
    name: 'razorpay-api-middleware',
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

        if (url === '/api/create-razorpay-order' && ['POST', 'OPTIONS'].includes(req.method)) {
          const apiResponse = createApiResponse(res);
          if (req.method === 'OPTIONS') {
            await handleCreateRazorpayOrder(req, apiResponse);
            return;
          }

          let body = '';
          req.on('data', chunk => { body += chunk; });
          req.on('end', async () => {
            try {
              req.body = body ? JSON.parse(body) : {};
              await handleCreateRazorpayOrder(req, apiResponse);
            } catch (e) {
              apiResponse.status(500).json({ error: e.message });
            }
          });
          return;
        }

        if (url === '/api/verify-razorpay-payment' && ['POST', 'OPTIONS'].includes(req.method)) {
          const apiResponse = createApiResponse(res);
          if (req.method === 'OPTIONS') {
            await handleVerifyRazorpayPayment(req, apiResponse);
            return;
          }

          let body = '';
          req.on('data', chunk => { body += chunk; });
          req.on('end', async () => {
            try {
              req.body = body ? JSON.parse(body) : {};
              await handleVerifyRazorpayPayment(req, apiResponse);
            } catch (e) {
              apiResponse.status(500).json({ error: e.message });
            }
          });
          return;
        }

        if (url === '/api/payments/webhook' && req.method === 'POST') {
          let body = '';
          req.on('data', chunk => { body += chunk; });
          req.on('end', async () => {
            try {
              req.rawBody = Buffer.from(body);
              await handleRazorpayWebhook(req, createApiResponse(res));
            } catch (e) {
              createApiResponse(res).status(500).json({ error: e.message });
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
    razorpayApiPlugin()
  ],
});
