# Invited login and dealership onboarding

Implemented locally on 15 December 2026. Deploy the backend, migration and frontend together. No live migration, invitation or Meta authorization was performed by this change.

Automatic email-verified trials are also available. See [AUTOMATIC_TRIALS.md](AUTOMATIC_TRIALS.md) for the new flow, migration and deployment settings. The manual request/approval instructions below apply when `AUTOLOGX_AUTO_TRIAL_ENABLED` is disabled. Existing-user migration still requires the explicit operator workflow.

## Login and approval

The login flow follows HotelogX One's Netlify Identity pattern. An operator approves an email for a specific dealership in PostgreSQL, then sends a Netlify invitation. The recipient sets a password; subsequent sign-ins use email and password. Identity alone never grants dealership access. The backend verifies the session against its configured Identity service and atomically binds the verified identity to the approved dealership and manager role. Browser roles, email claims and dealer IDs are not trusted.

The application session lasts 30 minutes and is held in React memory. While signed in, the browser renews it every 20 minutes by revalidating Identity. Reload restores through the Identity SDK. Deleting the application user blocks subsequent API calls; revoking Identity can leave an already-issued application session valid until expiry. Once an existing manager is linked to Identity, old operator-issued JWTs for that manager are rejected. Unmigrated accounts retain their existing API access during transition; the browser no longer provides pasted-token login.

## Deploy and configure

1. Apply `npm run db:migrate` to the intended AutoLogX database, then `npm run db:generate`. Migration `202612150001_invited_login` is additive.
2. Set backend `NETLIFY_IDENTITY_SITE_URL` to the canonical AutoLogX HTTPS frontend origin, without a path. Missing or invalid configuration denies Identity login. Keep `FRONTEND_BASE_URL` aligned with that origin for CORS.
3. In the AutoLogX Netlify project, enable Identity, set registration to **Invite only**, set the canonical site URL, and use `/login` for invitation and password recovery links. Root links also work: the app handles Identity callbacks on every SPA entry path. Use this same Identity site for backend verification; do not reuse HotelogX's site or credentials.
4. Deploy the frontend with its existing `VITE_API_BASE_URL`. There are no browser-side secrets. Identity flows require the deployed Netlify Identity endpoint; ordinary Vite localhost does not supply it.
5. Approve an invitation using the trusted operator command below, then invite that exact email under **Netlify Identity > Users**. The command records approval but does not send the invitation email. Public access requests are supported; operator review uses the command-line workflow below rather than an in-app approval screen.

## Login choices and access requests

### Invitation sender

The requested invitation sender is **info@autologx.com**. Configure this address as the custom sender in the AutoLogX site's Netlify Identity email settings, using that mailbox's SMTP provider and credentials. Netlify sends the invitation and recovery emails; changing backend `ACCESS_SMTP_FROM` does not change their sender. This preference is recorded locally but has not been applied to the live Netlify settings. See [Netlify custom sender configuration](https://docs.netlify.com/manage/security/secure-access-to-sites/identity/identity-generated-emails/).

The confirmed mailbox receiving access requests for review is also **info@autologx.com**. Set backend `ACCESS_REQUEST_NOTIFY_TO=info@autologx.com`; this is recorded in `.env.example` but has not been applied to the live Cloud Run configuration.

The login page offers **Existing users** (email/password sign-in) and **Invited users** (open the invitation email link to activate an account). Invitation callbacks open the password-acceptance form directly. Someone without an account or invitation can choose **Request access**, enter their full name, organization and email, and submit for review. Accepted users use Existing users on later visits. Older operator-token-only managers must first be explicitly migrated through the existing-dealer approval workflow; the choice does not create a password for those accounts automatically.

Apply migration `202612150002_access_requests` before deploying this version. `POST /api/auth/request-access` saves a pending `DealerAccessRequest`; it never creates a user, dealership, invitation or session. Repeated submissions do not overwrite the original details or status. Public responses do not disclose whether the email already has an account. The endpoint has a bounded per-instance rate limit; configure shared platform limits if deploying multiple instances. A successfully saved request remains available even if notification delivery fails.

To receive the requests by email, configure these **backend** settings using the confirmed review mailbox below.

| Setting | Value |
| --- | --- |
| `ACCESS_REQUEST_NOTIFY_TO` | `info@autologx.com` — receives requests for review |
| `ACCESS_SMTP_HOST` | SMTP server for the sending mailbox |
| `ACCESS_SMTP_PORT` | `465` for implicit TLS, or `587` for required STARTTLS |
| `ACCESS_SMTP_USER` | Sending mailbox username |
| `ACCESS_SMTP_PASSWORD` | Mailbox/app password; store in Secret Manager |
| `ACCESS_SMTP_FROM` | Authorized sender address; defaults to `ACCESS_SMTP_USER` |

Notifications contain the submitted name, organization, email and request ID. The applicant sees an on-screen acknowledgement; their actual invitation is sent only after approval. No real notification or invitation is sent by local tests. Do not copy HotelogX mailbox credentials into AutoLogX or expose these settings through `VITE_` variables.

From a trusted operator environment configured for AutoLogX:

```powershell
node scripts/manage-dealer-access.js list
node scripts/manage-dealer-access.js notify REQUEST_ID
node scripts/manage-dealer-access.js decline REQUEST_ID
```

`list` shows the oldest 100 pending requests. `notify` sends a pending notification after SMTP is configured. Approval through the command below marks a matching pending request as approved in the same transaction. Notifications are claimed before sending, so repeated submissions and concurrent workers cannot send duplicate emails. `sent` means SMTP acceptance, not guaranteed inbox delivery. `sending`, `failed` and `uncertain` records require operator inspection before reissuing; they are not retried automatically. Missing SMTP settings leave the notification pending without losing the request.

Example operator approval file:

```json
{
  "email": "manager@example.com",
  "name": "Dealer Manager",
  "dealerName": "Example Automotive",
  "approvedBy": "operator@example.com"
}
```

```powershell
node scripts/manage-dealer-access.js approve approval.json
```

To migrate an existing dealership manager, use their exact `dealerId` instead of `dealerName` and include `"linkExistingUser": true`. This preserves existing customer data and IDs. Never create a second dealership merely to change its login. Invitations expire after 14 days unless a future `expiresAt` is supplied. Prior approvals are never overwritten; review expired or revoked records before reissuing. To revoke an unaccepted approval:

```powershell
node scripts/manage-dealer-access.js revoke manager@example.com
```

This does not disable accepted users. Offboarding accepted users requires disabling their Identity account and removing application access. The approval command is an administrative database tool, not a public endpoint. `/api/auth/register` always rejects public signup.

## Meta Embedded Signup

AutoLogX already had code exchange, token/WABA/number verification, encrypted credential storage and subscription handling. The new browser flow loads Meta's SDK and uses Embedded Signup v4; it waits for both the authorization code and the selected business assets. Cancellation, timeout and malformed/untrusted message origins cannot complete setup. The backend remains the authority for number ownership and connection status.

Configure these backend variables:

| Variable | Purpose |
| --- | --- |
| `META_APP_ID` | AutoLogX's Meta application ID |
| `META_APP_SECRET` | Server-only app secret |
| `META_EMBEDDED_SIGNUP_CONFIG_ID` | Facebook Login for Business configuration for WhatsApp Embedded Signup v4 |
| `META_GRAPH_VERSION` | Supported Graph version; defaults to the existing backend's v25.0 |
| `META_WEBHOOK_VERIFY_TOKEN` | Server-side callback verification value |

Configure allowed HTTPS domains and OAuth redirect URIs, JavaScript SDK login, the required WhatsApp permissions, app access level and webhook subscriptions in Meta. The existing webhook endpoint is `/api/webhooks/whatsapp`. Follow Meta's current prerequisites, including `account_update`; Business App coexistence also requires the echo/history/state subscriptions checked by the existing backend. Developer registration alone does not establish that Tech Provider eligibility, app review, permissions or production access are complete.

The authenticated `/api/whatsapp/signup-config` returns only public IDs/version and a configuration availability flag, never secrets. Availability means the required server settings exist, not that Meta has approved them. Managers click **Connect WhatsApp Business** in the WhatsApp setup step or Integrations card and click **Finish** in Meta. New Cloud API numbers may require their six-digit registration PIN. Existing backend verification decides whether registration or coexistence is appropriate. WABA-only completion without a usable phone cannot finish customer WhatsApp setup.

### Browser initialization, launch and session capture

- **C — Initialize:** `src/metaSignup.js` loads `https://connect.facebook.net/en_US/sdk.js` once and calls `FB.init` using the public app ID and Graph version supplied by the backend. Loading errors expose a retry action. The SDK is loaded when the connection controls are displayed.
- **D — Launch:** The button calls `FB.login` directly within the click handler, using the configured `config_id`, `response_type: 'code'`, `override_default_response_type: true`, and v4 `extras: { setup: {} }`. The default **Keep using my WhatsApp Business phone app** option adds `featureType: 'whatsapp_business_app_onboarding'` and `sessionInfoVersion: '3'` as required by Meta's coexistence guide. The Cloud API option uses the standard flow. The Embedded Signup version is separate from the Graph API version.
- **E — Capture:** A temporary message listener accepts HTTPS Facebook origins only and handles `WA_EMBEDDED_SIGNUP`. Completion captures `waba_id` and `phone_number_id` and waits for the separate code callback, regardless of arrival order. Only then does the frontend POST to `/api/whatsapp/embedded-signup`. Cancellation retains the last step; error events retain bounded support references in component memory. No codes or credentials are logged or stored in browser storage. Listeners are removed on completion, failure, cancellation, timeout or component cleanup.

Before a live test, enable **Client OAuth login**, **Web OAuth login**, **Enforce HTTPS**, **Embedded Browser OAuth Login**, **Use Strict Mode for redirect URIs**, and **Login with the JavaScript SDK** under Facebook Login for Business. Add the deployed HTTPS origin to allowed domains/SDK domains and the actual onboarding and integration page URLs to valid OAuth redirect URIs. Use a WhatsApp Embedded Signup configuration ID, not the Meta app ID, for `META_EMBEDDED_SIGNUP_CONFIG_ID`.

Test from the deployed origin with a manager account: open the card, complete Meta signup, click Finish, and wait for backend verification. Reload both Integrations and the onboarding checklist to confirm the saved number. Also check cancellation and popup blocking. The card does not enable AI replies; those remain controlled by the dealership's automation settings. Appointment requests still require follow-up.

### Coexistence sync, identities and recovery (17 December 2026)

Apply migration `202612170001_whatsapp_coexistence` and generate the Prisma client before deploying this backend. The migration adds sync request references, progress/timestamps, lifecycle state, customer BSUID fields and a scoped identity-alias table. It does not change existing messages, credentials or dealership assignments. The local validation and generation commands do not migrate production.

The connection card in onboarding and Integrations displays contact/history sync status, history progress, support references and account access errors. It refreshes pending sync every ten seconds while mounted and also offers manual refresh. Meta's `history.metadata.progress` is treated as overall progress; 100 marks history complete, and late chunks cannot reduce it. Contacts are labelled **Data received**, because a contact event alone is not proof that all contacts have arrived. Customers should keep the Business app open during initial sync.

Both sync requests are claimed atomically before sending; their `request_id` values are saved even when webhooks arrive before the HTTP response. Managers can use **Resume pending sync** only for work never requested or explicitly rejected, within the original 24-hour window. Accepted requests, interrupted claims and ambiguous timeouts are not repeated. The manager-only GET/POST `/api/whatsapp/connections/:id/sync` endpoints always constrain the connection to the authenticated dealership. Changing numbers prevents late responses from updating the replacement connection.

For `needs-review`, preserve the references shown in the card and reconcile with Meta support. If the sync window is expired or unknown, review offboarding/re-onboarding with the customer; merely reconnecting does not reset a one-time sync. A fresh code exchange following a recorded offboarding/removal event can start a new window. Existing connections without a recorded start time remain review-only. No background job or automatic destructive offboarding is introduced.

Signed `account_update` events record offboarding, deletion, partner removal, access restrictions and reconnection. Events are matched to the specific WABA (and number when provided); unrelated app uninstall events are ignored. Older events cannot override a newer verified connection or lifecycle event. Reconnection notifications require explicit verification through signup before sending resumes.

Incoming messages, phone-app echoes, history threads and contact sync accept opaque business-scoped user IDs when a phone number is omitted. Aliases are isolated by dealership and WABA, preserve ID case and join phone/BSUID observations from authenticated Meta payloads. They never grant staff permissions. Manual and automatic replies use Meta's `recipient` field when addressing a BSUID and verify its WABA scope. Username labels can appear in the inbox without inventing phone numbers. If two existing aliases conflict, ingestion stops for operator review rather than merging customer records or lead ownership automatically.

Before release, run the backend/frontend suites and frontend build, then apply the additive migration and deploy both components. The remaining live acceptance test must use an eligible Business app number: complete coexistence signup, inspect sync references/progress, import a phone-less contact, send/receive from the Business app and AutoLogX, check human takeover and confirm that offboarding removes access. Unit tests use simulated Meta responses; they do not prove the configured Meta app or real webhook delivery.

References: [Coexistence setup and synchronization](https://developers.facebook.com/documentation/business-messaging/whatsapp/embedded-signup/onboarding-business-app-users), [BSUID payloads and recipients](https://developers.facebook.com/documentation/business-messaging/whatsapp/business-scoped-user-ids), [Account lifecycle events](https://developers.facebook.com/documentation/business-messaging/whatsapp/webhooks/reference/account_update).

Reference: [Meta Embedded Signup implementation](https://developers.facebook.com/documentation/business-messaging/whatsapp/embedded-signup/implementation), [Netlify invitations](https://docs.netlify.com/manage/security/secure-access-to-sites/identity/registration-login/).

## Setup wizard

The HotelogX-style welcome/checklist/detail flow loads the approved dealership, saves profile and DMS choices, connects Google/Microsoft or verified IMAP/SMTP email, connects WhatsApp through Meta, reviews the team and saves automatic-reply settings. New dealerships start in manual mode. Required DMS/email/WhatsApp readiness comes from persisted backend records; a browser checkbox cannot complete a connection. Email OAuth returns to `/onboarding`, and the Identity session restores access. Completion is checked again by the server.

DMS identification does not implement inventory synchronization. Calendar booking and hotel-specific PMS/knowledge steps are not implemented. The team step reviews current members; additional invitations are arranged by the operator. The merged workspace uses live backend records for its dashboard, conversations and other supported features. Manual WhatsApp replies and human takeover are retained. The workspace overview opens after completed setup.

## Verification

```powershell
# auto-backend
npm test
npm run db:validate
# autologx-frontend
node --test test/*.test.js
npm run build
```

Before production release, test a controlled invitation, password acceptance/recovery, repeat sign-in, session renewal, sign-out, migration of an existing manager, an unapproved identity, revoked/expired invitations, and Meta signup on the canonical HTTPS origin. Confirm that email OAuth returns to the same dealership and completion survives reload. Local tests mock external providers and the approval database; they do not prove deployed email delivery, Meta permissions, database migration execution or real browser popup behavior.
