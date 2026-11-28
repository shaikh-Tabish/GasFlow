"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  CheckCircle2,
  Plus,
  Receipt,
  Search,
  Trash2,
  Truck,
  XCircle,
} from "lucide-react";
import { useGasFlow } from "@/context/GasFlowContext";
import { canAccessModule, hasPermission } from "@/lib/rbac";
import { formatCurrency, formatDateTime } from "@/lib/format";
import { Order, OrderStatus } from "@/types/gasflow";
import { PageHeader, RestrictedView } from "@/components/ui/PageHelpers";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { Modal } from "@/components/ui/Modal";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";

export default function OrdersPage() {
  const {
    currentUser,
    orders,
    customers,
    products,
    users,
    invoices,
    getAvailableStock,
    createOrder,
    confirmOrder,
    cancelOrder,
    assignDelivery,
    createInvoiceForOrder,
    pushToast,
  } = useGasFlow();

  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"ALL" | OrderStatus>("ALL");

  const [createOpen, setCreateOpen] = useState(false);
  const [cancelTarget, setCancelTarget] = useState<Order | null>(null);
  const [cancelReason, setCancelReason] = useState("");
  const [assignTarget, setAssignTarget] = useState<Order | null>(null);
  const [driverId, setDriverId] = useState("");
  const [assignNotes, setAssignNotes] = useState("");

  const activeCustomers = useMemo(() => customers.filter((c) => c.isActive), [customers]);
  const activeProducts = useMemo(() => products.filter((p) => p.isActive), [products]);
  const drivers = useMemo(
    () => users.filter((u) => u.role === "DELIVERY" && u.isActive),
    [users]
  );

  const [orderForm, setOrderForm] = useState({
    customerId: activeCustomers[0]?.id ?? "c-1",
    notes: "",
    items: [{ productId: activeProducts[0]?.id ?? "p-19", quantity: 4 }],
  });

  useEffect(() => {
    if (typeof window !== "undefined" && window.location.search.includes("new=1")) {
      setCreateOpen(true);
    }
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return orders.filter((o) => {
      if (statusFilter !== "ALL" && o.status !== statusFilter) return false;
      if (!q) return true;
      const cust = customers.find((c) => c.id === o.customerId);
      return (
        o.orderNumber.toLowerCase().includes(q) ||
        (cust?.businessName.toLowerCase().includes(q) ?? false)
      );
    });
  }, [orders, customers, query, statusFilter]);

  if (!currentUser) return null;
  if (!canAccessModule(currentUser.role, "orders")) {
    return <RestrictedView moduleName="Order Management" />;
  }

  const canCreate = hasPermission(currentUser.role, "create:orders");
  const canCancel = hasPermission(currentUser.role, "cancel:orders");
  const canAssign = hasPermission(currentUser.role, "assign:deliveries");
  const canInvoice = hasPermission(currentUser.role, "create:invoices");

  // Compute live stock validation & total for Create Order modal
  const aggregatedQty = new Map<string, number>();
  for (const item of orderForm.items) {
    aggregatedQty.set(
      item.productId,
      (aggregatedQty.get(item.productId) ?? 0) + Number(item.quantity || 0)
    );
  }
  const stockDeficits = Array.from(aggregatedQty.entries())
    .map(([productId, req]) => {
      const avail = getAvailableStock(productId);
      const prod = products.find((p) => p.id === productId);
      return { productId, name: prod?.name ?? productId, req, avail, ok: req <= avail };
    })
    .filter((s) => !s.ok);

  const orderPreviewTotal = orderForm.items.reduce((sum, line) => {
    const prod = products.find((p) => p.id === line.productId);
    return sum + (prod?.sellingPrice ?? 0) * Number(line.quantity || 0);
  }, 0);

  const handleCreateOrder = (confirmImmediately: boolean) => {
    const res = createOrder({
      customerId: orderForm.customerId,
      items: orderForm.items,
      notes: orderForm.notes,
      confirmImmediately,
    });
    if (!res.ok) {
      pushToast({ type: "error", title: "Order rejected", description: res.error });
      return;
    }
    setCreateOpen(false);
    setOrderForm({
      customerId: activeCustomers[0]?.id ?? "c-1",
      notes: "",
      items: [{ productId: activeProducts[0]?.id ?? "p-19", quantity: 4 }],
    });
  };

  const handleCancelConfirm = () => {
    if (!cancelTarget) return;
    const res = cancelOrder(cancelTarget.id, cancelReason);
    if (!res.ok) {
      pushToast({ type: "error", title: "Cancellation failed", description: res.error });
      return;
    }
    setCancelTarget(null);
    setCancelReason("");
  };

  const handleAssignSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignTarget) return;
    const res = assignDelivery({
      orderId: assignTarget.id,
      assignedTo: driverId || drivers[0]?.id || "",
      remarks: assignNotes,
    });
    if (!res.ok) {
      pushToast({ type: "error", title: "Assignment failed", description: res.error });
      return;
    }
    setAssignTarget(null);
    setAssignNotes("");
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Customer Orders"
        description="Intake commercial LPG orders, validate & reserve full stock, assign deliveries, and trigger invoicing."
        actions={
          canCreate && (
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-teal-800"
            >
              <Plus className="h-4 w-4" />
              Create Order
            </button>
          )
        }
      />

      {/* Filters */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="relative max-w-sm flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search order # or customer..."
            className="w-full rounded-xl border border-slate-300 bg-white py-2 pr-4 pl-10 text-sm focus:border-teal-600 focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap gap-1.5">
          {(
            [
              "ALL",
              "PENDING",
              "CONFIRMED",
              "ASSIGNED",
              "DISPATCHED",
              "DELIVERED",
              "PARTIALLY_DELIVERED",
              "CANCELLED",
            ] as const
          ).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition ${
                statusFilter === st
                  ? "border-teal-700 bg-teal-700 text-white"
                  : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
              }`}
            >
              {st === "ALL" ? "All" : st.replace("_", " ")}
            </button>
          ))}
        </div>
      </div>

      {/* Orders Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs font-semibold text-slate-500 uppercase">
              <tr>
                <th className="px-5 py-3">Order #</th>
                <th className="px-5 py-3">Customer</th>
                <th className="px-5 py-3">Items (Price Snapshot)</th>
                <th className="px-5 py-3">Total</th>
                <th className="px-5 py-3">Status</th>
                <th className="px-5 py-3">Created</th>
                <th className="px-5 py-3 text-right">Workflow Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-5 py-12 text-center text-sm text-slate-500">
                    No orders found. Click &quot;New Order&quot; above to create your first order.
                  </td>
                </tr>
              ) : (
                filtered.map((ord) => {
                const cust = customers.find((c) => c.id === ord.customerId);
                const linkedInvoice = invoices.find(
                  (i) => i.orderId === ord.id && i.status !== "VOID"
                );
                return (
                  <tr key={ord.id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3.5 font-mono-code text-xs font-semibold text-teal-800">
                      {ord.orderNumber}
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="font-medium text-slate-900">{cust?.businessName}</div>
                      <div className="text-xs text-slate-500">{cust?.phone}</div>
                    </td>
                    <td className="px-5 py-3.5 text-xs text-slate-600">
                      {ord.items.map((it, idx) => {
                        const p = products.find((pr) => pr.id === it.productId);
                        return (
                          <div key={idx} className="tabular-nums">
                            {it.quantity}× {p?.name} @ {formatCurrency(it.unitPriceSnapshot)}
                          </div>
                        );
                      })}
                    </td>
                    <td className="px-5 py-3.5 font-semibold text-slate-900 tabular-nums">
                      {formatCurrency(ord.totalAmount)}
                    </td>
                    <td className="px-5 py-3.5">
                      <StatusBadge status={ord.status} />
                    </td>
                    <td className="px-5 py-3.5 text-xs text-slate-500">
                      {formatDateTime(ord.createdAt)}
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                        {ord.status === "PENDING" && canCreate && (
                          <button
                            type="button"
                            onClick={() => {
                              const res = confirmOrder(ord.id);
                              if (!res.ok) {
                                pushToast({
                                  type: "error",
                                  title: "Stock check failed",
                                  description: res.error,
                                });
                              }
                            }}
                            className="inline-flex items-center gap-1 rounded-lg bg-teal-700 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-teal-800"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Confirm
                          </button>
                        )}

                        {ord.status === "CONFIRMED" && canAssign && (
                          <button
                            type="button"
                            onClick={() => {
                              setAssignTarget(ord);
                              setDriverId(drivers[0]?.id ?? "");
                            }}
                            className="inline-flex items-center gap-1 rounded-lg bg-sky-700 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-sky-800"
                          >
                            <Truck className="h-3.5 w-3.5" />
                            Assign Driver
                          </button>
                        )}

                        {["PENDING", "CONFIRMED", "ASSIGNED"].includes(ord.status) &&
                          canCancel && (
                            <button
                              type="button"
                              onClick={() => setCancelTarget(ord)}
                              className="inline-flex items-center gap-1 rounded-lg border border-rose-200 px-2.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                            >
                              <XCircle className="h-3.5 w-3.5" />
                              Cancel
                            </button>
                          )}

                        {(ord.status === "DELIVERED" ||
                          ord.status === "PARTIALLY_DELIVERED") &&
                          (linkedInvoice ? (
                            <Link
                              href="/invoices"
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                            >
                              <Receipt className="h-3.5 w-3.5 text-teal-700" />
                              {linkedInvoice.invoiceNumber}
                            </Link>
                          ) : (
                            canInvoice && (
                              <button
                                type="button"
                                onClick={() => {
                                  const res = createInvoiceForOrder(ord.id);
                                  if (!res.ok) {
                                    pushToast({
                                      type: "error",
                                      title: "Invoice error",
                                      description: res.error,
                                    });
                                  }
                                }}
                                className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800"
                              >
                                <Receipt className="h-3.5 w-3.5" />
                                Generate Invoice
                              </button>
                            )
                          ))}
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
          </table>
        </div>
      </div>

      {/* Create Order Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create Customer Order"
        subtitle="Validates available full-cylinder stock and snapshots current cylinder selling prices."
        size="lg"
      >
        <div className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Active Customer *
            </label>
            <select
              value={orderForm.customerId}
              onChange={(e) => setOrderForm({ ...orderForm, customerId: e.target.value })}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              {activeCustomers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.businessName} ({c.contactPerson})
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-slate-700">Cylinder Line Items</label>
              <button
                type="button"
                onClick={() =>
                  setOrderForm({
                    ...orderForm,
                    items: [
                      ...orderForm.items,
                      { productId: activeProducts[0]?.id ?? "p-19", quantity: 2 },
                    ],
                  })
                }
                className="text-xs font-semibold text-teal-700 hover:underline"
              >
                + Add Cylinder Line
              </button>
            </div>

            {orderForm.items.map((line, idx) => {
              const prod = products.find((p) => p.id === line.productId);
              const avail = getAvailableStock(line.productId);
              return (
                <div
                  key={idx}
                  className="grid grid-cols-12 items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 p-2.5"
                >
                  <select
                    value={line.productId}
                    onChange={(e) => {
                      const next = [...orderForm.items];
                      next[idx] = { ...line, productId: e.target.value };
                      setOrderForm({ ...orderForm, items: next });
                    }}
                    className="col-span-5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                  >
                    {activeProducts.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({formatCurrency(p.sellingPrice)})
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    min={1}
                    value={line.quantity}
                    onChange={(e) => {
                      const next = [...orderForm.items];
                      next[idx] = { ...line, quantity: Number(e.target.value) };
                      setOrderForm({ ...orderForm, items: next });
                    }}
                    className="col-span-2 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                  />
                  <div className="col-span-4 text-right text-xs tabular-nums">
                    <div className="font-semibold text-slate-900">
                      {formatCurrency((prod?.sellingPrice ?? 0) * Number(line.quantity || 0))}
                    </div>
                    <div
                      className={`text-[11px] ${
                        avail >= line.quantity ? "text-teal-700" : "text-rose-600 font-semibold"
                      }`}
                    >
                      Avail: {avail} full
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={orderForm.items.length === 1}
                    onClick={() =>
                      setOrderForm({
                        ...orderForm,
                        items: orderForm.items.filter((_, i) => i !== idx),
                      })
                    }
                    className="col-span-1 flex justify-center text-slate-400 hover:text-rose-600 disabled:opacity-30"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              );
            })}
          </div>

          {stockDeficits.length > 0 && (
            <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
              <div>
                <strong>Insufficient Available Full Stock:</strong>{" "}
                {stockDeficits
                  .map((d) => `${d.name} (need ${d.req}, avail ${d.avail})`)
                  .join("; ")}
                . You can save as Pending or lower quantities.
              </div>
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Order Notes</label>
            <input
              value={orderForm.notes}
              onChange={(e) => setOrderForm({ ...orderForm, notes: e.target.value })}
              placeholder="Delivery slot or gate instructions"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div className="flex items-center justify-between rounded-xl bg-slate-100 px-4 py-3">
            <span className="text-sm font-semibold text-slate-700">Order Total</span>
            <span className="text-lg font-bold text-slate-900 tabular-nums">
              {formatCurrency(orderPreviewTotal)}
            </span>
          </div>

          <div className="flex flex-wrap justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => handleCreateOrder(false)}
              className="rounded-xl border border-teal-700 px-4 py-2 text-xs font-semibold text-teal-800 hover:bg-teal-50"
            >
              Save as Pending
            </button>
            <button
              type="button"
              disabled={stockDeficits.length > 0}
              onClick={() => handleCreateOrder(true)}
              className="rounded-xl bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-45"
            >
              Confirm &amp; Reserve Stock
            </button>
          </div>
        </div>
      </Modal>

      {/* Assign Delivery Person Modal */}
      <Modal
        open={!!assignTarget}
        onClose={() => setAssignTarget(null)}
        title={`Assign Delivery · ${assignTarget?.orderNumber ?? ""}`}
        subtitle="Creates an active delivery task in the assigned driver's queue."
      >
        <form onSubmit={handleAssignSubmit} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Delivery Person *
            </label>
            <select
              required
              value={driverId}
              onChange={(e) => setDriverId(e.target.value)}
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
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Dispatch Instructions
            </label>
            <input
              value={assignNotes}
              onChange={(e) => setAssignNotes(e.target.value)}
              placeholder="e.g., Van #2 afternoon route"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setAssignTarget(null)}
              className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-xl bg-sky-700 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-800"
            >
              Assign to Driver
            </button>
          </div>
        </form>
      </Modal>

      {/* Cancel Order Confirmation */}
      <ConfirmDialog
        open={!!cancelTarget}
        onClose={() => {
          setCancelTarget(null);
          setCancelReason("");
        }}
        onConfirm={handleCancelConfirm}
        title={`Cancel ${cancelTarget?.orderNumber ?? "Order"}?`}
        description="Cancelling this order will release any reserved full-cylinder stock back to available inventory and remove any pending delivery assignment from active queues."
        confirmLabel="Cancel Order & Release Stock"
        tone="danger"
      >
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-700">
            Cancellation Reason *
          </label>
          <input
            value={cancelReason}
            onChange={(e) => setCancelReason(e.target.value)}
            placeholder="e.g., Customer rescheduled to next week"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
          />
        </div>
      </ConfirmDialog>
    </div>
  );
}
