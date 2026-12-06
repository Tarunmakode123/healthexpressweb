import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeCatalogItemForQuote,
  calculateQuoteTotal,
  buildQuoteSummaryText
} from '../src/utils/prescriptionQuoteHelpers.js';

test('normalizeCatalogItemForQuote preserves discount_price and quantity', () => {
  const item = normalizeCatalogItemForQuote(
    { id: 'svc-1', code: 'CBC', name: 'Complete Blood Count', price: 500, discount_price: 399 },
    2
  );
  assert.equal(item.discount_price, 399);
  assert.equal(item.quantity, 2);
});

test('calculateQuoteTotal sums discounted unit prices times quantity', () => {
  const total = calculateQuoteTotal([
    { price: 500, discount_price: 399, quantity: 2 },
    { price: 800, discount_price: 650, quantity: 1 }
  ]);
  assert.equal(total, 1448);
});

test('buildQuoteSummaryText formats test names cleanly', () => {
  const summary = buildQuoteSummaryText([
    { name: 'CBC', quantity: 2 },
    { name: 'Thyroid Profile', quantity: 1 }
  ]);
  assert.equal(summary, 'CBC x2, Thyroid Profile');
});
