import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeItemLineTotal,
  canRemoveOrderItem,
  canAddOrderItem
} from '../src/utils/orderAdjustmentHelpers.js';

test('computeItemLineTotal calculates unit price times quantity', () => {
  assert.equal(computeItemLineTotal({ price: 500, discount_price: 350, quantity: 2 }), 700);
  assert.equal(computeItemLineTotal({ price: 400, quantity: 1 }), 400);
});

test('canRemoveOrderItem requires active order and more than 1 item', () => {
  assert.equal(canRemoveOrderItem({ order_status: 'CONFIRMED' }, [{ name: 'A' }, { name: 'B' }]), true);
  assert.equal(canRemoveOrderItem({ order_status: 'CONFIRMED' }, [{ name: 'A' }]), false);
  assert.equal(canRemoveOrderItem({ order_status: 'COMPLETED' }, [{ name: 'A' }, { name: 'B' }]), false);
});

test('canAddOrderItem allows active orders and blocks CANCELLED/COMPLETED', () => {
  assert.equal(canAddOrderItem({ order_status: 'CONFIRMED' }), true);
  assert.equal(canAddOrderItem({ order_status: 'CANCELLED' }), false);
  assert.equal(canAddOrderItem({ order_status: 'COMPLETED' }), false);
});
