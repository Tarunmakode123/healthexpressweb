export const CANCELLATION_REASONS = [
  'Booked by mistake / wrong test selected',
  'Found a different slot or schedule conflict',
  'Doctor advised different tests',
  'Phlebotomist delayed / availability issue',
  'Duplicate booking',
  'Other reason'
];

const BLOCKED_JOB_STATUSES = new Set([
  'IN_PROGRESS',
  'SAMPLE_COLLECTED',
  'HANDED_OVER_TO_LAB',
  'LAB_RECEIVED',
  'COMPLETED'
]);

const REVIEW_REQUIRED_JOB_STATUSES = new Set(['EN_ROUTE', 'ARRIVED']);

export function isValidUpiId(upi) {
  const trimmed = String(upi || '').trim();
  return /^[a-zA-Z0-9._-]{2,64}@[a-zA-Z0-9]{2,32}$/.test(trimmed);
}

export function getOrderRefundEligibility(order, latestJob = null, existingRefund = null) {
  if (!order) {
    return { canRequest: false, blockedReason: 'Order details unavailable.' };
  }

  if (existingRefund && !['REJECTED', 'FAILED'].includes(existingRefund.status)) {
    return {
      canRequest: false,
      hasActiveRefund: true,
      blockedReason: `Refund/cancellation status: ${existingRefund.status.replace(/_/g, ' ')}`
    };
  }

  const orderStatus = String(order.order_status || '').toUpperCase();
  if (orderStatus === 'CANCELLED') {
    return { canRequest: false, blockedReason: 'This order is already cancelled.' };
  }
  if (orderStatus === 'COMPLETED') {
    return { canRequest: false, blockedReason: 'Completed orders cannot be cancelled online.' };
  }

  const jobStatus = String(latestJob?.status || '').toUpperCase();
  if (BLOCKED_JOB_STATUSES.has(jobStatus)) {
    return {
      canRequest: false,
      blockedReason: 'Sample collection has already started or completed. Please contact support.'
    };
  }

  const paymentStatus = String(order.payment_status || '').toUpperCase();
  const isPaid = paymentStatus === 'PAID';
  const paymentMode = String(order.payment_mode || (isPaid ? 'LIVE' : 'COD')).toUpperCase();
  const isCod = paymentMode === 'COD';
  const requiresAdminReview = REVIEW_REQUIRED_JOB_STATUSES.has(jobStatus);

  if (!isPaid) {
    return {
      canRequest: true,
      mode: 'CANCELLATION_NO_PAYMENT',
      isPaid: false,
      isCod,
      requiresUpiForCod: false,
      requiresAdminReview,
      buttonLabel: 'Cancel Booking',
      summaryText: requiresAdminReview
        ? 'Phlebotomist is already en route/arrived. Submitting will send a cancellation request for quick ops review.'
        : 'No payment was collected. Cancelling will immediately release your slot and restore any redeemed Health Coins.'
    };
  }

  if (isCod) {
    return {
      canRequest: true,
      mode: 'COD_PAID',
      isPaid: true,
      isCod: true,
      requiresUpiForCod: true,
      requiresAdminReview,
      buttonLabel: 'Cancel & Request Refund',
      summaryText: 'Since payment was collected on visit (COD), choose an instant Health Coins credit or a UPI payout.'
    };
  }

  return {
    canRequest: true,
    mode: 'ONLINE_PAID',
    isPaid: true,
    isCod: false,
    requiresUpiForCod: false,
    requiresAdminReview,
    buttonLabel: 'Cancel & Request Refund',
    summaryText: 'Refund can be sent back to your original Razorpay payment method (5–7 business days) or credited instantly as Health Coins.'
  };
}

export function formatRefundStatusBadge(status, refundType = '') {
  switch (String(status || '').toUpperCase()) {
    case 'REQUESTED':
      return {
        label: 'Refund Requested',
        tone: 'amber',
        description: 'Under review by Health Express operations'
      };
    case 'APPROVED':
    case 'PROCESSING':
      return {
        label: 'Refund Processing',
        tone: 'blue',
        description: refundType === 'RAZORPAY_ONLINE'
          ? 'Initiated via Razorpay (5–7 business days)'
          : 'Approved and being settled'
      };
    case 'PROCESSED':
      return {
        label: refundType === 'WALLET_COINS' ? 'Credited to Wallet' : 'Refunded',
        tone: 'emerald',
        description: refundType === 'WALLET_COINS'
          ? 'Credited as Health Coins'
          : 'Refund completed'
      };
    case 'CANCELLED_ONLY':
      return {
        label: 'Cancelled',
        tone: 'slate',
        description: 'Booking cancelled (no payment collected)'
      };
    case 'REJECTED':
      return {
        label: 'Refund Declined',
        tone: 'rose',
        description: 'Request declined by operations'
      };
    case 'FAILED':
      return {
        label: 'Refund Failed',
        tone: 'rose',
        description: 'Gateway refund failed — ops team notified'
      };
    default:
      return {
        label: status || 'Pending',
        tone: 'slate',
        description: ''
      };
  }
}
