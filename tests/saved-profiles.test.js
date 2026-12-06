import test from 'node:test';
import assert from 'node:assert/strict';
import {
  validateSavedAddress,
  validateFamilyMember,
  applyAddressToCheckoutForm,
  applyFamilyMemberToCheckoutForm
} from '../src/utils/savedProfilesHelpers.js';

test('validateSavedAddress validates flat, street, and 6-digit pincode', () => {
  assert.equal(
    validateSavedAddress({ flat_building: 'Flat 304', street_area: '12th Main Indiranagar', pincode: '560038' }).isValid,
    true
  );
  assert.equal(
    validateSavedAddress({ flat_building: 'A', street_area: 'Indiranagar', pincode: '560038' }).isValid,
    false
  );
  assert.equal(
    validateSavedAddress({ flat_building: 'Flat 304', street_area: 'Indiranagar', pincode: '5600' }).isValid,
    false
  );
});

test('validateFamilyMember checks name and age bounds', () => {
  assert.equal(validateFamilyMember({ full_name: 'Meera Nair', age: 58 }).isValid, true);
  assert.equal(validateFamilyMember({ full_name: 'M', age: 30 }).isValid, false);
  assert.equal(validateFamilyMember({ full_name: 'Meera Nair', age: 150 }).isValid, false);
});

test('applyAddressToCheckoutForm and applyFamilyMemberToCheckoutForm populate form fields cleanly', () => {
  const base = { name: '', phone: '', email: '', flatBuilding: '', streetArea: '', landmark: '', pincode: '' };
  const withAddr = applyAddressToCheckoutForm(base, {
    flat_building: 'Flat 12',
    street_area: 'MG Road',
    landmark: 'Metro Station',
    pincode: '560001'
  });
  assert.equal(withAddr.flatBuilding, 'Flat 12');
  assert.equal(withAddr.pincode, '560001');

  const withMember = applyFamilyMemberToCheckoutForm(withAddr, {
    full_name: 'Rohan Verma',
    phone: '9876543210',
    email: 'rohan@example.com'
  });
  assert.equal(withMember.name, 'Rohan Verma');
  assert.equal(withMember.phone, '9876543210');
});
