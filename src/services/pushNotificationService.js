import { Capacitor } from '@capacitor/core';
import { supabase, isSupabaseConfigured } from '../lib/supabase.js';
import {
  getFirebaseWebConfigFromEnv,
  isFirebaseWebConfigured,
  resolveNotificationTargetUrl,
  buildFirebaseSwUrl
} from '../utils/pushHelpers.js';

let listenersInitialized = false;

async function persistPushToken(token, platform, deviceLabel = '') {
  if (!isSupabaseConfigured || !supabase || !token) return { success: false };
  try {
    const { data, error } = await supabase.rpc('upsert_device_push_token', {
      p_token: token,
      p_platform: platform,
      p_device_label: deviceLabel || null
    });
    if (error) return { success: false, error: error.message };
    return { success: true, ...(data || {}) };
  } catch (err) {
    return { success: false, error: err.message };
  }
}

export function getWebNotificationPermissionState() {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission;
}

export async function registerDeviceForPushNotifications({ userId, onForegroundMessage, onNavigate } = {}) {
  if (!userId) {
    return { success: false, error: 'Sign in required to enable phone notifications.' };
  }

  // 1. Native Android / iOS via Capacitor PushNotifications
  if (Capacitor.isNativePlatform()) {
    try {
      const { PushNotifications } = await import('@capacitor/push-notifications');
      let perm = await PushNotifications.checkPermissions();
      if (perm.receive === 'prompt') {
        perm = await PushNotifications.requestPermissions();
      }
      if (perm.receive !== 'granted') {
        return { success: false, error: 'Notification permission was denied on device.' };
      }

      if (!listenersInitialized) {
        listenersInitialized = true;
        await PushNotifications.addListener('registration', async (tokenObj) => {
          if (tokenObj?.value) {
            await persistPushToken(tokenObj.value, Capacitor.getPlatform(), 'Mobile App');
          }
        });
        await PushNotifications.addListener('pushNotificationReceived', (notification) => {
          if (onForegroundMessage) onForegroundMessage(notification);
        });
        await PushNotifications.addListener('pushNotificationActionPerformed', (action) => {
          const target = resolveNotificationTargetUrl(action?.notification?.data || {});
          if (onNavigate) onNavigate(target);
        });
      }

      await PushNotifications.register();
      return { success: true, platform: Capacitor.getPlatform() };
    } catch (err) {
      return { success: false, error: err.message || 'Could not register mobile push.' };
    }
  }

  // 2. Chrome / Mobile Browser Web Push via Firebase Messaging
  if (typeof window === 'undefined' || !('Notification' in window) || !('serviceWorker' in navigator)) {
    return { success: false, error: 'Push notifications are not supported in this browser.' };
  }

  const fbConfig = getFirebaseWebConfigFromEnv();
  if (!isFirebaseWebConfigured(fbConfig)) {
    return {
      success: false,
      notConfigured: true,
      error: 'Firebase Web Push keys are not configured yet.'
    };
  }

  try {
    const permission = await Notification.requestPermission();
    if (permission !== 'granted') {
      return { success: false, error: 'Browser notification permission was denied.' };
    }

    const swReg = await navigator.serviceWorker.register(buildFirebaseSwUrl(fbConfig));
    const { initializeApp, getApps } = await import('firebase/app');
    const { getMessaging, getToken, onMessage } = await import('firebase/messaging');

    const app = getApps().length > 0 ? getApps()[0] : initializeApp(fbConfig);
    const messaging = getMessaging(app);
    const token = await getToken(messaging, {
      vapidKey: fbConfig.vapidKey,
      serviceWorkerRegistration: swReg
    });

    if (!token) {
      return { success: false, error: 'Could not obtain browser push token.' };
    }

    const saved = await persistPushToken(token, 'web', navigator.userAgent?.slice(0, 120) || 'Web Browser');
    if (!saved?.success) {
      return { success: false, error: saved?.error || 'Could not save browser push token.' };
    }

    if (!listenersInitialized) {
      listenersInitialized = true;
      onMessage(messaging, async (payload) => {
        const msgTitle = payload?.notification?.title || 'Health Express';
        const msgBody = payload?.notification?.body || '';
        const msgData = payload?.data || {};

        if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
          try {
            const note = new Notification(msgTitle, {
              body: msgBody,
              icon: '/logo.png',
              data: msgData
            });
            note.onclick = () => {
              window.focus();
              if (onNavigate) onNavigate(resolveNotificationTargetUrl(msgData));
            };
          } catch {
            // Android Chrome blocks new Notification() in page context; use ServiceWorkerRegistration.showNotification
            try {
              const readyReg = await navigator.serviceWorker.ready;
              await readyReg.showNotification(msgTitle, {
                body: msgBody,
                icon: '/logo.png',
                badge: '/logo.png',
                data: msgData
              });
            } catch {
              // Ignore if service worker cannot show notification
            }
          }
        }

        if (onForegroundMessage) {
          onForegroundMessage({
            title: msgTitle,
            body: msgBody,
            data: msgData
          });
        }
      });
    }

    return { success: true, platform: 'web', token };
  } catch (err) {
    return { success: false, error: err.message || 'Could not enable browser push.' };
  }
}
