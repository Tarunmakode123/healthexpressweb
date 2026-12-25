import React, { useEffect, useMemo, useState } from 'react';
import {
  Building2,
  Phone,
  Mail,
  MapPin,
  RefreshCw,
  Search,
  CheckCircle2,
  MessageSquare,
  Clock,
  ShieldCheck,
} from 'lucide-react';
import { supabase, isSupabaseConfigured } from '../../lib/supabase';
import { openWhatsAppToNumber } from '../../utils/whatsapp';

function parseProviderDetails(row) {
  let parsed = {};
  if (row?.notes) {
    try {
      const obj = JSON.parse(row.notes);
      if (obj && typeof obj === 'object') parsed = obj;
    } catch {
      parsed = { message: String(row.notes) };
    }
  }
  return {
    providerName: parsed.providerName || row?.full_name || '—',
    contactPerson: parsed.contactPerson || '—',
    email: parsed.email || '—',
    phone: parsed.phone || row?.phone_e164 || '—',
    providerType: parsed.providerType || 'Diagnostic Lab',
    accreditation: parsed.accreditation || '—',
    city: parsed.city || row?.city || '—',
    message: parsed.message || '',
  };
}

const STATUS_META = {
  provider_pending: {
    label: 'Pending Review',
    badgeClass: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
    nextStatus: 'provider_contacted',
    nextLabel: 'Mark Contacted',
  },
  provider_contacted: {
    label: 'Contacted',
    badgeClass: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
    nextStatus: 'provider_onboarded',
    nextLabel: 'Mark Onboarded',
  },
  provider_onboarded: {
    label: 'Onboarded',
    badgeClass: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
    nextStatus: 'provider_pending',
    nextLabel: 'Reopen Pending',
  },
};

export default function AdminProviderApplicationsPanel({ onToast }) {
  const [applications, setApplications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [updatingId, setUpdatingId] = useState(null);

  const loadApplications = async () => {
    if (!isSupabaseConfigured || !supabase) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('enquiries')
        .select('id, enquiry_code, notes, status, created_at, patients:patient_id (full_name, phone_e164, city)')
        .in('status', ['provider_pending', 'provider_contacted', 'provider_onboarded'])
        .order('created_at', { ascending: false })
        .limit(500);

      if (error) throw error;
      const normalized = (data || []).map((row) => ({
        ...row,
        full_name: row.patients?.full_name || '',
        phone_e164: row.patients?.phone_e164 || '',
        city: row.patients?.city || ''
      }));
      setApplications(normalized);
    } catch (err) {
      console.error('Failed to fetch provider applications:', err);
      onToast?.('error', err.message || 'Unable to load provider applications.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadApplications();
  }, []);

  const handleCycleStatus = async (row) => {
    if (!isSupabaseConfigured || !supabase || !row?.id) return;
    const currentMeta = STATUS_META[row.status] || STATUS_META.provider_pending;
    const nextStatus = currentMeta.nextStatus;
    setUpdatingId(row.id);
    try {
      const { error } = await supabase
        .from('enquiries')
        .update({ status: nextStatus })
        .eq('id', row.id);
      if (error) throw error;
      setApplications((prev) =>
        prev.map((item) => (item.id === row.id ? { ...item, status: nextStatus } : item))
      );
      const nextMeta = STATUS_META[nextStatus];
      onToast?.('success', `Status updated to ${nextMeta?.label || nextStatus}.`);
    } catch (err) {
      onToast?.('error', err.message || 'Failed to update status.');
    } finally {
      setUpdatingId(null);
    }
  };

  const stats = useMemo(() => {
    let pending = 0;
    let contacted = 0;
    let onboarded = 0;
    applications.forEach((row) => {
      if (row.status === 'provider_onboarded') onboarded += 1;
      else if (row.status === 'provider_contacted') contacted += 1;
      else pending += 1;
    });
    return { total: applications.length, pending, contacted, onboarded };
  }, [applications]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return applications.filter((row) => {
      if (statusFilter !== 'all' && row.status !== statusFilter) return false;
      if (q) {
        const d = parseProviderDetails(row);
        const hay = `${d.providerName} ${d.contactPerson} ${d.email} ${d.phone} ${d.providerType} ${d.city} ${d.accreditation} ${d.message}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [applications, search, statusFilter]);

  return (
    <div className="space-y-6 text-left">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-black text-white flex items-center gap-2">
            <Building2 className="w-5 h-5 text-purple-400" />
            <span>Provider Partnership Applications</span>
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Labs, imaging centers, nursing agencies, pharmacies, and clinics applying via the For Providers page.
          </p>
        </div>

        <button
          type="button"
          onClick={loadApplications}
          className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-bold text-slate-200 inline-flex items-center gap-1.5 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4">
          <div className="text-[11px] font-bold text-slate-400 uppercase">Total Applications</div>
          <div className="text-2xl font-black text-white mt-1">{stats.total}</div>
        </div>
        <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4">
          <div className="text-[11px] font-bold text-amber-400 uppercase">Pending Review</div>
          <div className="text-2xl font-black text-amber-300 mt-1">{stats.pending}</div>
        </div>
        <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4">
          <div className="text-[11px] font-bold text-sky-400 uppercase">Contacted</div>
          <div className="text-2xl font-black text-sky-300 mt-1">{stats.contacted}</div>
        </div>
        <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4">
          <div className="text-[11px] font-bold text-emerald-400 uppercase">Onboarded</div>
          <div className="text-2xl font-black text-emerald-300 mt-1">{stats.onboarded}</div>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-900/80 border border-slate-800 rounded-2xl p-4">
        <div className="relative flex-1 min-w-[220px] max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search facility, contact, email, city, category..."
            className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-purple-500"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {[
            { id: 'all', label: 'All' },
            { id: 'provider_pending', label: 'Pending' },
            { id: 'provider_contacted', label: 'Contacted' },
            { id: 'provider_onboarded', label: 'Onboarded' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                statusFilter === tab.id
                  ? 'bg-purple-600 text-white'
                  : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Applications List */}
      <div className="bg-slate-900/90 border border-slate-800 rounded-2xl overflow-hidden">
        {loading ? (
          <div className="p-10 text-center text-xs text-slate-400">Loading provider applications...</div>
        ) : filtered.length === 0 ? (
          <div className="p-10 text-center text-xs text-slate-400">
            No provider applications found matching your filter.
          </div>
        ) : (
          <div className="divide-y divide-slate-800">
            {filtered.map((row) => {
              const d = parseProviderDetails(row);
              const meta = STATUS_META[row.status] || STATUS_META.provider_pending;
              const dateStr = row.created_at
                ? new Date(row.created_at).toLocaleString('en-IN', {
                    day: '2-digit',
                    month: 'short',
                    year: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit',
                  })
                : '—';

              return (
                <div key={row.id} className="p-5 hover:bg-slate-800/40 transition-colors space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-sm font-bold text-white">{d.providerName}</h3>
                        <span className="px-2 py-0.5 rounded bg-purple-500/20 text-purple-300 border border-purple-500/30 text-[10px] font-bold uppercase">
                          {d.providerType}
                        </span>
                        {d.accreditation && d.accreditation !== '—' && (
                          <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-300 border border-slate-700 text-[10px] font-semibold inline-flex items-center gap-1">
                            <ShieldCheck className="w-3 h-3 text-emerald-400" />
                            {d.accreditation}
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-slate-400">
                        Contact: <span className="text-slate-200 font-semibold">{d.contactPerson}</span> • Submitted {dateStr}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold inline-flex items-center gap-1 ${meta.badgeClass}`}>
                        {row.status === 'provider_onboarded' ? (
                          <CheckCircle2 className="w-3 h-3" />
                        ) : (
                          <Clock className="w-3 h-3" />
                        )}
                        {meta.label}
                      </span>

                      <button
                        type="button"
                        disabled={updatingId === row.id}
                        onClick={() => handleCycleStatus(row)}
                        className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-purple-600 border border-slate-700 hover:border-purple-500 text-[11px] font-bold text-slate-200 hover:text-white transition-colors cursor-pointer disabled:opacity-50"
                      >
                        {updatingId === row.id ? 'Updating...' : meta.nextLabel}
                      </button>

                      {d.phone && d.phone !== '—' && (
                        <button
                          type="button"
                          onClick={() =>
                            openWhatsAppToNumber(
                              d.phone,
                              `Hello ${d.contactPerson !== '—' ? d.contactPerson : ''}, thank you for applying to partner with Health Express on behalf of ${d.providerName}.`
                            )
                          }
                          className="px-3 py-1.5 rounded-lg bg-emerald-600/20 hover:bg-emerald-600 border border-emerald-500/30 text-[11px] font-bold text-emerald-300 hover:text-white inline-flex items-center gap-1 transition-colors cursor-pointer"
                        >
                          <MessageSquare className="w-3 h-3" />
                          <span>WhatsApp</span>
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-x-6 gap-y-1.5 text-xs text-slate-300">
                    <span className="inline-flex items-center gap-1.5">
                      <Phone className="w-3.5 h-3.5 text-slate-400" />
                      {d.phone}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <Mail className="w-3.5 h-3.5 text-slate-400" />
                      {d.email}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-slate-400" />
                      {d.city}
                    </span>
                  </div>

                  {d.message && (
                    <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800 text-xs text-slate-300 leading-relaxed">
                      {d.message}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
