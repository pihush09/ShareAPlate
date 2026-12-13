import React from 'react';
import { Sparkles, MapPin, Scale, ClipboardCheck } from 'lucide-react';
import type { MatchBreakdown } from '../types/database';

interface MatchScoreCardProps {
  breakdown: MatchBreakdown;
  unit?: string;
  compact?: boolean;
}

export const MatchScoreCard: React.FC<MatchScoreCardProps> = ({
  breakdown,
  unit = 'units',
  compact = false,
}) => {
  const factors = [
    {
      label: 'Requirement (40%)',
      score: breakdown.requirementScore,
      max: 40,
      icon: ClipboardCheck,
      color: 'bg-brand-forest',
    },
    {
      label: 'Quantity (35%)',
      score: breakdown.quantityScore,
      max: 35,
      icon: Scale,
      color: 'bg-brand-fresh',
    },
    {
      label: 'Proximity (25%)',
      score: breakdown.proximityScore,
      max: 25,
      icon: MapPin,
      color: 'bg-brand-orange',
    },
  ];

  return (
    <div className="rounded-xl border border-emerald-100 bg-emerald-50/40 p-3.5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-brand-forest">
          <Sparkles className="h-4 w-4 text-brand-orange" />
          <span>Smart Match Compatibility</span>
        </div>
        <span className="rounded-full bg-brand-forest px-2.5 py-0.5 text-xs font-bold text-white">
          {breakdown.totalScore.toFixed(0)}% Match
        </span>
      </div>

      {/* Key Recommendation Figures */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
        <div className="rounded-lg bg-white px-2.5 py-1.5 border border-emerald-100/80">
          <p className="text-brand-muted">NGO Required</p>
          <p className="font-bold text-brand-ink">
            {breakdown.ngoRequiredQuantity != null
              ? `${breakdown.ngoRemainingQuantity ?? breakdown.ngoRequiredQuantity} ${unit}`
              : 'Not specified'}
          </p>
        </div>
        <div className="rounded-lg bg-white px-2.5 py-1.5 border border-emerald-100/80">
          <p className="text-brand-muted">Donor Available</p>
          <p className="font-bold text-brand-ink">
            {breakdown.donorAvailableQuantity} {unit}
          </p>
        </div>
        <div className="rounded-lg bg-white px-2.5 py-1.5 border border-emerald-100/80">
          <p className="text-brand-muted">Distance</p>
          <p className="font-bold text-brand-ink">
            {breakdown.distanceKm != null ? `${breakdown.distanceKm.toFixed(1)} km` : 'No GPS pin'}
          </p>
        </div>
        <div className="rounded-lg bg-emerald-50 px-2.5 py-1.5 border border-emerald-200">
          <p className="text-brand-forest font-medium">Recommended Alloc.</p>
          <p className="font-bold text-brand-forest">
            {breakdown.recommendedAllocationQuantity} {unit}
          </p>
        </div>
      </div>

      {/* 3 Factor Bars (40 / 35 / 25) */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        {factors.map((f) => {
          const pct = Math.round((f.score / f.max) * 100);
          const Icon = f.icon;
          return (
            <div key={f.label} className="rounded-lg bg-white p-2 border border-emerald-100/80">
              <div className="flex items-center justify-between text-[11px] text-brand-muted mb-1">
                <span className="inline-flex items-center gap-1 font-medium">
                  <Icon className="h-3 w-3" />
                  {f.label}
                </span>
                <span className="font-semibold text-brand-ink">
                  {f.score}/{f.max}
                </span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                <div className={`h-full rounded-full ${f.color}`} style={{ width: `${pct}%` }} />
              </div>
            </div>
          );
        })}
      </div>

      {!compact && (
        <ul className="space-y-1 text-xs text-brand-muted">
          {breakdown.reasons.map((reason, idx) => (
            <li key={idx} className="flex items-start gap-1.5">
              <span className="text-brand-fresh font-bold">•</span>
              <span>{reason}</span>
            </li>
          ))}
        </ul>
      )}

      <p className="text-[11px] text-brand-muted/90 border-t border-emerald-100 pt-2">
        {breakdown.disclaimer}
      </p>
    </div>
  );
};
