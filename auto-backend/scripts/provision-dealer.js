// Local operator command. Run only against the intended Autologx database.
import { prisma } from '../src/config/database.js';
import { signToken } from '../src/utils/jwt.js';
const [name, email] = process.argv.slice(2);
if (!name?.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email || '')) {
  console.error('Usage: node scripts/provision-dealer.js "Dealer name" manager@example.com');
  process.exitCode = 1;
} else {
  try {
    const result = await prisma.$transaction(async tx => {
      const dealer = await tx.dealer.create({ data: { name: name.trim() } });
      const user = await tx.user.create({ data: { dealerId: dealer.id, name: 'Dealer manager', email: email.toLowerCase(), role: 'manager' } });
      await tx.aiConfig.create({ data: { dealerId: dealer.id } });
      return { dealerId: dealer.id, userId: user.id, token: signToken({ id: user.id, dealerId: dealer.id }) };
    });
    console.log(JSON.stringify(result, null, 2));
  } finally { await prisma.$disconnect(); }
}
