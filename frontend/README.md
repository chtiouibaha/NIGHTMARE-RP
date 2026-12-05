# NIGHTMARE RP — Frontend Preview

This is the complete Angular frontend preview for the NIGHTMARE RP community platform.

## Technology

- Angular 22
- TypeScript
- SCSS
- Angular Router
- Reactive Forms
- Angular Signals
- Transloco (English / Arabic)
- Responsive standalone components

## Run locally

Use a Node.js version supported by the Angular 22 version resolved in `package-lock.json` (Node 22.22.3+ in the Node 22 line, or a supported newer LTS line).

```bash
npm ci
npm start
```

Open `http://localhost:4200`.

To build:

```bash
npm run build
```

To run tests:

```bash
npm test
```

## Frontend preview routes

### Public website
- `/` — Home
- `/concept` — Server concept
- `/rules` — Rules
- `/activities` — Activities
- `/news` — News and announcements
- `/news/:slug` — Announcement detail

### Player-facing pages
- `/login` — Discord login interface and preview authentication states
- `/whitelist` — Whitelist application form and status
- `/hub` — Player Hub
- `/shop` — Product catalogue
- `/shop/product/:slug` — Product details
- `/cart` — Shopping cart
- `/checkout` — Demo checkout

### Administration
- `/admin` — Dashboard overview
- `/admin/players` — Player management
- `/admin/applications` — Whitelist management
- `/admin/bans` — Ban management
- `/admin/roles` — Discord role configuration
- `/admin/shop` — Shop management
- `/admin/vehicles` — Vehicle management
- `/admin/businesses` — Business management
- `/admin/houses` — House management
- `/admin/orders` — Orders and payments
- `/admin/announcements` — Announcements
- `/admin/audit` — Audit logs
- `/admin/integrations` — Integration status

## Demo-mode notice

This frontend is intentionally disconnected from the backend.

- All player, moderation, commerce and dashboard records are sample data.
- Cart, form and checkout interactions run locally in the browser session.
- Checkout creates a local demo order only. It does not process a payment.
- Discord OAuth2, Discord bot actions, guild membership checks, FiveM and MongoDB are not connected.
- No secrets or credentials are required to preview the frontend.

The demo store and application state are held in an Angular service and are not persisted to a database.

## Languages

Use the language switch in the navigation bar to switch between English and Arabic. The existing language service controls the document language and RTL direction.


## Local test accounts

Use the **TEST LOGIN** control in the top navigation to switch between eight local demo accounts. The account list covers Owner, Admin, Supervisor, Moderator, Whitelisted Citizen, and Citizen roles, with both whitelisted and non-whitelisted users. Selecting an account creates an unsigned preview token and stores it in browser `localStorage` under `nightmare-rp.local-demo-token`; the selected account ID is stored under `nightmare-rp.local-demo-account`. Use **COPY TOKEN** in the account menu to copy the token for local inspection/testing.

These tokens are intentionally unsigned and are not secure JWT credentials. They are only for frontend preview and must not be accepted by a real API or used in production. Discord OAuth2, backend authentication, database persistence, and FiveM integrations remain unconnected.
