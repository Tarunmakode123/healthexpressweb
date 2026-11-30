import React, { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase';
import toast from '../common/Toast';

interface Job {
  id: string;
  order_id: string;
  patient_name?: string;
  patient_contact?: string;
  address?: string;
  city?: string;
  pincode?: string;
  scheduled_date?: string;
  scheduled_time_slot?: string;
  status?: string;
}

interface Sample {
  id: string;
  collection_job_id: string;
}

interface OTP {
  id: string;
  collection_job_id: string;
  otp_code: string;
  used: boolean;
}

interface LabHandover {
  id: string;
  collection_job_id: string;
}

interface Issue {
  id: string;
  collection_job_id: string;
  description: string;
  status: string;
}

interface JobDetailsModalProps {
  job: Job;
  onClose: () => void;
  onIssueResolved?: () => void;
}

const JobDetailsModal: React.FC<JobDetailsModalProps> = ({ job, onClose, onIssueResolved }) => {
  const [samples, setSamples] = useState<Sample[]>([]);
  const [otp, setOtp] = useState<OTP | null>(null);
  const [labHandover, setLabHandover] = useState<LabHandover | null>(null);
  const [issues, setIssues] = useState<Issue[]>([]);

  const fetchDetails = async () => {
    const { data: sampleData, error: sampleErr } = await supabase
      .from<Sample>('samples')
      .select('*')
      .eq('collection_job_id', job.id);
    if (!sampleErr) setSamples(sampleData ?? []);
    const { data: otpData, error: otpErr } = await supabase
      .from<OTP>('collection_otps')
      .select('*')
      .eq('collection_job_id', job.id)
      .single();
    if (!otpErr) setOtp(otpData ?? null);
    const { data: labData, error: labErr } = await supabase
      .from<LabHandover>('lab_handover_records')
      .select('*')
      .eq('collection_job_id', job.id)
      .single();
    if (!labErr) setLabHandover(labData ?? null);
    const { data: issueData, error: issueErr } = await supabase
      .from<Issue>('job_operational_issues')
      .select('*')
      .eq('collection_job_id', job.id);
    if (!issueErr) setIssues(issueData ?? []);
  };

  useEffect(() => {
    fetchDetails();
    const channel = supabase.channel('public:collection_jobs');
    channel
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'collection_jobs', filter: `id=eq.${job.id}` }, () => {
        fetchDetails();
      })
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [job.id]);

  const resolveIssue = async (issueId: string) => {
    const { error } = await supabase.rpc('resolve_job_operational_issue', { p_issue_id: issueId });
    if (error) {
      toast.error('Failed to resolve issue: ' + error.message);
    } else {
      toast.success('Issue resolved');
      if (onIssueResolved) onIssueResolved();
      fetchDetails();
    }
  };

  return (
    <div className="fixed inset-0 flex items-center justify-center bg-black bg-opacity-50 z-50">
      <div className="bg-white p-6 rounded shadow-lg w-full max-w-3xl overflow-y-auto max-h-screen relative">
        <h3 className="text-xl font-semibold mb-4">Job Details – {job.order_id}</h3>
        <button className="absolute top-2 right-2 text-gray-600" onClick={onClose}>✕</button>
        <section className="mb-4">
          <h4 className="font-medium">Basic Info</h4>
          <p>Patient: {job.patient_name} ({job.patient_contact})</p>
          <p>Address: {job.address}, {job.city} - {job.pincode}</p>
          <p>Scheduled: {job.scheduled_date} {job.scheduled_time_slot}</p>
          <p>Status: {job.status}</p>
        </section>
        <section className="mb-4">
          <h4 className="font-medium">Samples</h4>
          {samples.length === 0 ? <p>No samples recorded.</p> : (
            <ul className="list-disc pl-5">
              {samples.map(s => (
                <li key={s.id}>Sample ID: {s.id}</li>
              ))}
            </ul>
          )}
        </section>
        <section className="mb-4">
          <h4 className="font-medium">OTP</h4>
          {otp ? (
            <p>Code: {otp.otp_code} (Used: {otp.used ? 'Yes' : 'No'})</p>
          ) : <p>No OTP generated.</p>}
        </section>
        <section className="mb-4">
          <h4 className="font-medium">Lab Handover</h4>
          {labHandover ? <p>Record ID: {labHandover.id}</p> : <p>No handover recorded.</p>}
        </section>
        <section className="mb-4">
          <h4 className="font-medium">Operational Issues</h4>
          {issues.length === 0 ? (
            <p>No open issues.</p>
          ) : (
            <ul className="list-disc pl-5">
              {issues.map(issue => (
                <li key={issue.id} className="flex justify-between items-center">
                  <span>{issue.description} (Status: {issue.status})</span>
                  {issue.status !== 'resolved' && (
                    <button
                      className="bg-green-600 text-white px-2 py-1 rounded"
                      onClick={() => resolveIssue(issue.id)}
                    >
                      Resolve
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
        <div className="text-right mt-4">
          <button className="px-4 py-2 bg-gray-300 rounded" onClick={onClose}>Close</button>
        </div>
      </div>
    </div>
  );
};

export default JobDetailsModal;
