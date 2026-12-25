import React, { useState, useRef, useEffect } from 'react';
import {
  AlertTriangle, Upload, Image as ImageIcon, Bold, Italic,
  Heading2, List, Link as LinkIcon, Code2, Eye, X
} from 'lucide-react';
import { supabase, isSupabaseConfigured } from '../../lib/supabase';

/**
 * Styled Confirmation Modal (replaces native window.confirm)
 */
export function ConfirmDialog({
  open,
  title = 'Confirm Action',
  message = 'Are you sure you want to continue?',
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  danger = true,
  loading = false,
  onConfirm,
  onCancel
}) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[100000] bg-black/75 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-md p-6 space-y-4 shadow-2xl">
        <div className="flex items-start gap-3">
          <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
            danger ? 'bg-rose-500/20 text-rose-400' : 'bg-purple-500/20 text-purple-400'
          }`}>
            <AlertTriangle className="w-5 h-5" />
          </div>
          <div className="flex-1">
            <h3 className="text-sm font-black text-white">{title}</h3>
            <p className="text-xs text-slate-300 mt-1 leading-relaxed">{message}</p>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="p-1 rounded-lg text-slate-400 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex justify-end gap-2 pt-2 border-t border-slate-800">
          <button
            type="button"
            onClick={onCancel}
            disabled={loading}
            className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold cursor-pointer"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={loading}
            className={`px-4 py-2 rounded-xl text-white text-xs font-bold cursor-pointer ${
              danger ? 'bg-rose-600 hover:bg-rose-500' : 'bg-purple-600 hover:bg-purple-500'
            }`}
          >
            {loading ? 'Processing...' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

/**
 * Image Upload + URL Input backed by Supabase Storage (`cms-media` bucket)
 */
export function MediaUploadInput({
  label = 'Image',
  value = '',
  onChange,
  folder = 'uploads',
  placeholder = 'Upload an image or paste URL...',
  onToast
}) {
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef(null);

  const handleFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      onToast?.('error', 'Please select a valid image file (JPG, PNG, WebP).');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      onToast?.('error', 'Image must be smaller than 5 MB.');
      return;
    }
    if (!isSupabaseConfigured || !supabase) {
      onToast?.('error', 'Storage upload requires a live Supabase connection.');
      return;
    }

    setUploading(true);
    try {
      const ext = (file.name.split('.').pop() || 'jpg').toLowerCase();
      const safeName = `${folder}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
      const { error } = await supabase.storage
        .from('cms-media')
        .upload(safeName, file, { cacheControl: '3600', upsert: false });

      if (error) throw error;
      const { data: pub } = supabase.storage.from('cms-media').getPublicUrl(safeName);
      if (pub?.publicUrl) {
        onChange(pub.publicUrl);
        onToast?.('success', 'Image uploaded successfully.');
      }
    } catch (err) {
      onToast?.('error', err.message || 'Image upload failed.');
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  return (
    <div className="space-y-2 text-xs">
      {label && <label className="block text-slate-400 font-semibold">{label}</label>}
      <div className="flex items-center gap-2">
        <div className="relative flex-1">
          <ImageIcon className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={value || ''}
            onChange={(e) => onChange(e.target.value)}
            placeholder={placeholder}
            className="w-full pl-8 pr-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white"
          />
        </div>
        <input
          ref={fileInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/svg+xml"
          onChange={handleFileChange}
          className="hidden"
        />
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          disabled={uploading}
          className="px-3.5 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 disabled:opacity-50 text-white font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
        >
          <Upload className="w-3.5 h-3.5" />
          <span>{uploading ? 'Uploading...' : 'Upload'}</span>
        </button>
      </div>
      {value && (
        <div className="flex items-center gap-2 pt-0.5">
          <img
            src={value}
            alt="Preview"
            className="w-10 h-10 rounded-lg object-cover border border-slate-700 bg-slate-950"
          />
          <span className="text-[10px] text-slate-400 truncate max-w-xs">{value}</span>
        </div>
      )}
    </div>
  );
}

/**
 * Visual Rich-Text Editor with Visual / HTML Mode Toggle
 */
export function RichTextToolbarEditor({ value = '', onChange, minHeight = 220 }) {
  const [mode, setMode] = useState('visual'); // 'visual' | 'html'
  const editorRef = useRef(null);

  useEffect(() => {
    if (mode === 'visual' && editorRef.current && editorRef.current.innerHTML !== (value || '')) {
      editorRef.current.innerHTML = value || '';
    }
  }, [mode, value]);

  const exec = (cmd, arg = null) => {
    if (!editorRef.current) return;
    editorRef.current.focus();
    document.execCommand(cmd, false, arg);
    onChange(editorRef.current.innerHTML);
  };

  const handleInsertLink = () => {
    const url = window.prompt('Enter link URL (e.g. /services or https://...)');
    if (url) exec('createLink', url);
  };

  return (
    <div className="rounded-xl border border-slate-700 bg-slate-950 overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-slate-900 border-b border-slate-800">
        <div className="flex items-center gap-1">
          {mode === 'visual' && (
            <>
              <button
                type="button"
                onClick={() => exec('formatBlock', '<h2>')}
                className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-300 cursor-pointer"
                title="Section Heading"
              >
                <Heading2 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => exec('bold')}
                className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-300 cursor-pointer"
                title="Bold"
              >
                <Bold className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => exec('italic')}
                className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-300 cursor-pointer"
                title="Italic"
              >
                <Italic className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => exec('insertUnorderedList')}
                className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-300 cursor-pointer"
                title="Bullet List"
              >
                <List className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={handleInsertLink}
                className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-300 cursor-pointer"
                title="Insert Link"
              >
                <LinkIcon className="w-3.5 h-3.5" />
              </button>
            </>
          )}
        </div>

        <div className="flex items-center gap-1 bg-slate-950 p-0.5 rounded-lg border border-slate-800 text-[10px] font-bold">
          <button
            type="button"
            onClick={() => setMode('visual')}
            className={`px-2 py-1 rounded-md inline-flex items-center gap-1 cursor-pointer ${
              mode === 'visual' ? 'bg-purple-600 text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            <Eye className="w-3 h-3" />
            <span>Visual</span>
          </button>
          <button
            type="button"
            onClick={() => setMode('html')}
            className={`px-2 py-1 rounded-md inline-flex items-center gap-1 cursor-pointer ${
              mode === 'html' ? 'bg-purple-600 text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            <Code2 className="w-3 h-3" />
            <span>HTML</span>
          </button>
        </div>
      </div>

      {mode === 'visual' ? (
        <div
          ref={editorRef}
          contentEditable
          suppressContentEditableWarning
          onInput={(e) => onChange(e.currentTarget.innerHTML)}
          style={{ minHeight }}
          className="p-3 text-xs text-slate-200 leading-relaxed focus:outline-none prose prose-invert max-w-none [&_h2]:text-sm [&_h2]:font-bold [&_h2]:text-white [&_h2]:mt-3 [&_h2]:mb-1 [&_ul]:list-disc [&_ul]:pl-5"
        />
      ) : (
        <textarea
          rows={10}
          value={value || ''}
          onChange={(e) => onChange(e.target.value)}
          className="w-full p-3 bg-slate-950 text-slate-200 font-mono text-[11px] focus:outline-none"
        />
      )}
    </div>
  );
}
