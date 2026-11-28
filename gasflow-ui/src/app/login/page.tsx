"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Flame, Lock, Mail, ShieldCheck, Truck, UserCog } from "lucide-react";
import { useGasFlow } from "@/context/GasFlowContext";
import { ROLE_META } from "@/lib/rbac";

export default function LoginPage() {
  const router = useRouter();
  const { users, loginWithEmail, loginAsUser } = useGasFlow();
  const [email, setEmail] = useState("admin@gasflow.in");
  const [password, setPassword] = useState("gasflow123");
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const res = loginWithEmail(email);
    if (!res.ok) {
      setError(res.error ?? "Authentication failed.");
      return;
    }
    if (res.data?.role === "DELIVERY") {
      router.push("/deliveries");
    } else {
      router.push("/");
    }
  };

  const quickLogin = (userId: string, role: string) => {
    loginAsUser(userId);
    router.push(role === "DELIVERY" ? "/deliveries" : "/");
  };

  return (
    <div className="flex min-h-screen flex-col lg:flex-row">
      {/* Left Brand / Context Panel */}
      <div className="flex flex-col justify-between bg-[#0F3D4C] p-8 text-white lg:w-[44%] lg:p-12">
        <div>
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-teal-400/20 text-teal-300 ring-1 ring-teal-300/30">
              <Flame className="h-6 w-6" />
            </div>
            <div>
              <div className="text-xl font-bold tracking-tight">GasFlow</div>
              <div className="text-xs text-teal-200/80">
                Commercial LPG Cylinder Supply Management
              </div>
            </div>
          </div>

          <h1 className="mt-10 text-3xl font-bold tracking-tight sm:text-4xl">
            Every full &amp; empty cylinder, accounted for.
          </h1>
          <p className="mt-4 max-w-md text-sm leading-relaxed text-teal-100/85">
            Centralize Go Gas purchases, dual-state cylinder stock, restaurant &amp; hotel orders,
            delivery dispatches, empty returns, and invoice collections in one operational cockpit.
          </p>

          <div className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-1">
            {[
              "Atomic full-cylinder reservation & non-negative guardrails",
              "Immutable inventory transaction audit trail",
              "Mobile-ready delivery tracking & empty return reconciliation",
              "Partial payments & real-time customer receivable balances",
            ].map((item) => (
              <div
                key={item}
                className="flex items-start gap-2.5 rounded-xl bg-white/10 px-3.5 py-2.5 text-xs text-teal-50"
              >
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-teal-300" />
                <span>{item}</span>
              </div>
            ))}
          </div>
        </div>

        <p className="mt-8 text-xs text-teal-200/65">
          GasFlow MVP v1.0 · Role-Based Access Control (Admin, Staff, Delivery)
        </p>
      </div>

      {/* Right Sign-In Form + Role Quick Switch */}
      <div className="flex flex-1 items-center justify-center p-6 sm:p-12">
        <div className="w-full max-w-md space-y-6">
          <div>
            <h2 className="text-2xl font-bold text-slate-900">Sign in to GasFlow</h2>
            <p className="mt-1 text-sm text-slate-500">
              Enter your GasFlow credentials to access the operational cockpit.
            </p>
          </div>

          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                Work Email
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  placeholder="name@gasflow.in"
                  className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pr-4 pl-10 text-sm text-slate-900 focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                Password
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pr-4 pl-10 text-sm text-slate-900 focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20 focus:outline-none"
                />
              </div>
            </div>

            <button
              type="submit"
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-teal-800"
            >
              Sign In
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>

          <div className="border-t border-slate-200 pt-5">
            <div className="mb-3 text-xs font-semibold tracking-wider text-slate-400 uppercase">
              Quick Sign-In
            </div>
            <div className="grid gap-2.5">
              {users
                .filter((u) => u.isActive)
                .map((u) => {
                  const Icon =
                    u.role === "ADMIN" ? ShieldCheck : u.role === "STAFF" ? UserCog : Truck;
                  return (
                    <button
                      key={u.id}
                      type="button"
                      onClick={() => quickLogin(u.id, u.role)}
                      className="flex items-center justify-between rounded-xl border border-slate-200 bg-white p-3 text-left transition hover:border-teal-500 hover:bg-teal-50/40"
                    >
                      <div className="flex items-center gap-3">
                        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-teal-50 text-teal-800">
                          <Icon className="h-4 w-4" />
                        </div>
                        <div>
                          <div className="text-sm font-semibold text-slate-900">{u.name}</div>
                          <div className="text-xs text-slate-500">
                            {ROLE_META[u.role].label} · {u.email}
                          </div>
                        </div>
                      </div>
                      <ArrowRight className="h-4 w-4 text-slate-400" />
                    </button>
                  );
                })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
