"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  Building2,
  Edit3,
  MapPin,
  Phone,
  Plus,
  Search,
  Trash2,
  UserCheck,
  UserX,
} from "lucide-react";
import { useGasFlow } from "@/context/GasFlowContext";
import { canAccessModule, hasPermission } from "@/lib/rbac";
import { formatCurrency, formatDate } from "@/lib/format";
import { Customer, CustomerCategory } from "@/types/gasflow";
import { PageHeader, RestrictedView } from "@/components/ui/PageHelpers";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { Modal } from "@/components/ui/Modal";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";

const CATEGORIES: CustomerCategory[] = [
  "RESTAURANT",
  "HOTEL",
  "CATERING",
  "BAKERY",
  "INDUSTRIAL",
  "COMMERCIAL",
];

export default function CustomersPage() {
  const {
    currentUser,
    customers,
    orders,
    payments,
    invoices,
    getCustomerOutstanding,
    createCustomer,
    updateCustomer,
    deleteCustomerSafe,
    pushToast,
  } = useGasFlow();

  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"ALL" | "ACTIVE" | "INACTIVE">("ALL");
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Customer | null>(null);
  const [detailCustomer, setDetailCustomer] = useState<Customer | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Customer | null>(null);

  const [form, setForm] = useState({
    businessName: "",
    contactPerson: "",
    phone: "",
    deliveryAddress: "",
    customerType: "RESTAURANT" as CustomerCategory,
  });

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return customers.filter((c) => {
      if (statusFilter === "ACTIVE" && !c.isActive) return false;
      if (statusFilter === "INACTIVE" && c.isActive) return false;
      if (!q) return true;
      return (
        c.businessName.toLowerCase().includes(q) ||
        c.contactPerson.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q)
      );
    });
  }, [customers, query, statusFilter]);

  if (!currentUser) return null;
  if (!canAccessModule(currentUser.role, "customers")) {
    return <RestrictedView moduleName="Customer Management" />;
  }

  const canEdit = hasPermission(currentUser.role, "edit:customers");
  const canDelete = hasPermission(currentUser.role, "delete:customers");

  const openCreate = () => {
    setEditing(null);
    setForm({
      businessName: "",
      contactPerson: "",
      phone: "",
      deliveryAddress: "",
      customerType: "RESTAURANT",
    });
    setFormOpen(true);
  };

  const openEdit = (c: Customer) => {
    setEditing(c);
    setForm({
      businessName: c.businessName,
      contactPerson: c.contactPerson,
      phone: c.phone,
      deliveryAddress: c.deliveryAddress,
      customerType: c.customerType,
    });
    setFormOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const res = editing ? updateCustomer(editing.id, form) : createCustomer(form);
    if (!res.ok) {
      pushToast({ type: "error", title: "Could not save customer", description: res.error });
      return;
    }
    setFormOpen(false);
  };

  const handleConfirmDelete = () => {
    if (!deleteTarget) return;
    const res = deleteCustomerSafe(deleteTarget.id);
    if (!res.ok) {
      pushToast({
        type: "error",
        title: "Safe Delete Blocked",
        description: res.error,
      });
    }
    setDeleteTarget(null);
  };

  const detailOrders = detailCustomer
    ? orders.filter((o) => o.customerId === detailCustomer.id)
    : [];
  const detailPayments = detailCustomer
    ? payments.filter((p) => p.customerId === detailCustomer.id)
    : [];
  const detailInvoices = detailCustomer
    ? invoices.filter((i) => i.customerId === detailCustomer.id)
    : [];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Customers"
        description="Commercial LPG buyers (restaurants, hotels, caterers) with 360° order & receivable history."
        actions={
          canEdit && (
            <button
              type="button"
              onClick={openCreate}
              className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-teal-800"
            >
              <Plus className="h-4 w-4" />
              Add Customer
            </button>
          )
        }
      />

      {/* Search & Status Filter */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search business name, contact person, or phone..."
            className="w-full rounded-xl border border-slate-300 bg-white py-2 pr-4 pl-10 text-sm focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20 focus:outline-none"
          />
        </div>
        <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1">
          {(["ALL", "ACTIVE", "INACTIVE"] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                statusFilter === st
                  ? "bg-teal-700 text-white"
                  : "text-slate-600 hover:bg-slate-100"
              }`}
            >
              {st === "ALL" ? "All" : st === "ACTIVE" ? "Active" : "Inactive"}
            </button>
          ))}
        </div>
      </div>

      {/* Customer Table (Desktop) */}
      <div className="hidden overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs md:block">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 text-xs font-semibold text-slate-500 uppercase">
            <tr>
              <th className="px-5 py-3">Business &amp; Category</th>
              <th className="px-5 py-3">Contact</th>
              <th className="px-5 py-3">Delivery Address</th>
              <th className="px-5 py-3">Outstanding</th>
              <th className="px-5 py-3">Status</th>
              <th className="px-5 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-5 py-12 text-center text-sm text-slate-500">
                  No customers registered yet. Click &quot;Add Customer&quot; above to register your first commercial buyer.
                </td>
              </tr>
            ) : (
              filtered.map((cust) => {
                const outstanding = getCustomerOutstanding(cust.id);
                return (
                  <tr key={cust.id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3.5">
                      <button
                        type="button"
                        onClick={() => setDetailCustomer(cust)}
                        className="text-left font-semibold text-teal-800 hover:underline"
                      >
                        {cust.businessName}
                      </button>
                      <div className="mt-0.5 text-xs text-slate-500">{cust.customerType}</div>
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="font-medium text-slate-800">{cust.contactPerson}</div>
                      <div className="text-xs text-slate-500">{cust.phone}</div>
                    </td>
                    <td className="max-w-xs truncate px-5 py-3.5 text-xs text-slate-600">
                      {cust.deliveryAddress}
                    </td>
                    <td className="px-5 py-3.5 font-semibold tabular-nums">
                      <span className={outstanding > 0 ? "text-rose-700" : "text-emerald-700"}>
                        {formatCurrency(outstanding)}
                      </span>
                    </td>
                    <td className="px-5 py-3.5">
                      <StatusBadge status={cust.isActive ? "ACTIVE" : "INACTIVE"} />
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setDetailCustomer(cust)}
                          className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                        >
                          360° View
                        </button>
                        {canEdit && (
                          <>
                            <button
                              type="button"
                              onClick={() => openEdit(cust)}
                              className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                              title="Edit customer"
                            >
                              <Edit3 className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                updateCustomer(cust.id, { isActive: !cust.isActive })
                              }
                              className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                              title={cust.isActive ? "Deactivate customer" : "Reactivate customer"}
                            >
                              {cust.isActive ? (
                                <UserX className="h-4 w-4 text-amber-600" />
                              ) : (
                                <UserCheck className="h-4 w-4 text-emerald-600" />
                              )}
                            </button>
                          </>
                        )}
                        {canDelete && (
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(cust)}
                            className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                            title="Safe delete customer"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Mobile Card List */}
      <div className="grid gap-3 md:hidden">
        {filtered.map((cust) => {
          const outstanding = getCustomerOutstanding(cust.id);
          return (
            <div
              key={cust.id}
              onClick={() => setDetailCustomer(cust)}
              className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="font-semibold text-slate-900">{cust.businessName}</div>
                  <div className="text-xs text-slate-500">
                    {cust.contactPerson} · {cust.phone}
                  </div>
                </div>
                <StatusBadge status={cust.isActive ? "ACTIVE" : "INACTIVE"} />
              </div>
              <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2.5 text-xs">
                <span className="text-slate-500">{cust.customerType}</span>
                <span
                  className={`font-bold tabular-nums ${
                    outstanding > 0 ? "text-rose-700" : "text-emerald-700"
                  }`}
                >
                  Due: {formatCurrency(outstanding)}
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Create / Edit Modal */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? "Edit Customer" : "Add Commercial Customer"}
        subtitle="Capture business details, contact person, and LPG delivery address."
      >
        <form id="customer-form" onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Business Name *
            </label>
            <input
              required
              value={form.businessName}
              onChange={(e) => setForm({ ...form, businessName: e.target.value })}
              placeholder="e.g., Spice Route Kitchens Pvt Ltd"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Contact Person *
              </label>
              <input
                required
                value={form.contactPerson}
                onChange={(e) => setForm({ ...form, contactPerson: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Phone Number *
              </label>
              <input
                required
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                placeholder="+91 98..."
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Category
            </label>
            <select
              value={form.customerType}
              onChange={(e) =>
                setForm({ ...form, customerType: e.target.value as CustomerCategory })
              }
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
            >
              {CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Delivery Address *
            </label>
            <textarea
              required
              rows={2}
              value={form.deliveryAddress}
              onChange={(e) => setForm({ ...form, deliveryAddress: e.target.value })}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-xl bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800"
            >
              {editing ? "Save Changes" : "Create Customer"}
            </button>
          </div>
        </form>
      </Modal>

      {/* Customer 360 Detail Modal (FR-CUST-03) */}
      <Modal
        open={!!detailCustomer}
        onClose={() => setDetailCustomer(null)}
        title={detailCustomer?.businessName ?? "Customer 360°"}
        subtitle="Profile, dynamically calculated outstanding balance, order & payment history"
        size="lg"
        footer={
          detailCustomer && (
            <>
              <Link
                href="/orders?new=1"
                className="rounded-xl bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800"
              >
                New Order
              </Link>
              <button
                type="button"
                onClick={() => setDetailCustomer(null)}
                className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700"
              >
                Close
              </button>
            </>
          )
        }
      >
        {detailCustomer && (
          <div className="space-y-5">
            <div className="grid gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-3">
              <div className="space-y-1 text-xs">
                <div className="font-semibold text-slate-500">Contact &amp; Category</div>
                <div className="flex items-center gap-1.5 font-semibold text-slate-900">
                  <Building2 className="h-3.5 w-3.5 text-teal-700" />
                  {detailCustomer.contactPerson} ({detailCustomer.customerType})
                </div>
                <div className="flex items-center gap-1.5 text-slate-600">
                  <Phone className="h-3.5 w-3.5 text-slate-400" />
                  {detailCustomer.phone}
                </div>
              </div>
              <div className="space-y-1 text-xs">
                <div className="font-semibold text-slate-500">Delivery Address</div>
                <div className="flex items-start gap-1.5 text-slate-700">
                  <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                  <span>{detailCustomer.deliveryAddress}</span>
                </div>
              </div>
              <div className="space-y-1 text-xs sm:text-right">
                <div className="font-semibold text-slate-500">Total Outstanding</div>
                <div className="text-xl font-bold text-rose-700 tabular-nums">
                  {formatCurrency(getCustomerOutstanding(detailCustomer.id))}
                </div>
                <div className="text-[11px] text-slate-500">
                  Across {detailInvoices.filter((i) => i.outstandingBalance > 0).length} open
                  invoice(s)
                </div>
              </div>
            </div>

            <div>
              <h3 className="mb-2 text-xs font-semibold tracking-wide text-slate-500 uppercase">
                Order History ({detailOrders.length})
              </h3>
              {detailOrders.length === 0 ? (
                <p className="text-xs text-slate-500">No orders recorded yet.</p>
              ) : (
                <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
                  {detailOrders.map((o) => (
                    <div
                      key={o.id}
                      className="flex items-center justify-between px-3.5 py-2.5 text-xs"
                    >
                      <div>
                        <span className="font-mono-code font-semibold text-slate-900">
                          {o.orderNumber}
                        </span>
                        <span className="ml-2 text-slate-500">{formatDate(o.createdAt)}</span>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="font-semibold tabular-nums">
                          {formatCurrency(o.totalAmount)}
                        </span>
                        <StatusBadge status={o.status} />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div>
              <h3 className="mb-2 text-xs font-semibold tracking-wide text-slate-500 uppercase">
                Payment History ({detailPayments.length})
              </h3>
              {detailPayments.length === 0 ? (
                <p className="text-xs text-slate-500">No payments recorded yet.</p>
              ) : (
                <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
                  {detailPayments.map((p) => (
                    <div
                      key={p.id}
                      className="flex items-center justify-between px-3.5 py-2.5 text-xs"
                    >
                      <div>
                        <span className="font-mono-code font-semibold text-slate-900">
                          {p.paymentNumber}
                        </span>
                        <span className="ml-2 text-slate-500">
                          {p.method} · {p.referenceNo} ({formatDate(p.paymentDate)})
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-emerald-700 tabular-nums">
                          {formatCurrency(p.amount)}
                        </span>
                        <StatusBadge status={p.status} />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* Safe Delete Confirm Dialog */}
      <ConfirmDialog
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
        title="Delete Customer Record?"
        description={`Attempting to delete "${deleteTarget?.businessName}". Per GasFlow safe-delete rules, customers with linked orders, deliveries, invoices, or payments cannot be deleted and should be deactivated instead.`}
        confirmLabel="Attempt Safe Delete"
        tone="danger"
      />
    </div>
  );
}
