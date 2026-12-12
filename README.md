# Simpliskool

**Simplifying school management.** A product of Dream Savvy Solutions.

Next.js 14 (App Router, TypeScript, Tailwind) + Supabase (Postgres, row-level security, email one-time-code login).

## What's in this foundation

- Database schema for Release 1 with row-level security: every school's data is isolated (`supabase/migrations/0001_foundation.sql`)
- Email one-time-code sign-in (no passwords)
- School onboarding: the signed-in user creates a school and becomes its owner; a default Nigerian grading scale is added
- Role-based homes: `/admin` (owner, admin, bursar), `/teacher`, `/parent`, `/student`
- School chooser at `/dashboard` for people in more than one school or role
- Public school website on each school's subdomain (`brightfuture.simpliskool.com`) with an admissions form
- Simpliskool landing page

## Setup

1. **Supabase**
   - Create a project at supabase.com.
   - Run each file in `supabase/migrations/` **in order, one at a time**: open it, copy **all of its contents**, paste into **SQL Editor → New query** and click **Run**.
     - `0001_foundation.sql`
     - `0002_principal_role.sql` (run it on its own before 0003)
     - `0003_signin_and_principal.sql`
     - `0004_school_colours.sql` (each school picks 0–2 colours from the 20-colour palette)
     - `0005_dashboards.sql` (the numbers on each portal home page)
     - `0006_admin_setup.sql` (sessions and terms, staff list, PIN slips)
     - `0007_attendance_notifications.sql` (school-wide attendance, absence emails)
     - `0009_school_settings.sql` (motto, principal's name, logo storage)
     - `0010_fees.sql` (fee setup, invoices, payments, receipts, defaulters)
     - `0011_results.sql` (score entry, broadsheet, comments, report cards)
     - `0008_grants.sql` (permissions for the app)
     - `0012_timetable_announcements.sql` (timetable, announcements, mark split, approving results). From this file on, each file sets its own permissions, so 0008 doesn't need running again.
     - `0013_school_admin.sql` (admissions, parents, staff attendance, lesson notes, payroll, website editor, grading scale, payout account)
     - `0014_payments_sms_schedule.sql` (online fee payments, SMS settings, scheduled announcements; also switches on pg_cron to release scheduled announcements every minute)
     - `0015_teaching.sql` (homework and marking, question bank, CBT tests, AI assistant allowance, My classes; private "learning" file storage)
     - `0016_family.sql` (parents report absences in advance, excused absences, everyone's email/text choices, teachers' names for families)
     - `0017_groups.sql` (school groups: one proprietor, several branches, group team)
     - `0018_platform.sql` (Dream Savvy back office at /super: team and two-step sign-in, read-only view as a school, new school checks before online payments, support requests, notices, SMS credit and sender names, refunds, audit log, platform settings)
     - `0019_demo.sql` (the public demo school: Bright Future Academy, Lekki and Ajah, with made-up data, rebuilt every night)
     - `0020_hardening.sql` (owners can't change Simpliskool-only school settings such as the demo marker; people can't change the email or phone on their profile)
     - `0021_data_protection.sql` (Nigeria Data Protection Act: agreement and notice records, privacy requests, school deletion requests, the breach register, erasing a former student)
     - `0022_pilot_measures.sql` (pilot measures: in-app feedback, baseline and end surveys, student record completeness, support reply times and per-school usage for the back office)
     - `0023_staff_self_clock.sql` (staff clock themselves in and out from the school premises: school location, allowed distance and closing time; refused tries kept as flags; official duty requests)
     - `0024_enquiries.sql` (messages from the website's Book a demo page; server-only, read in the back office under Enquiries and demos)
   - **Authentication → Sign In / Providers → Email**: keep Email enabled.
   - **Authentication → URL Configuration**: set the Site URL to `https://simpliskool.com` and add these Redirect URLs: `http://localhost:3000/auth/callback` and `https://simpliskool.com/auth/callback` (plus your Vercel preview URL + `/auth/callback`).
   - Sign-in works with Supabase's default email: users click the link in the email. Open it in the same browser you requested it from.
   - Optional: to show a 6-digit code instead, add `{{ .Token }}` to the *Magic Link* and *Confirm signup* templates under **Authentication → Emails → Templates**.
   - Before the pilot: connect Resend under **Authentication → Emails → SMTP Settings** (host `smtp.resend.com`, port 465, username `resend`, password = your Resend API key, sender `enquiries@simpliskool.com`). Without custom SMTP, Supabase only emails members of your Supabase organization, with a low hourly limit.
   - **Phone sign-in**: under **Authentication → Sign In / Providers → Phone**, turn Phone on and connect an SMS provider (Twilio, MessageBird, Vonage or Textlocal; for Termii use the built-in *Send SMS* hook: in **Authentication → Hooks**, add a **Send SMS** hook of type HTTPS with URL `https://simpliskool.com/api/auth/sms-hook`, generate a secret, and put it in Vercel as `SUPABASE_SMS_HOOK_SECRET`; set **SMS OTP Expiry** to 600 seconds). Until then the Phone tab tells people to use email.
   - **Student PIN sign-in** needs `SUPABASE_SERVICE_ROLE_KEY` set on the server (Vercel). Students get their PIN from the school (admin, principal or class teacher resets it); 5 wrong PINs lock the account for 15 minutes.
2. **Environment**: copy `.env.example` to `.env.local` and fill in the Supabase URL, anon key and service role key.
3. **Run locally**
   ```bash
   npm install
   npm run dev
   ```
   Open http://localhost:3000. School websites work locally at `http://<slug>.localhost:3000`.
4. **Deploy on Vercel**: import the GitHub repo, add the same environment variables, and add the domains `simpliskool.com` and `*.simpliskool.com` (see the wildcard note in the PRD: delegate `_acme-challenge` to Vercel and keep DNS on Cloudflare).

## Making someone a platform admin

```sql
insert into public.platform_admins (user_id)
select id from public.profiles where email = 'you@example.com';
```

## Roles

| Role | Home | Can do |
| --- | --- | --- |
| owner, admin | /admin | Everything in their school |
| principal | /admin | Academics, staff, lesson notes and student PINs; not school settings or money |
| bursar | /admin | Fees and payments |
| teacher | /teacher | Attendance and scores for their classes and subjects |
| parent | /parent | Their own children's records, released results and fees |
| student | /student | Their own records |

## Email (absence emails and register reminders)

1. Create a free account at [resend.com](https://resend.com) and add the domain `simpliskool.com` under **Domains**. Add the DNS records it shows at your domain registrar and wait until it says *Verified*.
2. Create an API key and add these to Vercel (Project → Settings → Environment Variables), then redeploy:
   - `RESEND_API_KEY` = the key
   - `EMAIL_FROM_ADDRESS` = `notifications@simpliskool.com`
   - `NEXT_PUBLIC_SITE_URL` = `https://simpliskool.com`
3. Until this is done, attendance works as normal and the attendance page says emails aren't switched on yet.

Run `0007_attendance_notifications.sql` in Supabase before using the attendance page.

## Online fee payments (Paystack)

1. Vercel → Environment Variables: `PAYSTACK_SECRET_KEY` (start with the test key `sk_test_...`; switch to `sk_live_...` when ready).
2. Paystack → Settings → API Keys & Webhooks → Webhook URL: `https://www.simpliskool.com/api/paystack/webhook`.
3. Each school owner opens **Settings → Online fee payments**, picks the bank and enters the account number. Simpliskool checks the name with the bank and creates a Paystack subaccount, so parents' payments go straight to the school. The school bears Paystack's charge; `PLATFORM_FEE_PERCENT` (default 0) is Simpliskool's share.

Payments are recorded when the parent comes back from Paystack or when the webhook arrives, whichever is first (never twice), with a receipt number, email and (if on) a text.

## SMS (Termii)

Vercel: `TERMII_API_KEY`, `TERMII_SENDER_ID` (your approved sender name, e.g. `Simpliskool`), optionally `TERMII_BASE_URL` (the base URL in your Termii dashboard; default `https://v3.api.termii.com`) and `TERMII_CHANNEL` (`generic`, or `dnd` once Termii approves it, to reach numbers on Do-Not-Disturb). Each school switches SMS on under **Settings → SMS to parents** (off by default because texts cost money): absences, fee reminders, payment receipts, and announcements when ticked.

## Scheduled announcements

Admins can schedule an announcement for later. It stays hidden until then. With pg_cron (switched on by 0014), the database releases it on the minute; the app also releases due ones whenever someone opens Simpliskool, and a daily Vercel Cron job (`vercel.json`, needs `CRON_SECRET`) catches anything left. Emails and texts go out when it's released.

For exact-time emails and texts on schools that are quiet at night, you can also have Supabase call the app every 5 minutes (Database → Extensions: enable `pg_net`, then run once, with your secret):

```sql
select cron.schedule('simpliskool-dispatch', '*/5 * * * *',
  $$select net.http_get('https://www.simpliskool.com/api/cron/dispatch', headers := '{"Authorization": "Bearer YOUR_CRON_SECRET"}'::jsonb)$$);
```

## AI comment suggestions and the AI assistant (optional)

Add `ANTHROPIC_API_KEY` (from console.anthropic.com) in Vercel and redeploy. Teachers and the principal then get **Suggest with AI** on report card comments; only the student's first name and results are sent. Without the key, the button fills in a starting comment built from the scores. With it, teachers also get the AI teaching assistant (lesson notes, quiz questions for the bank, simpler explanations, homework ideas), up to `AI_TEACHER_MONTHLY_LIMIT` requests each a month (default 200).

## Dream Savvy back office (/super)

1. Run `0018_platform.sql`.
2. In Vercel add `SUPER_ADMIN_EMAILS` (your sign-in email; comma-separate several) and, optionally, `SUPPORT_EMAIL` (where schools' help requests and new payout accounts are emailed). `PLATFORM_SECRET` (any long random text) is optional: it signs two-step cookies and encrypts authenticator secrets; without it the service role key is used.
3. Sign in, open `/super`, and set up two-step sign-in with an authenticator app.

Team members only see a school by "viewing" it: read only, time-limited, written to the audit log, and the owner is emailed. The database refuses any change made while viewing. Schools that already had online payments when 0018 ran stay approved; any new or changed payout account pauses online payment until someone approves it under New school checks.

## Book a demo (/contact)

Every "Book a demo" button on the marketing site goes to `/contact`: WhatsApp, call and email cards, plus a form. Form messages are saved in `enquiries` (needs `0024`), emailed to `SUPPORT_EMAIL` with the visitor as reply-to, and followed up in the back office under **Enquiries and demos** (support, business development and super admins). A hidden spam-trap field and a limit of five messages an hour per sender protect it.

The NDPC registration badge (`src/components/NdpcBadge.tsx`) reads its number and end date from `NDPC_REGISTRATION` in `src/lib/legal.ts` and hides itself after the end date. Update both when the registration is renewed.

The marketing video is `public/media/simpliskool-promo.mp4` with its cover `public/media/simpliskool-promo-cover.jpg`; it only downloads when someone presses play.

## Internal demo (/demo)

`/demo` is for our own sales walkthroughs. It isn't linked from the public site and asks search engines not to list it. It lets you show Simpliskool as a school owner, proprietor (two branches), principal, bursar, teacher, parent or student, without signing up. The school's own website is at `demo.simpliskool.com`.

- Run `0019_demo.sql`. The first visit to /demo builds the demo (about 10 seconds); after that it is rebuilt every night at midnight Lagos time (Vercel Cron, `/api/cron/demo-reset`, needs `CRON_SECRET`), or from the back office: Platform settings → Reset the demo now.
- Demo people sign in with addresses on `demo.simpliskool.com`. While they're in the demo, emails, texts, online payments, new sign-ins, payout accounts, help requests and refund requests are switched off, and the demo schools are left out of the back office's figures.

## Data protection (Nigeria Data Protection Act 2023)

- Public pages: `/privacy`, `/terms` and `/dpa` (data processing agreement). The wording lives in `src/app/privacy`, `src/app/terms` and `src/app/dpa`; shared details (company, contact email, the list of outside services) are in `src/lib/legal.ts`.
- When the terms or the agreement change, change `LEGAL_VERSION` in `src/lib/legal.ts`. Owners are then asked to accept the new version, and parents see the privacy notice again.
- School owners agree when they create a school, or in Admin → Data protection. Every acceptance is recorded with its date and version.
- Admin → Data protection: privacy requests from parents (with replies by email), download all school data as one Excel file, NDPC registration reminder, and asking for the school to be deleted (30 days' notice, can be cancelled).
- A former student's personal details can be erased from their page (owner only); marks and payments stay as "Former student".
- Back office → Data protection (super admins): schools waiting to be deleted (deletes records, files and unused sign-ins), and the breach register with the 72-hour NDPC clock.

## Measuring the pilot

- **Feedback button.** Every signed-in school user sees a "Feedback" button at the bottom right. They pick a kind (problem, idea, hard to use, like), write a message and can add a 1–5 rating. Each person can send up to 10 a day. Problems are also emailed to `SUPPORT_EMAIL`. The team reads and closes them at `/super/feedback`.
- **Surveys.** The baseline survey shows on the home page for a school's first 30 days (change this under `/super/pilot`). Leaders give hours per month on registers, report cards, fees, parent messages and admin; teachers and parents answer a few short questions. Turn on the end survey under `/super/pilot` near the end of the pilot. "Not now" hides the card for 3 days. Demo schools never see surveys.
- **Pilot measures (`/super/pilot`).** Per school: families joined, teachers active weekly, register days, student records complete, notices opened, fees paid online, help requests, first reply time and survey counts. Support reply times are counted in working hours (Mon–Fri, 8am–5pm Lagos time). Downloads (usage, efficiency, satisfaction, all answers) use the same columns as the pilot readiness scorecard, so they paste straight in.
- **Record completeness.** Each school's back-office page (Usage tab) shows how many student records are complete (class, date of birth, admission number, gender, a parent with a phone or email) and what is missing.

## Tooltips

Small "?" buttons beside labels, cards and panels explain things in plain words. They open on hover, keyboard focus or tap, close with Escape or a tap elsewhere, and open towards whichever side has room so they stay on screen on phones. Use `<Tip>` or `<TipLabel>` from `src/components/Tip.tsx`; `StatCard` and `Panel` take a `tip` prop. Never put a `Tip` inside a `<label>`.

## Phones and installing the app

- **Teachers** get app-style bottom tabs on phones: Home, Register, Scores, Homework and More (the full menu, account and help). On a computer they keep the sidebar. Parents and students already had bottom tabs.
- **Installing.** `src/app/manifest.ts` lets every role install Simpliskool on a phone. It opens full screen on `/dashboard`, which sends each person to their own home page. On Android a card offers "Install app" when Chrome allows it; on iPhone the card shows the Safari steps (Share, then Add to Home Screen). The card hides for good once dismissed or installed. Icons are in `public/app-icon-*.png`.

## Staff clock-in

- Teachers, principals, admins and bursars clock themselves in and out from the "My attendance today" card on their home page. The phone sends its location and `self_clock()` checks it on the server: more than the school's allowed distance from its pin, or a location less accurate than 100 m, is refused. The time is the server's.
- Every refused try is saved in `staff_clock_attempts` and shown to the principal as a flag with a map link. Late (after the late time), Left early (before the closing time) and Didn't clock out are flagged too, daily and in the monthly summary and download.
- "I'm on official duty": staff send a note; the principal approves or declines on the Staff attendance page.
- The principal can mark absent, on leave or official duty, but can't clock anyone in or out, and can't mark someone absent or on leave once they've clocked in.
- Only the school owner can set the school's location (stand at school and press "Use my current location"), allowed distance (30–1000 m, default 100), late time and closing time. The database refuses changes to these from anyone else.
- In the demo school there are no real premises, so everyone counts as at school.

## Deleting a school

The owner deletes the school from **Settings → Delete this school** (also on Data protection), typing the school's name to confirm. Everything keeps working for 30 days and the owner can cancel. On the day, the daily job (`/api/cron/dispatch`) deletes the school and everything about it — students, parents, staff, results, fees, files, the school website, and sign-ins nobody else uses — then emails the owners and `SUPPORT_EMAIL`. Demo schools are never deleted. A super admin can still delete early from the back office once the date has passed.

## Invites and signing in

- When a school adds a parent or staff member it can give a phone number, an email or both, and chooses how to send the invite: **email**, **text message** or **email and text** (each one the person has). Texts use the school's SMS credit. The same choice is on "Invite all", each parent's row, "Resend invite" for staff, and the end of the Excel import.
- Both the phone and the email are put on the person's sign-in (`ensureSignIns` in `src/lib/people.ts`), so a code to either reaches the same account. If the number or email already belonged to an empty account (someone tried signing in before the school added them), that account is reused or removed.
- Someone who belongs to just one school goes straight to their home page after signing in, even on a new device (`/dashboard/enter`).
