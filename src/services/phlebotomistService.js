import { supabase, isSupabaseConfigured } from '../lib/supabase.js';

export const PHLEBOTOMIST_AVAILABILITY = [
  { value: 'AVAILABLE', label: 'Online', tone: 'bg-emerald-100 text-emerald-800 border-emerald-200' },
  { value: 'BUSY', label: 'Busy', tone: 'bg-amber-100 text-amber-800 border-amber-200' },
  { value: 'ON_BREAK', label: 'On Break', tone: 'bg-sky-100 text-sky-800 border-sky-200' },
  { value: 'OFF_DUTY', label: 'Offline', tone: 'bg-slate-100 text-slate-700 border-slate-200' }
];

export const PHLEBOTOMIST_ISSUE_TYPES = [
  { value: 'PATIENT_UNAVAILABLE', label: 'Patient Unavailable' },
  { value: 'INCORRECT_ADDRESS', label: 'Incorrect Address' },
  { value: 'PATIENT_REFUSED', label: 'Patient Refused' },
  { value: 'DIFFICULT_VEIN', label: 'Difficult Vein / Collection' },
  { value: 'SAMPLE_HEMOLYZED', label: 'Sample Hemolyzed' },
  { value: 'EQUIPMENT_MALFUNCTION', label: 'Equipment / Kit Issue' },
  { value: 'TRAFFIC_DELAY', label: 'Traffic Delay' },
  { value: 'WEATHER_DELAY', label: 'Weather Delay' },
  { value: 'PAYMENT_DISPUTE', label: 'Payment / COD Issue' },
  { value: 'SAFETY_CONCERN', label: 'Safety Concern' },
  { value: 'OTHER', label: 'Other' }
];

export const ACTIVE_JOB_STATUSES = new Set([
  'ASSIGNED',
  'ACCEPTED',
  'EN_ROUTE',
  'ARRIVED',
  'IN_PROGRESS',
  'SAMPLE_COLLECTED'
]);

export function getNextPhlebotomistAction(status) {
  switch (status) {
    case 'ASSIGNED':
      return {
        nextStatus: 'ACCEPTED',
        label: 'Accept Job',
        requiresOtp: false,
        canDecline: true,
        canFail: false
      };
    case 'ACCEPTED':
      return {
        nextStatus: 'EN_ROUTE',
        label: 'Start Journey',
        requiresOtp: false,
        canDecline: true,
        canFail: false
      };
    case 'EN_ROUTE':
      return {
        nextStatus: 'ARRIVED',
        label: 'Mark Arrived',
        requiresOtp: false,
        canDecline: false,
        canFail: true
      };
    case 'ARRIVED':
      return {
        nextStatus: 'IN_PROGRESS',
        label: 'Verify OTP & Start Collection',
        requiresOtp: true,
        canDecline: false,
        canFail: true
      };
    case 'IN_PROGRESS':
      return {
        nextStatus: 'SAMPLE_COLLECTED',
        label: 'Mark Sample Collected',
        requiresOtp: false,
        canDecline: false,
        canFail: true
      };
    case 'SAMPLE_COLLECTED':
      return {
        nextStatus: 'HANDED_OVER',
        label: 'Mark Lab Handover',
        requiresOtp: false,
        canDecline: false,
        canFail: false
      };
    default:
      return null;
  }
}

export function buildNavigationUrl({ deliveryAddress, landmark, city, pincode } = {}) {
  const cleanAddress = typeof deliveryAddress === 'string'
    ? deliveryAddress.replace(/\b(?:pincode|pin|landmark)\s*:\s*/gi, '').trim()
    : '';
  const lowerAddr = cleanAddress.toLowerCase();

  const parts = [];
  if (cleanAddress) parts.push(cleanAddress);
  if (typeof landmark === 'string' && landmark.trim() && !lowerAddr.includes(landmark.trim().toLowerCase())) {
    parts.push(landmark.trim());
  }
  if (typeof city === 'string' && city.trim() && !lowerAddr.includes(city.trim().toLowerCase())) {
    parts.push(city.trim());
  }
  if (typeof pincode === 'string' && pincode.trim() && !lowerAddr.includes(pincode.trim().toLowerCase())) {
    parts.push(pincode.trim());
  }

  const query = parts.join(', ');
  if (!query) return null;
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(query)}&travelmode=driving`;
}

export function getJobStatusMeta(status) {
  const map = {
    ASSIGNED: { label: 'Assigned', badge: 'bg-indigo-100 text-indigo-800' },
    ACCEPTED: { label: 'Accepted', badge: 'bg-blue-100 text-blue-800' },
    EN_ROUTE: { label: 'En Route', badge: 'bg-amber-100 text-amber-800' },
    ARRIVED: { label: 'Arrived', badge: 'bg-purple-100 text-purple-800' },
    IN_PROGRESS: { label: 'Collecting', badge: 'bg-fuchsia-100 text-fuchsia-800' },
    SAMPLE_COLLECTED: { label: 'Collected', badge: 'bg-teal-100 text-teal-800' },
    HANDED_OVER: { label: 'Handed Over', badge: 'bg-emerald-100 text-emerald-800' },
    COMPLETED: { label: 'Completed', badge: 'bg-emerald-100 text-emerald-900' },
    FAILED: { label: 'Failed', badge: 'bg-rose-100 text-rose-800' },
    CANCELLED: { label: 'Cancelled', badge: 'bg-slate-200 text-slate-700' },
    RESCHEDULED: { label: 'Rescheduled', badge: 'bg-orange-100 text-orange-800' }
  };
  return map[status] || { label: status || 'Unknown', badge: 'bg-slate-100 text-slate-700' };
}

export async function getPhlebotomistProfile() {
  if (!isSupabaseConfigured || !supabase) {
    throw new Error('Supabase is not configured.');
  }
  const { data, error } = await supabase.rpc('get_phlebotomist_self_profile');
  if (error) throw error;
  return data;
}

export async function updatePhlebotomistAvailability(availabilityStatus) {
  const { data, error } = await supabase.rpc('update_phlebotomist_self_profile', {
    p_availability_status: availabilityStatus
  });
  if (error) throw error;
  return data;
}

export async function getAssignedCollectionJobs(phlebotomistId) {
  const { data, error } = await supabase.rpc('get_phlebotomist_assigned_jobs');
  if (!error && Array.isArray(data)) {
    return data;
  }

  // Fallback if Phase 4 RPC migration has not been applied yet
  const { data: rawJobs, error: fallbackError } = await supabase
    .from('collection_jobs')
    .select('*')
    .eq('phlebotomist_id', phlebotomistId)
    .order('scheduled_date', { ascending: true })
    .order('scheduled_slot', { ascending: true });
  if (fallbackError) throw fallbackError;
  return rawJobs || [];
}

export async function transitionCollectionJob({ jobId, newStatus, remarks = null, latitude = null, longitude = null }) {
  const { data, error } = await supabase.rpc('transition_collection_job_status', {
    p_job_id: jobId,
    p_new_status: newStatus,
    p_remarks: remarks,
    p_latitude: latitude,
    p_longitude: longitude
  });
  if (error) throw error;
  return data;
}

export async function verifyCollectionOtp(jobId, otpCode) {
  const { data, error } = await supabase.rpc('verify_collection_otp', {
    p_collection_job_id: jobId,
    p_otp_text: String(otpCode || '').trim()
  });
  if (error) throw error;
  return data === true;
}

export async function reportPhlebotomistIssue({ jobId, userId, issueType, description }) {
  const { data, error } = await supabase
    .from('job_operational_issues')
    .insert({
      job_id: jobId,
      issue_type: issueType,
      description: String(description || '').trim(),
      reported_by: userId,
      reported_role: 'PHLEBOTOMIST'
    })
    .select('id, issue_type, resolution_status, created_at')
    .single();
  if (error) throw error;
  return data;
}

export function getOptionalCoordinates() {
  return new Promise((resolve) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      resolve({ latitude: null, longitude: null });
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve({ latitude: pos.coords.latitude, longitude: pos.coords.longitude }),
      () => resolve({ latitude: null, longitude: null }),
      { enableHighAccuracy: true, timeout: 4000, maximumAge: 15000 }
    );
  });
}
