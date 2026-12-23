-- One-time additions for Android/Web Push. Run only after reviewing this migration.
create table if not exists public.ruma_push_devices (
  device_id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.ruma_families(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  fcm_token text not null,
  device_label text not null default 'Browser',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(user_id, fcm_token)
);
create index if not exists ruma_push_devices_family_idx on public.ruma_push_devices(family_id);
alter table public.ruma_push_devices enable row level security;
drop policy if exists ruma_push_devices_self_manage on public.ruma_push_devices;
create policy ruma_push_devices_self_manage on public.ruma_push_devices
  for all to authenticated
  using (user_id=auth.uid() and public.is_ruma_family_member(family_id))
  with check (user_id=auth.uid() and public.is_ruma_family_member(family_id));
revoke all on public.ruma_push_devices from anon;
grant select,insert,update,delete on public.ruma_push_devices to authenticated;

-- Private idempotency ledger used only by the scheduled reminder function.
create table if not exists public.ruma_push_reminder_log (
  family_id uuid not null references public.ruma_families(id) on delete cascade,
  record_id text not null,
  due_date date not null,
  sent_at timestamptz not null default now(),
  primary key(family_id,record_id,due_date)
);
alter table public.ruma_push_reminder_log enable row level security;
revoke all on public.ruma_push_reminder_log from anon,authenticated;

-- Server-only access used by the notification Edge Functions.
grant select on public.ruma_family_members, public.ruma_family_records, public.ruma_push_devices to service_role;
grant delete on public.ruma_push_devices to service_role;
grant select,insert on public.ruma_push_reminder_log to service_role;
