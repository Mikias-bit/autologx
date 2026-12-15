# Invited login and dealership onboarding

Implemented locally on 15 December 2026. Deploy the backend, migration and frontend together. No live migration, invitation or Meta authorization was performed by this change.

## Login and approval

The login flow follows HotelogX One's Netlify Identity pattern. An operator approves an email for a specific dealership in PostgreSQL, then sends a Netlify invitation. The recipient sets a password; subsequent sign-ins use email and password. Identity alone never grants dealership access. The backend verifies the session against its configured Identity service and atomically binds the verified identity to the approved dealership and manager role. Browser roles, email claims and dealer IDs are not trusted.

The application session lasts 30 minutes and is held in React memory. While signed in, the browser renews it every 20 minutes by revalidating Identity. Reload restores through the Identity SDK. Deleting the application user blocks subsequent API calls; revoking Identity can leave an already-issued application session valid until expiry. Once an existing manager is linked to Identity, old operator-issued JWTs for that manager are rejected. Unmigrated accounts retain their existing API access during transition; the browser no longer provides pasted-token login.

## Deploy and configure

1. Apply `npm run db:migrate` to the intended AutoLogX database, then `npm run db:generate`. Migration `202612150001_invited_login` is additive.
2. Set backend `NETLIFY_IDENTITY_SITE_URL` to the canonical AutoLogX HTTPS frontend origin, without a path. Missing or invalid configuration denies Identity login. Keep `FRONTEND_BASE_URL` aligned with that origin for CORS.
3. In the AutoLogX Netlify project, enable Identity, set registration to **Invite only**, set the canonical site URL, and use `/login` for invitation and password recovery links. Root links also work: the app handles Identity callbacks on every SPA entry path. Use this same Identity site for backend verification; do not reuse HotelogX's site or credentials.
4. Deploy the frontend with its existing `VITE_API_BASE_URL`. There are no browser-side secrets. Identity flows require the deployed Netlify Identity endpoint; ordinary Vite localhost does not supply it.
5. Approve an invitation using the trusted operator command below, then invite that exact email under **Netlify Identity > Users**. The command records approval but does not send mail. This implementation does not include HotelogX's operator approval UI or public access-request form.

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

The authenticated `/api/whatsapp/signup-config` returns only public IDs/version and a configuration availability flag, never secrets. Availability means the required server settings exist, not that Meta has approved them. Managers click **Connect with Meta** in the WhatsApp setup step and click **Finish** in Meta. New Cloud API numbers may require their six-digit registration PIN. Existing backend verification decides whether registration or coexistence is appropriate. WABA-only completion without a usable phone cannot finish customer WhatsApp setup.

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
