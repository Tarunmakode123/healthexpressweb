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
} from 'lucide-react';
import {
  DISPATCH_TABS,
  fetchAdminDispatchData,
  syncMissingCollectionJobs,
  assignPhlebotomistToJob,
  filterDispatchJobs,
  isPhlebotomistAssignable,
  summarizeDispatchState,
  subscribeAdminDispatch,
} from '../../services/dispatchService';
import { unsubscribeChannel } from '../../services/realtimeService';

function getJobStatusBadge(status = '') {
  const s = String(status || '').toUpperCase();
  if (s === 'PENDING_ASSIGNMENT' || s === 'REASSIGNMENT_REQUIRED') {
    return 'bg-amber-100 text-amber-900 border-amber-200';
  }
  if (['ASSIGNED', 'ACCEPTED', 'EN_ROUTE', 'ARRIVED'].includes(s)) {
    return 'bg-sky-100 text-sky-900 border-sky-200';
  }
  if (['OTP_VERIFIED', 'SAMPLE_COLLECTED', 'HANDED_OVER'].includes(s)) {
    return 'bg-purple-100 text-purple-900 border-purple-200';
  }
  if (['LAB_RECEIVED', 'COMPLETED'].includes(s)) {
    return 'bg-emerald-100 text-emerald-900 border-emerald-200';
  }
  return 'bg-rose-100 text-rose-900 border-rose-200';
}

function getPhlebStatusBadge(status = '') {
  const s = String(status || '').toUpperCase();
  if (s === 'AVAILABLE') return 'bg-emerald-100 text-emerald-800 border-emerald-200';
  if (s === 'BUSY') return 'bg-sky-100 text-sky-800 border-sky-200';
  if (s === 'ON_BREAK') return 'bg-amber-100 text-amber-800 border-amber-200';
  return 'bg-slate-100 text-slate-600 border-slate-200';
}

export default function AdminDispatchPanel() {
  const [jobs, setJobs] = useState([]);
  const [phlebotomists, setPhlebotomists] = useState([]);
  const [unqueuedOrders, setUnqueuedOrders] = useState([]);
  const [activeTab, setActiveTab] = useState(DISPATCH_TABS.PENDING);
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
      const data = await fetchAdminDispatchData();
      setJobs(data.jobs);
      setPhlebotomists(data.phlebotomists);
      setUnqueuedOrders(data.unqueuedOrders);
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err.message || 'Failed to load dispatch data.',
      });
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDispatchData();
    const channel = subscribeAdminDispatch(() => {
      loadDispatchData();
    });
    return () => {
      if (channel) unsubscribeChannel(channel);
    };
  }, [loadDispatchData]);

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

  const summary = summarizeDispatchState(jobs, phlebotomists);
  const filteredJobs = filterDispatchJobs(jobs, activeTab, searchQuery);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white rounded-3xl border border-slate-200 p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 shadow-xs">
        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-purple-900 text-white flex items-center justify-center shadow-xs">
            <Truck className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-lg font-extrabold text-slate-900">
              Dispatch & Phlebotomist Assignment
            </h2>
            <p className="text-xs text-slate-500 font-medium">
              Assign home-collection orders to online phlebotomists and track live field progress
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleSyncOrders}
            disabled={isSyncing}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-extrabold cursor-pointer disabled:opacity-50"
          >
            <Sparkles className="w-4 h-4" />
            <span>
              {isSyncing
                ? 'Syncing...'
                : unqueuedOrders.length > 0
                ? `Sync ${unqueuedOrders.length} Missing Order(s)`
                : 'Sync Orders to Dispatch'}
            </span>
          </button>

          <button
            type="button"
            onClick={loadDispatchData}
            disabled={isLoading}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-extrabold text-slate-700 cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* KPI Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <p className="text-xs font-bold text-slate-500">Pending Assignment</p>
          <p className="text-2xl font-black text-amber-600 mt-1">{summary.pending}</p>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <p className="text-xs font-bold text-slate-500">Active in Field</p>
          <p className="text-2xl font-black text-sky-600 mt-1">{summary.active}</p>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <p className="text-xs font-bold text-slate-500">Completed / Lab Received</p>
          <p className="text-2xl font-black text-emerald-600 mt-1">{summary.completed}</p>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <p className="text-xs font-bold text-slate-500">Online Phlebotomists</p>
          <p className="text-2xl font-black text-purple-800 mt-1">
            {summary.onlinePhlebs}{' '}
            <span className="text-xs font-bold text-slate-400">/ {summary.totalPhlebs}</span>
          </p>
        </div>
      </div>

      {feedback && (
        <div
          className={`p-4 rounded-2xl border flex items-center gap-3 text-xs font-bold ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-rose-50 border-rose-200 text-rose-900'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Main Split: Jobs Queue + Phlebotomist Fleet */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        {/* Left 2 cols: Collection Jobs Queue */}
        <div className="xl:col-span-2 bg-white rounded-3xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50/70">
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              {[
                { id: DISPATCH_TABS.PENDING, label: `Pending (${summary.pending})` },
                { id: DISPATCH_TABS.ACTIVE, label: `Active (${summary.active})` },
                { id: DISPATCH_TABS.COMPLETED, label: `Completed (${summary.completed})` },
                { id: DISPATCH_TABS.ALL, label: `All (${jobs.length})` },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setActiveTab(t.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-extrabold whitespace-nowrap cursor-pointer ${
                    activeTab === t.id
                      ? 'bg-purple-900 text-white'
                      : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search order, job, patient..."
                className="pl-9 pr-3 py-1.5 rounded-xl border border-slate-200 text-xs text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-purple-500 w-full sm:w-56"
              />
            </div>
          </div>

          <div className="divide-y divide-slate-100 max-h-[600px] overflow-y-auto">
            {isLoading ? (
              <div className="p-6 space-y-3">
                {[1, 2, 3].map((n) => (
                  <div key={n} className="h-24 rounded-2xl bg-slate-100 animate-pulse" />
                ))}
              </div>
            ) : filteredJobs.length === 0 ? (
              <div className="py-12 px-6 text-center text-slate-500 text-xs">
                No collection jobs in this view.
                {unqueuedOrders.length > 0 && (
                  <div className="mt-2 font-bold text-amber-700">
                    {unqueuedOrders.length} pending order(s) found — click “Sync Missing Order(s)” above.
                  </div>
                )}
              </div>
            ) : (
              filteredJobs.map((job) => {
                const isCompleted = ['LAB_RECEIVED', 'COMPLETED', 'CANCELLED'].includes(
                  String(job.status || '').toUpperCase()
                );
                return (
                  <div key={job.id} className="p-5 hover:bg-slate-50/60 transition-colors space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-black text-slate-900">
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
                            <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-[10px] font-extrabold uppercase">
                              {job.order.payment_method} • {job.order.payment_status}
                            </span>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
                          <span className="font-bold text-slate-800">
                            {job.patient?.full_name || 'Patient'}
                          </span>
                          {job.patient?.phone && (
                            <span className="inline-flex items-center gap-1">
                              <Phone className="w-3 h-3 text-slate-400" />
                              {job.patient.phone}
                            </span>
                          )}
                          <span className="inline-flex items-center gap-1">
                            <Clock className="w-3 h-3 text-slate-400" />
                            {job.scheduled_date} • {job.scheduled_slot}
                          </span>
                        </div>

                        {(job.special_instructions || job.order?.delivery_address) && (
                          <p className="text-xs text-slate-500 flex items-start gap-1.5">
                            <MapPin className="w-3.5 h-3.5 text-purple-600 shrink-0 mt-0.5" />
                            <span>
                              {job.special_instructions || job.order?.delivery_address} ({job.city})
                            </span>
                          </p>
                        )}
                      </div>

                      <div className="flex flex-col items-end gap-2">
                        {job.phlebotomist ? (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-purple-50 border border-purple-200 text-purple-900 text-xs font-extrabold">
                            <UserCheck className="w-3.5 h-3.5 text-purple-700" />
                            {job.phlebotomist.full_name}
                          </span>
                        ) : (
                          <span className="text-xs font-bold text-amber-700">Unassigned</span>
                        )}

                        {!isCompleted && (
                          <button
                            type="button"
                            onClick={() => openAssignModal(job)}
                            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-purple-900 hover:bg-purple-800 text-white text-xs font-extrabold cursor-pointer shadow-2xs"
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
                        )}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Right col: Live Phlebotomist Fleet */}
        <div className="bg-white rounded-3xl border border-slate-200 shadow-xs overflow-hidden h-fit">
          <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/70">
            <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
              <Users className="w-4 h-4 text-purple-700" />
              <span>Phlebotomist Fleet ({phlebotomists.length})</span>
            </h3>
          </div>
          <div className="divide-y divide-slate-100 max-h-[540px] overflow-y-auto">
            {phlebotomists.length === 0 ? (
              <p className="p-6 text-xs text-slate-500 text-center">No phlebotomists registered.</p>
            ) : (
              phlebotomists.map((p) => (
                <div key={p.id} className="p-4 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-extrabold text-slate-900 truncate">{p.full_name}</p>
                    <p className="text-[11px] text-slate-500">
                      {p.employee_code} • {p.city || 'Bengaluru'}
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

      {/* Assign Phlebotomist Modal */}
      {assignModalJob && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl w-full max-w-md overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-black text-slate-900">Assign Phlebotomist</h3>
                <p className="text-xs text-slate-500">
                  {assignModalJob.order?.order_code || assignModalJob.job_code} •{' '}
                  {assignModalJob.patient?.full_name}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAssignModalJob(null)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleAssignSubmit} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-extrabold text-slate-700 mb-1.5">
                  Select Phlebotomist *
                </label>
                <select
                  required
                  value={selectedPhlebId}
                  onChange={(e) => setSelectedPhlebId(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-purple-500"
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
                <p className="text-[11px] text-slate-500 mt-1.5">
                  Note: Phlebotomists must switch their status to <strong>Online</strong> in{' '}
                  <code>/phlebotomist</code> to receive assignments.
                </p>
              </div>

              {assignModalJob.phlebotomist_id && (
                <div>
                  <label className="block text-xs font-extrabold text-slate-700 mb-1.5">
                    Reassignment Reason (Optional)
                  </label>
                  <input
                    type="text"
                    value={assignReason}
                    onChange={(e) => setAssignReason(e.target.value)}
                    placeholder="e.g., Closer to patient pincode"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-purple-500"
                  />
                </div>
              )}

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setAssignModalJob(null)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isAssigning || !selectedPhlebId}
                  className="px-5 py-2 rounded-xl bg-purple-900 hover:bg-purple-800 text-white text-xs font-extrabold disabled:opacity-50 cursor-pointer"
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
