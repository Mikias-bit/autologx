import { Router } from 'express';
import jwt from 'jsonwebtoken';
import { prisma } from '../../config/database.js';
import { config } from '../../config/env.js';
import { createIdentityAdmission } from './netlifyIdentity.js';
import { createAccessRequests } from './accessRequests.js';

export function createIdentityRouter({ db = prisma, admit = createIdentityAdmission({ db }), accessRequests = createAccessRequests({ db }) } = {}) {
  const router = Router();
  const requests = new Map();
  router.use('/request-access', (req, res, next) => {
    res.set('Cache-Control', 'no-store');
    const now = Date.now(), key = req.ip || 'unknown';
    for (const [ip, value] of requests) if (value.until <= now) requests.delete(ip);
    const value = requests.get(key) || { count: 0, until: now + 15 * 60 * 1000 };
    if (value.count >= 10 || (!requests.has(key) && requests.size >= 10000)) return res.status(429).json({ success: false, message: 'Too many requests. Please try again later.' });
    value.count++; requests.set(key, value); next();
  });
  router.post('/request-access', async (req, res) => {
    try { res.status(202).json({ success: true, data: await accessRequests.submit(req.body) }); }
    catch (error) { res.status(error.status === 400 ? 400 : 503).json({ success: false, message: error.status === 400 ? error.message : 'Could not save your request. Please try again.' }); }
  });
  let active = 0;
  router.post('/identity', async (req, res, next) => {
    res.set('Cache-Control', 'no-store');
    if (active >= 20) return res.status(429).json({ message: 'Please try again shortly.' });
    active++;
    try {
      const result = await admit(req.headers.authorization?.match(/^Bearer (.+)$/)?.[1]);
      const token = jwt.sign({ id: result.user.id, dealerId: result.user.dealerId, authProvider: 'identity' }, config.jwtSecret, { expiresIn: '30m' });
      res.json({ success: true, data: { ...result, token } });
    } catch (error) {
      if ([401, 403, 502, 503].includes(error.status)) return res.status(error.status).json({ success: false, message: error.message });
      next(error);
    } finally { active--; }
  });
  router.post('/register', (req, res) => res.status(403).json({ message: 'An invitation is required.' }));
  return router;
}
export default createIdentityRouter();
