import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { ALL_SERVICES, CATEGORIES, PROVIDERS } from '../data/services';
import {
  deduplicateServicesForCatalog,
  normalizeServiceGroupKey,
  DEFAULT_PROVIDER_LOCATIONS,
} from '../utils/multiProviderHelpers';
import { fetchCategories } from './categoryService';
import { buildExpandedSearchTerms, formatServiceDisplayName, scoreServiceSearchRelevance } from '../utils/searchHelpers';

const CATALOG_META_TTL_MS = 60_000;
let catalogMetaCache = null;

// Explicit public columns: excludes admin-only internal fields (b2b_price, universal_service_code, internal_lab_label)
const PUBLIC_SERVICE_COLUMNS = [
  'id',
  'slug',
  'service_code',
  'service_name',
  'category_id',
  'category_name',
  'subcategory',
  'provider',
  'description',
  'overview',
  'what_does_it_check',
  'why_it_is_done',
  'what_results_tell',
  'important_info',
  'mrp',
  'selling_price',
  'discount_percentage',
  'turnaround_time',
  'patient_preparation',
  'specimen_type',
  'home_collection_available',
  'home_collection_note',
  'centre_visit_required',
  'parameters',
  'parameters_count',
  'service_type',
  'source',
  'active',
  'created_at',
  'updated_at'
].join(', ');

const PRICE_RANGES = [
  { id: 'all', label: 'All Prices' },
  { id: 'under-500', label: 'Under ₹500', min: 0, max: 500 },
  { id: '500-1000', label: '₹500 – ₹1,000', min: 500, max: 1000 },
  { id: '1000-5000', label: '₹1,000 – ₹5,000', min: 1000, max: 5000 },
  { id: 'above-5000', label: 'Above ₹5,000', min: 5000, max: Infinity }
];

/**
 * Fetch catalog services with server-side pagination, search, and filtering.
 */
export async function fetchServices({
  category = 'all',
  provider = 'all',
  search = '',
  priceRange = 'all',
  fulfillment = 'all',
  location = 'all',
  speciality = 'all',
  sortBy = 'relevance',
  page = 1,
  pageSize = 24
} = {}) {

  const validPage = Math.max(1, parseInt(page, 10) || 1);
  const offset = (validPage - 1) * pageSize;

  // 1. SUPABASE SERVERSIDE QUERY (PRODUCTION MODE)
  if (isSupabaseConfigured && supabase) {
    try {
      let query = supabase
        .from('services')
        .select(PUBLIC_SERVICE_COLUMNS, { count: 'exact' })
        .eq('active', true);

      // Category filter
      if (category && category !== 'all') {
        query = query.eq('category_id', category);
      }

      // Provider filter
      if (provider && provider !== 'all') {
        query = query.eq('provider', provider);
      }

      // Fulfillment filter
      if (fulfillment && fulfillment !== 'all') {
        if (fulfillment === 'home-collection') {
          query = query.or('home_collection_available.eq.true,category_id.in.("lab-tests","health-packages")');
        } else if (fulfillment === 'centre-visit') {
          query = query.or('centre_visit_required.eq.true,category_id.eq.imaging');
        } else if (fulfillment === 'online') {
          query = query.or('is_online.eq.true,category_id.eq.genetics');
        } else if (fulfillment === 'home-delivery') {
          query = query.or('is_home_delivery.eq.true,category_id.eq.home-nursing');
        }
      }

      // Search query across name, code, subcategory, description (with word-safe handling for short acronyms like CT)
      const cleanSearch = String(search || '').trim().toLowerCase();
      const searchTerms = buildExpandedSearchTerms(search);
      if (searchTerms.length > 0) {
        const isShortAcronym = cleanSearch.length <= 3;
        const orClauses = searchTerms.flatMap((term) => {
          const cleanTerm = term.trim();
          if (cleanTerm === 'ct') {
            return [
              `service_name.ilike.ct %`,
              `service_name.ilike.% ct %`,
              `service_name.ilike.% ct`,
              `service_name.ilike.ct-%`,
            ];
          }
          if (isShortAcronym) {
            return [
              `service_name.ilike.%${cleanTerm}%`,
              `service_code.ilike.%${cleanTerm}%`,
              `subcategory.ilike.%${cleanTerm}%`,
            ];
          }
          return [
            `service_name.ilike.%${cleanTerm}%`,
            `service_code.ilike.%${cleanTerm}%`,
            `subcategory.ilike.%${cleanTerm}%`,
            `description.ilike.%${cleanTerm}%`,
          ];
        });
        query = query.or(orClauses.join(','));
      }

      // Price range filter
      if (priceRange !== 'all') {
        const range = PRICE_RANGES.find(r => r.id === priceRange);
        if (range) {
          query = query.gte('selling_price', range.min);
          if (range.max !== Infinity) {
            query = query.lte('selling_price', range.max);
          }
        }
      }

      // Sorting
      if (sortBy === 'price-low') {
        query = query.order('selling_price', { ascending: true });
      } else if (sortBy === 'price-high') {
        query = query.order('selling_price', { ascending: false });
      } else if (sortBy === 'name-az') {
        query = query.order('service_name', { ascending: true });
      } else if (sortBy === 'name-za') {
        query = query.order('service_name', { ascending: false });
      } else {
        query = query.order('id', { ascending: true });
      }

      // Pagination range (fetch wider window when deduplicating across providers)
      const fetchLimit = provider === 'all' ? pageSize * 3 : pageSize;
      query = query.range(offset, offset + fetchLimit - 1);

      const now = Date.now();
      const cacheValid =
        catalogMetaCache && now - catalogMetaCache.ts < CATALOG_META_TTL_MS;

      const [{ data, count, error }, metaResult] = await Promise.all([
        query,
        cacheValid
          ? Promise.resolve(catalogMetaCache)
          : (async () => {
              const [categoriesRes, totalActiveRes, providersRes] = await Promise.all([
                fetchCategories(),
                supabase
                  .from('services')
                  .select('id', { count: 'exact', head: true })
                  .eq('active', true),
                supabase
                  .from('services')
                  .select('provider')
                  .eq('active', true)
                  .not('provider', 'is', null),
              ]);

              const activeCategories = (categoriesRes.categories || CATEGORIES).map((cat) => ({
                ...cat,
                name:
                  cat.slug === 'imaging' ||
                  cat.id === 'imaging' ||
                  cat.name === 'Imaging & Radiology'
                    ? 'Radiology'
                    : cat.slug === 'genetics' ||
                      cat.id === 'genetics' ||
                      cat.name === 'Genomics & Genetics'
                    ? 'Genomics'
                    : cat.name,
              }));

              const enrichedCategories = await Promise.all(
                activeCategories.map(async (cat) => {
                  const categoryKey = cat.slug || cat.id;
                  const { count: catCount, error: catCountErr } = await supabase
                    .from('services')
                    .select('id', { count: 'exact', head: true })
                    .eq('active', true)
                    .eq('category_id', categoryKey);

                  if (catCountErr) {
                    console.warn('[catalogService] Failed to fetch category count', {
                      category: categoryKey,
                      error: catCountErr,
                    });
                    return { ...cat, count: 0 };
                  }
                  return { ...cat, count: catCount ?? 0 };
                })
              );

              const dbProviders = (providersRes?.data || [])
                .map((row) => (row.provider || '').trim())
                .filter((name) => Boolean(name) && !/^health\s*express/i.test(name));
              const mergedProviders = [...new Set([...PROVIDERS, ...dbProviders])].sort((a, b) =>
                a.localeCompare(b)
              );

              const freshMeta = {
                ts: Date.now(),
                totalActiveCount: totalActiveRes?.count ?? null,
                enrichedCategories,
                providers: mergedProviders,
              };
              catalogMetaCache = freshMeta;
              return freshMeta;
            })(),
      ]);

      const totalActiveRes = { count: metaResult.totalActiveCount };
      const enrichedCategories = metaResult.enrichedCategories;

      if (!error && data) {
        let mappedServices = data.map(item => ({
          ...item,
          service_code: (item.category_id === 'imaging' || item.category_id === 'genetics') ? null : item.service_code,
          name: formatServiceDisplayName(item.service_name),
          discount_price: item.selling_price,
          price: item.mrp,
          sample_type: item.specimen_type || item.sample_type || 'Standard Specimen'
        }));
        if (searchTerms.length > 0 && sortBy === 'relevance') {
          mappedServices = mappedServices.sort(
            (a, b) => scoreServiceSearchRelevance(b, search) - scoreServiceSearchRelevance(a, search)
          );
        }
        let adjustedTotal = count || 0;
        if (provider === 'all') {
          const deduped = deduplicateServicesForCatalog(mappedServices);
          if ((count || 0) <= fetchLimit) {
            adjustedTotal = deduped.length;
          }
          mappedServices = deduped.slice(0, pageSize);
        }
        return {
          services: mappedServices,
          totalMatches: adjustedTotal,
          totalActiveServices: totalActiveRes?.count ?? 2207,
          totalPages: Math.ceil(adjustedTotal / pageSize) || 1,
          page: validPage,
          pageSize,
          categories: enrichedCategories,
          providers: metaResult.providers || PROVIDERS
        };
      }
    } catch (err) {
      console.warn('Supabase service query fallback to local catalog:', err);
    }
  }

  // 2. LOCAL DATASET FILTERING (FALLBACK / DEMO MODE)
  let result = [...ALL_SERVICES];

  // Category filter
  if (category && category !== 'all') {
    result = result.filter(s => s.category_id === category);
  }

  // Provider filter
  if (provider && provider !== 'all') {
    result = result.filter(s => s.provider === provider);
  }

  // Search query filter (exact + related terms)
  const searchTerms = buildExpandedSearchTerms(search);
  if (searchTerms.length > 0) {
    result = result.filter((s) =>
      searchTerms.some(
        (term) =>
          s.name.toLowerCase().includes(term) ||
          (s.service_code && s.service_code.toLowerCase().includes(term)) ||
          (s.description && s.description.toLowerCase().includes(term)) ||
          (s.subcategory && s.subcategory.toLowerCase().includes(term)) ||
          (s.parameters && s.parameters.some((p) => p.toLowerCase().includes(term)))
      )
    );
  }

  // Price range filter
  if (priceRange !== 'all') {
    const range = PRICE_RANGES.find(r => r.id === priceRange);
    if (range) {
      result = result.filter(s => s.discount_price >= range.min && s.discount_price <= range.max);
    }
  }

  // Fulfillment filter
  if (fulfillment !== 'all') {
    if (fulfillment === 'home-collection') {
      result = result.filter(s => s.home_collection_available === true || s.fulfillment === 'home-collection' || s.category_id === 'lab-tests' || s.category_id === 'health-packages');
    } else if (fulfillment === 'centre-visit') {
      result = result.filter(s => s.centre_visit_required === true || s.fulfillment === 'centre-visit' || s.category_id === 'imaging');
    } else if (fulfillment === 'online') {
      result = result.filter(s => s.is_online === true || s.fulfillment === 'online' || s.category_id === 'genetics');
    } else if (fulfillment === 'home-delivery') {
      result = result.filter(s => s.is_home_delivery === true || s.fulfillment === 'home-delivery' || s.category_id === 'home-nursing');
    }
  }

  // Location filter
  if (location !== 'all') {
    result = result.filter(s => !s.location || s.location === 'All' || s.location === location || (s.locations && s.locations.includes(location)));
  }

  // Speciality filter
  if (speciality !== 'all') {
    const specLower = speciality.toLowerCase();
    result = result.filter(s => 
      (s.speciality && s.speciality.toLowerCase().includes(specLower)) ||
      (s.subcategory && s.subcategory.toLowerCase().includes(specLower)) ||
      (s.category_name && s.category_name.toLowerCase().includes(specLower)) ||
      (s.name && s.name.toLowerCase().includes(specLower))
    );
  }

  // Sorting
  if (sortBy === 'price-low') {
    result.sort((a, b) => a.discount_price - b.discount_price);
  } else if (sortBy === 'price-high') {
    result.sort((a, b) => b.discount_price - a.discount_price);
  } else if (sortBy === 'name-az') {
    result.sort((a, b) => a.name.localeCompare(b.name));
  } else if (sortBy === 'name-za') {
    result.sort((a, b) => b.name.localeCompare(a.name));
  } else if (sortBy === 'popularity') {
    result.sort((a, b) => (b.parameters_count || 0) - (a.parameters_count || 0));
  }

  if (provider === 'all') {
    result = deduplicateServicesForCatalog(result);
  }

  const totalMatches = result.length;
  const totalPages = Math.ceil(totalMatches / pageSize) || 1;
  const pageStart = (validPage - 1) * pageSize;
  const paginatedServices = result.slice(pageStart, pageStart + pageSize);

  const totalActiveServices = ALL_SERVICES.filter(s => s.active !== false).length;

  const fallbackCountMap = {};
  ALL_SERVICES.filter(s => s.active !== false).forEach(s => {
    if (s.category_id) {
      fallbackCountMap[s.category_id] = (fallbackCountMap[s.category_id] || 0) + 1;
    }
  });

  const enrichedFallbackCategories = CATEGORIES.map(cat => {
    const catKey = cat.slug || cat.id;
    return {
      ...cat,
      count: fallbackCountMap[catKey] !== undefined ? fallbackCountMap[catKey] : (fallbackCountMap[cat.id] || cat.count || 0)
    };
  });

  return {
    services: paginatedServices.map((s) => ({
      ...s,
      name: formatServiceDisplayName(s.name || s.service_name),
    })),
    totalMatches,
    totalActiveServices,
    totalPages,
    page: validPage,
    pageSize,
    categories: enrichedFallbackCategories,
    providers: PROVIDERS
  };
}

const PUBLIC_PROVIDER_OFFERING_COLUMNS = [
  'id',
  'provider_id',
  'service_id',
  'mrp',
  'selling_price',
  'discount_percentage',
  'turnaround_time',
  'home_collection_available',
  'centre_visit_required',
  'notes',
  'active',
  'service_providers ( id, name, slug, accreditation, description, home_collection_supported, centre_visit_supported, active )'
].join(', ');

function buildFallbackOfferings(service) {
  const providerName = (service?.provider || 'HealthExpress Partner Lab').trim();
  const selling = Number(service?.selling_price || service?.discount_price || service?.mrp || 299);
  const mrp = Number(service?.mrp || service?.price || selling);
  return [
    {
      id: `default-${service?.id || service?.slug || 'svc'}`,
      provider_id: null,
      provider_name: providerName,
      provider_slug: providerName.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
      accreditation: 'NABL Accredited',
      mrp,
      selling_price: selling,
      discount_percentage: service?.discount_percentage || null,
      turnaround_time: service?.turnaround_time || 'Contact for TAT',
      home_collection_available: Boolean(service?.home_collection_available),
      centre_visit_required: Boolean(service?.centre_visit_required),
      notes: null,
      is_lowest: true
    }
  ];
}

/**
 * Fetch a single service by slug, including all active provider offerings sorted lowest-price first.
 */
export async function fetchServiceBySlug(slug) {
  if (isSupabaseConfigured && supabase) {
    try {
      const { data, error } = await supabase
        .from('services')
        .select(PUBLIC_SERVICE_COLUMNS)
        .eq('slug', slug)
        .maybeSingle();

      if (!error && data) {
        let providerOfferings = [];
        try {
          const { data: offeringsData, error: offeringsErr } = await supabase
            .from('provider_services')
            .select(PUBLIC_PROVIDER_OFFERING_COLUMNS)
            .eq('service_id', data.id)
            .eq('active', true)
            .order('selling_price', { ascending: true });

          if (!offeringsErr && Array.isArray(offeringsData)) {
            providerOfferings = offeringsData
              .filter((row) => row.service_providers && row.service_providers.active !== false)
              .map((row, idx) => ({
                id: row.id,
                provider_id: row.provider_id,
                provider_name: row.service_providers.name,
                provider_slug: row.service_providers.slug,
                accreditation: row.service_providers.accreditation || 'NABL Accredited',
                description: row.service_providers.description || null,
                mrp: Number(row.mrp || data.mrp || row.selling_price || 299),
                selling_price: Number(row.selling_price || 299),
                discount_percentage: row.discount_percentage || null,
                turnaround_time: row.turnaround_time || data.turnaround_time || 'Contact for TAT',
                home_collection_available: Boolean(row.home_collection_available),
                centre_visit_required: Boolean(row.centre_visit_required),
                notes: row.notes || null,
                is_lowest: idx === 0
              }));
          }
        } catch {
          // Graceful fallback if provider_services table is not yet migrated
        }

        if (providerOfferings.length === 0) {
          providerOfferings = buildFallbackOfferings(data);
        }

        // Also merge any sibling duplicate service rows (e.g. same test listed under another lab provider)
        try {
          const cleanName = formatServiceDisplayName(data.service_name || data.name);
          const { data: siblingRows } = await supabase
            .from('services')
            .select(PUBLIC_SERVICE_COLUMNS)
            .eq('active', true)
            .eq('category_id', data.category_id)
            .ilike('service_name', cleanName);

          const seenProviders = new Set(
            providerOfferings.map((o) => String(o.provider_name || '').trim().toLowerCase())
          );

          if (Array.isArray(siblingRows)) {
            for (const sib of siblingRows) {
              const sibProvider = String(sib.provider || 'Health Express').trim();
              const sibKey = sibProvider.toLowerCase();
              if (seenProviders.has(sibKey)) continue;
              seenProviders.add(sibKey);
              providerOfferings.push({
                id: `${sib.id}-sibling`,
                service_id: sib.id,
                provider_id: null,
                provider_name: sibProvider,
                provider_slug: sibProvider.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
                accreditation: 'NABL Accredited',
                description: null,
                mrp: Number(sib.mrp || sib.price || sib.selling_price || 299),
                selling_price: Number(sib.selling_price || sib.discount_price || sib.mrp || 299),
                discount_percentage: sib.discount_percentage || null,
                turnaround_time: sib.turnaround_time || data.turnaround_time || 'Contact for TAT',
                home_collection_available: Boolean(sib.home_collection_available ?? sib.category_id === 'lab-tests'),
                centre_visit_required: Boolean(sib.centre_visit_required),
                notes: null,
                is_lowest: false,
              });
            }
          }
        } catch {
          // Ignore sibling lookup failure
        }

        // Attach provider branch locations (provider_locations + fallback defaults)
        try {
          const providerIds = providerOfferings.map((o) => o.provider_id).filter(Boolean);
          let branchRows = [];
          if (providerIds.length > 0) {
            const { data: locData } = await supabase
              .from('provider_locations')
              .select('id, provider_id, branch_name, address, city, pincode, latitude, longitude, is_primary, active')
              .in('provider_id', providerIds)
              .eq('active', true);
            if (Array.isArray(locData)) branchRows = locData;
          } else {
            const providerNames = providerOfferings.map((o) => o.provider_name).filter(Boolean);
            if (providerNames.length > 0) {
              const { data: spRows } = await supabase
                .from('service_providers')
                .select('id, name')
                .in('name', providerNames);
              const spIds = (spRows || []).map((r) => r.id);
              if (spIds.length > 0) {
                const { data: locData } = await supabase
                  .from('provider_locations')
                  .select('id, provider_id, branch_name, address, city, pincode, latitude, longitude, is_primary, active')
                  .in('provider_id', spIds)
                  .eq('active', true);
                if (Array.isArray(locData)) {
                  const idToName = Object.fromEntries((spRows || []).map((r) => [r.id, r.name.toLowerCase()]));
                  branchRows = locData.map((l) => ({ ...l, _providerNameLower: idToName[l.provider_id] }));
                }
              }
            }
          }

          providerOfferings = providerOfferings
            .sort((a, b) => Number(a.selling_price || 0) - Number(b.selling_price || 0))
            .map((off, idx) => {
              const pNameLower = String(off.provider_name || '').trim().toLowerCase();
              const matchedBranches = branchRows.filter(
                (b) => (off.provider_id && b.provider_id === off.provider_id) || b._providerNameLower === pNameLower
              );
              const fallbackBranches = DEFAULT_PROVIDER_LOCATIONS[pNameLower] || [];
              return {
                ...off,
                is_lowest: idx === 0,
                branches: matchedBranches.length > 0 ? matchedBranches : fallbackBranches,
              };
            });
        } catch {
          providerOfferings = providerOfferings.map((off, idx) => ({
            ...off,
            is_lowest: idx === 0,
            branches: DEFAULT_PROVIDER_LOCATIONS[String(off.provider_name || '').trim().toLowerCase()] || [],
          }));
        }

        const lowestOffering = providerOfferings[0];

        return {
          ...data,
          service_code: (data.category_id === 'imaging' || data.category_id === 'genetics') ? null : data.service_code,
          name: formatServiceDisplayName(data.service_name || data.name),
          provider: lowestOffering?.provider_name || data.provider,
          discount_price: Number(lowestOffering?.selling_price || data.selling_price || data.discount_price || data.mrp || 299),
          price: Number(lowestOffering?.mrp || data.mrp || data.price || data.selling_price || 299),
          discount_percentage: lowestOffering?.discount_percentage || data.discount_percentage,
          turnaround_time: lowestOffering?.turnaround_time || data.turnaround_time,
          sample_type: data.specimen_type || data.sample_type || 'Standard Specimen',
          provider_offerings: providerOfferings
        };
      }
    } catch (err) {
      console.warn('Supabase fetchServiceBySlug fallback:', err);
    }
  }

  const localMatch = ALL_SERVICES.find(s => s.slug === slug) || ALL_SERVICES[0];
  const groupKey = normalizeServiceGroupKey(localMatch);
  const localSiblings = ALL_SERVICES.filter((s) => normalizeServiceGroupKey(s) === groupKey);
  const seenLocalProviders = new Set();
  const localOfferings = localSiblings
    .filter((s) => {
      const k = String(s.provider || 'Health Express').trim().toLowerCase();
      if (seenLocalProviders.has(k)) return false;
      seenLocalProviders.add(k);
      return true;
    })
    .sort((a, b) => Number(a.selling_price || a.discount_price || 0) - Number(b.selling_price || b.discount_price || 0))
    .map((s, idx) => {
      const pName = String(s.provider || 'Health Express').trim();
      return {
        ...buildFallbackOfferings(s)[0],
        is_lowest: idx === 0,
        branches: DEFAULT_PROVIDER_LOCATIONS[pName.toLowerCase()] || [],
      };
    });

  return {
    ...localMatch,
    provider_offerings: localOfferings.length > 0 ? localOfferings : buildFallbackOfferings(localMatch)
  };
}
