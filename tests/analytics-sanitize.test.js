import test from 'node:test';
import assert from 'node:assert/strict';
import { sanitizeTelemetryMetadata } from '../src/utils/telemetrySanitizer.js';

test('sanitizeTelemetryMetadata strips PII/PHI fields and preserves safe UI telemetry', () => {
  const input = {
    page_path: '/services',
    category: 'lab-tests',
    phone: '+919876543210',
    phone_e164: '+919876543210',
    email: 'patient@example.com',
    full_name: 'Asha Rao',
    delivery_address: '123 MG Road, Bengaluru',
    prescription: 'rx_report.pdf',
    otp: '123456',
    abha_number: '12345678901234',
    custom_secret_key: 'abc',
    step: 2,
    is_mobile: true,
  };

  const result = sanitizeTelemetryMetadata(input);
  assert.deepEqual(result, {
    page_path: '/services',
    category: 'lab-tests',
    step: 2,
    is_mobile: true,
  });
});

test('sanitizeTelemetryMetadata truncates long strings and ignores non-object inputs', () => {
  assert.deepEqual(sanitizeTelemetryMetadata(null), {});
  assert.deepEqual(sanitizeTelemetryMetadata(['bad']), {});

  const longText = 'a'.repeat(200);
  const res = sanitizeTelemetryMetadata({ label: longText });
  assert.equal(res.label.length, 160);
  assert.ok(res.label.endsWith('...'));
});
