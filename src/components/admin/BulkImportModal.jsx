import React, { useState, useEffect, useMemo } from 'react';
import {
  Upload, Download, X, CheckCircle2, AlertTriangle, Sparkles, FileSpreadsheet
} from 'lucide-react';
import {
  ENTITY_IMPORT_SCHEMAS,
  parseCsvText,
  buildSampleCsv,
  analyzeImportHeaders,
  prepareImportRows
} from '../../utils/bulkImportHelpers';
import {
  fetchCustomFieldDefinitions,
  executeBulkImport
} from '../../services/bulkImportService';

export default function BulkImportModal({
  open,
  entityType = 'services',
  onClose,
  onSuccess,
  onToast
}) {
  const [existingDefs, setExistingDefs] = useState([]);
  const [fileName, setFileName] = useState('');
  const [parsed, setParsed] = useState({ headers: [], rows: [] });
  const [newFieldSelections, setNewFieldSelections] = useState({});
  const [importing, setImporting] = useState(false);

  const schema = ENTITY_IMPORT_SCHEMAS[entityType];

  useEffect(() => {
    if (!open) return;
    setFileName('');
    setParsed({ headers: [], rows: [] });
    setNewFieldSelections({});
    fetchCustomFieldDefinitions(entityType).then(setExistingDefs);
  }, [open, entityType]);

  const analysis = useMemo(() => {
    if (!parsed.headers.length) return { knownMappings: [], registeredCustom: [], newCustomFields: [] };
    return analyzeImportHeaders(parsed.headers, entityType, existingDefs);
  }, [parsed.headers, entityType, existingDefs]);

  useEffect(() => {
    if (analysis.newCustomFields.length === 0) return;
    setNewFieldSelections((prev) => {
      const next = { ...prev };
      for (const f of analysis.newCustomFields) {
        if (!next[f.field_key]) {
          next[f.field_key] = { include: true, show_on_website: true, field_label: f.field_label };
        }
      }
      return next;
    });
  }, [analysis.newCustomFields]);

  const prepared = useMemo(() => {
    if (!parsed.rows.length) return { validRows: [], errors: [] };
    return prepareImportRows(parsed.rows, entityType, analysis, newFieldSelections);
  }, [parsed.rows, entityType, analysis, newFieldSelections]);

  if (!open || !schema) return null;

  const handleDownloadSample = () => {
    const csv = buildSampleCsv(entityType);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${entityType}-sample-template.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    const text = await file.text();
    const res = parseCsvText(text);
    setParsed(res);
  };

  const handleImport = async () => {
    setImporting(true);
    const newFieldsToRegister = analysis.newCustomFields
      .filter((f) => newFieldSelections[f.field_key]?.include !== false)
      .map((f) => ({
        field_key: f.field_key,
        field_label: newFieldSelections[f.field_key]?.field_label || f.field_label,
        show_on_website: newFieldSelections[f.field_key]?.show_on_website !== false
      }));

    const res = await executeBulkImport({
      entityType,
      validRows: prepared.validRows,
      newFieldsToRegister
    });
    setImporting(false);

    if (res.success) {
      const extra = res.createdFieldsCount > 0 ? ` + ${res.createdFieldsCount} new custom field(s) created` : '';
      onToast?.('success', `Imported ${res.importedCount} ${schema.label} rows${extra}.`);
      onSuccess?.(res);
      onClose?.();
    } else {
      onToast?.('error', res.error || 'Bulk import failed.');
    }
  };

  return (
    <div className="fixed inset-0 z-[100000] bg-black/75 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-3xl p-6 space-y-5 shadow-2xl max-h-[90vh] overflow-y-auto text-xs">
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <div className="flex items-center gap-2.5">
            <FileSpreadsheet className="w-5 h-5 text-purple-400" />
            <div>
              <h3 className="text-base font-bold text-white">Bulk Import: {schema.label}</h3>
              <p className="text-[11px] text-slate-400">
                Upload a CSV file. Existing records update automatically; unknown columns are auto-detected.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg bg-slate-800 text-slate-400 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Step 1: Template & File Upload */}
        <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-950 border border-slate-800 rounded-xl p-4">
          <div className="space-y-1">
            <div className="font-bold text-white">1. Upload CSV Spreadsheet</div>
            <p className="text-[11px] text-slate-400">
              Required columns: <span className="text-purple-300 font-semibold">{schema.required.join(', ')}</span>
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleDownloadSample}
              className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Sample CSV</span>
            </button>
            <label className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-bold inline-flex items-center gap-1.5 cursor-pointer">
              <Upload className="w-3.5 h-3.5" />
              <span>{fileName ? 'Change File' : 'Choose CSV File'}</span>
              <input type="file" accept=".csv,text/csv" onChange={handleFileChange} className="hidden" />
            </label>
          </div>
        </div>

        {/* Step 2: Column Detection & Auto-Create New Fields */}
        {parsed.headers.length > 0 && (
          <div className="space-y-4">
            <div className="bg-slate-950 border border-slate-800 rounded-xl p-4 space-y-2.5">
              <div className="font-bold text-white">2. Detected Columns ({parsed.headers.length})</div>
              <div className="flex flex-wrap gap-1.5">
                {analysis.knownMappings.map((m) => (
                  <span key={m.header} className="px-2.5 py-1 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 text-[11px] font-semibold inline-flex items-center gap-1">
                    <CheckCircle2 className="w-3 h-3" />
                    {m.header} → {m.targetColumn}
                  </span>
                ))}
                {analysis.registeredCustom.map((rc) => (
                  <span key={rc.field_key} className="px-2.5 py-1 rounded-full bg-sky-500/15 text-sky-300 border border-sky-500/30 text-[11px] font-semibold">
                    Custom: {rc.field_label}
                  </span>
                ))}
              </div>
            </div>

            {analysis.newCustomFields.length > 0 && (
              <div className="bg-amber-950/30 border border-amber-500/40 rounded-xl p-4 space-y-3">
                <div className="flex items-center gap-2 text-amber-200 font-bold">
                  <Sparkles className="w-4 h-4 text-amber-400" />
                  <span>{analysis.newCustomFields.length} New Field(s) Detected — Auto-Create in Platform</span>
                </div>
                <p className="text-[11px] text-amber-200/80">
                  These columns are not in the standard schema yet. Selected fields will be created automatically without any database migration.
                </p>
                <div className="space-y-2">
                  {analysis.newCustomFields.map((nf) => {
                    const sel = newFieldSelections[nf.field_key] || { include: true, show_on_website: true };
                    return (
                      <div key={nf.field_key} className="flex flex-wrap items-center justify-between gap-3 bg-slate-900/80 border border-slate-800 rounded-lg px-3 py-2">
                        <div>
                          <span className="font-bold text-white">{nf.field_label}</span>
                          <span className="text-[10px] text-slate-400 ml-2 font-mono">({nf.field_key})</span>
                        </div>
                        <div className="flex items-center gap-4">
                          <label className="inline-flex items-center gap-1.5 text-slate-200 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={sel.include !== false}
                              onChange={(e) => setNewFieldSelections((prev) => ({
                                ...prev,
                                [nf.field_key]: { ...sel, include: e.target.checked }
                              }))}
                              className="rounded accent-purple-500"
                            />
                            <span>Auto-Create &amp; Import</span>
                          </label>
                          <label className="inline-flex items-center gap-1.5 text-slate-300 cursor-pointer">
                            <input
                              type="checkbox"
                              disabled={sel.include === false}
                              checked={sel.show_on_website !== false}
                              onChange={(e) => setNewFieldSelections((prev) => ({
                                ...prev,
                                [nf.field_key]: { ...sel, show_on_website: e.target.checked }
                              }))}
                              className="rounded accent-emerald-500"
                            />
                            <span>Show on Website</span>
                          </label>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Step 3: Validation Summary */}
            <div className="bg-slate-950 border border-slate-800 rounded-xl p-4 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-bold text-white">3. Validation Summary ({fileName})</span>
                <div className="flex gap-3 font-bold">
                  <span className="text-emerald-400">{prepared.validRows.length} Valid Row(s)</span>
                  {prepared.errors.length > 0 && (
                    <span className="text-rose-400">{prepared.errors.length} Skipped</span>
                  )}
                </div>
              </div>
              {prepared.errors.length > 0 && (
                <div className="max-h-24 overflow-y-auto text-[11px] text-rose-300 bg-rose-950/30 border border-rose-800/40 rounded-lg p-2 space-y-0.5">
                  {prepared.errors.slice(0, 10).map((err, i) => (
                    <div key={i} className="flex items-center gap-1.5">
                      <AlertTriangle className="w-3 h-3 shrink-0" />
                      <span>{err}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        <div className="flex justify-end gap-2 pt-3 border-t border-slate-800">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={importing || prepared.validRows.length === 0}
            onClick={handleImport}
            className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white font-bold cursor-pointer"
          >
            {importing ? 'Importing...' : `Import ${prepared.validRows.length} Row(s)`}
          </button>
        </div>
      </div>
    </div>
  );
}
