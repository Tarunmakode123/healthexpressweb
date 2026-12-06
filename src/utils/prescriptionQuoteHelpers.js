export function normalizeCatalogItemForQuote(service, quantity = 1) {
  if (!service) return null;
  const basePrice = Number(service.price || 0);
  const discountPrice = service.discount_price != null && Number(service.discount_price) > 0
    ? Number(service.discount_price)
    : basePrice;

  return {
    id: service.id,
    code: service.code || '',
    slug: service.slug || '',
    name: service.name || service.title || 'Diagnostic Service',
    category: service.category || 'lab',
    price: basePrice,
    discount_price: discountPrice,
    quantity: Math.max(1, Number(quantity || 1))
  };
}

export function calculateQuoteTotal(items = []) {
  if (!Array.isArray(items)) return 0;
  return items.reduce((sum, item) => {
    const unit = Number(item?.discount_price ?? item?.price ?? 0);
    const qty = Math.max(1, Number(item?.quantity || 1));
    return sum + (Number.isFinite(unit) ? unit * qty : 0);
  }, 0);
}

export function buildQuoteSummaryText(items = []) {
  if (!Array.isArray(items) || items.length === 0) return 'No tests selected';
  return items
    .map((item) => `${item.name}${item.quantity > 1 ? ` x${item.quantity}` : ''}`)
    .join(', ');
}
