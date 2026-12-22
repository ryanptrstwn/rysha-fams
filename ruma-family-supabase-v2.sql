-- Rysha Fams v2: separate logins, one shared family workspace, attributed records.
-- Non-destructive: legacy tables are retained. Run once in Supabase SQL Editor.
begin;

create table if not exists public.ruma_families (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 1 and 80),
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now()
);

create table if not exists public.ruma_family_members (
  family_id uuid not null references public.ruma_families(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  display_name text not null,
  role text not null check (role in ('owner','member')),
  joined_at timestamptz not null default now(),
  primary key (family_id,user_id)
);

create table if not exists public.ruma_family_invites (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.ruma_families(id) on delete cascade,
  invite_code text not null unique,
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now()+interval '7 days',
  used_at timestamptz
);

create table if not exists public.ruma_family_records (
  family_id uuid not null references public.ruma_families(id) on delete cascade,
  record_id text not null,
  collection text not null check (collection in ('transactions','accounts','recurring','debts','assets','goals','members','budget')),
  payload jsonb not null default '{}'::jsonb,
  deleted boolean not null default false,
  revision bigint not null default 1,
  created_at timestamptz not null default now(),
  created_by uuid not null references auth.users(id),
  updated_at timestamptz not null default now(),
  updated_by uuid not null references auth.users(id),
  primary key (family_id,record_id)
);
create index if not exists ruma_family_records_updated_idx on public.ruma_family_records(family_id,updated_at);

create or replace function public.is_ruma_family_member(p_family_id uuid)
returns boolean language sql stable security definer set search_path=public,auth
as $$ select exists(select 1 from public.ruma_family_members m where m.family_id=p_family_id and m.user_id=auth.uid()) $$;

alter table public.ruma_families enable row level security;
alter table public.ruma_family_members enable row level security;
alter table public.ruma_family_invites enable row level security;
alter table public.ruma_family_records enable row level security;

drop policy if exists ruma_families_select_member on public.ruma_families;
create policy ruma_families_select_member on public.ruma_families for select to authenticated using (public.is_ruma_family_member(id));
drop policy if exists ruma_family_members_select_member on public.ruma_family_members;
create policy ruma_family_members_select_member on public.ruma_family_members for select to authenticated using (public.is_ruma_family_member(family_id));
drop policy if exists ruma_records_v2_select_member on public.ruma_family_records;
create policy ruma_records_v2_select_member on public.ruma_family_records for select to authenticated using (public.is_ruma_family_member(family_id));

revoke all on public.ruma_families,public.ruma_family_members,public.ruma_family_invites,public.ruma_family_records from anon,authenticated;
grant select on public.ruma_families,public.ruma_family_members,public.ruma_family_records to authenticated;
grant execute on function public.is_ruma_family_member(uuid) to authenticated;

create or replace function public.create_ruma_family(p_name text,p_display_name text)
returns table(family_id uuid,family_name text,member_role text)
language plpgsql security definer set search_path=public,auth
as $$
declare v_id uuid;
begin
  if auth.uid() is null then raise exception 'Login diperlukan'; end if;
  if length(trim(coalesce(p_name,''))) not between 1 and 80 then raise exception 'Nama ruang keluarga harus 1–80 karakter'; end if;
  insert into public.ruma_families(name,created_by) values(trim(p_name),auth.uid()) returning id into v_id;
  insert into public.ruma_family_members(family_id,user_id,display_name,role)
    values(v_id,auth.uid(),coalesce(nullif(trim(p_display_name),''),split_part(auth.jwt()->>'email','@',1)),'owner');
  return query select v_id,trim(p_name),'owner'::text;
end $$;

create or replace function public.create_ruma_invite(p_family_id uuid)
returns table(invite_code text,expires_at timestamptz)
language plpgsql security definer set search_path=public,auth
as $$
declare v_code text; v_exp timestamptz;
begin
  if not exists(select 1 from public.ruma_family_members m where m.family_id=p_family_id and m.user_id=auth.uid() and m.role='owner') then raise exception 'Hanya pemilik ruang yang dapat membuat kode undangan'; end if;
  v_code:=upper(substr(encode(gen_random_bytes(12),'hex'),1,12)); v_exp:=now()+interval '7 days';
  insert into public.ruma_family_invites(family_id,invite_code,created_by,expires_at) values(p_family_id,v_code,auth.uid(),v_exp);
  return query select v_code,v_exp;
end $$;

create or replace function public.join_ruma_family(p_invite_code text,p_display_name text)
returns table(family_id uuid,family_name text,member_role text)
language plpgsql security definer set search_path=public,auth
as $$
declare v_inv public.ruma_family_invites%rowtype; v_name text;
begin
  if auth.uid() is null then raise exception 'Login diperlukan'; end if;
  select * into v_inv from public.ruma_family_invites i where i.invite_code=upper(trim(p_invite_code)) and i.used_at is null and i.expires_at>now() for update;
  if not found then raise exception 'Kode undangan tidak valid atau sudah kedaluwarsa'; end if;
  select f.name into v_name from public.ruma_families f where f.id=v_inv.family_id;
  insert into public.ruma_family_members(family_id,user_id,display_name,role)
    values(v_inv.family_id,auth.uid(),coalesce(nullif(trim(p_display_name),''),split_part(auth.jwt()->>'email','@',1)),'member')
    on conflict(family_id,user_id) do update set display_name=excluded.display_name;
  update public.ruma_family_invites set used_at=now() where id=v_inv.id;
  return query select v_inv.family_id,v_name,'member'::text;
end $$;

-- Optimistic concurrency: every edit must name the revision it read. Independent
-- records can be written concurrently; stale edits to the same record are rejected.
create or replace function public.apply_ruma_record(
  p_family_id uuid,p_record_id text,p_collection text,p_payload jsonb,p_deleted boolean,p_expected_revision bigint
)
returns setof public.ruma_family_records
language plpgsql security definer set search_path=public,auth
as $$
declare v_row public.ruma_family_records%rowtype;
begin
  if auth.uid() is null then raise exception 'Login diperlukan'; end if;
  if not public.is_ruma_family_member(p_family_id) then raise exception 'Akun bukan anggota ruang keluarga'; end if;
  if length(trim(coalesce(p_record_id,''))) not between 1 and 240 then raise exception 'ID record tidak valid'; end if;
  if jsonb_typeof(coalesce(p_payload,'{}'::jsonb)) <> 'object' or octet_length(coalesce(p_payload,'{}'::jsonb)::text) > 262144 then raise exception 'Isi record harus objek JSON dan maksimal 256 KiB'; end if;
  if p_collection not in ('transactions','accounts','recurring','debts','assets','goals','members','budget') then raise exception 'Jenis data tidak dikenal'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_family_id::text||':'||p_record_id,0));
  select * into v_row from public.ruma_family_records r where r.family_id=p_family_id and r.record_id=p_record_id for update;
  if not found then
    if p_expected_revision is not null and p_expected_revision<>0 then raise exception using errcode='40001',message='Record berubah di perangkat lain. Muat ulang dan pilih versi yang dipertahankan.'; end if;
    insert into public.ruma_family_records(family_id,record_id,collection,payload,deleted,revision,created_by,updated_by)
      values(p_family_id,p_record_id,p_collection,coalesce(p_payload,'{}'::jsonb),coalesce(p_deleted,false),1,auth.uid(),auth.uid())
      returning * into v_row;
  else
    if p_expected_revision is null or p_expected_revision<>v_row.revision then raise exception using errcode='40001',message='Record berubah di perangkat lain. Muat ulang dan pilih versi yang dipertahankan.'; end if;
    if v_row.deleted and not coalesce(p_deleted,false) then raise exception using errcode='55000',message='Record yang telah dihapus tidak dapat dihidupkan kembali; buat record baru.'; end if;
    update public.ruma_family_records set collection=p_collection,payload=coalesce(p_payload,'{}'::jsonb),deleted=coalesce(p_deleted,false),revision=v_row.revision+1,updated_at=clock_timestamp(),updated_by=auth.uid()
      where family_id=p_family_id and record_id=p_record_id returning * into v_row;
  end if;
  return next v_row;
end $$;

-- Optional safe import of active records from the previous single-user table.
-- Legacy tables and tombstones are untouched; old test data marked deleted stays deleted.
create or replace function public.import_ruma_legacy_records(p_family_id uuid)
returns integer language plpgsql security definer set search_path=public,auth
as $$
declare v_count integer:=0;
begin
  if not exists(select 1 from public.ruma_family_members m where m.family_id=p_family_id and m.user_id=auth.uid() and m.role='owner') then raise exception 'Hanya pemilik ruang keluarga yang dapat mengimpor data'; end if;
  if to_regclass('public.ruma_records') is null then return 0; end if;
  if exists(select 1 from information_schema.columns where table_schema='public' and table_name='ruma_records' and column_name='user_id')
     and exists(select 1 from information_schema.columns where table_schema='public' and table_name='ruma_records' and column_name='record_id')
     and exists(select 1 from information_schema.columns where table_schema='public' and table_name='ruma_records' and column_name='collection')
     and exists(select 1 from information_schema.columns where table_schema='public' and table_name='ruma_records' and column_name='payload') then
    if exists(select 1 from information_schema.columns where table_schema='public' and table_name='ruma_records' and column_name='deleted') then
      execute 'insert into public.ruma_family_records(family_id,record_id,collection,payload,deleted,revision,created_by,updated_by) select $1,record_id,collection,payload,false,1,auth.uid(),auth.uid() from public.ruma_records where user_id=auth.uid() and not deleted on conflict(family_id,record_id) do nothing';
    else
      execute 'insert into public.ruma_family_records(family_id,record_id,collection,payload,deleted,revision,created_by,updated_by) select $1,record_id,collection,payload,false,1,auth.uid(),auth.uid() from public.ruma_records where user_id=auth.uid() on conflict(family_id,record_id) do nothing';
    end if;
    get diagnostics v_count=row_count;
  end if;
  return v_count;
end $$;

revoke all on function public.is_ruma_family_member(uuid) from public,anon;
revoke all on function public.create_ruma_family(text,text) from public,anon;
revoke all on function public.create_ruma_invite(uuid) from public,anon;
revoke all on function public.join_ruma_family(text,text) from public,anon;
revoke all on function public.apply_ruma_record(uuid,text,text,jsonb,boolean,bigint) from public,anon;
revoke all on function public.import_ruma_legacy_records(uuid) from public,anon;
grant execute on function public.create_ruma_family(text,text) to authenticated;
grant execute on function public.create_ruma_invite(uuid) to authenticated;
grant execute on function public.join_ruma_family(text,text) to authenticated;
grant execute on function public.apply_ruma_record(uuid,text,text,jsonb,boolean,bigint) to authenticated;
grant execute on function public.import_ruma_legacy_records(uuid) to authenticated;

do $$ begin
 if exists(select 1 from pg_publication where pubname='supabase_realtime') and not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='ruma_family_records') then
  alter publication supabase_realtime add table public.ruma_family_records;
 end if;
end $$;

commit;

-- Verify tables and functions after commit.
select table_name from information_schema.tables where table_schema='public' and table_name like 'ruma_family_%' order by table_name;
select routine_name from information_schema.routines where routine_schema='public' and routine_name in ('create_ruma_family','create_ruma_invite','join_ruma_family','apply_ruma_record','import_ruma_legacy_records') order by routine_name;
