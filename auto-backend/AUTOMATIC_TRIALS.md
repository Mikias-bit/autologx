# Automatic email-verified trials

Implemented locally on 16 December 2026. This change does not deploy infrastructure, migrate the live database, change Netlify settings or send real mail.

## Applicant flow

1. Choose **Request access** and enter full name, company name and email. Company address is optional; its format is checked, but it is not represented as a verified business address.
2. The backend sends a verification email from `info@autologx.com`. No workspace or user is created yet.
3. Open the link, review/correct the profile and click **Verify email and start trial**. Opening the link alone does not approve access, protecting against email scanners. The confirmation fixes the email to the verified address; a company name never matches or joins an existing workspace.
4. The backend creates a separate trial workspace, with AI disabled, and records manager approval. A server-only Netlify function sends the Identity password-creation invitation.
5. Follow the invitation, create a password and complete the existing guided onboarding wizard. The 14-day trial starts on first successful AutoLogX sign-in. Future visits use **Existing users**.

Email verification proves mailbox ownership, not authority to represent a business. No postal-address lookup, business registry check, phone verification, CAPTCHA or disposable-email screening is implemented. An applicant with multiple emails can still request multiple trials. Use platform abuse controls if opening this broadly. Do not collect mandatory postal addresses just to imply verification.

## Configure and deploy

Keep `AUTOLOGX_AUTO_TRIAL_ENABLED=false` until every step is complete. Use the tracked `auto-backend` folder, not the separate untracked `backend` folder.

### Cloud Run backend

| Variable | Value |
| --- | --- |
| `NETLIFY_IDENTITY_SITE_URL` | `https://autologx-app.netlify.app` (origin only, not `/.netlify/identity`) |
| `ACCESS_SMTP_HOST` | Your mailbox provider's SMTP hostname |
| `ACCESS_SMTP_PORT` | `465` or `587` |
| `ACCESS_SMTP_USER` | Mailbox login for `info@autologx.com` |
| `ACCESS_SMTP_PASSWORD` | Existing mailbox password/app password, referenced from Secret Manager |
| `ACCESS_SMTP_FROM` | `info@autologx.com` |
| `AUTOLOGX_INVITE_BRIDGE_SECRET` | New random secret of at least 32 characters, referenced from Secret Manager |
| `AUTOLOGX_AUTO_TRIAL_ENABLED` | `true` only after deployment and configuration |

Keep the existing database, encryption key, JWT signing key, provider credentials and CORS settings. `ACCESS_REQUEST_NOTIFY_TO` remains for manual review mode; automatic mode sends verification to the applicant instead of asking the operator to approve every request.

### Netlify frontend and invitation function

In the **autologx-app** project:

- Keep Identity registration **Invite only**.
- Set `AUTOLOGX_INVITE_BRIDGE_SECRET` to the **same value** as Cloud Run, with the **Functions** scope. It must not be a `VITE_` variable or go into source control.
- Set `NETLIFY_IDENTITY_SITE_URL=https://autologx-app.netlify.app` with Functions scope. If omitted, the function uses Netlify's `URL` variable.
- Configure Identity's own email SMTP/sender as `info@autologx.com`. Backend SMTP sends verification; Netlify SMTP sends invitations and recovery links. Both must work.
- Keep the Netlify site URL on this same origin. Root or `/login` invitation/recovery callbacks are supported.
- Deploy the frontend from `autologx-frontend`; `netlify.toml` now includes the `netlify/functions` directory. A Vite build alone does not publish the function. Deploy through Netlify's Git integration or its normal full-site deployment.

The function receives the privileged Identity operator token from Netlify's runtime. Do not copy an Identity admin token into frontend configuration. The backend invokes the fixed same-site function URL with the bridge secret; browser requests cannot invite users directly. Reference: [Netlify Identity in Functions](https://docs.netlify.com/manage/security/secure-access-to-sites/identity/use-identity-in-functions/).

### Database and backend release

Apply migration `202612160001_automatic_trials` before deploying backend code that reads the new columns. Existing dealers default to `standard` and retain access. Existing approvals default to `manual-review` and are not automatically emailed.

From a trusted PowerShell session with the correct `AUTOLOGX_DATABASE_URL` already configured:

```powershell
Set-Location 'C:\Users\hp\Documents\Projects\autologx\auto-backend'
npm.cmd run db:migrate
if ($LASTEXITCODE -ne 0) { throw 'Database migration failed' }
npm.cmd run db:generate
if ($LASTEXITCODE -ne 0) { throw 'Prisma generation failed' }

$trialImage = 'europe-west4-docker.pkg.dev/autologx/autologx-images/backend:automatic-trials-' + (Get-Date -Format 'yyyyMMddHHmmss')
gcloud.cmd builds submit . --config=infra/cloudbuild.yaml --project=autologx "--substitutions=_IMAGE=$trialImage"
if ($LASTEXITCODE -ne 0) { throw 'Backend build failed' }
gcloud.cmd run deploy autologx-backend --image=$trialImage --region=europe-west4 --project=autologx
if ($LASTEXITCODE -ne 0) { throw 'Backend deployment failed' }
```

The Cloud Build file builds/pushes the image; the separate `run deploy` command publishes it. Deploy Netlify and configure both sets of variables, then enable `AUTOLOGX_AUTO_TRIAL_ENABLED=true` on Cloud Run. Changing only environment variables does not publish these code changes.

Perform a live acceptance check with an email you control: request → verification email → explicit confirmation → invitation email → password → onboarding. Check spam folders and sender authentication. Local tests mock mail/Identity and cannot certify live inbox delivery.

## Limits and failure handling

- Verification uses a random 256-bit token, stored only as SHA-256, with a one-hour expiry. The token is in the link fragment, removed from browser history and sent only in POST bodies. Do not log request bodies at the proxy.
- A request can send at most five verification emails per 24-hour window, with a five-minute cooldown persisted in PostgreSQL. A newer email replaces the previous link. There is also a bounded per-instance IP rate limit; it is not a distributed anti-abuse service.
- Email-scoped database locks and single-use tokens prevent concurrent duplicate workspace creation. Existing users/approvals are never reassigned to a new company or given a second trial; declined requests require review.
- Trials allow 200 outgoing message attempts across email and WhatsApp. Manual and background sends reserve the allowance atomically before provider delivery. Failed/uncertain attempts consume allowance to bound retries. After expiry the authenticated workspace is read-only and background sending stops. Incoming sync can still retain records.
- Disabling automatic signup does not remove existing trial limits. Repeated login does not restart the trial. A trusted operator can convert an approved dealer to `accessPlan=standard` in the database after agreeing continued access; there is no billing/upgrade UI in this change.
- If verification mail delivery fails, the request remains pending. Retry after the cooldown. The UI does not claim that a failed mail was delivered.
- Invitation delivery is claimed before the outbound request. `sent` means provider acceptance, not guaranteed inbox delivery. `failed`, `sending` or `uncertain` deliveries are not automatically resent. Approval survives a delivery failure, and the applicant sees explicit support/sign-in guidance.

Inspect operator-review items without dumping verification hashes:

```powershell
node scripts/manage-dealer-access.js list
node scripts/manage-dealer-access.js deliveries
```

For a delivery problem, check Netlify Identity **Users** for the exact email before resending. If the person already has an Identity password, they can sign in or use recovery; the existing database approval admits them to the new trial. If no Identity user exists, send the invitation from Netlify after checking that the approval is unexpired and not revoked. Do not create a second dealer or delete an existing user to retry. Expired/revoked approvals require deliberate operator review through the existing access workflow.

Invitation failures now log safe diagnostic codes in the backend and Netlify function logs. Deploy both components to enable these diagnostics. No recipient addresses, tokens, secrets or provider response bodies are logged.

| Code | Operator check |
| --- | --- |
| `bridge_not_configured` | Set a bridge secret of at least 32 characters in Netlify Functions scope and redeploy. |
| `bridge_unauthorized` | Ensure Cloud Run and Netlify use the same bridge secret. |
| `identity_not_configured` | Enable Identity and check that its runtime endpoint matches the configured site origin. |
| `identity_rejected` | Inspect the logged Identity HTTP status; check Identity Users, email configuration and provider logs. Backend SMTP success does not prove Identity SMTP works. |
| `bridge_invalid_response` | Check that the function is deployed; an HTML response can indicate a site fallback page. |
| `bridge_unreachable`, `bridge_unconfirmed`, `identity_invalid_response`, `identity_unconfirmed` | Check runtime logs and Identity Users before resending; delivery may have occurred. |

Requesting access again does not resend an invitation for an already-approved workspace. Recover the existing approval using the operator workflow above.

## Local checks

Backend: `npm.cmd test`, `npm.cmd run db:validate`, `npm.cmd run db:generate`. Frontend: `node --test test/*.test.js`, `npm.cmd run build`. Tests cover token expiry/replay, concurrent confirmations, resend bounds, existing-account protection, invitation failures, bridge authorization, trial time/quota boundaries, delivery guards and login forms. No live database migration or real mail is involved.
