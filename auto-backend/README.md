# Autologx backend

Autologx is an independent auto-dealer sales service. It has its own PostgreSQL database, dealer/user records, credentials, deployments and sales logic. All executable code lives here; the sibling `backend/` directory is not used.

## Messaging source

The full messaging stack was ported from the actual project at:

`C:/Users/hp/Documents/Projects/hotelogx/hotelogx_connect_app/hotel-backend`

The extra `hotelogx_connect` segment is not present in this source path on disk. `messaging-source.json` records the original paths and SHA-256 fingerprints. The original project was read only. This is a local source port, not a runtime import or a call to Hotelogx's deployed service; future upstream changes must be deliberately merged.

Included implementation:

- IMAP/SMTP: authenticated connection verification, encrypted credentials, host/TLS validation, MIME parsing, UID/UIDVALIDITY checkpoints, polling, threaded sending and uncertain-delivery recovery.
- Gmail/Google Workspace: OAuth and refresh, encrypted tokens, paginated history ingestion/recovery, watches and renewal, Pub/Sub subscription validation, Google OIDC verification, workers, sent-message reconciliation and reply threading.
- Microsoft 365: OAuth and refresh, Graph delta sync and recovery, subscriptions/lifecycle notifications and renewal, client-state checks, durable sync jobs, Cloud Tasks dispatch, authenticated workers and retry/reconciliation controls.
- WhatsApp: Meta Embedded Signup/manual connection, token/WABA/phone ownership checks, encrypted credentials, raw-body signature validation, batch ingestion, delivery receipts, templates/buttons, duplicate handling, uncertain sends, and Business App coexistence/history/echo handling.
- Shared mailbox leases, durable message/automation checkpoints, manager connection/status/disconnect controls and delivery review endpoints.

The messaging modules keep their original structure. Hotel context is renamed to dealer context. Hotel AI/PMS, reservation capture and housekeeping/maintenance actions are replaced or excluded at the domain boundary. Internal `Guest`/`guest` names remain as compatibility names for customer/contact records, not hotel guests or PMS records. The unauthenticated legacy generic inbound endpoint is not exposed; ingestion uses the provider-verified pipelines. Source test-only authentication bypasses are removed.

## Local setup

1. Create a dedicated Autologx PostgreSQL database. Copy `.env.example` to `.env`, set `AUTOLOGX_DATABASE_URL`, and generate independent `JWT_SECRET` and `DB_ENCRYPTION_KEY` values. No Hotelogx credentials or environment files were copied.
2. Run `npm ci` and `npm run db:generate` in this directory.
3. Review the initial Prisma migration and run `npm run db:migrate` against the new database. This replaces the earlier, unapplied draft SQL schema; it is not an upgrade path for anyone who independently applied that draft.
4. Configure invited login and approve the manager using [Invited onboarding](INVITED_ONBOARDING.md). Use its existing-dealer migration option for an existing workspace. The older `dealer:create` command remains a legacy administrative provisioning tool; it does not create an Identity invitation.
5. Run `npm start`. The invited-login frontend obtains the application bearer session for dealer APIs. All dealer context is derived from the authenticated user; no opt-in dealer list or default Hotelogx tenant exists.
6. Connect the required provider accounts using the endpoints below. Configure each provider's Autologx callback URLs and separate cloud resource settings. For containers: `docker build -t autologx auto-backend` from the repository root.

The schema/client contain only messaging, contact, user and sales models. No live migration, account authorization, provider message or deployment was performed during implementation.

## Connections and workers

Paths below use the Autologx base URL. Manager endpoints require a dealer manager token. Worker endpoints require the configured Google OIDC identity, not a manager token.

| Capability | Endpoint |
| --- | --- |
| Start Google OAuth | `GET /api/email/oauth/google` |
| Google callback | `GET /api/email-integrations/google/callback` |
| Start Microsoft OAuth | `GET /api/email/oauth/microsoft` |
| Microsoft callback | `GET /api/email-integrations/microsoft/callback` |
| Verify and save IMAP/SMTP | `POST /api/email/test-connection` |
| Email connection state / disconnect | `GET /api/email/status`, `POST /api/email/disconnect` |
| Manual mailbox sync | `POST /api/email/sync` |
| Gmail watch registration / stop | `POST /api/email/gmail/watch`, `POST /api/email/gmail/watch/stop` |
| Gmail Pub/Sub push | `POST /api/webhooks/email/google/pubsub` |
| Gmail polling / renewal workers | `POST /api/workers/email/gmail-poll`, `POST /api/workers/email/gmail-watch/renew` |
| Microsoft Graph notifications and validation | `POST /api/webhooks/email/microsoft/notifications` |
| Microsoft subscription registration | `POST /api/email/microsoft/subscription` |
| Microsoft processing / polling / renewal | `POST /api/workers/email/microsoft-process`, `.../microsoft-poll`, `.../microsoft-subscriptions/renew` |
| IMAP polling worker | `POST /api/workers/email/imap-poll` |
| Provider pending deliveries | `GET /api/email/{gmail,microsoft,imap}/deliveries` |
| WhatsApp callback | `GET/POST /api/whatsapp/webhook` |
| WhatsApp connection | `POST /api/whatsapp/embedded-signup` or `/api/whatsapp/connect-manual` |
| WhatsApp state / disconnect | `GET /api/whatsapp/status`, `POST /api/whatsapp/disconnect` |

IMAP connection request uses `email`, `imapHost`, `imapPort`, `imapSecurity`, `imapUser`, `imapPassword`, `smtpHost`, `smtpPort`, `smtpSecurity`, `smtpUser`, `smtpPassword`; use the source adapter's supported TLS settings. Provider credentials are encrypted before saving. One email integration is configured per dealer, matching the source architecture.

Pub/Sub requires the exact topic, subscription, push audience and service-account email in `.env.example`. Configure scheduled Gmail watch renewal and fallback polling. Microsoft push persists a job and dispatches Cloud Tasks using the deployment's runtime identity, `MICROSOFT_TASK_QUEUE` and worker audience/account; queue dispatch is not available from an ordinary local machine without that runtime identity. Configure Microsoft renewal and IMAP polling schedules. No worker scheduler or cloud resources are provisioned automatically.

## Sales integration

`src/modules/conversations/aiService.js` is the Autologx automation hook injected into every provider's existing durable processing pipeline. It updates the dealer's `SalesLead`, computes an explainable score and returns a draft; the messaging pipeline owns actual delivery and recovery. It never invokes hotel automation.

The initial agent is deterministic and English-only: `vehicle: REF`, `budget: 20000`, `purchase within: 30 days`, `book a visit`, `book a test drive`. General free-form sales reasoning remains future work. The versioned score uses vehicle selection (20), budget (15), buying within 30 days (20), test drive (25) or visit (20), reply-capable contact (10) and confirmed inventory match (10). Qualification requires at least 60, contact and no opt-out. Exact STOP/unsubscribe/opt out suppress replies. Scores do not accumulate from repeated messages.

`GET /api/leads` lists the authenticated dealer's leads. Qualified leads and appointment requests enter a pending handoff with advisor suggestions. `POST /api/leads/:id/claim` switches that conversation to human handling. This is an advisor queue/API, not a delivered advisor notification or completed frontend. Appointment requests are pending confirmation, not booked calendar slots; offers are review suggestions, not authorized discounts or financing terms.

Inventory remains a provider interface in `src/inventory.js`. Inject a provider into `createSalesAutomation` once the API is known. Without it, the agent explicitly reports that live stock/pricing is unavailable. Calendar booking and inventory access are not simulated.

## Verification and operations

Run `npm test`. This runs the ported provider regression suites plus Autologx domain, tenant-ownership and HTTP wiring tests with dummy test configuration. Prisma schema validation and client generation are also supported. These checks do not prove live OAuth, provider delivery, cloud resource setup or database migrations; validate those in staging before enabling real enquiries.

The source delivery state machines preserve failed/uncertain outcomes and stop blind resends. Use provider delivery-review endpoints only after reconciling Sent Mail/Sent Items/provider records. Realtime events are process-local SSE, so multi-instance deployments need a shared event bus for cross-instance live UI updates. Durable database state remains authoritative. Set retention and deletion policies for stored contacts, messages and tokens.

## Dealer onboarding and DMS identification

Manager-authenticated onboarding endpoints:

- `GET /api/onboarding/status`: DMS choice, verified sales email, and customer WhatsApp connection progress.
- `GET /api/onboarding/dms-options`: initial provider catalogue plus Other DMS, Our own software, No DMS and Not sure.
- `GET /api/onboarding/dms`: current dealer selection.
- `PUT /api/onboarding/dms`: `{ "providerKey": "autoflex" }` or `{ "providerKey": "other", "otherName": "System name" }`.
- `POST /api/onboarding/complete`: requires a recorded DMS answer and connected email and customer WhatsApp accounts. Returns 409 with missing steps otherwise.

Apply migration `202611100002_dealer_dms_onboarding` using the normal migration command. The answer is stored separately from inventory connectivity. No DMS API is implemented or marked connected by selecting a provider. Not sure and No DMS are valid recorded answers. Only authenticated managers can change onboarding; client-supplied dealer IDs and connection flags are rejected. Existing provider connection flows remain authoritative. Disconnections and expired WhatsApp credentials are reflected when status is read, even after onboarding was previously completed. The invited-login frontend provides a saved setup checklist; see INVITED_ONBOARDING.md.

Initial catalogue names are based on vendor information: [Autoflex](https://www.autoflex.nl/), [Keyloop](https://keyloop.com/sg/products/keyloop-autoline-dms), [Pinewood.AI](https://pinewood.ai/na/automotive-intelligence-platform/), [incadea](https://www.incadea.com/media/32qg523w/incadeacommercialvehiclestrucks_web.pdf). Inclusion identifies a dealer's system and does not imply partnership or integration support.

## Sharing cloud infrastructure with Hotelogx

The cloud project, billing account and database hosting instance can be shared. Use a separate Autologx service/deployment, database and credentials, Pub/Sub topic/subscription, Cloud Tasks queue, worker identities, and callback routes. A shared domain with separate routed paths is also possible. Never point Autologx at Hotelogx's live database or simply copy its live callback configuration.

A deliberately shared messaging gateway could use one endpoint, verify provider notifications, resolve product/account ownership, and forward them to the appropriate service. That gateway has not been implemented here. The current backend resolves dealer ownership only from the Autologx database.

Multiple consumers of one Pub/Sub subscription divide the messages; they do not each receive a copy. Separate subscriptions on one topic each receive notifications, so shared topics require explicit filtering/routing and mailbox ownership controls. Separate topics and subscriptions are the simplest initial deployment. See [Pub/Sub overview](https://docs.cloud.google.com/pubsub/docs/pubsub-basics) and [Microsoft webhook delivery](https://learn.microsoft.com/en-us/graph/change-notifications-delivery-webhooks).


## Browser WhatsApp inbox

The Netlify Conversations screen uses `GET /api/whatsapp/inbox` and `GET /api/whatsapp/inbox/:id` with the existing dealer JWT. These routes expose customer conversations (not the separate internal staff threads), redact provider credentials, and limit reads to the authenticated dealer. They return the latest 100 conversations and 200 messages per selected conversation. The UI polls durable state every five seconds.

`FRONTEND_BASE_URL` is a comma-separated allowlist of exact browser origins, e.g. `https://app.autologx.com,https://autologx-app.netlify.app`. Authenticated preflight requests are supported; provider webhooks without Origin continue to work.

An operator can create/reuse a test manager and save a token without printing it:

```text
node scripts/prepare-test-workspace.js info@autologx.com "AutoLogX Test" ../.local-private/autologx-manager-token.txt
```

Run only with the intended database and signing key in the environment. The script refuses to elevate an existing non-manager account. The output file is private credential material and must stay out of source control, uploads and recordings. Default tokens expire after seven days.


## Connected workspace API

`GET /api/workspace` returns dealer-scoped profile, aggregated counts, recent leads and appointment requests, WhatsApp/email conversations, redacted integration state, and a manager-only team directory. `GET /api/workspace/conversations/:id` enforces dealer ownership and returns up to 200 recent messages. Lists are limited to 100 records; counts use separate aggregate queries covering the whole workspace.

Managers may update workspace name/email with `PUT /api/workspace/settings` and the reply gates with `PUT /api/workspace/automation` (`{"autoReply":false}`). Tenant IDs are never accepted as editable settings. Responses are not cacheable. Existing frontend CORS uses the exact comma-separated `FRONTEND_BASE_URL` allowlist.

The UI displays real records only. Unimplemented inventory/calendar/offer capabilities are explicitly unavailable, and historical test conversations are not deleted. Workspace tests cover authenticated access, dealer scoping, credential redaction, aggregate counts, and role restrictions.
