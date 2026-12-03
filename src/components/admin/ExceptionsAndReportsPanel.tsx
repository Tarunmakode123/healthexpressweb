// Exceptions, SLA Alerts & Operational Reporting Panel – Phase 8 (Hardening & Rollout)
import React, { useCallback, useEffect, useState } from 'react';
import {
  fetchOperationsExceptionsAndSla,
  fetchOperationsPerformanceReport,
  resolveOperationalIssue
} from '../../services/operationsReportService';
import toast from '../common/Toast';

const ExceptionsAndReportsPanel: React.FC = () => {
  const [delayMinutes, setDelayMinutes] = useState<number>(30);
  const [report, setReport] = useState<any>(null);
  const [exceptions, setExceptions] = useState<{ open_issues: any[]; delayed_jobs: any[] }>({
    open_issues: [],
    delayed_jobs: []
  });
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [resolvingId, setResolvingId] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setIsLoading(true);
    try {
      const [slaData, reportData] = await Promise.all([
        fetchOperationsExceptionsAndSla(delayMinutes),
        fetchOperationsPerformanceReport(7)
      ]);
      setExceptions(slaData);
      setReport(reportData);
    } catch (err: any) {
      toast.error(err?.message || 'Unable to load operations reports.');
    } finally {
      setIsLoading(false);
    }
  }, [delayMinutes]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleResolveIssue = async (issueId: string) => {
    const notes = window.prompt('Resolution notes (optional):', 'Resolved by operations');
    if (notes === null) return;
    setResolvingId(issueId);
    try {
      await resolveOperationalIssue({
        issueId,
        resolutionStatus: 'RESOLVED',
        resolutionNotes: notes.trim() || 'Resolved by operations'
      });
      toast.success('Operational issue resolved.');
      await loadData();
    } catch (err: any) {
      toast.error(err?.message || 'Could not resolve issue.');
    } finally {
      setResolvingId(null);
    }
  };

  return (
    <div className="bg-white rounded-lg shadow p-4 mt-6 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold text-gray-900">Exceptions, SLA Alerts &amp; 7-Day Reports</h2>
          <p className="text-xs text-gray-500">
            Monitor delayed visits, field issues, sample rejections, and weekly fulfillment metrics.
          </p>
        </div>

        <div className="flex items-center gap-2 text-xs">
          <label className="text-gray-600 font-medium">SLA Threshold (min):</label>
          <select
            value={delayMinutes}
            onChange={(e) => setDelayMinutes(Number(e.target.value))}
            className="border border-gray-300 rounded px-2 py-1 bg-white"
          >
            <option value={15}>15 min</option>
            <option value={30}>30 min</option>
            <option value={60}>60 min</option>
          </select>
          <button
            type="button"
            onClick={loadData}
            className="px-3 py-1 rounded border border-gray-300 font-medium hover:bg-gray-50"
          >
            Refresh
          </button>
        </div>
      </div>

      {/* 7-Day Metrics */}
      {report && (
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3 text-center">
          <div className="bg-slate-50 border rounded p-2.5">
            <div className="text-xs text-gray-500">Total Jobs</div>
            <div className="text-lg font-bold text-gray-900">{report.total_jobs}</div>
          </div>
          <div className="bg-emerald-50 border border-emerald-200 rounded p-2.5">
            <div className="text-xs text-emerald-700">Collected/Done</div>
            <div className="text-lg font-bold text-emerald-900">{report.completed_jobs}</div>
          </div>
          <div className="bg-rose-50 border border-rose-200 rounded p-2.5">
            <div className="text-xs text-rose-700">Failed/Cancelled</div>
            <div className="text-lg font-bold text-rose-900">{report.failed_jobs}</div>
          </div>
          <div className="bg-amber-50 border border-amber-200 rounded p-2.5">
            <div className="text-xs text-amber-700">Reassignments</div>
            <div className="text-lg font-bold text-amber-900">{report.reassigned_jobs}</div>
          </div>
          <div className="bg-blue-50 border border-blue-200 rounded p-2.5">
            <div className="text-xs text-blue-700">Total Samples</div>
            <div className="text-lg font-bold text-blue-900">{report.total_samples}</div>
          </div>
          <div className="bg-rose-50 border border-rose-200 rounded p-2.5">
            <div className="text-xs text-rose-700">Rejected Samples</div>
            <div className="text-lg font-bold text-rose-900">{report.rejected_samples}</div>
          </div>
          <div className="bg-purple-50 border border-purple-200 rounded p-2.5">
            <div className="text-xs text-purple-700">Open Issues</div>
            <div className="text-lg font-bold text-purple-900">{report.open_issues}</div>
          </div>
        </div>
      )}

      {isLoading ? (
        <div className="text-sm text-gray-500">Loading exceptions &amp; SLA alerts...</div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* SLA Delayed Jobs */}
          <div className="border rounded-lg p-3 space-y-2">
            <h3 className="text-sm font-semibold text-gray-900">
              SLA Delay Alerts ({exceptions.delayed_jobs.length})
            </h3>
            {exceptions.delayed_jobs.length === 0 ? (
              <p className="text-xs text-gray-500">No jobs exceeding {delayMinutes} min SLA.</p>
            ) : (
              <ul className="space-y-2 text-xs">
                {exceptions.delayed_jobs.map((job) => (
                  <li key={job.job_id} className="bg-amber-50 border border-amber-200 rounded p-2.5 flex items-center justify-between gap-2">
                    <div>
                      <div className="font-bold text-gray-900">
                        {job.job_code} • {job.status}
                      </div>
                      <div className="text-gray-600">
                        {job.scheduled_date} {job.scheduled_slot} • {job.phlebotomist_name || 'Unassigned'}
                      </div>
                    </div>
                    <span className="px-2 py-0.5 rounded bg-amber-200 text-amber-900 font-bold shrink-0">
                      {job.minutes_since_update}m idle
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Open Field Issues */}
          <div className="border rounded-lg p-3 space-y-2">
            <h3 className="text-sm font-semibold text-gray-900">
              Open Field Issues ({exceptions.open_issues.length})
            </h3>
            {exceptions.open_issues.length === 0 ? (
              <p className="text-xs text-gray-500">No open operational issues.</p>
            ) : (
              <ul className="space-y-2 text-xs">
                {exceptions.open_issues.map((issue) => (
                  <li key={issue.issue_id} className="bg-rose-50 border border-rose-200 rounded p-2.5 flex items-start justify-between gap-2">
                    <div>
                      <div className="font-bold text-rose-900">
                        {issue.job_code} • {issue.issue_type}
                      </div>
                      <div className="text-gray-700 mt-0.5">{issue.description}</div>
                    </div>
                    <button
                      type="button"
                      disabled={resolvingId === issue.issue_id}
                      onClick={() => handleResolveIssue(issue.issue_id)}
                      className="px-2.5 py-1 rounded bg-emerald-600 text-white font-semibold hover:bg-emerald-700 disabled:opacity-50 shrink-0"
                    >
                      Resolve
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default ExceptionsAndReportsPanel;
