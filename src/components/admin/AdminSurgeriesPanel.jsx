import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Activity, Plus, Pencil, Trash2, RefreshCw, AlertTriangle,
  Search, X, Save, Power, Upload
} from 'lucide-react';
import {
  fetchAdminSurgeries,
  upsertAdminSurgery,
  deleteAdminSurgery
} from '../../services/cmsService';
import { POPULAR_SURGERIES_CATEGORIES } from '../../data/surgeries';
import { ConfirmDialog } from './AdminUiKit';
import BulkImportModal from './BulkImportModal';
import CustomFieldsEditor from './CustomFieldsEditor';

const EMPTY_SURGERY_FORM = {
  id: null,
  slug: '',
  name: '',
  category: 'General Surgery',
  priceNotice: 'Custom package estimate based on hospital & insurance',
  description: '',
  whyDone: '',
  preparation: '',
  displayOrder: 100,
  isActive: true
};

export default function AdminSurgeriesPanel({ onToast }) {
  const [surgeries, setSurgeries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [migrationPending, setMigrationPending] = useState(false);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');

  const [showModal, setShowModal] = useState(false);
  const [form, setForm] = useState(EMPTY_SURGERY_FORM);
  const [saving, setSaving] = useState(false);
  const [confirmDeleteSurgery, setConfirmDeleteSurgery] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [showBulkImport, setShowBulkImport] = useState(false);

  const notify = useCallback((type, msg) => {
    if (onToast) onToast(type, msg);
  }, [onToast]);

  const loadSurgeries = useCallback(async () => {
    setLoading(true);
    const res = await fetchAdminSurgeries();
    if (res.success) {
      setMigrationPending(false);
      setSurgeries(res.surgeries || []);
    } else {
      setMigrationPending(Boolean(res.migrationPending));
      setSurgeries([]);
      if (!res.migrationPending) {
        notify('error', res.error || 'Failed to load surgeries.');
      }
    }
    setLoading(false);
  }, [notify]);

  useEffect(() => {
    loadSurgeries();
  }, [loadSurgeries]);

  const categories = useMemo(() => {
    const set = new Set(POPULAR_SURGERIES_CATEGORIES.map((c) => c.category));
    surgeries.forEach((s) => {
      if (s.category) set.add(s.category);
    });
    return Array.from(set);
  }, [surgeries]);

  const handleOpenCreate = () => {
    setForm({ ...EMPTY_SURGERY_FORM, displayOrder: surgeries.length + 1 });
    setShowModal(true);
  };

  const handleOpenEdit = (s) => {
    setForm({
      id: s.id,
      slug: s.slug || '',
      name: s.name || '',
      category: s.category || 'General Surgery',
      priceNotice: s.priceNotice || 'Custom package estimate based on hospital & insurance',
      description: s.description || '',
      whyDone: s.whyDone || '',
      preparation: s.preparation || '',
      customFields: s.customFields || {},
      displayOrder: s.displayOrder ?? 100,
      isActive: s.isActive !== false
    });
    setShowModal(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    const res = await upsertAdminSurgery(form);
    setSaving(false);
    if (res.success) {
      notify('success', form.id ? 'Surgery updated.' : 'Surgery added.');
      setShowModal(false);
      await loadSurgeries();
    } else {
      notify('error', res.error || 'Could not save surgery.');
    }
  };

  const handleToggleActive = async (s) => {
    const res = await upsertAdminSurgery({ ...s, isActive: !s.isActive });
    if (res.success) {
      notify('success', `${s.name} ${!s.isActive ? 'activated' : 'hidden'}.`);
      await loadSurgeries();
    } else {
      notify('error', res.error || 'Status update failed.');
    }
  };

  const handleDelete = async () => {
    if (!confirmDeleteSurgery) return;
    setDeleting(true);
    const res = await deleteAdminSurgery(confirmDeleteSurgery.id);
    setDeleting(false);
    if (res.success) {
      notify('success', `Deleted ${confirmDeleteSurgery.name}.`);
      setConfirmDeleteSurgery(null);
      await loadSurgeries();
    } else {
      notify('error', res.error || 'Delete failed.');
    }
  };

  const filtered = surgeries.filter((s) => {
    if (categoryFilter !== 'ALL' && s.category !== categoryFilter) return false;
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      (s.name || '').toLowerCase().includes(q) ||
      (s.category || '').toLowerCase().includes(q) ||
      (s.slug || '').toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-slate-900 border border-slate-800 p-5 rounded-2xl">
        <div>
          <h2 className="text-lg font-black text-white flex items-center gap-2">
            <Activity className="w-5 h-5 text-purple-400" />
            <span>Surgeries &amp; Procedures Manager</span>
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Manage surgical procedures, categories, clinical descriptions, and visibility.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={loadSurgeries}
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
            <span>Add Surgery</span>
          </button>
        </div>
      </div>

      {migrationPending && (
        <div className="p-4 rounded-2xl bg-amber-950/50 border border-amber-500/40 text-amber-200 text-xs flex items-start gap-3">
          <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
          <div>
            <div className="font-bold">SQL Migration Required</div>
            <p className="text-amber-300/90 mt-0.5">
              Run <code>supabase/migrations/20261226_dynamic_surgeries.sql</code> in Supabase SQL Editor to manage surgeries dynamically.
            </p>
          </div>
        </div>
      )}

      <div className="flex flex-wrap gap-3 items-center">
        <div className="relative flex-1 min-w-[240px] max-w-md">
          <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search surgeries by name or category..."
            className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs text-slate-200 placeholder:text-slate-500 focus:outline-none focus:border-purple-500"
          />
        </div>
        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs text-slate-200"
        >
          <option value="ALL">All Categories ({surgeries.length})</option>
          {categories.map((cat) => (
            <option key={cat} value={cat}>{cat}</option>
          ))}
        </select>
      </div>

      {loading ? (
        <div className="p-10 text-center text-xs text-slate-400 bg-slate-900 border border-slate-800 rounded-2xl">
          Loading surgeries...
        </div>
      ) : filtered.length === 0 ? (
        <div className="p-10 text-center text-xs text-slate-400 bg-slate-900 border border-slate-800 rounded-2xl">
          No surgeries found.
        </div>
      ) : (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden">
          <div className="overflow-x-auto max-h-[560px] overflow-y-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-950/80 text-[10px] uppercase tracking-wider text-slate-400 border-b border-slate-800 sticky top-0">
                <tr>
                  <th className="py-3 px-4">Procedure</th>
                  <th className="py-3 px-4">Category</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {filtered.map((s) => (
                  <tr key={s.id || s.slug} className="hover:bg-slate-800/30">
                    <td className="py-3 px-4">
                      <div className="font-bold text-white">{s.name}</div>
                      <div className="text-[10px] text-slate-400">/surgeries/{s.slug}</div>
                    </td>
                    <td className="py-3 px-4 text-slate-300">{s.category}</td>
                    <td className="py-3 px-4">
                      {s.isActive ? (
                        <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 text-[10px] font-bold">
                          Active
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-300 text-[10px] font-bold">
                          Hidden
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => handleToggleActive(s)}
                        className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 mr-1 cursor-pointer"
                        title={s.isActive ? 'Hide procedure' : 'Show procedure'}
                      >
                        <Power className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleOpenEdit(s)}
                        className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 mr-1 cursor-pointer"
                        title="Edit procedure"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteSurgery(s)}
                        className="p-1.5 rounded-lg bg-slate-800 hover:bg-rose-900/60 text-rose-400 cursor-pointer"
                        title="Delete procedure"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {showModal && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleSave}
            className="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-xl p-6 space-y-4 shadow-2xl max-h-[88vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="text-base font-bold text-white">
                {form.id ? `Edit ${form.name}` : 'Add Surgical Procedure'}
              </h3>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="p-1.5 rounded-lg bg-slate-800 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-400 mb-1 font-semibold">Procedure Name *</label>
                  <input
                    type="text"
                    required
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white"
                  />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1 font-semibold">URL Slug (auto if blank)</label>
                  <input
                    type="text"
                    value={form.slug}
                    onChange={(e) => setForm({ ...form, slug: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-400 mb-1 font-semibold">Category *</label>
                <input
                  type="text"
                  required
                  list="surgery-category-options"
                  value={form.category}
                  onChange={(e) => setForm({ ...form, category: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white"
                />
                <datalist id="surgery-category-options">
                  {categories.map((cat) => (
                    <option key={cat} value={cat} />
                  ))}
                </datalist>
              </div>

              <div>
                <label className="block text-slate-400 mb-1 font-semibold">Price / Package Notice</label>
                <input
                  type="text"
                  value={form.priceNotice}
                  onChange={(e) => setForm({ ...form, priceNotice: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white"
                />
              </div>

              <div>
                <label className="block text-slate-400 mb-1 font-semibold">Overview Description</label>
                <textarea
                  rows={2}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white"
                />
              </div>

              <div>
                <label className="block text-slate-400 mb-1 font-semibold">Why It Is Performed</label>
                <textarea
                  rows={2}
                  value={form.whyDone}
                  onChange={(e) => setForm({ ...form, whyDone: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white"
                />
              </div>

              <div>
                <label className="block text-slate-400 mb-1 font-semibold">Preparation &amp; Recovery Notes</label>
                <textarea
                  rows={2}
                  value={form.preparation}
                  onChange={(e) => setForm({ ...form, preparation: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white"
                />
              </div>

              <CustomFieldsEditor
                entityType="surgeries"
                value={form.customFields || {}}
                onChange={(cf) => setForm({ ...form, customFields: cf })}
              />
            </div>

            <div className="flex items-center justify-between pt-3 border-t border-slate-800">
              <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.isActive}
                  onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
                  className="rounded accent-purple-500"
                />
                <span>Visible on Surgeries Page</span>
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
                  <span>{saving ? 'Saving...' : 'Save Surgery'}</span>
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(confirmDeleteSurgery)}
        title="Remove Surgical Procedure"
        message={`Are you sure you want to delete "${confirmDeleteSurgery?.name}" from Surgeries?`}
        confirmLabel="Delete Surgery"
        loading={deleting}
        onConfirm={handleDelete}
        onCancel={() => setConfirmDeleteSurgery(null)}
      />

      <BulkImportModal
        open={showBulkImport}
        entityType="surgeries"
        onClose={() => setShowBulkImport(false)}
        onSuccess={loadSurgeries}
        onToast={notify}
      />
    </div>
  );
}
