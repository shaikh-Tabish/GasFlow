"use client";

import React, { useMemo, useState } from "react";
import {
  CheckCircle2,
  MapPin,
  Phone,
  Send,
  Truck,
  UserCheck,
} from "lucide-react";
import { useGasFlow } from "@/context/GasFlowContext";
import { canAccessModule, hasPermission } from "@/lib/rbac";
import { formatDateTime } from "@/lib/format";
import { Delivery, DeliveryStatus } from "@/types/gasflow";
import { PageHeader, RestrictedView } from "@/components/ui/PageHelpers";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { Modal } from "@/components/ui/Modal";

export default function DeliveriesPage() {
  const {
    currentUser,
    deliveries,
    orders,
    customers,
    products,
    users,
    assignDelivery,
    dispatchDelivery,
    completeDelivery,
    pushToast,
  } = useGasFlow();

  const [statusFilter, setStatusFilter] = useState<"ALL" | DeliveryStatus>("ALL");
  const [driverFilter, setDriverFilter] = useState("ALL");

  const [assignModalOrderId, setAssignModalOrderId] = useState<string | null>(null);
  const [assignDriverId, setAssignDriverId] = useState("");
  const [assignNotes, setAssignNotes] = useState("");

  const [outcomeTarget, setOutcomeTarget] = useState<Delivery | null>(null);
  const [outcomeType, setOutcomeType] = useState<"DELIVERED" | "PARTIAL" | "FAILED">(
    "DELIVERED"
  );
  const [outcomeItems, setOutcomeItems] = useState<
    { productId: string; dispatchedQty: number; deliveredFullQty: number; returnedEmptyQty: number }[]
  >([]);
  const [outcomeRemarks, setOutcomeRemarks] = useState("");

  const drivers = useMemo(
    () => users.filter((u) => u.role === "DELIVERY" && u.isActive),
    [users]
  );

  const confirmedOrdersToAssign = useMemo(
    () => orders.filter((o) => o.status === "CONFIRMED"),
    [orders]
  );

  const visibleDeliveries = useMemo(() => {
    if (!currentUser) return [];
    return deliveries.filter((d) => {
      if (currentUser.role === "DELIVERY" && d.assignedTo !== currentUser.id) return false;
      if (statusFilter !== "ALL" && d.status !== statusFilter) return false;
      if (driverFilter !== "ALL" && d.assignedTo !== driverFilter) return false;
      return true;
    });
  }, [deliveries, currentUser, statusFilter, driverFilter]);

  if (!currentUser) return null;
  if (!canAccessModule(currentUser.role, "deliveries")) {
    return <RestrictedView moduleName="Delivery Management" />;
  }

  const canAssign = hasPermission(currentUser.role, "assign:deliveries");
  const canDispatch = hasPermission(currentUser.role, "dispatch:deliveries");
  const canComplete = hasPermission(currentUser.role, "complete:deliveries");

  const openOutcomeModal = (del: Delivery) => {
    setOutcomeTarget(del);
    setOutcomeType("DELIVERED");
    setOutcomeRemarks("");
    setOutcomeItems(
      del.items.map((it) => ({
        productId: it.productId,
        dispatchedQty: it.dispatchedQty,
        deliveredFullQty: it.dispatchedQty,
        returnedEmptyQty: it.dispatchedQty,
      }))
    );
  };

  const handleOutcomeChange = (next: "DELIVERED" | "PARTIAL" | "FAILED") => {
    setOutcomeType(next);
    if (next === "FAILED") {
      setOutcomeItems((prev) =>
        prev.map((it) => ({ ...it, deliveredFullQty: 0, returnedEmptyQty: 0 }))
      );
    } else if (next === "DELIVERED") {
      setOutcomeItems((prev) =>
        prev.map((it) => ({ ...it, deliveredFullQty: it.dispatchedQty }))
      );
    }
  };

  const handleCompleteSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!outcomeTarget) return;
    const res = completeDelivery({
      deliveryId: outcomeTarget.id,
      outcome: outcomeType,
      items: outcomeItems.map((i) => ({
        productId: i.productId,
        deliveredFullQty: Number(i.deliveredFullQty),
        returnedEmptyQty: Number(i.returnedEmptyQty),
      })),
      remarks: outcomeRemarks,
    });
    if (!res.ok) {
      pushToast({ type: "error", title: "Could not complete delivery", description: res.error });
      return;
    }
    setOutcomeTarget(null);
  };

  const handleAssignSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignModalOrderId) return;
    const res = assignDelivery({
      orderId: assignModalOrderId,
      assignedTo: assignDriverId || drivers[0]?.id || "",
      remarks: assignNotes,
    });
    if (!res.ok) {
      pushToast({ type: "error", title: "Assignment failed", description: res.error });
      return;
    }
    setAssignModalOrderId(null);
    setAssignNotes("");
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={
          currentUser.role === "DELIVERY"
            ? "My Assigned Deliveries"
            : "Deliveries & Dispatch Queue"
        }
        description={
          currentUser.role === "DELIVERY"
            ? "Update delivery progress, actual delivered full cylinders, and empty cylinder returns."
            : "Assign confirmed orders to drivers, dispatch vehicles, and reconcile full & empty cylinders."
        }
      />

      {/* Confirmed Orders Ready to Assign (Admin/Staff) */}
      {canAssign && confirmedOrdersToAssign.length > 0 && (
        <div className="rounded-2xl border border-sky-200 bg-sky-50/70 p-4">
          <div className="flex items-center gap-2 text-xs font-bold text-sky-900 uppercase">
            <UserCheck className="h-4 w-4 text-sky-700" />
            Confirmed Orders Ready for Driver Assignment ({confirmedOrdersToAssign.length})
          </div>
          <div className="mt-3 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {confirmedOrdersToAssign.map((ord) => {
              const cust = customers.find((c) => c.id === ord.customerId);
              return (
                <div
                  key={ord.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-sky-200 bg-white p-3"
                >
                  <div className="min-w-0">
                    <div className="font-mono-code text-xs font-semibold text-sky-800">
                      {ord.orderNumber}
                    </div>
                    <div className="truncate text-xs font-semibold text-slate-900">
                      {cust?.businessName}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setAssignModalOrderId(ord.id);
                      setAssignDriverId(drivers[0]?.id ?? "");
                    }}
                    className="shrink-0 rounded-lg bg-sky-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-800"
                  >
                    Assign
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {(
            ["ALL", "ASSIGNED", "DISPATCHED", "DELIVERED", "PARTIAL", "FAILED", "CANCELLED"] as const
          ).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold ${
                statusFilter === st
                  ? "border-teal-700 bg-teal-700 text-white"
                  : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
              }`}
            >
              {st}
            </button>
          ))}
        </div>

        {currentUser.role !== "DELIVERY" && (
          <select
            value={driverFilter}
            onChange={(e) => setDriverFilter(e.target.value)}
            className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs"
          >
            <option value="ALL">All Delivery Personnel</option>
            {drivers.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
        )}
      </div>

      {/* Responsive Delivery Cards (Mobile-first & clear on Desktop) */}
      <div className="grid gap-4 md:grid-cols-2">
        {visibleDeliveries.length === 0 ? (
          <div className="col-span-2 rounded-2xl border border-slate-200 bg-white p-12 text-center text-sm text-slate-500">
            No deliveries in this queue. When orders are confirmed, assign them to dispatch drivers here.
          </div>
        ) : (
          visibleDeliveries.map((del) => {
          const cust = customers.find((c) => c.id === del.customerId);
          const ord = orders.find((o) => o.id === del.orderId);
          const driver = users.find((u) => u.id === del.assignedTo);

          return (
            <div
              key={del.id}
              className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono-code text-xs font-bold text-teal-800">
                        {del.deliveryNumber}
                      </span>
                      <span className="text-xs text-slate-400">·</span>
                      <span className="font-mono-code text-xs text-slate-500">
                        {ord?.orderNumber}
                      </span>
                    </div>
                    <h3 className="mt-1 text-base font-bold text-slate-900">
                      {cust?.businessName}
                    </h3>
                  </div>
                  <StatusBadge status={del.status} />
                </div>

                <div className="mt-3 space-y-1.5 text-xs text-slate-600">
                  <div className="flex items-center gap-2">
                    <Phone className="h-3.5 w-3.5 text-slate-400" />
                    <span>{cust?.contactPerson} · </span>
                    <a
                      href={`tel:${cust?.phone}`}
                      className="font-semibold text-teal-700 hover:underline"
                    >
                      {cust?.phone}
                    </a>
                  </div>
                  <div className="flex items-start gap-2">
                    <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                    <span>{cust?.deliveryAddress}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Truck className="h-3.5 w-3.5 text-slate-400" />
                    <span>
                      Assigned to: <strong>{driver?.name}</strong> · {formatDateTime(del.assignedAt)}
                    </span>
                  </div>
                </div>

                {/* Cylinder Quantities Table */}
                <div className="mt-4 overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-slate-200 bg-slate-100 text-[11px] font-semibold text-slate-500">
                      <tr>
                        <th className="px-3 py-2">Cylinder</th>
                        <th className="px-3 py-2 text-right">Ord</th>
                        <th className="px-3 py-2 text-right">Disp</th>
                        <th className="px-3 py-2 text-right">Deliv Full</th>
                        <th className="px-3 py-2 text-right">Ret Empty</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200/70 tabular-nums">
                      {del.items.map((it) => {
                        const prod = products.find((p) => p.id === it.productId);
                        return (
                          <tr key={it.productId}>
                            <td className="px-3 py-2 font-medium text-slate-800">
                              {prod?.capacityKg}kg Commercial
                            </td>
                            <td className="px-3 py-2 text-right">{it.orderedQty}</td>
                            <td className="px-3 py-2 text-right">{it.dispatchedQty}</td>
                            <td className="px-3 py-2 text-right font-semibold text-emerald-700">
                              {it.deliveredFullQty}
                            </td>
                            <td className="px-3 py-2 text-right font-semibold text-amber-700">
                              {it.returnedEmptyQty}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {del.remarks && (
                  <p className="mt-2.5 text-xs text-slate-500">
                    <strong>Remarks:</strong> {del.remarks}
                  </p>
                )}
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 pt-3">
                {del.status === "ASSIGNED" && canDispatch && (
                  <button
                    type="button"
                    onClick={() => {
                      const res = dispatchDelivery(del.id);
                      if (!res.ok) {
                        pushToast({
                          type: "error",
                          title: "Dispatch blocked",
                          description: res.error,
                        });
                      }
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-amber-700"
                  >
                    <Send className="h-3.5 w-3.5" />
                    Dispatch Vehicle (Deduct Full Stock)
                  </button>
                )}

                {del.status === "DISPATCHED" && canComplete && (
                  <button
                    type="button"
                    onClick={() => openOutcomeModal(del)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-teal-800"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Record Delivery &amp; Empty Returns
                  </button>
                )}
              </div>
            </div>
          );
        })
      )}
      </div>

      {/* Assign Delivery Modal */}
      <Modal
        open={!!assignModalOrderId}
        onClose={() => setAssignModalOrderId(null)}
        title="Assign Delivery Person"
      >
        <form onSubmit={handleAssignSubmit} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Delivery Person *
            </label>
            <select
              value={assignDriverId}
              onChange={(e) => setAssignDriverId(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              {drivers.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name} ({d.phone})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Remarks</label>
            <input
              value={assignNotes}
              onChange={(e) => setAssignNotes(e.target.value)}
              placeholder="Route or timing note"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setAssignModalOrderId(null)}
              className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-xl bg-sky-700 px-4 py-2 text-xs font-semibold text-white"
            >
              Confirm Assignment
            </button>
          </div>
        </form>
      </Modal>

      {/* Complete / Record Delivery Outcome Modal (FR-DEL-04 / FR-DEL-05) */}
      <Modal
        open={!!outcomeTarget}
        onClose={() => setOutcomeTarget(null)}
        title={`Record Delivery Outcome · ${outcomeTarget?.deliveryNumber ?? ""}`}
        subtitle="Explicitly record delivered full cylinders and returned empty cylinders. Undelivered full cylinders reconcile back to depot stock."
        size="lg"
      >
        {outcomeTarget && (
          <form onSubmit={handleCompleteSubmit} className="space-y-4">
            <div className="grid grid-cols-3 gap-2">
              {(["DELIVERED", "PARTIAL", "FAILED"] as const).map((type) => (
                <button
                  key={type}
                  type="button"
                  onClick={() => handleOutcomeChange(type)}
                  className={`rounded-xl border py-2.5 text-xs font-bold transition ${
                    outcomeType === type
                      ? type === "FAILED"
                        ? "border-rose-600 bg-rose-50 text-rose-800"
                        : type === "PARTIAL"
                        ? "border-amber-600 bg-amber-50 text-amber-800"
                        : "border-emerald-600 bg-emerald-50 text-emerald-800"
                      : "border-slate-200 bg-white text-slate-600"
                  }`}
                >
                  {type}
                </button>
              ))}
            </div>

            <div className="space-y-2.5">
              {outcomeItems.map((it, idx) => {
                const prod = products.find((p) => p.id === it.productId);
                const undeliveredFull = Math.max(0, it.dispatchedQty - it.deliveredFullQty);
                return (
                  <div
                    key={it.productId}
                    className="rounded-xl border border-slate-200 bg-slate-50 p-3.5"
                  >
                    <div className="flex items-center justify-between text-xs font-semibold text-slate-900">
                      <span>{prod?.name}</span>
                      <span className="text-slate-500">Dispatched: {it.dispatchedQty}</span>
                    </div>
                    <div className="mt-2.5 grid gap-3 sm:grid-cols-2">
                      <div>
                        <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                          Delivered Full Qty (max {it.dispatchedQty})
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={it.dispatchedQty}
                          disabled={outcomeType === "FAILED"}
                          value={it.deliveredFullQty}
                          onChange={(e) => {
                            const val = Number(e.target.value);
                            setOutcomeItems((prev) =>
                              prev.map((row, i) =>
                                i === idx ? { ...row, deliveredFullQty: val } : row
                              )
                            );
                          }}
                          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm disabled:bg-slate-100"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                          Returned Empty Qty
                        </label>
                        <input
                          type="number"
                          min={0}
                          value={it.returnedEmptyQty}
                          onChange={(e) => {
                            const val = Number(e.target.value);
                            setOutcomeItems((prev) =>
                              prev.map((row, i) =>
                                i === idx ? { ...row, returnedEmptyQty: val } : row
                              )
                            );
                          }}
                          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
                        />
                      </div>
                    </div>
                    {undeliveredFull > 0 && (
                      <p className="mt-2 text-[11px] font-medium text-teal-800">
                        Reconciliation: {undeliveredFull} undelivered full cylinder(s) will return
                        to depot Full On-Hand stock.
                      </p>
                    )}
                  </div>
                );
              })}
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Remarks / Failure Reason{" "}
                {(outcomeType === "PARTIAL" || outcomeType === "FAILED") && "* (Required)"}
              </label>
              <textarea
                rows={2}
                required={outcomeType === "PARTIAL" || outcomeType === "FAILED"}
                value={outcomeRemarks}
                onChange={(e) => setOutcomeRemarks(e.target.value)}
                placeholder="Receiver name, partial gate constraint, or failure reason..."
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setOutcomeTarget(null)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-xl bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800"
              >
                Confirm Delivery Reconciliation
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
