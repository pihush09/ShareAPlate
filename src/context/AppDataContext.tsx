import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { assessDonationSafety, validateDonationInput } from '../lib/foodSafety';
import { computeMatchBreakdown } from '../lib/matching';
import type {
  Donation,
  DonationAllocation,
  DonationImage,
  DonationRequest,
  DonationStatusHistory,
  ImpactRecord,
  NgoRequirement,
  NotificationItem,
  Organization,
  OrganizationType,
  OrganizationVerification,
  PickupSchedule,
  Profile,
  VerificationStatus,
} from '../types/database';

export interface RegisterPayload {
  email: string;
  password: string;
  fullName: string;
  phone: string;
  role: 'DONOR' | 'NGO';
  orgName: string;
  orgType: OrganizationType;
  registrationNumber: string;
  contactPerson: string;
  address: string;
  city: string;
  district: string;
  state: string;
  pinCode: string;
  latitude: number | null;
  longitude: number | null;
  description: string;
  verificationDocFile?: File | null;
  verificationDocType?: string;
}

export interface CreateOrganizationPayload {
  org_type: OrganizationType;
  name: string;
  registration_number?: string | null;
  contact_person: string;
  email?: string;
  phone: string;
  address: string;
  city: string;
  district: string;
  state: string;
  pin_code: string;
  latitude: number | null;
  longitude: number | null;
  description?: string;
  verification_doc_type?: string;
}

export interface CreateDonationPayload {
  donation_type: Donation['donation_type'];
  title: string;
  description: string;
  food_category: string;
  dietary_type: Donation['dietary_type'];
  total_quantity: number;
  unit: Donation['unit'];
  approximate_weight_kg: number | null;
  prepared_at: string | null;
  manufacturing_date: string | null;
  expiry_at: string;
  storage_condition: string;
  packaging_condition: Donation['packaging_condition'];
  allergen_info: string;
  handling_instructions: string;
  pickup_address: string;
  latitude: number | null;
  longitude: number | null;
  pickup_window_start: string;
  pickup_window_end: string;
  safety_declaration_accepted: boolean;
  imageFiles?: File[];
}

export interface SaveRequirementPayload {
  food_category_needed: string;
  required_quantity: number;
  quantity_unit: NgoRequirement['quantity_unit'];
  people_to_serve: number;
  preferred_radius_km: number;
  preferred_food_type: NgoRequirement['preferred_food_type'];
  preferred_dietary: NgoRequirement['preferred_dietary'];
  required_by: string;
  special_dietary_notes: string;
}

interface AppState {
  profiles: Profile[];
  organizations: Organization[];
  verifications: OrganizationVerification[];
  donations: Donation[];
  donationImages: DonationImage[];
  requirements: NgoRequirement[];
  requests: DonationRequest[];
  allocations: DonationAllocation[];
  pickups: PickupSchedule[];
  statusHistory: DonationStatusHistory[];
  notifications: NotificationItem[];
  impactRecords: ImpactRecord[];
}

function emptyAppState(): AppState {
  return {
    profiles: [],
    organizations: [],
    verifications: [],
    donations: [],
    donationImages: [],
    requirements: [],
    requests: [],
    allocations: [],
    pickups: [],
    statusHistory: [],
    notifications: [],
    impactRecords: [],
  };
}

interface AppDataContextValue {
  isLiveSupabase: boolean;
  loading: boolean;
  sessionError: string | null;
  passwordRecoveryActive: boolean;
  currentUser: Profile | null;
  currentOrg: Organization | null;
  profiles: Profile[];
  organizations: Organization[];
  verifications: OrganizationVerification[];
  donations: Donation[];
  requirements: NgoRequirement[];
  requests: DonationRequest[];
  allocations: DonationAllocation[];
  pickups: PickupSchedule[];
  statusHistory: DonationStatusHistory[];
  notifications: NotificationItem[];
  impactRecords: ImpactRecord[];
  // Auth
  login: (email: string, password: string) => Promise<void>;
  register: (payload: RegisterPayload) => Promise<{ emailConfirmationRequired: boolean }>;
  resendConfirmationEmail: (email: string) => Promise<void>;
  logout: () => Promise<void>;
  requestPasswordReset: (email: string) => Promise<void>;
  updatePassword: (newPassword: string) => Promise<void>;
  clearPasswordRecovery: () => void;
  // Profile & Org
  updateProfile: (updates: Pick<Profile, 'full_name' | 'phone'>) => Promise<void>;
  createOrganizationProfile: (payload: CreateOrganizationPayload) => Promise<void>;
  updateOrganizationProfile: (orgId: string, updates: Partial<Organization>) => Promise<void>;
  uploadVerificationDocument: (docType: string, file: File, details?: string) => Promise<void>;
  // Donations
  createDonation: (payload: CreateDonationPayload) => Promise<Donation>;
  updateDonation: (donationId: string, updates: Partial<Donation>) => Promise<void>;
  cancelDonation: (donationId: string, reason?: string) => Promise<void>;
  // NGO Requirements & Requests
  saveNgoRequirement: (payload: SaveRequirementPayload) => Promise<void>;
  requestDonation: (donationId: string, quantity: number, message: string) => Promise<void>;
  // Donor Request Decisions & Partial Allocation
  allocateRequest: (requestId: string, allocatedQty: number, notes?: string) => Promise<void>;
  allocateDirect: (donationId: string, ngoOrgId: string, allocatedQty: number, notes?: string) => Promise<void>;
  rejectRequest: (requestId: string, reason?: string) => Promise<void>;
  // Pickup & Lifecycle
  schedulePickup: (
    allocationId: string,
    scheduledFor: string,
    contactName: string,
    contactPhone: string,
    vehicleNotes: string,
    instructions: string
  ) => Promise<void>;
  transitionAllocation: (allocationId: string, nextStatus: 'COLLECTED' | 'COMPLETED', notes?: string) => Promise<void>;
  // Admin
  reviewNgoVerification: (orgId: string, decision: VerificationStatus, notes?: string) => Promise<void>;
  flagDonation: (donationId: string, flagged: boolean, reason?: string) => Promise<void>;
  // Notifications
  markNotificationRead: (notificationId: string) => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;
  refreshAll: () => Promise<void>;
}

const AppDataContext = createContext<AppDataContextValue | undefined>(undefined);

function requireSupabase() {
  if (!isSupabaseConfigured || !supabase) {
    throw new Error(
      'Supabase is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in .env.local.'
    );
  }
  return supabase;
}

function buildAppUrl(routePath: string): string {
  const base = import.meta.env.BASE_URL || '/';
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  const normalizedRoute = routePath.replace(/^\/+/, '');
  return `${window.location.origin}${normalizedBase}${normalizedRoute}`;
}

export const AppDataProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [loading, setLoading] = useState<boolean>(true);
  const [sessionError, setSessionError] = useState<string | null>(null);
  const [passwordRecoveryActive, setPasswordRecoveryActive] = useState<boolean>(false);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [state, setState] = useState<AppState>(() => emptyAppState());
  const hydratingRef = useRef<boolean>(false);
  const loginInProgressRef = useRef<boolean>(false);
  const pendingOrgLockRef = useRef<Promise<string | null> | null>(null);

  const hydrateLiveData = useCallback(
    async (uid: string | null, options?: { throwOnProfileError?: boolean }) => {
      if (!supabase) {
        setState(emptyAppState());
        setLoading(false);
        return;
      }

      setLoading(true);
      try {
        // Unauthenticated visitors only load public verified impact records
        if (!uid) {
          const impactRes = await supabase
            .from('impact_records')
            .select('*')
            .order('confirmed_at', { ascending: false });

          setState({
            ...emptyAppState(),
            impactRecords: (impactRes.data as ImpactRecord[]) || [],
          });
          return;
        }

        setSessionError(null);

        // Complete deferred organization creation after email confirmation + first sign-in
        const { data: userRes } = await supabase.auth.getUser();
        const authUser = userRes?.user;
        const pendingOrg =
          authUser?.id === uid
            ? (authUser.user_metadata?.pending_org as
                | {
                    role: 'DONOR' | 'NGO';
                    org_type: OrganizationType;
                    name: string;
                    registration_number: string | null;
                    contact_person: string;
                    email: string;
                    phone: string;
                    address: string;
                    city: string;
                    district: string;
                    state: string;
                    pin_code: string;
                    latitude: number | null;
                    longitude: number | null;
                    description: string;
                    verification_doc_type?: string;
                  }
                | undefined)
            : undefined;

        let pendingOrgError: string | null = null;
        if (pendingOrg) {
          if (pendingOrgLockRef.current) {
            pendingOrgError = await pendingOrgLockRef.current;
          } else {
            const ensureOrgPromise = (async (): Promise<string | null> => {
              const { data: existingOwnOrgs, error: existingOrgErr } = await supabase
                .from('organizations')
                .select('id')
                .eq('owner_id', uid)
                .order('created_at', { ascending: true })
                .limit(1);

              const existingOwnOrg = existingOwnOrgs?.[0] ?? null;

              if (existingOrgErr) {
                return `Signed in, but could not verify organization record: ${existingOrgErr.message}`;
              }
              if (existingOwnOrg) {
                await supabase.auth.updateUser({ data: { pending_org: null } });
                return null;
              }

              const { data: createdOrg, error: orgCreateErr } = await supabase
                .from('organizations')
                .insert({
                  owner_id: uid,
                  role: pendingOrg.role,
                  org_type: pendingOrg.org_type,
                  name: pendingOrg.name,
                  registration_number: pendingOrg.registration_number,
                  contact_person: pendingOrg.contact_person,
                  email: pendingOrg.email,
                  phone: pendingOrg.phone,
                  address: pendingOrg.address,
                  city: pendingOrg.city,
                  district: pendingOrg.district,
                  state: pendingOrg.state,
                  pin_code: pendingOrg.pin_code,
                  latitude: pendingOrg.latitude,
                  longitude: pendingOrg.longitude,
                  description: pendingOrg.description,
                  verification_status: 'PENDING',
                })
                .select()
                .single();

              if (orgCreateErr) {
                return `Signed in, but could not finish creating organization: ${orgCreateErr.message}`;
              }

              if (createdOrg && pendingOrg.role === 'NGO') {
                const { error: verifErr } = await supabase
                  .from('organization_verifications')
                  .insert({
                    organization_id: createdOrg.id,
                    document_type: pendingOrg.verification_doc_type || 'TRUST_REGISTRATION',
                    document_name: 'pending-upload-after-email-confirmation',
                    document_url: null,
                    registration_details: pendingOrg.registration_number || pendingOrg.description,
                    submitted_by: uid,
                    status: 'PENDING',
                  });
                if (verifErr) {
                  await supabase.auth.updateUser({ data: { pending_org: null } });
                  return `Organization created, but verification submission failed: ${verifErr.message}`;
                }
              }

              await supabase.auth.updateUser({ data: { pending_org: null } });
              return null;
            })();

            pendingOrgLockRef.current = ensureOrgPromise;
            try {
              pendingOrgError = await ensureOrgPromise;
            } finally {
              pendingOrgLockRef.current = null;
            }
          }
        }

        const [
          orgsRes,
          publicDirRes,
          donationsRes,
          imagesRes,
          reqsRes,
          requestsRes,
          allocsRes,
          pickupsRes,
          historyRes,
          impactRes,
          verifsRes,
          notifsRes,
          profilesRes,
        ] = await Promise.all([
          supabase.from('organizations').select('*').order('created_at', { ascending: false }),
          supabase.rpc('get_matchable_organizations'),
          supabase.from('donations').select('*').order('created_at', { ascending: false }),
          supabase.from('donation_images').select('*'),
          supabase.from('ngo_requirements').select('*').order('updated_at', { ascending: false }),
          supabase.from('donation_requests').select('*').order('created_at', { ascending: false }),
          supabase.from('donation_allocations').select('*').order('created_at', { ascending: false }),
          supabase.from('pickup_schedules').select('*').order('scheduled_for', { ascending: true }),
          supabase.from('donation_status_history').select('*').order('created_at', { ascending: false }),
          supabase.from('impact_records').select('*').order('confirmed_at', { ascending: false }),
          supabase.from('organization_verifications').select('*'),
          supabase
            .from('notifications')
            .select('*')
            .eq('user_id', uid)
            .order('created_at', { ascending: false }),
          supabase.from('profiles').select('*'),
        ]);

        if (profilesRes.error) {
          const msg = `Signed in to Supabase Auth, but failed to read public.profiles (${profilesRes.error.message}). Check database table GRANT permissions and RLS policies.`;
          setSessionError(msg);
          setState(emptyAppState());
          if (options?.throwOnProfileError) {
            throw new Error(msg);
          }
          return;
        }

        const loadedProfiles = (profilesRes.data as Profile[]) || [];
        const ownProfile = loadedProfiles.find((p) => p.id === uid);
        if (!ownProfile) {
          const msg =
            'Your account authenticated with Supabase, but no profile record was found in public.profiles for this user.';
          setSessionError(msg);
          setState(emptyAppState());
          if (options?.throwOnProfileError) {
            throw new Error(msg);
          }
          return;
        }

        if (orgsRes.error) {
          setSessionError(
            `Profile loaded, but failed to query public.organizations (${orgsRes.error.message}).`
          );
        } else if (pendingOrgError) {
          setSessionError(pendingOrgError);
        }

        // Merge full authorized orgs (owner, admin, allocated counterparties) with non-PII matchable directory
        const privateOrgs = (orgsRes.data as Organization[]) || [];
        const privateOrgMap = new Map(privateOrgs.map((o) => [o.id, o]));
        const publicDirRows =
          (publicDirRes.data as Array<{
            id: string;
            role: 'DONOR' | 'NGO';
            org_type: OrganizationType;
            name: string;
            city: string;
            district: string;
            state: string;
            latitude: number | null;
            longitude: number | null;
            description: string;
            verification_status: VerificationStatus;
            is_active: boolean;
            created_at: string;
            updated_at: string;
          }>) || [];

        for (const pub of publicDirRows) {
          if (!privateOrgMap.has(pub.id)) {
            privateOrgMap.set(pub.id, {
              id: pub.id,
              owner_id: '',
              role: pub.role,
              org_type: pub.org_type,
              name: pub.name,
              registration_number: null,
              contact_person: '',
              email: '',
              phone: '',
              address: '',
              city: pub.city,
              district: pub.district,
              state: pub.state,
              pin_code: '',
              latitude: pub.latitude,
              longitude: pub.longitude,
              description: pub.description,
              verification_status: pub.verification_status,
              is_active: pub.is_active,
              created_at: pub.created_at,
              updated_at: pub.updated_at,
            });
          }
        }

        setState({
          profiles: loadedProfiles,
          organizations: Array.from(privateOrgMap.values()),
          verifications: (verifsRes.data as OrganizationVerification[]) || [],
          donations: (donationsRes.data as Donation[]) || [],
          donationImages: (imagesRes.data as DonationImage[]) || [],
          requirements: (reqsRes.data as NgoRequirement[]) || [],
          requests: (requestsRes.data as DonationRequest[]) || [],
          allocations: (allocsRes.data as DonationAllocation[]) || [],
          pickups: (pickupsRes.data as PickupSchedule[]) || [],
          statusHistory: (historyRes.data as DonationStatusHistory[]) || [],
          notifications: (notifsRes.data as NotificationItem[]) || [],
          impactRecords: (impactRes.data as ImpactRecord[]) || [],
        });
      } finally {
        setLoading(false);
      }
    },
    []
  );

  // Initialize persisted Supabase Auth session & listen for auth state transitions
  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) {
      setLoading(false);
      return;
    }

    let active = true;
    hydratingRef.current = true;
    supabase.auth
      .getSession()
      .then(async ({ data }) => {
        if (!active) return;
        const uid = data.session?.user?.id ?? null;
        setCurrentUserId(uid);
        await hydrateLiveData(uid);
      })
      .finally(() => {
        hydratingRef.current = false;
      });

    const { data: authSub } = supabase.auth.onAuthStateChange((event, session) => {
      if (!active) return;
      if (event === 'PASSWORD_RECOVERY') {
        setPasswordRecoveryActive(true);
      }
      // Avoid redundant hydration loop when clearing pending_org triggers USER_UPDATED
      if (event === 'INITIAL_SESSION' && hydratingRef.current) {
        return;
      }
      if (event === 'SIGNED_IN' && loginInProgressRef.current) {
        return;
      }
      if (event === 'USER_UPDATED' && session?.user?.user_metadata?.pending_org === null) {
        return;
      }
      const uid = session?.user?.id ?? null;
      setCurrentUserId(uid);
      void hydrateLiveData(uid);
    });

    return () => {
      active = false;
      authSub.subscription.unsubscribe();
    };
  }, [hydrateLiveData]);

  // Realtime subscriptions when authenticated against Supabase
  useEffect(() => {
    if (!isSupabaseConfigured || !supabase || !currentUserId) return;
    const channel = supabase
      .channel('shareaplate-realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'donations' }, () => {
        void hydrateLiveData(currentUserId);
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'donation_requests' }, () => {
        void hydrateLiveData(currentUserId);
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'donation_allocations' }, () => {
        void hydrateLiveData(currentUserId);
      })
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'notifications',
          filter: `user_id=eq.${currentUserId}`,
        },
        () => {
          void hydrateLiveData(currentUserId);
        }
      )
      .subscribe();

    return () => {
      void supabase?.removeChannel(channel);
    };
  }, [currentUserId, hydrateLiveData]);

  // Enrich relational objects
  const organizations = state.organizations;
  const orgMap = useMemo(() => new Map(organizations.map((o) => [o.id, o])), [organizations]);

  const donations = useMemo(
    () =>
      state.donations.map((d) => ({
        ...d,
        total_quantity: Number(d.total_quantity),
        available_quantity: Number(d.available_quantity),
        donor_org: orgMap.get(d.donor_org_id),
        images: state.donationImages.filter((img) => img.donation_id === d.id),
      })),
    [state.donations, state.donationImages, orgMap]
  );

  const donationMap = useMemo(() => new Map(donations.map((d) => [d.id, d])), [donations]);

  const requirements = useMemo(
    () =>
      state.requirements.map((r) => ({
        ...r,
        required_quantity: Number(r.required_quantity),
        ngo_org: orgMap.get(r.ngo_org_id),
      })),
    [state.requirements, orgMap]
  );

  const requests = useMemo(
    () =>
      state.requests.map((r) => ({
        ...r,
        requested_quantity: Number(r.requested_quantity),
        ngo_org: orgMap.get(r.ngo_org_id),
        donation: donationMap.get(r.donation_id),
      })),
    [state.requests, orgMap, donationMap]
  );

  const pickupMap = useMemo(
    () => new Map(state.pickups.map((p) => [p.allocation_id, p])),
    [state.pickups]
  );

  const allocations = useMemo(
    () =>
      state.allocations.map((a) => ({
        ...a,
        allocated_quantity: Number(a.allocated_quantity),
        ngo_org: orgMap.get(a.ngo_org_id),
        donor_org: orgMap.get(a.donor_org_id),
        donation: donationMap.get(a.donation_id),
        pickup_schedule: pickupMap.get(a.id),
      })),
    [state.allocations, orgMap, donationMap, pickupMap]
  );

  const currentUser = useMemo(
    () => state.profiles.find((p) => p.id === currentUserId) ?? null,
    [state.profiles, currentUserId]
  );

  const currentOrg = useMemo(
    () => (currentUser ? organizations.find((o) => o.owner_id === currentUser.id) ?? null : null),
    [organizations, currentUser]
  );

  const refreshAll = useCallback(async () => {
    await hydrateLiveData(currentUserId);
  }, [currentUserId, hydrateLiveData]);

  // --- Supabase Authentication ---
  const login = useCallback(
    async (email: string, password: string) => {
      const sb = requireSupabase();
      setSessionError(null);
      loginInProgressRef.current = true;
      try {
        const { data, error } = await sb.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (error) throw error;
        const uid = data.user?.id ?? null;
        if (!data.session || !uid) {
          throw new Error('Authentication did not return an active session.');
        }
        setCurrentUserId(uid);
        await hydrateLiveData(uid, { throwOnProfileError: true });
      } finally {
        loginInProgressRef.current = false;
      }
    },
    [hydrateLiveData]
  );

  const register = useCallback(
    async (payload: RegisterPayload): Promise<{ emailConfirmationRequired: boolean }> => {
      const sb = requireSupabase();

      // Strictly enforce DONOR or NGO role on public signup; ADMIN cannot be self-assigned
      const safeRole: 'DONOR' | 'NGO' = payload.role === 'NGO' ? 'NGO' : 'DONOR';
      const trimmedOrgName = payload.orgName.trim();
      const trimmedContact = (payload.contactPerson || payload.fullName).trim();

      if (trimmedOrgName.length < 2) {
        throw new Error('Organization name must be at least 2 characters.');
      }
      if (trimmedContact.length < 2) {
        throw new Error('Contact person name must be at least 2 characters.');
      }
      if (safeRole === 'NGO' && !payload.registrationNumber.trim()) {
        throw new Error('NGO Registration / Trust ID is required for NGO accounts.');
      }

      const pendingOrgPayload = {
        role: safeRole,
        org_type: payload.orgType,
        name: trimmedOrgName,
        registration_number: payload.registrationNumber.trim() || null,
        contact_person: trimmedContact,
        email: payload.email.trim(),
        phone: payload.phone.trim(),
        address: payload.address.trim(),
        city: payload.city.trim(),
        district: payload.district.trim(),
        state: payload.state.trim(),
        pin_code: payload.pinCode.trim(),
        latitude: payload.latitude,
        longitude: payload.longitude,
        description: payload.description.trim(),
        verification_doc_type: payload.verificationDocType || 'TRUST_REGISTRATION',
      };

      const { data, error } = await sb.auth.signUp({
        email: payload.email.trim(),
        password: payload.password,
        options: {
          emailRedirectTo: buildAppUrl('login'),
          data: {
            full_name: payload.fullName.trim(),
            phone: payload.phone.trim(),
            role: safeRole,
            pending_org: pendingOrgPayload,
          },
        },
      });
      if (error) throw error;

      // Supabase returns empty identities (without an error and without sending mail) if email already exists
      if (Array.isArray(data.user?.identities) && data.user.identities.length === 0) {
        throw new Error(
          'An account with this email is already registered (or awaiting confirmation). Sign in or click "Resend Verification Email" on the Sign In page.'
        );
      }

      const userId = data.user?.id;
      if (!userId || !data.session) {
        return { emailConfirmationRequired: true };
      }

      const { data: existingOrgs, error: existingErr } = await sb
        .from('organizations')
        .select('id')
        .eq('owner_id', userId)
        .order('created_at', { ascending: true })
        .limit(1);
      if (existingErr) throw existingErr;

      let orgId = existingOrgs?.[0]?.id;
      if (!orgId) {
        const { data: orgData, error: orgError } = await sb
          .from('organizations')
          .insert({
            owner_id: userId,
            role: safeRole,
            org_type: payload.orgType,
            name: trimmedOrgName,
            registration_number: payload.registrationNumber.trim() || null,
            contact_person: trimmedContact,
            email: payload.email.trim(),
            phone: payload.phone.trim(),
            address: payload.address.trim(),
            city: payload.city.trim(),
            district: payload.district.trim(),
            state: payload.state.trim(),
            pin_code: payload.pinCode.trim(),
            latitude: payload.latitude,
            longitude: payload.longitude,
            description: payload.description.trim(),
            verification_status: 'PENDING',
          })
          .select()
          .single();
        if (orgError) throw orgError;
        orgId = orgData?.id;
      }

      if (safeRole === 'NGO' && orgId) {
        let docUrl: string | null = null;
        let docName = 'registration-details.txt';
        if (payload.verificationDocFile) {
          docName = payload.verificationDocFile.name;
          const filePath = `${userId}/${Date.now()}-${docName}`;
          const { error: uploadErr } = await sb.storage
            .from('verification-docs')
            .upload(filePath, payload.verificationDocFile);
          if (!uploadErr) {
            docUrl = filePath;
          }
        }
        const { error: verifErr } = await sb.from('organization_verifications').insert({
          organization_id: orgId,
          document_type: payload.verificationDocType || 'TRUST_REGISTRATION',
          document_name: docName,
          document_url: docUrl,
          registration_details: payload.registrationNumber.trim() || payload.description.trim(),
          submitted_by: userId,
          status: 'PENDING',
        });
        if (verifErr) {
          setSessionError(`NGO registered, but verification entry failed: ${verifErr.message}`);
        }
      }

      await sb.auth.updateUser({ data: { pending_org: null } });
      setCurrentUserId(userId);
      await hydrateLiveData(userId);
      return { emailConfirmationRequired: false };
    },
    [hydrateLiveData]
  );

  const resendConfirmationEmail = useCallback(async (email: string) => {
    const sb = requireSupabase();
    const trimmed = email.trim();
    if (!trimmed) {
      throw new Error('Please enter your email address first.');
    }
    const { error } = await sb.auth.resend({
      type: 'signup',
      email: trimmed,
      options: {
        emailRedirectTo: buildAppUrl('login'),
      },
    });
    if (error) throw error;
  }, []);

  const logout = useCallback(async () => {
    const sb = requireSupabase();
    const { error } = await sb.auth.signOut();
    if (error) throw error;
    setSessionError(null);
    setPasswordRecoveryActive(false);
    setCurrentUserId(null);
    await hydrateLiveData(null);
  }, [hydrateLiveData]);

  const requestPasswordReset = useCallback(async (email: string) => {
    const sb = requireSupabase();
    const { error } = await sb.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: buildAppUrl('reset-password'),
    });
    if (error) throw error;
  }, []);

  const updatePassword = useCallback(async (newPassword: string) => {
    const sb = requireSupabase();
    if (newPassword.length < 6) {
      throw new Error('Password must be at least 6 characters.');
    }
    const { error } = await sb.auth.updateUser({ password: newPassword });
    if (error) throw error;
    setPasswordRecoveryActive(false);
  }, []);

  const clearPasswordRecovery = useCallback(() => {
    setPasswordRecoveryActive(false);
  }, []);

  // --- Profile & Organization ---
  const updateProfile = useCallback(
    async (updates: Pick<Profile, 'full_name' | 'phone'>) => {
      const sb = requireSupabase();
      if (!currentUser) throw new Error('Authentication required.');
      const { error } = await sb
        .from('profiles')
        .update({ full_name: updates.full_name, phone: updates.phone })
        .eq('id', currentUser.id);
      if (error) throw error;
      await hydrateLiveData(currentUser.id);
    },
    [currentUser, hydrateLiveData]
  );

  const createOrganizationProfile = useCallback(
    async (payload: CreateOrganizationPayload) => {
      const sb = requireSupabase();
      if (!currentUser) throw new Error('Authentication required.');
      if (currentUser.role !== 'DONOR' && currentUser.role !== 'NGO') {
        throw new Error('Only Donor or NGO accounts can create an organization profile.');
      }
      if (currentOrg) {
        throw new Error('An organization profile is already linked to your account.');
      }

      const { data: sessionRes, error: sessionErr } = await sb.auth.getSession();
      if (sessionErr || !sessionRes.session?.user) {
        throw new Error('Active Supabase session not found. Please sign in again.');
      }
      if (sessionRes.session.user.id !== currentUser.id) {
        throw new Error('Authenticated session mismatch. Please refresh and sign in again.');
      }

      if (payload.name.trim().length < 2) {
        throw new Error('Organization name must be at least 2 characters.');
      }
      if (payload.contact_person.trim().length < 2) {
        throw new Error('Contact person name must be at least 2 characters.');
      }
      if (currentUser.role === 'NGO' && !payload.registration_number?.trim()) {
        throw new Error('NGO Registration / Trust ID is required for NGO accounts.');
      }

      const { data: existingOrgs, error: existingErr } = await sb
        .from('organizations')
        .select('id')
        .eq('owner_id', currentUser.id)
        .limit(1);
      if (existingErr) throw existingErr;
      if (existingOrgs && existingOrgs.length > 0) {
        await hydrateLiveData(currentUser.id);
        throw new Error('An organization profile is already linked to your account.');
      }

      const { data: createdOrg, error } = await sb
        .from('organizations')
        .insert({
          owner_id: currentUser.id,
          role: currentUser.role,
          org_type: payload.org_type,
          name: payload.name.trim(),
          registration_number: payload.registration_number?.trim() || null,
          contact_person: payload.contact_person.trim(),
          email: (payload.email || currentUser.email).trim(),
          phone: payload.phone.trim(),
          address: payload.address.trim(),
          city: payload.city.trim(),
          district: payload.district.trim(),
          state: payload.state.trim(),
          pin_code: payload.pin_code.trim(),
          latitude: payload.latitude,
          longitude: payload.longitude,
          description: (payload.description || '').trim(),
          verification_status: 'PENDING',
        })
        .select()
        .single();
      if (error) throw error;

      if (currentUser.role === 'NGO' && createdOrg) {
        await sb.from('organization_verifications').insert({
          organization_id: createdOrg.id,
          document_type: payload.verification_doc_type || 'TRUST_REGISTRATION',
          document_name: 'ngo-profile-registration-details',
          document_url: null,
          registration_details:
            payload.registration_number?.trim() || (payload.description || '').trim(),
          submitted_by: currentUser.id,
          status: 'PENDING',
        });
      }

      await sb.auth.updateUser({ data: { pending_org: null } });
      await hydrateLiveData(currentUser.id);
    },
    [currentUser, currentOrg, hydrateLiveData]
  );

  const updateOrganizationProfile = useCallback(
    async (orgId: string, updates: Partial<Organization>) => {
      const sb = requireSupabase();
      if (!currentUser) throw new Error('Authentication required.');
      const target = organizations.find((o) => o.id === orgId);
      if (!target) throw new Error('Organization not found.');
      if (target.owner_id !== currentUser.id && currentUser.role !== 'ADMIN') {
        throw new Error('Unauthorized to edit this organization profile.');
      }

      const safeUpdates = { ...updates };
      if (currentUser.role !== 'ADMIN') {
        delete safeUpdates.verification_status;
        delete safeUpdates.role;
        delete safeUpdates.owner_id;
      }

      const { error } = await sb.from('organizations').update(safeUpdates).eq('id', orgId);
      if (error) throw error;
      await hydrateLiveData(currentUser.id);
    },
    [currentUser, organizations, hydrateLiveData]
  );

  const uploadVerificationDocument = useCallback(
    async (docType: string, file: File, details = '') => {
      const sb = requireSupabase();
      if (!currentUser) throw new Error('Please sign in first.');
      if (currentUser.role !== 'NGO') {
        throw new Error('Only NGO accounts can submit verification documents.');
      }
      if (!currentOrg) {
        throw new Error('Complete your NGO Organization Profile before uploading verification documents.');
      }
      const filePath = `${currentUser.id}/${Date.now()}-${file.name}`;
      const { error: uploadErr } = await sb.storage
        .from('verification-docs')
        .upload(filePath, file);
      if (uploadErr) throw uploadErr;

      const { error: insErr } = await sb.from('organization_verifications').insert({
        organization_id: currentOrg.id,
        document_type: docType,
        document_name: file.name,
        document_url: filePath,
        registration_details: details || currentOrg.registration_number || currentOrg.description,
        submitted_by: currentUser.id,
        status: 'PENDING',
      });
      if (insErr) throw insErr;
      await hydrateLiveData(currentUser.id);
    },
    [currentUser, currentOrg, hydrateLiveData]
  );

  // --- Donations ---
  const createDonation = useCallback(
    async (payload: CreateDonationPayload): Promise<Donation> => {
      const sb = requireSupabase();
      if (!currentUser) {
        throw new Error('Please sign in to publish a donation.');
      }
      if (currentUser.role !== 'DONOR') {
        throw new Error('Only accounts with the DONOR role can publish donations.');
      }
      if (!currentOrg) {
        throw new Error(
          'Your donor organization profile is missing. Complete Organization Profile before publishing a donation.'
        );
      }
      if (currentOrg.role !== 'DONOR') {
        throw new Error('Only DONOR organizations can publish donations.');
      }
      const { data: sessionRes, error: sessionErr } = await sb.auth.getSession();
      if (sessionErr || !sessionRes.session?.user || sessionRes.session.user.id !== currentUser.id) {
        throw new Error(
          'Your Supabase session is not active or does not match your profile. Please sign in again.'
        );
      }
      const errors = validateDonationInput(payload);
      if (errors.length > 0) {
        throw new Error(errors[0]);
      }

      const { data, error } = await sb
        .from('donations')
        .insert({
          donor_org_id: currentOrg.id,
          created_by: currentUser.id,
          donation_type: payload.donation_type,
          title: payload.title.trim(),
          description: payload.description.trim(),
          food_category: payload.food_category,
          dietary_type: payload.dietary_type,
          total_quantity: payload.total_quantity,
          available_quantity: payload.total_quantity,
          unit: payload.unit,
          approximate_weight_kg: payload.approximate_weight_kg,
          prepared_at: payload.prepared_at,
          manufacturing_date: payload.manufacturing_date,
          expiry_at: payload.expiry_at,
          storage_condition: payload.storage_condition,
          packaging_condition: payload.packaging_condition,
          allergen_info: payload.allergen_info || 'None declared',
          handling_instructions: payload.handling_instructions || '',
          pickup_address: payload.pickup_address.trim(),
          latitude: payload.latitude,
          longitude: payload.longitude,
          pickup_window_start: payload.pickup_window_start,
          pickup_window_end: payload.pickup_window_end,
          safety_declaration_accepted: payload.safety_declaration_accepted,
          status: 'AVAILABLE',
        })
        .select()
        .single();
      if (error) throw error;

      if (payload.imageFiles && payload.imageFiles.length > 0) {
        for (let i = 0; i < payload.imageFiles.length; i++) {
          const file = payload.imageFiles[i];
          const path = `${currentOrg.id}/${data.id}/${Date.now()}-${file.name}`;
          const { error: upErr } = await sb.storage.from('food-images').upload(path, file);
          if (!upErr) {
            const { data: pub } = sb.storage.from('food-images').getPublicUrl(path);
            await sb.from('donation_images').insert({
              donation_id: data.id,
              image_url: pub.publicUrl,
              storage_path: path,
              is_primary: i === 0,
            });
          }
        }
      }

      await sb.from('donation_status_history').insert({
        donation_id: data.id,
        previous_status: null,
        new_status: 'AVAILABLE',
        changed_by: currentUser.id,
        notes: 'Donation published',
      });

      await hydrateLiveData(currentUser.id);
      return data as Donation;
    },
    [currentUser, currentOrg, hydrateLiveData]
  );

  const updateDonation = useCallback(
    async (donationId: string, updates: Partial<Donation>) => {
      const sb = requireSupabase();
      if (!currentUser || !currentOrg) throw new Error('Authentication required.');
      const existing = state.donations.find((d) => d.id === donationId);
      if (!existing) throw new Error('Donation not found.');
      if (existing.donor_org_id !== currentOrg.id && currentUser.role !== 'ADMIN') {
        throw new Error('Unauthorized to edit this donation.');
      }
      if (!['AVAILABLE', 'REQUESTED'].includes(existing.status)) {
        throw new Error('Only active uncollected donations can be edited.');
      }

      const { error } = await sb.from('donations').update(updates).eq('id', donationId);
      if (error) throw error;
      await hydrateLiveData(currentUser.id);
    },
    [currentUser, currentOrg, state.donations, hydrateLiveData]
  );

  const cancelDonation = useCallback(
    async (donationId: string, reason = 'Cancelled by donor') => {
      const sb = requireSupabase();
      if (!currentUser || !currentOrg) throw new Error('Authentication required.');
      const existing = state.donations.find((d) => d.id === donationId);
      if (!existing) throw new Error('Donation not found.');
      if (existing.donor_org_id !== currentOrg.id && currentUser.role !== 'ADMIN') {
        throw new Error('Unauthorized to cancel this donation.');
      }
      if (['COMPLETED', 'DELIVERED', 'CANCELLED'].includes(existing.status)) {
        throw new Error(`Cannot cancel a donation in ${existing.status} state.`);
      }

      const { error } = await sb
        .from('donations')
        .update({ status: 'CANCELLED' })
        .eq('id', donationId);
      if (error) throw error;

      await sb.from('donation_status_history').insert({
        donation_id: donationId,
        previous_status: existing.status,
        new_status: 'CANCELLED',
        changed_by: currentUser.id,
        notes: reason,
      });
      await hydrateLiveData(currentUser.id);
    },
    [currentUser, currentOrg, state.donations, hydrateLiveData]
  );

  // --- NGO Requirements & Requests ---
  const saveNgoRequirement = useCallback(
    async (payload: SaveRequirementPayload) => {
      const sb = requireSupabase();
      if (!currentUser) throw new Error('Please sign in first.');
      if (currentUser.role !== 'NGO') {
        throw new Error('Only NGO accounts can save food requirements.');
      }
      if (!currentOrg) {
        throw new Error('Your NGO organization profile is missing. Complete Organization Profile first.');
      }
      if (payload.required_quantity <= 0 || payload.people_to_serve <= 0) {
        throw new Error('Required quantity and people to serve must be positive.');
      }

      await sb
        .from('ngo_requirements')
        .update({ is_active: false })
        .eq('ngo_org_id', currentOrg.id);

      const { error } = await sb.from('ngo_requirements').insert({
        ngo_org_id: currentOrg.id,
        created_by: currentUser.id,
        ...payload,
        is_active: true,
      });
      if (error) throw error;
      await hydrateLiveData(currentUser.id);
    },
    [currentUser, currentOrg, hydrateLiveData]
  );

  const requestDonation = useCallback(
    async (donationId: string, quantity: number, message: string) => {
      const sb = requireSupabase();
      if (!currentUser || !currentOrg || currentUser.role !== 'NGO') {
        throw new Error('Only NGO accounts can request donations.');
      }
      if (currentOrg.verification_status !== 'VERIFIED') {
        throw new Error('Your NGO must be verified by an administrator before requesting donations.');
      }
      const donation = donations.find((d) => d.id === donationId);
      if (!donation) throw new Error('Donation not found.');

      const safety = assessDonationSafety(donation);
      if (!safety.isEligible) {
        throw new Error(safety.blockingReasons[0] || 'This donation is not eligible for request.');
      }
      if (quantity <= 0 || quantity > donation.available_quantity) {
        throw new Error(
          `Requested quantity must be between 1 and ${donation.available_quantity} ${donation.unit}.`
        );
      }

      const activeReq =
        requirements.find((r) => r.ngo_org_id === currentOrg.id && r.is_active) ?? null;
      const breakdown = computeMatchBreakdown(
        donation,
        currentOrg,
        activeReq,
        Date.now(),
        state.allocations
      );

      const { error } = await sb.from('donation_requests').insert({
        donation_id: donationId,
        ngo_org_id: currentOrg.id,
        requested_by: currentUser.id,
        requested_quantity: quantity,
        message: message.trim(),
        status: 'PENDING',
        match_score: breakdown?.totalScore ?? null,
        match_breakdown: breakdown,
      });
      if (error) throw error;
      await hydrateLiveData(currentUser.id);
    },
    [currentUser, currentOrg, donations, requirements, state.allocations, hydrateLiveData]
  );

  // --- Allocations & Lifecycle RPCs ---
  const allocateRequest = useCallback(
    async (requestId: string, allocatedQty: number, notes?: string) => {
      const sb = requireSupabase();
      if (!currentUser) throw new Error('Authentication required.');
      const { error } = await sb.rpc('allocate_donation_request', {
        p_request_id: requestId,
        p_allocated_qty: allocatedQty,
        p_notes: notes ?? null,
      });
      if (error) throw error;
      await hydrateLiveData(currentUser.id);
    },
    [currentUser, hydrateLiveData]
  );

  const allocateDirect = useCallback(
    async (donationId: string, ngoOrgId: string, allocatedQty: number, notes?: string) => {
      const sb = requireSupabase();
      if (!currentUser) throw new Error('Authentication required.');
      const { error } = await sb.rpc('allocate_donation_direct', {
        p_donation_id: donationId,
        p_ngo_org_id: ngoOrgId,
        p_allocated_qty: allocatedQty,
        p_notes: notes ?? null,
      });
      if (error) throw error;
      await hydrateLiveData(currentUser.id);
    },
    [currentUser, hydrateLiveData]
  );

  const rejectRequest = useCallback(
    async (requestId: string) => {
      const sb = requireSupabase();
      if (!currentUser) throw new Error('Authentication required.');
      const { error } = await sb
        .from('donation_requests')
        .update({ status: 'REJECTED' })
        .eq('id', requestId);
      if (error) throw error;
      await hydrateLiveData(currentUser.id);
    },
    [currentUser, hydrateLiveData]
  );

  const schedulePickup = useCallback(
    async (
      allocationId: string,
      scheduledFor: string,
      contactName: string,
      contactPhone: string,
      vehicleNotes: string,
      instructions: string
    ) => {
      const sb = requireSupabase();
      if (!currentUser) throw new Error('Authentication required.');
      const { error } = await sb.rpc('schedule_allocation_pickup', {
        p_allocation_id: allocationId,
        p_scheduled_for: scheduledFor,
        p_contact_name: contactName,
        p_contact_phone: contactPhone,
        p_vehicle_notes: vehicleNotes,
        p_instructions: instructions,
      });
      if (error) throw error;
      await hydrateLiveData(currentUser.id);
    },
    [currentUser, hydrateLiveData]
  );

  const transitionAllocation = useCallback(
    async (allocationId: string, nextStatus: 'COLLECTED' | 'COMPLETED', notes?: string) => {
      const sb = requireSupabase();
      if (!currentUser) throw new Error('Authentication required.');
      const { error } = await sb.rpc('transition_allocation_status', {
        p_allocation_id: allocationId,
        p_new_status: nextStatus,
        p_notes: notes ?? null,
      });
      if (error) throw error;
      await hydrateLiveData(currentUser.id);
    },
    [currentUser, hydrateLiveData]
  );

  // --- Admin ---
  const reviewNgoVerification = useCallback(
    async (orgId: string, decision: VerificationStatus, notes?: string) => {
      const sb = requireSupabase();
      if (!currentUser || currentUser.role !== 'ADMIN') {
        throw new Error('Only administrators can review NGO verifications.');
      }
      const { error } = await sb.rpc('review_ngo_verification', {
        p_org_id: orgId,
        p_decision: decision,
        p_notes: notes ?? null,
      });
      if (error) throw error;
      await hydrateLiveData(currentUser.id);
    },
    [currentUser, hydrateLiveData]
  );

  const flagDonation = useCallback(
    async (donationId: string, flagged: boolean, reason?: string) => {
      const sb = requireSupabase();
      if (!currentUser || currentUser.role !== 'ADMIN') {
        throw new Error('Only administrators can flag donations.');
      }
      const { error } = await sb.rpc('flag_donation', {
        p_donation_id: donationId,
        p_flagged: flagged,
        p_reason: reason ?? null,
      });
      if (error) throw error;
      await hydrateLiveData(currentUser.id);
    },
    [currentUser, hydrateLiveData]
  );

  // --- Notifications ---
  const markNotificationRead = useCallback(async (notificationId: string) => {
    const sb = requireSupabase();
    await sb.from('notifications').update({ is_read: true }).eq('id', notificationId);
    setState((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) =>
        n.id === notificationId ? { ...n, is_read: true } : n
      ),
    }));
  }, []);

  const markAllNotificationsRead = useCallback(async () => {
    const sb = requireSupabase();
    if (!currentUser) return;
    await sb.from('notifications').update({ is_read: true }).eq('user_id', currentUser.id);
    setState((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) =>
        n.user_id === currentUser.id ? { ...n, is_read: true } : n
      ),
    }));
  }, [currentUser]);

  const userNotifications = useMemo(
    () =>
      currentUser ? state.notifications.filter((n) => n.user_id === currentUser.id) : [],
    [state.notifications, currentUser]
  );

  return (
    <AppDataContext.Provider
      value={{
        isLiveSupabase: isSupabaseConfigured,
        loading,
        sessionError,
        passwordRecoveryActive,
        currentUser,
        currentOrg,
        profiles: state.profiles,
        organizations,
        verifications: state.verifications,
        donations,
        requirements,
        requests,
        allocations,
        pickups: state.pickups,
        statusHistory: state.statusHistory,
        notifications: userNotifications,
        impactRecords: state.impactRecords,
        login,
        register,
        resendConfirmationEmail,
        logout,
        requestPasswordReset,
        updatePassword,
        clearPasswordRecovery,
        updateProfile,
        createOrganizationProfile,
        updateOrganizationProfile,
        uploadVerificationDocument,
        createDonation,
        updateDonation,
        cancelDonation,
        saveNgoRequirement,
        requestDonation,
        allocateRequest,
        allocateDirect,
        rejectRequest,
        schedulePickup,
        transitionAllocation,
        reviewNgoVerification,
        flagDonation,
        markNotificationRead,
        markAllNotificationsRead,
        refreshAll,
      }}
    >
      {children}
    </AppDataContext.Provider>
  );
};

export function useAppData(): AppDataContextValue {
  const ctx = useContext(AppDataContext);
  if (!ctx) throw new Error('useAppData must be used within AppDataProvider');
  return ctx;
}
