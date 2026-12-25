/**
 * Multi-provider catalog deduplication, nearest-branch distance calculation,
 * and tabular price/distance filtering & sorting helpers.
 */

export const DEFAULT_PROVIDER_LOCATIONS = {
  'asian health meter': [
    {
      id: 'default-ahm-560016',
      branch_name: 'TC Palya Main Rd (Raghavendra Circle)',
      address: "No 9 VMS Tower, TC Palya Main Rd (Raghavendra Circle), opposite Amma's Pastry, Bengaluru, Karnataka 560016",
      city: 'Bengaluru',
      pincode: '560016',
      latitude: 13.0285,
      longitude: 77.6765,
      is_primary: true,
      active: true,
    },
  ],
};

// Common Bengaluru & metro PIN centroids for approximate distance when GPS is not shared
export const PINCODE_COORDS_MAP = {
  '560001': { lat: 12.9762, lng: 77.6033, area: 'MG Road / Shivajinagar' },
  '560002': { lat: 12.9634, lng: 77.5855, area: 'City Market / Kalasipalyam' },
  '560003': { lat: 13.0031, lng: 77.5643, area: 'Malleshwaram' },
  '560004': { lat: 12.9426, lng: 77.5738, area: 'Basavanagudi' },
  '560008': { lat: 12.9675, lng: 77.6248, area: 'Halasuru' },
  '560011': { lat: 12.9298, lng: 77.5838, area: 'Jayanagar' },
  '560016': { lat: 13.0285, lng: 77.6765, area: 'TC Palya / Ramamurthy Nagar' },
  '560017': { lat: 12.9592, lng: 77.6476, area: 'HAL / Old Airport Rd' },
  '560024': { lat: 13.0358, lng: 77.5970, area: 'Hebbal' },
  '560034': { lat: 12.9352, lng: 77.6245, area: 'Koramangala' },
  '560036': { lat: 13.0098, lng: 77.6946, area: 'KR Puram' },
  '560037': { lat: 12.9569, lng: 77.7011, area: 'Marathahalli' },
  '560038': { lat: 12.9784, lng: 77.6408, area: 'Indiranagar' },
  '560043': { lat: 13.0227, lng: 77.6406, area: 'Kalyan Nagar / HRBR' },
  '560048': { lat: 12.9906, lng: 77.7024, area: 'Mahadevapura' },
  '560066': { lat: 12.9698, lng: 77.7499, area: 'Whitefield' },
  '560068': { lat: 12.8958, lng: 77.6241, area: 'Bommanahalli' },
  '560076': { lat: 12.8996, lng: 77.6012, area: 'Bannerghatta Rd / Bilekahalli' },
  '560078': { lat: 12.9063, lng: 77.5857, area: 'JP Nagar' },
  '560084': { lat: 13.0342, lng: 77.6295, area: 'HBR Layout / Hennur' },
  '560100': { lat: 12.8452, lng: 77.6602, area: 'Electronic City' },
  '560102': { lat: 12.9121, lng: 77.6446, area: 'HSR Layout' },
  '560103': { lat: 12.9304, lng: 77.6784, area: 'Bellandur' },
};

export function normalizeServiceGroupKey(service) {
  const cleanName = String(service?.name || '')
    .replace(/^HEX\s+/i, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
  const cat = String(service?.category_id || service?.category_name || '')
    .toLowerCase()
    .trim();
  return `${cat}::${cleanName}`;
}

export function getEffectiveServicePrice(service) {
  const val = Number(service?.selling_price ?? service?.discount_price ?? service?.price ?? service?.mrp ?? 0);
  return Number.isFinite(val) && val >= 0 ? val : 0;
}

/**
 * Collapses duplicate service rows (e.g. same test across multiple lab providers)
 * into a single catalog card displaying the lowest active price and provider count.
 */
export function deduplicateServicesForCatalog(services = []) {
  if (!Array.isArray(services) || services.length === 0) return [];

  const groups = new Map();

  for (const svc of services) {
    if (!svc) continue;
    const key = normalizeServiceGroupKey(svc);
    const price = getEffectiveServicePrice(svc);
    const providerName = String(svc.provider || svc.provider_name || 'Health Express').trim();

    if (!groups.has(key)) {
      groups.set(key, {
        primary: svc,
        bestPrice: price,
        providers: new Set([providerName]),
        variants: [svc],
      });
    } else {
      const entry = groups.get(key);
      entry.providers.add(providerName);
      entry.variants.push(svc);
      if (price > 0 && (entry.bestPrice === 0 || price < entry.bestPrice)) {
        entry.bestPrice = price;
        entry.primary = svc;
      }
    }
  }

  return Array.from(groups.values()).map((entry) => ({
    ...entry.primary,
    provider_count: entry.providers.size,
    available_providers: Array.from(entry.providers),
    variant_ids: entry.variants.map((v) => v.id).filter(Boolean),
  }));
}

export function computeHaversineKm(lat1, lng1, lat2, lng2) {
  const nums = [lat1, lng1, lat2, lng2].map(Number);
  if (nums.some((n) => !Number.isFinite(n))) return null;

  const [aLat, aLng, bLat, bLng] = nums;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(bLat - aLat);
  const dLng = toRad(bLng - aLng);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(aLat)) * Math.cos(toRad(bLat)) * Math.sin(dLng / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10;
}

export function resolveUserCoordinates({ lat, lng, pincode } = {}) {
  const nLat = Number(lat);
  const nLng = Number(lng);
  if (Number.isFinite(nLat) && Number.isFinite(nLng) && (nLat !== 0 || nLng !== 0)) {
    return { lat: nLat, lng: nLng, approximate: false };
  }
  const cleanPin = String(pincode || '').replace(/\D/g, '').slice(0, 6);
  if (cleanPin && PINCODE_COORDS_MAP[cleanPin]) {
    return {
      lat: PINCODE_COORDS_MAP[cleanPin].lat,
      lng: PINCODE_COORDS_MAP[cleanPin].lng,
      approximate: true,
    };
  }
  return null;
}

/**
 * Finds the closest active branch for a provider given user coordinates or PIN code.
 */
export function resolveNearestBranch(branches = [], userLocation = null) {
  const activeBranches = (Array.isArray(branches) ? branches : []).filter(
    (b) => b && b.active !== false
  );
  if (activeBranches.length === 0) {
    return { branch: null, distanceKm: null, isApproximate: false };
  }

  const userCoords = resolveUserCoordinates(userLocation || {});
  if (!userCoords) {
    const primary = activeBranches.find((b) => b.is_primary) || activeBranches[0];
    return { branch: primary, distanceKm: null, isApproximate: false };
  }

  let bestBranch = activeBranches.find((b) => b.is_primary) || activeBranches[0];
  let bestDist = null;

  for (const branch of activeBranches) {
    let bLat = Number(branch.latitude);
    let bLng = Number(branch.longitude);
    if (!Number.isFinite(bLat) || !Number.isFinite(bLng)) {
      const pinFallback = PINCODE_COORDS_MAP[String(branch.pincode || '').trim()];
      if (pinFallback) {
        bLat = pinFallback.lat;
        bLng = pinFallback.lng;
      }
    }
    const dist = computeHaversineKm(userCoords.lat, userCoords.lng, bLat, bLng);
    if (dist !== null && (bestDist === null || dist < bestDist)) {
      bestDist = dist;
      bestBranch = branch;
    }
  }

  return {
    branch: bestBranch,
    distanceKm: bestDist,
    isApproximate: Boolean(userCoords.approximate),
  };
}

function parseTatHours(tat) {
  const str = String(tat || '').toLowerCase();
  const match = str.match(/(\d+(?:\.\d+)?)/);
  if (!match) return 999;
  const num = Number(match[1]);
  if (str.includes('day')) return num * 24;
  return num;
}

export function filterAndSortProviderRows(rows = [], { minPrice, maxPrice, sortBy = 'price_asc' } = {}) {
  const minVal = minPrice !== '' && minPrice !== null && minPrice !== undefined ? Number(minPrice) : null;
  const maxVal = maxPrice !== '' && maxPrice !== null && maxPrice !== undefined ? Number(maxPrice) : null;

  const filtered = (Array.isArray(rows) ? rows : []).filter((row) => {
    const price = Number(row?.selling_price ?? 0);
    if (Number.isFinite(minVal) && minVal >= 0 && price < minVal) return false;
    if (Number.isFinite(maxVal) && maxVal > 0 && price > maxVal) return false;
    return true;
  });

  return [...filtered].sort((a, b) => {
    if (sortBy === 'price_desc') {
      return Number(b.selling_price || 0) - Number(a.selling_price || 0);
    }
    if (sortBy === 'distance_asc') {
      const da = a.distanceKm ?? Number.POSITIVE_INFINITY;
      const db = b.distanceKm ?? Number.POSITIVE_INFINITY;
      if (da !== db) return da - db;
      return Number(a.selling_price || 0) - Number(b.selling_price || 0);
    }
    if (sortBy === 'tat_asc') {
      const ta = parseTatHours(a.turnaround_time);
      const tb = parseTatHours(b.turnaround_time);
      if (ta !== tb) return ta - tb;
      return Number(a.selling_price || 0) - Number(b.selling_price || 0);
    }
    // Default: lowest price first
    return Number(a.selling_price || 0) - Number(b.selling_price || 0);
  });
}
