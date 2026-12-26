import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  CheckCircle2,
  ClipboardList,
  Clock,
  KeyRound,
  MapPin,
  Navigation,
  Phone,
  RefreshCw,
  ShieldAlert,
  TestTube2,
  UserCheck
} from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '../../context/AuthContext';
import { supabase, isSupabaseConfigured } from '../../lib/supabase';
import { validateAndNormalizeInternationalPhone } from '../../utils/phone';
import { recordPhlebotomistCodCollection } from '../../services/codReconciliationService';
import {
  ACTIVE_JOB_STATUSES,
  PHLEBOTOMIST_AVAILABILITY,
  PHLEBOTOMIST_ISSUE_TYPES,
  buildNavigationUrl,
  getAssignedCollectionJobs,
  getJobStatusMeta,
  getNextPhlebotomistAction,
  getOptionalCoordinates,
  getPhlebotomistProfile,
  reportPhlebotomistIssue,
  transitionCollectionJob,
  updatePhlebotomistAvailability,
  verifyCollectionOtp
} from '../../services/phlebotomistService';
import {
  pushActiveJourneyLocation,
  stopJourneyLocationSharing
} from '../../services/gpsTrackingService';
import {
  SAMPLE_TUBE_TYPES,
  SAMPLE_TYPES,
  fetchJobSamples,
  getSampleStatusMeta,
  registerCollectedSample
} from '../../services/sampleLogisticsService';
import {
  enqueueOfflineAction,
  isLikelyNetworkError,
  listQueuedActions,
  removeQueuedAction,
  replayOfflineQueue
} from '../../services/offlineQueueService';

export default function PhlebotomistPortalPage() {
  const { user, isLoading: authLoading } = useAuth();
  const navigate = useNavigate();

  const [profile, setProfile] = useState(null);
  const [profileError, setProfileError] = useState(null);
  const [isLoadingProfile, setIsLoadingProfile] = useState(true);
  const [jobs, setJobs] = useState([]);
  const [isLoadingJobs, setIsLoadingJobs] = useState(false);
  const [activeTab, setActiveTab] = useState('active');
  const [isUpdatingDuty, setIsUpdatingDuty] = useState(false);
  const [busyJobId, setBusyJobId] = useState(null);

  // Staff OTP Login state (dedicated Phlebotomist Portal login)
  const [staffPhone, setStaffPhone] = useState('');
  const [staffOtp, setStaffOtp] = useState('');
  const [staffOtpSent, setStaffOtpSent] = useState(false);
  const [staffAuthLoading, setStaffAuthLoading] = useState(false);
  const [staffAuthError, setStaffAuthError] = useState('');

  // OTP verification state per job
  const [otpInputs, setOtpInputs] = useState({});

  // Issue / Decline / Fail modal state
  const [issueModalJob, setIssueModalJob] = useState(null);
  const [issueType, setIssueType] = useState('PATIENT_UNAVAILABLE');
  const [issueDescription, setIssueDescription] = useState('');
  const [markJobFailed, setMarkJobFailed] = useState(false);
  const [isSubmittingIssue, setIsSubmittingIssue] = useState(false);

  const [declineModalJob, setDeclineModalJob] = useState(null);
  const [declineReason, setDeclineReason] = useState('');
  const [gpsStatus, setGpsStatus] = useState({ active: false, error: null, lastSentAt: null });

  // Phase 7: Sample barcode capture per job
  const [samplesByJob, setSamplesByJob] = useState({});
  const [sampleForms, setSampleForms] = useState({});
  const [savingSampleJobId, setSavingSampleJobId] = useState(null);

  // Phase 8: Offline queue & connectivity state
  const [isOffline, setIsOffline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine === false : false
  );
  const [queuedActions, setQueuedActions] = useState([]);
  const [isSyncingQueue, setIsSyncingQueue] = useState(false);

  // COD doorstep collection capture
  const [codFormJobId, setCodFormJobId] = useState(null);
  const [codMethod, setCodMethod] = useState('CASH');
  const [codUpiRef, setCodUpiRef] = useState('');
  const [isRecordingCod, setIsRecordingCod] = useState(false);

  const loadJobs = useCallback(async (phlebId) => {
    if (!phlebId) return;
    setIsLoadingJobs(true);
    try {
      const data = await getAssignedCollectionJobs(phlebId);
      setJobs(data);
      const sampleTargets = data.filter((job) =>
        ['IN_PROGRESS', 'SAMPLE_COLLECTED', 'HANDED_OVER', 'COMPLETED'].includes(job.status)
      );
      if (sampleTargets.length > 0) {
        const entries = await Promise.all(
          sampleTargets.map(async (job) => [job.id, await fetchJobSamples(job.id)])
        );
        setSamplesByJob(Object.fromEntries(entries));
      }
    } catch (err) {
      toast.error(err?.message || 'Could not load assigned jobs.');
    } finally {
      setIsLoadingJobs(false);
    }
  }, []);

  const loadProfileAndJobs = useCallback(async () => {
    if (!user) {
      setProfile(null);
      setProfileError(null);
      setIsLoadingProfile(false);
      return;
    }

    setIsLoadingProfile(true);
    setProfileError(null);
    try {
      const prof = await getPhlebotomistProfile();
      setProfile(prof);
      await loadJobs(prof.id);
    } catch (err) {
      setProfile(null);
      setProfileError(err?.message || 'Phlebotomist access required.');
    } finally {
      setIsLoadingProfile(false);
    }
  }, [user, loadJobs]);

  const refreshOfflineQueue = useCallback(async () => {
    try {
      setQueuedActions(await listQueuedActions());
    } catch {
      // Ignore IndexedDB unavailability
    }
  }, []);

  const syncOfflineQueue = useCallback(async () => {
    if (!profile?.id) return;
    setIsSyncingQueue(true);
    try {
      const result = await replayOfflineQueue(async (item) => {
        if (item.type === 'TRANSITION_JOB') {
          await transitionCollectionJob(item.payload);
        } else if (item.type === 'REGISTER_SAMPLE') {
          await registerCollectedSample(item.payload);
        }
      });
      setQueuedActions(result.remaining);
      if (result.syncedCount > 0) {
        toast.success(`Synced ${result.syncedCount} offline action(s).`);
        await loadJobs(profile.id);
      }
      if (result.conflictCount > 0) {
        toast.error(`${result.conflictCount} offline action(s) had conflicts and need review.`);
      }
    } finally {
      setIsSyncingQueue(false);
    }
  }, [profile?.id, loadJobs]);

  useEffect(() => {
    refreshOfflineQueue();
    const handleOnline = () => {
      setIsOffline(false);
      syncOfflineQueue();
    };
    const handleOffline = () => setIsOffline(true);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [refreshOfflineQueue, syncOfflineQueue]);

  useEffect(() => {
    if (!authLoading) {
      loadProfileAndJobs();
    }
  }, [authLoading, loadProfileAndJobs]);

  useEffect(() => {
    if (!supabase || !profile?.id) return undefined;
    const channel = supabase
      .channel(`phleb-jobs-${profile.id}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'collection_jobs',
          filter: `phlebotomist_id=eq.${profile.id}`
        },
        () => {
          loadJobs(profile.id);
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [profile?.id, loadJobs]);

  const activeJobs = useMemo(
    () => jobs.filter((job) => ACTIVE_JOB_STATUSES.has(job.status)),
    [jobs]
  );

  const historyJobs = useMemo(
    () => jobs.filter((job) => !ACTIVE_JOB_STATUSES.has(job.status)),
    [jobs]
  );

  const displayedJobs = activeTab === 'active' ? activeJobs : historyJobs;

  const activeEnRouteJob = useMemo(
    () => activeJobs.find((job) => job.status === 'EN_ROUTE') || null,
    [activeJobs]
  );

  // Phase 6: Share live GPS only during an active EN_ROUTE journey while on duty
  useEffect(() => {
    if (!profile?.id || profile.availability_status === 'OFF_DUTY' || !activeEnRouteJob) {
      setGpsStatus({ active: false, error: null, lastSentAt: null });
      if (profile?.id) {
        stopJourneyLocationSharing().catch(() => {});
      }
      return undefined;
    }

    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGpsStatus({ active: false, error: 'GPS is not supported on this browser.', lastSentAt: null });
      return undefined;
    }

    let lastSentMs = 0;
    let isCancelled = false;

    const sendCoords = async (coords) => {
      const now = Date.now();
      if (now - lastSentMs < 15000) return;
      lastSentMs = now;
      try {
        await pushActiveJourneyLocation({
          jobId: activeEnRouteJob.id,
          latitude: coords.latitude,
          longitude: coords.longitude,
          accuracyMeters: coords.accuracy
        });
        if (!isCancelled) {
          setGpsStatus({ active: true, error: null, lastSentAt: new Date().toISOString() });
        }
      } catch (err) {
        if (!isCancelled) {
          setGpsStatus({ active: false, error: err?.message || 'GPS sync paused', lastSentAt: null });
        }
      }
    };

    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        sendCoords(pos.coords);
      },
      () => {
        if (!isCancelled) {
          setGpsStatus({
            active: false,
            error: 'Location permission denied. Enable GPS to share live ETA.',
            lastSentAt: null
          });
        }
      },
      { enableHighAccuracy: true, maximumAge: 10000, timeout: 10000 }
    );

    return () => {
      isCancelled = true;
      navigator.geolocation.clearWatch(watchId);
    };
  }, [profile?.id, profile?.availability_status, activeEnRouteJob?.id]);

  const handleAvailabilityChange = async (newStatus) => {
    if (!profile || profile.availability_status === newStatus) return;
    setIsUpdatingDuty(true);
    try {
      const updated = await updatePhlebotomistAvailability(newStatus);
      setProfile((prev) => ({ ...prev, availability_status: updated.availability_status }));
      toast.success(`Duty status updated to ${newStatus.replace('_', ' ')}`);
    } catch (err) {
      toast.error(err?.message || 'Could not update duty status.');
    } finally {
      setIsUpdatingDuty(false);
    }
  };

  const handleAdvanceJob = async (job) => {
    const action = getNextPhlebotomistAction(job.status);
    if (!action) return;

    setBusyJobId(job.id);
    try {
      if (action.requiresOtp) {
        const otpCode = (otpInputs[job.id] || '').trim();
        if (!/^\d{4,8}$/.test(otpCode)) {
          toast.error('Enter the patient collection OTP before starting collection.');
          setBusyJobId(null);
          return;
        }
        const verified = await verifyCollectionOtp(job.id, otpCode);
        if (!verified) {
          toast.error('Invalid or expired collection OTP.');
          setBusyJobId(null);
          return;
        }
      }

      const coords = await getOptionalCoordinates();
      await transitionCollectionJob({
        jobId: job.id,
        newStatus: action.nextStatus,
        latitude: coords.latitude,
        longitude: coords.longitude
      });

      toast.success(`Job ${job.job_code} moved to ${action.nextStatus.replace('_', ' ')}`);
      if (action.requiresOtp) {
        setOtpInputs((prev) => ({ ...prev, [job.id]: '' }));
      }
      await loadJobs(profile.id);
    } catch (err) {
      if (!action.requiresOtp && isLikelyNetworkError(err)) {
        await enqueueOfflineAction({
          type: 'TRANSITION_JOB',
          payload: { jobId: job.id, newStatus: action.nextStatus }
        });
        await refreshOfflineQueue();
        toast.success(`Offline: ${action.label} queued for sync.`);
      } else {
        toast.error(err?.message || 'Could not update job status.');
      }
    } finally {
      setBusyJobId(null);
    }
  };

  const handleRegisterSample = async (jobId) => {
    const form = sampleForms[jobId] || {
      barcode: '',
      sampleType: SAMPLE_TYPES[0].value,
      tubeType: SAMPLE_TUBE_TYPES[0].value
    };
    setSavingSampleJobId(jobId);
    try {
      await registerCollectedSample({
        collectionJobId: jobId,
        barcode: form.barcode,
        sampleType: form.sampleType,
        tubeType: form.tubeType
      });
      toast.success('Sample barcode recorded.');
      setSampleForms((prev) => ({
        ...prev,
        [jobId]: { ...form, barcode: '' }
      }));
      const updatedSamples = await fetchJobSamples(jobId);
      setSamplesByJob((prev) => ({ ...prev, [jobId]: updatedSamples }));
    } catch (err) {
      if (isLikelyNetworkError(err)) {
        await enqueueOfflineAction({
          type: 'REGISTER_SAMPLE',
          payload: {
            collectionJobId: jobId,
            barcode: form.barcode,
            sampleType: form.sampleType,
            tubeType: form.tubeType
          }
        });
        await refreshOfflineQueue();
        setSampleForms((prev) => ({ ...prev, [jobId]: { ...form, barcode: '' } }));
        toast.success('Offline: Sample barcode queued for sync.');
      } else {
        toast.error(err?.message || 'Could not register sample barcode.');
      }
    } finally {
      setSavingSampleJobId(null);
    }
  };

  const handleDeclineSubmit = async (e) => {
    e.preventDefault();
    if (!declineModalJob) return;
    const remarks = declineReason.trim();
    if (remarks.length < 5) {
      toast.error('Please enter a short reason (at least 5 characters).');
      return;
    }

    setBusyJobId(declineModalJob.id);
    try {
      await transitionCollectionJob({
        jobId: declineModalJob.id,
        newStatus: 'PENDING_ASSIGNMENT',
        remarks
      });
      toast.success(`Job ${declineModalJob.job_code} returned to dispatch queue.`);
      setDeclineModalJob(null);
      setDeclineReason('');
      await loadJobs(profile.id);
    } catch (err) {
      toast.error(err?.message || 'Could not return job to queue.');
    } finally {
      setBusyJobId(null);
    }
  };

  const handleIssueSubmit = async (e) => {
    e.preventDefault();
    if (!issueModalJob || !user) return;
    const trimmed = issueDescription.trim();
    if (trimmed.length < 5) {
      toast.error('Please describe the issue (minimum 5 characters).');
      return;
    }

    setIsSubmittingIssue(true);
    try {
      await reportPhlebotomistIssue({
        jobId: issueModalJob.id,
        userId: user.id,
        issueType,
        description: trimmed
      });

      if (markJobFailed) {
        const coords = await getOptionalCoordinates();
        await transitionCollectionJob({
          jobId: issueModalJob.id,
          newStatus: 'FAILED',
          remarks: `${issueType}: ${trimmed}`,
          latitude: coords.latitude,
          longitude: coords.longitude
        });
      }

      toast.success(markJobFailed ? 'Issue logged and visit marked failed.' : 'Issue reported to operations.');
      setIssueModalJob(null);
      setIssueDescription('');
      setMarkJobFailed(false);
      await loadJobs(profile.id);
    } catch (err) {
      toast.error(err?.message || 'Could not submit issue.');
    } finally {
      setIsSubmittingIssue(false);
    }
  };

  const handleSendStaffOtp = async (e) => {
    e.preventDefault();
    setStaffAuthError('');
    const check = validateAndNormalizeInternationalPhone(staffPhone, '+91');
    if (!check.isValid || !check.phone_e164) {
      setStaffAuthError(check.error || 'Enter a valid 10-digit registered mobile number.');
      return;
    }
    if (!isSupabaseConfigured || !supabase) {
      setStaffAuthError('Supabase connection is not configured.');
      return;
    }
    setStaffAuthLoading(true);
    try {
      const { error } = await supabase.auth.signInWithOtp({ phone: check.phone_e164 });
      if (error) {
        setStaffAuthError(error.message || 'Could not send OTP.');
      } else {
        setStaffOtpSent(true);
        toast.success(`OTP sent to ${check.phone_e164}`);
      }
    } catch (err) {
      setStaffAuthError(err?.message || 'Failed to send OTP.');
    } finally {
      setStaffAuthLoading(false);
    }
  };

  const handleVerifyStaffOtp = async (e) => {
    e.preventDefault();
    setStaffAuthError('');
    const code = staffOtp.replace(/\D/g, '').trim();
    if (code.length < 6) {
      setStaffAuthError('Please enter the 6-digit OTP.');
      return;
    }
    const check = validateAndNormalizeInternationalPhone(staffPhone, '+91');
    if (!check.isValid || !check.phone_e164) {
      setStaffAuthError('Invalid phone number.');
      return;
    }
    setStaffAuthLoading(true);
    try {
      const { data, error } = await supabase.auth.verifyOtp({
        phone: check.phone_e164,
        token: code,
        type: 'sms'
      });
      if (error || !data?.session) {
        setStaffAuthError(error?.message || 'Invalid or expired OTP.');
      } else {
        setStaffOtp('');
        setStaffOtpSent(false);
        toast.success('Signed in to Phlebotomist Portal.');
      }
    } catch (err) {
      setStaffAuthError(err?.message || 'OTP verification failed.');
    } finally {
      setStaffAuthLoading(false);
    }
  };

  const handleSwitchStaffAccount = async () => {
    if (supabase) {
      await supabase.auth.signOut();
    }
    setProfile(null);
    setProfileError(null);
    setStaffOtp('');
    setStaffOtpSent(false);
    setStaffAuthError('');
  };

  if (authLoading || isLoadingProfile) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="flex flex-col items-center gap-3 text-slate-600">
          <div className="w-8 h-8 border-4 border-purple-600 border-t-transparent rounded-full animate-spin" />
          <p className="text-sm font-medium">Loading Phlebotomist Workspace...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-white rounded-2xl border border-slate-200 shadow-2xl p-6 sm:p-7 space-y-5">
          <div className="text-center space-y-2">
            <div className="w-12 h-12 rounded-xl bg-purple-100 text-purple-700 flex items-center justify-center mx-auto">
              <UserCheck className="w-6 h-6" />
            </div>
            <h1 className="text-xl font-extrabold text-slate-900">Phlebotomist Staff Portal</h1>
            <p className="text-xs text-slate-500">
              Sign in with your registered staff mobile number to view assigned home collections.
            </p>
          </div>

          {staffAuthError && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">
              {staffAuthError}
            </div>
          )}

          {!staffOtpSent ? (
            <form onSubmit={handleSendStaffOtp} className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Registered Mobile Number *
                </label>
                <div className="flex items-center rounded-xl border border-slate-300 focus-within:border-purple-600 overflow-hidden bg-white">
                  <span className="px-3 py-2.5 bg-slate-100 text-slate-700 text-xs font-bold border-r border-slate-200">
                    +91
                  </span>
                  <input
                    type="tel"
                    inputMode="numeric"
                    maxLength={10}
                    required
                    value={staffPhone}
                    onChange={(e) => setStaffPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                    placeholder="10-digit mobile number"
                    className="flex-1 px-3 py-2.5 text-sm text-slate-900 focus:outline-none"
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={staffAuthLoading}
                className="w-full py-3 rounded-xl bg-purple-700 hover:bg-purple-800 text-white text-sm font-bold transition cursor-pointer disabled:opacity-60"
              >
                {staffAuthLoading ? 'Sending OTP...' : 'Send Staff OTP'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleVerifyStaffOtp} className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Enter 6-Digit OTP sent to +91 {staffPhone}
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  required
                  value={staffOtp}
                  onChange={(e) => setStaffOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="6-digit OTP"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:border-purple-600 text-center tracking-[0.4em] font-mono text-base font-bold text-slate-900 focus:outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={staffAuthLoading}
                className="w-full py-3 rounded-xl bg-purple-700 hover:bg-purple-800 text-white text-sm font-bold transition cursor-pointer disabled:opacity-60"
              >
                {staffAuthLoading ? 'Verifying...' : 'Verify & Open Portal'}
              </button>
              <button
                type="button"
                onClick={() => { setStaffOtpSent(false); setStaffOtp(''); setStaffAuthError(''); }}
                className="w-full py-2 text-xs font-semibold text-slate-500 hover:text-slate-800 cursor-pointer"
              >
                Change Mobile Number
              </button>
            </form>
          )}
        </div>
      </div>
    );
  }

  if (profileError || !profile) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-white rounded-2xl border border-rose-200 shadow-2xl p-6 text-center space-y-4">
          <div className="w-12 h-12 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center mx-auto">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <h1 className="text-xl font-bold text-slate-900">Phlebotomist Access Required</h1>
          <p className="text-sm text-slate-600">
            {profileError || 'Your account is not linked to an active phlebotomist profile.'}
          </p>
          <div className="space-y-2 pt-1">
            <button
              type="button"
              onClick={handleSwitchStaffAccount}
              className="w-full py-2.5 rounded-xl bg-purple-700 hover:bg-purple-800 text-white font-semibold transition cursor-pointer"
            >
              Sign Out &amp; Switch Staff Account
            </button>
            <button
              type="button"
              onClick={() => navigate('/')}
              className="w-full py-2.5 rounded-xl border border-slate-300 text-slate-700 font-semibold hover:bg-slate-50 transition cursor-pointer"
            >
              Back to Home
            </button>
          </div>
        </div>
      </div>
    );
  }

  const currentDutyMeta =
    PHLEBOTOMIST_AVAILABILITY.find((item) => item.value === profile.availability_status) ||
    PHLEBOTOMIST_AVAILABILITY[0];

  const getVisitStepIndex = (status = '') => {
    const s = String(status || '').toUpperCase();
    if (s === 'ASSIGNED') return 0;
    if (s === 'ACCEPTED' || s === 'EN_ROUTE') return 1;
    if (s === 'ARRIVED' || s === 'OTP_VERIFIED' || s === 'IN_PROGRESS' || s === 'SAMPLE_COLLECTED') return 2;
    if (s === 'HANDED_OVER' || s === 'LAB_RECEIVED' || s === 'COMPLETED') return 3;
    return 0;
  };

  return (
    <div className="min-h-screen bg-slate-100 pb-14">
      {/* Branded Staff Top Header */}
      <header className="bg-slate-900 text-white border-b border-slate-800 sticky top-0 z-20 shadow-md">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-purple-600/30 border border-purple-500/40 text-purple-200 flex items-center justify-center shrink-0">
              <UserCheck className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-purple-300">
                  Health Express • Field Partner
                </span>
                {profile.employee_code && (
                  <span className="text-[10px] font-mono bg-slate-800 text-slate-300 px-1.5 py-0.5 rounded border border-slate-700">
                    {profile.employee_code}
                  </span>
                )}
              </div>
              <h1 className="text-base font-extrabold text-white leading-tight">{profile.full_name}</h1>
              <p className="text-[11px] text-slate-400">
                {profile.active_city || 'Bengaluru'}
                {profile.vehicle_number ? ` • ${profile.vehicle_number}` : ''}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <select
              value={profile.availability_status || 'AVAILABLE'}
              disabled={isUpdatingDuty}
              onChange={(e) => handleAvailabilityChange(e.target.value)}
              aria-label="Duty status"
              className={`text-xs font-bold px-3 py-1.5 rounded-xl border cursor-pointer outline-none ${currentDutyMeta.tone}`}
            >
              {PHLEBOTOMIST_AVAILABILITY.map((item) => (
                <option key={item.value} value={item.value} className="bg-white text-slate-900">
                  Status: {item.label}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => loadJobs(profile.id)}
              disabled={isLoadingJobs}
              aria-label="Refresh jobs"
              title="Refresh jobs"
              className="p-2 rounded-xl bg-slate-800 border border-slate-700 text-slate-200 hover:bg-slate-700 disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw className={`w-4 h-4 ${isLoadingJobs ? 'animate-spin' : ''}`} />
            </button>

            <button
              type="button"
              onClick={handleSwitchStaffAccount}
              className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-rose-950/70 border border-slate-700 hover:border-rose-700 text-xs font-bold text-slate-200 hover:text-rose-200 cursor-pointer"
            >
              Sign Out
            </button>
          </div>
        </div>
      </header>

      {/* Main 2-Column Workspace */}
      <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Sidebar: Partner Summary & Visit Guide */}
        <aside className="lg:col-span-4 space-y-4">
          {/* Today's Stats */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
                Today&apos;s Overview
              </h2>
              <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${currentDutyMeta.tone}`}>
                {currentDutyMeta.label}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="p-3.5 rounded-xl bg-purple-50 border border-purple-100">
                <div className="text-[11px] font-bold text-purple-700">Active Visits</div>
                <div className="text-2xl font-black text-purple-950 mt-0.5">{activeJobs.length}</div>
              </div>
              <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-100">
                <div className="text-[11px] font-bold text-emerald-700">Completed</div>
                <div className="text-2xl font-black text-emerald-950 mt-0.5">{historyJobs.length}</div>
              </div>
            </div>
            <div className="text-xs text-slate-600 bg-slate-50 rounded-xl p-3 border border-slate-200/70 flex items-center justify-between">
              <span className="font-semibold">Live GPS Sharing</span>
              <span className={`font-bold ${gpsStatus.active ? 'text-emerald-700' : 'text-slate-500'}`}>
                {gpsStatus.active ? '● Streaming' : 'Starts when En Route'}
              </span>
            </div>
          </div>

          {/* 4-Step Field Guide */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 space-y-3">
            <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
              How Each Visit Works
            </h2>
            <ol className="space-y-2.5 text-xs text-slate-600">
              <li className="flex items-start gap-2.5">
                <span className="w-5 h-5 rounded-full bg-purple-100 text-purple-800 font-extrabold flex items-center justify-center shrink-0 text-[11px]">1</span>
                <span><strong className="text-slate-900">Accept Visit</strong> to unlock patient contact &amp; Google Maps navigation.</span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="w-5 h-5 rounded-full bg-purple-100 text-purple-800 font-extrabold flex items-center justify-center shrink-0 text-[11px]">2</span>
                <span>Tap <strong className="text-slate-900">En Route</strong> when leaving so GPS updates live for Admin &amp; patient.</span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="w-5 h-5 rounded-full bg-purple-100 text-purple-800 font-extrabold flex items-center justify-center shrink-0 text-[11px]">3</span>
                <span>Verify <strong className="text-slate-900">Patient OTP</strong>, collect sample &amp; enter tube barcode (+ COD if cash).</span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="w-5 h-5 rounded-full bg-purple-100 text-purple-800 font-extrabold flex items-center justify-center shrink-0 text-[11px]">4</span>
                <span>Drop sample at the partner lab and tap <strong className="text-slate-900">Handed Over</strong>.</span>
              </li>
            </ol>
          </div>
        </aside>

        {/* Right Main Column: Tabs + Job Cards */}
        <main className="lg:col-span-8 space-y-4">
          {/* Clean Segmented Tabs */}
          <div className="bg-white rounded-2xl border border-slate-200 p-1.5 shadow-2xs grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => setActiveTab('active')}
              className={`py-2.5 px-3 rounded-xl text-xs font-extrabold transition cursor-pointer ${
                activeTab === 'active'
                  ? 'bg-purple-700 text-white shadow-xs'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              Active Visits ({activeJobs.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('history')}
              className={`py-2.5 px-3 rounded-xl text-xs font-extrabold transition cursor-pointer ${
                activeTab === 'history'
                  ? 'bg-purple-700 text-white shadow-xs'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              Completed History ({historyJobs.length})
            </button>
          </div>
        {/* Phase 8: Offline & Sync Queue Banner */}
        {(isOffline || queuedActions.length > 0) && (
          <div className="bg-amber-50 border border-amber-200 rounded-2xl p-3.5 text-xs space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold text-amber-950">
                {isOffline
                  ? 'You are offline — permitted actions are queued safely on this device.'
                  : `${queuedActions.length} queued offline action(s)`}
              </span>
              {!isOffline && queuedActions.some((item) => item.status === 'PENDING') && (
                <button
                  type="button"
                  disabled={isSyncingQueue}
                  onClick={syncOfflineQueue}
                  className="px-3 py-1 rounded-lg bg-amber-900 text-white font-bold disabled:opacity-50"
                >
                  {isSyncingQueue ? 'Syncing...' : 'Sync Now'}
                </button>
              )}
            </div>
            {queuedActions
              .filter((item) => item.status === 'CONFLICT')
              .map((conflict) => (
                <div
                  key={conflict.id}
                  className="bg-rose-50 border border-rose-200 rounded-xl px-3 py-2 flex items-center justify-between gap-2 text-rose-900"
                >
                  <span>
                    <strong>Sync Conflict ({conflict.type}):</strong> {conflict.conflictReason}
                  </span>
                  <button
                    type="button"
                    onClick={async () => {
                      await removeQueuedAction(conflict.id);
                      await refreshOfflineQueue();
                    }}
                    className="px-2 py-1 rounded bg-white border border-rose-200 font-semibold shrink-0"
                  >
                    Dismiss
                  </button>
                </div>
              ))}
          </div>
        )}
        {displayedJobs.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center space-y-2">
            <ClipboardList className="w-8 h-8 text-slate-400 mx-auto" />
            <p className="text-sm font-semibold text-slate-700">
              {activeTab === 'active' ? 'No active collection jobs assigned' : 'No completed or past jobs yet'}
            </p>
            <p className="text-xs text-slate-500">
              {activeTab === 'active'
                ? 'Keep your status Online to receive new sample collection assignments.'
                : 'Completed handovers and past visits will appear here.'}
            </p>
          </div>
        ) : (
          displayedJobs.map((job) => {
            const statusMeta = getJobStatusMeta(job.status);
            const nextAction = getNextPhlebotomistAction(job.status);
            const effectiveAddress = job.delivery_address || job.special_instructions || '';
            const navUrl = buildNavigationUrl({
              deliveryAddress: effectiveAddress,
              landmark: job.landmark,
              city: job.city,
              pincode: job.pincode
            });
            const showExtraNotes =
              Boolean(job.special_instructions) &&
              String(job.special_instructions).trim() !== String(job.delivery_address || '').trim();
            const items = Array.isArray(job.items) ? job.items : [];
            const isBusy = busyJobId === job.id;
            const stepIdx = getVisitStepIndex(job.status);

            return (
              <div
                key={job.id}
                className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 sm:p-5 space-y-4"
              >
                {/* Card Header */}
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-extrabold text-slate-900 font-mono">{job.job_code}</span>
                      {job.order_code && (
                        <span className="text-xs font-semibold text-purple-700 bg-purple-50 px-2 py-0.5 rounded-md border border-purple-200">
                          {job.order_code}
                        </span>
                      )}
                      {job.payment_method && (
                        <span className={`text-[11px] font-bold px-2 py-0.5 rounded-md border ${
                          String(job.payment_method).toUpperCase() === 'COD'
                            ? 'bg-amber-50 text-amber-800 border-amber-200'
                            : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        }`}>
                          {String(job.payment_method).toUpperCase() === 'COD'
                            ? `Collect ₹${Number(job.total_amount || 0).toLocaleString('en-IN')} COD`
                            : 'Prepaid Online'}
                        </span>
                      )}
                      {job.priority && job.priority !== 'NORMAL' && (
                        <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-rose-100 text-rose-700">
                          {job.priority}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-3 text-xs text-slate-600 mt-1.5">
                      <span className="inline-flex items-center gap-1 font-medium">
                        <Calendar className="w-3.5 h-3.5 text-purple-600" />
                        {job.scheduled_date}
                      </span>
                      <span className="inline-flex items-center gap-1 font-medium">
                        <Clock className="w-3.5 h-3.5 text-purple-600" />
                        {job.scheduled_slot}
                      </span>
                    </div>
                  </div>
                  <span className={`text-xs font-bold px-2.5 py-1 rounded-full shrink-0 ${statusMeta.badge}`}>
                    {statusMeta.label}
                  </span>
                </div>

                {/* 4-Step Visit Progress Indicator */}
                <div className="grid grid-cols-4 gap-1.5 text-[10px] font-bold">
                  {['1. Accept', '2. En Route', '3. Collect', '4. Handover'].map((label, i) => (
                    <div
                      key={label}
                      className={`py-1.5 px-2 rounded-lg text-center border ${
                        i <= stepIdx
                          ? 'bg-purple-50 text-purple-800 border-purple-200'
                          : 'bg-slate-50 text-slate-400 border-slate-100'
                      }`}
                    >
                      {label}
                    </div>
                  ))}
                </div>

                {/* Patient & Address */}
                <div className="bg-slate-50 rounded-xl border border-slate-200/70 p-3.5 space-y-2 text-sm">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-slate-900">
                      {job.customer_name || (job.status === 'ASSIGNED' ? 'Accept visit to view patient contact' : 'Patient')}
                    </span>
                    {job.customer_phone && (
                      <a
                        href={`tel:${job.customer_phone}`}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-purple-700 text-white text-xs font-bold hover:bg-purple-800"
                      >
                        <Phone className="w-3 h-3" />
                        Call Patient
                      </a>
                    )}
                  </div>

                  {effectiveAddress && (
                    <div className="flex items-start justify-between gap-2 text-xs text-slate-600">
                      <span className="inline-flex items-start gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-slate-500 shrink-0 mt-0.5" />
                        <span>
                          {effectiveAddress}
                          {job.landmark ? `, ${job.landmark}` : ''}
                          {job.pincode && !effectiveAddress.includes(job.pincode) ? ` - ${job.pincode}` : ''}
                        </span>
                      </span>
                      {navUrl && (
                        <a
                          href={navUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-slate-800 font-semibold shrink-0 hover:bg-slate-100"
                        >
                          <Navigation className="w-3.5 h-3.5 text-purple-700" />
                          Navigate
                        </a>
                      )}
                    </div>
                  )}
                </div>

                {/* Approved Test Checklist */}
                {items.length > 0 && (
                  <div className="space-y-1.5">
                    <p className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                      <TestTube2 className="w-3.5 h-3.5 text-purple-600" />
                      Approved Tests ({items.length})
                    </p>
                    <ul className="space-y-1">
                      {items.map((item, idx) => (
                        <li
                          key={item.id || item.service_code || idx}
                          className="text-xs text-slate-700 bg-slate-50 rounded-lg px-2.5 py-1.5 flex items-center justify-between"
                        >
                          <span className="font-medium">{item.name || item.service_name}</span>
                          {item.quantity > 1 && (
                            <span className="text-slate-500 font-semibold">×{item.quantity}</span>
                          )}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Payment & Clinical Instructions */}
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  {job.payment_method && (
                    <span
                      className={`px-2.5 py-1 rounded-lg font-semibold ${
                        job.payment_method === 'COD' && job.payment_status !== 'PAID'
                          ? 'bg-amber-50 text-amber-800 border border-amber-200'
                          : 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                      }`}
                    >
                      {job.payment_method === 'COD' && job.payment_status !== 'PAID'
                        ? `Collect COD: ₹${Number(job.total_amount || 0).toFixed(0)}`
                        : `Paid (${job.payment_method})`}
                    </span>
                  )}
                  {job.payment_method === 'COD' && job.payment_status !== 'PAID' && (
                    <button
                      type="button"
                      onClick={() => {
                        setCodFormJobId(codFormJobId === job.id ? null : job.id);
                        setCodMethod('CASH');
                        setCodUpiRef('');
                      }}
                      className="px-2.5 py-1 rounded-lg bg-purple-700 hover:bg-purple-800 text-white font-bold cursor-pointer"
                    >
                      {codFormJobId === job.id ? 'Close COD Form' : 'Mark COD Collected'}
                    </button>
                  )}
                  {job.is_recollection && (
                    <span className="px-2.5 py-1 rounded-lg font-semibold bg-rose-50 text-rose-700 border border-rose-200">
                      Recollection Visit
                    </span>
                  )}
                </div>

                {showExtraNotes && job.delivery_address && (
                  <div className="text-xs text-slate-700 bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 flex items-start gap-2">
                    <MapPin className="w-4 h-4 text-purple-600 shrink-0 mt-0.5" />
                    <div>
                      <span className="font-bold text-slate-900">Additional Notes: </span>
                      <span>{job.special_instructions}</span>
                    </div>
                  </div>
                )}

                {codFormJobId === job.id && job.payment_method === 'COD' && job.payment_status !== 'PAID' && (
                  <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 space-y-2.5 text-xs">
                    <div className="font-bold text-amber-950">
                      Record Doorstep COD Collection (₹{Number(job.total_amount || 0).toFixed(0)})
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => setCodMethod('CASH')}
                        className={`px-3 py-1.5 rounded-lg font-bold border cursor-pointer ${
                          codMethod === 'CASH'
                            ? 'bg-amber-600 text-white border-amber-700'
                            : 'bg-white text-slate-700 border-slate-200'
                        }`}
                      >
                        Cash Collected
                      </button>
                      <button
                        type="button"
                        onClick={() => setCodMethod('UPI_QR')}
                        className={`px-3 py-1.5 rounded-lg font-bold border cursor-pointer ${
                          codMethod === 'UPI_QR'
                            ? 'bg-purple-700 text-white border-purple-800'
                            : 'bg-white text-slate-700 border-slate-200'
                        }`}
                      >
                        UPI / QR Paid
                      </button>
                    </div>
                    {codMethod === 'UPI_QR' && (
                      <input
                        type="text"
                        value={codUpiRef}
                        onChange={(e) => setCodUpiRef(e.target.value)}
                        placeholder="Enter UPI Transaction Reference / UTR *"
                        className="w-full px-3 py-2 rounded-lg border border-amber-300 bg-white text-xs"
                      />
                    )}
                    <button
                      type="button"
                      disabled={isRecordingCod}
                      onClick={async () => {
                        setIsRecordingCod(true);
                        const res = await recordPhlebotomistCodCollection({
                          jobId: job.id,
                          collectionMethod: codMethod,
                          upiReference: codMethod === 'UPI_QR' ? codUpiRef : ''
                        });
                        setIsRecordingCod(false);
                        if (!res.success) {
                          toast.error(res.error || 'Could not record COD collection.');
                          return;
                        }
                        toast.success('COD collection recorded and synced with Admin.');
                        setCodFormJobId(null);
                        if (profile?.id) loadJobs(profile.id);
                      }}
                      className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-bold cursor-pointer"
                    >
                      {isRecordingCod ? 'Saving...' : 'Confirm COD Received'}
                    </button>
                  </div>
                )}

                {job.status === 'EN_ROUTE' && (
                  <div
                    className={`text-xs rounded-xl px-3 py-2 border flex items-center justify-between ${
                      gpsStatus.active
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                        : 'bg-amber-50 border-amber-200 text-amber-800'
                    }`}
                  >
                    <span className="font-semibold">
                      {gpsStatus.active
                        ? 'Live GPS sharing active for this trip'
                        : gpsStatus.error || 'Waiting for GPS signal...'}
                    </span>
                    {gpsStatus.lastSentAt && (
                      <span className="text-[11px] font-mono">
                        {new Date(gpsStatus.lastSentAt).toLocaleTimeString('en-IN', {
                          hour: '2-digit',
                          minute: '2-digit'
                        })}
                      </span>
                    )}
                  </div>
                )}

                {/* Phase 7: Sample Barcode Capture & List */}
                {['IN_PROGRESS', 'SAMPLE_COLLECTED', 'HANDED_OVER', 'COMPLETED'].includes(job.status) && (
                  <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-2.5 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-800 uppercase tracking-wider text-[11px]">
                        Barcoded Samples ({(samplesByJob[job.id] || []).length})
                      </span>
                    </div>

                    {(samplesByJob[job.id] || []).length > 0 && (
                      <ul className="space-y-1.5">
                        {(samplesByJob[job.id] || []).map((sample) => {
                          const sMeta = getSampleStatusMeta(sample.status);
                          return (
                            <li
                              key={sample.id}
                              className="bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 flex items-center justify-between gap-2"
                            >
                              <div>
                                <span className="font-mono font-bold text-slate-900">
                                  {sample.barcode || 'NO-BARCODE'}
                                </span>
                                <span className="text-slate-600 ml-2">
                                  {sample.sample_type}
                                  {sample.tube_type ? ` • ${sample.tube_type}` : ''}
                                </span>
                              </div>
                              <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${sMeta.badge}`}>
                                {sMeta.label}
                              </span>
                            </li>
                          );
                        })}
                      </ul>
                    )}

                    {['IN_PROGRESS', 'SAMPLE_COLLECTED'].includes(job.status) && (
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
                        <input
                          type="text"
                          placeholder="Scan / enter barcode"
                          value={(sampleForms[job.id]?.barcode) || ''}
                          onChange={(e) =>
                            setSampleForms((prev) => ({
                              ...prev,
                              [job.id]: {
                                sampleType: prev[job.id]?.sampleType || SAMPLE_TYPES[0].value,
                                tubeType: prev[job.id]?.tubeType || SAMPLE_TUBE_TYPES[0].value,
                                barcode: e.target.value.toUpperCase()
                              }
                            }))
                          }
                          className="bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs font-mono font-semibold"
                        />
                        <select
                          value={(sampleForms[job.id]?.tubeType) || SAMPLE_TUBE_TYPES[0].value}
                          onChange={(e) =>
                            setSampleForms((prev) => ({
                              ...prev,
                              [job.id]: {
                                barcode: prev[job.id]?.barcode || '',
                                sampleType: prev[job.id]?.sampleType || SAMPLE_TYPES[0].value,
                                tubeType: e.target.value
                              }
                            }))
                          }
                          className="bg-white border border-slate-300 rounded-lg px-2 py-1.5 text-xs"
                        >
                          {SAMPLE_TUBE_TYPES.map((t) => (
                            <option key={t.value} value={t.value}>
                              {t.label}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          disabled={savingSampleJobId === job.id}
                          onClick={() => handleRegisterSample(job.id)}
                          className="py-1.5 px-3 rounded-lg bg-teal-700 text-white font-bold hover:bg-teal-800 disabled:opacity-50"
                        >
                          {savingSampleJobId === job.id ? 'Saving...' : 'Add Sample'}
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {/* Field Action Controls */}
                {nextAction && (
                  <div className="pt-2 border-t border-slate-100 space-y-2.5">
                    {nextAction.requiresOtp && (
                      <div className="flex items-center gap-2 bg-purple-50 border border-purple-200 rounded-xl p-2.5">
                        <KeyRound className="w-4 h-4 text-purple-700 shrink-0" />
                        <input
                          type="text"
                          inputMode="numeric"
                          maxLength={8}
                          placeholder="Enter patient collection OTP"
                          value={otpInputs[job.id] || ''}
                          onChange={(e) =>
                            setOtpInputs((prev) => ({ ...prev, [job.id]: e.target.value.replace(/\D/g, '') }))
                          }
                          className="w-full bg-white border border-purple-200 rounded-lg px-3 py-1.5 text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-purple-500"
                        />
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleAdvanceJob(job)}
                        className="flex-1 min-w-[180px] py-2.5 px-4 rounded-xl bg-purple-700 text-white text-sm font-bold hover:bg-purple-800 disabled:opacity-50 inline-flex items-center justify-center gap-2 transition"
                      >
                        <span>{isBusy ? 'Updating...' : nextAction.label}</span>
                        <ArrowRight className="w-4 h-4" />
                      </button>

                      {nextAction.canDecline && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => setDeclineModalJob(job)}
                          className="py-2.5 px-3 rounded-xl border border-slate-300 text-slate-700 text-xs font-semibold hover:bg-slate-50"
                        >
                          Return to Queue
                        </button>
                      )}

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => {
                          setIssueModalJob(job);
                          setMarkJobFailed(false);
                        }}
                        className="py-2.5 px-3 rounded-xl border border-rose-200 text-rose-700 text-xs font-semibold hover:bg-rose-50 inline-flex items-center gap-1"
                      >
                        <AlertTriangle className="w-3.5 h-3.5" />
                        Report Issue
                      </button>
                    </div>
                  </div>
                )}

                {!nextAction && job.status === 'HANDED_OVER' && (
                  <div className="pt-2 border-t border-slate-100 flex items-center gap-2 text-xs text-emerald-700 font-semibold">
                    <CheckCircle2 className="w-4 h-4" />
                    Sample handed over — awaiting laboratory receipt acknowledgement.
                  </div>
                )}
              </div>
            );
          })
        )}
        </main>
      </div>

      {/* Decline / Return Job Modal */}
      {declineModalJob && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-end sm:items-center justify-center p-4">
          <form
            onSubmit={handleDeclineSubmit}
            className="w-full max-w-md bg-white rounded-2xl p-5 space-y-4 shadow-xl"
          >
            <h2 className="text-base font-extrabold text-slate-900">
              Return {declineModalJob.job_code} to Dispatch Queue
            </h2>
            <textarea
              rows={3}
              required
              placeholder="Explain why you cannot take this visit (e.g., distance or slot conflict)..."
              value={declineReason}
              onChange={(e) => setDeclineReason(e.target.value)}
              className="w-full border border-slate-300 rounded-xl p-3 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setDeclineModalJob(null);
                  setDeclineReason('');
                }}
                className="px-4 py-2 rounded-xl border border-slate-300 text-sm font-semibold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyJobId === declineModalJob.id}
                className="px-4 py-2 rounded-xl bg-slate-900 text-white text-sm font-bold disabled:opacity-50"
              >
                Confirm Return
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Report Issue Modal */}
      {issueModalJob && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-end sm:items-center justify-center p-4">
          <form
            onSubmit={handleIssueSubmit}
            className="w-full max-w-md bg-white rounded-2xl p-5 space-y-4 shadow-xl"
          >
            <h2 className="text-base font-extrabold text-slate-900">
              Report Issue — {issueModalJob.job_code}
            </h2>

            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-700">Issue Type</label>
              <select
                value={issueType}
                onChange={(e) => setIssueType(e.target.value)}
                className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-purple-500"
              >
                {PHLEBOTOMIST_ISSUE_TYPES.map((item) => (
                  <option key={item.value} value={item.value}>
                    {item.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-700">Details</label>
              <textarea
                rows={3}
                required
                placeholder="Describe what happened at the visit..."
                value={issueDescription}
                onChange={(e) => setIssueDescription(e.target.value)}
                className="w-full border border-slate-300 rounded-xl p-3 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
              />
            </div>

            {getNextPhlebotomistAction(issueModalJob.status)?.canFail && (
              <label className="flex items-start gap-2 text-xs text-rose-800 bg-rose-50 border border-rose-200 rounded-xl p-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={markJobFailed}
                  onChange={(e) => setMarkJobFailed(e.target.checked)}
                  className="mt-0.5"
                />
                <span>
                  Also mark this visit as <strong>FAILED</strong> (use only if collection cannot be completed today).
                </span>
              </label>
            )}

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setIssueModalJob(null);
                  setIssueDescription('');
                  setMarkJobFailed(false);
                }}
                className="px-4 py-2 rounded-xl border border-slate-300 text-sm font-semibold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmittingIssue}
                className="px-4 py-2 rounded-xl bg-rose-600 text-white text-sm font-bold disabled:opacity-50"
              >
                {isSubmittingIssue ? 'Submitting...' : 'Submit Report'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
