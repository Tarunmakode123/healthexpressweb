// src/components/admin/DispatchOverview.tsx
// Overview panel for Admin Dispatch Dashboard – Phase 3

import React, { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase';

interface Stats {
  total: number;
  unassigned: number;
  assigned: number;
  awaitingAcceptance: number;
  active: number;
  completed: number;
  problematic: number;
}

const DispatchOverview: React.FC = () => {
  const [stats, setStats] = useState<Stats>({
    total: 0,
    unassigned: 0,
    assigned: 0,
    awaitingAcceptance: 0,
    active: 0,
    completed: 0,
    problematic: 0,
  });
  const [loading, setLoading] = useState(true);

  const fetchStats = async () => {
    setLoading(true);
    // Pull aggregate data directly from collection_jobs table – RLS ensures proper visibility
    const { data, error } = await supabase
      .from('collection_jobs')
      .select('status, phlebotomist_id')
      .neq('status', 'CANCELLED'); // ignore cancelled for overview

    if (error) {
      console.error('Failed to fetch collection_jobs for overview', error);
      setLoading(false);
      return;
    }

    const total = data?.length ?? 0;
    const unassigned = data?.filter(j => !j.phlebotomist_id).length ?? 0;
    const assigned = total - unassigned;
    const awaitingAcceptance = data?.filter(j => j.status === 'PENDING_ASSIGNMENT').length ?? 0;
    const active = data?.filter(j => j.status === 'ASSIGNED' || j.status === 'JOURNEY_STARTED' || j.status === 'ARRIVED').length ?? 0;
    const completed = data?.filter(j => j.status === 'COMPLETED').length ?? 0;
    const problematic = data?.filter(j => j.status === 'ISSUE_REPORTED' || j.status === 'FAILED_COLLECTION').length ?? 0;

    setStats({ total, unassigned, assigned, awaitingAcceptance, active, completed, problematic });
    setLoading(false);
  };

  // Initial load
  useEffect(() => {
    fetchStats();
  }, []);

  // Realtime updates – subscribe to changes on collection_jobs table
  useEffect(() => {
    const channel = supabase
      .channel('public:collection_jobs')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'collection_jobs' },
        payload => {
          // Simple approach: refetch stats on any change
          fetchStats();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  if (loading) {
    return <div className="p-4">Loading overview...</div>;
  }

  return (
    <div className="grid grid-cols-2 md:grid-cols-4 gap-4 bg-white p-4 rounded shadow">
      <StatCard title="Total Jobs" value={stats.total} />
      <StatCard title="Unassigned" value={stats.unassigned} />
      <StatCard title="Assigned" value={stats.assigned} />
      <StatCard title="Awaiting Acceptance" value={stats.awaitingAcceptance} />
      <StatCard title="Active" value={stats.active} />
      <StatCard title="Completed" value={stats.completed} />
      <StatCard title="Problematic" value={stats.problematic} />
    </div>
  );
};

const StatCard: React.FC<{ title: string; value: number }> = ({ title, value }) => (
  <div className="border rounded p-3 text-center">
    <div className="text-sm text-gray-600">{title}</div>
    <div className="text-xl font-semibold mt-1">{value}</div>
  </div>
);

export default DispatchOverview;
