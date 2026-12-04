import React, { useState, useEffect, useCallback } from 'react';
import {
  Bell,
  Megaphone,
  Send,
  UserCheck,
  RefreshCw,
  Tag,
  CheckCircle2,
  AlertCircle,
  Power,
  Clock,
} from 'lucide-react';
import {
  fetchAdminNotificationsData,
  createBroadcastNotification,
  toggleBroadcastStatus,
  sendDirectCustomNotification,
} from '../../services/notificationService';

export default function AdminNotificationsPanel() {
  const [mode, setMode] = useState('broadcast'); // 'broadcast' | 'direct'
  const [broadcasts, setBroadcasts] = useState([]);
  const [directNotifications, setDirectNotifications] = useState([]);
  const [users, setUsers] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [feedback, setFeedback] = useState(null); // { type: 'success' | 'error', text: string }

  // Broadcast form state
  const [bTitle, setBTitle] = useState('');
  const [bMessage, setBMessage] = useState('');
  const [bPromoCode, setBPromoCode] = useState('');
  const [bCtaUrl, setBCtaUrl] = useState('/services');
  const [bExpiresAt, setBExpiresAt] = useState('');
  const [isSendingBroadcast, setIsSendingBroadcast] = useState(false);

  // Direct notification form state
  const [dUserId, setDUserId] = useState('');
  const [dTitle, setDTitle] = useState('');
  const [dMessage, setDMessage] = useState('');
  const [dType, setDType] = useState('admin_custom');
  const [dActionUrl, setDActionUrl] = useState('/dashboard?tab=orders');
  const [isSendingDirect, setIsSendingDirect] = useState(false);

  const loadData = useCallback(async () => {
    setIsLoading(true);
    try {
      const data = await fetchAdminNotificationsData();
      setBroadcasts(data.broadcasts);
      setDirectNotifications(data.directNotifications);
      setUsers(data.users);
      if (!dUserId && data.users.length > 0) {
        setDUserId(data.users[0].user_id);
      }
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err.message || 'Could not load notifications data. Ensure the notifications SQL migration has been run.',
      });
    } finally {
      setIsLoading(false);
    }
  }, [dUserId]);

  useEffect(() => {
    loadData();
  }, []);

  const handleBroadcastSubmit = async (e) => {
    e.preventDefault();
    if (!bTitle.trim() || !bMessage.trim()) return;
    setIsSendingBroadcast(true);
    setFeedback(null);
    try {
      await createBroadcastNotification({
        title: bTitle,
        message: bMessage,
        promoCode: bPromoCode || null,
        ctaUrl: bCtaUrl || null,
        expiresAt: bExpiresAt ? new Date(bExpiresAt).toISOString() : null,
      });
      setBTitle('');
      setBMessage('');
      setBPromoCode('');
      setBExpiresAt('');
      setFeedback({ type: 'success', text: 'Marketing / Promo notification pushed to all users.' });
      await loadData();
    } catch (err) {
      setFeedback({ type: 'error', text: err.message || 'Failed to publish broadcast notification.' });
    } finally {
      setIsSendingBroadcast(false);
    }
  };

  const handleDirectSubmit = async (e) => {
    e.preventDefault();
    if (!dUserId || !dTitle.trim() || !dMessage.trim()) return;
    setIsSendingDirect(true);
    setFeedback(null);
    try {
      await sendDirectCustomNotification({
        userId: dUserId,
        title: dTitle,
        message: dMessage,
        type: dType,
        category: 'orders_actions',
        actionUrl: dActionUrl || null,
      });
      setDTitle('');
      setDMessage('');
      setFeedback({ type: 'success', text: 'Custom notification delivered to user.' });
      await loadData();
    } catch (err) {
      setFeedback({ type: 'error', text: err.message || 'Failed to send custom notification.' });
    } finally {
      setIsSendingDirect(false);
    }
  };

  const handleToggleBroadcast = async (item) => {
    try {
      await toggleBroadcastStatus(item.id, !item.is_active);
      setBroadcasts((prev) =>
        prev.map((b) => (b.id === item.id ? { ...b, is_active: !b.is_active } : b))
      );
    } catch (err) {
      setFeedback({ type: 'error', text: err.message || 'Failed to update broadcast status.' });
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-slate-800/80 rounded-3xl border border-slate-700/80 p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 shadow-xl">
        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-purple-700 text-white flex items-center justify-center shadow-md">
            <Bell className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-lg font-extrabold text-white">Notification Composer & Logs</h2>
            <p className="text-xs text-slate-400 font-medium">
              Push global marketing promo notifications to everyone or send custom action alerts to individual customers
            </p>
          </div>
        </div>

        <button
          onClick={loadData}
          disabled={isLoading}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-slate-700 bg-slate-900 hover:bg-slate-700 text-xs font-extrabold text-slate-200 cursor-pointer shrink-0"
        >
          <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {feedback && (
        <div
          className={`p-4 rounded-2xl border flex items-center gap-3 text-xs font-bold ${
            feedback.type === 'success'
              ? 'bg-emerald-950/60 border-emerald-700/70 text-emerald-200'
              : 'bg-rose-950/60 border-rose-700/70 text-rose-200'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Composer Card */}
      <div className="bg-slate-800/80 rounded-3xl border border-slate-700/80 shadow-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-700/80 bg-slate-900/60 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setMode('broadcast')}
            className={`px-4 py-2 rounded-xl text-xs font-extrabold flex items-center gap-2 transition-all cursor-pointer ${
              mode === 'broadcast'
                ? 'bg-purple-700 text-white shadow-sm'
                : 'bg-slate-800 text-slate-300 border border-slate-700 hover:bg-slate-700'
            }`}
          >
            <Megaphone className="w-4 h-4" />
            <span>Marketing / Promo Broadcast (Everyone)</span>
          </button>

          <button
            type="button"
            onClick={() => setMode('direct')}
            className={`px-4 py-2 rounded-xl text-xs font-extrabold flex items-center gap-2 transition-all cursor-pointer ${
              mode === 'direct'
                ? 'bg-purple-700 text-white shadow-sm'
                : 'bg-slate-800 text-slate-300 border border-slate-700 hover:bg-slate-700'
            }`}
          >
            <UserCheck className="w-4 h-4" />
            <span>Custom User Notification (Direct)</span>
          </button>
        </div>

        {mode === 'broadcast' ? (
          <form onSubmit={handleBroadcastSubmit} className="p-6 space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-extrabold text-slate-300 mb-1.5">
                  Campaign Title *
                </label>
                <input
                  type="text"
                  required
                  value={bTitle}
                  onChange={(e) => setBTitle(e.target.value)}
                  placeholder="e.g., Flat 30% Off Full Body Checkup!"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-700 bg-slate-900 text-white placeholder-slate-500 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
                />
              </div>

              <div>
                <label className="block text-xs font-extrabold text-slate-300 mb-1.5">
                  Promo Code (Optional)
                </label>
                <input
                  type="text"
                  value={bPromoCode}
                  onChange={(e) => setBPromoCode(e.target.value.toUpperCase())}
                  placeholder="e.g., HEALTH30"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-700 bg-slate-900 text-white placeholder-slate-500 text-sm uppercase focus:outline-none focus:ring-2 focus:ring-purple-500"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-extrabold text-slate-300 mb-1.5">
                Message *
              </label>
              <textarea
                required
                rows={3}
                value={bMessage}
                onChange={(e) => setBMessage(e.target.value)}
                placeholder="Write the promotional offer or announcement shown to all users..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-700 bg-slate-900 text-white placeholder-slate-500 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-extrabold text-slate-300 mb-1.5">
                  Destination Link (CTA URL)
                </label>
                <input
                  type="text"
                  value={bCtaUrl}
                  onChange={(e) => setBCtaUrl(e.target.value)}
                  placeholder="/services"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-700 bg-slate-900 text-white placeholder-slate-500 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
                />
              </div>

              <div>
                <label className="block text-xs font-extrabold text-slate-300 mb-1.5">
                  Expires At (Optional)
                </label>
                <input
                  type="datetime-local"
                  value={bExpiresAt}
                  onChange={(e) => setBExpiresAt(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-700 bg-slate-900 text-white text-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
                />
              </div>
            </div>

            <div className="pt-2 flex justify-end">
              <button
                type="submit"
                disabled={isSendingBroadcast}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-purple-700 hover:bg-purple-600 text-white text-xs font-extrabold shadow-sm disabled:opacity-50 cursor-pointer"
              >
                <Send className="w-4 h-4" />
                <span>{isSendingBroadcast ? 'Publishing...' : 'Push Broadcast to All Users'}</span>
              </button>
            </div>
          </form>
        ) : (
          <form onSubmit={handleDirectSubmit} className="p-6 space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-extrabold text-slate-300 mb-1.5">
                  Target Customer *
                </label>
                <select
                  required
                  value={dUserId}
                  onChange={(e) => setDUserId(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-700 bg-slate-900 text-white text-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
                >
                  {users.length === 0 ? (
                    <option value="">No registered customers found</option>
                  ) : (
                    users.map((u) => (
                      <option key={u.user_id} value={u.user_id}>
                        {u.full_name} {u.phone ? `(${u.phone})` : u.email ? `(${u.email})` : ''}
                      </option>
                    ))
                  )}
                </select>
              </div>

              <div>
                <label className="block text-xs font-extrabold text-slate-300 mb-1.5">
                  Notification Type
                </label>
                <select
                  value={dType}
                  onChange={(e) => setDType(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-700 bg-slate-900 text-white text-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
                >
                  <option value="admin_custom">Custom Admin Update</option>
                  <option value="order">Order Update</option>
                  <option value="refund">Refund Update</option>
                  <option value="cancellation">Cancellation Update</option>
                  <option value="report">Report Ready</option>
                  <option value="collection">Sample Collection Update</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-extrabold text-slate-300 mb-1.5">
                Title *
              </label>
              <input
                type="text"
                required
                value={dTitle}
                onChange={(e) => setDTitle(e.target.value)}
                placeholder="e.g., Refund Initiated for Order #HE1024"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-700 bg-slate-900 text-white placeholder-slate-500 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
              />
            </div>

            <div>
              <label className="block text-xs font-extrabold text-slate-300 mb-1.5">
                Message *
              </label>
              <textarea
                required
                rows={3}
                value={dMessage}
                onChange={(e) => setDMessage(e.target.value)}
                placeholder="Enter custom notification message..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-700 bg-slate-900 text-white placeholder-slate-500 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
              />
            </div>

            <div>
              <label className="block text-xs font-extrabold text-slate-300 mb-1.5">
                Action Link (Optional)
              </label>
              <input
                type="text"
                value={dActionUrl}
                onChange={(e) => setDActionUrl(e.target.value)}
                placeholder="/dashboard?tab=orders"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-700 bg-slate-900 text-white placeholder-slate-500 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
              />
            </div>

            <div className="pt-2 flex justify-end">
              <button
                type="submit"
                disabled={isSendingDirect || !dUserId}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-purple-700 hover:bg-purple-600 text-white text-xs font-extrabold shadow-sm disabled:opacity-50 cursor-pointer"
              >
                <Send className="w-4 h-4" />
                <span>{isSendingDirect ? 'Sending...' : 'Send Custom Notification'}</span>
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Sent Broadcasts & Recent Action Logs */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Global Broadcasts */}
        <div className="bg-slate-800/80 rounded-3xl border border-slate-700/80 shadow-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-700/80 bg-slate-900/60 flex items-center justify-between">
            <h3 className="text-sm font-extrabold text-white flex items-center gap-2">
              <Megaphone className="w-4 h-4 text-amber-400" />
              <span>Marketing Broadcasts ({broadcasts.length})</span>
            </h3>
          </div>
          <div className="divide-y divide-slate-700/70 max-h-[420px] overflow-y-auto">
            {broadcasts.length === 0 ? (
              <p className="p-6 text-xs text-slate-400 text-center">No broadcasts published yet.</p>
            ) : (
              broadcasts.map((b) => (
                <div key={b.id} className="p-4 flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-extrabold text-white">{b.title}</span>
                      {b.promo_code && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-500/20 text-amber-300 border border-amber-500/40 text-[10px] font-extrabold">
                          <Tag className="w-3 h-3" /> {b.promo_code}
                        </span>
                      )}
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                          b.is_active
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : 'bg-slate-700 text-slate-300'
                        }`}
                      >
                        {b.is_active ? 'Active' : 'Paused'}
                      </span>
                    </div>
                    <p className="text-xs text-slate-300 mt-1">{b.message}</p>
                    <p className="text-[11px] text-slate-400 mt-1 flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      {new Date(b.created_at).toLocaleString('en-IN')}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleToggleBroadcast(b)}
                    className={`p-2 rounded-xl border text-xs font-bold cursor-pointer shrink-0 ${
                      b.is_active
                        ? 'border-emerald-500/40 bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500/30'
                        : 'border-slate-600 bg-slate-700 text-slate-300 hover:bg-slate-600'
                    }`}
                    title={b.is_active ? 'Pause broadcast' : 'Activate broadcast'}
                  >
                    <Power className="w-4 h-4" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Recent Direct / Action Notifications */}
        <div className="bg-slate-800/80 rounded-3xl border border-slate-700/80 shadow-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-700/80 bg-slate-900/60 flex items-center justify-between">
            <h3 className="text-sm font-extrabold text-white flex items-center gap-2">
              <Bell className="w-4 h-4 text-purple-400" />
              <span>Recent Action & Custom Alerts ({directNotifications.length})</span>
            </h3>
          </div>
          <div className="divide-y divide-slate-700/70 max-h-[420px] overflow-y-auto">
            {directNotifications.length === 0 ? (
              <p className="p-6 text-xs text-slate-400 text-center">
                No platform action or custom notifications yet.
              </p>
            ) : (
              directNotifications.map((n) => (
                <div key={n.id} className="p-4 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="px-2 py-0.5 rounded-md bg-purple-500/20 text-purple-300 border border-purple-500/40 text-[10px] font-extrabold uppercase">
                      {n.type}
                    </span>
                    <span className="text-[11px] text-slate-400">
                      {new Date(n.created_at).toLocaleString('en-IN')}
                    </span>
                  </div>
                  <p className="text-xs font-extrabold text-white">{n.title}</p>
                  <p className="text-xs text-slate-300">{n.message}</p>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
