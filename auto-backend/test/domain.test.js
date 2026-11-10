import { test } from 'node:test';
import assert from 'node:assert/strict';
import { scoreLead } from '../src/scoring.js';
import { planReply } from '../src/agent.js';
import { InventoryGateway } from '../src/inventory.js';
const inventory = { status: 'not_configured', vehicles: [] };

test('qualification is explainable and requires contact; repeats cannot increase scores', () => {
  const facts = { vehicleId: 'A', budget: 20000, purchaseWithinDays: 30, appointmentRequested: 'test_drive', contactConfirmed: true, inventoryMatch: true };
  assert.equal(scoreLead(facts).score, 100);
  assert.equal(scoreLead(facts).qualified, true);
  assert.deepEqual(scoreLead(facts), scoreLead(facts));
  assert.equal(scoreLead({ ...facts, contactConfirmed: false }).qualified, false);
  assert.equal(scoreLead({ ...facts, optedOut: true }).score, 0);
  assert.equal(scoreLead({ budget: -2, purchaseWithinDays: -1 }).score, 0);
});
test('appointment intent is pending; negated intent does not score', () => {
  const result = planReply({ content: 'book a test drive', inventory });
  assert.equal(result.facts.appointmentRequested, 'test_drive');
  assert.match(result.reply, /No appointment is booked/);
  assert.equal(planReply({ content: 'I do not want a test drive', inventory }).facts.appointmentRequested, undefined);
});
test('stop suppresses replies and qualification on subsequent enquiries', () => {
  const stopped = planReply({ content: 'STOP', inventory });
  assert.equal(stopped.reply, null);
  assert.equal(planReply({ content: 'hello', facts: stopped.facts, inventory }).reply, null);
});
test('inventory is unavailable until configured and rejects malformed provider data', async () => {
  assert.equal((await new InventoryGateway().search(2, 'car')).status, 'not_configured');
  assert.equal((await new InventoryGateway({ search: async () => [{ id: 'A' }] }).search(2, 'car')).status, 'unavailable');
  const gateway = new InventoryGateway({ search: async ({ dealerId }) => {
    assert.equal(dealerId, 2);
    return [{ id: 'A', title: 'Car', available: true, price: 20000, currency: 'EUR' }];
  } });
  const stock = await gateway.search(2, 'car');
  assert.equal(planReply({ content: 'vehicle: A', inventory: stock }).facts.inventoryMatch, true);
  assert.equal(planReply({ content: 'vehicle: A', inventory }).facts.inventoryMatch, false);
});
