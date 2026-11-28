# AI Support Ticket Triage (frontend)

The React app for an AI-assisted support desk. A language model drafts who should take each
ticket, how urgent it is and how long it will take, and a person approves it before anything
changes in HubSpot. The screens are built around that rule: **AI suggests, people decide.**

| Part | Repository |
|------|------------|
| Backend and AI: FastAPI, LangGraph, HubSpot | [Monish25/ai-ticket-triage](https://github.com/Monish25/ai-ticket-triage) |
| Frontend: React, Vite, Tailwind (this repo) | [Monish25/ai-ticket-triage-frontend](https://github.com/Monish25/ai-ticket-triage-frontend) |

![Ticket detail: the AI's classification and reasoning beside the recommended agent and the time estimate](docs/screenshots/ticket-detail.png)

| | |
|---|---|
| ![Sign in](docs/screenshots/sign-in.png) | ![Dashboard](docs/screenshots/dashboard.png) |
| ![Review queue](docs/screenshots/review-queue.png) | ![Assistant](docs/screenshots/assistant.png) |
| ![Scans](docs/screenshots/scans.png) | ![Team board](docs/screenshots/team-board.png) |
| ![Audit log](docs/screenshots/audit-log.png) | |

## Screens

| Screen | Who | What it shows |
|--------|-----|---------------|
| Dashboard | everyone | Each person's own work, scoped to their role |
| Review queue | everyone (Team Leads decide) | AI proposals with confidence, reasoning, the recommended agent and the time estimate. A Team Lead edits, approves or rejects one or many, then applies them. |
| Ticket detail | everyone | The ticket, its classification history, the proposal, a link to the ticket in HubSpot, and the agent's progress and close request |
| Scans | Team Lead, Admin | Start a scan and follow it live: sync, triage, estimate, draft |
| Assistant | everyone | A streaming chat over live HubSpot data. It shows the model's reasoning summary and every search it ran. |
| Team board | everyone | Agents, skill levels, weekly shifts, leave and current load |
| Audit log | Auditor, Admin | Every AI suggestion, human decision and HubSpot write, with a CSV export |
| User accounts | Admin | Roles, departments and sign-ins, plus a demo reset |

Anything the AI wrote has a dashed outline and an "AI suggested" label until a person approves or
edits it.

## Stack

React 19, Vite 8, Tailwind CSS 4 and React Router 7, with Neon Auth for sign-in. Server-Sent
Events stream the chat answers. It's deployed on Vercel.

## Run it locally

```bash
npm ci
cp .env.example .env.local   # then fill in the two values below
npm run dev                  # http://localhost:5173
```

| Setting | What it is |
|---------|------------|
| `VITE_API_BASE_URL` | The backend, for example `http://localhost:8000` |
| `VITE_NEON_AUTH_URL` | Neon Auth, the same URL as the backend's `NEON_AUTH_BASE_URL` (it ends in `/neondb/auth`) |

Vite reads these at build time, so rebuild after changing them.

## Signing in

Sign-in is Neon Auth with an e-mail and password. There is no public sign-up. An Administrator
adds a person on **User accounts** (role, department, member) and then uses **Set password** to
give them a sign-in. The same button resets a forgotten password. The very first Administrator's
sign-in is made once in the Neon console. After that, the backend's
`python -m scripts.create_admin --email admin@example.com` gives it Neon's admin role.

## Deploying

- Set `VITE_API_BASE_URL` and `VITE_NEON_AUTH_URL` in the host, then build with `npm run build`.
  The output goes to `dist/`.
- Add the site's address to Neon Auth's trusted domains, and set the backend's `FRONTEND_ORIGIN`
  to it.
- The app uses browser routing, so every path must serve `index.html`. `vercel.json` does this on
  Vercel, and `public/_redirects` does it on Netlify.

## Checks

```bash
npm run lint
npm run build
```

## Licence

[MIT](LICENSE) © 2026 Monish Raaj Selvanathan
