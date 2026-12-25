import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  BookOpen, Plus, Pencil, Trash2, RefreshCw, AlertTriangle,
  Search, X, Save, Power, Upload
} from 'lucide-react';
import {
  fetchAdminArticles,
  upsertAdminArticle,
  deleteAdminArticle
} from '../../services/cmsService';
import { ARTICLE_CATEGORIES } from '../../data/articles';
import { ConfirmDialog, MediaUploadInput, RichTextToolbarEditor } from './AdminUiKit';
import BulkImportModal from './BulkImportModal';
import CustomFieldsEditor from './CustomFieldsEditor';

const EMPTY_ARTICLE_FORM = {
  dbId: null,
  slug: '',
  title: '',
  category: 'Diagnostics',
  author: 'Health Express Editorial Team',
  readTime: '4 min read',
  publishedDate: '',
  image: '',
  relatedTest: '',
  summary: '',
  keyTakeaways: '',
  content: '',
  isFeatured: false,
  isActive: true
};

export default function AdminArticlesPanel({ onToast }) {
  const [articles, setArticles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [migrationPending, setMigrationPending] = useState(false);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [page, setPage] = useState(1);
  const PAGE_SIZE = 25;

  const [showModal, setShowModal] = useState(false);
  const [form, setForm] = useState(EMPTY_ARTICLE_FORM);
  const [saving, setSaving] = useState(false);
  const [confirmDeleteArticle, setConfirmDeleteArticle] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [showBulkImport, setShowBulkImport] = useState(false);

  const notify = useCallback((type, msg) => {
    if (onToast) onToast(type, msg);
  }, [onToast]);

  const loadArticles = useCallback(async () => {
    setLoading(true);
    const res = await fetchAdminArticles();
    setArticles(res.articles || []);
    if (res.success) {
      setMigrationPending(false);
    } else {
      setMigrationPending(Boolean(res.migrationPending));
      if (!res.migrationPending) {
        notify('error', res.error || 'Failed to load articles.');
      }
    }
    setLoading(false);
  }, [notify]);

  useEffect(() => {
    loadArticles();
  }, [loadArticles]);

  const categories = useMemo(() => {
    const set = new Set((ARTICLE_CATEGORIES || []).filter((c) => c !== 'All'));
    articles.forEach((a) => {
      if (a.category) set.add(a.category);
    });
    return Array.from(set);
  }, [articles]);

  const handleOpenCreate = () => {
    setForm({
      ...EMPTY_ARTICLE_FORM,
      publishedDate: new Date().toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })
    });
    setShowModal(true);
  };

  const handleOpenEdit = (a) => {
    setForm({
      dbId: a.dbId || null,
      slug: a.slug || '',
      title: a.title || '',
      category: a.category || 'Diagnostics',
      author: a.author || 'Health Express Editorial Team',
      readTime: a.readTime || '4 min read',
      publishedDate: a.publishedDate || '',
      image: a.image || '',
      relatedTest: a.relatedTest || '',
      summary: a.summary || '',
      keyTakeaways: Array.isArray(a.keyTakeaways) ? a.keyTakeaways.join('\n') : '',
      content: a.content || '',
      customFields: a.customFields || {},
      isFeatured: Boolean(a.isFeatured),
      isActive: a.isActive !== false
    });
    setShowModal(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    const res = await upsertAdminArticle(form);
    setSaving(false);
    if (res.success) {
      notify('success', 'Blog article saved live.');
      setShowModal(false);
      await loadArticles();
    } else {
      notify('error', res.error || 'Could not save article.');
    }
  };

  const handleToggleActive = async (a) => {
    const res = await upsertAdminArticle({ ...a, isActive: !a.isActive });
    if (res.success) {
      notify('success', `"${a.title}" ${!a.isActive ? 'published' : 'hidden'}.`);
      await loadArticles();
    } else {
      notify('error', res.error || 'Status update failed.');
    }
  };

  const handleDeleteDb = async () => {
    if (!confirmDeleteArticle?.dbId) return;
    setDeleting(true);
    const res = await deleteAdminArticle(confirmDeleteArticle.dbId);
    setDeleting(false);
    if (res.success) {
      notify('success', 'Database article removed.');
      setConfirmDeleteArticle(null);
      await loadArticles();
    } else {
      notify('error', res.error || 'Delete failed.');
    }
  };

  const filtered = useMemo(() => {
    return articles.filter((a) => {
      if (categoryFilter !== 'ALL' && a.category !== categoryFilter) return false;
      const q = search.trim().toLowerCase();
      if (!q) return true;
      return (
        (a.title || '').toLowerCase().includes(q) ||
        (a.category || '').toLowerCase().includes(q) ||
        (a.slug || '').toLowerCase().includes(q)
      );
    });
  }, [articles, categoryFilter, search]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageItems = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-slate-900 border border-slate-800 p-5 rounded-2xl">
        <div>
          <h2 className="text-lg font-black text-white flex items-center gap-2">
            <BookOpen className="w-5 h-5 text-purple-400" />
            <span>Health Library &amp; Blogs Manager ({articles.length})</span>
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Publish new articles, edit any existing blog guide, or hide/unhide articles live.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={loadArticles}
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
            <span>Write New Blog</span>
          </button>
        </div>
      </div>

      {migrationPending && (
        <div className="p-4 rounded-2xl bg-amber-950/50 border border-amber-500/40 text-amber-200 text-xs flex items-start gap-3">
          <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
          <div>
            <div className="font-bold">SQL Migration Required</div>
            <p className="text-amber-300/90 mt-0.5">
              Run <code>supabase/migrations/20261226_dynamic_articles.sql</code> in Supabase SQL Editor to save blog changes dynamically.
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
            onChange={(e) => { setSearch(e.target.value); setPage(1); }}
            placeholder="Search blogs by title, category, or slug..."
            className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs text-slate-200 placeholder:text-slate-500 focus:outline-none focus:border-purple-500"
          />
        </div>
        <select
          value={categoryFilter}
          onChange={(e) => { setCategoryFilter(e.target.value); setPage(1); }}
          className="px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs text-slate-200"
        >
          <option value="ALL">All Categories ({articles.length})</option>
          {categories.map((cat) => (
            <option key={cat} value={cat}>{cat}</option>
          ))}
        </select>
      </div>

      <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden">
        <div className="overflow-x-auto max-h-[560px] overflow-y-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-950/80 text-[10px] uppercase tracking-wider text-slate-400 border-b border-slate-800 sticky top-0">
              <tr>
                <th className="py-3 px-4">Article Title</th>
                <th className="py-3 px-4">Category</th>
                <th className="py-3 px-4">Source</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {pageItems.map((a) => (
                <tr key={a.slug} className="hover:bg-slate-800/30">
                  <td className="py-3 px-4 max-w-md">
                    <div className="font-bold text-white line-clamp-1">{a.title}</div>
                    <div className="text-[10px] text-slate-400">/health-library/{a.slug}</div>
                  </td>
                  <td className="py-3 px-4 text-slate-300">{a.category}</td>
                  <td className="py-3 px-4">
                    {a.inDatabase ? (
                      <span className="px-2 py-0.5 rounded-full bg-sky-500/20 text-sky-300 text-[10px] font-semibold">
                        Custom / DB
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded-full bg-slate-800 text-slate-400 text-[10px] font-semibold">
                        Default
                      </span>
                    )}
                  </td>
                  <td className="py-3 px-4">
                    {a.isActive !== false ? (
                      <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 text-[10px] font-bold">
                        Published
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
                      onClick={() => handleToggleActive(a)}
                      className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 mr-1 cursor-pointer"
                      title={a.isActive !== false ? 'Hide blog' : 'Publish blog'}
                    >
                      <Power className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleOpenEdit(a)}
                      className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 mr-1 cursor-pointer"
                      title="Edit blog"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    {a.dbId && (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteArticle(a)}
                        className="p-1.5 rounded-lg bg-slate-800 hover:bg-rose-900/60 text-rose-400 cursor-pointer"
                        title="Delete DB article"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {totalPages > 1 && (
          <div className="flex items-center justify-between px-4 py-3 border-t border-slate-800 text-xs text-slate-400">
            <span>Page {safePage} of {totalPages} ({filtered.length} articles)</span>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="px-3 py-1 rounded-lg bg-slate-800 disabled:opacity-40 text-slate-200 cursor-pointer"
              >
                Prev
              </button>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="px-3 py-1 rounded-lg bg-slate-800 disabled:opacity-40 text-slate-200 cursor-pointer"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>

      {showModal && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleSave}
            className="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-2xl p-6 space-y-4 shadow-2xl max-h-[88vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="text-base font-bold text-white">
                {form.slug ? `Edit Blog: ${form.title}` : 'Write New Blog Article'}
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
              <div className="sm:col-span-2">
                <label className="block text-slate-400 mb-1 font-semibold">Article Title *</label>
                <input
                  type="text"
                  required
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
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
              <div>
                <label className="block text-slate-400 mb-1 font-semibold">Category *</label>
                <input
                  type="text"
                  required
                  list="article-cat-options"
                  value={form.category}
                  onChange={(e) => setForm({ ...form, category: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white"
                />
                <datalist id="article-cat-options">
                  {categories.map((cat) => (
                    <option key={cat} value={cat} />
                  ))}
                </datalist>
              </div>
              <div>
                <label className="block text-slate-400 mb-1 font-semibold">Author</label>
                <input
                  type="text"
                  value={form.author}
                  onChange={(e) => setForm({ ...form, author: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white"
                />
              </div>
              <div>
                <label className="block text-slate-400 mb-1 font-semibold">Read Time</label>
                <input
                  type="text"
                  value={form.readTime}
                  onChange={(e) => setForm({ ...form, readTime: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white"
                />
              </div>
              <div>
                <MediaUploadInput
                  label="Cover Image (optional)"
                  value={form.image}
                  onChange={(url) => setForm({ ...form, image: url })}
                  folder="articles"
                  placeholder="Upload cover image or paste URL..."
                  onToast={notify}
                />
              </div>
              <div>
                <label className="block text-slate-400 mb-1 font-semibold">Related Test Name</label>
                <input
                  type="text"
                  value={form.relatedTest}
                  onChange={(e) => setForm({ ...form, relatedTest: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-slate-400 mb-1 font-semibold">Short Summary</label>
                <textarea
                  rows={2}
                  value={form.summary}
                  onChange={(e) => setForm({ ...form, summary: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-slate-400 mb-1 font-semibold">Key Takeaways (one per line)</label>
                <textarea
                  rows={2}
                  value={form.keyTakeaways}
                  onChange={(e) => setForm({ ...form, keyTakeaways: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-slate-400 mb-1 font-semibold">Article Content</label>
                <RichTextToolbarEditor
                  value={form.content}
                  onChange={(html) => setForm({ ...form, content: html })}
                />
              </div>
              <div className="sm:col-span-2">
                <CustomFieldsEditor
                  entityType="articles"
                  value={form.customFields || {}}
                  onChange={(cf) => setForm({ ...form, customFields: cf })}
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-800">
              <div className="flex gap-4 text-xs text-slate-300">
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.isActive}
                    onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
                    className="rounded accent-purple-500"
                  />
                  <span>Published</span>
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.isFeatured}
                    onChange={(e) => setForm({ ...form, isFeatured: e.target.checked })}
                    className="rounded accent-purple-500"
                  />
                  <span>Featured</span>
                </label>
              </div>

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
                  <span>{saving ? 'Saving...' : 'Save Blog'}</span>
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(confirmDeleteArticle)}
        title="Delete Custom Blog Entry"
        message={`Are you sure you want to remove "${confirmDeleteArticle?.title}" from the database?`}
        confirmLabel="Delete Blog"
        loading={deleting}
        onConfirm={handleDeleteDb}
        onCancel={() => setConfirmDeleteArticle(null)}
      />

      <BulkImportModal
        open={showBulkImport}
        entityType="articles"
        onClose={() => setShowBulkImport(false)}
        onSuccess={loadArticles}
        onToast={notify}
      />
    </div>
  );
}
