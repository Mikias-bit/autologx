'use strict';
import { scoreLead } from './scoring.js';

function planReply({ content, facts = {}, inventory }) {
  const text = content.trim();
  const next = { ...facts };
  if (/^(stop|unsubscribe|opt out)[.!\s]*$/i.test(text)) next.optedOut = true;
  // These anchored patterns intentionally avoid extracting intent from negated prose.
  if (/^(?:i (?:want|would like) to |can i )?(?:book |schedule )?(?:a )?test drive[?.!\s]*$/i.test(text)) next.appointmentRequested = 'test_drive';
  if (/^(?:i (?:want|would like) to |can i )?(?:book |schedule )(?:a )?(?:visit|appointment)[?.!\s]*$/i.test(text)) next.appointmentRequested = 'visit';
  const vehicle = text.match(/^vehicle:\s*([\w-]{1,80})$/i);
  const budget = text.match(/^budget:\s*(\d{1,9}(?:\.\d{1,2})?)$/i);
  const timeline = text.match(/^purchase within:\s*(\d{1,3})\s*days?$/i);
  if (vehicle) next.vehicleId = vehicle[1];
  if (budget) next.budget = Number(budget[1]);
  if (timeline) next.purchaseWithinDays = Number(timeline[1]);
  // Inventory matches are refreshed, never assumed from the customer's claims.
  next.inventoryMatch = inventory.status === 'available' && inventory.vehicles.some(v => v.id === next.vehicleId && v.available);
  const scoring = scoreLead(next);
  if (next.optedOut) return { facts: next, scoring, reply: null, suggestions: [] };
  let reply;
  if (next.appointmentRequested) {
    reply = `Your ${next.appointmentRequested === 'test_drive' ? 'test drive' : 'visit'} request is recorded, pending advisor confirmation. Please share your preferred date, time and vehicle reference. No appointment is booked yet.`;
  } else if (inventory.status === 'available') {
    const available = inventory.vehicles.filter(v => v.available);
    reply = available.length ? available.map(v => `${v.id}: ${v.title} — ${v.price} ${v.currency}`).join('\n') : 'No matching available vehicles were returned. An advisor can help find alternatives.';
  } else {
    reply = 'I can help prepare your vehicle enquiry. Live inventory is currently unavailable, so an advisor must confirm stock and pricing.';
  }
  reply += '\nPlease provide a vehicle reference (vehicle: REF), budget (budget: 20000), and buying timeframe (purchase within: 30 days). You can also request “book a test drive” or “book a visit”.';
  return { facts: next, scoring, reply, suggestions: [
    next.vehicleId ? 'Confirm vehicle availability and current asking price.' : 'Ask which vehicle or vehicle type the buyer prefers.',
    next.budget ? 'Compare available vehicles against the stated budget; confirm currency.' : 'Ask for budget and currency.',
    'Discuss dealer-approved offers only; no discount or finance terms have been promised.'
  ] };
}
export { planReply };
