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
    <div className="bg-white rounded-lg shadow p-4 mt-6">
      <div className="flex items-center justify-between mb-3">
        <div>
          <h2 className="text-xl font-semibold text-gray-900">Live Fleet View (GPS &amp; Availability)</h2>
          <p className="text-xs text-gray-500">
            Shows active-journey locations only while phlebotomists are EN_ROUTE and on duty.
          </p>
        </div>
        <button
          type="button"
          onClick={loadFleet}
          className="px-3 py-1.5 text-xs font-medium rounded border border-gray-300 hover:bg-gray-50"
        >
          Refresh Fleet
        </button>
      </div>

      {isLoading ? (
        <div className="text-sm text-gray-500 py-4">Loading fleet locations...</div>
      ) : error ? (
        <div className="text-sm text-red-600 py-2">{error}</div>
      ) : fleet.length === 0 ? (
        <div className="text-sm text-gray-500 py-4">No active phlebotomists found.</div>
      ) : (
        <div className="overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead>
              <tr className="text-left border-b text-gray-600">
                <th className="py-2 pr-4">Phlebotomist</th>
                <th className="py-2 pr-4">Duty Status</th>
                <th className="py-2 pr-4">Active Trip</th>
                <th className="py-2 pr-4">GPS Freshness</th>
                <th className="py-2">Map</th>
              </tr>
            </thead>
            <tbody>
              {fleet.map((member) => {
                const stale = !member.is_sharing || member.is_stale || isLocationStale(member.recorded_at);
                const mapUrl =
                  member.is_sharing && member.latitude !== null && member.longitude !== null
                    ? buildExternalMapUrl(member.latitude, member.longitude)
                    : null;

                return (
                  <tr key={member.phlebotomist_id} className="border-b last:border-b-0">
                    <td className="py-2.5 pr-4">
                      <div className="font-medium text-gray-900">{member.full_name}</div>
                      <div className="text-xs text-gray-500">
                        {member.employee_code} • {member.active_city}
                      </div>
                    </td>
                    <td className="py-2.5 pr-4">
                      <span className="px-2 py-0.5 rounded text-xs font-medium bg-gray-100 text-gray-800">
                        {member.availability_status}
                      </span>
                    </td>
                    <td className="py-2.5 pr-4">
                      {member.active_job_code ? (
                        <span className="text-xs font-medium text-indigo-700">
                          {member.active_job_code} ({member.active_job_status})
                        </span>
                      ) : (
                        <span className="text-xs text-gray-400">Idle / No active trip</span>
                      )}
                    </td>
                    <td className="py-2.5 pr-4">
                      {!member.is_sharing ? (
                        <span className="text-xs text-gray-400">Not sharing</span>
                      ) : stale ? (
                        <span className="px-2 py-0.5 rounded text-xs font-medium bg-amber-100 text-amber-800">
                          Stale • {formatLocationAge(member.recorded_at)}
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded text-xs font-medium bg-emerald-100 text-emerald-800">
                          Live • {formatLocationAge(member.recorded_at)}
                        </span>
                      )}
                    </td>
                    <td className="py-2.5">
                      {mapUrl ? (
                        <a
                          href={mapUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-xs font-medium text-blue-600 hover:underline"
                        >
                          View Pin
                        </a>
                      ) : (
                        <span className="text-xs text-gray-400">—</span>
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
