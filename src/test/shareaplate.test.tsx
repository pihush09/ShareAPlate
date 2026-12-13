import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, act, renderHook, waitFor, fireEvent } from '@testing-library/react';
import React from 'react';
import { MemoryRouter } from 'react-router-dom';
import {
  computeMatchBreakdown,
  getBestNgosForDonation,
  haversineDistanceKm,
  MATCH_SCORE_DISCLAIMER,
} from '../lib/matching';
import {
  assessDonationSafety,
  FOOD_SAFETY_DISCLAIMER,
  validateDonationInput,
} from '../lib/foodSafety';
import { DEMO_DONATIONS, DEMO_NGO_REQUIREMENTS, DEMO_ORGANIZATIONS } from '../lib/demoData';

// Stateful Supabase Auth + DB mock for testing real Supabase integration logic cleanly
const mockDb = vi.hoisted(() => {
  type UserRecord = {
    id: string;
    email: string;
    password: string;
    confirmed: boolean;
    user_metadata: Record<string, unknown>;
  };

  const state = {
    users: [] as UserRecord[],
    profiles: [] as Record<string, unknown>[],
    organizations: [] as Record<string, unknown>[],
    verifications: [] as Record<string, unknown>[],
    donations: [] as Record<string, unknown>[],
    statusHistory: [] as Record<string, unknown>[],
    failOrganizationsTable: false,
    sessionUserId: null as string | null,
    requireEmailConfirm: false,
    lastResetEmail: null as string | null,
    lastUpdatedPassword: null as string | null,
    lastSignupRedirectTo: null as string | null,
    lastResendEmail: null as string | null,
    lastResendRedirectTo: null as string | null,
    listeners: new Set<(event: string, session: unknown) => void>(),
  };

  const reset = (opts?: { requireEmailConfirm?: boolean }) => {
    state.users = [];
    state.profiles = [];
    state.organizations = [];
    state.verifications = [];
    state.donations = [];
    state.statusHistory = [];
    state.failOrganizationsTable = false;
    state.sessionUserId = null;
    state.requireEmailConfirm = opts?.requireEmailConfirm ?? false;
    state.lastResetEmail = null;
    state.lastUpdatedPassword = null;
    state.lastSignupRedirectTo = null;
    state.lastResendEmail = null;
    state.lastResendRedirectTo = null;
    state.listeners.clear();
  };

  const getCurrentUserObj = () => {
    if (!state.sessionUserId) return null;
    const u = state.users.find((x) => x.id === state.sessionUserId);
    if (!u) return null;
    return { id: u.id, email: u.email, user_metadata: u.user_metadata };
  };

  const buildQuery = (table: string) => {
    let filters: Array<(row: Record<string, unknown>) => boolean> = [];
    let pendingInsert: Record<string, unknown> | null = null;
    let pendingUpdate: Record<string, unknown> | null = null;

    const getTableRows = (): Record<string, unknown>[] => {
      if (table === 'profiles') {
        const currentProfile = state.profiles.find((p) => p.id === state.sessionUserId);
        if (currentProfile?.role === 'ADMIN') return state.profiles;
        return state.profiles.filter((p) => p.id === state.sessionUserId);
      }
      if (table === 'organizations') {
        const currentProfile = state.profiles.find((p) => p.id === state.sessionUserId);
        if (currentProfile?.role === 'ADMIN') return state.organizations;
        return state.organizations.filter((o) => o.owner_id === state.sessionUserId);
      }
      if (table === 'organization_verifications') {
        return state.verifications.filter((v) => v.submitted_by === state.sessionUserId);
      }
      if (table === 'donations') {
        return state.donations;
      }
      if (table === 'donation_status_history') {
        return state.statusHistory;
      }
      return [];
    };

    const exec = async () => {
      if (table === 'organizations' && state.failOrganizationsTable) {
        return { data: null, error: { message: 'permission denied for table organizations' } };
      }
      if (pendingInsert) {
        if (!state.sessionUserId) {
          return { data: null, error: { message: 'new row violates row-level security policy' } };
        }
        if (table === 'donations') {
          const ownDonorOrg = state.organizations.find(
            (o) =>
              o.id === pendingInsert!.donor_org_id &&
              o.owner_id === state.sessionUserId &&
              o.role === 'DONOR'
          );
          if (!ownDonorOrg || pendingInsert.created_by !== state.sessionUserId) {
            return { data: null, error: { message: 'new row violates row-level security policy for table "donations"' } };
          }
        }
        const row = {
          id: `${table}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
          ...pendingInsert,
        };
        if (table === 'organizations') state.organizations.push(row);
        if (table === 'organization_verifications') state.verifications.push(row);
        if (table === 'donations') state.donations.push(row);
        if (table === 'donation_status_history') state.statusHistory.push(row);
        return { data: row, error: null };
      }

      if (pendingUpdate) {
        const rows = getTableRows().filter((r) => filters.every((f) => f(r)));
        rows.forEach((r) => Object.assign(r, pendingUpdate));
        return { data: rows, error: null };
      }

      const rows = getTableRows().filter((r) => filters.every((f) => f(r)));
      return { data: rows, error: null };
    };

    const builder: Record<string, unknown> = {
      select: () => builder,
      order: () => builder,
      limit: () => builder,
      eq: (col: string, val: unknown) => {
        filters.push((r) => r[col] === val);
        return builder;
      },
      insert: (payload: Record<string, unknown>) => {
        pendingInsert = payload;
        return builder;
      },
      update: (payload: Record<string, unknown>) => {
        pendingUpdate = payload;
        return builder;
      },
      single: async () => {
        const res = await exec();
        if (res.error) return res;
        const arr = Array.isArray(res.data) ? res.data : [res.data];
        return { data: arr[0] ?? null, error: null };
      },
      maybeSingle: async () => {
        const res = await exec();
        if (res.error) return res;
        const arr = Array.isArray(res.data) ? res.data : [res.data];
        return { data: arr[0] ?? null, error: null };
      },
      then: (resolve: (val: unknown) => unknown, reject?: (err: unknown) => unknown) =>
        exec().then(resolve, reject),
    };

    return builder;
  };

  const supabase = {
    auth: {
      getSession: async () => {
        const u = getCurrentUserObj();
        return { data: { session: u ? { user: u } : null }, error: null };
      },
      getUser: async () => ({ data: { user: getCurrentUserObj() }, error: null }),
      onAuthStateChange: (cb: (event: string, session: unknown) => void) => {
        state.listeners.add(cb);
        return {
          data: {
            subscription: {
              unsubscribe: () => {
                state.listeners.delete(cb);
              },
            },
          },
        };
      },
      signUp: async ({
        email,
        password,
        options,
      }: {
        email: string;
        password: string;
        options?: { data?: Record<string, unknown>; emailRedirectTo?: string };
      }) => {
        state.lastSignupRedirectTo = options?.emailRedirectTo ?? null;
        const existingUser = state.users.find(
          (u) => u.email.toLowerCase() === email.toLowerCase()
        );
        if (existingUser) {
          if (state.requireEmailConfirm) {
            return {
              data: {
                user: { id: existingUser.id, email: existingUser.email, identities: [] },
                session: null,
              },
              error: null,
            };
          }
          return { data: { user: null, session: null }, error: { message: 'User already registered' } };
        }
        const id = `uid-${state.users.length + 1}`;
        const meta = options?.data || {};
        // Mirror PostgreSQL handle_new_user() trigger: ADMIN cannot be self-assigned
        const rawRole = String(meta.role || 'DONOR').toUpperCase();
        const safeRole = rawRole === 'NGO' ? 'NGO' : 'DONOR';

        const newUser: UserRecord = {
          id,
          email,
          password,
          confirmed: !state.requireEmailConfirm,
          user_metadata: meta,
        };
        state.users.push(newUser);
        state.profiles.push({
          id,
          email,
          full_name: meta.full_name || '',
          phone: meta.phone || null,
          role: safeRole,
          avatar_url: null,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        });

        if (state.requireEmailConfirm) {
          return {
            data: {
              user: { id, email, user_metadata: meta, identities: [{ id: `id-${id}` }] },
              session: null,
            },
            error: null,
          };
        }

        state.sessionUserId = id;
        const sessionObj = { user: { id, email, user_metadata: meta } };
        return {
          data: { user: { ...sessionObj.user, identities: [{ id: `id-${id}` }] }, session: sessionObj },
          error: null,
        };
      },
      signInWithPassword: async ({ email, password }: { email: string; password: string }) => {
        const u = state.users.find(
          (x) => x.email.toLowerCase() === email.toLowerCase() && x.password === password
        );
        if (!u) {
          return { data: { user: null, session: null }, error: { message: 'Invalid login credentials' } };
        }
        if (!u.confirmed) {
          return { data: { user: null, session: null }, error: { message: 'Email not confirmed' } };
        }
        state.sessionUserId = u.id;
        const userObj = { id: u.id, email: u.email, user_metadata: u.user_metadata };
        return { data: { user: userObj, session: { user: userObj } }, error: null };
      },
      signOut: async () => {
        state.sessionUserId = null;
        return { error: null };
      },
      resetPasswordForEmail: async (email: string) => {
        state.lastResetEmail = email;
        return { data: {}, error: null };
      },
      resend: async ({
        email,
        options,
      }: {
        type: 'signup';
        email: string;
        options?: { emailRedirectTo?: string };
      }) => {
        state.lastResendEmail = email;
        state.lastResendRedirectTo = options?.emailRedirectTo ?? null;
        return { data: {}, error: null };
      },
      updateUser: async ({
        password,
        data,
      }: {
        password?: string;
        data?: Record<string, unknown>;
      }) => {
        const u = state.users.find((x) => x.id === state.sessionUserId);
        if (!u) return { data: { user: null }, error: { message: 'Auth session missing' } };
        if (password) {
          u.password = password;
          state.lastUpdatedPassword = password;
        }
        if (data) {
          u.user_metadata = { ...u.user_metadata, ...data };
        }
        return {
          data: { user: { id: u.id, email: u.email, user_metadata: u.user_metadata } },
          error: null,
        };
      },
    },
    from: (table: string) => buildQuery(table),
    rpc: async (fn: string) => {
      if (fn === 'get_matchable_organizations') {
        return { data: state.organizations, error: null };
      }
      return { data: null, error: null };
    },
    storage: {
      from: () => ({
        upload: async () => ({ data: { path: 'mock-path' }, error: null }),
        getPublicUrl: (p: string) => ({ data: { publicUrl: `https://example.com/${p}` } }),
      }),
    },
    channel: () => {
      const ch = {
        on: () => ch,
        subscribe: () => ch,
      };
      return ch;
    },
    removeChannel: async () => 'ok',
  };

  return { state, reset, supabase };
});

vi.mock('../lib/supabase', () => ({
  isSupabaseConfigured: true,
  supabase: mockDb.supabase,
  testSupabaseConnection: vi.fn(),
}));

import { ToastProvider } from '../context/ToastContext';
import { AppDataProvider, useAppData } from '../context/AppDataContext';
import { LandingPage } from '../pages/LandingPage';
import { AppRoutes } from '../App';

describe('ShareAPlate Smart Matching & Food Safety Engine', () => {
  it('computes accurate Haversine distance in kilometers', () => {
    const d = haversineDistanceKm(0, 0, 1, 0);
    expect(d).toBeGreaterThan(110);
    expect(d).toBeLessThan(112.5);
    expect(haversineDistanceKm(19.076, 72.8777, 19.076, 72.8777)).toBe(0);
  });

  it('excludes expired, safety-flagged, damaged, and unverified NGO matches', () => {
    const validDonation = { ...DEMO_DONATIONS[0] };
    const verifiedNgo = DEMO_ORGANIZATIONS.find((o) => o.id === 'demo-org-ngo-1')!;
    const pendingNgo = DEMO_ORGANIZATIONS.find((o) => o.id === 'demo-org-ngo-3')!;
    const req = DEMO_NGO_REQUIREMENTS[0];

    const okMatch = computeMatchBreakdown(validDonation, verifiedNgo, req);
    expect(okMatch).not.toBeNull();
    expect(okMatch!.requirementScore).toBeLessThanOrEqual(40);
    expect(okMatch!.quantityScore).toBeLessThanOrEqual(35);
    expect(okMatch!.proximityScore).toBeLessThanOrEqual(25);
    expect(okMatch!.recommendedAllocationQuantity).toBe(60);
    expect(okMatch!.donorAvailableQuantity).toBe(100);
    expect(okMatch!.ngoRequiredQuantity).toBe(60);
    expect(okMatch!.totalScore).toBeGreaterThan(0);
    expect(okMatch!.totalScore).toBeLessThanOrEqual(100);
    expect(okMatch!.disclaimer).toBe(MATCH_SCORE_DISCLAIMER);

    expect(computeMatchBreakdown(validDonation, pendingNgo, req)).toBeNull();

    const expired = { ...validDonation, expiry_at: new Date(Date.now() - 60000).toISOString() };
    expect(computeMatchBreakdown(expired, verifiedNgo, req)).toBeNull();

    const flagged = { ...validDonation, safety_flagged: true, flag_reason: 'Suspect temp' };
    expect(computeMatchBreakdown(flagged, verifiedNgo, req)).toBeNull();

    const damagedPackaged = {
      ...DEMO_DONATIONS[1],
      packaging_condition: 'DAMAGED' as const,
    };
    expect(computeMatchBreakdown(damagedPackaged, verifiedNgo, req)).toBeNull();
  });

  it('ranks nearer and better-matched verified NGOs higher deterministically', () => {
    const don = {
      ...DEMO_DONATIONS[0],
      latitude: 12.9716,
      longitude: 77.5946,
    };
    const ngoNear = {
      ...DEMO_ORGANIZATIONS.find((o) => o.id === 'demo-org-ngo-1')!,
      latitude: 12.975,
      longitude: 77.598,
    };
    const ngoFar = {
      ...DEMO_ORGANIZATIONS.find((o) => o.id === 'demo-org-ngo-2')!,
      latitude: 13.06,
      longitude: 77.68,
    };

    const matches = getBestNgosForDonation(don, [ngoFar, ngoNear], DEMO_NGO_REQUIREMENTS);
    expect(matches.length).toBe(2);
    expect(matches[0].ngoOrg.id).toBe('demo-org-ngo-1');
    expect(matches[0].breakdown.proximityScore).toBeGreaterThan(matches[1].breakdown.proximityScore);
    expect(matches[0].breakdown.proximityScore).toBeLessThanOrEqual(25);
    expect(matches[0].breakdown.distanceKm!).toBeLessThan(matches[1].breakdown.distanceKm!);
    expect(matches[0].breakdown.totalScore).toBeGreaterThan(matches[1].breakdown.totalScore);
  });

  it('scores quantity compatibility, supports remaining requirement, and excludes ineligible category/dietary/window', () => {
    const now = Date.now();
    const don = {
      ...DEMO_DONATIONS[0],
      available_quantity: 40,
      total_quantity: 40,
      pickup_window_start: new Date(now + 1800000).toISOString(),
      pickup_window_end: new Date(now + 5 * 3600000).toISOString(),
    };
    const verifiedNgo = DEMO_ORGANIZATIONS.find((o) => o.id === 'demo-org-ngo-1')!;
    const reqBase = { ...DEMO_NGO_REQUIREMENTS[0], required_quantity: 60 };

    const partial = computeMatchBreakdown(don, verifiedNgo, reqBase, now);
    expect(partial).not.toBeNull();
    expect(partial!.recommendedAllocationQuantity).toBe(40);
    expect(partial!.quantityScore).toBeLessThan(28);

    const exactFull = computeMatchBreakdown(
      { ...don, available_quantity: 60, total_quantity: 60 },
      verifiedNgo,
      reqBase,
      now
    );
    expect(exactFull!.quantityScore).toBe(35);
    expect(exactFull!.recommendedAllocationQuantity).toBe(60);

    const afterAlloc = computeMatchBreakdown(
      don,
      verifiedNgo,
      { ...reqBase, updated_at: new Date(now - 60000).toISOString() },
      now,
      [
        {
          id: 'alloc-prior',
          donation_id: 'other',
          request_id: null,
          ngo_org_id: verifiedNgo.id,
          donor_org_id: 'demo-org-donor-1',
          allocated_quantity: 20,
          status: 'ACCEPTED',
          donor_handover_confirmed_at: null,
          ngo_receipt_confirmed_at: null,
          created_at: new Date(now).toISOString(),
          updated_at: new Date(now).toISOString(),
        },
      ]
    );
    expect(afterAlloc!.ngoRemainingQuantity).toBe(40);
    expect(afterAlloc!.quantityScore).toBe(35);

    expect(
      computeMatchBreakdown(
        { ...don, dietary_type: 'NON_VEGETARIAN', food_category: 'Cooked Meals (Non-Veg)' },
        verifiedNgo,
        reqBase,
        now
      )
    ).toBeNull();

    expect(
      computeMatchBreakdown(
        { ...DEMO_DONATIONS[1] },
        verifiedNgo,
        { ...reqBase, preferred_food_type: 'COOKED' },
        now
      )
    ).toBeNull();

    expect(
      computeMatchBreakdown(
        don,
        verifiedNgo,
        { ...reqBase, required_by: new Date(now + 600000).toISOString() },
        now
      )
    ).toBeNull();
  });

  it('validates cooked and packaged donation safety rules', () => {
    const now = Date.now();
    const badCooked = validateDonationInput(
      {
        donation_type: 'COOKED',
        title: 'Test Meals',
        food_category: 'Cooked Meals (Veg)',
        total_quantity: 0,
        unit: 'servings',
        prepared_at: new Date(now + 3600000).toISOString(),
        expiry_at: new Date(now + 1800000).toISOString(),
        storage_condition: 'Hot-held above 60°C',
        pickup_address: '123 Main Street',
        pickup_window_start: new Date(now + 600000).toISOString(),
        pickup_window_end: new Date(now + 7200000).toISOString(),
        safety_declaration_accepted: false,
      },
      now
    );
    expect(badCooked.length).toBeGreaterThanOrEqual(3);

    const badPackaged = validateDonationInput(
      {
        donation_type: 'PACKAGED',
        title: 'Opened Biscuits',
        food_category: 'Packaged Snacks & Biscuits',
        total_quantity: 10,
        unit: 'packets',
        expiry_at: new Date(now + 86400000).toISOString(),
        storage_condition: 'Cool dry ambient storage',
        packaging_condition: 'OPENED',
        pickup_address: '123 Main Street',
        pickup_window_start: new Date(now + 600000).toISOString(),
        pickup_window_end: new Date(now + 7200000).toISOString(),
        safety_declaration_accepted: true,
      },
      now
    );
    expect(badPackaged.some((e) => e.includes('Opened or damaged'))).toBe(true);

    const inadequateStorage = assessDonationSafety({
      ...DEMO_DONATIONS[0],
      storage_condition: 'Room temperature (extended / unrefrigerated)',
    });
    expect(inadequateStorage.hasAdequateStorage).toBe(false);
    expect(inadequateStorage.isEligible).toBe(false);
  });
});

describe('ShareAPlate Supabase Authentication, Persistence & Role Redirects', () => {
  beforeEach(() => {
    mockDb.reset();
  });

  const wrapper: React.FC<{ children: React.ReactNode }> = ({ children }) => (
    <MemoryRouter>
      <ToastProvider>
        <AppDataProvider>{children}</AppDataProvider>
      </ToastProvider>
    </MemoryRouter>
  );

  it('renders landing page without exposing demo login shortcuts', () => {
    render(
      <MemoryRouter>
        <ToastProvider>
          <AppDataProvider>
            <LandingPage />
          </AppDataProvider>
        </ToastProvider>
      </MemoryRouter>
    );
    expect(screen.getByText(/Good food deserves a/i)).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: /Donate Surplus Food/i }).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByRole('link', { name: /Join as NGO/i }).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText(new RegExp(FOOD_SAFETY_DISCLAIMER, 'i'))).toBeInTheDocument();
  });

  it('registers donor with Supabase Auth, stores profile and organization, prevents ADMIN self-signup, and logs out cleanly', async () => {
    const { result } = renderHook(() => useAppData(), { wrapper });
    await waitFor(() => expect(result.current.loading).toBe(false));

    await act(async () => {
      const res = await result.current.register({
        email: 'kitchen@donororg.org',
        password: 'Password123!',
        fullName: 'Aarav Mehta',
        phone: '+91-98765-11111',
        // Attempting to forge ADMIN role via cast is blocked by both frontend and DB trigger
        role: 'ADMIN' as unknown as 'DONOR',
        orgName: 'Green Spoon Kitchen',
        orgType: 'RESTAURANT',
        registrationNumber: 'FSSAI-9981',
        contactPerson: 'Aarav Mehta',
        address: '14 Market Lane',
        city: 'Pune',
        district: 'Pune',
        state: 'MH',
        pinCode: '411001',
        latitude: null,
        longitude: null,
        description: 'Restaurant donor',
      });
      expect(res.emailConfirmationRequired).toBe(false);
    });

    expect(result.current.currentUser?.role).toBe('DONOR');
    expect(result.current.currentOrg?.name).toBe('Green Spoon Kitchen');
    expect(result.current.currentOrg?.role).toBe('DONOR');
    expect(result.current.currentOrg?.verification_status).toBe('PENDING');

    // Logout clears session & user state
    await act(async () => {
      await result.current.logout();
    });
    expect(result.current.currentUser).toBeNull();
    expect(result.current.currentOrg).toBeNull();
  });

  it('handles NGO email confirmation flow and activates organization on first confirmed sign-in', async () => {
    mockDb.reset({ requireEmailConfirm: true });
    const { result } = renderHook(() => useAppData(), { wrapper });
    await waitFor(() => expect(result.current.loading).toBe(false));

    await act(async () => {
      const res = await result.current.register({
        email: 'ops@carengo.org',
        password: 'Password123!',
        fullName: 'Rohan Sharma',
        phone: '+91-98765-22222',
        role: 'NGO',
        orgName: 'Care Foundation',
        orgType: 'NGO',
        registrationNumber: 'NGO-REG-77',
        contactPerson: 'Rohan Sharma',
        address: '45 Ward Road',
        city: 'Pune',
        district: 'Pune',
        state: 'MH',
        pinCode: '411002',
        latitude: null,
        longitude: null,
        description: 'Community meal charity',
      });
      expect(res.emailConfirmationRequired).toBe(true);
    });

    // Must not create organization or log in prior to email confirmation
    expect(result.current.currentUser).toBeNull();
    expect(mockDb.state.organizations).toHaveLength(0);

    // Login fails before email confirmation
    await expect(result.current.login('ops@carengo.org', 'Password123!')).rejects.toThrow(
      /not confirmed/i
    );

    // Simulate user clicking confirmation link in email
    mockDb.state.users[0].confirmed = true;

    await act(async () => {
      await result.current.login('ops@carengo.org', 'Password123!');
    });

    expect(result.current.currentUser?.role).toBe('NGO');
    expect(result.current.currentOrg?.name).toBe('Care Foundation');
    expect(result.current.currentOrg?.verification_status).toBe('PENDING');
    expect(mockDb.state.verifications).toHaveLength(1);
  });

  it('supports password reset, restores session across browser refresh, and enforces role-based redirects', async () => {
    // Seed a verified NGO user directly in DB
    mockDb.state.users.push({
      id: 'uid-ngo-1',
      email: 'ngo@verified.org',
      password: 'OldPassword1!',
      confirmed: true,
      user_metadata: {},
    });
    mockDb.state.profiles.push({
      id: 'uid-ngo-1',
      email: 'ngo@verified.org',
      full_name: 'Verified Coordinator',
      phone: '+91-90000-00001',
      role: 'NGO',
      avatar_url: null,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    });
    mockDb.state.organizations.push({
      id: 'org-ngo-1',
      owner_id: 'uid-ngo-1',
      role: 'NGO',
      org_type: 'NGO',
      name: 'Verified Relief Trust',
      registration_number: 'REG-1',
      contact_person: 'Verified Coordinator',
      email: 'ngo@verified.org',
      phone: '+91-90000-00001',
      address: '10 Main St',
      city: 'Pune',
      district: 'Pune',
      state: 'MH',
      pin_code: '411001',
      latitude: null,
      longitude: null,
      description: 'Verified NGO',
      verification_status: 'VERIFIED',
      is_active: true,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    });

    // 1. Login and check password reset
    const { result, unmount } = renderHook(() => useAppData(), { wrapper });
    await waitFor(() => expect(result.current.loading).toBe(false));

    await act(async () => {
      await result.current.login('ngo@verified.org', 'OldPassword1!');
      await result.current.requestPasswordReset('ngo@verified.org');
      await result.current.updatePassword('NewPassword2!');
    });
    expect(mockDb.state.lastResetEmail).toBe('ngo@verified.org');
    expect(mockDb.state.lastUpdatedPassword).toBe('NewPassword2!');
    unmount();

    // 2. Simulate browser refresh while session persists in Supabase -> /dashboard routes to NGO Portal
    const refreshView = render(
      <MemoryRouter initialEntries={['/dashboard']}>
        <ToastProvider>
          <AppDataProvider>
            <AppRoutes />
          </AppDataProvider>
        </ToastProvider>
      </MemoryRouter>
    );
    await waitFor(() => {
      expect(screen.getByText(/NGO \/ Recipient Portal/i)).toBeInTheDocument();
    });
    refreshView.unmount();

    // 3. NGO attempting to visit /admin is redirected away from AdminDashboard
    const guardView = render(
      <MemoryRouter initialEntries={['/admin']}>
        <ToastProvider>
          <AppDataProvider>
            <AppRoutes />
          </AppDataProvider>
        </ToastProvider>
      </MemoryRouter>
    );
    await waitFor(() => {
      expect(screen.getByText(/NGO \/ Recipient Portal/i)).toBeInTheDocument();
    });
    expect(screen.queryByText(/Platform Administration/i)).not.toBeInTheDocument();
    guardView.unmount();
  });

  it('surfaces a meaningful error on LoginPage if Auth succeeds without a public.profiles row, and redirects once profile exists', async () => {
    // Confirmed donor user in auth.users WITHOUT a matching public.profiles row
    mockDb.state.users.push({
      id: 'uid-orphan-donor',
      email: 'donor@orphan.org',
      password: 'Password123!',
      confirmed: true,
      user_metadata: { role: 'DONOR' },
    });

    const { result, unmount } = renderHook(() => useAppData(), { wrapper });
    await waitFor(() => expect(result.current.loading).toBe(false));

    await act(async () => {
      await expect(result.current.login('donor@orphan.org', 'Password123!')).rejects.toThrow(
        /no profile record was found in public\.profiles/i
      );
    });
    expect(result.current.sessionError).toMatch(/public\.profiles/i);
    unmount();

    // LoginPage visibly renders sessionError alert when on /login
    const loginView = render(
      <MemoryRouter initialEntries={['/login']}>
        <ToastProvider>
          <AppDataProvider>
            <AppRoutes />
          </AppDataProvider>
        </ToastProvider>
      </MemoryRouter>
    );
    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(/public\.profiles/i);
    });
    loginView.unmount();

    // Once the profile row exists, /login redirects cleanly to Donor Workspace
    mockDb.state.profiles.push({
      id: 'uid-orphan-donor',
      email: 'donor@orphan.org',
      full_name: 'Donor Owner',
      phone: '+91-99999-88888',
      role: 'DONOR',
      avatar_url: null,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    });

    const donorView = render(
      <MemoryRouter initialEntries={['/login']}>
        <ToastProvider>
          <AppDataProvider>
            <AppRoutes />
          </AppDataProvider>
        </ToastProvider>
      </MemoryRouter>
    );
    await waitFor(() => {
      expect(screen.getByText(/Donor Workspace/i)).toBeInTheDocument();
    });
    donorView.unmount();
  });

  it('verifies donor login, donor dashboard navigation, and NGO login end-to-end', async () => {
    // Seed confirmed Donor and confirmed Verified NGO
    mockDb.state.users.push(
      {
        id: 'uid-donor-nav',
        email: 'donor@greenbowl.org',
        password: 'DonorPassword1!',
        confirmed: true,
        user_metadata: {},
      },
      {
        id: 'uid-ngo-nav',
        email: 'ngo@helpinghands.org',
        password: 'NgoPassword1!',
        confirmed: true,
        user_metadata: {},
      }
    );
    mockDb.state.profiles.push(
      {
        id: 'uid-donor-nav',
        email: 'donor@greenbowl.org',
        full_name: 'Donor Manager',
        phone: '+91-90000-11111',
        role: 'DONOR',
        avatar_url: null,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      },
      {
        id: 'uid-ngo-nav',
        email: 'ngo@helpinghands.org',
        full_name: 'NGO Coordinator',
        phone: '+91-90000-22222',
        role: 'NGO',
        avatar_url: null,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      }
    );
    mockDb.state.organizations.push(
      {
        id: 'org-donor-nav',
        owner_id: 'uid-donor-nav',
        role: 'DONOR',
        org_type: 'RESTAURANT',
        name: 'Green Bowl Kitchen',
        registration_number: null,
        contact_person: 'Donor Manager',
        email: 'donor@greenbowl.org',
        phone: '+91-90000-11111',
        address: '10 Food St',
        city: 'Pune',
        district: 'Pune',
        state: 'MH',
        pin_code: '411001',
        latitude: null,
        longitude: null,
        description: 'Donor kitchen',
        verification_status: 'VERIFIED',
        is_active: true,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      },
      {
        id: 'org-ngo-nav',
        owner_id: 'uid-ngo-nav',
        role: 'NGO',
        org_type: 'NGO',
        name: 'Helping Hands NGO',
        registration_number: 'NGO-101',
        contact_person: 'NGO Coordinator',
        email: 'ngo@helpinghands.org',
        phone: '+91-90000-22222',
        address: '20 Care Ave',
        city: 'Pune',
        district: 'Pune',
        state: 'MH',
        pin_code: '411002',
        latitude: null,
        longitude: null,
        description: 'Verified NGO',
        verification_status: 'VERIFIED',
        is_active: true,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      }
    );

    // 1. Donor logs in via LoginPage form -> lands on Donor Dashboard & navigates tabs
    const donorFlow = render(
      <MemoryRouter initialEntries={['/login']}>
        <ToastProvider>
          <AppDataProvider>
            <AppRoutes />
          </AppDataProvider>
        </ToastProvider>
      </MemoryRouter>
    );

    await waitFor(() => expect(screen.getByPlaceholderText('organization@example.com')).toBeInTheDocument());
    fireEvent.change(screen.getByPlaceholderText('organization@example.com'), {
      target: { value: 'donor@greenbowl.org' },
    });
    fireEvent.change(screen.getByPlaceholderText('••••••••'), {
      target: { value: 'DonorPassword1!' },
    });
    fireEvent.click(screen.getByRole('button', { name: /^Sign In$/i }));

    await waitFor(() => {
      expect(screen.getByText(/Donor Workspace/i)).toBeInTheDocument();
    });
    expect(screen.getAllByText(/Green Bowl Kitchen/i).length).toBeGreaterThanOrEqual(1);

    // Navigate Donor Dashboard views
    fireEvent.click(screen.getByRole('link', { name: /Create Donation/i }));
    await waitFor(() => {
      expect(screen.getByText(/Create Surplus Food Donation/i)).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('link', { name: /NGO Matches/i }));
    await waitFor(() => {
      expect(screen.getByText(/NGO Requests & Smart Matches/i)).toBeInTheDocument();
    });

    // Sign out as Donor
    fireEvent.click(screen.getByRole('button', { name: /Sign out/i }));
    await waitFor(() => {
      expect(screen.getByText(/Good food deserves a/i)).toBeInTheDocument();
    });
    donorFlow.unmount();

    // 2. NGO logs in via LoginPage form -> lands on NGO Portal & navigates Discover Donations
    const ngoFlow = render(
      <MemoryRouter initialEntries={['/login']}>
        <ToastProvider>
          <AppDataProvider>
            <AppRoutes />
          </AppDataProvider>
        </ToastProvider>
      </MemoryRouter>
    );

    await waitFor(() => expect(screen.getByPlaceholderText('organization@example.com')).toBeInTheDocument());
    fireEvent.change(screen.getByPlaceholderText('organization@example.com'), {
      target: { value: 'ngo@helpinghands.org' },
    });
    fireEvent.change(screen.getByPlaceholderText('••••••••'), {
      target: { value: 'NgoPassword1!' },
    });
    fireEvent.click(screen.getByRole('button', { name: /^Sign In$/i }));

    await waitFor(() => {
      expect(screen.getByText(/NGO \/ Recipient Portal/i)).toBeInTheDocument();
    });
    expect(screen.getAllByText(/Helping Hands NGO/i).length).toBeGreaterThanOrEqual(1);

    fireEvent.click(screen.getByRole('link', { name: /Discover Donations/i }));
    await waitFor(() => {
      expect(screen.getByPlaceholderText(/Search food title, category, donor/i)).toBeInTheDocument();
    });
    ngoFlow.unmount();
  });

  it('preserves pending_org metadata if organization creation fails and recovers on refresh', async () => {
    mockDb.reset({ requireEmailConfirm: true });

    const { result } = renderHook(() => useAppData(), { wrapper });
    await waitFor(() => expect(result.current.loading).toBe(false));

    await act(async () => {
      await result.current.register({
        email: 'retry-donor@example.com',
        password: 'Password123!',
        fullName: 'Retry Owner',
        phone: '+91 9000000010',
        role: 'DONOR',
        orgName: 'Retry Kitchen',
        orgType: 'RESTAURANT',
        registrationNumber: '',
        contactPerson: 'Retry Owner',
        address: '10 Retry Rd',
        city: 'Pune',
        district: 'Pune',
        state: 'Maharashtra',
        pinCode: '411001',
        latitude: 18.52,
        longitude: 73.85,
        description: 'Retry test restaurant',
      });
    });

    mockDb.state.users[0].confirmed = true;
    mockDb.state.failOrganizationsTable = true;

    await act(async () => {
      await result.current.login('retry-donor@example.com', 'Password123!');
    });

    expect(result.current.currentUser?.role).toBe('DONOR');
    expect(result.current.currentOrg).toBeNull();
    expect(mockDb.state.users[0].user_metadata.pending_org).toBeTruthy();

    await expect(
      result.current.createDonation({
        donation_type: 'COOKED',
        title: 'Test Curry Meals',
        description: 'Freshly prepared meals',
        food_category: 'Cooked Meals & Curries',
        dietary_type: 'VEGETARIAN',
        total_quantity: 25,
        unit: 'servings',
        approximate_weight_kg: 10,
        prepared_at: new Date(Date.now() - 1800000).toISOString(),
        manufacturing_date: null,
        expiry_at: new Date(Date.now() + 4 * 3600000).toISOString(),
        storage_condition: 'Hot-held (>60°C)',
        packaging_condition: null,
        allergen_info: 'None declared',
        handling_instructions: '',
        pickup_address: '10 Retry Rd, Pune',
        latitude: 18.52,
        longitude: 73.85,
        pickup_window_start: new Date(Date.now() + 600000).toISOString(),
        pickup_window_end: new Date(Date.now() + 3 * 3600000).toISOString(),
        safety_declaration_accepted: true,
      })
    ).rejects.toThrow(/organization profile is missing/i);

    mockDb.state.failOrganizationsTable = false;
    await act(async () => {
      await result.current.refreshAll();
    });

    expect(result.current.currentOrg?.name).toBe('Retry Kitchen');
    expect(mockDb.state.users[0].user_metadata.pending_org).toBeNull();

    await act(async () => {
      await result.current.createDonation({
        donation_type: 'COOKED',
        title: 'Test Curry Meals',
        description: 'Freshly prepared meals',
        food_category: 'Cooked Meals & Curries',
        dietary_type: 'VEGETARIAN',
        total_quantity: 25,
        unit: 'servings',
        approximate_weight_kg: 10,
        prepared_at: new Date(Date.now() - 1800000).toISOString(),
        manufacturing_date: null,
        expiry_at: new Date(Date.now() + 4 * 3600000).toISOString(),
        storage_condition: 'Hot-held (>60°C)',
        packaging_condition: null,
        allergen_info: 'None declared',
        handling_instructions: '',
        pickup_address: '10 Retry Rd, Pune',
        latitude: 18.52,
        longitude: 73.85,
        pickup_window_start: new Date(Date.now() + 600000).toISOString(),
        pickup_window_end: new Date(Date.now() + 3 * 3600000).toISOString(),
        safety_declaration_accepted: true,
      });
    });

    expect(mockDb.state.donations).toHaveLength(1);
    expect(mockDb.state.donations[0].donor_org_id).toBe(result.current.currentOrg?.id);
  });

  it('allows a signed-in DONOR missing an organization row to create it and publish a donation', async () => {
    mockDb.reset();
    mockDb.state.users.push({
      id: 'uid-missing-org',
      email: 'orphan-donor@example.com',
      password: 'Password123!',
      confirmed: true,
      user_metadata: { role: 'DONOR', full_name: 'Orphan Donor' },
    });
    mockDb.state.profiles.push({
      id: 'uid-missing-org',
      email: 'orphan-donor@example.com',
      full_name: 'Orphan Donor',
      phone: '+91 9123456789',
      role: 'DONOR',
      avatar_url: null,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    });
    mockDb.state.sessionUserId = 'uid-missing-org';

    render(
      <MemoryRouter initialEntries={['/donor/create']}>
        <ToastProvider>
          <AppDataProvider>
            <AppRoutes />
          </AppDataProvider>
        </ToastProvider>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText(/Donor organization profile required/i)).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Complete Organization Profile/i }));

    await waitFor(() => {
      expect(screen.getByText(/Complete Donor Organization Profile/i)).toBeInTheDocument();
    });

    fireEvent.change(screen.getByPlaceholderText(/Green Bowl Restaurant/i), {
      target: { value: 'Sunrise Bistro' },
    });
    const formEl = screen.getByRole('button', { name: /Create Donor Organization Profile/i }).closest('form')!;
    const inputs = formEl.querySelectorAll('input');
    fireEvent.change(inputs[3], { target: { value: '45 Main Street' } });
    fireEvent.change(inputs[4], { target: { value: 'Bengaluru' } });
    fireEvent.change(inputs[5], { target: { value: 'Bengaluru Urban' } });
    fireEvent.change(inputs[6], { target: { value: 'Karnataka' } });
    fireEvent.change(inputs[7], { target: { value: '560001' } });

    fireEvent.click(screen.getByRole('button', { name: /Create Donor Organization Profile/i }));

    await waitFor(() => {
      expect(screen.queryByText(/Donor organization profile required/i)).not.toBeInTheDocument();
    });
    expect(mockDb.state.organizations).toHaveLength(1);
    expect(mockDb.state.organizations[0].owner_id).toBe('uid-missing-org');
    expect(mockDb.state.organizations[0].role).toBe('DONOR');

    fireEvent.click(screen.getByRole('link', { name: /Create Donation/i }));
    await waitFor(() => {
      expect(screen.getByPlaceholderText(/Vegetarian Thali Meals/i)).toBeInTheDocument();
    });

    fireEvent.change(screen.getByPlaceholderText(/Vegetarian Thali Meals/i), {
      target: { value: '40 Vegetable Biryani Boxes' },
    });
    const checkbox = screen.getByRole('checkbox');
    fireEvent.click(checkbox);
    fireEvent.click(screen.getByRole('button', { name: /Publish Surplus Donation/i }));

    await waitFor(() => {
      expect(mockDb.state.donations).toHaveLength(1);
      expect(screen.getByText(/40 Vegetable Biryani Boxes/i)).toBeInTheDocument();
    });
  });

  it('detects obfuscated duplicate NGO signup, supports resend verification, and prevents duplicate org records', async () => {
    mockDb.reset({ requireEmailConfirm: true });

    const { result } = renderHook(() => useAppData(), { wrapper });
    await waitFor(() => expect(result.current.loading).toBe(false));

    let regRes: { emailConfirmationRequired: boolean } | undefined;
    await act(async () => {
      regRes = await result.current.register({
        email: 'hope-ngo@example.com',
        password: 'NgoPassword1!',
        fullName: 'Meera Nair',
        phone: '+91 9811111111',
        role: 'NGO',
        orgName: 'Hope Community Trust',
        orgType: 'NGO',
        registrationNumber: 'NGO-REG-2026',
        contactPerson: 'Meera Nair',
        address: '12 Relief Marg',
        city: 'Pune',
        district: 'Pune',
        state: 'Maharashtra',
        pinCode: '411004',
        latitude: 18.52,
        longitude: 73.85,
        description: 'Community meal distribution',
        verificationDocType: 'TRUST_REGISTRATION',
      });
    });

    expect(regRes?.emailConfirmationRequired).toBe(true);
    expect(mockDb.state.lastSignupRedirectTo).toMatch(/\/login$/);
    expect(mockDb.state.profiles).toHaveLength(1);
    expect(mockDb.state.profiles[0].role).toBe('NGO');

    // Duplicate registration with the same email while email confirmation is active returns identities: []
    await expect(
      result.current.register({
        email: 'hope-ngo@example.com',
        password: 'NgoPassword1!',
        fullName: 'Meera Nair',
        phone: '+91 9811111111',
        role: 'NGO',
        orgName: 'Hope Community Trust',
        orgType: 'NGO',
        registrationNumber: 'NGO-REG-2026',
        contactPerson: 'Meera Nair',
        address: '12 Relief Marg',
        city: 'Pune',
        district: 'Pune',
        state: 'Maharashtra',
        pinCode: '411004',
        latitude: 18.52,
        longitude: 73.85,
        description: 'Community meal distribution',
      })
    ).rejects.toThrow(/already registered/i);

    await act(async () => {
      await result.current.resendConfirmationEmail('hope-ngo@example.com');
    });
    expect(mockDb.state.lastResendEmail).toBe('hope-ngo@example.com');
    expect(mockDb.state.lastResendRedirectTo).toMatch(/\/login$/);

    // Confirm user and sign in
    mockDb.state.users[0].confirmed = true;
    await act(async () => {
      await result.current.login('hope-ngo@example.com', 'NgoPassword1!');
    });

    expect(result.current.currentUser?.role).toBe('NGO');
    expect(result.current.currentOrg?.role).toBe('NGO');
    expect(result.current.currentOrg?.verification_status).toBe('PENDING');
    expect(mockDb.state.organizations).toHaveLength(1);
    expect(mockDb.state.verifications).toHaveLength(1);

    // Concurrent or repeated refreshes must never create duplicate organizations
    await act(async () => {
      await Promise.all([result.current.refreshAll(), result.current.refreshAll()]);
    });
    expect(mockDb.state.organizations).toHaveLength(1);
  });

  it('allows a signed-in NGO missing an organization row to create it via NgoProfileView with PENDING status', async () => {
    mockDb.reset();
    mockDb.state.users.push({
      id: 'uid-orphan-ngo',
      email: 'orphan-ngo@example.com',
      password: 'NgoPassword1!',
      confirmed: true,
      user_metadata: { role: 'NGO', full_name: 'Nikhil Rao' },
    });
    mockDb.state.profiles.push({
      id: 'uid-orphan-ngo',
      email: 'orphan-ngo@example.com',
      full_name: 'Nikhil Rao',
      phone: '+91 9822222222',
      role: 'NGO',
      avatar_url: null,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    });
    mockDb.state.sessionUserId = 'uid-orphan-ngo';

    render(
      <MemoryRouter initialEntries={['/ngo']}>
        <ToastProvider>
          <AppDataProvider>
            <AppRoutes />
          </AppDataProvider>
        </ToastProvider>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText(/NGO organization profile required/i)).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Complete Organization Profile/i }));

    await waitFor(() => {
      expect(screen.getByText(/Complete NGO Organization Profile/i)).toBeInTheDocument();
    });

    fireEvent.change(screen.getByPlaceholderText(/Hope Community Kitchen/i), {
      target: { value: 'Seva Food Foundation' },
    });
    fireEvent.change(screen.getByPlaceholderText(/E-12345 \/ 80G Reg/i), {
      target: { value: 'TRUST-9911' },
    });
    const formEl = screen.getByRole('button', { name: /Create NGO Organization Profile/i }).closest('form')!;
    const inputs = formEl.querySelectorAll('input');
    // NGO form inputs: name(0), registrationNumber(1), contactPerson(2), phone(3), address(4), city(5), district(6), state(7), pinCode(8)
    fireEvent.change(inputs[4], { target: { value: '88 Seva Lane' } });
    fireEvent.change(inputs[5], { target: { value: 'Pune' } });
    fireEvent.change(inputs[6], { target: { value: 'Pune' } });
    fireEvent.change(inputs[7], { target: { value: 'Maharashtra' } });
    fireEvent.change(inputs[8], { target: { value: '411005' } });

    fireEvent.click(screen.getByRole('button', { name: /Create NGO Organization Profile/i }));

    await waitFor(() => {
      expect(screen.queryByText(/NGO organization profile required/i)).not.toBeInTheDocument();
      expect(screen.getByText(/Organization Verification Status: PENDING/i)).toBeInTheDocument();
    });

    expect(mockDb.state.organizations).toHaveLength(1);
    expect(mockDb.state.organizations[0].owner_id).toBe('uid-orphan-ngo');
    expect(mockDb.state.organizations[0].role).toBe('NGO');
    expect(mockDb.state.organizations[0].verification_status).toBe('PENDING');
    expect(mockDb.state.verifications).toHaveLength(1);
  });
});
