import { Router } from 'express';
import { prisma } from '../../config/database.js';
import { authenticate } from '../../middlewares/auth.js';
import { createWorkspaceService } from './workspaceService.js';

export function createWorkspaceRouter({ service = createWorkspaceService(prisma), auth = authenticate } = {}) {
  const router = Router();
  router.use(auth);
  router.use((req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
  const handle = fn => async (req, res, next) => {
    try { res.json({ success: true, data: await fn(req) }); }
    catch (error) {
      if ([400, 403, 404].includes(error.status)) return res.status(error.status).json({ success: false, message: error.message });
      next(error);
    }
  };
  router.get('/', handle(req => service.read(req.user)));
  router.get('/conversations/:id', handle(req => service.conversation(req.user, req.params.id)));
  router.put('/settings', handle(req => service.settings(req.user, req.body)));
  router.put('/automation', handle(req => service.automation(req.user, req.body)));
  return router;
}
export default createWorkspaceRouter();
