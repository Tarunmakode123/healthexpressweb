import { supabase, isSupabaseConfigured } from '../lib/supabase.js';

function formatShortTime(ts) {
  if (!ts) return null;
  try {
    return new Date(ts).toLocaleTimeString('en-IN', {
      hour: '2-digit',
      minute: '2-digit'
    });
  } catch {
    return null;
  }
}

export function getPatientJobStatusLabel(status) {
  const labels = {
    PENDING_ASSIGNMENT: 'Scheduling Phlebotomist',
    ASSIGNED: 'Phlebotomist Assigned',
    ACCEPTED: 'Visit Confirmed',
    EN_ROUTE: 'Phlebotomist On The Way',
    ARRIVED: 'Phlebotomist Arrived',
    IN_PROGRESS: 'Sample Collection In Progress',
    SAMPLE_COLLECTED: 'Sample Collected',
    HANDED_OVER: 'Received at Laboratory',
    COMPLETED: 'Processing / Completed',
    FAILED: 'Visit Issue Reported',
    CANCELLED: 'Visit Cancelled',
    RESCHEDULED: 'Visit Rescheduled'
  };
  return labels[status] || status || 'Confirmed';
}

/**
 * Builds the 5-stage patient milestone list from both the order record
 * and the latest Phase 1/2 collection_job (when available).
 */
export function buildPatientMilestones(order, activeJob = null) {
  if (!order) return [];

  const orderStatus = String(order.order_status || 'PENDING').toUpperCase();
  const jobStatus = String(activeJob?.status || '').toUpperCase();
  const hasReport = Boolean(order.report_url);

  let currentStep = 1;
  if (hasReport || orderStatus === 'COMPLETED') {
    currentStep = 5;
  } else if (
    jobStatus === 'HANDED_OVER' ||
    jobStatus === 'COMPLETED' ||
    orderStatus === 'PROCESSING' ||
    orderStatus === 'IN_LAB'
  ) {
    currentStep = 4;
  } else if (
    jobStatus === 'SAMPLE_COLLECTED' ||
    orderStatus === 'COLLECTED' ||
    orderStatus === 'EN_ROUTE_TO_LAB'
  ) {
    currentStep = 3;
  } else if (
    ['ASSIGNED', 'ACCEPTED', 'EN_ROUTE', 'ARRIVED', 'IN_PROGRESS'].includes(jobStatus) ||
    ['ASSIGNED', 'EN_ROUTE', 'CONFIRMED'].includes(orderStatus)
  ) {
    currentStep = 2;
  }

  const assignedTime = formatShortTime(activeJob?.accepted_at || activeJob?.assigned_at);
  const collectedTime = formatShortTime(activeJob?.collected_at);
  const handedOverTime = formatShortTime(activeJob?.handed_over_at);

  return [
    {
      id: 1,
      title: 'Booking Confirmed',
      desc: 'Order received & scheduled in slot',
      time: order.created_at
        ? new Date(order.created_at).toLocaleDateString('en-IN', { month: 'short', day: 'numeric' })
        : 'Confirmed',
      completed: currentStep >= 1,
      active: currentStep === 1
    },
    {
      id: 2,
      title: 'Phlebotomist Assigned',
      desc: activeJob?.status ? getPatientJobStatusLabel(activeJob.status) : 'Vaccinated specialist with sterile kit',
      time: assignedTime || (currentStep >= 2 ? 'Assigned' : 'Scheduled'),
      completed: currentStep >= 2,
      active: currentStep === 2
    },
    {
      id: 3,
      title: 'Home Sample Collection',
      desc: 'Vacutainer barcoded & cold-chain sealed',
      time: collectedTime || (currentStep >= 3 ? 'Collected' : 'Pending visit'),
      completed: currentStep >= 3,
      active: currentStep === 3
    },
    {
      id: 4,
      title: 'Lab Analysis',
      desc: 'NABL-accredited diagnostic analysis',
      time: handedOverTime || (currentStep >= 4 ? 'Under Processing' : 'Pending sample'),
      completed: currentStep >= 4,
      active: currentStep === 4
    },
    {
      id: 5,
      title: 'Diagnostic Report Ready',
      desc: 'Digital report verified by pathologist',
      time: hasReport ? 'Ready to Download' : 'Within 6-24 hrs',
      completed: currentStep >= 5,
      active: currentStep === 5
    }
  ];
}

export async function fetchPatientCollectionTracking(orderId) {
  if (!orderId || !isSupabaseConfigured || !supabase) return null;
  const { data, error } = await supabase.rpc('get_patient_collection_job_tracking', {
    p_order_id: orderId
  });
  if (error) {
    return null;
  }
  return data;
}

export async function fetchPatientCollectionOtp(orderId) {
  if (!orderId || !isSupabaseConfigured || !supabase) return null;
  const { data, error } = await supabase.rpc('get_patient_collection_otp', {
    p_order_id: orderId
  });
  if (error) {
    return null;
  }
  return data?.available ? data : null;
}
