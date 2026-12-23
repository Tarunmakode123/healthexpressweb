import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Bell,
  Clock,
  CheckCheck,
  Tag,
  Package,
  CreditCard,
  RotateCcw,
  FileText,
  Truck,
  Sparkles,
  ExternalLink,
  Copy,
  Check,
  Inbox,
} from 'lucide-react';
import {
  NOTIFICATION_TABS,
  filterNotificationsByTab,
} from '../../services/notificationService';

function formatRelativeTime(isoString) {
  if (!isoString) return '';
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(isoString).getTime()) / 1000));
  if (diffSec < 60) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  const days = Math.floor(diffSec / 86400);
  if (days < 7) return `${days}d ago`;
  return new Date(isoString).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function getNotificationVisual(item) {
  if (item.source === 'broadcast' || item.type === 'promo') {
    return {
      icon: Tag,
      bg: 'bg-amber-50 border-amber-200',
      iconColor: 'text-amber-600',
      badge: 'Promo Offer',
      badgeClass: 'bg-amber-100 text-amber-800',
    };
  }
  switch (item.type) {
    case 'payment':
      return {
        icon: CreditCard,
        bg: 'bg-emerald-50 border-emerald-200',
        iconColor: 'text-emerald-600',
        badge: 'Payment',
        badgeClass: 'bg-emerald-100 text-emerald-800',
      };
    case 'refund':
    case 'cancellation':
      return {
        icon: RotateCcw,
        bg: 'bg-rose-50 border-rose-200',
        iconColor: 'text-rose-600',
        badge: item.type === 'refund' ? 'Refund' : 'Cancellation',
        badgeClass: 'bg-rose-100 text-rose-800',
      };
    case 'report':
      return {
        icon: FileText,
        bg: 'bg-purple-50 border-purple-200',
        iconColor: 'text-purple-700',
        badge: 'Report Ready',
        badgeClass: 'bg-purple-100 text-purple-800',
      };
    case 'reschedule':
      return {
        icon: Clock,
        bg: 'bg-sky-50 border-sky-200',
        iconColor: 'text-sky-600',
        badge: 'Rescheduled',
        badgeClass: 'bg-sky-100 text-sky-800',
      };
    case 'reminder':
      return {
        icon: Bell,
        bg: 'bg-amber-50 border-amber-200',
        iconColor: 'text-amber-600',
        badge: 'Reminder',
        badgeClass: 'bg-amber-100 text-amber-800',
      };
    case 'collection':
      return {
        icon: Truck,
        bg: 'bg-sky-50 border-sky-200',
        iconColor: 'text-sky-600',
        badge: 'Home Collection',
        badgeClass: 'bg-sky-100 text-sky-800',
      };
    case 'admin_custom':
      return {
        icon: Sparkles,
        bg: 'bg-indigo-50 border-indigo-200',
        iconColor: 'text-indigo-600',
        badge: 'Update',
        badgeClass: 'bg-indigo-100 text-indigo-800',
      };
    default:
      return {
        icon: Package,
        bg: 'bg-slate-50 border-slate-200',
        iconColor: 'text-purple-700',
        badge: 'Order Action',
        badgeClass: 'bg-purple-100 text-purple-800',
      };
  }
}

export default function NotificationCenter({
  notifications = [],
  unreadCount = 0,
  isLoading = false,
  onMarkRead,
  onMarkAllRead,
  onNavigateTab,
  onEnablePush,
  pushEnabled = false,
}) {
  const navigate = useNavigate();
  const [filterTab, setFilterTab] = useState(NOTIFICATION_TABS.ALL);
  const [copiedId, setCopiedId] = useState(null);
  const [isMarkingAll, setIsMarkingAll] = useState(false);

  const filtered = filterNotificationsByTab(notifications, filterTab);
  const actionCount = filterNotificationsByTab(
    notifications,
    NOTIFICATION_TABS.ORDERS_ACTIONS
  ).length;
  const promoCount = filterNotificationsByTab(
    notifications,
    NOTIFICATION_TABS.OFFERS_PROMOS
  ).length;

  const handleMarkAll = async () => {
    if (!onMarkAllRead || unreadCount === 0 || isMarkingAll) return;
    setIsMarkingAll(true);
    try {
      await onMarkAllRead();
    } finally {
      setIsMarkingAll(false);
    }
  };

  const handleCopyPromo = (e, item) => {
    e.stopPropagation();
    if (!item.promo_code) return;
    navigator.clipboard?.writeText(item.promo_code);
    setCopiedId(item.id);
    setTimeout(() => setCopiedId(null), 1800);
  };

  const handleCardClick = async (item) => {
    if (!item.is_read && onMarkRead) {
      await onMarkRead(item);
    }
    const orderRef = item.metadata?.order_code || item.metadata?.order_id || null;
    const isOrderNotification = Boolean(
      orderRef ||
      ['order', 'payment', 'refund', 'cancellation', 'report', 'collection', 'reschedule', 'reminder'].includes(item.type)
    );
    if (isOrderNotification && onNavigateTab) {
      onNavigateTab('orders', orderRef);
      return;
    }
    if (item.action_url) {
      if (item.action_url.startsWith('/dashboard?tab=') && onNavigateTab) {
        const targetTab = item.action_url.split('tab=')[1]?.split('&')[0];
        if (targetTab) {
          onNavigateTab(targetTab, orderRef);
          return;
        }
      }
      if (item.action_url.startsWith('http')) {
        window.open(item.action_url, '_blank', 'noopener,noreferrer');
      } else {
        navigate(item.action_url);
      }
    }
  };

  return (
    <div className="bg-white rounded-3xl border border-slate-200/80 shadow-xs overflow-hidden">
      {/* Header */}
      <div className="px-5 sm:px-7 py-5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 bg-gradient-to-r from-purple-50/70 via-white to-white">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-purple-900 text-white flex items-center justify-center shadow-xs">
            <Bell className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-extrabold text-slate-900">Notifications</h2>
              {unreadCount > 0 && (
                <span className="px-2 py-0.5 text-[11px] font-extrabold rounded-full bg-purple-700 text-white">
                  {unreadCount} new
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 font-medium">
              Order updates, refund alerts, diagnostic reports, and exclusive offers
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {onEnablePush && (
            <button
              type="button"
              onClick={onEnablePush}
              className={`inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-extrabold border transition-all cursor-pointer ${
                pushEnabled
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                  : 'border-purple-200 bg-purple-700 hover:bg-purple-800 text-white'
              }`}
            >
              <Bell className="w-3.5 h-3.5" />
              <span>{pushEnabled ? 'Phone Alerts On' : 'Enable Phone Alerts'}</span>
            </button>
          )}
          <button
            onClick={handleMarkAll}
            disabled={unreadCount === 0 || isMarkingAll}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-extrabold border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-45 disabled:cursor-not-allowed transition-all cursor-pointer shrink-0"
          >
            <CheckCheck className="w-4 h-4 text-purple-700" />
            <span>{isMarkingAll ? 'Marking...' : 'Mark all as read'}</span>
          </button>
        </div>
      </div>

      {/* Filter Pills */}
      <div className="px-5 sm:px-7 py-3.5 border-b border-slate-100 bg-slate-50/60 flex items-center gap-2 overflow-x-auto no-scrollbar">
        {[
          { id: NOTIFICATION_TABS.ALL, label: 'All', count: notifications.length },
          {
            id: NOTIFICATION_TABS.ORDERS_ACTIONS,
            label: 'Orders & Actions',
            count: actionCount,
          },
          {
            id: NOTIFICATION_TABS.OFFERS_PROMOS,
            label: 'Offers & Promos',
            count: promoCount,
          },
        ].map((pill) => (
          <button
            key={pill.id}
            onClick={() => setFilterTab(pill.id)}
            className={`px-3.5 py-1.5 rounded-full text-xs font-extrabold transition-all cursor-pointer flex items-center gap-1.5 shrink-0 ${
              filterTab === pill.id
                ? 'bg-purple-900 text-white shadow-2xs'
                : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
            }`}
          >
            <span>{pill.label}</span>
            <span
              className={`px-1.5 py-0.5 rounded-full text-[10px] ${
                filterTab === pill.id
                  ? 'bg-white/20 text-white'
                  : 'bg-slate-100 text-slate-600'
              }`}
            >
              {pill.count}
            </span>
          </button>
        ))}
      </div>

      {/* List */}
      <div className="divide-y divide-slate-100">
        {isLoading ? (
          <div className="p-8 space-y-3">
            {[1, 2, 3].map((idx) => (
              <div key={idx} className="h-20 rounded-2xl bg-slate-100 animate-pulse" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="py-14 px-6 text-center">
            <div className="w-14 h-14 mx-auto rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mb-3">
              <Inbox className="w-7 h-7" />
            </div>
            <p className="text-sm font-extrabold text-slate-800">No notifications yet</p>
            <p className="text-xs text-slate-500 mt-1">
              {filterTab === NOTIFICATION_TABS.OFFERS_PROMOS
                ? 'New promotional offers and announcements will appear here.'
                : 'Order confirmations, sample collection updates, and reports will appear here.'}
            </p>
          </div>
        ) : (
          filtered.map((item) => {
            const visual = getNotificationVisual(item);
            const Icon = visual.icon;
            return (
              <div
                key={`${item.source}-${item.id}`}
                onClick={() => handleCardClick(item)}
                className={`px-5 sm:px-7 py-4 transition-colors cursor-pointer flex items-start gap-4 ${
                  item.is_read
                    ? 'bg-white hover:bg-slate-50/70'
                    : 'bg-purple-50/40 hover:bg-purple-50/70'
                }`}
              >
                <div
                  className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 mt-0.5 ${visual.bg}`}
                >
                  <Icon className={`w-5 h-5 ${visual.iconColor}`} />
                </div>

                <div className="flex-1 min-w-0">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase tracking-wider ${visual.badgeClass}`}
                      >
                        {visual.badge}
                      </span>
                      {!item.is_read && (
                        <span className="w-2 h-2 rounded-full bg-purple-700 shrink-0" />
                      )}
                    </div>
                    <span className="text-[11px] font-semibold text-slate-400 shrink-0">
                      {formatRelativeTime(item.created_at)}
                    </span>
                  </div>

                  <h3 className="text-sm font-extrabold text-slate-900 mt-1.5">
                    {item.title}
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-600 mt-0.5 leading-relaxed">
                    {item.message}
                  </p>

                  <div className="flex flex-wrap items-center gap-2.5 mt-2.5">
                    {item.promo_code && (
                      <button
                        type="button"
                        onClick={(e) => handleCopyPromo(e, item)}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-xs font-extrabold hover:bg-amber-100 transition-colors cursor-pointer"
                      >
                        <span>Code: {item.promo_code}</span>
                        {copiedId === item.id ? (
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>
                    )}

                    {item.action_url && (
                      <span className="inline-flex items-center gap-1 text-xs font-extrabold text-purple-700">
                        <span>View Details</span>
                        <ExternalLink className="w-3.5 h-3.5" />
                      </span>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
