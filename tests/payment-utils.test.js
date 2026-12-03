import assert from 'node:assert/strict';
import test from 'node:test';
import {
  canLinkPatientToVerifiedAccount,
  constantTimeHexEquals,
  createRazorpaySignature,
  ensureRazorpayPaymentCaptured,
  findOwnedPatientProfilesForPhone,
  getRazorpayCredentials,
  isMatchingCapturedPayment
} from '../src/server/payment-utils.js';
import { validateCartTotal } from '../src/services/catalogPriceValidator.js';
import { validatePromoCode } from '../src/services/promoService.js';

test('payment signature comparisons accept exact hex only', () => {
  const signature = createRazorpaySignature('order_123', 'pay_456', 'test-secret');

  assert.equal(constantTimeHexEquals(signature, signature), true);
  assert.equal(constantTimeHexEquals(signature, `${signature.slice(0, -1)}0`), false);
  assert.equal(constantTimeHexEquals(signature, 'not-a-signature'), false);
});

test('only a verified matching auth phone can link a patient profile', () => {
  assert.equal(canLinkPatientToVerifiedAccount({
    phone: '+919876543210',
    phone_confirmed_at: '2025-01-01T00:00:00Z'
  }, '+919876543210'), true);
  assert.equal(canLinkPatientToVerifiedAccount({
    phone: '+919876543210',
    phone_confirmed_at: null
  }, '+919876543210'), false);
  assert.equal(canLinkPatientToVerifiedAccount({
    phone: '+919876543210',
    phone_confirmed_at: '2025-01-01T00:00:00Z'
  }, '+919999999999'), false);
});

test('checkout can select the signed-in account patient across phone format variants', () => {
  const ownedProfile = {
    id: 'owned-profile',
    user_id: 'customer-user',
    phone_e164: '919876543210'
  };
  const profileOwnedByAnotherAccount = {
    id: 'other-profile',
    user_id: 'admin-user',
    phone_e164: '+919876543210'
  };

  assert.deepEqual(
    findOwnedPatientProfilesForPhone(
      [profileOwnedByAnotherAccount, ownedProfile],
      'customer-user',
      '+919876543210'
    ),
    [ownedProfile]
  );
  assert.deepEqual(
    findOwnedPatientProfilesForPhone([profileOwnedByAnotherAccount], 'customer-user', '+919876543210'),
    []
  );
});

test('captured payment must match the order, currency, and exact paise amount', () => {
  const payment = {
    order_id: 'order_123',
    status: 'captured',
    currency: 'INR',
    amount: 12550
  };

  assert.equal(isMatchingCapturedPayment(payment, 'order_123', 125.5), true);
  assert.equal(isMatchingCapturedPayment(payment, 'order_other', 125.5), false);
  assert.equal(isMatchingCapturedPayment(payment, 'order_123', 125.51), false);
  assert.equal(isMatchingCapturedPayment({ ...payment, status: 'authorized' }, 'order_123', 125.5), false);
});

test('authorized matching payments are captured server-side for the stored amount', async () => {
  const originalFetch = globalThis.fetch;
  const requests = [];
  globalThis.fetch = async (url, options = {}) => {
    requests.push({ url, options });
    const body = options.method === 'POST'
      ? { order_id: 'order_123', status: 'captured', currency: 'INR', amount: 12550 }
      : { order_id: 'order_123', status: 'authorized', currency: 'INR', amount: 12550 };
    return { ok: true, json: async () => body };
  };

  try {
    const payment = await ensureRazorpayPaymentCaptured('pay_456', 'order_123', 125.5, 'rzp_test_id', 'secret');

    assert.equal(payment.status, 'captured');
    assert.equal(requests.length, 2);
    assert.match(requests[1].url, /\/capture$/);
    assert.deepEqual(JSON.parse(requests[1].options.body), { amount: 12550, currency: 'INR' });
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('secure cart validation uses active database prices instead of browser prices', async () => {
  const service = {
    id: 'service-uuid',
    slug: 'secure-service',
    service_code: 'HX-001',
    service_name: 'Secure Service',
    category_name: 'Lab Tests',
    selling_price: 125,
    mrp: 150,
    active: true
  };
  const supabaseClient = {
    from: () => ({
      select() {
        return this;
      },
      in(column, values) {
        return Promise.resolve({
          data: [service].filter((item) => values.includes(item[column])),
          error: null
        });
      }
    })
  };

  const result = await validateCartTotal(
    [{ id: service.slug, name: service.name, price: 1, quantity: 2 }],
    null,
    0,
    0,
    undefined,
    { supabaseClient, strictCatalog: true }
  );

  assert.equal(result.isValid, true);
  assert.equal(result.verifiedTotal, 250);
  assert.equal(result.validatedItems[0].unit_price, 125);
});

test('secure cart validation rejects inactive and unlisted items', async () => {
  const service = {
    id: 'service-uuid',
    slug: 'inactive-service',
    service_code: 'HX-002',
    service_name: 'Inactive Service',
    selling_price: 125,
    active: false
  };
  const supabaseClient = {
    from: () => ({
      select() {
        return this;
      },
      in(column, values) {
        return Promise.resolve({
          data: [service].filter((item) => values.includes(item[column])),
          error: null
        });
      }
    })
  };

  const result = await validateCartTotal(
    [{ id: service.slug, price: 1 }],
    null,
    0,
    0,
    undefined,
    { supabaseClient, strictCatalog: true }
  );

  assert.equal(result.isValid, false);
  assert.match(result.error, /no longer available/i);
});

test('server-side promo validation never accepts demo-only codes', async () => {
  const supabaseClient = {
    from: () => ({
      select() {
        return this;
      },
      eq() {
        return this;
      },
      maybeSingle: async () => ({ data: null, error: null })
    })
  };

  const result = await validatePromoCode({
    promoCode: 'WELCOME10',
    cartSubtotal: 500,
    cartItems: [],
    supabaseClient,
    serverSide: true
  });

  assert.equal(result.valid, false);
  assert.equal(result.error_code, 'PROMO_NOT_FOUND');
});

test('getRazorpayCredentials trims accidental whitespace around secrets', () => {
  const prevId = process.env.RAZORPAY_KEY_ID;
  const prevSecret = process.env.RAZORPAY_KEY_SECRET;
  process.env.RAZORPAY_KEY_ID = '  rzp_test_abc123 \n';
  process.env.RAZORPAY_KEY_SECRET = ' secret_xyz \r\n';
  try {
    assert.deepEqual(getRazorpayCredentials(), {
      keyId: 'rzp_test_abc123',
      keySecret: 'secret_xyz'
    });
  } finally {
    if (prevId === undefined) delete process.env.RAZORPAY_KEY_ID;
    else process.env.RAZORPAY_KEY_ID = prevId;
    if (prevSecret === undefined) delete process.env.RAZORPAY_KEY_SECRET;
    else process.env.RAZORPAY_KEY_SECRET = prevSecret;
  }
});
