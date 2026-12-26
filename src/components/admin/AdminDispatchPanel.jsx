import React, { useState, useEffect, useCallback } from 'react';
import {
  Truck,
  UserCheck,
  RefreshCw,
  Search,
  MapPin,
  Clock,
  Phone,
  CheckCircle2,
  AlertCircle,
  Users,
  X,
  ArrowRightLeft,
  Sparkles,
  Navigation,
  TestTube2,
} from 'lucide-react';
import FleetMapPanel from './FleetMapPanel';
import SampleAuditPanel from './SampleAuditPanel';
import {
  DISPATCH_TABS,
  fetchPaginatedDispatchJobs,
  syncMissingCollectionJobs,
  assignPhlebotomistToJob,
  isPhlebotomistAssignable,
  subscribeAdminDispatch,
} from '../../services/dispatchService';
import { unsubscribeChannel } from '../../services/realtimeService';

function getJobStatusBadge(status = '') {
  const s = String(status || '').toUpperCase();
  if (s === 'PENDING_ASSIGNMENT' || s === 'REASSIGNMENT_REQUIRED' || s === 'RESCHEDULED') {
    return 'bg-amber-500/20 text-amber-300 border-amber-500/40';
  }
  if (['ASSIGNED', 'ACCEPTED', 'EN_ROUTE', 'ARRIVED', 'IN_PROGRESS'].includes(s)) {
    return 'bg-sky-500/20 text-sky-300 border-sky-500/40';
  }
  if (['OTP_VERIFIED', 'SAMPLE_COLLECTED', 'HANDED_OVER'].includes(s)) {
    return 'bg-purple-500/20 text-purple-300 border-purple-500/40';
  }
  if (['LAB_RECEIVED', 'COMPLETED'].includes(s)) {
    return 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40';
  }
  return 'bg-rose-500/20 text-rose-300 border-rose-500/40';
}

function getPhlebStatusBadge(status = '') {
  const s = String(status || '').toUpperCase();
  if (s === 'AVAILABLE') return 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40';
  if (s === 'BUSY') return 'bg-sky-500/20 text-sky-300 border-sky-500/40';
  if (s === 'ON_BREAK') return 'bg-amber-500/20 text-amber-300 border-amber-500/40';
  return 'bg-slate-700 text-slate-300 border-slate-600';
}

const PAGE_SIZE = 25;

export default function AdminDispatchPanel() {
  const [jobs, setJobs] = useState([]);
  const [phlebotomists, setPhlebotomists] = useState([]);
  const [counts, setCounts] = useState({ pending: 0, active: 0, completed: 0, all: 0 });
  const [totalCount, setTotalCount] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const [cityFilter, setCityFilter] = useState('ALL');
  const [activeTab, setActiveTab] = useState(DISPATCH_TABS.PENDING);
  const [dispatchView, setDispatchView] = useState('queue'); // 'queue' | 'fleet_gps' | 'sample_audit'
  const [searchQuery, setSearchQuery] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [isSyncing, setIsSyncing] = useState(false);
  const [feedback, setFeedback] = useState(null);

  // Assignment modal state
  const [assignModalJob, setAssignModalJob] = useState(null);
  const [selectedPhlebId, setSelectedPhlebId] = useState('');
  const [assignReason, setAssignReason] = useState('');
  const [isAssigning, setIsAssigning] = useState(false);

  const loadDispatchData = useCallback(async () => {
    setIsLoading(true);
    try {
      const data = await fetchPaginatedDispatchJobs({
        page: currentPage,
        pageSize: PAGE_SIZE,
        tab: activeTab,
        search: searchQuery,
        city: cityFilter,
      });
      setJobs(data.jobs);
      setTotalCount(data.totalCount);
      setPhlebotomists(data.phlebotomists);
      setCounts(data.counts);
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err.message || 'Failed to load dispatch data.',
      });
    } finally {
      setIsLoading(false);
    }
  }, [currentPage, activeTab, searchQuery, cityFilter]);

  useEffect(() => {
    loadDispatchData();
    const channel = subscribeAdminDispatch(() => {
      loadDispatchData();
    }, cityFilter);
    return () => {
      if (channel) unsubscribeChannel(channel);
    };
  }, [loadDispatchData, cityFilter]);

  const handleSyncOrders = async () => {
    setIsSyncing(true);
    setFeedback(null);
    try {
      const count = await syncMissingCollectionJobs();
      setFeedback({
        type: 'success',
        text:
          count > 0
            ? `Synced ${count} order(s) into the Dispatch Queue.`
            : 'All eligible orders are already in the Dispatch Queue.',
      });
      await loadDispatchData();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err.message || 'Could not sync orders. Ensure the auto-collection-job SQL migration has been run.',
      });
    } finally {
      setIsSyncing(false);
    }
  };

  const openAssignModal = (job) => {
    setAssignModalJob(job);
    const firstAssignable = phlebotomists.find((p) => isPhlebotomistAssignable(p));
    setSelectedPhlebId(job.phlebotomist_id || firstAssignable?.id || '');
    setAssignReason('');
  };

  const handleAssignSubmit = async (e) => {
    e.preventDefault();
    if (!assignModalJob || !selectedPhlebId) return;
    setIsAssigning(true);
    setFeedback(null);
    try {
      await assignPhlebotomistToJob({
        jobId: assignModalJob.id,
        phlebotomistId: selectedPhlebId,
        reason: assignReason || null,
      });
      setFeedback({
        type: 'success',
        text: `Assigned job ${assignModalJob.job_code} successfully. Phlebotomist Portal & Customer Tracking updated live.`,
      });
      setAssignModalJob(null);
      await loadDispatchData();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err.message || 'Failed to assign phlebotomist.',
      });
    } finally {
      setIsAssigning(false);
    }
  };

  const handleAutoAssignJob = async (job) => {
    const assignable = phlebotomists.filter((p) => isPhlebotomistAssignable(p));
    if (assignable.length === 0) {
      setFeedback({ type: 'error', text: 'No active online phlebotomists available for auto-assignment.' });
      return;
    }

    const jobCity = String(job.city || '').trim().toLowerCase();
    const sorted = [...assignable].sort((a, b) => {
      const aSameCity = jobCity && String(a.active_city || '').trim().toLowerCase() === jobCity ? 0 : 1;
      const bSameCity = jobCity && String(b.active_city || '').trim().toLowerCase() === jobCity ? 0 : 1;
      if (aSameCity !== bSameCity) return aSameCity - bSameCity;
      const aLoad = Number(a.active_jobs_count || 0);
      const bLoad = Number(b.active_jobs_count || 0);
      return aLoad - bLoad;
    });

    const best = sorted[0];
    setIsAssigning(true);
    setFeedback(null);
    try {
      await assignPhlebotomistToJob(job.id, best.id);
      setFeedback({
        type: 'success',
        text: `Auto-assigned job ${job.job_code || job.order?.order_code || ''} to ${best.full_name} (${best.active_city || 'Bengaluru'}).`,
      });
      await loadDispatchData();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err.message || 'Auto-assignment failed.',
      });
    } finally {
      setIsAssigning(false);
    }
  };

  const onlinePhlebs = phlebotomists.filter((p) => isPhlebotomistAssignable(p)).length;
  const summary = {
    pending: counts.pending,
    active: counts.active,
    completed: counts.completed,
    all: counts.all,
    onlinePhlebs,
    totalPhlebs: phlebotomists.length,
  };
  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));
  const filteredJobs = jobs;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-slate-800/80 rounded-3xl border border-slate-700/80 p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 shadow-xl">
        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-purple-700 text-white flex items-center justify-center shadow-md">
            <Truck className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-lg font-extrabold text-white">
              Home Collections & Phlebotomist Assignment
            </h2>
            <p className="text-xs text-slate-400 font-medium">
              Assign home-collection orders to online phlebotomists and track live field progress
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleSyncOrders}
            disabled={isSyncing}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-extrabold cursor-pointer disabled:opacity-50"
          >
            <Sparkles className="w-4 h-4" />
            <span>{isSyncing ? 'Syncing...' : 'Sync Orders to Queue'}</span>
          </button>

          <button
            type="button"
            onClick={loadDispatchData}
            disabled={isLoading}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-slate-700 bg-slate-900 hover:bg-slate-700 text-xs font-extrabold text-slate-200 cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* KPI Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-slate-800/80 rounded-2xl border border-slate-700/80 p-4 shadow-md">
          <p className="text-xs font-bold text-slate-400">Pending Assignment</p>
          <p className="text-2xl font-black text-amber-400 mt-1">{summary.pending}</p>
        </div>
        <div className="bg-slate-800/80 rounded-2xl border border-slate-700/80 p-4 shadow-md">
          <p className="text-xs font-bold text-slate-400">Active in Field</p>
          <p className="text-2xl font-black text-sky-400 mt-1">{summary.active}</p>
        </div>
        <div className="bg-slate-800/80 rounded-2xl border border-slate-700/80 p-4 shadow-md">
          <p className="text-xs font-bold text-slate-400">Completed / Lab Received</p>
          <p className="text-2xl font-black text-emerald-400 mt-1">{summary.completed}</p>
        </div>
        <div className="bg-slate-800/80 rounded-2xl border border-slate-700/80 p-4 shadow-md">
          <p className="text-xs font-bold text-slate-400">Online Phlebotomists</p>
          <p className="text-2xl font-black text-purple-300 mt-1">
            {summary.onlinePhlebs}{' '}
            <span className="text-xs font-bold text-slate-500">/ {summary.totalPhlebs}</span>
          </p>
        </div>
      </div>

      {feedback && (
        <div
          className={`p-4 rounded-2xl border flex items-center gap-3 text-xs font-bold ${
            feedback.type === 'success'
              ? 'bg-emerald-950/60 border-emerald-700/70 text-emerald-200'
              : 'bg-rose-950/60 border-rose-700/70 text-rose-200'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Dispatch Sub-Views: Queue | Live Fleet GPS | Sample Barcode Audit */}
      <div className="flex flex-wrap items-center gap-2 bg-slate-900/70 p-2 rounded-2xl border border-slate-800">
        {[
          { id: 'queue', label: 'Collection Queue & Assignment', icon: Truck },
          { id: 'fleet_gps', label: 'Live Fleet GPS Monitor', icon: Navigation },
          { id: 'sample_audit', label: 'Sample Barcode Audit', icon: TestTube2 },
        ].map((view) => {
          const Icon = view.icon;
          const active = dispatchView === view.id;
          return (
            <button
              key={view.id}
              type="button"
              onClick={() => setDispatchView(view.id)}
              className={`px-4 py-2 rounded-xl text-xs font-extrabold inline-flex items-center gap-2 transition-colors cursor-pointer ${
                active
                  ? 'bg-purple-600 text-white shadow-sm'
                  : 'text-slate-300 hover:bg-slate-800'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{view.label}</span>
            </button>
          );
        })}
      </div>

      {dispatchView === 'fleet_gps' && (
        <div className="bg-slate-900/40 rounded-3xl p-2">
          <FleetMapPanel />
        </div>
      )}

      {dispatchView === 'sample_audit' && (
        <div className="bg-slate-900/40 rounded-3xl p-2">
          <SampleAuditPanel />
        </div>
      )}

      {/* Main Split: Jobs Queue + Phlebotomist Fleet */}
      {dispatchView === 'queue' && (
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        {/* Left 2 cols: Collection Jobs Queue */}
        <div className="xl:col-span-2 bg-slate-800/80 rounded-3xl border border-slate-700/80 shadow-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-700/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-900/60">
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              {[
                { id: DISPATCH_TABS.PENDING, label: `Pending (${summary.pending})` },
                { id: DISPATCH_TABS.ACTIVE, label: `Active (${summary.active})` },
                { id: DISPATCH_TABS.COMPLETED, label: `Completed (${summary.completed})` },
                { id: DISPATCH_TABS.ALL, label: `All (${summary.all})` },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(t.id);
                    setCurrentPage(1);
                  }}
                  className={`px-3 py-1.5 rounded-xl text-xs font-extrabold whitespace-nowrap cursor-pointer ${
                    activeTab === t.id
                      ? 'bg-purple-700 text-white'
                      : 'bg-slate-800 text-slate-300 border border-slate-700 hover:bg-slate-700'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <select
                value={cityFilter}
                onChange={(e) => {
                  setCityFilter(e.target.value);
                  setCurrentPage(1);
                }}
                aria-label="Filter Dispatch by City"
                className="px-3 py-1.5 rounded-xl border border-slate-700 text-xs font-bold text-white bg-slate-900 focus:outline-none focus:ring-2 focus:ring-purple-500"
              >
                <option value="ALL">All Cities</option>
                <option value="Bengaluru">Bengaluru</option>
                <option value="Delhi NCR">Delhi NCR</option>
                <option value="Mumbai">Mumbai</option>
                <option value="Hyderabad">Hyderabad</option>
                <option value="Chennai">Chennai</option>
                <option value="Kolkata">Kolkata</option>
                <option value="Pune">Pune</option>
                <option value="Indore">Indore</option>
              </select>

              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setCurrentPage(1);
                  }}
                  placeholder="Search job code, city, address..."
                  className="pl-9 pr-3 py-1.5 rounded-xl border border-slate-700 text-xs text-white placeholder-slate-400 bg-slate-900 focus:outline-none focus:ring-2 focus:ring-purple-500 w-full sm:w-52"
                />
              </div>
            </div>
          </div>

          <div className="divide-y divide-slate-700/70 max-h-[600px] overflow-y-auto">
            {isLoading ? (
              <div className="p-6 space-y-3">
                {[1, 2, 3].map((n) => (
                  <div key={n} className="h-24 rounded-2xl bg-slate-900/70 animate-pulse" />
                ))}
              </div>
            ) : filteredJobs.length === 0 ? (
              <div className="py-12 px-6 text-center text-slate-400 text-xs">
                No collection jobs in this view.
              </div>
            ) : (
              filteredJobs.map((job) => {
                const isCompleted = ['LAB_RECEIVED', 'COMPLETED', 'CANCELLED'].includes(
                  String(job.status || '').toUpperCase()
                );
                return (
                  <div key={job.id} className="p-5 hover:bg-slate-900/40 transition-colors space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-black text-white">
                            {job.order?.order_code || job.job_code}
                          </span>
                          <span className="text-[11px] font-bold text-slate-400">
                            ({job.job_code})
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold border ${getJobStatusBadge(
                              job.status
                            )}`}
                          >
                            {String(job.status || '').replaceAll('_', ' ')}
                          </span>
                          {job.order?.payment_method && (
                            <span className="px-2 py-0.5 rounded-md bg-slate-900 border border-slate-700 text-slate-300 text-[10px] font-extrabold uppercase">
                              {job.order.payment_method} • {job.order.payment_status}
                            </span>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-3 text-xs text-slate-300">
                          <span className="font-bold text-white">
                            {job.patient?.full_name || 'Patient'}
                          </span>
                          {job.patient?.phone && (
                            <span className="inline-flex items-center gap-1 text-slate-300">
                              <Phone className="w-3 h-3 text-slate-400" />
                              {job.patient.phone}
                            </span>
                          )}
                          <span className="inline-flex items-center gap-1 text-slate-400">
                            <Clock className="w-3 h-3 text-slate-400" />
                            {job.scheduled_date} • {job.scheduled_slot}
                          </span>
                        </div>

                        {(job.special_instructions || job.order?.delivery_address) && (
                          <p className="text-xs text-slate-400 flex items-start gap-1.5">
                            <MapPin className="w-3.5 h-3.5 text-purple-400 shrink-0 mt-0.5" />
                            <span>
                              {job.special_instructions || job.order?.delivery_address} ({job.city})
                            </span>
                          </p>
                        )}
                      </div>

                      <div className="flex flex-col items-end gap-2">
                        {job.phlebotomist ? (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-purple-900/60 border border-purple-700/70 text-purple-200 text-xs font-extrabold">
                            <UserCheck className="w-3.5 h-3.5 text-purple-300" />
                            {job.phlebotomist.full_name}
                          </span>
                        ) : (
                          <span className="text-xs font-bold text-amber-400">Unassigned</span>
                        )}

                        {!isCompleted && (
                          <div className="flex flex-wrap items-center justify-end gap-1.5">
                            {!job.phlebotomist && (
                              <button
                                type="button"
                                disabled={isAssigning}
                                onClick={() => handleAutoAssignJob(job)}
                                title="Automatically pick the nearest / least-busy available phlebotomist"
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold cursor-pointer shadow-sm disabled:opacity-50"
                              >
                                <Sparkles className="w-3.5 h-3.5" />
                                <span>Auto-Assign</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => openAssignModal(job)}
                              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-purple-700 hover:bg-purple-600 text-white text-xs font-extrabold cursor-pointer shadow-sm"
                            >
                              {job.phlebotomist ? (
                                <>
                                  <ArrowRightLeft className="w-3.5 h-3.5" />
                                  <span>Reassign</span>
                                </>
                              ) : (
                                <>
                                  <UserCheck className="w-3.5 h-3.5" />
                                  <span>Assign Phlebotomist</span>
                                </>
                              )}
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {totalCount > PAGE_SIZE && (
            <div className="px-5 py-3.5 border-t border-slate-700/80 bg-slate-900/60 flex items-center justify-between gap-3 text-xs">
              <span className="text-slate-400 font-semibold">
                Page <strong className="text-white">{currentPage}</strong> of{' '}
                <strong className="text-white">{totalPages}</strong> ({totalCount} jobs)
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={currentPage <= 1 || isLoading}
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  className="px-3 py-1.5 rounded-xl border border-slate-700 bg-slate-800 text-slate-200 font-bold disabled:opacity-40 cursor-pointer hover:bg-slate-700"
                >
                  Previous
                </button>
                <button
                  type="button"
                  disabled={currentPage >= totalPages || isLoading}
                  onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                  className="px-3 py-1.5 rounded-xl border border-slate-700 bg-slate-800 text-slate-200 font-bold disabled:opacity-40 cursor-pointer hover:bg-slate-700"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Right col: Live Phlebotomist Fleet */}
        <div className="bg-slate-800/80 rounded-3xl border border-slate-700/80 shadow-xl overflow-hidden h-fit">
          <div className="px-5 py-4 border-b border-slate-700/80 flex items-center justify-between bg-slate-900/60">
            <h3 className="text-sm font-extrabold text-white flex items-center gap-2">
              <Users className="w-4 h-4 text-purple-400" />
              <span>Phlebotomist Fleet ({phlebotomists.length})</span>
            </h3>
          </div>
          <div className="divide-y divide-slate-700/70 max-h-[540px] overflow-y-auto">
            {phlebotomists.length === 0 ? (
              <p className="p-6 text-xs text-slate-400 text-center">No phlebotomists registered.</p>
            ) : (
              phlebotomists.map((p) => (
                <div key={p.id} className="p-4 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-extrabold text-white truncate">{p.full_name}</p>
                    <p className="text-[11px] text-slate-400">
                      {p.employee_code} • {p.active_city || p.city || 'Bengaluru'}
                    </p>
                  </div>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold border shrink-0 ${getPhlebStatusBadge(
                      p.availability_status
                    )}`}
                  >
                    {p.availability_status}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
      )}

      {/* Assign Phlebotomist Modal */}
      {assignModalJob && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-slate-900 rounded-3xl border border-slate-700 shadow-2xl w-full max-w-md overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-black text-white">Assign Phlebotomist</h3>
                <p className="text-xs text-slate-400">
                  {assignModalJob.order?.order_code || assignModalJob.job_code} •{' '}
                  {assignModalJob.patient?.full_name}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAssignModalJob(null)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleAssignSubmit} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-extrabold text-slate-300 mb-1.5">
                  Select Phlebotomist *
                </label>
                <select
                  required
                  value={selectedPhlebId}
                  onChange={(e) => setSelectedPhlebId(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-700 text-sm text-white bg-slate-800 focus:outline-none focus:ring-2 focus:ring-purple-500"
                >
                  <option value="">-- Choose a phlebotomist --</option>
                  {phlebotomists.map((p) => {
                    const assignable = isPhlebotomistAssignable(p);
                    return (
                      <option key={p.id} value={p.id} disabled={!assignable}>
                        {p.full_name} ({p.availability_status})
                        {!assignable ? ' — Must be Online/Available' : ''}
                      </option>
                    );
                  })}
                </select>
                <p className="text-[11px] text-slate-400 mt-1.5">
                  Note: Phlebotomists must switch their status to <strong className="text-slate-200">Online</strong> in{' '}
                  <code className="text-purple-300">/phlebotomist</code> to receive assignments.
                </p>
              </div>

              {assignModalJob.phlebotomist_id && (
                <div>
                  <label className="block text-xs font-extrabold text-slate-300 mb-1.5">
                    Reassignment Reason (Optional)
                  </label>
                  <input
                    type="text"
                    value={assignReason}
                    onChange={(e) => setAssignReason(e.target.value)}
                    placeholder="e.g., Closer to patient pincode"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-700 text-sm text-white bg-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-purple-500"
                  />
                </div>
              )}

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setAssignModalJob(null)}
                  className="px-4 py-2 rounded-xl border border-slate-700 text-xs font-bold text-slate-300 hover:bg-slate-800 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isAssigning || !selectedPhlebId}
                  className="px-5 py-2 rounded-xl bg-purple-700 hover:bg-purple-600 text-white text-xs font-extrabold disabled:opacity-50 cursor-pointer"
                >
                  {isAssigning ? 'Assigning...' : 'Confirm Assignment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
