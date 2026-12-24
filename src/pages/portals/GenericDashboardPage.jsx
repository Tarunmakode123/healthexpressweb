import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate, Link, useSearchParams } from 'react-router-dom';
import { 
  User, Phone, ShieldCheck, Calendar, FileText, ShoppingBag, 
  HelpCircle, LogOut, ArrowRight, Activity, PlusCircle, CheckCircle2,
  Clock, Coins, RefreshCw, MessageSquare, ExternalLink, Filter, ChevronDown,
  Sparkles, CreditCard, Eye, Calculator, Globe, Hospital, Compass, ChevronRight, Settings,
  Zap, ArrowUpRight, Check, AlertCircle, Folder, UploadCloud, Download, Share2, Search,
  FileCheck, X, HardDrive, Headphones, PhoneCall, Stethoscope, Shield, Bookmark, Gift, Trash2, MapPin, Bell
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useCart } from '../../context/CartContext';
import { openWhatsApp, DEFAULT_MESSAGES } from '../../utils/whatsapp';
import { getMemberOverview, buildUnifiedTimelineStream, formatTimelineDateGroup, formatTimelineTimeIST } from '../../services/memberDashboardService';
import { classifyMemberActivity } from '../../services/memberActivityClassifier';
import { validatePrescriptionFile } from '../../services/prescriptionService';
import { fetchWalletSettings, DEFAULT_WALLET_SETTINGS } from '../../services/walletService';
import { subscribeUserDashboard, unsubscribeChannel } from '../../services/realtimeService';
import NotificationCenter from '../../components/notifications/NotificationCenter';
import CancelRefundModal from '../../components/orders/CancelRefundModal';
import RescheduleSlotModal from '../../components/orders/RescheduleSlotModal';
import SavedProfilesManager from '../../components/dashboard/SavedProfilesManager';
import PersonalInfoPanel from '../../components/dashboard/PersonalInfoPanel';
import HealthProfilePanel from '../../components/dashboard/HealthProfilePanel';
import {
  PreferencesPanel,
  PrivacyAndConsentPanel,
  HealthCoinsReferralPanel,
  PaymentMethodsPanel,
} from '../../components/dashboard/PreferencesAndConsentPanel';
import { fetchPatientProfileBundle } from '../../services/patientProfileService';
import { fetchFamilyMembers } from '../../services/savedProfilesService';
import { fetchUserRefundRequests } from '../../services/refundService';
import { getOrderRefundEligibility, formatRefundStatusBadge } from '../../utils/refundHelpers';
import { getOrderRescheduleEligibility } from '../../utils/rescheduleHelpers';
import { openPrintableOrderInvoice } from '../../utils/invoiceGenerator';
import { fetchUserPrescriptionQuotes, markPrescriptionQuoteStatus } from '../../services/prescriptionQuoteService';
import {
  fetchUserNotifications,
  markNotificationRead,
  markAllUserNotificationsRead,
  subscribeUserNotifications,
} from '../../services/notificationService';
import {
  registerDeviceForPushNotifications,
  getWebNotificationPermissionState
} from '../../services/pushNotificationService';

export default function GenericDashboardPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user, session, logout, isLoading: isAuthLoading } = useAuth();
  const { clearCart, addToCart, openCart } = useCart();
  
  // Dashboard Core State
  const [memberData, setMemberData] = useState({
    patient: null,
    orders: [],
    prescriptions: [],
    enquiries: [],
    payments: [],
    events: [],
    walletCoins: 0
  });
  const [isLoadingStats, setIsLoadingStats] = useState(true);
  const hasLoadedOnceRef = useRef(false);

  // Live Wallet Rules Config State (Fetched from Supabase backend)
  const [walletSettings, setWalletSettings] = useState(DEFAULT_WALLET_SETTINGS);
  const [refundRequestsByOrder, setRefundRequestsByOrder] = useState({});
  const [prescriptionQuotesByEnquiry, setPrescriptionQuotesByEnquiry] = useState({});
  const [cancelModalState, setCancelModalState] = useState(null);
  const [rescheduleOrder, setRescheduleOrder] = useState(null);
  const [pushEnabled, setPushEnabled] = useState(() => getWebNotificationPermissionState() === 'granted');

  // Profile Menu Dropdown Toggle
  const [isProfileMenuOpen, setIsProfileMenuOpen] = useState(false);
  const profileMenuRef = useRef(null);

  // Patient Workspace Main Tab State
  const [activeWorkspaceTab, setActiveWorkspaceTab] = useState('orders');
  const [trackedOrder, setTrackedOrder] = useState(null);
  const [familyMembers, setFamilyMembers] = useState([]);
  const [profileBundle, setProfileBundle] = useState({
    patient: null,
    preferences: null,
    consents: {},
    referralCode: 'HE200',
    referralInvites: [],
    medicalRecords: [],
  });

  const loadProfileExtras = useCallback(async () => {
    const uid = session?.user?.id || user?.id;
    if (!uid) return;
    const [bundle, famRes] = await Promise.all([
      fetchPatientProfileBundle(uid),
      fetchFamilyMembers(uid),
    ]);
    if (bundle?.success) setProfileBundle(bundle);
    if (famRes?.success) setFamilyMembers(famRes.members || []);
  }, [session?.user?.id, user?.id]);

  useEffect(() => {
    loadProfileExtras();
  }, [loadProfileExtras]);

  // Notifications State
  const [notificationsList, setNotificationsList] = useState([]);
  const [unreadNotificationsCount, setUnreadNotificationsCount] = useState(0);
  const [isLoadingNotifications, setIsLoadingNotifications] = useState(false);

  // Sync URL ?tab=... parameter
  useEffect(() => {
    const tabParam = searchParams.get('tab');
    const validTabs = [
      'personal', 'health_profile', 'family', 'addresses', 'profiles',
      'orders', 'vault', 'prescriptions', 'activity', 'notifications',
      'coins', 'payments', 'preferences', 'privacy'
    ];
    if (tabParam && validTabs.includes(tabParam)) {
      setActiveWorkspaceTab(tabParam === 'profiles' ? 'addresses' : tabParam);
    }
  }, [searchParams]);

  // Health Vault Records Search & Filter
  const [vaultSearchQuery, setVaultSearchQuery] = useState('');
  const [vaultCategoryFilter, setVaultCategoryFilter] = useState('all');

  // Local Upload Modal State for Health Records
  const [isUploadModalOpen, setIsUploadModalOpen] = useState(false);
  const [uploadCategory, setUploadCategory] = useState('lab_report');
  const [uploadTitle, setUploadTitle] = useState('');
  const [selectedFiles, setSelectedFiles] = useState([]);
  const [uploadError, setUploadError] = useState('');
  const [isUploading, setIsUploading] = useState(false);
  const [isDragOver, setIsDragOver] = useState(false);
  const [customRecords, setCustomRecords] = useState([]);

  // Multi-File Add & Remove Helpers
  const handleAddFiles = (newFileList) => {
    setUploadError('');
    if (!newFileList || newFileList.length === 0) return;

    const validNewFiles = [];
    for (const file of Array.from(newFileList)) {
      const val = validatePrescriptionFile(file);
      if (!val.isValid) {
        setUploadError(`"${file.name}": ${val.error}`);
        return;
      }
      validNewFiles.push(file);
    }

    setSelectedFiles(prev => {
      const existingKeys = new Set(prev.map(f => `${f.name}_${f.size}`));
      const uniqueFiles = validNewFiles.filter(f => !existingKeys.has(`${f.name}_${f.size}`));
      return [...prev, ...uniqueFiles];
    });
  };

  const handleRemoveFile = (indexToRemove) => {
    setUploadError('');
    setSelectedFiles(prev => prev.filter((_, idx) => idx !== indexToRemove));
  };

  // Health Wallet Modal State
  const [isWalletModalOpen, setIsWalletModalOpen] = useState(false);

  // Timeline Filter State: 'all' (Key Milestones) | 'orders' | 'prescriptions' | 'payments' | 'account' | 'website' (Page Visits)
  const [activeTimelineFilter, setActiveTimelineFilter] = useState('all');
  const [timelineVisibleCount, setTimelineVisibleCount] = useState(15);

  // Close profile dropdown when clicking outside
  useEffect(() => {
    function handleClickOutside(e) {
      if (profileMenuRef.current && !profileMenuRef.current.contains(e.target)) {
        setIsProfileMenuOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Listen for global open upload modal event
  useEffect(() => {
    function handleOpenModal(e) {
      const cat = e?.detail?.category || 'lab_report';
      setUploadCategory(cat);
      setSelectedFiles([]);
      setUploadError('');
      setIsUploadModalOpen(true);
    }
    window.addEventListener('open-upload-modal', handleOpenModal);
    return () => window.removeEventListener('open-upload-modal', handleOpenModal);
  }, []);

  // Smart Modal Opener with Category Pre-Selection
  const openModalWithCategory = (cat = 'lab_report') => {
    setUploadCategory(cat);
    setUploadError('');
    setSelectedFiles([]);
    setUploadTitle('');
    setIsUploadModalOpen(true);
  };

  // Load 100% Real Authenticated Member Records & Live Backend Wallet Rules from Supabase
  useEffect(() => {
    let isMounted = true;

    async function loadDashboard() {
      if (isAuthLoading) {
        console.info('[HEALTH FORENSIC] Auth is loading, waiting for session resolution...');
        return;
      }

      if (!hasLoadedOnceRef.current) {
        setIsLoadingStats(true);
      }
      console.info('[HEALTH FORENSIC] DASHBOARD LOADING: START');
      try {
        let activeUserId = session?.user?.id || user?.id;
        if (!activeUserId && isSupabaseConfigured && supabase) {
          const { data: { session: activeSession } } = await supabase.auth.getSession();
          activeUserId = activeSession?.user?.id || activeUserId;
        }

        console.info('[HEALTH FORENSIC] ACTIVE_USER_ID PASSED TO getMemberOverview:', activeUserId || 'none');

        if (!activeUserId) {
          console.warn('[HEALTH FORENSIC] No activeUserId found after session check, waiting for auth...');
          return;
        }

        // Fetch patient dashboard data, wallet settings, refund requests, and Rx quotes in parallel
        const [data, walletConfig, refundRes, rxQuotesRes] = await Promise.all([
          getMemberOverview(activeUserId),
          fetchWalletSettings().catch(() => null),
          fetchUserRefundRequests().catch(() => ({ requests: [] })),
          fetchUserPrescriptionQuotes().catch(() => ({ quotes: [] }))
        ]);

        if (isMounted && Array.isArray(rxQuotesRes?.quotes)) {
          const qMap = {};
          for (const q of rxQuotesRes.quotes) {
            if (q?.enquiry_id && !qMap[q.enquiry_id]) {
              qMap[q.enquiry_id] = q;
            }
          }
          setPrescriptionQuotesByEnquiry(qMap);
        }

        if (isMounted && Array.isArray(refundRes?.requests)) {
          const map = {};
          for (const req of refundRes.requests) {
            if (req?.order_id && !map[req.order_id]) {
              map[req.order_id] = req;
            }
          }
          setRefundRequestsByOrder(map);
        }

        console.info('[HEALTH FORENSIC] GET MEMBER OVERVIEW RETURNED', {
          prescriptionsCount: data?.prescriptions?.length,
          ordersCount: data?.orders?.length,
          enquiriesCount: data?.enquiries?.length,
          eventsCount: data?.events?.length,
          walletCoins: data?.walletCoins
        });

        if (isMounted && data) {
          if (walletConfig?.settings) {
            setWalletSettings(walletConfig.settings);
          }

          console.info('[HEALTH FORENSIC] SETTING MEMBER DATA', {
            prescriptions: data?.prescriptions?.length,
            orders: data?.orders?.length,
            enquiries: data?.enquiries?.length,
            events: data?.events?.length,
            walletCoins: data?.walletCoins
          });

          setMemberData({
            ...data,
            walletCoins: typeof data?.walletCoins === 'number' ? data.walletCoins : 0
          });
        }
      } catch (err) {
        console.error('[HEALTH FORENSIC] Dashboard loading error:', err);
      } finally {
        if (isMounted) {
          hasLoadedOnceRef.current = true;
          setIsLoadingStats(false);
          console.info('[HEALTH FORENSIC] DASHBOARD LOADING: COMPLETE');
        }
      }
    }

    loadDashboard();

    return () => {
      isMounted = false;
    };
  }, [session?.user?.id, user?.id, isAuthLoading]);

  // Auto-sync FCM push token when user is logged in and permission is already granted
  useEffect(() => {
    const uid = session?.user?.id || user?.id;
    if (!uid) return;
    if (getWebNotificationPermissionState() === 'granted') {
      registerDeviceForPushNotifications({
        userId: uid,
        onNavigate: (url) => navigate(url)
      }).then((res) => {
        if (res?.success) setPushEnabled(true);
      });
    }
  }, [session?.user?.id, user?.id, navigate]);

  // REALTIME SYNCHRONIZATION: Subscribe user to live updates on their orders & prescriptions
  useEffect(() => {
    const userId = session?.user?.id || user?.id;
    if (!userId) return;

    const channel = subscribeUserDashboard({
      userId,
      onOrderChange: ({ eventType, record }) => {
        if (!record || !record.id) return;
        setMemberData((prev) => {
          const existingOrders = prev.orders || [];
          const exists = existingOrders.some((o) => o.id === record.id);
          const updatedOrders = exists
            ? existingOrders.map((o) => (o.id === record.id ? { ...o, ...record } : o))
            : [record, ...existingOrders];
          return { ...prev, orders: updatedOrders };
        });
      },
      onPrescriptionChange: ({ eventType, record }) => {
        if (!record || !record.id) return;
        setMemberData((prev) => {
          const existingPrescriptions = prev.prescriptions || [];
          const exists = existingPrescriptions.some((p) => p.id === record.id);
          const updatedPrescriptions = exists
            ? existingPrescriptions.map((p) => (p.id === record.id ? { ...p, ...record } : p))
            : [record, ...existingPrescriptions];
          return { ...prev, prescriptions: updatedPrescriptions };
        });
      }
    });

    return () => {
      if (channel) {
        unsubscribeChannel(channel);
      }
    };
  }, [session?.user?.id, user?.id]);

  // Load & Subscribe to User Notifications (Type 1 Action + Type 2 Broadcast)
  const loadNotifications = useCallback(async () => {
    const userId = session?.user?.id || user?.id;
    if (!userId) return;
    setIsLoadingNotifications(true);
    try {
      const { notifications, unreadCount } = await fetchUserNotifications(userId);
      setNotificationsList(notifications);
      setUnreadNotificationsCount(unreadCount);
    } catch (err) {
      console.error('Failed to load notifications:', err);
    } finally {
      setIsLoadingNotifications(false);
    }
  }, [session?.user?.id, user?.id]);

  useEffect(() => {
    const userId = session?.user?.id || user?.id;
    if (!userId) return;
    loadNotifications();
    const notifChannel = subscribeUserNotifications(userId, () => {
      loadNotifications();
    });
    return () => {
      if (notifChannel) {
        unsubscribeChannel(notifChannel);
      }
    };
  }, [session?.user?.id, user?.id, loadNotifications]);

  const handleMarkNotificationRead = async (item) => {
    const userId = session?.user?.id || user?.id;
    if (!userId || !item || item.is_read) return;
    setNotificationsList((prev) =>
      prev.map((n) => (n.id === item.id && n.source === item.source ? { ...n, is_read: true } : n))
    );
    setUnreadNotificationsCount((prev) => Math.max(0, prev - 1));
    try {
      await markNotificationRead(userId, item);
    } catch (err) {
      console.error('Failed to mark notification read:', err);
      loadNotifications();
    }
  };

  const handleMarkAllNotificationsRead = async () => {
    setNotificationsList((prev) => prev.map((n) => ({ ...n, is_read: true })));
    setUnreadNotificationsCount(0);
    try {
      await markAllUserNotificationsRead();
    } catch (err) {
      console.error('Failed to mark all notifications read:', err);
      loadNotifications();
    }
  };

  // React State Observer
  useEffect(() => {
    console.info('[HEALTH FORENSIC] MEMBER DATA STATE', {
      prescriptions: memberData?.prescriptions?.length,
      orders: memberData?.orders?.length,
      enquiries: memberData?.enquiries?.length,
      events: memberData?.events?.length,
      walletCoins: memberData?.walletCoins
    });
  }, [memberData]);

  const handleLogout = async () => {
    try {
      await logout();
      navigate('/auth', { replace: true });
    } catch (e) {
      console.error('Logout error:', e);
    }
  };

  // Build Unified Prescriptions list (Combines Prescriptions + Care Review Enquiries)
  const allPrescriptionRecords = [
    ...memberData.prescriptions,
    // Include any enquiries that don't already have an explicit matching prescription object
    ...memberData.enquiries
      .filter(enq => !memberData.prescriptions.some(p => p.enquiry_id === enq.id || p.enquiries?.enquiry_code === enq.enquiry_code))
      .map(enq => ({
        id: enq.id || `enq-${enq.enquiry_code}`,
        file_name: `Prescription & Care Review (${enq.enquiry_code || 'HE-2026'})`,
        file_path: null,
        file_size: 0,
        created_at: enq.created_at || new Date().toISOString(),
        enquiries: {
          enquiry_code: enq.enquiry_code || 'HE-2026-REVIEW',
          status: enq.status || 'pending_review'
        },
        isEnquiryFallback: true
      }))
  ];

  // Build Unified Health Records list (Combines Prescriptions + Enquiries + Custom Uploaded Vault Documents)
  const healthVaultRecords = [
    ...allPrescriptionRecords.map((rx, idx) => ({
      id: rx.id || `rx-${idx}`,
      title: rx.file_name || `Prescription Record #${idx + 1}`,
      category: 'prescription',
      categoryLabel: rx.enquiries?.enquiry_code ? `Care Review (${rx.enquiries.enquiry_code})` : 'Prescription',
      uploadedAt: rx.created_at || new Date().toISOString(),
      fileSize: rx.file_size ? `${Math.round(rx.file_size / 1024)} KB` : 'PDF / Document',
      status: rx.enquiries?.status ? rx.enquiries.status.replace(/_/g, ' ').toUpperCase() : 'UNDER CARE MANAGER REVIEW',
      publicUrl: rx.public_url || rx.signed_url || null,
      isPrescription: true,
      enquiryCode: rx.enquiries?.enquiry_code || null,
      sourceTag: rx.enquiries?.enquiry_code ? `Care Review (${rx.enquiries.enquiry_code})` : 'Care Review',
      folderLabel: 'Prescriptions',
      uploadedByLabel: 'Uploaded by you'
    })),
    // Include HealthExpress-uploaded diagnostic reports from orders
    ...(memberData.orders || [])
      .filter((ord) => Boolean(ord.report_url))
      .map((ord) => ({
        id: `ord_rep_${ord.id}`,
        title: `Diagnostic Report (${ord.order_code || String(ord.id).slice(0, 8).toUpperCase()})`,
        category: 'reports',
        categoryLabel: 'Reports',
        folderLabel: 'Reports',
        uploadedByLabel: 'Uploaded by HE',
        uploadedAt: ord.updated_at || ord.created_at || new Date().toISOString(),
        fileSize: 'PDF Report',
        status: 'VERIFIED BY LAB',
        publicUrl: ord.report_url,
      })),
    // Include custom uploaded records
    ...customRecords.map((r) => ({
      ...r,
      category: (r.category === 'lab_report' || r.category === 'imaging_scan') ? 'reports' : r.category,
      folderLabel: (r.category === 'lab_report' || r.category === 'imaging_scan') ? 'Reports' : (r.categoryLabel || 'Doctor Notes'),
      uploadedByLabel: 'Uploaded by you',
    }))
  ];

  // Filtered Health Vault Records
  const filteredVaultRecords = healthVaultRecords.filter(record => {
    const normCat = (record.category === 'lab_report' || record.category === 'imaging_scan') ? 'reports' : record.category;
    const matchesCategory = vaultCategoryFilter === 'all' || normCat === vaultCategoryFilter;
    const matchesSearch = !vaultSearchQuery.trim() || 
      record.title.toLowerCase().includes(vaultSearchQuery.toLowerCase()) ||
      record.categoryLabel.toLowerCase().includes(vaultSearchQuery.toLowerCase());
    return matchesCategory && matchesSearch;
  });

  console.info('[HEALTH FORENSIC] HEALTH VAULT DERIVATION', {
    'memberData.prescriptions': memberData?.prescriptions?.length,
    allPrescriptionRecords: allPrescriptionRecords.length,
    healthVaultRecords: healthVaultRecords.length,
    filteredVaultRecords: filteredVaultRecords.length
  });

  console.info('[HEALTH FORENSIC] PRESCRIPTION UI', {
    'memberData.prescriptions.length': memberData?.prescriptions?.length,
    'displayedPrescriptionRecords.length': allPrescriptionRecords.length
  });

  // Build Unified Timeline Stream
  const timelineStream = buildUnifiedTimelineStream({
    events: memberData.events,
    orders: memberData.orders,
    prescriptions: memberData.prescriptions,
    enquiries: memberData.enquiries,
    payments: memberData.payments
  });

  // Filtered Timeline Items (Hide page visit noise from default 'All' milestones view)
  const filteredTimelineItems = timelineStream.allItems.filter(item => {
    if (activeTimelineFilter === 'all') {
      return item.category !== 'website';
    }
    if (activeTimelineFilter === 'website') {
      return item.category === 'website';
    }
    return item.category === activeTimelineFilter;
  });

  const visibleTimelineItems = filteredTimelineItems.slice(0, timelineVisibleCount);

  // Group visible timeline items by Date (in IST)
  const groupedTimelineVisible = {};
  visibleTimelineItems.forEach(item => {
    const groupLabel = formatTimelineDateGroup(item.timestamp);
    if (!groupedTimelineVisible[groupLabel]) {
      groupedTimelineVisible[groupLabel] = [];
    }
    groupedTimelineVisible[groupLabel].push(item);
  });

  const displayName = memberData.patient?.full_name || user?.name || session?.user?.user_metadata?.full_name || null;
  const displayPhone = user?.phone || session?.user?.phone || memberData.patient?.phone_e164 || 'Verified Mobile Number';
  
  // Compute current wallet coins & rupee conversion using live Supabase backend settings
  const coinsPerRupee = walletSettings.coins_per_rupee || 10;
  const currentWalletCoins = typeof memberData?.walletCoins === 'number' ? memberData.walletCoins : 0;
  const rupeesDiscountValue = Math.floor(currentWalletCoins / coinsPerRupee);

  // Handle Document Upload Submission to Health Vault (Multi-file upload support)
  const handleUploadSubmit = (e) => {
    e.preventDefault();
    setUploadError('');

    if (!selectedFiles || selectedFiles.length === 0) {
      setUploadError('Please select at least one file to upload.');
      return;
    }

    // Validate every file individually
    for (const file of selectedFiles) {
      const val = validatePrescriptionFile(file);
      if (!val.isValid) {
        setUploadError(`"${file.name}": ${val.error}`);
        return;
      }
    }

    setIsUploading(true);

    setTimeout(() => {
      try {
        const categoryLabels = {
          lab_report: 'Lab Report',
          prescription: 'Prescription',
          imaging_scan: 'MRI / Scan Report',
          doctor_notes: 'Doctor Consultation Note',
          discharge_summary: 'Discharge Summary',
          other: 'Other'
        };

        const newRecords = selectedFiles.map((file, idx) => {
          let recordTitle = uploadTitle.trim();
          if (recordTitle) {
            if (selectedFiles.length > 1) {
              recordTitle = `${recordTitle} (${idx + 1})`;
            }
          } else {
            recordTitle = file.name;
          }

          return {
            id: `doc-${Date.now()}-${idx}-${Math.random().toString(36).substring(2, 7)}`,
            title: recordTitle,
            category: uploadCategory,
            categoryLabel: categoryLabels[uploadCategory] || 'Medical Record',
            uploadedAt: new Date().toISOString(),
            fileSize: `${Math.round(file.size / 1024)} KB`,
            status: uploadCategory === 'prescription' ? 'Under Care Manager Review' : 'Saved in Vault',
            publicUrl: URL.createObjectURL(file),
            isPrescription: uploadCategory === 'prescription',
            storageReference: file.name
          };
        });

        setCustomRecords(prev => [...newRecords, ...prev]);
        setIsUploading(false);
        setIsUploadModalOpen(false);
        setSelectedFiles([]);
        setUploadTitle('');
        setUploadCategory('lab_report');

        // Auto-switch to vault or prescription tab
        if (uploadCategory === 'prescription') {
          setActiveWorkspaceTab('prescriptions');
        } else {
          setActiveWorkspaceTab('vault');
        }
      } catch (err) {
        console.error('Upload submit exception:', err);
        setUploadError(`Upload failed: ${err.message || 'Error processing files.'}`);
        setIsUploading(false);
      }
    }, 400);
  };

  // Quick CTA Dispatcher
  const handleCTAAction = (actionType) => {
    if (actionType === 'open_upload_modal') {
      openModalWithCategory('lab_report');
    } else if (actionType === 'open_rx_modal') {
      openModalWithCategory('prescription');
    } else if (actionType === 'navigate_services') {
      navigate('/services');
    } else if (actionType === 'switch_vault') {
      setActiveWorkspaceTab('vault');
    } else if (actionType === 'switch_orders') {
      setActiveWorkspaceTab('orders');
    } else if (actionType === 'switch_prescriptions') {
      setActiveWorkspaceTab('prescriptions');
    } else if (actionType === 'open_whatsapp') {
      openWhatsApp(DEFAULT_MESSAGES.general);
    }
  };

  if (isAuthLoading || isLoadingStats) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4 bg-slate-50 text-purple-900 font-sans">
        <div className="flex flex-col items-center gap-3">
          <RefreshCw className="w-8 h-8 animate-spin text-purple-600" />
          <span className="text-xs font-extrabold tracking-wide">Loading Health Express Patient Portal...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-100 text-slate-900 flex flex-col font-sans selection:bg-purple-100 selection:text-purple-900">
      
      {/* 1. DEDICATED MEMBER DASHBOARD HEADER */}
      <header className="bg-slate-900 text-white border-b border-slate-800 sticky top-0 z-40 shadow-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          
          {/* Left Side: Brand Logo & Website Link */}
          <div className="flex items-center gap-6">
            <Link 
              to="/dashboard" 
              className="flex items-center gap-3 group hover:opacity-95 transition-opacity"
            >
              <img 
                src="/logo.png" 
                alt="Health Express - Everything Health Fast Tracked" 
                className="h-9 sm:h-10 w-auto object-contain bg-white px-2.5 py-1 rounded-xl shadow-md border border-purple-100 group-hover:scale-[1.02] transition-transform" 
              />
              <span className="bg-purple-800/90 text-purple-200 text-[10px] uppercase font-extrabold tracking-wider px-2.5 py-1 rounded-full border border-purple-700/80 shadow-xs">
                Patient Portal
              </span>
            </Link>

            <div className="hidden md:block w-px h-5 bg-slate-800" />

            <Link
              to="/services"
              className="flex items-center gap-2 px-3.5 sm:px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-extrabold text-xs shadow-md shadow-purple-600/30 transition-all cursor-pointer active:scale-95 shrink-0"
            >
              <ShoppingBag className="w-3.5 h-3.5 text-purple-200" />
              <span>Book Services →</span>
            </Link>
          </div>

          {/* Right Side: Authenticated Member Account Dropdown */}
          <div className="relative" ref={profileMenuRef}>
            <button
              onClick={() => setIsProfileMenuOpen(!isProfileMenuOpen)}
              className="flex items-center gap-3 p-1.5 pr-3 rounded-2xl bg-slate-800/80 hover:bg-slate-800 border border-slate-700/80 transition-all cursor-pointer"
            >
              <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-purple-600 to-indigo-700 flex items-center justify-center font-black text-white text-xs shadow-inner">
                {displayName ? displayName.charAt(0).toUpperCase() : <User className="w-4 h-4 text-white" />}
              </div>

              <div className="text-left hidden sm:block">
                <div className="text-xs font-bold text-white leading-tight">{displayName || 'My Account'}</div>
                <div className="text-[10px] font-semibold text-purple-300 leading-tight">Verified Patient</div>
              </div>

              <ChevronDown className={`w-4 h-4 text-slate-400 transition-transform ${isProfileMenuOpen ? 'rotate-180' : ''}`} />
            </button>

            {/* Dropdown Menu */}
            {isProfileMenuOpen && (
              <div className="absolute right-0 mt-2 w-56 rounded-2xl bg-white text-slate-900 border border-slate-200 shadow-2xl py-2 z-50 animate-in fade-in slide-in-from-top-2">
                <div className="px-4 py-2 border-b border-slate-100 sm:hidden">
                  <p className="text-xs font-bold text-slate-900">{displayName || 'My Account'}</p>
                  <p className="text-[11px] text-slate-500 font-mono">{displayPhone}</p>
                </div>

                <div className="py-1">
                  <button
                    onClick={() => { setIsProfileMenuOpen(false); setIsWalletModalOpen(true); }}
                    className="w-full text-left px-4 py-2 text-xs font-semibold hover:bg-amber-50 text-slate-700 hover:text-amber-900 flex items-center gap-2.5"
                  >
                    <Coins className="w-4 h-4 text-amber-600" />
                    <span>My Health Wallet ({currentWalletCoins.toLocaleString('en-IN')} Coins)</span>
                  </button>

                  <button
                    onClick={() => { setIsProfileMenuOpen(false); setActiveWorkspaceTab('vault'); }}
                    className="w-full text-left px-4 py-2 text-xs font-semibold hover:bg-purple-50 text-slate-700 hover:text-purple-900 flex items-center gap-2.5"
                  >
                    <Folder className="w-4 h-4 text-purple-600" />
                    <span>My Health Vault ({healthVaultRecords.length})</span>
                  </button>

                  <button
                    onClick={() => { setIsProfileMenuOpen(false); setActiveWorkspaceTab('orders'); }}
                    className="w-full text-left px-4 py-2 text-xs font-semibold hover:bg-purple-50 text-slate-700 hover:text-purple-900 flex items-center gap-2.5"
                  >
                    <ShoppingBag className="w-4 h-4 text-emerald-600" />
                    <span>My Orders ({memberData.orders.length})</span>
                  </button>

                  <button
                    onClick={() => { setIsProfileMenuOpen(false); setActiveWorkspaceTab('prescriptions'); }}
                    className="w-full text-left px-4 py-2 text-xs font-semibold hover:bg-purple-50 text-slate-700 hover:text-purple-900 flex items-center gap-2.5"
                  >
                    <FileText className="w-4 h-4 text-purple-600" />
                    <span>My Prescriptions ({memberData.prescriptions.length})</span>
                  </button>

                  <button
                    onClick={() => { setIsProfileMenuOpen(false); setActiveWorkspaceTab('activity'); }}
                    className="w-full text-left px-4 py-2 text-xs font-semibold hover:bg-purple-50 text-slate-700 hover:text-purple-900 flex items-center gap-2.5"
                  >
                    <Activity className="w-4 h-4 text-sky-600" />
                    <span>Activity Audit Log</span>
                  </button>

                  <a
                    href="/"
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => setIsProfileMenuOpen(false)}
                    className="w-full text-left px-4 py-2 text-xs font-semibold hover:bg-purple-50 text-slate-700 hover:text-purple-900 flex items-center gap-2.5 md:hidden"
                  >
                    <ExternalLink className="w-4 h-4 text-slate-500" />
                    <span>Visit Website</span>
                  </a>
                </div>

                <div className="border-t border-slate-100 pt-1">
                  <button
                    onClick={handleLogout}
                    className="w-full text-left px-4 py-2 text-xs font-bold text-rose-600 hover:bg-rose-50 flex items-center gap-2.5 cursor-pointer"
                  >
                    <LogOut className="w-4 h-4 text-rose-600" />
                    <span>Logout Account</span>
                  </button>
                </div>
              </div>
            )}
          </div>

        </div>
      </header>

      {/* MAIN PATIENT PORTAL BODY */}
      <main className="flex-1 max-w-7xl w-full mx-auto py-6 px-4 sm:px-6 lg:px-8 space-y-6">
        
        {/* 2. COMPACT APPLICATION PATIENT IDENTITY BAR */}
        <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-sm space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-purple-700 to-indigo-900 text-white font-black text-xl flex items-center justify-center shadow-md shrink-0">
                {displayName ? displayName.charAt(0).toUpperCase() : <User className="w-7 h-7 text-white" />}
              </div>
              <div className="space-y-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <h1 className="text-lg sm:text-xl font-black text-slate-900 tracking-tight">
                    {displayName || 'Verified Member'}
                  </h1>
                </div>

                <p className="text-xs text-slate-500 font-mono flex flex-wrap items-center gap-2 sm:gap-3">
                  <span>Phone: {displayPhone}</span>
                  <span>•</span>
                  <span>Account ID: {session?.user?.id ? session.user.id.slice(0, 8).toUpperCase() : 'HE-PATIENT'}</span>
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                setActiveWorkspaceTab('personal');
                setSearchParams({ tab: 'personal' });
              }}
              className="px-4 py-2 rounded-xl border border-purple-200 bg-purple-50 hover:bg-purple-100 text-purple-900 text-xs font-extrabold cursor-pointer self-start sm:self-auto"
            >
              Edit Profile
            </button>
          </div>

          {/* Latest Appointment Live Tracking Strip right under user's name */}
          {memberData.orders.length > 0 && (() => {
            const latestOrd = memberData.orders[0];
            const latestCode = latestOrd.order_code || (latestOrd.id ? `HE-ORD-${String(latestOrd.id).slice(0, 8).toUpperCase()}` : 'ORDER');
            const latestStatus = latestOrd.report_url ? 'Report Ready' : (latestOrd.order_status || latestOrd.status || 'PENDING');
            return (
              <div className="p-3.5 rounded-2xl bg-purple-50/80 border border-purple-200/80 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse shrink-0" />
                  <span className="font-bold text-slate-800 truncate">
                    Latest Appointment: <span className="text-purple-900">{latestCode}</span> • <span className="uppercase">{latestStatus}</span>
                    {latestOrd.scheduled_date ? ` • ${latestOrd.scheduled_date}` : ''}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setTrackedOrder(latestOrd);
                    setActiveWorkspaceTab('orders');
                    setSearchParams({ tab: 'orders' });
                  }}
                  className="px-3 py-1.5 rounded-lg bg-purple-900 hover:bg-purple-800 text-white text-[11px] font-bold cursor-pointer shrink-0"
                >
                  Track Status →
                </button>
              </div>
            );
          })()}
        </div>

        {/* 3. TWO-PANEL SWIGGY-STYLE WORKSPACE (LEFT SIDEBAR + RIGHT CONTENT) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start min-w-0">

          {/* LEFT VERTICAL SIDEBAR NAVIGATION (lg:col-span-3) */}
          <aside className="lg:col-span-3 bg-white rounded-3xl p-3 border border-slate-200 shadow-sm lg:sticky lg:top-20 space-y-1">
            {[
              { id: 'personal', label: 'Personal Information', sub: 'Your basic details', icon: User },
              { id: 'health_profile', label: 'Health Profile', sub: 'Medical history & details', icon: Activity },
              { id: 'family', label: 'My Family', sub: 'Manage family profiles', icon: ShieldCheck, badge: familyMembers.length || null },
              { id: 'addresses', label: 'My Addresses', sub: 'Home & service locations', icon: MapPin },
              { id: 'orders', label: 'My Orders & Activity', sub: 'Bookings & appointments', icon: ShoppingBag, badge: memberData.orders.length || null },
              { id: 'vault', label: 'Medical Records', sub: 'Reports & prescriptions', icon: Folder, badge: healthVaultRecords.length || null },
              { id: 'notifications', label: 'Notifications', sub: 'Updates & reminders', icon: Bell, badge: unreadNotificationsCount || null },
              { id: 'coins', label: 'Health Coins & Invite', sub: 'Get 200 coins per invite', icon: Gift },
              { id: 'payments', label: 'Payment Methods', sub: 'UPI & transactions', icon: CreditCard },
              { id: 'preferences', label: 'Preferences', sub: 'Language & alerts', icon: Settings },
              { id: 'privacy', label: 'Privacy & Consent', sub: 'Data access & permissions', icon: Shield },
              { id: 'activity', label: 'Activity Audit', sub: 'Account timeline', icon: Clock },
            ].map((item) => {
              const Icon = item.icon;
              const isActive = activeWorkspaceTab === item.id || (item.id === 'vault' && activeWorkspaceTab === 'prescriptions');
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setActiveWorkspaceTab(item.id);
                    setSearchParams({ tab: item.id });
                  }}
                  className={`w-full px-3.5 py-2.5 rounded-2xl text-left transition-all cursor-pointer flex items-center justify-between gap-2 ${
                    isActive
                      ? 'bg-purple-900 text-white shadow-xs'
                      : 'text-slate-700 hover:bg-purple-50 hover:text-purple-950'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-purple-200' : 'text-purple-700'}`} />
                    <div className="min-w-0">
                      <div className="text-xs font-extrabold truncate">{item.label}</div>
                      <div className={`text-[10px] truncate ${isActive ? 'text-purple-200' : 'text-slate-400'}`}>{item.sub}</div>
                    </div>
                  </div>
                  {item.badge ? (
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-black shrink-0 ${
                      isActive ? 'bg-purple-800 text-purple-100' : 'bg-purple-100 text-purple-800'
                    }`}>
                      {item.badge > 99 ? '99+' : item.badge}
                    </span>
                  ) : (
                    <ChevronRight className={`w-3.5 h-3.5 shrink-0 ${isActive ? 'text-purple-200' : 'text-slate-300'}`} />
                  )}
                </button>
              );
            })}
          </aside>

          {/* RIGHT CONTENT PANEL (lg:col-span-9) */}
          <div className="lg:col-span-9 space-y-6 min-w-0">

            {/* TAB VIEW 1: HEALTH RECORDS & MEDICAL VAULT */}
            {activeWorkspaceTab === 'vault' && (
              <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-sm space-y-6 min-w-0">
                
                {/* Vault Header Bar */}
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-100 pb-4">
                  <div>
                    <h2 className="text-base font-black text-slate-900 flex items-center gap-2">
                      <HardDrive className="w-5 h-5 text-purple-700" />
                      <span>My Health Locker & Medical Records</span>
                    </h2>
                    <p className="text-xs text-slate-500 font-medium">
                      Safely maintain doctor prescriptions, lab test reports, MRI/CT scans, and medical notes under your authenticated profile.
                    </p>
                  </div>

                  <button
                    onClick={() => openModalWithCategory('lab_report')}
                    className="px-4 py-2 rounded-xl bg-purple-700 hover:bg-purple-800 text-white font-extrabold text-xs shadow-xs transition-all cursor-pointer flex items-center justify-center gap-1.5 shrink-0"
                  >
                    <PlusCircle className="w-4 h-4" />
                    <span>Upload Document</span>
                  </button>
                </div>

                {/* Search & Category Filter Bar */}
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
                  {/* Search Input */}
                  <div className="relative flex-1">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      placeholder="Search medical records..."
                      value={vaultSearchQuery}
                      onChange={(e) => setVaultSearchQuery(e.target.value)}
                      className="w-full pl-9 pr-4 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-purple-600 focus:bg-white transition-all"
                    />
                  </div>

                  {/* Category Filter Pills (Merged Reports = Lab Reports + Scans) */}
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {[
                      { id: 'all', label: 'All Records' },
                      { id: 'reports', label: 'Reports' },
                      { id: 'prescription', label: 'Prescriptions' },
                      { id: 'doctor_notes', label: 'Doctor Notes' }
                    ].map(c => (
                      <button
                        key={c.id}
                        onClick={() => setVaultCategoryFilter(c.id)}
                        className={`px-3 py-1.5 rounded-xl text-[11px] font-extrabold transition-all cursor-pointer ${
                          vaultCategoryFilter === c.id
                            ? 'bg-purple-700 text-white shadow-xs'
                            : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                        }`}
                      >
                        {c.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Vault Records List */}
                {filteredVaultRecords.length === 0 ? (
                  <div className="p-10 text-center bg-slate-50 rounded-3xl border border-dashed border-slate-300 space-y-3">
                    <Folder className="w-10 h-10 text-slate-400 mx-auto" />
                    <h3 className="text-sm font-black text-slate-800">No medical records found</h3>
                    <p className="text-xs text-slate-500 max-w-sm mx-auto font-medium">
                      Upload doctor prescriptions, lab test PDFs, or hospital reports to maintain your digital health locker.
                    </p>
                    <button
                      onClick={() => openModalWithCategory('lab_report')}
                      className="px-5 py-2.5 rounded-2xl bg-purple-700 hover:bg-purple-800 text-white font-extrabold text-xs shadow-md transition-all cursor-pointer inline-flex items-center gap-2"
                    >
                      <UploadCloud className="w-4 h-4" />
                      <span>Upload Your First Record</span>
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-1 xl:grid-cols-2 gap-4 min-w-0">
                    {filteredVaultRecords.map(record => (
                      <div key={record.id} className="p-4 rounded-2xl bg-slate-50/90 hover:bg-slate-50 border border-slate-200/90 hover:border-purple-200 transition-all space-y-3 flex flex-col justify-between group min-w-0 w-full box-border">
                        
                        <div className="flex items-start justify-between gap-2.5 min-w-0">
                          <div className="flex items-start gap-2.5 min-w-0 flex-1">
                            <div className="w-9 h-9 rounded-xl bg-purple-100 text-purple-700 flex items-center justify-center font-black shrink-0 mt-0.5">
                              {record.category === 'prescription' ? <FileText className="w-4.5 h-4.5" /> : <FileCheck className="w-4.5 h-4.5" />}
                            </div>
                            <div className="space-y-0.5 min-w-0 flex-1">
                              <h4 className="text-xs font-black text-slate-900 group-hover:text-purple-900 transition-colors break-words [overflow-wrap:anywhere] min-w-0 leading-snug">
                                {record.title}
                              </h4>
                              <p className="text-[10px] text-slate-500 font-mono truncate min-w-0">
                                {new Date(record.uploadedAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })} • {record.fileSize}
                              </p>
                            </div>
                          </div>

                          <div className="flex flex-col items-end gap-1 shrink-0">
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold border whitespace-nowrap ${
                              record.category === 'prescription' 
                                ? 'bg-purple-100 text-purple-800 border-purple-200'
                                : 'bg-emerald-100 text-emerald-800 border-emerald-200'
                            }`}>
                              {record.folderLabel || record.categoryLabel}
                            </span>
                            {(record.uploadedByLabel || record.category === 'reports') && (
                              <span className={`px-2 py-0.5 rounded-full text-[9px] font-bold ${
                                record.uploadedByLabel === 'Uploaded by HE'
                                  ? 'bg-indigo-100 text-indigo-800'
                                  : 'bg-slate-200 text-slate-700'
                              }`}>
                                {record.uploadedByLabel || 'Uploaded by you'}
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="pt-2 border-t border-slate-200/60 flex items-center justify-between text-xs gap-2 min-w-0">
                          <span className="text-[10px] font-semibold text-slate-500 flex items-center gap-1 min-w-0 shrink truncate">
                            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" /> <span className="truncate">{record.status}</span>
                          </span>

                          <div className="flex items-center gap-1.5 shrink-0">
                            {record.publicUrl ? (
                              <a
                                href={record.publicUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-slate-700 hover:bg-purple-50 hover:text-purple-900 text-xs font-bold flex items-center gap-1 transition-colors shadow-2xs shrink-0"
                              >
                                <Eye className="w-3.5 h-3.5" />
                                <span>View</span>
                              </a>
                            ) : (
                              <button
                                onClick={() => handleCTAAction('open_whatsapp')}
                                className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-slate-700 hover:bg-purple-50 hover:text-purple-900 text-xs font-bold flex items-center gap-1 transition-colors shadow-2xs shrink-0"
                              >
                                <Share2 className="w-3.5 h-3.5" />
                                <span>Share</span>
                              </button>
                            )}
                          </div>
                        </div>

                      </div>
                    ))}
                  </div>
                )}

              </div>
            )}

            {/* TAB VIEW 2: ORDERS & DIAGNOSTIC BOOKINGS */}
            {activeWorkspaceTab === 'orders' && (
              <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-sm space-y-6">
                <div className="flex items-center justify-between border-b border-slate-100 pb-4">
                  <div>
                    <h3 className="text-sm font-extrabold text-slate-900 uppercase tracking-wider flex items-center gap-2">
                      <ShoppingBag className="w-4 h-4 text-emerald-600" />
                      <span>My Orders & Diagnostic Test Bookings</span>
                    </h3>
                    <p className="text-xs text-slate-500 font-medium">
                      Track sample collection, lab processing status, and download final test reports.
                    </p>
                  </div>

                  <button
                    onClick={() => handleCTAAction('navigate_services')}
                    className="px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-extrabold text-xs shadow-xs transition-all cursor-pointer flex items-center gap-1.5"
                  >
                    <span>Browse Catalog</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                {memberData.orders.length === 0 ? (
                  <div className="p-10 text-center bg-emerald-50/40 rounded-3xl border border-emerald-100 space-y-3">
                    <ShoppingBag className="w-10 h-10 text-emerald-500 mx-auto" />
                    <h4 className="text-sm font-extrabold text-slate-900">No Orders Placed Yet</h4>
                    <p className="text-xs text-slate-600 max-w-sm mx-auto font-medium">
                      Book full body checkup packages or blood tests with free home sample collection.
                    </p>
                    <button
                      onClick={() => handleCTAAction('navigate_services')}
                      className="px-5 py-2.5 rounded-2xl bg-emerald-700 hover:bg-emerald-800 text-white font-extrabold text-xs shadow-md transition-all cursor-pointer inline-flex items-center gap-2"
                    >
                      <ShoppingBag className="w-4 h-4" />
                      <span>Explore Diagnostic Services</span>
                    </button>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {memberData.orders.map((ord, idx) => {
                      const orderCode = ord.order_code || (ord.id ? `HEX-ORD-${String(ord.id).slice(0, 8).toUpperCase()}` : `ORDER-${idx + 1}`);
                      const hasReport = Boolean(ord.report_url);
                      const existingRefund = refundRequestsByOrder[ord.id] || null;
                      const eligibility = getOrderRefundEligibility(ord, null, existingRefund);
                      const rescheduleEligibility = getOrderRescheduleEligibility(ord, null);
                      const refundBadge = existingRefund ? formatRefundStatusBadge(existingRefund.status, existingRefund.refund_type) : null;

                      return (
                        <div key={ord.id || idx} className="p-5 rounded-2xl bg-slate-50 border border-slate-200 space-y-4 hover:border-purple-200 transition-colors">
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div className="flex items-center gap-3">
                              <div className="w-10 h-10 rounded-xl bg-purple-100 text-purple-900 flex items-center justify-center font-black shrink-0">
                                <ShoppingBag className="w-5 h-5" />
                              </div>
                              <div>
                                <div className="flex items-center gap-2 flex-wrap">
                                  <h4 className="text-sm font-black text-slate-900">
                                    {orderCode}
                                  </h4>
                                  <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase ${
                                    ord.payment_status === 'REFUNDED'
                                      ? 'bg-purple-100 text-purple-800'
                                      : ord.payment_status === 'PAID'
                                        ? 'bg-emerald-100 text-emerald-800'
                                        : 'bg-amber-100 text-amber-800'
                                  }`}>
                                    {ord.payment_status === 'REFUNDED' ? 'REFUNDED' : ord.payment_status === 'PAID' ? 'PAID' : 'PAY ON VISIT'}
                                  </span>
                                </div>
                                <p className="text-[11px] text-slate-500 font-medium">
                                  Placed: {new Date(ord.created_at || Date.now()).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                                  {ord.total_amount ? ` • Total: ₹${ord.total_amount}` : ''}
                                </p>
                              </div>
                            </div>

                            <span className={`self-start sm:self-auto px-3 py-1 rounded-full text-xs font-black uppercase tracking-wider ${
                              ord.order_status === 'CANCELLED'
                                ? 'bg-rose-100 text-rose-800'
                                : 'bg-purple-100 text-purple-900'
                            }`}>
                              {hasReport ? 'Report Ready' : (ord.order_status || ord.status || 'Confirmed')}
                            </span>
                          </div>

                          {/* Inline Side-Panel Tracking Status when Track is clicked */}
                          {trackedOrder?.id === ord.id && (
                            <div className="p-4 rounded-2xl bg-purple-50/90 border border-purple-200 space-y-3">
                              <div className="flex items-center justify-between gap-2">
                                <div className="text-xs font-black text-purple-950">
                                  Live Tracking • {orderCode}
                                </div>
                                <Link
                                  to={`/track/${orderCode}`}
                                  className="text-[11px] font-bold text-purple-700 hover:underline inline-flex items-center gap-1"
                                >
                                  <span>Full Map View</span>
                                  <ExternalLink className="w-3 h-3" />
                                </Link>
                              </div>
                              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
                                {[
                                  { step: 'Booked', done: true },
                                  { step: 'Phlebotomist Assigned', done: ['ASSIGNED', 'EN_ROUTE', 'ARRIVED', 'IN_PROGRESS', 'SAMPLE_COLLECTED', 'COMPLETED'].includes(String(ord.order_status || '').toUpperCase()) },
                                  { step: 'Sample Processing', done: ['SAMPLE_COLLECTED', 'PROCESSING', 'COMPLETED'].includes(String(ord.order_status || '').toUpperCase()) || hasReport },
                                  { step: 'Report Ready', done: hasReport || String(ord.order_status || '').toUpperCase() === 'COMPLETED' }
                                ].map((st) => (
                                  <div key={st.step} className={`px-2.5 py-2 rounded-xl border font-bold ${st.done ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-white border-slate-200 text-slate-500'}`}>
                                    {st.done ? '✓ ' : '• '}{st.step}
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}

                          {existingRefund && refundBadge && (
                            <div className="p-3 rounded-xl bg-white border border-purple-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                              <div>
                                <span className="font-black text-purple-950">{refundBadge.label}</span>
                                <span className="text-slate-500 ml-2">{refundBadge.description}</span>
                                {existingRefund.payout_utr && (
                                  <p className="text-[11px] font-bold text-emerald-700 mt-0.5">
                                    UPI UTR: {existingRefund.payout_utr}
                                  </p>
                                )}
                                {existingRefund.razorpay_refund_id && (
                                  <p className="text-[11px] font-bold text-purple-700 mt-0.5">
                                    Razorpay Refund ID: {existingRefund.razorpay_refund_id}
                                  </p>
                                )}
                              </div>
                              {Number(existingRefund.approved_amount ?? existingRefund.requested_amount) > 0 && (
                                <span className="font-black text-slate-900 shrink-0">
                                  ₹{Number(existingRefund.approved_amount ?? existingRefund.requested_amount).toLocaleString('en-IN')}
                                </span>
                              )}
                            </div>
                          )}

                          {/* Address & Slot Details if present */}
                          {(ord.delivery_address || ord.scheduled_date || ord.scheduled_slot) && (
                            <div className="p-3 bg-white rounded-xl border border-slate-200/80 text-xs text-slate-600 space-y-1.5">
                              {ord.scheduled_date && (
                                <div className="flex items-center gap-2 text-purple-950 font-bold">
                                  <Clock className="w-3.5 h-3.5 text-purple-600 shrink-0" />
                                  <span>Slot: {ord.scheduled_date} • {ord.scheduled_slot || 'Morning Slot'}</span>
                                </div>
                              )}
                              {ord.delivery_address && (
                                <div className="flex items-start gap-2 text-slate-600 text-[11px]">
                                  <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                                  <span className="truncate">{ord.delivery_address}</span>
                                </div>
                              )}
                            </div>
                          )}

                          {/* Action Buttons: Track (Side Panel), Reorder & Download Report */}
                          <div className="flex flex-wrap items-center gap-2.5 pt-1 border-t border-slate-200/60">
                            <button
                              type="button"
                              onClick={() => setTrackedOrder((prev) => (prev?.id === ord.id ? null : ord))}
                              className="px-4 py-2 rounded-xl bg-purple-700 hover:bg-purple-800 text-white font-black text-xs flex items-center gap-1.5 transition-colors cursor-pointer shadow-xs"
                            >
                              <span>{trackedOrder?.id === ord.id ? 'Hide Tracking' : 'Track'}</span>
                              <ArrowRight className="w-3.5 h-3.5" />
                            </button>

                            {Array.isArray(ord.items) && ord.items.length > 0 && (
                              <button
                                type="button"
                                onClick={() => {
                                  ord.items.forEach((it) => {
                                    addToCart({
                                      id: it.id || it.service_id || `${ord.id}-${it.name}`,
                                      name: it.name || it.service_name || 'Diagnostic Test',
                                      price: Number(it.price || it.selling_price || 0),
                                      slug: it.slug || ''
                                    });
                                  });
                                  openCart();
                                }}
                                className="px-3.5 py-2 rounded-xl bg-purple-50 hover:bg-purple-100 text-purple-900 border border-purple-200 font-black text-xs flex items-center gap-1.5 transition-colors cursor-pointer"
                              >
                                <RefreshCw className="w-3.5 h-3.5" />
                                <span>Reorder</span>
                              </button>
                            )}

                            {hasReport && (
                              <a
                                href={ord.report_url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs flex items-center gap-1.5 transition-colors cursor-pointer shadow-xs"
                              >
                                <Download className="w-3.5 h-3.5" />
                                <span>Download Lab Report (PDF)</span>
                              </a>
                            )}

                            <button
                              type="button"
                              onClick={() => {
                                const matchedPayment = (memberData.payments || []).find((p) => p.order_id === ord.id) || null;
                                openPrintableOrderInvoice(ord, matchedPayment);
                              }}
                              className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-900 text-white font-bold text-xs flex items-center gap-1.5 transition-colors cursor-pointer shadow-xs"
                            >
                              <FileText className="w-3.5 h-3.5" />
                              <span>Invoice / Receipt</span>
                            </button>

                            {rescheduleEligibility.canReschedule && !existingRefund && (
                              <button
                                type="button"
                                onClick={() => setRescheduleOrder(ord)}
                                className="px-3.5 py-2 rounded-xl bg-purple-50 hover:bg-purple-100 text-purple-800 border border-purple-200 font-bold text-xs flex items-center gap-1.5 transition-colors cursor-pointer"
                              >
                                <Calendar className="w-3.5 h-3.5" />
                                <span>Reschedule Slot</span>
                              </button>
                            )}

                            {eligibility.canRequest && (
                              <button
                                type="button"
                                onClick={() => setCancelModalState({ order: ord, eligibility })}
                                className="px-3.5 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-bold text-xs flex items-center gap-1.5 transition-colors cursor-pointer"
                              >
                                <RefreshCw className="w-3.5 h-3.5" />
                                <span>{eligibility.buttonLabel}</span>
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() => openWhatsApp('Order Support', `Hi HealthExpress, I need an update on my booking ${orderCode}`)}
                              className="px-3 py-2 rounded-xl bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 font-bold text-xs flex items-center gap-1.5 transition-colors cursor-pointer ml-auto"
                            >
                              <MessageSquare className="w-3.5 h-3.5 text-emerald-600" />
                              <span>Help</span>
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* TAB VIEW 3: PRESCRIPTIONS */}
            {activeWorkspaceTab === 'prescriptions' && (
              <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-sm space-y-6">
                <div className="flex items-center justify-between border-b border-slate-100 pb-4">
                  <div>
                    <h3 className="text-sm font-extrabold text-slate-900 uppercase tracking-wider flex items-center gap-2">
                      <FileText className="w-4 h-4 text-purple-600" />
                      <span>Uploaded Prescriptions</span>
                    </h3>
                    <p className="text-xs text-slate-500 font-medium">
                      Doctor prescription files submitted for care manager verification and lab booking.
                    </p>
                  </div>

                  <button
                    onClick={() => openModalWithCategory('prescription')}
                    className="px-4 py-2 rounded-xl bg-purple-700 hover:bg-purple-800 text-white font-extrabold text-xs shadow-xs transition-all cursor-pointer flex items-center gap-1.5"
                  >
                    <PlusCircle className="w-4 h-4" />
                    <span>Upload Prescription</span>
                  </button>
                </div>

                {allPrescriptionRecords.length === 0 ? (
                  <div className="p-10 text-center bg-purple-50/50 rounded-3xl border border-purple-100 space-y-3">
                    <FileText className="w-10 h-10 text-purple-400 mx-auto" />
                    <h4 className="text-sm font-extrabold text-purple-950">No Prescriptions Uploaded</h4>
                    <p className="text-xs text-purple-700 max-w-sm mx-auto font-medium">
                      Upload your prescription for quick analysis by our certified medical team.
                    </p>
                    <button
                      onClick={() => openModalWithCategory('prescription')}
                      className="px-5 py-2.5 rounded-2xl bg-purple-700 hover:bg-purple-800 text-white font-extrabold text-xs shadow-md transition-all cursor-pointer inline-flex items-center gap-2"
                    >
                      <PlusCircle className="w-4 h-4" />
                      <span>Upload Prescription Now</span>
                    </button>
                  </div>
                ) : (
                  <div className="space-y-4 min-w-0">
                    {allPrescriptionRecords.map((rx, idx) => {
                      const matchedQuote = prescriptionQuotesByEnquiry[rx.enquiry_id || rx.enquiries?.id] || null;
                      return (
                      <div key={rx.id || idx} className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3 min-w-0 w-full box-border">
                        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 min-w-0 w-full">
                        <div className="flex items-start md:items-center gap-3 min-w-0 flex-1">
                          <div className="w-10 h-10 rounded-xl bg-purple-100 text-purple-700 flex items-center justify-center font-bold shrink-0 mt-0.5 md:mt-0">
                            <FileText className="w-5 h-5" />
                          </div>
                          <div className="space-y-0.5 min-w-0 flex-1">
                            <div className="flex items-center gap-2 flex-wrap min-w-0">
                              <h4 className="text-xs font-black text-slate-900 break-words [overflow-wrap:anywhere] min-w-0">
                                {rx.file_name || `Prescription #${rx.id ? String(rx.id).slice(0, 6) : idx + 1}`}
                              </h4>
                              {rx.enquiries?.enquiry_code && (
                                <span className="px-2 py-0.5 rounded-md bg-purple-100 text-purple-800 font-mono text-[10px] font-black shrink-0">
                                  {rx.enquiries.enquiry_code}
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] text-slate-500 font-medium truncate min-w-0">
                              Uploaded on {new Date(rx.created_at || Date.now()).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-3 shrink-0">
                          <span className="px-3 py-1 rounded-full bg-purple-100 text-purple-800 text-[11px] font-extrabold uppercase tracking-wide shrink-0">
                            {rx.enquiries?.status ? rx.enquiries.status.replace(/_/g, ' ') : 'Under Care Review'}
                          </span>

                          {(rx.public_url || rx.signed_url) && (
                            <a
                              href={rx.public_url || rx.signed_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="px-3 py-1.5 rounded-xl bg-white border border-slate-200 text-slate-700 hover:bg-purple-50 hover:text-purple-900 text-xs font-bold flex items-center gap-1.5 transition-colors"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              <span>View</span>
                            </a>
                          )}

                          <button
                            onClick={() => openWhatsApp(DEFAULT_MESSAGES.general)}
                            className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold flex items-center gap-1.5 shadow-xs transition-colors"
                          >
                            <MessageSquare className="w-3.5 h-3.5 fill-current" />
                            <span>WhatsApp Care Team</span>
                          </button>
                        </div>
                        </div>

                        {matchedQuote && Array.isArray(matchedQuote.items) && matchedQuote.items.length > 0 && (
                          <div className="p-3.5 rounded-xl bg-purple-50 border border-purple-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div className="space-y-1">
                              <div className="text-xs font-black text-purple-950 flex items-center gap-1.5">
                                <Sparkles className="w-3.5 h-3.5 text-purple-700" />
                                <span>Care Team Prepared Your Booking ({matchedQuote.items.length} tests • ₹{Number(matchedQuote.total_amount || 0).toLocaleString('en-IN')})</span>
                              </div>
                              <p className="text-[11px] text-purple-900/80 font-medium">
                                {matchedQuote.items.map((it) => `${it.name}${it.quantity > 1 ? ` x${it.quantity}` : ''}`).join(', ')}
                              </p>
                              {matchedQuote.notes && (
                                <p className="text-[11px] text-slate-600 italic">Note: {matchedQuote.notes}</p>
                              )}
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                clearCart();
                                matchedQuote.items.forEach((it) => {
                                  const qty = Math.max(1, Number(it.quantity || 1));
                                  for (let q = 0; q < qty; q += 1) {
                                    addToCart(it);
                                  }
                                });
                                markPrescriptionQuoteStatus(matchedQuote.id, 'OPENED');
                                openCart();
                              }}
                              className="px-4 py-2 rounded-xl bg-purple-700 hover:bg-purple-800 text-white font-black text-xs flex items-center gap-1.5 shrink-0 cursor-pointer shadow-xs"
                            >
                              <ShoppingBag className="w-3.5 h-3.5" />
                              <span>Load Cart & Pay Now</span>
                              <ArrowRight className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* TAB VIEW 4: ACTIVITY AUDIT STREAM */}
            {activeWorkspaceTab === 'activity' && (
              <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-sm space-y-6">
                
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-4">
                  <div>
                    <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2 uppercase tracking-wider">
                      <Activity className="w-4 h-4 text-purple-600" />
                      <span>Key Patient Activity Milestones</span>
                    </h3>
                    <p className="text-xs text-slate-500 font-medium">
                      History of your medical orders, prescription uploads, health vault files, and security logins.
                    </p>
                  </div>

                  {/* Clean Milestone Filter Pills */}
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {[
                      { id: 'all', label: 'All Milestones' },
                      { id: 'orders', label: 'Orders' },
                      { id: 'prescriptions', label: 'Prescriptions' },
                      { id: 'payments', label: 'Payments' },
                      { id: 'account', label: 'Security & Auth' },
                      { id: 'website', label: 'Page Visits' }
                    ].map(f => (
                      <button
                        key={f.id}
                        onClick={() => { setActiveTimelineFilter(f.id); setTimelineVisibleCount(15); }}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                          activeTimelineFilter === f.id
                            ? 'bg-purple-700 text-white shadow-xs'
                            : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Timeline Stream */}
                {filteredTimelineItems.length === 0 ? (
                  <div className="p-8 text-center bg-slate-50 rounded-2xl border border-slate-200/80 space-y-2">
                    <Clock className="w-8 h-8 text-slate-400 mx-auto" />
                    <h4 className="text-xs font-bold text-slate-800">
                      {activeTimelineFilter === 'all' ? 'No medical milestone events logged yet' : 'No activity recorded for this filter'}
                    </h4>
                    <p className="text-[11px] text-slate-500">
                      {activeTimelineFilter === 'all' 
                        ? 'Upload a doctor prescription or save a lab report to build your health history.'
                        : 'Select another filter pill to view timeline logs.'}
                    </p>
                  </div>
                ) : (
                  <div className="space-y-6 relative before:absolute before:inset-0 before:left-3.5 sm:before:left-4 before:w-0.5 before:bg-purple-100">
                    {Object.keys(groupedTimelineVisible).map(groupLabel => (
                      <div key={groupLabel} className="space-y-3 relative">
                        <div className="flex items-center gap-2">
                          <span className="text-[11px] font-black uppercase tracking-wider text-purple-700 bg-purple-50 border border-purple-200 px-3 py-0.5 rounded-full z-10">
                            {groupLabel}
                          </span>
                          <div className="h-px bg-slate-100 flex-1" />
                        </div>

                        <div className="space-y-3">
                          {groupedTimelineVisible[groupLabel].map((item, idx) => (
                            <div key={item.id || idx} className="flex items-start gap-3.5 group pl-1">
                              <div className="w-7 h-7 rounded-full bg-white border-2 border-purple-600 text-purple-700 flex items-center justify-center text-xs shrink-0 z-10 shadow-xs">
                                {item.category === 'orders' && <ShoppingBag className="w-3.5 h-3.5 text-emerald-600" />}
                                {item.category === 'prescriptions' && <FileText className="w-3.5 h-3.5 text-purple-600" />}
                                {item.category === 'payments' && <CreditCard className="w-3.5 h-3.5 text-sky-600" />}
                                {item.category === 'account' && <ShieldCheck className="w-3.5 h-3.5 text-amber-600" />}
                                {item.category === 'website' && <Globe className="w-3.5 h-3.5 text-indigo-600" />}
                              </div>

                              <div className="flex-1 bg-slate-50/80 hover:bg-slate-50 p-3.5 rounded-2xl border border-slate-200/70 transition-colors space-y-1">
                                <div className="flex items-center justify-between">
                                  <h4 className="text-xs font-extrabold text-slate-900">{item.title}</h4>
                                  <span className="text-xs font-bold text-slate-500 shrink-0 ml-2">
                                    {formatTimelineTimeIST(item.timestamp)}
                                  </span>
                                </div>
                                <p className="text-xs text-slate-600 font-medium">{item.description}</p>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}

                    {filteredTimelineItems.length > timelineVisibleCount && (
                      <div className="text-center pt-4">
                        <button
                          onClick={() => setTimelineVisibleCount(prev => prev + 15)}
                          className="px-5 py-2.5 rounded-2xl bg-purple-50 hover:bg-purple-100 text-purple-800 font-extrabold text-xs transition-colors cursor-pointer"
                        >
                          Load More Log Events ({filteredTimelineItems.length - timelineVisibleCount} remaining)
                        </button>
                      </div>
                    )}
                  </div>
                )}

              </div>
            )}

            {/* ==============================================================
                TAB 5: NOTIFICATIONS CENTER
                ============================================================== */}
            {activeWorkspaceTab === 'personal' && (
              <PersonalInfoPanel
                userId={session?.user?.id || user?.id}
                user={user}
                patient={profileBundle.patient || memberData.patient}
                onUpdated={loadProfileExtras}
              />
            )}

            {activeWorkspaceTab === 'health_profile' && (
              <HealthProfilePanel
                userId={session?.user?.id || user?.id}
                patient={profileBundle.patient || memberData.patient}
                familyMembers={familyMembers}
                onOpenUploadRecord={() => openModalWithCategory('prescription')}
                onUpdated={loadProfileExtras}
              />
            )}

            {activeWorkspaceTab === 'family' && (
              <SavedProfilesManager userId={session?.user?.id || user?.id} mode="family" onDataChange={loadProfileExtras} />
            )}

            {activeWorkspaceTab === 'addresses' && (
              <SavedProfilesManager userId={session?.user?.id || user?.id} mode="addresses" onDataChange={loadProfileExtras} />
            )}

            {activeWorkspaceTab === 'coins' && (
              <HealthCoinsReferralPanel
                userId={session?.user?.id || user?.id}
                walletCoins={currentWalletCoins}
                referralCode={profileBundle.referralCode}
                referralInvites={profileBundle.referralInvites}
                onOpenWalletModal={() => setIsWalletModalOpen(true)}
                onUpdated={loadProfileExtras}
              />
            )}

            {activeWorkspaceTab === 'payments' && (
              <PaymentMethodsPanel payments={memberData.payments} />
            )}

            {activeWorkspaceTab === 'preferences' && (
              <PreferencesPanel
                userId={session?.user?.id || user?.id}
                initialPreferences={profileBundle.preferences}
                onUpdated={loadProfileExtras}
              />
            )}

            {activeWorkspaceTab === 'privacy' && (
              <PrivacyAndConsentPanel
                userId={session?.user?.id || user?.id}
                consents={profileBundle.consents}
                familyMembers={familyMembers}
                onOpenFamilyTab={() => {
                  setActiveWorkspaceTab('family');
                  setSearchParams({ tab: 'family' });
                }}
                onUpdated={loadProfileExtras}
              />
            )}

            {activeWorkspaceTab === 'notifications' && (
              <NotificationCenter
                notifications={notificationsList}
                unreadCount={unreadNotificationsCount}
                isLoading={isLoadingNotifications}
                onMarkRead={handleMarkNotificationRead}
                onMarkAllRead={handleMarkAllNotificationsRead}
                pushEnabled={pushEnabled}
                onEnablePush={async () => {
                  const uid = session?.user?.id || user?.id;
                  const res = await registerDeviceForPushNotifications({
                    userId: uid,
                    onNavigate: (url) => navigate(url)
                  });
                  if (res.success) {
                    setPushEnabled(true);
                  } else if (res.error) {
                    alert(res.error);
                  }
                }}
                onNavigateTab={(targetTab) => {
                  setActiveWorkspaceTab(targetTab);
                  setSearchParams({ tab: targetTab });
                }}
              />
            )}

          </div>

        </div>

      </main>

      {/* 4. HEALTH VAULT DOCUMENT UPLOAD MODAL */}
      {isUploadModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-white text-slate-900 rounded-3xl max-w-lg w-full p-6 shadow-2xl space-y-5 border border-slate-200">
            
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-purple-100 text-purple-700 flex items-center justify-center font-bold">
                  {uploadCategory === 'prescription' ? <FileText className="w-5 h-5" /> : <UploadCloud className="w-5 h-5" />}
                </div>
                <div>
                  <h3 className="text-base font-black text-slate-900">
                    {uploadCategory === 'prescription' ? 'Upload Doctor Prescription' : 'Upload to Health Vault'}
                  </h3>
                  <p className="text-xs text-slate-500 font-medium">
                    {uploadCategory === 'prescription' 
                      ? 'Submit prescription for fast review & lab booking by care team.' 
                      : 'Safely maintain medical records under your account.'}
                  </p>
                </div>
              </div>

              <button
                onClick={() => { setIsUploadModalOpen(false); setUploadError(''); setSelectedFiles([]); }}
                className="p-1.5 rounded-full hover:bg-slate-100 text-slate-500 hover:text-slate-800 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleUploadSubmit} className="space-y-4">
              
              {/* Document Category Selection */}
              <div className="space-y-1.5">
                <label className="text-xs font-extrabold text-slate-800">Document Category</label>
                <select
                  value={uploadCategory}
                  onChange={(e) => setUploadCategory(e.target.value)}
                  className="w-full p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold text-slate-900 focus:outline-none focus:border-purple-600"
                >
                  <option value="prescription">Doctor Prescription</option>
                  <option value="lab_report">Lab Report (Blood Test, Urine, Pathology)</option>
                  <option value="imaging_scan">MRI / CT / X-Ray Scan Report</option>
                  <option value="doctor_notes">Doctor Consultation Note</option>
                  <option value="discharge_summary">Hospital Discharge Summary</option>
                  <option value="other">Other</option>
                </select>
              </div>

              {/* Document Title Input */}
              <div className="space-y-1.5">
                <label className="text-xs font-extrabold text-slate-800">Document Title / Name (Optional)</label>
                <input
                  type="text"
                  placeholder={uploadCategory === 'prescription' ? "e.g. Dr Sharma Prescription Sep 2026" : "e.g. Blood Test Report Sep 2026"}
                  value={uploadTitle}
                  onChange={(e) => setUploadTitle(e.target.value)}
                  className="w-full p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-purple-600"
                />
              </div>

              {/* File Dropzone & Multi-file Upload Area */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-extrabold text-slate-800">
                    File Attachment (PDF, JPG, PNG, WEBP, DOCX)
                  </label>
                  {selectedFiles.length > 0 && (
                    <span className="text-[11px] font-extrabold text-purple-700 bg-purple-50 px-2.5 py-0.5 rounded-full border border-purple-200">
                      {selectedFiles.length} {selectedFiles.length === 1 ? 'file' : 'files'} selected
                    </span>
                  )}
                </div>

                <div 
                  onDragOver={(e) => { e.preventDefault(); setIsDragOver(true); }}
                  onDragLeave={(e) => { e.preventDefault(); setIsDragOver(false); }}
                  onDrop={(e) => {
                    e.preventDefault();
                    setIsDragOver(false);
                    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
                      handleAddFiles(e.dataTransfer.files);
                    }
                  }}
                  className={`p-4 border-2 border-dashed rounded-2xl text-center space-y-2 relative transition-colors ${
                    isDragOver 
                      ? 'border-purple-600 bg-purple-100/70' 
                      : 'border-purple-200 bg-purple-50/40 hover:bg-purple-50'
                  }`}
                >
                  <UploadCloud className="w-8 h-8 text-purple-600 mx-auto" />
                  <div>
                    <span className="text-xs font-bold text-purple-900 block">
                      {selectedFiles.length > 0 ? 'Click or drop more files to add' : 'Click or drop files here'}
                    </span>
                    <p className="text-[10px] text-slate-500 font-medium mt-0.5">
                      Maximum file size: 10MB per file
                    </p>
                  </div>
                  <input
                    type="file"
                    multiple
                    accept=".pdf,.jpg,.jpeg,.png,.webp,.doc,.docx"
                    onChange={(e) => {
                      if (e.target.files && e.target.files.length > 0) {
                        handleAddFiles(e.target.files);
                      }
                      e.target.value = '';
                    }}
                    className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
                  />
                </div>

                {/* Selected Files List Preview */}
                {selectedFiles.length > 0 && (
                  <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1 pt-1">
                    {selectedFiles.map((file, idx) => {
                      const ext = file.name.split('.').pop()?.toUpperCase() || 'FILE';
                      const sizeKb = Math.round(file.size / 1024);
                      const sizeFormatted = sizeKb > 1024 ? `${(sizeKb / 1024).toFixed(1)} MB` : `${sizeKb} KB`;

                      return (
                        <div 
                          key={`${file.name}_${file.size}_${idx}`}
                          className="flex items-center justify-between p-2.5 rounded-xl bg-white border border-purple-100 shadow-2xs hover:border-purple-200 transition-colors"
                        >
                          <div className="flex items-center gap-2.5 min-w-0 pr-2">
                            <div className="w-8 h-8 rounded-lg bg-purple-100 text-purple-800 font-black text-[9px] flex items-center justify-center shrink-0 border border-purple-200">
                              {ext}
                            </div>
                            <div className="min-w-0 text-left">
                              <p className="text-xs font-bold text-slate-800 truncate" title={file.name}>
                                {file.name}
                              </p>
                              <span className="text-[10px] text-slate-400 font-medium">
                                {sizeFormatted}
                              </span>
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() => handleRemoveFile(idx)}
                            className="p-1.5 rounded-lg hover:bg-rose-50 text-slate-400 hover:text-rose-600 transition-colors cursor-pointer shrink-0"
                            title="Remove file"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Error Message */}
              {uploadError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
                  <span>{uploadError}</span>
                </div>
              )}

              {/* Submit Buttons */}
              <div className="pt-2 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setIsUploadModalOpen(false)}
                  className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-extrabold text-xs transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isUploading}
                  className="px-5 py-2.5 rounded-xl bg-purple-700 hover:bg-purple-800 text-white font-extrabold text-xs shadow-md transition-all cursor-pointer flex items-center gap-2"
                >
                  {isUploading ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      <span>Saving...</span>
                    </>
                  ) : (
                    <>
                      <UploadCloud className="w-4 h-4" />
                      <span>{uploadCategory === 'prescription' ? 'Submit Prescription' : 'Save to Health Vault'}</span>
                    </>
                  )}
                </button>
              </div>

            </form>
          </div>
        </div>
      )}

      {/* 5. DYNAMIC INTERACTIVE HEALTH WALLET REWARDS MODAL (Synchronized with Supabase backend wallet settings!) */}
      {isWalletModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-white text-slate-900 rounded-3xl max-w-md w-full p-6 shadow-2xl space-y-5 border border-slate-200">
            
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center font-bold shadow-xs">
                  <Coins className="w-6 h-6 text-amber-600" />
                </div>
                <div>
                  <h3 className="text-base font-black text-slate-900">Health Express Wallet</h3>
                  <p className="text-xs text-slate-500 font-medium">Your earned diagnostic reward coins.</p>
                </div>
              </div>

              <button
                onClick={() => setIsWalletModalOpen(false)}
                className="p-1.5 rounded-full hover:bg-slate-100 text-slate-500 hover:text-slate-800 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Wallet Balance Hero Banner */}
            <div className="bg-gradient-to-br from-amber-500 via-amber-600 to-yellow-600 text-white p-5 rounded-2xl shadow-md space-y-2 relative overflow-hidden">
              <div className="absolute top-0 right-0 w-32 h-32 bg-white/10 rounded-full blur-xl pointer-events-none" />
              
              <div className="flex items-center justify-between">
                <span className="text-xs font-black uppercase tracking-wider text-amber-100 flex items-center gap-1">
                  <Gift className="w-3.5 h-3.5" /> {walletSettings.signup_reward_enabled ? 'Welcome Bonus Active' : 'Rewards Active'}
                </span>
                <span className="px-2.5 py-0.5 rounded-full bg-white/20 text-white text-[10px] font-extrabold border border-white/30">
                  ≈ ₹{rupeesDiscountValue} Discount Value
                </span>
              </div>

              <div className="space-y-0.5">
                <h2 className="text-3xl font-black text-white tracking-tight">
                  {currentWalletCoins.toLocaleString('en-IN')} <span className="text-lg font-bold text-amber-100">Coins</span>
                </h2>
                <p className="text-xs text-amber-100 font-medium">
                  Use your coins to get discounts on full body checkups and blood tests!
                </p>
              </div>
            </div>

            {/* Transaction Ledger List */}
            <div className="space-y-2">
              <h4 className="text-xs font-extrabold text-slate-500 uppercase tracking-wider px-1">
                Rewards Transaction Ledger
              </h4>

              <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center font-bold">
                    <CheckCircle2 className="w-4 h-4" />
                  </div>
                  <div>
                    <h5 className="text-xs font-black text-slate-900">Welcome Signup Reward</h5>
                    <p className="text-[10px] text-slate-500 font-medium">SMS OTP Verified Registration Bonus</p>
                  </div>
                </div>

                <span className="text-xs font-black text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-full border border-emerald-200">
                  +{currentWalletCoins.toLocaleString('en-IN')}
                </span>
              </div>
            </div>

            {/* Dynamic Wallet Rules Info Box (Fetched from Supabase backend) */}
            <div className="p-3.5 rounded-2xl bg-amber-50/70 border border-amber-200/80 space-y-1.5 text-xs text-amber-900">
              <p className="font-extrabold flex items-center gap-1.5 text-amber-950">
                <Sparkles className="w-3.5 h-3.5 text-amber-600" /> How Health Coins Work (Live Rules):
              </p>
              <ul className="list-disc pl-5 text-[11px] space-y-1 font-medium text-amber-900">
                <li>Earn 10 Health Coins for every ₹100 spent on diagnostic tests.</li>
                <li>
                  Redeem up to {walletSettings.maximum_coins_per_order || 500} Coins (₹{Math.floor((walletSettings.maximum_coins_per_order || 500) / coinsPerRupee)} discount) per order at checkout.
                </li>
                <li>
                  Minimum order amount to redeem: ₹{walletSettings.minimum_order_amount || 299} (min. {walletSettings.minimum_coins_to_redeem || 100} coins required).
                </li>
              </ul>
            </div>

            {/* Redeem CTA Button */}
            <button
              onClick={() => { setIsWalletModalOpen(false); navigate('/services'); }}
              className="w-full py-3 px-4 bg-amber-500 hover:bg-amber-600 text-white font-black text-xs rounded-2xl transition-all shadow-md cursor-pointer flex items-center justify-center gap-2"
            >
              <ShoppingBag className="w-4 h-4" />
              <span>Redeem Coins on Diagnostic Packages</span>
            </button>

          </div>
        </div>
      )}

      {rescheduleOrder && (
        <RescheduleSlotModal
          order={rescheduleOrder}
          onClose={() => setRescheduleOrder(null)}
          onSuccess={(result) => {
            setMemberData((prev) => ({
              ...prev,
              orders: (prev.orders || []).map((o) =>
                o.id === rescheduleOrder.id
                  ? {
                      ...o,
                      scheduled_date: result.scheduled_date,
                      scheduled_slot: result.scheduled_slot
                    }
                  : o
              )
            }));
            setRescheduleOrder(null);
          }}
        />
      )}

      {cancelModalState && (
        <CancelRefundModal
          order={cancelModalState.order}
          eligibility={cancelModalState.eligibility}
          onClose={() => setCancelModalState(null)}
          onSuccess={async () => {
            setCancelModalState(null);
            const activeUserId = session?.user?.id || user?.id;
            if (activeUserId) {
              const [data, refundRes] = await Promise.all([
                getMemberOverview(activeUserId),
                fetchUserRefundRequests().catch(() => ({ requests: [] }))
              ]);
              if (data) {
                setMemberData({
                  ...data,
                  walletCoins: typeof data?.walletCoins === 'number' ? data.walletCoins : 0
                });
              }
              if (Array.isArray(refundRes?.requests)) {
                const map = {};
                for (const req of refundRes.requests) {
                  if (req?.order_id && !map[req.order_id]) map[req.order_id] = req;
                }
                setRefundRequestsByOrder(map);
              }
            }
          }}
        />
      )}

    </div>
  );
}
