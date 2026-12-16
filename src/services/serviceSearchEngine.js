/**
 * Service Search Engine API
 * Scalable search engine supporting keyword, tag, category, and symptom queries.
 * Designed for pagination and debounced asynchronous querying.
 */
import { ALL_SERVICES, CATEGORIES } from '../data/services';
import { isSupabaseConfigured } from '../lib/supabase';
import { fetchServices } from './catalogService';
import { buildExpandedSearchTerms, formatServiceDisplayName, scoreServiceSearchRelevance } from '../utils/searchHelpers';

export async function searchServicesQuery(query = '', options = {}) {
  const { limit = 6, categoryId = null } = options;
  const rawQuery = (query || '').toLowerCase().trim();

  if (rawQuery && isSupabaseConfigured) {
    try {
      const liveRes = await fetchServices({
        search: rawQuery,
        category: categoryId || 'all',
        pageSize: limit,
        sortBy: 'relevance',
      });
      if (liveRes && Array.isArray(liveRes.services) && liveRes.services.length > 0) {
        return {
          total: liveRes.totalMatches || liveRes.services.length,
          items: liveRes.services.slice(0, limit),
          categories: liveRes.categories || CATEGORIES,
          hasMore: (liveRes.totalMatches || 0) > limit,
        };
      }
    } catch {
      // Fall back to local catalog search
    }
  }

  let results = ALL_SERVICES;

  if (categoryId && categoryId !== 'all') {
    results = results.filter(s => s.category_id === categoryId);
  }

  if (rawQuery) {
    const expanded = buildExpandedSearchTerms(rawQuery, 6);
    results = results
      .map(service => {
        const score = scoreServiceSearchRelevance(service, rawQuery);
        const paramMatch = service.parameters && service.parameters.some(p =>
          expanded.some(t => p.toLowerCase().includes(t))
        );
        return { service, score: score + (paramMatch ? 5 : 0) };
      })
      .filter(item => item.score > 0)
      .sort((a, b) => b.score - a.score)
      .map(item => ({
        ...item.service,
        name: formatServiceDisplayName(item.service.name),
      }));
  }

  return {
    total: results.length,
    items: results.slice(0, limit),
    categories: CATEGORIES,
    hasMore: results.length > limit
  };
}
