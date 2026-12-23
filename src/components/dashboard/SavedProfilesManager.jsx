import React, { useState, useEffect, useCallback } from 'react';
import { MapPin, Users, Plus, Trash2, CheckCircle2, Star } from 'lucide-react';
import {
  ADDRESS_LABELS,
  FAMILY_RELATIONS,
  GENDER_OPTIONS,
  validateSavedAddress,
  validateFamilyMember
} from '../../utils/savedProfilesHelpers';
import {
  fetchSavedAddresses,
  savePatientAddress,
  deletePatientAddress,
  fetchFamilyMembers,
  saveFamilyMember,
  deleteFamilyMember
} from '../../services/savedProfilesService';

export default function SavedProfilesManager({ userId, mode = 'all', onDataChange }) {
  const [addresses, setAddresses] = useState([]);
  const [members, setMembers] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [statusMsg, setStatusMsg] = useState(null);

  const [showAddressForm, setShowAddressForm] = useState(false);
  const [addrForm, setAddrForm] = useState({
    label: 'Home',
    flat_building: '',
    street_area: '',
    landmark: '',
    pincode: '',
    city: 'Bengaluru',
    state: 'Karnataka',
    contact_person: '',
    phone_number: '',
    is_default: true
  });

  const [showMemberForm, setShowMemberForm] = useState(false);
  const [memberForm, setMemberForm] = useState({
    full_name: '',
    relation: 'Spouse',
    date_of_birth: '',
    phone: '',
    email: '',
    age: '',
    gender: 'Female',
    blood_group: '',
    abha_id: '',
    emergency_contact: '',
    can_book: true,
    can_view_reports: false,
    can_manage_records: false,
    is_default: false
  });

  const loadAll = useCallback(async () => {
    if (!userId) return;
    setIsLoading(true);
    const [addrRes, memRes] = await Promise.all([
      fetchSavedAddresses(userId),
      fetchFamilyMembers(userId)
    ]);
    if (addrRes.success) {
      setAddresses(addrRes.addresses || []);
    } else if (addrRes.error) {
      setStatusMsg({ type: 'error', text: addrRes.error });
    }
    if (memRes.success) setMembers(memRes.members || []);
    setIsLoading(false);
  }, [userId]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleAddAddress = async (e) => {
    e.preventDefault();
    const check = validateSavedAddress(addrForm);
    if (!check.isValid) {
      setStatusMsg({ type: 'error', text: check.error });
      return;
    }
    const res = await savePatientAddress(userId, addrForm);
    if (!res.success) {
      setStatusMsg({ type: 'error', text: res.error || 'Could not save address.' });
      return;
    }
    setStatusMsg({ type: 'success', text: 'Address saved for 1-tap checkout.' });
    setShowAddressForm(false);
    setAddrForm({ label: 'Home', flat_building: '', street_area: '', landmark: '', pincode: '', city: 'Bengaluru', is_default: false });
    loadAll();
  };

  const handleAddMember = async (e) => {
    e.preventDefault();
    const check = validateFamilyMember(memberForm);
    if (!check.isValid) {
      setStatusMsg({ type: 'error', text: check.error });
      return;
    }
    const res = await saveFamilyMember(userId, memberForm);
    if (!res.success) {
      setStatusMsg({ type: 'error', text: res.error || 'Could not save family member.' });
      return;
    }
    setStatusMsg({ type: 'success', text: 'Family member profile saved.' });
    setShowMemberForm(false);
    setMemberForm({ full_name: '', relation: 'Self', phone: '', email: '', age: '', gender: 'Male', is_default: false });
    loadAll();
  };

  return (
    <div className="space-y-6 text-left">
      {statusMsg && (
        <div className={`p-3.5 rounded-2xl text-xs font-bold border ${
          statusMsg.type === 'error'
            ? 'bg-rose-50 text-rose-700 border-rose-200'
            : 'bg-emerald-50 text-emerald-700 border-emerald-200'
        }`}>
          {statusMsg.text}
        </div>
      )}

      {/* FAMILY MEMBERS */}
      {(mode === 'all' || mode === 'family') && (
      <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-sm space-y-4">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div>
            <h3 className="text-sm font-extrabold text-slate-900 uppercase tracking-wider flex items-center gap-2">
              <Users className="w-4 h-4 text-purple-600" />
              <span>Family Member Profiles</span>
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">Select any family member in 1 tap during checkout</p>
          </div>
          <button
            type="button"
            onClick={() => setShowMemberForm((v) => !v)}
            className="px-3.5 py-2 rounded-xl bg-purple-700 hover:bg-purple-800 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Member</span>
          </button>
        </div>

        {showMemberForm && (
          <form onSubmit={handleAddMember} className="p-4 rounded-2xl bg-purple-50/70 border border-purple-200 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <input
                type="text"
                required
                placeholder="Full Name *"
                value={memberForm.full_name}
                onChange={(e) => setMemberForm({ ...memberForm, full_name: e.target.value })}
                className="px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
              />
              <select
                value={memberForm.relation}
                onChange={(e) => setMemberForm({ ...memberForm, relation: e.target.value })}
                className="px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white font-semibold"
              >
                {FAMILY_RELATIONS.map((rel) => <option key={rel} value={rel}>{rel}</option>)}
              </select>
              <input
                type="tel"
                placeholder="Mobile Number"
                value={memberForm.phone}
                onChange={(e) => setMemberForm({ ...memberForm, phone: e.target.value })}
                className="px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <input
                type="date"
                placeholder="Date of Birth *"
                value={memberForm.date_of_birth}
                onChange={(e) => setMemberForm({ ...memberForm, date_of_birth: e.target.value })}
                className="px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
              />
              <select
                value={memberForm.gender}
                onChange={(e) => setMemberForm({ ...memberForm, gender: e.target.value })}
                className="px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white font-semibold"
              >
                {GENDER_OPTIONS.map((g) => <option key={g} value={g}>{g}</option>)}
              </select>
              <input
                type="email"
                placeholder="Email (optional)"
                value={memberForm.email}
                onChange={(e) => setMemberForm({ ...memberForm, email: e.target.value })}
                className="px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <select
                value={memberForm.blood_group}
                onChange={(e) => setMemberForm({ ...memberForm, blood_group: e.target.value })}
                className="px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white font-semibold"
              >
                <option value="">Blood group (optional)</option>
                {['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'].map((bg) => <option key={bg} value={bg}>{bg}</option>)}
              </select>
              <input
                type="text"
                placeholder="ABHA ID (optional)"
                value={memberForm.abha_id}
                onChange={(e) => setMemberForm({ ...memberForm, abha_id: e.target.value })}
                className="px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
              />
              <input
                type="text"
                placeholder="Emergency contact (optional)"
                value={memberForm.emergency_contact}
                onChange={(e) => setMemberForm({ ...memberForm, emergency_contact: e.target.value })}
                className="px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
              />
            </div>
            <div className="p-3 rounded-xl bg-white border border-purple-200/80 space-y-2">
              <div className="text-[11px] font-bold text-purple-950">Data Access &amp; Booking Permissions (Separated)</div>
              <div className="flex flex-wrap gap-4 text-xs text-slate-700">
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input type="checkbox" checked={memberForm.can_book} onChange={(e) => setMemberForm({ ...memberForm, can_book: e.target.checked })} />
                  <span>Can manage bookings</span>
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input type="checkbox" checked={memberForm.can_view_reports} onChange={(e) => setMemberForm({ ...memberForm, can_view_reports: e.target.checked })} />
                  <span>Can view medical reports</span>
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input type="checkbox" checked={memberForm.can_manage_records} onChange={(e) => setMemberForm({ ...memberForm, can_manage_records: e.target.checked })} />
                  <span>Can manage health records</span>
                </label>
              </div>
            </div>
            <div className="flex items-center justify-between">
              <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={memberForm.is_default}
                  onChange={(e) => setMemberForm({ ...memberForm, is_default: e.target.checked })}
                />
                <span>Set as default patient</span>
              </label>
              <button type="submit" className="px-4 py-2 rounded-xl bg-purple-700 text-white text-xs font-black cursor-pointer">
                Save Profile
              </button>
            </div>
          </form>
        )}

        {isLoading ? (
          <p className="text-xs text-slate-400">Loading family profiles...</p>
        ) : members.length === 0 ? (
          <p className="text-xs text-slate-500">No family profiles saved yet. Add yourself, parents, or spouse for faster checkout.</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {members.map((m) => (
              <div key={m.id} className="p-4 rounded-2xl bg-slate-50 border border-slate-200 flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-black text-slate-900">{m.full_name}</span>
                    <span className="px-2 py-0.5 rounded-full bg-purple-100 text-purple-900 text-[10px] font-black uppercase">
                      {m.relation}
                    </span>
                    {m.is_default && (
                      <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-black flex items-center gap-0.5">
                        <Star className="w-2.5 h-2.5" /> Default
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-500 mt-1">
                    {m.date_of_birth ? `DOB: ${m.date_of_birth}` : (m.age ? `${m.age} yrs` : 'Age N/A')} • {m.gender || 'N/A'} {m.blood_group ? `• ${m.blood_group}` : ''} {m.phone ? `• ${m.phone}` : ''}
                  </p>
                  <div className="flex flex-wrap gap-1.5 mt-2">
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${m.can_book !== false ? 'bg-purple-100 text-purple-900' : 'bg-slate-200 text-slate-600'}`}>
                      {m.can_book !== false ? 'Booking: Allowed' : 'Booking: Restricted'}
                    </span>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${m.can_view_reports ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}`}>
                      {m.can_view_reports ? 'Reports: Access Granted' : 'Reports: Restricted'}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    await deleteFamilyMember(userId, m.id);
                    await loadAll();
                    if (onDataChange) onDataChange();
                  }}
                  className="p-2 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                  title="Remove profile"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
      )}

      {/* SAVED ADDRESSES */}
      {(mode === 'all' || mode === 'addresses') && (
      <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-sm space-y-4">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div>
            <h3 className="text-sm font-extrabold text-slate-900 uppercase tracking-wider flex items-center gap-2">
              <MapPin className="w-4 h-4 text-purple-600" />
              <span>Saved Collection Addresses</span>
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">Autofill Home or Office address in 1 click at checkout</p>
          </div>
          <button
            type="button"
            onClick={() => setShowAddressForm((v) => !v)}
            className="px-3.5 py-2 rounded-xl bg-purple-700 hover:bg-purple-800 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Address</span>
          </button>
        </div>

        {showAddressForm && (
          <form onSubmit={handleAddAddress} className="p-4 rounded-2xl bg-purple-50/70 border border-purple-200 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <select
                value={addrForm.label}
                onChange={(e) => setAddrForm({ ...addrForm, label: e.target.value })}
                className="px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white font-semibold"
              >
                {ADDRESS_LABELS.map((l) => <option key={l} value={l}>{l}</option>)}
              </select>
              <input
                type="text"
                required
                placeholder="Flat / House / Building *"
                value={addrForm.flat_building}
                onChange={(e) => setAddrForm({ ...addrForm, flat_building: e.target.value })}
                className="px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
              />
              <input
                type="text"
                required
                placeholder="Street / Area / Locality *"
                value={addrForm.street_area}
                onChange={(e) => setAddrForm({ ...addrForm, street_area: e.target.value })}
                className="px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <input
                type="text"
                placeholder="Landmark (Optional)"
                value={addrForm.landmark}
                onChange={(e) => setAddrForm({ ...addrForm, landmark: e.target.value })}
                className="px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
              />
              <input
                type="text"
                required
                maxLength={6}
                placeholder="6-digit Pincode *"
                value={addrForm.pincode}
                onChange={(e) => setAddrForm({ ...addrForm, pincode: e.target.value })}
                className="px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
              />
              <input
                type="text"
                placeholder="City"
                value={addrForm.city}
                onChange={(e) => setAddrForm({ ...addrForm, city: e.target.value })}
                className="px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <input
                type="text"
                placeholder="State"
                value={addrForm.state}
                onChange={(e) => setAddrForm({ ...addrForm, state: e.target.value })}
                className="px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
              />
              <input
                type="text"
                placeholder="Contact Person (optional)"
                value={addrForm.contact_person}
                onChange={(e) => setAddrForm({ ...addrForm, contact_person: e.target.value })}
                className="px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
              />
              <input
                type="tel"
                placeholder="Phone Number (optional)"
                value={addrForm.phone_number}
                onChange={(e) => setAddrForm({ ...addrForm, phone_number: e.target.value })}
                className="px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
              />
            </div>
            <div className="flex items-center justify-between">
              <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={addrForm.is_default}
                  onChange={(e) => setAddrForm({ ...addrForm, is_default: e.target.checked })}
                />
                <span>Set as default address</span>
              </label>
              <button type="submit" className="px-4 py-2 rounded-xl bg-purple-700 text-white text-xs font-black cursor-pointer">
                Save Address
              </button>
            </div>
          </form>
        )}

        {isLoading ? (
          <p className="text-xs text-slate-400">Loading saved addresses...</p>
        ) : addresses.length === 0 ? (
          <p className="text-xs text-slate-500">No saved addresses yet. Add your Home or Office address for 1-tap booking.</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {addresses.map((a) => (
              <div key={a.id} className="p-4 rounded-2xl bg-slate-50 border border-slate-200 flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="px-2.5 py-0.5 rounded-full bg-purple-100 text-purple-900 text-[10px] font-black uppercase">
                      {a.label}
                    </span>
                    {a.is_default && (
                      <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-black flex items-center gap-0.5">
                        <CheckCircle2 className="w-2.5 h-2.5" /> Default
                      </span>
                    )}
                  </div>
                  <p className="text-xs font-bold text-slate-900 mt-1.5">
                    {a.flat_building}, {a.street_area}
                  </p>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    {a.landmark ? `Near ${a.landmark} • ` : ''}{a.city} - {a.pincode}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    await deletePatientAddress(userId, a.id);
                    loadAll();
                  }}
                  className="p-2 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                  title="Remove address"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
      )}
    </div>
  );
}
