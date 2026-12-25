import React, { useState, useEffect } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { fetchCustomFieldDefinitions } from '../../services/bulkImportService';
import { normalizeFieldKey } from '../../utils/bulkImportHelpers';

/**
 * Reusable Custom Fields Key/Value editor for Admin Add/Edit modals.
 */
export default function CustomFieldsEditor({ entityType, value = {}, onChange }) {
  const [defs, setDefs] = useState([]);
  const [newLabel, setNewLabel] = useState('');

  useEffect(() => {
    fetchCustomFieldDefinitions(entityType).then(setDefs);
  }, [entityType]);

  const entries = { ...(value || {}) };
  const allKeys = Array.from(
    new Set([
      ...defs.map((d) => d.field_key),
      ...Object.keys(entries)
    ])
  );

  const labelForKey = (k) => {
    const found = defs.find((d) => d.field_key === k);
    return found?.field_label || k.replace(/_/g, ' ');
  };

  const handleAddField = () => {
    const key = normalizeFieldKey(newLabel);
    if (!key) return;
    if (!(key in entries)) {
      onChange({ ...entries, [key]: '' });
    }
    setNewLabel('');
  };

  const handleRemoveKey = (k) => {
    const next = { ...entries };
    delete next[k];
    onChange(next);
  };

  return (
    <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 space-y-2.5 text-xs">
      <div className="flex items-center justify-between gap-2">
        <span className="font-bold text-purple-300">Extra / Custom Fields</span>
        <div className="flex items-center gap-1.5">
          <input
            type="text"
            value={newLabel}
            onChange={(e) => setNewLabel(e.target.value)}
            placeholder="New field name..."
            className="px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-700 text-white text-[11px] w-36"
          />
          <button
            type="button"
            onClick={handleAddField}
            className="px-2.5 py-1 rounded-lg bg-purple-600 hover:bg-purple-500 text-white font-bold inline-flex items-center gap-1 cursor-pointer"
          >
            <Plus className="w-3 h-3" />
            <span>Add</span>
          </button>
        </div>
      </div>

      {allKeys.length === 0 ? (
        <p className="text-[11px] text-slate-500">
          No custom fields yet. Add one above or upload a CSV with extra columns in Bulk Import.
        </p>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {allKeys.map((k) => (
            <div key={k} className="flex items-center gap-1.5 bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5">
              <div className="flex-1 min-w-0">
                <label className="block text-[10px] text-slate-400 font-semibold capitalize truncate">
                  {labelForKey(k)}
                </label>
                <input
                  type="text"
                  value={entries[k] ?? ''}
                  onChange={(e) => onChange({ ...entries, [k]: e.target.value })}
                  className="w-full bg-transparent text-white text-xs focus:outline-none"
                />
              </div>
              <button
                type="button"
                onClick={() => handleRemoveKey(k)}
                className="p-1 text-slate-500 hover:text-rose-400 cursor-pointer"
                title="Remove field value"
              >
                <Trash2 className="w-3 h-3" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
