// Sample Audit & Lab Handover Panel – Phase 7 (Sample Logistics)
import React, { useCallback, useEffect, useState } from 'react';
import {
  acknowledgeLabHandover,
  fetchAdminSampleAudit,
  getSampleStatusMeta
} from '../../services/sampleLogisticsService';
import toast from '../common/Toast';

interface SampleAuditRow {
  sample_id: string;
  barcode: string | null;
  sample_type: string;
  tube_type: string | null;
  status: string;
  rejection_reason: string | null;
  collected_at: string | null;
  job_id: string;
  job_code: string;
  order_id: string;
  order_code: string;
  phlebotomist_name: string | null;
}

const SampleAuditPanel: React.FC = () => {
  const [search, setSearch] = useState<string>('');
  const [rows, setRows] = useState<SampleAuditRow[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadSamples = useCallback(async (term = search) => {
    setIsLoading(true);
    try {
      const data = await fetchAdminSampleAudit(term);
      setRows(data);
    } catch (err: any) {
      toast.error(err?.message || 'Unable to load sample audit.');
    } finally {
      setIsLoading(false);
    }
  }, [search]);

  useEffect(() => {
    loadSamples('');
  }, []);

  const handleDecision = async (sampleId: string, decision: 'RECEIVED' | 'REJECTED') => {
    let reason: string | null = null;
    if (decision === 'REJECTED') {
      const entered = window.prompt('Enter sample rejection reason (minimum 4 characters):');
      if (!entered || entered.trim().length < 4) {
        toast.error('Rejection reason is required.');
        return;
      }
      reason = entered.trim();
    }

    setBusyId(sampleId);
    try {
      await acknowledgeLabHandover({ sampleId, decision, rejectionReason: reason });
      toast.success(decision === 'RECEIVED' ? 'Sample acknowledged at lab.' : 'Sample marked rejected.');
      await loadSamples(search);
    } catch (err: any) {
      toast.error(err?.message || 'Failed to update sample handover.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5 text-slate-100">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
        <div>
          <h2 className="text-lg font-extrabold text-white">Sample Audit &amp; Lab Handover</h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Search by barcode, job code, or order code and acknowledge laboratory receipt.
          </p>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            loadSamples(search);
          }}
          className="flex items-center gap-2"
        >
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Barcode / JOB- / HX-..."
            className="bg-slate-950 border border-slate-700 focus:border-purple-500 rounded-xl px-3 py-2 text-xs text-white placeholder:text-slate-500 outline-none"
          />
          <button
            type="submit"
            className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold transition-colors cursor-pointer"
          >
            Search
          </button>
        </form>
      </div>

      {isLoading ? (
        <div className="text-sm text-slate-400 py-6 text-center">Loading sample records...</div>
      ) : rows.length === 0 ? (
        <div className="text-sm text-slate-400 py-6 text-center">No barcoded samples recorded yet.</div>
      ) : (
        <div className="overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead>
              <tr className="text-left border-b border-slate-800 text-xs uppercase tracking-wider text-slate-400">
                <th className="py-2.5 pr-4">Barcode</th>
                <th className="py-2.5 pr-4">Type / Tube</th>
                <th className="py-2.5 pr-4">Booking / Job</th>
                <th className="py-2.5 pr-4">Phlebotomist</th>
                <th className="py-2.5 pr-4">Status</th>
                <th className="py-2.5">Lab Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80">
              {rows.map((row) => {
                const sMeta = getSampleStatusMeta(row.status);
                const isBusy = busyId === row.sample_id;
                return (
                  <tr key={row.sample_id} className="hover:bg-slate-800/40 transition-colors">
                    <td className="py-3 pr-4 font-mono font-bold text-white">
                      {row.barcode || '—'}
                    </td>
                    <td className="py-3 pr-4 text-xs text-slate-200">
                      <div>{row.sample_type}</div>
                      {row.tube_type && <div className="text-slate-400">{row.tube_type}</div>}
                    </td>
                    <td className="py-3 pr-4 text-xs">
                      <div className="font-bold text-white">{row.order_code}</div>
                      <div className="text-slate-400">{row.job_code}</div>
                    </td>
                    <td className="py-3 pr-4 text-xs text-slate-300">
                      {row.phlebotomist_name || '—'}
                    </td>
                    <td className="py-3 pr-4">
                      <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${sMeta.badge}`}>
                        {sMeta.label}
                      </span>
                      {row.rejection_reason && (
                        <div className="text-xs text-rose-400 mt-1">{row.rejection_reason}</div>
                      )}
                    </td>
                    <td className="py-3">
                      {row.status === 'COLLECTED' ? (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleDecision(row.sample_id, 'RECEIVED')}
                            className="px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
                          >
                            Receive
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleDecision(row.sample_id, 'REJECTED')}
                            className="px-3 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
                          >
                            Reject
                          </button>
                        </div>
                      ) : (
                        <span className="text-xs text-slate-500">Recorded</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

export default SampleAuditPanel;
