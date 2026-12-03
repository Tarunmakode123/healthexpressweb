import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { Buffer } from 'node:buffer';
import test from 'node:test';
import { handleSendSmsHook, handleSendSmsHookRequest } from '../api/auth/send-sms-hook.js';

function signStandardWebhook(rawBody, secretBase64, webhookId = 'msg_test_1', timestamp = Math.floor(Date.now() / 1000)) {
  const signedContent = `${webhookId}.${timestamp}.${rawBody}`;
  const sig = crypto.createHmac('sha256', Buffer.from(secretBase64, 'base64')).update(signedContent, 'utf8').digest('base64');
  return {
    'webhook-id': webhookId,
    'webhook-timestamp': String(timestamp),
    'webhook-signature': `v1,${sig}`
  };
}

test('send-sms-hook verifies Standard Webhooks signature and dispatches Fast2SMS', async () => {
  const secretBase64 = Buffer.from('super-secret-hook-key-1234').toString('base64');
  const prevEnv = {
    SEND_SMS_HOOK_SECRET: process.env.SEND_SMS_HOOK_SECRET,
    FAST2SMS_API_KEY: process.env.FAST2SMS_API_KEY,
    SUPABASE_URL: process.env.SUPABASE_URL
  };
  process.env.SEND_SMS_HOOK_SECRET = `v1,whsec_${secretBase64}`;
  process.env.FAST2SMS_API_KEY = 'fast2sms-test-key';
  process.env.SUPABASE_URL = 'https://example.supabase.co';

  const originalFetch = globalThis.fetch;
  const fetchCalls = [];
  globalThis.fetch = async (url) => {
    fetchCalls.push(url);
    return {
      ok: true,
      status: 200,
      json: async () => ({ return: true })
    };
  };

  try {
    const rawBody = JSON.stringify({ user: { phone: '+919876543210' }, sms: { otp: '123456' } });
    const headers = signStandardWebhook(rawBody, secretBase64);
    let statusCode = null;
    let jsonBody = null;
    await handleSendSmsHookRequest(
      { method: 'POST', headers, rawBody: Buffer.from(rawBody, 'utf8') },
      {
        status(code) {
          statusCode = code;
          return this;
        },
        json(body) {
          jsonBody = body;
          return this;
        }
      }
    );

    assert.equal(statusCode, 200);
    assert.deepEqual(jsonBody, {});
    assert.equal(fetchCalls.length, 1);
    const parsedUrl = new URL(fetchCalls[0]);
    assert.equal(parsedUrl.searchParams.get('authorization'), 'fast2sms-test-key');
    assert.equal(parsedUrl.searchParams.get('numbers'), '9876543210');
    assert.equal(parsedUrl.searchParams.get('variables_values'), '123456');
  } finally {
    globalThis.fetch = originalFetch;
    for (const [k, v] of Object.entries(prevEnv)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }
});

test('send-sms-hook rejects invalid Standard Webhooks signatures', async () => {
  const secretBase64 = Buffer.from('super-secret-hook-key-1234').toString('base64');
  const prevSecret = process.env.SEND_SMS_HOOK_SECRET;
  const prevKey = process.env.FAST2SMS_API_KEY;
  process.env.SEND_SMS_HOOK_SECRET = `v1,whsec_${secretBase64}`;
  process.env.FAST2SMS_API_KEY = 'fast2sms-test-key';

  try {
    const rawBody = JSON.stringify({ user: { phone: '+919876543210' }, sms: { otp: '123456' } });
    const result = await handleSendSmsHook(
      JSON.parse(rawBody),
      {
        'webhook-id': 'msg_1',
        'webhook-timestamp': String(Math.floor(Date.now() / 1000)),
        'webhook-signature': 'v1,invalidSignature=='
      },
      rawBody
    );
    assert.equal(result.status, 401);
  } finally {
    if (prevSecret === undefined) delete process.env.SEND_SMS_HOOK_SECRET;
    else process.env.SEND_SMS_HOOK_SECRET = prevSecret;
    if (prevKey === undefined) delete process.env.FAST2SMS_API_KEY;
    else process.env.FAST2SMS_API_KEY = prevKey;
  }
});

test('send-sms-hook fails closed in edge runtime if SEND_SMS_HOOK_SECRET is missing', async () => {
  const prevSecret = process.env.SEND_SMS_HOOK_SECRET;
  const prevUrl = process.env.SUPABASE_URL;
  delete process.env.SEND_SMS_HOOK_SECRET;
  process.env.SUPABASE_URL = 'https://example.supabase.co';

  try {
    const result = await handleSendSmsHook({ user: { phone: '+919876543210' }, sms: { otp: '123456' } }, {});
    assert.equal(result.status, 503);
  } finally {
    if (prevSecret === undefined) delete process.env.SEND_SMS_HOOK_SECRET;
    else process.env.SEND_SMS_HOOK_SECRET = prevSecret;
    if (prevUrl === undefined) delete process.env.SUPABASE_URL;
    else process.env.SUPABASE_URL = prevUrl;
  }
});
