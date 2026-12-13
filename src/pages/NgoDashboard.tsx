import React, { useMemo, useState } from 'react';
import { Route, Routes, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  LayoutDashboard,
  Search,
  ClipboardList,
  CheckSquare,
  Truck,
  History,
  Building2,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import { DashboardShell, type NavItem } from '../components/DashboardShell';
import { StatusBadge } from '../components/StatusBadge';
import { SafetyAssessmentBadges, SafetyDisclaimerBanner } from '../components/SafetyBanner';
import { MatchScoreCard } from '../components/MatchScoreCard';
import { ShareAPlateMap } from '../components/ShareAPlateMap';
import { useAppData } from '../context/AppDataContext';
import { useToast } from '../context/ToastContext';
import {
  assessDonationSafety,
  COOKED_CATEGORIES,
  PACKAGED_CATEGORIES,
} from '../lib/foodSafety';
import { computeMatchBreakdown, haversineDistanceKm } from '../lib/matching';
import type { Donation, OrganizationType, QuantityUnit } from '../types/database';

function toLocalInputValue(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(
    date.getHours()
  )}:${pad(date.getMinutes())}`;
}

export const NgoDashboard: React.FC = () => {
  const {
    currentUser,
    currentOrg,
    sessionError,
    organizations,
    donations,
    requirements,
    requests,
    allocations,
    saveNgoRequirement,
    requestDonation,
    schedulePickup,
    transitionAllocation,
    createOrganizationProfile,
    updateOrganizationProfile,
    uploadVerificationDocument,
  } = useAppData();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const isVerified = currentOrg?.verification_status === 'VERIFIED';

  const myRequirement = useMemo(
    () => requirements.find((r) => r.ngo_org_id === currentOrg?.id && r.is_active) ?? null,
    [requirements, currentOrg]
  );

  const myRequests = useMemo(
    () => requests.filter((r) => r.ngo_org_id === currentOrg?.id),
    [requests, currentOrg]
  );

  const myAllocations = useMemo(
    () => allocations.filter((a) => a.ngo_org_id === currentOrg?.id),
    [allocations, currentOrg]
  );

  const activeAcceptedCount = myAllocations.filter((a) =>
    ['ACCEPTED', 'PICKUP_SCHEDULED', 'COLLECTED'].includes(a.status)
  ).length;

  const navItems: NavItem[] = [
    { label: 'Overview', path: '/ngo', icon: LayoutDashboard },
    { label: 'Discover Donations', path: '/ngo/discover', icon: Search },
    { label: 'My Requests', path: '/ngo/requests', icon: ClipboardList },
    { label: 'Accepted Donations', path: '/ngo/accepted', icon: CheckSquare, badge: activeAcceptedCount },
    { label: 'Pickup Schedule', path: '/ngo/pickups', icon: Truck },
    { label: 'Received Donations', path: '/ngo/history', icon: History },
    { label: 'Organization Profile', path: '/ngo/profile', icon: Building2 },
  ];

  return (
    <DashboardShell
      title="NGO / Recipient Portal"
      subtitle={
        currentOrg
          ? `${currentOrg.name} • Verification: ${currentOrg.verification_status}`
          : 'Recipient Workspace'
      }
      navItems={navItems}
    >
      {sessionError && (
        <div className="rounded-2xl border border-red-200 bg-red-50 p-4 flex items-start gap-3 text-xs sm:text-sm text-red-900">
          <AlertTriangle className="h-5 w-5 text-red-600 shrink-0 mt-0.5" />
          <div>
            <p className="font-bold">Account synchronization notice</p>
            <p className="mt-0.5">{sessionError}</p>
          </div>
        </div>
      )}

      {!currentOrg ? (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-3 text-xs sm:text-sm text-amber-950">
            <AlertTriangle className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="font-bold">NGO organization profile required</p>
              <p>
                Your account has the NGO role, but no organization record is linked in{' '}
                <code>public.organizations</code> yet. Complete your NGO organization profile so an
                administrator can verify your organization.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => navigate('/ngo/profile')}
            className="rounded-xl bg-brand-forest px-4 py-2 text-xs font-semibold text-white hover:bg-brand-forestDark transition"
          >
            Complete Organization Profile
          </button>
        </div>
      ) : (
        !isVerified && (
          <div className="rounded-2xl border border-red-200 bg-red-50 p-4 flex items-start gap-3">
            <ShieldAlert className="h-5 w-5 text-red-600 shrink-0 mt-0.5" />
            <div className="text-xs sm:text-sm text-red-900 space-y-1">
              <p className="font-bold">
                Organization Verification Status: {currentOrg.verification_status}
              </p>
              <p>
                Unverified NGOs cannot request or accept donations. An administrator must verify your
                submitted organization details before donation allocation is enabled.
              </p>
            </div>
          </div>
        )
      )}

      <Routes>
        <Route
          index
          element={
            <NgoOverview
              org={currentOrg}
              requirement={myRequirement}
              myRequests={myRequests}
              myAllocations={myAllocations}
              onSaveRequirement={async (payload) => {
                await saveNgoRequirement(payload);
                showToast(
                  'Food requirements saved',
                  'success',
                  'Smart matching scores now reflect your updated preferences.'
                );
              }}
            />
          }
        />
        <Route
          path="discover"
          element={
            <DiscoverDonationsView
              org={currentOrg}
              isVerified={Boolean(isVerified)}
              donations={donations}
              organizations={organizations}
              requirement={myRequirement}
              allocations={allocations}
              myRequests={myRequests}
              onRequest={async (donId, qty, msg) => {
                await requestDonation(donId, qty, msg);
                showToast('Donation requested', 'success', 'The donor has been notified.');
              }}
            />
          }
        />
        <Route path="requests" element={<NgoRequestsView requests={myRequests} />} />
        <Route
          path="accepted"
          element={
            <NgoAcceptedView
              allocations={myAllocations}
              defaultContact={currentOrg?.contact_person || ''}
              defaultPhone={currentOrg?.phone || ''}
              onSchedule={async (allocId, when, name, phone, vehicle, notes) => {
                await schedulePickup(allocId, when, name, phone, vehicle, notes);
                showToast('Pickup scheduled', 'success');
              }}
              onConfirmReceipt={async (allocId) => {
                await transitionAllocation(
                  allocId,
                  'COMPLETED',
                  'NGO inspected food and confirmed delivery receipt'
                );
                showToast(
                  'Delivery confirmed',
                  'success',
                  'Verified impact metrics have been updated.'
                );
              }}
            />
          }
        />
        <Route
          path="pickups"
          element={
            <NgoAcceptedView
              allocations={myAllocations.filter((a) => a.status !== 'COMPLETED')}
              defaultContact={currentOrg?.contact_person || ''}
              defaultPhone={currentOrg?.phone || ''}
              onSchedule={async (allocId, when, name, phone, vehicle, notes) => {
                await schedulePickup(allocId, when, name, phone, vehicle, notes);
                showToast('Pickup scheduled', 'success');
              }}
              onConfirmReceipt={async (allocId) => {
                await transitionAllocation(allocId, 'COMPLETED', 'Receipt confirmed');
                showToast('Delivery confirmed', 'success');
              }}
            />
          }
        />
        <Route
          path="history"
          element={
            <NgoReceivedHistoryView
              allocations={myAllocations.filter((a) => a.status === 'COMPLETED')}
            />
          }
        />
        <Route
          path="profile"
          element={
            <NgoProfileView
              key={currentOrg?.id || 'missing-ngo-org'}
              org={currentOrg}
              defaultEmail={currentUser?.email || ''}
              defaultContactName={currentUser?.full_name || ''}
              defaultPhone={currentUser?.phone || ''}
              onCreate={async (payload) => {
                await createOrganizationProfile(payload);
                showToast(
                  'NGO profile created',
                  'success',
                  'Your organization is now Pending administrator verification.'
                );
              }}
              onSave={async (updates) => {
                if (!currentOrg) return;
                await updateOrganizationProfile(currentOrg.id, updates);
                showToast('NGO profile updated', 'success');
              }}
              onUploadDoc={async (docType, file) => {
                await uploadVerificationDocument(docType, file);
                showToast('Verification document uploaded', 'success');
              }}
            />
          }
        />
      </Routes>
    </DashboardShell>
  );
};

// --- Subviews ---

const NgoOverview: React.FC<{
  org: ReturnType<typeof useAppData>['currentOrg'];
  requirement: ReturnType<typeof useAppData>['requirements'][number] | null;
  myRequests: ReturnType<typeof useAppData>['requests'];
  myAllocations: ReturnType<typeof useAppData>['allocations'];
  onSaveRequirement: (p: Parameters<ReturnType<typeof useAppData>['saveNgoRequirement']>[0]) => Promise<void>;
}> = ({ requirement, myRequests, myAllocations, onSaveRequirement }) => {
  const [category, setCategory] = useState(
    requirement?.food_category_needed || COOKED_CATEGORIES[0]
  );
  const [reqQty, setReqQty] = useState(String(requirement?.required_quantity || 50));
  const [unit, setUnit] = useState<QuantityUnit>(requirement?.quantity_unit || 'servings');
  const [people, setPeople] = useState(String(requirement?.people_to_serve || 60));
  const [radius, setRadius] = useState(String(requirement?.preferred_radius_km || 10));
  const [foodType, setFoodType] = useState<'COOKED' | 'PACKAGED' | 'BOTH'>(
    requirement?.preferred_food_type || 'BOTH'
  );
  const [dietary, setDietary] = useState<'VEGETARIAN' | 'VEGAN' | 'ANY'>(
    requirement?.preferred_dietary || 'ANY'
  );
  const [requiredBy, setRequiredBy] = useState(() =>
    requirement?.required_by
      ? toLocalInputValue(new Date(requirement.required_by))
      : toLocalInputValue(new Date(Date.now() + 8 * 3600000))
  );
  const [notes, setNotes] = useState(requirement?.special_dietary_notes || '');

  const completed = myAllocations.filter((a) => a.status === 'COMPLETED').length;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        {[
          { label: 'Pending Requests', val: myRequests.filter((r) => r.status === 'PENDING').length },
          {
            label: 'Active Allocations',
            val: myAllocations.filter((a) => a.status !== 'COMPLETED').length,
          },
          { label: 'Completed Receipts', val: completed },
          { label: 'Preferred Radius', val: `${requirement?.preferred_radius_km ?? 10} km` },
        ].map((s) => (
          <div key={s.label} className="rounded-2xl border border-emerald-100 bg-white p-4 shadow-soft">
            <p className="text-xs font-medium text-brand-muted">{s.label}</p>
            <p className="mt-1 font-display text-2xl font-bold text-brand-forest">{s.val}</p>
          </div>
        ))}
      </div>

      {/* NGO Requirements Form */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void onSaveRequirement({
            food_category_needed: category,
            required_quantity: Number(reqQty),
            quantity_unit: unit,
            people_to_serve: Number(people),
            preferred_radius_km: Number(radius),
            preferred_food_type: foodType,
            preferred_dietary: dietary,
            required_by: new Date(requiredBy).toISOString(),
            special_dietary_notes: notes,
          });
        }}
        className="rounded-2xl border border-emerald-100 bg-white p-6 shadow-soft space-y-4"
      >
        <div className="flex items-center gap-2">
          <Sparkles className="h-5 w-5 text-brand-orange" />
          <div>
            <h2 className="text-base font-bold text-brand-ink">
              NGO Food Requirements &amp; Matching Preferences
            </h2>
            <p className="text-xs text-brand-muted">
              Used by our deterministic Smart Matching Engine to rank compatible surplus donations.
            </p>
          </div>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label className="block text-xs font-semibold mb-1">Food Category Needed</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
            >
              <option value="Any">Any Category</option>
              {[...COOKED_CATEGORIES, ...PACKAGED_CATEGORIES].map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Required Quantity</label>
            <input
              type="number"
              min="1"
              required
              value={reqQty}
              onChange={(e) => setReqQty(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Unit</label>
            <select
              value={unit}
              onChange={(e) => setUnit(e.target.value as QuantityUnit)}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
            >
              <option value="servings">servings</option>
              <option value="kg">kg</option>
              <option value="packets">packets</option>
              <option value="boxes">boxes</option>
              <option value="litres">litres</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">People to Serve</label>
            <input
              type="number"
              min="1"
              required
              value={people}
              onChange={(e) => setPeople(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Preferred Pickup Radius (km)</label>
            <select
              value={radius}
              onChange={(e) => setRadius(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
            >
              {[2, 5, 10, 20, 50].map((r) => (
                <option key={r} value={r}>
                  Within {r} km
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Preferred Food Type</label>
            <select
              value={foodType}
              onChange={(e) => setFoodType(e.target.value as 'COOKED' | 'PACKAGED' | 'BOTH')}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
            >
              <option value="BOTH">Both Cooked &amp; Packaged</option>
              <option value="COOKED">Cooked Surplus Only</option>
              <option value="PACKAGED">Packaged / Groceries Only</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Dietary Preference</label>
            <select
              value={dietary}
              onChange={(e) => setDietary(e.target.value as 'VEGETARIAN' | 'VEGAN' | 'ANY')}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
            >
              <option value="ANY">Any</option>
              <option value="VEGETARIAN">Vegetarian / Vegan</option>
              <option value="VEGAN">Vegan Only</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Required Pickup By</label>
            <input
              type="datetime-local"
              required
              value={requiredBy}
              onChange={(e) => setRequiredBy(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <div className="sm:col-span-2 lg:col-span-4">
            <label className="block text-xs font-semibold mb-1">
              Special Dietary / Handling Notes
            </label>
            <input
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g., Nut-free preferred, ground-floor drop-off"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
        </div>

        <button
          type="submit"
          className="rounded-xl bg-brand-forest px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-forestDark transition"
        >
          Save Requirements &amp; Recalculate Matches
        </button>
      </form>
    </div>
  );
};

const DiscoverDonationsView: React.FC<{
  org: ReturnType<typeof useAppData>['currentOrg'];
  isVerified: boolean;
  donations: Donation[];
  organizations: ReturnType<typeof useAppData>['organizations'];
  requirement: ReturnType<typeof useAppData>['requirements'][number] | null;
  allocations: ReturnType<typeof useAppData>['allocations'];
  myRequests: ReturnType<typeof useAppData>['requests'];
  onRequest: (donationId: string, qty: number, message: string) => Promise<void>;
}> = ({
  org,
  isVerified,
  donations,
  organizations,
  requirement,
  allocations,
  myRequests,
  onRequest,
}) => {
  const { showToast } = useToast();
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [minQty, setMinQty] = useState('');
  const [radiusKm, setRadiusKm] = useState<number>(requirement?.preferred_radius_km ?? 20);
  const [userCoords, setUserCoords] = useState<{ lat: number; lng: number } | null>(
    org?.latitude != null && org?.longitude != null
      ? { lat: org.latitude, lng: org.longitude }
      : null
  );
  const [reqQtyInputs, setReqQtyInputs] = useState<Record<string, string>>({});
  const [reqMsgInputs, setReqMsgInputs] = useState<Record<string, string>>({});

  // Exclude expired, safety-flagged, closed, or zero-quantity donations automatically
  const eligibleDonations = useMemo(() => {
    const now = Date.now();
    return donations.filter((d) => {
      if (d.available_quantity <= 0) return false;
      if (!['AVAILABLE', 'REQUESTED'].includes(d.status)) return false;
      const safety = assessDonationSafety(d, now);
      if (!safety.isEligible) return false;

      if (
        search &&
        !d.title.toLowerCase().includes(search.toLowerCase()) &&
        !d.food_category.toLowerCase().includes(search.toLowerCase()) &&
        !(d.donor_org?.name || '').toLowerCase().includes(search.toLowerCase())
      ) {
        return false;
      }
      if (categoryFilter !== 'ALL' && d.food_category !== categoryFilter) {
        return false;
      }
      if (minQty && Number(d.available_quantity) < Number(minQty)) {
        return false;
      }
      const donLat = d.latitude ?? d.donor_org?.latitude;
      const donLng = d.longitude ?? d.donor_org?.longitude;
      if (userCoords && donLat != null && donLng != null) {
        if (haversineDistanceKm(userCoords.lat, userCoords.lng, donLat, donLng) > radiusKm) {
          return false;
        }
      }
      return true;
    });
  }, [donations, search, categoryFilter, minQty, userCoords, radiusKm]);

  const ranked = useMemo(() => {
    const now = Date.now();
    return eligibleDonations
      .map((d) => ({
        donation: d,
        safety: assessDonationSafety(d, now),
        breakdown: org ? computeMatchBreakdown(d, org, requirement, now, allocations) : null,
      }))
      .sort((a, b) => (b.breakdown?.totalScore ?? 0) - (a.breakdown?.totalScore ?? 0));
  }, [eligibleDonations, org, requirement, allocations]);

  return (
    <div className="space-y-5">
      <SafetyDisclaimerBanner />

      {/* Search & Filters */}
      <div className="rounded-2xl border border-emerald-100 bg-white p-4 shadow-soft grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search food title, category, donor..."
          className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
        />
        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
        >
          <option value="ALL">All Categories</option>
          {[...COOKED_CATEGORIES, ...PACKAGED_CATEGORIES].map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
        <input
          type="number"
          min="1"
          value={minQty}
          onChange={(e) => setMinQty(e.target.value)}
          placeholder="Min available quantity"
          className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
        />
        <div className="flex items-center justify-between rounded-xl border border-slate-200 px-3 py-2 text-xs text-brand-muted">
          <span>Eligible listings:</span>
          <strong className="text-brand-forest text-sm">{ranked.length}</strong>
        </div>
      </div>

      {/* Interactive Map */}
      <div className="rounded-2xl border border-emerald-100 bg-white p-4 shadow-soft">
        <ShareAPlateMap
          donations={eligibleDonations}
          organizations={organizations.filter((o) => o.verification_status === 'VERIFIED')}
          radiusKm={radiusKm}
          onRadiusChange={setRadiusKm}
          userCoords={userCoords}
          onUserCoordsChange={setUserCoords}
          heightClass="h-64"
        />
      </div>

      {/* Ranked Donation Cards */}
      {ranked.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-brand-muted">
          No eligible surplus donations match your current filters.
        </div>
      ) : (
        <div className="space-y-4">
          {ranked.map(({ donation: d, safety, breakdown }) => {
            const existingReq = myRequests.find(
              (r) => r.donation_id === d.id && r.status === 'PENDING'
            );
            const qtyInput =
              reqQtyInputs[d.id] ??
              String(
                Math.min(
                  Number(d.available_quantity),
                  Number(requirement?.required_quantity || d.available_quantity)
                )
              );

            return (
              <div
                key={d.id}
                className="rounded-2xl border border-emerald-100 bg-white p-5 shadow-soft space-y-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-md bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[11px] font-bold text-brand-forest">
                        {d.donation_type}
                      </span>
                      <StatusBadge status={d.status} />
                      <span className="text-xs text-brand-muted">
                        by <strong>{d.donor_org?.name || 'Donor'}</strong>
                      </span>
                    </div>
                    <h3 className="text-base font-bold text-brand-ink">{d.title}</h3>
                    <p className="text-xs text-brand-muted">{d.description}</p>
                  </div>

                  <div className="text-right">
                    <p className="font-display text-2xl font-bold text-brand-forest">
                      {d.available_quantity} {d.unit}
                    </p>
                    <p className="text-[11px] text-brand-muted">
                      of {d.total_quantity} {d.unit} remaining
                    </p>
                  </div>
                </div>

                <SafetyAssessmentBadges assessment={safety} />

                <div className="grid sm:grid-cols-3 gap-2 text-xs text-brand-muted bg-brand-bg/70 rounded-xl p-3">
                  <p>
                    <strong>Storage:</strong> {d.storage_condition}
                  </p>
                  <p>
                    <strong>
                      {d.donation_type === 'COOKED' ? 'Prepared:' : 'Packaging:'}
                    </strong>{' '}
                    {d.donation_type === 'COOKED' && d.prepared_at
                      ? new Date(d.prepared_at).toLocaleString()
                      : d.packaging_condition?.replace(/_/g, ' ')}
                  </p>
                  <p>
                    <strong>Pickup Address:</strong> {d.pickup_address}
                  </p>
                </div>

                {breakdown && <MatchScoreCard breakdown={breakdown} unit={d.unit} />}

                {existingReq ? (
                  <div className="rounded-xl bg-amber-50 border border-amber-200 px-4 py-2.5 text-xs font-semibold text-amber-900">
                    Request already sent for {existingReq.requested_quantity} {d.unit} (Status:{' '}
                    {existingReq.status})
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center gap-2.5 border-t border-slate-100 pt-3">
                    <input
                      type="number"
                      min="1"
                      max={d.available_quantity}
                      step="any"
                      value={qtyInput}
                      onChange={(e) =>
                        setReqQtyInputs((prev) => ({ ...prev, [d.id]: e.target.value }))
                      }
                      className="w-24 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold"
                      aria-label="Requested quantity"
                    />
                    <input
                      value={reqMsgInputs[d.id] || ''}
                      onChange={(e) =>
                        setReqMsgInputs((prev) => ({ ...prev, [d.id]: e.target.value }))
                      }
                      placeholder="Optional pickup ETA / container note..."
                      className="flex-1 min-w-[200px] rounded-xl border border-slate-200 px-3 py-2 text-xs"
                    />
                    <button
                      type="button"
                      disabled={!isVerified}
                      onClick={async () => {
                        try {
                          await onRequest(d.id, Number(qtyInput), reqMsgInputs[d.id] || '');
                        } catch (err) {
                          showToast('Request failed', 'error', (err as Error).message);
                        }
                      }}
                      className="rounded-xl bg-brand-forest px-4 py-2 text-xs font-semibold text-white hover:bg-brand-forestDark disabled:opacity-40 disabled:cursor-not-allowed transition"
                    >
                      {isVerified ? 'Request Donation' : 'Verification Required'}
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

const NgoRequestsView: React.FC<{
  requests: ReturnType<typeof useAppData>['requests'];
}> = ({ requests }) => (
  <div className="space-y-4">
    <h2 className="text-lg font-bold text-brand-ink">My Donation Requests</h2>
    {requests.length === 0 ? (
      <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-xs text-brand-muted">
        You have not requested any donations yet.
      </div>
    ) : (
      <div className="space-y-3">
        {requests.map((r) => (
          <div
            key={r.id}
            className="rounded-2xl border border-emerald-100 bg-white p-5 shadow-soft flex flex-wrap items-center justify-between gap-3"
          >
            <div>
              <h3 className="text-sm font-bold text-brand-ink">{r.donation?.title || 'Donation'}</h3>
              <p className="text-xs text-brand-muted mt-0.5">
                Requested {r.requested_quantity} {r.donation?.unit} •{' '}
                {new Date(r.created_at).toLocaleString()}
              </p>
              {r.match_score != null && (
                <p className="text-xs text-brand-forest font-semibold mt-0.5">
                  Match Score at Request: {r.match_score}%
                </p>
              )}
            </div>
            <StatusBadge status={r.status} />
          </div>
        ))}
      </div>
    )}
  </div>
);

const NgoAcceptedView: React.FC<{
  allocations: ReturnType<typeof useAppData>['allocations'];
  defaultContact: string;
  defaultPhone: string;
  onSchedule: (
    allocId: string,
    scheduledFor: string,
    name: string,
    phone: string,
    vehicle: string,
    instructions: string
  ) => Promise<void>;
  onConfirmReceipt: (allocId: string) => Promise<void>;
}> = ({ allocations, defaultContact, defaultPhone, onSchedule, onConfirmReceipt }) => {
  const { showToast } = useToast();
  const [openId, setOpenId] = useState<string | null>(null);
  const [when, setWhen] = useState(() => toLocalInputValue(new Date(Date.now() + 3600000)));
  const [name, setName] = useState(defaultContact);
  const [phone, setPhone] = useState(defaultPhone);
  const [vehicle, setVehicle] = useState('');

  return (
    <div className="space-y-4">
      <h2 className="text-lg font-bold text-brand-ink">Accepted Donations &amp; Collection</h2>
      <SafetyDisclaimerBanner compact />
      {allocations.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-xs text-brand-muted">
          No allocated donations yet.
        </div>
      ) : (
        <div className="space-y-3">
          {allocations.map((a) => (
            <div
              key={a.id}
              className="rounded-2xl border border-emerald-100 bg-white p-5 shadow-soft space-y-3"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-bold text-brand-ink">{a.donation?.title}</h3>
                    <StatusBadge status={a.status} />
                  </div>
                  <p className="text-xs text-brand-muted mt-0.5">
                    Donor: <strong>{a.donor_org?.name}</strong> • Quantity:{' '}
                    <strong>
                      {a.allocated_quantity} {a.donation?.unit}
                    </strong>
                  </p>
                  <p className="text-xs text-brand-muted">
                    Address: {a.donation?.pickup_address}
                  </p>
                  {a.pickup_schedule && (
                    <p className="text-xs text-brand-forest font-semibold mt-1">
                      Pickup Scheduled: {new Date(a.pickup_schedule.scheduled_for).toLocaleString()}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap gap-2">
                  {['ACCEPTED', 'PICKUP_SCHEDULED'].includes(a.status) && (
                    <button
                      type="button"
                      onClick={() => setOpenId(openId === a.id ? null : a.id)}
                      className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-brand-forest"
                    >
                      {a.pickup_schedule ? 'Update Pickup' : 'Schedule Pickup'}
                    </button>
                  )}
                  {['ACCEPTED', 'PICKUP_SCHEDULED', 'COLLECTED'].includes(a.status) && (
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await onConfirmReceipt(a.id);
                        } catch (err) {
                          showToast('Error', 'error', (err as Error).message);
                        }
                      }}
                      className="rounded-xl bg-brand-forest px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-forestDark"
                    >
                      Confirm Delivery &amp; Receipt
                    </button>
                  )}
                </div>
              </div>

              {openId === a.id && (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    await onSchedule(
                      a.id,
                      new Date(when).toISOString(),
                      name,
                      phone,
                      vehicle,
                      ''
                    );
                    setOpenId(null);
                  }}
                  className="rounded-xl bg-brand-bg p-4 border border-emerald-200 grid sm:grid-cols-2 gap-3"
                >
                  <input
                    type="datetime-local"
                    required
                    value={when}
                    onChange={(e) => setWhen(e.target.value)}
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                  />
                  <input
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Pickup Volunteer Name"
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                  />
                  <input
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="Phone"
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                  />
                  <input
                    value={vehicle}
                    onChange={(e) => setVehicle(e.target.value)}
                    placeholder="Vehicle Info"
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                  />
                  <div className="sm:col-span-2 flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setOpenId(null)}
                      className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="rounded-lg bg-brand-forest px-4 py-1.5 text-xs font-semibold text-white"
                    >
                      Save Pickup
                    </button>
                  </div>
                </form>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

const NgoReceivedHistoryView: React.FC<{
  allocations: ReturnType<typeof useAppData>['allocations'];
}> = ({ allocations }) => (
  <div className="space-y-4">
    <h2 className="text-lg font-bold text-brand-ink">Received Donations History</h2>
    {allocations.length === 0 ? (
      <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-xs text-brand-muted">
        No confirmed deliveries received yet.
      </div>
    ) : (
      <div className="space-y-3">
        {allocations.map((a) => (
          <div
            key={a.id}
            className="rounded-2xl border border-emerald-100 bg-white p-5 flex items-center justify-between gap-3"
          >
            <div>
              <h3 className="text-sm font-bold text-brand-ink">{a.donation?.title}</h3>
              <p className="text-xs text-brand-muted">
                From {a.donor_org?.name} • {a.allocated_quantity} {a.donation?.unit} • Confirmed{' '}
                {a.ngo_receipt_confirmed_at
                  ? new Date(a.ngo_receipt_confirmed_at).toLocaleString()
                  : ''}
              </p>
            </div>
            <StatusBadge status={a.status} />
          </div>
        ))}
      </div>
    )}
  </div>
);

const NGO_ORG_TYPE_OPTIONS: Array<{ value: OrganizationType; label: string }> = [
  { value: 'NGO', label: 'Registered NGO' },
  { value: 'CHARITY', label: 'Charitable Trust' },
  { value: 'COMMUNITY_KITCHEN', label: 'Community Kitchen' },
];

const NgoProfileView: React.FC<{
  org: ReturnType<typeof useAppData>['currentOrg'];
  defaultEmail: string;
  defaultContactName: string;
  defaultPhone: string;
  onCreate: (
    payload: Parameters<ReturnType<typeof useAppData>['createOrganizationProfile']>[0]
  ) => Promise<void>;
  onSave: (updates: Partial<NonNullable<ReturnType<typeof useAppData>['currentOrg']>>) => Promise<void>;
  onUploadDoc: (docType: string, file: File) => Promise<void>;
}> = ({ org, defaultEmail, defaultContactName, defaultPhone, onCreate, onSave, onUploadDoc }) => {
  const { showToast } = useToast();
  const [name, setName] = useState(org?.name || '');
  const [orgType, setOrgType] = useState<OrganizationType>(org?.org_type || 'NGO');
  const [registrationNumber, setRegistrationNumber] = useState(org?.registration_number || '');
  const [contactPerson, setContactPerson] = useState(org?.contact_person || defaultContactName);
  const [phone, setPhone] = useState(org?.phone || defaultPhone);
  const [address, setAddress] = useState(org?.address || '');
  const [city, setCity] = useState(org?.city || '');
  const [district, setDistrict] = useState(org?.district || '');
  const [stateName, setStateName] = useState(org?.state || '');
  const [pinCode, setPinCode] = useState(org?.pin_code || '');
  const [description, setDescription] = useState(org?.description || '');
  const [lat, setLat] = useState<number | null>(org?.latitude ?? null);
  const [lng, setLng] = useState<number | null>(org?.longitude ?? null);
  const [docType, setDocType] = useState('TRUST_REGISTRATION');
  const [docFile, setDocFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (!org) {
    return (
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setSubmitting(true);
          try {
            await onCreate({
              name,
              org_type: orgType,
              registration_number: registrationNumber,
              contact_person: contactPerson,
              email: defaultEmail,
              phone,
              address,
              city,
              district,
              state: stateName,
              pin_code: pinCode,
              latitude: lat,
              longitude: lng,
              description,
              verification_doc_type: docType,
            });
          } catch (err) {
            showToast('Could not create NGO profile', 'error', (err as Error).message);
          } finally {
            setSubmitting(false);
          }
        }}
        className="max-w-3xl rounded-2xl border border-emerald-100 bg-white p-6 shadow-soft space-y-4"
      >
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-bold text-brand-ink">Complete NGO Organization Profile</h2>
            <p className="text-xs text-brand-muted mt-0.5">
              Submit your NGO details to register your organization with Pending administrator verification.
            </p>
          </div>
          <StatusBadge status="PENDING" />
        </div>
        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold mb-1">Organization Name *</label>
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Hope Community Kitchen"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Organization Type *</label>
            <select
              value={orgType}
              onChange={(e) => setOrgType(e.target.value as OrganizationType)}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
            >
              {NGO_ORG_TYPE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">NGO Registration / Trust ID *</label>
            <input
              required
              value={registrationNumber}
              onChange={(e) => setRegistrationNumber(e.target.value)}
              placeholder="e.g., E-12345 / 80G Reg"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Verification Document Type</label>
            <select
              value={docType}
              onChange={(e) => setDocType(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
            >
              <option value="TRUST_REGISTRATION">Trust / Society Registration</option>
              <option value="TAX_EXEMPTION_CERT">Tax Exemption / 80G Certificate</option>
              <option value="MUNICIPAL_PERMIT">Municipal Food Relief Permit</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Contact Person *</label>
            <input
              required
              value={contactPerson}
              onChange={(e) => setContactPerson(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Phone *</label>
            <input
              required
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold mb-1">Street Address *</label>
            <input
              required
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">City *</label>
            <input
              required
              value={city}
              onChange={(e) => setCity(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">District *</label>
            <input
              required
              value={district}
              onChange={(e) => setDistrict(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">State *</label>
            <input
              required
              value={stateName}
              onChange={(e) => setStateName(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">PIN Code *</label>
            <input
              required
              value={pinCode}
              onChange={(e) => setPinCode(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold mb-1">Description</label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
        </div>

        <ShareAPlateMap
          pickerMode
          pickedCoords={{ lat, lng }}
          onPickCoords={(newLat, newLng) => {
            setLat(newLat);
            setLng(newLng);
          }}
          heightClass="h-56"
        />

        <button
          type="submit"
          disabled={submitting}
          className="rounded-xl bg-brand-forest px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-forestDark disabled:opacity-60"
        >
          {submitting ? 'Creating NGO Profile...' : 'Create NGO Organization Profile'}
        </button>
      </form>
    );
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void onSave({
          name,
          contact_person: contactPerson,
          phone,
          address,
          city,
          district,
          state: stateName,
          pin_code: pinCode,
          description,
          latitude: lat,
          longitude: lng,
        });
      }}
      className="max-w-3xl rounded-2xl border border-emerald-100 bg-white p-6 shadow-soft space-y-4"
    >
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-bold text-brand-ink">NGO Organization Profile</h2>
        <StatusBadge status={org.verification_status} />
      </div>
      <div className="grid sm:grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-semibold mb-1">Organization Name</label>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold mb-1">Registration ID</label>
          <input
            disabled
            value={org.registration_number || ''}
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-500"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold mb-1">Contact Person</label>
          <input
            value={contactPerson}
            onChange={(e) => setContactPerson(e.target.value)}
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold mb-1">Phone</label>
          <input
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
          />
        </div>
        <div className="sm:col-span-2">
          <label className="block text-xs font-semibold mb-1">Address</label>
          <input
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold mb-1">City</label>
          <input
            value={city}
            onChange={(e) => setCity(e.target.value)}
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold mb-1">District</label>
          <input
            value={district}
            onChange={(e) => setDistrict(e.target.value)}
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold mb-1">State</label>
          <input
            value={stateName}
            onChange={(e) => setStateName(e.target.value)}
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold mb-1">PIN Code</label>
          <input
            value={pinCode}
            onChange={(e) => setPinCode(e.target.value)}
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
          />
        </div>
        <div className="sm:col-span-2">
          <label className="block text-xs font-semibold mb-1">Description</label>
          <textarea
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
          />
        </div>
      </div>

      <ShareAPlateMap
        pickerMode
        pickedCoords={{ lat, lng }}
        onPickCoords={(newLat, newLng) => {
          setLat(newLat);
          setLng(newLng);
        }}
        heightClass="h-56"
      />

      <button
        type="submit"
        className="rounded-xl bg-brand-forest px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-forestDark"
      >
        Save NGO Profile
      </button>

      {org.verification_status !== 'VERIFIED' && (
        <div className="border-t border-slate-100 pt-4 space-y-3">
          <h3 className="text-sm font-bold text-brand-ink">Submit Verification Document</h3>
          <div className="flex flex-wrap items-center gap-3">
            <select
              value={docType}
              onChange={(e) => setDocType(e.target.value)}
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
            >
              <option value="TRUST_REGISTRATION">Trust / Society Registration</option>
              <option value="TAX_EXEMPTION_CERT">Tax Exemption Certificate</option>
              <option value="MUNICIPAL_PERMIT">Municipal Food Relief Permit</option>
            </select>
            <input
              type="file"
              accept=".pdf,.png,.jpg,.jpeg"
              onChange={(e) => setDocFile(e.target.files?.[0] || null)}
              className="text-xs"
            />
            <button
              type="button"
              disabled={!docFile}
              onClick={async () => {
                if (!docFile) return;
                try {
                  await onUploadDoc(docType, docFile);
                  setDocFile(null);
                } catch (err) {
                  showToast('Upload failed', 'error', (err as Error).message);
                }
              }}
              className="rounded-xl border border-brand-forest px-4 py-2 text-xs font-semibold text-brand-forest hover:bg-emerald-50 disabled:opacity-40"
            >
              Upload Document
            </button>
          </div>
        </div>
      )}
    </form>
  );
};
