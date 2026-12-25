import React, { useState, useEffect, useCallback } from 'react';
import { MapPin, Clock, Plus, Trash2, RefreshCw, Save, Upload, Building2 } from 'lucide-react';
import { supabase, isSupabaseConfigured } from '../../lib/supabase';
import {
  fetchAdminServiceabilityConfig,
  updateSlotCapacitySettings,
  upsertServiceablePincode,
  deleteServiceablePincode
} from '../../services/serviceabilityService';

export default function AdminServiceabilityPanel({ onToast }) {
  const [strictCheck, setStrictCheck] = useState(false);
  const [maxPerSlot, setMaxPerSlot] = useState(12);
  const [pincodes, setPincodes] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSavingSettings, setIsSavingSettings] = useState(false);

  const [newPin, setNewPin] = useState('');
  const [newArea, setNewArea] = useState('');
  const [newCity, setNewCity] = useState('Bengaluru');
  const [showBulkBox, setShowBulkBox] = useState(false);
  const [bulkText, setBulkText] = useState('');
  const [isBulkSaving, setIsBulkSaving] = useState(false);
  const [isSyncingBranches, setIsSyncingBranches] = useState(false);

  const loadConfig = useCallback(async () => {
    setIsLoading(true);
    const res = await fetchAdminServiceabilityConfig();
    if (res.success) {
      setStrictCheck(Boolean(res.settings?.strict_pincode_check));
      setMaxPerSlot(Number(res.settings?.max_bookings_per_slot || 12));
      setPincodes(res.pincodes || []);
    } else if (onToast) {
      onToast('error', res.error || 'Could not load serviceability config.');
    }
    setIsLoading(false);
  }, [onToast]);

  useEffect(() => {
    loadConfig();
  }, [loadConfig]);

  const handleSaveSettings = async (e) => {
    e.preventDefault();
    setIsSavingSettings(true);
    const res = await updateSlotCapacitySettings({
      strictPincodeCheck: strictCheck,
      maxBookingsPerSlot: maxPerSlot
    });
    setIsSavingSettings(false);
    if (!res.success) {
      if (onToast) onToast('error', res.error || 'Failed to update settings.');
      return;
    }
    if (onToast) onToast('success', 'Slot capacity & pincode policy saved.');
  };

  const handleAddPincode = async (e) => {
    e.preventDefault();
    const res = await upsertServiceablePincode({
      pincode: newPin,
      city: newCity,
      areaName: newArea,
      isActive: true
    });
    if (!res.success) {
      if (onToast) onToast('error', res.error || 'Could not add pincode.');
      return;
    }
    if (onToast) onToast('success', `Pincode ${newPin} added.`);
    setNewPin('');
    setNewArea('');
    loadConfig();
  };

  const handleBulkSavePincodes = async (e) => {
    e.preventDefault();
    const lines = String(bulkText || '')
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);

    const parsed = [];
    for (const line of lines) {
      const parts = line.split(',').map((p) => p.trim());
      if (parts.length === 1) {
        const pins = line.match(/\b\d{6}\b/g) || [];
        for (const pin of pins) {
          parsed.push({ pincode: pin, areaName: '', city: newCity || 'Bengaluru' });
        }
      } else {
        const pin = (parts[0] || '').replace(/\D/g, '').slice(0, 6);
        if (/^\d{6}$/.test(pin)) {
          parsed.push({
            pincode: pin,
            areaName: parts[1] || '',
            city: parts[2] || newCity || 'Bengaluru'
          });
        }
      }
    }

    if (parsed.length === 0) {
      onToast?.('error', 'No valid 6-digit pincodes found.');
      return;
    }

    setIsBulkSaving(true);
    let okCount = 0;
    for (const item of parsed) {
      const res = await upsertServiceablePincode({ ...item, isActive: true });
      if (res.success) okCount += 1;
    }
    setIsBulkSaving(false);
    onToast?.('success', `Saved ${okCount} of ${parsed.length} pincode(s).`);
    setBulkText('');
    setShowBulkBox(false);
    loadConfig();
  };

  const handleSyncFromBranches = async () => {
    if (!isSupabaseConfigured || !supabase) {
      onToast?.('error', 'Supabase is not configured.');
      return;
    }
    setIsSyncingBranches(true);
    try {
      const { data, error } = await supabase
        .from('provider_locations')
        .select('pincode, branch_name, city')
        .eq('active', true);

      if (error) throw error;
      const valid = (data || []).filter((r) => /^\d{6}$/.test(String(r.pincode || '').trim()));
      if (valid.length === 0) {
        onToast?.('info', 'No 6-digit pincodes found in active provider branches.');
        setIsSyncingBranches(false);
        return;
      }

      let synced = 0;
      for (const row of valid) {
        const res = await upsertServiceablePincode({
          pincode: String(row.pincode).trim(),
          areaName: row.branch_name || '',
          city: row.city || 'Bengaluru',
          isActive: true
        });
        if (res.success) synced += 1;
      }
      onToast?.('success', `Synced ${synced} pincode(s) from provider branches.`);
      loadConfig();
    } catch (err) {
      onToast?.('error', err.message || 'Failed to sync from provider branches.');
    } finally {
      setIsSyncingBranches(false);
    }
  };

  return (
    <div className="space-y-6 text-left">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-slate-800/90 border border-slate-700/80 rounded-3xl p-6 shadow-xl">
        <div>
          <h2 className="text-lg font-black text-white flex items-center gap-2">
            <MapPin className="w-5 h-5 text-purple-400" />
            <span>Pincode Serviceability & Slot Capacity</span>
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Control which pincodes are serviceable for home collection and cap maximum bookings per time slot.
          </p>
        </div>
        <button
          type="button"
          onClick={loadConfig}
          disabled={isLoading}
          className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-black flex items-center gap-2 cursor-pointer self-start sm:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {/* Slot Capacity & Strict Mode Form */}
      <form onSubmit={handleSaveSettings} className="bg-slate-800/90 border border-slate-700/80 rounded-3xl p-6 space-y-4">
        <h3 className="text-sm font-black text-white flex items-center gap-2">
          <Clock className="w-4 h-4 text-emerald-400" />
          <span>Global Slot Capacity & Pincode Mode</span>
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-bold text-slate-300 mb-1">
              Max Bookings Per Time Slot (per day)
            </label>
            <input
              type="number"
              min="1"
              max="500"
              value={maxPerSlot}
              onChange={(e) => setMaxPerSlot(Number(e.target.value || 1))}
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-sm text-white"
            />
          </div>
          <div className="flex items-center gap-3 pt-5">
            <input
              id="strict-pincode-toggle"
              type="checkbox"
              checked={strictCheck}
              onChange={(e) => setStrictCheck(e.target.checked)}
              className="w-4 h-4"
            />
            <label htmlFor="strict-pincode-toggle" className="text-xs font-semibold text-slate-200 cursor-pointer">
              Strict Whitelist Mode (only allow explicitly listed active pincodes; off = allow all Bengaluru 560xxx)
            </label>
          </div>
        </div>
        <button
          type="submit"
          disabled={isSavingSettings}
          className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer"
        >
          <Save className="w-3.5 h-3.5" />
          <span>{isSavingSettings ? 'Saving...' : 'Save Capacity Settings'}</span>
        </button>
      </form>

      {/* Pincode Manager */}
      <div className="bg-slate-800/90 border border-slate-700/80 rounded-3xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-black text-white">Serviceable Pincodes ({pincodes.length})</h3>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={isSyncingBranches}
              onClick={handleSyncFromBranches}
              className="px-3 py-1.5 rounded-xl bg-sky-600/20 hover:bg-sky-600/30 text-sky-300 border border-sky-500/40 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Building2 className="w-3.5 h-3.5" />
              <span>{isSyncingBranches ? 'Syncing...' : 'Sync from Provider Branches'}</span>
            </button>
            <button
              type="button"
              onClick={() => setShowBulkBox((v) => !v)}
              className="px-3 py-1.5 rounded-xl bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-300 border border-emerald-500/40 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>{showBulkBox ? 'Close Bulk Add' : 'Bulk Add / CSV'}</span>
            </button>
          </div>
        </div>

        {showBulkBox && (
          <form onSubmit={handleBulkSavePincodes} className="p-4 rounded-2xl bg-slate-900 border border-emerald-500/30 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="text-slate-300 font-semibold">
                Paste pincodes (one per line: <code className="text-emerald-300">560016, TC Palya, Bengaluru</code> or just <code className="text-emerald-300">560016</code>) or upload a CSV:
              </span>
              <input
                type="file"
                accept=".csv,.txt"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  file.text().then((txt) => setBulkText(txt));
                }}
                className="text-[11px] text-slate-300 file:mr-2 file:px-2.5 file:py-1 file:rounded-lg file:border-0 file:bg-slate-800 file:text-slate-200 cursor-pointer"
              />
            </div>
            <textarea
              rows={4}
              value={bulkText}
              onChange={(e) => setBulkText(e.target.value)}
              placeholder={'560016, TC Palya, Bengaluru\n560038, Indiranagar, Bengaluru\n560066, Whitefield, Bengaluru'}
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white font-mono"
            />
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={isBulkSaving}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black cursor-pointer disabled:opacity-50"
              >
                {isBulkSaving ? 'Importing Pincodes...' : 'Import All Pincodes'}
              </button>
            </div>
          </form>
        )}
        <form onSubmit={handleAddPincode} className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
          <input
            type="text"
            maxLength={6}
            required
            placeholder="6-digit Pincode *"
            value={newPin}
            onChange={(e) => setNewPin(e.target.value)}
            className="px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white"
          />
          <input
            type="text"
            placeholder="Area / Locality (e.g., Indiranagar)"
            value={newArea}
            onChange={(e) => setNewArea(e.target.value)}
            className="px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white"
          />
          <input
            type="text"
            placeholder="City"
            value={newCity}
            onChange={(e) => setNewCity(e.target.value)}
            className="px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white"
          />
          <button
            type="submit"
            className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add / Update Pincode</span>
          </button>
        </form>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {pincodes.map((p) => (
            <div key={p.pincode} className="p-3.5 rounded-2xl bg-slate-900 border border-slate-700 flex items-center justify-between gap-2">
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-sm font-black text-white font-mono">{p.pincode}</span>
                  <button
                    type="button"
                    onClick={async () => {
                      await upsertServiceablePincode({
                        pincode: p.pincode,
                        city: p.city,
                        areaName: p.area_name,
                        isActive: !p.is_active
                      });
                      loadConfig();
                    }}
                    className={`px-2 py-0.5 rounded-full text-[10px] font-black cursor-pointer ${
                      p.is_active ? 'bg-emerald-500/20 text-emerald-300' : 'bg-rose-500/20 text-rose-300'
                    }`}
                  >
                    {p.is_active ? 'ACTIVE' : 'PAUSED'}
                  </button>
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5">{p.area_name || p.city}</div>
              </div>
              <button
                type="button"
                onClick={async () => {
                  await deleteServiceablePincode(p.pincode);
                  loadConfig();
                }}
                className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
