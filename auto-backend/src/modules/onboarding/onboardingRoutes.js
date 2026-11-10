import { Router } from 'express';
import { authenticate } from '../../middlewares/auth.js';
import { prisma } from '../../config/database.js';
import { DMS_OPTIONS } from './dmsCatalog.js';
import { createOnboardingService } from './onboardingService.js';

export function createOnboardingRouter({ service = createOnboardingService(prisma), auth = authenticate } = {}) {
  const router = Router();
  router.use(auth);
  router.use((req, res, next) => {
    if (req.user?.role !== 'manager' || !req.user.dealerId) return res.status(403).json({ success: false, message: 'Dealer manager access required' });
    // Tenant identity is never accepted from a client-controlled field.
    if (req.body?.dealerId !== undefined || req.query.dealerId !== undefined) return res.status(400).json({ success: false, message: 'Dealer context comes from your account' });
    next();
  });
  const handle = fn => async (req, res, next) => {
    try { res.json({ success: true, data: await fn(req) }); }
    catch (error) {
      if ([400, 404, 409].includes(error.status)) return res.status(error.status).json({ success: false, message: error.message,
        ...(error.remainingSteps ? { remainingSteps: error.remainingSteps } : {}) });
      next(error);
    }
  };
  router.get('/dms-options', (req, res) => res.json({ success: true, data: { options: DMS_OPTIONS, inventoryConnectionAvailable: false } }));
  router.get('/status', handle(req => service.getStatus(req.user.dealerId)));
  router.get('/dms', handle(async req => (await service.getStatus(req.user.dealerId)).dms));
  router.put('/dms', handle(req => service.saveDms(req.user.dealerId, req.body)));
  router.post('/complete', handle(req => service.complete(req.user.dealerId)));
  return router;
}
export default createOnboardingRouter();
