# Pathway — Job Application Tracker

Pathway is a responsive job-search dashboard built with the Next.js App Router, TypeScript, Tailwind CSS, Supabase Auth, and Supabase PostgreSQL. Track applications, interviews, and follow-ups; search and sort your own records; and export filtered results to CSV.

## Configure Supabase

1. Create a Supabase project.
2. Copy `.env.example` to `.env.local`.
3. In Supabase **Project Settings → API** (or the **Connect** dialog), copy the Project URL and the anon/publishable key into `.env.local`:

   ```env
   NEXT_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=YOUR_SUPABASE_ANON_OR_PUBLISHABLE_KEY
   ```

   These are the public project URL and client key; do not put a service-role key or database password in the app.
4. Open Supabase **SQL Editor**, paste and run `supabase/migrations/20261202190000_create_applications.sql`.
5. In **Authentication → URL Configuration**, set the local Site URL to `http://localhost:3000` and add `http://localhost:3000/auth/callback` to the allowed redirect URLs.

The migration creates the applications and interviews tables and enables owner-only Row Level Security. The app does not connect to a real project until valid environment values are configured and the migration has run.

If the earlier localStorage-based dashboard has saved records in this browser, the signed-in dashboard offers an explicit import into the current account and keeps the original browser copy.

## Run locally

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000), create an account, and confirm the email if Supabase requests it. Without credentials, protected routes redirect to a setup message on the sign-in page.

## Check the project

```bash
npm run lint
npx tsc --noEmit
npm run build
```

Use **Add application** to create a record; the edit and delete controls to manage it; click a company to open its details and interview history; and use the search, status, and date-order controls to narrow the list. CSV export includes the currently filtered results.
