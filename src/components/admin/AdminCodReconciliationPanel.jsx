import React, { useState, useEffect, useCallback } from 'react';
import { IndianRupee, RefreshCw, CheckCircle2, AlertTriangle, UserCheck } from 'lucide-react';
import {
  fetchAdminCodCollections,
  reconcileAdminCodCollection
} from '../../services/codReconciliationService';
import {
  summarizeCodReconciliation,
  groupPendingCodByPhlebotomist,
  formatCodMethodLabel
} from '../../utils/codReconciliationHelpers';

const FILTER_TABS = ['ALL', 'COLLECTED_BY_PHLEBOTOMIST', 'SETTLED_WITH_ADMIN', 'DISPUTED'];

export default function AdminCodReconciliationPanel({ onToast }) {
  const [records, setRecords] = useState([]);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [isLoading, setIsLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);
  const [refInputs, setRefInputs] = useState({});

  const loadRecords = useCallback(async () => {
    setIsLoading(true);
    const res = await fetchAdminCodCollections(statusFilter);
    if (res.success) {
      setRecords(res.records || []);
    } else if (onToast) {
      onToast('error', res.error || 'Failed to load COD collections.');
    }
    setIsLoading(false);
  }, [statusFilter, onToast]);

  useEffect(() => {
    loadRecords();
  }, [loadRecords]);

  const handleReconcile = async (row, status) => {
    setBusyId(row.id);
    const res = await reconcileAdminCodCollection({
      collectionId: row.id,
      status,
      settlementReference: refInputs[row.id] || ''
    });
    setBusyId(null);

    if (!res.success) {
      if (onToast) onToast('error', res.error || 'Could not update COD status.');
      return;
    }

    if (onToast) onToast('success', `COD collection marked ${status.replace(/_/g, ' ')}.`);
    loadRecords();
  };

  const summary = summarizeCodReconciliation(records);
  const byPhleb = groupPendingCodByPhlebotomist(records);

  return (
    <div className="space-y-6 text-left">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-slate-800/90 border border-slate-700/80 rounded-3xl p-6 shadow-xl">
        <div>
          <h2 className="text-lg font-black text-white flex items-center gap-2">
            <IndianRupee className="w-5 h-5 text-amber-400" />
            <span>COD Cash Reconciliation (Phlebotomist → Admin)</span>
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Track doorstep cash & UPI collected by phlebotomists and mark settlements when handed over to ops/lab.
          </p>
        </div>
        <button
          type="button"
          onClick={loadRecords}
          disabled={isLoading}
          className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-black flex items-center gap-2 cursor-pointer self-start sm:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-slate-800/80 border border-amber-500/30 rounded-2xl p-4">
          <div className="text-[11px] font-bold uppercase text-amber-400">Cash Held by Phlebotomists</div>
          <div className="text-2xl font-black text-white mt-1">₹{summary.pendingAmount.toLocaleString('en-IN')}</div>
          <div className="text-[11px] text-slate-400">{summary.pendingCount} pending collections</div>
        </div>
        <div className="bg-slate-800/80 border border-emerald-500/30 rounded-2xl p-4">
          <div className="text-[11px] font-bold uppercase text-emerald-400">Settled with Admin</div>
          <div className="text-2xl font-black text-white mt-1">₹{summary.settledAmount.toLocaleString('en-IN')}</div>
          <div className="text-[11px] text-slate-400">{summary.settledCount} settled orders</div>
        </div>
        <div className="bg-slate-800/80 border border-rose-500/30 rounded-2xl p-4">
          <div className="text-[11px] font-bold uppercase text-rose-400">Disputed</div>
          <div className="text-2xl font-black text-white mt-1">₹{summary.disputedAmount.toLocaleString('en-IN')}</div>
          <div className="text-[11px] text-slate-400">{summary.disputedCount} flagged</div>
        </div>
      </div>

      {/* Phlebotomist Pending Balances */}
      {byPhleb.length > 0 && (
        <div className="bg-slate-800/80 border border-slate-700 rounded-2xl p-4 space-y-3">
          <h3 className="text-xs font-black uppercase text-amber-300 flex items-center gap-1.5">
            <UserCheck className="w-4 h-4" />
            <span>Unsettled Cash Held by Phlebotomists</span>
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {byPhleb.map((p) => (
              <div key={p.phlebotomistId} className="p-3 rounded-xl bg-slate-900 border border-slate-700 flex items-center justify-between">
                <div>
                  <div className="text-xs font-bold text-white">{p.name}</div>
                  <div className="text-[10px] text-slate-400">{p.count} orders pending</div>
                </div>
                <div className="text-sm font-black text-amber-400">₹{p.pendingAmount.toLocaleString('en-IN')}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Filter Pills */}
      <div className="flex flex-wrap gap-2">
        {FILTER_TABS.map((tab) => (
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

      {/* Records List */}
      {isLoading ? (
        <div className="bg-slate-800/60 border border-slate-700 rounded-3xl p-10 text-center text-sm text-slate-400">
          Loading COD collections...
        </div>
      ) : records.length === 0 ? (
        <div className="bg-slate-800/60 border border-slate-700 rounded-3xl p-10 text-center text-sm text-slate-400">
          No COD collection records found for this filter.
        </div>
      ) : (
        <div className="space-y-3">
          {records.map((row) => (
            <div key={row.id} className="bg-slate-800/90 border border-slate-700/80 rounded-2xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-sm font-black text-white">{row.order_code}</span>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-slate-700 text-slate-200">
                    {formatCodMethodLabel(row.collection_method)}
                  </span>
                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                    row.reconciliation_status === 'SETTLED_WITH_ADMIN'
                      ? 'bg-emerald-500/20 text-emerald-300'
                      : row.reconciliation_status === 'DISPUTED'
                        ? 'bg-rose-500/20 text-rose-300'
                        : 'bg-amber-500/20 text-amber-300'
                  }`}>
                    {row.reconciliation_status.replace(/_/g, ' ')}
                  </span>
                </div>
                <p className="text-xs text-slate-400">
                  Phlebotomist: <span className="text-slate-200 font-bold">{row.phlebotomists?.full_name || 'N/A'}</span> •
                  Patient: {row.orders?.customer_name || 'Customer'} •
                  Collected: {new Date(row.collected_at).toLocaleString('en-IN')}
                </p>
                {row.upi_reference && (
                  <p className="text-[11px] font-mono text-purple-300">Doorstep UPI Ref: {row.upi_reference}</p>
                )}
                {row.settlement_reference && (
                  <p className="text-[11px] font-mono text-emerald-300">Settlement Ref: {row.settlement_reference}</p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <div className="text-lg font-black text-white mr-2">₹{Number(row.amount || 0).toLocaleString('en-IN')}</div>
                {row.reconciliation_status !== 'SETTLED_WITH_ADMIN' && (
                  <>
                    <input
                      type="text"
                      value={refInputs[row.id] || ''}
                      onChange={(e) => setRefInputs((prev) => ({ ...prev, [row.id]: e.target.value }))}
                      placeholder="Receipt / Deposit Ref"
                      className="px-2.5 py-1.5 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white w-36"
                    />
                    <button
                      type="button"
                      disabled={busyId === row.id}
                      onClick={() => handleReconcile(row, 'SETTLED_WITH_ADMIN')}
                      className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black flex items-center gap-1 cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Mark Settled</span>
                    </button>
                    {row.reconciliation_status !== 'DISPUTED' && (
                      <button
                        type="button"
                        disabled={busyId === row.id}
                        onClick={() => handleReconcile(row, 'DISPUTED')}
                        className="px-3 py-1.5 rounded-xl bg-rose-600/20 hover:bg-rose-600/30 border border-rose-500/40 text-rose-300 text-xs font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <AlertTriangle className="w-3.5 h-3.5" />
                        <span>Dispute</span>
                      </button>
                    )}
                  </>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
