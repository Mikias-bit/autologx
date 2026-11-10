# Autologx — AI Sales Command Center (frontend prototype)

A responsive React + Vite frontend for a dealership AI sales assistant. Includes demo login, guided onboarding, dashboard, conversations, lead qualification, appointments, inventory, draft offers, AI controls, analytics, integrations, team and settings.

## Run locally

```bash
npm install
npm run dev
```

Open the local URL shown by Vite. Any email/password signs in (demo only).

## Deploy to Netlify

1. Upload this project to GitHub (or import the folder through your preferred deployment workflow).
2. Create a Netlify site from the repository.
3. Build command: `npm run build`; publish directory: `dist`.
4. `netlify.toml` includes the single-page-app redirect.

## Important: demo-only

- **No authentication, email, WhatsApp, calendar, inventory, CRM, or payments backend is implemented.**
- Data is fictional. Buttons simulate actions in React state; some navigation state is kept in localStorage.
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
