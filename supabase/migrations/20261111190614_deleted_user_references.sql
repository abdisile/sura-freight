-- "Last changed by" / "granted by" references must not block deleting a user account
-- (needed for account deletion requests, D-51, and for test cleanup).
-- The audit log keeps actor_id without a foreign key, so history survives the deletion.

alter table public.app_settings
  drop constraint app_settings_updated_by_fkey,
  add constraint app_settings_updated_by_fkey
    foreign key (updated_by) references public.profiles (id) on delete set null;

alter table public.staff_permissions
  drop constraint staff_permissions_granted_by_fkey,
  add constraint staff_permissions_granted_by_fkey
    foreign key (granted_by) references public.profiles (id) on delete set null;
