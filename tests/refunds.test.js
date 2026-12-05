import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getOrderRefundEligibility,
  isValidUpiId,
  formatRefundStatusBadge
} from '../src/utils/refundHelpers.js';

test('isValidUpiId validates standard UPI handles', () => {
  assert.equal(isValidUpiId('9876543210@ybl'), true);
  assert.equal(isValidUpiId('tarun.makode@okicici'), true);
  assert.equal(isValidUpiId('invalid-upi'), false);
  assert.equal(isValidUpiId('missing@'), false);
  assert.equal(isValidUpiId(''), false);
});

test('COD pending order allows immediate cancellation without payment refund', () => {
  const res = getOrderRefundEligibility({
    id: 'ord-1',
    order_status: 'CONFIRMED',
    payment_status: 'PENDING',
    payment_mode: 'COD'
  });
  assert.equal(res.canRequest, true);
  assert.equal(res.mode, 'CANCELLATION_NO_PAYMENT');
  assert.equal(res.requiresUpiForCod, false);
  assert.equal(res.buttonLabel, 'Cancel Booking');
});

test('COD paid order requires UPI payout or Wallet choice', () => {
  const res = getOrderRefundEligibility({
    id: 'ord-2',
    order_status: 'CONFIRMED',
    payment_status: 'PAID',
    payment_mode: 'COD'
  });
  assert.equal(res.canRequest, true);
  assert.equal(res.mode, 'COD_PAID');
  assert.equal(res.requiresUpiForCod, true);
  assert.equal(res.buttonLabel, 'Cancel & Request Refund');
});

test('Online paid order uses Razorpay original source or Wallet', () => {
  const res = getOrderRefundEligibility({
    id: 'ord-3',
    order_status: 'CONFIRMED',
    payment_status: 'PAID',
    payment_mode: 'LIVE'
  });
  assert.equal(res.canRequest, true);
  assert.equal(res.mode, 'ONLINE_PAID');
  assert.equal(res.requiresUpiForCod, false);
});

test('EN_ROUTE job flags requiresAdminReview', () => {
  const res = getOrderRefundEligibility(
    { id: 'ord-4', order_status: 'CONFIRMED', payment_status: 'PENDING', payment_mode: 'COD' },
    { status: 'EN_ROUTE' }
  );
  assert.equal(res.canRequest, true);
  assert.equal(res.requiresAdminReview, true);
});

test('IN_PROGRESS or COMPLETED job blocks self-service cancellation', () => {
  const inProgress = getOrderRefundEligibility(
    { id: 'ord-5', order_status: 'CONFIRMED', payment_status: 'PAID', payment_mode: 'LIVE' },
    { status: 'IN_PROGRESS' }
  );
  assert.equal(inProgress.canRequest, false);

  const completedOrder = getOrderRefundEligibility({
    id: 'ord-6',
    order_status: 'COMPLETED',
    payment_status: 'PAID',
    payment_mode: 'LIVE'
  });
  assert.equal(completedOrder.canRequest, false);
});

test('Active existing refund request blocks duplicate request', () => {
  const res = getOrderRefundEligibility(
    { id: 'ord-7', order_status: 'CONFIRMED', payment_status: 'PAID', payment_mode: 'LIVE' },
    null,
    { status: 'REQUESTED' }
  );
  assert.equal(res.canRequest, false);
  assert.equal(res.hasActiveRefund, true);
});

test('formatRefundStatusBadge returns clear labels for all statuses', () => {
  assert.equal(formatRefundStatusBadge('REQUESTED').label, 'Refund Requested');
  assert.equal(formatRefundStatusBadge('PROCESSING', 'RAZORPAY_ONLINE').label, 'Refund Processing');
  assert.equal(formatRefundStatusBadge('PROCESSED', 'WALLET_COINS').label, 'Credited to Wallet');
  assert.equal(formatRefundStatusBadge('PROCESSED', 'RAZORPAY_ONLINE').label, 'Refunded');
  assert.equal(formatRefundStatusBadge('CANCELLED_ONLY').label, 'Cancelled');
  assert.equal(formatRefundStatusBadge('REJECTED').label, 'Refund Declined');
});
