export function computeItemLineTotal(item) {
  if (!item) return 0;
  const unit = Number(item.discount_price || item.unit_price || item.price || 0);
  const qty = Math.max(1, Number(item.quantity || 1));
  return Number.isFinite(unit) ? unit * qty : 0;
}

export function canRemoveOrderItem(order, items = []) {
  if (!order) return false;
  const status = String(order.order_status || '').toUpperCase();
  if (status === 'CANCELLED' || status === 'COMPLETED') return false;
  return Array.isArray(items) && items.length > 1;
}

export function canAddOrderItem(order) {
  if (!order) return false;
  const status = String(order.order_status || '').toUpperCase();
  return status !== 'CANCELLED' && status !== 'COMPLETED';
}
