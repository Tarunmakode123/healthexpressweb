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
    <div className="bg-white rounded-lg shadow p-4 mt-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
        <div>
          <h2 className="text-xl font-semibold text-gray-900">Sample Audit &amp; Lab Handover</h2>
          <p className="text-xs text-gray-500">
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
            placeholder="Barcode / JOB- / HEX-ORD-"
            className="border border-gray-300 rounded px-3 py-1.5 text-xs"
          />
          <button
            type="submit"
            className="px-3 py-1.5 rounded bg-purple-700 text-white text-xs font-medium hover:bg-purple-800"
          >
            Search
          </button>
        </form>
      </div>

      {isLoading ? (
        <div className="text-sm text-gray-500 py-4">Loading sample records...</div>
      ) : rows.length === 0 ? (
        <div className="text-sm text-gray-500 py-4">No barcoded samples recorded yet.</div>
      ) : (
        <div className="overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead>
              <tr className="text-left border-b text-gray-600">
                <th className="py-2 pr-4">Barcode</th>
                <th className="py-2 pr-4">Type / Tube</th>
                <th className="py-2 pr-4">Booking / Job</th>
                <th className="py-2 pr-4">Phlebotomist</th>
                <th className="py-2 pr-4">Status</th>
                <th className="py-2">Lab Action</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const sMeta = getSampleStatusMeta(row.status);
                const isBusy = busyId === row.sample_id;
                return (
                  <tr key={row.sample_id} className="border-b last:border-b-0">
                    <td className="py-2.5 pr-4 font-mono font-semibold text-gray-900">
                      {row.barcode || '—'}
                    </td>
                    <td className="py-2.5 pr-4 text-xs text-gray-700">
                      <div>{row.sample_type}</div>
                      {row.tube_type && <div className="text-gray-500">{row.tube_type}</div>}
                    </td>
                    <td className="py-2.5 pr-4 text-xs">
                      <div className="font-medium text-gray-900">{row.order_code}</div>
                      <div className="text-gray-500">{row.job_code}</div>
                    </td>
                    <td className="py-2.5 pr-4 text-xs text-gray-700">
                      {row.phlebotomist_name || '—'}
                    </td>
                    <td className="py-2.5 pr-4">
                      <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${sMeta.badge}`}>
                        {sMeta.label}
                      </span>
                      {row.rejection_reason && (
                        <div className="text-xs text-red-600 mt-1">{row.rejection_reason}</div>
                      )}
                    </td>
                    <td className="py-2.5">
                      {row.status === 'COLLECTED' ? (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleDecision(row.sample_id, 'RECEIVED')}
                            className="px-2.5 py-1 rounded bg-emerald-600 text-white text-xs font-medium hover:bg-emerald-700 disabled:opacity-50"
                          >
                            Receive
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleDecision(row.sample_id, 'REJECTED')}
                            className="px-2.5 py-1 rounded bg-rose-600 text-white text-xs font-medium hover:bg-rose-700 disabled:opacity-50"
                          >
                            Reject
                          </button>
                        </div>
                      ) : (
                        <span className="text-xs text-gray-400">Recorded</span>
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
