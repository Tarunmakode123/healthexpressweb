import React, { useState, useEffect, useCallback } from 'react';
import { ShieldCheck, UserPlus, RefreshCw, AlertTriangle, Power, Users, Trash2 } from 'lucide-react';
import { fetchAdminStaffRoles, setAdminStaffRole, deleteAdminStaffRole } from '../../services/adminService';

const STAFF_ROLE_OPTIONS = [
  { code: 'SUPER_ADMIN', label: 'Super Admin', desc: 'Full platform, RBAC, finance, dispatch & settings access' },
  { code: 'OPS_DISPATCHER', label: 'Operations Dispatcher', desc: 'Dispatch queue, live fleet map, phlebotomists & pincodes' },
  { code: 'ONBOARDING_REVIEWER', label: 'Onboarding Reviewer', desc: 'Approve/reject driver and vendor applications' },
  { code: 'FINANCE_MANAGER', label: 'Finance Manager', desc: 'Payments, COD cash ledger, refunds, payouts & analytics' },
  { code: 'SUPPORT_AGENT', label: 'Support Agent', desc: 'Customer orders, prescriptions, tracking & notifications' }
];

export default function AdminEmployeesPanel({ onToast }) {
  const [rolesList, setRolesList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState(null);
  const [migrationPending, setMigrationPending] = useState(false);

  const [email, setEmail] = useState('');
  const [roleCode, setRoleCode] = useState('OPS_DISPATCHER');
  const [submitting, setSubmitting] = useState(false);

  const notify = useCallback((type, msg) => {
    if (onToast) onToast(type, msg);
  }, [onToast]);

  const loadRoles = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    const res = await fetchAdminStaffRoles();
    if (res.success) {
      setRolesList(res.roles || []);
      setMigrationPending(false);
    } else {
      setRolesList([]);
      setMigrationPending(Boolean(res.migrationPending));
      setErrorMsg(res.error || 'Could not load staff roles.');
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    loadRoles();
  }, [loadRoles]);

  const handleAssign = async (e) => {
    e.preventDefault();
    if (!email.trim()) return;
    setSubmitting(true);
    const res = await setAdminStaffRole({ email: email.trim(), roleCode, isActive: true });
    setSubmitting(false);
    if (res.success) {
      notify('success', `Assigned ${roleCode} to ${email.trim()}.`);
      setEmail('');
      loadRoles();
    } else {
      notify('error', res.error || 'Failed to assign role.');
    }
  };

  const handleToggleActive = async (row) => {
    const res = await setAdminStaffRole({
      email: row.email,
      roleCode: row.role_code,
      isActive: !row.is_active
    });
    if (res.success) {
      notify('success', `${row.email} (${row.role_code}) ${!row.is_active ? 'activated' : 'deactivated'}.`);
      loadRoles();
    } else {
      notify('error', res.error || 'Failed to update role status.');
    }
  };

  const handleDeleteRole = async (row) => {
    if (!window.confirm(`Remove role "${row.role_code}" from ${row.email}?`)) return;
    const res = await deleteAdminStaffRole(row.id);
    if (res.success) {
      notify('success', `Removed ${row.role_code} from ${row.email}.`);
      loadRoles();
    } else {
      notify('error', res.error || 'Failed to remove role.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 bg-slate-900 border border-slate-800 rounded-2xl p-5">
        <div>
          <h2 className="text-lg font-bold text-white flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-purple-400" />
            <span>Employee RBAC & Internal Role Permissions</span>
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Assign granular roles to internal staff members. Permissions are enforced in PostgreSQL RLS and Admin Portal navigation.
          </p>
        </div>
        <button
          type="button"
          onClick={loadRoles}
          className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold flex items-center gap-1.5 border border-slate-700 cursor-pointer w-fit"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {errorMsg && (
        <div className={`rounded-2xl border p-4 flex items-start gap-3 ${migrationPending ? 'bg-amber-950/40 border-amber-500/40 text-amber-200' : 'bg-rose-950/40 border-rose-500/40 text-rose-200'}`}>
          <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
          <div className="text-xs space-y-1">
            <p className="font-bold">{migrationPending ? 'SQL Migration Required' : 'Error'}</p>
            <p>{errorMsg}</p>
          </div>
        </div>
      )}

      {/* Assign Role Form */}
      <form onSubmit={handleAssign} className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4">
        <h3 className="text-sm font-bold text-white flex items-center gap-2">
          <UserPlus className="w-4 h-4 text-emerald-400" />
          <span>Assign Internal Staff Role</span>
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end text-xs">
          <div className="md:col-span-5">
            <label className="block font-semibold text-slate-300 mb-1">Registered User Email *</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="employee@healthexpress.care"
              className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white focus:outline-none focus:border-purple-500"
            />
          </div>
          <div className="md:col-span-5">
            <label className="block font-semibold text-slate-300 mb-1">Role *</label>
            <select
              value={roleCode}
              onChange={(e) => setRoleCode(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white focus:outline-none focus:border-purple-500"
            >
              {STAFF_ROLE_OPTIONS.map((opt) => (
                <option key={opt.code} value={opt.code}>
                  {opt.label} ({opt.code})
                </option>
              ))}
            </select>
          </div>
          <div className="md:col-span-2">
            <button
              type="submit"
              disabled={submitting || migrationPending}
              className="w-full py-2.5 px-4 rounded-xl bg-purple-600 hover:bg-purple-500 disabled:opacity-50 text-white font-bold cursor-pointer"
            >
              {submitting ? 'Saving...' : 'Assign Role'}
            </button>
          </div>
        </div>
        <p className="text-[11px] text-slate-400">
          {STAFF_ROLE_OPTIONS.find((r) => r.code === roleCode)?.desc}
        </p>
      </form>

      {/* Staff Roles Table */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5">
        <h3 className="text-sm font-bold text-white flex items-center gap-2 mb-4">
          <Users className="w-4 h-4 text-purple-400" />
          <span>Assigned Staff Roles ({rolesList.length})</span>
        </h3>
        {loading ? (
          <div className="py-8 text-center text-xs text-slate-400">Loading staff roles...</div>
        ) : rolesList.length === 0 ? (
          <div className="py-8 text-center text-xs text-slate-400 border border-dashed border-slate-800 rounded-xl">
            No internal staff roles assigned yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="text-[10px] uppercase tracking-wider text-slate-400 border-b border-slate-800">
                <tr>
                  <th className="py-2.5 pr-3">Employee</th>
                  <th className="py-2.5 px-2">Email</th>
                  <th className="py-2.5 px-2">Role</th>
                  <th className="py-2.5 px-2">Status</th>
                  <th className="py-2.5 pl-2 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {rolesList.map((row) => (
                  <tr key={row.id} className="hover:bg-slate-800/30">
                    <td className="py-3 pr-3 font-semibold text-white">{row.full_name || 'Staff Member'}</td>
                    <td className="py-3 px-2 text-slate-300">{row.email}</td>
                    <td className="py-3 px-2">
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-500/20 text-purple-300 border border-purple-500/30">
                        {row.role_code}
                      </span>
                    </td>
                    <td className="py-3 px-2">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                        row.is_active
                          ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                          : 'bg-slate-800 text-slate-400 border-slate-700'
                      }`}>
                        {row.is_active ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    <td className="py-3 pl-2 text-right whitespace-nowrap space-x-1.5">
                      <button
                        type="button"
                        onClick={() => handleToggleActive(row)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] font-semibold cursor-pointer"
                      >
                        <Power className={`w-3 h-3 ${row.is_active ? 'text-emerald-400' : 'text-slate-500'}`} />
                        <span>{row.is_active ? 'Deactivate' : 'Activate'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteRole(row)}
                        title="Delete role"
                        className="inline-flex items-center p-1.5 rounded-lg bg-slate-800 hover:bg-rose-900/60 text-rose-400 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
