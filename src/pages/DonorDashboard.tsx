import React, { useMemo, useState } from 'react';
import { Route, Routes, useNavigate } from 'react-router-dom';
import { AlertTriangle, LayoutDashboard,
  PlusCircle,
  Package,
  Sparkles,
  Truck,
  History,
  Building2,
  CheckCircle2,
  XCircle,
  Edit3,
  Trash2,
  MapPin,
  Upload,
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
  STORAGE_CONDITIONS,
} from '../lib/foodSafety';
import { getBestNgosForDonation } from '../lib/matching';
import type {
  DietaryType,
  Donation,
  DonationType,
  OrganizationType,
  PackagingCondition,
  QuantityUnit,
} from '../types/database';

function toLocalInputValue(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(
    date.getHours()
  )}:${pad(date.getMinutes())}`;
}

export const DonorDashboard: React.FC = () => {
  const {
    currentUser,
    currentOrg,
    sessionError,
    organizations,
    donations,
    requirements,
    requests,
    allocations,
    statusHistory,
    createDonation,
    updateDonation,
    cancelDonation,
    allocateRequest,
    allocateDirect,
    rejectRequest,
    schedulePickup,
    transitionAllocation,
    createOrganizationProfile,
    updateOrganizationProfile,
  } = useAppData();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const myDonations = useMemo(
    () => donations.filter((d) => d.donor_org_id === currentOrg?.id),
    [donations, currentOrg]
  );

  const myDonationIds = useMemo(() => new Set(myDonations.map((d) => d.id)), [myDonations]);

  const myRequests = useMemo(
    () => requests.filter((r) => myDonationIds.has(r.donation_id)),
    [requests, myDonationIds]
  );

  const myAllocations = useMemo(
    () => allocations.filter((a) => a.donor_org_id === currentOrg?.id),
    [allocations, currentOrg]
  );

  const pendingReqCount = myRequests.filter((r) => r.status === 'PENDING').length;

  const navItems: NavItem[] = [
    { label: 'Overview', path: '/donor', icon: LayoutDashboard },
    { label: 'Create Donation', path: '/donor/create', icon: PlusCircle },
    { label: 'My Donations', path: '/donor/donations', icon: Package },
    { label: 'NGO Matches', path: '/donor/matches', icon: Sparkles, badge: pendingReqCount },
    { label: 'Pickup Schedule', path: '/donor/pickups', icon: Truck },
    { label: 'Donation History', path: '/donor/history', icon: History },
    { label: 'Organization Profile', path: '/donor/profile', icon: Building2 },
  ];

  // Stats
  const stats = useMemo(() => {
    const active = myDonations.filter((d) =>
      ['AVAILABLE', 'REQUESTED'].includes(d.status)
    ).length;
    const accepted = myAllocations.filter((a) =>
      ['ACCEPTED', 'PICKUP_SCHEDULED', 'COLLECTED'].includes(a.status)
    ).length;
    const completed = myDonations.filter((d) => d.status === 'COMPLETED').length;
    const totalMeals = myDonations
      .filter((d) => d.donation_type === 'COOKED' && d.status !== 'CANCELLED')
      .reduce((sum, d) => sum + Number(d.total_quantity), 0);
    const totalPackaged = myDonations
      .filter((d) => d.donation_type === 'PACKAGED' && d.status !== 'CANCELLED')
      .reduce((sum, d) => sum + Number(d.approximate_weight_kg ?? d.total_quantity), 0);
    return {
      total: myDonations.length,
      active,
      accepted,
      completed,
      totalMeals,
      totalPackaged,
    };
  }, [myDonations, myAllocations]);

  return (
    <DashboardShell
      title="Donor Workspace"
      subtitle={currentOrg ? `${currentOrg.name} • ${currentOrg.city}` : 'Manage food donations'}
      navItems={navItems}
    >
      {sessionError && (
        <div className="mb-4 flex items-start gap-2.5 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-900">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
          <div>
            <p className="font-semibold">Account synchronization warning</p>
            <p className="mt-0.5">{sessionError}</p>
          </div>
        </div>
      )}
      {!currentOrg && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-950">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            <div>
              <p className="font-semibold">Donor organization profile required</p>
              <p className="mt-0.5 text-amber-900">
                Your user account has the DONOR role, but no organization record is linked in{' '}
                <code>public.organizations</code> yet. Complete your organization profile before publishing donations.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => navigate('/donor/profile')}
            className="rounded-xl bg-brand-forest px-3.5 py-2 text-xs font-semibold text-white hover:bg-brand-forestDark transition"
          >
            Complete Organization Profile
          </button>
        </div>
      )}
      <Routes>
        <Route
          index
          element={
            <DonorOverview
              stats={stats}
              myDonations={myDonations}
              myRequests={myRequests}
              myAllocations={myAllocations}
              organizations={organizations}
              onCreateClick={() => navigate('/donor/create')}
              onMatchesClick={() => navigate('/donor/matches')}
            />
          }
        />
        <Route
          path="create"
          element={
            <CreateDonationView
              hasOrganization={Boolean(currentOrg)}
              onGoToProfile={() => navigate('/donor/profile')}
              defaultAddress={
                currentOrg ? `${currentOrg.address}, ${currentOrg.city}` : ''
              }
              defaultLat={currentOrg?.latitude ?? null}
              defaultLng={currentOrg?.longitude ?? null}
              onSubmit={async (payload) => {
                await createDonation(payload);
                showToast('Donation published', 'success', 'Eligible NGOs can now discover and request it.');
                navigate('/donor/donations');
              }}
            />
          }
        />
        <Route
          path="donations"
          element={
            <MyDonationsView
              donations={myDonations}
              statusHistory={statusHistory}
              onEdit={async (id, updates) => {
                await updateDonation(id, updates);
                showToast('Donation updated', 'success');
              }}
              onCancel={async (id) => {
                await cancelDonation(id);
                showToast('Donation cancelled', 'info');
              }}
            />
          }
        />
        <Route
          path="matches"
          element={
            <DonorMatchesView
              donations={myDonations}
              requests={myRequests}
              allocations={allocations}
              ngoOrgs={organizations.filter((o) => o.role === 'NGO')}
              requirements={requirements}
              onAllocate={async (reqId, qty, notes) => {
                await allocateRequest(reqId, qty, notes);
                showToast('Quantity allocated', 'success', `Allocated ${qty} units to NGO.`);
              }}
              onAllocateDirect={async (donId, ngoOrgId, qty, notes) => {
                await allocateDirect(donId, ngoOrgId, qty, notes);
                showToast(
                  'Recommended allocation confirmed',
                  'success',
                  `Allocated ${qty} units directly to verified NGO.`
                );
              }}
              onReject={async (reqId) => {
                await rejectRequest(reqId);
                showToast('Request declined', 'info');
              }}
            />
          }
        />
        <Route
          path="pickups"
          element={
            <DonorPickupsView
              allocations={myAllocations}
              defaultContact={currentOrg?.contact_person || ''}
              defaultPhone={currentOrg?.phone || ''}
              onSchedule={async (allocId, scheduledFor, name, phone, vehicle, notes) => {
                await schedulePickup(allocId, scheduledFor, name, phone, vehicle, notes);
                showToast('Pickup scheduled', 'success');
              }}
              onConfirmHandover={async (allocId) => {
                await transitionAllocation(allocId, 'COLLECTED', 'Donor confirmed food handover');
                showToast('Handover confirmed', 'success', 'Awaiting NGO receipt confirmation.');
              }}
            />
          }
        />
        <Route
          path="history"
          element={<DonorHistoryView donations={myDonations} allocations={myAllocations} />}
        />
        <Route
          path="profile"
          element={
            <DonorProfileView
              key={currentOrg?.id || 'missing-org'}
              org={currentOrg}
              defaultEmail={currentUser?.email || ''}
              defaultContactName={currentUser?.full_name || ''}
              defaultPhone={currentUser?.phone || ''}
              onCreate={async (payload) => {
                await createOrganizationProfile(payload);
                showToast('Organization profile created', 'success', 'You can now publish surplus food donations.');
              }}
              onSave={async (updates) => {
                if (!currentOrg) return;
                await updateOrganizationProfile(currentOrg.id, updates);
                showToast('Organization profile updated', 'success');
              }}
            />
          }
        />
      </Routes>
    </DashboardShell>
  );
};

// --- Subviews ---

const DonorOverview: React.FC<{
  stats: {
    total: number;
    active: number;
    accepted: number;
    completed: number;
    totalMeals: number;
    totalPackaged: number;
  };
  myDonations: Donation[];
  myRequests: ReturnType<typeof useAppData>['requests'];
  myAllocations: ReturnType<typeof useAppData>['allocations'];
  organizations: ReturnType<typeof useAppData>['organizations'];
  onCreateClick: () => void;
  onMatchesClick: () => void;
}> = ({ stats, myDonations, myRequests, myAllocations, organizations, onCreateClick, onMatchesClick }) => {
  const pendingRequests = myRequests.filter((r) => r.status === 'PENDING');

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-brand-ink">Dashboard Overview</h2>
          <p className="text-xs text-brand-muted">
            Monitor active surplus listings, NGO requests, and confirmed handovers.
          </p>
        </div>
        <button
          type="button"
          onClick={onCreateClick}
          className="inline-flex items-center gap-2 rounded-xl bg-brand-forest px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-brand-forestDark transition"
        >
          <PlusCircle className="h-4 w-4" />
          List Surplus Food
        </button>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3.5">
        {[
          { label: 'Total Donations', val: stats.total },
          { label: 'Active Listings', val: stats.active },
          { label: 'Accepted / In-Transit', val: stats.accepted },
          { label: 'Completed', val: stats.completed },
          { label: 'Cooked Meals Listed', val: stats.totalMeals },
          { label: 'Packaged Qty (kg/units)', val: stats.totalPackaged },
        ].map((s) => (
          <div
            key={s.label}
            className="rounded-2xl border border-emerald-100 bg-white p-4 shadow-soft"
          >
            <p className="text-xs font-medium text-brand-muted">{s.label}</p>
            <p className="mt-1.5 font-display text-2xl font-bold text-brand-forest">{s.val}</p>
          </div>
        ))}
      </div>

      {pendingRequests.length > 0 && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-sm font-bold text-amber-950">
              {pendingRequests.length} Pending NGO Request(s) Waiting
            </p>
            <p className="text-xs text-amber-800">
              Review NGO requirements and allocate full or partial quantities before food expires.
            </p>
          </div>
          <button
            type="button"
            onClick={onMatchesClick}
            className="rounded-xl bg-brand-orange px-4 py-2 text-xs font-bold text-white hover:bg-brand-orangeDark transition"
          >
            Review Requests
          </button>
        </div>
      )}

      <div className="grid lg:grid-cols-2 gap-6">
        <div className="rounded-2xl border border-emerald-100 bg-white p-5 shadow-soft space-y-3">
          <h3 className="text-sm font-bold text-brand-ink">Recent Donations</h3>
          {myDonations.length === 0 ? (
            <p className="py-8 text-center text-xs text-brand-muted">
              No donations created yet. Click &ldquo;List Surplus Food&rdquo; to publish your first batch.
            </p>
          ) : (
            <div className="space-y-2.5">
              {myDonations.slice(0, 4).map((d) => {
                const safety = assessDonationSafety(d);
                return (
                  <div
                    key={d.id}
                    className="rounded-xl border border-slate-100 p-3 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-brand-ink truncate">{d.title}</p>
                      <p className="text-xs text-brand-muted">
                        {d.available_quantity} / {d.total_quantity} {d.unit} remaining •{' '}
                        {safety.remainingLabel}
                      </p>
                    </div>
                    <StatusBadge status={d.status} />
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-emerald-100 bg-white p-5 shadow-soft space-y-3">
          <h3 className="text-sm font-bold text-brand-ink">Active Allocations &amp; Pickups</h3>
          {myAllocations.length === 0 ? (
            <p className="py-8 text-center text-xs text-brand-muted">
              No active allocations yet.
            </p>
          ) : (
            <div className="space-y-2.5">
              {myAllocations.slice(0, 4).map((a) => (
                <div
                  key={a.id}
                  className="rounded-xl border border-slate-100 p-3 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-brand-ink truncate">
                      {a.ngo_org?.name || 'NGO'} — {a.allocated_quantity} {a.donation?.unit}
                    </p>
                    <p className="text-xs text-brand-muted truncate">{a.donation?.title}</p>
                  </div>
                  <StatusBadge status={a.status} />
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="rounded-2xl border border-emerald-100 bg-white p-5 shadow-soft space-y-3">
        <h3 className="text-sm font-bold text-brand-ink">Network Map</h3>
        <ShareAPlateMap
          donations={myDonations.filter((d) => ['AVAILABLE', 'REQUESTED'].includes(d.status))}
          organizations={organizations.filter((o) => o.verification_status === 'VERIFIED')}
          heightClass="h-64"
        />
      </div>
    </div>
  );
};

const CreateDonationView: React.FC<{
  hasOrganization: boolean;
  onGoToProfile: () => void;
  defaultAddress: string;
  defaultLat: number | null;
  defaultLng: number | null;
  onSubmit: (payload: Parameters<ReturnType<typeof useAppData>['createDonation']>[0]) => Promise<void>;
}> = ({ hasOrganization, onGoToProfile, defaultAddress, defaultLat, defaultLng, onSubmit }) => {
  const { showToast } = useToast();
  const [donationType, setDonationType] = useState<DonationType>('COOKED');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [foodCategory, setFoodCategory] = useState<string>(COOKED_CATEGORIES[0]);
  const [dietaryType, setDietaryType] = useState<DietaryType>('VEGETARIAN');
  const [totalQuantity, setTotalQuantity] = useState('50');
  const [unit, setUnit] = useState<QuantityUnit>('servings');
  const [approxWeight, setApproxWeight] = useState('');
  const [preparedAt, setPreparedAt] = useState(() =>
    toLocalInputValue(new Date(Date.now() - 3600000))
  );
  const [manufacturingDate, setManufacturingDate] = useState('');
  const [expiryAt, setExpiryAt] = useState(() =>
    toLocalInputValue(new Date(Date.now() + 5 * 3600000))
  );
  const [storageCondition, setStorageCondition] = useState<string>(STORAGE_CONDITIONS[0]);
  const [packagingCondition, setPackagingCondition] =
    useState<PackagingCondition>('SEALED_INTACT');
  const [allergenInfo, setAllergenInfo] = useState('None declared');
  const [handlingInstructions, setHandlingInstructions] = useState('');
  const [pickupAddress, setPickupAddress] = useState(defaultAddress);
  const [latitude, setLatitude] = useState<number | null>(defaultLat);
  const [longitude, setLongitude] = useState<number | null>(defaultLng);
  const [pickupStart, setPickupStart] = useState(() =>
    toLocalInputValue(new Date(Date.now() + 15 * 60000))
  );
  const [pickupEnd, setPickupEnd] = useState(() =>
    toLocalInputValue(new Date(Date.now() + 4 * 3600000))
  );
  const [declaration, setDeclaration] = useState(false);
  const [imageFiles, setImageFiles] = useState<File[]>([]);
  const [submitting, setSubmitting] = useState(false);

  const handleTypeSwitch = (nextType: DonationType) => {
    setDonationType(nextType);
    if (nextType === 'COOKED') {
      setFoodCategory(COOKED_CATEGORIES[0]);
      setUnit('servings');
      setStorageCondition(STORAGE_CONDITIONS[0]);
    } else {
      setFoodCategory(PACKAGED_CATEGORIES[0]);
      setUnit('packets');
      setStorageCondition(STORAGE_CONDITIONS[3]);
      setExpiryAt(toLocalInputValue(new Date(Date.now() + 30 * 86400000)));
    }
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await onSubmit({
        donation_type: donationType,
        title,
        description,
        food_category: foodCategory,
        dietary_type: dietaryType,
        total_quantity: Number(totalQuantity),
        unit: donationType === 'COOKED' ? 'servings' : unit,
        approximate_weight_kg: approxWeight ? Number(approxWeight) : null,
        prepared_at: donationType === 'COOKED' ? new Date(preparedAt).toISOString() : null,
        manufacturing_date:
          donationType === 'PACKAGED' && manufacturingDate ? manufacturingDate : null,
        expiry_at: new Date(expiryAt).toISOString(),
        storage_condition: storageCondition,
        packaging_condition: donationType === 'PACKAGED' ? packagingCondition : null,
        allergen_info: allergenInfo,
        handling_instructions: handlingInstructions,
        pickup_address: pickupAddress,
        latitude,
        longitude,
        pickup_window_start: new Date(pickupStart).toISOString(),
        pickup_window_end: new Date(pickupEnd).toISOString(),
        safety_declaration_accepted: declaration,
        imageFiles,
      });
    } catch (err) {
      showToast('Validation error', 'error', (err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h2 className="text-lg font-bold text-brand-ink">Create Surplus Food Donation</h2>
        <p className="text-xs text-brand-muted">
          Choose cooked surplus food or packaged groceries. Accurate timestamps and storage details
          are mandatory for food safety matching.
        </p>
      </div>

      <SafetyDisclaimerBanner compact />

      {!hasOrganization && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-950 flex flex-wrap items-center justify-between gap-3">
          <span>
            Complete your Donor Organization Profile before publishing donations.
          </span>
          <button
            type="button"
            onClick={onGoToProfile}
            className="rounded-lg bg-brand-forest px-3 py-1.5 font-semibold text-white hover:bg-brand-forestDark"
          >
            Go to Organization Profile
          </button>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3">
        <button
          type="button"
          onClick={() => handleTypeSwitch('COOKED')}
          className={`rounded-2xl border-2 p-4 text-left transition ${
            donationType === 'COOKED'
              ? 'border-brand-forest bg-emerald-50/70'
              : 'border-slate-200 bg-white'
          }`}
        >
          <p className="text-sm font-bold text-brand-ink">Type A: Cooked Surplus Food</p>
          <p className="text-xs text-brand-muted mt-0.5">
            Prepared meals, curries, rice, buffet surplus (measured in servings)
          </p>
        </button>
        <button
          type="button"
          onClick={() => handleTypeSwitch('PACKAGED')}
          className={`rounded-2xl border-2 p-4 text-left transition ${
            donationType === 'PACKAGED'
              ? 'border-brand-forest bg-emerald-50/70'
              : 'border-slate-200 bg-white'
          }`}
        >
          <p className="text-sm font-bold text-brand-ink">Type B: Packaged Food &amp; Groceries</p>
          <p className="text-xs text-brand-muted mt-0.5">
            Sealed packets, grains, produce, boxes, retail surplus
          </p>
        </button>
      </div>

      <form
        onSubmit={handleFormSubmit}
        className="rounded-2xl border border-emerald-100 bg-white p-6 shadow-soft space-y-5"
      >
        <div className="grid sm:grid-cols-2 gap-4">
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold mb-1">
              {donationType === 'COOKED' ? 'Food Title *' : 'Product Name *'}
            </label>
            <input
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={
                donationType === 'COOKED'
                  ? 'e.g., 100 Vegetarian Thali Meals (Rice, Dal & Sabzi)'
                  : 'e.g., 50 Sealed Basmati Rice Packets (1 kg each)'
              }
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-brand-forest focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1">
              {donationType === 'COOKED' ? 'Food Category *' : 'Product Category *'}
            </label>
            <select
              value={foodCategory}
              onChange={(e) => setFoodCategory(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
            >
              {(donationType === 'COOKED' ? COOKED_CATEGORIES : PACKAGED_CATEGORIES).map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1">Dietary Classification *</label>
            <select
              value={dietaryType}
              onChange={(e) => setDietaryType(e.target.value as DietaryType)}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
            >
              <option value="VEGETARIAN">Vegetarian</option>
              <option value="VEGAN">Vegan</option>
              <option value="NON_VEGETARIAN">Non-Vegetarian</option>
              <option value="MIXED">Mixed</option>
              <option value="NOT_APPLICABLE">Not Applicable</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1">
              {donationType === 'COOKED' ? 'Number of Servings *' : 'Quantity *'}
            </label>
            <input
              type="number"
              min="1"
              step="any"
              required
              value={totalQuantity}
              onChange={(e) => setTotalQuantity(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
          </div>

          {donationType === 'COOKED' ? (
            <div>
              <label className="block text-xs font-semibold mb-1">
                Approximate Weight (kg, optional)
              </label>
              <input
                type="number"
                min="0.1"
                step="any"
                value={approxWeight}
                onChange={(e) => setApproxWeight(e.target.value)}
                placeholder="e.g., 35"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
          ) : (
            <div>
              <label className="block text-xs font-semibold mb-1">Unit *</label>
              <select
                value={unit}
                onChange={(e) => setUnit(e.target.value as QuantityUnit)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
              >
                <option value="kg">kg</option>
                <option value="grams">grams</option>
                <option value="litres">litres</option>
                <option value="packets">packets</option>
                <option value="boxes">boxes</option>
              </select>
            </div>
          )}

          {donationType === 'COOKED' ? (
            <div>
              <label className="block text-xs font-semibold mb-1">
                Preparation Date &amp; Time *
              </label>
              <input
                type="datetime-local"
                required
                value={preparedAt}
                onChange={(e) => setPreparedAt(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
          ) : (
            <div>
              <label className="block text-xs font-semibold mb-1">
                Manufacturing Date (if applicable)
              </label>
              <input
                type="date"
                value={manufacturingDate}
                onChange={(e) => setManufacturingDate(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold mb-1">
              {donationType === 'COOKED'
                ? 'Safe Consumption Deadline *'
                : 'Expiry / Best-Before Date & Time *'}
            </label>
            <input
              type="datetime-local"
              required
              value={expiryAt}
              onChange={(e) => setExpiryAt(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1">Storage Conditions *</label>
            <select
              value={storageCondition}
              onChange={(e) => setStorageCondition(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
            >
              {STORAGE_CONDITIONS.map((sc) => (
                <option key={sc} value={sc}>
                  {sc}
                </option>
              ))}
            </select>
          </div>

          {donationType === 'PACKAGED' ? (
            <div>
              <label className="block text-xs font-semibold mb-1">Packaging Condition *</label>
              <select
                value={packagingCondition}
                onChange={(e) => setPackagingCondition(e.target.value as PackagingCondition)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
              >
                <option value="SEALED_INTACT">Sealed &amp; Intact</option>
                <option value="MINOR_DENT_UNOPENED">Minor Exterior Dent (Unopened Seal)</option>
                <option value="OPENED">Opened (Ineligible for listing)</option>
                <option value="DAMAGED">Damaged (Ineligible for listing)</option>
              </select>
            </div>
          ) : (
            <div>
              <label className="block text-xs font-semibold mb-1">Allergen Information *</label>
              <input
                required
                value={allergenInfo}
                onChange={(e) => setAllergenInfo(e.target.value)}
                placeholder="e.g., Dairy, Peanuts, Gluten, or None declared"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
          )}

          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold mb-1">
              Description &amp; Contents
            </label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="List dishes or items, container type, etc."
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1">Available Pickup From *</label>
            <input
              type="datetime-local"
              required
              value={pickupStart}
              onChange={(e) => setPickupStart(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Available Pickup Until *</label>
            <input
              type="datetime-local"
              required
              value={pickupEnd}
              onChange={(e) => setPickupEnd(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold mb-1">Pickup Address *</label>
            <input
              required
              value={pickupAddress}
              onChange={(e) => setPickupAddress(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold mb-1">
              Special Handling Instructions
            </label>
            <input
              value={handlingInstructions}
              onChange={(e) => setHandlingInstructions(e.target.value)}
              placeholder="e.g., Bring thermal cambros, call security gate on arrival"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold mb-1">
              Food / Product Photographs
            </label>
            <label className="flex items-center gap-2 rounded-xl border border-dashed border-slate-300 px-4 py-3 text-xs text-brand-muted cursor-pointer hover:border-brand-forest">
              <Upload className="h-4 w-4 text-brand-forest" />
              <span>
                {imageFiles.length > 0
                  ? `${imageFiles.length} image(s) selected`
                  : 'Upload photos (PNG/JPG)...'}
              </span>
              <input
                type="file"
                multiple
                accept="image/*"
                className="hidden"
                onChange={(e) => setImageFiles(Array.from(e.target.files || []))}
              />
            </label>
          </div>
        </div>

        <div className="space-y-2 border-t border-slate-100 pt-4">
          <p className="text-xs font-semibold text-brand-ink flex items-center gap-1.5">
            <MapPin className="h-3.5 w-3.5 text-brand-forest" />
            Optional: Pin Pickup Coordinates on Map
          </p>
          <ShareAPlateMap
            pickerMode
            pickedCoords={{ lat: latitude, lng: longitude }}
            onPickCoords={(lat, lng) => {
              setLatitude(lat);
              setLongitude(lng);
            }}
            heightClass="h-52"
          />
        </div>

        <label className="flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50/60 p-3.5 cursor-pointer">
          <input
            type="checkbox"
            required
            checked={declaration}
            onChange={(e) => setDeclaration(e.target.checked)}
            className="mt-0.5 h-4 w-4 rounded border-emerald-300 text-brand-forest focus:ring-brand-forest"
          />
          <span className="text-xs text-brand-ink leading-relaxed">
            <strong>Mandatory Donor Declaration:</strong> I confirm that the listed food has been
            stored hygienically under the stated conditions, has not been previously served or
            contaminated, and that all quantities, timestamps, and allergen details are accurate.
          </span>
        </label>

        <button
          type="submit"
          disabled={submitting || !hasOrganization}
          className="w-full rounded-xl bg-brand-forest py-3 text-sm font-semibold text-white hover:bg-brand-forestDark disabled:opacity-60 transition"
        >
          {submitting ? 'Publishing Donation...' : 'Publish Surplus Donation'}
        </button>
      </form>
    </div>
  );
};

const MyDonationsView: React.FC<{
  donations: Donation[];
  statusHistory: ReturnType<typeof useAppData>['statusHistory'];
  onEdit: (id: string, updates: Partial<Donation>) => Promise<void>;
  onCancel: (id: string) => Promise<void>;
}> = ({ donations, statusHistory, onEdit, onCancel }) => {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editAddress, setEditAddress] = useState('');

  const startEdit = (d: Donation) => {
    setEditingId(d.id);
    setEditTitle(d.title);
    setEditAddress(d.pickup_address);
  };

  return (
    <div className="space-y-4">
      <h2 className="text-lg font-bold text-brand-ink">My Donations ({donations.length})</h2>
      {donations.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-brand-muted">
          You have not listed any donations yet.
        </div>
      ) : (
        <div className="space-y-4">
          {donations.map((d) => {
            const safety = assessDonationSafety(d);
            const history = statusHistory.filter((h) => h.donation_id === d.id);
            const canModify = ['AVAILABLE', 'REQUESTED'].includes(d.status);

            return (
              <div
                key={d.id}
                className="rounded-2xl border border-emerald-100 bg-white p-5 shadow-soft space-y-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-700">
                        {d.donation_type}
                      </span>
                      <StatusBadge status={d.status} />
                      {d.safety_flagged && (
                        <span className="rounded-md bg-red-100 px-2 py-0.5 text-[11px] font-bold text-red-800">
                          Flagged: {d.flag_reason || 'Safety review'}
                        </span>
                      )}
                    </div>
                    <h3 className="text-base font-bold text-brand-ink">{d.title}</h3>
                    <p className="text-xs text-brand-muted">
                      {d.food_category} • {d.dietary_type} •{' '}
                      <strong>
                        {d.available_quantity} / {d.total_quantity} {d.unit}
                      </strong>{' '}
                      available
                    </p>
                  </div>

                  {canModify && (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => startEdit(d)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-brand-ink hover:bg-slate-50"
                      >
                        <Edit3 className="h-3.5 w-3.5" /> Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => void onCancel(d.id)}
                        className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-2.5 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" /> Cancel
                      </button>
                    </div>
                  )}
                </div>

                {editingId === d.id && (
                  <div className="rounded-xl bg-brand-bg p-3.5 space-y-2.5 border border-emerald-200">
                    <div className="grid sm:grid-cols-2 gap-2.5">
                      <input
                        value={editTitle}
                        onChange={(e) => setEditTitle(e.target.value)}
                        className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs"
                        placeholder="Title"
                      />
                      <input
                        value={editAddress}
                        onChange={(e) => setEditAddress(e.target.value)}
                        className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs"
                        placeholder="Pickup Address"
                      />
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={async () => {
                          await onEdit(d.id, { title: editTitle, pickup_address: editAddress });
                          setEditingId(null);
                        }}
                        className="rounded-lg bg-brand-forest px-3 py-1.5 text-xs font-semibold text-white"
                      >
                        Save Changes
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 border border-slate-200"
                      >
                        Discard
                      </button>
                    </div>
                  </div>
                )}

                <SafetyAssessmentBadges assessment={safety} />

                {d.images && d.images.length > 0 && (
                  <div className="flex gap-2 overflow-x-auto pt-1">
                    {d.images.map((img) => (
                      <img
                        key={img.id}
                        src={img.image_url}
                        alt={d.title}
                        className="h-16 w-20 rounded-lg object-cover border border-slate-200"
                      />
                    ))}
                  </div>
                )}

                <div className="grid sm:grid-cols-2 gap-2 text-xs text-brand-muted border-t border-slate-100 pt-2.5">
                  <p>
                    <strong>Storage:</strong> {d.storage_condition}
                  </p>
                  <p>
                    <strong>Pickup Address:</strong> {d.pickup_address}
                  </p>
                </div>

                {history.length > 0 && (
                  <div className="border-t border-slate-100 pt-2 text-[11px] text-brand-muted space-y-1">
                    <p className="font-semibold text-brand-ink">Status Audit Log:</p>
                    {history.slice(0, 3).map((h) => (
                      <p key={h.id}>
                        {new Date(h.created_at).toLocaleString()} — {h.new_status}
                        {h.notes ? `: ${h.notes}` : ''}
                      </p>
                    ))}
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

const DonorMatchesView: React.FC<{
  donations: Donation[];
  requests: ReturnType<typeof useAppData>['requests'];
  allocations: ReturnType<typeof useAppData>['allocations'];
  ngoOrgs: ReturnType<typeof useAppData>['organizations'];
  requirements: ReturnType<typeof useAppData>['requirements'];
  onAllocate: (requestId: string, qty: number, notes?: string) => Promise<void>;
  onAllocateDirect: (
    donationId: string,
    ngoOrgId: string,
    qty: number,
    notes?: string
  ) => Promise<void>;
  onReject: (requestId: string) => Promise<void>;
}> = ({
  donations,
  requests,
  allocations,
  ngoOrgs,
  requirements,
  onAllocate,
  onAllocateDirect,
  onReject,
}) => {
  const { showToast } = useToast();
  const [allocInputs, setAllocInputs] = useState<Record<string, string>>({});
  const [directAllocInputs, setDirectAllocInputs] = useState<Record<string, string>>({});

  const openDonations = donations.filter(
    (d) => d.available_quantity > 0 && ['AVAILABLE', 'REQUESTED'].includes(d.status)
  );

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-bold text-brand-ink">NGO Requests &amp; Smart Matches</h2>
        <p className="text-xs text-brand-muted">
          Allocate full or partial quantities (e.g., split 100 meals across multiple verified NGOs)
          without oversubscription.
        </p>
      </div>

      {/* Incoming Requests */}
      <div className="space-y-3">
        <h3 className="text-sm font-bold text-brand-ink">
          Incoming NGO Requests ({requests.length})
        </h3>
        {requests.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-xs text-brand-muted">
            No NGO requests received yet. Verified NGOs matching your donations appear below.
          </div>
        ) : (
          <div className="space-y-3">
            {requests.map((r) => {
              const don = r.donation;
              const maxAlloc = don
                ? Math.min(Number(r.requested_quantity), Number(don.available_quantity))
                : Number(r.requested_quantity);
              const val = allocInputs[r.id] ?? String(maxAlloc);

              return (
                <div
                  key={r.id}
                  className="rounded-2xl border border-emerald-100 bg-white p-5 shadow-soft space-y-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <h4 className="text-sm font-bold text-brand-ink">
                          {r.ngo_org?.name || 'NGO'}
                        </h4>
                        <StatusBadge status={r.status} />
                        {r.ngo_org && <StatusBadge status={r.ngo_org.verification_status} />}
                      </div>
                      <p className="text-xs text-brand-muted mt-0.5">
                        Requested <strong>{r.requested_quantity} {don?.unit}</strong> of{' '}
                        <strong>{don?.title}</strong> ({don?.available_quantity} {don?.unit} left)
                      </p>
                      {r.message && (
                        <p className="mt-1.5 text-xs italic text-slate-600">&ldquo;{r.message}&rdquo;</p>
                      )}
                    </div>

                    {r.status === 'PENDING' && don && don.available_quantity > 0 && (
                      <div className="flex flex-wrap items-center gap-2">
                        <div className="flex items-center gap-1.5">
                          <label className="text-xs font-medium text-brand-muted">Allocate:</label>
                          <input
                            type="number"
                            min="1"
                            max={maxAlloc}
                            step="any"
                            value={val}
                            onChange={(e) =>
                              setAllocInputs((prev) => ({ ...prev, [r.id]: e.target.value }))
                            }
                            className="w-20 rounded-lg border border-slate-200 px-2 py-1.5 text-xs font-semibold"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await onAllocate(r.id, Number(val));
                            } catch (err) {
                              showToast('Allocation blocked', 'error', (err as Error).message);
                            }
                          }}
                          className="inline-flex items-center gap-1 rounded-xl bg-brand-forest px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-forestDark"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" /> Accept &amp; Allocate
                        </button>
                        <button
                          type="button"
                          onClick={() => void onReject(r.id)}
                          className="inline-flex items-center gap-1 rounded-xl border border-red-200 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50"
                        >
                          <XCircle className="h-3.5 w-3.5" /> Reject
                        </button>
                      </div>
                    )}
                  </div>

                  {r.match_breakdown && (
                    <MatchScoreCard breakdown={r.match_breakdown} unit={don?.unit} compact />
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Deterministic Best NGO Matches for Open Donations */}
      <div className="space-y-3">
        <h3 className="text-sm font-bold text-brand-ink">
          Best Verified NGO Matches for Active Donations
        </h3>
        {openDonations.length === 0 ? (
          <p className="text-xs text-brand-muted">No open eligible donations to match right now.</p>
        ) : (
          openDonations.map((don) => {
            const matches = getBestNgosForDonation(
              don,
              ngoOrgs,
              requirements,
              Date.now(),
              allocations
            );
            return (
              <div
                key={don.id}
                className="rounded-2xl border border-emerald-100 bg-white p-5 shadow-soft space-y-3"
              >
                <div className="flex items-center justify-between">
                  <h4 className="text-sm font-bold text-brand-ink">{don.title}</h4>
                  <span className="text-xs font-semibold text-brand-forest">
                    {don.available_quantity} {don.unit} available
                  </span>
                </div>
                {matches.length === 0 ? (
                  <p className="text-xs text-brand-muted">
                    No eligible verified NGOs matched (check verification status, dietary/category
                    compatibility, collection window, or remaining demand).
                  </p>
                ) : (
                  <div className="space-y-3">
                    {matches.map((m) => {
                      const key = `${don.id}:${m.ngoOrg.id}`;
                      const recQty = m.breakdown.recommendedAllocationQuantity;
                      const inputVal = directAllocInputs[key] ?? String(recQty);
                      return (
                        <div key={m.ngoOrg.id} className="rounded-xl border border-slate-100 p-3 space-y-2.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div>
                              <div className="flex items-center gap-2">
                                <p className="text-xs font-bold text-brand-ink">{m.ngoOrg.name}</p>
                                <StatusBadge status={m.ngoOrg.verification_status} />
                              </div>
                              <p className="text-[11px] text-brand-muted mt-0.5">
                                {m.ngoOrg.city} •{' '}
                                {m.requirement
                                  ? `Needs ${m.breakdown.ngoRemainingQuantity ?? m.requirement.required_quantity} ${m.requirement.quantity_unit} (${m.requirement.food_category_needed})`
                                  : 'No active requirement configured'}
                                {m.breakdown.distanceKm != null
                                  ? ` • ${m.breakdown.distanceKm.toFixed(1)} km away`
                                  : ''}
                              </p>
                            </div>

                            <div className="flex items-center gap-2">
                              <input
                                type="number"
                                min="1"
                                max={don.available_quantity}
                                step="any"
                                value={inputVal}
                                onChange={(e) =>
                                  setDirectAllocInputs((prev) => ({
                                    ...prev,
                                    [key]: e.target.value,
                                  }))
                                }
                                className="w-20 rounded-lg border border-slate-200 px-2 py-1 text-xs font-semibold"
                                aria-label={`Allocation quantity for ${m.ngoOrg.name}`}
                              />
                              <button
                                type="button"
                                onClick={async () => {
                                  try {
                                    await onAllocateDirect(
                                      don.id,
                                      m.ngoOrg.id,
                                      Number(inputVal),
                                      `Allocated from smart match recommendation (${m.breakdown.totalScore}% match)`
                                    );
                                  } catch (err) {
                                    showToast('Allocation blocked', 'error', (err as Error).message);
                                  }
                                }}
                                className="inline-flex items-center gap-1 rounded-xl bg-brand-forest px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-forestDark transition"
                              >
                                <CheckCircle2 className="h-3.5 w-3.5" /> Allocate Qty
                              </button>
                            </div>
                          </div>
                          <MatchScoreCard breakdown={m.breakdown} unit={don.unit} />
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};

const DonorPickupsView: React.FC<{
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
  onConfirmHandover: (allocId: string) => Promise<void>;
}> = ({ allocations, defaultContact, defaultPhone, onSchedule, onConfirmHandover }) => {
  const { showToast } = useToast();
  const [openFormId, setOpenFormId] = useState<string | null>(null);
  const [scheduledFor, setScheduledFor] = useState(() =>
    toLocalInputValue(new Date(Date.now() + 3600000))
  );
  const [contactName, setContactName] = useState(defaultContact);
  const [contactPhone, setContactPhone] = useState(defaultPhone);
  const [vehicleNotes, setVehicleNotes] = useState('');
  const [instructions, setInstructions] = useState('');

  const active = allocations.filter((a) => a.status !== 'CANCELLED');

  return (
    <div className="space-y-4">
      <h2 className="text-lg font-bold text-brand-ink">Pickup Schedule &amp; Handover</h2>
      {active.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-xs text-brand-muted">
          No accepted allocations yet. Accept an NGO request first to schedule pickup.
        </div>
      ) : (
        <div className="space-y-3">
          {active.map((a) => (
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
                    Recipient: <strong>{a.ngo_org?.name}</strong> • Allocated:{' '}
                    <strong>
                      {a.allocated_quantity} {a.donation?.unit}
                    </strong>
                  </p>
                  {a.pickup_schedule && (
                    <p className="text-xs text-brand-forest mt-1 font-medium">
                      Scheduled: {new Date(a.pickup_schedule.scheduled_for).toLocaleString()} •
                      Contact: {a.pickup_schedule.pickup_contact_name} (
                      {a.pickup_schedule.pickup_contact_phone})
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {['ACCEPTED', 'PICKUP_SCHEDULED'].includes(a.status) && (
                    <button
                      type="button"
                      onClick={() => setOpenFormId(openFormId === a.id ? null : a.id)}
                      className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-brand-forest hover:bg-emerald-100"
                    >
                      {a.pickup_schedule ? 'Reschedule Pickup' : 'Schedule Pickup'}
                    </button>
                  )}
                  {['ACCEPTED', 'PICKUP_SCHEDULED'].includes(a.status) && (
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await onConfirmHandover(a.id);
                        } catch (err) {
                          showToast('Error', 'error', (err as Error).message);
                        }
                      }}
                      className="rounded-xl bg-brand-forest px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-forestDark"
                    >
                      Confirm Handover (Collected)
                    </button>
                  )}
                </div>
              </div>

              {openFormId === a.id && (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    await onSchedule(
                      a.id,
                      new Date(scheduledFor).toISOString(),
                      contactName,
                      contactPhone,
                      vehicleNotes,
                      instructions
                    );
                    setOpenFormId(null);
                  }}
                  className="rounded-xl bg-brand-bg p-4 border border-emerald-200 grid sm:grid-cols-2 gap-3"
                >
                  <div>
                    <label className="block text-xs font-semibold mb-1">Pickup Date &amp; Time *</label>
                    <input
                      type="datetime-local"
                      required
                      value={scheduledFor}
                      onChange={(e) => setScheduledFor(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">Contact Name *</label>
                    <input
                      required
                      value={contactName}
                      onChange={(e) => setContactName(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">Contact Phone *</label>
                    <input
                      required
                      value={contactPhone}
                      onChange={(e) => setContactPhone(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">Vehicle / Gate Notes</label>
                    <input
                      value={vehicleNotes}
                      onChange={(e) => setVehicleNotes(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold mb-1">Pickup Instructions</label>
                    <input
                      value={instructions}
                      onChange={(e) => setInstructions(e.target.value)}
                      placeholder="Optional arrival or dock instructions"
                      className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                    />
                  </div>
                  <div className="sm:col-span-2 flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setOpenFormId(null)}
                      className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="rounded-lg bg-brand-forest px-4 py-1.5 text-xs font-semibold text-white"
                    >
                      Save Pickup Schedule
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

const DonorHistoryView: React.FC<{
  donations: Donation[];
  allocations: ReturnType<typeof useAppData>['allocations'];
}> = ({ donations, allocations }) => {
  const past = donations.filter((d) =>
    ['COMPLETED', 'DELIVERED', 'CANCELLED', 'EXPIRED'].includes(d.status)
  );
  return (
    <div className="space-y-4">
      <h2 className="text-lg font-bold text-brand-ink">Donation History</h2>
      {past.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-xs text-brand-muted">
          No completed or past donations yet.
        </div>
      ) : (
        <div className="space-y-3">
          {past.map((d) => {
            const relAllocs = allocations.filter((a) => a.donation_id === d.id);
            return (
              <div
                key={d.id}
                className="rounded-2xl border border-slate-200 bg-white p-5 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-brand-ink">{d.title}</h3>
                  <StatusBadge status={d.status} />
                </div>
                <p className="text-xs text-brand-muted">
                  Total: {d.total_quantity} {d.unit} • Created{' '}
                  {new Date(d.created_at).toLocaleDateString()}
                </p>
                {relAllocs.length > 0 && (
                  <div className="text-xs text-brand-forest">
                    Recipients:{' '}
                    {relAllocs
                      .map(
                        (a) =>
                          `${a.ngo_org?.name || 'NGO'} (${a.allocated_quantity} ${d.unit})`
                      )
                      .join(', ')}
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

const DONOR_ORG_TYPE_OPTIONS: Array<{ value: OrganizationType; label: string }> = [
  { value: 'RESTAURANT', label: 'Restaurant' },
  { value: 'HOTEL_HOSTEL', label: 'Hotel / Hostel' },
  { value: 'WEDDING_VENUE', label: 'Wedding / Banquet Venue' },
  { value: 'COLLEGE_CANTEEN', label: 'College Canteen' },
  { value: 'FOOD_RETAILER', label: 'Food Retailer' },
  { value: 'SUPERMARKET', label: 'Supermarket' },
];

const DonorProfileView: React.FC<{
  org: ReturnType<typeof useAppData>['currentOrg'];
  defaultEmail: string;
  defaultContactName: string;
  defaultPhone: string;
  onCreate: (
    payload: Parameters<ReturnType<typeof useAppData>['createOrganizationProfile']>[0]
  ) => Promise<void>;
  onSave: (updates: Partial<NonNullable<ReturnType<typeof useAppData>['currentOrg']>>) => Promise<void>;
}> = ({ org, defaultEmail, defaultContactName, defaultPhone, onCreate, onSave }) => {
  const { showToast } = useToast();
  const [name, setName] = useState(org?.name || '');
  const [orgType, setOrgType] = useState<OrganizationType>(org?.org_type || 'RESTAURANT');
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
              registration_number: registrationNumber || null,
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
            });
          } catch (err) {
            showToast('Could not create organization profile', 'error', (err as Error).message);
          } finally {
            setSubmitting(false);
          }
        }}
        className="max-w-3xl rounded-2xl border border-emerald-100 bg-white p-6 shadow-soft space-y-4"
      >
        <div>
          <h2 className="text-lg font-bold text-brand-ink">Complete Donor Organization Profile</h2>
          <p className="text-xs text-brand-muted mt-0.5">
            Link a donor organization record to your account to publish surplus food donations.
          </p>
        </div>
        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold mb-1">Organization Name *</label>
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Green Bowl Restaurant"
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
              {DONOR_ORG_TYPE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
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
          <div>
            <label className="block text-xs font-semibold mb-1">
              FSSAI / Business Registration (Optional)
            </label>
            <input
              value={registrationNumber}
              onChange={(e) => setRegistrationNumber(e.target.value)}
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
          {submitting ? 'Creating Organization...' : 'Create Donor Organization Profile'}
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
          description,
          latitude: lat,
          longitude: lng,
        });
      }}
      className="max-w-3xl rounded-2xl border border-emerald-100 bg-white p-6 shadow-soft space-y-4"
    >
      <h2 className="text-lg font-bold text-brand-ink">Donor Organization Profile</h2>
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
        <div>
          <label className="block text-xs font-semibold mb-1">City</label>
          <input
            value={city}
            onChange={(e) => setCity(e.target.value)}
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
        Save Organization Profile
      </button>
    </form>
  );
};
