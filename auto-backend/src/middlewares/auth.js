import { verifyToken } from '../utils/jwt.js';
import { prisma } from '../config/database.js';

export async function authenticate(req, res, next) {
  try {
    const token = req.headers.authorization?.match(/^Bearer (.+)$/)?.[1];
    if (!token) return res.status(401).json({ success: false, message: 'Authentication required' });
    const decoded = verifyToken(token);
    if (!decoded.id || !decoded.dealerId) throw new Error('Missing dealer identity');
    const user = await prisma.user.findUnique({ where: { id: decoded.id } });
    if (!user || user.dealerId !== decoded.dealerId) throw new Error('Dealer identity mismatch');
    if (user.netlifyIdentityId && decoded.authProvider !== 'identity') throw new Error('Use invited account login');
    if (!await prisma.dealer.findUnique({ where: { id: user.dealerId } })) throw new Error('Dealer unavailable');
    req.user = { id: user.id, name: user.name, role: user.role, dealerId: user.dealerId };
    next();
  } catch { res.status(401).json({ success: false, message: 'Invalid or expired identity' }); }
}
