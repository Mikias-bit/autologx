# Autologx — AI Sales Command Center (frontend prototype)

A responsive React + Vite frontend for a dealership AI sales assistant. Includes invited login, saved guided onboarding, dashboard, conversations, lead qualification, appointments, inventory, draft offers, AI controls, analytics, integrations, team and settings.

## Run locally

```bash
npm install
npm run dev
```

Set VITE_API_BASE_URL using .env.example. Open the local URL shown by Vite. Sign in with your invited email and password. Configure Netlify Identity and backend approval as described in [Invited onboarding](../auto-backend/INVITED_ONBOARDING.md). Identity must be tested on its configured Netlify site. Other dashboard screens still contain sample data.

## Deploy to Netlify

1. Upload this project to GitHub (or import the folder through your preferred deployment workflow).
2. Create a Netlify site from the repository.
3. Build command: `npm run build`; publish directory: `dist`.
4. `netlify.toml` includes the single-page-app redirect.

## Live WhatsApp workspace

- Conversations reads the authenticated dealer's customer WhatsApp conversations from Cloud Run, including phone numbers, incoming messages, automatic replies, and delivery status. It refreshes every five seconds; this works across Cloud Run instances.
- Access uses an approved Netlify Identity account and a short-lived application session held in memory. Reload restores through Identity. Never put credentials in VITE variables or the deployment bundle.
- The setup wizard launches Meta Embedded Signup v4. The backend verifies the returned authorization and stores credentials encrypted.
- Cloud Run FRONTEND_BASE_URL must contain the exact frontend origin. Multiple allowed origins are comma-separated. The backend now handles authenticated browser preflight requests.
- Backend routes: GET /api/whatsapp/inbox and GET /api/whatsapp/inbox/:id. Latest 100 conversations and latest 200 messages per conversation are shown; only customer WhatsApp conversations are included.
- The inbox displays the receive/automatic-reply flow. Manual reply composition is not included in this screen; Embedded Signup is available through Connection setup.
- A verified callback alone does not link the number to a dealer. Complete **Connect with Meta** in the setup checklist before sending your test inquiry.
- Historical messages sent before the connection was saved are not imported. Send a fresh message afterward.

## Remaining demo screens

- Email UI, calendar, inventory, dashboard metrics, offers and settings remain demonstrations.
- Demo buttons simulate actions in React state; these sample actions do not change saved onboarding settings.
- Vehicle photography uses remote Unsplash images; replace with licensed/dealer-supplied assets for production.
- Charts, conversion numbers, and agent activity are illustrative.
- Offer drafts require human review before any future sending or pricing commitment.

## Suggested backend integration sequence

1. Deploy and verify invited authentication and onboarding using the linked deployment guide.
2. Connect the existing Autologx WhatsApp/email infrastructure to Conversations.
3. Implement authorized inventory adapters (VWE, Mobilox, Autotelex, XML/CSV) and synchronization checks.
4. Connect lead qualification and scoring to the AI engine with human escalation rules.
5. Add Google/Microsoft OAuth calendar availability and booking with conflict prevention.
6. Add approved offer templates, explicit human approval, and controlled outbound sending.
7. Add monitoring, GDPR retention/deletion workflows, consent/opt-out handling, and rate limits.

## Main files

- `src/main.jsx` — application screens, demo interactions, sample data.
- `src/style.css` — responsive visual design.
- `netlify.toml` — deployment settings.
