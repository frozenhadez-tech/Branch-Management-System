# Sentro — Branch Management System

A **Daily Branch Operations & Sales Reporting System** for a ticketing and payment center with one Main Office and multiple branches. Branches submit a daily sales report (ticketing, bills payment, NBI clearance, printing, other income), reconcile their cash, and upload deposit slips. The Main Office monitors everything in real time, approves or rejects reports, and exports Excel/PDF summaries.

## Quick start

Requires **Node.js 18+** (tested on Node 22).

```bash
npm install        # root tooling (concurrently)
npm run setup      # creates server/.env (random JWT secret), installs deps, creates the SQLite DB, seeds demo data
npm run dev        # starts API (http://localhost:4000) and web app (http://localhost:5173)
```

Then open **http://localhost:5173**.

#On Windows you can instead double-click **`start-app.bat`**: it installs everything on first run, applies database changes, adds the demo food branch and the Café Amor equipment list if they are missing (never overwriting existing counts), then starts the app and opens the browser.

## Demo accounts

| Role                                     | Username | Password    |
| ---------------------------------------- | -------- | ----------- |
| Main Office (admin)                      | `admin`  | `admin123`  |
| Centro Branch (Ticketing & Payments)     | `maria`  | `branch123` |
| Bagumbayan Driving School                | `jose`   | `branch123` |
| Riverside Salon (Hair & Nail)            | `ana`    | `branch123` |
| Plaza Food Hub (Food & Beverage)         | `ben`    | `branch123` |

The seed creates ~2 weeks of realistic reports. Riverside has intentionally **not** submitted today's report so you can see missing-report tracking, reminders, and the submission flow. Re-run the seed anytime with `npm run seed` inside `server/` (wipes and recreates demo data). The demo-accounts box on the login page only appears in development (`npm run dev`); it is left out of production builds. Change or remove the seeded demo accounts before going live.

## What's inside

### Branch users can
- Submit **one report per business day**. Each branch has a **business type** that decides which service sections it reports:
  - **Ticketing & Payments** branches: **Encoders** (one row per encoder: heads catered & ticket sales), **NBI Clearance** (applicants, processing & service fees), **Bills Payment** (collections & service fees), **Printing & Photocopy**, **Other Income**
  - **Driving School** branches: **Courses** (TDC / PDC motorcycle / PDC car / refresher — students & course fees), **Other Income**
  - **Hair & Nail Salon** branches: **Salon services** (haircut, color, treatment, manicure, pedicure, … — clients & sales), **Other Income**
  - **Food & Beverage** branches: **Menu groups** (meals, snacks, coffee, cold drinks, desserts, takeout — orders & sales; rename or add your own), **Other Income**
- Record optional **expenses** and **daily remarks**
- Record the **bank deposit** (amount, bank, date/time, reference no.) and upload a **deposit slip** (JPG/PNG/PDF, max 10 MB)
- See a live **cash reconciliation receipt** while typing: cash on hand − expenses = cash to deposit vs. actual deposit. Any shortage/overage **requires a written explanation** before the report can be submitted
- Edit their report **until it is approved**; rejected reports can be corrected and resubmitted
- View their own history, monthly summaries, and notifications (rejections, reminders)
- **Food & Beverage branches:** keep a **Kitchen Stock** list of ingredients (quantity, unit, and an alert level). A **Low stock** button in the top bar shows how many ingredients are short and lists them; crossing the alert level also sends a notification to the branch and the Main Office

### The Main Office can
- Live dashboard: today's sales, deposits, transactions, pending reviews, **missing reports**, per-branch submissions, top/bottom branch, 30-day sales chart
- One-click **reminders** to branches that haven't submitted
- Open any report, **zoom into the deposit slip**, and **approve/reject** with a reason
- Analytics: 12-month trend, sales per branch, transactions per service line
- Filter reports by branch / status / deposit status / date range
- Export **Excel & PDF**: detailed, grouped by day/month/branch, and per-category (NBI, Bills, Ticketing, …)
- Manage branches and users (create, edit, deactivate, reset passwords)
- See and update the **Kitchen Stock** of every food branch, and get low-stock alerts for all of them
- Full **audit log**: logins, submissions, edits, approvals, uploads, exports

### Notifications
- Admins are notified on: report submitted, report edited after submission, deposit slip uploaded, **deposit ≠ cash to deposit** (with the reason)
- Branches are notified on: approval, rejection (with reason), and Main Office reminders

## Money model

| Figure | Meaning |
| --- | --- |
| **Gross Sales** | Business income: ticketing + printing + other income sales, **plus all service fees** |
| **Collections** | Pass-through money: bill payments + NBI processing fees |
| **Cash on Hand** | Everything physically collected that day |
| **Cash to Deposit** | Cash on hand − expenses paid from the drawer |
| **Difference** | Actual deposit − cash to deposit (negative = shortage, requires explanation) |

## Tech stack

- **Client:** React 18 + TypeScript, Vite, Tailwind CSS v4, Recharts, React Router — in `client/`
- **Server:** Node.js + Express + TypeScript, Prisma ORM, Zod validation, JWT auth with role-based access control — in `server/`
- **Database:** SQLite for local development (zero setup)
- **Files:** deposit slips stored on disk in `server/uploads/`, served only through the authenticated `GET /api/reports/:id/slip` route (owning branch + admins)
- **Exports:** ExcelJS (xlsx) and PDFKit (pdf)

## Project structure

```
├── client/            # React app (Vite)
│   └── src/
│       ├── pages/     # Login, dashboards, daily report form, reports, analytics, admin pages
│       ├── components/# UI kit + app shell (sidebar, topbar, notifications)
│       ├── context/   # auth state
│       └── lib/       # api client, formatting, service category definitions
├── server/            # Express API
│   ├── prisma/        # schema + seed script (SQLite dev.db lives here)
│   └── src/
│       ├── routes/    # auth, reports, dashboard, branches, users, notifications, audit, exports
│       ├── lib/       # totals calculation, dates, audit, notifications
│       └── middleware/# JWT auth + role guards
└── package.json       # npm run setup / npm run dev
```

## Going to production

1. **PostgreSQL** — change `provider` to `postgresql` in `server/prisma/schema.prisma`, set `DATABASE_URL` in `server/.env`, run `npx prisma db push` (or set up migrations with `prisma migrate`). The schema is Postgres-compatible as-is.
2. **Secrets** — set `NODE_ENV=production` and a random `JWT_SECRET` of 32+ characters in `server/.env`. The server refuses to start in production with a missing or weak secret.
3. **CORS** — set `CORS_ORIGIN` to your site's URL (comma-separated for several). Only those origins may call the API.
4. **File storage** — slips are written to local disk in `server/src/routes/reports.ts` (multer) and streamed back through an authenticated route. Swap the storage engine for Cloudinary/S3/Supabase (private bucket) when deploying to platforms without persistent disk.
5. **Email** — there is no SMTP yet. In development the password-reset link is returned in the API response/console; in production it is never returned, so until `POST /api/auth/forgot-password` is wired to an email provider, admins reset passwords from the Users page.
6. **Serving** — `npm run build` in both folders; serve `client/dist` from any static host and point its `/api` to the Node server (the dev proxy lives in `client/vite.config.ts`).
7. **Timezone** — "today" is the server's local date; host the API in Philippine time (or set `TZ=Asia/Manila`).

## Security notes

- Sessions are JWTs (12 h). Changing or resetting a password signs out every other session.
- Sign-in is limited to 10 failed attempts per 15 minutes per IP; password-reset requests to 5 per hour.
- Reset tokens are stored hashed and the forgot-password response is the same whether or not the email exists.
- Uploaded slips are checked by file signature (not just the browser-supplied type) and saved with a server-chosen name and extension.
- `helmet` sets standard security headers.

## Ideas queued for later

Mobile app, push notifications, digital signatures, receipt uploads, manager approval tiers, QR branch login, AI trend analysis, accounting-software integration, automatic bank reconciliation.
