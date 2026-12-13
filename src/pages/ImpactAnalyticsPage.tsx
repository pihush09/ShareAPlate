import React, { useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  PieChart,
  Pie,
  Cell,
  Legend,
} from 'recharts';
import { ArrowLeft, CheckCircle2, Info, Package, Utensils, Users } from 'lucide-react';
import { Logo } from '../components/Logo';
import { useAppData } from '../context/AppDataContext';

const CHART_COLORS = ['#166534', '#22C55E', '#F59E0B', '#0EA5E9', '#8B5CF6', '#64748B'];

export const ImpactAnalyticsPage: React.FC = () => {
  const { isLiveSupabase, organizations, donations, allocations, impactRecords } = useAppData();

  const metrics = useMemo(() => {
    const verifiedDeliveries = impactRecords.filter((r) => r.is_verified_delivery);

    const mealsDelivered = verifiedDeliveries
      .filter((r) => r.unit === 'servings')
      .reduce((sum, r) => sum + Number(r.quantity_delivered), 0);

    const mealsDonatedTotal = donations
      .filter((d) => d.unit === 'servings' && d.status !== 'CANCELLED' && d.status !== 'REJECTED')
      .reduce((sum, d) => sum + Number(d.total_quantity), 0);

    const estimatedPendingMeals = allocations
      .filter((a) => ['ACCEPTED', 'PICKUP_SCHEDULED', 'COLLECTED'].includes(a.status))
      .reduce((sum, a) => {
        if (a.donation?.unit === 'servings') return sum + Number(a.allocated_quantity);
        return sum;
      }, 0);

    const packagedRedistributedKg = verifiedDeliveries
      .filter((r) => r.donation_type === 'PACKAGED')
      .reduce((sum, r) => sum + Number(r.weight_kg ?? r.quantity_delivered), 0);

    const completedDonations = donations.filter((d) => d.status === 'COMPLETED').length;
    const activeDonors = organizations.filter((o) => o.role === 'DONOR' && o.is_active).length;
    const activeNgos = organizations.filter(
      (o) => o.role === 'NGO' && o.verification_status === 'VERIFIED' && o.is_active
    ).length;

    return {
      mealsDelivered,
      mealsDonatedTotal,
      estimatedPendingMeals,
      packagedRedistributedKg,
      completedDonations,
      activeDonors,
      activeNgos,
    };
  }, [impactRecords, donations, allocations, organizations]);

  const monthlyTrends = useMemo(() => {
    const bucket = new Map<string, { month: string; cookedMeals: number; packagedKg: number }>();
    for (const r of impactRecords) {
      if (!r.is_verified_delivery) continue;
      const d = new Date(r.confirmed_at);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const label = d.toLocaleDateString(undefined, { month: 'short', year: '2-digit' });
      const cur = bucket.get(key) || { month: label, cookedMeals: 0, packagedKg: 0 };
      if (r.donation_type === 'COOKED') {
        cur.cookedMeals += Number(r.quantity_delivered);
      } else {
        cur.packagedKg += Number(r.weight_kg ?? r.quantity_delivered);
      }
      bucket.set(key, cur);
    }
    return Array.from(bucket.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([, v]) => v);
  }, [impactRecords]);

  const categoryBreakdown = useMemo(() => {
    const counts = new Map<string, number>();
    for (const d of donations) {
      counts.set(d.food_category, (counts.get(d.food_category) || 0) + 1);
    }
    return Array.from(counts.entries()).map(([name, value]) => ({ name, value }));
  }, [donations]);

  const outcomeComparison = useMemo(() => {
    const completed = donations.filter((d) => d.status === 'COMPLETED').length;
    const active = donations.filter((d) =>
      ['AVAILABLE', 'REQUESTED', 'ACCEPTED', 'PICKUP_SCHEDULED', 'COLLECTED'].includes(d.status)
    ).length;
    const cancelledOrExpired = donations.filter((d) =>
      ['CANCELLED', 'EXPIRED', 'REJECTED'].includes(d.status)
    ).length;
    return [
      { status: 'Completed', count: completed },
      { status: 'In Progress / Open', count: active },
      { status: 'Cancelled / Expired', count: cancelledOrExpired },
    ];
  }, [donations]);

  return (
    <div className="min-h-screen bg-brand-bg text-brand-ink">
      <header className="border-b border-emerald-100 bg-white">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <Link to="/" className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-forest hover:underline">
              <ArrowLeft className="h-4 w-4" /> Home
            </Link>
            <Logo size="sm" />
          </div>
          <Link
            to="/dashboard"
            className="rounded-xl bg-brand-forest px-4 py-2 text-xs font-semibold text-white hover:bg-brand-forestDark transition"
          >
            Open Workspace
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 sm:px-6 py-8 space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-brand-ink">
              Impact &amp; Redistribution Analytics
            </h1>
            <p className="text-sm text-brand-muted mt-1">
              Verified delivery records are separated strictly from open or in-transit pledges.
            </p>
          </div>
          <div className="rounded-xl border border-emerald-200 bg-white px-4 py-2.5 text-xs text-brand-muted flex items-center gap-2">
            <Info className="h-4 w-4 text-brand-forest shrink-0" />
            <span>
              {isLiveSupabase
                ? 'Live Supabase verified impact records'
                : 'Sample demonstration dataset (connect Supabase for live records)'}
            </span>
          </div>
        </div>

        {/* Verified vs Estimated Banner */}
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <div className="rounded-2xl border border-emerald-200 bg-white p-5 shadow-soft">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-brand-muted">
                Verified Meals Delivered
              </span>
              <CheckCircle2 className="h-4 w-4 text-brand-fresh" />
            </div>
            <p className="mt-2 font-display text-3xl font-bold text-brand-forest">
              {metrics.mealsDelivered.toLocaleString()}
            </p>
            <p className="mt-1 text-xs text-brand-muted">
              Confirmed received by NGOs (vs {metrics.mealsDonatedTotal.toLocaleString()} total listed)
            </p>
          </div>

          <div className="rounded-2xl border border-amber-200 bg-white p-5 shadow-soft">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-brand-muted">
                In-Progress Pledged Meals (Estimated)
              </span>
              <Utensils className="h-4 w-4 text-brand-orange" />
            </div>
            <p className="mt-2 font-display text-3xl font-bold text-brand-orangeDark">
              {metrics.estimatedPendingMeals.toLocaleString()}
            </p>
            <p className="mt-1 text-xs text-brand-muted">
              Allocated/in-transit — not counted as redistributed until NGO confirms receipt
            </p>
          </div>

          <div className="rounded-2xl border border-emerald-100 bg-white p-5 shadow-soft">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-brand-muted">
                Verified Packaged Food Redistributed
              </span>
              <Package className="h-4 w-4 text-brand-forest" />
            </div>
            <p className="mt-2 font-display text-3xl font-bold text-brand-ink">
              {metrics.packagedRedistributedKg.toLocaleString()} kg
            </p>
            <p className="mt-1 text-xs text-brand-muted">
              {metrics.completedDonations} completed donations • {metrics.activeDonors} donors •{' '}
              {metrics.activeNgos} verified NGOs
            </p>
          </div>
        </div>

        {/* Charts Grid */}
        <div className="grid lg:grid-cols-2 gap-6">
          <div className="rounded-2xl border border-emerald-100 bg-white p-5 shadow-soft space-y-3">
            <h2 className="text-sm font-bold text-brand-ink">
              Monthly Verified Redistribution Trends
            </h2>
            {monthlyTrends.length === 0 ? (
              <p className="py-12 text-center text-xs text-brand-muted">
                No confirmed deliveries recorded yet.
              </p>
            ) : (
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={monthlyTrends}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="month" tick={{ fontSize: 12 }} />
                    <YAxis tick={{ fontSize: 12 }} />
                    <Tooltip />
                    <Legend />
                    <Bar dataKey="cookedMeals" name="Cooked Meals (servings)" fill="#166534" radius={[6, 6, 0, 0]} />
                    <Bar dataKey="packagedKg" name="Packaged Food (kg)" fill="#F59E0B" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-emerald-100 bg-white p-5 shadow-soft space-y-3">
            <h2 className="text-sm font-bold text-brand-ink">Donation Category Breakdown</h2>
            {categoryBreakdown.length === 0 ? (
              <p className="py-12 text-center text-xs text-brand-muted">
                No donations listed yet.
              </p>
            ) : (
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={categoryBreakdown}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      outerRadius={80}
                      label
                    >
                      {categoryBreakdown.map((entry, idx) => (
                        <Cell key={entry.name} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip />
                    <Legend />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>
        </div>

        <div className="rounded-2xl border border-emerald-100 bg-white p-5 shadow-soft space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-brand-ink">
              Successful vs In-Progress vs Cancelled Donations
            </h2>
            <span className="inline-flex items-center gap-1 text-xs text-brand-muted">
              <Users className="h-3.5 w-3.5" /> {organizations.length} total organizations
            </span>
          </div>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={outcomeComparison} layout="vertical">
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis type="number" allowDecimals={false} tick={{ fontSize: 12 }} />
                <YAxis type="category" dataKey="status" width={140} tick={{ fontSize: 12 }} />
                <Tooltip />
                <Bar dataKey="count" name="Donations" fill="#22C55E" radius={[0, 6, 6, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </main>
    </div>
  );
};
