import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  SlidersHorizontal, Shield, Coins, Gift, CreditCard, Copy, Check,
  Download, Trash2, Save, Send, Users
} from 'lucide-react';
import {
  DEFAULT_PREFERENCES,
  PURPOSE_CONSENTS,
  savePatientPreferences,
  savePatientConsent,
  submitAccountDeletionRequest,
  sendReferralInvite,
} from '../../services/patientProfileService';
import { openPrintablePersonalSummary } from '../../utils/personalDataPdf';

export function PreferencesPanel({ userId, initialPreferences, onUpdated }) {
  const [prefs, setPrefs] = useState({ ...DEFAULT_PREFERENCES, ...(initialPreferences || {}) });
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState('');

  useEffect(() => {
    setPrefs({ ...DEFAULT_PREFERENCES, ...(initialPreferences || {}) });
  }, [initialPreferences]);

  const toggleArr = (key, val) => {
    setPrefs((prev) => {
      const arr = Array.isArray(prev[key]) ? prev[key] : [];
      return { ...prev, [key]: arr.includes(val) ? arr.filter((v) => v !== val) : [...arr, val] };
    });
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    await savePatientPreferences(userId, prefs);
    setSaving(false);
    setMsg('Preferences saved.');
    if (onUpdated) onUpdated();
  };

  return (
    <form onSubmit={handleSave} className="bg-white rounded-3xl p-6 border border-slate-200 shadow-sm space-y-5 text-left">
      <div className="border-b border-slate-100 pb-4">
        <h2 className="text-base font-black text-slate-900 flex items-center gap-2">
          <SlidersHorizontal className="w-5 h-5 text-purple-700" />
          <span>Communication &amp; Service Preferences</span>
        </h2>
        <p className="text-xs text-slate-500 mt-0.5">Essential service notifications are kept separate from optional marketing communication.</p>
      </div>

      {msg && <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold">{msg}</div>}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="block text-[11px] font-bold text-slate-600 mb-1">Preferred Language</label>
          <select value={prefs.preferred_language} onChange={(e) => setPrefs({ ...prefs, preferred_language: e.target.value })} className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-xs font-semibold bg-white">
            {['English', 'Hindi', 'Kannada', 'Tamil', 'Telugu', 'Marathi'].map((l) => <option key={l} value={l}>{l}</option>)}
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-bold text-slate-600 mb-1">Preferred Contact Time</label>
          <select value={prefs.preferred_contact_time} onChange={(e) => setPrefs({ ...prefs, preferred_contact_time: e.target.value })} className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-xs font-semibold bg-white">
            {['Morning', 'Afternoon', 'Evening'].map((t) => <option key={t} value={t}>{t}</option>)}
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-bold text-slate-600 mb-1">Report Delivery</label>
          <select value={prefs.report_delivery} onChange={(e) => setPrefs({ ...prefs, report_delivery: e.target.value })} className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-xs font-semibold bg-white">
            {['Account', 'WhatsApp', 'Email'].map((r) => <option key={r} value={r}>{r}</option>)}
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-bold text-slate-600 mb-1">Health Reminders (24h &amp; 4h)</label>
          <select value={prefs.health_reminders ? 'enabled' : 'disabled'} onChange={(e) => setPrefs({ ...prefs, health_reminders: e.target.value === 'enabled' })} className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-xs font-semibold bg-white">
            <option value="enabled">Enabled</option>
            <option value="disabled">Disabled</option>
          </select>
        </div>
      </div>

      <div className="space-y-2">
        <div className="text-[11px] font-bold text-slate-600">Communication Channels</div>
        <div className="flex flex-wrap gap-2">
          {['WhatsApp', 'SMS', 'Email'].map((ch) => (
            <button key={ch} type="button" onClick={() => toggleArr('communication_channels', ch)} className={`px-3 py-1.5 rounded-full text-xs font-bold border cursor-pointer ${prefs.communication_channels?.includes(ch) ? 'bg-purple-900 text-white border-purple-900' : 'bg-slate-50 text-slate-700 border-slate-200'}`}>
              {ch}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-2">
        <div className="text-[11px] font-bold text-slate-600">Service Notification Categories</div>
        <div className="flex flex-wrap gap-2">
          {['Booking', 'Reports', 'Reminders'].map((nt) => (
            <button key={nt} type="button" onClick={() => toggleArr('notification_types', nt)} className={`px-3 py-1.5 rounded-full text-xs font-bold border cursor-pointer ${prefs.notification_types?.includes(nt) ? 'bg-purple-900 text-white border-purple-900' : 'bg-slate-50 text-slate-700 border-slate-200'}`}>
              {nt}
            </button>
          ))}
        </div>
      </div>

      <label className="flex items-center justify-between p-4 rounded-2xl bg-slate-50 border border-slate-200 cursor-pointer">
        <div>
          <div className="text-xs font-bold text-slate-900">Marketing &amp; Promotional Offers</div>
          <div className="text-[11px] text-slate-500">Opt-in to promotional offers (separate from essential booking &amp; report alerts).</div>
        </div>
        <input type="checkbox" checked={Boolean(prefs.marketing_opt_in)} onChange={(e) => setPrefs({ ...prefs, marketing_opt_in: e.target.checked })} className="w-4 h-4 accent-purple-700" />
      </label>

      <div className="flex justify-end">
        <button type="submit" disabled={saving} className="px-5 py-2.5 rounded-xl bg-purple-900 hover:bg-purple-800 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer">
          <Save className="w-4 h-4" />
          <span>{saving ? 'Saving...' : 'Save Preferences'}</span>
        </button>
      </div>
    </form>
  );
}

export function PrivacyAndConsentPanel({ userId, consents = {}, familyMembers = [], onOpenFamilyTab, onUpdated }) {
  const [localConsents, setLocalConsents] = useState(consents);
  const [statusMsg, setStatusMsg] = useState('');
  const [showDel, setShowDel] = useState(false);
  const [delReason, setDelReason] = useState('');

  useEffect(() => {
    setLocalConsents(consents || {});
  }, [consents]);

  const handleToggleConsent = async (purpose, granted) => {
    setLocalConsents((prev) => ({ ...prev, [purpose]: granted }));
    await savePatientConsent(userId, purpose, granted);
    setStatusMsg(granted ? 'Consent granted.' : 'Consent withdrawn.');
    if (onUpdated) onUpdated();
  };

  const handleExportData = () => {
    openPrintablePersonalSummary({
      title: 'Privacy & Consent Summary',
      subtitle: 'Purpose-specific consents and family access overview',
      rows: [
        ...PURPOSE_CONSENTS.map((item) => [
          item.title,
          localConsents[item.purpose] ? 'Granted' : 'Not granted / Withdrawn',
        ]),
        ['Family Members Linked', String(familyMembers.length)],
      ],
    });
  };

  const handleDeletionSubmit = async (e) => {
    e.preventDefault();
    await submitAccountDeletionRequest(userId, delReason);
    setShowDel(false);
    setDelReason('');
    setStatusMsg('Account deletion request logged. Backend records are preserved pending support verification.');
  };

  return (
    <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-sm space-y-5 text-left">
      <div className="border-b border-slate-100 pb-4">
        <h2 className="text-base font-black text-slate-900 flex items-center gap-2">
          <Shield className="w-5 h-5 text-purple-700" />
          <span>Privacy &amp; Purpose-Specific Consent</span>
        </h2>
        <p className="text-xs text-slate-500 mt-0.5">
          Every consent is granular and purpose-specific. Account ownership does not automatically grant access to a family member&apos;s medical records.
        </p>
      </div>

      {statusMsg && <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold">{statusMsg}</div>}

      <div className="space-y-3">
        {PURPOSE_CONSENTS.map((item) => (
          <label key={item.purpose} className="flex items-start justify-between gap-4 p-4 rounded-2xl bg-slate-50 border border-slate-200 cursor-pointer">
            <div>
              <div className="text-xs font-bold text-slate-900">{item.title}</div>
              <div className="text-[11px] text-slate-500 mt-0.5">{item.description}</div>
            </div>
            <input
              type="checkbox"
              checked={Boolean(localConsents[item.purpose])}
              onChange={(e) => handleToggleConsent(item.purpose, e.target.checked)}
              className="w-4 h-4 mt-1 accent-purple-700 shrink-0"
            />
          </label>
        ))}
      </div>

      {/* Family Member Access Permissions Summary */}
      <div className="p-4 rounded-2xl bg-purple-50/70 border border-purple-200 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="text-xs font-bold text-purple-950 flex items-center gap-1.5">
            <Users className="w-4 h-4 text-purple-700" />
            <span>Family Member Access Permissions ({familyMembers.length})</span>
          </div>
          {onOpenFamilyTab && (
            <button type="button" onClick={onOpenFamilyTab} className="text-xs font-bold text-purple-700 hover:underline cursor-pointer">
              Manage Permissions →
            </button>
          )}
        </div>
        <p className="text-[11px] text-purple-900/80">
          Booking management is separated from viewing diagnostic reports and medical records for each family member.
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
        <div className="flex flex-wrap gap-3 text-xs font-bold">
          <Link to="/legal/privacy" className="text-purple-700 hover:underline">Privacy Policy</Link>
          <Link to="/legal/terms" className="text-purple-700 hover:underline">Terms of Service</Link>
          <button type="button" onClick={handleExportData} className="text-slate-700 hover:underline inline-flex items-center gap-1 cursor-pointer">
            <Download className="w-3.5 h-3.5" /> Data Download Request
          </button>
        </div>

        <button type="button" onClick={() => setShowDel((v) => !v)} className="px-3.5 py-2 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer">
          <Trash2 className="w-3.5 h-3.5" /> Account Deletion Request
        </button>
      </div>

      {showDel && (
        <form onSubmit={handleDeletionSubmit} className="p-4 rounded-2xl bg-rose-50 border border-rose-200 space-y-2">
          <input type="text" value={delReason} onChange={(e) => setDelReason(e.target.value)} placeholder="Reason for deletion request..." className="w-full px-3 py-2 rounded-xl border border-rose-200 bg-white text-xs" />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowDel(false)} className="px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-xs font-semibold cursor-pointer">Cancel</button>
            <button type="submit" className="px-4 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-bold cursor-pointer">Submit Request</button>
          </div>
        </form>
      )}
    </div>
  );
}

export function HealthCoinsReferralPanel({ userId, walletCoins = 0, referralCode, referralInvites = [], onOpenWalletModal, onUpdated }) {
  const [copied, setCopied] = useState(false);
  const [contact, setContact] = useState('');
  const [msg, setMsg] = useState('');

  const inviteText = `Join Health Express using my referral code ${referralCode} to book trusted home diagnostics! Sign up here: https://healthexpress.care/auth?ref=${encodeURIComponent(referralCode || '')}`;

  const openFriendWhatsApp = (rawPhone = '') => {
    const digits = String(rawPhone || '').replace(/\D/g, '');
    let waPhone = '';
    if (digits.length === 10) {
      waPhone = `91${digits}`;
    } else if (digits.length >= 11 && digits.length <= 15) {
      waPhone = digits;
    }
    const url = waPhone
      ? `https://wa.me/${waPhone}?text=${encodeURIComponent(inviteText)}`
      : `https://wa.me/?text=${encodeURIComponent(inviteText)}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const handleCopy = () => {
    navigator.clipboard?.writeText(referralCode || 'HE200');
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleInvite = async (e) => {
    e.preventDefault();
    const trimmed = contact.trim();
    if (!trimmed) return;
    await sendReferralInvite(userId, referralCode, trimmed);
    const digits = trimmed.replace(/\D/g, '');
    if (digits.length >= 10) {
      openFriendWhatsApp(trimmed);
    }
    setContact('');
    setMsg('Invite recorded! You earn 200 HealthCoins once your friend signs up.');
    if (onUpdated) onUpdated();
  };

  return (
    <div className="space-y-6 text-left">
      <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-sm flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-amber-100 text-amber-700 flex items-center justify-center">
            <Coins className="w-6 h-6" />
          </div>
          <div>
            <div className="text-xs font-bold text-slate-500 uppercase tracking-wider">Health Coins Balance</div>
            <div className="text-2xl font-black text-slate-900">{walletCoins.toLocaleString('en-IN')} HealthCoins</div>
          </div>
        </div>
        {onOpenWalletModal && (
          <button type="button" onClick={onOpenWalletModal} className="px-4 py-2 rounded-xl bg-amber-100 hover:bg-amber-200 text-amber-900 text-xs font-bold cursor-pointer">
            View Wallet History
          </button>
        )}
      </div>

      <div className="bg-gradient-to-br from-purple-900 via-purple-950 to-slate-900 text-white rounded-3xl p-6 shadow-md space-y-4">
        <div className="flex items-center gap-2 text-amber-300 text-xs font-black uppercase tracking-wider">
          <Gift className="w-4 h-4" />
          <span>INVITE YOUR FRIENDS &amp; FAMILY</span>
        </div>
        <h3 className="text-lg font-black">Get 200 HealthCoins after they sign up!</h3>
        <p className="text-xs text-purple-200 leading-relaxed">
          Share your personal referral code with friends &amp; family. Once they create their Health Express account, 200 HealthCoins are credited to your wallet.
        </p>

        <div className="flex flex-wrap items-center gap-2">
          <div className="px-4 py-2.5 rounded-xl bg-white/10 border border-white/20 font-mono text-sm font-black tracking-wider">
            {referralCode}
          </div>
          <button type="button" onClick={handleCopy} className="px-4 py-2.5 rounded-xl bg-white text-purple-950 text-xs font-black inline-flex items-center gap-1.5 cursor-pointer">
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copied ? 'Copied' : 'Copy Code'}</span>
          </button>
          <button
            type="button"
            onClick={() => openFriendWhatsApp('')}
            className="px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black cursor-pointer"
          >
            Share on WhatsApp
          </button>
        </div>

        <form onSubmit={handleInvite} className="flex flex-wrap gap-2 pt-2">
          <input
            type="text"
            value={contact}
            onChange={(e) => setContact(e.target.value)}
            placeholder="Friend's phone number or email"
            className="flex-1 min-w-[200px] px-3.5 py-2.5 rounded-xl bg-white text-slate-900 text-xs font-semibold"
          />
          {contact.replace(/\D/g, '').length >= 10 && (
            <button
              type="button"
              onClick={async () => {
                const trimmed = contact.trim();
                await sendReferralInvite(userId, referralCode, trimmed);
                openFriendWhatsApp(trimmed);
                setContact('');
                setMsg('WhatsApp opened for your friend! Invite recorded.');
                if (onUpdated) onUpdated();
              }}
              className="px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black inline-flex items-center gap-1.5 cursor-pointer"
            >
              <span>Share on WhatsApp</span>
            </button>
          )}
          <button type="submit" className="px-4 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-black inline-flex items-center gap-1.5 cursor-pointer">
            <Send className="w-3.5 h-3.5" />
            <span>Send Invite</span>
          </button>
        </form>
        {msg && <p className="text-xs text-emerald-300 font-bold">{msg}</p>}
        {referralInvites.length > 0 && (
          <div className="text-[11px] text-purple-200 pt-1">
            Invites sent: {referralInvites.length}
          </div>
        )}
      </div>
    </div>
  );
}

export function PaymentMethodsPanel({ payments = [] }) {
  const [defaultMode, setDefaultMode] = useState(() => {
    try { return localStorage.getItem('he_pref_pay_mode') || 'UPI / Online (Razorpay)'; } catch { return 'UPI / Online (Razorpay)'; }
  });
  const [savedUpi, setSavedUpi] = useState(() => {
    try { return localStorage.getItem('he_pref_upi_id') || ''; } catch { return ''; }
  });
  const [savedMsg, setSavedMsg] = useState('');

  const handleSave = (e) => {
    e.preventDefault();
    try {
      localStorage.setItem('he_pref_pay_mode', defaultMode);
      localStorage.setItem('he_pref_upi_id', savedUpi);
    } catch { /* ignore */ }
    setSavedMsg('Payment preferences saved.');
  };

  return (
    <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-sm space-y-5 text-left">
      <div className="border-b border-slate-100 pb-4">
        <h2 className="text-base font-black text-slate-900 flex items-center gap-2">
          <CreditCard className="w-5 h-5 text-purple-700" />
          <span>Payment Methods &amp; Refund UPI</span>
        </h2>
        <p className="text-xs text-slate-500 mt-0.5">Save your preferred checkout method and UPI ID for faster bookings and instant COD refunds.</p>
      </div>
      {savedMsg && <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold">{savedMsg}</div>}
      <form onSubmit={handleSave} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="block text-[11px] font-bold text-slate-600 mb-1">Preferred Payment Method</label>
          <select value={defaultMode} onChange={(e) => setDefaultMode(e.target.value)} className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs font-semibold bg-white">
            <option>UPI / Online (Razorpay)</option>
            <option>Pay on Visit (Cash / UPI)</option>
          </select>
        </div>
        <div>
          <label className="block text-[11px] font-bold text-slate-600 mb-1">Saved Refund UPI ID (Optional)</label>
          <input type="text" value={savedUpi} onChange={(e) => setSavedUpi(e.target.value)} placeholder="yourname@okaxis" className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs font-semibold" />
        </div>
        <div className="sm:col-span-2 flex justify-end">
          <button type="submit" className="px-5 py-2.5 rounded-xl bg-purple-900 text-white text-xs font-bold cursor-pointer">Save Payment Method</button>
        </div>
      </form>
      <div className="pt-3 border-t border-slate-100">
        <div className="text-xs font-bold text-slate-700 mb-2">Recent Transactions ({payments.length})</div>
        {payments.length === 0 ? (
          <p className="text-xs text-slate-500">No completed payment transactions yet.</p>
        ) : (
          <div className="space-y-2">
            {payments.slice(0, 5).map((p) => (
              <div key={p.id} className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs">
                <span className="font-semibold text-slate-800">{p.payment_method || 'Online'} • ₹{p.amount || 0}</span>
                <span className="text-slate-500">{p.created_at ? new Date(p.created_at).toLocaleDateString('en-IN') : ''}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
