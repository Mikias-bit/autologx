'use strict';

// Implement this contract once the dealer's provider and authentication are known.
// Provider must scope every query to dealerId and return normalized, live facts.
class InventoryGateway {
  constructor(provider = null) { this.provider = provider; }
  async search(dealerId, query) {
    if (!this.provider) return { status: 'not_configured', vehicles: [] };
    try {
      const vehicles = await this.provider.search({ dealerId, query });
      if (!Array.isArray(vehicles) || vehicles.some(v =>
        !v || typeof v.id !== 'string' || typeof v.title !== 'string' ||
        typeof v.available !== 'boolean' || !Number.isFinite(v.price) || v.price < 0 ||
        !/^[A-Z]{3}$/.test(v.currency))) throw new Error('Invalid inventory response');
      return { status: 'available', vehicles: vehicles.slice(0, 5) };
    } catch { return { status: 'unavailable', vehicles: [] }; }
  }
}
export { InventoryGateway };
