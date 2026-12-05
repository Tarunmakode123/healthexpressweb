import React, { useState } from 'react';
import { X, AlertTriangle, RefreshCw, Coins, CreditCard, CheckCircle2 } from 'lucide-react';
import { CANCELLATION_REASONS, isValidUpiId } from '../../utils/refundHelpers';
import { requestOrderCancellationOrRefund } from '../../services/refundService';

export default function CancelRefundModal({ order, eligibility, onClose, onSuccess }) {
  const [reason, setReason] = useState(CANCELLATION_REASONS[0]);
  const [customNotes, setCustomNotes] = useState('');
  const [refundPreference, setRefundPreference] = useState(
    eligibility?.isCod ? 'COD_UPI_PAYOUT' : 'ORIGINAL_SOURCE'
  );
  const [payoutUpiId, setPayoutUpiId] = useState('');
  const [payoutAccountName, setPayoutAccountName] = useState(order?.customer_name || '');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  if (!order || !eligibility) return null;

  const showUpiFields = eligibility.isPaid && eligibility.isCod && refundPreference === 'COD_UPI_PAYOUT';

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');

    if (showUpiFields && !isValidUpiId(payoutUpiId)) {
      setErrorMsg('Please enter a valid UPI ID (example: name@okaxis or 9876543210@ybl).');
      return;
    }

    setIsSubmitting(true);
    const result = await requestOrderCancellationOrRefund({
      orderId: order.id,
      reason,
      customerNotes: customNotes,
      refundPreference: eligibility.isPaid ? refundPreference : 'ORIGINAL_SOURCE',
      payoutUpiId: showUpiFields ? payoutUpiId.trim() : '',
      payoutAccountName: showUpiFields ? payoutAccountName.trim() : ''
    });
    setIsSubmitting(false);

    if (!result.success) {
      setErrorMsg(result.error || 'Could not submit your request. Please try again.');
      return;
    }

    if (onSuccess) onSuccess(result);
  };

  return (
    <div className="fixed inset-0 z-[100000] bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl max-w-lg w-full overflow-hidden text-left animate-in zoom-in-95 duration-200">
        <div className="px-6 py-4 bg-gradient-to-r from-purple-950 to-purple-900 text-white flex items-center justify-between">
          <div>
            <h3 className="text-base font-black tracking-tight">{eligibility.buttonLabel || 'Cancel Booking'}</h3>
            <p className="text-[11px] text-purple-200 font-semibold">
              Order #{order.order_code || order.id?.slice(0, 8)} • ₹{Number(order.total_amount || 0).toLocaleString('en-IN')}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div className="p-3.5 rounded-2xl bg-purple-50 border border-purple-100 text-xs text-purple-950 font-medium flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 text-purple-700 shrink-0 mt-0.5" />
            <span>{eligibility.summaryText}</span>
          </div>

          <div>
            <label className="block text-xs font-black text-slate-700 uppercase tracking-wider mb-1.5">
              Reason for Cancellation
            </label>
            <select
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm font-semibold text-slate-800 bg-slate-50 focus:bg-white focus:border-purple-600 focus:outline-none"
            >
              {CANCELLATION_REASONS.map((r) => (
                <option key={r} value={r}>{r}</option>
              ))}
            </select>
          </div>

          {eligibility.isPaid && (
            <div className="space-y-2">
              <label className="block text-xs font-black text-slate-700 uppercase tracking-wider">
                Select Refund Destination
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setRefundPreference(eligibility.isCod ? 'COD_UPI_PAYOUT' : 'ORIGINAL_SOURCE')}
                  className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                    refundPreference !== 'WALLET_COINS'
                      ? 'border-purple-600 bg-purple-50 ring-2 ring-purple-600/15'
                      : 'border-slate-200 hover:border-slate-300 bg-white'
                  }`}
                >
                  <div className="flex items-center gap-2 text-xs font-black text-slate-900">
                    <CreditCard className="w-4 h-4 text-purple-700" />
                    <span>{eligibility.isCod ? 'UPI / Bank Payout' : 'Original Source'}</span>
                  </div>
                  <p className="text-[11px] text-slate-500 mt-1">
                    {eligibility.isCod ? 'Settled to your UPI within 24–48 hrs' : '5–7 business days via Razorpay'}
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setRefundPreference('WALLET_COINS')}
                  className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                    refundPreference === 'WALLET_COINS'
                      ? 'border-purple-600 bg-purple-50 ring-2 ring-purple-600/15'
                      : 'border-slate-200 hover:border-slate-300 bg-white'
                  }`}
                >
                  <div className="flex items-center gap-2 text-xs font-black text-slate-900">
                    <Coins className="w-4 h-4 text-amber-600" />
                    <span>Health Coins (Instant)</span>
                  </div>
                  <p className="text-[11px] text-slate-500 mt-1">
                    100% value credited instantly to wallet
                  </p>
                </button>
              </div>
            </div>
          )}

          {showUpiFields && (
            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Your UPI ID for Refund Payout *
                </label>
                <input
                  type="text"
                  required
                  value={payoutUpiId}
                  onChange={(e) => setPayoutUpiId(e.target.value)}
                  placeholder="e.g., 9876543210@ybl or name@okicici"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white focus:border-purple-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Account Holder Name (Optional)
                </label>
                <input
                  type="text"
                  value={payoutAccountName}
                  onChange={(e) => setPayoutAccountName(e.target.value)}
                  placeholder="Name registered with UPI"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white focus:border-purple-600 focus:outline-none"
                />
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Additional Notes (Optional)
            </label>
            <textarea
              rows={2}
              value={customNotes}
              onChange={(e) => setCustomNotes(e.target.value)}
              placeholder="Any details you'd like our team to know..."
              className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm bg-slate-50 focus:bg-white focus:border-purple-600 focus:outline-none resize-none"
            />
          </div>

          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-bold text-rose-700">
              {errorMsg}
            </div>
          )}

          <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="px-4 py-2.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Keep Booking
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer shadow-sm"
            >
              {isSubmitting ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
              <span>{isSubmitting ? 'Submitting...' : 'Confirm Request'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
