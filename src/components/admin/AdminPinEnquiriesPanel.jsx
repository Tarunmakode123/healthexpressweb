import React, { useEffect, useMemo, useState } from 'react';
import { MapPin, Phone, RefreshCw, Search, CheckCircle2, MessageSquare, Clock, Trash2 } from 'lucide-react';
import { supabase, isSupabaseConfigured } from '../../lib/supabase';
import { openWhatsAppToNumber } from '../../utils/whatsapp';

function extractPincode(row) {
  const fromCity = String(row?.city || '').match(/\b\d{6}\b/);
  if (fromCity) return fromCity[0];
  const fromNotes = String(row?.notes || '').match(/\b\d{6}\b/);
  if (fromNotes) return fromNotes[0];
  const fromName = String(row?.full_name || '').match(/\b\d{6}\b/);
  return fromName ? fromName[0] : '—';
}

export default function AdminPinEnquiriesPanel({ onToast }) {
  const [enquiries, setEnquiries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [updatingId, setUpdatingId] = useState(null);

  const loadPinEnquiries = async () => {
    if (!isSupabaseConfigured || !supabase) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('enquiries')
        .select('id, enquiry_code, notes, status, created_at, patients:patient_id (full_name, phone_e164, city)')
        .or('status.in.(waitlist_pending,waitlist_notified),notes.ilike.%PIN%')
        .order('created_at', { ascending: false })
        .limit(500);

      if (error) throw error;
      const normalized = (data || []).map((row) => ({
        ...row,
        full_name: row.patients?.full_name || '',
        phone_e164: row.patients?.phone_e164 || '',
        city: row.patients?.city || ''
      }));
      setEnquiries(normalized);
    } catch (err) {
      console.error('Failed to fetch PIN enquiries:', err);
      onToast?.('error', err.message || 'Unable to load PIN code enquiries.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPinEnquiries();
  }, []);

  const handleToggleStatus = async (row) => {
    if (!isSupabaseConfigured || !supabase || !row?.id) return;
    const nextStatus = row.status === 'waitlist_notified' ? 'waitlist_pending' : 'waitlist_notified';
    setUpdatingId(row.id);
    try {
      const { error } = await supabase
        .from('enquiries')
        .update({ status: nextStatus })
        .eq('id', row.id);
      if (error) throw error;
      setEnquiries((prev) => prev.map((item) => (item.id === row.id ? { ...item, status: nextStatus } : item)));
      onToast?.('success', nextStatus === 'waitlist_notified' ? 'Marked as Notified.' : 'Moved back to Pending.');
    } catch (err) {
      onToast?.('error', err.message || 'Failed to update status.');
    } finally {
      setUpdatingId(null);
    }
  };

  const handleDeleteEnquiry = async (row) => {
    if (!isSupabaseConfigured || !supabase || !row?.id) return;
    if (!window.confirm(`Delete PIN code enquiry for ${extractPincode(row)}?`)) return;
    setUpdatingId(row.id);
    try {
      const { error } = await supabase.from('enquiries').delete().eq('id', row.id);
      if (error) throw error;
      setEnquiries((prev) => prev.filter((item) => item.id !== row.id));
      onToast?.('success', 'Enquiry deleted.');
    } catch (err) {
      onToast?.('error', err.message || 'Failed to delete enquiry.');
    } finally {
      setUpdatingId(null);
    }
  };

  const stats = useMemo(() => {
    const pinCounts = {};
    let pendingCount = 0;
    enquiries.forEach((row) => {
      if (row.status !== 'waitlist_notified') pendingCount += 1;
      const pin = extractPincode(row);
      if (pin !== '—') pinCounts[pin] = (pinCounts[pin] || 0) + 1;
    });
    const topEntry = Object.entries(pinCounts).sort((a, b) => b[1] - a[1])[0] || null;
    return {
      total: enquiries.length,
      pending: pendingCount,
      uniquePins: Object.keys(pinCounts).length,
      topPin: topEntry ? `${topEntry[0]} (${topEntry[1]})` : '—'
    };
  }, [enquiries]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return enquiries.filter((row) => {
      if (statusFilter === 'pending' && row.status === 'waitlist_notified') return false;
      if (statusFilter === 'notified' && row.status !== 'waitlist_notified') return false;
      if (q) {
        const hay = `${extractPincode(row)} ${row.phone_e164 || ''} ${row.notes || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [enquiries, search, statusFilter]);

  return (
    <div className="space-y-6 text-left">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-black text-white flex items-center gap-2">
            <MapPin className="w-5 h-5 text-purple-400" />
            <span>PIN Code Enquiries (Waitlist)</span>
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Visitors who requested notification when diagnostic services open at their PIN code.
          </p>
        </div>

        <button
          type="button"
          onClick={loadPinEnquiries}
          className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-bold text-slate-200 inline-flex items-center gap-1.5 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
        <div className="bg-slate-800/80 border border-slate-700/80 rounded-2xl p-4">
          <div className="text-[11px] font-bold uppercase text-slate-400">Total Enquiries</div>
          <div className="text-2xl font-black text-white mt-1">{stats.total}</div>
        </div>
        <div className="bg-slate-800/80 border border-slate-700/80 rounded-2xl p-4">
          <div className="text-[11px] font-bold uppercase text-amber-300">Pending Notification</div>
          <div className="text-2xl font-black text-amber-300 mt-1">{stats.pending}</div>
        </div>
        <div className="bg-slate-800/80 border border-slate-700/80 rounded-2xl p-4">
          <div className="text-[11px] font-bold uppercase text-slate-400">Unique PIN Codes</div>
          <div className="text-2xl font-black text-purple-300 mt-1">{stats.uniquePins}</div>
        </div>
        <div className="bg-slate-800/80 border border-slate-700/80 rounded-2xl p-4">
          <div className="text-[11px] font-bold uppercase text-emerald-300">Top Requested PIN</div>
          <div className="text-xl font-black text-emerald-300 mt-1 font-mono">{stats.topPin}</div>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-800/70 p-3.5 rounded-2xl border border-slate-700/80">
        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search PIN code or mobile..."
            className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white focus:outline-none focus:ring-1 focus:ring-purple-500"
          />
        </div>

        <div className="flex items-center gap-2 text-xs">
          {[
            { id: 'all', label: 'All' },
            { id: 'pending', label: 'Pending' },
            { id: 'notified', label: 'Notified' }
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`px-3 py-1.5 rounded-lg font-bold cursor-pointer ${
                statusFilter === tab.id
                  ? 'bg-purple-600 text-white'
                  : 'bg-slate-900 text-slate-300 hover:bg-slate-700'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Table */}
      <div className="bg-slate-800/80 border border-slate-700/80 rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-900/80 text-slate-400 uppercase text-[10px] font-extrabold border-b border-slate-700">
              <tr>
                <th className="p-4">PIN Code</th>
                <th className="p-4">Mobile Number</th>
                <th className="p-4">Submitted</th>
                <th className="p-4">Status</th>
                <th className="p-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-700/60">
              {loading ? (
                <tr>
                  <td colSpan={5} className="p-8 text-center text-slate-400">
                    Loading PIN code enquiries...
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={5} className="p-8 text-center text-slate-400">
                    No PIN code enquiries found.
                  </td>
                </tr>
              ) : (
                filtered.map((row) => {
                  const pin = extractPincode(row);
                  const isNotified = row.status === 'waitlist_notified';
                  return (
                    <tr key={row.id} className="hover:bg-slate-700/30 transition-colors">
                      <td className="p-4">
                        <span className="font-mono font-black text-sm text-purple-300 bg-purple-950/70 px-2.5 py-1 rounded-lg border border-purple-700/60">
                          {pin}
                        </span>
                      </td>
                      <td className="p-4 font-mono font-bold text-white">
                        <span className="inline-flex items-center gap-1.5">
                          <Phone className="w-3.5 h-3.5 text-slate-400" />
                          <span>{row.phone_e164 || '—'}</span>
                        </span>
                      </td>
                      <td className="p-4 text-slate-300">
                        {row.created_at ? new Date(row.created_at).toLocaleString('en-IN') : '—'}
                      </td>
                      <td className="p-4">
                        {isNotified ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 text-[10px] font-black uppercase">
                            <CheckCircle2 className="w-3 h-3" />
                            <span>Notified</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/40 text-[10px] font-black uppercase">
                            <Clock className="w-3 h-3" />
                            <span>Pending</span>
                          </span>
                        )}
                      </td>
                      <td className="p-4 text-right whitespace-nowrap space-x-2">
                        {row.phone_e164 && (
                          <button
                            type="button"
                            onClick={() =>
                              openWhatsAppToNumber(
                                row.phone_e164,
                                `Namaste from Health Express! Good news — our diagnostic services are now available at PIN code ${pin}. Book anytime at https://healthexpress.care`
                              )
                            }
                            className="px-2.5 py-1.5 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-300 border border-emerald-500/40 font-bold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <MessageSquare className="w-3 h-3" />
                            <span>WhatsApp</span>
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={updatingId === row.id}
                          onClick={() => handleToggleStatus(row)}
                          className="px-3 py-1.5 rounded-lg bg-purple-600/25 hover:bg-purple-600/40 text-purple-200 border border-purple-500/40 font-bold cursor-pointer disabled:opacity-50"
                        >
                          {isNotified ? 'Mark Pending' : 'Mark Notified'}
                        </button>
                        <button
                          type="button"
                          disabled={updatingId === row.id}
                          onClick={() => handleDeleteEnquiry(row)}
                          title="Delete enquiry"
                          className="p-1.5 rounded-lg bg-slate-900 hover:bg-rose-900/60 text-rose-400 border border-slate-700 cursor-pointer disabled:opacity-50 inline-flex items-center"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
