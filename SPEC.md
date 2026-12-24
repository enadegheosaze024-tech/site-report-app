# SPEC.md — Site Report App Specification

## 1. Supabase Schema & RLS Design

### 1.1 Tables (all in `public` schema, RLS-enforced isolation)

```sql
-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Daily Reports
CREATE TABLE daily_reports (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  project_name TEXT NOT NULL,
  location TEXT NOT NULL,
  report_no TEXT NOT NULL,
  report_date DATE NOT NULL,
  weather TEXT NOT NULL CHECK (weather IN ('SUNNY','CLOUDY','WINDY','RAIN')),
  remark TEXT,
  contractor_submitted_by TEXT,
  contractor_submitted_at TIMESTAMPTZ,
  engineer_received_by TEXT,
  engineer_received_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (user_id, report_no)
);

-- Delivery of Materials (child of daily_reports)
CREATE TABLE material_deliveries (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  report_id UUID NOT NULL REFERENCES daily_reports(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  sort_order INT NOT NULL DEFAULT 0,
  material_name TEXT NOT NULL,
  unit TEXT NOT NULL,
  quantity NUMERIC(12,3) NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Machines & Equipment (child of daily_reports)
CREATE TABLE equipment_entries (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  report_id UUID NOT NULL REFERENCES daily_reports(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  sort_order INT NOT NULL DEFAULT 0,
  equipment_id TEXT NOT NULL,       -- user-defined ID label
  category TEXT NOT NULL,           -- user-defined category
  unit_no TEXT NOT NULL,            -- "NO." column
  hts NUMERIC(10,2) NOT NULL DEFAULT 0,  -- Hours To Service / operating hours
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Material Stockpile (child of daily_reports)
CREATE TABLE stockpile_entries (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  report_id UUID NOT NULL REFERENCES daily_reports(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  sort_order INT NOT NULL DEFAULT 0,
  material_name TEXT NOT NULL,
  unit TEXT NOT NULL,
  quantity NUMERIC(12,3) NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Description of Work Done (child of daily_reports)
CREATE TABLE work_entries (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  report_id UUID NOT NULL REFERENCES daily_reports(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  sort_order INT NOT NULL DEFAULT 0,
  item_no INT NOT NULL,
  work_description TEXT NOT NULL,
  unit TEXT NOT NULL,
  quantity NUMERIC(12,3) NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Private Cash Ledger (COMPLETELY SEPARATE — never joins daily_reports)
CREATE TABLE ledger_entries (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  entry_date DATE NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('INCOME','EXPENSE')),
  category TEXT NOT NULL,           -- user-defined, autocomplete from history
  description TEXT NOT NULL,
  amount NUMERIC(14,2) NOT NULL CHECK (amount > 0),
  payment_method TEXT,              -- cash, bank, mobile money, etc.
  reference_no TEXT,                -- optional receipt/invoice ref
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Indexes for performance
CREATE INDEX idx_daily_reports_user_date ON daily_reports(user_id, report_date DESC);
CREATE INDEX idx_material_deliveries_report ON material_deliveries(report_id);
CREATE INDEX idx_equipment_entries_report ON equipment_entries(report_id);
CREATE INDEX idx_stockpile_entries_report ON stockpile_entries(report_id);
CREATE INDEX idx_work_entries_report ON work_entries(report_id);
CREATE INDEX idx_ledger_entries_user_date ON ledger_entries(user_id, entry_date DESC);
```

### 1.2 Row Level Security (RLS) — **All Tables**

```sql
-- Enable RLS
ALTER TABLE daily_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE material_deliveries ENABLE ROW LEVEL SECURITY;
ALTER TABLE equipment_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE stockpile_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE work_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE ledger_entries ENABLE ROW LEVEL SECURITY;

-- Policies: users only see/modify their own rows
CREATE POLICY "own_rows" ON daily_reports
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE POLICY "own_rows" ON material_deliveries
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE POLICY "own_rows" ON equipment_entries
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE POLICY "own_rows" ON stockpile_entries
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE POLICY "own_rows" ON work_entries
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE POLICY "own_rows" ON ledger_entries
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
```

### 1.3 Private Ledger Isolation Guarantee
- **No foreign keys** between `ledger_entries` and any daily report table.
- **Separate UI route** (`/ledger`) — never linked from report pages.
- **Separate export** (CSV/PDF) — ledger export only contains ledger columns.
- **RLS on `user_id`** ensures zero cross-user leakage.
- **No realtime subscription** from report pages to ledger table.

---

## 2. Multi-Platform Packaging, PWA & Native Release Strategy

### 2.1 PWA Requirements (Milestone 1)
- `manifest.webmanifest` in `public/` with:
  - `name`, `short_name`, `start_url: "/"`, `display: "standalone"`
  - `background_color: "#ffffff"`, `theme_color: "#1f2937"` (dark slate)
  - Icons: 192×192 & 512×512 PNG (generate from single SVG source)
- `vite-plugin-pwa` with Workbox: `registerType: "autoUpdate"`, `strategies: "cacheFirst"` for static assets, `networkFirst` for API (Supabase)
- **Offline draft persistence**: `idb` (IndexedDB wrapper) keyed by local UUID
  - Draft schema mirrors Supabase tables + `local_id`, `sync_status`, `last_synced_at`
  - On reconnect: background sync → update `sync_status` to `'synced'` | `'pending'` | `'conflict'`
- **Sync status UI**: Global banner (top) + per-record badge (synced ✓ / pending ⟳ / conflict ⚠)

### 2.2 Target Platform Matrix & Download Size Targets
| Platform | Packaging Technology | Target Download Size | Runtime Engine / Delivery Note |
|----------|----------------------|----------------------|--------------------------------|
| **PWA (Baseline)** | Web App Manifest + Service Worker | ~1–2 MB cached | Zero-install fallback across all OSes via `https://site-report-app-smoky.vercel.app` |
| **Android** | Capacitor `.apk` | ~3–8 MB target | Uses Android System WebView; sideloadable or Google Play Store |
| **iOS** | Capacitor `.ipa` or PWA | ~5–12 MB target | Uses WKWebView (built on `macos-latest` CI). Requires Apple Developer certificate for TestFlight/App Store, or Safari PWA ("Add to Home Screen") fallback. |
| **Windows** | Tauri `.exe` / `.msi` | ~3–10 MB target | Uses native Windows Edge WebView2 instead of bundling heavy Chromium runtime |
| **macOS** | Tauri `.dmg` / `.app` | ~4–12 MB target | Uses native WKWebView. Split into separate Apple Silicon (`arm64`) and Intel (`x64`) builds to keep downloads lean. |

### 2.3 Capacitor & Tauri Packaging Strategy
- **Mobile (Android & iOS)**: Capacitor (`@capacitor/core`, `@capacitor/android`, `@capacitor/ios`) wraps the static Vite build output (`dist/`) into native shells with zero core code changes.
- **Desktop (Windows & macOS)**: Tauri leverages native system webviews (Edge WebView2 on Windows, WKWebView on macOS) resulting in ultra-small binary sizes (~3–12 MB) compared to Electron.

### 2.4 Bundle & Installer Size Optimization Practices
- **Vite Production Optimization**: Aggressive tree-shaking, ES modules minification via esbuild/rollup, and code-splitting to keep core bundle footprints minimal inside `dist/`.
- **Per-Architecture macOS Builds**: Generate distinct `arm64` (Apple Silicon) and `x64` (Intel) macOS bundles rather than bloated universal binaries.
- **Symbol Stripping & Release Mode**: Compile Tauri with release profile flags (`cargo build --release` with symbol stripping) and enable R8/ProGuard shrinking (`minifyEnabled true`) for Android release APK builds.
- **Asset Compression**: Compress image and icon assets (WebP/optimized PNGs) to avoid bundling redundant heavy binaries.

### 2.5 GitHub Actions Automated Release Workflow
- Automated CI/CD workflow defined in `.github/workflows/release.yml`:
  - Triggers on git version tags (`v*.*.*`).
  - Runs type checking (`tsc --noEmit`), Playwright E2E tests, and Vite build.
  - Matrix runner builds native binaries for Android (`.apk`), Windows (`.exe`), macOS (`arm64`/`x64` `.dmg`), and packages release metadata.
  - Automatically attaches all compiled artifacts to GitHub Releases.

### 2.6 Free Hosting Targets (All support HTTPS + custom domain)
- **Vercel** (free tier: 100GB bandwidth, unlimited personal projects)
- **Netlify** (free tier: 100GB bandwidth, 300 build mins)
- **Cloudflare Pages** (free: unlimited bandwidth, 500 builds/mo)
- **Supabase Hosting** (free: included with project)

---

## 3. Folder Structure (Enforced)

```
site-report-app/
├── .github/workflows/       # CI: lint, typecheck, playwright
├── public/
│   ├── manifest.webmanifest
│   ├── icons/
│   │   ├── icon-192.png
│   │   ├── icon-512.png
│   │   └── icon.svg         # source
│   └── sw.js                # generated by vite-plugin-pwa (build output, not committed)
├── src/
│   ├── components/          # Reusable UI primitives
│   │   ├── ui/              # Button, Input, Select, Table, Card, Badge, Modal
│   │   ├── SyncBadge.tsx    # synced/pending/conflict indicator
│   │   ├── SyncBanner.tsx   # global offline/online banner
│   │   ├── AutocompleteInput.tsx  # reuse previous values
│   │   └── WeatherSelect.tsx      # SUNNY/CLOUDY/WINDY/RAIN
│   ├── features/
│   │   ├── daily-report/
│   │   │   ├── components/  # ReportHeader, MaterialDeliveriesTable, EquipmentTable, StockpileTable, WorkTable, SignOff
│   │   │   ├── hooks/       # useDailyReport, useReportCalculations
│   │   │   ├── types.ts
│   │   │   └── utils.ts
│   │   └── cash-ledger/
│   │       ├── components/  # LedgerTable, LedgerForm, LedgerSummary
│   │       ├── hooks/       # useLedger, useLedgerCalculations
│   │       ├── types.ts
│   │       └── utils.ts
│   ├── hooks/
│   │   ├── useSupabase.ts   # typed Supabase client + auth
│   │   ├── useOfflineDraft.ts  # IndexedDB CRUD + sync queue
│   │   ├── useAuth.ts
│   │   └── useRealtime.ts
│   ├── lib/
│   │   ├── supabase.ts      # createClient (anon key only, typed client)
│   │   ├── types.ts         # Database types — single source of truth (generated from Supabase)
│   │   ├── utils.ts         # formatCurrency, formatDate, cn (clsx+tailwind-merge)
│   │   ├── constants.ts     # WEATHER_OPTIONS, STORAGE_KEYS
│   │   └── idb.ts           # IndexedDB wrapper (idb library)
│   ├── pages/
│   │   ├── ReportList.tsx
│   │   ├── ReportEditor.tsx
│   │   ├── ReportView.tsx   # read-only / export
│   │   ├── Ledger.tsx
│   │   ├── Settings.tsx
│   │   └── Login.tsx
│   ├── styles/
│   │   └── globals.css      # @import "tailwindcss" (@tailwindcss/vite)
│   ├── App.tsx
│   ├── main.tsx
│   └── routes.tsx
├── supabase/
│   ├── migrations/          # numbered SQL files
│   └── seed.sql             # empty (no presets!)
├── tests/
│   ├── e2e/                 # Playwright tests
│   └── unit/                # Vitest tests
├── .env.example
├── .gitignore
├── package.json
├── pnpm-lock.yaml
├── tsconfig.json
├── tsconfig.node.json
├── vite.config.ts
├── vitest.config.ts
├── playwright.config.ts
├── CLAUDE.md
└── SPEC.md
```

---

## 4. TypeScript Types (Core)

```ts
// src/lib/types.ts (single source of truth; generated via `supabase gen types typescript`)
export type Weather = 'SUNNY' | 'CLOUDY' | 'WINDY' | 'RAIN';

export interface DailyReport {
  id: string;
  user_id: string;
  project_name: string;
  location: string;
  report_no: string;
  report_date: string; // ISO date
  weather: Weather;
  remark: string | null;
  contractor_submitted_by: string | null;
  contractor_submitted_at: string | null;
  engineer_received_by: string | null;
  engineer_received_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface MaterialDelivery {
  id: string;
  report_id: string;
  user_id: string;
  sort_order: number;
  material_name: string;
  unit: string;
  quantity: number;
}

export interface EquipmentEntry {
  id: string;
  report_id: string;
  user_id: string;
  sort_order: number;
  equipment_id: string;
  category: string;
  unit_no: string;
  hts: number; // operating hours
}

export interface StockpileEntry {
  id: string;
  report_id: string;
  user_id: string;
  sort_order: number;
  material_name: string;
  unit: string;
  quantity: number;
}

export interface WorkEntry {
  id: string;
  report_id: string;
  user_id: string;
  sort_order: number;
  item_no: number;
  work_description: string;
  unit: string;
  quantity: number;
}

export interface LedgerEntry {
  id: string;
  user_id: string;
  entry_date: string;
  type: 'INCOME' | 'EXPENSE';
  category: string;
  description: string;
  amount: number;
  payment_method: string | null;
  reference_no: string | null;
  created_at: string;
  updated_at: string;
}

// Offline draft types (mirror + sync metadata)
export interface DraftReport extends DailyReport {
  local_id: string;
  sync_status: 'synced' | 'pending' | 'conflict';
  last_synced_at: string | null;
  deliveries: DraftMaterialDelivery[];
  equipment: DraftEquipmentEntry[];
  stockpile: DraftStockpileEntry[];
  work: DraftWorkEntry[];
}

// exactOptionalPropertyTypes compatibility: optional form/entity fields are
// declared `| undefined` (or wrapped in `Partial<>`) so exactOptionalPropertyTypes
// is never violated.
```

---

## 5. Five Isolated Milestones

Each milestone **must** end with:
```bash
pnpm exec tsc --noEmit && pnpm exec playwright test
```
Passing = milestone complete. No context compaction between milestones.

---

### Milestone 1 — Project Scaffold + PWA + Auth + Supabase Connection
**Goal**: Working Vite+React+TS+Tailwind app, PWA installable, Supabase auth (email/password), typed client, CI pipeline.

**Deliverables**:
- `package.json` with all deps (no `npm`, only `pnpm`)
- `vite.config.ts` + `vite-plugin-pwa` configured
- `public/manifest.webmanifest` + icons (192/512)
- `src/lib/supabase.ts` (anon key, typed)
- `src/lib/types.ts` (Database types from Supabase)
- `src/hooks/useSupabase.ts`, `useAuth.ts`
- `src/pages/Login.tsx` (sign up / sign in / magic link)
- `src/pages/Settings.tsx` (sign out, account info)
- `src/routes.tsx` (protected routes)
- Tailwind config: neutral slate palette, no purple/blue
- `.github/workflows/ci.yml` (lint, typecheck, playwright)
- Playwright test: "can sign up, sign in, see protected route"

**Verification**:
```bash
pnpm exec tsc --noEmit
pnpm exec playwright test tests/e2e/auth.spec.ts
```

---

### Milestone 2 — Daily Report CRUD (Header + All Sections) + Offline Drafts
**Goal**: Full daily report editor with all 6 sections, offline draft persistence, sync status UI, calculations.

**Deliverables**:
- `src/features/daily-report/types.ts`, `utils.ts` (calculations)
- `src/features/daily-report/hooks/useDailyReport.ts` (React Query + offline)
- `src/features/daily-report/hooks/useReportCalculations.ts`
  - `totalMaterialsQty`, `totalEquipmentCount`, `totalHTS`, `totalStockpileQty`, `totalWorkQty`
- Components:
  - `ReportHeader` (project, location, report_no, date, weather select)
  - `MaterialDeliveriesTable` (add/remove rows, unit, qty, autocomplete material/unit)
  - `EquipmentTable` (ID, Category, NO., HTS — numeric input, auto-sum HTS + count)
  - `StockpileTable` (material, unit, qty, auto-sum)
  - `WorkTable` (item#, work, unit, qty, auto-sum)
  - `SignOff` (remark, contractor name/date, engineer name/date)
- `src/components/SyncBadge.tsx`, `SyncBanner.tsx`
- `src/hooks/useOfflineDraft.ts` (IndexedDB via `idb`)
- `src/pages/ReportList.tsx` (list + create new)
- `src/pages/ReportEditor.tsx` (composes all sections)
- `src/pages/ReportView.tsx` (read-only, print/export)
- Playwright tests: create report offline, reconnect → sync, verify totals

**Calculations (auto, read-only display)**:
| Section | Totals |
|---------|--------|
| Materials | Σ qty, distinct material count |
| Equipment | Count rows, Σ HTS (hrs) |
| Stockpile | Σ qty, distinct material count |
| Work | Σ qty, distinct work item count |

**Verification**:
```bash
pnpm exec tsc --noEmit
pnpm exec playwright test tests/e2e/daily-report.spec.ts
```

---

### Milestone 3 — Private Cash Ledger (Complete Isolation)
**Goal**: Separate ledger page with income/expense, categories, running balance, zero leakage to reports.

**Deliverables**:
- `src/features/cash-ledger/types.ts`, `utils.ts`
- `src/features/cash-ledger/hooks/useLedger.ts`, `useLedgerCalculations.ts`
  - `totalIncome`, `totalExpense`, `netBalance`, `balanceByDate` (running)
  - Category autocomplete from user's own history
- Components:
  - `LedgerTable` (date, type badge, category, description, amount, actions)
  - `LedgerForm` (type select, category autocomplete, description, amount, payment_method, ref)
  - `LedgerSummary` (cards: Income / Expense / Net, color-coded)
- `src/pages/Ledger.tsx` (route `/ledger`, no links from report pages)
- RLS verified: ledger queries never join report tables
- Export: CSV (ledger only), PDF (ledger only)
- Playwright tests: add income/expense, verify running balance, verify no report data appears

**Verification**:
```bash
pnpm exec tsc --noEmit
pnpm exec playwright test tests/e2e/ledger.spec.ts
```

---

### Milestone 4 — Export + Print + Polish
**Goal**: Professional PDF/CSV export for both report and ledger, print styles, keyboard shortcuts, accessibility.

**Deliverables**:
- `src/features/daily-report/utils/exportReport.ts`
  - PDF (pdf-lib or @react-pdf/renderer): matches OWERRINTA layout
  - CSV: flat rows per section + header metadata
- `src/features/cash-ledger/utils/exportLedger.ts`
  - PDF: summary + transaction table
  - CSV: all columns
- Print CSS (`@media print`) for ReportView & Ledger
- Keyboard shortcuts: `Cmd/Ctrl+S` save, `Cmd/Ctrl+P` print, `N` new report
- ARIA labels, focus management, color contrast (WCAG AA)
- Playwright tests: export PDF contains all sections, CSV row counts match

**Verification**:
```bash
pnpm exec tsc --noEmit
pnpm exec playwright test tests/e2e/export.spec.ts
```

---

### Milestone 5 — PWA Hardening + Capacitor .apk Build Script + Docs
**Goal**: Production-ready PWA, verified offline-first, free .apk build documented, zero paid services.

**Deliverables**:
- Service worker: `networkFirst` for Supabase, `cacheFirst` for assets, `staleWhileRevalidate` for auth
- Background sync: `workbox-background-sync` for draft mutations
- Sync conflict resolution UI (last-write-wins + user prompt)
- `capacitor.config.ts` + `scripts/build-apk.sh` (runs `cap sync && cap build android`)
- `BUILD_APK.md` instructions (Android Studio free, no paid accounts)
- `README.md` with: quick start, env vars, free hosting deploy (Vercel/Netlify/Cloudflare)
- Lighthouse CI in GitHub Actions (PWA score ≥ 90)
- Playwright tests: offline create → online sync, install prompt appears, .apk builds locally

**Verification**:
```bash
pnpm exec tsc --noEmit
pnpm exec playwright test tests/e2e/pwa.spec.ts
# Manual: run scripts/build-apk.sh → verify .apk in android/app/build/outputs/apk/debug/
```

---

## 6. Environment Variables (`.env.example`)

```env
# Supabase (free tier)
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-key

# Optional: Analytics (free, self-hosted plausible/umami)
VITE_ANALYTICS_URL=
VITE_ANALYTICS_SCRIPT=
```

---

## 7. Key Libraries (pnpm, free tiers only)

| Purpose | Library | Free Tier |
|---------|---------|-----------|
| React/TS/Vite | `react`, `react-dom`, `typescript`, `vite` | ✅ |
| Styling | `@tailwindcss/vite`, `clsx`, `tailwind-merge` | ✅ |
| State/Query | `@tanstack/react-query`, `zustand` | ✅ |
| Forms | `react-hook-form`, `@hookform/resolvers`, `zod` | ✅ |
| Supabase | `@supabase/supabase-js` | ✅ (500MB DB) |
| PWA | `vite-plugin-pwa`, `workbox-window`, `idb` | ✅ |
| PDF Export | `@react-pdf/renderer` or `pdf-lib` | ✅ |
| Date | `date-fns` | ✅ |
| Icons | `lucide-react` | ✅ |
| Testing | `vitest`, `@playwright/test`, `@testing-library/react` | ✅ |
| Lint/Format | `eslint`, `prettier`, `eslint-plugin-react-hooks` | ✅ |
| Mobile Wrap | `@capacitor/core`, `@capacitor/cli`, `@capacitor/android` | ✅ |

**Total paid services: $0** — all libraries MIT/Apache, Supabase/Vercel/Netlify free tiers sufficient.

---

## 8. Non-Functional Requirements Checklist

- [ ] **Zero presets** — no seed data, all user-created
- [ ] **HTS numeric** — labeled "HTS (hrs)", sums correctly
- [ ] **Private ledger** — no FK, no join, separate route, separate export
- [ ] **PWA installable** — manifest, SW, offline drafts, sync badges
- [ ] **Free .apk ready** — Capacitor config, build script documented
- [ ] **High contrast** — slate/neutral palette, semantic colors only
- [ ] **Mobile-first** — single col <640px, 44px touch targets
- [ ] **TypeScript strict** — `tsc --noEmit` clean
- [ ] **E2E tested** — Playwright covers all milestones
- [ ] **CI/CD free** — GitHub Actions, deploys to free hosting