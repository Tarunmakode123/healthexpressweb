import { supabase, isSupabaseConfigured } from '../lib/supabase.js';

export const LOCATION_STALE_THRESHOLD_SECONDS = 120;

export function isLocationStale(recordedAt, nowMs = Date.now(), thresholdSeconds = LOCATION_STALE_THRESHOLD_SECONDS) {
  if (!recordedAt) return true;
  const recordedMs = typeof recordedAt === 'number' ? recordedAt : Date.parse(recordedAt);
  if (!Number.isFinite(recordedMs)) return true;
  return (nowMs - recordedMs) / 1000 > thresholdSeconds;
}

export function formatLocationAge(recordedAt, nowMs = Date.now()) {
  if (!recordedAt) return 'Unavailable';
  const recordedMs = typeof recordedAt === 'number' ? recordedAt : Date.parse(recordedAt);
  if (!Number.isFinite(recordedMs)) return 'Unavailable';
  const seconds = Math.max(0, Math.floor((nowMs - recordedMs) / 1000));
  if (seconds < 15) return 'Just now';
  if (seconds < 60) return `${seconds}s ago`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  return `${hours} hr ago`;
}

export function buildOsmEmbedUrl(latitude, longitude, delta = 0.008) {
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;
  const minLon = (longitude - delta).toFixed(6);
  const minLat = (latitude - delta).toFixed(6);
  const maxLon = (longitude + delta).toFixed(6);
  const maxLat = (latitude + delta).toFixed(6);
  return `https://www.openstreetmap.org/export/embed.html?bbox=${minLon}%2C${minLat}%2C${maxLon}%2C${maxLat}&layer=mapnik&marker=${latitude.toFixed(6)}%2C${longitude.toFixed(6)}`;
}

export function buildExternalMapUrl(latitude, longitude) {
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;
  return `https://www.google.com/maps?q=${latitude.toFixed(6)},${longitude.toFixed(6)}`;
}

export function estimateEtaMinutes(fromLat, fromLng, toLat, toLng, avgSpeedKmh = 22) {
  if (
    !Number.isFinite(fromLat) ||
    !Number.isFinite(fromLng) ||
    !Number.isFinite(toLat) ||
    !Number.isFinite(toLng) ||
    avgSpeedKmh <= 0
  ) {
    return null;
  }
  const toRad = (deg) => (deg * Math.PI) / 180;
  const earthRadiusKm = 6371;
  const dLat = toRad(toLat - fromLat);
  const dLon = toRad(toLng - fromLng);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(fromLat)) * Math.cos(toRad(toLat)) * Math.sin(dLon / 2) ** 2;
  const distanceKm = 2 * earthRadiusKm * Math.asin(Math.sqrt(a));
  return Math.max(1, Math.round((distanceKm / avgSpeedKmh) * 60));
}

export async function pushActiveJourneyLocation({ jobId, latitude, longitude, accuracyMeters = null }) {
  if (!isSupabaseConfigured || !supabase) return null;
  const { data, error } = await supabase.rpc('upsert_phlebotomist_location', {
    p_job_id: jobId,
    p_latitude: latitude,
    p_longitude: longitude,
    p_accuracy_meters: accuracyMeters
  });
  if (error) throw error;
  return data;
}

export async function stopJourneyLocationSharing() {
  if (!isSupabaseConfigured || !supabase) return null;
  const { data, error } = await supabase.rpc('stop_phlebotomist_location_sharing');
  if (error) throw error;
  return data;
}

export async function fetchPatientActiveTripLocation(orderId) {
  if (!orderId || !isSupabaseConfigured || !supabase) return null;
  const { data, error } = await supabase.rpc('get_patient_active_trip_location', {
    p_order_id: orderId
  });
  if (error) return null;
  return data;
}

export async function fetchOperationsFleetLocations() {
  if (!isSupabaseConfigured || !supabase) return [];
  const { data, error } = await supabase.rpc('get_operations_fleet_locations');
  if (error) throw error;
  return Array.isArray(data) ? data : [];
}
