export class MicrosoftWorkerService {
  constructor({ db, polling, subscriptions }) { Object.assign(this, { db, polling, subscriptions }); }
  async runDealer(dealerId, options = {}) {
    const job = await this.db.microsoftSyncJob.findUnique({ where: { dealerId } });
    const integration = await this.db.emailIntegration.findUnique({ where: { dealerId } });
    if (integration?.provider === 'microsoft' && integration.status === 'connected') {
      if (job?.renew) await this.subscriptions.registerForDealer(dealerId);
      await this.polling.pollIntegration(dealerId, options);
    }
    // A notification arriving during processing must keep its pending work.
    if (job) await this.db.microsoftSyncJob.deleteMany({ where: { dealerId, revision: job.revision } });
    return { dealerId, success: true };
  }
  async pollConnectedMailboxes() {
    const rows = await this.db.emailIntegration.findMany({ where: { provider: 'microsoft', status: 'connected' },
      orderBy: { lastSyncAt: { sort: 'asc', nulls: 'first' } }, take: 20 });
    const deadline = Date.now() + 8 * 60000;
    const results = [];
    for (const row of rows) {
      if (Date.now() >= deadline) break;
      try { results.push(await this.runDealer(row.dealerId, { deadline })); }
      catch { results.push({ dealerId: row.dealerId, success: false }); }
    }
    return { success: results.length === rows.length && results.every(r => r.success), results };
  }
}
