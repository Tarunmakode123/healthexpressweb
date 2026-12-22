import React, { useState, useEffect, useCallback } from 'react';
import {
  UserCheck, Building2, RefreshCw, CheckCircle2, XCircle,
  AlertTriangle, Clock, FileText, ExternalLink, X, MapPin, Phone, Mail
} from 'lucide-react';
import {
  fetchAdminDriverApplications,
  fetchAdminVendorApplications,
  reviewDriverApplication,
  reviewVendorApplication,
  getPartnerDocumentSignedUrl
} from '../../services/onboardingService';

const STATUS_FILTERS = ['PENDING', 'APPROVED', 'REJECTED', 'ALL'];

export default function AdminOnboardingReviewPanel({ onToast }) {
  const [activeSubTab, setActiveSubTab] = useState('drivers');
  const [statusFilter, setStatusFilter] = useState('PENDING');
  const [driverApps, setDriverApps] = useState([]);
  const [vendorApps, setVendorApps] = useState([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState(null);
  const [migrationPending, setMigrationPending] = useState(false);

  const [busyId, setBusyId] = useState(null);
  const [rejectModal, setRejectModal] = useState(null); // { type: 'driver'|'vendor', app }
  const [rejectReason, setRejectReason] = useState('');

  const notify = useCallback((type, msg) => {
    if (onToast) onToast(type, msg);
  }, [onToast]);

  const loadData = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    const [dRes, vRes] = await Promise.all([
      fetchAdminDriverApplications(statusFilter),
      fetchAdminVendorApplications(statusFilter)
    ]);

    if (!dRes.success) {
      setMigrationPending(Boolean(dRes.migrationPending));
      setErrorMsg(dRes.error);
    } else if (!vRes.success) {
      setMigrationPending(Boolean(vRes.migrationPending));
      setErrorMsg(vRes.error);
    } else {
      setMigrationPending(false);
    }

    setDriverApps(dRes.applications || []);
    setVendorApps(vRes.applications || []);
    setLoading(false);
  }, [statusFilter]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleOpenDoc = async (path) => {
    const res = await getPartnerDocumentSignedUrl(path);
    if (res.success && res.url) {
      window.open(res.url, '_blank', 'noopener,noreferrer');
    } else {
      notify('error', res.error || 'Could not open document.');
    }
  };

  const handleApprove = async (type, app) => {
    setBusyId(app.id);
    const res = type === 'driver'
      ? await reviewDriverApplication({ applicationId: app.id, decision: 'APPROVED' })
      : await reviewVendorApplication({ applicationId: app.id, decision: 'APPROVED' });
    setBusyId(null);

    if (res.success) {
      notify('success', `${type === 'driver' ? app.full_name : app.business_name} approved & provisioned!`);
      loadData();
    } else {
      notify('error', res.error || 'Approval failed.');
    }
  };

  const handleConfirmReject = async (e) => {
    e.preventDefault();
    if (!rejectModal || !rejectReason.trim()) return;
    const { type, app } = rejectModal;
    setBusyId(app.id);
    const res = type === 'driver'
      ? await reviewDriverApplication({ applicationId: app.id, decision: 'REJECTED', rejectionReason: rejectReason.trim() })
      : await reviewVendorApplication({ applicationId: app.id, decision: 'REJECTED', rejectionReason: rejectReason.trim() });
    setBusyId(null);

    if (res.success) {
      notify('success', 'Application rejected and applicant notified.');
      setRejectModal(null);
      setRejectReason('');
      loadData();
    } else {
      notify('error', res.error || 'Rejection failed.');
    }
  };

  const activeList = activeSubTab === 'drivers' ? driverApps : vendorApps;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-slate-900 border border-slate-800 rounded-2xl p-5">
        <div>
          <h2 className="text-lg font-bold text-white flex items-center gap-2">
            <UserCheck className="w-5 h-5 text-purple-400" />
            <span>Onboarding Review Queue (Drivers & Vendors)</span>
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Review submitted applications, inspect private KYC documents via signed URLs, and Accept or Reject with automated applicant notifications.
          </p>
        </div>
        <button
          type="button"
          onClick={loadData}
          className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold flex items-center gap-1.5 border border-slate-700 cursor-pointer w-fit"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {errorMsg && (
        <div className={`rounded-2xl border p-4 flex items-start gap-3 ${migrationPending ? 'bg-amber-950/40 border-amber-500/40 text-amber-200' : 'bg-rose-950/40 border-rose-500/40 text-rose-200'}`}>
          <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
          <div className="text-xs space-y-1">
            <p className="font-bold">{migrationPending ? 'SQL Migration Required' : 'Error'}</p>
            <p>{errorMsg}</p>
          </div>
        </div>
      )}

      {/* Subtabs + Status Filter */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveSubTab('drivers')}
            className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer border ${
              activeSubTab === 'drivers'
                ? 'bg-purple-600 text-white border-purple-500'
                : 'bg-slate-900 text-slate-300 border-slate-800 hover:border-slate-700'
            }`}
          >
            <UserCheck className="w-3.5 h-3.5" />
            <span>Phlebotomist / Driver Apps ({driverApps.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveSubTab('vendors')}
            className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer border ${
              activeSubTab === 'vendors'
                ? 'bg-purple-600 text-white border-purple-500'
                : 'bg-slate-900 text-slate-300 border-slate-800 hover:border-slate-700'
            }`}
          >
            <Building2 className="w-3.5 h-3.5" />
            <span>Vendor / Partner Apps ({vendorApps.length})</span>
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          {STATUS_FILTERS.map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer border ${
                statusFilter === st
                  ? 'bg-slate-100 text-slate-900 border-slate-100'
                  : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-white'
              }`}
            >
              {st}
            </button>
          ))}
        </div>
      </div>

      {/* List */}
      {loading ? (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-8 text-center text-xs text-slate-400">
          Loading applications...
        </div>
      ) : activeList.length === 0 ? (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-10 text-center text-xs text-slate-400">
          No {statusFilter === 'ALL' ? '' : statusFilter.toLowerCase()} {activeSubTab === 'drivers' ? 'driver' : 'vendor'} applications found.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {activeList.map((app) => {
            const isDriver = activeSubTab === 'drivers';
            const title = isDriver ? app.full_name : app.business_name;
            const docs = app.doc_paths && typeof app.doc_paths === 'object' ? Object.entries(app.doc_paths) : [];
            return (
              <div key={app.id} className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-white">{title}</h3>
                    <p className="text-[11px] text-purple-300 font-medium">
                      {isDriver ? `${app.qualification} • ${app.experience_years} yrs • ${app.vehicle_type}` : `${app.vendor_type} • ${app.accreditation}`}
                    </p>
                  </div>
                  <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border inline-flex items-center gap-1 ${
                    app.status === 'APPROVED'
                      ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                      : app.status === 'REJECTED'
                      ? 'bg-rose-500/15 text-rose-300 border-rose-500/30'
                      : 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                  }`}>
                    {app.status === 'APPROVED' ? <CheckCircle2 className="w-3 h-3" /> : app.status === 'REJECTED' ? <XCircle className="w-3 h-3" /> : <Clock className="w-3 h-3" />}
                    {app.status}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] text-slate-300">
                  <div className="flex items-center gap-1.5"><Phone className="w-3.5 h-3.5 text-slate-500" /> {app.phone_e164}</div>
                  <div className="flex items-center gap-1.5 truncate"><Mail className="w-3.5 h-3.5 text-slate-500" /> {app.email}</div>
                  <div className="flex items-center gap-1.5"><MapPin className="w-3.5 h-3.5 text-slate-500" /> {app.city}</div>
                  {isDriver && Array.isArray(app.pincodes) && app.pincodes.length > 0 && (
                    <div className="text-slate-400 truncate">Pincodes: {app.pincodes.join(', ')}</div>
                  )}
                  {!isDriver && (
                    <div className="text-slate-400">Collection: {app.collection_model}</div>
                  )}
                </div>

                {docs.length > 0 && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    {docs.map(([key, path]) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() => handleOpenDoc(path)}
                        className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-purple-300 border border-slate-700 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <FileText className="w-3 h-3" />
                        <span>{key}</span>
                        <ExternalLink className="w-3 h-3" />
                      </button>
                    ))}
                  </div>
                )}

                {app.status === 'REJECTED' && app.rejection_reason && (
                  <div className="p-2.5 rounded-xl bg-rose-950/40 border border-rose-500/30 text-[11px] text-rose-200">
                    <strong>Rejection Reason:</strong> {app.rejection_reason}
                  </div>
                )}

                {app.status === 'PENDING' && (
                  <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-800">
                    <button
                      type="button"
                      disabled={busyId === app.id}
                      onClick={() => { setRejectModal({ type: isDriver ? 'driver' : 'vendor', app }); setRejectReason(''); }}
                      className="px-3.5 py-1.5 rounded-xl bg-rose-950/60 hover:bg-rose-900/80 text-rose-300 border border-rose-500/30 text-xs font-bold cursor-pointer disabled:opacity-50"
                    >
                      Reject
                    </button>
                    <button
                      type="button"
                      disabled={busyId === app.id}
                      onClick={() => handleApprove(isDriver ? 'driver' : 'vendor', app)}
                      className="px-4 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                    >
                      {busyId === app.id ? 'Processing...' : 'Approve & Activate'}
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Reject Modal */}
      {rejectModal && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <form onSubmit={handleConfirmReject} className="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-md p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="text-sm font-bold text-white">Reject Application</h3>
              <button type="button" onClick={() => setRejectModal(null)} className="text-slate-400 hover:text-white cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-2 text-xs">
              <label className="block font-semibold text-slate-300">Mandatory Rejection Reason *</label>
              <textarea
                rows={3}
                required
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                placeholder="Explain why the application is rejected (sent to applicant)..."
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white focus:outline-none focus:border-rose-500"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setRejectModal(null)} className="px-3.5 py-2 rounded-xl bg-slate-800 text-slate-300 text-xs font-semibold cursor-pointer">
                Cancel
              </button>
              <button type="submit" disabled={!rejectReason.trim() || busyId} className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer">
                Confirm Reject
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
