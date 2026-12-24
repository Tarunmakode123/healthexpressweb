import React, { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  UserCheck, CheckCircle2, AlertCircle, Upload, ShieldCheck,
  Clock, XCircle, ArrowRight, Bike, MapPin, FileText
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import {
  uploadPartnerDocument,
  submitDriverApplication,
  fetchMyDriverApplications
} from '../../services/onboardingService';

const QUALIFICATIONS = ['DMLT', 'B.Sc MLT', 'GNM', 'B.Sc Nursing', 'ANM / Paramedical', 'Other'];
const VEHICLES = [
  { id: 'TWO_WHEELER', label: 'Two Wheeler (Bike / Scooter)' },
  { id: 'FOUR_WHEELER', label: 'Four Wheeler' },
  { id: 'BICYCLE', label: 'Bicycle' },
  { id: 'PUBLIC_TRANSIT', label: 'Public Transit' },
  { id: 'OTHER', label: 'Other' }
];

export default function PhlebotomistOnboardingPage() {
  const { user, session, isPhlebotomist } = useAuth();
  const [applications, setApplications] = useState([]);
  const [loadingApps, setLoadingApps] = useState(false);

  const [form, setForm] = useState({
    full_name: user?.name || '',
    phone_e164: user?.phone || '',
    email: user?.email || '',
    city: 'Bengaluru',
    pincodes: '',
    qualification: 'DMLT',
    experience_years: '1',
    vehicle_type: 'TWO_WHEELER',
    vehicle_number: '',
    notes: ''
  });

  const [certFile, setCertFile] = useState(null);
  const [govIdFile, setGovIdFile] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [submittedOk, setSubmittedOk] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (user) {
      setForm((prev) => ({
        ...prev,
        full_name: prev.full_name || user.name || '',
        phone_e164: prev.phone_e164 || user.phone || '',
        email: prev.email || user.email || ''
      }));
    }
  }, [user]);

  const loadMyApplications = useCallback(async () => {
    if (!session?.user?.id) return;
    setLoadingApps(true);
    const res = await fetchMyDriverApplications(session.user.id);
    if (res.success) setApplications(res.applications || []);
    setLoadingApps(false);
  }, [session?.user?.id]);

  useEffect(() => {
    loadMyApplications();
  }, [loadMyApplications]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setSubmitting(true);

    try {
      const docPaths = {};
      if (session?.user?.id) {
        if (certFile) {
          const up = await uploadPartnerDocument(certFile, session.user.id, 'qualification_cert');
          if (!up.success) throw new Error(up.error);
          docPaths.qualification_cert = up.path;
        }
        if (govIdFile) {
          const up = await uploadPartnerDocument(govIdFile, session.user.id, 'gov_id');
          if (!up.success) throw new Error(up.error);
          docPaths.gov_id = up.path;
        }
      }

      const res = await submitDriverApplication({
        ...form,
        applicant_user_id: session?.user?.id || null,
        doc_paths: docPaths
      });

      if (!res.success) throw new Error(res.error);
      setSubmittedOk(true);
      await loadMyApplications();
    } catch (err) {
      setErrorMsg(err.message || 'Could not submit application.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FFFFFF] pb-20">
      <section className="bg-gradient-to-b from-purple-50/70 via-white to-slate-50/60 border-b border-slate-200/80 py-6">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-purple-100 text-purple-900 text-[11px] font-bold uppercase tracking-wider">
              <Bike className="w-3.5 h-3.5" /> Field Partner Onboarding
            </span>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
              Join HealthExpress as a Certified Phlebotomist
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 max-w-2xl">
              Submit your profile, serviceable pincodes, and qualification details. Our onboarding team reviews applications and notifies you upon approval.
            </p>
          </div>
          {isPhlebotomist && (
            <Link
              to="/phlebotomist"
              className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 shrink-0"
            >
              <span>Open Driver Portal</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          )}
        </div>
      </section>

      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Form */}
        <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 shadow-sm p-6">
          {!session?.user && (
            <div className="mb-5 p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-center justify-between gap-3">
              <span>Sign in first so you can upload certificates and track live approval status.</span>
              <Link to="/auth" className="px-3 py-1.5 rounded-lg bg-amber-600 text-white font-bold shrink-0">
                Sign In
              </Link>
            </div>
          )}

          {submittedOk ? (
            <div className="py-8 text-center space-y-3">
              <CheckCircle2 className="w-12 h-12 text-emerald-600 mx-auto" />
              <h2 className="text-lg font-extrabold text-slate-900">Application Submitted!</h2>
              <p className="text-xs text-slate-600 max-w-md mx-auto">
                Your phlebotomist onboarding application is now <strong>PENDING</strong> admin review. You will receive an update once approved or if any clarification is needed.
              </p>
              <button
                type="button"
                onClick={() => setSubmittedOk(false)}
                className="px-4 py-2 rounded-xl bg-purple-700 text-white text-xs font-bold cursor-pointer"
              >
                Submit Another Update
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4 text-xs">
              <h2 className="text-base font-bold text-slate-900 border-b border-slate-100 pb-2">
                Applicant Details
              </h2>

              {errorMsg && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Full Name *</label>
                  <input
                    type="text"
                    required
                    value={form.full_name}
                    onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                    placeholder="e.g., Rahul Sharma"
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300 focus:outline-none focus:border-purple-600"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Mobile Number *</label>
                  <input
                    type="tel"
                    required
                    value={form.phone_e164}
                    onChange={(e) => setForm({ ...form, phone_e164: e.target.value })}
                    placeholder="+91 98XXXXXXXX"
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300 focus:outline-none focus:border-purple-600"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Email Address *</label>
                  <input
                    type="email"
                    required
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                    placeholder="rahul@example.com"
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300 focus:outline-none focus:border-purple-600"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Operating City *</label>
                  <input
                    type="text"
                    required
                    value={form.city}
                    onChange={(e) => setForm({ ...form, city: e.target.value })}
                    placeholder="Bengaluru"
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300 focus:outline-none focus:border-purple-600"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Serviceable 6-Digit Pincodes (comma separated)</label>
                <input
                  type="text"
                  value={form.pincodes}
                  onChange={(e) => setForm({ ...form, pincodes: e.target.value })}
                  placeholder="e.g., 560016, 560038, 560001"
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-300 focus:outline-none focus:border-purple-600"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Qualification *</label>
                  <select
                    value={form.qualification}
                    onChange={(e) => setForm({ ...form, qualification: e.target.value })}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-white focus:outline-none focus:border-purple-600"
                  >
                    {QUALIFICATIONS.map((q) => <option key={q} value={q}>{q}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Experience (Years)</label>
                  <input
                    type="number"
                    min="0"
                    max="40"
                    value={form.experience_years}
                    onChange={(e) => setForm({ ...form, experience_years: e.target.value })}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300 focus:outline-none focus:border-purple-600"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Vehicle Type</label>
                  <select
                    value={form.vehicle_type}
                    onChange={(e) => setForm({ ...form, vehicle_type: e.target.value })}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-white focus:outline-none focus:border-purple-600"
                  >
                    {VEHICLES.map((v) => <option key={v.id} value={v.id}>{v.label}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Vehicle Number (if motorized)</label>
                  <input
                    type="text"
                    value={form.vehicle_number}
                    onChange={(e) => setForm({ ...form, vehicle_number: e.target.value })}
                    placeholder="e.g., KA01AB1234"
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300 focus:outline-none focus:border-purple-600"
                  />
                </div>
              </div>

              {session?.user && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                  <label className="block border border-dashed border-slate-300 rounded-xl p-3 cursor-pointer hover:border-purple-500">
                    <span className="font-semibold text-slate-700 flex items-center gap-1.5 mb-1">
                      <Upload className="w-3.5 h-3.5 text-purple-600" /> DMLT / Nursing Certificate
                    </span>
                    <input
                      type="file"
                      accept=".pdf,.jpg,.jpeg,.png,.webp"
                      onChange={(e) => setCertFile(e.target.files?.[0] || null)}
                      className="text-[11px] text-slate-500 w-full"
                    />
                  </label>
                  <label className="block border border-dashed border-slate-300 rounded-xl p-3 cursor-pointer hover:border-purple-500">
                    <span className="font-semibold text-slate-700 flex items-center gap-1.5 mb-1">
                      <FileText className="w-3.5 h-3.5 text-purple-600" /> Government Photo ID
                    </span>
                    <input
                      type="file"
                      accept=".pdf,.jpg,.jpeg,.png,.webp"
                      onChange={(e) => setGovIdFile(e.target.files?.[0] || null)}
                      className="text-[11px] text-slate-500 w-full"
                    />
                  </label>
                </div>
              )}

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Additional Notes</label>
                <textarea
                  rows={2}
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  placeholder="Preferred shift timings or prior diagnostic lab experience..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 focus:outline-none focus:border-purple-600"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-3 rounded-xl bg-purple-700 hover:bg-purple-800 disabled:opacity-50 text-white font-bold text-xs sm:text-sm cursor-pointer shadow-md"
              >
                {submitting ? 'Submitting Application...' : 'Submit Phlebotomist Application'}
              </button>
            </form>
          )}
        </div>

        {/* Status Tracker Sidebar */}
        <div className="lg:col-span-5 space-y-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-3">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-purple-700" />
              <span>Your Application Status</span>
            </h3>
            {!session?.user ? (
              <p className="text-xs text-slate-500">Sign in to view your submitted application status and approval updates.</p>
            ) : loadingApps ? (
              <p className="text-xs text-slate-500">Checking applications...</p>
            ) : applications.length === 0 ? (
              <p className="text-xs text-slate-500">No applications submitted under this account yet.</p>
            ) : (
              <div className="space-y-3">
                {applications.map((app) => (
                  <div key={app.id} className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 space-y-1.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-slate-900">{app.full_name}</span>
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold inline-flex items-center gap-1 ${
                        app.status === 'APPROVED'
                          ? 'bg-emerald-100 text-emerald-800'
                          : app.status === 'REJECTED'
                          ? 'bg-rose-100 text-rose-800'
                          : 'bg-amber-100 text-amber-800'
                      }`}>
                        {app.status === 'APPROVED' ? <UserCheck className="w-3 h-3" /> : app.status === 'REJECTED' ? <XCircle className="w-3 h-3" /> : <Clock className="w-3 h-3" />}
                        {app.status}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500 flex items-center gap-1">
                      <MapPin className="w-3 h-3" /> {app.city} • {app.qualification}
                    </div>
                    {app.status === 'REJECTED' && app.rejection_reason && (
                      <div className="p-2 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-[11px]">
                        <strong>Reason:</strong> {app.rejection_reason}
                      </div>
                    )}
                    {app.status === 'APPROVED' && (
                      <Link to="/phlebotomist" className="inline-flex items-center gap-1 text-purple-700 font-bold text-[11px] hover:underline pt-1">
                        <span>Go to Phlebotomist Dashboard</span>
                        <ArrowRight className="w-3 h-3" />
                      </Link>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
