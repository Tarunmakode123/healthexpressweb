export function isValidIndianPincode(pincode) {
  return /^\d{6}$/.test(String(pincode || '').trim());
}

export function isDefaultBengaluruPincode(pincode) {
  const clean = String(pincode || '').trim();
  return /^560\d{3}$/.test(clean);
}

export function computeSlotAvailability(slotOptions = [], bookedCounts = {}, maxPerSlot = 12) {
  const cap = Math.max(1, Number(maxPerSlot || 12));
  return (slotOptions || []).map((slot) => {
    const booked = Math.max(0, Number(bookedCounts?.[slot] || 0));
    const remaining = Math.max(0, cap - booked);
    return {
      slot,
      booked,
      remaining,
      isFull: remaining === 0
    };
  });
}

export function formatSlotOptionLabel(slotInfo) {
  if (!slotInfo) return '';
  if (slotInfo.isFull) return `${slotInfo.slot} (Slot Full)`;
  if (slotInfo.remaining <= 3) return `${slotInfo.slot} (${slotInfo.remaining} left)`;
  return slotInfo.slot;
}
