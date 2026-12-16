import { readFile } from 'node:fs/promises';
import { prisma } from '../src/config/database.js';
import { approveDealerAccess } from '../src/modules/auth/dealerAccessApproval.js';
import { createAccessNotifications } from '../src/modules/auth/accessRequests.js';
const [action, value] = process.argv.slice(2);
try {
  if (action === 'list') {
    console.log(JSON.stringify(await prisma.dealerAccessRequest.findMany({ where: { status: { in: ['pending', 'review'] } }, select: { id: true, email: true, name: true, organization: true, companyAddress: true, status: true, verifiedAt: true, createdAt: true }, orderBy: { createdAt: 'asc' }, take: 100 }), null, 2));
  } else if (action === 'deliveries') {
    console.log(JSON.stringify(await prisma.dealerOnboardingInvite.findMany({ where: { acceptedAt: null, deliveryStatus: { in: ['sending', 'failed', 'uncertain'] } }, select: { id: true, dealerId: true, email: true, deliveryStatus: true, expiresAt: true, revokedAt: true }, orderBy: { createdAt: 'asc' }, take: 100 }), null, 2));
  } else if (action === 'notify' && value) {
    console.log(await createAccessNotifications({ db: prisma }).notify(value));
  } else if (action === 'decline' && value) {
    console.log(await prisma.dealerAccessRequest.updateMany({ where: { id: value, status: 'pending' }, data: { status: 'declined' } }));
  } else if (action === 'approve' && value) {
    console.log(JSON.stringify(await approveDealerAccess(prisma, JSON.parse(await readFile(value, 'utf8'))), null, 2));
    console.log('Approval saved. Send this email an invitation from AutoLogX Netlify Identity > Users.');
  } else if (action === 'revoke' && value) {
    console.log(await prisma.dealerOnboardingInvite.updateMany({ where: { email: value.trim().toLowerCase(), acceptedAt: null }, data: { revokedAt: new Date() } }));
  } else throw new Error('Usage: node scripts/manage-dealer-access.js list | deliveries | notify request-id | decline request-id | approve approval.json | revoke email');
} catch (error) { console.error(error.message); process.exitCode = 1; }
finally { await prisma.$disconnect(); }
