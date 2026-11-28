"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BarChart3,
  Boxes,
  Building2,
  ChevronDown,
  ClipboardList,
  Flame,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  Plus,
  Receipt,
  RotateCcw,
  ShieldCheck,
  ShoppingBag,
  Truck,
  Users,
  X,
} from "lucide-react";
import { useGasFlow } from "@/context/GasFlowContext";
import { canAccessModule, hasPermission, ModuleKey, ROLE_META } from "@/lib/rbac";
import { ToastContainer } from "@/components/ui/ToastContainer";

interface NavItem {
  key: ModuleKey;
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  group: "Overview" | "Operations" | "Supply & Stock" | "Finance" | "Admin";
}

const NAV_ITEMS: NavItem[] = [
  { key: "dashboard", label: "Dashboard", href: "/", icon: LayoutDashboard, group: "Overview" },
  { key: "orders", label: "Orders", href: "/orders", icon: ClipboardList, group: "Operations" },
  { key: "deliveries", label: "Deliveries", href: "/deliveries", icon: Truck, group: "Operations" },
  { key: "customers", label: "Customers", href: "/customers", icon: Building2, group: "Operations" },
  {
    key: "inventory",
    label: "Inventory",
    href: "/inventory",
    icon: Boxes,
    group: "Supply & Stock",
  },
  {
    key: "purchases",
    label: "Purchases & Go Gas",
    href: "/purchases",
    icon: ShoppingBag,
    group: "Supply & Stock",
  },
  { key: "products", label: "Cylinders", href: "/products", icon: Package, group: "Supply & Stock" },
  {
    key: "invoices",
    label: "Invoices & Payments",
    href: "/invoices",
    icon: Receipt,
    group: "Finance",
  },
  { key: "reports", label: "Reports", href: "/reports", icon: BarChart3, group: "Finance" },
  { key: "users", label: "Users & Roles", href: "/users", icon: Users, group: "Admin" },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { currentUser, users, loginAsUser, logout, resetDemoData, orders, deliveries } =
    useGasFlow();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [roleMenuOpen, setRoleMenuOpen] = useState(false);

  const visibleNav = useMemo(() => {
    if (!currentUser) return [];
    return NAV_ITEMS.filter((item) => canAccessModule(currentUser.role, item.key));
  }, [currentUser]);

  const pendingBadgeCount = useMemo(() => {
    return orders.filter((o) => o.status === "PENDING" || o.status === "CONFIRMED").length;
  }, [orders]);

  const activeDeliveryCount = useMemo(() => {
    if (!currentUser) return 0;
    if (currentUser.role === "DELIVERY") {
      return deliveries.filter(
        (d) =>
          d.assignedTo === currentUser.id &&
          (d.status === "ASSIGNED" || d.status === "DISPATCHED")
      ).length;
    }
    return deliveries.filter((d) => d.status === "ASSIGNED" || d.status === "DISPATCHED").length;
  }, [deliveries, currentUser]);

  // If on /login or signed out, render clean auth view
  if (pathname === "/login" || !currentUser) {
    return (
      <div className="min-h-screen bg-slate-50">
        {children}
        <ToastContainer />
      </div>
    );
  }

  const roleInfo = ROLE_META[currentUser.role];
  const groups: NavItem["group"][] = ["Overview", "Operations", "Supply & Stock", "Finance", "Admin"];

  const mobileBottomItems = visibleNav.slice(0, 4);

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-900">
      {/* Desktop Sidebar */}
      <aside className="no-print hidden w-64 shrink-0 flex-col border-r border-slate-200 bg-[#0F3D4C] text-slate-100 lg:flex">
        <div className="flex h-16 items-center gap-3 border-b border-white/10 px-5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-400/20 text-teal-300 ring-1 ring-teal-300/30">
            <Flame className="h-5 w-5" />
          </div>
          <div>
            <div className="text-base font-bold tracking-tight text-white">GasFlow</div>
            <div className="text-[11px] text-teal-200/80">Commercial LPG Supply</div>
          </div>
        </div>

        <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
          {groups.map((group) => {
            const items = visibleNav.filter((i) => i.group === group);
            if (items.length === 0) return null;
            return (
              <div key={group}>
                <div className="px-3 pb-1.5 text-[10px] font-semibold tracking-wider text-teal-200/60 uppercase">
                  {group}
                </div>
                <div className="space-y-0.5">
                  {items.map((item) => {
                    const Icon = item.icon;
                    const active =
                      item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
                    const badge =
                      item.key === "orders" && pendingBadgeCount > 0
                        ? pendingBadgeCount
                        : item.key === "deliveries" && activeDeliveryCount > 0
                        ? activeDeliveryCount
                        : null;

                    return (
                      <Link
                        key={item.key}
                        href={item.href}
                        className={`flex items-center justify-between rounded-xl px-3 py-2.5 text-sm font-medium transition-all ${
                          active
                            ? "bg-white/15 text-white shadow-sm ring-1 ring-white/15"
                            : "text-slate-200/85 hover:bg-white/10 hover:text-white"
                        }`}
                      >
                        <span className="flex items-center gap-3">
                          <Icon className={`h-4 w-4 ${active ? "text-teal-300" : "text-teal-200/70"}`} />
                          {item.label}
                        </span>
                        {badge !== null && (
                          <span className="rounded-full bg-teal-400/20 px-2 py-0.5 text-[11px] font-semibold text-teal-200 tabular-nums">
                            {badge}
                          </span>
                        )}
                      </Link>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </nav>

        <div className="border-t border-white/10 p-3.5">
          <div className="rounded-xl bg-white/10 p-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-teal-200">
              <ShieldCheck className="h-4 w-4" />
              {roleInfo.label}
            </div>
            <p className="mt-1 text-[11px] leading-relaxed text-slate-200/75">
              {currentUser.name} · {currentUser.email}
            </p>
            <button
              type="button"
              onClick={() => {
                logout();
                router.push("/login");
              }}
              className="mt-2.5 flex w-full items-center justify-center gap-1.5 rounded-lg bg-white/10 px-3 py-1.5 text-xs font-medium text-white hover:bg-white/20"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign Out
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileNavOpen && (
        <div
          className="fixed inset-0 z-50 flex bg-slate-950/50 backdrop-blur-[1px] lg:hidden"
          onClick={(e) => {
            if (e.target === e.currentTarget) setMobileNavOpen(false);
          }}
        >
          <aside className="flex w-72 flex-col bg-[#0F3D4C] text-white shadow-2xl">
            <div className="flex h-16 items-center justify-between border-b border-white/10 px-4">
              <div className="flex items-center gap-2.5">
                <Flame className="h-5 w-5 text-teal-300" />
                <span className="font-bold">GasFlow</span>
              </div>
              <button
                type="button"
                onClick={() => setMobileNavOpen(false)}
                className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex-1 space-y-1 overflow-y-auto p-3">
              {visibleNav.map((item) => {
                const Icon = item.icon;
                const active =
                  item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
                return (
                  <Link
                    key={item.key}
                    href={item.href}
                    onClick={() => setMobileNavOpen(false)}
                    className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium ${
                      active ? "bg-white/15 text-white" : "text-slate-200 hover:bg-white/10"
                    }`}
                  >
                    <Icon className="h-4 w-4 text-teal-300" />
                    {item.label}
                  </Link>
                );
              })}
            </nav>
            <div className="border-t border-white/10 p-3">
              <button
                type="button"
                onClick={() => {
                  setMobileNavOpen(false);
                  logout();
                  router.push("/login");
                }}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-white/10 px-3 py-2 text-xs font-semibold text-white"
              >
                <LogOut className="h-4 w-4" />
                Sign Out ({currentUser.name})
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Utility Bar */}
        <header className="no-print sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-slate-200 bg-white/95 px-4 backdrop-blur sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
              aria-label="Open navigation"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex items-center gap-2 lg:hidden">
              <Flame className="h-5 w-5 text-teal-700" />
              <span className="font-bold text-slate-900">GasFlow</span>
            </div>
            <div className="hidden items-center gap-2 sm:flex">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700 ring-1 ring-emerald-200">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                Depot Online · Go Gas Synced
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            {/* Quick Create Triggers */}
            {hasPermission(currentUser.role, "create:orders") && (
              <Link
                href="/orders?new=1"
                className="hidden items-center gap-1.5 rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-teal-800 md:inline-flex"
              >
                <Plus className="h-3.5 w-3.5" />
                New Order
              </Link>
            )}
            {hasPermission(currentUser.role, "create:purchases") && (
              <Link
                href="/purchases?new=1"
                className="hidden items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 xl:inline-flex"
              >
                <Plus className="h-3.5 w-3.5" />
                Go Gas Purchase
              </Link>
            )}

            {/* Reset Data */}
            <button
              type="button"
              onClick={resetDemoData}
              title="Reset workspace to clean initial state"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Reset Data</span>
            </button>

            {/* Role / Persona Switcher for UX Verification */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setRoleMenuOpen((v) => !v)}
                className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-left transition hover:bg-slate-100"
              >
                <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#0F3D4C] text-xs font-bold text-white">
                  {currentUser.name
                    .split(" ")
                    .map((n) => n[0])
                    .join("")
                    .slice(0, 2)}
                </div>
                <div className="hidden sm:block">
                  <div className="text-xs font-semibold text-slate-900 leading-tight">
                    {currentUser.name}
                  </div>
                  <div className="text-[10px] font-medium text-teal-700">
                    {roleInfo.label}
                  </div>
                </div>
                <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
              </button>

              {roleMenuOpen && (
                <>
                  <div
                    className="fixed inset-0 z-40"
                    onClick={() => setRoleMenuOpen(false)}
                  />
                  <div className="absolute right-0 z-50 mt-2 w-72 rounded-2xl border border-slate-200 bg-white p-2 shadow-xl">
                    <div className="px-3 py-2 text-[11px] font-semibold tracking-wide text-slate-400 uppercase">
                      Switch Active User
                    </div>
                    <div className="space-y-1">
                      {users
                        .filter((u) => u.isActive)
                        .map((u) => {
                          const selected = u.id === currentUser.id;
                          return (
                            <button
                              key={u.id}
                              type="button"
                              onClick={() => {
                                loginAsUser(u.id);
                                setRoleMenuOpen(false);
                                if (u.role === "DELIVERY") {
                                  router.push("/deliveries");
                                }
                              }}
                              className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-xs transition ${
                                selected
                                  ? "bg-teal-50 text-teal-900 ring-1 ring-teal-200"
                                  : "hover:bg-slate-50"
                              }`}
                            >
                              <div>
                                <div className="font-semibold text-slate-900">{u.name}</div>
                                <div className="text-[11px] text-slate-500">{u.email}</div>
                              </div>
                              <span
                                className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                                  ROLE_META[u.role].badgeClass
                                }`}
                              >
                                {ROLE_META[u.role].shortLabel}
                              </span>
                            </button>
                          );
                        })}
                    </div>
                    <div className="mt-2 border-t border-slate-100 pt-2">
                      <button
                        type="button"
                        onClick={() => {
                          setRoleMenuOpen(false);
                          logout();
                          router.push("/login");
                        }}
                        className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium text-rose-600 hover:bg-rose-50"
                      >
                        <LogOut className="h-3.5 w-3.5" />
                        Go to Sign In Screen
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        </header>

        {/* Page Body */}
        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 pb-24 sm:px-6 lg:pb-8">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Quick Bar */}
      <nav className="no-print fixed inset-x-0 bottom-0 z-40 grid grid-cols-4 border-t border-slate-200 bg-white/95 backdrop-blur md:hidden">
        {mobileBottomItems.map((item) => {
          const Icon = item.icon;
          const active = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
          return (
            <Link
              key={item.key}
              href={item.href}
              className={`flex flex-col items-center justify-center gap-1 py-2.5 text-[11px] font-medium ${
                active ? "text-teal-700" : "text-slate-500"
              }`}
            >
              <Icon className="h-4 w-4" />
              <span className="truncate max-w-[72px]">{item.label.split(" ")[0]}</span>
            </Link>
          );
        })}
      </nav>

      <ToastContainer />
    </div>
  );
}
