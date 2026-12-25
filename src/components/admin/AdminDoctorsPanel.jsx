import React, { useState, useEffect, useCallback } from 'react';
import {
  Stethoscope, Plus, Pencil, Trash2, RefreshCw, AlertTriangle,
  Search, X, Save, Power, Upload
} from 'lucide-react';
import {
  fetchAdminDoctors,
  upsertAdminDoctor,
  deleteAdminDoctor
} from '../../services/cmsService';
import { ConfirmDialog, MediaUploadInput } from './AdminUiKit';
import BulkImportModal from './BulkImportModal';
import CustomFieldsEditor from './CustomFieldsEditor';

const EMPTY_DOCTOR_FORM = {
  id: null,
  slug: '',
  name: '',
  initials: '',
  image: '',
  designation: '',
  degree: '',
  startingPrice: 499,
  modes: 'Video, Audio, Chat',
  availability: 'Appointment Required',
  rating: '4.9',
  experience: '5+ Years',
  languages: 'English, Hindi',
  bio: '',
  conditionsTreated: '',
  education: '',
  consultationIncludes: '',
  displayOrder: 100,
  isActive: true
};

export default function AdminDoctorsPanel({ onToast }) {
  const [doctors, setDoctors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [migrationPending, setMigrationPending] = useState(false);
  const [search, setSearch] = useState('');

  const [showModal, setShowModal] = useState(false);
  const [form, setForm] = useState(EMPTY_DOCTOR_FORM);
  const [saving, setSaving] = useState(false);
  const [confirmDeleteDoc, setConfirmDeleteDoc] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [showBulkImport, setShowBulkImport] = useState(false);

  const notify = useCallback((type, msg) => {
    if (onToast) onToast(type, msg);
  }, [onToast]);

  const loadDoctors = useCallback(async () => {
    setLoading(true);
    const res = await fetchAdminDoctors();
    if (res.success) {
      setMigrationPending(false);
      setDoctors(res.doctors || []);
    } else {
      setMigrationPending(Boolean(res.migrationPending));
      setDoctors([]);
      if (!res.migrationPending) {
        notify('error', res.error || 'Failed to load doctors.');
      }
    }
    setLoading(false);
  }, [notify]);

  useEffect(() => {
    loadDoctors();
  }, [loadDoctors]);

  const handleOpenCreate = () => {
    setForm({ ...EMPTY_DOCTOR_FORM, displayOrder: doctors.length + 1 });
    setShowModal(true);
  };

  const handleOpenEdit = (doc) => {
    setForm({
      id: doc.id,
      slug: doc.slug || '',
      name: doc.name || '',
      initials: doc.initials || '',
      image: doc.image || '',
      designation: doc.designation || '',
      degree: doc.degree || '',
      startingPrice: doc.startingPrice ?? 499,
      modes: Array.isArray(doc.modes) ? doc.modes.join(', ') : 'Video, Audio',
      availability: doc.availability || 'Appointment Required',
      rating: doc.rating || '4.9',
      experience: doc.experience || '5+ Years',
      languages: Array.isArray(doc.languages) ? doc.languages.join(', ') : 'English, Hindi',
      bio: doc.bio || '',
      conditionsTreated: Array.isArray(doc.conditionsTreated) ? doc.conditionsTreated.join(', ') : '',
      education: Array.isArray(doc.education) ? doc.education.join('\n') : '',
      consultationIncludes: Array.isArray(doc.consultationIncludes) ? doc.consultationIncludes.join('\n') : '',
      customFields: doc.customFields || {},
      displayOrder: doc.displayOrder ?? 100,
      isActive: doc.isActive !== false
    });
    setShowModal(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    const res = await upsertAdminDoctor(form);
    setSaving(false);
    if (res.success) {
      notify('success', form.id ? 'Doctor profile updated.' : 'Doctor added to Telemedicine.');
      setShowModal(false);
      await loadDoctors();
    } else {
      notify('error', res.error || 'Could not save doctor.');
    }
  };

  const handleToggleActive = async (doc) => {
    const res = await upsertAdminDoctor({ ...doc, isActive: !doc.isActive });
    if (res.success) {
      notify('success', `${doc.name} ${!doc.isActive ? 'activated' : 'hidden'}.`);
      await loadDoctors();
    } else {
      notify('error', res.error || 'Status update failed.');
    }
  };

  const handleDelete = async () => {
    if (!confirmDeleteDoc) return;
    setDeleting(true);
    const res = await deleteAdminDoctor(confirmDeleteDoc.id);
    setDeleting(false);
    if (res.success) {
      notify('success', `Deleted ${confirmDeleteDoc.name}.`);
      setConfirmDeleteDoc(null);
      await loadDoctors();
    } else {
      notify('error', res.error || 'Delete failed.');
    }
  };

  const filtered = doctors.filter((d) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      (d.name || '').toLowerCase().includes(q) ||
      (d.designation || '').toLowerCase().includes(q) ||
      (d.degree || '').toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-slate-900 border border-slate-800 p-5 rounded-2xl">
        <div>
          <h2 className="text-lg font-black text-white flex items-center gap-2">
            <Stethoscope className="w-5 h-5 text-purple-400" />
            <span>Telemedicine Doctors Manager</span>
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Add, edit, price, or hide specialists shown on the Telemedicine page.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={loadDoctors}
            className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={() => setShowBulkImport(true)}
            className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-purple-200 border border-slate-700 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Bulk CSV</span>
          </button>
          <button
            type="button"
            onClick={handleOpenCreate}
            className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Doctor</span>
          </button>
        </div>
      </div>

      {migrationPending && (
        <div className="p-4 rounded-2xl bg-amber-950/50 border border-amber-500/40 text-amber-200 text-xs flex items-start gap-3">
          <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
          <div>
            <div className="font-bold">SQL Migration Required</div>
            <p className="text-amber-300/90 mt-0.5">
              Run <code>supabase/migrations/20261226_dynamic_doctors.sql</code> in Supabase SQL Editor to manage doctors dynamically.
            </p>
          </div>
        </div>
      )}

      <div className="relative max-w-md">
        <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search doctors by name, specialty, or degree..."
          className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs text-slate-200 placeholder:text-slate-500 focus:outline-none focus:border-purple-500"
        />
      </div>

      {loading ? (
        <div className="p-10 text-center text-xs text-slate-400 bg-slate-900 border border-slate-800 rounded-2xl">
          Loading doctors...
        </div>
      ) : filtered.length === 0 ? (
        <div className="p-10 text-center text-xs text-slate-400 bg-slate-900 border border-slate-800 rounded-2xl">
          No doctors found.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filtered.map((doc) => (
            <div
              key={doc.id || doc.slug}
              className="bg-slate-900 border border-slate-800 rounded-2xl p-4 flex flex-col justify-between gap-4"
            >
              <div className="flex items-start gap-3">
                {doc.image ? (
                  <img
                    src={doc.image}
                    alt={doc.name}
                    className="w-12 h-12 rounded-full object-cover border border-slate-700 shrink-0"
                  />
                ) : (
                  <div className="w-12 h-12 rounded-full bg-purple-700 text-white font-bold text-xs flex items-center justify-center shrink-0">
                    {doc.initials}
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-bold text-white truncate">{doc.name}</h3>
                    {!doc.isActive && (
                      <span className="px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-300 text-[10px] font-bold">
                        Hidden
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] font-semibold text-purple-300">{doc.designation}</div>
                  <div className="text-[11px] text-slate-400 truncate">{doc.degree}</div>
                </div>
              </div>

              <div className="flex items-center justify-between text-xs border-t border-slate-800 pt-3">
                <div>
                  <span className="font-extrabold text-emerald-400">₹{doc.startingPrice}</span>
                  <span className="text-[10px] text-slate-400 ml-1">• {doc.modes?.join(', ')}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleToggleActive(doc)}
                    className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
                    title={doc.isActive ? 'Hide doctor' : 'Show doctor'}
                  >
                    <Power className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleOpenEdit(doc)}
                    className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
                    title="Edit doctor"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteDoc(doc)}
                    className="p-1.5 rounded-lg bg-slate-800 hover:bg-rose-900/60 text-rose-400 cursor-pointer"
                    title="Delete doctor"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Modal: Create / Edit Doctor */}
      {showModal && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleSave}
            className="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-2xl p-6 space-y-4 shadow-2xl max-h-[88vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="text-base font-bold text-white">
                {form.id ? `Edit ${form.name}` : 'Add Telemedicine Doctor'}
              </h3>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="p-1.5 rounded-lg bg-slate-800 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block text-slate-400 mb-1 font-semibold">Full Name *</label>
                <input
                  type="text"
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="Dr. Ananya Sharma"
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white"
                />
              </div>
              <div>
                <label className="block text-slate-400 mb-1 font-semibold">URL Slug (auto if blank)</label>
                <input
                  type="text"
                  value={form.slug}
                  onChange={(e) => setForm({ ...form, slug: e.target.value })}
                  placeholder="dr-ananya-sharma"
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white"
                />
              </div>
              <div>
                <label className="block text-slate-400 mb-1 font-semibold">Specialty / Designation *</label>
                <input
                  type="text"
                  required
                  value={form.designation}
                  onChange={(e) => setForm({ ...form, designation: e.target.value })}
                  placeholder="General Physician"
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white"
                />
              </div>
              <div>
                <label className="block text-slate-400 mb-1 font-semibold">Degrees *</label>
                <input
                  type="text"
                  required
                  value={form.degree}
                  onChange={(e) => setForm({ ...form, degree: e.target.value })}
                  placeholder="MBBS, MD - General Medicine"
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white"
                />
              </div>
              <div>
                <label className="block text-slate-400 mb-1 font-semibold">Consultation Fee (₹) *</label>
                <input
                  type="number"
                  required
                  min="0"
                  value={form.startingPrice}
                  onChange={(e) => setForm({ ...form, startingPrice: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white"
                />
              </div>
              <div>
                <label className="block text-slate-400 mb-1 font-semibold">Experience</label>
                <input
                  type="text"
                  value={form.experience}
                  onChange={(e) => setForm({ ...form, experience: e.target.value })}
                  placeholder="10+ Years"
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white"
                />
              </div>
              <div>
                <label className="block text-slate-400 mb-1 font-semibold">Modes (comma-separated)</label>
                <input
                  type="text"
                  value={form.modes}
                  onChange={(e) => setForm({ ...form, modes: e.target.value })}
                  placeholder="Video, Audio, Chat"
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white"
                />
              </div>
              <div>
                <label className="block text-slate-400 mb-1 font-semibold">Languages (comma-separated)</label>
                <input
                  type="text"
                  value={form.languages}
                  onChange={(e) => setForm({ ...form, languages: e.target.value })}
                  placeholder="English, Hindi, Kannada"
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white"
                />
              </div>
              <div className="sm:col-span-2">
                <MediaUploadInput
                  label="Doctor Portrait Image"
                  value={form.image}
                  onChange={(url) => setForm({ ...form, image: url })}
                  folder="doctors"
                  placeholder="Upload portrait or paste URL..."
                  onToast={notify}
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-slate-400 mb-1 font-semibold">Doctor Bio</label>
                <textarea
                  rows={3}
                  value={form.bio}
                  onChange={(e) => setForm({ ...form, bio: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-slate-400 mb-1 font-semibold">Conditions Treated (comma-separated)</label>
                <input
                  type="text"
                  value={form.conditionsTreated}
                  onChange={(e) => setForm({ ...form, conditionsTreated: e.target.value })}
                  placeholder="Fever, Diabetes, Hypertension"
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white"
                />
              </div>
              <div>
                <label className="block text-slate-400 mb-1 font-semibold">Education (one per line)</label>
                <textarea
                  rows={3}
                  value={form.education}
                  onChange={(e) => setForm({ ...form, education: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white"
                />
              </div>
              <div>
                <label className="block text-slate-400 mb-1 font-semibold">Consultation Includes (one per line)</label>
                <textarea
                  rows={3}
                  value={form.consultationIncludes}
                  onChange={(e) => setForm({ ...form, consultationIncludes: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white"
                />
              </div>
              <div className="sm:col-span-2">
                <CustomFieldsEditor
                  entityType="doctors"
                  value={form.customFields || {}}
                  onChange={(cf) => setForm({ ...form, customFields: cf })}
                />
              </div>
            </div>

            <div className="flex items-center justify-between pt-3 border-t border-slate-800">
              <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.isActive}
                  onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
                  className="rounded accent-purple-500"
                />
                <span>Visible on Telemedicine Page</span>
              </label>

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{saving ? 'Saving...' : 'Save Doctor'}</span>
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(confirmDeleteDoc)}
        title="Remove Doctor Profile"
        message={`Are you sure you want to delete "${confirmDeleteDoc?.name}" from Telemedicine?`}
        confirmLabel="Delete Doctor"
        loading={deleting}
        onConfirm={handleDelete}
        onCancel={() => setConfirmDeleteDoc(null)}
      />

      <BulkImportModal
        open={showBulkImport}
        entityType="doctors"
        onClose={() => setShowBulkImport(false)}
        onSuccess={loadDoctors}
        onToast={notify}
      />
    </div>
  );
}
