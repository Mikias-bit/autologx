// Operator-only bootstrap. Credentials come from the environment, never CLI args.
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { prisma } from '../src/config/database.js';
import { signToken } from '../src/utils/jwt.js';

const [email, name, outputFile] = process.argv.slice(2);
if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email || '') || !name?.trim() || !outputFile) {
  throw new Error('Usage: node scripts/prepare-test-workspace.js EMAIL NAME PRIVATE_OUTPUT_FILE');
}
try {
  const user = await prisma.$transaction(async tx => {
    const existing = await tx.user.findUnique({ where: { email: email.toLowerCase() } });
    if (existing) {
      if (existing.role !== 'manager' || !existing.dealerId || !await tx.dealer.findUnique({ where: { id: existing.dealerId } })) {
        throw new Error('Existing account is not a dealer manager; review before changing access');
      }
      return existing;
    }
    const dealer = await tx.dealer.create({ data: { name: name.trim(), email: email.toLowerCase() } });
    await tx.aiConfig.create({ data: { dealerId: dealer.id } });
    return tx.user.create({ data: { dealerId: dealer.id, name: 'Test workspace manager', email: email.toLowerCase(), role: 'manager' } });
  });
  const token = signToken({ id: user.id, dealerId: user.dealerId });
  const destination = resolve(outputFile);
  await mkdir(dirname(destination), { recursive: true });
  await writeFile(destination, token + '\n', { mode: 0o600 });
  console.log(JSON.stringify({ email: user.email, dealerId: user.dealerId, tokenSaved: true, expiresIn: process.env.JWT_EXPIRES_IN || '7d' }));
} finally { await prisma.$disconnect(); }
