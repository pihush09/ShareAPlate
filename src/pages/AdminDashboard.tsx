import React, { useMemo, useState } from 'react';
import { Route, Routes } from 'react-router-dom';
import {
  LayoutDashboard,
  ShieldCheck,
  Building2,
  Package,
  Activity,
  CheckCircle2,
  XCircle,
  Flag,
} from 'lucide-react';
import { DashboardShell, type NavItem } from '../components/DashboardShell';
import { StatusBadge } from '../components/StatusBadge';
import { SafetyAssessmentBadges } from '../components/SafetyBanner';
import { useAppData } from '../context/AppDataContext';
import { useToast } from '../context/ToastContext';
import { assessDonationSafety } from '../lib/foodSafety';

export const AdminDashboard: React.FC = () => {
  const {
    organizations,
    verifications,
    donations,
    impactRecords,
    statusHistory,
    reviewNgoVerification,
    flagDonation,
  } = useAppData();
  const { showToast } = useToast();

  const donors = useMemo(() => organizations.filter((o) => o.role === 'DONOR'), [organizations]);
  const ngos = useMemo(() => organizations.filter((o) => o.role === 'NGO'), [organizations]);
  const pendingNgos = useMemo(
    () => ngos.filter((o) => o.verification_status === 'PENDING'),
    [ngos]
  );

  const navItems: NavItem[] = [
    { label: 'Overview', path: '/admin', icon: LayoutDashboard },
    { label: 'NGO Verifications', path: '/admin/ngos', icon: ShieldCheck, badge: pendingNgos.length },
    { label: 'Donors Directory', path: '/admin/donors', icon: Building2 },
    { label: 'Donations Monitor', path: '/admin/donations', icon: Package },
    { label: 'Platform Activity', path: '/admin/activity', icon: Activity },
  ];

  const stats = useMemo(() => {
    const activeDonations = donations.filter((d) =>
      ['AVAILABLE', 'REQUESTED', 'ACCEPTED', 'PICKUP_SCHEDULED', 'COLLECTED'].includes(d.status)
    ).length;
    const completedDonations = donations.filter((d) => d.status === 'COMPLETED').length;
    const mealsRedistributed = impactRecords
      .filter((r) => r.is_verified_delivery && r.unit === 'servings')
      .reduce((acc, r) => acc + Number(r.quantity_delivered), 0);
    const packagedRedistributed = impactRecords
      .filter((r) => r.is_verified_delivery && r.donation_type === 'PACKAGED')
      .reduce((acc, r) => acc + Number(r.weight_kg ?? r.quantity_delivered), 0);

    return {
      donors: donors.length,
      ngos: ngos.length,
      pendingNgos: pendingNgos.length,
      activeDonations,
      completedDonations,
      mealsRedistributed,
      packagedRedistributed,
    };
  }, [donors, ngos, pendingNgos, donations, impactRecords]);

  return (
    <DashboardShell
      title="Platform Administration"
      subtitle="Verify NGOs, monitor food safety compliance, and audit redistribution workflows"
      navItems={navItems}
    >
      <Routes>
        <Route
          index
          element={
            <div className="space-y-6">
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
                {[
                  { label: 'Registered Donors', val: stats.donors },
                  { label: 'Registered NGOs', val: stats.ngos },
                  { label: 'Pending Verifications', val: stats.pendingNgos },
                  { label: 'Active Donations', val: stats.activeDonations },
                  { label: 'Completed Donations', val: stats.completedDonations },
                  { label: 'Meals Redistributed', val: stats.mealsRedistributed },
                  { label: 'Packaged Redistributed (kg)', val: stats.packagedRedistributed },
                ].map((s) => (
                  <div
                    key={s.label}
                    className="rounded-2xl border border-emerald-100 bg-white p-4 shadow-soft"
                  >
                    <p className="text-xs font-medium text-brand-muted">{s.label}</p>
                    <p className="mt-1 font-display text-2xl font-bold text-brand-forest">
                      {s.val}
                    </p>
                  </div>
                ))}
              </div>

              <AdminNgoVerificationList
                ngos={pendingNgos}
                verifications={verifications}
                title="Pending NGO Verification Queue"
                onReview={async (id, decision, notes) => {
                  await reviewNgoVerification(id, decision, notes);
                  showToast(`NGO ${decision.toLowerCase()}`, 'success');
                }}
              />
            </div>
          }
        />

        <Route
          path="ngos"
          element={
            <AdminNgoVerificationList
              ngos={ngos}
              verifications={verifications}
              title={`All Registered NGOs (${ngos.length})`}
              onReview={async (id, decision, notes) => {
                await reviewNgoVerification(id, decision, notes);
                showToast(`NGO status updated to ${decision}`, 'success');
              }}
            />
          }
        />

        <Route
          path="donors"
          element={
            <div className="space-y-4">
              <h2 className="text-lg font-bold text-brand-ink">
                Registered Donors ({donors.length})
              </h2>
              <div className="grid md:grid-cols-2 gap-4">
                {donors.map((d) => (
                  <div
                    key={d.id}
                    className="rounded-2xl border border-emerald-100 bg-white p-5 shadow-soft space-y-1.5"
                  >
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-bold text-brand-ink">{d.name}</h3>
                      <span className="text-xs font-semibold text-brand-forest">
                        {d.org_type.replace(/_/g, ' ')}
                      </span>
                    </div>
                    <p className="text-xs text-brand-muted">
                      Contact: {d.contact_person} • {d.email} • {d.phone}
                    </p>
                    <p className="text-xs text-brand-muted">
                      {d.address}, {d.city}, {d.state} {d.pin_code}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          }
        />

        <Route
          path="donations"
          element={
            <AdminDonationsMonitor
              donations={donations}
              onFlag={async (id, flagged, reason) => {
                await flagDonation(id, flagged, reason);
                showToast(
                  flagged ? 'Donation flagged for safety' : 'Safety flag cleared',
                  flagged ? 'warning' : 'success'
                );
              }}
            />
          }
        />

        <Route
          path="activity"
          element={
            <div className="space-y-4">
              <h2 className="text-lg font-bold text-brand-ink">Platform Status Audit Trail</h2>
              <div className="rounded-2xl border border-emerald-100 bg-white divide-y divide-slate-100 shadow-soft">
                {statusHistory.length === 0 ? (
                  <p className="p-8 text-center text-xs text-brand-muted">
                    No activity events recorded yet.
                  </p>
                ) : (
                  statusHistory.map((h) => (
                    <div key={h.id} className="p-4 flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-xs font-bold text-brand-ink">
                          {h.previous_status ? `${h.previous_status} → ` : ''}
                          {h.new_status}
                        </p>
                        <p className="text-xs text-brand-muted">{h.notes || 'Status updated'}</p>
                      </div>
                      <span className="text-[11px] text-slate-400">
                        {new Date(h.created_at).toLocaleString()}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          }
        />
      </Routes>
    </DashboardShell>
  );
};

const AdminNgoVerificationList: React.FC<{
  ngos: ReturnType<typeof useAppData>['organizations'];
  verifications: ReturnType<typeof useAppData>['verifications'];
  title: string;
  onReview: (orgId: string, decision: 'VERIFIED' | 'REJECTED', notes?: string) => Promise<void>;
}> = ({ ngos, verifications, title, onReview }) => {
  const [notesMap, setNotesMap] = useState<Record<string, string>>({});

  return (
    <div className="space-y-4">
      <h2 className="text-lg font-bold text-brand-ink">{title}</h2>
      {ngos.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-xs text-brand-muted">
          No NGOs in this list.
        </div>
      ) : (
        <div className="space-y-3">
          {ngos.map((ngo) => {
            const verif = verifications.find((v) => v.organization_id === ngo.id);
            return (
              <div
                key={ngo.id}
                className="rounded-2xl border border-emerald-100 bg-white p-5 shadow-soft space-y-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm font-bold text-brand-ink">{ngo.name}</h3>
                      <StatusBadge status={ngo.verification_status} />
                    </div>
                    <p className="text-xs text-brand-muted">
                      Reg #: {ngo.registration_number || 'Not supplied'} • Contact:{' '}
                      {ngo.contact_person} ({ngo.email}, {ngo.phone})
                    </p>
                    <p className="text-xs text-brand-muted">
                      {ngo.address}, {ngo.city}, {ngo.district}, {ngo.state} {ngo.pin_code}
                    </p>
                    {verif && (
                      <p className="text-xs text-brand-forest">
                        Document: {verif.document_type} ({verif.document_name})
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      value={notesMap[ngo.id] || ''}
                      onChange={(e) =>
                        setNotesMap((prev) => ({ ...prev, [ngo.id]: e.target.value }))
                      }
                      placeholder="Reviewer notes..."
                      className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => void onReview(ngo.id, 'VERIFIED', notesMap[ngo.id])}
                      className="inline-flex items-center gap-1 rounded-xl bg-brand-forest px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-forestDark"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" /> Approve
                    </button>
                    <button
                      type="button"
                      onClick={() => void onReview(ngo.id, 'REJECTED', notesMap[ngo.id])}
                      className="inline-flex items-center gap-1 rounded-xl border border-red-200 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50"
                    >
                      <XCircle className="h-3.5 w-3.5" /> Reject
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

const AdminDonationsMonitor: React.FC<{
  donations: ReturnType<typeof useAppData>['donations'];
  onFlag: (donationId: string, flagged: boolean, reason?: string) => Promise<void>;
}> = ({ donations, onFlag }) => {
  const [reasonMap, setReasonMap] = useState<Record<string, string>>({});
  const [filter, setFilter] = useState<'ALL' | 'EXPIRED' | 'FLAGGED'>('ALL');

  const filtered = useMemo(() => {
    return donations.filter((d) => {
      const safety = assessDonationSafety(d);
      if (filter === 'EXPIRED') return safety.isExpired;
      if (filter === 'FLAGGED') return d.safety_flagged;
      return true;
    });
  }, [donations, filter]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-bold text-brand-ink">Donations &amp; Safety Monitor</h2>
        <div className="flex gap-1.5 text-xs">
          {(['ALL', 'EXPIRED', 'FLAGGED'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setFilter(tab)}
              className={`rounded-lg px-3 py-1.5 font-semibold ${
                filter === tab ? 'bg-brand-forest text-white' : 'bg-white border border-slate-200'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-3">
        {filtered.map((d) => {
          const safety = assessDonationSafety(d);
          return (
            <div
              key={d.id}
              className="rounded-2xl border border-emerald-100 bg-white p-5 shadow-soft space-y-2.5"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-bold text-brand-ink">{d.title}</h3>
                    <StatusBadge status={d.status} />
                    {d.safety_flagged && (
                      <span className="rounded-full bg-red-100 px-2.5 py-0.5 text-xs font-bold text-red-800">
                        Flagged
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-brand-muted">
                    Donor: {d.donor_org?.name} • {d.available_quantity}/{d.total_quantity} {d.unit}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <input
                    value={reasonMap[d.id] || ''}
                    onChange={(e) =>
                      setReasonMap((prev) => ({ ...prev, [d.id]: e.target.value }))
                    }
                    placeholder="Flag reason..."
                    className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      void onFlag(
                        d.id,
                        !d.safety_flagged,
                        reasonMap[d.id] || 'Flagged for safety review'
                      )
                    }
                    className={`inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-semibold ${
                      d.safety_flagged
                        ? 'border border-emerald-200 text-brand-forest hover:bg-emerald-50'
                        : 'border border-red-200 text-red-700 hover:bg-red-50'
                    }`}
                  >
                    <Flag className="h-3.5 w-3.5" />
                    {d.safety_flagged ? 'Clear Flag' : 'Flag Listing'}
                  </button>
                </div>
              </div>
              <SafetyAssessmentBadges assessment={safety} />
            </div>
          );
        })}
      </div>
    </div>
  );
};
