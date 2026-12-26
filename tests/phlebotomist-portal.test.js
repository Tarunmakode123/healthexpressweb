import assert from 'node:assert/strict';
import test from 'node:test';
import {
  PHLEBOTOMIST_ISSUE_TYPES,
  buildNavigationUrl,
  getJobStatusMeta,
  getNextPhlebotomistAction
} from '../src/services/phlebotomistService.js';

test('phlebotomist workflow transitions match Phase 1-2 state machine', () => {
  assert.deepEqual(getNextPhlebotomistAction('ASSIGNED'), {
    nextStatus: 'ACCEPTED',
    label: 'Accept Job',
    requiresOtp: false,
    canDecline: true,
    canFail: false
  });
  assert.equal(getNextPhlebotomistAction('ACCEPTED').nextStatus, 'EN_ROUTE');
  assert.equal(getNextPhlebotomistAction('EN_ROUTE').nextStatus, 'ARRIVED');
  assert.equal(getNextPhlebotomistAction('EN_ROUTE').canFail, true);

  const arrivedAction = getNextPhlebotomistAction('ARRIVED');
  assert.equal(arrivedAction.nextStatus, 'IN_PROGRESS');
  assert.equal(arrivedAction.requiresOtp, true);

  assert.equal(getNextPhlebotomistAction('IN_PROGRESS').nextStatus, 'SAMPLE_COLLECTED');
  assert.equal(getNextPhlebotomistAction('SAMPLE_COLLECTED').nextStatus, 'HANDED_OVER');
  assert.equal(getNextPhlebotomistAction('HANDED_OVER'), null);
  assert.equal(getNextPhlebotomistAction('COMPLETED'), null);
});

test('buildNavigationUrl formats Google Maps driving directions query safely', () => {
  const url = buildNavigationUrl({
    deliveryAddress: '12 MG Road',
    landmark: 'Near Metro',
    city: 'Bengaluru',
    pincode: '560001'
  });
  assert.equal(
    url,
    'https://www.google.com/maps/dir/?api=1&destination=12%20MG%20Road%2C%20Near%20Metro%2C%20Bengaluru%2C%20560001&travelmode=driving'
  );
  const deduped = buildNavigationUrl({
    deliveryAddress: '12 MG Road, Pincode: 560001, Bengaluru, Karnataka',
    city: 'Bengaluru',
    pincode: '560001'
  });
  assert.equal(
    deduped,
    'https://www.google.com/maps/dir/?api=1&destination=12%20MG%20Road%2C%20560001%2C%20Bengaluru%2C%20Karnataka&travelmode=driving'
  );
  assert.equal(buildNavigationUrl({}), null);
});

test('issue types and status metadata cover required operational states', () => {
  const issueValues = PHLEBOTOMIST_ISSUE_TYPES.map((item) => item.value);
  assert.ok(issueValues.includes('PATIENT_UNAVAILABLE'));
  assert.ok(issueValues.includes('INCORRECT_ADDRESS'));
  assert.ok(issueValues.includes('PATIENT_REFUSED'));
  assert.equal(getJobStatusMeta('EN_ROUTE').label, 'En Route');
  assert.equal(getJobStatusMeta('HANDED_OVER').label, 'Handed Over');
});
