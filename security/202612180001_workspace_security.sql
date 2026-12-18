-- Run once after 202611300001_duplicate_prevention_groups.sql.
-- No existing account, password or business row is rewritten by this migration.
begin;
set local lock_timeout = '5s';
set local search_path = pg_catalog, public;
create schema tamkeen_private;
revoke all on schema tamkeen_private from public, anon, authenticated;
grant usage on schema tamkeen_private to anon, authenticated;

create table tamkeen_private.sessions (
  token_digest bytea primary key,
  account_id text not null references public.app_users(id) on delete cascade,
  role text not null,
  workspace text not null,
  expires_at timestamptz not null
);
create index on tamkeen_private.sessions(account_id);
create index on tamkeen_private.sessions(expires_at);
create table tamkeen_private.attempts (
  subject bytea primary key, since timestamptz not null, failures integer not null
);
revoke all on all tables in schema tamkeen_private from public,anon,authenticated;

create function tamkeen_private.token() returns text
language sql stable set search_path='' as $$
  select nullif(current_setting('request.headers', true),'')::jsonb->>'x-tamkeen-session'
$$;

create function tamkeen_private.actor() returns jsonb
language sql stable security definer set search_path='' as $$
  select jsonb_build_object('id',u.id,'manager_id',u.manager_id,'role',u.role,
    'username',u.username,'full_name',u.full_name,'region_name',u.region_name,
    'max_staff',u.max_staff,'campaign_title',u.campaign_title,'is_active',true,
    'created_at',u.created_at,'duplicate_group',u.duplicate_group)
  from tamkeen_private.sessions s join public.app_users u on u.id=s.account_id
  where s.token_digest=sha256(convert_to(tamkeen_private.token(),'UTF8'))
    and s.expires_at>now() and u.is_active and u.manager_id=s.workspace and u.role=s.role
    and not exists(select 1 from public.manager_workspaces w where w.manager_id=u.manager_id and not w.is_active)
$$;

create function tamkeen_private.root_user() returns boolean
language sql stable set search_path='' as $$
  select coalesce(tamkeen_private.actor() @> '{"role":"admin","manager_id":"main"}',false)
$$;
create function tamkeen_private.workspace() returns text
language sql stable set search_path='' as $$
  select tamkeen_private.actor()->>'manager_id'
$$;
create function tamkeen_private.manager() returns boolean
language sql stable set search_path='' as $$
  select coalesce(tamkeen_private.actor()->>'role' in ('admin','regional_manager'),false)
$$;
create function tamkeen_private.uid() returns text
language sql stable set search_path='' as $$
  select tamkeen_private.actor()->>'id'
$$;
create function tamkeen_private.public_workspace(m text) returns boolean
language sql stable security definer set search_path='' as $$
  select m='main' or exists(select 1 from public.manager_workspaces w where w.manager_id=m and w.is_active)
    or (exists(select 1 from public.app_users u where u.manager_id=m and u.role in ('admin','regional_manager') and u.is_active)
       and not exists(select 1 from public.manager_workspaces w where w.manager_id=m))
$$;

-- Revoke historical entry points, including explicit Supabase default grants.
-- The citizen RPCs below are wrapped with the current workspace checks.
do $$
declare f record;
begin
  for f in select oid::regprocedure as signature from pg_proc
     where pronamespace='public'::regnamespace and proname in (
       'verify_app_login','verify_citizen_update','submit_citizen_update',
       'citizen_registration_self_service','citizen_beneficiary_self_service',
       'check_citizen_id','check_citizen_id_v3','check_citizen_id_v4',
       'citizen_has_active_registration','check_registration_duplicates',
       'citizen_workspace_self_service','save_registration_duplicate_group',
       'registration_group_members','registration_duplicate_status',
       'enforce_registration_duplicate_group','guard_registration_group_assignment')
  loop
    execute format('revoke execute on function %s from public,anon,authenticated',f.signature);
  end loop;
end $$;

-- Password hashes formerly exposed by app_users must not be accepted as login tokens.
-- Only the TLS login RPC receives the password. No password is stored in a session.
create function public.tamkeen_login(p_username text,p_password text,p_replacement text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  login_name text:=lower(btrim(p_username));
  subject_key bytea:=sha256(convert_to('account:'||login_name,'UTF8'));
  credentials jsonb;
  account public.app_users%rowtype;
  secret text;
  expiry timestamptz:=now()+interval '12 hours';
  failure constant jsonb:='{"ok":false,"reason":"invalid_credentials"}';
begin
  if login_name is null or length(login_name) not between 1 and 256 or p_password is null
    or length(p_password) not between 1 and 1024 then return failure; end if;
  perform pg_advisory_xact_lock(hashtextextended(login_name,14839));
  delete from tamkeen_private.attempts where since<now()-interval '15 minutes';
  if exists(select 1 from tamkeen_private.attempts where subject=subject_key and failures>=10)
    then return '{"ok":false,"reason":"rate_limited"}'; end if;
  credentials:=public.verify_app_login(p_username,encode(sha256(convert_to(p_password,'UTF8')),'hex'));
  select * into account from public.app_users where id=credentials#>>'{user,id}' and is_active
    and password_hash=encode(sha256(convert_to(p_password,'UTF8')),'hex') for update;
  if not found or (credentials->>'ok') is distinct from 'true'
    or account.role not in ('admin','regional_manager','employee') or nullif(account.manager_id,'') is null
    or (account.role='regional_manager' and account.manager_id='main')
    or exists(select 1 from public.manager_workspaces where manager_id=account.manager_id and not is_active) then
    insert into tamkeen_private.attempts values(subject_key,now(),1)
      on conflict(subject) do update set failures=tamkeen_private.attempts.failures+1;
    return failure;
  end if;
  delete from tamkeen_private.attempts where subject=subject_key;
  if p_password='123456' then
    if p_replacement is null or btrim(p_replacement) = '123456' or length(btrim(p_replacement)) not between 6 and 1024 then
      return '{"ok":false,"reason":"change_required"}';
    end if;
    update public.app_users set password_hash=encode(sha256(convert_to(p_replacement,'UTF8')),'hex') where id=account.id;
  end if;
  delete from tamkeen_private.sessions where expires_at<=now();
  secret:=replace(gen_random_uuid()::text||gen_random_uuid()::text,'-','');
  insert into tamkeen_private.sessions values(sha256(convert_to(secret,'UTF8')),account.id,account.role,account.manager_id,expiry);
  return jsonb_build_object('ok',true,'token',secret,'expires_at',expiry);
end $$;
create function public.tamkeen_me() returns jsonb language sql stable security definer set search_path='' as $$
  select tamkeen_private.actor()
$$;
create function public.tamkeen_logout() returns void language sql security definer set search_path='' as $$
  delete from tamkeen_private.sessions where token_digest=sha256(convert_to(tamkeen_private.token(),'UTF8'))
$$;

create function tamkeen_private.invalidate_sessions() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if (old.password_hash,old.role,old.manager_id,old.is_active) is distinct from
     (new.password_hash,new.role,new.manager_id,new.is_active) then
    delete from tamkeen_private.sessions where account_id=old.id;
  end if;
  return new;
end $$;
create trigger tamkeen_revoke_sessions after update on public.app_users
for each row execute function tamkeen_private.invalidate_sessions();

-- Retain national IDs independently for each region, with no CASCADE.
do $$
begin
  if exists(select 1 from public.needy_families where manager_id is null or manager_id='') then
    raise exception 'Resolve missing needy_families owners before migration';
  end if;
  if exists(select 1 from pg_constraint where conrelid='public.needy_families'::regclass
      and conname='needy_families_pkey' and pg_get_constraintdef(oid)='PRIMARY KEY (national_id)') then
    alter table public.needy_families drop constraint needy_families_pkey,
      add primary key(manager_id,national_id);
  end if;
end $$;

-- Clear both table grants and any legacy column grants. Retain service_role privileges.
do $$
declare t text; p record; cols text;
begin
  foreach t in array array['admin_notifications','aid_records','aid_templates','app_settings',
    'app_users','audit_logs','beneficiaries','campaign_links','donors','manager_workspaces',
    'needy_families','pending_requests','self_registrations','trainers','workshops']
  loop
    execute format('alter table public.%I enable row level security',t);
    for p in select policyname from pg_policies where schemaname='public' and tablename=t loop
      execute format('drop policy %I on public.%I',p.policyname,t);
    end loop;
    execute format('revoke all on public.%I from public,anon,authenticated',t);
    select string_agg(quote_ident(attname),',') into cols from pg_attribute
      where attrelid=format('public.%I',t)::regclass and attnum>0 and not attisdropped;
    execute format('revoke all (%s) on public.%I from public,anon,authenticated',cols,t);
    if t='app_users' then
      grant select(id,username,full_name,role,is_active,created_at,manager_id,max_staff,
        campaign_title,region_name,updated_at,duplicate_group) on public.app_users to anon,authenticated;
    else
      execute format('grant select,insert,update,delete on public.%I to anon,authenticated',t);
    end if;
    if t not in ('app_users','app_settings','manager_workspaces','audit_logs') then
      execute format('create policy manage on public.%I for all to anon,authenticated
        using ((select tamkeen_private.root_user()) or
          ((select tamkeen_private.manager()) and manager_id=(select tamkeen_private.workspace())))
        with check ((select tamkeen_private.root_user()) or
          ((select tamkeen_private.manager()) and manager_id=(select tamkeen_private.workspace())))',t);
    end if;
    if t in ('beneficiaries','aid_records','aid_templates','donors','needy_families','trainers','workshops','self_registrations','manager_workspaces') then
      execute format('create policy read_region on public.%I for select to anon,authenticated
        using (manager_id=(select tamkeen_private.workspace()))',t);
    end if;
  end loop;
end $$;

create policy manage_workspaces on public.manager_workspaces for all to anon,authenticated
 using ((select tamkeen_private.root_user())) with check ((select tamkeen_private.root_user()));
create policy account_directory on public.app_users for select to anon,authenticated using (
 (select tamkeen_private.root_user()) or id=(select tamkeen_private.uid()) or
 ((select tamkeen_private.manager()) and manager_id=(select tamkeen_private.workspace()) and role='employee'));
create policy read_settings on public.app_settings for select to anon,authenticated
 using ((select tamkeen_private.root_user()) or key=(select case when tamkeen_private.workspace()='main'
   then 'custom_lookups' else 'custom_lookups:'||tamkeen_private.workspace() end));
create policy manage_settings on public.app_settings for all to anon,authenticated
 using ((select tamkeen_private.root_user()) or ((select tamkeen_private.manager()) and key='custom_lookups:'||(select tamkeen_private.workspace())))
 with check ((select tamkeen_private.root_user()) or ((select tamkeen_private.manager()) and key='custom_lookups:'||(select tamkeen_private.workspace())));
create policy read_audit on public.audit_logs for select to anon,authenticated
 using ((select tamkeen_private.root_user()) or ((select tamkeen_private.manager()) and manager_id=(select tamkeen_private.workspace()))
   or (manager_id=(select tamkeen_private.workspace()) and actor_id=(select tamkeen_private.uid())));
create policy append_audit on public.audit_logs for insert to anon,authenticated
 with check ((select tamkeen_private.root_user()) or (manager_id=(select tamkeen_private.workspace())
   and actor_id=(select tamkeen_private.uid()) and actor_role=(select tamkeen_private.actor()->>'role')));
create policy root_audit on public.audit_logs for all to anon,authenticated
 using ((select tamkeen_private.root_user())) with check ((select tamkeen_private.root_user()));

create policy own_requests on public.pending_requests for select to anon,authenticated
 using (manager_id=(select tamkeen_private.workspace()) and submitted_by_id=(select tamkeen_private.uid()));
create policy propose on public.pending_requests for all to anon,authenticated
 using (manager_id=(select tamkeen_private.workspace()) and submitted_by_id=(select tamkeen_private.uid()) and status='pending')
 with check (manager_id=(select tamkeen_private.workspace()) and submitted_by_id=(select tamkeen_private.uid())
   and status='pending' and coalesce(reviewed_by_name,'')='' and coalesce(reviewed_at,'')=''
   and coalesce(review_note,'')='' and request_type in ('create','update','add_donor','add_to_needy','add_to_training','add_to_aid','employee_note')
   and coalesce(new_data->>'managerId',manager_id)=manager_id and coalesce(new_data->>'manager_id',manager_id)=manager_id);

create policy public_announcements on public.campaign_links for select to anon
 using (is_active and (select tamkeen_private.token()) is null);
create policy citizen_submission on public.self_registrations for insert to anon
 with check ((select tamkeen_private.token()) is null and tamkeen_private.public_workspace(manager_id)
   and status='pending' and request_type='new' and national_id::text ~ '^[0-9]{9}$'
   and nullif(btrim(full_name),'') is not null and phone ~ '^[0-9]{9,15}$' and dob ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$');

-- User writes go through one checked path. Direct updates and deletes have no grants.
create function public.tamkeen_account(p_id text,p_data jsonb)
returns boolean language plpgsql security definer set search_path='' as $$
declare
  me jsonb:=tamkeen_private.actor();
  root boolean:=tamkeen_private.root_user();
  old_account public.app_users%rowtype;
  a public.app_users%rowtype;
  own_account boolean:=p_id=me->>'id';
  cap integer;
begin
  if not tamkeen_private.manager() or nullif(btrim(p_id),'') is null then
    raise insufficient_privilege;
  end if;
  perform pg_advisory_xact_lock(hashtextextended('account:'||p_id,17823));
  select * into old_account from public.app_users where id=p_id for update;
  if not root and old_account.id is not null and (old_account.manager_id is distinct from me->>'manager_id'
     or (not own_account and old_account.role is distinct from 'employee')) then
    raise insufficient_privilege;
  end if;
  if p_data is null then
    if own_account or old_account.id='USR-ADMIN-1' or lower(old_account.username)='admin'
       or old_account.duplicate_group<>'' then raise insufficient_privilege; end if;
    delete from public.app_users where id=p_id;
    return true;
  end if;
  a:=jsonb_populate_record(old_account,p_data);
  if a.id is distinct from p_id or a.manager_id is null or btrim(a.manager_id)=''
     or a.role is null or a.role not in ('admin','regional_manager','employee')
     or (a.role='regional_manager' and a.manager_id='main')
     or nullif(btrim(a.username),'') is null or nullif(btrim(a.full_name),'') is null
     or a.is_active is null or a.password_hash is null or a.password_hash !~ '^[a-f0-9]{64}$'
     or a.password_hash=encode(sha256(convert_to('123456','UTF8')),'hex')
     then raise exception 'Invalid account fields'; end if;
  if own_account and (a.role<>old_account.role or a.manager_id<>old_account.manager_id or not a.is_active) then
    raise insufficient_privilege;
  end if;
  if not root then
    if a.manager_id is distinct from me->>'manager_id' or (not own_account and a.role<>'employee') then
      raise insufficient_privilege;
    end if;
    if own_account then
      a.region_name:=old_account.region_name;
      a.max_staff:=old_account.max_staff;
      a.campaign_title:=old_account.campaign_title;
    elsif old_account.id is null then
      perform pg_advisory_xact_lock(hashtextextended(a.manager_id,5152));
      select max_staff into cap from public.manager_workspaces where manager_id=a.manager_id;
      if (select count(*) from public.app_users where manager_id=a.manager_id and role='employee')
          >=coalesce(nullif(cap,0),nullif((me->>'max_staff')::int,0),5) then
        raise exception 'Staff limit reached';
      end if;
    end if;
  end if;
  perform pg_advisory_xact_lock(hashtextextended(lower(btrim(a.username)),191));
  if exists(select 1 from public.app_users where lower(username)=lower(btrim(a.username)) and id<>p_id) then
    raise exception 'Username unavailable';
  end if;
  if old_account.id is null then
    insert into public.app_users(id,username,full_name,password_hash,role,manager_id,is_active,created_at,region_name,max_staff,campaign_title)
    values(p_id,btrim(a.username),a.full_name,a.password_hash,a.role,a.manager_id,a.is_active,coalesce(a.created_at,now()::text),a.region_name,a.max_staff,a.campaign_title);
  else
    if old_account.duplicate_group<>'' and (a.manager_id<>old_account.manager_id or a.role<>old_account.role) then
      raise insufficient_privilege;
    end if;
    update public.app_users set username=btrim(a.username),full_name=a.full_name,password_hash=a.password_hash,
      role=a.role,manager_id=a.manager_id,is_active=a.is_active,region_name=a.region_name,
      max_staff=a.max_staff,campaign_title=a.campaign_title where id=p_id;
  end if;
  return true;
end $$;

-- Keep the original implementation and transaction locks behind session-aware wrappers.
alter function public.save_registration_duplicate_group(text,text,text,text,jsonb) set schema tamkeen_private;
alter function public.check_registration_duplicates(jsonb,boolean) set schema tamkeen_private;
alter function public.citizen_workspace_self_service(text,text,text,text,jsonb) set schema tamkeen_private;

create function public.save_registration_duplicate_group(p_username text,p_password_hash text,
  p_user_id text,p_group text,p_new_account jsonb default null)
returns void language plpgsql security definer set search_path='' as $$
begin
  if not tamkeen_private.root_user() or p_username is distinct from tamkeen_private.actor()->>'username'
    or p_user_id=tamkeen_private.uid() then raise insufficient_privilege; end if;
  perform tamkeen_private.save_registration_duplicate_group(p_username,p_password_hash,p_user_id,p_group,p_new_account);
end $$;

create function public.check_registration_duplicates(p_records jsonb,p_check_household boolean default false)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
  if tamkeen_private.token() is null then
    if p_check_household is not true or jsonb_array_length(p_records)<>1
       or not coalesce(tamkeen_private.public_workspace(p_records#>>'{0,manager_id}'),false)
       or (p_records#>>'{0,national_id}') !~ '^[0-9]{9}$' then raise insufficient_privilege; end if;
  elsif not tamkeen_private.root_user() and (not tamkeen_private.manager() or exists(
    select from jsonb_array_elements(p_records) as r
      where r->>'manager_id' is distinct from tamkeen_private.workspace())) then
    raise insufficient_privilege;
  end if;
  return tamkeen_private.check_registration_duplicates(p_records,p_check_household);
end $$;

create function public.citizen_workspace_self_service(p_manager_id text,p_national_id text,
 p_phone text,p_dob text,p_changes jsonb default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  subject_key bytea:=sha256(convert_to('citizen:'||p_manager_id||':'||p_national_id,'UTF8'));
  answer jsonb;
begin
  if tamkeen_private.token() is not null or not coalesce(tamkeen_private.public_workspace(p_manager_id),false)
    then raise insufficient_privilege; end if;
  if p_changes is not null and (jsonb_typeof(p_changes)<>'object'
    or (p_changes ? 'phone' and coalesce(p_changes->>'phone','') !~ '^[0-9]{9,15}$')
    or (p_changes ? 'dob' and coalesce(p_changes->>'dob','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'))
    then raise exception 'Invalid update'; end if;
  if p_national_id is null or p_national_id !~ '^[0-9]{9}$' then
    return '{"found":false,"verified":false}';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(encode(subject_key,'hex'),14218));
  if exists(select 1 from tamkeen_private.attempts where subject=subject_key
    and failures>=10 and since>now()-interval '15 minutes') then
    raise exception 'تعذر التحقق. حاول بعد 15 دقيقة';
  end if;
  answer:=tamkeen_private.citizen_workspace_self_service(p_manager_id,p_national_id,p_phone,p_dob,p_changes);
  if answer->>'verified'='true' then
    delete from tamkeen_private.attempts where subject=subject_key;
  elsif answer->>'found'='true' then
    insert into tamkeen_private.attempts as a values(subject_key,now(),1)
      on conflict(subject) do update set
      failures=case when a.since<=now()-interval '15 minutes' then 1 else a.failures+1 end,
      since=case when a.since<=now()-interval '15 minutes' then now() else a.since end;
  end if;
  return answer;
end $$;

revoke all on all functions in schema tamkeen_private from public,anon,authenticated;
grant execute on function tamkeen_private.token(),tamkeen_private.actor(),tamkeen_private.uid(),
  tamkeen_private.root_user(),tamkeen_private.workspace(),tamkeen_private.manager(),
  tamkeen_private.public_workspace(text) to anon,authenticated;
do $$
declare f regprocedure;
begin
  foreach f in array array[
    'public.tamkeen_login(text,text,text)'::regprocedure,'public.tamkeen_logout()'::regprocedure,
    'public.tamkeen_me()'::regprocedure,'public.tamkeen_account(text,jsonb)'::regprocedure,
    'public.save_registration_duplicate_group(text,text,text,text,jsonb)'::regprocedure,
    'public.check_registration_duplicates(jsonb,boolean)'::regprocedure,
    'public.citizen_workspace_self_service(text,text,text,text,jsonb)'::regprocedure]
  loop
    execute format('revoke all on function %s from public,anon,authenticated',f);
    execute format('grant execute on function %s to anon,authenticated',f);
  end loop;
end $$;

-- Realtime does not carry this REST session header. Use scoped polling instead.
do $$
declare t record;
begin
  for t in select tablename from pg_publication_tables where pubname='supabase_realtime'
    and schemaname='public' and tablename in ('admin_notifications','aid_records','aid_templates',
     'app_settings','app_users','audit_logs','beneficiaries','campaign_links','donors','manager_workspaces',
     'needy_families','pending_requests','self_registrations','trainers','workshops')
  loop
    execute format('alter publication supabase_realtime drop table public.%I',t.tablename);
  end loop;
end $$;
notify pgrst,'reload schema';
commit;

