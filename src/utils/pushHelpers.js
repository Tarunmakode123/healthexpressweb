export function getFirebaseWebConfigFromEnv(env = import.meta?.env || {}) {
  return {
    apiKey: env.VITE_FIREBASE_API_KEY || '',
    authDomain: env.VITE_FIREBASE_AUTH_DOMAIN || '',
    projectId: env.VITE_FIREBASE_PROJECT_ID || '',
    storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET || '',
    messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID || '',
    appId: env.VITE_FIREBASE_APP_ID || '',
    vapidKey: env.VITE_FIREBASE_VAPID_KEY || ''
  };
}

export function isFirebaseWebConfigured(config) {
  return Boolean(
    config &&
    config.apiKey &&
    config.projectId &&
    config.messagingSenderId &&
    config.appId &&
    config.vapidKey
  );
}

export function resolveNotificationTargetUrl(data = {}) {
  if (typeof data?.url === 'string' && data.url.startsWith('/')) {
    return data.url;
  }
  const tab = typeof data?.link_tab === 'string' && data.link_tab.trim()
    ? data.link_tab.trim()
    : 'notifications';
  return `/dashboard?tab=${encodeURIComponent(tab)}`;
}

export function buildFirebaseSwUrl(config) {
  const params = new URLSearchParams({
    apiKey: config.apiKey || '',
    authDomain: config.authDomain || '',
    projectId: config.projectId || '',
    storageBucket: config.storageBucket || '',
    messagingSenderId: config.messagingSenderId || '',
    appId: config.appId || ''
  });
  return `/firebase-messaging-sw.js?${params.toString()}`;
}
