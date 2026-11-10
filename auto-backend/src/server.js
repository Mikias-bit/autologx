import { createApp } from './app.js';
import { config } from './config/env.js';
import { prisma } from './config/database.js';
const server = createApp().listen(config.port, () => console.log(`Autologx listening on ${config.port}`));
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => server.close(async () => { await prisma.$disconnect(); process.exit(0); }));
