import test from 'node:test';
import assert from 'node:assert/strict';
import {
  escapeHtml,
  normalizeInvoiceData,
  buildOrderInvoiceHtml
} from '../src/utils/invoiceGenerator.js';

test('escapeHtml sanitizes HTML special characters safely', () => {
  assert.equal(escapeHtml('<script>alert("x")</script>'), '&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;');
});

test('normalizeInvoiceData parses items, discounts, and payment metadata accurately', () => {
  const inv = normalizeInvoiceData(
    {
      order_code: 'HEX-1001',
      customer_name: 'Aarav Sharma',
      customer_phone: '+919876543210',
      total_amount: 849,
      promo_code: 'HEALTH100',
      promo_discount: 100,
      wallet_discount: 50,
      payment_status: 'PAID',
      payment_mode: 'LIVE',
      items: JSON.stringify([{ name: 'Complete Blood Count', price: 499, quantity: 2 }])
    },
    {
      razorpay_payment_id: 'pay_test123',
      payment_method: 'upi'
    }
  );

  assert.equal(inv.invoiceNumber, 'INV-HEX-1001');
  assert.equal(inv.items.length, 1);
  assert.equal(inv.subtotal, 998);
  assert.equal(inv.totalAmount, 849);
  assert.equal(inv.razorpayPaymentId, 'pay_test123');
});

test('buildOrderInvoiceHtml renders branded invoice HTML with escaped content', () => {
  const html = buildOrderInvoiceHtml({
    order_code: 'HEX-2026',
    customer_name: 'Priya <Test>',
    customer_phone: '+919999999999',
    total_amount: 499,
    payment_status: 'PAID',
    items: [{ name: 'Thyroid Profile', price: 499, quantity: 1 }]
  });

  assert.match(html, /INV-HEX-2026/);
  assert.match(html, /Priya &lt;Test&gt;/);
  assert.match(html, /Thyroid Profile/);
  assert.match(html, /HEALTH EXPRESS/);
});
