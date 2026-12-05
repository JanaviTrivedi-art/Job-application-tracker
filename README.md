# Pathway — Job Application Tracker

Pathway is a responsive job-search dashboard built with the Next.js App Router, TypeScript, Tailwind CSS, Supabase Auth, Supabase PostgreSQL, and private Supabase Storage. Track applications across six stages, interviews, tasks, contacts, and follow-ups; search and sort your own records; and import or export CSV files.

## Configure Supabase

1. Create a Supabase project.
2. Copy `.env.example` to `.env.local`.
3. In Supabase **Project Settings → API** (or the **Connect** dialog), copy the Project URL and the anon/publishable key into `.env.local`:

   ```env
   NEXT_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=YOUR_SUPABASE_ANON_OR_PUBLISHABLE_KEY
   ```

   These are the public project URL and client key; do not put a service-role key or database password in the app.
4. Open Supabase **SQL Editor** and run both migrations in `supabase/migrations` in timestamp order. The newer workflow migration creates owner-protected task, contact, and attachment records, expands the application stages, and configures a private PDF Storage bucket with owner-only policies.
5. In **Authentication → URL Configuration**, set the local Site URL to `http://localhost:3000` and add `http://localhost:3000/auth/callback` to the allowed redirect URLs.

The migrations create the applications, interviews, tasks, contacts, and attachment tables and enable owner-only Row Level Security. Resume and cover-letter uploads are private PDFs up to 10 MB. The app does not connect to a real project until valid environment values are configured and the migrations have run.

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

Use **Add application** or **Add from job listing URL** to create a record; the edit and delete controls to manage it; click a company to open its details, interviews, tasks, contacts, and private attachments; and use the search, stage, and date-order controls to narrow the list. CSV import validates the exported column format and reports row errors before inserting; CSV export includes the currently filtered results. The dashboard shows application totals by stage, the six-week application trend, and upcoming/overdue tasks.
