'use strict';

// Only explicit, validated commercial facts affect qualification.
function scoreLead(facts = {}) {
  const reasons = [];
  const add = (condition, signal, points) => { if (condition) reasons.push({ signal, points }); };
  add(typeof facts.vehicleId === 'string' && facts.vehicleId.trim().length > 0, 'vehicle_selected', 20);
  add(Number.isFinite(facts.budget) && facts.budget > 0, 'budget_provided', 15);
  add(Number.isInteger(facts.purchaseWithinDays) && facts.purchaseWithinDays >= 0 && facts.purchaseWithinDays <= 30, 'buying_within_30_days', 20);
  add(facts.appointmentRequested === 'test_drive', 'test_drive_requested', 25);
  add(facts.appointmentRequested === 'visit', 'visit_requested', 20);
  add(facts.contactConfirmed === true, 'contact_confirmed', 10);
  add(facts.inventoryMatch === true, 'inventory_match_verified', 10);
  const score = reasons.reduce((sum, reason) => sum + reason.points, 0);
  const qualified = facts.optedOut !== true && facts.contactConfirmed === true && score >= 60;
  return { version: '1', score: facts.optedOut === true ? 0 : score,
    tier: facts.optedOut === true ? 'suppressed' : qualified ? 'hot' : score >= 30 ? 'warm' : 'cold',
    qualified, reasons: facts.optedOut === true ? [{ signal: 'opted_out', points: 0 }] : reasons };
}
export { scoreLead };
