# NEW_LEADS (LeadFlow CRM v2) — Frontend Application

A **React 18 + TypeScript + Vite + TanStack Query** multi-tenant CRM & AI WhatsApp Lead Automation web application built to pair with `LEAD-BACKEND`. Features real-time **Socket.IO** updates, closed-tab **Web Push notifications**, **Dynamic Lead Scoring (0–100)**, **Round-Robin Agent Performance analytics**, **WhatsApp Baileys QR pairing**, **Project AI Knowledge Base + PDF brochure previews**, and **Campaign Funnel & Anti-Ban Pacing controls**.

---

## Table of Contents

1. [Architecture & Core Concepts](#1-architecture--core-concepts)
   - [Data Fetching, Caching & Auto-Refresh](#11-data-fetching-caching--auto-refresh)
   - [Real-Time Socket.IO & Closed-Tab Web Push](#12-real-time-socketio--closed-tab-web-push)
   - [Authentication & 24-Hour Session Monitor](#13-authentication--24-hour-session-monitor)
   - [Dynamic Lead Scoring & Priority Views](#14-dynamic-lead-scoring--priority-views)
   - [Reports, Status Breakdown & Agent Performance](#15-reports-status-breakdown--agent-performance)
   - [Campaign Builder, Live Funnel & Anti-Ban Pacing](#16-campaign-builder-live-funnel--anti-ban-pacing)
   - [Multi-Tenant SaaS & Public Pages](#17-multi-tenant-saas--public-pages)
2. [Tech Stack](#2-tech-stack)
3. [Project Structure](#3-project-structure)
4. [Application Routes](#4-application-routes)
5. [Environment Variables](#5-environment-variables)
6. [Local Development & Production Build](#6-local-development--production-build)
7. [Deployment (Vercel / Static Host / Nginx)](#7-deployment-vercel--static-host--nginx)

---

## 1. Architecture & Core Concepts

```mermaid
flowchart TB
    User["Sales Agent / Admin Browser"] --> Router["React Router v6 (Lazy + Preloaded Pages)"]
    Router --> Public["Public SaaS Marketing & Auth Pages"]
    Router --> Protected["Protected CRM Shell (Layout.tsx)"]

    Protected --> RQ["TanStack Query v5 Cache (useLeads.ts)"]
    Protected --> Socket["Socket.IO Client (realtime.ts)"]
    User <--> SW["Service Worker (/sw.js) Web Push"]

    RQ <-->|"REST + Bearer JWT"| API["API Client (src/lib/api.ts -> VITE_API_URL1)"]
    Socket <-->|"notification:new / campaign:progress / wa:status"| Backend["LEAD-BACKEND (:4520)"]
    SW <-->|"VAPID Push Alerts (even when tab is closed)"| Backend
```

### 1.1 Data Fetching, Caching & Auto-Refresh
- **`src/lib/api.ts`:** Centralized REST client targeting `VITE_API_URL1`. Normalizes backend lead documents (`mapLead`), handles `401` auto-logout redirects, and exposes typed endpoints for leads, follow-ups, assignees/performance, campaigns/pacing/analytics, templates, projects, Baileys QR, and SaaS tenant operations.
- **`src/hooks/useLeads.ts`:** Wraps TanStack Query (`useQuery`, `useMutation`) with optimistic updates on lead status/edits and automatic cache invalidation across `leads`, `stats`, `followups`, `pipeline`, `reminders`, and `report` keys, plus a 30-second fallback sync (`useRealtime()`).

### 1.2 Real-Time Socket.IO & Closed-Tab Web Push
Managed across `src/lib/realtime.ts`, `src/components/layout/Layout.tsx`, and `public/sw.js`:
1. **In-App Live Events (Socket.IO):**
   - Connects with the user's JWT (`auth: { token }`) to `API_BASE`'s origin.
   - Listens to:
     - `notification:new` — Pops immediate `react-hot-toast` alerts (site visit booked, callback requested, hot lead, due follow-up) and refreshes lead/follow-up caches.
     - `campaign:progress` — Streams live `sent`, `failed`, `status` (`Running` / `Paused` / `Completed` / `Failed`), and `pausedReason` updates into `CampaignsPage`.
     - `wa:status` — Refreshes WhatsApp Baileys QR / connection state.
2. **Closed-Tab Background Alerts (Web Push + Service Worker):**
   - Registers `public/sw.js` and fetches the server's VAPID public key (`GET /api/notifications/vapid-public-key`).
   - Saves browser push subscriptions via `POST /api/notifications/subscribe` (`subscribeDeviceToWebPush`, `syncExistingPushSubscription`).
   - Clicking an OS notification wakes or opens the CRM tab and navigates directly to the alert's target route (e.g., `/followups` or `/leads`).

### 1.3 Authentication & 24-Hour Session Monitor
- Protected CRM routes use `<ProtectedRoute>` in `src/App.tsx`, checking `localStorage.getItem('token')`.
- `AppRoutes` monitors `login_time` every 15 seconds and automatically clears session keys (`token`, `user`, `tenant`, `adminName`, `login_time`, `google_connected`) and redirects to `/login?expired=true` after 24 hours (`SESSION_DURATION_MS`).

### 1.4 Dynamic Lead Scoring & Priority Views
- **`LeadsTable.tsx` & `LeadsPage.tsx`:**
  - Displays a color-coded **Lead Score badge** (`0–100`) beside each lead (`🔥` 70+, `⚡` 40–69, `❄️` <40) with a hover tooltip listing `scoreFactors` (e.g., site visit asked, budget shared, brochure requested, phone verified).
  - Includes quick **Hot / Warm / Cold** temperature filter pills alongside a **"Sort by Score"** toggle (`sortBy=score`) so sales agents always call highest-intent leads first.
  - Supports CSV/Excel bulk import & export (`ImportModal.tsx`, `ExportDropdown.tsx`, `src/components/modals/importExport.ts`).

### 1.5 Reports, Status Breakdown & Agent Performance
- **`ReportsPage.tsx`:**
  - **KPI Summary Cards:** Total Leads, New Today, Closed Won (+ Win Rate %), Lost, Today Follow-ups, Overdue Follow-ups.
  - **Active Funnel Highlights:** Dedicated cards for **Interested**, **Negotiation**, and **Visitors**.
  - **Recharts Visualizations:** `Lead Status Overview` BarChart and `Status Distribution` Donut PieChart covering all 7 statuses (`New`, `Contacted`, `Interested`, `Negotiation`, `Visitor`, `Closed`, `Lost`).
  - **Full-DB Lead Sources Breakdown:** Displays accurate counts aggregated from `/api/admin/stats/summary` across `Facebook`, `WhatsApp`, `Meta Ads`, `Manual`, `Imported`, plus any custom source.
  - **Agent Performance & Conversion Table:** Powered by `GET /api/assignees/performance`, showing each active/paused agent's assigned count, visitors, closed deals, conversion %, average first-response time, and average lead score.
  - **Smart Priority Leads (Score) Leaderboard:** Lists top-scored leads (`0–100`) with assigned agent and top scoring reasons.

### 1.6 Campaign Builder, Live Funnel & Anti-Ban Pacing
- **`CampaignsPage.tsx`:**
  - **Campaign Creator:** Pick audience segment, select text or media/advertise template with live WhatsApp bubble preview, and save as draft or send immediately.
  - **Anti-Ban Pacing Bar & Settings Modal:** Displays `sentToday / effectiveDailyCap`, Warm-Up Mode status, and delay range (`minDelayMs`–`maxDelayMs`), editable via `PUT /api/campaigns/pacing`.
  - **Auto-Pause & Resume:** If a campaign hits the daily cap, it updates live to `Paused` with `pausedReason` and shows a **Resume** button (`POST /api/campaigns/:id/resume`).
  - **Conversion Funnel Modal:** Displays `Sent → Delivered → Read (WhatsApp ✓✓) → Replied → Visit Booked` progression per campaign via `GET /api/campaigns/:id/analytics`.

### 1.7 Multi-Tenant SaaS & Public Pages
- Includes public landing, pricing, services, about, contact, and policy pages (`LandingPage.tsx`, `PricingPage.tsx`, etc.) plus tenant configuration (`TenantSettingsPage.tsx`) and super-admin management (`SuperAdminPage.tsx`).
- Note: In `src/components/layout/Layout.tsx`, the sidebar entries for `/settings` and `/saas-admin` are currently commented out in `NAV` while keeping their routes mounted in `App.tsx`.

---

## 2. Tech Stack

- **Core:** React 18, TypeScript 5.4, Vite 5 (`@vitejs/plugin-react`)
- **Routing & State:** React Router DOM v6, TanStack React Query v5
- **Charts & Tables:** Recharts 3, `react-window`, `lucide-react`
- **Real-Time:** `socket.io-client` v4 + Service Worker Web Push (`/sw.js`)
- **Data & Dates:** `date-fns`, `xlsx`, `papaparse`
- **Styling & Feedback:** Tailwind CSS v3, custom CSS (`src/styles/`), `@fontsource/nunito-sans`, `react-hot-toast`

---

## 3. Project Structure

```text
NEW_LEADS/
├── public/
│   ├── sw.js                   # Service Worker for closed-tab Web Push notifications & click navigation
│   ├── pic1.png                # Notification icon / badge asset
│   └── robots.txt
├── src/
│   ├── App.tsx                 # Route definitions, React.lazy + preloadAll(), ProtectedRoute, 24h session timer
│   ├── main.tsx                # React root mount + QueryClientProvider + Toaster
│   ├── types.ts                # Shared TypeScript interfaces (Lead, LeadFilters, FollowUp, Assignee, Project, etc.)
│   ├── lib/
│   │   ├── api.ts              # REST API client, auth helpers, lead mapper, campaign/report/AI endpoints
│   │   ├── dashboardApi.ts     # Dashboard KPI/chart endpoint helpers
│   │   ├── realtime.ts         # Socket.IO factory + Web Push VAPID registration & sync helpers
│   │   └── supabase.ts         # Optional Supabase client (configured via VITE_SUPABASE_URL / ANON_KEY)
│   ├── hooks/
│   │   └── useLeads.ts         # TanStack Query hooks for leads, mutations, follow-ups, assignees, reports
│   ├── components/
│   │   ├── layout/             # Layout.tsx (sidebar, notification bell, Web Push controls), PublicNavbar/Footer
│   │   ├── modals/             # LeadModal, FollowUpModal, SendMessageModal, CampaignModal, ImportModal, ExportDropdown, importExport.ts
│   │   ├── saas/               # SaaS signup/payment components (SignupPaymentModal)
│   │   ├── LeadsTable.tsx      # Lead list with Score badges, inline status/temperature selectors, actions
│   │   ├── FilterBar.tsx       # Search, status, source, follow-up, and date range filters
│   │   ├── StatCards.tsx       # Dashboard stat cards
│   │   ├── AssigneeSelect.tsx  # Sales agent picker / creator
│   │   ├── CustomDateTimePicker.tsx
│   │   ├── Pagination.tsx
│   │   └── Shared.tsx          # StatusBadge, SourceBadge, Avatar, ContactButtons
│   └── pages/                  # Lazy-loaded & preloaded route pages (Dashboard, LeadsPage, ReportsPage, CampaignsPage, etc.)
├── vite.config.ts              # Path alias (@ -> src), manual vendor chunk splitting, HMR config
├── vercel.json                 # SPA catch-all rewrite rule -> /
└── package.json
```

---

## 4. Application Routes

### Public & Auth Routes
- `/` or `/landing` — SaaS Landing Page (`/signup` opens signup modal)
- `/pricing`, `/plans`, `/services`, `/about`, `/contact`, `/refund-policy`, `/terms`, `/privacy`
- `/login`, `/forgot-password`, `/reset-password/:token`

### Protected CRM Routes (`Layout.tsx`)
- `/dashboard` (and `/app` redirect) — Overview KPIs & analytics
- `/leads` — Lead table, filters, Dynamic Lead Score sort, import/export, quick actions
- `/followups` — Today, overdue, upcoming, and resolved follow-ups prioritized by score
- `/pipeline` — Stage-wise Kanban pipeline view
- `/reports` — Status overview charts, source breakdown, Agent Performance & Conversion, Smart Priority Leads
- `/campaigns` — WhatsApp broadcast campaigns, Anti-Ban Pacing controls, and Live Funnel Analytics
- `/projects` — Project knowledge base, unit types, photos, and PDF brochure previews
- `/template` — WhatsApp text & media/advertise template builder
- `/LeadInterestdetails` — Hot / Warm / Cold lead intent breakdown
- `/whatsapp-connect` — Live Baileys WhatsApp QR scanner & session management
- `/settings` — Tenant settings & integrations
- `/saas-admin` — Super Admin plans & tenant management

---

## 5. Environment Variables

Create a `.env` file in the root of `NEW_LEADS`:

```env
# Required: Backend API base URL (including /api prefix if routes are mounted under /api)
VITE_API_URL1=https://api.sharesampatti.com/api

# Optional (only if using Supabase client features in src/lib/supabase.ts)
VITE_SUPABASE_URL=
VITE_SUPABASE_ANON_KEY=
```

> **Note on Socket.IO origin:** `src/lib/realtime.ts` automatically extracts `.origin` from `VITE_API_URL1` (e.g., `https://api.sharesampatti.com`) so WebSockets connect to the server root cleanly.

---

## 6. Local Development & Production Build

```bash
# 1. Install dependencies
npm install

# 2. Start Vite dev server (accessible on local network via --host)
npm run dev

# 3. TypeScript check
npx tsc --noEmit

# 4. Build optimized production bundle -> dist/
npm run build

# 5. Preview production bundle locally
npm run preview
```

### Code Splitting (`vite.config.ts`)
Production builds automatically split vendor bundles into dedicated chunks for faster caching:
- `react-vendor` (`react`, `react-dom`, `react-router-dom`)
- `query-vendor` (`@tanstack/react-query`)
- `date-vendor` (`date-fns`)
- `xlsx-vendor` (`xlsx`)
- `icons` (`lucide-react`)

---

## 7. Deployment (Vercel / Static Host / Nginx)

- **Vercel:** `vercel.json` is preconfigured with `{ "rewrites": [{ "source": "/(.*)", "destination": "/" }] }` so deep links like `/leads` or `/reports` resolve cleanly on browser refresh.
- **Nginx (VPS Static Hosting):** Build with `npm run build`, serve `dist/`, and configure `try_files $uri $uri/ /index.html;` so React Router handles client-side routes. Ensure HTTPS is active so the Service Worker (`/sw.js`) and Web Push notifications work across browsers.
