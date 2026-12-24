export function isLocationDependentCategory(category = '') {
  const cat = String(category || '').toLowerCase();
  if (!cat) return false;
  if (
    cat.includes('telemedicine') ||
    cat.includes('surgery') ||
    cat.includes('surgeries') ||
    cat.includes('genomic') ||
    cat.includes('nursing') ||
    cat.includes('home care') ||
    cat.includes('home-care')
  ) {
    return false;
  }
  return (
    cat.includes('lab') ||
    cat.includes('pathology') ||
    cat.includes('radiology') ||
    cat.includes('imaging') ||
    cat.includes('package') ||
    cat.includes('checkup') ||
    cat.includes('diagnostic')
  );
}

export function formatServicePriceDisplay(service = {}) {
  const rawPrice = Number(service.price || 0);
  const rawDiscount = Number(service.discount_price || 0);
  const effectivePrice = rawDiscount > 0 ? rawDiscount : rawPrice;
  const mrpPrice = rawPrice > effectivePrice ? rawPrice : null;

  if (!Number.isFinite(effectivePrice) || effectivePrice <= 0) {
    return {
      hasPrice: false,
      effectivePrice: 0,
      mrpPrice: null,
      discountPercent: null,
      displayPriceText: 'Price on request'
    };
  }

  let discountPercent = null;
  if (mrpPrice && mrpPrice > effectivePrice) {
    const pct = Math.round(((mrpPrice - effectivePrice) / mrpPrice) * 100);
    if (pct > 0) discountPercent = `${pct}% OFF`;
  } else if (service.discount_percentage) {
    discountPercent = String(service.discount_percentage).toUpperCase().includes('OFF')
      ? String(service.discount_percentage)
      : `${service.discount_percentage} OFF`;
  }

  return {
    hasPrice: true,
    effectivePrice,
    mrpPrice,
    discountPercent,
    displayPriceText: `From ₹${effectivePrice.toLocaleString('en-IN')}`
  };
}

export function getServiceAvailabilityState(service = {}, selectedLocation = 'all') {
  if (service.is_active === false || service.availability === 'unavailable') {
    return { status: 'unavailable', locationKnown: false };
  }

  const cat = String(service.category_name || service.category || '').toLowerCase();
  const isNursing = Boolean(service.is_home_nursing) || cat.includes('nursing') || cat.includes('home care');
  const priceInfo = formatServicePriceDisplay(service);

  if (isNursing || cat.includes('surgery') || !priceInfo.hasPrice) {
    return { status: 'request-based', locationKnown: true };
  }

  const locationDependent = isLocationDependentCategory(cat);
  const locationKnown = !locationDependent || (Boolean(selectedLocation) && selectedLocation !== 'all');

  return { status: 'bookable', locationKnown };
}

export function getHighValueAttributeBadges(service = {}) {
  const badges = [];
  const prepText = String(service.preparation_instructions || service.prep_instructions || '').toLowerCase();
  const nameLower = String(service.name || '').toLowerCase();
  const catLower = String(service.category_name || service.category || '').toLowerCase();

  const isExplicitlyNoFasting =
    prepText.includes('no fasting') ||
    prepText.includes('not required') ||
    prepText.includes('non-fasting');

  const requiresFasting = Boolean(
    service.requires_fasting ||
    service.fasting_required ||
    (prepText.includes('fasting') && !isExplicitlyNoFasting) ||
    nameLower.includes('fasting')
  );

  if (requiresFasting) {
    badges.push({ key: 'fasting', label: 'Fasting Required', tone: 'amber' });
  }

  const isCentreVisit = Boolean(
    service.centre_visit ||
    service.is_centre_visit ||
    catLower.includes('radiology') ||
    catLower.includes('imaging') ||
    /\b(mri|ct scan|x-ray|xray|ultrasound|usg|dexa|ecg|echo|mammography)\b/i.test(nameLower)
  );

  if (isCentreVisit && badges.length < 2) {
    badges.push({ key: 'centre', label: 'Centre Visit', tone: 'blue' });
  }

  return badges.slice(0, 2);
}

export function getConciseCardDescription(service = {}) {
  const raw = String(
    service.short_description ||
    service.description ||
    service.clinical_purpose ||
    ''
  )
    .replace(/\s+/g, ' ')
    .trim();

  if (raw) {
    const clean = raw.replace(/[.…]+$/, '');
    if (clean.length <= 68) return clean;
    const sliced = clean.slice(0, 68);
    const lastSpace = sliced.lastIndexOf(' ');
    return (lastSpace > 40 ? sliced.slice(0, lastSpace) : sliced).trimEnd();
  }

  const cat = String(service.category_name || service.category || '').toLowerCase();
  if (cat.includes('radiology') || cat.includes('imaging')) {
    return 'Diagnostic imaging scan for accurate clinical evaluation';
  }
  if (cat.includes('genomic')) {
    return 'Targeted genetic & molecular screening test for personalized insights';
  }
  if (cat.includes('package')) {
    return 'Comprehensive multi-parameter preventive health checkup package';
  }
  if (cat.includes('nursing') || cat.includes('home care')) {
    return 'Trained bedside clinical & nursing care support at home';
  }
  return 'Diagnostic test for clinical screening and health monitoring';
}

export function getCategoryPrimaryCta(category = '', availabilityStatus = 'bookable') {
  if (availabilityStatus === 'unavailable') return 'Enquire';
  const cat = String(category || '').toLowerCase();
  if (availabilityStatus === 'request-based' || cat.includes('nursing') || cat.includes('home care')) {
    return 'Request a Quote';
  }
  if (cat.includes('radiology') || cat.includes('imaging')) return 'Book Scan';
  if (cat.includes('package')) return 'Book Package';
  if (cat.includes('lab') || cat.includes('pathology') || cat.includes('genomic')) return 'Book Test';
  return 'Book Now';
}

/**
 * Extracts up to `limit` concise, deduplicated key parameter names for Health Package cards.
 */
export function getHealthPackageKeyParameters(service, limit = 8) {
  const rawList = Array.isArray(service?.parameters)
    ? service.parameters
    : Array.isArray(service?.included_tests)
      ? service.included_tests
      : [];

  const seen = new Set();
  const result = [];

  for (const item of rawList) {
    let label = typeof item === 'string' ? item : item?.name || item?.parameter || '';
    label = String(label).replace(/^HEX\s+/i, '').trim();
    if (!label) continue;

    // If formatted as "Panel Name — Parameter Name", use the concise parameter name
    if (label.includes(' — ')) {
      label = label.split(' — ').slice(1).join(' — ').trim();
    } else if (label.includes(' - ') && label.length > 36) {
      label = label.split(' - ').slice(1).join(' - ').trim();
    }

    const key = label.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(label);
    if (result.length >= limit) break;
  }

  return result;
}
