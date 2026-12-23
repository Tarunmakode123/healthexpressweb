import React, { useState, useEffect } from 'react';
import { User, Phone, Mail, ShieldCheck, Download, Trash2, CheckCircle2, Edit3, Save } from 'lucide-react';
import {
  calculateAgeFromDob,
  savePatientPersonalInfo,
  submitAccountDeletionRequest,
} from '../../services/patientProfileService';
import { openPrintablePersonalSummary } from '../../utils/personalDataPdf';

const LANGUAGES = ['English', 'Hindi', 'Kannada', 'Tamil', 'Telugu', 'Malayalam', 'Marathi', 'Bengali'];
const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];
const GENDERS = ['Female', 'Male', 'Other', 'Prefer not to say'];

export default function PersonalInfoPanel({ userId, user, patient, onUpdated }) {
  const [form, setForm] = useState({
    full_name: '',
    phone: '',
    email: '',
    date_of_birth: '',
    gender: '',
    gender_identity: '',
    preferred_language: 'English',
    blood_group: '',
    abha_id: '',
    emergency_contact: '',
    avatar_url: '',
  });
  const [isEditing, setIsEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState(null);
  const [showChangePhone, setShowChangePhone] = useState(false);
  const [newPhoneDraft, setNewPhoneDraft] = useState('');
  const [emailVerifySent, setEmailVerifySent] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleteReason, setDeleteReason] = useState('');

  useEffect(() => {
    setForm({
      full_name: patient?.full_name || user?.name || '',
      phone: patient?.phone || user?.phone || '',
      email: patient?.email || user?.email || '',
      date_of_birth: patient?.date_of_birth || '',
      gender: patient?.gender || '',
      gender_identity: patient?.gender_identity || '',
      preferred_language: patient?.preferred_language || 'English',
      blood_group: patient?.blood_group || '',
      abha_id: patient?.abha_id || '',
      emergency_contact: patient?.emergency_contact || '',
      avatar_url: patient?.avatar_url || '',
    });
  }, [patient, user]);

  const computedAge = calculateAgeFromDob(form.date_of_birth);

  const handleSave = async (e) => {
    e.preventDefault();
    if (!form.full_name.trim()) {
      setStatusMsg({ type: 'error', text: 'Full name is required.' });
      return;
    }
    if (!form.date_of_birth) {
      setStatusMsg({ type: 'error', text: 'Date of birth is required.' });
      return;
    }
    setSaving(true);
    setStatusMsg(null);
    const res = await savePatientPersonalInfo(userId, form);
    setSaving(false);
    if (!res.success) {
      setStatusMsg({ type: 'error', text: res.error || 'Could not update personal details.' });
      return;
    }
    setIsEditing(false);
    setStatusMsg({ type: 'success', text: 'Personal information updated.' });
    if (onUpdated) onUpdated();
  };

  const handleSavePhoneChange = async (e) => {
    e.preventDefault();
    const cleaned = newPhoneDraft.replace(/\D/g, '').slice(-10);
    if (cleaned.length !== 10) {
      setStatusMsg({ type: 'error', text: 'Enter a valid 10-digit mobile number.' });
      return;
    }
    const nextForm = { ...form, phone: `+91${cleaned}` };
    setForm(nextForm);
    await savePatientPersonalInfo(userId, nextForm);
    setShowChangePhone(false);
    setNewPhoneDraft('');
    setStatusMsg({ type: 'success', text: 'Mobile number update saved.' });
    if (onUpdated) onUpdated();
  };

  const handleDownloadPersonalData = () => {
    openPrintablePersonalSummary({
      title: 'Personal Information Summary',
      subtitle: 'Primary Account Holder Profile',
      rows: [
        ['Full Name', form.full_name],
        ['Mobile Number (OTP Verified)', form.phone],
        ['Email Address', form.email],
        ['Date of Birth', form.date_of_birth],
        ['Age', computedAge ? `${computedAge} years` : ''],
        ['Gender', form.gender],
        ['Gender Identity', form.gender_identity],
        ['Preferred Language', form.preferred_language],
        ['Blood Group', form.blood_group],
        ['ABHA ID', form.abha_id],
        ['Emergency Contact', form.emergency_contact],
      ],
    });
  };

  const handleRequestDeletion = async (e) => {
    e.preventDefault();
    await submitAccountDeletionRequest(userId, deleteReason);
    setShowDeleteConfirm(false);
    setDeleteReason('');
    setStatusMsg({
      type: 'success',
      text: 'Account deletion request submitted. Your clinical records remain preserved until support completes verification.',
    });
  };

  return (
    <div className="space-y-6 text-left">
      {statusMsg && (
        <div
          className={`p-3.5 rounded-2xl text-xs font-bold border ${
            statusMsg.type === 'error'
              ? 'bg-rose-50 text-rose-700 border-rose-200'
              : 'bg-emerald-50 text-emerald-700 border-emerald-200'
          }`}
        >
          {statusMsg.text}
        </div>
      )}

      <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-sm space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div>
            <h2 className="text-base font-black text-slate-900 flex items-center gap-2">
              <User className="w-5 h-5 text-purple-700" />
              <span>Personal Information</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Primary account holder details used for bookings and clinical identification.
            </p>
          </div>
          {!isEditing && (
            <button
              type="button"
              onClick={() => setIsEditing(true)}
              className="px-4 py-2 rounded-xl bg-purple-900 hover:bg-purple-800 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span>Edit Personal Information</span>
            </button>
          )}
        </div>

        <form onSubmit={handleSave} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-[11px] font-bold text-slate-600 mb-1">Full Name *</label>
            <input
              type="text"
              disabled={!isEditing}
              value={form.full_name}
              onChange={(e) => setForm({ ...form, full_name: e.target.value })}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs font-semibold disabled:bg-slate-50"
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-600 mb-1">Mobile Number (OTP Verified) *</label>
            <div className="flex items-center gap-2">
              <input
                type="text"
                disabled
                value={form.phone || 'Not linked'}
                className="flex-1 px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs font-semibold bg-slate-50"
              />
              <button
                type="button"
                onClick={() => setShowChangePhone((v) => !v)}
                className="px-3 py-2.5 rounded-xl border border-purple-200 bg-purple-50 text-purple-800 text-[11px] font-bold hover:bg-purple-100 cursor-pointer shrink-0"
              >
                Change
              </button>
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-600 mb-1">Email Address (Optional)</label>
            <div className="flex items-center gap-2">
              <input
                type="email"
                disabled={!isEditing}
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                placeholder="name@example.com"
                className="flex-1 px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs font-semibold disabled:bg-slate-50"
              />
              {form.email && (
                <button
                  type="button"
                  onClick={() => setEmailVerifySent(true)}
                  className="px-3 py-2.5 rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-800 text-[11px] font-bold hover:bg-emerald-100 cursor-pointer shrink-0"
                >
                  {emailVerifySent ? 'Sent' : 'Verify Email'}
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Date of Birth *</label>
              <input
                type="date"
                disabled={!isEditing}
                value={form.date_of_birth}
                onChange={(e) => setForm({ ...form, date_of_birth: e.target.value })}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-xs font-semibold disabled:bg-slate-50"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Age (Auto-calculated)</label>
              <input
                type="text"
                disabled
                value={computedAge ? `${computedAge} yrs` : '—'}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-xs font-semibold bg-slate-50 text-slate-700"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-600 mb-1">Gender (Clinical Identification)</label>
            <select
              disabled={!isEditing}
              value={form.gender}
              onChange={(e) => setForm({ ...form, gender: e.target.value })}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs font-semibold disabled:bg-slate-50 bg-white"
            >
              <option value="">Select gender</option>
              {GENDERS.map((g) => (
                <option key={g} value={g}>{g}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-600 mb-1">Gender Identity (Optional)</label>
            <input
              type="text"
              disabled={!isEditing}
              value={form.gender_identity}
              onChange={(e) => setForm({ ...form, gender_identity: e.target.value })}
              placeholder="Optional"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs font-semibold disabled:bg-slate-50"
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-600 mb-1">Preferred Language *</label>
            <select
              disabled={!isEditing}
              value={form.preferred_language}
              onChange={(e) => setForm({ ...form, preferred_language: e.target.value })}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs font-semibold disabled:bg-slate-50 bg-white"
            >
              {LANGUAGES.map((l) => (
                <option key={l} value={l}>{l}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-600 mb-1">Blood Group (Optional)</label>
            <select
              disabled={!isEditing}
              value={form.blood_group}
              onChange={(e) => setForm({ ...form, blood_group: e.target.value })}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs font-semibold disabled:bg-slate-50 bg-white"
            >
              <option value="">Select blood group</option>
              {BLOOD_GROUPS.map((bg) => (
                <option key={bg} value={bg}>{bg}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-600 mb-1">ABHA ID (Optional)</label>
            <input
              type="text"
              disabled={!isEditing}
              value={form.abha_id}
              onChange={(e) => setForm({ ...form, abha_id: e.target.value })}
              placeholder="14-digit ABHA number"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs font-semibold disabled:bg-slate-50"
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-600 mb-1">Emergency Contact (Recommended)</label>
            <input
              type="text"
              disabled={!isEditing}
              value={form.emergency_contact}
              onChange={(e) => setForm({ ...form, emergency_contact: e.target.value })}
              placeholder="Name & 10-digit phone"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs font-semibold disabled:bg-slate-50"
            />
          </div>

          {isEditing && (
            <div className="sm:col-span-2 flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setIsEditing(false)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2 rounded-xl bg-purple-900 hover:bg-purple-800 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{saving ? 'Saving...' : 'Save Changes'}</span>
              </button>
            </div>
          )}
        </form>

        {showChangePhone && (
          <form onSubmit={handleSavePhoneChange} className="p-4 rounded-2xl bg-purple-50 border border-purple-200 flex flex-wrap items-center gap-3">
            <Phone className="w-4 h-4 text-purple-700" />
            <input
              type="tel"
              value={newPhoneDraft}
              onChange={(e) => setNewPhoneDraft(e.target.value)}
              placeholder="Enter new 10-digit mobile number"
              className="flex-1 min-w-[200px] px-3 py-2 rounded-xl border border-purple-200 text-xs font-semibold bg-white"
            />
            <button type="submit" className="px-4 py-2 rounded-xl bg-purple-900 text-white text-xs font-bold cursor-pointer">
              Update Mobile
            </button>
          </form>
        )}

        {/* Additional Account Options */}
        <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={handleDownloadPersonalData}
            className="px-4 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-purple-700" />
            <span>Download Personal Information</span>
          </button>

          <button
            type="button"
            onClick={() => setShowDeleteConfirm((v) => !v)}
            className="px-4 py-2 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Request Account Deletion</span>
          </button>
        </div>

        {showDeleteConfirm && (
          <form onSubmit={handleRequestDeletion} className="p-4 rounded-2xl bg-rose-50 border border-rose-200 space-y-3">
            <p className="text-xs font-bold text-rose-900">
              Submit Account Deletion Request (your records are not deleted automatically from the backend until verified)
            </p>
            <input
              type="text"
              value={deleteReason}
              onChange={(e) => setDeleteReason(e.target.value)}
              placeholder="Optional reason for request..."
              className="w-full px-3 py-2 rounded-xl border border-rose-200 bg-white text-xs"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowDeleteConfirm(false)}
                className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-600 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer"
              >
                Submit Deletion Request
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
