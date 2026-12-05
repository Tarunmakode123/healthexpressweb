import React, { useState, useEffect, useCallback } from 'react';
import {
  RefreshCw,
  CheckCircle2,
  XCircle,
  Coins,
  CreditCard,
  IndianRupee,
  AlertCircle,
  Clock
} from 'lucide-react';
import {
  fetchAdminRefundRequests,
  adminProcessManualRefund,
  adminTriggerRazorpayRefund
} from '../../services/refundService';
import { formatRefundStatusBadge } from '../../utils/refundHelpers';

const STATUS_TABS = [
  'ALL',
  'REQUESTED',
  'PROCESSING',
  'PROCESSED',
  'CANCELLED_ONLY',
  'REJECTED',
  'FAILED'
];

export default function AdminRefundsPanel({ onToast }) {
  const [requests, setRequests] = useState([]);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [isLoading, setIsLoading] = useState(true);
  const [activeId, setActiveId] = useState(null);
  const [amountEdits, setAmountEdits] = useState({});
  const [utrEdits, setUtrEdits] = useState({});
  const [notesEdits, setNotesEdits] = useState({});

  const loadRequests = useCallback(async () => {
    setIsLoading(true);
    const res = await fetchAdminRefundRequests(statusFilter);
    if (res.success) {
      setRequests(res.requests || []);
    } else if (onToast) {
      onToast('error', res.error || 'Failed to load refund requests.');
    }
    setIsLoading(false);
  }, [statusFilter, onToast]);

  useEffect(() => {
    loadRequests();
  }, [loadRequests]);

  const notify = (type, text) => {
    if (onToast) onToast(type, text);
  };

  const handleManualAction = async (reqItem, action) => {
    setActiveId(reqItem.id);
    const approvedAmount = amountEdits[reqItem.id] ?? reqItem.requested_amount;
    const payoutUtr = utrEdits[reqItem.id] || '';
    const adminNotes = notesEdits[reqItem.id] || '';

    const res = await adminProcessManualRefund({
      refundId: reqItem.id,
      action,
      approvedAmount,
      payoutUtr,
      adminNotes
    });
    setActiveId(null);

    if (!res.success) {
      notify('error', res.error || 'Refund action failed.');
      return;
    }

    notify('success', `Refund updated (${res.status || action}).`);
    loadRequests();
  };

  const handleRazorpayRefund = async (reqItem) => {
    setActiveId(reqItem.id);
    const approvedAmount = amountEdits[reqItem.id] ?? reqItem.requested_amount;
    const adminNotes = notesEdits[reqItem.id] || '';

    const res = await adminTriggerRazorpayRefund({
      refundId: reqItem.id,
      approvedAmount,
      adminNotes
    });
    setActiveId(null);

    if (!res.success) {
      notify('error', res.error || 'Razorpay refund failed.');
      return;
    }

    notify('success', `Razorpay refund ${res.status}: ${res.razorpay_refund_id || 'Initiated'}`);
    loadRequests();
  };

  const pendingCount = requests.filter((r) => r.status === 'REQUESTED').length;
  const processingCount = requests.filter((r) => ['PROCESSING', 'APPROVED'].includes(r.status)).length;
  const totalRefunded = requests
    .filter((r) => r.status === 'PROCESSED')
    .reduce((sum, r) => sum + Number(r.approved_amount ?? r.requested_amount ?? 0), 0);

  return (
    <div className="space-y-6 text-left">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-slate-800/90 border border-slate-700/80 rounded-3xl p-6 shadow-xl">
        <div>
          <h2 className="text-lg font-black text-white flex items-center gap-2">
            <RefreshCw className="w-5 h-5 text-purple-400" />
            <span>Refunds & Cancellations (COD + Online)</span>
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Review customer cancellation requests, trigger Razorpay refunds, settle COD UPI payouts, or credit Health Coins.
          </p>
        </div>
        <button
          type="button"
          onClick={loadRequests}
          disabled={isLoading}
          className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-black flex items-center gap-2 cursor-pointer self-start sm:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-slate-800/80 border border-amber-500/30 rounded-2xl p-4">
          <div className="text-[11px] font-bold uppercase text-amber-400 flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5" /> Pending Review
          </div>
          <div className="text-2xl font-black text-white mt-1">{pendingCount}</div>
        </div>
        <div className="bg-slate-800/80 border border-blue-500/30 rounded-2xl p-4">
          <div className="text-[11px] font-bold uppercase text-blue-400 flex items-center gap-1.5">
            <RefreshCw className="w-3.5 h-3.5" /> Gateway Processing
          </div>
          <div className="text-2xl font-black text-white mt-1">{processingCount}</div>
        </div>
        <div className="bg-slate-800/80 border border-emerald-500/30 rounded-2xl p-4">
          <div className="text-[11px] font-bold uppercase text-emerald-400 flex items-center gap-1.5">
            <IndianRupee className="w-3.5 h-3.5" /> Total Refunded (Shown)
          </div>
          <div className="text-2xl font-black text-white mt-1">₹{totalRefunded.toLocaleString('en-IN')}</div>
        </div>
      </div>

      {/* Status Filter Pills */}
      <div className="flex flex-wrap gap-2">
        {STATUS_TABS.map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => setStatusFilter(tab)}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
              statusFilter === tab
                ? 'bg-purple-600 text-white'
                : 'bg-slate-800 text-slate-300 hover:bg-slate-700 border border-slate-700'
            }`}
          >
            {tab.replace(/_/g, ' ')}
          </button>
        ))}
      </div>

      {/* Requests List */}
      {isLoading ? (
        <div className="bg-slate-800/60 border border-slate-700 rounded-3xl p-10 text-center text-sm text-slate-400">
          Loading refund requests...
        </div>
      ) : requests.length === 0 ? (
        <div className="bg-slate-800/60 border border-slate-700 rounded-3xl p-10 text-center text-sm text-slate-400">
          No refund or cancellation requests found for this filter.
        </div>
      ) : (
        <div className="space-y-4">
          {requests.map((item) => {
            const badge = formatRefundStatusBadge(item.status, item.refund_type);
            const isActionable = ['REQUESTED', 'FAILED'].includes(item.status);
            const isBusy = activeId === item.id;

            return (
              <div
                key={item.id}
                className="bg-slate-800/90 border border-slate-700/80 rounded-2xl p-5 space-y-4 shadow-lg"
              >
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <span className="text-sm font-black text-white">{item.order_code}</span>
                      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase bg-slate-700 text-slate-200">
                        {item.payment_mode} • {item.payment_status_at_request}
                      </span>
                      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase bg-purple-900/70 text-purple-200 border border-purple-500/40">
                        {item.refund_type.replace(/_/g, ' ')}
                      </span>
                      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase bg-amber-500/20 text-amber-300 border border-amber-500/30">
                        {badge.label}
                      </span>
                    </div>
                    <p className="text-xs text-slate-400 mt-1">
                      Patient: <span className="text-slate-200 font-bold">{item.orders?.customer_name || 'Customer'}</span> ({item.orders?.customer_phone || 'N/A'}) •
                      Requested: {new Date(item.created_at).toLocaleString('en-IN')}
                    </p>
                  </div>

                  <div className="text-left md:text-right">
                    <div className="text-lg font-black text-white">
                      ₹{Number(item.approved_amount ?? item.requested_amount ?? 0).toLocaleString('en-IN')}
                    </div>
                    {item.coins_to_restore > 0 && (
                      <div className="text-[11px] text-amber-300 font-bold">
                        {item.coins_to_restore} Health Coins {item.coins_restored ? '(Restored)' : '(Pending restore)'}
                      </div>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 bg-slate-900/60 border border-slate-700/60 rounded-xl p-3.5 text-xs">
                  <div>
                    <span className="text-slate-400 font-bold uppercase text-[10px]">Reason:</span>
                    <p className="text-slate-200 font-semibold mt-0.5">{item.reason}</p>
                    {item.customer_notes && (
                      <p className="text-slate-400 mt-1 italic">"{item.customer_notes}"</p>
                    )}
                  </div>
                  <div className="space-y-1">
                    {item.payout_upi_id && (
                      <p className="text-emerald-300 font-bold">
                        Customer UPI: <span className="select-all text-white">{item.payout_upi_id}</span>
                        {item.payout_account_name ? ` (${item.payout_account_name})` : ''}
                      </p>
                    )}
                    {item.payout_utr && (
                      <p className="text-emerald-400 font-bold">Settled UTR: {item.payout_utr}</p>
                    )}
                    {item.razorpay_payment_id && (
                      <p className="text-slate-300">Razorpay Pay ID: <span className="font-mono">{item.razorpay_payment_id}</span></p>
                    )}
                    {item.razorpay_refund_id && (
                      <p className="text-purple-300 font-bold">Razorpay Refund ID: <span className="font-mono">{item.razorpay_refund_id}</span></p>
                    )}
                    {item.admin_notes && (
                      <p className="text-slate-400 flex items-center gap-1">
                        <AlertCircle className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span>Ops note: {item.admin_notes}</span>
                      </p>
                    )}
                  </div>
                </div>

                {isActionable && (
                  <div className="pt-2 border-t border-slate-700/70 space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      {item.refund_type !== 'CANCELLATION_NO_PAYMENT' && (
                        <div>
                          <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">
                            Approved Amount (₹)
                          </label>
                          <input
                            type="number"
                            min="1"
                            max={item.orders?.total_amount || item.requested_amount || 100000}
                            value={amountEdits[item.id] ?? item.requested_amount ?? ''}
                            onChange={(e) => setAmountEdits((prev) => ({ ...prev, [item.id]: e.target.value }))}
                            className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white focus:border-purple-500 focus:outline-none"
                          />
                        </div>
                      )}

                      {item.refund_type === 'COD_UPI_PAYOUT' && (
                        <div>
                          <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">
                            UPI / Bank UTR Reference *
                          </label>
                          <input
                            type="text"
                            value={utrEdits[item.id] || ''}
                            onChange={(e) => setUtrEdits((prev) => ({ ...prev, [item.id]: e.target.value }))}
                            placeholder="Enter UTR after paying customer"
                            className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white focus:border-emerald-500 focus:outline-none"
                          />
                        </div>
                      )}

                      <div className={item.refund_type === 'CANCELLATION_NO_PAYMENT' ? 'sm:col-span-3' : ''}>
                        <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">
                          Admin Note (Optional)
                        </label>
                        <input
                          type="text"
                          value={notesEdits[item.id] || ''}
                          onChange={(e) => setNotesEdits((prev) => ({ ...prev, [item.id]: e.target.value }))}
                          placeholder="Internal note or reason"
                          className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white focus:border-purple-500 focus:outline-none"
                        />
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {item.refund_type === 'RAZORPAY_ONLINE' && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleRazorpayRefund(item)}
                          className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 disabled:opacity-60 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer"
                        >
                          <CreditCard className="w-3.5 h-3.5" />
                          <span>{isBusy ? 'Processing...' : 'Refund via Razorpay'}</span>
                        </button>
                      )}

                      {item.refund_type === 'COD_UPI_PAYOUT' && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleManualAction(item, 'MARK_COD_UPI_PAID')}
                          className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Mark COD UPI Paid</span>
                        </button>
                      )}

                      {item.refund_type === 'CANCELLATION_NO_PAYMENT' && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleManualAction(item, 'CANCEL_ONLY')}
                          className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Approve Cancellation</span>
                        </button>
                      )}

                      {item.refund_type !== 'CANCELLATION_NO_PAYMENT' && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleManualAction(item, 'APPROVE_WALLET_COINS')}
                          className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-60 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer"
                        >
                          <Coins className="w-3.5 h-3.5" />
                          <span>Credit Health Coins</span>
                        </button>
                      )}

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleManualAction(item, 'REJECT')}
                        className="px-4 py-2 rounded-xl bg-rose-600/20 hover:bg-rose-600/30 border border-rose-500/40 disabled:opacity-60 text-rose-300 text-xs font-black flex items-center gap-1.5 cursor-pointer ml-auto"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        <span>Reject</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
