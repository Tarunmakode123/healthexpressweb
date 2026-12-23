import React, { useState, useEffect } from 'react';
import { Activity, Plus, Trash2, Save, Users } from 'lucide-react';
import { saveMemberHealthProfile } from '../../services/patientProfileService';

const EXISTING_CONDITIONS = [
  'Diabetes', 'Hypertension', 'Thyroid disorders', 'Heart disease', 'Kidney disease',
  'Liver disease', 'Asthma', 'PCOS', 'High cholesterol', 'Obesity',
  'Cancer history', 'Autoimmune disorders', 'Other', 'None known',
];

const ALLERGY_CATEGORIES = ['Medication allergies', 'Food allergies', 'Environmental allergies', 'Other', 'No known allergies'];
const FAMILY_CONDITIONS = ['Diabetes', 'Heart disease', 'Cancer', 'Hypertension', 'Stroke', 'Thyroid disorders', 'Kidney disease', 'Other inherited conditions'];
const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];

const EMPTY_HEALTH_PROFILE = {
  height_cm: '',
  weight_kg: '',
  blood_group: '',
  smoking_status: 'Never',
  alcohol_consumption: 'Never',
  activity_level: 'Moderate',
  dietary_preference: 'Vegetarian',
  conditions: [],
  condition_year: '',
  condition_status: '',
  condition_notes: '',
  medications: [],
  allergies: [],
  family_history: [],
  female_health: {
    menstrual_cycle: '',
    pregnancy_status: '',
    pregnancy_history: '',
    menopause_status: '',
    pcos_history: '',
    reproductive_notes: '',
  },
  additional: {
    sleep_patterns: '',
    exercise_frequency: '',
    dietary_habits: '',
    stress_wellbeing: '',
    wearable_integration: '',
    genetic_testing: '',
  },
};

export default function HealthProfilePanel({ userId, patient, familyMembers = [], onOpenUploadRecord, onUpdated }) {
  const [selectedMemberId, setSelectedMemberId] = useState(''); // '' = primary account holder
  const [profile, setProfile] = useState(EMPTY_HEALTH_PROFILE);
  const [medDraft, setMedDraft] = useState({ name: '', dosage: '', frequency: '', start_date: '' });
  const [famHistDraft, setFamHistDraft] = useState({ condition: 'Diabetes', relationship: 'Father', age_of_diagnosis: '' });
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState(null);

  const selectedMember = familyMembers.find((m) => m.id === selectedMemberId) || null;
  const activeGender = selectedMember ? selectedMember.gender : patient?.gender;
  const showFemaleSection = String(activeGender || '').toLowerCase() === 'female';

  useEffect(() => {
    const raw = selectedMember ? selectedMember.health_profile : patient?.health_profile;
    setProfile({
      ...EMPTY_HEALTH_PROFILE,
      ...(raw || {}),
      female_health: { ...EMPTY_HEALTH_PROFILE.female_health, ...(raw?.female_health || {}) },
      additional: { ...EMPTY_HEALTH_PROFILE.additional, ...(raw?.additional || {}) },
    });
    setStatusMsg(null);
  }, [selectedMemberId, selectedMember, patient]);

  const toggleCondition = (cond) => {
    setProfile((prev) => {
      const exists = prev.conditions.includes(cond);
      if (cond === 'None known') {
        return { ...prev, conditions: exists ? [] : ['None known'] };
      }
      const next = exists
        ? prev.conditions.filter((c) => c !== cond)
        : [...prev.conditions.filter((c) => c !== 'None known'), cond];
      return { ...prev, conditions: next };
    });
  };

  const toggleAllergy = (item) => {
    setProfile((prev) => {
      const exists = prev.allergies.includes(item);
      if (item === 'No known allergies') {
        return { ...prev, allergies: exists ? [] : ['No known allergies'] };
      }
      const next = exists
        ? prev.allergies.filter((a) => a !== item)
        : [...prev.allergies.filter((a) => a !== 'No known allergies'), item];
      return { ...prev, allergies: next };
    });
  };

  const handleAddMedication = () => {
    if (!medDraft.name.trim()) return;
    setProfile((prev) => ({ ...prev, medications: [...prev.medications, { ...medDraft }] }));
    setMedDraft({ name: '', dosage: '', frequency: '', start_date: '' });
  };

  const handleAddFamilyHistory = () => {
    setProfile((prev) => ({ ...prev, family_history: [...prev.family_history, { ...famHistDraft }] }));
    setFamHistDraft({ condition: 'Diabetes', relationship: 'Father', age_of_diagnosis: '' });
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setStatusMsg(null);
    const res = await saveMemberHealthProfile(userId, selectedMemberId || null, profile);
    setSaving(false);
    if (!res.success) {
      setStatusMsg({ type: 'error', text: res.error || 'Could not save health profile.' });
      return;
    }
    setStatusMsg({ type: 'success', text: 'Health profile saved.' });
    if (onUpdated) onUpdated();
  };

  return (
    <div className="space-y-6 text-left">
      {statusMsg && (
        <div className={`p-3.5 rounded-2xl text-xs font-bold border ${statusMsg.type === 'error' ? 'bg-rose-50 text-rose-700 border-rose-200' : 'bg-emerald-50 text-emerald-700 border-emerald-200'}`}>
          {statusMsg.text}
        </div>
      )}

      {/* Member Selector (Separate Health Profile per Family Member) */}
      <div className="bg-white rounded-3xl p-5 border border-slate-200 shadow-sm flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Users className="w-5 h-5 text-purple-700" />
          <div>
            <h2 className="text-base font-black text-slate-900">Health Profile (Optional &amp; Progressive)</h2>
            <p className="text-xs text-slate-500">Maintained separately for every family member. Never required to place a booking.</p>
          </div>
        </div>
        <select
          value={selectedMemberId}
          onChange={(e) => setSelectedMemberId(e.target.value)}
          className="px-3.5 py-2 rounded-xl border border-purple-200 bg-purple-50 text-purple-900 text-xs font-bold"
        >
          <option value="">{patient?.full_name || 'Primary Account Holder (Self)'}</option>
          {familyMembers.map((m) => (
            <option key={m.id} value={m.id}>
              {m.full_name} ({m.relation})
            </option>
          ))}
        </select>
      </div>

      <form onSubmit={handleSave} className="space-y-6">
        {/* A. Basic Health Info */}
        <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-sm space-y-4">
          <h3 className="text-sm font-black text-slate-900 flex items-center gap-2">
            <Activity className="w-4 h-4 text-purple-700" />
            <span>A. Basic Health Information</span>
          </h3>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Height (cm)</label>
              <input type="number" value={profile.height_cm} onChange={(e) => setProfile({ ...profile, height_cm: e.target.value })} placeholder="170" className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold" />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Weight (kg)</label>
              <input type="number" value={profile.weight_kg} onChange={(e) => setProfile({ ...profile, weight_kg: e.target.value })} placeholder="68" className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold" />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Blood Group</label>
              <select value={profile.blood_group} onChange={(e) => setProfile({ ...profile, blood_group: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold bg-white">
                <option value="">Select</option>
                {BLOOD_GROUPS.map((bg) => <option key={bg} value={bg}>{bg}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Smoking Status</label>
              <select value={profile.smoking_status} onChange={(e) => setProfile({ ...profile, smoking_status: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold bg-white">
                {['Never', 'Former', 'Current'].map((o) => <option key={o} value={o}>{o}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Alcohol Consumption</label>
              <select value={profile.alcohol_consumption} onChange={(e) => setProfile({ ...profile, alcohol_consumption: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold bg-white">
                {['Never', 'Occasionally', 'Regularly'].map((o) => <option key={o} value={o}>{o}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Activity Level</label>
              <select value={profile.activity_level} onChange={(e) => setProfile({ ...profile, activity_level: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold bg-white">
                {['Sedentary', 'Light', 'Moderate', 'Active'].map((o) => <option key={o} value={o}>{o}</option>)}
              </select>
            </div>
            <div className="col-span-2">
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Dietary Preference</label>
              <select value={profile.dietary_preference} onChange={(e) => setProfile({ ...profile, dietary_preference: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold bg-white">
                {['Vegetarian', 'Non-vegetarian', 'Vegan', 'Other'].map((o) => <option key={o} value={o}>{o}</option>)}
              </select>
            </div>
          </div>
        </div>

        {/* B. Medical History */}
        <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-sm space-y-4">
          <h3 className="text-sm font-black text-slate-900">B. Medical History (Existing Health Conditions)</h3>
          <div className="flex flex-wrap gap-2">
            {EXISTING_CONDITIONS.map((cond) => {
              const active = profile.conditions.includes(cond);
              return (
                <button
                  key={cond}
                  type="button"
                  onClick={() => toggleCondition(cond)}
                  className={`px-3 py-1.5 rounded-full text-xs font-bold border transition-colors cursor-pointer ${
                    active ? 'bg-purple-900 text-white border-purple-900' : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-purple-300'
                  }`}
                >
                  {cond}
                </button>
              );
            })}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
            <input type="text" value={profile.condition_year} onChange={(e) => setProfile({ ...profile, condition_year: e.target.value })} placeholder="Year diagnosed (optional)" className="px-3 py-2 rounded-xl border border-slate-200 text-xs" />
            <input type="text" value={profile.condition_status} onChange={(e) => setProfile({ ...profile, condition_status: e.target.value })} placeholder="Current status (e.g. Managed)" className="px-3 py-2 rounded-xl border border-slate-200 text-xs" />
            <input type="text" value={profile.condition_notes} onChange={(e) => setProfile({ ...profile, condition_notes: e.target.value })} placeholder="Additional notes" className="px-3 py-2 rounded-xl border border-slate-200 text-xs" />
          </div>
        </div>

        {/* C. Medications & Allergies */}
        <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-black text-slate-900">C. Medications &amp; Allergies</h3>
            {onOpenUploadRecord && (
              <button type="button" onClick={onOpenUploadRecord} className="text-xs font-bold text-purple-700 hover:underline cursor-pointer">
                + Upload Prescription / Document instead
              </button>
            )}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-5 gap-2">
            <input type="text" value={medDraft.name} onChange={(e) => setMedDraft({ ...medDraft, name: e.target.value })} placeholder="Medicine name" className="px-3 py-2 rounded-xl border border-slate-200 text-xs" />
            <input type="text" value={medDraft.dosage} onChange={(e) => setMedDraft({ ...medDraft, dosage: e.target.value })} placeholder="Dosage (optional)" className="px-3 py-2 rounded-xl border border-slate-200 text-xs" />
            <input type="text" value={medDraft.frequency} onChange={(e) => setMedDraft({ ...medDraft, frequency: e.target.value })} placeholder="Frequency" className="px-3 py-2 rounded-xl border border-slate-200 text-xs" />
            <input type="date" value={medDraft.start_date} onChange={(e) => setMedDraft({ ...medDraft, start_date: e.target.value })} className="px-3 py-2 rounded-xl border border-slate-200 text-xs" />
            <button type="button" onClick={handleAddMedication} className="px-3 py-2 rounded-xl bg-purple-100 text-purple-900 text-xs font-bold hover:bg-purple-200 cursor-pointer flex items-center justify-center gap-1">
              <Plus className="w-3.5 h-3.5" /> Add
            </button>
          </div>
          {profile.medications.length > 0 && (
            <div className="space-y-1.5">
              {profile.medications.map((m, idx) => (
                <div key={idx} className="flex items-center justify-between px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs">
                  <span><strong>{m.name}</strong> {m.dosage ? `• ${m.dosage}` : ''} {m.frequency ? `• ${m.frequency}` : ''} {m.start_date ? `(Since ${m.start_date})` : ''}</span>
                  <button type="button" onClick={() => setProfile((p) => ({ ...p, medications: p.medications.filter((_, i) => i !== idx) }))} className="text-rose-600 cursor-pointer"><Trash2 className="w-3.5 h-3.5" /></button>
                </div>
              ))}
            </div>
          )}
          <div className="pt-2 space-y-2">
            <div className="text-xs font-bold text-slate-700">Allergies</div>
            <div className="flex flex-wrap gap-2">
              {ALLERGY_CATEGORIES.map((a) => {
                const active = profile.allergies.includes(a);
                return (
                  <button key={a} type="button" onClick={() => toggleAllergy(a)} className={`px-3 py-1.5 rounded-full text-xs font-bold border cursor-pointer ${active ? 'bg-purple-900 text-white border-purple-900' : 'bg-slate-50 text-slate-700 border-slate-200'}`}>
                    {a}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* D. Family Medical History */}
        <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-sm space-y-4">
          <h3 className="text-sm font-black text-slate-900">D. Family Medical History</h3>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
            <select value={famHistDraft.condition} onChange={(e) => setFamHistDraft({ ...famHistDraft, condition: e.target.value })} className="px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white">
              {FAMILY_CONDITIONS.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
            <input type="text" value={famHistDraft.relationship} onChange={(e) => setFamHistDraft({ ...famHistDraft, relationship: e.target.value })} placeholder="Relationship (e.g. Father)" className="px-3 py-2 rounded-xl border border-slate-200 text-xs" />
            <input type="text" value={famHistDraft.age_of_diagnosis} onChange={(e) => setFamHistDraft({ ...famHistDraft, age_of_diagnosis: e.target.value })} placeholder="Approx. age at diagnosis" className="px-3 py-2 rounded-xl border border-slate-200 text-xs" />
            <button type="button" onClick={handleAddFamilyHistory} className="px-3 py-2 rounded-xl bg-purple-100 text-purple-900 text-xs font-bold hover:bg-purple-200 cursor-pointer flex items-center justify-center gap-1">
              <Plus className="w-3.5 h-3.5" /> Add History
            </button>
          </div>
          {profile.family_history.length > 0 && (
            <div className="space-y-1.5">
              {profile.family_history.map((fh, idx) => (
                <div key={idx} className="flex items-center justify-between px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs">
                  <span><strong>{fh.condition}</strong> — {fh.relationship} {fh.age_of_diagnosis ? `(Age ~${fh.age_of_diagnosis})` : ''}</span>
                  <button type="button" onClick={() => setProfile((p) => ({ ...p, family_history: p.family_history.filter((_, i) => i !== idx) }))} className="text-rose-600 cursor-pointer"><Trash2 className="w-3.5 h-3.5" /></button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* E. Female-Specific Health Information (Shown only when relevant) */}
        {showFemaleSection && (
          <div className="bg-white rounded-3xl p-6 border border-purple-200 shadow-sm space-y-4">
            <h3 className="text-sm font-black text-slate-900">E. Female-Specific Health Information (Optional)</h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input type="text" value={profile.female_health.menstrual_cycle} onChange={(e) => setProfile({ ...profile, female_health: { ...profile.female_health, menstrual_cycle: e.target.value } })} placeholder="Menstrual cycle info" className="px-3 py-2 rounded-xl border border-slate-200 text-xs" />
              <input type="text" value={profile.female_health.pregnancy_status} onChange={(e) => setProfile({ ...profile, female_health: { ...profile.female_health, pregnancy_status: e.target.value } })} placeholder="Pregnancy status" className="px-3 py-2 rounded-xl border border-slate-200 text-xs" />
              <input type="text" value={profile.female_health.pregnancy_history} onChange={(e) => setProfile({ ...profile, female_health: { ...profile.female_health, pregnancy_history: e.target.value } })} placeholder="Pregnancy history" className="px-3 py-2 rounded-xl border border-slate-200 text-xs" />
              <input type="text" value={profile.female_health.menopause_status} onChange={(e) => setProfile({ ...profile, female_health: { ...profile.female_health, menopause_status: e.target.value } })} placeholder="Menopause status" className="px-3 py-2 rounded-xl border border-slate-200 text-xs" />
              <input type="text" value={profile.female_health.pcos_history} onChange={(e) => setProfile({ ...profile, female_health: { ...profile.female_health, pcos_history: e.target.value } })} placeholder="PCOS / PCOD history" className="px-3 py-2 rounded-xl border border-slate-200 text-xs" />
              <input type="text" value={profile.female_health.reproductive_notes} onChange={(e) => setProfile({ ...profile, female_health: { ...profile.female_health, reproductive_notes: e.target.value } })} placeholder="Relevant reproductive notes" className="px-3 py-2 rounded-xl border border-slate-200 text-xs" />
            </div>
          </div>
        )}

        {/* F. Additional Health Info */}
        <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-sm space-y-4">
          <h3 className="text-sm font-black text-slate-900">F. Additional Lifestyle &amp; Preventive Info (Optional)</h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input type="text" value={profile.additional.sleep_patterns} onChange={(e) => setProfile({ ...profile, additional: { ...profile.additional, sleep_patterns: e.target.value } })} placeholder="Sleep patterns (e.g. 7 hrs)" className="px-3 py-2 rounded-xl border border-slate-200 text-xs" />
            <input type="text" value={profile.additional.exercise_frequency} onChange={(e) => setProfile({ ...profile, additional: { ...profile.additional, exercise_frequency: e.target.value } })} placeholder="Exercise frequency" className="px-3 py-2 rounded-xl border border-slate-200 text-xs" />
            <input type="text" value={profile.additional.stress_wellbeing} onChange={(e) => setProfile({ ...profile, additional: { ...profile.additional, stress_wellbeing: e.target.value } })} placeholder="Stress & wellbeing" className="px-3 py-2 rounded-xl border border-slate-200 text-xs" />
            <input type="text" value={profile.additional.wearable_integration} onChange={(e) => setProfile({ ...profile, additional: { ...profile.additional, wearable_integration: e.target.value } })} placeholder="Wearable device (optional)" className="px-3 py-2 rounded-xl border border-slate-200 text-xs" />
            <input type="text" value={profile.additional.genetic_testing} onChange={(e) => setProfile({ ...profile, additional: { ...profile.additional, genetic_testing: e.target.value } })} placeholder="Genetic testing history" className="px-3 py-2 rounded-xl border border-slate-200 text-xs sm:col-span-2" />
          </div>
        </div>

        <div className="flex justify-end">
          <button type="submit" disabled={saving} className="px-6 py-2.5 rounded-xl bg-purple-900 hover:bg-purple-800 text-white text-xs font-bold flex items-center gap-2 cursor-pointer shadow-sm">
            <Save className="w-4 h-4" />
            <span>{saving ? 'Saving...' : 'Save Health Profile'}</span>
          </button>
        </div>
      </form>
    </div>
  );
}
