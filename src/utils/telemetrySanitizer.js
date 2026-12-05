/**
 * Strips PII/PHI fields from client-side telemetry metadata before writing
 * to analytics_events (DPDP Act 2023 data minimization).
 */

const BLOCKED_METADATA_KEYS = new Set([
  'phone',
  'phone_e164',
  'mobile',
  'email',
  'full_name',
  'customer_name',
  'patient_name',
  'name',
  'address',
  'delivery_address',
  'landmark',
  'pincode',
  'prescription',
  'file_path',
  'file_url',
  'report_url',
  'otp',
  'password',
  'token',
  'abha',
  'abha_number',
  'dob',
]);

export function sanitizeTelemetryMetadata(metadata = {}) {
  if (!metadata || typeof metadata !== 'object' || Array.isArray(metadata)) {
    return {};
  }

  const clean = {};
  for (const [rawKey, value] of Object.entries(metadata)) {
    const key = String(rawKey || '').trim();
    if (!key) continue;
    const lower = key.toLowerCase();

    if (BLOCKED_METADATA_KEYS.has(lower)) continue;
    if (
      lower.includes('phone') ||
      lower.includes('email') ||
      lower.includes('password') ||
      lower.includes('token') ||
      lower.includes('address') ||
      lower.includes('secret')
    ) {
      continue;
    }

    if (typeof value === 'string') {
      clean[key] = value.length > 160 ? `${value.slice(0, 157)}...` : value;
    } else if (typeof value === 'number' || typeof value === 'boolean' || value === null) {
      clean[key] = value;
    }
  }

  return clean;
}
