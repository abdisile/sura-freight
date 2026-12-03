-------------------------------------------------------------------------------
-- Whether staff must enter an authenticator code (admin.require_mfa, D-49), for the website's sign-in
-- steps. An admin who has not entered the code yet cannot read app_settings (that needs app.is_admin),
-- so the website asks here before deciding to show the code step. It reveals only this yes/no, which
-- is not sensitive, so any signed-in user may ask. It fails closed: anything but JSON false means the
-- code is required (the same rule app.is_admin applies).
-------------------------------------------------------------------------------
create function public.admin_mfa_required() returns boolean
language sql stable security definer
set search_path = ''
as $$
  select not coalesce(
    (select s.value = 'false'::jsonb from public.app_settings s where s.key = 'admin.require_mfa'),
    false
  )
$$;
revoke execute on function public.admin_mfa_required() from public, anon;
grant execute on function public.admin_mfa_required() to authenticated;
