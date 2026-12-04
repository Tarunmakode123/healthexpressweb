import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DISPATCH_TABS,
  classifyDispatchJobBucket,
  filterDispatchJobs,
  isPhlebotomistAssignable,
  summarizeDispatchState,
} from '../src/utils/dispatchHelpers.js';

test('classifyDispatchJobBucket maps collection job statuses to pending, active, or completed', () => {
  assert.equal(classifyDispatchJobBucket('PENDING_ASSIGNMENT'), DISPATCH_TABS.PENDING);
  assert.equal(classifyDispatchJobBucket('REASSIGNMENT_REQUIRED'), DISPATCH_TABS.PENDING);
  assert.equal(classifyDispatchJobBucket('ASSIGNED'), DISPATCH_TABS.ACTIVE);
  assert.equal(classifyDispatchJobBucket('EN_ROUTE'), DISPATCH_TABS.ACTIVE);
  assert.equal(classifyDispatchJobBucket('SAMPLE_COLLECTED'), DISPATCH_TABS.ACTIVE);
  assert.equal(classifyDispatchJobBucket('LAB_RECEIVED'), DISPATCH_TABS.COMPLETED);
  assert.equal(classifyDispatchJobBucket('COMPLETED'), DISPATCH_TABS.COMPLETED);
});

test('isPhlebotomistAssignable allows active AVAILABLE or BUSY phlebotomists only', () => {
  assert.equal(
    isPhlebotomistAssignable({ id: '1', is_active: true, availability_status: 'AVAILABLE' }),
    true
  );
  assert.equal(
    isPhlebotomistAssignable({ id: '2', is_active: true, availability_status: 'BUSY' }),
    true
  );
  assert.equal(
    isPhlebotomistAssignable({ id: '3', is_active: true, availability_status: 'OFFLINE' }),
    false
  );
  assert.equal(
    isPhlebotomistAssignable({ id: '4', is_active: false, availability_status: 'AVAILABLE' }),
    false
  );
});

test('filterDispatchJobs and summarizeDispatchState filter and aggregate queues accurately', () => {
  const jobs = [
    {
      id: 'j1',
      job_code: 'JOB-001',
      status: 'PENDING_ASSIGNMENT',
      city: 'Bengaluru',
      order: { order_code: 'HX-204956' },
      patient: { full_name: 'Asha Rao', phone: '9999999999' },
    },
    {
      id: 'j2',
      job_code: 'JOB-002',
      status: 'EN_ROUTE',
      city: 'Bengaluru',
      order: { order_code: 'HX-204957' },
      patient: { full_name: 'Ravi Kumar', phone: '8888888888' },
      phlebotomist: { full_name: 'Test Phlebotomist' },
    },
    {
      id: 'j3',
      job_code: 'JOB-003',
      status: 'COMPLETED',
      city: 'Bengaluru',
      order: { order_code: 'HX-204950' },
      patient: { full_name: 'Meera Nair', phone: '7777777777' },
    },
  ];

  const phlebs = [
    { id: 'p1', is_active: true, availability_status: 'AVAILABLE' },
    { id: 'p2', is_active: true, availability_status: 'OFFLINE' },
  ];

  assert.deepEqual(summarizeDispatchState(jobs, phlebs), {
    pending: 1,
    active: 1,
    completed: 1,
    onlinePhlebs: 1,
    totalPhlebs: 2,
  });

  assert.equal(filterDispatchJobs(jobs, DISPATCH_TABS.PENDING).length, 1);
  assert.equal(filterDispatchJobs(jobs, DISPATCH_TABS.ALL, 'HX-204956').length, 1);
  assert.equal(filterDispatchJobs(jobs, DISPATCH_TABS.ACTIVE, 'Test Phlebotomist').length, 1);
});
