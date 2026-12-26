import React, { useState, useEffect, useCallback } from 'react';
import {
  Users,
  Plus,
  RefreshCw,
  Search,
  Copy,
  Check,
  Phone,
  Mail,
  MapPin,
  Edit3,
  Power,
  Trash2,
  X,
  CheckCircle2,
  AlertCircle,
  Truck,
} from 'lucide-react';
import { supabase, isSupabaseConfigured } from '../../lib/supabase';
import {
  fetchAdminDispatchData,
  createAdminPhlebotomist,
  updateAdminPhlebotomist,
  togglePhlebotomistActive,
  subscribeAdminDispatch,
} from '../../services/dispatchService';
import { unsubscribeChannel } from '../../services/realtimeService';

function getAvailabilityBadge(status = '') {
  const s = String(status || '').toUpperCase();
  if (s === 'AVAILABLE') return 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40';
  if (s === 'BUSY') return 'bg-sky-500/20 text-sky-300 border-sky-500/40';
  if (s === 'ON_BREAK') return 'bg-amber-500/20 text-amber-300 border-amber-500/40';
  return 'bg-slate-700 text-slate-300 border-slate-600';
}

const EMPTY_FORM = {
  fullName: '',
  phone: '',
  email: '',
  employeeCode: '',
  activeCity: 'Bengaluru',
  vehicleType: 'TWO_WHEELER',
  vehicleNumber: '',
  maxActiveJobs: 5,
  notes: '',
};

export default function AdminPhlebotomistsPanel({ onCountChange }) {
  const [phlebotomists, setPhlebotomists] = useState([]);
  const [jobs, setJobs] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [feedback, setFeedback] = useState(null);
  const [copiedLink, setCopiedLink] = useState(false);

  // Add / Edit modal state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingPhleb, setEditingPhleb] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [modalError, setModalError] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const loadData = useCallback(async () => {
    setIsLoading(true);
    try {
      const data = await fetchAdminDispatchData();
      setPhlebotomists(data.phlebotomists);
      setJobs(data.jobs);
      if (typeof onCountChange === 'function') {
        onCountChange(data.phlebotomists.length);
      }
    } catch (err) {
      setFeedback({ type: 'error', text: err.message || 'Could not load phlebotomists.' });
    } finally {
      setIsLoading(false);
    }
  }, [onCountChange]);

  useEffect(() => {
    loadData();
    const channel = subscribeAdminDispatch(() => {
      loadData();
    });
    return () => {
      if (channel) unsubscribeChannel(channel);
    };
  }, [loadData]);

  const handleCopyPortalLink = () => {
    const portalUrl = `${window.location.origin}/phlebotomist`;
    navigator.clipboard?.writeText(portalUrl);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };

  const openAddModal = () => {
    setEditingPhleb(null);
    setForm(EMPTY_FORM);
    setModalError('');
    setIsModalOpen(true);
  };

  const openEditModal = (phleb) => {
    setEditingPhleb(phleb);
    setModalError('');
    setForm({
      fullName: phleb.full_name || '',
      phone: phleb.phone || '',
      email: phleb.email || '',
      employeeCode: phleb.employee_code || '',
      activeCity: phleb.active_city || phleb.city || 'Bengaluru',
      vehicleType: phleb.vehicle_type || 'TWO_WHEELER',
      vehicleNumber: phleb.vehicle_number || '',
      maxActiveJobs: phleb.max_active_jobs || 5,
      notes: phleb.notes || '',
    });
    setIsModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setModalError('');
    setFeedback(null);

    if (!editingPhleb) {
      const inputDigits = String(form.phone || '').replace(/\D/g, '').slice(-10);
      const inputEmail = String(form.email || '').trim().toLowerCase();
      const duplicate = phlebotomists.find((p) => {
        const pDigits = String(p.phone || '').replace(/\D/g, '').slice(-10);
        const pEmail = String(p.email || '').trim().toLowerCase();
        return (inputDigits && pDigits === inputDigits) || (inputEmail && pEmail === inputEmail);
      });
      if (duplicate) {
        setModalError(
          `A phlebotomist with this phone number or email is already registered (${duplicate.full_name} • ${duplicate.employee_code}). Please use a different phone number and email.`
        );
        return;
      }
    }

    setIsSaving(true);
    try {
      if (editingPhleb) {
        await updateAdminPhlebotomist(editingPhleb.id, form);
        setFeedback({ type: 'success', text: `Updated ${form.fullName} successfully.` });
      } else {
        const created = await createAdminPhlebotomist(form);
        setFeedback({
          type: 'success',
          text: `Added ${created?.full_name || form.fullName}${created?.employee_code ? ` (${created.employee_code})` : ''}. They can now log in via OTP at /phlebotomist.`,
        });
      }
      setIsModalOpen(false);
      await loadData();
    } catch (err) {
      const msg = err.message || 'Could not save phlebotomist.';
      setModalError(msg);
      setFeedback({ type: 'error', text: msg });
    } finally {
      setIsSaving(false);
    }
  };

  const handleToggleActive = async (phleb) => {
    try {
      await togglePhlebotomistActive(phleb.id, !phleb.is_active);
      setPhlebotomists((prev) =>
        prev.map((p) => (p.id === phleb.id ? { ...p, is_active: !p.is_active } : p))
      );
    } catch (err) {
      setFeedback({ type: 'error', text: err.message || 'Failed to update status.' });
    }
  };

  const handleDeletePhlebotomist = async (phleb) => {
    if (!phleb?.id || !isSupabaseConfigured || !supabase) return;
    if (!window.confirm(`Delete phlebotomist "${phleb.full_name}"? If they have past jobs, disable them instead.`)) return;
    try {
      const { error } = await supabase.from('phlebotomists').delete().eq('id', phleb.id);
      if (error) throw error;
      setPhlebotomists((prev) => prev.filter((p) => p.id !== phleb.id));
      setFeedback({ type: 'success', text: `Deleted ${phleb.full_name}.` });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err.message?.includes('foreign key')
          ? `Cannot delete ${phleb.full_name} because they have historical jobs. Use the Disable button instead.`
          : err.message || 'Failed to delete phlebotomist.'
      });
    }
  };

  const activeJobsByPhleb = jobs.reduce((acc, job) => {
    if (
      job.phlebotomist_id &&
      ['ASSIGNED', 'ACCEPTED', 'EN_ROUTE', 'ARRIVED', 'IN_PROGRESS', 'SAMPLE_COLLECTED', 'HANDED_OVER'].includes(
        String(job.status || '').toUpperCase()
      )
    ) {
      acc[job.phlebotomist_id] = (acc[job.phlebotomist_id] || 0) + 1;
    }
    return acc;
  }, {});

  const completedJobsByPhleb = jobs.reduce((acc, job) => {
    if (
      job.phlebotomist_id &&
      ['LAB_RECEIVED', 'COMPLETED'].includes(String(job.status || '').toUpperCase())
    ) {
      acc[job.phlebotomist_id] = (acc[job.phlebotomist_id] || 0) + 1;
    }
    return acc;
  }, {});

  const codCollectedByPhleb = jobs.reduce((acc, job) => {
    if (
      job.phlebotomist_id &&
      String(job.order?.payment_method || '').toUpperCase() === 'COD' &&
      ['SAMPLE_COLLECTED', 'HANDED_OVER', 'LAB_RECEIVED', 'COMPLETED'].includes(
        String(job.status || '').toUpperCase()
      )
    ) {
      acc[job.phlebotomist_id] = (acc[job.phlebotomist_id] || 0) + Number(job.order?.total_amount || 0);
    }
    return acc;
  }, {});

  const q = searchQuery.trim().toLowerCase();
  const filtered = phlebotomists.filter((p) => {
    if (!q) return true;
    return [p.full_name, p.employee_code, p.phone, p.email, p.active_city]
      .filter(Boolean)
      .join(' ')
      .toLowerCase()
      .includes(q);
  });

  const onlineCount = phlebotomists.filter(
    (p) => p.is_active !== false && ['AVAILABLE', 'BUSY'].includes(String(p.availability_status || '').toUpperCase())
  ).length;
  const availableCount = phlebotomists.filter(
    (p) => p.is_active !== false && String(p.availability_status || '').toUpperCase() === 'AVAILABLE'
  ).length;
  const inactiveCount = phlebotomists.filter((p) => p.is_active === false).length;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-slate-800/80 rounded-3xl border border-slate-700/80 p-6 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 shadow-xl">
        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-purple-700 text-white flex items-center justify-center shadow-md">
            <Users className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-lg font-extrabold text-white">Phlebotomist Directory & Onboarding</h2>
            <p className="text-xs text-slate-400 font-medium">
              Add field phlebotomists, manage active status, and share their partner portal link
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleCopyPortalLink}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-slate-700 bg-slate-900 hover:bg-slate-700 text-xs font-extrabold text-slate-200 cursor-pointer"
          >
            {copiedLink ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4 text-purple-400" />}
            <span>{copiedLink ? 'Copied /phlebotomist Link!' : 'Copy Partner Portal Link'}</span>
          </button>

          <button
            type="button"
            onClick={openAddModal}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-purple-700 hover:bg-purple-600 text-white text-xs font-extrabold cursor-pointer shadow-sm"
          >
            <Plus className="w-4 h-4" />
            <span>Add Phlebotomist</span>
          </button>

          <button
            type="button"
            onClick={loadData}
            disabled={isLoading}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-slate-700 bg-slate-900 hover:bg-slate-700 text-xs font-extrabold text-slate-200 cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-slate-800/80 rounded-2xl border border-slate-700/80 p-4 shadow-md">
          <p className="text-xs font-bold text-slate-400">Total Phlebotomists</p>
          <p className="text-2xl font-black text-white mt-1">{phlebotomists.length}</p>
        </div>
        <div className="bg-slate-800/80 rounded-2xl border border-slate-700/80 p-4 shadow-md">
          <p className="text-xs font-bold text-slate-400">Available Now</p>
          <p className="text-2xl font-black text-emerald-400 mt-1">{availableCount}</p>
        </div>
        <div className="bg-slate-800/80 rounded-2xl border border-slate-700/80 p-4 shadow-md">
          <p className="text-xs font-bold text-slate-400">Active / On Duty</p>
          <p className="text-2xl font-black text-sky-400 mt-1">{onlineCount}</p>
        </div>
        <div className="bg-slate-800/80 rounded-2xl border border-slate-700/80 p-4 shadow-md">
          <p className="text-xs font-bold text-slate-400">Inactive / Disabled</p>
          <p className="text-2xl font-black text-slate-400 mt-1">{inactiveCount}</p>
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

      {/* Directory List */}
      <div className="bg-slate-800/80 rounded-3xl border border-slate-700/80 shadow-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-700/80 bg-slate-900/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h3 className="text-sm font-extrabold text-white">
            Registered Field Specialists ({filtered.length})
          </h3>
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search name, code, phone, city..."
              className="pl-9 pr-3 py-1.5 rounded-xl border border-slate-700 text-xs text-white placeholder-slate-400 bg-slate-900 focus:outline-none focus:ring-2 focus:ring-purple-500 w-full sm:w-64"
            />
          </div>
        </div>

        <div className="divide-y divide-slate-700/70">
          {isLoading ? (
            <div className="p-6 space-y-3">
              {[1, 2].map((n) => (
                <div key={n} className="h-20 rounded-2xl bg-slate-900/70 animate-pulse" />
              ))}
            </div>
          ) : filtered.length === 0 ? (
            <div className="py-12 px-6 text-center text-slate-400 text-xs">
              No phlebotomists found. Click <strong className="text-white">+ Add Phlebotomist</strong> to onboard one.
            </div>
          ) : (
            filtered.map((p) => {
              const activeJobCount = activeJobsByPhleb[p.id] || 0;
              const completedJobCount = completedJobsByPhleb[p.id] || 0;
              const codTotal = codCollectedByPhleb[p.id] || 0;
              return (
                <div key={p.id} className="p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 hover:bg-slate-900/40 transition-colors">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-black text-white">{p.full_name}</span>
                      <span className="px-2 py-0.5 rounded-md bg-purple-500/20 text-purple-300 border border-purple-500/40 text-[10px] font-extrabold">
                        {p.employee_code}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold border ${getAvailabilityBadge(
                          p.availability_status
                        )}`}
                      >
                        {p.availability_status}
                      </span>
                      {p.is_active === false && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-rose-500/20 text-rose-300 border border-rose-500/40">
                          DISABLED
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-4 text-xs text-slate-300">
                      {p.phone && (
                        <span className="inline-flex items-center gap-1">
                          <Phone className="w-3.5 h-3.5 text-slate-400" />
                          {p.phone}
                        </span>
                      )}
                      {p.email && (
                        <span className="inline-flex items-center gap-1 text-slate-400">
                          <Mail className="w-3.5 h-3.5 text-slate-400" />
                          {p.email}
                        </span>
                      )}
                      <span className="inline-flex items-center gap-1 text-slate-400">
                        <MapPin className="w-3.5 h-3.5 text-purple-400" />
                        {p.active_city || 'Bengaluru'}
                      </span>
                      <span className="inline-flex items-center gap-1 text-slate-400">
                        <Truck className="w-3.5 h-3.5 text-slate-400" />
                        {p.vehicle_type || 'TWO_WHEELER'} {p.vehicle_number ? `(${p.vehicle_number})` : ''}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <span className="px-3 py-1 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs font-bold text-emerald-300">
                      ✓ {completedJobCount} completed
                    </span>
                    {codTotal > 0 && (
                      <span className="px-3 py-1 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs font-bold text-amber-300">
                        ₹{codTotal.toLocaleString('en-IN')} COD
                      </span>
                    )}
                    <span className="px-3 py-1 rounded-xl bg-slate-900 border border-slate-700 text-xs font-bold text-slate-300">
                      {activeJobCount} / {p.max_active_jobs || 5} active jobs
                    </span>

                    <button
                      type="button"
                      onClick={() => openEditModal(p)}
                      className="p-2 rounded-xl border border-slate-700 bg-slate-900 hover:bg-slate-700 text-slate-300 cursor-pointer"
                      title="Edit Phlebotomist"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>

                    <button
                      type="button"
                      onClick={() => handleToggleActive(p)}
                      className={`p-2 rounded-xl border cursor-pointer ${
                        p.is_active !== false
                          ? 'border-emerald-500/40 bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500/30'
                          : 'border-rose-500/40 bg-rose-500/20 text-rose-300 hover:bg-rose-500/30'
                      }`}
                      title={p.is_active !== false ? 'Disable Phlebotomist' : 'Enable Phlebotomist'}
                    >
                      <Power className="w-4 h-4" />
                    </button>

                    <button
                      type="button"
                      onClick={() => handleDeletePhlebotomist(p)}
                      className="p-2 rounded-xl border border-slate-700 bg-slate-900 hover:bg-rose-900/60 text-rose-400 cursor-pointer"
                      title="Delete Phlebotomist"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Add / Edit Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-slate-900 rounded-3xl border border-slate-700 shadow-2xl w-full max-w-lg overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between">
              <h3 className="text-sm font-black text-white">
                {editingPhleb ? `Edit ${editingPhleb.full_name}` : 'Add New Phlebotomist'}
              </h3>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="p-6 space-y-4">
              {modalError && (
                <div className="p-3 rounded-xl border border-rose-700/70 bg-rose-950/70 text-rose-200 text-xs font-bold flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                  <span>{modalError}</span>
                </div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-extrabold text-slate-300 mb-1">Full Name *</label>
                  <input
                    type="text"
                    required
                    value={form.fullName}
                    onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                    placeholder="e.g., Rahul Sharma"
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-700 bg-slate-800 text-white text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-extrabold text-slate-300 mb-1">
                    Employee Code {!editingPhleb && '(Auto if blank)'}
                  </label>
                  <input
                    type="text"
                    disabled={Boolean(editingPhleb)}
                    value={form.employeeCode}
                    onChange={(e) => setForm({ ...form, employeeCode: e.target.value.toUpperCase() })}
                    placeholder="PH-002"
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-700 bg-slate-800 text-white text-sm uppercase disabled:opacity-50"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-extrabold text-slate-300 mb-1">Phone (for OTP Login) *</label>
                  <input
                    type="tel"
                    required
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                    placeholder="+919876543210"
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-700 bg-slate-800 text-white text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-extrabold text-slate-300 mb-1">Email *</label>
                  <input
                    type="email"
                    required
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                    placeholder="rahul@healthexpress.care"
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-700 bg-slate-800 text-white text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-extrabold text-slate-300 mb-1">Active City *</label>
                  <input
                    type="text"
                    required
                    value={form.activeCity}
                    onChange={(e) => setForm({ ...form, activeCity: e.target.value })}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-700 bg-slate-800 text-white text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-extrabold text-slate-300 mb-1">Vehicle Type</label>
                  <select
                    value={form.vehicleType}
                    onChange={(e) => setForm({ ...form, vehicleType: e.target.value })}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-700 bg-slate-800 text-white text-sm"
                  >
                    <option value="TWO_WHEELER">Two Wheeler</option>
                    <option value="FOUR_WHEELER">Four Wheeler</option>
                    <option value="BICYCLE">Bicycle</option>
                    <option value="PUBLIC_TRANSIT">Public Transit</option>
                    <option value="OTHER">Other</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-extrabold text-slate-300 mb-1">Max Active Jobs</label>
                  <input
                    type="number"
                    min={1}
                    max={20}
                    value={form.maxActiveJobs}
                    onChange={(e) => setForm({ ...form, maxActiveJobs: e.target.value })}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-700 bg-slate-800 text-white text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-extrabold text-slate-300 mb-1">Vehicle Number (Optional)</label>
                <input
                  type="text"
                  value={form.vehicleNumber}
                  onChange={(e) => setForm({ ...form, vehicleNumber: e.target.value.toUpperCase() })}
                  placeholder="KA-01-AB-1234"
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-700 bg-slate-800 text-white text-sm uppercase"
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-700 text-xs font-bold text-slate-300 hover:bg-slate-800 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="px-5 py-2 rounded-xl bg-purple-700 hover:bg-purple-600 text-white text-xs font-extrabold disabled:opacity-50 cursor-pointer"
                >
                  {isSaving ? 'Saving...' : editingPhleb ? 'Save Changes' : 'Create Phlebotomist'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
