import { ALL_SERVICES } from '../data/services.js';
import { DEMO_PROMO_CODES, calculateDiscountAmount } from './promoService.js';
import { DEFAULT_WALLET_SETTINGS, calculateCoinDiscount } from './walletService.js';
import { supabase, isSupabaseConfigured } from '../lib/supabase.js';

/**
 * Validates cart items against canonical catalog data, evaluates optional promoCode & Health Coins server-side
 * with explicit scope eligibility matching, and recalculates trusted total payable amount.
 * PREVENTS CLIENT-SIDE PRICE, PROMO, AND COIN DISCOUNT TAMPERING
 */
export async function validateCartTotal(
  items,
  promoCode = null,
  coinsToUse = 0,
  walletBalance = 0,
  walletSettings = DEFAULT_WALLET_SETTINGS,
  { supabaseClient = null, strictCatalog = false } = {}
) {
  const dbClient = supabaseClient || (isSupabaseConfigured ? supabase : null);
  if (strictCatalog && !dbClient) {
    return { isValid: false, error: 'Secure catalog validation is unavailable.' };
  }

  if (!items || !Array.isArray(items) || items.length === 0) {
    return {
      isValid: false,
      error: 'Cart is empty. Please select at least one healthcare service or test.',
      verifiedSubtotal: 0,
      promoDiscount: 0,
      coinDiscount: 0,
      coinsUsed: 0,
      verifiedTotal: 0,
      validatedItems: [],
      promoCodeApplied: null
    };
  }

  if (strictCatalog && items.length > 100) {
    return { isValid: false, error: 'Your basket contains too many services for secure checkout.' };
  }

  const resolveBaseItemId = (item) => {
    if (item?.product_id) return String(item.product_id).trim();
    if (item?.slug) return String(item.slug).trim();
    const rawId = String(item?.id || '').trim();
    return rawId.includes('::') ? rawId.split('::')[0] : rawId;
  };

  const strictCatalogById = new Map();
  const strictProviderPriceMap = new Map();
  if (strictCatalog) {
    const itemIds = items.map(resolveBaseItemId);
    if (itemIds.some((id) => typeof id !== 'string' || id.length === 0 || id.length > 200)) {
      return { isValid: false, error: 'Cart contains an invalid service identifier.' };
    }

    const uniqueIds = [...new Set(itemIds)];
    const uuidIds = uniqueIds.filter((id) => /^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(id));
    const lookups = [
      dbClient.from('services')
        .select('id, slug, service_code, service_name, category_name, selling_price, mrp, active')
        .in('slug', uniqueIds),
      dbClient.from('services')
        .select('id, slug, service_code, service_name, category_name, selling_price, mrp, active')
        .in('service_code', uniqueIds)
    ];
    if (uuidIds.length) {
      lookups.push(dbClient.from('services')
        .select('id, slug, service_code, service_name, category_name, selling_price, mrp, active')
        .in('id', uuidIds));
    }

    const results = await Promise.all(lookups);
    for (const result of results) {
      if (result.error) throw result.error;
      for (const service of result.data || []) {
        const catalogService = {
          ...service,
          name: service.service_name,
          discount_price: Number(service.selling_price),
          price: Number(service.mrp || 0),
          category_name: service.category_name
        };
        if (service.slug) strictCatalogById.set(service.slug, catalogService);
        if (service.service_code) strictCatalogById.set(service.service_code, catalogService);
        if (service.id) strictCatalogById.set(service.id, catalogService);
      }
    }

    const providerIds = [...new Set(items.map((it) => it?.provider_id).filter(Boolean))];
    if (providerIds.length > 0) {
      const matchedServiceUuids = [...new Set(Array.from(strictCatalogById.values()).map((s) => s.id).filter(Boolean))];
      if (matchedServiceUuids.length > 0) {
        const { data: provRows } = await dbClient
          .from('provider_services')
          .select('provider_id, service_id, selling_price, mrp, active')
          .in('provider_id', providerIds)
          .in('service_id', matchedServiceUuids);
        for (const pr of provRows || []) {
          if (pr.active !== false) {
            strictProviderPriceMap.set(`${pr.service_id}::${pr.provider_id}`, pr);
          }
        }
      }
    }
  }

  let verifiedSubtotal = 0;
  const validatedItems = [];

  for (const item of items) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      return { isValid: false, error: 'Cart contains an invalid service.' };
    }

    const rawQuantity = item.quantity ?? 1;
    const qty = Math.max(1, parseInt(rawQuantity, 10));
    const itemId = resolveBaseItemId(item);
    const itemType = item.item_type || 'diagnostic_service';

    if (strictCatalog && (!Number.isSafeInteger(Number(rawQuantity)) || Number(rawQuantity) < 1 || Number(rawQuantity) > 1000)) {
      return { isValid: false, error: 'Cart contains an invalid quantity.' };
    }

    let catalogService = strictCatalog ? strictCatalogById.get(itemId) || null : null;

    if (!strictCatalog && dbClient) {
      try {
        let dbItem = null;
        if (!dbItem && itemId) {
          const { data, error } = await dbClient
            .from('services')
            .select('*')
            .eq('slug', itemId)
            .maybeSingle();
          if (error) throw error;
          dbItem = data;
        }

        if (!dbItem && itemId) {
          const { data, error } = await dbClient
            .from('services')
            .select('*')
            .eq('service_code', itemId)
            .maybeSingle();
          if (error) throw error;
          dbItem = data;
        }

        if (dbItem) {
          catalogService = {
            ...dbItem,
            name: dbItem.service_name || dbItem.name,
            discount_price: Number(
              dbItem.selling_price !== null && dbItem.selling_price !== undefined
                ? dbItem.selling_price
                : dbItem.discount_price !== null && dbItem.discount_price !== undefined
                  ? dbItem.discount_price
                  : dbItem.mrp || 0
            ),
            price: Number(dbItem.mrp || dbItem.price || 0),
            category_name: dbItem.category_name || dbItem.category
          };
        }
      } catch (error) {
        if (strictCatalog) throw error;
      }
    }

    if (strictCatalog && catalogService?.active === false) catalogService = null;
    if (!catalogService && !strictCatalog) {
      catalogService = ALL_SERVICES.find(
        (s) => s.id === itemId || s.slug === itemId || s.name === item.name
      );
    }

    if (strictCatalog && !catalogService) {
      return { isValid: false, error: 'A service in your basket is no longer available.' };
    }

    let unitPrice = 0;
    let serviceName = item.name || 'Healthcare Service';
    let categoryName = item.category || 'Diagnostic Service';

    if (catalogService) {
      const providerOverride = item.provider_id
        ? strictProviderPriceMap.get(`${catalogService.id}::${item.provider_id}`)
        : null;
      unitPrice = strictCatalog
        ? Number(providerOverride?.selling_price ?? catalogService.discount_price)
        : Number(catalogService.discount_price || catalogService.price || 299);
      serviceName = catalogService.name || serviceName;
      categoryName = catalogService.category_name || catalogService.category || categoryName;
    } else {
      const rawPrice = Number(item.price || item.unit_price || item.discount_price || 299);
      unitPrice = isNaN(rawPrice) || rawPrice <= 0 ? 299 : rawPrice;
    }

    if (strictCatalog && (!Number.isFinite(unitPrice) || unitPrice <= 0)) {
      return { isValid: false, error: 'A service in your basket has an invalid price.' };
    }

    const itemTotal = unitPrice * qty;
    if (strictCatalog && !Number.isFinite(itemTotal)) {
      return { isValid: false, error: 'Cart total is outside the supported range.' };
    }
    verifiedSubtotal += itemTotal;

    validatedItems.push({
      id: itemId || 'custom-item',
      item_type: itemType,
      product_id: itemId || 'custom-item',
      name: serviceName,
      category: categoryName,
      unit_price: unitPrice,
      quantity: qty,
      total_price: itemTotal
    });
  }

  if (verifiedSubtotal <= 0 || (strictCatalog && !Number.isFinite(verifiedSubtotal))) {
    return {
      isValid: false,
      error: 'Invalid cart total amount.',
      verifiedSubtotal: 0,
      promoDiscount: 0,
      coinDiscount: 0,
      coinsUsed: 0,
      verifiedTotal: 0,
      validatedItems: [],
      promoCodeApplied: null
    };
  }

  // 1. Server-side Promo Code Validation (Production-Ready Supabase Query)
  let promoDiscount = 0;
  let promoCodeApplied = null;
  let promoError = null;

  if (promoCode && typeof promoCode === 'string' && promoCode.trim().length > 0) {
    const normalizedCode = promoCode.trim().toUpperCase();
    let promo = null;

    if (dbClient) {
      try {
        const { data: dbPromo, error: dbErr } = await dbClient
          .from('promo_codes')
          .select('*')
          .eq('code', normalizedCode)
          .maybeSingle();

        if (dbErr) throw dbErr;
        if (dbPromo) promo = dbPromo;
      } catch (error) {
        if (strictCatalog) throw error;
        console.warn('validateCartTotal Supabase promo lookup exception:', error);
      }
    }

    if (!promo && !strictCatalog && !isSupabaseConfigured) {
      promo = DEMO_PROMO_CODES.find((p) => p.code.toUpperCase() === normalizedCode);
    }

    if (promo) {
      const now = new Date();
      const minAmount = Number(promo.min_order_amount || 0);

      if (!promo.is_active) {
        promoError = 'This promo code is no longer active.';
      } else if (promo.valid_from && new Date(promo.valid_from) > now) {
        promoError = 'This promo code is not active yet.';
      } else if (promo.valid_until && new Date(promo.valid_until) < now) {
        promoError = 'This promo code has expired.';
      } else if (promo.usage_limit && promo.used_count >= promo.usage_limit) {
        promoError = 'This promo code has reached its usage limit.';
      } else {
        const { eligibleSubtotal, discountAmount, isScopeMatched } = calculateDiscountAmount(verifiedSubtotal, promo, validatedItems);

        if (!isScopeMatched || eligibleSubtotal <= 0) {
          promoError = `Promo code ${promo.code} is not applicable to the items in your cart.`;
        } else if (eligibleSubtotal < minAmount) {
          promoError = `Add ₹${minAmount - eligibleSubtotal} more of eligible items to use promo code ${promo.code}.`;
        } else {
          promoDiscount = discountAmount;
          promoCodeApplied = {
            id: promo.id,
            code: promo.code,
            discount_type: promo.discount_type,
            discount_value: promo.discount_value,
            applicable_scope: promo.applicable_scope || 'all',
            eligible_subtotal: eligibleSubtotal,
            discount_amount: promoDiscount
          };
        }
      }
    } else {
      promoError = `Invalid promo code: ${normalizedCode}`;
    }
  }

  // 2. Server-side Health Coins Validation & Stacking Rules
  let coinDiscount = 0;
  let coinsUsed = 0;
  let coinError = null;

  const reqCoins = Number(coinsToUse || 0);

  if (reqCoins > 0) {
    // Check Promo + Coin stacking settings
    const settings = walletSettings || DEFAULT_WALLET_SETTINGS;
    if (promoDiscount > 0 && !settings.allow_stacking_with_promo) {
      coinError = 'Health Coins cannot be combined with Promo Codes according to current offer terms.';
    } else {
      const coinValidation = calculateCoinDiscount({
        subtotal: verifiedSubtotal,
        coinsRequested: reqCoins,
        walletBalance: walletBalance,
        settings: settings,
        promoDiscount: promoDiscount,
        cartItems: validatedItems
      });

      if (!coinValidation.isValid) {
        coinError = coinValidation.error;
      } else {
        coinDiscount = coinValidation.coinDiscount;
        coinsUsed = coinValidation.coinsUsed;
      }
    }
  }

  const verifiedTotal = Math.max(0, verifiedSubtotal - promoDiscount - coinDiscount);

  return {
    isValid: true,
    error: promoError || coinError,
    verifiedSubtotal,
    promoDiscount,
    coinDiscount,
    coinsUsed,
    verifiedTotal,
    validatedItems,
    promoCodeApplied
  };
}
