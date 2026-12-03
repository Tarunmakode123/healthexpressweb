// src/pages/admin/Dispatch.tsx
// Admin Dispatch Dashboard – Phase 3 implementation
// -------------------------------------------------
import React, { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase';
import OverviewPanel from '../../components/admin/DispatchOverview';
import UnassignedJobs from '../../components/admin/UnassignedJobs';
import PhlebotomistManagement from '../../components/admin/PhlebotomistManagement';
import AssignmentModal from '../../components/admin/AssignmentModal';
import ReassignmentModal from '../../components/admin/ReassignmentModal';
import JobDetailsModal from '../../components/admin/JobDetailsModal';
import FleetMapPanel from '../../components/admin/FleetMapPanel';
import SampleAuditPanel from '../../components/admin/SampleAuditPanel';
import ExceptionsAndReportsPanel from '../../components/admin/ExceptionsAndReportsPanel';
import { useAuth } from '../../context/AuthContext';

// Simple guard – assumes useAuth provides user and role information
const DispatchDashboard: React.FC = () => {
  const { user, role } = useAuth();
  const [showAssignment, setShowAssignment] = useState<boolean>(false);
  const [showReassignment, setShowReassignment] = useState<boolean>(false);
  const [selectedJob, setSelectedJob] = useState<any>(null);
  const [selectedPhlebotomist, setSelectedPhlebotomist] = useState<any>(null);

  // Authorization – only admin or operations staff may access
  if (!user || !(role === 'admin' || role === 'operations')) {
    return <div className="p-8 text-center text-red-600">Unauthorized access</div>;
  }

  const openAssignment = (job: any) => {
    setSelectedJob(job);
    setShowAssignment(true);
  };

  const openReassignment = (job: any) => {
    setSelectedJob(job);
    setShowReassignment(true);
  };

  const closeModals = () => {
    setShowAssignment(false);
    setShowReassignment(false);
    setSelectedJob(null);
  };

  return (
    <div className="min-h-screen bg-gray-50 p-6">
      <h1 className="text-2xl font-semibold mb-4">Admin Dispatch Dashboard</h1>
      <OverviewPanel />
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mt-6">
        <UnassignedJobs onAssign={openAssignment} onReassign={openReassignment} />
        <PhlebotomistManagement />
      </div>
      <FleetMapPanel />
      <SampleAuditPanel />
      <ExceptionsAndReportsPanel />

      {/* Modals */}
      {showAssignment && selectedJob && (
        <AssignmentModal
          job={selectedJob}
          onClose={closeModals}
        />
      )}
      {showReassignment && selectedJob && (
        <ReassignmentModal
          job={selectedJob}
          onClose={closeModals}
        />
      )}
      {/* Job details can be opened from UnassignedJobs via a button – omitted for brevity */}
    </div>
  );
};

export default DispatchDashboard;
