import React from 'react';
import { ShieldAlert, AlertTriangle, Clock } from 'lucide-react';
import { FOOD_SAFETY_DISCLAIMER, type SafetyAssessment } from '../lib/foodSafety';

export const SafetyDisclaimerBanner: React.FC<{ compact?: boolean }> = ({ compact = false }) => (
  <div
    role="note"
    className={`rounded-xl border border-amber-200 bg-amber-50/90 text-amber-950 ${
      compact ? 'px-3.5 py-2.5 text-xs' : 'p-4 text-sm'
    } flex items-start gap-2.5`}
  >
    <ShieldAlert className="h-4 w-4 text-brand-orangeDark shrink-0 mt-0.5" />
    <p className="leading-relaxed">
      <span className="font-semibold">Food Safety Notice: </span>
      {FOOD_SAFETY_DISCLAIMER}
    </p>
  </div>
);

export const SafetyAssessmentBadges: React.FC<{ assessment: SafetyAssessment }> = ({ assessment }) => {
  const urgencyColors: Record<SafetyAssessment['urgencyLevel'], string> = {
    CRITICAL: 'bg-red-50 text-red-700 border-red-200',
    HIGH: 'bg-amber-50 text-amber-800 border-amber-200',
    MODERATE: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    LOW: 'bg-slate-50 text-slate-700 border-slate-200',
    EXPIRED: 'bg-red-100 text-red-800 border-red-300',
  };

  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center gap-1.5">
        <span
          className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium ${urgencyColors[assessment.urgencyLevel]}`}
        >
          <Clock className="h-3 w-3" />
          {assessment.remainingLabel}
        </span>
        {!assessment.hasAdequateStorage && (
          <span className="inline-flex items-center gap-1 rounded-full border border-red-200 bg-red-50 px-2.5 py-0.5 text-xs font-medium text-red-700">
            <AlertTriangle className="h-3 w-3" />
            Inadequate storage
          </span>
        )}
        {!assessment.hasIntactPackaging && (
          <span className="inline-flex items-center gap-1 rounded-full border border-red-200 bg-red-50 px-2.5 py-0.5 text-xs font-medium text-red-700">
            <AlertTriangle className="h-3 w-3" />
            Packaging issue
          </span>
        )}
      </div>
      {assessment.warnings.map((w, i) => (
        <p key={i} className="text-xs text-amber-800 flex items-start gap-1">
          <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5 text-brand-orange" />
          <span>{w}</span>
        </p>
      ))}
    </div>
  );
};
