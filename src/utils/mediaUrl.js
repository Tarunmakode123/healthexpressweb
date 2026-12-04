import { Capacitor } from '@capacitor/core';

const REMOTE_MEDIA_BASE = 'https://healthexpress.care';

/**
 * Resolves video asset paths.
 * On native Capacitor (Android/iOS), streams from HTTPS origin so byte-range (206)
 * requests work reliably instead of hitting local WebView asset server limits.
 */
export function resolveVideoUrl(path) {
  if (!path) return path;
  if (path.startsWith('http://') || path.startsWith('https://')) return path;
  if (Capacitor.isNativePlatform()) {
    return `${REMOTE_MEDIA_BASE}${path.startsWith('/') ? path : `/${path}`}`;
  }
  return path;
}
