"use client";

import React, { useCallback, useMemo, useState } from "react";
import { Download } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useGasFlow } from "@/context/GasFlowContext";
import { canAccessModule } from "@/lib/rbac";
import { formatCurrency, formatDate } from "@/lib/format";
import { PageHeader, RestrictedView } from "@/components/ui/PageHelpers";
import { StatusBadge } from "@/components/ui/StatusBadge";

type ReportTab = "SALES" | "PURCHASES" | "INVENTORY" | "DELIVERIES" | "OUTSTANDING";

export default function ReportsPage() {
  const {
    currentUser,
    orders,
    purchases,
    inventory,
    transactions,
    deliveries,
    invoices,
    customers,
    suppliers,
    products,
    users,
    pushToast,
  } = useGasFlow();

  const [tab, setTab] = useState<ReportTab>("SALES");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [customerId, setCustomerId] = useState("ALL");
  const [productId, setProductId] = useState("ALL");
  const [driverId, setDriverId] = useState("ALL");

  const inRange = useCallback(
    (isoDate: string) => {
      const day = isoDate.slice(0, 10);
      if (startDate && day < startDate) return false;
      if (endDate && day > endDate) return false;
      return true;
    },
    [startDate, endDate]
  );

  const salesOrders = useMemo(
    () =>
      orders.filter((o) => {
        if (o.status === "CANCELLED" || o.status === "FAILED") return false;
        if (!inRange(o.createdAt)) return false;
        if (customerId !== "ALL" && o.customerId !== customerId) return false;
        if (productId !== "ALL" && !o.items.some((i) => i.productId === productId)) return false;
        return true;
      }),
    [orders, inRange, customerId, productId]
  );

  const filteredPurchases = useMemo(
    () =>
      purchases.filter((p) => {
        if (!inRange(p.purchaseDate)) return false;
        if (productId !== "ALL" && !p.items.some((i) => i.productId === productId)) return false;
        return true;
      }),
    [purchases, inRange, productId]
  );

  const filteredTx = useMemo(
    () =>
      transactions.filter((tx) => {
        if (!inRange(tx.createdAt)) return false;
        if (productId !== "ALL" && tx.productId !== productId) return false;
        return true;
      }),
    [transactions, inRange, productId]
  );

  const filteredDeliveries = useMemo(
    () =>
      deliveries.filter((d) => {
        if (!inRange(d.assignedAt)) return false;
        if (customerId !== "ALL" && d.customerId !== customerId) return false;
        if (driverId !== "ALL" && d.assignedTo !== driverId) return false;
        return true;
      }),
    [deliveries, inRange, customerId, driverId]
  );

  const outstandingInvoices = useMemo(
    () =>
      invoices.filter((i) => {
        if (i.status === "VOID" || i.outstandingBalance <= 0) return false;
        if (!inRange(i.issueDate)) return false;
        if (customerId !== "ALL" && i.customerId !== customerId) return false;
        return true;
      }),
    [invoices, inRange, customerId]
  );

  const salesChartData = useMemo(() => {
    return products.map((p) => {
      const qty = salesOrders.reduce(
        (s, o) =>
          s + o.items.filter((i) => i.productId === p.id).reduce((q, i) => q + i.quantity, 0),
        0
      );
      const rev = salesOrders.reduce(
        (s, o) =>
          s + o.items.filter((i) => i.productId === p.id).reduce((q, i) => q + i.lineTotal, 0),
        0
      );
      return { name: `${p.capacityKg}kg`, Cylinders: qty, Revenue: rev };
    });
  }, [products, salesOrders]);

  if (!currentUser) return null;
  if (!canAccessModule(currentUser.role, "reports")) {
    return <RestrictedView moduleName="Business Reports" />;
  }

  const exportCsv = () => {
    let rows: string[][] = [];
    if (tab === "SALES") {
      rows = [
        ["Order", "Customer", "Status", "TotalAmount", "Date"],
        ...salesOrders.map((o) => [
          o.orderNumber,
          customers.find((c) => c.id === o.customerId)?.businessName ?? "",
          o.status,
          String(o.totalAmount),
          o.createdAt.slice(0, 10),
        ]),
      ];
    } else if (tab === "OUTSTANDING") {
      rows = [
        ["Invoice", "Customer", "Total", "Paid", "Outstanding", "DueDate"],
        ...outstandingInvoices.map((i) => [
          i.invoiceNumber,
          customers.find((c) => c.id === i.customerId)?.businessName ?? "",
          String(i.totalAmount),
          String(i.paidAmount),
          String(i.outstandingBalance),
          i.dueDate,
        ]),
      ];
    } else {
      rows = [["Report", tab, "ExportedAt", new Date().toISOString()]];
    }
    const csv = rows.map((r) => r.map((v) => `"${v}"`).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `gasflow-${tab.toLowerCase()}-report.csv`;
    a.click();
    URL.revokeObjectURL(url);
    pushToast({ type: "success", title: `${tab} report exported to CSV` });
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Operational & Financial Reports"
        description="Sales, Go Gas purchases, inventory movements, delivery outcomes, and outstanding receivables."
        actions={
          <button
            type="button"
            onClick={exportCsv}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Download className="h-4 w-4" />
            Export CSV
          </button>
        }
      />

      {/* 5 Core MVP Report Tabs */}
      <div className="flex flex-wrap gap-1.5 rounded-2xl border border-slate-200 bg-white p-1.5">
        {(
          [
            { id: "SALES", label: "1. Sales Report" },
            { id: "PURCHASES", label: "2. Purchase Report" },
            { id: "INVENTORY", label: "3. Inventory Movement" },
            { id: "DELIVERIES", label: "4. Delivery Summary" },
            { id: "OUTSTANDING", label: "5. Outstanding Payments" },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
              tab === t.id ? "bg-teal-700 text-white" : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Filters Bar (FR-RPT-02) */}
      <div className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-5">
        <div>
          <label className="mb-1 block text-[11px] font-semibold text-slate-500">From Date</label>
          <input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
          />
        </div>
        <div>
          <label className="mb-1 block text-[11px] font-semibold text-slate-500">To Date</label>
          <input
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
          />
        </div>
        <div>
          <label className="mb-1 block text-[11px] font-semibold text-slate-500">Customer</label>
          <select
            value={customerId}
            onChange={(e) => setCustomerId(e.target.value)}
            className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
          >
            <option value="ALL">All Customers</option>
            {customers.map((c) => (
              <option key={c.id} value={c.id}>
                {c.businessName}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="mb-1 block text-[11px] font-semibold text-slate-500">
            Cylinder Type
          </label>
          <select
            value={productId}
            onChange={(e) => setProductId(e.target.value)}
            className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
          >
            <option value="ALL">All Cylinders</option>
            {products.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="mb-1 block text-[11px] font-semibold text-slate-500">
            Delivery Person
          </label>
          <select
            value={driverId}
            onChange={(e) => setDriverId(e.target.value)}
            className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
          >
            <option value="ALL">All Personnel</option>
            {users
              .filter((u) => u.role === "DELIVERY")
              .map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                </option>
              ))}
          </select>
        </div>
      </div>

      {tab === "SALES" && (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="rounded-2xl border border-slate-200 bg-white p-5">
              <div className="text-xs font-medium text-slate-500">Filtered Order Volume</div>
              <div className="mt-1 text-2xl font-bold text-slate-900 tabular-nums">
                {salesOrders.length} Orders ·{" "}
                {formatCurrency(salesOrders.reduce((s, o) => s + o.totalAmount, 0))}
              </div>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-5">
              <div className="text-xs font-medium text-slate-500">Total Cylinders Ordered</div>
              <div className="mt-1 text-2xl font-bold text-teal-700 tabular-nums">
                {salesOrders.reduce(
                  (s, o) => s + o.items.reduce((q, i) => q + i.quantity, 0),
                  0
                )}{" "}
                Cylinders
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <h3 className="text-sm font-semibold text-slate-900">
              Cylinders Sold by Capacity
            </h3>
            <div className="mt-4 h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={salesChartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                  <YAxis tick={{ fontSize: 12 }} />
                  <Tooltip />
                  <Legend />
                  <Bar dataKey="Cylinders" fill="#0d9488" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}

      {tab === "PURCHASES" && (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
          <div className="border-b border-slate-200 px-5 py-4 text-sm font-semibold">
            Total Spend:{" "}
            {formatCurrency(filteredPurchases.reduce((s, p) => s + p.totalAmount, 0))} across{" "}
            {filteredPurchases.length} purchase(s)
          </div>
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs font-semibold text-slate-500 uppercase">
              <tr>
                <th className="px-5 py-3">Purchase #</th>
                <th className="px-5 py-3">Supplier</th>
                <th className="px-5 py-3">Date</th>
                <th className="px-5 py-3">Amount</th>
                <th className="px-5 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredPurchases.map((p) => (
                <tr key={p.id}>
                  <td className="px-5 py-3 font-mono-code text-xs font-semibold">
                    {p.purchaseNumber}
                  </td>
                  <td className="px-5 py-3">
                    {suppliers.find((s) => s.id === p.supplierId)?.name}
                  </td>
                  <td className="px-5 py-3 text-xs text-slate-500">
                    {formatDate(p.purchaseDate)}
                  </td>
                  <td className="px-5 py-3 font-semibold tabular-nums">
                    {formatCurrency(p.totalAmount)}
                  </td>
                  <td className="px-5 py-3">
                    <StatusBadge status={p.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === "INVENTORY" && (
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-4">
            {inventory.map((inv) => {
              const prod = products.find((p) => p.id === inv.productId);
              return (
                <div key={inv.id} className="rounded-2xl border border-slate-200 bg-white p-4">
                  <div className="text-xs font-semibold text-slate-500">{prod?.name}</div>
                  <div className="mt-2 text-sm font-bold text-teal-800 tabular-nums">
                    Full: {inv.fullOnHand} (Avail {inv.fullOnHand - inv.fullReserved})
                  </div>
                  <div className="text-sm font-bold text-amber-700 tabular-nums">
                    Empty: {inv.emptyOnHand}
                  </div>
                </div>
              );
            })}
          </div>
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 font-semibold text-slate-500 uppercase">
                <tr>
                  <th className="px-5 py-3">Date</th>
                  <th className="px-5 py-3">Product</th>
                  <th className="px-5 py-3">Type</th>
                  <th className="px-5 py-3">Delta</th>
                  <th className="px-5 py-3">Balance After</th>
                  <th className="px-5 py-3">Ref</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredTx.map((tx) => (
                  <tr key={tx.id}>
                    <td className="px-5 py-2.5 text-slate-500">{formatDate(tx.createdAt)}</td>
                    <td className="px-5 py-2.5 font-medium">
                      {products.find((p) => p.id === tx.productId)?.name}
                    </td>
                    <td className="px-5 py-2.5">
                      <StatusBadge status={tx.transactionType} />
                    </td>
                    <td className="px-5 py-2.5 font-bold tabular-nums">
                      {tx.quantityDelta > 0 ? `+${tx.quantityDelta}` : tx.quantityDelta}
                    </td>
                    <td className="px-5 py-2.5 tabular-nums">{tx.balanceAfter}</td>
                    <td className="px-5 py-2.5 font-mono-code">{tx.referenceCode}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === "DELIVERIES" && (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs font-semibold text-slate-500 uppercase">
              <tr>
                <th className="px-5 py-3">Delivery #</th>
                <th className="px-5 py-3">Customer</th>
                <th className="px-5 py-3">Driver</th>
                <th className="px-5 py-3">Delivered Full</th>
                <th className="px-5 py-3">Returned Empty</th>
                <th className="px-5 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredDeliveries.map((d) => (
                <tr key={d.id}>
                  <td className="px-5 py-3 font-mono-code text-xs font-semibold">
                    {d.deliveryNumber}
                  </td>
                  <td className="px-5 py-3">
                    {customers.find((c) => c.id === d.customerId)?.businessName}
                  </td>
                  <td className="px-5 py-3 text-xs">
                    {users.find((u) => u.id === d.assignedTo)?.name}
                  </td>
                  <td className="px-5 py-3 font-semibold text-emerald-700 tabular-nums">
                    {d.items.reduce((s, i) => s + i.deliveredFullQty, 0)}
                  </td>
                  <td className="px-5 py-3 font-semibold text-amber-700 tabular-nums">
                    {d.items.reduce((s, i) => s + i.returnedEmptyQty, 0)}
                  </td>
                  <td className="px-5 py-3">
                    <StatusBadge status={d.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === "OUTSTANDING" && (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
          <div className="border-b border-slate-200 px-5 py-4 text-sm font-semibold text-rose-700">
            Total Outstanding Receivables:{" "}
            {formatCurrency(outstandingInvoices.reduce((s, i) => s + i.outstandingBalance, 0))}
          </div>
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs font-semibold text-slate-500 uppercase">
              <tr>
                <th className="px-5 py-3">Invoice #</th>
                <th className="px-5 py-3">Customer</th>
                <th className="px-5 py-3">Due Date</th>
                <th className="px-5 py-3">Total</th>
                <th className="px-5 py-3">Paid</th>
                <th className="px-5 py-3">Outstanding</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {outstandingInvoices.map((i) => (
                <tr key={i.id}>
                  <td className="px-5 py-3 font-mono-code text-xs font-semibold">
                    {i.invoiceNumber}
                  </td>
                  <td className="px-5 py-3 font-medium">
                    {customers.find((c) => c.id === i.customerId)?.businessName}
                  </td>
                  <td className="px-5 py-3 text-xs text-slate-500">{formatDate(i.dueDate)}</td>
                  <td className="px-5 py-3 tabular-nums">{formatCurrency(i.totalAmount)}</td>
                  <td className="px-5 py-3 text-emerald-700 tabular-nums">
                    {formatCurrency(i.paidAmount)}
                  </td>
                  <td className="px-5 py-3 font-bold text-rose-700 tabular-nums">
                    {formatCurrency(i.outstandingBalance)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
