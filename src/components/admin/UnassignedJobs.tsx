import React, { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase';
import toast from '../common/Toast';

interface Job {
  id: string;
  order_id: string;
  patient_name: string;
  patient_contact: string;
  address: string;
  city: string;
  pincode: string;
  scheduled_date: string;
  scheduled_time_slot: string;
  status: string;
}

interface Props {
  onAssign: (job: Job) => void;
  onReassign?: (job: Job) => void;
}

const UnassignedJobs: React.FC<Props> = ({ onAssign, onReassign }) => {
  const [jobs, setJobs] = useState<Job[]>([]);

  const fetchJobs = async () => {
    const { data, error } = await supabase
      .from<Job>('collection_jobs')
      .select('*')
      .is('phlebotomist_id', null);
    if (error) {
      toast.error('Failed to load unassigned jobs');
    } else {
      setJobs(data ?? []);
    }
  };

  useEffect(() => {
    fetchJobs();
    const channel = supabase.channel('public:collection_jobs');
    channel
      .on('postgres_changes', { event: '*', schema: 'public', table: 'collection_jobs' }, () => {
        fetchJobs();
      })
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  return (
    <div className="p-4">
      <h2 className="text-xl font-semibold mb-4">Unassigned Jobs</h2>
      <table className="min-w-full bg-white">
        <thead>
          <tr>
            <th className="px-4 py-2">Order ID</th>
            <th className="px-4 py-2">Patient</th>
            <th className="px-4 py-2">Address</th>
            <th className="px-4 py-2">Scheduled</th>
            <th className="px-4 py-2">Status</th>
            <th className="px-4 py-2">Action</th>
          </tr>
        </thead>
        <tbody>
          {jobs.map(job => (
            <tr key={job.id} className="border-t">
              <td className="px-4 py-2">{job.order_id}</td>
              <td className="px-4 py-2">{job.patient_name}</td>
              <td className="px-4 py-2">{job.address}, {job.city} - {job.pincode}</td>
              <td className="px-4 py-2">{job.scheduled_date} {job.scheduled_time_slot}</td>
              <td className="px-4 py-2">{job.status}</td>
              <td className="px-4 py-2">
                <button className="bg-blue-600 text-white px-2 py-1 rounded" onClick={() => onAssign(job)}>
                  Assign
                </button>
                {onReassign && (
                  <button className="bg-gray-600 text-white px-2 py-1 rounded ml-2" onClick={() => onReassign(job)}>
                    Reassign
                  </button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};

export default UnassignedJobs;
