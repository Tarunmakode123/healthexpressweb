import React, { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase';
import toast from '../common/Toast';

interface Phlebotomist {
  id: string;
  name: string;
  contact: string;
  city: string;
  active: boolean;
  availability: string; // e.g., 'available' | 'busy'
  assigned_jobs: number;
}

const PhlebotomistManagement: React.FC = () => {
  const [phlebotomists, setPhlebotomists] = useState<Phlebotomist[]>([]);

  const fetchPhlebotomists = async () => {
    const { data, error } = await supabase
      .rpc('get_phlebotomist_self_profile')
      .select('*'); // Assuming RPC returns list; otherwise use .from('phlebotomists')
    if (error) {
      toast.error('Failed to load phlebotomists');
    } else if (data) {
      // Compute workload if not provided
      const enriched = data.map((p: any) => ({
        id: p.id,
        name: p.name,
        contact: p.contact,
        city: p.city,
        active: p.active,
        availability: p.availability ?? 'available',
        assigned_jobs: p.assigned_jobs ?? 0,
      }));
      setPhlebotomists(enriched);
    }
  };

  useEffect(() => {
    fetchPhlebotomists();
    const channel = supabase.channel('public:phlebotomists');
    channel
      .on('postgres_changes', { event: '*', schema: 'public', table: 'phlebotomists' }, () => {
        fetchPhlebotomists();
      })
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  return (
    <div className="p-4">
      <h2 className="text-xl font-semibold mb-4">Phlebotomist Management</h2>
      <table className="min-w-full bg-white">
        <thead>
          <tr>
            <th className="px-4 py-2">Name</th>
            <th className="px-4 py-2">Contact</th>
            <th className="px-4 py-2">City</th>
            <th className="px-4 py-2">Status</th>
            <th className="px-4 py-2">Workload</th>
          </tr>
        </thead>
        <tbody>
          {phlebotomists.map(p => (
            <tr key={p.id} className="border-t">
              <td className="px-4 py-2">{p.name}</td>
              <td className="px-4 py-2">{p.contact}</td>
              <td className="px-4 py-2">{p.city}</td>
              <td className="px-4 py-2">
                {p.active ? 'Active' : 'Inactive'} / {p.availability}
              </td>
              <td className="px-4 py-2">{p.assigned_jobs}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};

export default PhlebotomistManagement;
