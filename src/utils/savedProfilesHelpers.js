export const ADDRESS_LABELS = ['Home', 'Office', "Parents' home", 'Other'];
export const FAMILY_RELATIONS = [
  'Spouse', 'Father', 'Mother', 'Son', 'Daughter', 'Brother', 'Sister',
  'Grandfather', 'Grandmother', 'Other relative', 'Caregiver / dependent', 'Other'
];
export const GENDER_OPTIONS = ['Male', 'Female', 'Other'];

export function validateSavedAddress(addr = {}) {
  const flat = String(addr.flat_building || '').trim();
  const street = String(addr.street_area || '').trim();
  const pincode = String(addr.pincode || '').trim();

  if (flat.length < 2) {
    return { isValid: false, error: 'Please enter Flat / House / Building name.' };
  }
  if (street.length < 3) {
    return { isValid: false, error: 'Please enter Street / Area / Locality.' };
  }
  if (!/^\d{6}$/.test(pincode)) {
    return { isValid: false, error: 'Please enter a valid 6-digit Pincode.' };
  }
  return { isValid: true, error: null };
}

export function validateFamilyMember(member = {}) {
  const fullName = String(member.full_name || '').trim();
  if (fullName.length < 2) {
    return { isValid: false, error: 'Please enter full name (at least 2 characters).' };
  }
  if (member.age !== undefined && member.age !== null && member.age !== '') {
    const numAge = Number(member.age);
    if (!Number.isFinite(numAge) || numAge < 0 || numAge > 120) {
      return { isValid: false, error: 'Age must be between 0 and 120.' };
    }
  }
  return { isValid: true, error: null };
}

export function applyAddressToCheckoutForm(prevForm, address) {
  if (!address) return prevForm;
  return {
    ...prevForm,
    flatBuilding: address.flat_building || '',
    streetArea: address.street_area || '',
    landmark: address.landmark || '',
    pincode: address.pincode || ''
  };
}

export function applyFamilyMemberToCheckoutForm(prevForm, member) {
  if (!member) return prevForm;
  return {
    ...prevForm,
    name: member.full_name || prevForm.name || '',
    phone: member.phone || prevForm.phone || '',
    email: member.email || prevForm.email || ''
  };
}
