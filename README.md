# Goodthings & Pathway

<p align="center">
  <strong>Goodthings is a thoughtful grocery list and pantry manager.</strong><br />
  Keep track of what you have, what’s running low, and what to pick up next.
</p>

Start the app with `npm run dev` and visit [http://localhost:3000](http://localhost:3000). Goodthings runs without an account or external services; pantry and grocery data is saved in this browser’s local storage. Use **Reset demo** to restore the sample kitchen.

The existing **Pathway** job application tracker remains available at `/applications`. Its sign-in and signup routes continue to use Supabase as described below.

## Goodthings screenshots

| Overview | Pantry | Grocery list |
| --- | --- | --- |
| ![Goodthings overview](public/images/goodthings-overview.jpeg) | ![Goodthings pantry](public/images/goodthings-pantry.jpeg) | ![Goodthings grocery list](public/images/goodthings-grocery-list.png) |

## Pathway — Job Application Tracker

<p align="center">
  <strong>A calmer, clearer way to manage your job search.</strong><br />
  Track every opportunity, next step, interview, and follow-up in one place.
</p>

<p align="center">
  <a href="https://job-application-tracker-dun-five.vercel.app">Live app</a>
  ·
  <a href="https://github.com/JanaviTrivedi-art/Job-application-tracker">Source code</a>
</p>

<p align="center">
  <img alt="Next.js 16" src="https://img.shields.io/badge/Next.js-16-111827?logo=nextdotjs" />
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white" />
  <img alt="Tailwind CSS 4" src="https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?logo=tailwindcss&logoColor=white" />
  <img alt="Supabase" src="https://img.shields.io/badge/Supabase-Auth_%26_Postgres-3FCF8E?logo=supabase&logoColor=white" />
</p>

Pathway is a responsive, full-stack tracker for organizing applications from saved listing to final outcome. It uses the existing Next.js App Router, TypeScript, Tailwind CSS, Supabase Auth, PostgreSQL, and private Supabase Storage.

## Screenshots

![1. Dashboard overview](public/images/01-dashboard-overview.jpg)

*Dashboard overview.*

![2. Add application form](public/images/02-add-application-form.jpg)

*Add an application.*

![3. Dashboard with two applications](public/images/03-dashboard-two-applications.jpg)

*Dashboard with two applications.*

![4. Applications table and pipeline](public/images/04-applications-table-and-pipeline.jpg)

*Applications list and pipeline overview.*

![5. Status filter open](public/images/05-status-filter.jpg)

*Application status filter.*

## What you can do

- **Manage your pipeline:** create, edit, search, filter, sort, and delete applications across Saved, Applied, Assessment, Interview, Offer, and Rejected stages.
- **Stay on top of next steps:** record interviews, create due-dated tasks, and review overdue and upcoming reminders.
- **Keep context together:** save job descriptions, notes, recruiter contacts, follow-up dates, and interview details with each application.
- **Keep documents private:** attach PDF resumes and cover letters (up to 10 MB) to an application.
- **Move data in and out:** import CSV files with row validation and export the currently filtered application list.
- **See your progress:** review stage totals and a six-week application activity summary.
- **Use it anywhere:** responsive dashboard layout for desktop and mobile.

## Tech stack

| Area | Tools |
| --- | --- |
| Application | Next.js App Router, React, TypeScript |
| Styling | Tailwind CSS |
| Authentication | Supabase Auth |
| Database | Supabase PostgreSQL with Row Level Security |
| Documents | Private Supabase Storage bucket with owner-only policies |

## Run locally

### 1. Install dependencies

```bash
npm ci
```

### 2. Configure Supabase

Create a Supabase project, then copy `.env.example` to **the project root** as `.env.local` and add your project URL and public anon/publishable key:

```env
NEXT_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=YOUR_SUPABASE_ANON_OR_PUBLISHABLE_KEY
```

Use only the public client key here. Never put a service-role key or database password in frontend configuration. Keep `.env.local` private; it is ignored by Git.

### 3. Create the database and storage policies

In the Supabase SQL Editor, run the files in `supabase/migrations` in timestamp order:

1. `20261202190000_create_applications.sql`
2. `20261205120000_application_workflow_features.sql`

The migrations create the application and interview tables, add workflow stages, tasks, contacts, and document metadata, enable owner-only Row Level Security, and configure the private PDF bucket and its access policies.

### 4. Configure the authentication callback

In Supabase **Authentication → URL Configuration**:

- Set the local Site URL to `http://localhost:3000`.
- Add `http://localhost:3000/auth/callback` to the allowed redirect URLs.

### 5. Start the app

```bash
npm run dev
```

Visit [http://localhost:3000](http://localhost:3000), create an account, and confirm the email if prompted. The live app also requires a configured Supabase project and the migrations above.

## Useful commands

```bash
npm run lint
npx tsc --noEmit
npm run build
```

## Security notes

- Authentication is handled by Supabase Auth.
- Application, interview, task, contact, and attachment metadata is scoped to the signed-in user with database RLS policies.
- Uploaded files are stored in a private bucket. Access is limited to the owning user and application; downloads use short-lived signed links.
- The browser uses only the public Supabase URL and anon/publishable key. Never expose a service-role key or database password.

## Repository structure

```text
src/
  app/                 App Router pages and authentication callback
  components/          Dashboard and sign-in/sign-up UI
  lib/                 Application, CSV, and Supabase helpers
supabase/
  migrations/          Database schema and row/storage access policies
```

---

Built as Pathway, a focused companion for the job-search journey.
