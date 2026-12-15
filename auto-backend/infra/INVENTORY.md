# Autologx infrastructure inventory

Project: `autologx` (`640189662814`). Region: `europe-west4` (Netherlands); Cloud Tasks uses `europe-west1` (Belgium) because it is unavailable in `europe-west4`.
Database: **Neon PostgreSQL**, connected on 2026-11-16. Prisma migrations completed successfully (`autologx-migrate-4tf4n`). No Google Cloud SQL database is required.

| Service/API | Resource | Purpose |
| --- | --- | --- |
| Cloud Run (`run.googleapis.com`) | `autologx-backend` | HTTPS API, provider webhooks, authenticated workers |
| Cloud Run Job | `autologx-migrate` | Apply Prisma migrations to the dedicated Neon database |
| Artifact Registry (`artifactregistry.googleapis.com`) | `autologx-images` | Private backend container images |
| Cloud Build (`cloudbuild.googleapis.com`) | Builds with `autologx-build` identity | Build the checked local source |
| Cloud Storage (`storage.googleapis.com`) | `autologx-build-source-640189662814` | Build source staging; not customer file storage |
| Secret Manager (`secretmanager.googleapis.com`) | `autologx-*` secrets | Neon URL, JWT/encryption secrets and provider credentials |
| Gmail API (`gmail.googleapis.com`) | OAuth consent/client registration pending | Gmail OAuth, sending, history sync and watches |
| Pub/Sub (`pubsub.googleapis.com`) | `autologx-gmail-events`, `autologx-gmail-push` | Gmail events to the Autologx backend only |
| Cloud Tasks (`cloudtasks.googleapis.com`) | `autologx-microsoft-sync` | Durable Microsoft notification processing |
| Cloud Scheduler (`cloudscheduler.googleapis.com`) | 5 polling/renewal jobs | Gmail poll/watch renewal, Microsoft poll/subscription renewal, IMAP poll |
| IAM / IAM Credentials | Dedicated runtime/build/push/worker accounts | Separate identities and OIDC verification |
| Cloud Logging / Monitoring | Service logs and health monitoring | Operational visibility |

External provider setup:

- Neon: configured through `autologx-database-url:1`; credentials remain in Secret Manager. The backend and migration job use this secret.
- Google Auth Platform: configure consent branding, audience/scopes and a web OAuth client in `autologx`. Gmail restricted scopes may require verification before public onboarding.
- Microsoft Entra: register an application and configure Graph permissions/callback/secret.
- Meta: register/configure the Autologx app, WhatsApp product, callback and Embedded Signup. Dealer WABA/phone connections are established through onboarding.
- DMS/inventory and calendar provider APIs: deferred until providers and contracts are chosen.
- Frontend public URL: `https://app.autologx.com`, with marketing at `https://autologx.com`. Current frontend is a prototype and is not automatically deployed by this backend setup.

No Hotelogx resource IDs, mailbox tokens, database URLs or application secrets are reused.
Cloud Run must accept public provider callbacks, while application middleware verifies JWT/OIDC/Meta signatures on protected routes.
Cloud resources incur charges; the unused Cloud SQL instance started before the Neon clarification has been deleted.

References: [Gmail push setup](https://developers.google.com/workspace/gmail/api/guides/push), [Cloud Tasks with Cloud Run](https://docs.cloud.google.com/run/docs/triggering/using-tasks).

