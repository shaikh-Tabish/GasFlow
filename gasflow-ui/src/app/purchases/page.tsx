"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Building2, CheckCircle2, Plus, Trash2 } from "lucide-react";
import { useGasFlow } from "@/context/GasFlowContext";
import { canAccessModule, hasPermission } from "@/lib/rbac";
import { formatCurrency, formatDate, todayIsoDate } from "@/lib/format";
import { Purchase } from "@/types/gasflow";
import { PageHeader, RestrictedView } from "@/components/ui/PageHelpers";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { Modal } from "@/components/ui/Modal";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";

export default function PurchasesPage() {
  const {
    currentUser,
    suppliers,
    purchases,
    products,
    createSupplier,
    createPurchase,
    confirmPurchase,
    pushToast,
  } = useGasFlow();

  const [tab, setTab] = useState<"PURCHASES" | "SUPPLIERS">("PURCHASES");
  const [supplierFilter, setSupplierFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState<"ALL" | "DRAFT" | "CONFIRMED">("ALL");

  const [purchaseModalOpen, setPurchaseModalOpen] = useState(false);
  const [supplierModalOpen, setSupplierModalOpen] = useState(false);
  const [confirmTarget, setConfirmTarget] = useState<Purchase | null>(null);

  const [purchaseForm, setPurchaseForm] = useState({
    supplierId: suppliers[0]?.id ?? "s-gogas",
    purchaseDate: todayIsoDate(),
    notes: "",
    items: [{ productId: products[0]?.id ?? "p-19", quantity: 20, unitCost: 1580 }],
  });

  const [supForm, setSupForm] = useState({
    name: "",
    contactPerson: "",
    phone: "",
    address: "",
  });

  useEffect(() => {
    if (typeof window !== "undefined" && window.location.search.includes("new=1")) {
      setPurchaseModalOpen(true);
    }
  }, []);

  const filteredPurchases = useMemo(() => {
    return purchases.filter((p) => {
      if (supplierFilter !== "ALL" && p.supplierId !== supplierFilter) return false;
      if (statusFilter !== "ALL" && p.status !== statusFilter) return false;
      return true;
    });
  }, [purchases, supplierFilter, statusFilter]);

  if (!currentUser) return null;
  if (!canAccessModule(currentUser.role, "purchases")) {
    return <RestrictedView moduleName="Purchases & Suppliers" />;
  }

  const canCreate = hasPermission(currentUser.role, "create:purchases");
  const canConfirm = hasPermission(currentUser.role, "confirm:purchases");

  const purchaseTotal = purchaseForm.items.reduce(
    (s, it) => s + Number(it.quantity || 0) * Number(it.unitCost || 0),
    0
  );

  const handleCreatePurchase = (confirmImmediately: boolean) => {
    const res = createPurchase({
      supplierId: purchaseForm.supplierId,
      purchaseDate: purchaseForm.purchaseDate,
      items: purchaseForm.items,
      notes: purchaseForm.notes,
      confirmImmediately,
    });
    if (!res.ok) {
      pushToast({ type: "error", title: "Could not save purchase", description: res.error });
      return;
    }
    setPurchaseModalOpen(false);
  };

  const handleConfirmPurchase = () => {
    if (!confirmTarget) return;
    const res = confirmPurchase(confirmTarget.id);
    if (!res.ok) {
      pushToast({ type: "error", title: "Confirmation failed", description: res.error });
    }
    setConfirmTarget(null);
  };

  const handleAddSupplier = (e: React.FormEvent) => {
    e.preventDefault();
    const res = createSupplier(supForm);
    if (!res.ok) {
      pushToast({ type: "error", title: "Could not add supplier", description: res.error });
      return;
    }
    setSupplierModalOpen(false);
    setSupForm({ name: "", contactPerson: "", phone: "", address: "" });
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Purchases & Suppliers"
        description="Record cylinder replenishments from Go Gas and additional suppliers with idempotent stock ingestion."
        actions={
          canCreate && (
            <>
              <button
                type="button"
                onClick={() => setSupplierModalOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Building2 className="h-4 w-4" />
                Add Supplier
              </button>
              <button
                type="button"
                onClick={() => setPurchaseModalOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-teal-800"
              >
                <Plus className="h-4 w-4" />
                Record Purchase
              </button>
            </>
          )
        }
      />

      {/* Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1">
          <button
            type="button"
            onClick={() => setTab("PURCHASES")}
            className={`rounded-lg px-4 py-1.5 text-xs font-semibold ${
              tab === "PURCHASES" ? "bg-teal-700 text-white" : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            Purchase History ({purchases.length})
          </button>
          <button
            type="button"
            onClick={() => setTab("SUPPLIERS")}
            className={`rounded-lg px-4 py-1.5 text-xs font-semibold ${
              tab === "SUPPLIERS" ? "bg-teal-700 text-white" : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            Suppliers ({suppliers.length})
          </button>
        </div>

        {tab === "PURCHASES" && (
          <div className="flex flex-wrap gap-2">
            <select
              value={supplierFilter}
              onChange={(e) => setSupplierFilter(e.target.value)}
              className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs"
            >
              <option value="ALL">All Suppliers</option>
              {suppliers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
            <select
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as "ALL" | "DRAFT" | "CONFIRMED")
              }
              className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs"
            >
              <option value="ALL">All Statuses</option>
              <option value="DRAFT">Draft</option>
              <option value="CONFIRMED">Confirmed</option>
            </select>
          </div>
        )}
      </div>

      {tab === "PURCHASES" ? (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold text-slate-500 uppercase">
                <tr>
                  <th className="px-5 py-3">Purchase #</th>
                  <th className="px-5 py-3">Supplier</th>
                  <th className="px-5 py-3">Date</th>
                  <th className="px-5 py-3">Cylinder Lines</th>
                  <th className="px-5 py-3">Total Cost</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredPurchases.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-5 py-12 text-center text-sm text-slate-500">
                      No purchase orders recorded yet. Click &quot;Record Purchase&quot; above to log replenishment from Go Gas.
                    </td>
                  </tr>
                ) : (
                  filteredPurchases.map((pur) => {
                  const sup = suppliers.find((s) => s.id === pur.supplierId);
                  return (
                    <tr key={pur.id} className="hover:bg-slate-50/70">
                      <td className="px-5 py-3.5 font-mono-code text-xs font-semibold text-teal-800">
                        {pur.purchaseNumber}
                      </td>
                      <td className="px-5 py-3.5 font-medium text-slate-900">{sup?.name}</td>
                      <td className="px-5 py-3.5 text-xs text-slate-600">
                        {formatDate(pur.purchaseDate)}
                      </td>
                      <td className="px-5 py-3.5 text-xs text-slate-600">
                        {pur.items.map((it, idx) => {
                          const p = products.find((pr) => pr.id === it.productId);
                          return (
                            <div key={idx} className="tabular-nums">
                              {it.quantity}× {p?.name} @ {formatCurrency(it.unitCost)}
                            </div>
                          );
                        })}
                      </td>
                      <td className="px-5 py-3.5 font-semibold text-slate-900 tabular-nums">
                        {formatCurrency(pur.totalAmount)}
                      </td>
                      <td className="px-5 py-3.5">
                        <StatusBadge status={pur.status} />
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        {pur.status === "DRAFT" && canConfirm ? (
                          <button
                            type="button"
                            onClick={() => setConfirmTarget(pur)}
                            className="inline-flex items-center gap-1 rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-800"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Confirm &amp; Add Stock
                          </button>
                        ) : (
                          <span className="text-xs text-slate-400">Stock Ingested</span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {suppliers.map((s) => (
            <div
              key={s.id}
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
            >
              <div className="flex items-start justify-between">
                <div>
                  <h3 className="text-base font-bold text-slate-900">{s.name}</h3>
                  <p className="text-xs text-slate-500">
                    {s.contactPerson} · {s.phone}
                  </p>
                </div>
                <StatusBadge status={s.isActive ? "ACTIVE" : "INACTIVE"} />
              </div>
              <p className="mt-3 text-xs text-slate-600">{s.address}</p>
            </div>
          ))}
        </div>
      )}

      {/* Create Purchase Modal */}
      <Modal
        open={purchaseModalOpen}
        onClose={() => setPurchaseModalOpen(false)}
        title="Record Supplier Purchase"
        subtitle="Log cylinder purchase from Go Gas or another supplier. Confirming updates full stock once."
        size="lg"
      >
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Supplier</label>
              <select
                value={purchaseForm.supplierId}
                onChange={(e) =>
                  setPurchaseForm({ ...purchaseForm, supplierId: e.target.value })
                }
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                {suppliers
                  .filter((s) => s.isActive)
                  .map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Purchase Date
              </label>
              <input
                type="date"
                value={purchaseForm.purchaseDate}
                onChange={(e) =>
                  setPurchaseForm({ ...purchaseForm, purchaseDate: e.target.value })
                }
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-slate-700">Cylinder Items</label>
              <button
                type="button"
                onClick={() =>
                  setPurchaseForm({
                    ...purchaseForm,
                    items: [
                      ...purchaseForm.items,
                      { productId: products[0]?.id ?? "p-19", quantity: 10, unitCost: 1580 },
                    ],
                  })
                }
                className="text-xs font-semibold text-teal-700 hover:underline"
              >
                + Add Line
              </button>
            </div>
            {purchaseForm.items.map((line, idx) => (
              <div
                key={idx}
                className="grid grid-cols-12 items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 p-2.5"
              >
                <select
                  value={line.productId}
                  onChange={(e) => {
                    const next = [...purchaseForm.items];
                    next[idx] = { ...line, productId: e.target.value };
                    setPurchaseForm({ ...purchaseForm, items: next });
                  }}
                  className="col-span-5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                >
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  min={1}
                  value={line.quantity}
                  onChange={(e) => {
                    const next = [...purchaseForm.items];
                    next[idx] = { ...line, quantity: Number(e.target.value) };
                    setPurchaseForm({ ...purchaseForm, items: next });
                  }}
                  placeholder="Qty"
                  className="col-span-3 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                />
                <input
                  type="number"
                  min={1}
                  value={line.unitCost}
                  onChange={(e) => {
                    const next = [...purchaseForm.items];
                    next[idx] = { ...line, unitCost: Number(e.target.value) };
                    setPurchaseForm({ ...purchaseForm, items: next });
                  }}
                  placeholder="Unit Cost"
                  className="col-span-3 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                />
                <button
                  type="button"
                  disabled={purchaseForm.items.length === 1}
                  onClick={() =>
                    setPurchaseForm({
                      ...purchaseForm,
                      items: purchaseForm.items.filter((_, i) => i !== idx),
                    })
                  }
                  className="col-span-1 flex justify-center text-slate-400 hover:text-rose-600 disabled:opacity-30"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Notes</label>
            <input
              value={purchaseForm.notes}
              onChange={(e) => setPurchaseForm({ ...purchaseForm, notes: e.target.value })}
              placeholder="Challan or tanker reference"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div className="flex items-center justify-between rounded-xl bg-slate-100 px-4 py-3 text-sm font-semibold">
            <span>Total Purchase Amount</span>
            <span className="text-lg text-slate-900 tabular-nums">
              {formatCurrency(purchaseTotal)}
            </span>
          </div>

          <div className="flex flex-wrap justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setPurchaseModalOpen(false)}
              className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => handleCreatePurchase(false)}
              className="rounded-xl border border-teal-700 px-4 py-2 text-xs font-semibold text-teal-800 hover:bg-teal-50"
            >
              Save as Draft
            </button>
            {canConfirm && (
              <button
                type="button"
                onClick={() => handleCreatePurchase(true)}
                className="rounded-xl bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800"
              >
                Save &amp; Confirm Stock
              </button>
            )}
          </div>
        </div>
      </Modal>

      {/* Add Supplier Modal */}
      <Modal
        open={supplierModalOpen}
        onClose={() => setSupplierModalOpen(false)}
        title="Add LPG Supplier"
      >
        <form onSubmit={handleAddSupplier} className="space-y-3.5">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Supplier Name *
            </label>
            <input
              required
              value={supForm.name}
              onChange={(e) => setSupForm({ ...supForm, name: e.target.value })}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Contact Person
              </label>
              <input
                value={supForm.contactPerson}
                onChange={(e) => setSupForm({ ...supForm, contactPerson: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Phone</label>
              <input
                value={supForm.phone}
                onChange={(e) => setSupForm({ ...supForm, phone: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Depot / Plant Address
            </label>
            <input
              value={supForm.address}
              onChange={(e) => setSupForm({ ...supForm, address: e.target.value })}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setSupplierModalOpen(false)}
              className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-xl bg-teal-700 px-4 py-2 text-xs font-semibold text-white"
            >
              Save Supplier
            </button>
          </div>
        </form>
      </Modal>

      {/* Confirm Purchase Dialog */}
      <ConfirmDialog
        open={!!confirmTarget}
        onClose={() => setConfirmTarget(null)}
        onConfirm={handleConfirmPurchase}
        title="Confirm Purchase & Update Stock?"
        description={`Confirming ${confirmTarget?.purchaseNumber} (${formatCurrency(
          confirmTarget?.totalAmount ?? 0
        )}) will add the purchased cylinders to Full-Cylinder On-Hand Stock and log immutable PURCHASE_IN transactions. This action is idempotent and cannot be undone.`}
        confirmLabel="Confirm & Ingest Stock"
      />
    </div>
  );
}
