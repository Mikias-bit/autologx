import { readFile } from 'node:fs/promises';
import { prisma } from '../src/config/database.js';
import { approveDealerAccess } from '../src/modules/auth/dealerAccessApproval.js';
const [action, value] = process.argv.slice(2);
try {
  if (action === 'approve' && value) {
    console.log(JSON.stringify(await approveDealerAccess(prisma, JSON.parse(await readFile(value, 'utf8'))), null, 2));
    console.log('Approval saved. Send this email an invitation from AutoLogX Netlify Identity > Users.');
  } else if (action === 'revoke' && value) {
    console.log(await prisma.dealerOnboardingInvite.updateMany({ where: { email: value.trim().toLowerCase(), acceptedAt: null }, data: { revokedAt: new Date() } }));
  } else throw new Error('Usage: node scripts/manage-dealer-access.js approve approval.json | revoke email');
} catch (error) { console.error(error.message); process.exitCode = 1; }
finally { await prisma.$disconnect(); }
