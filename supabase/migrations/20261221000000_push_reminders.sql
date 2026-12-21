-- Daily habit reminders sent as Web Push notifications.
-- The browser's push subscription is stored per device, with the local time to remind at.
-- The Worker's cron job claims due reminders through a SECURITY DEFINER function that checks a
-- shared secret, so the Worker needs no service-role key and never reads anyone's hero data.

create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  endpoint text not null unique check (endpoint like 'https://%'),
  p256dh text not null,
  auth text not null,
  remind_at text not null check (remind_at ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  tz text not null check (length(tz) between 1 and 64),
  lang text not null default 'en' check (lang in ('en', 'ru', 'uz')),
  last_sent_on date,
  created_at timestamptz not null default now()
);

create index push_subscriptions_user_idx on public.push_subscriptions (user_id);

-- An unknown time zone would make every reminder query fail, so reject it on write.
create or replace function public.push_subscriptions_check_tz()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  perform now() at time zone new.tz;
  return new;
exception when others then
  raise exception 'unknown time zone: %', new.tz using errcode = '22023';
end;
$$;

create trigger push_subscriptions_check_tz
  before insert or update of tz on public.push_subscriptions
  for each row execute function public.push_subscriptions_check_tz();

alter table public.push_subscriptions enable row level security;

create policy "push: owner reads" on public.push_subscriptions
  for select to authenticated using (user_id = (select auth.uid()));
create policy "push: owner adds" on public.push_subscriptions
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "push: owner updates" on public.push_subscriptions
  for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "push: owner removes" on public.push_subscriptions
  for delete to authenticated using (user_id = (select auth.uid()));

-- Secrets for server jobs; the private schema is not exposed through the API.
create schema if not exists private;
create table if not exists private.app_secrets (
  name text primary key,
  value text not null
);
revoke all on schema private from public, anon, authenticated;
revoke all on private.app_secrets from public, anon, authenticated;

-- The app offers times up to 23:30, so the 20-minute window never crosses midnight.
-- Reminders whose local time passed within the last 20 minutes and that were not sent today
-- (in the subscriber's time zone). Marks them sent and returns them, so two overlapping runs
-- never send the same reminder twice.
create or replace function public.claim_due_push_reminders(p_secret text)
returns table (endpoint text, p256dh text, auth text, lang text)
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_secret is null or p_secret <> (select s.value from private.app_secrets s where s.name = 'push_cron') then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  return query
  update public.push_subscriptions p
     set last_sent_on = (now() at time zone p.tz)::date
   where (p.last_sent_on is null or p.last_sent_on < (now() at time zone p.tz)::date)
     and (now() at time zone p.tz)::time >= p.remind_at::time
     and (now() at time zone p.tz)::time < p.remind_at::time + interval '20 minutes'
  returning p.endpoint, p.p256dh, p.auth, p.lang;
end;
$$;

-- Removes a subscription the push service reported as gone (HTTP 404/410).
create or replace function public.drop_push_subscription(p_secret text, p_endpoint text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_secret is null or p_secret <> (select s.value from private.app_secrets s where s.name = 'push_cron') then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  delete from public.push_subscriptions where endpoint = p_endpoint;
end;
$$;

revoke all on function public.claim_due_push_reminders(text) from public;
revoke all on function public.drop_push_subscription(text, text) from public;
grant execute on function public.claim_due_push_reminders(text) to anon;
grant execute on function public.drop_push_subscription(text, text) to anon;
