"use client";

import React, { useMemo, useState } from "react";
import {
  Ban,
  CreditCard,
  FileText,
  Plus,
  Printer,
} from "lucide-react";
import { useGasFlow } from "@/context/GasFlowContext";
import { canAccessModule, hasPermission } from "@/lib/rbac";
import { formatCurrency, formatDate, todayIsoDate } from "@/lib/format";
import { Invoice, Payment, PaymentMethod } from "@/types/gasflow";
import { PageHeader, RestrictedView } from "@/components/ui/PageHelpers";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { Modal } from "@/components/ui/Modal";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";

export default function InvoicesPage() {
  const {
    currentUser,
    invoices,
    payments,
    orders,
    customers,
    products,
    getCustomerOutstanding,
    createInvoiceForOrder,
    recordPayment,
    voidPayment,
    pushToast,
  } = useGasFlow();

  const [tab, setTab] = useState<"INVOICES" | "PAYMENTS" | "RECEIVABLES">("INVOICES");
  const [statusFilter, setStatusFilter] = useState("ALL");

  const [payTarget, setPayTarget] = useState<Invoice | null>(null);
  const [payForm, setPayForm] = useState({
    amount: "",
    paymentDate: todayIsoDate(),
    method: "UPI" as PaymentMethod,
    referenceNo: "",
  });

  const [previewInvoice, setPreviewInvoice] = useState<Invoice | null>(null);
  const [voidTarget, setVoidTarget] = useState<Payment | null>(null);
  const [voidReason, setVoidReason] = useState("");
  const [genInvoiceOpen, setGenInvoiceOpen] = useState(false);

  const uninvoicedDeliveredOrders = useMemo(() => {
    const invoicedIds = new Set(
      invoices.filter((i) => i.status !== "VOID").map((i) => i.orderId)
    );
    return orders.filter(
      (o) =>
        (o.status === "DELIVERED" || o.status === "PARTIALLY_DELIVERED") &&
        !invoicedIds.has(o.id)
    );
  }, [orders, invoices]);

  const filteredInvoices = useMemo(() => {
    return invoices.filter((i) =>
      statusFilter === "ALL" ? true : i.status === statusFilter
    );
  }, [invoices, statusFilter]);

  const summary = useMemo(() => {
    const validInvoices = invoices.filter((i) => i.status !== "VOID");
    const totalBilled = validInvoices.reduce((s, i) => s + i.totalAmount, 0);
    const totalCollected = validInvoices.reduce((s, i) => s + i.paidAmount, 0);
    const totalOutstanding = validInvoices.reduce((s, i) => s + i.outstandingBalance, 0);
    return { totalBilled, totalCollected, totalOutstanding };
  }, [invoices]);

  if (!currentUser) return null;
  if (!canAccessModule(currentUser.role, "invoices")) {
    return <RestrictedView moduleName="Invoices & Payments" />;
  }

  const canCreateInvoice = hasPermission(currentUser.role, "create:invoices");
  const canPay = hasPermission(currentUser.role, "record:payments");
  const canVoid = hasPermission(currentUser.role, "void:payments");

  const openPaymentModal = (inv: Invoice) => {
    setPayTarget(inv);
    setPayForm({
      amount: String(inv.outstandingBalance),
      paymentDate: todayIsoDate(),
      method: "UPI",
      referenceNo: "",
    });
  };

  const handleRecordPayment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!payTarget) return;
    const res = recordPayment({
      invoiceId: payTarget.id,
      amount: Number(payForm.amount),
      paymentDate: payForm.paymentDate,
      method: payForm.method,
      referenceNo: payForm.referenceNo,
    });
    if (!res.ok) {
      pushToast({ type: "error", title: "Payment blocked", description: res.error });
      return;
    }
    setPayTarget(null);
  };

  const handleConfirmVoid = () => {
    if (!voidTarget) return;
    const res = voidPayment(voidTarget.id, voidReason);
    if (!res.ok) {
      pushToast({ type: "error", title: "Void failed", description: res.error });
      return;
    }
    setVoidTarget(null);
    setVoidReason("");
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Invoices & Payments"
        description="Issue commercial LPG invoices, record full or partial payments, prevent duplicates, and track receivables."
        actions={
          canCreateInvoice && (
            <button
              type="button"
              onClick={() => setGenInvoiceOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-teal-800"
            >
              <Plus className="h-4 w-4" />
              Generate Invoice ({uninvoicedDeliveredOrders.length} Ready)
            </button>
          )
        }
      />

      {/* Financial Summary Strip */}
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="text-xs font-medium text-slate-500">Total Billed (Active Invoices)</div>
          <div className="mt-1.5 text-2xl font-bold text-slate-900 tabular-nums">
            {formatCurrency(summary.totalBilled)}
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="text-xs font-medium text-slate-500">Total Collected</div>
          <div className="mt-1.5 text-2xl font-bold text-emerald-700 tabular-nums">
            {formatCurrency(summary.totalCollected)}
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="text-xs font-medium text-slate-500">Total Outstanding Balance</div>
          <div className="mt-1.5 text-2xl font-bold text-rose-700 tabular-nums">
            {formatCurrency(summary.totalOutstanding)}
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1">
          {(
            [
              { key: "INVOICES", label: `Invoices (${invoices.length})` },
              { key: "PAYMENTS", label: `Payment Ledger (${payments.length})` },
              { key: "RECEIVABLES", label: "Customer Receivables" },
            ] as const
          ).map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key)}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold ${
                tab === t.key ? "bg-teal-700 text-white" : "text-slate-600 hover:bg-slate-100"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {tab === "INVOICES" && (
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs"
          >
            <option value="ALL">All Invoice Statuses</option>
            <option value="UNPAID">UNPAID</option>
            <option value="PARTIALLY_PAID">PARTIALLY_PAID</option>
            <option value="PAID">PAID</option>
            <option value="VOID">VOID</option>
          </select>
        )}
      </div>

      {tab === "INVOICES" && (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold text-slate-500 uppercase">
                <tr>
                  <th className="px-5 py-3">Invoice #</th>
                  <th className="px-5 py-3">Customer</th>
                  <th className="px-5 py-3">Issue / Due</th>
                  <th className="px-5 py-3">Total</th>
                  <th className="px-5 py-3">Paid</th>
                  <th className="px-5 py-3">Remaining</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredInvoices.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-5 py-12 text-center text-sm text-slate-500">
                      No invoices found. Invoices are generated from delivered customer orders.
                    </td>
                  </tr>
                ) : (
                  filteredInvoices.map((inv) => {
                  const cust = customers.find((c) => c.id === inv.customerId);
                  return (
                    <tr key={inv.id} className="hover:bg-slate-50/70">
                      <td className="px-5 py-3.5 font-mono-code text-xs font-semibold text-teal-800">
                        {inv.invoiceNumber}
                      </td>
                      <td className="px-5 py-3.5 font-medium text-slate-900">
                        {cust?.businessName}
                      </td>
                      <td className="px-5 py-3.5 text-xs text-slate-500">
                        {formatDate(inv.issueDate)} → {formatDate(inv.dueDate)}
                      </td>
                      <td className="px-5 py-3.5 font-semibold text-slate-900 tabular-nums">
                        {formatCurrency(inv.totalAmount)}
                      </td>
                      <td className="px-5 py-3.5 text-emerald-700 tabular-nums">
                        {formatCurrency(inv.paidAmount)}
                      </td>
                      <td className="px-5 py-3.5 font-bold text-rose-700 tabular-nums">
                        {formatCurrency(inv.outstandingBalance)}
                      </td>
                      <td className="px-5 py-3.5">
                        <StatusBadge status={inv.status} />
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setPreviewInvoice(inv)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                          >
                            <FileText className="h-3.5 w-3.5" />
                            View
                          </button>
                          {canPay &&
                            inv.status !== "PAID" &&
                            inv.status !== "VOID" && (
                              <button
                                type="button"
                                onClick={() => openPaymentModal(inv)}
                                className="inline-flex items-center gap-1 rounded-lg bg-teal-700 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-teal-800"
                              >
                                <CreditCard className="h-3.5 w-3.5" />
                                Record Payment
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
        </div>
      )}

      {tab === "PAYMENTS" && (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold text-slate-500 uppercase">
                <tr>
                  <th className="px-5 py-3">Payment #</th>
                  <th className="px-5 py-3">Customer</th>
                  <th className="px-5 py-3">Date</th>
                  <th className="px-5 py-3">Method &amp; Ref</th>
                  <th className="px-5 py-3">Amount</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3 text-right">Admin Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {payments.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-5 py-12 text-center text-sm text-slate-500">
                      No payment receipts recorded yet.
                    </td>
                  </tr>
                ) : (
                  payments.map((pay) => {
                  const cust = customers.find((c) => c.id === pay.customerId);
                  return (
                    <tr key={pay.id} className="hover:bg-slate-50/70">
                      <td className="px-5 py-3.5 font-mono-code text-xs font-semibold text-slate-800">
                        {pay.paymentNumber}
                      </td>
                      <td className="px-5 py-3.5 font-medium text-slate-900">
                        {cust?.businessName}
                      </td>
                      <td className="px-5 py-3.5 text-xs text-slate-500">
                        {formatDate(pay.paymentDate)}
                      </td>
                      <td className="px-5 py-3.5 text-xs text-slate-600">
                        {pay.method} ·{" "}
                        <span className="font-mono-code">{pay.referenceNo}</span>
                      </td>
                      <td className="px-5 py-3.5 font-semibold text-emerald-700 tabular-nums">
                        {formatCurrency(pay.amount)}
                      </td>
                      <td className="px-5 py-3.5">
                        <StatusBadge status={pay.status} />
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        {canVoid && pay.status === "VALID" ? (
                          <button
                            type="button"
                            onClick={() => setVoidTarget(pay)}
                            className="inline-flex items-center gap-1 rounded-lg border border-rose-200 px-2.5 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                          >
                            <Ban className="h-3.5 w-3.5" />
                            Void
                          </button>
                        ) : pay.voidReason ? (
                          <span className="text-xs text-slate-400">{pay.voidReason}</span>
                        ) : null}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === "RECEIVABLES" && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {customers.length === 0 ? (
            <div className="col-span-full rounded-2xl border border-slate-200 bg-white p-12 text-center text-sm text-slate-500">
              No customer receivables. Register customers and fulfill orders to track balances.
            </div>
          ) : (
            customers
              .map((c) => ({ customer: c, due: getCustomerOutstanding(c.id) }))
              .sort((a, b) => b.due - a.due)
              .map(({ customer, due }) => (
                <div
                key={customer.id}
                className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
              >
                <div className="font-semibold text-slate-900">{customer.businessName}</div>
                <div className="text-xs text-slate-500">
                  {customer.contactPerson} · {customer.phone}
                </div>
                <div className="mt-4 flex items-baseline justify-between border-t border-slate-100 pt-3">
                  <span className="text-xs text-slate-500">Outstanding Balance</span>
                  <span
                    className={`text-lg font-bold tabular-nums ${
                      due > 0 ? "text-rose-700" : "text-emerald-700"
                    }`}
                  >
                    {formatCurrency(due)}
                  </span>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Record Payment Modal */}
      <Modal
        open={!!payTarget}
        onClose={() => setPayTarget(null)}
        title={`Record Payment · ${payTarget?.invoiceNumber ?? ""}`}
        subtitle={`Remaining Balance: ${formatCurrency(payTarget?.outstandingBalance ?? 0)}`}
      >
        {payTarget && (
          <form onSubmit={handleRecordPayment} className="space-y-4">
            <div>
              <div className="mb-1 flex items-center justify-between">
                <label className="text-xs font-semibold text-slate-700">
                  Payment Amount (₹) *
                </label>
                <button
                  type="button"
                  onClick={() =>
                    setPayForm((f) => ({
                      ...f,
                      amount: String(payTarget.outstandingBalance),
                    }))
                  }
                  className="text-xs font-semibold text-teal-700 hover:underline"
                >
                  Fill Remaining ({formatCurrency(payTarget.outstandingBalance)})
                </button>
              </div>
              <input
                type="number"
                required
                min={1}
                max={payTarget.outstandingBalance}
                value={payForm.amount}
                onChange={(e) => setPayForm({ ...payForm, amount: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Payment Method
                </label>
                <select
                  value={payForm.method}
                  onChange={(e) =>
                    setPayForm({ ...payForm, method: e.target.value as PaymentMethod })
                  }
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="UPI">UPI</option>
                  <option value="BANK_TRANSFER">Bank Transfer (NEFT/IMPS)</option>
                  <option value="CASH">Cash</option>
                  <option value="CHEQUE">Cheque</option>
                  <option value="OTHER">Other</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Payment Date
                </label>
                <input
                  type="date"
                  required
                  value={payForm.paymentDate}
                  onChange={(e) => setPayForm({ ...payForm, paymentDate: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Reference / Receipt # (Checked for duplicate prevention)
              </label>
              <input
                value={payForm.referenceNo}
                onChange={(e) => setPayForm({ ...payForm, referenceNo: e.target.value })}
                placeholder="e.g., UPI-88123940 or RCPT-3012"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setPayTarget(null)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-xl bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800"
              >
                Post Payment
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Generate Invoice Picker Modal */}
      <Modal
        open={genInvoiceOpen}
        onClose={() => setGenInvoiceOpen(false)}
        title="Generate Invoice from Delivered Orders"
        subtitle="Billed quantities match actual delivered full cylinders."
      >
        {uninvoicedDeliveredOrders.length === 0 ? (
          <p className="text-sm text-slate-500">
            All delivered orders already have an active invoice issued.
          </p>
        ) : (
          <div className="space-y-2.5">
            {uninvoicedDeliveredOrders.map((ord) => {
              const cust = customers.find((c) => c.id === ord.customerId);
              return (
                <div
                  key={ord.id}
                  className="flex items-center justify-between rounded-xl border border-slate-200 p-3.5"
                >
                  <div>
                    <div className="font-mono-code text-xs font-semibold text-teal-800">
                      {ord.orderNumber}
                    </div>
                    <div className="text-sm font-semibold text-slate-900">
                      {cust?.businessName}
                    </div>
                    <div className="text-xs text-slate-500">
                      Order total: {formatCurrency(ord.totalAmount)} ({ord.status})
                    </div>
                  </div>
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
                        return;
                      }
                      setGenInvoiceOpen(false);
                    }}
                    className="rounded-xl bg-teal-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-teal-800"
                  >
                    Create Invoice
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </Modal>

      {/* Printable Invoice Preview Modal */}
      <Modal
        open={!!previewInvoice}
        onClose={() => setPreviewInvoice(null)}
        title={`Tax / Commercial Invoice · ${previewInvoice?.invoiceNumber ?? ""}`}
        size="lg"
        footer={
          <>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Printer className="h-4 w-4" />
              Print Invoice
            </button>
            <button
              type="button"
              onClick={() => setPreviewInvoice(null)}
              className="rounded-xl bg-teal-700 px-4 py-2 text-xs font-semibold text-white"
            >
              Close
            </button>
          </>
        }
      >
        {previewInvoice && (
          <div className="space-y-5">
            {(() => {
              const cust = customers.find((c) => c.id === previewInvoice.customerId);
              return (
                <>
                  <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-4">
                    <div>
                      <div className="text-lg font-bold text-[#0F3D4C]">
                        GasFlow Commercial LPG Supply
                      </div>
                      <div className="text-xs text-slate-500">
                        Authorized Go Gas Commercial Distributor
                      </div>
                    </div>
                    <div className="text-right text-xs">
                      <div className="font-mono-code text-sm font-bold text-slate-900">
                        {previewInvoice.invoiceNumber}
                      </div>
                      <div className="text-slate-500">
                        Issued: {formatDate(previewInvoice.issueDate)}
                      </div>
                      <div className="text-slate-500">
                        Due: {formatDate(previewInvoice.dueDate)}
                      </div>
                    </div>
                  </div>

                  <div className="rounded-xl bg-slate-50 p-3.5 text-xs">
                    <div className="font-semibold text-slate-500 uppercase">Billed To</div>
                    <div className="mt-1 text-sm font-bold text-slate-900">
                      {cust?.businessName}
                    </div>
                    <div className="text-slate-600">
                      {cust?.contactPerson} · {cust?.phone}
                    </div>
                    <div className="text-slate-600">{cust?.deliveryAddress}</div>
                  </div>

                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-slate-200 text-slate-500 uppercase">
                      <tr>
                        <th className="py-2">Cylinder Product</th>
                        <th className="py-2 text-right">Qty</th>
                        <th className="py-2 text-right">Unit Price</th>
                        <th className="py-2 text-right">Line Total</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 tabular-nums">
                      {previewInvoice.items.map((it, idx) => {
                        const prod = products.find((p) => p.id === it.productId);
                        return (
                          <tr key={idx}>
                            <td className="py-2.5 font-medium text-slate-900">{prod?.name}</td>
                            <td className="py-2.5 text-right">{it.quantity}</td>
                            <td className="py-2.5 text-right">{formatCurrency(it.unitPrice)}</td>
                            <td className="py-2.5 text-right font-semibold">
                              {formatCurrency(it.lineTotal)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>

                  <div className="space-y-1.5 border-t border-slate-200 pt-3 text-right text-sm tabular-nums">
                    <div>
                      Invoice Total:{" "}
                      <strong className="text-slate-900">
                        {formatCurrency(previewInvoice.totalAmount)}
                      </strong>
                    </div>
                    <div className="text-emerald-700">
                      Paid Amount: <strong>{formatCurrency(previewInvoice.paidAmount)}</strong>
                    </div>
                    <div className="text-base font-bold text-rose-700">
                      Balance Due: {formatCurrency(previewInvoice.outstandingBalance)}
                    </div>
                  </div>
                </>
              );
            })()}
          </div>
        )}
      </Modal>

      {/* Void Payment Confirm Dialog */}
      <ConfirmDialog
        open={!!voidTarget}
        onClose={() => {
          setVoidTarget(null);
          setVoidReason("");
        }}
        onConfirm={handleConfirmVoid}
        title={`Void Payment ${voidTarget?.paymentNumber ?? ""}?`}
        description="Voiding a payment preserves an audit trail and automatically recalculates the invoice and customer outstanding balances."
        confirmLabel="Void Payment"
        tone="danger"
      >
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-700">
            Void Reason *
          </label>
          <input
            value={voidReason}
            onChange={(e) => setVoidReason(e.target.value)}
            placeholder="e.g., Cheque bounced / Duplicate entry correction"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
          />
        </div>
      </ConfirmDialog>
    </div>
  );
}
