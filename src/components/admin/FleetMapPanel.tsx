// Operations Fleet View panel – Phase 6 (GPS & Maps)
import React, { useCallback, useEffect, useState } from 'react';
import {
  buildExternalMapUrl,
  fetchOperationsFleetLocations,
  formatLocationAge,
  isLocationStale
} from '../../services/gpsTrackingService';
import { supabase } from '../../lib/supabase';

interface FleetMember {
  phlebotomist_id: string;
  employee_code: string;
  full_name: string;
  active_city: string;
  availability_status: string;
  active_job_id: string | null;
  active_job_code: string | null;
  active_job_status: string | null;
  is_sharing: boolean;
  latitude: number | null;
  longitude: number | null;
  accuracy_meters: number | null;
  recorded_at: string | null;
  age_seconds: number | null;
  is_stale: boolean;
}

const FleetMapPanel: React.FC = () => {
  const [fleet, setFleet] = useState<FleetMember[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const loadFleet = useCallback(async () => {
    setError(null);
    try {
      const rows = await fetchOperationsFleetLocations();
      setFleet(rows);
    } catch (err: any) {
      setError(err?.message || 'Unable to load fleet locations.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadFleet();
    const intervalId = setInterval(loadFleet, 15000);
    const channel = supabase
      ? supabase
          .channel('ops-fleet-locations')
          .on(
            'postgres_changes',
            { event: '*', schema: 'public', table: 'phlebotomist_locations' },
            () => loadFleet()
          )
          .subscribe()
      : null;

    return () => {
      clearInterval(intervalId);
      if (channel && supabase) {
        supabase.removeChannel(channel);
      }
    };
  }, [loadFleet]);

  return (
    <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5 text-slate-100">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div>
          <h2 className="text-lg font-extrabold text-white">Live Fleet View (GPS &amp; Availability)</h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Shows active-journey locations only while phlebotomists are EN_ROUTE and on duty.
          </p>
        </div>
        <button
          type="button"
          onClick={loadFleet}
          className="px-3.5 py-2 text-xs font-bold rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 transition-colors cursor-pointer"
        >
          Refresh Fleet
        </button>
      </div>

      {isLoading ? (
        <div className="text-sm text-slate-400 py-6 text-center">Loading fleet locations...</div>
      ) : error ? (
        <div className="text-sm text-rose-300 bg-rose-950/50 border border-rose-800/60 rounded-xl p-3">{error}</div>
      ) : fleet.length === 0 ? (
        <div className="text-sm text-slate-400 py-6 text-center">No active phlebotomists found.</div>
      ) : (
        <div className="overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead>
              <tr className="text-left border-b border-slate-800 text-xs uppercase tracking-wider text-slate-400">
                <th className="py-2.5 pr-4">Phlebotomist</th>
                <th className="py-2.5 pr-4">Duty Status</th>
                <th className="py-2.5 pr-4">Active Trip</th>
                <th className="py-2.5 pr-4">GPS Freshness</th>
                <th className="py-2.5">Map</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80">
              {fleet.map((member) => {
                const stale = !member.is_sharing || member.is_stale || isLocationStale(member.recorded_at);
                const mapUrl =
                  member.is_sharing && member.latitude !== null && member.longitude !== null
                    ? buildExternalMapUrl(member.latitude, member.longitude)
                    : null;
                const dutyClass =
                  member.availability_status === 'AVAILABLE'
                    ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                    : member.availability_status === 'BUSY'
                      ? 'bg-sky-500/20 text-sky-300 border-sky-500/40'
                      : member.availability_status === 'ON_BREAK'
                        ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                        : 'bg-slate-800 text-slate-300 border-slate-700';

                return (
                  <tr key={member.phlebotomist_id} className="hover:bg-slate-800/40 transition-colors">
                    <td className="py-3 pr-4">
                      <div className="font-bold text-white">{member.full_name}</div>
                      <div className="text-xs text-slate-400 mt-0.5">
                        {member.employee_code} • {member.active_city}
                      </div>
                    </td>
                    <td className="py-3 pr-4">
                      <span className={`px-2.5 py-1 rounded-full text-[11px] font-bold border ${dutyClass}`}>
                        {member.availability_status}
                      </span>
                    </td>
                    <td className="py-3 pr-4">
                      {member.active_job_code ? (
                        <span className="text-xs font-bold text-purple-300">
                          {member.active_job_code} ({member.active_job_status})
                        </span>
                      ) : (
                        <span className="text-xs text-slate-500">Idle / No active trip</span>
                      )}
                    </td>
                    <td className="py-3 pr-4">
                      {!member.is_sharing ? (
                        <span className="text-xs text-slate-500">Not sharing</span>
                      ) : stale ? (
                        <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/40">
                          Stale • {formatLocationAge(member.recorded_at)}
                        </span>
                      ) : (
                        <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
                          Live • {formatLocationAge(member.recorded_at)}
                        </span>
                      )}
                    </td>
                    <td className="py-3">
                      {mapUrl ? (
                        <a
                          href={mapUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-xs font-bold text-purple-300 hover:text-purple-200 underline"
                        >
                          View Pin
                        </a>
                      ) : (
                        <span className="text-xs text-slate-600">—</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

export default FleetMapPanel;
