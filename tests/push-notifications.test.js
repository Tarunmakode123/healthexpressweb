import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getFirebaseWebConfigFromEnv,
  isFirebaseWebConfigured,
  resolveNotificationTargetUrl,
  buildFirebaseSwUrl
} from '../src/utils/pushHelpers.js';

test('isFirebaseWebConfigured returns true only when all required keys exist', () => {
  const full = getFirebaseWebConfigFromEnv({
    VITE_FIREBASE_API_KEY: 'key',
    VITE_FIREBASE_PROJECT_ID: 'proj',
    VITE_FIREBASE_MESSAGING_SENDER_ID: '123',
    VITE_FIREBASE_APP_ID: 'app1',
    VITE_FIREBASE_VAPID_KEY: 'vapid1'
  });
  assert.equal(isFirebaseWebConfigured(full), true);

  const partial = getFirebaseWebConfigFromEnv({ VITE_FIREBASE_API_KEY: 'key' });
  assert.equal(isFirebaseWebConfigured(partial), false);
});

test('resolveNotificationTargetUrl defaults safely and preserves valid internal paths', () => {
  assert.equal(resolveNotificationTargetUrl({ url: '/dashboard?tab=orders' }), '/dashboard?tab=orders');
  assert.equal(resolveNotificationTargetUrl({ link_tab: 'prescriptions' }), '/dashboard?tab=prescriptions');
  assert.equal(resolveNotificationTargetUrl({}), '/dashboard?tab=notifications');
});

test('buildFirebaseSwUrl encodes config parameters into service worker path', () => {
  const url = buildFirebaseSwUrl({ apiKey: 'abc', projectId: 'proj-1' });
  assert.match(url, /^\/firebase-messaging-sw\.js\?/);
  assert.match(url, /apiKey=abc/);
  assert.match(url, /projectId=proj-1/);
});
