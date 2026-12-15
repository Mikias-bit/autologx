# AutoLogX connected workspace

React + Vite frontend for the AutoLogX Cloud Run API. All visible business records come from the authenticated dealer workspace. There are no seeded frontend contacts, vehicles, metrics, offers, appointments, or demo sign-in credentials.

## Run and deploy

Set `VITE_API_BASE_URL` using `.env.example`, then run `npm ci` and `npm run dev` (or `npm run build` for deployment). Netlify uses base directory `autologx-frontend`, build command `npm run build`, and publish directory `dist`.

Sign in with your invited email and password. Identity is verified against an operator-approved dealership before an application session is issued. See [Invited onboarding](../auto-backend/INVITED_ONBOARDING.md) for migration, Netlify Identity and Meta configuration. Never put credentials in Vite environment variables or source control.

The login page offers Existing users and Invited users. People without an account or invitation can request access with their full name, organization and email. Requests are saved for operator review; they grant no access automatically. Backend SMTP settings enable review notifications, and an approved applicant receives an invitation through Netlify Identity.

## Connected features

- Overview and Analytics: server-calculated, all-time counts of conversations, incoming messages, leads, qualification, and appointment requests.
- Conversations: WhatsApp and email records with customer identity, message history, and delivery status. Detail refreshes every five seconds; workspace data every fifteen seconds. Managers and advisors can take over WhatsApp conversations, send manual replies within the customer service window, and resume automatic handling.
- Leads: real qualification details and a persisted human-takeover action for managers/advisors.
- Appointments: recorded requests awaiting confirmation, not calendar bookings.
- Integrations: saved WhatsApp/email status, Meta Embedded Signup v4, Google/Microsoft OAuth when configured, and persisted DMS preferences.
- AI Agent: real automatic-reply state, with a manager-only persisted enable/pause control. The current reply engine uses predefined rules.
- Team: real manager-visible account records.
- Settings: actual workspace/account details; managers can update workspace name and email.

Inventory sync, calendar booking, offers, manual email composition, team invitations, and general AI answers are not implemented. The UI displays their availability explicitly. Choosing a DMS does not connect its inventory.

## API and scope

`GET /api/workspace` provides authenticated workspace data. `GET /api/workspace/conversations/:id` provides recent conversation history. Settings and automation use manager-only PUT routes under `/api/workspace`. Existing lead, onboarding and provider routes handle their corresponding actions.

List views show up to 100 recent records and 200 messages per conversation. Dashboard aggregates cover the entire workspace and are independent of list limits. Stored conversation history, including previous test messages, is retained; no database records are deleted by this frontend change.

Cloud Run `FRONTEND_BASE_URL` must allow the exact frontend origin. The Netlify production origin is `https://autologx-app.netlify.app`.

Open `/login` to sign in or accept an invitation. Managers with incomplete setup enter the saved onboarding checklist. `/onboarding` or the Setup wizard navigation item reopens setup. The checklist supports profile, DMS, email OAuth/IMAP, Meta signup, team review and AI reply settings.

Manual WhatsApp replies use authenticated POST `/api/whatsapp/conversations/:id/reply` with `message` and a UUID `requestId`. Handling uses POST `/api/whatsapp/conversations/:id/handling` with mode `human` or `automatic`. The backend selects the contact, checks tenant and role, validates the connection and 24-hour window, and serializes with inbound automation. Uncertain sends require operator inspection; retries with the same request ID do not resend.
