import React from 'react';

const STATUS_MAP: Record<string, { label: string; classes: string }> = {
  AVAILABLE: { label: 'Available', classes: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
  REQUESTED: { label: 'Requested', classes: 'bg-amber-50 text-amber-800 border-amber-200' },
  ACCEPTED: { label: 'Accepted', classes: 'bg-blue-50 text-blue-800 border-blue-200' },
  PARTIALLY_ALLOCATED: { label: 'Partially Allocated', classes: 'bg-indigo-50 text-indigo-800 border-indigo-200' },
  PICKUP_SCHEDULED: { label: 'Pickup Scheduled', classes: 'bg-purple-50 text-purple-800 border-purple-200' },
  COLLECTED: { label: 'Collected', classes: 'bg-teal-50 text-teal-800 border-teal-200' },
  DELIVERED: { label: 'Delivered', classes: 'bg-green-50 text-green-800 border-green-200' },
  COMPLETED: { label: 'Completed', classes: 'bg-emerald-100 text-brand-forest border-emerald-300' },
  PENDING: { label: 'Pending', classes: 'bg-amber-50 text-amber-800 border-amber-200' },
  VERIFIED: { label: 'Verified', classes: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
  REJECTED: { label: 'Rejected', classes: 'bg-red-50 text-red-800 border-red-200' },
  CANCELLED: { label: 'Cancelled', classes: 'bg-slate-100 text-slate-600 border-slate-200' },
  EXPIRED: { label: 'Expired', classes: 'bg-red-50 text-red-700 border-red-200' },
};

export const StatusBadge: React.FC<{ status: string; className?: string }> = ({
  status,
  className = '',
}) => {
  const cfg = STATUS_MAP[status] || {
    label: status.replace(/_/g, ' '),
    classes: 'bg-slate-100 text-slate-700 border-slate-200',
  };
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold tracking-tight ${cfg.classes} ${className}`}
    >
      {cfg.label}
    </span>
  );
};
