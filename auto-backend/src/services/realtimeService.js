import { EventEmitter } from 'node:events';
const events = new EventEmitter();
events.setMaxListeners(100);
export const realtimeService = {
  broadcastToDealer(dealerId, event, payload) { events.emit(dealerId, { event, payload }); },
  subscribe(dealerId, listener) { events.on(dealerId, listener); return () => events.off(dealerId, listener); }
};
