-- Fix for 20261114062700: the commit-time phone check runs as whichever database role made the
-- change. When Supabase Auth creates a user that role is supabase_auth_admin, which cannot read
-- public.profiles, so every sign-up failed. Run it with the owner's rights like the other triggers.
alter function app.check_profile_phone() security definer;
