"use client";

import React from "react";

type Variant =
  | "slate"
  | "teal"
  | "emerald"
  | "amber"
  | "rose"
  | "sky"
  | "indigo"
  | "orange";

const VARIANT_CLASSES: Record<Variant, string> = {
  slate: "bg-slate-100 text-slate-700 border-slate-200",
  teal: "bg-teal-50 text-teal-800 border-teal-200",
  emerald: "bg-emerald-50 text-emerald-800 border-emerald-200",
  amber: "bg-amber-50 text-amber-800 border-amber-200",
  rose: "bg-rose-50 text-rose-800 border-rose-200",
  sky: "bg-sky-50 text-sky-800 border-sky-200",
  indigo: "bg-indigo-50 text-indigo-800 border-indigo-200",
  orange: "bg-orange-50 text-orange-800 border-orange-200",
};

const STATUS_MAP: Record<string, { label: string; variant: Variant }> = {
  // Orders
  PENDING: { label: "Pending", variant: "slate" },
  CONFIRMED: { label: "Confirmed", variant: "sky" },
  ASSIGNED: { label: "Assigned", variant: "indigo" },
  DISPATCHED: { label: "Dispatched", variant: "amber" },
  DELIVERED: { label: "Delivered", variant: "emerald" },
  PARTIALLY_DELIVERED: { label: "Partial Delivery", variant: "orange" },
  PARTIAL: { label: "Partial", variant: "orange" },
  FAILED: { label: "Failed", variant: "rose" },
  CANCELLED: { label: "Cancelled", variant: "slate" },

  // Purchases
  DRAFT: { label: "Draft", variant: "amber" },

  // Invoices
  UNPAID: { label: "Unpaid", variant: "rose" },
  PARTIALLY_PAID: { label: "Partial Paid", variant: "amber" },
  PAID: { label: "Paid", variant: "emerald" },
  VOID: { label: "Void", variant: "slate" },

  // Payments
  VALID: { label: "Valid", variant: "emerald" },
  VOIDED: { label: "Voided", variant: "rose" },

  // Inventory Transactions
  PURCHASE_IN: { label: "Purchase In", variant: "emerald" },
  RESERVE: { label: "Reserve", variant: "sky" },
  RELEASE: { label: "Release", variant: "indigo" },
  DISPATCH_OUT: { label: "Dispatch Out", variant: "amber" },
  RETURN_IN: { label: "Return In", variant: "teal" },
  ADJUSTMENT: { label: "Adjustment", variant: "orange" },

  // Generic
  ACTIVE: { label: "Active", variant: "emerald" },
  INACTIVE: { label: "Inactive", variant: "slate" },
  FULL: { label: "Full", variant: "teal" },
  EMPTY: { label: "Empty", variant: "amber" },
};

export function StatusBadge({
  status,
  labelOverride,
}: {
  status: string;
  labelOverride?: string;
}) {
  const mapped = STATUS_MAP[status] ?? { label: status, variant: "slate" as Variant };
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap ${VARIANT_CLASSES[mapped.variant]}`}
    >
      {labelOverride ?? mapped.label}
    </span>
  );
}
