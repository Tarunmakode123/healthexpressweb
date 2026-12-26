import React, { useState, useEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { 
  ShieldCheck, Lock, DollarSign, ShoppingBag, FileText, Users, User,
  RefreshCw, CheckCircle2, AlertCircle, Clock, Search, Filter, 
  ExternalLink, Download, ChevronRight, Eye, Phone, Mail, MapPin, Truck, CreditCard, LogOut, Check, X,
  BarChart2, Activity, Calendar, ArrowUpRight, CheckSquare, Layers, UserCheck, Menu, Settings,
  CreditCard as PaymentIcon, Bell, Tag, Percent, Plus, Layers3, Coins, Gift, History, Award,
  Cpu, Sparkles, Key, EyeOff, Play, Server, Globe, TrendingUp, ArrowUp, ArrowDown, FolderTree,
  Upload, Paperclip, Copy, IndianRupee, Building2, Stethoscope, BookOpen
} from 'lucide-react';
import { supabase, isSupabaseConfigured } from '../../lib/supabase';
import AdminNotificationsPanel from '../../components/admin/AdminNotificationsPanel';
import AdminDispatchPanel from '../../components/admin/AdminDispatchPanel';
import AdminPhlebotomistsPanel from '../../components/admin/AdminPhlebotomistsPanel';
import AdminTrafficExplorer from '../../components/admin/AdminTrafficExplorer';
import AdminRefundsPanel from '../../components/admin/AdminRefundsPanel';
import AdminPrescriptionQuoteModal from '../../components/admin/AdminPrescriptionQuoteModal';
import AdminCodReconciliationPanel from '../../components/admin/AdminCodReconciliationPanel';
import AdminServiceabilityPanel from '../../components/admin/AdminServiceabilityPanel';
import AdminPinEnquiriesPanel from '../../components/admin/AdminPinEnquiriesPanel';
import AdminProviderApplicationsPanel from '../../components/admin/AdminProviderApplicationsPanel';
import AdminServiceProvidersPanel from '../../components/admin/AdminServiceProvidersPanel';
import AdminOnboardingReviewPanel from '../../components/admin/AdminOnboardingReviewPanel';
import AdminEmployeesPanel from '../../components/admin/AdminEmployeesPanel';
import AdminAiUsagePanel from '../../components/admin/AdminAiUsagePanel';
import AdminSiteContentPanel from '../../components/admin/AdminSiteContentPanel';
import AdminDoctorsPanel from '../../components/admin/AdminDoctorsPanel';
import AdminSurgeriesPanel from '../../components/admin/AdminSurgeriesPanel';
import AdminArticlesPanel from '../../components/admin/AdminArticlesPanel';
import BulkImportModal from '../../components/admin/BulkImportModal';
import { useAuth } from '../../context/AuthContext';
import AdminOrderItemAddBox from '../../components/admin/AdminOrderItemAddBox';
import { fetchAdminDispatchData, summarizeDispatchState } from '../../services/dispatchService';
import { removeOrderItem } from '../../services/orderAdjustmentService';
import { canRemoveOrderItem, canAddOrderItem } from '../../utils/orderAdjustmentHelpers';
import { openPrintableOrderInvoice } from '../../utils/invoiceGenerator';
import { 
  verifyAdminAuth,
  fetchAdminOrders, 
  fetchAdminSingleOrder,
  fetchAdminPayments,
  updateAdminOrderStatus, 
  markCodPaymentCollected,
  fetchAdminPrescriptions, 
  updateAdminEnquiryStatus, 
  fetchAdminPatients,
  getPrescriptionSignedUrl,
  fetchCustomerDetails,
  fetchAnalyticsEvents,
  fetchAdminPromoCodes,
  createAdminPromoCode,
  updateAdminPromoCode,
  toggleAdminPromoCodeStatus,
  deleteAdminPromoCode,
  fetchAdminWalletSettings,
  updateAdminWalletSettings,
  fetchAdminWalletAccounts,
  fetchAdminWalletTransactions,
  adjustCustomerCoins,
  fetchAdminServices,
  fetchAdminServiceProviders,
  createAdminService,
  updateAdminService,
  toggleAdminServiceStatus,
  uploadAdminOrderReport
} from '../../services/adminService';
import { 
  fetchAdminCategories,
  createAdminCategory,
  updateAdminCategory,
  toggleAdminCategoryStatus
} from '../../services/adminCategoryService';
import { subscribeAdminOps, unsubscribeChannel } from '../../services/realtimeService';
import { CATEGORIES, ALL_SERVICES, PROVIDERS } from '../../data/services';
import { openWhatsAppToNumber } from '../../utils/whatsapp';
import { getGeminiEngineStatus, testAiConnection, getEffectiveApiKey } from '../../services/geminiService';

/**
 * Interactive SVG Line & Area Chart for Revenue & Order Growth
 */
function RevenueTrendSvgChart({ trendData }) {
  const [hoveredPoint, setHoveredPoint] = useState(null);

  if (!trendData || trendData.length === 0) {
    return (
      <div className="h-56 flex flex-col items-center justify-center bg-slate-950/60 rounded-2xl border border-slate-800 p-6 text-center text-slate-400 text-xs">
        <BarChart2 className="w-8 h-8 text-slate-600 mb-2 animate-bounce" />
        <p className="font-bold text-slate-300">No Revenue Data in Range</p>
        <p className="text-[11px] text-slate-500 mt-1">There are no completed or paid order transactions for the selected date filter.</p>
      </div>
    );
  }

  const maxRevenue = Math.max(...trendData.map((d) => d.revenue), 100);
  const maxOrders = Math.max(...trendData.map((d) => d.orders), 1);
  const chartHeight = 190;
  const chartWidth = 560;
  const padLeft = 52;
  const padRight = 24;
  const padTop = 20;
  const padBottom = 34;
  const plotWidth = chartWidth - padLeft - padRight;
  const plotHeight = chartHeight - padTop - padBottom;
  const baseY = chartHeight - padBottom;

  const points = trendData.map((d, index) => {
    const x =
      trendData.length === 1
        ? padLeft + plotWidth / 2
        : padLeft + (index / (trendData.length - 1)) * plotWidth;
    const y = baseY - (d.revenue / maxRevenue) * plotHeight;
    const barHeight = (d.orders / maxOrders) * (plotHeight * 0.72);
    return { ...d, x, y, barHeight };
  });

  const barWidth = Math.max(10, Math.min(28, plotWidth / Math.max(points.length * 2.2, 4)));

  const pathD =
    points.length === 1
      ? `M ${points[0].x - 24} ${points[0].y} L ${points[0].x + 24} ${points[0].y}`
      : points.reduce((acc, p, idx) => (idx === 0 ? `M ${p.x} ${p.y}` : `${acc} L ${p.x} ${p.y}`), '');

  const areaD =
    points.length > 0
      ? `${pathD} L ${points[points.length - 1].x} ${baseY} L ${points[0].x} ${baseY} Z`
      : '';

  const formatCompactInr = (val) => {
    if (val >= 100000) return `₹${(val / 100000).toFixed(1)}L`;
    if (val >= 1000) return `₹${(val / 1000).toFixed(1)}k`;
    return `₹${Math.round(val)}`;
  };

  const labelStep = Math.max(1, Math.ceil(points.length / 7));
  const activePoint = hoveredPoint || points[points.length - 1];

  return (
    <div className="space-y-3">
      {/* Legend + Active Day Readout */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <div className="flex items-center gap-4">
          <span className="inline-flex items-center gap-1.5 text-purple-300 font-bold">
            <span className="w-2.5 h-2.5 rounded-full bg-purple-400" />
            Paid Revenue (₹)
          </span>
          <span className="inline-flex items-center gap-1.5 text-sky-300 font-bold">
            <span className="w-2.5 h-2.5 rounded-sm bg-sky-500/50 border border-sky-400/60" />
            Order Volume
          </span>
        </div>
        {activePoint && (
          <div className="px-3 py-1 rounded-lg bg-slate-900 border border-slate-700 text-slate-200 flex items-center gap-3">
            <span className="font-bold text-purple-300">
              {new Date(activePoint.date).toLocaleDateString('en-IN', { month: 'short', day: 'numeric' })}
            </span>
            <span>
              Rev: <strong className="text-emerald-400">₹{activePoint.revenue.toLocaleString('en-IN')}</strong>
            </span>
            <span>
              Orders: <strong className="text-sky-300">{activePoint.orders}</strong> ({activePoint.paidOrders} paid)
            </span>
          </div>
        )}
      </div>

      <div className="w-full overflow-x-auto">
        <svg viewBox={`0 0 ${chartWidth} ${chartHeight}`} className="w-full h-52 overflow-visible">
          <defs>
            <linearGradient id="revGradient" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#a855f7" stopOpacity="0.4" />
              <stop offset="100%" stopColor="#a855f7" stopOpacity="0.0" />
            </linearGradient>
          </defs>

          {/* Horizontal Grid + Y-axis labels */}
          {[0, 0.5, 1].map((ratio) => {
            const yPos = baseY - ratio * plotHeight;
            return (
              <g key={ratio}>
                <line
                  x1={padLeft}
                  y1={yPos}
                  x2={chartWidth - padRight}
                  y2={yPos}
                  stroke={ratio === 0 ? '#475569' : '#334155'}
                  strokeDasharray={ratio === 0 ? undefined : '3 3'}
                  strokeWidth="1"
                />
                <text
                  x={padLeft - 8}
                  y={yPos + 4}
                  textAnchor="end"
                  className="fill-slate-400 text-[10px] font-semibold"
                >
                  {formatCompactInr(maxRevenue * ratio)}
                </text>
              </g>
            );
          })}

          {/* Order Volume Bars */}
          {points.map((p, idx) => (
            <rect
              key={`bar-${idx}`}
              x={p.x - barWidth / 2}
              y={baseY - p.barHeight}
              width={barWidth}
              height={Math.max(2, p.barHeight)}
              rx="4"
              fill="#38bdf8"
              fillOpacity={hoveredPoint?.date === p.date ? '0.45' : '0.2'}
              className="transition-all"
            />
          ))}

          {/* Paid Revenue Area & Line */}
          {areaD && <path d={areaD} fill="url(#revGradient)" />}
          {pathD && <path d={pathD} fill="none" stroke="#c084fc" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />}

          {/* Data Points + X-axis Date Labels */}
          {points.map((p, idx) => {
            const showDate = idx % labelStep === 0 || idx === points.length - 1;
            const isHovered = hoveredPoint?.date === p.date;
            return (
              <g
                key={p.date}
                onMouseEnter={() => setHoveredPoint(p)}
                onMouseLeave={() => setHoveredPoint(null)}
                className="cursor-pointer"
              >
                <circle
                  cx={p.x}
                  cy={p.y}
                  r={isHovered ? 6.5 : 4.5}
                  fill="#a855f7"
                  stroke="#ffffff"
                  strokeWidth="2"
                />
                <circle cx={p.x} cy={p.y} r="14" fill="#a855f7" fillOpacity="0" />
                {showDate && (
                  <text
                    x={p.x}
                    y={baseY + 18}
                    textAnchor="middle"
                    className="fill-slate-400 text-[10px] font-semibold"
                  >
                    {new Date(p.date).toLocaleDateString('en-IN', { month: 'short', day: 'numeric' })}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}

/**
 * Cumulative Customer Growth SVG Chart
 */
function CustomerGrowthSvgChart({ patientsList }) {
  if (!patientsList || patientsList.length === 0) {
    return (
      <div className="h-32 flex items-center justify-center text-xs text-slate-500 font-medium bg-slate-950/40 rounded-xl border border-slate-800">
        No patient records available.
      </div>
    );
  }

  const mapByDate = {};
  patientsList.forEach(p => {
    if (!p.created_at) return;
    const dKey = new Date(p.created_at).toISOString().slice(0, 10);
    mapByDate[dKey] = (mapByDate[dKey] || 0) + 1;
  });

  const sortedDates = Object.keys(mapByDate).sort();
  let cumulative = 0;
  const cumulativeData = sortedDates.map(d => {
    cumulative += mapByDate[d];
    return { date: d, total: cumulative, newCount: mapByDate[d] };
  });

  const maxCust = Math.max(cumulative, 5);
  const chartHeight = 120;
  const chartWidth = 400;
  const padding = 20;

  const points = cumulativeData.map((d, index) => {
    const x = padding + (index / Math.max(cumulativeData.length - 1, 1)) * (chartWidth - padding * 2);
    const y = chartHeight - padding - (d.total / maxCust) * (chartHeight - padding * 2);
    return { ...d, x, y };
  });

  const pathD = points.length === 1
    ? `M ${points[0].x - 20} ${points[0].y} L ${points[0].x + 20} ${points[0].y}`
    : points.reduce((acc, p, idx) => (idx === 0 ? `M ${p.x} ${p.y}` : `${acc} L ${p.x} ${p.y}`), '');

  return (
    <div className="w-full overflow-x-auto">
      <svg viewBox={`0 0 ${chartWidth} ${chartHeight}`} className="w-full h-28 overflow-visible">
        <line x1={padding} y1={chartHeight - padding} x2={chartWidth - padding} y2={chartHeight - padding} stroke="#334155" strokeWidth="1" />
        {points.map((p, idx) => (
          <circle key={idx} cx={p.x} cy={p.y} r="3.5" fill="#38bdf8" stroke="#0f172a" strokeWidth="1.5" />
        ))}
      </svg>
    </div>
  );
}
 
/**
 * ContextAwareKPIGrid Component
 * Dynamically renders module-specific 4 KPI cards based on activeNav
 */
function ContextAwareKPIGrid({ activeNav, metrics, setActiveNav }) {
  const {
    periodRevenue = 0,
    paidOrdersCount = 0,
    revenueGrowthPct = '0',
    periodOrders = [],
    pendingOrdersCount = 0,
    patients = [],
    periodPatientsCount = 0,
    registeredPatientsCount = 0,
    totalAttentionAlerts = 0,
    pendingReviewsCount = 0,
    codPendingCount = 0,
    failedPaymentsCount = 0,
    codOrdersCount = 0,
    codPendingCollection = 0,
    prescriptions = [],
    underReviewPrescriptionsCount = 0,
    completedPrescriptionsCount = 0,
    promoCodes = [],
    activePromoCount = 0,
    totalPromoUses = 0,
    expiringPromosCount = 0,
    walletAccounts = [],
    totalCoinsIssued = 0,
    totalCoinsRedeemed = 0,
    walletRupeeValue = 0,
    totalWalletCoins = 0,
    periodPayments = [],
    successfulPaymentsCount = 0,
    pendingPaymentsCount = 0,
    analyticsEvents = [],
    todayEventsCount = 0,
    adminActionsCount = 0,
    errorEventsCount = 0,
    geminiStatus = {}
  } = metrics || {};

  const KPI_CONFIG = {
    overview: [
      {
        title: 'TOTAL REVENUE',
        value: `₹${periodRevenue.toLocaleString('en-IN')}`,
        sub: `Paid Txns: ${paidOrdersCount} | ${revenueGrowthPct}% vs prior`,
        icon: DollarSign,
        color: 'emerald',
        targetNav: 'analytics'
      },
      {
        title: 'TOTAL ORDERS',
        value: `${periodOrders.length}`,
        sub: `Paid: ${paidOrdersCount} | Pending: ${pendingOrdersCount}`,
        icon: ShoppingBag,
        color: 'purple',
        targetNav: 'orders'
      },
      {
        title: 'CUSTOMERS',
        value: `${patients.length}`,
        sub: `New (Selected): +${periodPatientsCount} | Registered: ${registeredPatientsCount}`,
        icon: Users,
        color: 'sky',
        targetNav: 'customers'
      },
      {
        title: 'NEEDS ATTENTION',
        value: `${totalAttentionAlerts}`,
        sub: `${pendingReviewsCount} Rx | ${codPendingCount} COD | ${failedPaymentsCount} Failed`,
        icon: AlertCircle,
        color: totalAttentionAlerts > 0 ? 'rose' : 'emerald',
        targetNav: 'prescriptions'
      }
    ],
    orders: [
      {
        title: 'TOTAL ORDERS',
        value: `${periodOrders.length}`,
        sub: 'Orders in selected period',
        icon: ShoppingBag,
        color: 'purple'
      },
      {
        title: 'PAID ORDERS',
        value: `${paidOrdersCount}`,
        sub: `Revenue: ₹${periodRevenue.toLocaleString('en-IN')}`,
        icon: CheckCircle2,
        color: 'emerald'
      },
      {
        title: 'PENDING ORDERS',
        value: `${pendingOrdersCount}`,
        sub: 'Awaiting confirmation/payment',
        icon: Clock,
        color: 'amber'
      },
      {
        title: 'COD ORDERS',
        value: `${codOrdersCount}`,
        sub: `Pending Collection: ₹${codPendingCollection.toLocaleString('en-IN')}`,
        icon: Truck,
        color: 'teal'
      }
    ],
    customers: [
      {
        title: 'TOTAL CUSTOMERS',
        value: `${patients.length}`,
        sub: 'Total customer profiles',
        icon: Users,
        color: 'purple'
      },
      {
        title: 'REGISTERED USERS',
        value: `${registeredPatientsCount}`,
        sub: `${patients.length > 0 ? ((registeredPatientsCount / patients.length) * 100).toFixed(0) : 0}% of customer base`,
        icon: UserCheck,
        color: 'emerald'
      },
      {
        title: 'GUEST PROFILES',
        value: `${patients.length - registeredPatientsCount}`,
        sub: 'Guest checkout records',
        icon: Users,
        color: 'indigo'
      },
      {
        title: 'NEW CUSTOMERS',
        value: `+${periodPatientsCount}`,
        sub: 'Created in selected period',
        icon: ArrowUpRight,
        color: 'sky'
      }
    ],
    prescriptions: [
      {
        title: 'TOTAL PRESCRIPTIONS',
        value: `${prescriptions.length}`,
        sub: 'Total uploads & enquiries',
        icon: FileText,
        color: 'purple'
      },
      {
        title: 'PENDING REVIEW',
        value: `${pendingReviewsCount}`,
        sub: 'Awaiting admin action',
        icon: Clock,
        color: 'amber'
      },
      {
        title: 'UNDER REVIEW',
        value: `${underReviewPrescriptionsCount}`,
        sub: 'Currently being processed',
        icon: RefreshCw,
        color: 'sky'
      },
      {
        title: 'COMPLETED',
        value: `${completedPrescriptionsCount}`,
        sub: 'Reviewed & fulfilled',
        icon: CheckCircle2,
        color: 'emerald'
      }
    ],
    promotions: [
      {
        title: 'ACTIVE PROMO CODES',
        value: `${activePromoCount}`,
        sub: `${activePromoCount} of ${promoCodes.length} codes active`,
        icon: Tag,
        color: 'emerald'
      },
      {
        title: 'TOTAL PROMO CODES',
        value: `${promoCodes.length}`,
        sub: 'Total rule configurations',
        icon: Percent,
        color: 'purple'
      },
      {
        title: 'TOTAL REDEMPTIONS',
        value: `${totalPromoUses}`,
        sub: 'Total code usages',
        icon: Layers3,
        color: 'sky'
      },
      {
        title: 'EXPIRING PROMOS',
        value: `${expiringPromosCount}`,
        sub: expiringPromosCount > 0 ? `${expiringPromosCount} codes expire within 7 days` : 'No codes expiring soon',
        icon: AlertCircle,
        color: expiringPromosCount > 0 ? 'amber' : 'slate'
      }
    ],
    coins: [
      {
        title: 'ACTIVE WALLETS',
        value: `${walletAccounts.length}`,
        sub: 'Customer wallet accounts',
        icon: Coins,
        color: 'amber'
      },
      {
        title: 'COINS ISSUED',
        value: `${totalCoinsIssued.toLocaleString('en-IN')}`,
        sub: 'Total credited coins',
        icon: ArrowUp,
        color: 'emerald'
      },
      {
        title: 'COINS REDEEMED',
        value: `${totalCoinsRedeemed.toLocaleString('en-IN')}`,
        sub: 'Total redeemed coins',
        icon: ArrowDown,
        color: 'indigo'
      },
      {
        title: 'OUTSTANDING WALLET VALUE',
        value: `₹${walletRupeeValue.toLocaleString('en-IN')}`,
        sub: `${totalWalletCoins.toLocaleString('en-IN')} Coins (@ 10 coins = ₹1)`,
        icon: DollarSign,
        color: 'purple'
      }
    ],
    health_coins: [
      {
        title: 'ACTIVE WALLETS',
        value: `${walletAccounts.length}`,
        sub: 'Customer wallet accounts',
        icon: Coins,
        color: 'amber'
      },
      {
        title: 'COINS ISSUED',
        value: `${totalCoinsIssued.toLocaleString('en-IN')}`,
        sub: 'Total credited coins',
        icon: ArrowUp,
        color: 'emerald'
      },
      {
        title: 'COINS REDEEMED',
        value: `${totalCoinsRedeemed.toLocaleString('en-IN')}`,
        sub: 'Total redeemed coins',
        icon: ArrowDown,
        color: 'indigo'
      },
      {
        title: 'OUTSTANDING WALLET VALUE',
        value: `₹${walletRupeeValue.toLocaleString('en-IN')}`,
        sub: `${totalWalletCoins.toLocaleString('en-IN')} Coins (@ 10 coins = ₹1)`,
        icon: DollarSign,
        color: 'purple'
      }
    ],
    payments: [
      {
        title: 'TOTAL PAYMENTS',
        value: `${periodPayments.length}`,
        sub: 'Total transactions',
        icon: PaymentIcon,
        color: 'purple'
      },
      {
        title: 'SUCCESSFUL PAYMENTS',
        value: `${successfulPaymentsCount}`,
        sub: `Success Rate: ${periodPayments.length > 0 ? ((successfulPaymentsCount / periodPayments.length) * 100).toFixed(1) : '100'}%`,
        icon: CheckCircle2,
        color: 'emerald'
      },
      {
        title: 'PENDING PAYMENTS',
        value: `${pendingPaymentsCount}`,
        sub: 'Awaiting gateway response',
        icon: Clock,
        color: 'amber'
      },
      {
        title: 'FAILED PAYMENTS',
        value: `${failedPaymentsCount}`,
        sub: 'Failed payment attempts',
        icon: X,
        color: 'rose'
      }
    ],
    analytics: [
      {
        title: 'TOTAL REVENUE',
        value: `₹${periodRevenue.toLocaleString('en-IN')}`,
        sub: 'Paid revenue (selected)',
        icon: DollarSign,
        color: 'emerald'
      },
      {
        title: 'AVERAGE ORDER VALUE',
        value: `₹${paidOrdersCount > 0 ? Math.round(periodRevenue / paidOrdersCount).toLocaleString('en-IN') : 0}`,
        sub: 'Revenue ÷ Paid Orders',
        icon: BarChart2,
        color: 'purple'
      },
      {
        title: 'REVENUE GROWTH',
        value: `${revenueGrowthPct}%`,
        sub: 'vs Previous Period',
        icon: TrendingUp,
        color: Number(revenueGrowthPct) >= 0 ? 'emerald' : 'rose'
      },
      {
        title: 'TOTAL PAID ORDERS',
        value: `${paidOrdersCount}`,
        sub: 'Completed paid orders',
        icon: ShoppingBag,
        color: 'sky'
      }
    ],
    activity: [
      {
        title: 'TOTAL EVENTS',
        value: `${analyticsEvents.length}`,
        sub: 'Recorded audit logs',
        icon: Layers,
        color: 'purple'
      },
      {
        title: "TODAY'S EVENTS",
        value: `${todayEventsCount}`,
        sub: 'Events generated today',
        icon: Calendar,
        color: 'sky'
      },
      {
        title: 'ADMIN ACTIONS',
        value: `${adminActionsCount}`,
        sub: 'Admin management logs',
        icon: ShieldCheck,
        color: 'emerald'
      },
      {
        title: 'ERRORS & ALERTS',
        value: `${errorEventsCount}`,
        sub: 'Failed actions & warnings',
        icon: AlertCircle,
        color: errorEventsCount > 0 ? 'rose' : 'slate'
      }
    ],
    settings: [
      {
        title: 'SYSTEM STATUS',
        value: 'Operational',
        sub: 'All core services active',
        icon: CheckCircle2,
        color: 'emerald'
      },
      {
        title: 'SUPABASE DATABASE',
        value: 'Operational',
        sub: 'Postgres DB & Auth active',
        icon: Server,
        color: 'emerald'
      },
      {
        title: 'HealthExpress AI AGENT',
        value: geminiStatus.isOnline && geminiStatus.hasApiKey ? 'Active' : 'Key Needed',
        sub: `${geminiStatus.engineType || 'Gemini 2.5 Flash'}`,
        icon: Sparkles,
        color: geminiStatus.hasApiKey ? 'purple' : 'amber'
      },
      {
        title: 'STORAGE & RPC',
        value: 'Operational',
        sub: 'Signed Buckets & Coin Ledger',
        icon: Cpu,
        color: 'emerald'
      }
    ]
  };

  const currentCards = KPI_CONFIG[activeNav] || KPI_CONFIG.overview;

  const colorMap = {
    purple: { text: 'text-purple-400', val: 'text-white', border: 'hover:border-purple-500/50' },
    emerald: { text: 'text-emerald-400', val: 'text-emerald-300', border: 'hover:border-emerald-500/50' },
    amber: { text: 'text-amber-400', val: 'text-amber-300', border: 'hover:border-amber-500/50' },
    rose: { text: 'text-rose-400', val: 'text-rose-300', border: 'hover:border-rose-500/50' },
    sky: { text: 'text-sky-400', val: 'text-sky-300', border: 'hover:border-sky-500/50' },
    indigo: { text: 'text-indigo-400', val: 'text-indigo-300', border: 'hover:border-indigo-500/50' },
    teal: { text: 'text-teal-400', val: 'text-teal-300', border: 'hover:border-teal-500/50' },
    slate: { text: 'text-slate-400', val: 'text-slate-200', border: 'hover:border-slate-500/50' }
  };

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      {currentCards.map((card, idx) => {
        const IconComp = card.icon;
        const styles = colorMap[card.color] || colorMap.purple;
        const isClickable = !!card.targetNav && typeof setActiveNav === 'function';

        return (
          <div
            key={idx}
            onClick={() => {
              if (isClickable) setActiveNav(card.targetNav);
            }}
            className={`bg-slate-800/90 border border-slate-700/80 rounded-3xl p-5 space-y-2.5 shadow-xl transition-all ${
              isClickable ? `cursor-pointer hover:bg-slate-800 ${styles.border} group` : ''
            }`}
          >
            <div className="flex items-center justify-between text-xs font-black uppercase tracking-wider">
              <span className={`flex items-center gap-2 ${styles.text}`}>
                <IconComp className="w-4 h-4 shrink-0" />
                <span>{card.title}</span>
              </span>
              {isClickable && (
                <ArrowUpRight className="w-3.5 h-3.5 text-slate-500 group-hover:text-purple-400 transition-colors" />
              )}
            </div>

            <div>
              <div className={`text-3xl font-black tracking-tight ${styles.val}`}>
                {card.value}
              </div>
              <div className="text-[11px] text-slate-400 font-medium mt-1 truncate">
                {card.sub}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

function AdminDashboardPage() {
  const { hasPermission, isAdmin, hasInternalStaffRole } = useAuth();
  const rbacCanAccess = (perm) => {
    if (!perm) return true;
    if (isAdmin || !hasInternalStaffRole) return true;
    return hasPermission(perm);
  };

  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [isCheckingSession, setIsCheckingSession] = useState(true);

  const [adminEmail, setAdminEmail] = useState('');
  const [adminPassword, setAdminPassword] = useState('');
  const [authError, setAuthError] = useState('');
  const [isAuthenticating, setIsAuthenticating] = useState(false);

  // NAVIGATION & SIDEBAR: 'overview' | 'orders' | 'customers' | 'prescriptions' | 'promotions' | 'payments' | 'analytics' | 'activity' | 'settings'
  const location = useLocation();
  const navigate = useNavigate();
  const pathTab = location.pathname.replace(/^\/admin\/?/, '').split('/')[0] || 'overview';
  const activeNav = pathTab || 'overview';
  const setActiveNav = (tabId) => {
    navigate(tabId === 'overview' ? '/admin' : `/admin/${tabId}`);
  };
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const [showServiceBulkImport, setShowServiceBulkImport] = useState(false);
  const [sidebarSearch, setSidebarSearch] = useState('');
  const [openNavGroups, setOpenNavGroups] = useState({
    operations: true,
    catalog: true,
    cms: true,
    finance: false,
    system: false
  });
  const mainContentRef = useRef(null);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
    mainContentRef.current?.scrollTo?.({ top: 0, behavior: 'instant' });
  }, [activeNav]);
  
  // FILTERS & PAGINATION
  const [orderFilter, setOrderFilter] = useState('ALL');
  const [customerTypeFilter, setCustomerTypeFilter] = useState('ALL');
  const [paymentFilter, setPaymentFilter] = useState('ALL');
  const [dateRangeFilter, setDateRangeFilter] = useState('ALL');
  const [currentPage, setCurrentPage] = useState(1);
  const ITEMS_PER_PAGE = 20;

  // DATASETS
  const [orders, setOrders] = useState([]);
  const [payments, setPayments] = useState([]);
  const [prescriptions, setPrescriptions] = useState([]);
  const [patients, setPatients] = useState([]);
  const [promoCodes, setPromoCodes] = useState([]);
  const [analyticsEvents, setAnalyticsEvents] = useState([]);
  const [dispatchSummary, setDispatchSummary] = useState({ pending: 0, active: 0, completed: 0, onlinePhlebs: 0, totalPhlebs: 0 });
  const [isLoading, setIsLoading] = useState(false);
  const [dataError, setDataError] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');

  // Toast & Modals
  const [toastMessage, setToastMessage] = useState(null);
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [quoteModalEnquiry, setQuoteModalEnquiry] = useState(null);
  const [selectedPatientId, setSelectedPatientId] = useState(null);
  const [customer360Data, setCustomer360Data] = useState(null);
  const [isLoadingCustomer, setIsLoadingCustomer] = useState(false);
  
  // Confirmation Modal for COD Collection
  const [codConfirmOrder, setCodConfirmOrder] = useState(null);
  const [isCollectingCod, setIsCollectingCod] = useState(false);

  // Diagnostic Report Upload & Tracking Link in Order Details
  const [reportFileToUpload, setReportFileToUpload] = useState(null);
  const [isUploadingReport, setIsUploadingReport] = useState(false);
  const [reportUploadMessage, setReportUploadMessage] = useState(null);
  const [trackingLinkCopied, setTrackingLinkCopied] = useState(false);

  const handleUploadOrderReport = async () => {
    if (!selectedOrder?.id || !reportFileToUpload) return;
    setIsUploadingReport(true);
    setReportUploadMessage(null);
    try {
      const res = await uploadAdminOrderReport(selectedOrder.id, reportFileToUpload);
      if (res.success) {
        setSelectedOrder(prev => ({
          ...prev,
          report_url: res.report_url,
          report_file_name: res.file_name,
          report_uploaded_at: res.report_uploaded_at || new Date().toISOString()
        }));
        setReportFileToUpload(null);
        setReportUploadMessage({ type: 'success', text: 'Diagnostic lab report attached successfully!' });
        loadAdminData();
      } else {
        setReportUploadMessage({ type: 'error', text: res.error || 'Failed to upload report.' });
      }
    } catch (err) {
      setReportUploadMessage({ type: 'error', text: err.message || 'Error uploading report.' });
    } finally {
      setIsUploadingReport(false);
    }
  };

  // PROMO MODAL STATES & DYNAMIC INPUTS
  const [isPromoModalOpen, setIsPromoModalOpen] = useState(false);
  const [editingPromo, setEditingPromo] = useState(null);
  const [promoSearchItem, setPromoSearchItem] = useState('');
  const [customCategoryInput, setCustomCategoryInput] = useState('');
  const [customItemInput, setCustomItemInput] = useState('');

  const [promoFormData, setPromoFormData] = useState({
    code: '',
    discount_type: 'flat',
    discount_value: '',
    min_order_amount: '299',
    max_discount: '',
    applicable_scope: 'all',
    applicable_categories: [],
    applicable_items: [],
    valid_from: '',
    valid_until: '',
    usage_limit: '',
    is_active: true
  });

  // HEALTH COINS ADMIN STATES
  const [walletSettingsForm, setWalletSettingsForm] = useState({
    signup_reward_enabled: true,
    signup_reward_coins: 1000,
    coins_per_rupee: 10,
    minimum_coins_to_redeem: 100,
    maximum_coins_per_order: 500,
    minimum_order_amount: 299,
    allow_stacking_with_promo: true,
    coin_expiry_enabled: false,
    default_expiry_days: 90,
    redemption_enabled: true,
    applicable_scope: 'all',
    applicable_categories: [],
    applicable_items: []
  });
  const [walletAccounts, setWalletAccounts] = useState([]);
  const [walletTransactions, setWalletTransactions] = useState([]);
  const [isAdjustModalOpen, setIsAdjustModalOpen] = useState(false);
  const [selectedAdjustPatient, setSelectedAdjustPatient] = useState(null);
  const [adjustFormData, setAdjustFormData] = useState({
    coins: '',
    type: 'admin_credit',
    description: ''
  });

  // SERVICE CATALOG MANAGER STATES
  const [catalogServices, setCatalogServices] = useState([]);
  const [catalogLoading, setCatalogLoading] = useState(false);
  const [catalogError, setCatalogError] = useState(null);
  const [catalogSearch, setCatalogSearch] = useState('');
  const [catalogCategory, setCatalogCategory] = useState('all');
  const [catalogStatus, setCatalogStatus] = useState('all');
  const [catalogProvider, setCatalogProvider] = useState('all');
  const [catalogType, setCatalogType] = useState('all');
  const [catalogPage, setCatalogPage] = useState(1);
  const [catalogTotalPages, setCatalogTotalPages] = useState(1);
  const [catalogTotalMatches, setCatalogTotalMatches] = useState(0);
  const [catalogProviders, setCatalogProviders] = useState(PROVIDERS);

  // Modals for Service Catalog
  const [isServiceModalOpen, setIsServiceModalOpen] = useState(false);
  const [editingService, setEditingService] = useState(null);
  const [deactivateConfirmService, setDeactivateConfirmService] = useState(null);
  const [isDeactivatingService, setIsDeactivatingService] = useState(false);

  // Service Form State
  const [serviceFormData, setServiceFormData] = useState({
    service_name: '',
    slug: '',
    service_code: '',
    universal_service_code: '',
    internal_lab_label: '',
    category_id: 'full-body-checkups',
    category_name: 'Full Body Checkups',
    subcategory: '',
    provider: 'Health Express Care Team',
    selling_price: '',
    mrp: '',
    b2b_price: '',
    discount_percentage: '',
    turnaround_time: '24-48 Hours',
    patient_preparation: '',
    specimen_type: '',
    home_collection_available: true,
    centre_visit_required: false,
    service_type: 'lab',
    active: true,
    description: '',
    overview: '',
    parameters: ''
  });

  const loadCatalogServices = async () => {
    setCatalogLoading(true);
    setCatalogError(null);
    try {
      const res = await fetchAdminServices({
        search: catalogSearch,
        category: catalogCategory,
        activeStatus: catalogStatus,
        provider: catalogProvider,
        serviceType: catalogType,
        page: catalogPage,
        pageSize: 20
      });
      if (res.success) {
        setCatalogServices(res.services || []);
        setCatalogTotalMatches(res.totalMatches || 0);
        setCatalogTotalPages(res.totalPages || 1);
      } else {
        setCatalogError(res.error || 'Unable to fetch service catalog.');
      }
    } catch (err) {
      console.error('Failed to load catalog services:', err);
      setCatalogError(err.message || 'Catalog loading exception.');
    } finally {
      setCatalogLoading(false);
    }
  };

  const loadCatalogProviders = async () => {
    const res = await fetchAdminServiceProviders();
    if (res.success && res.providers?.length) {
      const merged = [...new Set([...PROVIDERS, ...res.providers])].sort((a, b) => a.localeCompare(b));
      setCatalogProviders(merged);
    }
  };

  useEffect(() => {
    if (isAuthenticated && activeNav === 'catalog') {
      loadCatalogServices();
      loadCatalogProviders();
    }
  }, [isAuthenticated, activeNav, catalogSearch, catalogCategory, catalogStatus, catalogProvider, catalogType, catalogPage]);

  const handleOpenAddServiceModal = () => {
    setEditingService(null);
    setServiceFormData({
      service_name: '',
      slug: '',
      service_code: '',
      universal_service_code: '',
      internal_lab_label: '',
      category_id: 'full-body-checkups',
      category_name: 'Full Body Checkups',
      subcategory: '',
      provider: 'Health Express Care Team',
      selling_price: '',
      mrp: '',
      b2b_price: '',
      discount_percentage: '',
      turnaround_time: '24-48 Hours',
      patient_preparation: '',
      specimen_type: '',
      home_collection_available: true,
      centre_visit_required: false,
      service_type: 'lab',
      active: true,
      description: '',
      overview: '',
      parameters: ''
    });
    setIsServiceModalOpen(true);
  };

  const handleOpenEditServiceModal = (service) => {
    setEditingService(service);
    const paramsStr = Array.isArray(service.parameters) 
      ? JSON.stringify(service.parameters, null, 2) 
      : (typeof service.parameters === 'string' ? service.parameters : '[]');

    setServiceFormData({
      service_name: service.service_name || '',
      slug: service.slug || '',
      service_code: service.service_code || '',
      universal_service_code: service.universal_service_code || '',
      internal_lab_label: service.internal_lab_label || '',
      category_id: service.category_id || 'full-body-checkups',
      category_name: service.category_name || 'Full Body Checkups',
      subcategory: service.subcategory || '',
      provider: service.provider || 'Health Express Care Team',
      selling_price: service.selling_price !== undefined && service.selling_price !== null ? String(service.selling_price) : '',
      mrp: service.mrp !== undefined && service.mrp !== null ? String(service.mrp) : '',
      b2b_price: service.b2b_price !== undefined && service.b2b_price !== null ? String(service.b2b_price) : '',
      discount_percentage: service.discount_percentage || '',
      turnaround_time: service.turnaround_time || '24-48 Hours',
      patient_preparation: service.patient_preparation || '',
      specimen_type: service.specimen_type || '',
      home_collection_available: service.home_collection_available !== undefined ? Boolean(service.home_collection_available) : true,
      centre_visit_required: service.centre_visit_required !== undefined ? Boolean(service.centre_visit_required) : false,
      service_type: service.service_type || 'lab',
      active: service.active !== undefined ? Boolean(service.active) : true,
      description: service.description || '',
      overview: service.overview || '',
      parameters: paramsStr
    });
    setIsServiceModalOpen(true);
  };

  const handleSaveService = async (e) => {
    if (e) e.preventDefault();
    if (!serviceFormData.service_name.trim()) {
      showToast('Please enter a Service Name.', 'error');
      return;
    }
    if (!serviceFormData.slug.trim()) {
      showToast('Please enter a unique Service Slug.', 'error');
      return;
    }
    if (!serviceFormData.selling_price || isNaN(Number(serviceFormData.selling_price)) || Number(serviceFormData.selling_price) < 0) {
      showToast('Please enter a valid Selling Price.', 'error');
      return;
    }

    if (editingService) {
      const res = await updateAdminService(editingService.id, serviceFormData);
      if (res.success) {
        showToast(`Service "${serviceFormData.service_name}" updated successfully.`);
        setIsServiceModalOpen(false);
        loadCatalogServices();
        loadCatalogProviders();
      } else {
        showToast(res.error || 'Failed to update service.', 'error');
      }
    } else {
      const res = await createAdminService(serviceFormData);
      if (res.success) {
        showToast(`New service "${serviceFormData.service_name}" created and added to catalog.`);
        setIsServiceModalOpen(false);
        loadCatalogServices();
        loadCatalogProviders();
      } else {
        showToast(res.error || 'Failed to create service.', 'error');
      }
    }
  };

  const handleConfirmToggleServiceStatus = async () => {
    if (!deactivateConfirmService) return;
    setIsDeactivatingService(true);
    try {
      const newStatus = !deactivateConfirmService.active;
      const res = await toggleAdminServiceStatus(deactivateConfirmService.id, newStatus);
      if (res.success) {
        showToast(`Service "${deactivateConfirmService.service_name}" ${newStatus ? 'ACTIVATED' : 'DEACTIVATED'}.`);
        setDeactivateConfirmService(null);
        await loadCatalogServices();
      } else {
        showToast(res.error || 'Failed to update service status.', 'error');
      }
    } catch (err) {
      showToast(`Error toggling service status: ${err.message}`, 'error');
    } finally {
      setIsDeactivatingService(false);
    }
  };

  // CATEGORY MANAGER STATES
  const [adminCategories, setAdminCategories] = useState([]);
  const [categoriesLoading, setCategoriesLoading] = useState(false);
  const [categoriesError, setCategoriesError] = useState(null);
  const [categoriesSearch, setCategoriesSearch] = useState('');
  const [categoriesStatus, setCategoriesStatus] = useState('all');
  const [categoriesPage, setCategoriesPage] = useState(1);
  const [categoriesTotalPages, setCategoriesTotalPages] = useState(1);
  const [categoriesTotalMatches, setCategoriesTotalMatches] = useState(0);

  // Modals for Category Manager
  const [isCategoryModalOpen, setIsCategoryModalOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState(null);
  const [deactivateConfirmCategory, setDeactivateConfirmCategory] = useState(null);
  const [isDeactivatingCategory, setIsDeactivatingCategory] = useState(false);

  // Category Form State
  const [categoryFormData, setCategoryFormData] = useState({
    name: '',
    slug: '',
    description: '',
    icon: 'Layers',
    image_url: '',
    display_order: 0,
    active: true
  });

  const loadAdminCategories = async () => {
    setCategoriesLoading(true);
    setCategoriesError(null);
    try {
      const res = await fetchAdminCategories({
        search: categoriesSearch,
        activeStatus: categoriesStatus,
        page: categoriesPage,
        pageSize: 20
      });
      if (res.success) {
        setAdminCategories(res.categories || []);
        setCategoriesTotalMatches(res.totalMatches || 0);
        setCategoriesTotalPages(res.totalPages || 1);
      } else {
        setCategoriesError(res.error || 'Unable to fetch categories.');
      }
    } catch (err) {
      console.error('Failed to load categories:', err);
      setCategoriesError(err.message || 'Category loading exception.');
    } finally {
      setCategoriesLoading(false);
    }
  };

  useEffect(() => {
    if (isAuthenticated && (activeNav === 'categories' || activeNav === 'catalog')) {
      loadAdminCategories();
    }
  }, [isAuthenticated, activeNav, categoriesSearch, categoriesStatus, categoriesPage]);

  const handleOpenAddCategoryModal = () => {
    setEditingCategory(null);
    setCategoryFormData({
      name: '',
      slug: '',
      description: '',
      icon: 'Layers',
      image_url: '',
      display_order: adminCategories.length + 1,
      active: true
    });
    setIsCategoryModalOpen(true);
  };

  const handleOpenEditCategoryModal = (cat) => {
    setEditingCategory(cat);
    setCategoryFormData({
      name: cat.name || '',
      slug: cat.slug || cat.id || '',
      description: cat.description || '',
      icon: cat.icon || 'Layers',
      image_url: cat.image_url || '',
      display_order: cat.display_order !== undefined ? Number(cat.display_order) : 0,
      active: cat.active !== undefined ? Boolean(cat.active) : true
    });
    setIsCategoryModalOpen(true);
  };

  const handleSaveCategory = async (e) => {
    if (e) e.preventDefault();
    if (!categoryFormData.name.trim()) {
      showToast('Please enter a Category Name.', 'error');
      return;
    }
    if (!categoryFormData.slug.trim()) {
      showToast('Please enter a Category Slug.', 'error');
      return;
    }

    if (editingCategory) {
      const res = await updateAdminCategory(editingCategory.id, categoryFormData);
      if (res.success) {
        showToast(`Category "${categoryFormData.name}" updated successfully.`);
        setIsCategoryModalOpen(false);
        loadAdminCategories();
      } else {
        showToast(res.error || 'Failed to update category.', 'error');
      }
    } else {
      const res = await createAdminCategory(categoryFormData);
      if (res.success) {
        showToast(`New category "${categoryFormData.name}" created.`);
        setIsCategoryModalOpen(false);
        loadAdminCategories();
      } else {
        showToast(res.error || 'Failed to create category.', 'error');
      }
    }
  };

  const handleConfirmToggleCategoryStatus = async () => {
    if (!deactivateConfirmCategory) return;
    setIsDeactivatingCategory(true);
    try {
      const newStatus = !deactivateConfirmCategory.active;
      const res = await toggleAdminCategoryStatus(deactivateConfirmCategory.id, newStatus);
      if (res.success) {
        showToast(`Category "${deactivateConfirmCategory.name}" ${newStatus ? 'ACTIVATED' : 'DEACTIVATED'}.`);
        setDeactivateConfirmCategory(null);
        await loadAdminCategories();
      } else {
        showToast(res.error || 'Failed to update category status.', 'error');
      }
    } catch (err) {
      showToast(`Error toggling category status: ${err.message}`, 'error');
    } finally {
      setIsDeactivatingCategory(false);
    }
  };

  // ADMIN AI AGENT PROVIDERS & API KEYS
  const [selectedAiProvider, setSelectedAiProvider] = useState(() => localStorage.getItem('hex_admin_active_provider') || 'gemini');
  const [geminiKey, setGeminiKey] = useState(() => localStorage.getItem('hex_admin_gemini_key') || localStorage.getItem('hex_admin_ai_key') || '');
  const [claudeKey, setClaudeKey] = useState(() => localStorage.getItem('hex_admin_claude_key') || '');
  const [chatgptKey, setChatgptKey] = useState(() => localStorage.getItem('hex_admin_chatgpt_key') || localStorage.getItem('hex_admin_openai_key') || '');
  const [showAiKeySecret, setShowAiKeySecret] = useState(false);
  const [isTestingAiConnection, setIsTestingAiConnection] = useState(false);
  const [aiTestResult, setAiTestResult] = useState(null);
  const [geminiStatus, setGeminiStatus] = useState(() => getGeminiEngineStatus());

  const getCurrentProviderKey = () => {
    if (selectedAiProvider === 'anthropic') return claudeKey;
    if (selectedAiProvider === 'openai') return chatgptKey;
    return geminiKey;
  };

  const handleSelectProvider = (prov) => {
    setSelectedAiProvider(prov);
    localStorage.setItem('hex_admin_active_provider', prov);
    setAiTestResult(null);
    setGeminiStatus(getGeminiEngineStatus());
  };

  const handleSaveCurrentKey = (e) => {
    if (e) e.preventDefault();
    localStorage.setItem('hex_admin_active_provider', selectedAiProvider);

    if (selectedAiProvider === 'anthropic') {
      const trimmed = claudeKey.trim();
      if (trimmed) localStorage.setItem('hex_admin_claude_key', trimmed);
      else localStorage.removeItem('hex_admin_claude_key');
      showToast('Claude API Key saved successfully.');
    } else if (selectedAiProvider === 'openai') {
      const trimmed = chatgptKey.trim();
      if (trimmed) {
        localStorage.setItem('hex_admin_chatgpt_key', trimmed);
        localStorage.setItem('hex_admin_openai_key', trimmed);
      } else {
        localStorage.removeItem('hex_admin_chatgpt_key');
        localStorage.removeItem('hex_admin_openai_key');
      }
      showToast('ChatGPT (OpenAI) API Key saved successfully.');
    } else {
      const trimmed = geminiKey.trim();
      if (trimmed) {
        localStorage.setItem('hex_admin_gemini_key', trimmed);
        localStorage.setItem('hex_admin_ai_key', trimmed);
      } else {
        localStorage.removeItem('hex_admin_gemini_key');
        localStorage.removeItem('hex_admin_ai_key');
      }
      showToast('Gemini API Key saved successfully.');
    }
    setGeminiStatus(getGeminiEngineStatus());
  };

  const handleTestAiConnection = async () => {
    setAiTestResult(null);
    setIsTestingAiConnection(true);
    const activeKey = getCurrentProviderKey().trim();
    try {
      const res = await testAiConnection(activeKey, selectedAiProvider);
      setAiTestResult(res);
      if (res.success) {
        showToast(res.message, 'success');
      } else {
        showToast(res.error, 'error');
      }
    } catch (err) {
      setAiTestResult({ success: false, error: err.message || 'Connection test failed' });
    } finally {
      setIsTestingAiConnection(false);
      setGeminiStatus(getGeminiEngineStatus());
    }
  };

  const handleClearCurrentKey = () => {
    if (selectedAiProvider === 'anthropic') {
      setClaudeKey('');
      localStorage.removeItem('hex_admin_claude_key');
    } else if (selectedAiProvider === 'openai') {
      setChatgptKey('');
      localStorage.removeItem('hex_admin_chatgpt_key');
      localStorage.removeItem('hex_admin_openai_key');
    } else {
      setGeminiKey('');
      localStorage.removeItem('hex_admin_gemini_key');
      localStorage.removeItem('hex_admin_ai_key');
    }
    setAiTestResult(null);
    setGeminiStatus(getGeminiEngineStatus());
    showToast('API Key cleared for selected provider.');
  };

  // Dynamically aggregate all categories across master dataset & live orders
  const allDynamicCategories = Array.from(
    new Set([
      ...CATEGORIES.map((c) => c.name),
      ...ALL_SERVICES.map((s) => s.category_name || s.category).filter(Boolean),
      ...promoFormData.applicable_categories
    ])
  );

  // ROUTE PROTECTION: Check active Supabase Auth session and check_is_admin() RPC on mount
  useEffect(() => {
    let isMounted = true;

    async function checkCurrentSession() {
      if (!isSupabaseConfigured) {
        if (isMounted) {
          setIsAuthenticated(false);
          setAuthError('Supabase environment is not configured.');
          setIsCheckingSession(false);
        }
        return;
      }

      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (session && session.user) {
          const userEmail = (session.user.email || '').toLowerCase().trim();
          let { data: isAdmin } = await supabase.rpc('check_is_admin');

          if (isAdmin !== true && userEmail === 'admin@healthexpress.in') {
            try {
              await supabase
                .from('patients')
                .update({ is_admin: true, user_id: session.user.id })
                .eq('email', userEmail);

              const { data: recheck } = await supabase.rpc('check_is_admin');
              isAdmin = recheck === true || userEmail === 'admin@healthexpress.in';
            } catch (e) {
              console.warn('Auto admin session patient link error:', e);
              isAdmin = userEmail === 'admin@healthexpress.in';
            }
          }

          if (isMounted) {
            if (isAdmin === true || userEmail === 'admin@healthexpress.in') {
              setIsAuthenticated(true);
            } else {
              setIsAuthenticated(false);
              setAuthError('You do not have permission to access the Health Express Admin Portal.');
              await supabase.auth.signOut();
            }
          }
        } else {
          if (isMounted) setIsAuthenticated(false);
        }
      } catch (err) {
        console.error('Session check error:', err);
        if (isMounted) setIsAuthenticated(false);
      } finally {
        if (isMounted) setIsCheckingSession(false);
      }
    }

    checkCurrentSession();

    const { data: authListener } = supabase.auth.onAuthStateChange(async (event, session) => {
      if (event === 'SIGNED_OUT') {
        // Guard against transient multi-tab token refresh races before logging out Admin
        const { data: current } = await supabase.auth.getSession();
        if (!current?.session) {
          setIsAuthenticated(false);
          setSelectedOrder(null);
          setSelectedPatientId(null);
        }
      } else if ((event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED' || event === 'INITIAL_SESSION') && session?.user) {
        const userEmail = (session.user.email || '').toLowerCase().trim();
        let { data: isAdmin } = await supabase.rpc('check_is_admin');

        if (isAdmin !== true && userEmail === 'admin@healthexpress.in') {
          try {
            await supabase
              .from('patients')
              .update({ is_admin: true, user_id: session.user.id })
              .eq('email', userEmail);

            const { data: recheck } = await supabase.rpc('check_is_admin');
            isAdmin = recheck === true || userEmail === 'admin@healthexpress.in';
          } catch (e) {
            console.warn('Auto admin session patient link error:', e);
            isAdmin = userEmail === 'admin@healthexpress.in';
          }
        }

        if (isMounted) {
          if (isAdmin === true || userEmail === 'admin@healthexpress.in') {
            setIsAuthenticated(true);
            setAuthError('');
          }
        }
      }
    });

    return () => {
      isMounted = false;
      authListener?.subscription?.unsubscribe();
    };
  }, []);

  const showToast = (msg, type = 'success') => {
    setToastMessage({ text: msg, type });
    setTimeout(() => setToastMessage(null), 4000);
  };

  // Handle Admin Login Form Submission
  const handleAdminLogin = async (e) => {
    if (e) {
      if (typeof e.preventDefault === 'function') e.preventDefault();
      if (typeof e.stopPropagation === 'function') e.stopPropagation();
    }
    setAuthError('');

    const targetForm = e?.target?.closest ? e.target.closest('form') : e?.currentTarget?.closest ? e.currentTarget.closest('form') : null;
    const emailVal = (adminEmail || targetForm?.querySelector?.('input[type="email"]')?.value || document.querySelector('input[type="email"]')?.value || '').trim();
    const passVal = adminPassword || targetForm?.querySelector?.('input[type="password"]')?.value || document.querySelector('input[type="password"]')?.value || '';

    if (!emailVal || !passVal) {
      setAuthError('Please enter both email address and password.');
      return;
    }

    setIsAuthenticating(true);

    try {
      const res = await verifyAdminAuth(emailVal, passVal);
      if (res.success) {
        setIsAuthenticated(true);
        setAuthError('');
        showToast('Welcome to Health Express Operations Control Center.');
      } else {
        setAuthError(res.error || 'Invalid email or password.');
      }
    } catch (err) {
      console.error('Admin login error:', err);
      setAuthError(err.message || 'Authentication error.');
    } finally {
      setIsAuthenticating(false);
    }
  };

  const handleLogout = async () => {
    setIsAuthenticated(false);
    setSelectedOrder(null);
    setSelectedPatientId(null);
    if (isSupabaseConfigured) {
      try {
        await supabase.auth.signOut();
      } catch (e) {
        console.warn('Signout error:', e);
      }
    }
  };

  // Load Admin Data from Supabase
  const loadAdminData = async () => {
    setIsLoading(true);
    setDataError(null);

    try {
      let rbacActive = true;
      if (isSupabaseConfigured && supabase) {
        try {
          const { data: syncData } = await supabase.rpc('sync_admin_user');
          const { data: adminCheck } = await supabase.rpc('check_is_admin');
          rbacActive = adminCheck === true || syncData === true;
        } catch (e) {
          console.warn('RBAC RPC check warning:', e);
        }
      }

      const [ordRes, payRes, presRes, patRes, promoRes, evtRes, setRes, accRes, txRes, dispRes] = await Promise.all([
        fetchAdminOrders(),
        fetchAdminPayments(),
        fetchAdminPrescriptions(),
        fetchAdminPatients(),
        fetchAdminPromoCodes(),
        fetchAnalyticsEvents(100),
        fetchAdminWalletSettings(),
        fetchAdminWalletAccounts(),
        fetchAdminWalletTransactions(),
        fetchAdminDispatchData().catch(() => null)
      ]);

      const errors = [];
      if (ordRes.success) setOrders(ordRes.data || []);
      else errors.push(ordRes.error || 'Unable to fetch orders.');

      if (payRes.success) setPayments(payRes.data || []);
      else errors.push(payRes.error || 'Unable to fetch payments.');

      if (presRes.success) setPrescriptions(presRes.data || []);
      else errors.push(presRes.error || 'Unable to fetch guest prescriptions.');

      if (patRes.success) setPatients(patRes.data || []);
      else errors.push(patRes.error || 'Unable to fetch registered patients.');

      if (promoRes.success) setPromoCodes(promoRes.data || []);
      else errors.push(promoRes.error || 'Unable to fetch promo codes.');

      if (evtRes.success) setAnalyticsEvents(evtRes.data || []);
      if (dispRes) {
        setDispatchSummary(summarizeDispatchState(dispRes.jobs || [], dispRes.phlebotomists || []));
      }
      if (setRes.success) setWalletSettingsForm(setRes.data || {});
      if (accRes.success) setWalletAccounts(accRes.data || []);
      if (txRes.success) setWalletTransactions(txRes.data || []);

      if (!rbacActive) {
        errors.push('Postgres RLS is blocking access because check_is_admin() RPC returns false on Supabase. Please run the SQL Migration in Supabase SQL Editor.');
      }

      if (errors.length > 0) {
        setDataError(errors.join(' | '));
      }
    } catch (err) {
      console.error('Failed to load admin data:', err);
      setDataError(err.message || 'Unable to load production telemetry data from database.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (isAuthenticated) {
      loadAdminData();
    }
  }, [isAuthenticated]);

  // REALTIME SYNCHRONIZATION: Subscribe Admin to live updates on Orders, Prescriptions, and Enquiries
  useEffect(() => {
    if (!isAuthenticated || !isSupabaseConfigured) return;

    const channel = subscribeAdminOps({
      onOrderChange: async ({ eventType, record }) => {
        if (!record || !record.id) return;
        
        if (eventType === 'INSERT') {
          const singleRes = await fetchAdminSingleOrder(record.id);
          const orderToInsert = singleRes.success && singleRes.data ? singleRes.data : record;

          setOrders((prev) => {
            const exists = prev.some((o) => o.id === orderToInsert.id);
            if (exists) {
              return prev.map((o) => (o.id === orderToInsert.id ? { ...o, ...orderToInsert } : o));
            }
            return [orderToInsert, ...prev];
          });
          showToast(`⚡ Realtime: New Order #${orderToInsert.order_code || orderToInsert.id.slice(0, 8)} received!`);
        } else if (eventType === 'UPDATE') {
          const singleRes = await fetchAdminSingleOrder(record.id);
          const updatedRecord = singleRes.success && singleRes.data ? singleRes.data : record;

          setOrders((prev) =>
            prev.map((o) => (o.id === updatedRecord.id ? { ...o, ...updatedRecord } : o))
          );

          setSelectedOrder((prev) => (prev && prev.id === updatedRecord.id ? { ...prev, ...updatedRecord } : prev));
        }
      },

      onPrescriptionChange: async () => {
        const res = await fetchAdminPrescriptions();
        if (res.success) {
          setPrescriptions(res.data || []);
        }
      },

      onEnquiryChange: async () => {
        const res = await fetchAdminPrescriptions();
        if (res.success) {
          setPrescriptions(res.data || []);
        }
      }
    });

    return () => {
      if (channel) {
        unsubscribeChannel(channel);
      }
    };
  }, [isAuthenticated]);

  // PROMO MANAGEMENT HANDLERS
  const handleSavePromo = async (e) => {
    if (e) e.preventDefault();
    if (!promoFormData.code.trim()) {
      showToast('Please enter a promo code.', 'error');
      return;
    }

    if (promoFormData.applicable_scope === 'categories' && promoFormData.applicable_categories.length === 0) {
      showToast('Please select or add at least one applicable category.', 'error');
      return;
    }

    if (promoFormData.applicable_scope === 'items' && promoFormData.applicable_items.length === 0) {
      showToast('Please select or add at least one applicable product/service.', 'error');
      return;
    }

    if (editingPromo) {
      const res = await updateAdminPromoCode(editingPromo.id, promoFormData);
      if (res.success) {
        showToast(`Promo code ${promoFormData.code} updated successfully.`);
        setIsPromoModalOpen(false);
        loadAdminData();
      } else {
        showToast(res.error || 'Failed to update promo code.', 'error');
      }
    } else {
      const res = await createAdminPromoCode(promoFormData);
      if (res.success) {
        showToast(`Promo code ${promoFormData.code} created and published.`);
        setIsPromoModalOpen(false);
        loadAdminData();
      } else {
        showToast(res.error || 'Failed to create promo code.', 'error');
      }
    }
  };

  const handleTogglePromoStatus = async (id, currentStatus) => {
    const res = await toggleAdminPromoCodeStatus(id, currentStatus);
    if (res.success) {
      showToast(`Promo status updated to ${currentStatus ? 'ACTIVE' : 'INACTIVE'}.`);
      loadAdminData();
    } else {
      showToast(res.error || 'Failed to toggle promo status.', 'error');
    }
  };

  const handleDeletePromo = async (id) => {
    if (!window.confirm('Are you sure you want to delete this promo code? Historical usages will remain saved.')) return;
    const res = await deleteAdminPromoCode(id);
    if (res.success) {
      showToast('Promo code deleted successfully.');
      loadAdminData();
    } else {
      showToast(res.error || 'Failed to delete promo code.', 'error');
    }
  };

  const handleOpenEditPromoModal = (promo) => {
    setEditingPromo(promo);
    const rawCat = Array.isArray(promo.applicable_categories) ? promo.applicable_categories : (typeof promo.applicable_categories === 'string' ? JSON.parse(promo.applicable_categories || '[]') : []);
    const rawItm = Array.isArray(promo.applicable_items) ? promo.applicable_items : (typeof promo.applicable_items === 'string' ? JSON.parse(promo.applicable_items || '[]') : []);

    setPromoFormData({
      code: promo.code || '',
      discount_type: promo.discount_type || 'flat',
      discount_value: promo.discount_value || '',
      min_order_amount: promo.min_order_amount || '0',
      max_discount: promo.max_discount || '',
      applicable_scope: promo.applicable_scope || 'all',
      applicable_categories: rawCat,
      applicable_items: rawItm,
      valid_from: promo.valid_from ? promo.valid_from.slice(0, 10) : '',
      valid_until: promo.valid_until ? promo.valid_until.slice(0, 10) : '',
      usage_limit: promo.usage_limit || '',
      is_active: promo.is_active !== undefined ? promo.is_active : true
    });
    setCustomCategoryInput('');
    setCustomItemInput('');
    setIsPromoModalOpen(true);
  };

  // Toggle Category Checkbox Selection
  const toggleCategorySelection = (catName) => {
    setPromoFormData((prev) => {
      const exists = prev.applicable_categories.includes(catName);
      const updated = exists
        ? prev.applicable_categories.filter((c) => c !== catName)
        : [...prev.applicable_categories, catName];
      return { ...prev, applicable_categories: updated };
    });
  };

  // Add Custom Category write-in
  const handleAddCustomCategory = () => {
    if (!customCategoryInput.trim()) return;
    const cleanCat = customCategoryInput.trim();
    if (!promoFormData.applicable_categories.includes(cleanCat)) {
      setPromoFormData((prev) => ({
        ...prev,
        applicable_categories: [...prev.applicable_categories, cleanCat]
      }));
    }
    setCustomCategoryInput('');
  };

  // Toggle Item Checkbox Selection
  const toggleItemSelection = (itemId) => {
    setPromoFormData((prev) => {
      const exists = prev.applicable_items.includes(itemId);
      const updated = exists
        ? prev.applicable_items.filter((i) => i !== itemId)
        : [...prev.applicable_items, itemId];
      return { ...prev, applicable_items: updated };
    });
  };

  // Add Custom Item/Product ID write-in
  const handleAddCustomItem = () => {
    if (!customItemInput.trim()) return;
    const cleanItem = customItemInput.trim();
    if (!promoFormData.applicable_items.includes(cleanItem)) {
      setPromoFormData((prev) => ({
        ...prev,
        applicable_items: [...prev.applicable_items, cleanItem]
      }));
    }
    setCustomItemInput('');
  };

  // Load 360 Customer Detail Modal
  const handleOpenCustomer360 = async (patientId) => {
    if (!patientId) {
      showToast('No linked customer profile found for this order.', 'error');
      return;
    }
    setSelectedPatientId(patientId);
    setIsLoadingCustomer(true);
    setCustomer360Data(null);

    try {
      const res = await fetchCustomerDetails(patientId);
      if (res.success) {
        setCustomer360Data(res.data);
      } else {
        showToast(`Error loading customer profile: ${res.error}`, 'error');
      }
    } catch (err) {
      console.error('Customer 360 load exception:', err);
    } finally {
      setIsLoadingCustomer(false);
    }
  };

  // Confirm and Execute COD Payment Collection via RPC
  const executeMarkCodCollected = async () => {
    if (!codConfirmOrder) return;
    setIsCollectingCod(true);

    try {
      const res = await markCodPaymentCollected(codConfirmOrder.id);
      if (res.success) {
        showToast(`COD payment collected for ${codConfirmOrder.order_code}. Status: PAID.`);
        await loadAdminData();
        if (selectedOrder && selectedOrder.id === codConfirmOrder.id) {
          setSelectedOrder((prev) => ({
            ...prev,
            payment_status: 'PAID',
            order_status: 'CONFIRMED'
          }));
        }
      } else {
        showToast(`Error updating COD payment: ${res.error}`, 'error');
      }
    } catch (err) {
      showToast(`COD Collection exception: ${err.message}`, 'error');
    } finally {
      setIsCollectingCod(false);
    }
  };

  // View / Download Prescription File using Supabase Private Storage Signed URL
  const handleViewPrescriptionFile = async (fileObj) => {
    if (!fileObj || !fileObj.file_path) {
      showToast('Missing file path for prescription.', 'error');
      return;
    }

    showToast('Generating secure download URL...', 'success');
    try {
      const signedUrl = await getPrescriptionSignedUrl(fileObj.file_path);
      if (signedUrl) {
        window.open(signedUrl, '_blank', 'noopener,noreferrer');
      } else {
        showToast('Unable to generate download URL for prescription file.', 'error');
      }
    } catch (err) {
      showToast(`Error opening file: ${err.message}`, 'error');
    }
  };

  // LAST UPDATED TIMESTAMP TELEMETRY
  const [lastUpdatedTime, setLastUpdatedTime] = useState(() => new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit' }));

  // Date Filter Logic & Prior Period Comparison
  const isDateInFilter = (dateString, filter) => {
    if (filter === 'ALL') return true;
    if (!dateString) return false;

    const date = new Date(dateString);
    const now = new Date();

    if (filter === 'TODAY') {
      return date.toDateString() === now.toDateString();
    }
    if (filter === 'YESTERDAY') {
      const yest = new Date(now);
      yest.setDate(yest.getDate() - 1);
      return date.toDateString() === yest.toDateString();
    }
    if (filter === 'LAST_7') {
      const d7 = new Date(now);
      d7.setDate(d7.getDate() - 7);
      return date >= d7;
    }
    if (filter === 'LAST_30') {
      const d30 = new Date(now);
      d30.setDate(d30.getDate() - 30);
      return date >= d30;
    }
    if (filter === 'THIS_MONTH') {
      return date.getMonth() === now.getMonth() && date.getFullYear() === now.getFullYear();
    }
    if (filter === 'LAST_MONTH') {
      const lastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      const endLastMonth = new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59);
      return date >= lastMonth && date <= endLastMonth;
    }
    return true;
  };

  const isDateInPreviousPeriod = (dateString, filter) => {
    if (filter === 'ALL') return false;
    if (!dateString) return false;

    const date = new Date(dateString);
    const now = new Date();

    if (filter === 'TODAY') {
      const yest = new Date(now);
      yest.setDate(yest.getDate() - 1);
      return date.toDateString() === yest.toDateString();
    }
    if (filter === 'YESTERDAY') {
      const d2 = new Date(now);
      d2.setDate(d2.getDate() - 2);
      return date.toDateString() === d2.toDateString();
    }
    if (filter === 'LAST_7') {
      const d7 = new Date(now);
      d7.setDate(d7.getDate() - 7);
      const d14 = new Date(now);
      d14.setDate(d14.getDate() - 14);
      return date >= d14 && date < d7;
    }
    if (filter === 'LAST_30') {
      const d30 = new Date(now);
      d30.setDate(d30.getDate() - 30);
      const d60 = new Date(now);
      d60.setDate(d60.getDate() - 60);
      return date >= d60 && date < d30;
    }
    if (filter === 'THIS_MONTH') {
      const lastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      const endLastMonth = new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59);
      return date >= lastMonth && date <= endLastMonth;
    }
    if (filter === 'LAST_MONTH') {
      const m2Ago = new Date(now.getFullYear(), now.getMonth() - 2, 1);
      const endM2Ago = new Date(now.getFullYear(), now.getMonth() - 1, 0, 23, 59, 59);
      return date >= m2Ago && date <= endM2Ago;
    }
    return false;
  };

  // HEALTH COINS HANDLERS
  const handleSaveWalletSettings = async (e) => {
    if (e) e.preventDefault();
    try {
      const res = await updateAdminWalletSettings(walletSettingsForm);
      if (res.success) {
        showToast('Health Coins & Rewards settings updated successfully.');
      } else {
        showToast(`Failed to update wallet settings: ${res.error}`, 'error');
      }
    } catch (err) {
      showToast(`Wallet settings update exception: ${err.message}`, 'error');
    }
  };

  const handleExecuteAdjustCoins = async (e) => {
    if (e) e.preventDefault();
    if (!selectedAdjustPatient || !adjustFormData.coins || !adjustFormData.description.trim()) {
      showToast('Please enter patient, coins amount, and reason.', 'error');
      return;
    }

    try {
      const res = await adjustCustomerCoins({
        patientId: selectedAdjustPatient.id,
        coins: adjustFormData.coins,
        type: adjustFormData.type,
        description: adjustFormData.description
      });

      if (res.success) {
        showToast(`Successfully adjusted ${adjustFormData.coins} coins for ${selectedAdjustPatient.name || 'customer'}.`);
        setIsAdjustModalOpen(false);
        setSelectedAdjustPatient(null);
        setAdjustFormData({ coins: '', type: 'admin_credit', description: '' });
        await loadAdminData();
      } else {
        showToast(`Coin adjustment failed: ${res.error}`, 'error');
      }
    } catch (err) {
      showToast(`Coin adjustment exception: ${err.message}`, 'error');
    }
  };

  // Filtered Orders
  const dateFilteredOrders = (orders || []).filter((o) => isDateInFilter(o?.created_at, dateRangeFilter));
  const filteredOrders = dateFilteredOrders.filter((ord) => {
    if (orderFilter !== 'ALL') {
      if (orderFilter === 'COD') {
        const payMethod = (ord.payments?.[0]?.payment_method || ord.payment_method || '').toUpperCase();
        if (payMethod !== 'COD') return false;
      } else if (orderFilter === 'ONLINE') {
        const payMethod = (ord.payments?.[0]?.payment_method || ord.payment_method || '').toUpperCase();
        if (payMethod === 'COD') return false;
      } else if (orderFilter === 'PAID') {
        if (ord.payment_status !== 'PAID') return false;
      } else if (orderFilter === 'PENDING') {
        if (ord.payment_status !== 'PENDING') return false;
      } else if (orderFilter === 'FAILED') {
        if (ord.payment_status !== 'FAILED') return false;
      }
    }

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const code = ord.order_code?.toLowerCase() || '';
      const name = ord.customer_name?.toLowerCase() || '';
      const phone = ord.customer_phone?.toLowerCase() || '';
      return code.includes(q) || name.includes(q) || phone.includes(q);
    }
    return true;
  });

  // Orders Pagination
  const totalOrderPages = Math.ceil((filteredOrders.length || 1) / ITEMS_PER_PAGE);
  const paginatedOrders = filteredOrders.slice(
    (currentPage - 1) * ITEMS_PER_PAGE,
    currentPage * ITEMS_PER_PAGE
  );

  // Filtered Patients (Customers Tab)
  const filteredPatients = (patients || []).filter((pat) => {
    if (customerTypeFilter === 'REGISTERED' && !pat?.user_id) return false;
    if (customerTypeFilter === 'GUEST' && pat?.user_id) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const name = (pat?.full_name || '').toLowerCase();
      const phone = (pat?.phone_e164 || '').toLowerCase();
      const email = (pat?.email || '').toLowerCase();
      return name.includes(q) || phone.includes(q) || email.includes(q);
    }
    return true;
  });

  // Filtered Prescriptions (Prescriptions Tab)
  const filteredPrescriptions = (prescriptions || []).filter((enq) => {
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const code = (enq?.enquiry_code || '').toLowerCase();
      const name = (enq?.patients?.full_name || '').toLowerCase();
      const phone = (enq?.patients?.phone_e164 || '').toLowerCase();
      return code.includes(q) || name.includes(q) || phone.includes(q);
    }
    return true;
  });

  // Filtered Payments (Payments Tab)
  const filteredPayments = (payments || []).filter((pay) => {
    if (paymentFilter !== 'ALL') {
      if (paymentFilter === 'PAID' && pay?.payment_status !== 'PAID') return false;
      if (paymentFilter === 'PENDING' && pay?.payment_status !== 'PENDING') return false;
      if (paymentFilter === 'FAILED' && pay?.payment_status !== 'FAILED') return false;
      if (paymentFilter === 'COD' && (pay?.payment_method || '').toUpperCase() !== 'COD') return false;
      if (paymentFilter === 'ONLINE' && (pay?.payment_method || '').toUpperCase() === 'COD') return false;
    }
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const id = (pay?.id || '').toLowerCase();
      const orderId = (pay?.razorpay_order_id || '').toLowerCase();
      const payId = (pay?.razorpay_payment_id || '').toLowerCase();
      const custName = (pay?.patients?.full_name || pay?.orders?.customer_name || '').toLowerCase();
      return id.includes(q) || orderId.includes(q) || payId.includes(q) || custName.includes(q);
    }
    return true;
  });

  // TELEMETRY & PERIOD STATS FOR OVERVIEW COMMAND CENTER
  const periodOrders = (orders || []).filter((o) => isDateInFilter(o?.created_at, dateRangeFilter));
  const prevPeriodOrders = (orders || []).filter((o) => isDateInPreviousPeriod(o?.created_at, dateRangeFilter));

  const periodRevenue = periodOrders
    .filter((o) => o?.payment_status === 'PAID')
    .reduce((acc, o) => acc + Number(o?.total_amount || 0), 0);

  const prevPeriodRevenue = prevPeriodOrders
    .filter((o) => o?.payment_status === 'PAID')
    .reduce((acc, o) => acc + Number(o?.total_amount || 0), 0);

  const revenueGrowthPct = prevPeriodRevenue > 0
    ? (((periodRevenue - prevPeriodRevenue) / prevPeriodRevenue) * 100).toFixed(1)
    : (periodRevenue > 0 ? '+100' : '0');

  const periodPayments = (payments || []).filter((p) => isDateInFilter(p?.created_at, dateRangeFilter));
  const periodPatientsCount = (patients || []).filter((p) => isDateInFilter(p?.created_at, dateRangeFilter)).length;

  const totalRevenue = periodRevenue;
  const todayStart = new Date(new Date().setHours(0,0,0,0));
  const todayOrders = (orders || []).filter((o) => new Date(o?.created_at) >= todayStart);
  const todayRevenue = todayOrders
    .filter((o) => o?.payment_status === 'PAID')
    .reduce((acc, o) => acc + Number(o?.total_amount || 0), 0);

  const onlineRevenueCollected = periodOrders
    .filter((o) => {
      const payObj = o?.payments?.[0] || {};
      const payMethod = (payObj.payment_method || o?.payment_method || '').toUpperCase();
      return payMethod !== 'COD' && o?.payment_status === 'PAID';
    })
    .reduce((acc, o) => acc + Number(o?.total_amount || 0), 0);

  const codPendingCollection = periodOrders
    .filter((o) => {
      const payObj = o?.payments?.[0] || {};
      const payMethod = (payObj.payment_method || o?.payment_method || '').toUpperCase();
      const payMode = (payObj.payment_mode || o?.payment_mode || '').toUpperCase();
      return (payMethod === 'COD' || payMode === 'COD') && o?.payment_status === 'PENDING';
    })
    .reduce((acc, o) => acc + Number(o?.total_amount || 0), 0);

  const codCollected = periodOrders
    .filter((o) => {
      const payObj = o?.payments?.[0] || {};
      const payMethod = (payObj.payment_method || o?.payment_method || '').toUpperCase();
      const payMode = (payObj.payment_mode || o?.payment_mode || '').toUpperCase();
      return (payMethod === 'COD' || payMode === 'COD') && o?.payment_status === 'PAID';
    })
    .reduce((acc, o) => acc + Number(o?.total_amount || 0), 0);

  const paidOrdersCount = periodOrders.filter((o) => o?.payment_status === 'PAID').length;
  const pendingOrdersCount = periodOrders.filter((o) => o?.payment_status === 'PENDING').length;
  const codOrdersCount = periodOrders.filter((o) => {
    const payObj = o?.payments?.[0] || {};
    const payMethod = (payObj.payment_method || o?.payment_method || '').toUpperCase();
    const payMode = (payObj.payment_mode || o?.payment_mode || '').toUpperCase();
    return payMethod === 'COD' || payMode === 'COD';
  }).length;
  const codPendingCount = periodOrders.filter((o) => {
    const payObj = o?.payments?.[0] || {};
    const payMethod = (payObj.payment_method || o?.payment_method || '').toUpperCase();
    const payMode = (payObj.payment_mode || o?.payment_mode || '').toUpperCase();
    return (payMethod === 'COD' || payMode === 'COD') && o?.payment_status === 'PENDING';
  }).length;
  const successfulPaymentsCount = paidOrdersCount;
  const pendingPaymentsCount = pendingOrdersCount;
  const failedPaymentsCount = periodOrders.filter((o) => o?.payment_status === 'FAILED').length;
  const cancelledOrdersCount = periodOrders.filter((o) => o?.order_status === 'CANCELLED').length;

  const registeredPatientsCount = (patients || []).filter((p) => p?.user_id).length;
  const guestEnquiriesCount = (prescriptions || []).length;
  const pendingPrescriptionsList = (prescriptions || []).filter((p) => p?.status === 'pending_review');
  const pendingReviewsCount = pendingPrescriptionsList.length;

  const totalPromoUses = (promoCodes || []).reduce((acc, p) => acc + Number(p?.used_count || 0), 0);
  const totalWalletCoins = (walletAccounts || []).reduce((acc, w) => acc + Number(w?.coin_balance || 0), 0);
  const walletRupeeValue = Math.floor(totalWalletCoins / 10);

  const expiringPromosCount = (promoCodes || []).filter((p) => {
    if (!p?.is_active || !p?.valid_until) return false;
    const diffDays = (new Date(p.valid_until) - new Date()) / (1000 * 3600 * 24);
    return diffDays > 0 && diffDays <= 7;
  }).length;

  const totalAttentionAlerts = pendingReviewsCount + codPendingCount + failedPaymentsCount + expiringPromosCount;

  // DYNAMIC CONTEXT-AWARE KPI METRICS OBJECT
  const kpiMetrics = {
    periodRevenue,
    paidOrdersCount,
    revenueGrowthPct,
    periodOrders,
    pendingOrdersCount,
    patients,
    periodPatientsCount,
    registeredPatientsCount,
    totalAttentionAlerts,
    pendingReviewsCount,
    codPendingCount,
    failedPaymentsCount,
    codOrdersCount,
    codPendingCollection,
    prescriptions,
    underReviewPrescriptionsCount: (prescriptions || []).filter((p) => p?.status === 'under_review' || p?.status === 'processing').length,
    completedPrescriptionsCount: (prescriptions || []).filter((p) => p?.status === 'fulfilled' || p?.status === 'completed' || p?.status === 'approved' || p?.status === 'converted').length,
    promoCodes,
    activePromoCount: (promoCodes || []).filter((p) => p?.is_active).length,
    totalPromoUses,
    expiringPromosCount,
    walletAccounts,
    totalCoinsIssued: (walletTransactions || [])
      .filter((tx) => tx.transaction_type === 'credit' || tx.type === 'admin_credit' || tx.type === 'signup_bonus' || Number(tx.coins || 0) > 0)
      .reduce((acc, tx) => acc + Math.abs(Number(tx.coins || 0)), 0) || totalWalletCoins,
    totalCoinsRedeemed: (walletTransactions || [])
      .filter((tx) => tx.transaction_type === 'debit' || tx.type === 'redemption' || Number(tx.coins || 0) < 0)
      .reduce((acc, tx) => acc + Math.abs(Number(tx.coins || 0)), 0),
    walletRupeeValue,
    totalWalletCoins,
    periodPayments,
    successfulPaymentsCount: paidOrdersCount,
    pendingPaymentsCount: pendingOrdersCount,
    analyticsEvents,
    todayEventsCount: (analyticsEvents || []).filter((e) => e.created_at && isDateInFilter(e.created_at, 'TODAY')).length,
    adminActionsCount: (analyticsEvents || []).filter((e) => (e.event_type || e.action || '').toLowerCase().includes('admin') || (e.category || '').toLowerCase() === 'admin').length,
    errorEventsCount: (analyticsEvents || []).filter((e) => (e.status || '').toLowerCase() === 'error' || (e.event_type || '').toLowerCase().includes('fail') || (e.event_type || '').toLowerCase().includes('error')).length,
    geminiStatus
  };

  const buildDailyTrendData = (ordersList) => {
    if (!ordersList || ordersList.length === 0) return [];
    
    const mapByDate = {};
    ordersList.forEach((ord) => {
      if (!ord.created_at) return;
      const dateKey = new Date(ord.created_at).toISOString().slice(0, 10);
      if (!mapByDate[dateKey]) {
        mapByDate[dateKey] = { date: dateKey, revenue: 0, orders: 0, paidOrders: 0 };
      }
      mapByDate[dateKey].orders += 1;
      if (ord.payment_status === 'PAID') {
        mapByDate[dateKey].revenue += Number(ord.total_amount || 0);
        mapByDate[dateKey].paidOrders += 1;
      }
    });

    const sortedDates = Object.keys(mapByDate).sort();
    return sortedDates.map((d) => mapByDate[d]);
  };

  // SESSION CHECK SPINNER
  if (isCheckingSession) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4 bg-slate-900 text-purple-300">
        <div className="flex flex-col items-center gap-3">
          <RefreshCw className="w-8 h-8 animate-spin text-purple-500" />
          <span className="text-xs font-bold tracking-wide">Verifying Admin Session & RBAC...</span>
        </div>
      </div>
    );
  }

  // DEDICATED ADMIN LOGIN UI (UNAUTHENTICATED)
  if (!isAuthenticated) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4 bg-slate-900">
        <div className="w-full max-w-md bg-white rounded-3xl p-8 shadow-2xl space-y-6 text-left border border-purple-200 animate-in fade-in duration-200">
          <div className="text-center space-y-3">
            <div className="w-16 h-16 rounded-2xl bg-purple-100 border border-purple-200 flex items-center justify-center mx-auto p-2 overflow-hidden shadow-xs">
              <img src="/logo.png" alt="Health Express Logo" className="w-full h-full object-contain" />
            </div>
            <div>
              <h2 className="text-2xl font-black text-slate-900 tracking-tight">Team Admin Portal</h2>
              <p className="text-xs text-slate-500 font-medium mt-1">
                Secure access for Health Express operations team
              </p>
            </div>
          </div>

          {authError && (
            <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-2xl text-xs text-rose-900 font-bold flex items-start gap-2.5 animate-in fade-in">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <div className="flex-1">{authError}</div>
            </div>
          )}

          <form onSubmit={handleAdminLogin} className="space-y-4">
            <div>
              <label className="block text-xs font-extrabold text-slate-700 mb-1">Email Address *</label>
              <input
                type="email"
                required
                autoComplete="username"
                value={adminEmail}
                onChange={(e) => setAdminEmail(e.target.value)}
                onInput={(e) => setAdminEmail(e.target.value)}
                placeholder="Enter admin email address"
                className="w-full px-4 py-3 rounded-xl border border-purple-200 text-xs font-semibold text-slate-900 bg-white placeholder:text-slate-400 placeholder:font-normal focus:outline-none focus:ring-2 focus:ring-purple-600 focus:bg-white shadow-xs"
              />
            </div>

            <div>
              <label className="block text-xs font-extrabold text-slate-700 mb-1">Password *</label>
              <input
                type="password"
                required
                autoComplete="current-password"
                value={adminPassword}
                onChange={(e) => setAdminPassword(e.target.value)}
                onInput={(e) => setAdminPassword(e.target.value)}
                placeholder="Enter admin password"
                className="w-full px-4 py-3 rounded-xl border border-purple-200 text-xs font-semibold text-slate-900 bg-white placeholder:text-slate-400 placeholder:font-normal focus:outline-none focus:ring-2 focus:ring-purple-600 focus:bg-white shadow-xs"
              />
            </div>

            <button
              type="submit"
              onClick={handleAdminLogin}
              disabled={isAuthenticating}
              className="w-full py-3.5 rounded-xl bg-purple-700 hover:bg-purple-800 disabled:opacity-50 text-white font-extrabold text-xs shadow-md shadow-purple-900/20 transition-all flex items-center justify-center gap-2 cursor-pointer"
            >
              {isAuthenticating ? (
                <span className="flex items-center gap-2">
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  Verifying Admin RBAC...
                </span>
              ) : (
                <span className="flex items-center gap-2">
                  <Lock className="w-4 h-4" />
                  Sign In to Admin Portal
                </span>
              )}
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-900 text-slate-100 flex flex-col md:flex-row text-left font-sans">
      
      {/* TOAST NOTIFICATION CALLOUT */}
      {toastMessage && (
        <div className={`fixed top-5 right-5 z-[200000] p-4 rounded-2xl shadow-2xl text-xs font-bold border flex items-center gap-3 animate-in slide-in-from-top-4 duration-300 ${
          toastMessage.type === 'error' ? 'bg-rose-950 text-rose-100 border-rose-800' : 'bg-emerald-950 text-emerald-100 border-emerald-800'
        }`}>
          {toastMessage.type === 'error' ? <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" /> : <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />}
          <span>{toastMessage.text}</span>
        </div>
      )}

      {/* LEFT SIDEBAR NAVIGATION */}
      <aside className={`w-full md:w-64 bg-slate-950 border-r border-slate-800 flex flex-col shrink-0 transition-all md:sticky md:top-0 md:h-screen md:overflow-y-auto ${isSidebarOpen ? 'block' : 'hidden md:flex'}`}>
        <div className="p-5 border-b border-slate-800/80 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-purple-900/80 border border-purple-500/40 p-1.5 overflow-hidden flex items-center justify-center shrink-0">
              <img src="/logo.png" alt="Health Express" className="w-full h-full object-contain" />
            </div>
            <div>
              <h2 className="text-sm font-black text-white tracking-tight">HEALTH EXPRESS</h2>
              <span className="text-[10px] font-bold text-purple-400 uppercase tracking-widest">OPS CONTROL</span>
            </div>
          </div>
          <button onClick={() => setIsSidebarOpen(!isSidebarOpen)} className="md:hidden text-slate-400 hover:text-white">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-4 pt-3 pb-1">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={sidebarSearch}
              onChange={(e) => setSidebarSearch(e.target.value)}
              placeholder="Quick jump menu..."
              className="w-full pl-8 pr-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-[11px] text-slate-200 placeholder:text-slate-500 focus:outline-none focus:border-purple-500"
            />
          </div>
        </div>

        <nav className="p-3 space-y-3 flex-1">
          {[
            {
              key: 'operations',
              title: 'Operations',
              items: [
                { id: 'overview', label: 'Overview', icon: Activity },
                { id: 'orders', label: 'Orders', icon: ShoppingBag, perm: 'orders.support', badge: (orders || []).length },
                { id: 'prescriptions', label: 'Prescriptions', icon: FileText, perm: 'orders.support', badge: pendingReviewsCount > 0 ? pendingReviewsCount : null },
                { id: 'dispatch', label: 'Home Collections', icon: Truck, perm: 'dispatch.manage' },
                { id: 'phlebotomists', label: 'Phlebotomists', icon: UserCheck, perm: 'dispatch.manage' },
                { id: 'pin-enquiries', label: 'PIN Code Enquiries', icon: Bell, perm: 'orders.support' }
              ]
            },
            {
              key: 'catalog',
              title: 'Catalog & Labs',
              items: [
                { id: 'catalog', label: 'Service Catalog', icon: Layers3, perm: 'catalog.manage', badge: catalogTotalMatches > 0 ? catalogTotalMatches.toLocaleString('en-IN') : '2,207' },
                { id: 'categories', label: 'Category Manager', icon: FolderTree, perm: 'catalog.manage', badge: categoriesTotalMatches > 0 ? categoriesTotalMatches : (adminCategories.length || 5) },
                { id: 'service-providers', label: 'Service Providers', icon: Building2, perm: 'catalog.manage' },
                { id: 'serviceability', label: 'Pincodes & Slots', icon: MapPin, perm: 'catalog.manage' }
              ]
            },
            {
              key: 'cms',
              title: 'Website Content (CMS)',
              items: [
                { id: 'site-content', label: 'Site Content & Banners', icon: Globe, perm: 'settings.manage' },
                { id: 'doctors', label: 'Doctors / Telemedicine', icon: Stethoscope, perm: 'catalog.manage' },
                { id: 'surgeries', label: 'Surgeries Manager', icon: Activity, perm: 'catalog.manage' },
                { id: 'articles', label: 'Health Library / Blogs', icon: BookOpen, perm: 'catalog.manage' }
              ]
            },
            {
              key: 'finance',
              title: 'Finance & Growth',
              items: [
                { id: 'payments', label: 'Payments', icon: PaymentIcon, perm: 'finance.payouts' },
                { id: 'cod-reconciliation', label: 'COD Cash Ledger', icon: IndianRupee, perm: 'finance.payouts' },
                { id: 'refunds', label: 'Refunds & Cancels', icon: RefreshCw, perm: 'finance.payouts' },
                { id: 'promotions', label: 'Offers & Promotions', icon: Tag, perm: 'finance.payouts', badge: (promoCodes || []).length },
                { id: 'coins', label: 'Health Coins & Rewards', icon: Coins, perm: 'finance.payouts', badge: (walletAccounts || []).length },
                { id: 'analytics', label: 'Revenue Analytics', icon: BarChart2, perm: 'analytics.view' }
              ]
            },
            {
              key: 'system',
              title: 'Users, Partners & System',
              items: [
                { id: 'customers', label: 'Customers', icon: Users, perm: 'orders.support', badge: (patients || []).length },
                { id: 'onboarding-review', label: 'Onboarding Review', icon: UserCheck, perm: 'onboarding.review' },
                { id: 'provider-applications', label: 'Provider Applications', icon: Building2, perm: 'onboarding.review' },
                { id: 'employees-rbac', label: 'Employees & Roles', icon: ShieldCheck, perm: 'rbac.manage' },
                { id: 'notifications', label: 'Notifications', icon: Bell, perm: 'notifications.manage' },
                { id: 'activity', label: 'Activity Logs', icon: Layers, perm: 'analytics.view' },
                { id: 'ai-usage', label: 'AI Usage & Cost', icon: Sparkles, perm: 'analytics.view' },
                { id: 'settings', label: 'System Settings', icon: Settings, perm: 'settings.manage' }
              ]
            }
          ].map((group) => {
            const q = sidebarSearch.trim().toLowerCase();
            const visibleItems = group.items
              .filter((item) => !item.perm || rbacCanAccess(item.perm))
              .filter((item) => !q || item.label.toLowerCase().includes(q));

            if (visibleItems.length === 0) return null;
            const hasActive = visibleItems.some((item) => item.id === activeNav);
            const isOpen = Boolean(q) || hasActive || openNavGroups[group.key];

            return (
              <div key={group.key} className="space-y-1">
                <button
                  type="button"
                  onClick={() => setOpenNavGroups((prev) => ({ ...prev, [group.key]: !isOpen }))}
                  className="w-full px-2 py-1.5 flex items-center justify-between text-[10px] font-black uppercase tracking-wider text-slate-400 hover:text-purple-300 cursor-pointer"
                >
                  <span>{group.title}</span>
                  <ChevronRight className={`w-3.5 h-3.5 transition-transform ${isOpen ? 'rotate-90 text-purple-400' : ''}`} />
                </button>

                {isOpen && (
                  <div className="space-y-1">
                    {visibleItems.map((item) => {
                      const IconComponent = item.icon;
                      const isActive = activeNav === item.id;
                      return (
                        <button
                          key={item.id}
                          onClick={() => { setActiveNav(item.id); setCurrentPage(1); }}
                          className={`w-full px-3 py-2.5 rounded-xl text-xs font-bold transition-all flex items-center justify-between cursor-pointer ${
                            isActive
                              ? 'bg-purple-900/60 text-white border border-purple-700/60 shadow-md font-black'
                              : 'text-slate-400 hover:text-white hover:bg-slate-900'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <IconComponent className={`w-4 h-4 shrink-0 ${isActive ? 'text-purple-400' : 'text-slate-400'}`} />
                            <span className="truncate">{item.label}</span>
                          </div>
                          {item.badge !== undefined && item.badge !== null && (
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-black shrink-0 ${
                              item.id === 'prescriptions' && pendingReviewsCount > 0
                                ? 'bg-amber-500 text-slate-950 font-black animate-pulse'
                                : 'bg-slate-800 text-purple-300 border border-slate-700'
                            }`}>
                              {item.badge}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-800/80 space-y-3">
          <div className="p-3 bg-slate-900 rounded-xl border border-slate-800 text-[11px] space-y-1 text-slate-400">
            <div className="font-bold text-slate-200">Admin Account</div>
            <div className="truncate text-purple-300 font-semibold">{adminEmail || 'admin@healthexpress.in'}</div>
          </div>
          <button
            onClick={handleLogout}
            className="w-full py-2.5 rounded-xl bg-rose-950/80 hover:bg-rose-900 text-rose-200 border border-rose-800/60 text-xs font-bold flex items-center justify-center gap-2 cursor-pointer transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Logout</span>
          </button>
        </div>
      </aside>

      {/* MAIN CONTENT AREA */}
      <main ref={mainContentRef} className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8 space-y-6">
        
        {/* TOP APP BAR & GLOBAL CONTROLS */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-slate-800/80 p-5 rounded-3xl border border-slate-700/80 shadow-xl">
          <div className="flex items-center gap-3">
            <button onClick={() => setIsSidebarOpen(!isSidebarOpen)} className="md:hidden p-2 text-slate-300 hover:text-white bg-slate-900 rounded-xl">
              <Menu className="w-5 h-5" />
            </button>
            <div>
              <h1 className="text-xl font-black text-white tracking-tight uppercase">
                {activeNav === 'overview' && 'Operational Overview'}
                {activeNav === 'catalog' && 'Service Catalog Manager'}
                {activeNav === 'categories' && 'Category Manager'}
                {activeNav === 'orders' && 'Orders & Transactions'}
                {activeNav === 'refunds' && 'Refunds & Cancellations'}
                {activeNav === 'cod-reconciliation' && 'COD Cash Ledger'}
                {activeNav === 'serviceability' && 'Pincodes & Slot Capacity'}
                {activeNav === 'pin-enquiries' && 'PIN Code Enquiries'}
                {activeNav === 'service-providers' && 'Service Providers & Branches'}
                {activeNav === 'onboarding-review' && 'Onboarding Review Queue'}
                {activeNav === 'provider-applications' && 'Provider Partnership Applications'}
                {activeNav === 'coins' && 'Health Coins & Rewards'}
                {activeNav === 'employees-rbac' && 'Employees & Access Roles'}
                {activeNav === 'dispatch' && 'Home Collections & Visit Assignment'}
                {activeNav === 'phlebotomists' && 'Phlebotomist Directory & Fleet'}
                {activeNav === 'customers' && 'Customer Directory (360°)'}
                {activeNav === 'prescriptions' && 'Guest Prescriptions'}
                {activeNav === 'promotions' && 'Offers & Promotions Management'}
                {activeNav === 'payments' && 'Payment Gateway Transactions'}
                {activeNav === 'analytics' && 'Revenue & Order Analytics'}
                {activeNav === 'activity' && 'Event Logs'}
                {activeNav === 'notifications' && 'Notifications & Broadcasts'}
                {activeNav === 'ai-usage' && 'AI Usage & Cost Monitoring'}
                {activeNav === 'doctors' && 'Telemedicine Doctors Manager'}
                {activeNav === 'surgeries' && 'Surgeries & Procedures Manager'}
                {activeNav === 'articles' && 'Health Library & Blogs Manager'}
                {activeNav === 'site-content' && 'Site Content, Banners & Legal CMS'}
                {activeNav === 'settings' && 'System Configuration'}
              </h1>
              <p className="text-xs text-purple-300/80 font-medium">Health Express Operations &amp; Content Control</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-1.5 bg-slate-900 px-3 py-2 rounded-xl border border-slate-700 text-xs font-bold text-slate-300">
              <Calendar className="w-3.5 h-3.5 text-purple-400" />
              <select
                value={dateRangeFilter}
                onChange={(e) => { setDateRangeFilter(e.target.value); setCurrentPage(1); }}
                className="bg-transparent focus:outline-none cursor-pointer text-white font-bold"
              >
                <option value="ALL" className="bg-slate-900 text-white">All Time</option>
                <option value="TODAY" className="bg-slate-900 text-white">Today</option>
                <option value="YESTERDAY" className="bg-slate-900 text-white">Yesterday</option>
                <option value="LAST_7" className="bg-slate-900 text-white">Last 7 Days</option>
                <option value="LAST_30" className="bg-slate-900 text-white">Last 30 Days</option>
                <option value="THIS_MONTH" className="bg-slate-900 text-white">This Month</option>
              </select>
            </div>

            <div className="relative w-full sm:w-64">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-3" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => { setSearchQuery(e.target.value); setCurrentPage(1); }}
                placeholder="Search name, phone, order code..."
                className="w-full pl-9 pr-8 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:ring-1 focus:ring-purple-500"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => { setSearchQuery(''); setCurrentPage(1); }}
                  title="Clear search"
                  className="absolute right-2.5 top-2.5 text-slate-400 hover:text-white cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <button
              onClick={loadAdminData}
              disabled={isLoading}
              className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-purple-200 border border-slate-700 text-xs font-bold flex items-center gap-2 cursor-pointer transition-colors"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
          </div>
        </div>

        {/* DATABASE ERROR BANNER */}
        {dataError && (
          <div className="p-4 bg-rose-950/80 border border-rose-800/80 rounded-2xl text-xs text-rose-200 font-bold flex items-center justify-between gap-4 animate-in fade-in">
            <div className="flex items-center gap-3">
              <AlertCircle className="w-5 h-5 text-rose-400 shrink-0" />
              <span>{dataError}</span>
            </div>
            <button
              onClick={loadAdminData}
              className="px-3 py-1.5 rounded-lg bg-rose-900 hover:bg-rose-800 text-white font-black text-xs cursor-pointer shrink-0 transition-colors"
            >
              Retry Connection
            </button>
          </div>
        )}

        {/* GLOBAL SEARCH RESULTS ON OVERVIEW */}
        {activeNav === 'overview' && searchQuery.trim() !== '' && (
          <div className="bg-slate-800/95 border border-purple-500/40 rounded-3xl p-5 space-y-4 shadow-xl">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-700/80 pb-3">
              <div className="flex items-center gap-2 text-xs">
                <Search className="w-4 h-4 text-purple-400" />
                <span className="font-black text-white">
                  Search Results for &ldquo;{searchQuery.trim()}&rdquo;
                </span>
                <span className="px-2 py-0.5 rounded-full bg-purple-500/20 text-purple-300 font-bold text-[10px]">
                  {filteredOrders.length} Orders • {filteredPrescriptions.length} Rx • {filteredPatients.length} Customers
                </span>
              </div>
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="text-[11px] font-bold text-slate-400 hover:text-white cursor-pointer"
              >
                Clear Search ✕
              </button>
            </div>

            {filteredOrders.length === 0 && filteredPrescriptions.length === 0 && filteredPatients.length === 0 ? (
              <div className="py-6 text-center text-xs text-slate-400">
                No matching orders, prescriptions, or customers found.
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 text-xs">
                {/* Matching Orders */}
                <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-3.5 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-extrabold text-purple-300 uppercase text-[10px]">Orders ({filteredOrders.length})</span>
                    {filteredOrders.length > 0 && (
                      <button type="button" onClick={() => setActiveNav('orders')} className="text-[10px] font-bold text-sky-400 hover:underline cursor-pointer">
                        View All →
                      </button>
                    )}
                  </div>
                  {filteredOrders.slice(0, 4).map((ord) => (
                    <button
                      key={ord.id}
                      type="button"
                      onClick={() => setSelectedOrder(ord)}
                      className="w-full text-left p-2.5 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-800 transition-colors cursor-pointer"
                    >
                      <div className="flex items-center justify-between font-bold">
                        <span className="text-purple-300 font-mono">{ord.order_code || ord.id?.slice(0, 8)}</span>
                        <span className="text-emerald-400">₹{Number(ord.total_amount || 0).toLocaleString('en-IN')}</span>
                      </div>
                      <div className="text-[11px] text-slate-300 truncate mt-0.5">
                        {ord.patients?.full_name || ord.customer_name || 'Guest'} • {ord.patients?.phone_e164 || ord.customer_phone || '—'}
                      </div>
                    </button>
                  ))}
                  {filteredOrders.length === 0 && <p className="text-[11px] text-slate-500">No matching orders.</p>}
                </div>

                {/* Matching Prescriptions */}
                <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-3.5 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-extrabold text-amber-300 uppercase text-[10px]">Prescriptions ({filteredPrescriptions.length})</span>
                    {filteredPrescriptions.length > 0 && (
                      <button type="button" onClick={() => setActiveNav('prescriptions')} className="text-[10px] font-bold text-sky-400 hover:underline cursor-pointer">
                        View All →
                      </button>
                    )}
                  </div>
                  {filteredPrescriptions.slice(0, 4).map((rx) => (
                    <button
                      key={rx.id}
                      type="button"
                      onClick={() => setActiveNav('prescriptions')}
                      className="w-full text-left p-2.5 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-800 transition-colors cursor-pointer"
                    >
                      <div className="flex items-center justify-between font-bold">
                        <span className="text-amber-300 font-mono">{rx.enquiry_code || rx.id?.slice(0, 8)}</span>
                        <span className="text-[10px] text-slate-400 uppercase">{rx.status || 'pending'}</span>
                      </div>
                      <div className="text-[11px] text-slate-300 truncate mt-0.5">
                        {rx.patients?.full_name || rx.full_name || 'Patient'} • {rx.patients?.phone_e164 || rx.phone_e164 || '—'}
                      </div>
                    </button>
                  ))}
                  {filteredPrescriptions.length === 0 && <p className="text-[11px] text-slate-500">No matching prescriptions.</p>}
                </div>

                {/* Matching Customers */}
                <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-3.5 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-extrabold text-sky-300 uppercase text-[10px]">Customers ({filteredPatients.length})</span>
                    {filteredPatients.length > 0 && (
                      <button type="button" onClick={() => setActiveNav('customers')} className="text-[10px] font-bold text-sky-400 hover:underline cursor-pointer">
                        View All →
                      </button>
                    )}
                  </div>
                  {filteredPatients.slice(0, 4).map((pat) => (
                    <button
                      key={pat.id}
                      type="button"
                      onClick={() => setActiveNav('customers')}
                      className="w-full text-left p-2.5 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-800 transition-colors cursor-pointer"
                    >
                      <div className="font-bold text-white truncate">{pat.full_name || 'Customer'}</div>
                      <div className="text-[11px] text-slate-400 truncate mt-0.5">
                        {pat.phone_e164 || '—'} {pat.city ? `• ${pat.city}` : ''}
                      </div>
                    </button>
                  ))}
                  {filteredPatients.length === 0 && <p className="text-[11px] text-slate-500">No matching customers.</p>}
                </div>
              </div>
            )}
          </div>
        )}

        {/* CONTEXT-AWARE KPI GRID ON OVERVIEW ONLY */}
        {activeNav === 'overview' && (
          <ContextAwareKPIGrid activeNav={activeNav} metrics={kpiMetrics} setActiveNav={setActiveNav} />
        )}

        {/* NAV SECTION 1: COMPACT OPERATIONAL COMMAND CENTER OVERVIEW */}
        {activeNav === 'overview' && (
          <div className="space-y-6">

            {/* 1. HEADER SUB-BAR */}
            <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-950/80 p-4 rounded-2xl border border-slate-800">
              <div className="flex items-center gap-3">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse shrink-0" />
                <div>
                  <h2 className="text-sm font-black text-white uppercase tracking-tight">Operational Overview</h2>
                  <p className="text-[11px] text-purple-300 font-medium">Real-time snapshot of Health Express operations</p>
                </div>
              </div>

              <div className="flex items-center gap-3 text-xs">
                <span className="text-slate-400 text-[11px] font-mono hidden sm:inline">
                  Last Updated: {lastUpdatedTime}
                </span>
                <button
                  onClick={loadAdminData}
                  disabled={isLoading}
                  className="px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-purple-200 border border-slate-700 font-bold transition-all cursor-pointer flex items-center gap-1.5"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin text-purple-400' : ''}`} />
                  <span>Refresh</span>
                </button>
              </div>
            </div>

            {/* 2. MAIN ANALYTICS CHART & OPERATIONAL SNAPSHOT */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              
              {/* REVENUE & ORDERS TREND CHART */}
              <div className="lg:col-span-2 bg-slate-800/90 border border-slate-700/80 rounded-3xl p-6 space-y-4 shadow-xl">
                <div className="flex items-center justify-between border-b border-slate-700/80 pb-3">
                  <div>
                    <h3 className="text-base font-black text-white flex items-center gap-2">
                      <BarChart2 className="w-5 h-5 text-purple-400" />
                      <span>Revenue & Orders Trend</span>
                    </h3>
                    <p className="text-[11px] text-slate-400">Daily revenue and order volume in period</p>
                  </div>
                  <button onClick={() => setActiveNav('analytics')} className="text-xs font-bold text-purple-400 hover:underline flex items-center gap-1 cursor-pointer">
                    <span>Full Analytics →</span>
                  </button>
                </div>

                <RevenueTrendSvgChart trendData={buildDailyTrendData(periodOrders)} />
              </div>

              {/* OPERATIONAL SNAPSHOT */}
              <div className="bg-slate-800/90 border border-slate-700/80 rounded-3xl p-6 space-y-5 shadow-xl">
                <div className="border-b border-slate-700/80 pb-3">
                  <h3 className="text-base font-black text-white flex items-center gap-2">
                    <Activity className="w-5 h-5 text-purple-400" />
                    <span>Operational Snapshot</span>
                  </h3>
                  <p className="text-[11px] text-slate-400">Fulfillment & Payment status distribution</p>
                </div>

                {/* ORDER STATUS BARS */}
                <div className="space-y-3 text-xs">
                  <span className="font-extrabold text-slate-300 uppercase text-[10px] tracking-wider">Order Status Distribution:</span>
                  {[
                    { label: 'Paid / Confirmed', count: paidOrdersCount, color: 'bg-emerald-500', textColor: 'text-emerald-400' },
                    { label: 'Pending Processing', count: pendingOrdersCount, color: 'bg-amber-500', textColor: 'text-amber-400' },
                    { label: 'Failed / Cancelled', count: failedPaymentsCount + cancelledOrdersCount, color: 'bg-rose-500', textColor: 'text-rose-400' },
                  ].map((st) => {
                    const pct = periodOrders.length > 0 ? ((st.count / periodOrders.length) * 100).toFixed(0) : 0;
                    return (
                      <div key={st.label} className="space-y-1">
                        <div className="flex items-center justify-between font-bold">
                          <span className="text-slate-300">{st.label}</span>
                          <span className={st.textColor}>{st.count} ({pct}%)</span>
                        </div>
                        <div className="w-full h-2 bg-slate-950 rounded-full overflow-hidden">
                          <div className={`h-full ${st.color} transition-all duration-500`} style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* PAYMENT HEALTH METRICS */}
                <div className="space-y-2 text-xs pt-2 border-t border-slate-800">
                  <span className="font-extrabold text-slate-300 uppercase text-[10px] tracking-wider">Payment Health:</span>
                  <div className="grid grid-cols-2 gap-2 text-[11px]">
                    <div className="p-2.5 bg-slate-900 rounded-xl border border-slate-800">
                      <span className="text-slate-400 font-medium">Online Success:</span>
                      <div className="font-black text-emerald-400 text-sm">₹{onlineRevenueCollected.toLocaleString('en-IN')}</div>
                    </div>
                    <div className="p-2.5 bg-slate-900 rounded-xl border border-slate-800">
                      <span className="text-slate-400 font-medium">COD Pending:</span>
                      <div className="font-black text-amber-300 text-sm">₹{codPendingCollection.toLocaleString('en-IN')}</div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* 4. NEEDS ATTENTION ALERT BOX */}
            <div id="needs-attention-box" className="bg-slate-800/90 border border-slate-700/80 rounded-3xl p-6 space-y-4 shadow-xl">
              <div className="border-b border-slate-700/80 pb-3 flex items-center justify-between">
                <h3 className="text-base font-black text-white flex items-center gap-2">
                  <AlertCircle className={`w-5 h-5 ${totalAttentionAlerts > 0 ? 'text-rose-400' : 'text-emerald-400'}`} />
                  <span>Needs Attention</span>
                </h3>
                {totalAttentionAlerts > 0 ? (
                  <span className="px-2.5 py-0.5 rounded-full bg-rose-500/20 text-rose-300 border border-rose-500/40 text-xs font-black animate-pulse">
                    {totalAttentionAlerts} Items Pending
                  </span>
                ) : (
                  <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 text-xs font-black">
                    ✓ Everything is operational
                  </span>
                )}
              </div>

              {totalAttentionAlerts === 0 ? (
                <div className="p-4 bg-slate-950/60 rounded-2xl border border-emerald-500/30 flex items-center gap-3 text-xs text-emerald-300">
                  <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
                  <span className="font-bold">✓ Everything is operational. No urgent actions require attention right now.</span>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                  {pendingReviewsCount > 0 && (
                    <div className="p-3.5 bg-rose-950/40 border border-rose-800/60 rounded-2xl flex items-center justify-between gap-2">
                      <div>
                        <div className="font-extrabold text-rose-300">{pendingReviewsCount} Prescriptions Pending</div>
                        <div className="text-[10px] text-slate-400">Awaiting pharmacist review</div>
                      </div>
                      <button
                        onClick={() => setActiveNav('prescriptions')}
                        className="px-2.5 py-1.5 rounded-xl bg-rose-700 hover:bg-rose-600 text-white font-black text-[11px] shrink-0 transition-colors cursor-pointer"
                      >
                        Review Rx →
                      </button>
                    </div>
                  )}

                  {codPendingCount > 0 && (
                    <div className="p-3.5 bg-amber-950/40 border border-amber-800/60 rounded-2xl flex items-center justify-between gap-2">
                      <div>
                        <div className="font-extrabold text-amber-300">{codPendingCount} COD Collections Pending</div>
                        <div className="text-[10px] text-slate-400">₹{codPendingCollection.toLocaleString('en-IN')} uncollected</div>
                      </div>
                      <button
                        onClick={() => { setOrderFilter('COD'); setActiveNav('orders'); }}
                        className="px-2.5 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-slate-950 font-black text-[11px] shrink-0 transition-colors cursor-pointer"
                      >
                        Collect →
                      </button>
                    </div>
                  )}

                  {failedPaymentsCount > 0 && (
                    <div className="p-3.5 bg-rose-950/40 border border-rose-800/60 rounded-2xl flex items-center justify-between gap-2">
                      <div>
                        <div className="font-extrabold text-rose-300">{failedPaymentsCount} Payment Failures</div>
                        <div className="text-[10px] text-slate-400">Transaction errors recorded</div>
                      </div>
                      <button
                        onClick={() => setActiveNav('payments')}
                        className="px-2.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-rose-200 border border-rose-700 font-bold text-[11px] shrink-0 cursor-pointer"
                      >
                        Inspect →
                      </button>
                    </div>
                  )}

                  {expiringPromosCount > 0 && (
                    <div className="p-3.5 bg-amber-950/40 border border-amber-800/60 rounded-2xl flex items-center justify-between gap-2">
                      <div>
                        <div className="font-extrabold text-amber-300">{expiringPromosCount} Expiring Promos</div>
                        <div className="text-[10px] text-slate-400">Expires within 7 days</div>
                      </div>
                      <button
                        onClick={() => setActiveNav('promotions')}
                        className="px-2.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-amber-200 border border-amber-700 font-bold text-[11px] shrink-0 cursor-pointer"
                      >
                        Manage →
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* 4B. FIELD DISPATCH & PHLEBOTOMIST FLEET SNAPSHOT */}
            <div className="bg-slate-800/90 border border-slate-700/80 rounded-3xl p-6 space-y-4 shadow-xl">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-700/80 pb-3">
                <div className="flex items-center gap-2">
                  <Truck className="w-5 h-5 text-purple-400" />
                  <div>
                    <h3 className="text-base font-black text-white">Home Collections &amp; Phlebotomist Fleet</h3>
                    <p className="text-[11px] text-slate-400">Live collection queue and phlebotomist availability</p>
                  </div>
                </div>
                <div className="flex items-center gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => setActiveNav('dispatch')}
                    className="px-3 py-1.5 rounded-xl bg-purple-600/20 hover:bg-purple-600/30 text-purple-300 border border-purple-500/30 font-bold cursor-pointer"
                  >
                    Open Home Collections →
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveNav('phlebotomists')}
                    className="px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-700 text-slate-200 border border-slate-700 font-bold cursor-pointer"
                  >
                    Manage Fleet →
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                <div className="p-3.5 rounded-2xl bg-slate-900 border border-slate-800">
                  <div className="text-[11px] font-bold text-slate-400">Unassigned Jobs</div>
                  <div className="text-2xl font-black text-amber-400 mt-1">{dispatchSummary.pending}</div>
                </div>
                <div className="p-3.5 rounded-2xl bg-slate-900 border border-slate-800">
                  <div className="text-[11px] font-bold text-slate-400">Active in Field</div>
                  <div className="text-2xl font-black text-sky-400 mt-1">{dispatchSummary.active}</div>
                </div>
                <div className="p-3.5 rounded-2xl bg-slate-900 border border-slate-800">
                  <div className="text-[11px] font-bold text-slate-400">Completed Collections</div>
                  <div className="text-2xl font-black text-emerald-400 mt-1">{dispatchSummary.completed}</div>
                </div>
                <div className="p-3.5 rounded-2xl bg-slate-900 border border-slate-800">
                  <div className="text-[11px] font-bold text-slate-400">Online Phlebotomists</div>
                  <div className="text-2xl font-black text-purple-300 mt-1">
                    {dispatchSummary.onlinePhlebs} <span className="text-xs text-slate-500 font-bold">/ {dispatchSummary.totalPhlebs}</span>
                  </div>
                </div>
              </div>
            </div>

            {/* 5. RECENT ORDERS STREAM & QUICK ACTIONS */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              
              {/* RECENT ORDERS (LATEST 5) */}
              <div className="lg:col-span-2 bg-slate-800/90 border border-slate-700/80 rounded-3xl p-6 space-y-4 shadow-xl">
                <div className="flex items-center justify-between border-b border-slate-700/80 pb-3">
                  <div className="flex items-center gap-2">
                    <ShoppingBag className="w-5 h-5 text-purple-400" />
                    <h3 className="text-base font-black text-white">Recent Orders (Latest 5)</h3>
                  </div>
                  <button onClick={() => setActiveNav('orders')} className="text-xs font-bold text-purple-400 hover:underline flex items-center gap-1 cursor-pointer">
                    <span>View All Orders →</span>
                  </button>
                </div>

                {periodOrders.length === 0 ? (
                  <p className="text-xs text-slate-400 py-6 text-center">No orders recorded for selected period.</p>
                ) : (
                  <div className="space-y-2.5">
                    {periodOrders.slice(0, 5).map((ord) => (
                      <div key={ord.id} className="p-3 bg-slate-900 rounded-xl border border-slate-800 flex items-center justify-between text-xs hover:border-slate-700 transition-colors">
                        <div className="space-y-0.5">
                          <div className="flex items-center gap-2">
                            <span className="font-extrabold text-purple-300">{ord.order_code}</span>
                            <span className="font-bold text-white">{ord.customer_name}</span>
                          </div>
                          <div className="text-[10px] text-slate-400 font-medium">
                            {new Date(ord.created_at).toLocaleString('en-IN', { dateStyle: 'short', timeStyle: 'short' })}
                          </div>
                        </div>
                        <div className="text-right space-y-1">
                          <div className="font-black text-white">₹{ord.total_amount}</div>
                          <span className={`px-2 py-0.5 rounded-full text-[9px] font-black uppercase ${
                            ord.payment_status === 'PAID' ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40' : 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                          }`}>
                            {ord.payment_status}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* 6. QUICK ACTIONS */}
              <div className="bg-slate-800/90 border border-slate-700/80 rounded-3xl p-6 space-y-4 shadow-xl">
                <div className="border-b border-slate-700/80 pb-3">
                  <h3 className="text-base font-black text-white flex items-center gap-2">
                    <ShieldCheck className="w-5 h-5 text-purple-400" />
                    <span>Quick Actions</span>
                  </h3>
                  <p className="text-[11px] text-slate-400">Shortcuts to operations & modals</p>
                </div>

                <div className="space-y-2.5 text-xs">
                  <button
                    onClick={() => {
                      setEditingPromo(null);
                      setPromoFormData({
                        code: '',
                        discount_type: 'flat',
                        discount_value: '',
                        min_order_amount: '299',
                        max_discount: '',
                        applicable_scope: 'all',
                        applicable_categories: [],
                        applicable_items: [],
                        valid_from: new Date().toISOString().slice(0, 10),
                        valid_until: '',
                        usage_limit: '',
                        is_active: true
                      });
                      setCustomCategoryInput('');
                      setCustomItemInput('');
                      setIsPromoModalOpen(true);
                    }}
                    className="w-full p-3 bg-purple-900/40 hover:bg-purple-900/70 border border-purple-700/60 rounded-xl text-left text-xs text-purple-200 font-bold transition-all cursor-pointer flex items-center justify-between"
                  >
                    <span className="flex items-center gap-2">
                      <Tag className="w-4 h-4 text-purple-400" />
                      <span>+ Create Promo Code</span>
                    </span>
                    <Plus className="w-4 h-4" />
                  </button>

                  <button
                    onClick={() => setActiveNav('coins')}
                    className="w-full p-3 bg-slate-900 hover:bg-slate-800 border border-slate-700 rounded-xl text-left text-xs text-slate-200 font-bold transition-all cursor-pointer flex items-center gap-2"
                  >
                    <Coins className="w-4 h-4 text-amber-400" />
                    <span>+ Adjust Health Coins</span>
                  </button>

                  <button
                    onClick={() => setActiveNav('prescriptions')}
                    className="w-full p-3 bg-slate-900 hover:bg-slate-800 border border-slate-700 rounded-xl text-left text-xs text-slate-200 font-bold transition-all cursor-pointer flex items-center gap-2"
                  >
                    <FileText className="w-4 h-4 text-indigo-400" />
                    <span>Review Prescriptions</span>
                  </button>

                  <button
                    onClick={() => setActiveNav('payments')}
                    className="w-full p-3 bg-slate-900 hover:bg-slate-800 border border-slate-700 rounded-xl text-left text-xs text-slate-200 font-bold transition-all cursor-pointer flex items-center gap-2"
                  >
                    <PaymentIcon className="w-4 h-4 text-teal-400" />
                    <span>View Payments</span>
                  </button>
                </div>
              </div>

            </div>

          </div>
        )}

        {/* NAV SECTION: SERVICE CATALOG MANAGER */}
        {activeNav === 'catalog' && (
          <div className="space-y-6">
            
            {/* CATALOG HEADER & ACTION BAR */}
            <div className="bg-slate-800/90 border border-slate-700/80 rounded-3xl p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 shadow-xl">
              <div>
                <h3 className="text-lg font-black text-white flex items-center gap-2">
                  <Layers3 className="w-5 h-5 text-purple-400" />
                  <span>Production Service Catalog Manager</span>
                </h3>
                <p className="text-xs text-slate-400 mt-1">
                  Live catalog inventory ({catalogTotalMatches.toLocaleString('en-IN')} total records)
                </p>
              </div>

              <div className="flex items-center gap-3 shrink-0">
                <button
                  onClick={loadCatalogServices}
                  disabled={catalogLoading}
                  className="px-4 py-2.5 rounded-2xl bg-slate-900 hover:bg-slate-800 text-purple-200 border border-slate-700 font-bold text-xs flex items-center gap-2 cursor-pointer transition-all"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${catalogLoading ? 'animate-spin text-purple-400' : ''}`} />
                  <span>Refresh</span>
                </button>

                <button
                  onClick={() => setShowServiceBulkImport(true)}
                  className="px-4 py-2.5 rounded-2xl bg-slate-900 hover:bg-slate-800 text-purple-200 border border-slate-700 font-bold text-xs flex items-center gap-2 cursor-pointer transition-all"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Bulk CSV</span>
                </button>

                <button
                  onClick={handleOpenAddServiceModal}
                  className="px-5 py-2.5 rounded-2xl bg-purple-600 hover:bg-purple-700 text-white font-extrabold text-xs shadow-md transition-all flex items-center gap-2 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Add New Service</span>
                </button>
              </div>
            </div>

            {/* FILTERS & SEARCH TOOLBAR */}
            <div className="bg-slate-800/90 border border-slate-700/80 rounded-3xl p-4 space-y-3 shadow-xl">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs font-bold">
                
                {/* Search */}
                <div className="relative lg:col-span-2">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-3" />
                  <input
                    type="text"
                    value={catalogSearch}
                    onChange={(e) => { setCatalogSearch(e.target.value); setCatalogPage(1); }}
                    placeholder="Search service name, code, slug, provider..."
                    className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:ring-1 focus:ring-purple-500 font-medium"
                  />
                </div>

                {/* Category Filter */}
                <div>
                  <select
                    value={catalogCategory}
                    onChange={(e) => { setCatalogCategory(e.target.value); setCatalogPage(1); }}
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-xs text-slate-200 font-bold focus:outline-none focus:ring-1 focus:ring-purple-500 cursor-pointer"
                  >
                    <option value="all">All Categories</option>
                    {CATEGORIES.map((cat) => (
                      <option key={cat.id || cat.slug || cat.name} value={cat.id || cat.slug || cat.name}>
                        {cat.name}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Provider Filter */}
                <div>
                  <select
                    value={catalogProvider}
                    onChange={(e) => { setCatalogProvider(e.target.value); setCatalogPage(1); }}
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-xs text-slate-200 font-bold focus:outline-none focus:ring-1 focus:ring-purple-500 cursor-pointer"
                  >
                    <option value="all">All Providers</option>
                    {catalogProviders.map((prov) => (
                      <option key={prov} value={prov}>
                        {prov}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Service Type Filter */}
                <div>
                  <select
                    value={catalogType}
                    onChange={(e) => { setCatalogType(e.target.value); setCatalogPage(1); }}
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-xs text-slate-200 font-bold focus:outline-none focus:ring-1 focus:ring-purple-500 cursor-pointer"
                  >
                    <option value="all">All Service Types</option>
                    <option value="lab">Lab Tests</option>
                    <option value="package">Health Packages</option>
                    <option value="scan">Scans & Radiology</option>
                    <option value="doctor">Consultation</option>
                  </select>
                </div>

              </div>

              {/* ACTIVE / INACTIVE STATUS TABS */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-700/60 text-xs">
                <div className="flex items-center gap-2">
                  <span className="text-slate-400 text-[11px] font-bold mr-1">Status:</span>
                  {[
                    { id: 'all', label: 'All Services' },
                    { id: 'active', label: 'Active Only' },
                    { id: 'inactive', label: 'Inactive Only' }
                  ].map((tab) => (
                    <button
                      key={tab.id}
                      onClick={() => { setCatalogStatus(tab.id); setCatalogPage(1); }}
                      className={`px-3 py-1 rounded-lg font-extrabold text-[11px] cursor-pointer transition-all ${
                        catalogStatus === tab.id
                          ? 'bg-purple-600 border border-purple-500 text-white shadow-xs'
                          : 'bg-slate-900 border border-slate-800 text-slate-400 hover:text-white'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                <div className="text-[11px] text-slate-400 font-medium">
                  Showing page <strong className="text-purple-300">{catalogPage}</strong> of <strong className="text-purple-300">{catalogTotalPages}</strong> ({catalogTotalMatches.toLocaleString('en-IN')} total matches)
                </div>
              </div>
            </div>

            {/* ERROR ALERT */}
            {catalogError && (
              <div className="p-4 bg-rose-950/80 border border-rose-800/80 rounded-2xl text-xs text-rose-200 font-bold flex items-center gap-3">
                <AlertCircle className="w-5 h-5 text-rose-400 shrink-0" />
                <span>{catalogError}</span>
              </div>
            )}

            {/* SERVICES DATA TABLE */}
            <div className="bg-slate-800/90 border border-slate-700/80 rounded-3xl overflow-hidden shadow-xl">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-900/90 text-purple-300 font-extrabold border-b border-slate-700 text-[11px] uppercase tracking-wider">
                    <tr>
                      <th className="p-4">Service Name & Code</th>
                      <th className="p-4">Category</th>
                      <th className="p-4">Provider</th>
                      <th className="p-4">Selling Price / MRP</th>
                      <th className="p-4">Type & Collection</th>
                      <th className="p-4">Status</th>
                      <th className="p-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-700/60 text-slate-200">
                    {catalogLoading ? (
                      <tr>
                        <td colSpan={7} className="p-12 text-center text-purple-300 font-bold">
                          <div className="flex flex-col items-center gap-2">
                            <RefreshCw className="w-6 h-6 animate-spin text-purple-400" />
                            <span>Loading production services from Supabase...</span>
                          </div>
                        </td>
                      </tr>
                    ) : catalogServices.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="p-12 text-center text-slate-400 font-medium">
                          No services found matching filter criteria.
                        </td>
                      </tr>
                    ) : (
                      catalogServices.map((svc) => (
                        <tr key={svc.id} className="hover:bg-slate-700/30 transition-colors">
                          <td className="p-4">
                            <div className="font-extrabold text-white text-sm">{svc.service_name}</div>
                            <div className="flex flex-wrap items-center gap-2 mt-0.5">
                              {svc.universal_service_code && (
                                <span className="font-mono text-[10px] text-amber-300 font-bold bg-amber-950/70 px-1.5 py-0.5 rounded border border-amber-700/60" title="Admin Only: Universal Service Code">
                                  {svc.universal_service_code}
                                </span>
                              )}
                              {svc.service_code && (
                                <span className="font-mono text-[10px] text-purple-300 font-bold bg-purple-950/80 px-1.5 py-0.5 rounded border border-purple-800/60">
                                  {svc.service_code}
                                </span>
                              )}
                              <span className="font-mono text-[10px] text-slate-400 truncate max-w-[180px]">
                                {svc.slug}
                              </span>
                            </div>
                          </td>

                          <td className="p-4">
                            <div className="font-bold text-slate-200">{svc.category_name}</div>
                            {svc.subcategory && (
                              <div className="text-[10px] text-slate-400">{svc.subcategory}</div>
                            )}
                            {svc.internal_lab_label && (
                              <div className="text-[10px] text-amber-300 font-semibold mt-0.5" title="Admin Only: Lab to Lab Label">
                                {svc.internal_lab_label}
                              </div>
                            )}
                          </td>

                          <td className="p-4">
                            <span className="px-2 py-0.5 rounded bg-slate-900 border border-slate-700 text-[10px] font-semibold text-slate-300">
                              {svc.provider || 'Care Team'}
                            </span>
                          </td>

                          <td className="p-4 whitespace-nowrap">
                            <div className="flex items-baseline gap-2">
                              <span className="font-black text-emerald-400 text-sm">₹{Number(svc.selling_price).toLocaleString('en-IN')}</span>
                              {svc.mrp && Number(svc.mrp) > Number(svc.selling_price) && (
                                <span className="text-[11px] text-slate-400 line-through">₹{Number(svc.mrp).toLocaleString('en-IN')}</span>
                              )}
                            </div>
                            {svc.b2b_price !== null && svc.b2b_price !== undefined && (
                              <div className="text-[10px] font-bold text-amber-300 mt-0.5" title="Admin Only: Lab to Lab Price">
                                Lab-to-Lab: ₹{Number(svc.b2b_price).toLocaleString('en-IN')}
                              </div>
                            )}
                            {svc.discount_percentage && (
                              <span className="text-[9px] font-black text-purple-300 uppercase bg-purple-950 px-1.5 py-0.5 rounded border border-purple-800 mt-1 inline-block">
                                {svc.discount_percentage} OFF
                              </span>
                            )}
                          </td>

                          <td className="p-4 whitespace-nowrap">
                            <div className="space-y-1">
                              <span className="px-2 py-0.5 rounded text-[10px] font-extrabold uppercase bg-purple-900/50 text-purple-200 border border-purple-700/50">
                                {svc.service_type || 'lab'}
                              </span>
                              <div className="flex items-center gap-2 text-[10px] text-slate-400 pt-0.5">
                                {svc.home_collection_available && <span className="text-emerald-400 font-bold">✓ Home Sample</span>}
                                {svc.centre_visit_required && <span className="text-amber-400 font-bold">✓ Centre Visit</span>}
                              </div>
                            </div>
                          </td>

                          <td className="p-4 whitespace-nowrap">
                            <span className={`px-2.5 py-1 rounded-full text-[10px] font-black uppercase ${
                              svc.active ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40' : 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                            }`}>
                              {svc.active ? 'ACTIVE' : 'INACTIVE'}
                            </span>
                          </td>

                          <td className="p-4 text-right whitespace-nowrap space-x-2">
                            <button
                              onClick={() => handleOpenEditServiceModal(svc)}
                              className="px-3 py-1.5 rounded-xl bg-purple-900/80 hover:bg-purple-800 text-purple-200 border border-purple-700 font-bold text-[11px] cursor-pointer transition-colors"
                            >
                              Edit
                            </button>

                            <button
                              onClick={() => setDeactivateConfirmService(svc)}
                              className={`px-3 py-1.5 rounded-xl font-bold text-[11px] cursor-pointer transition-colors ${
                                svc.active
                                  ? 'bg-rose-950/80 hover:bg-rose-900 text-rose-300 border border-rose-800'
                                  : 'bg-emerald-950/80 hover:bg-emerald-900 text-emerald-300 border border-emerald-800'
                              }`}
                            >
                              {svc.active ? 'Deactivate' : 'Activate'}
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              {/* PAGINATION FOOTER */}
              {catalogTotalPages > 1 && (
                <div className="p-4 bg-slate-900 border-t border-slate-700 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-400 font-medium">
                  <div>
                    Showing <strong>{(catalogPage - 1) * 20 + 1}</strong> to <strong>{Math.min(catalogPage * 20, catalogTotalMatches)}</strong> of <strong>{catalogTotalMatches.toLocaleString('en-IN')}</strong> services
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      disabled={catalogPage === 1 || catalogLoading}
                      onClick={() => setCatalogPage((prev) => Math.max(prev - 1, 1))}
                      className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-200 font-bold cursor-pointer transition-colors"
                    >
                      Previous
                    </button>
                    <span className="px-2 font-bold text-white">Page {catalogPage} of {catalogTotalPages}</span>
                    <button
                      disabled={catalogPage >= catalogTotalPages || catalogLoading}
                      onClick={() => setCatalogPage((prev) => Math.min(prev + 1, catalogTotalPages))}
                      className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-200 font-bold cursor-pointer transition-colors"
                    >
                      Next
                    </button>
                  </div>
                </div>
              )}
            </div>

          </div>
        )}

        {/* NAV SECTION: CATEGORY MANAGER */}
        {activeNav === 'categories' && (
          <div className="space-y-6">
            
            {/* CATEGORY HEADER & ACTION BAR */}
            <div className="bg-slate-800/90 border border-slate-700/80 rounded-3xl p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 shadow-xl">
              <div>
                <h3 className="text-lg font-black text-white flex items-center gap-2">
                  <FolderTree className="w-5 h-5 text-purple-400" />
                  <span>Production Category Manager</span>
                </h3>
                <p className="text-xs text-slate-400 mt-1">
                  Live category directory ({categoriesTotalMatches.toLocaleString('en-IN')} total categories)
                </p>
              </div>

              <div className="flex items-center gap-3 shrink-0">
                <button
                  onClick={loadAdminCategories}
                  disabled={categoriesLoading}
                  className="px-4 py-2.5 rounded-2xl bg-slate-900 hover:bg-slate-800 text-purple-200 border border-slate-700 font-bold text-xs flex items-center gap-2 cursor-pointer transition-all"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${categoriesLoading ? 'animate-spin text-purple-400' : ''}`} />
                  <span>Refresh</span>
                </button>

                <button
                  onClick={handleOpenAddCategoryModal}
                  className="px-5 py-2.5 rounded-2xl bg-purple-600 hover:bg-purple-700 text-white font-extrabold text-xs shadow-md transition-all flex items-center gap-2 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Add Category</span>
                </button>
              </div>
            </div>

            {/* FILTERS & SEARCH TOOLBAR */}
            <div className="bg-slate-800/90 border border-slate-700/80 rounded-3xl p-4 space-y-3 shadow-xl">
              <div className="flex flex-col sm:flex-row items-center justify-between gap-3 text-xs font-bold">
                
                {/* Search */}
                <div className="relative w-full sm:w-80">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-3" />
                  <input
                    type="text"
                    value={categoriesSearch}
                    onChange={(e) => { setCategoriesSearch(e.target.value); setCategoriesPage(1); }}
                    placeholder="Search category name or slug..."
                    className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:ring-1 focus:ring-purple-500 font-medium"
                  />
                </div>

                {/* ACTIVE / INACTIVE STATUS TABS */}
                <div className="flex items-center gap-2">
                  <span className="text-slate-400 text-[11px] font-bold mr-1">Status:</span>
                  {[
                    { id: 'all', label: 'All Categories' },
                    { id: 'active', label: 'Active Only' },
                    { id: 'inactive', label: 'Inactive Only' }
                  ].map((tab) => (
                    <button
                      key={tab.id}
                      onClick={() => { setCategoriesStatus(tab.id); setCategoriesPage(1); }}
                      className={`px-3 py-1 rounded-lg font-extrabold text-[11px] cursor-pointer transition-all ${
                        categoriesStatus === tab.id
                          ? 'bg-purple-600 border border-purple-500 text-white shadow-xs'
                          : 'bg-slate-900 border border-slate-800 text-slate-400 hover:text-white'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

              </div>
            </div>

            {/* ERROR ALERT */}
            {categoriesError && (
              <div className="p-4 bg-rose-950/80 border border-rose-800/80 rounded-2xl text-xs text-rose-200 font-bold flex items-center gap-3">
                <AlertCircle className="w-5 h-5 text-rose-400 shrink-0" />
                <span>{categoriesError}</span>
              </div>
            )}

            {/* CATEGORIES DATA TABLE */}
            <div className="bg-slate-800/90 border border-slate-700/80 rounded-3xl overflow-hidden shadow-xl">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-900/90 text-purple-300 font-extrabold border-b border-slate-700 text-[11px] uppercase tracking-wider">
                    <tr>
                      <th className="p-4">Category Name</th>
                      <th className="p-4">Slug</th>
                      <th className="p-4">Description</th>
                      <th className="p-4">Display Order</th>
                      <th className="p-4">Status</th>
                      <th className="p-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-700/60 text-slate-200">
                    {categoriesLoading ? (
                      <tr>
                        <td colSpan={6} className="p-12 text-center text-purple-300 font-bold">
                          <div className="flex flex-col items-center gap-2">
                            <RefreshCw className="w-6 h-6 animate-spin text-purple-400" />
                            <span>Loading categories from Supabase...</span>
                          </div>
                        </td>
                      </tr>
                    ) : adminCategories.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="p-12 text-center text-slate-400 font-medium">
                          No categories found matching search / filter criteria.
                        </td>
                      </tr>
                    ) : (
                      adminCategories.map((cat) => (
                        <tr key={cat.id} className="hover:bg-slate-700/30 transition-colors">
                          <td className="p-4">
                            <div className="font-extrabold text-white text-sm flex items-center gap-2">
                              <FolderTree className="w-4 h-4 text-purple-400" />
                              <span>{cat.name}</span>
                            </div>
                          </td>

                          <td className="p-4 font-mono text-purple-300 text-xs font-bold">
                            {cat.slug || cat.id}
                          </td>

                          <td className="p-4 max-w-xs text-slate-300">
                            <p className="truncate text-xs">{cat.description || '—'}</p>
                          </td>

                          <td className="p-4">
                            <span className="px-2.5 py-1 rounded bg-slate-900 border border-slate-700 text-xs font-bold text-slate-200">
                              #{cat.display_order || 0}
                            </span>
                          </td>

                          <td className="p-4 whitespace-nowrap">
                            <span className={`px-2.5 py-1 rounded-full text-[10px] font-black uppercase ${
                              cat.active !== false ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40' : 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                            }`}>
                              {cat.active !== false ? 'ACTIVE' : 'INACTIVE'}
                            </span>
                          </td>

                          <td className="p-4 text-right whitespace-nowrap space-x-2">
                            <button
                              onClick={() => handleOpenEditCategoryModal(cat)}
                              className="px-3 py-1.5 rounded-xl bg-purple-900/80 hover:bg-purple-800 text-purple-200 border border-purple-700 font-bold text-[11px] cursor-pointer transition-colors"
                            >
                              Edit
                            </button>

                            <button
                              onClick={() => setDeactivateConfirmCategory(cat)}
                              className={`px-3 py-1.5 rounded-xl font-bold text-[11px] cursor-pointer transition-colors ${
                                cat.active !== false
                                  ? 'bg-rose-950/80 hover:bg-rose-900 text-rose-300 border border-rose-800'
                                  : 'bg-emerald-950/80 hover:bg-emerald-900 text-emerald-300 border border-emerald-800'
                              }`}
                            >
                              {cat.active !== false ? 'Deactivate' : 'Activate'}
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              {/* PAGINATION FOOTER */}
              {categoriesTotalPages > 1 && (
                <div className="p-4 bg-slate-900 border-t border-slate-700 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-400 font-medium">
                  <div>
                    Showing <strong>{(categoriesPage - 1) * 20 + 1}</strong> to <strong>{Math.min(categoriesPage * 20, categoriesTotalMatches)}</strong> of <strong>{categoriesTotalMatches.toLocaleString('en-IN')}</strong> categories
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      disabled={categoriesPage === 1 || categoriesLoading}
                      onClick={() => setCategoriesPage((prev) => Math.max(prev - 1, 1))}
                      className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-200 font-bold cursor-pointer transition-colors"
                    >
                      Previous
                    </button>
                    <span className="px-2 font-bold text-white">Page {categoriesPage} of {categoriesTotalPages}</span>
                    <button
                      disabled={categoriesPage >= categoriesTotalPages || categoriesLoading}
                      onClick={() => setCategoriesPage((prev) => Math.min(prev + 1, categoriesTotalPages))}
                      className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-200 font-bold cursor-pointer transition-colors"
                    >
                      Next
                    </button>
                  </div>
                </div>
              )}
            </div>

          </div>
        )}

{/* NAV SECTION 2: ORDERS PAGE */}
        {activeNav === 'orders' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-slate-400 flex items-center gap-1 text-[11px] mr-1">
                  <Filter className="w-3 h-3" /> Filter:
                </span>
                {['ALL', 'COD', 'ONLINE', 'PAID', 'PENDING', 'FAILED', 'COMPLETED', 'CANCELLED'].map((chip) => (
                  <button
                    key={chip}
                    onClick={() => { setOrderFilter(chip); setCurrentPage(1); }}
                    className={`px-3 py-1.5 rounded-lg border transition-all cursor-pointer text-[11px] ${
                      orderFilter === chip
                        ? 'bg-purple-600 border-purple-500 text-white font-black'
                        : 'bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700'
                    }`}
                  >
                    {chip}
                  </button>
                ))}
              </div>
              <span className="text-slate-400 text-[11px]">Showing {paginatedOrders.length} of {filteredOrders.length} orders</span>
            </div>

            <div className="bg-slate-800/90 border border-slate-700/80 rounded-3xl overflow-hidden shadow-xl">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-900/90 text-purple-300 font-extrabold border-b border-slate-700 text-[11px] uppercase tracking-wider">
                    <tr>
                      <th className="p-4">Order Code</th>
                      <th className="p-4">Customer</th>
                      <th className="p-4">Items Purchased</th>
                      <th className="p-4">Amount</th>
                      <th className="p-4">Method</th>
                      <th className="p-4">Payment Status</th>
                      <th className="p-4">Order Status</th>
                      <th className="p-4">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-700/60 text-slate-200">
                    {paginatedOrders.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="p-8 text-center text-slate-400 font-medium">
                          {orders.length === 0 ? 'No orders yet.' : 'No transaction records found matching filter criteria.'}
                        </td>
                      </tr>
                    ) : (
                      paginatedOrders.map((ord) => {
                        const payObj = ord.payments?.[0] || {};
                        const payMethod = (payObj.payment_method || ord.payment_method || 'ONLINE').toUpperCase();
                        const payMode = (payObj.payment_mode || ord.payment_mode || 'LIVE').toUpperCase();
                        const isCod = payMethod === 'COD' || payMode === 'COD';

                        return (
                          <tr key={ord.id} className="hover:bg-slate-700/30 transition-colors">
                            <td className="p-4 font-black text-purple-300 whitespace-nowrap cursor-pointer" onClick={() => setSelectedOrder(ord)}>
                              <div className="hover:underline flex items-center gap-1">
                                <span>{ord.order_code}</span>
                                <Eye className="w-3 h-3 text-purple-400" />
                              </div>
                              <div className="text-[10px] text-slate-400 font-normal">
                                {new Date(ord.created_at).toLocaleString('en-IN', { dateStyle: 'short', timeStyle: 'short' })}
                              </div>
                            </td>

                            <td
                              className="p-4 cursor-pointer group"
                              title="Open Customer 360° Profile"
                              onClick={() => handleOpenCustomer360(ord.patient_id)}
                            >
                              <div className="font-extrabold text-white group-hover:text-purple-300 group-hover:underline flex items-center gap-1">
                                <span>{ord.customer_name}</span>
                                <ChevronRight className="w-3.5 h-3.5 text-purple-400 shrink-0 group-hover:translate-x-0.5 transition-transform" />
                              </div>
                              <div className="text-[11px] text-slate-300 font-semibold">{ord.customer_phone}</div>
                            </td>

                            <td className="p-4 max-w-xs cursor-pointer" onClick={() => setSelectedOrder(ord)}>
                              <div className="space-y-1">
                                {Array.isArray(ord.items) && ord.items.map((it, idx) => (
                                  <div key={idx} className="text-[11px] text-slate-300 truncate">
                                    • {it.name} <span className="text-purple-300 font-bold">({it.quantity}x)</span>
                                  </div>
                                ))}
                              </div>
                            </td>

                            <td className="p-4 font-black text-white text-sm whitespace-nowrap">
                              ₹{ord.total_amount}
                            </td>

                            <td className="p-4 whitespace-nowrap">
                              {isCod ? (
                                <span className="px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/30 text-[10px] font-extrabold flex items-center gap-1">
                                  <Truck className="w-3 h-3" /> COD
                                </span>
                              ) : (
                                <span className="px-2 py-0.5 rounded bg-purple-500/20 text-purple-300 border border-purple-500/30 text-[10px] font-extrabold flex items-center gap-1">
                                  <CreditCard className="w-3 h-3" /> ONLINE ({payMode})
                                </span>
                              )}
                            </td>

                            <td className="p-4 whitespace-nowrap">
                              <span className={`px-2.5 py-1 rounded-full text-[10px] font-black tracking-wide ${
                                ord.payment_status === 'PAID'
                                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                                  : ord.payment_status === 'FAILED'
                                  ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                                  : 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                              }`}>
                                {ord.payment_status}
                              </span>
                            </td>

                            <td className="p-4 whitespace-nowrap">
                              <select
                                value={ord.order_status}
                                onChange={(e) => handleOrderStatusChange(ord.id, e.target.value)}
                                className="bg-slate-900 border border-slate-700 text-xs rounded-lg px-2 py-1 text-slate-200 font-bold focus:outline-none focus:ring-1 focus:ring-purple-500 cursor-pointer"
                              >
                                <option value="PENDING">PENDING</option>
                                <option value="CONFIRMED">CONFIRMED</option>
                                <option value="COMPLETED">COMPLETED</option>
                                <option value="CANCELLED">CANCELLED</option>
                              </select>
                            </td>

                            <td className="p-4 whitespace-nowrap space-x-2">
                              {isCod && ord.payment_status === 'PENDING' && (
                                <button
                                  onClick={() => setCodConfirmOrder(ord)}
                                  className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-slate-950 font-black text-[11px] cursor-pointer transition-colors shadow-xs"
                                >
                                  Mark COD Collected
                                </button>
                              )}

                              <button
                                onClick={() => setSelectedOrder(ord)}
                                className="px-2.5 py-1.5 rounded-lg bg-slate-700 hover:bg-slate-600 text-slate-200 font-bold text-[11px] cursor-pointer transition-colors"
                              >
                                View Details
                              </button>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>

              {/* Pagination controls */}
              {totalOrderPages > 1 && (
                <div className="p-4 bg-slate-900 border-t border-slate-700 flex items-center justify-between text-xs text-slate-400">
                  <div>Page <strong>{currentPage}</strong> of <strong>{totalOrderPages}</strong></div>
                  <div className="flex gap-2">
                    <button
                      disabled={currentPage === 1}
                      onClick={() => setCurrentPage(prev => Math.max(prev - 1, 1))}
                      className="px-3 py-1 rounded bg-slate-800 disabled:opacity-50 hover:bg-slate-700 font-bold cursor-pointer"
                    >
                      Previous
                    </button>
                    <button
                      disabled={currentPage === totalOrderPages}
                      onClick={() => setCurrentPage(prev => Math.min(prev + 1, totalOrderPages))}
                      className="px-3 py-1 rounded bg-slate-800 disabled:opacity-50 hover:bg-slate-700 font-bold cursor-pointer"
                    >
                      Next
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        

{/* NAV SECTION 3: CUSTOMERS PAGE */}
        {activeNav === 'customers' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
              <span className="text-slate-400 flex items-center gap-1 text-[11px] mr-1">
                <Filter className="w-3 h-3" /> Account Type:
              </span>
              {['ALL', 'REGISTERED', 'GUEST'].map((type) => (
                <button
                  key={type}
                  onClick={() => setCustomerTypeFilter(type)}
                  className={`px-3 py-1.5 rounded-lg border transition-all cursor-pointer text-[11px] ${
                    customerTypeFilter === type
                      ? 'bg-purple-600 border-purple-500 text-white font-black'
                      : 'bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700'
                  }`}
                >
                  {type === 'ALL' ? 'All Customers' : type === 'REGISTERED' ? 'Registered Accounts' : 'Guest Profiles'}
                </button>
              ))}
            </div>

            <div className="bg-slate-800/90 border border-slate-700/80 rounded-3xl overflow-hidden shadow-xl">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-900/90 text-purple-300 font-extrabold border-b border-slate-700 text-[11px] uppercase tracking-wider">
                    <tr>
                      <th className="p-4">Customer Name</th>
                      <th className="p-4">Phone Number</th>
                      <th className="p-4">Email Address</th>
                      <th className="p-4">City</th>
                      <th className="p-4">User Type</th>
                      <th className="p-4">Created Date</th>
                      <th className="p-4">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-700/60 text-slate-200">
                    {filteredPatients.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="p-8 text-center text-slate-400 font-medium">
                          {patients.length === 0 ? 'No registered patients yet.' : 'No registered patients found matching search query.'}
                        </td>
                      </tr>
                    ) : (
                      filteredPatients.map((pat) => (
                        <tr key={pat.id} className="hover:bg-slate-700/30 transition-colors">
                          <td className="p-4 font-extrabold text-white cursor-pointer" onClick={() => handleOpenCustomer360(pat.id)}>
                            <div className="hover:text-purple-300 flex items-center gap-1">
                              <span>{pat.full_name}</span>
                              <ChevronRight className="w-3 h-3 text-slate-400" />
                            </div>
                          </td>
                          <td className="p-4 font-bold text-slate-200">{pat.phone_e164}</td>
                          <td className="p-4 text-slate-300">{pat.email || '—'}</td>
                          <td className="p-4 text-slate-300">{pat.city || 'Bengaluru'}</td>
                          <td className="p-4">
                            <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${pat.user_id ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30' : 'bg-slate-700 text-slate-300'}`}>
                              {pat.user_id ? 'REGISTERED USER' : 'GUEST PROFILE'}
                            </span>
                          </td>
                          <td className="p-4 text-slate-400 text-[11px]">
                            {new Date(pat.created_at).toLocaleDateString('en-IN', { dateStyle: 'medium' })}
                          </td>
                          <td className="p-4">
                            <button
                              onClick={() => handleOpenCustomer360(pat.id)}
                              className="px-3 py-1.5 rounded-lg bg-purple-900/60 hover:bg-purple-800 text-purple-200 border border-purple-700/60 font-bold text-[11px] cursor-pointer transition-colors"
                            >
                              Customer 360° Profile
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        

{/* NAV SECTION 4: PRESCRIPTIONS PAGE */}
        {activeNav === 'prescriptions' && (
          <div className="bg-slate-800/90 border border-slate-700/80 rounded-3xl overflow-hidden shadow-xl">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-900/90 text-purple-300 font-extrabold border-b border-slate-700 text-[11px] uppercase tracking-wider">
                  <tr>
                    <th className="p-4">Enquiry Code</th>
                    <th className="p-4">Patient Info</th>
                    <th className="p-4">Notes / Requirement</th>
                    <th className="p-4">Uploaded Files</th>
                    <th className="p-4">Review Status</th>
                    <th className="p-4">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-700/60 text-slate-200">
                  {filteredPrescriptions.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="p-8 text-center text-slate-400 font-medium">
                        {prescriptions.length === 0 ? 'No prescriptions yet.' : 'No guest prescriptions found matching search query.'}
                      </td>
                    </tr>
                  ) : (
                    filteredPrescriptions.map((enq) => {
                      const pat = enq.patients || {};
                      const files = enq.prescriptions || [];

                      return (
                        <tr key={enq.id} className="hover:bg-slate-700/30 transition-colors">
                          <td className="p-4 font-black text-amber-300 whitespace-nowrap">
                            <div>{enq.enquiry_code}</div>
                            <div className="text-[10px] text-slate-400 font-normal">
                              {new Date(enq.created_at).toLocaleString('en-IN', { dateStyle: 'short', timeStyle: 'short' })}
                            </div>
                          </td>

                          <td className="p-4">
                            <div className="font-extrabold text-white">{pat.full_name || 'Guest Patient'}</div>
                            <div className="text-[11px] text-slate-300 font-semibold">{pat.phone_e164}</div>
                            {pat.city && <div className="text-[10px] text-slate-400">{pat.city}</div>}
                          </td>

                          <td className="p-4 max-w-xs">
                            <p className="text-slate-300 italic text-[11px]">
                              {enq.notes || 'No notes provided by patient.'}
                            </p>
                          </td>

                          <td className="p-4">
                            <div className="space-y-1">
                              {files.length === 0 ? (
                                <span className="text-slate-500 italic text-[11px]">No file attached</span>
                              ) : (
                                files.map((f, idx) => (
                                  <div key={idx} className="flex items-center gap-1.5 text-xs text-purple-300 font-bold">
                                    <FileText className="w-3.5 h-3.5 text-purple-400 shrink-0" />
                                    <span className="truncate max-w-[140px]">{f.file_name}</span>
                                    <button
                                      onClick={() => handleViewPrescriptionFile(f)}
                                      className="p-1 text-purple-300 hover:text-purple-100 cursor-pointer flex items-center gap-1 bg-purple-900/40 hover:bg-purple-800/60 px-1.5 py-0.5 rounded transition-colors"
                                      title="View / Download Secure File"
                                    >
                                      <Download className="w-3.5 h-3.5" />
                                      <span className="text-[10px]">Open</span>
                                    </button>
                                  </div>
                                ))
                              )}
                            </div>
                          </td>

                          <td className="p-4 whitespace-nowrap">
                            <select
                              value={enq.status}
                              onChange={(e) => handleEnquiryStatusChange(enq.id, e.target.value)}
                              className="bg-slate-900 border border-slate-700 text-xs rounded-lg px-2 py-1 text-amber-300 font-bold focus:outline-none focus:ring-1 focus:ring-amber-500 cursor-pointer uppercase"
                            >
                              <option value="pending_review">PENDING REVIEW</option>
                              <option value="contacted">CONTACTED</option>
                              <option value="completed">COMPLETED</option>
                            </select>
                          </td>

                          <td className="p-4 whitespace-nowrap">
                            <button
                              onClick={() => {
                                const msg = `Namaste ${pat.full_name || 'Patient'}! Health Express team received your prescription upload (Ref: ${enq.enquiry_code}). We are ready to assist with your lab tests/medicines.`;
                                const targetPhone = pat.phone_e164 || pat.phone || '';
                                const opened = openWhatsAppToNumber(targetPhone, msg);
                                if (!opened) {
                                  showToast('No valid WhatsApp phone number found for this patient.', 'error');
                                }
                              }}
                              className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] flex items-center gap-1 cursor-pointer transition-colors"
                            >
                              <span>Contact Patient</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setQuoteModalEnquiry({ enquiry: enq, patient: pat })}
                              className="mt-1.5 px-3 py-1.5 rounded-lg bg-purple-600 hover:bg-purple-700 text-white font-bold text-[11px] flex items-center gap-1 cursor-pointer transition-colors"
                            >
                              <ShoppingBag className="w-3 h-3" />
                              <span>Build Cart Quote</span>
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        

{/* NAV SECTION: OFFERS & PROMOTIONS */}
        {activeNav === 'promotions' && (
          <div className="space-y-6">
            <div className="bg-slate-800/90 border border-slate-700/80 rounded-3xl p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 shadow-xl">
              <div>
                <h3 className="text-lg font-black text-white flex items-center gap-2">
                  <Tag className="w-5 h-5 text-purple-400" />
                  <span>Promo Codes & Coupon Management</span>
                </h3>
                <p className="text-xs text-slate-400 mt-1">
                  Create, edit, activate, or deactivate promotional coupons with explicit category or item eligibility scopes.
                </p>
              </div>

              <button
                onClick={() => {
                  setEditingPromo(null);
                  setPromoFormData({
                    code: '',
                    discount_type: 'flat',
                    discount_value: '',
                    min_order_amount: '299',
                    max_discount: '',
                    applicable_scope: 'all',
                    applicable_categories: [],
                    applicable_items: [],
                    valid_from: new Date().toISOString().slice(0, 10),
                    valid_until: '',
                    usage_limit: '',
                    is_active: true
                  });
                  setCustomCategoryInput('');
                  setCustomItemInput('');
                  setIsPromoModalOpen(true);
                }}
                className="px-5 py-2.5 rounded-2xl bg-purple-600 hover:bg-purple-700 text-white font-extrabold text-xs shadow-md transition-all flex items-center gap-2 cursor-pointer shrink-0"
              >
                <Plus className="w-4 h-4" />
                <span>Create Promo Code</span>
              </button>
            </div>

            <div className="bg-slate-800/90 border border-slate-700/80 rounded-3xl overflow-hidden shadow-xl">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs text-slate-300">
                  <thead className="bg-slate-900 text-slate-400 font-extrabold uppercase border-b border-slate-700">
                    <tr>
                      <th className="p-4">Code</th>
                      <th className="p-4">Discount</th>
                      <th className="p-4">Applies To</th>
                      <th className="p-4">Min Order</th>
                      <th className="p-4">Usage</th>
                      <th className="p-4">Valid Until</th>
                      <th className="p-4">Status</th>
                      <th className="p-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-700/60 font-medium">
                    {promoCodes.length === 0 ? (
                      <tr>
                        <td colSpan="8" className="p-8 text-center text-slate-400 italic">
                          No promo codes created yet. Click "Create Promo Code" to add a new offer.
                        </td>
                      </tr>
                    ) : (
                      promoCodes.map((p) => {
                        const scope = p.applicable_scope || 'all';
                        const cats = Array.isArray(p.applicable_categories) ? p.applicable_categories : (typeof p.applicable_categories === 'string' ? JSON.parse(p.applicable_categories || '[]') : []);
                        const itms = Array.isArray(p.applicable_items) ? p.applicable_items : (typeof p.applicable_items === 'string' ? JSON.parse(p.applicable_items || '[]') : []);

                        return (
                          <tr key={p.id} className="hover:bg-slate-700/40 transition-colors">
                            <td className="p-4 font-black text-purple-300 text-sm">{p.code}</td>
                            <td className="p-4 font-extrabold text-white">
                              {p.discount_type === 'flat' ? `₹${p.discount_value} OFF` : `${p.discount_value}% OFF`}
                              {p.max_discount ? ` (Max ₹${p.max_discount})` : ''}
                            </td>
                            <td className="p-4">
                              {scope === 'all' && (
                                <span className="px-2.5 py-1 rounded-full text-[10px] font-black bg-purple-950/80 text-purple-300 border border-purple-800">
                                  All Products
                                </span>
                              )}
                              {scope === 'categories' && (
                                <span className="px-2.5 py-1 rounded-full text-[10px] font-black bg-indigo-950/80 text-indigo-300 border border-indigo-800">
                                  {cats.length > 0 ? cats.slice(0, 2).join(', ') + (cats.length > 2 ? ` (+${cats.length - 2})` : '') : 'Categories'}
                                </span>
                              )}
                              {scope === 'items' && (
                                <span className="px-2.5 py-1 rounded-full text-[10px] font-black bg-cyan-950/80 text-cyan-300 border border-cyan-800">
                                  {itms.length} Selected Services
                                </span>
                              )}
                            </td>
                            <td className="p-4">₹{p.min_order_amount || 0}</td>
                            <td className="p-4">
                              <span className="font-bold text-slate-200">
                                {p.used_count || 0} / {p.usage_limit || '∞'}
                              </span>
                            </td>
                            <td className="p-4 text-slate-300">
                              {p.valid_until ? new Date(p.valid_until).toLocaleDateString('en-IN') : 'Lifetime'}
                            </td>
                            <td className="p-4">
                              <span className={`px-2.5 py-1 rounded-full text-[10px] font-black uppercase ${
                                p.is_active ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40' : 'bg-slate-700 text-slate-400 border border-slate-600'
                              }`}>
                                {p.is_active ? 'ACTIVE' : 'INACTIVE'}
                              </span>
                            </td>
                            <td className="p-4 text-right space-x-2">
                              <button
                                onClick={() => handleTogglePromoStatus(p.id, !p.is_active)}
                                className={`px-3 py-1 rounded-xl text-[11px] font-bold cursor-pointer transition-colors ${
                                  p.is_active ? 'bg-amber-950/80 text-amber-300 border border-amber-800' : 'bg-emerald-950/80 text-emerald-300 border border-emerald-800'
                                }`}
                              >
                                {p.is_active ? 'Disable' : 'Enable'}
                              </button>
                              <button
                                onClick={() => handleOpenEditPromoModal(p)}
                                className="px-3 py-1 rounded-xl bg-purple-900/80 hover:bg-purple-800 text-purple-200 border border-purple-700 text-[11px] font-bold cursor-pointer transition-colors"
                              >
                                Edit
                              </button>
                              <button
                                onClick={() => handleDeletePromo(p.id)}
                                className="px-3 py-1 rounded-xl bg-rose-950/80 hover:bg-rose-900 text-rose-300 border border-rose-800 text-[11px] font-bold cursor-pointer transition-colors"
                              >
                                Delete
                              </button>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        

{/* NAV SECTION: HEALTH COINS & REWARDS */}
        {activeNav === 'coins' && (
          <div className="space-y-6">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <div className="bg-slate-800/90 border border-slate-700 p-5 rounded-3xl space-y-1">
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">Total Coins Issued</span>
                <p className="text-2xl font-black text-amber-400">
                  🪙 {walletTransactions.filter(t => t.coins > 0).reduce((acc, t) => acc + Number(t.coins), 0).toLocaleString()}
                </p>
                <p className="text-[10px] text-slate-400">Welcome rewards & credits</p>
              </div>

              <div className="bg-slate-800/90 border border-slate-700 p-5 rounded-3xl space-y-1">
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">Total Coins Redeemed</span>
                <p className="text-2xl font-black text-rose-400">
                  🪙 {Math.abs(walletTransactions.filter(t => t.coins < 0).reduce((acc, t) => acc + Number(t.coins), 0)).toLocaleString()}
                </p>
                <p className="text-[10px] text-slate-400">Redeemed on orders</p>
              </div>

              <div className="bg-slate-800/90 border border-slate-700 p-5 rounded-3xl space-y-1">
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">Active Wallets</span>
                <p className="text-2xl font-black text-purple-300">{walletAccounts.length}</p>
                <p className="text-[10px] text-slate-400">Customer reward accounts</p>
              </div>

              <div className="bg-slate-800/90 border border-slate-700 p-5 rounded-3xl space-y-1">
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">Liability (₹ Equivalent)</span>
                <p className="text-2xl font-black text-emerald-400">
                  ₹{Math.floor(walletAccounts.reduce((acc, w) => acc + Number(w.coin_balance || 0), 0) / (walletSettingsForm.coins_per_rupee || 10)).toLocaleString()}
                </p>
                <p className="text-[10px] text-slate-400">Based on active balances</p>
              </div>
            </div>

            <div className="bg-slate-800/90 border border-slate-700/80 rounded-3xl p-6 space-y-5 shadow-xl">
              <div className="flex items-center justify-between border-b border-slate-700 pb-3">
                <div className="flex items-center gap-2">
                  <Settings className="w-5 h-5 text-amber-400" />
                  <h3 className="text-base font-black text-white">Health Coins Configuration Settings</h3>
                </div>
                <span className="text-xs font-bold text-amber-400 bg-amber-950/80 px-3 py-1 rounded-full border border-amber-800">
                  Live Global Rules
                </span>
              </div>

              <form onSubmit={handleSaveWalletSettings} className="space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 p-4 bg-slate-950/80 rounded-2xl border border-slate-800">
                  <div>
                    <label className="block text-[11px] font-extrabold uppercase text-amber-300 mb-2">Enable Signup Reward</label>
                    <button
                      type="button"
                      onClick={() => setWalletSettingsForm({ ...walletSettingsForm, signup_reward_enabled: !walletSettingsForm.signup_reward_enabled })}
                      className={`w-full py-2.5 rounded-xl border font-black text-xs transition-all ${
                        walletSettingsForm.signup_reward_enabled ? 'bg-amber-500 text-slate-950 border-amber-400' : 'bg-slate-900 text-slate-500 border-slate-800'
                      }`}
                    >
                      {walletSettingsForm.signup_reward_enabled ? 'SIGNUP REWARD ON' : 'DISABLED'}
                    </button>
                  </div>

                  <div>
                    <label className="block text-[11px] font-extrabold uppercase text-slate-300 mb-1">Signup Reward Coins</label>
                    <input
                      type="number"
                      required
                      value={walletSettingsForm.signup_reward_coins}
                      onChange={(e) => setWalletSettingsForm({ ...walletSettingsForm, signup_reward_coins: e.target.value })}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-white font-black text-xs"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-extrabold uppercase text-slate-300 mb-1">Coins per ₹1 Conversion Rate</label>
                    <input
                      type="number"
                      required
                      value={walletSettingsForm.coins_per_rupee}
                      onChange={(e) => setWalletSettingsForm({ ...walletSettingsForm, coins_per_rupee: e.target.value })}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-white font-black text-xs"
                    />
                    <span className="text-[10px] text-slate-400 font-medium pt-1 block">e.g. 10 coins = ₹1</span>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-4 gap-4 p-4 bg-slate-950/80 rounded-2xl border border-slate-800">
                  <div>
                    <label className="block text-[11px] font-extrabold uppercase text-slate-300 mb-1">Minimum Order Amount (₹)</label>
                    <input
                      type="number"
                      value={walletSettingsForm.minimum_order_amount}
                      onChange={(e) => setWalletSettingsForm({ ...walletSettingsForm, minimum_order_amount: e.target.value })}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-white font-black text-xs"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-extrabold uppercase text-slate-300 mb-1">Max Coins Per Order</label>
                    <input
                      type="number"
                      value={walletSettingsForm.maximum_coins_per_order}
                      onChange={(e) => setWalletSettingsForm({ ...walletSettingsForm, maximum_coins_per_order: e.target.value })}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-white font-black text-xs"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-extrabold uppercase text-slate-300 mb-1">Min Coins to Redeem</label>
                    <input
                      type="number"
                      value={walletSettingsForm.minimum_coins_to_redeem}
                      onChange={(e) => setWalletSettingsForm({ ...walletSettingsForm, minimum_coins_to_redeem: e.target.value })}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-white font-black text-xs"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-extrabold uppercase text-amber-300 mb-2">Allow Stacking with Promo</label>
                    <button
                      type="button"
                      onClick={() => setWalletSettingsForm({ ...walletSettingsForm, allow_stacking_with_promo: !walletSettingsForm.allow_stacking_with_promo })}
                      className={`w-full py-2.5 rounded-xl border font-black text-xs transition-all ${
                        walletSettingsForm.allow_stacking_with_promo ? 'bg-purple-600 text-white border-purple-500' : 'bg-slate-900 text-slate-500 border-slate-800'
                      }`}
                    >
                      {walletSettingsForm.allow_stacking_with_promo ? 'PROMO + COINS ALLOWED' : 'ONE DISCOUNT ONLY'}
                    </button>
                  </div>
                </div>

                <div className="flex justify-end">
                  <button
                    type="submit"
                    className="px-6 py-3 rounded-2xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-black text-xs shadow-lg shadow-amber-500/20 transition-all cursor-pointer"
                  >
                    Save Wallet Settings
                  </button>
                </div>
              </form>
            </div>

            <div className="bg-slate-800/90 border border-slate-700/80 rounded-3xl p-6 space-y-4 shadow-xl">
              <div className="flex items-center justify-between border-b border-slate-700 pb-3">
                <div className="flex items-center gap-2">
                  <Users className="w-5 h-5 text-amber-400" />
                  <h3 className="text-base font-black text-white">Customer Wallets & Balances</h3>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs text-slate-300">
                  <thead className="bg-slate-900 text-slate-400 font-extrabold uppercase border-b border-slate-700">
                    <tr>
                      <th className="p-4">Customer Name</th>
                      <th className="p-4">Phone / WhatsApp</th>
                      <th className="p-4">Current Coins</th>
                      <th className="p-4">Rupee Equivalent</th>
                      <th className="p-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-700/60 font-medium">
                    {walletAccounts.length === 0 ? (
                      <tr>
                        <td colSpan="5" className="p-8 text-center text-slate-400 italic">No customer wallets created yet.</td>
                      </tr>
                    ) : (
                      walletAccounts.map((w) => (
                        <tr key={w.id} className="hover:bg-slate-700/40 transition-colors">
                          <td className="p-4 font-bold text-white">{w.patients?.full_name || w.patients?.name || 'Customer'}</td>
                          <td className="p-4 text-slate-300">{w.patients?.phone_e164 || w.patients?.phone || 'N/A'}</td>
                          <td className="p-4 font-black text-amber-400 text-sm">🪙 {Number(w.coin_balance || 0).toLocaleString()}</td>
                          <td className="p-4 font-bold text-emerald-400">₹{Math.floor(Number(w.coin_balance || 0) / (walletSettingsForm.coins_per_rupee || 10))}</td>
                          <td className="p-4 text-right">
                            <button
                              onClick={() => {
                                setSelectedAdjustPatient(w.patients);
                                setIsAdjustModalOpen(true);
                              }}
                              className="px-3.5 py-1.5 rounded-xl bg-purple-900/80 hover:bg-purple-800 text-purple-200 border border-purple-700 text-xs font-extrabold transition-colors cursor-pointer"
                            >
                              Adjust Balance
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        

{/* NAV SECTION 5: PAYMENTS PAGE */}
        {activeNav === 'payments' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
              <span className="text-slate-400 flex items-center gap-1 text-[11px] mr-1">
                <Filter className="w-3 h-3" /> Payment Filter:
              </span>
              {['ALL', 'PAID', 'PENDING', 'FAILED', 'COD', 'ONLINE'].map((chip) => (
                <button
                  key={chip}
                  onClick={() => setPaymentFilter(chip)}
                  className={`px-3 py-1.5 rounded-lg border transition-all cursor-pointer text-[11px] ${
                    paymentFilter === chip
                      ? 'bg-purple-600 border-purple-500 text-white font-black'
                      : 'bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700'
                  }`}
                >
                  {chip}
                </button>
              ))}
            </div>

            <div className="bg-slate-800/90 border border-slate-700/80 rounded-3xl overflow-hidden shadow-xl">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-900/90 text-purple-300 font-extrabold border-b border-slate-700 text-[11px] uppercase tracking-wider">
                    <tr>
                      <th className="p-4">Payment ID</th>
                      <th className="p-4">Customer</th>
                      <th className="p-4">Amount</th>
                      <th className="p-4">Method & Mode</th>
                      <th className="p-4">Payment Status</th>
                      <th className="p-4">Razorpay Identifiers</th>
                      <th className="p-4">Date</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-700/60 text-slate-200">
                    {filteredPayments.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="p-8 text-center text-slate-400 font-medium">
                          {payments.length === 0 ? 'No payments yet.' : 'No payment records found matching filter.'}
                        </td>
                      </tr>
                    ) : (
                      filteredPayments.map((pay) => (
                        <tr key={pay.id} className="hover:bg-slate-700/30 transition-colors">
                          <td className="p-4 font-mono font-bold text-purple-300">{pay.id.substring(0, 8)}...</td>
                          <td className="p-4 font-bold text-white">{pay.patients?.full_name || pay.orders?.customer_name || 'Customer'}</td>
                          <td className="p-4 font-black text-white text-sm">₹{pay.amount}</td>
                          <td className="p-4 whitespace-nowrap">
                            <span className="px-2 py-0.5 rounded bg-slate-900 border border-slate-700 text-[10px] font-extrabold text-slate-200">
                              {pay.payment_method} ({pay.payment_mode})
                            </span>
                          </td>
                          <td className="p-4 whitespace-nowrap">
                            <span className={`px-2 py-0.5 rounded text-[10px] font-black ${
                              pay.payment_status === 'PAID' ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30' : 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                            }`}>
                              {pay.payment_status}
                            </span>
                          </td>
                          <td className="p-4 font-mono text-[11px] text-slate-300">
                            <div>Order: {pay.razorpay_order_id}</div>
                            {pay.razorpay_payment_id && <div>Pay: {pay.razorpay_payment_id}</div>}
                          </td>
                          <td className="p-4 text-slate-400 text-[11px]">
                            {new Date(pay.created_at).toLocaleString('en-IN', { dateStyle: 'short', timeStyle: 'short' })}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        

{/* NAV SECTION 6: ANALYTICS PAGE */}
        {activeNav === 'analytics' && (
          <div className="space-y-6">
            <div className="bg-slate-800/90 border border-slate-700/80 rounded-3xl p-6 text-left space-y-6 shadow-xl">
              <div>
                <h3 className="text-lg font-black text-white flex items-center gap-2">
                  <BarChart2 className="w-5 h-5 text-purple-400" />
                  <span>Revenue & Order Conversion Analytics</span>
                </h3>
                <p className="text-xs text-slate-400">Calculated database telemetry for range: <strong className="text-purple-300">{dateRangeFilter}</strong></p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="bg-slate-900/80 p-5 rounded-2xl border border-slate-700/60 space-y-4">
                  <h4 className="text-xs font-black uppercase text-purple-300 tracking-wider">Revenue Breakdown</h4>
                  <div className="space-y-3">
                    <div>
                      <div className="flex justify-between text-xs font-bold mb-1">
                        <span className="text-slate-300">Online Paid Revenue</span>
                        <span className="text-emerald-300">₹{onlineRevenueCollected.toLocaleString('en-IN')}</span>
                      </div>
                      <div className="w-full h-3 bg-slate-800 rounded-full overflow-hidden">
                        <div className="h-full bg-emerald-500" style={{ width: `${totalRevenue > 0 ? (onlineRevenueCollected / totalRevenue) * 100 : 0}%` }} />
                      </div>
                    </div>

                    <div>
                      <div className="flex justify-between text-xs font-bold mb-1">
                        <span className="text-slate-300">COD Collected Revenue</span>
                        <span className="text-purple-300">₹{codCollected.toLocaleString('en-IN')}</span>
                      </div>
                      <div className="w-full h-3 bg-slate-800 rounded-full overflow-hidden">
                        <div className="h-full bg-purple-500" style={{ width: `${totalRevenue > 0 ? (codCollected / totalRevenue) * 100 : 0}%` }} />
                      </div>
                    </div>

                    <div>
                      <div className="flex justify-between text-xs font-bold mb-1">
                        <span className="text-slate-300">COD Pending Balance</span>
                        <span className="text-amber-300">₹{codPendingCollection.toLocaleString('en-IN')}</span>
                      </div>
                      <div className="w-full h-3 bg-slate-800 rounded-full overflow-hidden">
                        <div className="h-full bg-amber-500" style={{ width: `${(codPendingCollection / (totalRevenue + codPendingCollection || 1)) * 100}%` }} />
                      </div>
                    </div>
                  </div>
                </div>

                <div className="bg-slate-900/80 p-5 rounded-2xl border border-slate-700/60 space-y-4">
                  <h4 className="text-xs font-black uppercase text-purple-300 tracking-wider">Order Status Volumes</h4>
                  <div className="grid grid-cols-2 gap-3 text-center">
                    <div className="bg-slate-800 p-3 rounded-xl border border-slate-700">
                      <div className="text-xl font-black text-emerald-400">{successfulPaymentsCount}</div>
                      <div className="text-[10px] text-slate-400 font-bold uppercase mt-1">Paid / Successful</div>
                    </div>
                    <div className="bg-slate-800 p-3 rounded-xl border border-slate-700">
                      <div className="text-xl font-black text-amber-400">{pendingPaymentsCount}</div>
                      <div className="text-[10px] text-slate-400 font-bold uppercase mt-1">Pending</div>
                    </div>
                    <div className="bg-slate-800 p-3 rounded-xl border border-slate-700">
                      <div className="text-xl font-black text-rose-400">{failedPaymentsCount}</div>
                      <div className="text-[10px] text-slate-400 font-bold uppercase mt-1">Failed Payments</div>
                    </div>
                    <div className="bg-slate-800 p-3 rounded-xl border border-slate-700">
                      <div className="text-xl font-black text-slate-300">{cancelledOrdersCount}</div>
                      <div className="text-[10px] text-slate-400 font-bold uppercase mt-1">Cancelled</div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        

{/* NAV SECTION 7: ACTIVITY LOGS */}
        {activeNav === 'activity' && (
          <div className="space-y-6">
            <AdminTrafficExplorer />
          <div className="bg-slate-800/90 border border-slate-700/80 rounded-3xl p-6 text-left space-y-4 shadow-xl">
            <div className="border-b border-slate-700/80 pb-3">
              <h3 className="text-base font-black text-white flex items-center gap-2">
                <Layers className="w-5 h-5 text-purple-400" />
                <span>System Activity Logs</span>
              </h3>
              <p className="text-xs text-slate-400">Non-PII Telemetry & User Event Logs</p>
            </div>

            {analyticsEvents.length === 0 ? (
              <p className="text-xs text-slate-400 py-8 text-center">No system events logged yet.</p>
            ) : (
              <div className="space-y-2">
                {analyticsEvents.map((evt) => (
                  <div key={evt.id} className="p-3 bg-slate-900/60 rounded-xl border border-slate-800 flex items-center justify-between text-xs">
                    <div>
                      <span className="font-extrabold text-purple-300">{evt.event_type}</span>
                      <div className="text-[10px] text-slate-400">Path: {evt.page_path || '/'} • Session: {evt.session_id}</div>
                    </div>
                    <div className="text-right text-[11px] text-slate-400">
                      {new Date(evt.created_at).toLocaleString('en-IN')}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
          </div>
        )}

{/* NAV SECTION 8: SYSTEM SETTINGS */}
        {/* NAV SECTION: DISPATCH & PHLEBOTOMIST FLEET */}
        {activeNav === 'dispatch' && (
          <AdminDispatchPanel />
        )}

        {/* NAV SECTION: PHLEBOTOMISTS DIRECTORY */}
        {activeNav === 'phlebotomists' && (
          <AdminPhlebotomistsPanel />
        )}

        {/* NAV SECTION: NOTIFICATIONS & BROADCASTS */}
        {activeNav === 'notifications' && (
          <AdminNotificationsPanel />
        )}

        {/* NAV SECTION: REFUNDS & CANCELLATIONS */}
        {activeNav === 'refunds' && (
          <AdminRefundsPanel onToast={(type, text) => showToast(text, type)} />
        )}

        {/* NAV SECTION: COD CASH RECONCILIATION */}
        {activeNav === 'cod-reconciliation' && (
          <AdminCodReconciliationPanel onToast={(type, text) => showToast(text, type)} />
        )}

        {/* NAV SECTION: PINCODE SERVICEABILITY & SLOT CAPACITY */}
        {activeNav === 'serviceability' && (
          <AdminServiceabilityPanel onToast={(type, text) => showToast(text, type)} />
        )}

        {/* NAV SECTION: PIN CODE ENQUIRIES (WAITLIST) */}
        {activeNav === 'pin-enquiries' && (
          <AdminPinEnquiriesPanel onToast={(type, text) => showToast(text, type)} />
        )}

        {/* NAV SECTION: SERVICE PROVIDERS & MULTI-VENDOR PRICING */}
        {activeNav === 'service-providers' && (
          <AdminServiceProvidersPanel onToast={(type, text) => showToast(text, type)} />
        )}

        {activeNav === 'onboarding-review' && (
          <AdminOnboardingReviewPanel onToast={(type, text) => showToast(text, type)} />
        )}

        {/* NAV SECTION: PROVIDER PARTNERSHIP APPLICATIONS */}
        {activeNav === 'provider-applications' && (
          <AdminProviderApplicationsPanel onToast={(type, text) => showToast(text, type)} />
        )}

        {activeNav === 'ai-usage' && (
          <AdminAiUsagePanel />
        )}

        {activeNav === 'employees-rbac' && (
          <AdminEmployeesPanel onToast={(type, text) => showToast(text, type)} />
        )}

        {quoteModalEnquiry && (
          <AdminPrescriptionQuoteModal
            enquiry={quoteModalEnquiry.enquiry}
            patient={quoteModalEnquiry.patient}
            onClose={() => setQuoteModalEnquiry(null)}
            onSuccess={(res) => {
              setQuoteModalEnquiry(null);
              showToast(`1-click booking quote (₹${res.total_amount}) sent to patient!`, 'success');
            }}
          />
        )}

        {activeNav === 'doctors' && (
          <AdminDoctorsPanel onToast={(type, msg) => showToast(msg, type)} />
        )}

        {activeNav === 'surgeries' && (
          <AdminSurgeriesPanel onToast={(type, msg) => showToast(msg, type)} />
        )}

        {activeNav === 'articles' && (
          <AdminArticlesPanel onToast={(type, msg) => showToast(msg, type)} />
        )}

        <BulkImportModal
          open={showServiceBulkImport}
          entityType="services"
          onClose={() => setShowServiceBulkImport(false)}
          onSuccess={loadCatalogServices}
          onToast={(type, msg) => showToast(msg, type)}
        />

        {activeNav === 'site-content' && (
          <AdminSiteContentPanel onToast={(type, msg) => showToast(msg, type)} />
        )}

        {activeNav === 'settings' && (
          <div className="bg-slate-800/90 border border-slate-700/80 rounded-3xl p-6 text-left space-y-6 shadow-xl">
            {/* HEX AI AGENT PROVIDER & KEY MANAGEMENT CARD */}
            <div className="bg-slate-900 border border-slate-700/80 rounded-2xl p-5 space-y-5">
              <div className="border-b border-slate-800 pb-3 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-purple-900/60 border border-purple-500/40 flex items-center justify-center text-purple-300 shadow-md">
                    <Key className="w-5 h-5 text-purple-400" />
                  </div>
                  <div>
                    <h3 className="text-sm font-black text-white flex items-center gap-2">
                      <span>HealthExpress AI Agent API Key Management</span>
                      <Sparkles className="w-4 h-4 text-amber-400" />
                    </h3>
                    <p className="text-[11px] text-slate-400">Select provider and enter API Key below to enable AI synthesis</p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <span className={`px-2.5 py-1 rounded-full text-[10px] font-black tracking-wider uppercase flex items-center gap-1.5 border ${
                    geminiStatus.isOnline && geminiStatus.hasApiKey
                      ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                      : 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                  }`}>
                    <span className={`w-2 h-2 rounded-full ${geminiStatus.isOnline && geminiStatus.hasApiKey ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'}`} />
                    {geminiStatus.engineType}
                  </span>
                </div>
              </div>

              {/* PROVIDER SELECTION TABS (GEMINI, CLAUDE, CHATGPT) */}
              <div className="space-y-2">
                <label className="block text-slate-300 font-extrabold text-xs uppercase tracking-wider">
                  Select Active AI Engine Provider:
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <button
                    type="button"
                    onClick={() => handleSelectProvider('gemini')}
                    className={`p-3 rounded-xl border flex items-center justify-center gap-2.5 text-xs font-black transition-all cursor-pointer ${
                      selectedAiProvider === 'gemini'
                        ? 'bg-purple-900/80 border-purple-500 text-white shadow-lg shadow-purple-900/30'
                        : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white hover:bg-slate-800'
                    }`}
                  >
                    <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                      <defs>
                        <linearGradient id="geminiLogoGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                          <stop offset="0%" stopColor="#4285F4" />
                          <stop offset="50%" stopColor="#9B72CB" />
                          <stop offset="100%" stopColor="#D96570" />
                        </linearGradient>
                      </defs>
                      <path
                        d="M12 2C12 7.523 7.523 12 2 12C7.523 12 12 16.477 12 22C12 16.477 16.477 12 22 12C16.477 12 12 7.523 12 2Z"
                        fill="url(#geminiLogoGrad)"
                      />
                    </svg>
                    <span>Google Gemini</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleSelectProvider('anthropic')}
                    className={`p-3 rounded-xl border flex items-center justify-center gap-2.5 text-xs font-black transition-all cursor-pointer ${
                      selectedAiProvider === 'anthropic'
                        ? 'bg-purple-900/80 border-purple-500 text-white shadow-lg shadow-purple-900/30'
                        : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white hover:bg-slate-800'
                    }`}
                  >
                    <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                      <path
                        d="M12 2v5.5M12 16.5V22M2 12h5.5M16.5 12H22M4.93 4.93l3.89 3.89M15.18 15.18l3.89 3.89M19.07 4.93l-3.89 3.89M8.82 15.18l-3.89 3.89M7.4 2.75l2.3 5.02M14.3 16.23l2.3 5.02M21.25 7.4l-5.02 2.3M7.77 14.3l-5.02 2.3"
                        stroke="#D97757"
                        strokeWidth="2.1"
                        strokeLinecap="round"
                      />
                    </svg>
                    <span>Anthropic Claude</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleSelectProvider('openai')}
                    className={`p-3 rounded-xl border flex items-center justify-center gap-2.5 text-xs font-black transition-all cursor-pointer ${
                      selectedAiProvider === 'openai'
                        ? 'bg-purple-900/80 border-purple-500 text-white shadow-lg shadow-purple-900/30'
                        : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white hover:bg-slate-800'
                    }`}
                  >
                    <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="#10A37F" aria-hidden="true">
                      <path d="M22.282 9.821a5.985 5.985 0 0 0-.516-4.91 6.046 6.046 0 0 0-6.51-2.9A6.065 6.065 0 0 0 4.981 4.18a5.985 5.985 0 0 0-3.998 2.9 6.046 6.046 0 0 0 .743 7.097 5.98 5.98 0 0 0 .51 4.911 6.051 6.051 0 0 0 6.515 2.9A5.985 5.985 0 0 0 13.26 24a6.056 6.056 0 0 0 5.772-4.206 5.99 5.99 0 0 0 3.997-2.9 6.056 6.056 0 0 0-.747-7.073zM13.26 22.43a4.476 4.476 0 0 1-2.876-1.04l.141-.081 4.779-2.758a.795.795 0 0 0 .392-.681v-6.737l2.02 1.168a.071.071 0 0 1 .038.052v5.583a4.504 4.504 0 0 1-4.494 4.494zM3.6 18.304a4.47 4.47 0 0 1-.535-3.014l.142.085 4.783 2.759a.771.771 0 0 0 .78 0l5.843-3.369v2.332a.08.08 0 0 1-.033.062L9.74 19.95a4.5 4.5 0 0 1-6.14-1.646zM2.34 7.896a4.485 4.485 0 0 1 2.366-1.973V11.6a.766.766 0 0 0 .388.676l5.815 3.355-2.02 1.168a.076.076 0 0 1-.071 0l-4.83-2.786A4.504 4.504 0 0 1 2.34 7.872zm16.597 3.855l-5.833-3.387L15.119 7.2a.076.076 0 0 1 .071 0l4.83 2.791a4.494 4.494 0 0 1-.676 8.105v-5.678a.79.79 0 0 0-.407-.667zm2.01-3.023l-.141-.085-4.774-2.782a.776.776 0 0 0-.785 0L9.409 9.23V6.897a.066.066 0 0 1 .028-.061l4.83-2.787a4.5 4.5 0 0 1 6.68 4.66zm-12.64 4.135l-2.02-1.164a.08.08 0 0 1-.038-.057V6.075a4.5 4.5 0 0 1 7.375-3.453l-.142.08L8.704 5.46a.795.795 0 0 0-.393.681zm1.097-2.365l2.602-1.5 2.607 1.5v2.999l-2.597 1.5-2.607-1.5z" />
                    </svg>
                    <span>OpenAI ChatGPT</span>
                  </button>
                </div>
              </div>

              {/* SINGLE API KEY INPUT FIELD FOR SELECTED PROVIDER */}
              <form onSubmit={handleSaveCurrentKey} className="space-y-4 text-xs pt-1 border-t border-slate-800/80">
                <div>
                  <label className="block text-slate-300 font-bold mb-1 flex items-center justify-between">
                    <span className="flex items-center gap-1.5">
                      <Key className="w-3.5 h-3.5 text-purple-400" />
                      <span>
                        {selectedAiProvider === 'gemini' && 'Google Gemini API Key *'}
                        {selectedAiProvider === 'anthropic' && 'Anthropic Claude API Key *'}
                        {selectedAiProvider === 'openai' && 'OpenAI / ChatGPT API Key *'}
                      </span>
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowAiKeySecret(!showAiKeySecret)}
                      className="text-purple-400 hover:text-purple-300 text-[11px] flex items-center gap-1 font-bold cursor-pointer"
                    >
                      {showAiKeySecret ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      <span>{showAiKeySecret ? 'Hide Key' : 'Show Key'}</span>
                    </button>
                  </label>

                  {selectedAiProvider === 'gemini' && (
                    <input
                      type={showAiKeySecret ? "text" : "password"}
                      value={geminiKey}
                      onChange={(e) => setGeminiKey(e.target.value)}
                      placeholder="Paste your Gemini API key (e.g. AIzaSy...)"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white font-mono text-xs focus:outline-none focus:ring-1 focus:ring-purple-500"
                    />
                  )}

                  {selectedAiProvider === 'anthropic' && (
                    <input
                      type={showAiKeySecret ? "text" : "password"}
                      value={claudeKey}
                      onChange={(e) => setClaudeKey(e.target.value)}
                      placeholder="Paste your Anthropic Claude API key (e.g. sk-ant-...)"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white font-mono text-xs focus:outline-none focus:ring-1 focus:ring-purple-500"
                    />
                  )}

                  {selectedAiProvider === 'openai' && (
                    <input
                      type={showAiKeySecret ? "text" : "password"}
                      value={chatgptKey}
                      onChange={(e) => setChatgptKey(e.target.value)}
                      placeholder="Paste your OpenAI / ChatGPT API key (e.g. sk-...)"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white font-mono text-xs focus:outline-none focus:ring-1 focus:ring-purple-500"
                    />
                  )}
                </div>

                {/* TEST RESULT NOTIFICATION BOX */}
                {aiTestResult && (
                  <div className={`p-3 rounded-xl border text-xs font-semibold flex items-start gap-2 animate-in fade-in ${
                    aiTestResult.success
                      ? 'bg-emerald-950/60 border-emerald-500/50 text-emerald-200'
                      : 'bg-rose-950/60 border-rose-500/50 text-rose-200'
                  }`}>
                    {aiTestResult.success ? <Check className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" /> : <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />}
                    <div className="space-y-0.5">
                      <div className="font-bold">{aiTestResult.success ? 'Diagnostic Test Passed!' : 'Connection Test Failed'}</div>
                      <p className="text-[11px] opacity-90">{aiTestResult.message || aiTestResult.error}</p>
                    </div>
                  </div>
                )}

                {/* ACTION BUTTONS */}
                <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2 border-t border-slate-800">
                  <div className="flex items-center gap-2">
                    <button
                      type="submit"
                      className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white font-extrabold text-xs shadow-md transition-all cursor-pointer flex items-center gap-1.5"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>
                        Save {selectedAiProvider === 'gemini' ? 'Gemini' : selectedAiProvider === 'anthropic' ? 'Claude' : 'ChatGPT'} API Key
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={handleTestAiConnection}
                      disabled={isTestingAiConnection || !getCurrentProviderKey().trim()}
                      className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-200 font-bold text-xs transition-all cursor-pointer flex items-center gap-1.5"
                    >
                      {isTestingAiConnection ? <RefreshCw className="w-3.5 h-3.5 animate-spin text-purple-400" /> : <Play className="w-3.5 h-3.5 text-emerald-400 fill-emerald-400" />}
                      <span>{isTestingAiConnection ? 'Testing...' : 'Test Connection'}</span>
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={handleClearCurrentKey}
                    className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 hover:bg-slate-900 text-slate-400 hover:text-white font-bold text-xs transition-all cursor-pointer"
                  >
                    Clear Key
                  </button>
                </div>
              </form>
            </div>

            <div className="border-b border-slate-700/80 pb-3">
              <h3 className="text-base font-black text-white flex items-center gap-2">
                <Settings className="w-5 h-5 text-purple-400" />
                <span>System & Security Configuration</span>
              </h3>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div className="p-4 bg-slate-900 rounded-2xl border border-slate-800 space-y-2">
                <div className="font-extrabold text-emerald-400 flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Database RBAC Active</span>
                </div>
                <p className="text-slate-400 text-[11px]">Enforced via public.check_is_admin() SECURITY DEFINER function.</p>
              </div>

              <div className="p-4 bg-slate-900 rounded-2xl border border-slate-800 space-y-2">
                <div className="font-extrabold text-purple-300 flex items-center gap-1.5">
                  <Lock className="w-4 h-4" />
                  <span>Storage Bucket Protection</span>
                </div>
                <p className="text-slate-400 text-[11px]">Private prescriptions storage bucket using 300s signed URLs.</p>
              </div>
            </div>
          </div>
        )}

      </main>

      {/* ORDER DETAILS MODAL */}
      {selectedOrder && (() => {
        const payObj = selectedOrder.payments?.[0] || {};
        const payMethod = (payObj.payment_method || selectedOrder.payment_method || 'ONLINE').toUpperCase();
        const payMode = (payObj.payment_mode || selectedOrder.payment_mode || 'LIVE').toUpperCase();
        const isCod = payMethod === 'COD' || payMode === 'COD';
        const orderItems = Array.isArray(selectedOrder.items) ? selectedOrder.items : [];

        return (
          <div className="fixed inset-0 z-[100000] flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-xs animate-in fade-in duration-200 overflow-y-auto">
            <div className="w-full max-w-2xl bg-slate-900 border border-purple-500/40 rounded-3xl shadow-2xl overflow-hidden text-left space-y-0 my-8">
              
              {/* Modal Header */}
              <div className="p-5 bg-gradient-to-r from-purple-950 via-slate-900 to-slate-900 border-b border-purple-800/40 flex items-center justify-between text-white">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-2xl bg-purple-900/80 border border-purple-500/50 flex items-center justify-center text-purple-300 shadow-md">
                    <ShoppingBag className="w-5 h-5 text-purple-300" />
                  </div>
                  <div>
                    <h3 className="text-lg font-black text-white flex items-center gap-2">
                      <span>Order Details:</span>
                      <span className="text-purple-300 font-mono">{selectedOrder.order_code || selectedOrder.id}</span>
                    </h3>
                    <p className="text-xs text-slate-400 font-medium">
                      Placed on: {new Date(selectedOrder.created_at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}
                    </p>
                  </div>
                </div>
                <button 
                  onClick={() => setSelectedOrder(null)} 
                  className="p-1.5 text-slate-400 hover:text-white rounded-xl bg-slate-800/80 hover:bg-slate-800 border border-slate-700 transition-colors cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Modal Content */}
              <div className="p-6 space-y-5 text-xs max-h-[80vh] overflow-y-auto">
                
                {/* 1. Customer & Delivery Info Card */}
                <div className="p-4 bg-slate-950 rounded-2xl border border-slate-800 space-y-3">
                  <div className="text-[11px] font-extrabold uppercase tracking-wider text-purple-300 flex items-center gap-1.5 border-b border-slate-800 pb-2">
                    <User className="w-3.5 h-3.5 text-purple-400" />
                    <span>Customer & Delivery Details</span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-slate-300">
                    <div>
                      <span className="text-slate-400 font-bold block text-[10px] uppercase">Customer Name</span>
                      <span className="font-extrabold text-white text-sm">
                        {selectedOrder.customer_name || selectedOrder.patient?.full_name || 'Guest Customer'}
                      </span>
                    </div>

                    <div>
                      <span className="text-slate-400 font-bold block text-[10px] uppercase">Phone Number</span>
                      <span className="font-bold text-purple-300 font-mono">
                        {selectedOrder.customer_phone || selectedOrder.patient?.phone_e164 || 'N/A'}
                      </span>
                    </div>

                    <div>
                      <span className="text-slate-400 font-bold block text-[10px] uppercase">Email Address</span>
                      <span className="font-medium text-slate-200">
                        {selectedOrder.customer_email || selectedOrder.patient?.email || 'N/A'}
                      </span>
                    </div>

                    <div>
                      <span className="text-slate-400 font-bold block text-[10px] uppercase">Delivery Address / Location</span>
                      <span className="font-medium text-slate-200 block">
                        {selectedOrder.delivery_address || selectedOrder.shipping_address || selectedOrder.address || 'Standard Delivery / Sample Pick-up'}
                      </span>
                      {selectedOrder.landmark && (
                        <span className="text-[11px] text-purple-300 block mt-0.5">Landmark: {selectedOrder.landmark}</span>
                      )}
                      {selectedOrder.pincode && (
                        <span className="text-[11px] text-slate-400 block font-mono">Pincode: {selectedOrder.pincode}</span>
                      )}
                    </div>

                    {(selectedOrder.scheduled_date || selectedOrder.scheduled_slot) && (
                      <div className="sm:col-span-2 p-3 bg-purple-950/40 rounded-xl border border-purple-800/40 flex items-center justify-between text-xs">
                        <span className="text-purple-300 font-bold flex items-center gap-1.5">
                          <Calendar className="w-4 h-4 text-purple-400" />
                          <span>Scheduled Sample Collection Slot:</span>
                        </span>
                        <span className="font-extrabold text-white">
                          {selectedOrder.scheduled_date ? new Date(selectedOrder.scheduled_date).toLocaleDateString('en-IN', { month: 'short', day: 'numeric', year: 'numeric' }) : 'Date TBD'} • {selectedOrder.scheduled_slot || 'Morning Slot'}
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                {/* 2. Payment & Status Summary Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  
                  {/* Payment Details */}
                  <div className="p-4 bg-slate-950 rounded-2xl border border-slate-800 space-y-3">
                    <div className="text-[11px] font-extrabold uppercase tracking-wider text-purple-300 flex items-center justify-between border-b border-slate-800 pb-2">
                      <div className="flex items-center gap-1.5">
                        <CreditCard className="w-3.5 h-3.5 text-purple-400" />
                        <span>Payment Information</span>
                      </div>
                      {isCod ? (
                        <span className="px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/30 text-[10px] font-black flex items-center gap-1">
                          <Truck className="w-3 h-3" /> COD
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded bg-purple-500/20 text-purple-300 border border-purple-500/30 text-[10px] font-black flex items-center gap-1">
                          <CreditCard className="w-3 h-3" /> ONLINE ({payMode})
                        </span>
                      )}
                    </div>

                    <div className="space-y-2 text-slate-300">
                      <div className="flex items-center justify-between">
                        <span className="text-slate-400 font-bold">Payment Method:</span>
                        <span className="font-extrabold text-white">
                          {isCod ? 'Cash on Delivery (COD)' : `Online Payment (${payMode})`}
                        </span>
                      </div>

                      <div className="flex items-center justify-between">
                        <span className="text-slate-400 font-bold">Payment Status:</span>
                        <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black tracking-wide ${
                          selectedOrder.payment_status === 'PAID'
                            ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                            : selectedOrder.payment_status === 'FAILED'
                            ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                            : 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                        }`}>
                          {selectedOrder.payment_status}
                        </span>
                      </div>

                      {payObj.razorpay_payment_id && (
                        <div className="flex items-center justify-between pt-1 text-[11px]">
                          <span className="text-slate-400 font-bold">Razorpay Payment ID:</span>
                          <span className="font-mono text-purple-300 truncate max-w-[150px]" title={payObj.razorpay_payment_id}>
                            {payObj.razorpay_payment_id}
                          </span>
                        </div>
                      )}

                      {payObj.razorpay_order_id && (
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="text-slate-400 font-bold">Razorpay Order ID:</span>
                          <span className="font-mono text-purple-300 truncate max-w-[150px]" title={payObj.razorpay_order_id}>
                            {payObj.razorpay_order_id}
                          </span>
                        </div>
                      )}

                      {/* Mark COD Collected Button inside Modal */}
                      {isCod && selectedOrder.payment_status === 'PENDING' && (
                        <div className="pt-2 border-t border-slate-800">
                          <button
                            type="button"
                            onClick={() => setCodConfirmOrder(selectedOrder)}
                            className="w-full py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-slate-950 font-black text-xs cursor-pointer transition-colors shadow-sm flex items-center justify-center gap-1.5"
                          >
                            <Truck className="w-3.5 h-3.5" />
                            <span>Mark COD Collected</span>
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Order Status & Fulfillment */}
                  <div className="p-4 bg-slate-950 rounded-2xl border border-slate-800 space-y-3">
                    <div className="text-[11px] font-extrabold uppercase tracking-wider text-purple-300 flex items-center gap-1.5 border-b border-slate-800 pb-2">
                      <Clock className="w-3.5 h-3.5 text-purple-400" />
                      <span>Order Fulfillment Status</span>
                    </div>

                    <div className="space-y-3">
                      <div>
                        <label className="block text-slate-400 font-bold text-[10px] uppercase mb-1">Update Status:</label>
                        <select
                          value={selectedOrder.order_status}
                          onChange={(e) => {
                            const newStatus = e.target.value;
                            handleOrderStatusChange(selectedOrder.id, newStatus);
                            setSelectedOrder(prev => prev ? { ...prev, order_status: newStatus } : null);
                          }}
                          className="w-full bg-slate-900 border border-slate-700 text-white font-extrabold text-xs rounded-xl p-2.5 focus:outline-none focus:ring-1 focus:ring-purple-500 cursor-pointer"
                        >
                          <option value="PENDING">PENDING</option>
                          <option value="CONFIRMED">CONFIRMED</option>
                          <option value="COMPLETED">COMPLETED</option>
                          <option value="CANCELLED">CANCELLED</option>
                        </select>
                      </div>

                      <div className="pt-1 text-[11px] text-slate-400 space-y-1">
                        <div className="flex justify-between">
                          <span>Created At:</span>
                          <span className="font-mono text-slate-200">
                            {new Date(selectedOrder.created_at).toLocaleString('en-IN')}
                          </span>
                        </div>
                        {selectedOrder.updated_at && (
                          <div className="flex justify-between">
                            <span>Last Updated:</span>
                            <span className="font-mono text-slate-200">
                              {new Date(selectedOrder.updated_at).toLocaleString('en-IN')}
                            </span>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                </div>

                {/* 3. Purchased Items Breakdown Table */}
                <div className="p-4 bg-slate-950 rounded-2xl border border-slate-800 space-y-3">
                  <div className="text-[11px] font-extrabold uppercase tracking-wider text-purple-300 flex items-center gap-1.5 border-b border-slate-800 pb-2">
                    <FileText className="w-3.5 h-3.5 text-purple-400" />
                    <span>Purchased Healthcare Services ({orderItems.length})</span>
                  </div>

                  {orderItems.length === 0 ? (
                    <p className="text-slate-400 italic text-center py-4">No item details recorded for this order.</p>
                  ) : (
                    <div className="space-y-2">
                      {orderItems.map((it, idx) => {
                        const price = it.discount_price || it.price || it.unit_price || 0;
                        const qty = it.quantity || 1;
                        const itemTotal = price * qty;

                        return (
                          <div key={idx} className="p-3 bg-slate-900 rounded-xl border border-slate-800 flex items-center justify-between gap-3 text-xs">
                            <div className="space-y-0.5 min-w-0 flex-1">
                              <div className="font-extrabold text-white truncate">{it.name || it.service_name || 'Healthcare Service'}</div>
                              {it.code && <div className="text-[10px] font-mono text-purple-400">Code: {it.code}</div>}
                            </div>
                            <div className="text-right shrink-0 flex items-center gap-3">
                              <div>
                                <div className="font-bold text-slate-300 text-[11px]">{qty} x ₹{price}</div>
                                <div className="font-black text-purple-300">₹{itemTotal}</div>
                              </div>
                              {canRemoveOrderItem(selectedOrder, orderItems) && (
                                <button
                                  type="button"
                                  onClick={async () => {
                                    const res = await removeOrderItem({
                                      orderId: selectedOrder.id,
                                      itemIndex: idx,
                                      reason: `Removed ${it.name || it.service_name || 'test'} by admin`
                                    });
                                    if (!res.success) {
                                      showToast(res.error || 'Could not remove item.', 'error');
                                      return;
                                    }
                                    setSelectedOrder((prev) => prev ? { ...prev, items: res.items, total_amount: res.new_total } : null);
                                    setOrders((prev) => (prev || []).map((o) => o.id === selectedOrder.id ? { ...o, items: res.items, total_amount: res.new_total } : o));
                                    showToast(
                                      res.partial_refund_id
                                        ? `Item removed & partial refund queued (New Total: ₹${res.new_total})`
                                        : `Item removed (New Total: ₹${res.new_total})`,
                                      'success'
                                    );
                                  }}
                                  className="px-2 py-1 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 text-[10px] font-bold cursor-pointer"
                                  title="Remove this test from order"
                                >
                                  Remove
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                      {canAddOrderItem(selectedOrder) && (
                        <AdminOrderItemAddBox
                          order={selectedOrder}
                          onToast={showToast}
                          onAdded={(res) => {
                            setSelectedOrder((prev) => prev ? { ...prev, items: res.items, total_amount: res.new_total } : null);
                            setOrders((prev) => (prev || []).map((o) => o.id === selectedOrder.id ? { ...o, items: res.items, total_amount: res.new_total } : o));
                          }}
                        />
                      )}
                    </div>
                  )}

                  {/* Total Amount Footer & Invoice Button */}
                  <div className="pt-3 border-t border-slate-800 flex flex-wrap items-center justify-between gap-3 font-black text-sm">
                    <div className="flex items-center gap-3">
                      <span className="text-slate-300">Total Order Amount:</span>
                      <span className="text-emerald-400 text-base">₹{selectedOrder.total_amount}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => openPrintableOrderInvoice(selectedOrder, payObj)}
                      className="px-3.5 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer transition-colors shadow-sm"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      <span>Download Invoice / Receipt</span>
                    </button>
                  </div>
                </div>

                {/* 4. Official Diagnostic Lab Report & Patient Tracking Desk */}
                <div className="p-4 bg-slate-950 rounded-2xl border border-slate-800 space-y-4">
                  <div className="text-[11px] font-extrabold uppercase tracking-wider text-purple-300 flex items-center justify-between border-b border-slate-800 pb-2">
                    <div className="flex items-center gap-1.5">
                      <FileText className="w-3.5 h-3.5 text-purple-400" />
                      <span>Official Diagnostic Lab Report & Live Tracking Desk</span>
                    </div>
                    {selectedOrder.report_url ? (
                      <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 text-[10px] font-black flex items-center gap-1">
                        <CheckCircle2 className="w-3 h-3" /> Report Ready
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-400 text-[10px] font-bold">
                        Pending Upload
                      </span>
                    )}
                  </div>

                  {/* Public Tracking Link Box */}
                  <div className="p-3 bg-slate-900/80 rounded-xl border border-slate-800 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2.5 text-xs">
                    <div className="space-y-0.5">
                      <div className="font-bold text-slate-300 flex items-center gap-1.5">
                        <ExternalLink className="w-3.5 h-3.5 text-purple-400" />
                        <span>Universal Live Tracking Link (Share with Patient / Staff)</span>
                      </div>
                      <div className="text-[11px] font-mono text-purple-300">
                        /track/{selectedOrder.order_code}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 w-full sm:w-auto">
                      <button
                        type="button"
                        onClick={() => {
                          const url = `${window.location.origin}/track/${selectedOrder.order_code}`;
                          navigator.clipboard.writeText(url);
                          setTrackingLinkCopied(true);
                          setTimeout(() => setTrackingLinkCopied(false), 2500);
                        }}
                        className="flex-1 sm:flex-none px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <Copy className="w-3.5 h-3.5" />
                        <span>{trackingLinkCopied ? 'Copied Link!' : 'Copy Tracking Link'}</span>
                      </button>
                      <a
                        href={`/track/${selectedOrder.order_code}`}
                        target="_blank"
                        rel="noreferrer"
                        className="flex-1 sm:flex-none px-3 py-1.5 rounded-lg bg-purple-700 hover:bg-purple-600 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <span>Open Tracking</span>
                        <ArrowUpRight className="w-3.5 h-3.5" />
                      </a>
                    </div>
                  </div>

                  {/* Report Attachment Section */}
                  <div className="p-3.5 bg-slate-900 rounded-xl border border-slate-800 space-y-3">
                    {selectedOrder.report_url ? (
                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-slate-400 font-bold text-xs">Attached Lab Report:</span>
                          <span className="text-[10px] text-slate-400">
                            {selectedOrder.report_uploaded_at ? `Uploaded on ${new Date(selectedOrder.report_uploaded_at).toLocaleString('en-IN')}` : 'Available for Patient'}
                          </span>
                        </div>
                        <div className="flex items-center justify-between p-2.5 bg-slate-950 rounded-lg border border-slate-800">
                          <div className="flex items-center gap-2 text-xs text-white font-bold truncate">
                            <FileText className="w-4 h-4 text-emerald-400 shrink-0" />
                            <span className="truncate">{selectedOrder.report_file_name || 'HealthExpress_Lab_Report.pdf'}</span>
                          </div>
                          <a
                            href={selectedOrder.report_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-3 py-1 bg-emerald-600 hover:bg-emerald-500 text-slate-950 font-black text-xs rounded-lg flex items-center gap-1.5 transition-colors shrink-0"
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>View / Download</span>
                          </a>
                        </div>
                      </div>
                    ) : (
                      <p className="text-xs text-slate-400">
                        No official lab report attached yet. Upload the verified pathology/diagnostic lab report (PDF) once processing completes.
                      </p>
                    )}

                    {/* Report Upload Form */}
                    <div className="pt-2 border-t border-slate-800 space-y-2.5">
                      <label className="block text-slate-300 font-bold text-xs">
                        {selectedOrder.report_url ? 'Replace / Upload Updated Report (PDF/Scan):' : 'Upload Diagnostic Lab Report (PDF/Scan):'}
                      </label>
                      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                        <input
                          type="file"
                          accept=".pdf,image/png,image/jpeg"
                          onChange={(e) => setReportFileToUpload(e.target.files?.[0] || null)}
                          className="flex-1 text-xs text-slate-400 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-bold file:bg-purple-900/60 file:text-purple-200 hover:file:bg-purple-800/80 cursor-pointer"
                        />
                        <button
                          type="button"
                          onClick={handleUploadOrderReport}
                          disabled={!reportFileToUpload || isUploadingReport}
                          className="px-4 py-2 bg-purple-600 hover:bg-purple-500 disabled:opacity-40 text-white font-extrabold text-xs rounded-xl flex items-center justify-center gap-1.5 transition-colors cursor-pointer shadow-sm"
                        >
                          {isUploadingReport ? (
                            <>
                              <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                              <span>Uploading...</span>
                            </>
                          ) : (
                            <>
                              <Upload className="w-3.5 h-3.5" />
                              <span>Attach Report</span>
                            </>
                          )}
                        </button>
                      </div>

                      {reportUploadMessage && (
                        <div className={`p-2.5 rounded-lg text-xs font-bold flex items-center gap-2 ${
                          reportUploadMessage.type === 'success' ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40' : 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                        }`}>
                          {reportUploadMessage.type === 'success' ? <CheckCircle2 className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
                          <span>{reportUploadMessage.text}</span>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

              </div>

              {/* Modal Footer */}
              <div className="p-4 bg-slate-950 border-t border-slate-800 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setSelectedOrder(null)}
                  className="px-5 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-200 font-extrabold text-xs rounded-xl transition-colors cursor-pointer"
                >
                  Close Details
                </button>
              </div>

            </div>
          </div>
        );
      })()}

      {/* CREATE / EDIT PROMO MODAL */}
      {isPromoModalOpen && (
        <div className="fixed inset-0 z-[100000] flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-xs animate-in fade-in duration-200 overflow-y-auto">
          <div className="w-full max-w-xl bg-slate-900 border border-purple-500/40 rounded-3xl shadow-2xl overflow-hidden text-left space-y-0 my-8">
            <div className="p-5 bg-gradient-to-r from-purple-950 to-slate-900 border-b border-purple-800/40 flex items-center justify-between text-white">
              <div className="flex items-center gap-3">
                <Tag className="w-6 h-6 text-purple-400" />
                <div>
                  <h3 className="text-lg font-black text-white">{editingPromo ? 'Edit Promo Code' : 'Create New Promo Code'}</h3>
                  <p className="text-xs text-purple-300 font-medium">Set scope eligibility, discount value & validity</p>
                </div>
              </div>
              <button onClick={() => setIsPromoModalOpen(false)} className="p-1 text-slate-400 hover:text-white rounded-lg cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSavePromo} className="p-6 space-y-4 text-xs max-h-[80vh] overflow-y-auto">
              <div>
                <label className="block text-slate-300 font-bold mb-1">Promo Code *</label>
                <input
                  type="text"
                  required
                  value={promoFormData.code}
                  onChange={(e) => setPromoFormData({ ...promoFormData, code: e.target.value.toUpperCase() })}
                  placeholder="e.g., LABTEST20"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white font-black uppercase text-sm focus:outline-none focus:ring-1 focus:ring-purple-500"
                />
              </div>

              {/* APPLIES TO / ELIGIBILITY SCOPE SECTION */}
              <div className="p-4 bg-slate-950 rounded-2xl border border-slate-800 space-y-3">
                <label className="block text-purple-300 font-extrabold uppercase text-[11px] tracking-wider flex items-center gap-1.5">
                  <Layers3 className="w-4 h-4 text-purple-400" />
                  <span>Applies To / Eligibility Scope *</span>
                </label>
                
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => setPromoFormData({ ...promoFormData, applicable_scope: 'all' })}
                    className={`p-2.5 rounded-xl border text-center transition-all cursor-pointer ${
                      promoFormData.applicable_scope === 'all'
                        ? 'bg-purple-900/80 border-purple-500 text-white font-black'
                        : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    Entire Cart
                  </button>

                  <button
                    type="button"
                    onClick={() => setPromoFormData({ ...promoFormData, applicable_scope: 'categories' })}
                    className={`p-2.5 rounded-xl border text-center transition-all cursor-pointer ${
                      promoFormData.applicable_scope === 'categories'
                        ? 'bg-purple-900/80 border-purple-500 text-white font-black'
                        : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    Categories
                  </button>

                  <button
                    type="button"
                    onClick={() => setPromoFormData({ ...promoFormData, applicable_scope: 'items' })}
                    className={`p-2.5 rounded-xl border text-center transition-all cursor-pointer ${
                      promoFormData.applicable_scope === 'items'
                        ? 'bg-purple-900/80 border-purple-500 text-white font-black'
                        : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    Specific Services
                  </button>
                </div>

                {/* Specific Categories Picker + Dynamic Custom Category Write-In */}
                {promoFormData.applicable_scope === 'categories' && (
                  <div className="space-y-3 pt-2 border-t border-slate-800">
                    <span className="text-[10px] uppercase font-bold text-slate-400">Select or Add Eligible Categories:</span>
                    
                    <div className="grid grid-cols-2 gap-2 max-h-40 overflow-y-auto p-1">
                      {allDynamicCategories.map((catName) => {
                        const isChecked = promoFormData.applicable_categories.includes(catName);
                        return (
                          <label key={catName} className="flex items-center gap-2 p-2 bg-slate-900 rounded-xl border border-slate-800 cursor-pointer hover:border-purple-600">
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={() => toggleCategorySelection(catName)}
                              className="rounded text-purple-600 focus:ring-purple-500"
                            />
                            <span className="text-xs font-bold text-white truncate">{catName}</span>
                          </label>
                        );
                      })}
                    </div>

                    {/* DYNAMIC CUSTOM CATEGORY WRITE-IN INPUT */}
                    <div className="flex gap-2 pt-1 border-t border-slate-800/80">
                      <input
                        type="text"
                        value={customCategoryInput}
                        onChange={(e) => setCustomCategoryInput(e.target.value)}
                        placeholder="Add new custom category (e.g. Teleconsultation)..."
                        className="flex-1 px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:ring-1 focus:ring-purple-500"
                      />
                      <button
                        type="button"
                        onClick={handleAddCustomCategory}
                        disabled={!customCategoryInput.trim()}
                        className="px-3 py-1.5 rounded-xl bg-purple-900 hover:bg-purple-800 disabled:opacity-40 text-purple-200 text-xs font-bold transition-colors shrink-0"
                      >
                        + Add Category
                      </button>
                    </div>
                  </div>
                )}

                {/* Specific Services Picker + Dynamic Custom Product ID Write-In */}
                {promoFormData.applicable_scope === 'items' && (
                  <div className="space-y-3 pt-2 border-t border-slate-800">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] uppercase font-bold text-slate-400">Select or Add Eligible Services:</span>
                      <input
                        type="text"
                        value={promoSearchItem}
                        onChange={(e) => setPromoSearchItem(e.target.value)}
                        placeholder="Filter catalog..."
                        className="px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-700 text-[11px] text-white"
                      />
                    </div>

                    <div className="space-y-1 max-h-44 overflow-y-auto p-1 border border-slate-800 rounded-xl bg-slate-900">
                      {ALL_SERVICES.filter((s) => !promoSearchItem || s.name.toLowerCase().includes(promoSearchItem.toLowerCase())).map((service) => {
                        const serviceKey = service.id || service.slug;
                        const isChecked = promoFormData.applicable_items.includes(serviceKey);
                        return (
                          <label key={serviceKey} className="flex items-center justify-between p-2 rounded-lg hover:bg-slate-800 cursor-pointer text-slate-300">
                            <span className="flex items-center gap-2">
                              <input
                                type="checkbox"
                                checked={isChecked}
                                onChange={() => toggleItemSelection(serviceKey)}
                                className="rounded text-purple-600 focus:ring-purple-500"
                              />
                              <span className="text-xs font-semibold text-white">{service.name}</span>
                            </span>
                            <span className="text-[10px] font-bold text-purple-400">₹{service.discount_price || service.price}</span>
                          </label>
                        );
                      })}
                    </div>

                    {/* DYNAMIC CUSTOM SERVICE / PRODUCT ID WRITE-IN INPUT */}
                    <div className="flex gap-2 pt-1 border-t border-slate-800/80">
                      <input
                        type="text"
                        value={customItemInput}
                        onChange={(e) => setCustomItemInput(e.target.value)}
                        placeholder="Add new custom service/product ID (e.g. mri-brain)..."
                        className="flex-1 px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:ring-1 focus:ring-purple-500"
                      />
                      <button
                        type="button"
                        onClick={handleAddCustomItem}
                        disabled={!customItemInput.trim()}
                        className="px-3 py-1.5 rounded-xl bg-purple-900 hover:bg-purple-800 disabled:opacity-40 text-purple-200 text-xs font-bold transition-colors shrink-0"
                      >
                        + Add Service ID
                      </button>
                    </div>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-300 font-bold mb-1">Discount Type *</label>
                  <select
                    value={promoFormData.discount_type}
                    onChange={(e) => setPromoFormData({ ...promoFormData, discount_type: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white font-bold focus:outline-none focus:ring-1 focus:ring-purple-500"
                  >
                    <option value="flat">Flat Discount (₹)</option>
                    <option value="percentage">Percentage Discount (%)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-slate-300 font-bold mb-1">Discount Value *</label>
                  <input
                    type="number"
                    required
                    min="1"
                    value={promoFormData.discount_value}
                    onChange={(e) => setPromoFormData({ ...promoFormData, discount_value: e.target.value })}
                    placeholder={promoFormData.discount_type === 'flat' ? '50 (₹)' : '10 (%)'}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white font-extrabold focus:outline-none focus:ring-1 focus:ring-purple-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-300 font-bold mb-1">Minimum Order Amount (₹)</label>
                  <input
                    type="number"
                    min="0"
                    value={promoFormData.min_order_amount}
                    onChange={(e) => setPromoFormData({ ...promoFormData, min_order_amount: e.target.value })}
                    placeholder="299"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white font-bold focus:outline-none focus:ring-1 focus:ring-purple-500"
                  />
                </div>

                <div>
                  <label className="block text-slate-300 font-bold mb-1">Max Discount Cap (₹)</label>
                  <input
                    type="number"
                    min="0"
                    value={promoFormData.max_discount}
                    onChange={(e) => setPromoFormData({ ...promoFormData, max_discount: e.target.value })}
                    placeholder={promoFormData.discount_type === 'percentage' ? '200 (Required for %)' : 'Optional'}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white font-bold focus:outline-none focus:ring-1 focus:ring-purple-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-300 font-bold mb-1">Valid Until (Optional)</label>
                  <input
                    type="date"
                    value={promoFormData.valid_until ? promoFormData.valid_until.slice(0, 10) : ''}
                    onChange={(e) => setPromoFormData({ ...promoFormData, valid_until: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white font-bold focus:outline-none focus:ring-1 focus:ring-purple-500"
                  />
                </div>

                <div>
                  <label className="block text-slate-300 font-bold mb-1">Usage Limit (Optional)</label>
                  <input
                    type="number"
                    min="1"
                    value={promoFormData.usage_limit}
                    onChange={(e) => setPromoFormData({ ...promoFormData, usage_limit: e.target.value })}
                    placeholder="e.g., 500 (Blank = ∞)"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white font-bold focus:outline-none focus:ring-1 focus:ring-purple-500"
                  />
                </div>
              </div>

              <div className="flex items-center gap-2 pt-2">
                <input
                  type="checkbox"
                  id="is_active_toggle"
                  checked={promoFormData.is_active}
                  onChange={(e) => setPromoFormData({ ...promoFormData, is_active: e.target.checked })}
                  className="w-4 h-4 rounded text-purple-600 focus:ring-purple-500"
                />
                <label htmlFor="is_active_toggle" className="text-slate-200 font-bold">Promo Code Active Immediately</label>
              </div>

              <div className="p-4 bg-slate-950 border-t border-slate-800 flex justify-end gap-3 pt-4">
                <button
                  type="button"
                  onClick={() => setIsPromoModalOpen(false)}
                  className="px-4 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs rounded-xl transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 bg-purple-600 hover:bg-purple-700 text-white font-extrabold text-xs rounded-xl shadow-md transition-colors cursor-pointer"
                >
                  {editingPromo ? 'Update Promo Code' : 'Save & Publish Promo Code'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ADJUST HEALTH COINS BALANCE MODAL */}
      {isAdjustModalOpen && selectedAdjustPatient && (
        <div className="fixed inset-0 z-[250000] bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-700 rounded-3xl p-6 w-full max-w-md space-y-4 shadow-2xl text-left">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="text-base font-black text-white flex items-center gap-2">
                <Coins className="w-5 h-5 text-amber-400" />
                <span>Adjust Customer Health Coins</span>
              </h3>
              <button onClick={() => setIsAdjustModalOpen(false)} className="text-slate-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-3 bg-slate-950 rounded-2xl border border-slate-800 text-xs text-slate-300 space-y-1">
              <p>Customer: <strong className="text-white font-bold">{selectedAdjustPatient.name || 'Member'}</strong></p>
              <p>Phone: <span className="text-purple-300 font-mono">{selectedAdjustPatient.phone || 'N/A'}</span></p>
            </div>

            <form onSubmit={handleExecuteAdjustCoins} className="space-y-4 text-xs">
              <div>
                <label className="block text-slate-300 font-bold mb-1">Adjustment Action *</label>
                <select
                  value={adjustFormData.type}
                  onChange={(e) => setAdjustFormData({ ...adjustFormData, type: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white font-bold focus:outline-none"
                >
                  <option value="admin_credit">+ Add Coins (Admin Credit)</option>
                  <option value="admin_debit">- Deduct Coins (Admin Debit)</option>
                  <option value="adjustment">Manual Balance Adjustment</option>
                </select>
              </div>

              <div>
                <label className="block text-slate-300 font-bold mb-1">Number of Coins *</label>
                <input
                  type="number"
                  required
                  min="1"
                  value={adjustFormData.coins}
                  onChange={(e) => setAdjustFormData({ ...adjustFormData, coins: e.target.value })}
                  placeholder="e.g. 500"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white font-bold focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-slate-300 font-bold mb-1">Reason / Support Note *</label>
                <textarea
                  required
                  rows="3"
                  value={adjustFormData.description}
                  onChange={(e) => setAdjustFormData({ ...adjustFormData, description: e.target.value })}
                  placeholder="e.g., Customer Support Adjustment for delayed sample collection"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white font-medium focus:outline-none"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsAdjustModalOpen(false)}
                  className="px-4 py-2 bg-slate-800 text-slate-300 font-bold rounded-xl cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-amber-500 hover:bg-amber-600 text-slate-950 font-black rounded-xl cursor-pointer"
                >
                  Confirm Adjustment
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ADD / EDIT SERVICE CATALOG MODAL */}
      {isServiceModalOpen && (
        <div className="fixed inset-0 z-[100000] flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-xs animate-in fade-in duration-200 overflow-y-auto">
          <div className="w-full max-w-3xl bg-slate-900 border border-purple-500/40 rounded-3xl shadow-2xl overflow-hidden text-left space-y-0 my-8">
            
            {/* Modal Header */}
            <div className="p-5 bg-gradient-to-r from-purple-950 to-slate-900 border-b border-purple-800/40 flex items-center justify-between text-white">
              <div className="flex items-center gap-3">
                <Layers3 className="w-6 h-6 text-purple-400" />
                <div>
                  <h3 className="text-lg font-black text-white">{editingService ? `Edit Service: ${editingService.service_name}` : 'Add New Service'}</h3>
                  <p className="text-xs text-purple-300 font-medium">Persisted directly to production <code className="font-mono">public.services</code></p>
                </div>
              </div>
              <button onClick={() => setIsServiceModalOpen(false)} className="p-1 text-slate-400 hover:text-white rounded-lg cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Form */}
            <form onSubmit={handleSaveService} className="p-6 space-y-4 text-xs max-h-[75vh] overflow-y-auto">
              
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* Service Name */}
                <div>
                  <label className="block text-slate-300 font-bold mb-1">Service Name *</label>
                  <input
                    type="text"
                    required
                    value={serviceFormData.service_name}
                    onChange={(e) => {
                      const val = e.target.value;
                      setServiceFormData((prev) => ({
                        ...prev,
                        service_name: val,
                        slug: editingService ? prev.slug : val.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '')
                      }));
                    }}
                    placeholder="e.g. Lipid Profile Advance"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white font-bold text-xs focus:outline-none focus:ring-1 focus:ring-purple-500"
                  />
                </div>

                {/* Slug */}
                <div>
                  <label className="block text-slate-300 font-bold mb-1">URL Slug (Unique) *</label>
                  <input
                    type="text"
                    required
                    value={serviceFormData.slug}
                    onChange={(e) => setServiceFormData({ ...serviceFormData, slug: e.target.value.toLowerCase().trim() })}
                    placeholder="lipid-profile-advance"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-purple-300 font-mono text-xs focus:outline-none focus:ring-1 focus:ring-purple-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                {/* Service Code */}
                <div>
                  <label className="block text-slate-300 font-bold mb-1">Service Code</label>
                  <input
                    type="text"
                    value={serviceFormData.service_code}
                    onChange={(e) => setServiceFormData({ ...serviceFormData, service_code: e.target.value })}
                    placeholder="e.g. LAB-20001"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white font-mono text-xs"
                  />
                </div>

                {/* Category Selection */}
                <div>
                  <label className="block text-slate-300 font-bold mb-1">Category *</label>
                  <select
                    value={serviceFormData.category_id}
                    onChange={(e) => {
                      const selectedCat = CATEGORIES.find((c) => (c.id || c.slug) === e.target.value);
                      setServiceFormData({
                        ...serviceFormData,
                        category_id: e.target.value,
                        category_name: selectedCat ? selectedCat.name : e.target.value
                      });
                    }}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white font-bold text-xs focus:outline-none cursor-pointer"
                  >
                    {CATEGORIES.map((cat) => (
                      <option key={cat.id || cat.slug || cat.name} value={cat.id || cat.slug || cat.name}>
                        {cat.name}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Subcategory */}
                <div>
                  <label className="block text-slate-300 font-bold mb-1">Subcategory</label>
                  <input
                    type="text"
                    value={serviceFormData.subcategory}
                    onChange={(e) => setServiceFormData({ ...serviceFormData, subcategory: e.target.value })}
                    placeholder="e.g. Heart Health"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white font-medium text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                {/* Selling Price */}
                <div>
                  <label className="block text-slate-300 font-bold mb-1">Selling Price (₹) *</label>
                  <input
                    type="number"
                    required
                    min="0"
                    step="0.01"
                    value={serviceFormData.selling_price}
                    onChange={(e) => setServiceFormData({ ...serviceFormData, selling_price: e.target.value })}
                    placeholder="950"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-emerald-400 font-black text-sm focus:outline-none focus:ring-1 focus:ring-purple-500"
                  />
                </div>

                {/* MRP */}
                <div>
                  <label className="block text-slate-300 font-bold mb-1">MRP (₹)</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={serviceFormData.mrp}
                    onChange={(e) => setServiceFormData({ ...serviceFormData, mrp: e.target.value })}
                    placeholder="1200"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white font-bold text-xs"
                  />
                </div>

                {/* B2B / Lab to Lab Price */}
                <div>
                  <label className="block text-amber-300 font-bold mb-1">Lab to Lab / B2B Price (₹) (Admin Only)</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={serviceFormData.b2b_price}
                    onChange={(e) => setServiceFormData({ ...serviceFormData, b2b_price: e.target.value })}
                    placeholder="500"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-amber-700/60 text-amber-200 font-bold text-xs"
                  />
                </div>
              </div>

              {/* Admin-Only Internal Fields */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-3.5 rounded-xl bg-amber-950/20 border border-amber-700/40">
                <div>
                  <label className="block text-amber-300 font-bold mb-1">Universal Service Code (Admin Only)</label>
                  <input
                    type="text"
                    value={serviceFormData.universal_service_code}
                    onChange={(e) => setServiceFormData({ ...serviceFormData, universal_service_code: e.target.value })}
                    placeholder="e.g. HELAB001"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-amber-700/60 text-amber-200 font-mono font-bold text-xs"
                  />
                </div>

                <div>
                  <label className="block text-amber-300 font-bold mb-1">Lab to Lab Label (Admin Only)</label>
                  <input
                    type="text"
                    value={serviceFormData.internal_lab_label}
                    onChange={(e) => setServiceFormData({ ...serviceFormData, internal_lab_label: e.target.value })}
                    placeholder="e.g. Lab Test"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-amber-700/60 text-amber-200 font-bold text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                {/* Provider */}
                <div>
                  <label className="block text-slate-300 font-bold mb-1">Provider Lab</label>
                  <input
                    type="text"
                    value={serviceFormData.provider}
                    onChange={(e) => setServiceFormData({ ...serviceFormData, provider: e.target.value })}
                    placeholder="Health Express Care Team"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white font-medium text-xs"
                  />
                </div>

                {/* Turnaround Time */}
                <div>
                  <label className="block text-slate-300 font-bold mb-1">Turnaround Time (TAT)</label>
                  <input
                    type="text"
                    value={serviceFormData.turnaround_time}
                    onChange={(e) => setServiceFormData({ ...serviceFormData, turnaround_time: e.target.value })}
                    placeholder="24-48 Hours"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white font-medium text-xs"
                  />
                </div>

                {/* Specimen Type */}
                <div>
                  <label className="block text-slate-300 font-bold mb-1">Specimen Type</label>
                  <input
                    type="text"
                    value={serviceFormData.specimen_type}
                    onChange={(e) => setServiceFormData({ ...serviceFormData, specimen_type: e.target.value })}
                    placeholder="Blood (3 ml), EDTA"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white font-medium text-xs"
                  />
                </div>
              </div>

              {/* Patient Preparation */}
              <div>
                <label className="block text-slate-300 font-bold mb-1">Patient Preparation Instructions</label>
                <input
                  type="text"
                  value={serviceFormData.patient_preparation}
                  onChange={(e) => setServiceFormData({ ...serviceFormData, patient_preparation: e.target.value })}
                  placeholder="e.g. 10-12 hours overnight fasting required"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white font-medium text-xs"
                />
              </div>

              {/* Checkboxes: Home Collection, Centre Visit, Active Status */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3 bg-slate-950 rounded-2xl border border-slate-800">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={serviceFormData.home_collection_available}
                    onChange={(e) => setServiceFormData({ ...serviceFormData, home_collection_available: e.target.checked })}
                    className="rounded text-purple-600 focus:ring-purple-500 w-4 h-4"
                  />
                  <span className="text-xs font-bold text-slate-200">Home Collection Available</span>
                </label>

                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={serviceFormData.centre_visit_required}
                    onChange={(e) => setServiceFormData({ ...serviceFormData, centre_visit_required: e.target.checked })}
                    className="rounded text-purple-600 focus:ring-purple-500 w-4 h-4"
                  />
                  <span className="text-xs font-bold text-slate-200">Centre Visit Required</span>
                </label>

                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={serviceFormData.active}
                    onChange={(e) => setServiceFormData({ ...serviceFormData, active: e.target.checked })}
                    className="rounded text-emerald-500 focus:ring-emerald-500 w-4 h-4"
                  />
                  <span className="text-xs font-extrabold text-emerald-400">Service Active</span>
                </label>
              </div>

              {/* Description */}
              <div>
                <label className="block text-slate-300 font-bold mb-1">Description</label>
                <textarea
                  rows="3"
                  value={serviceFormData.description}
                  onChange={(e) => setServiceFormData({ ...serviceFormData, description: e.target.value })}
                  placeholder="Detailed description of the lab test or health package..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white font-medium text-xs focus:outline-none"
                />
              </div>

              {/* Form Footer Actions */}
              <div className="p-4 bg-slate-950 border-t border-slate-800 flex justify-end gap-3 pt-4">
                <button
                  type="button"
                  onClick={() => setIsServiceModalOpen(false)}
                  className="px-4 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs rounded-xl transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 bg-purple-600 hover:bg-purple-700 text-white font-extrabold text-xs rounded-xl shadow-md transition-colors cursor-pointer"
                >
                  {editingService ? 'Save Service Changes' : 'Create Service Record'}
                </button>
              </div>

            </form>
          </div>
        </div>
      )}

      {/* DEACTIVATE SERVICE CONFIRMATION MODAL */}
      {deactivateConfirmService && (
        <div className="fixed inset-0 z-[250000] bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-rose-800/60 rounded-3xl p-6 w-full max-w-md space-y-4 shadow-2xl text-left">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="text-base font-black text-white flex items-center gap-2">
                <AlertCircle className="w-5 h-5 text-rose-400" />
                <span>{deactivateConfirmService.active ? 'Deactivate Service' : 'Activate Service'}</span>
              </h3>
              <button onClick={() => setDeactivateConfirmService(null)} className="text-slate-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-3 bg-slate-950 rounded-2xl border border-slate-800 text-xs text-slate-300 space-y-1">
              <p>Service: <strong className="text-white font-bold">{deactivateConfirmService.service_name}</strong></p>
              <p>Code: <span className="text-purple-300 font-mono">{deactivateConfirmService.service_code || deactivateConfirmService.slug}</span></p>
              <p>Current Status: <span className={deactivateConfirmService.active ? "text-emerald-400 font-bold" : "text-rose-400 font-bold"}>{deactivateConfirmService.active ? 'ACTIVE' : 'INACTIVE'}</span></p>
            </div>

            <p className="text-xs text-slate-300">
              {deactivateConfirmService.active
                ? 'Deactivating this service will hide it from the public catalog while preserving all historical checkout and order records.'
                : 'Reactivating this service will make it visible to public website visitors and checkout immediately.'}
            </p>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-800">
              <button
                type="button"
                onClick={() => setDeactivateConfirmService(null)}
                className="px-4 py-2 bg-slate-800 text-slate-300 font-bold text-xs rounded-xl cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isDeactivatingService}
                onClick={handleConfirmToggleServiceStatus}
                className={`px-5 py-2 font-black text-xs rounded-xl cursor-pointer shadow-md transition-colors ${
                  deactivateConfirmService.active ? 'bg-rose-600 hover:bg-rose-700 text-white' : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                }`}
              >
                {isDeactivatingService ? 'Updating...' : deactivateConfirmService.active ? 'Confirm Deactivation' : 'Confirm Activation'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ADD / EDIT CATEGORY MODAL */}
      {isCategoryModalOpen && (
        <div className="fixed inset-0 z-[100000] flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-xs animate-in fade-in duration-200 overflow-y-auto">
          <div className="w-full max-w-lg bg-slate-900 border border-purple-500/40 rounded-3xl shadow-2xl overflow-hidden text-left space-y-0 my-8">
            
            {/* Modal Header */}
            <div className="p-5 bg-gradient-to-r from-purple-950 to-slate-900 border-b border-purple-800/40 flex items-center justify-between text-white">
              <div className="flex items-center gap-3">
                <FolderTree className="w-6 h-6 text-purple-400" />
                <div>
                  <h3 className="text-lg font-black text-white">{editingCategory ? `Edit Category: ${editingCategory.name}` : 'Add New Category'}</h3>
                  <p className="text-xs text-purple-300 font-medium">Persisted directly to production <code className="font-mono">public.categories</code></p>
                </div>
              </div>
              <button onClick={() => setIsCategoryModalOpen(false)} className="p-1 text-slate-400 hover:text-white rounded-lg cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Form */}
            <form onSubmit={handleSaveCategory} className="p-6 space-y-4 text-xs">
              
              <div>
                <label className="block text-slate-300 font-bold mb-1">Category Name *</label>
                <input
                  type="text"
                  required
                  value={categoryFormData.name}
                  onChange={(e) => {
                    const val = e.target.value;
                    setCategoryFormData((prev) => ({
                      ...prev,
                      name: val,
                      slug: editingCategory ? prev.slug : val.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '')
                    }));
                  }}
                  placeholder="e.g. Teleconsultation & Nursing"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white font-bold text-xs focus:outline-none focus:ring-1 focus:ring-purple-500"
                />
              </div>

              <div>
                <label className="block text-slate-300 font-bold mb-1">URL Slug (Unique Identifier) *</label>
                <input
                  type="text"
                  required
                  value={categoryFormData.slug}
                  onChange={(e) => setCategoryFormData({ ...categoryFormData, slug: e.target.value.toLowerCase().trim() })}
                  placeholder="teleconsultation-nursing"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-purple-300 font-mono text-xs focus:outline-none focus:ring-1 focus:ring-purple-500"
                />
                {editingCategory && (
                  <p className="text-[10px] text-amber-400 font-medium mt-1">
                    ⚠️ Note: Changing an existing category slug may alter URLs and filters referencing this category.
                  </p>
                )}
              </div>

              <div>
                <label className="block text-slate-300 font-bold mb-1">Description</label>
                <textarea
                  rows="3"
                  value={categoryFormData.description}
                  onChange={(e) => setCategoryFormData({ ...categoryFormData, description: e.target.value })}
                  placeholder="Short description of services offered under this category..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white font-medium text-xs focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-300 font-bold mb-1">Icon Name</label>
                  <input
                    type="text"
                    value={categoryFormData.icon}
                    onChange={(e) => setCategoryFormData({ ...categoryFormData, icon: e.target.value })}
                    placeholder="e.g. FlaskConical, Scan, Home"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white font-mono text-xs"
                  />
                </div>

                <div>
                  <label className="block text-slate-300 font-bold mb-1">Display Order</label>
                  <input
                    type="number"
                    min="0"
                    value={categoryFormData.display_order}
                    onChange={(e) => setCategoryFormData({ ...categoryFormData, display_order: e.target.value })}
                    placeholder="1"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white font-bold text-xs"
                  />
                </div>
              </div>

              <div className="flex items-center gap-2 pt-2">
                <input
                  type="checkbox"
                  id="cat_active_toggle"
                  checked={categoryFormData.active}
                  onChange={(e) => setCategoryFormData({ ...categoryFormData, active: e.target.checked })}
                  className="w-4 h-4 rounded text-emerald-500 focus:ring-emerald-500"
                />
                <label htmlFor="cat_active_toggle" className="text-slate-200 font-extrabold">Category Active for Public Browsing</label>
              </div>

              {/* Form Footer Actions */}
              <div className="p-4 bg-slate-950 border-t border-slate-800 flex justify-end gap-3 pt-4">
                <button
                  type="button"
                  onClick={() => setIsCategoryModalOpen(false)}
                  className="px-4 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs rounded-xl transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 bg-purple-600 hover:bg-purple-700 text-white font-extrabold text-xs rounded-xl shadow-md transition-colors cursor-pointer"
                >
                  {editingCategory ? 'Save Category Changes' : 'Create Category'}
                </button>
              </div>

            </form>
          </div>
        </div>
      )}

      {/* DEACTIVATE CATEGORY CONFIRMATION MODAL */}
      {deactivateConfirmCategory && (
        <div className="fixed inset-0 z-[250000] bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-rose-800/60 rounded-3xl p-6 w-full max-w-md space-y-4 shadow-2xl text-left">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="text-base font-black text-white flex items-center gap-2">
                <AlertCircle className="w-5 h-5 text-rose-400" />
                <span>{deactivateConfirmCategory.active !== false ? 'Deactivate Category' : 'Activate Category'}</span>
              </h3>
              <button onClick={() => setDeactivateConfirmCategory(null)} className="text-slate-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-3 bg-slate-950 rounded-2xl border border-slate-800 text-xs text-slate-300 space-y-1">
              <p>Category: <strong className="text-white font-bold">{deactivateConfirmCategory.name}</strong></p>
              <p>Slug: <span className="text-purple-300 font-mono">{deactivateConfirmCategory.slug || deactivateConfirmCategory.id}</span></p>
              <p>Current Status: <span className={deactivateConfirmCategory.active !== false ? "text-emerald-400 font-bold" : "text-rose-400 font-bold"}>{deactivateConfirmCategory.active !== false ? 'ACTIVE' : 'INACTIVE'}</span></p>
            </div>

            <p className="text-xs text-slate-300">
              {deactivateConfirmCategory.active !== false
                ? 'Deactivating this category hides it from public category browsing. Services, historical orders, and pricing remain intact.'
                : 'Reactivating this category will make it visible to public website visitors immediately.'}
            </p>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-800">
              <button
                type="button"
                onClick={() => setDeactivateConfirmCategory(null)}
                className="px-4 py-2 bg-slate-800 text-slate-300 font-bold text-xs rounded-xl cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isDeactivatingCategory}
                onClick={handleConfirmToggleCategoryStatus}
                className={`px-5 py-2 font-black text-xs rounded-xl cursor-pointer shadow-md transition-colors ${
                  deactivateConfirmCategory.active !== false ? 'bg-rose-600 hover:bg-rose-700 text-white' : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                }`}
              >
                {isDeactivatingCategory ? 'Updating...' : deactivateConfirmCategory.active !== false ? 'Confirm Deactivation' : 'Confirm Activation'}
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}

class AdminErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    console.error("Admin Dashboard rendering error caught by ErrorBoundary:", error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-slate-900 border border-slate-800 rounded-3xl p-6 text-center space-y-4 shadow-2xl">
            <div className="w-12 h-12 bg-rose-950 border border-rose-800 rounded-2xl flex items-center justify-center mx-auto text-rose-400">
              <AlertCircle className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-lg font-black text-white">Ops Control Runtime Exception</h3>
              <p className="text-xs text-slate-400 mt-1">
                A non-fatal interface rendering error occurred while updating the telemetry view.
              </p>
            </div>
            {this.state.error?.message && (
              <div className="p-3 bg-slate-950 rounded-xl text-left border border-slate-800 font-mono text-[11px] text-rose-300 break-words">
                {this.state.error.message}
              </div>
            )}
            <button
              onClick={() => {
                this.setState({ hasError: false, error: null });
                window.location.reload();
              }}
              className="w-full py-3 bg-purple-600 hover:bg-purple-700 text-white font-black text-xs rounded-xl transition-colors cursor-pointer shadow-lg shadow-purple-900/30"
            >
              Reload Admin Control Center
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function AdminDashboardPageWithErrorBoundary() {
  return (
    <AdminErrorBoundary>
      <AdminDashboardPage />
    </AdminErrorBoundary>
  );
}
