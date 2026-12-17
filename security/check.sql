-- Read-only, for staging or post-deployment verification. Returns no personal data.
begin read only;
select t.relname as table_name, t.relrowsecurity as rls, count(p.policyname) as policies,
  count(*) filter (where p.permissive='PERMISSIVE' and p.qual='true' and
    p.cmd in ('SELECT','ALL','DELETE','UPDATE')) as open_policies,
  has_table_privilege('anon',t.oid,'TRUNCATE') as anon_truncate
from pg_class t left join pg_policies p on p.schemaname='public' and p.tablename=t.relname
where t.relnamespace='public'::regnamespace and t.relkind in ('r','p')
group by t.oid order by t.relname;

select role,case when manager_id='main' then 'main' else 'region' end as scope,
       is_active,count(*) as accounts
from public.app_users group by 1,2,3 order by 1,2,3;
select has_column_privilege('anon','public.app_users','password_hash','SELECT') as hash_visible,
       has_table_privilege('anon','public.app_users','UPDATE') as direct_account_update,
       has_function_privilege('anon','public.verify_app_login(text,text)','EXECUTE') as old_login_callable;
select proname,oidvectortypes(proargtypes) as arguments from pg_proc
where pronamespace='public'::regnamespace and prosecdef and has_function_privilege('anon',oid,'execute')
order by 1,2;
select tablename from pg_publication_tables where pubname='supabase_realtime' and schemaname='public';
set local role anon;
select count(*) as visible_accounts from public.app_users;
select count(*) as visible_beneficiaries from public.beneficiaries;
select count(*) as visible_registrations from public.self_registrations;
rollback;
