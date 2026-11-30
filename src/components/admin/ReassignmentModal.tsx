import React, { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase';
import toast from '../common/Toast';

interface Job {
  id: string;
  order_id: string;
  patient_name?: string;
  phlebotomist_id?: string;
}

interface Phlebotomist {
  id: string;
  name: string;
  city: string;
  active: boolean;
  availability: string;
}

interface ReassignmentModalProps {
  job: Job;
  currentPhlebotomistId?: string;
  onClose: () => void;
  onReassigned: () => void;
}

const ReassignmentModal: React.FC<ReassignmentModalProps> = ({ job, currentPhlebotomistId, onClose, onReassigned }) => {
  const [phlebotomists, setPhlebotomists] = useState<Phlebotomist[]>([]);
  const [selectedId, setSelectedId] = useState<string>(currentPhlebotomistId || '');
  const [loading, setLoading] = useState(false);

  const fetchEligible = async () => {
    const { data, error } = await supabase
      .from<Phlebotomist>('phlebotomists')
      .select('*')
      .eq('city', job.city)
      .eq('active', true)
      .order('assigned_jobs', { ascending: true });
    if (error) {
      toast.error('Failed to load phlebotomists');
    } else {
      setPhlebotomists(data ?? []);
    }
  };

  useEffect(() => {
    fetchEligible();
  }, []);

  const reassign = async () => {
    if (!selectedId) {
      toast.warn('Select a phlebotomist');
      return;
    }
    setLoading(true);
    const { error } = await supabase.rpc('assign_phlebotomist_to_job', {
      p_job_id: job.id,
      p_phlebotomist_id: selectedId,
    });
    setLoading(false);
    if (error) {
      toast.error('Reassignment failed: ' + error.message);
    } else {
      toast.success('Phlebotomist reassigned');
      onReassigned();
      onClose();
    }
  };

  return (
    <div className="fixed inset-0 flex items-center justify-center bg-black bg-opacity-50 z-50">
      <div className="bg-white p-6 rounded shadow-lg w-96">
        <h3 className="text-lg font-semibold mb-4">Reassign Phlebotomist</h3>
        <select
          className="w-full border p-2 mb-4"
          value={selectedId}
          onChange={e => setSelectedId(e.target.value)}
        >
          <option value="">-- Select --</option>
          {phlebotomists.map(p => (
            <option key={p.id} value={p.id}>
              {p.name} ({p.city}) - {p.availability}
            </option>
          ))}
        </select>
        <div className="flex justify-end space-x-2">
          <button className="px-4 py-2 bg-gray-300 rounded" onClick={onClose} disabled={loading}>Cancel</button>
          <button className="px-4 py-2 bg-blue-600 text-white rounded" onClick={reassign} disabled={loading}>
            {loading ? 'Reassigning…' : 'Reassign'}
          </button>
        </div>
      </div>
    </div>
  );
};

export default ReassignmentModal;
