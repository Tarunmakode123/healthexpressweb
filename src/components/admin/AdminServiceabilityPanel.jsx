import React, { useState, useEffect, useCallback } from 'react';
import { MapPin, Clock, Plus, Trash2, RefreshCw, Save } from 'lucide-react';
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
        <h3 className="text-sm font-black text-white">Serviceable Pincodes ({pincodes.length})</h3>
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
