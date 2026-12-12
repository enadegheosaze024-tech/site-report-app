# Site Report App

A lightweight, offline-first Construction Daily Site Report and Private Cash Ledger web app. Designed for field use with a clean, high-contrast UI and strict data isolation.

## 🚀 Problem Solved
Construction site supervisors and contractors often need to track daily progress (labor, equipment, materials) and manage a private cash ledger for site expenses. Most existing solutions are either too complex, require expensive subscriptions, or lack offline reliability. This app provides a zero-cost, high-reliability tool that works in the field even without a stable connection.

## ✨ Features

### Milestone 1 (Complete)
- **Secure Authentication**: Email-based sign-in and sign-up via Supabase Auth.
- **PWA-Ready**: Installable on mobile and desktop via `vite-plugin-pwa`.
- **Responsive UI**: Clean, high-contrast design optimized for mobile touch targets and desktop visibility.
- **Base Scaffold**: Solid foundation with TypeScript strict mode and automated E2E testing.

### Milestone 2 (Complete)
- **Daily Site Report Editor**: Full report form with weather, materials, equipment (HTS), stockpiles, and work sections.
- **Offline-First Draft Persistence**: In-progress reports saved to IndexedDB via `useOfflineDraft`; auto-saved on every change with sync status (synced/pending/conflict).
- **Zero-Safe Totals**: Automatic totals strip — HTS (hrs), equipment count (row count), materials/stockpile/work distinct item counts; empty sections total to `0`.
- **Digital Sign-off**: Contractor submission + Engineer receipt fields, saved per report.
- **Clean, high-contrast UI**: Neutral grays, semantic colors only; mobile-first single-column layout; no decorative gradients.
- **Refactored editor**: `useReportEditor` hook keeps `ReportEditor.tsx` under the 300-line app-file limit.

### Planned Features (Milestones 3-5)
- **Private Cash Ledger**: Income and expense tracking with 100% data isolation from daily reports (separate `/ledger` route, separate tables, RLS).
- **Report List & History**: List, resume, and export previously submitted reports.
- **Sync to Supabase**: Background sync of pending offline drafts when connectivity returns.

## 🛠 Tech Stack (100% Free Tier)
- **Framework**: React 19 (^19.3.1) + TypeScript + Vite
- **Styling**: Tailwind CSS (Modern `@import "tailwindcss"` setup)
- **Database & Auth**: Supabase (PostgreSQL + RLS)
- **Offline Storage**: IndexedDB (via `idb` library)
- **Service Worker**: Workbox (via `vite-plugin-pwa`)
- **Testing**: Playwright (E2E), Vitest (Unit)
- **Package Manager**: `pnpm` (Global store for disk efficiency)

## 🏗 Architecture
- **Offline-First**: All data entry is captured locally in IndexedDB first. A sync layer monitors connectivity and pushes pending changes to Supabase in the background.
- **Strict Isolation**: Row-Level Security (RLS) ensures users only see their own data. Private ledger entries are physically and logically isolated from daily report data.
- **Mobile-First**: Touch-friendly inputs, single-column layouts for small screens, and fast load times.

## 🛠 Local Setup

### Prerequisites
- [Node.js](https://nodejs.org/) (Latest LTS)
- [pnpm](https://pnpm.io/installation) installed globally: `npm install -g pnpm`

### Installation
1. Clone the repository.
2. Install dependencies:
   ```bash
   pnpm install
   ```
3. Copy `.env.example` to `.env` and fill in your Supabase credentials:
   ```bash
   VITE_SUPABASE_URL=your_supabase_url
   VITE_SUPABASE_ANON_KEY=your_supabase_anon_key
   ```
4. Start the development server:
   ```bash
   pnpm dev
   ```

### Verification
Always run these checks before committing:
```bash
pnpm exec tsc --noEmit          # TypeScript check
pnpm exec playwright test       # E2E test suite
```

## 🌐 Deployment
*Placeholder: Vercel/Netlify/Cloudflare deployment links will appear here.*

## 📦 Releases
*Placeholder: Links to GitHub Release assets (e.g., .apk) will appear here.*
