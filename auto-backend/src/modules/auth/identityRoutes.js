import { Router } from 'express';
import jwt from 'jsonwebtoken';
import { prisma } from '../../config/database.js';
import { config } from '../../config/env.js';
import { createIdentityAdmission } from './netlifyIdentity.js';

export function createIdentityRouter({ admit = createIdentityAdmission({ db: prisma }) } = {}) {
  const router = Router();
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
