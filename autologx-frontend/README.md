# Autologx — AI Sales Command Center (frontend prototype)

A responsive React + Vite frontend for a dealership AI sales assistant. Includes demo login, guided onboarding, dashboard, conversations, lead qualification, appointments, inventory, draft offers, AI controls, analytics, integrations, team and settings.

## Run locally

```bash
npm install
npm run dev
```

Set VITE_API_BASE_URL using .env.example. Open the local URL shown by Vite. Choose **Open live WhatsApp inbox** and enter an AutoLogX manager access token. Other screens retain demo login and sample data.

## Deploy to Netlify

1. Upload this project to GitHub (or import the folder through your preferred deployment workflow).
2. Create a Netlify site from the repository.
3. Build command: `npm run build`; publish directory: `dist`.
4. `netlify.toml` includes the single-page-app redirect.

## Live WhatsApp workspace

- Conversations reads the authenticated dealer's customer WhatsApp conversations from Cloud Run, including phone numbers, incoming messages, automatic replies, and delivery status. It refreshes every five seconds; this works across Cloud Run instances.
- Access uses the existing operator-issued manager JWT, held only in React memory. Reload, Lock inbox, or Sign out clears it. Never put manager tokens or Meta credentials in VITE variables or the deployment bundle.
- The connection form calls the existing manager-only Meta verification endpoint. Enter the test Phone Number ID, WABA ID, and Meta access token there. The token is cleared after successful connection and saved encrypted by the backend.
- Cloud Run FRONTEND_BASE_URL must contain the exact frontend origin. Multiple allowed origins are comma-separated. The backend now handles authenticated browser preflight requests.
- Backend routes: GET /api/whatsapp/inbox and GET /api/whatsapp/inbox/:id. Latest 100 conversations and latest 200 messages per conversation are shown; only customer WhatsApp conversations are included.
- This is a read-only inbox for recording the receive/automatic-reply flow. Manual reply composition and Embedded Signup are not included.
- A verified callback alone does not link the number to a dealer. Complete **Connect test number** before sending your test inquiry.
- Historical messages sent before the connection was saved are not imported. Send a fresh message afterward.

## Remaining demo screens

- Email UI, calendar, inventory, dashboard metrics, offers and settings remain demonstrations.
- Demo buttons simulate actions in React state; some navigation state is kept in localStorage.
- Vehicle photography uses remote Unsplash images; replace with licensed/dealer-supplied assets for production.
- Charts, conversion numbers, and agent activity are illustrative.
- Offer drafts require human review before any future sending or pricing commitment.

## Suggested backend integration sequence

1. Replace demo login with real authentication, tenant isolation, role-based access, and audit logging.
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
