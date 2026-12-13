-- ============================================================================
-- ShareAPlate Targeted Permission Grants Migration (Non-Destructive)
-- Purpose: Grants least-privilege schema, table, and function permissions to
-- `authenticated` (and public impact read to `anon`) so Supabase RLS policies
-- evaluate without `42501 permission denied` errors.
-- Safe to run on an existing database: does not drop, recreate, or delete any
-- tables, policies, triggers, users, or records, and does not disable RLS.
-- ============================================================================

-- 1. Schema usage
GRANT USAGE ON SCHEMA public TO anon, authenticated;

-- 2. Profiles: no anon access; authenticated users may only read and update
-- safe personal fields (enforced by RLS `id = auth.uid()` and `role` check).
-- Profile creation stays strictly inside `handle_new_user()` SECURITY DEFINER trigger.
REVOKE ALL ON public.profiles FROM anon;
GRANT SELECT ON public.profiles TO authenticated;
GRANT UPDATE (full_name, phone, avatar_url) ON public.profiles TO authenticated;

-- 3. Organizations & verifications (row/field access enforced by RLS)
REVOKE ALL ON public.organizations, public.organization_verifications FROM anon;
GRANT SELECT, INSERT, UPDATE ON public.organizations TO authenticated;
GRANT SELECT, INSERT ON public.organization_verifications TO authenticated;

-- 4. Donations, requirements, requests, history, notifications (RLS-enforced)
REVOKE ALL ON
  public.donations,
  public.donation_images,
  public.ngo_requirements,
  public.donation_requests,
  public.donation_allocations,
  public.pickup_schedules,
  public.donation_status_history,
  public.notifications
FROM anon;

GRANT SELECT, INSERT, UPDATE ON public.donations TO authenticated;
GRANT SELECT, INSERT ON public.donation_images TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.ngo_requirements TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.donation_requests TO authenticated;
GRANT SELECT, INSERT ON public.donation_status_history TO authenticated;
GRANT SELECT, UPDATE (is_read) ON public.notifications TO authenticated;

-- Allocations & pickup schedules are mutated solely via SECURITY DEFINER RPCs
GRANT SELECT ON public.donation_allocations, public.pickup_schedules TO authenticated;

-- 5. Impact records (public read-only for verified delivery metrics; RPC-written)
GRANT SELECT ON public.impact_records TO anon, authenticated;

-- 6. RPC & RLS helper function execution
GRANT EXECUTE ON FUNCTION
  public.current_user_role(),
  public.is_admin(),
  public.is_verified_ngo(UUID),
  public.org_immutable_fields_unchanged(UUID, UUID, TEXT, TEXT),
  public.donor_donation_update_allowed(UUID, UUID, BOOLEAN, TEXT, NUMERIC, TEXT),
  public.can_view_org_private_details(UUID),
  public.get_matchable_organizations(),
  public.can_insert_donation_status_history(UUID, UUID, TEXT, TEXT),
  public.allocate_donation_request(UUID, NUMERIC, TEXT),
  public.allocate_donation_direct(UUID, UUID, NUMERIC, TEXT),
  public.schedule_allocation_pickup(UUID, TIMESTAMPTZ, TEXT, TEXT, TEXT, TEXT),
  public.transition_allocation_status(UUID, TEXT, TEXT),
  public.review_ngo_verification(UUID, TEXT, TEXT),
  public.flag_donation(UUID, BOOLEAN, TEXT)
TO authenticated;
