# Sentro — Branch Management System

A **Daily Branch Operations & Sales Reporting System** for a ticketing and payment center with one Main Office and multiple branches. Branches submit a daily sales report (ticketing, bills payment, NBI clearance, printing, other income), reconcile their cash, and upload deposit slips. The Main Office monitors everything in real time, approves or rejects reports, and exports Excel/PDF summaries.

## Quick start

Requires **Node.js 18+** (tested on Node 22).

```bash
npm install        # root tooling (concurrently)
npm run setup      # installs server + client deps, creates the SQLite DB, seeds demo data
npm run dev        # starts API (http://localhost:4000) and web app (http://localhost:5173)
```

Then open **http://localhost:5173**.

### Demo accounts

| Role                                     | Username | Password    |
| ---------------------------------------- | -------- | ----------- |
| Main Office (admin)                      | `admin`  | `admin123`  |
| Centro Branch (Ticketing & Payments)     | `maria`  | `branch123` |
| Bagumbayan Driving School                | `jose`   | `branch123` |
| Riverside Salon (Hair & Nail)            | `ana`    | `branch123` |

The seed creates ~2 weeks of realistic reports. Riverside has intentionally **not** submitted today's report so you can see missing-report tracking, reminders, and the submission flow. Re-run the seed anytime with `npm run seed` inside `server/` (wipes and recreates demo data). Remove the demo-accounts box from the login page in `client/src/pages/Login.tsx` before going live.

## What's inside

### Branch users can
- Submit **one report per business day**. Each branch has a **business type** that decides which service sections it reports:
  - **Ticketing & Payments** branches: **Encoders** (one row per encoder: heads catered & ticket sales), **NBI Clearance** (applicants, processing & service fees), **Bills Payment** (collections & service fees), **Printing & Photocopy**, **Other Income**
  - **Driving School** branches: **Courses** (TDC / PDC motorcycle / PDC car / refresher — students & course fees), **Other Income**
  - **Hair & Nail Salon** branches: **Salon services** (haircut, color, treatment, manicure, pedicure, … — clients & sales), **Other Income**
- Record optional **expenses** and **daily remarks**
- Record the **bank deposit** (amount, bank, date/time, reference no.) and upload a **deposit slip** (JPG/PNG/PDF, max 10 MB)
- See a live **cash reconciliation receipt** while typing: cash on hand − expenses = cash to deposit vs. actual deposit. Any shortage/overage **requires a written explanation** before the report can be submitted
- Edit their report **until it is approved**; rejected reports can be corrected and resubmitted
- View their own history, monthly summaries, and notifications (rejections, reminders)

### The Main Office can
- Live dashboard: today's sales, deposits, transactions, pending reviews, **missing reports**, per-branch submissions, top/bottom branch, 30-day sales chart
- One-click **reminders** to branches that haven't submitted
- Open any report, **zoom into the deposit slip**, and **approve/reject** with a reason
- Analytics: 12-month trend, sales per branch, transactions per service line
- Filter reports by branch / status / deposit status / date range
- Export **Excel & PDF**: detailed, grouped by day/month/branch, and per-category (NBI, Bills, Ticketing, …)
- Manage branches and users (create, edit, deactivate, reset passwords)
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
- **Files:** deposit slips stored on disk in `server/uploads/`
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
2. **Secrets** — set a strong `JWT_SECRET` in `server/.env`.
3. **File storage** — slips are written to local disk in `server/src/routes/reports.ts` (multer). Swap the storage engine for Cloudinary/S3/Supabase when deploying to platforms without persistent disk.
4. **Email** — password-reset links are currently returned in the API response/console (no SMTP). Wire `POST /api/auth/forgot-password` to an email provider before production.
5. **Serving** — `npm run build` in both folders; serve `client/dist` from any static host and point its `/api` + `/uploads` to the Node server (the dev proxy lives in `client/vite.config.ts`).
6. **Timezone** — "today" is the server's local date; host the API in Philippine time (or set `TZ=Asia/Manila`).

## Ideas queued for later

Mobile app, push notifications, digital signatures, receipt uploads, manager approval tiers, QR branch login, AI trend analysis, accounting-software integration, automatic bank reconciliation.
