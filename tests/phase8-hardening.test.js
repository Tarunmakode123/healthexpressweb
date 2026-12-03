import assert from 'node:assert/strict';
import test from 'node:test';
import {
  clearMemoryQueueForTests,
  enqueueOfflineAction,
  isLikelyNetworkError,
  listQueuedActions,
  replayOfflineQueue
} from '../src/services/offlineQueueService.js';

test('isLikelyNetworkError distinguishes connectivity failures from validation errors', () => {
  assert.equal(isLikelyNetworkError(new TypeError('Failed to fetch')), true);
  assert.equal(isLikelyNetworkError(new Error('Illegal status transition from ARRIVED to EN_ROUTE')), false);
});

test('replayOfflineQueue syncs valid actions and surfaces server conflicts without silent drop', async () => {
  await clearMemoryQueueForTests();
  await enqueueOfflineAction({ type: 'TRANSITION_JOB', payload: { jobId: 'job-1', newStatus: 'ARRIVED' } });
  await enqueueOfflineAction({ type: 'TRANSITION_JOB', payload: { jobId: 'job-2', newStatus: 'EN_ROUTE' } });

  const result = await replayOfflineQueue(async (item) => {
    if (item.payload.jobId === 'job-2') {
      throw new Error('Illegal status transition: job reassigned');
    }
  });

  assert.equal(result.syncedCount, 1);
  assert.equal(result.conflictCount, 1);

  const remaining = await listQueuedActions();
  assert.equal(remaining.length, 1);
  assert.equal(remaining[0].status, 'CONFLICT');
  assert.match(remaining[0].conflictReason, /reassigned/);
  await clearMemoryQueueForTests();
});
