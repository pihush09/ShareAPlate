import React from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  Clock,
  HeartHandshake,
  MapPin,
  ShieldCheck,
  Sparkles,
  Truck,
  Utensils,
  AlertTriangle,
} from 'lucide-react';
import { Logo } from '../components/Logo';
import { SafetyDisclaimerBanner } from '../components/SafetyBanner';
import { useAppData } from '../context/AppDataContext';

export const LandingPage: React.FC = () => {
  const { isLiveSupabase, currentUser, organizations, donations, impactRecords } = useAppData();

  const verifiedMeals = impactRecords
    .filter((r) => r.is_verified_delivery && r.unit === 'servings')
    .reduce((acc, r) => acc + Number(r.quantity_delivered), 0);

  const verifiedPackagedKg = impactRecords
    .filter((r) => r.is_verified_delivery && r.donation_type === 'PACKAGED')
    .reduce((acc, r) => acc + Number(r.weight_kg ?? r.quantity_delivered), 0);

  const completedDonationsCount = donations.filter((d) => d.status === 'COMPLETED').length;
  const partnerOrgsCount = organizations.filter((o) => o.verification_status === 'VERIFIED').length;

  const dashboardHome =
    currentUser?.role === 'ADMIN'
      ? '/admin'
      : currentUser?.role === 'NGO'
        ? '/ngo'
        : '/donor';

  return (
    <div className="min-h-screen bg-brand-bg text-brand-ink flex flex-col">
      {/* Top Navbar */}
      <header className="sticky top-0 z-40 border-b border-emerald-100/80 bg-white/90 backdrop-blur">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <Link to="/" aria-label="ShareAPlate Home">
            <Logo size="md" />
          </Link>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-brand-muted">
            <a href="#problem" className="hover:text-brand-forest transition">
              The Challenge
            </a>
            <a href="#how-it-works" className="hover:text-brand-forest transition">
              How It Works
            </a>
            <a href="#impact" className="hover:text-brand-forest transition">
              Impact
            </a>
            <a href="#safety" className="hover:text-brand-forest transition">
              Food Safety
            </a>
            <Link to="/impact" className="hover:text-brand-forest transition">
              Analytics
            </Link>
          </nav>

          <div className="flex items-center gap-2.5">
            {currentUser ? (
              <Link
                to={dashboardHome}
                className="inline-flex items-center gap-1.5 rounded-xl bg-brand-forest px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-brand-forestDark transition"
              >
                Open Dashboard
                <ArrowRight className="h-4 w-4" />
              </Link>
            ) : (
              <>
                <Link
                  to="/login"
                  className="rounded-xl px-3.5 py-2 text-sm font-semibold text-brand-forest hover:bg-emerald-50 transition"
                >
                  Sign In
                </Link>
                <Link
                  to="/register"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-brand-forest px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-brand-forestDark transition"
                >
                  Get Started
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="relative overflow-hidden border-b border-emerald-100 bg-gradient-to-b from-white via-[#F8FAF5] to-[#EFF6EE] py-16 sm:py-24">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 grid lg:grid-cols-12 gap-12 items-center">
          <div className="lg:col-span-7 space-y-6">
            <div className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-brand-forest shadow-sm">
              <Sparkles className="h-3.5 w-3.5 text-brand-orange" />
              One community. Countless shared meals.
            </div>

            <h1 className="font-display text-4xl sm:text-5xl lg:text-[3.4rem] font-bold tracking-tight text-brand-ink leading-[1.1]">
              Good food deserves a{' '}
              <span className="text-brand-forest underline decoration-brand-fresh/60 decoration-4 underline-offset-4">
                better destination.
              </span>
            </h1>

            <p className="text-base sm:text-lg text-brand-muted max-w-2xl leading-relaxed">
              ShareAPlate connects restaurants, college canteens, hotels, wedding venues, and
              supermarkets with verified NGOs and community kitchens. List surplus cooked meals or
              packaged groceries in minutes and match them with nearby organizations ready to
              collect safely.
            </p>

            <div className="flex flex-wrap items-center gap-3.5 pt-1">
              <Link
                to="/register?role=DONOR"
                className="inline-flex items-center gap-2 rounded-xl bg-brand-forest px-6 py-3.5 text-sm sm:text-base font-semibold text-white shadow-soft hover:bg-brand-forestDark transition"
              >
                <Utensils className="h-4 w-4" />
                Donate Surplus Food
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                to="/register?role=NGO"
                className="inline-flex items-center gap-2 rounded-xl border-2 border-brand-forest bg-white px-6 py-3.5 text-sm sm:text-base font-semibold text-brand-forest hover:bg-emerald-50 transition"
              >
                <HeartHandshake className="h-4 w-4 text-brand-orange" />
                Join as NGO
              </Link>
            </div>

            <div className="pt-2 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-brand-muted">
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-brand-fresh" />
                Cooked &amp; Packaged Food Workflows
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-brand-fresh" />
                Deterministic 100-Point Matching
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-brand-fresh" />
                Verified NGO Recipients Only
              </span>
            </div>
          </div>

          {/* Right Preview Card */}
          <div className="lg:col-span-5">
            <div className="rounded-2xl border border-emerald-100 bg-white p-6 shadow-card space-y-5">
              <div className="flex items-center justify-between border-b border-slate-100 pb-4">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-brand-muted">
                    Smart Matching Engine
                  </p>
                  <h2 className="text-lg font-bold text-brand-ink">Transparent Match Scoring</h2>
                </div>
                <span className="rounded-full bg-emerald-50 border border-emerald-200 px-3 py-1 text-xs font-bold text-brand-forest">
                  100% Deterministic
                </span>
              </div>

              <div className="space-y-3">
                {[
                  { label: 'NGO Requirement Compatibility', pct: 40, color: 'bg-brand-forest' },
                  { label: 'Food Quantity Compatibility', pct: 35, color: 'bg-brand-fresh' },
                  { label: 'Geographic Proximity (Haversine)', pct: 25, color: 'bg-brand-orange' },
                ].map((item) => (
                  <div key={item.label} className="space-y-1">
                    <div className="flex justify-between text-xs font-medium">
                      <span className="text-brand-ink">{item.label}</span>
                      <span className="font-bold text-brand-forest">{item.pct}% weight</span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className={`h-full rounded-full ${item.color}`}
                        style={{ width: `${item.pct * 2.2}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>

              <div className="rounded-xl bg-brand-bg p-3.5 border border-emerald-100 text-xs text-brand-muted space-y-1">
                <p className="font-semibold text-brand-ink">Partial Split Allocation</p>
                <p>
                  Have 100 surplus meals? Allocate 60 meals to NGO A and 40 meals to NGO B
                  simultaneously without oversubscription.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Problem Section */}
      <section id="problem" className="py-16 sm:py-20 bg-white border-b border-emerald-100">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-10">
          <div className="max-w-2xl space-y-2">
            <p className="text-xs font-bold uppercase tracking-wider text-brand-orangeDark">
              Why ShareAPlate Exists
            </p>
            <h2 className="font-display text-3xl font-bold text-brand-ink">
              Bridging the last-mile coordination gap
            </h2>
            <p className="text-brand-muted">
              Edible surplus is lost every day not from a lack of generosity, but from the lack of
              real-time discovery, safety structure, and pickup coordination.
            </p>
          </div>

          <div className="grid md:grid-cols-3 gap-6">
            {[
              {
                icon: Utensils,
                title: 'Daily Food Surplus',
                desc: 'Restaurants, hostels, events, and retailers regularly end service with wholesome unserved meals and near-rotation packaged groceries.',
              },
              {
                icon: AlertTriangle,
                title: 'Unequal Food Access',
                desc: 'Community kitchens and charitable shelters actively seek consistent, safe food supplies to meet daily meal demand.',
              },
              {
                icon: Clock,
                title: 'Fragmented Coordination',
                desc: 'Phone calls and ad-hoc messages waste critical hours when cooked food has short safe-consumption windows.',
              },
            ].map((card) => {
              const Icon = card.icon;
              return (
                <div
                  key={card.title}
                  className="rounded-2xl border border-slate-200/80 bg-brand-bg/60 p-6 space-y-3"
                >
                  <div className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-100 text-brand-forest">
                    <Icon className="h-5 w-5" />
                  </div>
                  <h3 className="text-lg font-bold text-brand-ink">{card.title}</h3>
                  <p className="text-sm text-brand-muted leading-relaxed">{card.desc}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section id="how-it-works" className="py-16 sm:py-20 bg-brand-bg border-b border-emerald-100">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-10">
          <div className="text-center max-w-2xl mx-auto space-y-2">
            <p className="text-xs font-bold uppercase tracking-wider text-brand-forest">
              How It Works
            </p>
            <h2 className="font-display text-3xl font-bold text-brand-ink">
              Four accountable steps from kitchen to community
            </h2>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {[
              {
                step: '01',
                title: 'Donors List Surplus',
                desc: 'Enter cooked meal or packaged food details, storage conditions, safety deadline, and pickup window.',
                icon: Utensils,
              },
              {
                step: '02',
                title: 'Smart Matching',
                desc: 'Our deterministic engine ranks verified NGOs by distance, quantity fit, urgency, and category.',
                icon: Sparkles,
              },
              {
                step: '03',
                title: 'Accept & Schedule',
                desc: 'Donors allocate full or partial quantities and confirm pickup contact and collection time.',
                icon: Truck,
              },
              {
                step: '04',
                title: 'Collect & Confirm',
                desc: 'Donor confirms handover, NGO confirms receipt after inspection, and verified impact updates.',
                icon: CheckCircle2,
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.step}
                  className="rounded-2xl border border-emerald-100 bg-white p-6 shadow-soft space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-display text-2xl font-bold text-brand-orange">
                      {item.step}
                    </span>
                    <Icon className="h-5 w-5 text-brand-forest" />
                  </div>
                  <h3 className="text-base font-bold text-brand-ink">{item.title}</h3>
                  <p className="text-sm text-brand-muted leading-relaxed">{item.desc}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Impact Section */}
      <section id="impact" className="py-16 sm:py-20 bg-white border-b border-emerald-100">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="space-y-2">
              <p className="text-xs font-bold uppercase tracking-wider text-brand-forest">
                Platform Impact
              </p>
              <h2 className="font-display text-3xl font-bold text-brand-ink">
                {isLiveSupabase ? 'Live Verified Redistribution Metrics' : 'Sample Demonstration Metrics'}
              </h2>
              <p className="text-sm text-brand-muted">
                {isLiveSupabase
                  ? 'Only deliveries confirmed as received by recipient NGOs are counted below.'
                  : 'Clearly labelled fictional sample metrics from demonstration records (connect Supabase for live platform totals).'}
              </p>
            </div>
            <Link
              to="/impact"
              className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2 text-sm font-semibold text-brand-forest hover:bg-emerald-100 transition"
            >
              Open Full Analytics <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
            {[
              {
                label: isLiveSupabase ? 'Meals Redistributed' : 'Meals Redistributed (Sample)',
                value: verifiedMeals.toLocaleString(),
                unit: 'servings delivered',
              },
              {
                label: isLiveSupabase ? 'Completed Donations' : 'Completed Donations (Sample)',
                value: completedDonationsCount.toLocaleString(),
                unit: 'verified handoffs',
              },
              {
                label: isLiveSupabase ? 'Partner Organizations' : 'Partner Organizations (Sample)',
                value: partnerOrgsCount.toLocaleString(),
                unit: 'verified donors & NGOs',
              },
              {
                label: isLiveSupabase ? 'Packaged Food Shared' : 'Packaged Food Shared (Sample)',
                value: `${verifiedPackagedKg.toLocaleString()} kg`,
                unit: 'confirmed groceries',
              },
            ].map((stat) => (
              <div
                key={stat.label}
                className="rounded-2xl border border-emerald-100 bg-brand-bg p-6 space-y-1.5"
              >
                <p className="text-xs font-semibold text-brand-muted">{stat.label}</p>
                <p className="font-display text-3xl sm:text-4xl font-bold text-brand-forest">
                  {stat.value}
                </p>
                <p className="text-xs text-brand-muted">{stat.unit}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Benefits & Safety */}
      <section id="safety" className="py-16 sm:py-20 bg-brand-bg">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-10">
          <div className="grid md:grid-cols-2 gap-6">
            <div className="rounded-2xl border border-emerald-100 bg-white p-7 shadow-soft space-y-4">
              <div className="inline-flex items-center gap-2 text-brand-forest font-bold text-sm">
                <Building2 className="h-5 w-5" />
                For Food Donors
              </div>
              <h3 className="text-xl font-bold text-brand-ink">
                Responsible redistribution with full audit trail
              </h3>
              <ul className="space-y-2.5 text-sm text-brand-muted">
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="h-4 w-4 text-brand-fresh shrink-0 mt-0.5" />
                  Dedicated workflows for both cooked surplus meals and packaged groceries.
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="h-4 w-4 text-brand-fresh shrink-0 mt-0.5" />
                  Receive requests exclusively from admin-verified NGOs and split batches cleanly.
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="h-4 w-4 text-brand-fresh shrink-0 mt-0.5" />
                  Track every handover, scheduled pickup, and confirmed delivery record.
                </li>
              </ul>
            </div>

            <div className="rounded-2xl border border-emerald-100 bg-white p-7 shadow-soft space-y-4">
              <div className="inline-flex items-center gap-2 text-brand-orangeDark font-bold text-sm">
                <MapPin className="h-5 w-5" />
                For NGOs &amp; Community Kitchens
              </div>
              <h3 className="text-xl font-bold text-brand-ink">
                Discover safe, nearby food matched to your capacity
              </h3>
              <ul className="space-y-2.5 text-sm text-brand-muted">
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="h-4 w-4 text-brand-fresh shrink-0 mt-0.5" />
                  Set category, quantity, dietary, and pickup radius preferences.
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="h-4 w-4 text-brand-fresh shrink-0 mt-0.5" />
                  Inspect preparation timestamps, storage notes, allergens, and countdowns upfront.
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="h-4 w-4 text-brand-fresh shrink-0 mt-0.5" />
                  Interactive OpenStreetMap radius filters (2 km to 50 km) with manual or GPS pins.
                </li>
              </ul>
            </div>
          </div>

          <div className="rounded-2xl border border-emerald-200 bg-white p-6 space-y-4">
            <div className="flex items-center gap-2 text-brand-forest font-bold">
              <ShieldCheck className="h-5 w-5" />
              Our Food Safety Commitment
            </div>
            <p className="text-sm text-brand-muted leading-relaxed">
              ShareAPlate enforces mandatory preparation timestamps, safe consumption deadlines,
              storage condition disclosures, packaging integrity checks, and donor declarations
              before a listing becomes discoverable. Expired or damaged items are automatically
              excluded from matching.
            </p>
            <SafetyDisclaimerBanner />
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="mt-auto bg-emerald-950 text-emerald-100 py-12">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 grid sm:grid-cols-2 lg:grid-cols-4 gap-8">
          <div className="space-y-3">
            <Logo size="md" showTagline dark />
            <p className="text-xs text-emerald-200/80 leading-relaxed">
              Making surplus food discoverable, accountable, and accessible to verified community
              organizations.
            </p>
          </div>
          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-white mb-3">Platform</h4>
            <ul className="space-y-2 text-sm text-emerald-200/80">
              <li><Link to="/register?role=DONOR" className="hover:text-white">Donate Surplus Food</Link></li>
              <li><Link to="/register?role=NGO" className="hover:text-white">Join as NGO</Link></li>
              <li><Link to="/impact" className="hover:text-white">Impact Analytics</Link></li>
              <li><Link to="/login" className="hover:text-white">Sign In</Link></li>
            </ul>
          </div>
          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-white mb-3">Safety &amp; Policy</h4>
            <ul className="space-y-2 text-sm text-emerald-200/80">
              <li><a href="#safety" className="hover:text-white">Food Safety Rules</a></li>
              <li><a href="#how-it-works" className="hover:text-white">Verification Process</a></li>
            </ul>
          </div>
          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-white mb-3">Contact</h4>
            <p className="text-sm text-emerald-200/80">support@shareaplate.example</p>
            <p className="text-xs text-emerald-200/60 mt-2">
              Built for community surplus food coordination.
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
};
