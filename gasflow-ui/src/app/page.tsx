"use client";

import React, { useMemo } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  Boxes,
  Building2,
  ClipboardList,
  Cylinder,
  IndianRupee,
  PackageCheck,
  ShoppingBag,
  Truck,
} from "lucide-react";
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
import { formatCurrency, formatDateTime, formatNumber, todayIsoDate } from "@/lib/format";
import { PageHeader } from "@/components/ui/PageHelpers";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { hasPermission } from "@/lib/rbac";

export default function DashboardPage() {
  const {
    currentUser,
    customers,
    products,
    inventory,
    orders,
    deliveries,
    invoices,
    purchases,
    transactions,
  } = useGasFlow();

  const stats = useMemo(() => {
    const activeCustomers = customers.filter((c) => c.isActive).length;
    const totalFullOnHand = inventory.reduce((s, i) => s + i.fullOnHand, 0);
    const totalFullReserved = inventory.reduce((s, i) => s + i.fullReserved, 0);
    const totalFullAvailable = Math.max(0, totalFullOnHand - totalFullReserved);
    const totalEmpty = inventory.reduce((s, i) => s + i.emptyOnHand, 0);
    const today = todayIsoDate();
    const todaysOrders = orders.filter((o) => o.createdAt.slice(0, 10) === today).length;
    const pendingDeliveries = deliveries.filter(
      (d) => d.status === "ASSIGNED" || d.status === "DISPATCHED"
    ).length;
    const openInvoices = invoices.filter(
      (i) => i.status === "UNPAID" || i.status === "PARTIALLY_PAID"
    );
    const totalOutstanding = openInvoices.reduce((s, i) => s + i.outstandingBalance, 0);
    const lowStockItems = inventory.filter(
      (i) => i.fullOnHand - i.fullReserved <= i.lowStockThreshold
    );
    const draftPurchases = purchases.filter((p) => p.status === "DRAFT").length;
    const unassignedConfirmed = orders.filter((o) => o.status === "CONFIRMED").length;

    return {
      activeCustomers,
      totalFullOnHand,
      totalFullReserved,
      totalFullAvailable,
      totalEmpty,
      todaysOrders,
      pendingDeliveries,
      totalOutstanding,
      openInvoiceCount: openInvoices.length,
      lowStockItems,
      draftPurchases,
      unassignedConfirmed,
    };
  }, [customers, inventory, orders, deliveries, invoices, purchases]);

  const stockChartData = useMemo(() => {
    return products
      .filter((p) => p.isActive)
      .map((p) => {
        const inv = inventory.find((i) => i.productId === p.id);
        const fullOnHand = inv?.fullOnHand ?? 0;
        const fullReserved = inv?.fullReserved ?? 0;
        return {
          name: `${p.capacityKg}kg`,
          Available: Math.max(0, fullOnHand - fullReserved),
          Reserved: fullReserved,
          Empty: inv?.emptyOnHand ?? 0,
        };
      });
  }, [products, inventory]);

  const recentOrders = useMemo(() => orders.slice(0, 6), [orders]);
  const recentTxs = useMemo(() => transactions.slice(0, 6), [transactions]);

  if (!currentUser) return null;

  // Focused mobile-friendly view for Delivery Person
  if (currentUser.role === "DELIVERY") {
    const myQueue = deliveries.filter(
      (d) =>
        d.assignedTo === currentUser.id &&
        (d.status === "ASSIGNED" || d.status === "DISPATCHED")
    );
    const completedCount = deliveries.filter(
      (d) =>
        d.assignedTo === currentUser.id &&
        (d.status === "DELIVERED" || d.status === "PARTIAL")
    ).length;

    return (
      <div className="space-y-6">
        <PageHeader
          title={`Welcome, ${currentUser.name.split(" ")[0]}`}
          description="Your assigned commercial LPG deliveries and return summary."
          actions={
            <Link
              href="/deliveries"
              className="inline-flex items-center gap-2 rounded-xl bg-teal-700 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-teal-800"
            >
              Open Delivery Queue
              <ArrowRight className="h-4 w-4" />
            </Link>
          }
        />

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="text-xs font-semibold text-slate-500 uppercase">Active Assigned</div>
            <div className="mt-2 text-3xl font-bold text-slate-900 tabular-nums">
              {myQueue.length}
            </div>
            <p className="mt-1 text-xs text-slate-500">Ready for dispatch or completion</p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="text-xs font-semibold text-slate-500 uppercase">Completed Runs</div>
            <div className="mt-2 text-3xl font-bold text-emerald-700 tabular-nums">
              {completedCount}
            </div>
            <p className="mt-1 text-xs text-slate-500">Full &amp; empty returns reconciled</p>
          </div>
        </div>

        <div className="space-y-3">
          <h2 className="text-sm font-semibold text-slate-800">Active Delivery Queue</h2>
          {myQueue.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500">
              No active deliveries assigned right now.
            </div>
          ) : (
            myQueue.map((del) => {
              const cust = customers.find((c) => c.id === del.customerId);
              return (
                <Link
                  key={del.id}
                  href="/deliveries"
                  className="block rounded-2xl border border-slate-200 bg-white p-4 shadow-xs transition hover:border-teal-400"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-mono-code text-xs font-semibold text-teal-700">
                        {del.deliveryNumber}
                      </div>
                      <div className="mt-0.5 font-semibold text-slate-900">
                        {cust?.businessName}
                      </div>
                      <div className="mt-1 text-xs text-slate-500">{cust?.deliveryAddress}</div>
                    </div>
                    <StatusBadge status={del.status} />
                  </div>
                </Link>
              );
            })
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Operations Dashboard"
        description="Real-time cylinder stock, commercial orders, deliveries, and outstanding receivables."
        actions={
          <>
            {hasPermission(currentUser.role, "create:purchases") && (
              <Link
                href="/purchases?new=1"
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <ShoppingBag className="h-4 w-4 text-teal-700" />
                Record Go Gas Purchase
              </Link>
            )}
            {hasPermission(currentUser.role, "create:orders") && (
              <Link
                href="/orders?new=1"
                className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-teal-800"
              >
                <ClipboardList className="h-4 w-4" />
                Create Customer Order
              </Link>
            )}
          </>
        }
      />

      {/* Actionable Operational Alerts */}
      {(stats.lowStockItems.length > 0 ||
        stats.unassignedConfirmed > 0 ||
        stats.draftPurchases > 0) && (
        <div className="grid gap-3 md:grid-cols-3">
          {stats.lowStockItems.length > 0 && (
            <Link
              href="/inventory"
              className="flex items-center justify-between rounded-xl border border-amber-200 bg-amber-50/80 px-4 py-3 text-xs transition hover:bg-amber-100/70"
            >
              <div className="flex items-center gap-2.5">
                <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
                <div>
                  <div className="font-semibold text-amber-900">
                    {stats.lowStockItems.length} Low Full-Stock Alert
                  </div>
                  <div className="text-amber-700">Available stock near threshold</div>
                </div>
              </div>
              <ArrowRight className="h-4 w-4 text-amber-700" />
            </Link>
          )}
          {stats.unassignedConfirmed > 0 && (
            <Link
              href="/deliveries"
              className="flex items-center justify-between rounded-xl border border-sky-200 bg-sky-50/80 px-4 py-3 text-xs transition hover:bg-sky-100/70"
            >
              <div className="flex items-center gap-2.5">
                <Truck className="h-4 w-4 shrink-0 text-sky-600" />
                <div>
                  <div className="font-semibold text-sky-900">
                    {stats.unassignedConfirmed} Confirmed Order(s) Awaiting Driver
                  </div>
                  <div className="text-sky-700">Assign delivery personnel</div>
                </div>
              </div>
              <ArrowRight className="h-4 w-4 text-sky-700" />
            </Link>
          )}
          {stats.draftPurchases > 0 && (
            <Link
              href="/purchases"
              className="flex items-center justify-between rounded-xl border border-teal-200 bg-teal-50/80 px-4 py-3 text-xs transition hover:bg-teal-100/70"
            >
              <div className="flex items-center gap-2.5">
                <PackageCheck className="h-4 w-4 shrink-0 text-teal-700" />
                <div>
                  <div className="font-semibold text-teal-900">
                    {stats.draftPurchases} Draft Purchase Awaiting Confirmation
                  </div>
                  <div className="text-teal-700">Confirm to ingest full cylinders</div>
                </div>
              </div>
              <ArrowRight className="h-4 w-4 text-teal-700" />
            </Link>
          )}
        </div>
      )}

      {/* 6 KPI Summary Cards (FR-DASH-01) */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <Link
          href="/customers"
          className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs transition hover:border-teal-300"
        >
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Active Customers</span>
            <Building2 className="h-4 w-4 text-teal-700" />
          </div>
          <div className="mt-2.5 text-2xl font-bold text-slate-900 tabular-nums">
            {formatNumber(stats.activeCustomers)}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            {customers.length} total accounts
          </div>
        </Link>

        <Link
          href="/inventory"
          className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs transition hover:border-teal-300"
        >
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Full Cylinders</span>
            <Cylinder className="h-4 w-4 text-teal-700" />
          </div>
          <div className="mt-2.5 text-2xl font-bold text-teal-800 tabular-nums">
            {formatNumber(stats.totalFullOnHand)}
          </div>
          <div className="mt-1 text-[11px] text-slate-500 tabular-nums">
            {stats.totalFullAvailable} avail · {stats.totalFullReserved} reserved
          </div>
        </Link>

        <Link
          href="/inventory"
          className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs transition hover:border-teal-300"
        >
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Empty Cylinders</span>
            <Boxes className="h-4 w-4 text-amber-600" />
          </div>
          <div className="mt-2.5 text-2xl font-bold text-amber-700 tabular-nums">
            {formatNumber(stats.totalEmpty)}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">Ready for Go Gas return</div>
        </Link>

        <Link
          href="/orders"
          className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs transition hover:border-teal-300"
        >
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Today&apos;s Orders</span>
            <ClipboardList className="h-4 w-4 text-sky-600" />
          </div>
          <div className="mt-2.5 text-2xl font-bold text-slate-900 tabular-nums">
            {formatNumber(stats.todaysOrders)}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            {orders.filter((o) => o.status === "PENDING").length} pending confirmation
          </div>
        </Link>

        <Link
          href="/deliveries"
          className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs transition hover:border-teal-300"
        >
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Pending Deliveries</span>
            <Truck className="h-4 w-4 text-indigo-600" />
          </div>
          <div className="mt-2.5 text-2xl font-bold text-slate-900 tabular-nums">
            {formatNumber(stats.pendingDeliveries)}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">Assigned or dispatched</div>
        </Link>

        <Link
          href="/invoices"
          className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs transition hover:border-teal-300"
        >
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Outstanding</span>
            <IndianRupee className="h-4 w-4 text-rose-600" />
          </div>
          <div className="mt-2.5 text-2xl font-bold text-rose-700 tabular-nums">
            {formatCurrency(stats.totalOutstanding)}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            {stats.openInvoiceCount} open invoice(s)
          </div>
        </Link>
      </div>

      {/* Chart + Recent Activity */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-7">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Cylinder Stock Balance by Type
              </h2>
              <p className="text-xs text-slate-500">
                Full Available vs. Reserved vs. Empty On-Hand across commercial SKUs
              </p>
            </div>
            <Link
              href="/inventory"
              className="text-xs font-semibold text-teal-700 hover:text-teal-800"
            >
              Manage Stock →
            </Link>
          </div>
          <div className="mt-4 h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={stockChartData} barGap={6}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 12, fill: "#475569" }} />
                <YAxis tick={{ fontSize: 12, fill: "#475569" }} />
                <Tooltip
                  contentStyle={{
                    borderRadius: "12px",
                    borderColor: "#e2e8f0",
                    fontSize: "12px",
                  }}
                />
                <Legend wrapperStyle={{ fontSize: "12px" }} />
                <Bar dataKey="Available" fill="#0d9488" radius={[6, 6, 0, 0]} />
                <Bar dataKey="Reserved" fill="#0284c7" radius={[6, 6, 0, 0]} />
                <Bar dataKey="Empty" fill="#f59e0b" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-5">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Recent Inventory Ledger
              </h2>
              <p className="text-xs text-slate-500">Immutable stock movement trail</p>
            </div>
            <Link
              href="/inventory"
              className="text-xs font-semibold text-teal-700 hover:text-teal-800"
            >
              Full Audit →
            </Link>
          </div>
          <div className="mt-4 divide-y divide-slate-100">
            {recentTxs.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-400">
                No stock movements yet. Record a Go Gas purchase to initialize inventory.
              </div>
            ) : (
              recentTxs.map((tx) => {
                const prod = products.find((p) => p.id === tx.productId);
                return (
                  <div key={tx.id} className="flex items-center justify-between gap-3 py-2.5">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <StatusBadge status={tx.transactionType} />
                        <span className="truncate text-xs font-semibold text-slate-800">
                          {prod?.capacityKg}kg ({tx.condition})
                        </span>
                      </div>
                      <p className="mt-0.5 truncate text-[11px] text-slate-500">
                        {tx.referenceCode} · {tx.notes}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <div
                        className={`text-xs font-bold tabular-nums ${
                          tx.quantityDelta >= 0 ? "text-emerald-700" : "text-rose-700"
                        }`}
                      >
                        {tx.quantityDelta > 0 ? `+${tx.quantityDelta}` : tx.quantityDelta}
                      </div>
                      <div className="text-[10px] text-slate-400">Bal: {tx.balanceAfter}</div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* Recent Orders Table */}
      <div className="rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">Recent Customer Orders</h2>
            <p className="text-xs text-slate-500">Latest commercial LPG orders and status</p>
          </div>
          <Link
            href="/orders"
            className="text-xs font-semibold text-teal-700 hover:text-teal-800"
          >
            View All Orders →
          </Link>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs font-semibold text-slate-500 uppercase">
              <tr>
                <th className="px-5 py-3">Order</th>
                <th className="px-5 py-3">Customer</th>
                <th className="px-5 py-3">Cylinders</th>
                <th className="px-5 py-3">Total</th>
                <th className="px-5 py-3">Status</th>
                <th className="px-5 py-3">Created</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {recentOrders.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-5 py-8 text-center text-xs text-slate-400">
                    No customer orders placed yet. Click &quot;New Order&quot; in Orders to get started.
                  </td>
                </tr>
              ) : (
                recentOrders.map((ord) => {
                  const cust = customers.find((c) => c.id === ord.customerId);
                  const summary = ord.items
                    .map((it) => {
                      const p = products.find((pr) => pr.id === it.productId);
                      return `${it.quantity}× ${p?.capacityKg ?? ""}kg`;
                    })
                    .join(", ");
                  return (
                    <tr key={ord.id} className="hover:bg-slate-50/70">
                      <td className="px-5 py-3.5 font-mono-code text-xs font-semibold text-teal-800">
                        {ord.orderNumber}
                      </td>
                      <td className="px-5 py-3.5">
                        <div className="font-medium text-slate-900">{cust?.businessName}</div>
                        <div className="text-xs text-slate-500">{cust?.contactPerson}</div>
                      </td>
                      <td className="px-5 py-3.5 text-xs text-slate-600 tabular-nums">{summary}</td>
                      <td className="px-5 py-3.5 font-semibold text-slate-900 tabular-nums">
                        {formatCurrency(ord.totalAmount)}
                      </td>
                      <td className="px-5 py-3.5">
                        <StatusBadge status={ord.status} />
                      </td>
                      <td className="px-5 py-3.5 text-xs text-slate-500">
                        {formatDateTime(ord.createdAt)}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
