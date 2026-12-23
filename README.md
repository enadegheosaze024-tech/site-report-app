# Cedars Site Report & Private Cash Ledger App

A professional, offline-first Construction Daily Site Report and Private Cash Ledger web application inspired by high-end engineering platforms. Built with React 18, TypeScript, Tailwind CSS, and Supabase for 100% free-tier operation. PWA-ready with robust IndexedDB synchronization and structured PDF/CSV export parity.

---

## ✨ Features & Milestones (Completed)

### Milestone 1 — Foundation & Authentication
- **Secure Authentication**: Email/password sign-in and sign-up via Supabase Auth with custom inline validation and password strength grading.
- **Robust Recovery & Session Handling**: Password recovery flow (`/forgot-password` and `/reset-password` with PKCE code exchange & OTP verification).
- **PWA-Ready**: Installable on mobile and desktop via `vite-plugin-pwa` (Workbox caching).

### Milestone 2 — Daily Site Report Editor & Calculations
- **Structured Site Reporting**: Comprehensive daily reports with project metadata, weather enum (`SUNNY`, `CLOUDY`, `WINDY`, `RAIN`), material deliveries, equipment operating hours (HTS), stockpiles, and work done sections.
- **Zero-Safe Totals**: Automatic summation across all sections; empty sections default to `0` with robust item/row counts.
- **Digital Sign-off**: Contractor submission and Engineer receipt fields saved per report.
- **Offline-First Durability**: IndexedDB (`idb`) draft persistence with automatic background sync and sync status badges (`synced` / `pending` / `conflict`).

### Milestone 3 — Private Cash Ledger & Data Isolation
- **Isolated Financial Ledger**: Complete income and expense tracking (`/ledger` route) with strict RLS isolation and zero foreign keys connecting to daily reports.
- **Tabular Numerals & High-Contrast UI**: Clean emerald-accented design system (`emerald-650`/`emerald-700`), hairline borders, and `font-tabular-nums` for precise engineering data.
- **Structured Export**: Native file sharing (Web Share API) and PDF/CSV export parity.

### Milestone 4 — Edge Functions & System Reliability
- **Keepalive Edge Function**: Background Supabase Edge Function (`supabase/functions/keepalive/index.ts`) for database connection keepalive.
- **Rigorous Verification**: 100% passing test suite (**46/46 Playwright E2E tests** passing across desktop and mobile viewports) and zero TypeScript errors (`tsc --noEmit`).

---

## 🛠 Tech Stack (100% Free Tier)
- **Framework**: React 18 + TypeScript + Vite
- **Styling**: Tailwind CSS (powered by `@tailwindcss/vite`)
- **Database & Auth**: Supabase (PostgreSQL + RLS)
- **Offline Storage**: IndexedDB (`idb`)
- **Service Worker**: Workbox (`vite-plugin-pwa`)
- **Testing**: Playwright (E2E)
- **Package Manager**: `pnpm` (global store with hardlinks)

---

## 🏗 Local Setup & Verification

### Prerequisites
- Node.js (Latest LTS)
- pnpm globally: `npm install -g pnpm`

### Installation
1. Clone the repository and install dependencies:
   ```bash
   pnpm install
   ```
2. Copy `.env.example` to `.env` and supply your Supabase credentials (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`).
3. Start the development server:
   ```bash
   pnpm dev
   ```

### Verification Gates
Before committing or deploying, always run:
```bash
pnpm exec tsc --noEmit          # TypeScript strict check (zero errors)
pnpm exec playwright test       # All E2E tests pass (46/46)
```

---

## 🌐 Deployment & Vercel Preview Workflows

The application is fully ready for deployment on Vercel with zero TypeScript errors and full SPA support.

### Key Configuration & Fixes
- **Diagnostics Cleaned**: Resolved all TypeScript, Tailwind, and linter diagnostics across `src/pages/Login.tsx` and `src/pages/ReportList.tsx`.
- **SPA Routing (`vercel.json`)**: Configured catch-all rewrite rules routing all requests to `index.html` to ensure seamless direct loading and browser refresh on `/reset-password`, `/reports`, `/ledger`, `/settings`, and other routes.
- **Secret Separation**:
  - **Vercel Project Settings**: Holds only public client keys (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`).
  - **Supabase Vault / Secrets**: Holds database URLs, service-role keys, and Edge Function secrets. Never exposed to client or Vercel environment variables.

### Supabase Auth Redirect URLs
Update your Supabase project's **Authentication > URL Configuration** to include your Vercel preview and production URLs (`https://your-project.vercel.app/reset-password`, `https://your-project.vercel.app/report`, etc.).

---

## 📦 Releases
- PWA installable directly from browser.
- Capacitor / Bubblewrap Android `.apk` wrapping supported via `dist/` build output.
