# ShareAPlate

**One community. Countless shared meals.**

ShareAPlate is a full-stack surplus food redistribution platform that connects food donors (restaurants, hotels, hostels, wedding venues, college canteens, supermarkets, and food retailers) with verified NGOs and community food distribution organizations to safely discover, match, allocate, collect, and verify surplus food deliveries.

---

## Problem Statement

Large quantities of edible cooked meals and packaged groceries go unutilized every day across food service establishments, events, and retail supply chains, while nearby community kitchens and charitable organizations face recurring shortages. Existing redistribution efforts suffer from three core gaps:

1. **Discoverability & Timing**: Cooked surplus has a short safe consumption window and spoils without rapid coordination.
2. **Trust & Food Safety Verification**: Recipients need verified donor details, preparation/expiry timestamps, storage conditions, and clear handling accountability before accepting food.
3. **Demand & Quantity Mismatches**: Large donations often exceed a single shelter's capacity, requiring distance-aware matching and split allocation across multiple verified NGOs without oversubscription.

ShareAPlate solves this with deterministic Donor–NGO matching, food safety eligibility gates, transaction-safe partial split allocation, and end-to-end delivery confirmation.

---

## ShareAPlate Features

- **Public Social-Impact Landing Page**: Highlights the food waste challenge, 4-step redistribution workflow, donor/NGO benefits, food safety commitment, and verified platform impact counters (`impact_records`).
- **Role-Based Authentication & Authorization (`DONOR`, `NGO`, `ADMIN`)**:
  - Email/password registration, login, logout, password recovery, email confirmation with **Resend Verification**, and persistent sessions via Supabase Auth.
  - Self-registration supports `DONOR` and `NGO` only; `ADMIN` roles cannot be self-assigned and are provisioned strictly via SQL.
  - Row Level Security (RLS) restricts private organization contacts, verification documents, and write operations to authorized owners, counterparties, or admins.
  - Unverified NGOs (`PENDING` or `REJECTED`) are blocked from requesting or accepting donations until verified by an administrator.
- **Dual-Category Donation Creation & Food Safety Validation**:
  - **Type A — Cooked Surplus Food**: Title, category, servings, optional kg weight, preparation timestamp, safe consumption deadline, storage condition, dietary type, allergen declaration, photo upload, pickup window, and mandatory handling declaration.
  - **Type B — Packaged Food & Groceries**: Product name, category, quantity & unit (`kg`, `grams`, `litres`, `packets`, `boxes`), manufacturing & expiry/best-before dates, packaging integrity checks (blocks `OPENED` / `DAMAGED`), and storage requirements.
  - Automated safety gates exclude expired food, inadequate storage (e.g., unrefrigerated cooked food), or admin-flagged listings, and display clear safety disclaimers across dashboards.
- **Deterministic 100-Point Smart Donation Matching Engine**:
  - **40%** NGO requirement compatibility (food category, cooked/packaged type, dietary/allergen constraints, and remaining unfilled demand)
  - **35%** Food quantity compatibility (prioritizes fulfilling NGO demand without oversubscribing, recommending partial allocation quantities where appropriate)
  - **25%** Geographic proximity (Haversine great-circle distance in km with collection-radius eligibility)
  - Explains every match with per-factor score breakdowns and excludes unverified NGOs, expired/unsafe listings, and mismatched pickup windows.
- **Transaction-Safe Partial Split Allocation**:
  - Donors can allocate portions of a single donation across multiple verified NGOs (e.g., 60 meals to NGO A and 40 meals to NGO B from 100 available meals) backed by PostgreSQL `FOR UPDATE` row locking (`allocate_donation_request` and `allocate_donation_direct` RPCs).
- **End-to-End Donation & Pickup Lifecycle**:
  - Tracks `AVAILABLE` → `REQUESTED` → `ACCEPTED` → `PICKUP_SCHEDULED` → `COLLECTED` → `DELIVERED` / `COMPLETED` (plus `REJECTED`, `CANCELLED`, `EXPIRED`) with an audit trail in `donation_status_history`.
- **Interactive Maps & Geolocation**:
  - Leaflet + OpenStreetMap coordinate picker, donor/NGO markers, non-blocking browser geolocation, and radius filtering (`2 km`, `5 km`, `10 km`, `20 km`, `50 km`).
- **Impact & Analytics Dashboard (Recharts)**:
  - Distinguishes **verified deliveries** (counted only after NGO receipt confirmation) from in-transit allocations, with category breakdowns and monthly trend charts.
- **In-App Notifications + Supabase Realtime**:
  - Real-time updates on donations, requests, allocations, pickup schedules, delivery confirmations, and NGO verification decisions.

---

## Technology Stack

- **Frontend**: React 18, Vite 5, TypeScript, Tailwind CSS, React Router v6, Lucide React
- **Maps**: Leaflet, `react-leaflet`, OpenStreetMap
- **Charts**: Recharts
- **Backend & Database**: Supabase (PostgreSQL, Supabase Auth, Row Level Security, Realtime, Storage buckets, PL/pgSQL `SECURITY DEFINER` RPCs)
- **Testing**: Vitest, React Testing Library, `jsdom`
- **Deployment**: Vercel (`vercel.json` SPA rewrites)

---

## Local Setup Instructions

### Prerequisites
- Node.js 18+ and npm
- A Supabase project (for Auth, PostgreSQL database, and Storage)

### Installation & Development

1. Clone the repository and install dependencies:
   ```bash
   git clone <your-github-repo-url>
   cd ShareAPlate
   npm install
   ```

2. Create `.env.local` from the template:
   ```bash
   cp .env.example .env.local
   ```
   On Windows PowerShell:
   ```powershell
   Copy-Item .env.example .env.local
   ```

3. Fill in your **public** Supabase project URL and anon/publishable key in `.env.local`:
   ```env
   VITE_SUPABASE_URL=https://your-project-id.supabase.co
   VITE_SUPABASE_ANON_KEY=your-supabase-anon-or-publishable-key
   ```
   > Never commit `.env`, `.env.local`, `service_role` keys, database passwords, or SMTP/API secrets.

4. Start the local dev server:
   ```bash
   npm run dev
   ```

5. Run production build and test suite:
   ```bash
   npm run build
   npm test
   ```

---

## Supabase Configuration Instructions

1. Create a project in [Supabase](https://supabase.com/).
2. Open **SQL Editor** in your Supabase Dashboard and execute the migrations in exact order:
   1. [`supabase/migrations/001_initial_schema.sql`](supabase/migrations/001_initial_schema.sql) — creates all 12 tables (`profiles`, `organizations`, `organization_verifications`, `donations`, `donation_images`, `ngo_requirements`, `donation_requests`, `donation_allocations`, `pickup_schedules`, `donation_status_history`, `notifications`, `impact_records`), triggers, RLS policies, Storage buckets (`food-images`, `verification-docs`), Realtime publications, and RPC functions.
   2. [`supabase/migrations/002_grant_permissions.sql`](supabase/migrations/002_grant_permissions.sql) — applies least-privilege `authenticated` and public `impact_records` table/function grants while keeping RLS strictly enforced.
3. **Authentication & Redirect URLs**:
   - Under **Authentication → URL Configuration**:
     - Set **Site URL** to your frontend origin (e.g., `http://localhost:5173` locally, or your Vercel URL in production).
     - Add `http://localhost:5173/login`, `http://localhost:5173/reset-password`, and your production `/login` and `/reset-password` URLs to **Redirect URLs**.
   - Keep **Confirm email** enabled in **Authentication → Providers → Email** for production security. Upon confirmation + sign-in, deferred organization setup completes automatically.
   - *(Optional)* Configure **Custom SMTP** under **Project Settings → Authentication → SMTP Settings** if testing with multiple accounts, as Supabase's built-in email service limits delivery to 2 emails/hour.
4. **Provisioning an Administrator Account**:
   - Register or create the admin user in **Authentication → Users**, then run in SQL Editor:
     ```sql
     UPDATE public.profiles SET role = 'ADMIN' WHERE email = 'your-admin@domain.com';
     ```
5. **Sample Demo Reference**:
   - Review [`supabase/seed.sql`](supabase/seed.sql) for notes on inserting sample demonstration records.

---

## Deployment (Vercel)

1. Push the repository to GitHub (confirming `.env.local`, `node_modules/`, and `dist/` are excluded).
2. Import the repository in [Vercel](https://vercel.com/).
3. Configure Framework Preset as **Vite** (`npm run build`, output directory `dist`). `vercel.json` is already configured for client-side React Router routes.
4. Add environment variables in Vercel Project Settings:
   - `VITE_SUPABASE_URL` = `https://your-project-id.supabase.co`
   - `VITE_SUPABASE_ANON_KEY` = `your-supabase-anon-or-publishable-key`
5. Add your deployed Vercel `/login` and `/reset-password` URLs to Supabase **Redirect URLs**.

---

## Current Limitations & Future Scope

### Current Limitations
- **Live Supabase Dependency**: Authentication, organization setup, and donation transactions require valid `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` credentials and executed SQL migrations.
- **Built-In Email Rate Limits**: Without Custom SMTP configured in Supabase, confirmation and recovery emails are subject to Supabase's built-in mailer rate limits (2 emails/hour).
- **Deferred NGO Document Upload Under Email Confirmation**: When email confirmation is enabled, file uploads to the private `verification-docs` storage bucket require an authenticated session, so NGOs attach or re-upload verification files from **NGO Portal → Organization Profile** after confirming their email.
- **Food Safety Assessment**: *Availability does not guarantee food safety. Recipient organizations must inspect and independently assess food before accepting and distributing it.*

### Future Scope
- Scheduled PostgreSQL/Edge Function job (`pg_cron`) to automatically mark overdue donations as `EXPIRED` and notify donors.
- Volunteer driver/logistics dispatch tracking and route optimization between donor and NGO coordinates.
- Automated OCR/document verification helpers for NGO registration certificates and cold-chain temperature logging.
- Transactional email/SMS/WhatsApp webhook notifications for urgent short-expiry cooked meals.
