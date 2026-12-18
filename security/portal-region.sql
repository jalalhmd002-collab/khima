begin;
create function public.tamkeen_portal_region(p_manager_id text)
returns text language sql stable security definer set search_path='' as $$
  select nullif(btrim(w.region_name),'')
  from public.manager_workspaces w
  where w.manager_id=p_manager_id and w.is_active and w.manager_id <> 'main'
  limit 1
$$;
revoke all on function public.tamkeen_portal_region(text) from public,authenticated;
grant execute on function public.tamkeen_portal_region(text) to anon;
notify pgrst,'reload schema';
commit;
