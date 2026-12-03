import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildPatientMilestones,
  getPatientJobStatusLabel
} from '../src/services/patientTrackingService.js';

test('buildPatientMilestones reflects live collection_job status progression', () => {
  const baseOrder = {
    order_status: 'CONFIRMED',
    created_at: '2026-12-03T10:00:00Z',
    report_url: null
  };

  const enRouteMilestones = buildPatientMilestones(baseOrder, {
    status: 'EN_ROUTE',
    assigned_at: '2026-12-03T10:30:00Z'
  });
  assert.equal(enRouteMilestones[1].active, true);
  assert.equal(enRouteMilestones[2].completed, false);

  const collectedMilestones = buildPatientMilestones(baseOrder, {
    status: 'SAMPLE_COLLECTED',
    collected_at: '2026-12-03T11:15:00Z'
  });
  assert.equal(collectedMilestones[2].completed, true);
  assert.equal(collectedMilestones[2].active, true);

  const labMilestones = buildPatientMilestones(baseOrder, {
    status: 'HANDED_OVER',
    handed_over_at: '2026-12-03T12:00:00Z'
  });
  assert.equal(labMilestones[3].completed, true);
  assert.equal(labMilestones[3].active, true);

  const reportReadyMilestones = buildPatientMilestones(
    { ...baseOrder, order_status: 'COMPLETED', report_url: 'https://example.com/report.pdf' },
    { status: 'COMPLETED' }
  );
  assert.equal(reportReadyMilestones[4].completed, true);
});

test('getPatientJobStatusLabel maps logistics statuses to patient-friendly copy', () => {
  assert.equal(getPatientJobStatusLabel('EN_ROUTE'), 'Phlebotomist On The Way');
  assert.equal(getPatientJobStatusLabel('ARRIVED'), 'Phlebotomist Arrived');
  assert.equal(getPatientJobStatusLabel('HANDED_OVER'), 'Received at Laboratory');
});
