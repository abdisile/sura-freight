-- M9 (website redesign): staff with manage_staff change other staff members' permissions from the
-- Staff page. New staff accounts are still created only by scripts/create-admin.mjs.

-- A staff member who leaves must not block deleting their account: the "granted by" pointer goes.
alter table public.staff_permissions
  drop constraint staff_permissions_granted_by_fkey,
  add constraint staff_permissions_granted_by_fkey foreign key (granted_by) references public.profiles (id) on delete set null;
comment on table public.staff_permissions is 'Admin permission flags (D-27). Changed only through admin_set_staff_permission() (or the operator scripts).';

create or replace function public.admin_set_staff_permission(p_user_id uuid, p_permission public.staff_permission, p_granted boolean, p_reason text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  reason text := nullif(trim(coalesce(p_reason, '')), '');
  changed boolean := false;
begin
  if not app.has_perm('manage_staff') then
    raise exception 'not allowed' using errcode = 'insufficient_privilege';
  end if;
  if reason is null or char_length(reason) < 3 then
    raise exception 'a reason is required' using errcode = 'check_violation', hint = 'reason_required';
  end if;
  if p_user_id is null or p_permission is null or p_granted is null then
    raise exception 'user, permission and decision are required' using errcode = 'check_violation', hint = 'invalid_value';
  end if;
  if not exists (select 1 from public.profiles p where p.id = p_user_id and p.role = 'admin') then
    raise exception 'not a staff account' using errcode = 'check_violation', hint = 'not_staff';
  end if;
  -- Nobody can lock themselves (and possibly everyone) out of staff management.
  if p_user_id = auth.uid() and p_permission = 'manage_staff' and not p_granted then
    raise exception 'you cannot remove your own staff management' using errcode = 'check_violation', hint = 'self_lockout';
  end if;

  if p_granted then
    insert into public.staff_permissions (user_id, permission, granted_by)
    values (p_user_id, p_permission, auth.uid())
    on conflict (user_id, permission) do nothing;
    changed := found;
  else
    delete from public.staff_permissions where user_id = p_user_id and permission = p_permission;
    changed := found;
  end if;

  if changed then
    perform app.audit(case when p_granted then 'staff.permission_grant' else 'staff.permission_revoke' end,
                      'profiles', p_user_id::text, reason, jsonb_build_object('permission', p_permission));
  end if;
  return changed;
end;
$$;
revoke execute on function public.admin_set_staff_permission(uuid, public.staff_permission, boolean, text) from public, anon;
grant execute on function public.admin_set_staff_permission(uuid, public.staff_permission, boolean, text) to authenticated;
