import { supabase, isSupabaseConfigured } from '../lib/supabase.js';

export async function fetchOperationsExceptionsAndSla(delayMinutes = 30) {
  if (!isSupabaseConfigured || !supabase) {
    return { open_issues: [], delayed_jobs: [], sla_threshold_minutes: delayMinutes };
  }
  const { data, error } = await supabase.rpc('get_operations_exceptions_and_sla', {
    p_delay_minutes: delayMinutes
  });
  if (error) throw error;
  return data || { open_issues: [], delayed_jobs: [], sla_threshold_minutes: delayMinutes };
}

export async function fetchOperationsPerformanceReport(days = 7) {
  if (!isSupabaseConfigured || !supabase) return null;
  const { data, error } = await supabase.rpc('get_operations_performance_report', {
    p_days: days
  });
  if (error) throw error;
  return data;
}

export async function resolveOperationalIssue({ issueId, resolutionStatus = 'RESOLVED', resolutionNotes = 'Resolved by operations' }) {
  const { data, error } = await supabase.rpc('resolve_job_operational_issue', {
    p_issue_id: issueId,
    p_resolution_status: resolutionStatus,
    p_resolution_notes: resolutionNotes
  });
  if (error) throw error;
  return data;
}
