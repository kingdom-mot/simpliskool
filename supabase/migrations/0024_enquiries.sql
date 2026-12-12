-- 0024: Enquiries from the website's "Book a demo" page.
-- Safe to run more than once. Run after 0023. Paste this file on its own into an empty SQL editor tab.
--
-- Anyone can send one from simpliskool.com/contact. They are saved here (only the server can write them),
-- emailed to the team, and read and followed up in the back office under Enquiries.

create table if not exists public.enquiries (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  name text not null check (char_length(name) between 2 and 120),
  school text check (school is null or char_length(school) <= 160),
  role text check (role is null or char_length(role) <= 60),
  phone text check (phone is null or char_length(phone) <= 30),
  email text check (email is null or char_length(email) <= 200),
  pupils text check (pupils is null or char_length(pupils) <= 30),
  prefers text check (prefers is null or prefers in ('whatsapp', 'call', 'email')),
  message text check (message is null or char_length(message) <= 2000),
  topic text not null default 'demo' check (topic in ('demo', 'question', 'other')),
  source text check (source is null or char_length(source) <= 200),
  sender_hash text,
  status text not null default 'new' check (status in ('new', 'contacted', 'closed')),
  team_note text check (team_note is null or char_length(team_note) <= 2000),
  handled_by uuid references public.profiles (id) on delete set null,
  handled_at timestamptz,
  check (phone is not null or email is not null)
);
create index if not exists enquiries_created on public.enquiries (created_at desc);
create index if not exists enquiries_status on public.enquiries (status, created_at desc);
create index if not exists enquiries_sender on public.enquiries (sender_hash, created_at desc);

-- No one reads or writes these through the public API; the server (service role) does it all.
alter table public.enquiries enable row level security;
revoke all on public.enquiries from anon, authenticated;
grant select, insert, update, delete on public.enquiries to service_role;
