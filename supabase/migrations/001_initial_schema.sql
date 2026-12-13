-- ============================================================================
-- ShareAPlate Complete PostgreSQL & Supabase Schema
-- Includes: 12 core tables, constraints, indexes, triggers, RLS policies,
-- Storage buckets, Realtime setup, and transaction-safe RPC functions.
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ----------------------------------------------------------------------------
-- 1. Helper Trigger Function: updated_at
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = timezone('utc', now());
  RETURN NEW;
END;
$$;

-- ----------------------------------------------------------------------------
-- 2. Tables
-- ----------------------------------------------------------------------------

-- 2.1 profiles
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL DEFAULT '',
  phone TEXT,
  role TEXT NOT NULL CHECK (role IN ('DONOR', 'NGO', 'ADMIN')),
  avatar_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

-- 2.2 organizations
CREATE TABLE IF NOT EXISTS public.organizations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('DONOR', 'NGO')),
  org_type TEXT NOT NULL CHECK (
    org_type IN (
      'RESTAURANT',
      'HOTEL_HOSTEL',
      'WEDDING_VENUE',
      'COLLEGE_CANTEEN',
      'FOOD_RETAILER',
      'SUPERMARKET',
      'NGO',
      'CHARITY',
      'COMMUNITY_KITCHEN'
    )
  ),
  name TEXT NOT NULL CHECK (char_length(trim(name)) >= 2),
  registration_number TEXT,
  contact_person TEXT NOT NULL CHECK (char_length(trim(contact_person)) >= 2),
  email TEXT NOT NULL,
  phone TEXT NOT NULL,
  address TEXT NOT NULL,
  city TEXT NOT NULL,
  district TEXT NOT NULL DEFAULT '',
  state TEXT NOT NULL DEFAULT '',
  pin_code TEXT NOT NULL DEFAULT '',
  latitude DOUBLE PRECISION CHECK (latitude IS NULL OR (latitude >= -90 AND latitude <= 90)),
  longitude DOUBLE PRECISION CHECK (longitude IS NULL OR (longitude >= -180 AND longitude <= 180)),
  description TEXT NOT NULL DEFAULT '',
  verification_status TEXT NOT NULL DEFAULT 'PENDING' CHECK (verification_status IN ('PENDING', 'VERIFIED', 'REJECTED')),
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

-- 2.3 organization_verifications
CREATE TABLE IF NOT EXISTS public.organization_verifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  document_type TEXT NOT NULL DEFAULT 'REGISTRATION_CERTIFICATE',
  document_name TEXT NOT NULL DEFAULT '',
  document_url TEXT,
  registration_details TEXT NOT NULL DEFAULT '',
  submitted_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  reviewed_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'VERIFIED', 'REJECTED')),
  reviewer_notes TEXT,
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

-- 2.4 donations
CREATE TABLE IF NOT EXISTS public.donations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  donor_org_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  created_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  donation_type TEXT NOT NULL CHECK (donation_type IN ('COOKED', 'PACKAGED')),
  title TEXT NOT NULL CHECK (char_length(trim(title)) >= 2),
  description TEXT NOT NULL DEFAULT '',
  food_category TEXT NOT NULL,
  dietary_type TEXT NOT NULL DEFAULT 'VEGETARIAN' CHECK (
    dietary_type IN ('VEGETARIAN', 'NON_VEGETARIAN', 'VEGAN', 'MIXED', 'NOT_APPLICABLE')
  ),
  total_quantity NUMERIC(10, 2) NOT NULL CHECK (total_quantity > 0),
  available_quantity NUMERIC(10, 2) NOT NULL CHECK (available_quantity >= 0 AND available_quantity <= total_quantity),
  unit TEXT NOT NULL CHECK (unit IN ('servings', 'kg', 'grams', 'litres', 'packets', 'boxes')),
  approximate_weight_kg NUMERIC(10, 2) CHECK (approximate_weight_kg IS NULL OR approximate_weight_kg > 0),
  prepared_at TIMESTAMPTZ,
  manufacturing_date DATE,
  expiry_at TIMESTAMPTZ NOT NULL,
  storage_condition TEXT NOT NULL CHECK (char_length(trim(storage_condition)) >= 2),
  packaging_condition TEXT CHECK (
    packaging_condition IS NULL OR packaging_condition IN ('SEALED_INTACT', 'MINOR_DENT_UNOPENED', 'OPENED', 'DAMAGED')
  ),
  allergen_info TEXT NOT NULL DEFAULT 'None declared',
  handling_instructions TEXT NOT NULL DEFAULT '',
  pickup_address TEXT NOT NULL,
  latitude DOUBLE PRECISION CHECK (latitude IS NULL OR (latitude >= -90 AND latitude <= 90)),
  longitude DOUBLE PRECISION CHECK (longitude IS NULL OR (longitude >= -180 AND longitude <= 180)),
  pickup_window_start TIMESTAMPTZ NOT NULL,
  pickup_window_end TIMESTAMPTZ NOT NULL,
  safety_declaration_accepted BOOLEAN NOT NULL DEFAULT false CHECK (safety_declaration_accepted = true),
  safety_flagged BOOLEAN NOT NULL DEFAULT false,
  flag_reason TEXT,
  status TEXT NOT NULL DEFAULT 'AVAILABLE' CHECK (
    status IN (
      'AVAILABLE',
      'REQUESTED',
      'ACCEPTED',
      'PICKUP_SCHEDULED',
      'COLLECTED',
      'DELIVERED',
      'COMPLETED',
      'REJECTED',
      'CANCELLED',
      'EXPIRED'
    )
  ),
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT donations_expiry_after_prep CHECK (prepared_at IS NULL OR expiry_at > prepared_at),
  CONSTRAINT donations_pickup_window_valid CHECK (pickup_window_end >= pickup_window_start),
  CONSTRAINT donations_cooked_requires_prep CHECK (donation_type <> 'COOKED' OR prepared_at IS NOT NULL),
  CONSTRAINT donations_packaged_requires_pkg CHECK (donation_type <> 'PACKAGED' OR packaging_condition IS NOT NULL)
);

-- 2.5 donation_images
CREATE TABLE IF NOT EXISTS public.donation_images (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  donation_id UUID NOT NULL REFERENCES public.donations(id) ON DELETE CASCADE,
  image_url TEXT NOT NULL,
  storage_path TEXT,
  is_primary BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

-- 2.6 ngo_requirements
CREATE TABLE IF NOT EXISTS public.ngo_requirements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ngo_org_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  created_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  food_category_needed TEXT NOT NULL,
  required_quantity NUMERIC(10, 2) NOT NULL CHECK (required_quantity > 0),
  quantity_unit TEXT NOT NULL CHECK (quantity_unit IN ('servings', 'kg', 'grams', 'litres', 'packets', 'boxes')),
  people_to_serve INTEGER NOT NULL CHECK (people_to_serve > 0),
  preferred_radius_km INTEGER NOT NULL DEFAULT 10 CHECK (preferred_radius_km > 0 AND preferred_radius_km <= 200),
  preferred_food_type TEXT NOT NULL DEFAULT 'BOTH' CHECK (preferred_food_type IN ('COOKED', 'PACKAGED', 'BOTH')),
  preferred_dietary TEXT NOT NULL DEFAULT 'ANY' CHECK (preferred_dietary IN ('VEGETARIAN', 'VEGAN', 'ANY')),
  required_by TIMESTAMPTZ NOT NULL,
  special_dietary_notes TEXT NOT NULL DEFAULT '',
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

-- 2.7 donation_requests
CREATE TABLE IF NOT EXISTS public.donation_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  donation_id UUID NOT NULL REFERENCES public.donations(id) ON DELETE CASCADE,
  ngo_org_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  requested_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  requested_quantity NUMERIC(10, 2) NOT NULL CHECK (requested_quantity > 0),
  message TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'PENDING' CHECK (
    status IN ('PENDING', 'ACCEPTED', 'PARTIALLY_ALLOCATED', 'REJECTED', 'CANCELLED')
  ),
  match_score NUMERIC(5, 2),
  match_breakdown JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

-- 2.8 donation_allocations
CREATE TABLE IF NOT EXISTS public.donation_allocations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  donation_id UUID NOT NULL REFERENCES public.donations(id) ON DELETE CASCADE,
  request_id UUID UNIQUE REFERENCES public.donation_requests(id) ON DELETE SET NULL,
  ngo_org_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  donor_org_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  allocated_quantity NUMERIC(10, 2) NOT NULL CHECK (allocated_quantity > 0),
  status TEXT NOT NULL DEFAULT 'ACCEPTED' CHECK (
    status IN ('ACCEPTED', 'PICKUP_SCHEDULED', 'COLLECTED', 'DELIVERED', 'COMPLETED', 'CANCELLED')
  ),
  donor_handover_confirmed_at TIMESTAMPTZ,
  ngo_receipt_confirmed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

-- 2.9 pickup_schedules
CREATE TABLE IF NOT EXISTS public.pickup_schedules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  allocation_id UUID NOT NULL UNIQUE REFERENCES public.donation_allocations(id) ON DELETE CASCADE,
  donation_id UUID NOT NULL REFERENCES public.donations(id) ON DELETE CASCADE,
  donor_org_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  ngo_org_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  scheduled_for TIMESTAMPTZ NOT NULL,
  pickup_contact_name TEXT NOT NULL,
  pickup_contact_phone TEXT NOT NULL,
  vehicle_notes TEXT NOT NULL DEFAULT '',
  pickup_instructions TEXT NOT NULL DEFAULT '',
  scheduled_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'SCHEDULED' CHECK (status IN ('SCHEDULED', 'RESCHEDULED', 'COMPLETED', 'CANCELLED')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

-- 2.10 donation_status_history
CREATE TABLE IF NOT EXISTS public.donation_status_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  donation_id UUID NOT NULL REFERENCES public.donations(id) ON DELETE CASCADE,
  allocation_id UUID REFERENCES public.donation_allocations(id) ON DELETE SET NULL,
  previous_status TEXT,
  new_status TEXT NOT NULL,
  changed_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

-- 2.11 notifications
CREATE TABLE IF NOT EXISTS public.notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  organization_id UUID REFERENCES public.organizations(id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  link_path TEXT,
  is_read BOOLEAN NOT NULL DEFAULT false,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

-- 2.12 impact_records
CREATE TABLE IF NOT EXISTS public.impact_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  allocation_id UUID NOT NULL UNIQUE REFERENCES public.donation_allocations(id) ON DELETE CASCADE,
  donation_id UUID NOT NULL REFERENCES public.donations(id) ON DELETE CASCADE,
  donor_org_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  ngo_org_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  donation_type TEXT NOT NULL CHECK (donation_type IN ('COOKED', 'PACKAGED')),
  quantity_delivered NUMERIC(10, 2) NOT NULL CHECK (quantity_delivered > 0),
  unit TEXT NOT NULL,
  weight_kg NUMERIC(10, 2),
  confirmed_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  is_verified_delivery BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

-- ----------------------------------------------------------------------------
-- 3. Indexes
-- ----------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_organizations_owner ON public.organizations(owner_id);
CREATE INDEX IF NOT EXISTS idx_organizations_role_verif ON public.organizations(role, verification_status);
CREATE INDEX IF NOT EXISTS idx_donations_status_expiry ON public.donations(status, expiry_at);
CREATE INDEX IF NOT EXISTS idx_donations_donor_org ON public.donations(donor_org_id);
CREATE INDEX IF NOT EXISTS idx_ngo_requirements_org_active ON public.ngo_requirements(ngo_org_id, is_active);
CREATE INDEX IF NOT EXISTS idx_donation_requests_donation ON public.donation_requests(donation_id, status);
CREATE INDEX IF NOT EXISTS idx_donation_requests_ngo ON public.donation_requests(ngo_org_id, status);
CREATE INDEX IF NOT EXISTS idx_allocations_donation ON public.donation_allocations(donation_id);
CREATE INDEX IF NOT EXISTS idx_allocations_ngo ON public.donation_allocations(ngo_org_id);
CREATE INDEX IF NOT EXISTS idx_status_history_donation ON public.donation_status_history(donation_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_notifications_user_unread ON public.notifications(user_id, is_read, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_impact_records_confirmed ON public.impact_records(confirmed_at DESC);

-- Prevent duplicate active PENDING requests from the same NGO on the same donation
CREATE UNIQUE INDEX IF NOT EXISTS idx_unique_pending_request_per_ngo
  ON public.donation_requests(donation_id, ngo_org_id)
  WHERE status = 'PENDING';

-- ----------------------------------------------------------------------------
-- 4. Updated_at Triggers
-- ----------------------------------------------------------------------------
DROP TRIGGER IF EXISTS trg_profiles_updated_at ON public.profiles;
CREATE TRIGGER trg_profiles_updated_at BEFORE UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_organizations_updated_at ON public.organizations;
CREATE TRIGGER trg_organizations_updated_at BEFORE UPDATE ON public.organizations FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_verifications_updated_at ON public.organization_verifications;
CREATE TRIGGER trg_verifications_updated_at BEFORE UPDATE ON public.organization_verifications FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_donations_updated_at ON public.donations;
CREATE TRIGGER trg_donations_updated_at BEFORE UPDATE ON public.donations FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_ngo_requirements_updated_at ON public.ngo_requirements;
CREATE TRIGGER trg_ngo_requirements_updated_at BEFORE UPDATE ON public.ngo_requirements FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_donation_requests_updated_at ON public.donation_requests;
CREATE TRIGGER trg_donation_requests_updated_at BEFORE UPDATE ON public.donation_requests FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_allocations_updated_at ON public.donation_allocations;
CREATE TRIGGER trg_allocations_updated_at BEFORE UPDATE ON public.donation_allocations FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_pickup_schedules_updated_at ON public.pickup_schedules;
CREATE TRIGGER trg_pickup_schedules_updated_at BEFORE UPDATE ON public.pickup_schedules FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 5. Auth & Notification Triggers
-- ----------------------------------------------------------------------------

-- 5.1 Auto-create Profile on signup (blocks self-registration as ADMIN)
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_role TEXT;
BEGIN
  v_role := upper(COALESCE(NEW.raw_user_meta_data ->> 'role', 'DONOR'));
  IF v_role NOT IN ('DONOR', 'NGO') THEN
    v_role := 'DONOR';
  END IF;

  INSERT INTO public.profiles (id, email, full_name, phone, role)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data ->> 'full_name', ''),
    NEW.raw_user_meta_data ->> 'phone',
    v_role
  )
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- 5.2 Notify Donor when an NGO submits a new donation request
CREATE OR REPLACE FUNCTION public.notify_donor_on_request()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_don public.donations%ROWTYPE;
  v_donor_org public.organizations%ROWTYPE;
  v_ngo_org public.organizations%ROWTYPE;
BEGIN
  SELECT * INTO v_don FROM public.donations WHERE id = NEW.donation_id;
  IF NOT FOUND THEN
    RETURN NEW;
  END IF;

  SELECT * INTO v_donor_org FROM public.organizations WHERE id = v_don.donor_org_id;
  SELECT * INTO v_ngo_org FROM public.organizations WHERE id = NEW.ngo_org_id;

  IF v_donor_org.owner_id IS NOT NULL THEN
    INSERT INTO public.notifications (
      user_id, organization_id, type, title, message, link_path, metadata
    ) VALUES (
      v_donor_org.owner_id,
      v_donor_org.id,
      'NEW_REQUEST',
      'New NGO donation request',
      format('%s requested %s %s of "%s".', COALESCE(v_ngo_org.name, 'An NGO'), NEW.requested_quantity, v_don.unit, v_don.title),
      '/donor/matches',
      jsonb_build_object('donation_id', v_don.id, 'request_id', NEW.id)
    );
  END IF;

  IF v_don.status = 'AVAILABLE' THEN
    UPDATE public.donations SET status = 'REQUESTED' WHERE id = v_don.id;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notify_donor_on_request ON public.donation_requests;
CREATE TRIGGER trg_notify_donor_on_request
  AFTER INSERT ON public.donation_requests
  FOR EACH ROW EXECUTE FUNCTION public.notify_donor_on_request();

-- ----------------------------------------------------------------------------
-- 6. Role & RLS Integrity Helper Functions
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.current_user_role()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT role FROM public.profiles WHERE id = auth.uid();
$$;

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE((SELECT role = 'ADMIN' FROM public.profiles WHERE id = auth.uid()), false);
$$;

CREATE OR REPLACE FUNCTION public.is_verified_ngo(p_user_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.organizations
    WHERE owner_id = p_user_id
      AND role = 'NGO'
      AND verification_status = 'VERIFIED'
      AND is_active = true
  );
$$;

-- Prevents subquery column ambiguity and blocks non-admin changes to immutable org fields
CREATE OR REPLACE FUNCTION public.org_immutable_fields_unchanged(
  p_org_id UUID,
  p_owner_id UUID,
  p_role TEXT,
  p_verification_status TEXT
)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.organizations o
    WHERE o.id = p_org_id
      AND o.owner_id = p_owner_id
      AND o.role = p_role
      AND o.verification_status = p_verification_status
  );
$$;

-- Prevents donors from altering safety flags, quantities, or bypassing lifecycle RPCs via direct UPDATE
CREATE OR REPLACE FUNCTION public.donor_donation_update_allowed(
  p_donation_id UUID,
  p_new_donor_org_id UUID,
  p_new_safety_flagged BOOLEAN,
  p_new_flag_reason TEXT,
  p_new_available_qty NUMERIC,
  p_new_status TEXT
)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.donations d
    WHERE d.id = p_donation_id
      AND d.donor_org_id = p_new_donor_org_id
      AND d.safety_flagged = p_new_safety_flagged
      AND d.flag_reason IS NOT DISTINCT FROM p_new_flag_reason
      AND d.available_quantity = p_new_available_qty
      AND (
        p_new_status = d.status
        OR (
          p_new_status = 'CANCELLED'
          AND d.status NOT IN ('COMPLETED', 'DELIVERED', 'CANCELLED')
        )
      )
  );
$$;

-- Organization PII privacy gate: private contact fields (email, phone, registration_number,
-- contact_person, street address) are only exposed to org owner, admins, or counterparties
-- sharing an active/completed allocation for legitimate pickup coordination.
CREATE OR REPLACE FUNCTION public.can_view_org_private_details(p_org_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.donation_allocations da
    JOIN public.organizations my_org
      ON (my_org.id = da.donor_org_id OR my_org.id = da.ngo_org_id)
    WHERE my_org.owner_id = auth.uid()
      AND (da.donor_org_id = p_org_id OR da.ngo_org_id = p_org_id)
      AND da.status <> 'CANCELLED'
  );
$$;

-- Safe non-PII organization directory for smart matching & discovery (excludes email, phone,
-- contact_person, registration_number, street address, pin_code, and owner_id).
CREATE OR REPLACE FUNCTION public.get_matchable_organizations()
RETURNS TABLE (
  id UUID,
  role TEXT,
  org_type TEXT,
  name TEXT,
  city TEXT,
  district TEXT,
  state TEXT,
  latitude DOUBLE PRECISION,
  longitude DOUBLE PRECISION,
  description TEXT,
  verification_status TEXT,
  is_active BOOLEAN,
  created_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    o.id,
    o.role,
    o.org_type,
    o.name,
    o.city,
    o.district,
    o.state,
    o.latitude,
    o.longitude,
    o.description,
    o.verification_status,
    o.is_active,
    o.created_at,
    o.updated_at
  FROM public.organizations o
  WHERE auth.uid() IS NOT NULL
    AND o.is_active = true
    AND (
      o.role = 'DONOR'
      OR (o.role = 'NGO' AND o.verification_status = 'VERIFIED')
    );
$$;

-- Validates donation_status_history inserts: restricts to owning donor, involved verified NGO,
-- or admin, and enforces valid donation relationships and permitted status transitions.
CREATE OR REPLACE FUNCTION public.can_insert_donation_status_history(
  p_donation_id UUID,
  p_allocation_id UUID,
  p_previous_status TEXT,
  p_new_status TEXT
)
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_don public.donations%ROWTYPE;
  v_alloc public.donation_allocations%ROWTYPE;
  v_is_donor BOOLEAN;
  v_is_involved_ngo BOOLEAN;
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN false;
  END IF;

  IF p_new_status NOT IN (
    'AVAILABLE', 'REQUESTED', 'ACCEPTED', 'PICKUP_SCHEDULED',
    'COLLECTED', 'DELIVERED', 'COMPLETED', 'REJECTED', 'CANCELLED', 'EXPIRED'
  ) THEN
    RETURN false;
  END IF;

  SELECT * INTO v_don FROM public.donations WHERE id = p_donation_id;
  IF NOT FOUND THEN
    RETURN false;
  END IF;

  IF p_allocation_id IS NOT NULL THEN
    SELECT * INTO v_alloc FROM public.donation_allocations WHERE id = p_allocation_id;
    IF NOT FOUND OR v_alloc.donation_id <> p_donation_id THEN
      RETURN false;
    END IF;
  END IF;

  IF public.is_admin() THEN
    RETURN true;
  END IF;

  v_is_donor := EXISTS (
    SELECT 1 FROM public.organizations o
    WHERE o.id = v_don.donor_org_id AND o.owner_id = auth.uid() AND o.role = 'DONOR'
  );

  IF v_is_donor THEN
    IF p_previous_status IS NULL AND p_new_status = 'AVAILABLE' AND v_don.status = 'AVAILABLE' THEN
      RETURN true;
    END IF;
    IF p_new_status = 'CANCELLED'
       AND v_don.status = 'CANCELLED'
       AND p_previous_status IN ('AVAILABLE', 'REQUESTED', 'ACCEPTED', 'PICKUP_SCHEDULED', 'COLLECTED') THEN
      RETURN true;
    END IF;
    IF p_new_status IN ('REQUESTED', 'ACCEPTED', 'PICKUP_SCHEDULED', 'COLLECTED', 'REJECTED')
       AND p_previous_status IS DISTINCT FROM p_new_status
       AND v_don.status = p_new_status THEN
      RETURN true;
    END IF;
    RETURN false;
  END IF;

  v_is_involved_ngo := EXISTS (
    SELECT 1 FROM public.organizations o
    WHERE o.owner_id = auth.uid()
      AND o.role = 'NGO'
      AND o.verification_status = 'VERIFIED'
      AND (
        EXISTS (
          SELECT 1 FROM public.donation_requests dr
          WHERE dr.donation_id = p_donation_id AND dr.ngo_org_id = o.id
        )
        OR EXISTS (
          SELECT 1 FROM public.donation_allocations da
          WHERE da.donation_id = p_donation_id AND da.ngo_org_id = o.id
            AND (p_allocation_id IS NULL OR da.id = p_allocation_id)
        )
      )
  );

  IF v_is_involved_ngo THEN
    IF p_new_status IN ('REQUESTED', 'PICKUP_SCHEDULED', 'COLLECTED', 'DELIVERED', 'COMPLETED', 'CANCELLED')
       AND p_previous_status IS DISTINCT FROM p_new_status THEN
      RETURN true;
    END IF;
  END IF;

  RETURN false;
END;
$$;

-- ----------------------------------------------------------------------------
-- 7. Transaction-Safe RPC Functions
-- ----------------------------------------------------------------------------

-- 7.1 Allocate a donation request (supports partial allocation & prevents oversubscription)
CREATE OR REPLACE FUNCTION public.allocate_donation_request(
  p_request_id UUID,
  p_allocated_qty NUMERIC,
  p_notes TEXT DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_req public.donation_requests%ROWTYPE;
  v_don public.donations%ROWTYPE;
  v_donor_org public.organizations%ROWTYPE;
  v_ngo_org public.organizations%ROWTYPE;
  v_new_available NUMERIC(10, 2);
  v_new_don_status TEXT;
  v_alloc_id UUID;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF p_allocated_qty IS NULL OR p_allocated_qty <= 0 THEN
    RAISE EXCEPTION 'Allocated quantity must be greater than zero';
  END IF;

  -- Lock request row
  SELECT * INTO v_req
  FROM public.donation_requests
  WHERE id = p_request_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Donation request not found';
  END IF;

  IF v_req.status <> 'PENDING' THEN
    RAISE EXCEPTION 'Only pending requests can be allocated (current status: %)', v_req.status;
  END IF;

  -- Lock donation row
  SELECT * INTO v_don
  FROM public.donations
  WHERE id = v_req.donation_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Donation not found';
  END IF;

  SELECT * INTO v_donor_org FROM public.organizations WHERE id = v_don.donor_org_id;
  SELECT * INTO v_ngo_org FROM public.organizations WHERE id = v_req.ngo_org_id;

  IF v_donor_org.owner_id <> auth.uid() AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'Only the owning donor or an administrator can allocate this donation';
  END IF;

  IF v_ngo_org.verification_status <> 'VERIFIED' THEN
    RAISE EXCEPTION 'Cannot allocate to an unverified NGO';
  END IF;

  IF v_don.safety_flagged THEN
    RAISE EXCEPTION 'Donation is flagged for safety review and cannot be allocated';
  END IF;

  IF v_don.expiry_at <= timezone('utc', now()) THEN
    UPDATE public.donations SET status = 'EXPIRED' WHERE id = v_don.id;
    RAISE EXCEPTION 'Donation has expired and cannot be allocated';
  END IF;

  IF v_don.status IN ('CANCELLED', 'REJECTED', 'EXPIRED', 'COMPLETED', 'DELIVERED') THEN
    RAISE EXCEPTION 'Donation is no longer open for allocation (status: %)', v_don.status;
  END IF;

  IF p_allocated_qty > v_don.available_quantity THEN
    RAISE EXCEPTION 'Allocated quantity (%) exceeds available quantity (%)', p_allocated_qty, v_don.available_quantity;
  END IF;

  IF p_allocated_qty > v_req.requested_quantity THEN
    RAISE EXCEPTION 'Allocated quantity (%) cannot exceed requested quantity (%)', p_allocated_qty, v_req.requested_quantity;
  END IF;

  -- Prevent duplicate allocation on same request
  IF EXISTS (SELECT 1 FROM public.donation_allocations WHERE request_id = p_request_id) THEN
    RAISE EXCEPTION 'Request already has an allocation';
  END IF;

  v_new_available := v_don.available_quantity - p_allocated_qty;
  v_new_don_status := CASE WHEN v_new_available = 0 THEN 'ACCEPTED' ELSE 'AVAILABLE' END;

  INSERT INTO public.donation_allocations (
    donation_id, request_id, ngo_org_id, donor_org_id, allocated_quantity, status
  ) VALUES (
    v_don.id, v_req.id, v_req.ngo_org_id, v_don.donor_org_id, p_allocated_qty, 'ACCEPTED'
  )
  RETURNING id INTO v_alloc_id;

  UPDATE public.donation_requests
  SET status = CASE WHEN p_allocated_qty < v_req.requested_quantity THEN 'PARTIALLY_ALLOCATED' ELSE 'ACCEPTED' END
  WHERE id = v_req.id;

  UPDATE public.donations
  SET available_quantity = v_new_available,
      status = v_new_don_status
  WHERE id = v_don.id;

  INSERT INTO public.donation_status_history (
    donation_id, allocation_id, previous_status, new_status, changed_by, notes
  ) VALUES (
    v_don.id,
    v_alloc_id,
    v_don.status,
    v_new_don_status,
    auth.uid(),
    COALESCE(p_notes, format('Allocated %s %s to %s', p_allocated_qty, v_don.unit, v_ngo_org.name))
  );

  INSERT INTO public.notifications (user_id, organization_id, type, title, message, link_path, metadata)
  VALUES (
    v_ngo_org.owner_id,
    v_ngo_org.id,
    'ALLOCATION_ACCEPTED',
    'Donation request accepted',
    format('%s allocated %s %s of "%s" to your organization.', v_donor_org.name, p_allocated_qty, v_don.unit, v_don.title),
    '/ngo/accepted',
    jsonb_build_object('donation_id', v_don.id, 'allocation_id', v_alloc_id)
  );

  RETURN v_alloc_id;
END;
$$;

-- 7.1b Direct Allocation to a Recommended Verified NGO (supports partial split allocation)
CREATE OR REPLACE FUNCTION public.allocate_donation_direct(
  p_donation_id UUID,
  p_ngo_org_id UUID,
  p_allocated_qty NUMERIC,
  p_notes TEXT DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_don public.donations%ROWTYPE;
  v_donor_org public.organizations%ROWTYPE;
  v_ngo_org public.organizations%ROWTYPE;
  v_new_available NUMERIC(10, 2);
  v_new_don_status TEXT;
  v_alloc_id UUID;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF p_allocated_qty IS NULL OR p_allocated_qty <= 0 THEN
    RAISE EXCEPTION 'Allocated quantity must be greater than zero';
  END IF;

  SELECT * INTO v_don FROM public.donations WHERE id = p_donation_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Donation not found'; END IF;

  SELECT * INTO v_donor_org FROM public.organizations WHERE id = v_don.donor_org_id;
  SELECT * INTO v_ngo_org FROM public.organizations WHERE id = p_ngo_org_id;

  IF NOT FOUND OR v_ngo_org.role <> 'NGO' THEN
    RAISE EXCEPTION 'Target NGO not found';
  END IF;

  IF v_donor_org.owner_id <> auth.uid() AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'Only the owning donor or an administrator can allocate this donation';
  END IF;

  IF v_ngo_org.verification_status <> 'VERIFIED' THEN
    RAISE EXCEPTION 'Cannot allocate to an unverified NGO';
  END IF;

  IF v_don.safety_flagged THEN
    RAISE EXCEPTION 'Donation is flagged for safety review and cannot be allocated';
  END IF;

  IF v_don.expiry_at <= timezone('utc', now()) THEN
    UPDATE public.donations SET status = 'EXPIRED' WHERE id = v_don.id;
    RAISE EXCEPTION 'Donation has expired and cannot be allocated';
  END IF;

  IF v_don.status IN ('CANCELLED', 'REJECTED', 'EXPIRED', 'COMPLETED', 'DELIVERED') THEN
    RAISE EXCEPTION 'Donation is no longer open for allocation (status: %)', v_don.status;
  END IF;

  IF p_allocated_qty > v_don.available_quantity THEN
    RAISE EXCEPTION 'Allocated quantity (%) exceeds available quantity (%)', p_allocated_qty, v_don.available_quantity;
  END IF;

  v_new_available := v_don.available_quantity - p_allocated_qty;
  v_new_don_status := CASE WHEN v_new_available = 0 THEN 'ACCEPTED' ELSE 'AVAILABLE' END;

  INSERT INTO public.donation_allocations (
    donation_id, request_id, ngo_org_id, donor_org_id, allocated_quantity, status
  ) VALUES (
    v_don.id, NULL, v_ngo_org.id, v_don.donor_org_id, p_allocated_qty, 'ACCEPTED'
  )
  RETURNING id INTO v_alloc_id;

  UPDATE public.donations
  SET available_quantity = v_new_available,
      status = v_new_don_status
  WHERE id = v_don.id;

  INSERT INTO public.donation_status_history (
    donation_id, allocation_id, previous_status, new_status, changed_by, notes
  ) VALUES (
    v_don.id,
    v_alloc_id,
    v_don.status,
    v_new_don_status,
    auth.uid(),
    COALESCE(p_notes, format('Directly allocated %s %s to recommended NGO %s', p_allocated_qty, v_don.unit, v_ngo_org.name))
  );

  INSERT INTO public.notifications (user_id, organization_id, type, title, message, link_path, metadata)
  VALUES (
    v_ngo_org.owner_id,
    v_ngo_org.id,
    'ALLOCATION_ACCEPTED',
    'Surplus food allocated to your NGO',
    format('%s allocated %s %s of "%s" to your organization.', v_donor_org.name, p_allocated_qty, v_don.unit, v_don.title),
    '/ngo/accepted',
    jsonb_build_object('donation_id', v_don.id, 'allocation_id', v_alloc_id)
  );

  RETURN v_alloc_id;
END;
$$;

-- 7.2 Schedule Pickup for an Allocation
CREATE OR REPLACE FUNCTION public.schedule_allocation_pickup(
  p_allocation_id UUID,
  p_scheduled_for TIMESTAMPTZ,
  p_contact_name TEXT,
  p_contact_phone TEXT,
  p_vehicle_notes TEXT DEFAULT '',
  p_instructions TEXT DEFAULT ''
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_alloc public.donation_allocations%ROWTYPE;
  v_don public.donations%ROWTYPE;
  v_donor_org public.organizations%ROWTYPE;
  v_ngo_org public.organizations%ROWTYPE;
  v_schedule_id UUID;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT * INTO v_alloc FROM public.donation_allocations WHERE id = p_allocation_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Allocation not found'; END IF;

  SELECT * INTO v_don FROM public.donations WHERE id = v_alloc.donation_id FOR UPDATE;
  SELECT * INTO v_donor_org FROM public.organizations WHERE id = v_alloc.donor_org_id;
  SELECT * INTO v_ngo_org FROM public.organizations WHERE id = v_alloc.ngo_org_id;

  IF auth.uid() <> v_donor_org.owner_id AND auth.uid() <> v_ngo_org.owner_id AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'Not authorized to schedule pickup for this allocation';
  END IF;

  INSERT INTO public.pickup_schedules (
    allocation_id, donation_id, donor_org_id, ngo_org_id,
    scheduled_for, pickup_contact_name, pickup_contact_phone,
    vehicle_notes, pickup_instructions, scheduled_by, status
  ) VALUES (
    v_alloc.id, v_alloc.donation_id, v_alloc.donor_org_id, v_alloc.ngo_org_id,
    p_scheduled_for, p_contact_name, p_contact_phone,
    COALESCE(p_vehicle_notes, ''), COALESCE(p_instructions, ''), auth.uid(), 'SCHEDULED'
  )
  ON CONFLICT (allocation_id) DO UPDATE SET
    scheduled_for = EXCLUDED.scheduled_for,
    pickup_contact_name = EXCLUDED.pickup_contact_name,
    pickup_contact_phone = EXCLUDED.pickup_contact_phone,
    vehicle_notes = EXCLUDED.vehicle_notes,
    pickup_instructions = EXCLUDED.pickup_instructions,
    status = 'RESCHEDULED'
  RETURNING id INTO v_schedule_id;

  UPDATE public.donation_allocations
  SET status = 'PICKUP_SCHEDULED'
  WHERE id = v_alloc.id;

  IF v_don.available_quantity = 0 THEN
    UPDATE public.donations SET status = 'PICKUP_SCHEDULED' WHERE id = v_don.id;
  END IF;

  INSERT INTO public.donation_status_history (
    donation_id, allocation_id, previous_status, new_status, changed_by, notes
  ) VALUES (
    v_don.id, v_alloc.id, v_alloc.status, 'PICKUP_SCHEDULED', auth.uid(),
    format('Pickup scheduled for %s', to_char(p_scheduled_for, 'YYYY-MM-DD HH24:MI UTC'))
  );

  -- Notify the other party
  INSERT INTO public.notifications (user_id, organization_id, type, title, message, link_path)
  VALUES (
    CASE WHEN auth.uid() = v_donor_org.owner_id THEN v_ngo_org.owner_id ELSE v_donor_org.owner_id END,
    CASE WHEN auth.uid() = v_donor_org.owner_id THEN v_ngo_org.id ELSE v_donor_org.id END,
    'PICKUP_SCHEDULED',
    'Pickup scheduled',
    format('Collection for "%s" has been scheduled.', v_don.title),
    CASE WHEN auth.uid() = v_donor_org.owner_id THEN '/ngo/pickups' ELSE '/donor/pickups' END
  );

  RETURN v_schedule_id;
END;
$$;

-- 7.3 Transition Allocation Status (COLLECTED / DELIVERED / COMPLETED)
CREATE OR REPLACE FUNCTION public.transition_allocation_status(
  p_allocation_id UUID,
  p_new_status TEXT,
  p_notes TEXT DEFAULT NULL
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_alloc public.donation_allocations%ROWTYPE;
  v_don public.donations%ROWTYPE;
  v_donor_org public.organizations%ROWTYPE;
  v_ngo_org public.organizations%ROWTYPE;
  v_prev TEXT;
  v_weight NUMERIC(10, 2);
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT * INTO v_alloc FROM public.donation_allocations WHERE id = p_allocation_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Allocation not found'; END IF;

  SELECT * INTO v_don FROM public.donations WHERE id = v_alloc.donation_id FOR UPDATE;
  SELECT * INTO v_donor_org FROM public.organizations WHERE id = v_alloc.donor_org_id;
  SELECT * INTO v_ngo_org FROM public.organizations WHERE id = v_alloc.ngo_org_id;

  v_prev := v_alloc.status;

  IF p_new_status = 'COLLECTED' THEN
    IF auth.uid() <> v_donor_org.owner_id AND auth.uid() <> v_ngo_org.owner_id AND NOT public.is_admin() THEN
      RAISE EXCEPTION 'Unauthorized';
    END IF;
    UPDATE public.donation_allocations
    SET status = 'COLLECTED',
        donor_handover_confirmed_at = COALESCE(donor_handover_confirmed_at, timezone('utc', now()))
    WHERE id = v_alloc.id;

    IF v_don.available_quantity = 0 THEN
      UPDATE public.donations SET status = 'COLLECTED' WHERE id = v_don.id;
    END IF;

  ELSIF p_new_status IN ('DELIVERED', 'COMPLETED') THEN
    IF auth.uid() <> v_ngo_org.owner_id AND NOT public.is_admin() THEN
      RAISE EXCEPTION 'Only the recipient NGO or an administrator can confirm receipt';
    END IF;
    UPDATE public.donation_allocations
    SET status = 'COMPLETED',
        ngo_receipt_confirmed_at = timezone('utc', now())
    WHERE id = v_alloc.id;

    UPDATE public.pickup_schedules SET status = 'COMPLETED' WHERE allocation_id = v_alloc.id;

    -- Mark donation COMPLETED if no remaining quantity and no other uncompleted allocations
    IF v_don.available_quantity = 0 AND NOT EXISTS (
      SELECT 1 FROM public.donation_allocations
      WHERE donation_id = v_don.id AND id <> v_alloc.id AND status NOT IN ('COMPLETED', 'CANCELLED')
    ) THEN
      UPDATE public.donations SET status = 'COMPLETED' WHERE id = v_don.id;
    END IF;

    -- Compute verified impact weight if available
    v_weight := CASE
      WHEN v_don.unit = 'kg' THEN v_alloc.allocated_quantity
      WHEN v_don.unit = 'grams' THEN ROUND(v_alloc.allocated_quantity / 1000.0, 2)
      WHEN v_don.approximate_weight_kg IS NOT NULL AND v_don.total_quantity > 0
        THEN ROUND((v_alloc.allocated_quantity / v_don.total_quantity) * v_don.approximate_weight_kg, 2)
      ELSE NULL
    END;

    INSERT INTO public.impact_records (
      allocation_id, donation_id, donor_org_id, ngo_org_id,
      donation_type, quantity_delivered, unit, weight_kg, is_verified_delivery
    ) VALUES (
      v_alloc.id, v_don.id, v_alloc.donor_org_id, v_alloc.ngo_org_id,
      v_don.donation_type, v_alloc.allocated_quantity, v_don.unit, v_weight, true
    )
    ON CONFLICT (allocation_id) DO NOTHING;

  ELSE
    RAISE EXCEPTION 'Unsupported status transition: %', p_new_status;
  END IF;

  INSERT INTO public.donation_status_history (
    donation_id, allocation_id, previous_status, new_status, changed_by, notes
  ) VALUES (
    v_don.id, v_alloc.id, v_prev, CASE WHEN p_new_status = 'DELIVERED' THEN 'COMPLETED' ELSE p_new_status END, auth.uid(), p_notes
  );

  INSERT INTO public.notifications (user_id, organization_id, type, title, message, link_path)
  VALUES (
    CASE WHEN auth.uid() = v_donor_org.owner_id THEN v_ngo_org.owner_id ELSE v_donor_org.owner_id END,
    CASE WHEN auth.uid() = v_donor_org.owner_id THEN v_ngo_org.id ELSE v_donor_org.id END,
    CASE WHEN p_new_status = 'COLLECTED' THEN 'COLLECTION_CONFIRMED' ELSE 'DELIVERY_CONFIRMED' END,
    CASE WHEN p_new_status = 'COLLECTED' THEN 'Handover confirmed' ELSE 'Delivery confirmed' END,
    format('Status for "%s" updated to %s.', v_don.title, p_new_status),
    CASE WHEN auth.uid() = v_donor_org.owner_id THEN '/ngo/history' ELSE '/donor/history' END
  );
END;
$$;

-- 7.4 Admin Verification RPC
CREATE OR REPLACE FUNCTION public.review_ngo_verification(
  p_org_id UUID,
  p_decision TEXT,
  p_notes TEXT DEFAULT NULL
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_org public.organizations%ROWTYPE;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Only administrators can verify NGOs';
  END IF;

  IF p_decision NOT IN ('VERIFIED', 'REJECTED', 'PENDING') THEN
    RAISE EXCEPTION 'Invalid verification decision';
  END IF;

  SELECT * INTO v_org FROM public.organizations WHERE id = p_org_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Organization not found'; END IF;

  UPDATE public.organizations
  SET verification_status = p_decision
  WHERE id = p_org_id;

  UPDATE public.organization_verifications
  SET status = p_decision,
      reviewed_by = auth.uid(),
      reviewer_notes = p_notes,
      reviewed_at = timezone('utc', now())
  WHERE organization_id = p_org_id;

  INSERT INTO public.notifications (user_id, organization_id, type, title, message, link_path)
  VALUES (
    v_org.owner_id,
    v_org.id,
    'NGO_VERIFICATION',
    format('Organization verification %s', lower(p_decision)),
    COALESCE(p_notes, format('%s verification status is now %s.', v_org.name, p_decision)),
    '/ngo/profile'
  );
END;
$$;

-- 7.5 Admin Flag Donation RPC
CREATE OR REPLACE FUNCTION public.flag_donation(
  p_donation_id UUID,
  p_flagged BOOLEAN,
  p_reason TEXT DEFAULT NULL
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_don public.donations%ROWTYPE;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Only administrators can flag donations';
  END IF;

  SELECT * INTO v_don FROM public.donations WHERE id = p_donation_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Donation not found'; END IF;

  UPDATE public.donations
  SET safety_flagged = p_flagged,
      flag_reason = p_reason
  WHERE id = p_donation_id;

  INSERT INTO public.donation_status_history (
    donation_id, previous_status, new_status, changed_by, notes
  ) VALUES (
    v_don.id, v_don.status, v_don.status, auth.uid(),
    CASE WHEN p_flagged THEN COALESCE('Flagged by admin: ' || p_reason, 'Flagged by admin') ELSE 'Safety flag cleared by admin' END
  );
END;
$$;

-- ----------------------------------------------------------------------------
-- 8. Row Level Security (RLS)
-- ----------------------------------------------------------------------------
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.organizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.organization_verifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.donations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.donation_images ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ngo_requirements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.donation_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.donation_allocations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pickup_schedules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.donation_status_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.impact_records ENABLE ROW LEVEL SECURITY;

-- profiles
DROP POLICY IF EXISTS "profiles_select_own_or_admin" ON public.profiles;
CREATE POLICY "profiles_select_own_or_admin" ON public.profiles
  FOR SELECT USING (id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS "profiles_update_own" ON public.profiles;
CREATE POLICY "profiles_update_own" ON public.profiles
  FOR UPDATE USING (id = auth.uid())
  WITH CHECK (id = auth.uid() AND role = public.current_user_role());

-- organizations (private contact details restricted to owner, admin, or allocated pickup counterparties)
DROP POLICY IF EXISTS "organizations_select_authenticated" ON public.organizations;
DROP POLICY IF EXISTS "organizations_select_restricted" ON public.organizations;
CREATE POLICY "organizations_select_restricted" ON public.organizations
  FOR SELECT TO authenticated
  USING (
    owner_id = auth.uid()
    OR public.is_admin()
    OR public.can_view_org_private_details(id)
  );

DROP POLICY IF EXISTS "organizations_insert_own" ON public.organizations;
CREATE POLICY "organizations_insert_own" ON public.organizations
  FOR INSERT TO authenticated
  WITH CHECK (
    owner_id = auth.uid()
    AND verification_status = 'PENDING'
    AND role = public.current_user_role()
  );

DROP POLICY IF EXISTS "organizations_update_own_non_verif" ON public.organizations;
CREATE POLICY "organizations_update_own_non_verif" ON public.organizations
  FOR UPDATE TO authenticated
  USING (owner_id = auth.uid() OR public.is_admin())
  WITH CHECK (
    public.is_admin()
    OR (
      owner_id = auth.uid()
      AND public.org_immutable_fields_unchanged(id, owner_id, role, verification_status)
    )
  );

-- organization_verifications
DROP POLICY IF EXISTS "verifications_select_owner_or_admin" ON public.organization_verifications;
CREATE POLICY "verifications_select_owner_or_admin" ON public.organization_verifications
  FOR SELECT TO authenticated
  USING (submitted_by = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS "verifications_insert_owner" ON public.organization_verifications;
CREATE POLICY "verifications_insert_owner" ON public.organization_verifications
  FOR INSERT TO authenticated
  WITH CHECK (
    submitted_by = auth.uid()
    AND status = 'PENDING'
    AND EXISTS (
      SELECT 1 FROM public.organizations o
      WHERE o.id = organization_id AND o.owner_id = auth.uid()
    )
  );

-- donations
DROP POLICY IF EXISTS "donations_select_authenticated" ON public.donations;
CREATE POLICY "donations_select_authenticated" ON public.donations
  FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "donations_insert_donor_owner" ON public.donations;
CREATE POLICY "donations_insert_donor_owner" ON public.donations
  FOR INSERT TO authenticated
  WITH CHECK (
    created_by = auth.uid()
    AND available_quantity = total_quantity
    AND safety_flagged = false
    AND status = 'AVAILABLE'
    AND EXISTS (
      SELECT 1 FROM public.organizations o
      WHERE o.id = donor_org_id AND o.owner_id = auth.uid() AND o.role = 'DONOR'
    )
  );

DROP POLICY IF EXISTS "donations_update_donor_owner_or_admin" ON public.donations;
CREATE POLICY "donations_update_donor_owner_or_admin" ON public.donations
  FOR UPDATE TO authenticated
  USING (
    public.is_admin()
    OR EXISTS (SELECT 1 FROM public.organizations o WHERE o.id = donor_org_id AND o.owner_id = auth.uid())
  )
  WITH CHECK (
    public.is_admin()
    OR (
      EXISTS (SELECT 1 FROM public.organizations o WHERE o.id = donor_org_id AND o.owner_id = auth.uid())
      AND public.donor_donation_update_allowed(id, donor_org_id, safety_flagged, flag_reason, available_quantity, status)
    )
  );

-- donation_images
DROP POLICY IF EXISTS "donation_images_select_all" ON public.donation_images;
CREATE POLICY "donation_images_select_all" ON public.donation_images
  FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "donation_images_insert_donor" ON public.donation_images;
CREATE POLICY "donation_images_insert_donor" ON public.donation_images
  FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.donations d
      JOIN public.organizations o ON o.id = d.donor_org_id
      WHERE d.id = donation_id AND o.owner_id = auth.uid()
    )
  );

-- ngo_requirements
DROP POLICY IF EXISTS "ngo_requirements_select_authenticated" ON public.ngo_requirements;
CREATE POLICY "ngo_requirements_select_authenticated" ON public.ngo_requirements
  FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "ngo_requirements_manage_owner" ON public.ngo_requirements;
CREATE POLICY "ngo_requirements_manage_owner" ON public.ngo_requirements
  FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.organizations o
      WHERE o.id = ngo_org_id AND o.owner_id = auth.uid() AND o.role = 'NGO'
    )
    OR public.is_admin()
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.organizations o
      WHERE o.id = ngo_org_id AND o.owner_id = auth.uid() AND o.role = 'NGO'
    )
    OR public.is_admin()
  );

-- donation_requests
DROP POLICY IF EXISTS "requests_select_involved_or_admin" ON public.donation_requests;
CREATE POLICY "requests_select_involved_or_admin" ON public.donation_requests
  FOR SELECT TO authenticated
  USING (
    public.is_admin()
    OR EXISTS (SELECT 1 FROM public.organizations o WHERE o.id = ngo_org_id AND o.owner_id = auth.uid())
    OR EXISTS (
      SELECT 1 FROM public.donations d
      JOIN public.organizations o ON o.id = d.donor_org_id
      WHERE d.id = donation_id AND o.owner_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "requests_insert_verified_ngo" ON public.donation_requests;
CREATE POLICY "requests_insert_verified_ngo" ON public.donation_requests
  FOR INSERT TO authenticated
  WITH CHECK (
    requested_by = auth.uid()
    AND status = 'PENDING'
    AND EXISTS (
      SELECT 1 FROM public.organizations o
      WHERE o.id = ngo_org_id AND o.owner_id = auth.uid() AND o.role = 'NGO' AND o.verification_status = 'VERIFIED'
    )
  );

DROP POLICY IF EXISTS "requests_update_involved" ON public.donation_requests;
CREATE POLICY "requests_update_involved" ON public.donation_requests
  FOR UPDATE TO authenticated
  USING (
    public.is_admin()
    OR EXISTS (SELECT 1 FROM public.organizations o WHERE o.id = ngo_org_id AND o.owner_id = auth.uid())
    OR EXISTS (
      SELECT 1 FROM public.donations d
      JOIN public.organizations o ON o.id = d.donor_org_id
      WHERE d.id = donation_id AND o.owner_id = auth.uid()
    )
  )
  WITH CHECK (
    public.is_admin()
    OR (
      EXISTS (SELECT 1 FROM public.organizations o WHERE o.id = ngo_org_id AND o.owner_id = auth.uid())
      AND status = 'CANCELLED'
    )
    OR (
      EXISTS (
        SELECT 1 FROM public.donations d
        JOIN public.organizations o ON o.id = d.donor_org_id
        WHERE d.id = donation_id AND o.owner_id = auth.uid()
      )
      AND status = 'REJECTED'
    )
  );

-- donation_allocations (client writes restricted strictly to SECURITY DEFINER RPCs)
DROP POLICY IF EXISTS "allocations_select_involved_or_admin" ON public.donation_allocations;
CREATE POLICY "allocations_select_involved_or_admin" ON public.donation_allocations
  FOR SELECT TO authenticated
  USING (
    public.is_admin()
    OR EXISTS (SELECT 1 FROM public.organizations o WHERE o.id = ngo_org_id AND o.owner_id = auth.uid())
    OR EXISTS (SELECT 1 FROM public.organizations o WHERE o.id = donor_org_id AND o.owner_id = auth.uid())
  );

-- pickup_schedules (client writes restricted strictly to SECURITY DEFINER RPCs)
DROP POLICY IF EXISTS "pickups_select_involved_or_admin" ON public.pickup_schedules;
CREATE POLICY "pickups_select_involved_or_admin" ON public.pickup_schedules
  FOR SELECT TO authenticated
  USING (
    public.is_admin()
    OR EXISTS (SELECT 1 FROM public.organizations o WHERE o.id = ngo_org_id AND o.owner_id = auth.uid())
    OR EXISTS (SELECT 1 FROM public.organizations o WHERE o.id = donor_org_id AND o.owner_id = auth.uid())
  );

-- donation_status_history (append-only; scoped to involved donor, verified NGO, or admin)
DROP POLICY IF EXISTS "status_history_select_authenticated" ON public.donation_status_history;
DROP POLICY IF EXISTS "status_history_select_involved_or_admin" ON public.donation_status_history;
CREATE POLICY "status_history_select_involved_or_admin" ON public.donation_status_history
  FOR SELECT TO authenticated
  USING (
    public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.donations d
      JOIN public.organizations o ON o.id = d.donor_org_id
      WHERE d.id = donation_id AND o.owner_id = auth.uid()
    )
    OR EXISTS (
      SELECT 1 FROM public.donation_allocations da
      JOIN public.organizations o ON o.id = da.ngo_org_id
      WHERE da.donation_id = donation_id AND o.owner_id = auth.uid()
    )
    OR EXISTS (
      SELECT 1 FROM public.donation_requests dr
      JOIN public.organizations o ON o.id = dr.ngo_org_id
      WHERE dr.donation_id = donation_id AND o.owner_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "status_history_insert_authenticated" ON public.donation_status_history;
DROP POLICY IF EXISTS "status_history_insert_validated" ON public.donation_status_history;
CREATE POLICY "status_history_insert_validated" ON public.donation_status_history
  FOR INSERT TO authenticated
  WITH CHECK (
    changed_by = auth.uid()
    AND public.can_insert_donation_status_history(donation_id, allocation_id, previous_status, new_status)
  );

-- notifications (created via triggers / SECURITY DEFINER RPCs only)
DROP POLICY IF EXISTS "notifications_select_own" ON public.notifications;
CREATE POLICY "notifications_select_own" ON public.notifications
  FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS "notifications_update_own" ON public.notifications;
CREATE POLICY "notifications_update_own" ON public.notifications
  FOR UPDATE TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

-- impact_records (readable by public/anon & authenticated for public impact counters; written only by RPC)
DROP POLICY IF EXISTS "impact_records_select_all" ON public.impact_records;
CREATE POLICY "impact_records_select_all" ON public.impact_records
  FOR SELECT USING (true);

-- ----------------------------------------------------------------------------
-- 9. Storage Buckets & Policies
-- ----------------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public)
VALUES ('food-images', 'food-images', true)
ON CONFLICT (id) DO NOTHING;

INSERT INTO storage.buckets (id, name, public)
VALUES ('verification-docs', 'verification-docs', false)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "food_images_public_read" ON storage.objects;
CREATE POLICY "food_images_public_read" ON storage.objects
  FOR SELECT USING (bucket_id = 'food-images');

DROP POLICY IF EXISTS "food_images_auth_upload" ON storage.objects;
CREATE POLICY "food_images_auth_upload" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'food-images'
    AND EXISTS (
      SELECT 1 FROM public.organizations o
      WHERE o.id::text = (storage.foldername(name))[1]
        AND o.owner_id = auth.uid()
        AND o.role = 'DONOR'
    )
  );

DROP POLICY IF EXISTS "food_images_owner_delete" ON storage.objects;
CREATE POLICY "food_images_owner_delete" ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'food-images'
    AND (
      public.is_admin()
      OR EXISTS (
        SELECT 1 FROM public.organizations o
        WHERE o.id::text = (storage.foldername(name))[1]
          AND o.owner_id = auth.uid()
      )
    )
  );

DROP POLICY IF EXISTS "verification_docs_auth_upload" ON storage.objects;
CREATE POLICY "verification_docs_auth_upload" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'verification-docs'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

DROP POLICY IF EXISTS "verification_docs_owner_or_admin_read" ON storage.objects;
CREATE POLICY "verification_docs_owner_or_admin_read" ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'verification-docs'
    AND (
      (storage.foldername(name))[1] = auth.uid()::text
      OR auth.uid() = owner
      OR public.is_admin()
    )
  );

DROP POLICY IF EXISTS "verification_docs_owner_or_admin_delete" ON storage.objects;
CREATE POLICY "verification_docs_owner_or_admin_delete" ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'verification-docs'
    AND (
      (storage.foldername(name))[1] = auth.uid()::text
      OR auth.uid() = owner
      OR public.is_admin()
    )
  );

-- ----------------------------------------------------------------------------
-- 10. Schema & Table Grants (required when default privileges are restricted)
-- ----------------------------------------------------------------------------
GRANT USAGE ON SCHEMA public TO anon, authenticated;

GRANT SELECT ON public.impact_records TO anon, authenticated;

GRANT SELECT, INSERT, UPDATE ON
  public.profiles,
  public.organizations,
  public.organization_verifications,
  public.donations,
  public.donation_images,
  public.ngo_requirements,
  public.donation_requests,
  public.donation_status_history,
  public.notifications
TO authenticated;

-- Client mutations on allocations and pickup schedules are restricted strictly to RPCs
GRANT SELECT ON public.donation_allocations, public.pickup_schedules TO authenticated;

GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO authenticated;

-- ----------------------------------------------------------------------------
-- 11. Realtime Publication (idempotent)
-- ----------------------------------------------------------------------------
DO $$
DECLARE
  v_table TEXT;
BEGIN
  FOREACH v_table IN ARRAY ARRAY[
    'notifications',
    'donations',
    'donation_requests',
    'donation_allocations'
  ]
  LOOP
    BEGIN
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', v_table);
    EXCEPTION
      WHEN duplicate_object THEN NULL;
    END;
  END LOOP;
END;
$$;
