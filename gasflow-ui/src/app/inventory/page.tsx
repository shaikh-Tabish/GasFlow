"use client";

import React, { useMemo, useState } from "react";
import { AlertTriangle, Lock, SlidersHorizontal } from "lucide-react";
import { useGasFlow } from "@/context/GasFlowContext";
import { canAccessModule, hasPermission } from "@/lib/rbac";
import { formatDateTime } from "@/lib/format";
import { StockCondition } from "@/types/gasflow";
import { PageHeader, RestrictedView } from "@/components/ui/PageHelpers";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { Modal } from "@/components/ui/Modal";

export default function InventoryPage() {
  const {
    currentUser,
    products,
    inventory,
    transactions,
    users,
    adjustInventory,
    pushToast,
  } = useGasFlow();

  const [productFilter, setProductFilter] = useState("ALL");
  const [conditionFilter, setConditionFilter] = useState<"ALL" | StockCondition>("ALL");
  const [typeFilter, setTypeFilter] = useState("ALL");
  const [adjustOpen, setAdjustOpen] = useState(false);

  const [adjForm, setAdjForm] = useState({
    productId: products[0]?.id ?? "p-19",
    condition: "FULL" as StockCondition,
    quantityDelta: "0",
    notes: "",
  });

  const filteredTx = useMemo(() => {
    return transactions.filter((tx) => {
      if (productFilter !== "ALL" && tx.productId !== productFilter) return false;
      if (conditionFilter !== "ALL" && tx.condition !== conditionFilter) return false;
      if (typeFilter !== "ALL" && tx.transactionType !== typeFilter) return false;
      return true;
    });
  }, [transactions, productFilter, conditionFilter, typeFilter]);

  if (!currentUser) return null;
  if (!canAccessModule(currentUser.role, "inventory")) {
    return <RestrictedView moduleName="Inventory Management" />;
  }

  const canAdjust = hasPermission(currentUser.role, "adjust:inventory");

  const handleAdjust = (e: React.FormEvent) => {
    e.preventDefault();
    const res = adjustInventory({
      productId: adjForm.productId,
      condition: adjForm.condition,
      quantityDelta: Number(adjForm.quantityDelta),
      notes: adjForm.notes,
    });
    if (!res.ok) {
      pushToast({ type: "error", title: "Adjustment rejected", description: res.error });
      return;
    }
    setAdjustOpen(false);
    setAdjForm((f) => ({ ...f, quantityDelta: "0", notes: "" }));
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Dual-State Cylinder Inventory"
        description="Live balances for Full (On-Hand, Reserved, Available) and Empty cylinders with immutable audit history."
        actions={
          canAdjust ? (
            <button
              type="button"
              onClick={() => setAdjustOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-teal-800"
            >
              <SlidersHorizontal className="h-4 w-4" />
              Manual Stock Adjustment
            </button>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-500">
              <Lock className="h-3.5 w-3.5" />
              Manual adjustments restricted to Admin
            </span>
          )
        }
      />

      {/* Dual-State Stock Cards (FR-INV-01) */}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {inventory.map((inv) => {
          const prod = products.find((p) => p.id === inv.productId);
          const available = Math.max(0, inv.fullOnHand - inv.fullReserved);
          const isLow = available <= inv.lowStockThreshold;
          const totalPhysical = inv.fullOnHand + inv.emptyOnHand;
          const fullPct = totalPhysical > 0 ? Math.round((inv.fullOnHand / totalPhysical) * 100) : 0;

          return (
            <div
              key={inv.id}
              className={`rounded-2xl border bg-white p-5 shadow-xs ${
                isLow ? "border-amber-300 ring-1 ring-amber-200" : "border-slate-200"
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="font-mono-code text-xs font-semibold text-teal-700">
                    {prod?.sku}
                  </div>
                  <h3 className="mt-0.5 text-sm font-bold text-slate-900">{prod?.name}</h3>
                </div>
                {isLow && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                    <AlertTriangle className="h-3 w-3" />
                    Low
                  </span>
                )}
              </div>

              <div className="mt-4 grid grid-cols-2 gap-2.5 text-xs">
                <div className="rounded-xl bg-teal-50/70 p-2.5">
                  <div className="text-slate-500">Full Available</div>
                  <div className="mt-0.5 text-xl font-bold text-teal-800 tabular-nums">
                    {available}
                  </div>
                </div>
                <div className="rounded-xl bg-amber-50/70 p-2.5">
                  <div className="text-slate-500">Empty On-Hand</div>
                  <div className="mt-0.5 text-xl font-bold text-amber-700 tabular-nums">
                    {inv.emptyOnHand}
                  </div>
                </div>
              </div>

              <div className="mt-3 flex items-center justify-between text-xs text-slate-600 tabular-nums">
                <span>Full On-Hand: {inv.fullOnHand}</span>
                <span>Reserved: {inv.fullReserved}</span>
              </div>

              <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-amber-100">
                <div
                  className="h-full rounded-full bg-teal-600 transition-all"
                  style={{ width: `${fullPct}%` }}
                />
              </div>
              <div className="mt-1 flex justify-between text-[10px] text-slate-400">
                <span>{fullPct}% Full</span>
                <span>{100 - fullPct}% Empty</span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Immutable Audit Trail (FR-INV-03) */}
      <div className="rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="flex flex-col gap-3 border-b border-slate-200 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              InventoryTransactions Audit Trail
            </h2>
            <p className="text-xs text-slate-500">
              Append-only log of every purchase, reservation, release, dispatch, return, and
              adjustment
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <select
              value={productFilter}
              onChange={(e) => setProductFilter(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
            >
              <option value="ALL">All Cylinders</option>
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
            <select
              value={conditionFilter}
              onChange={(e) => setConditionFilter(e.target.value as "ALL" | StockCondition)}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
            >
              <option value="ALL">Full &amp; Empty</option>
              <option value="FULL">FULL only</option>
              <option value="EMPTY">EMPTY only</option>
            </select>
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
            >
              <option value="ALL">All Movements</option>
              <option value="PURCHASE_IN">PURCHASE_IN</option>
              <option value="RESERVE">RESERVE</option>
              <option value="RELEASE">RELEASE</option>
              <option value="DISPATCH_OUT">DISPATCH_OUT</option>
              <option value="RETURN_IN">RETURN_IN</option>
              <option value="ADJUSTMENT">ADJUSTMENT</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs font-semibold text-slate-500 uppercase">
              <tr>
                <th className="px-5 py-3">Timestamp</th>
                <th className="px-5 py-3">Product</th>
                <th className="px-5 py-3">Condition</th>
                <th className="px-5 py-3">Movement</th>
                <th className="px-5 py-3">Delta</th>
                <th className="px-5 py-3">Balance After</th>
                <th className="px-5 py-3">Reference &amp; Notes</th>
                <th className="px-5 py-3">Actor</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredTx.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-5 py-12 text-center text-sm text-slate-500">
                    No inventory movements recorded yet. Stock movements are logged automatically on purchases, dispatches, returns, and adjustments.
                  </td>
                </tr>
              ) : (
                filteredTx.map((tx) => {
                const prod = products.find((p) => p.id === tx.productId);
                const actor = users.find((u) => u.id === tx.performedBy);
                return (
                  <tr key={tx.id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3 text-xs text-slate-500 whitespace-nowrap">
                      {formatDateTime(tx.createdAt)}
                    </td>
                    <td className="px-5 py-3 text-xs font-semibold text-slate-900">
                      {prod?.name}
                    </td>
                    <td className="px-5 py-3">
                      <StatusBadge status={tx.condition} />
                    </td>
                    <td className="px-5 py-3">
                      <StatusBadge status={tx.transactionType} />
                    </td>
                    <td
                      className={`px-5 py-3 text-xs font-bold tabular-nums ${
                        tx.quantityDelta >= 0 ? "text-emerald-700" : "text-rose-700"
                      }`}
                    >
                      {tx.quantityDelta > 0 ? `+${tx.quantityDelta}` : tx.quantityDelta}
                    </td>
                    <td className="px-5 py-3 text-xs font-semibold text-slate-700 tabular-nums">
                      {tx.balanceAfter}
                    </td>
                    <td className="px-5 py-3 text-xs text-slate-600">
                      <span className="font-mono-code font-semibold text-slate-800">
                        {tx.referenceCode}
                      </span>{" "}
                      · {tx.notes}
                    </td>
                    <td className="px-5 py-3 text-xs text-slate-500">{actor?.name ?? "System"}</td>
                  </tr>
                );
              })
            )}
          </tbody>
          </table>
        </div>
      </div>

      {/* Admin Stock Adjustment Modal */}
      <Modal
        open={adjustOpen}
        onClose={() => setAdjustOpen(false)}
        title="Manual Stock Adjustment (Admin)"
        subtitle="Non-negative guardrails enforced. Creates an immutable audit entry."
      >
        <form onSubmit={handleAdjust} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Cylinder Type
              </label>
              <select
                value={adjForm.productId}
                onChange={(e) => setAdjForm({ ...adjForm, productId: e.target.value })}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Stock Condition
              </label>
              <select
                value={adjForm.condition}
                onChange={(e) =>
                  setAdjForm({ ...adjForm, condition: e.target.value as StockCondition })
                }
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="FULL">FULL (On-Hand)</option>
                <option value="EMPTY">EMPTY (On-Hand)</option>
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Quantity Delta (positive to add, negative to deduct) *
            </label>
            <input
              type="number"
              required
              value={adjForm.quantityDelta}
              onChange={(e) => setAdjForm({ ...adjForm, quantityDelta: e.target.value })}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Mandatory Audit Reason Note *
            </label>
            <textarea
              required
              rows={2}
              value={adjForm.notes}
              onChange={(e) => setAdjForm({ ...adjForm, notes: e.target.value })}
              placeholder="e.g., Physical cycle count reconciliation or damaged valve write-off"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setAdjustOpen(false)}
              className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-xl bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800"
            >
              Apply Adjustment
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
