do $patch$
declare
  fn regprocedure := 'public.tamkeen_login(text,text,text)'::regprocedure;
  src text := pg_get_functiondef(fn);
  old_rule text := 'length(btrim(p_replacement)) not between 12 and 1024';
  new_rule text := $rule$btrim(p_replacement) = '123456' or length(btrim(p_replacement)) not between 6 and 1024$rule$;
begin
  if strpos(src,new_rule)>0 then return; end if;
  if cardinality(string_to_array(src,old_rule)) <> 2 then
    raise exception 'Unexpected replacement policy';
  end if;
  execute replace(src,old_rule,new_rule);
  if strpos(pg_get_functiondef(fn),new_rule)=0 then raise exception 'Verification failed'; end if;
end $patch$;
select strpos(pg_get_functiondef('public.tamkeen_login(text,text,text)'::regprocedure),'length(btrim(p_replacement)) not between 6 and 1024')>0 as six_minimum;
