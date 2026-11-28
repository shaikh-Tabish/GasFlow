"use client";

import React, { useState } from "react";
import { Plus, Power, ShieldCheck } from "lucide-react";
import { useGasFlow } from "@/context/GasFlowContext";
import { canAccessModule, ROLE_META } from "@/lib/rbac";
import { UserRole } from "@/types/gasflow";
import { PageHeader, RestrictedView } from "@/components/ui/PageHelpers";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { Modal } from "@/components/ui/Modal";

export default function UsersPage() {
  const { currentUser, users, createUser, updateUser, pushToast } = useGasFlow();
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({
    name: "",
    email: "",
    phone: "",
    role: "STAFF" as UserRole,
  });

  if (!currentUser) return null;
  if (!canAccessModule(currentUser.role, "users")) {
    return <RestrictedView moduleName="User & Role Management" />;
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const res = createUser(form);
    if (!res.ok) {
      pushToast({ type: "error", title: "Could not create user", description: res.error });
      return;
    }
    setModalOpen(false);
    setForm({ name: "", email: "", phone: "", role: "STAFF" });
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Users & Role-Based Access"
        description="Manage Admin, Staff/Manager, and Delivery Person accounts and inspect RBAC permissions."
        actions={
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-teal-800"
          >
            <Plus className="h-4 w-4" />
            Add User Account
          </button>
        }
      />

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs font-semibold text-slate-500 uppercase">
              <tr>
                <th className="px-5 py-3">User</th>
                <th className="px-5 py-3">Phone</th>
                <th className="px-5 py-3">Role</th>
                <th className="px-5 py-3">Status</th>
                <th className="px-5 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {users.map((u) => (
                <tr key={u.id} className="hover:bg-slate-50/70">
                  <td className="px-5 py-3.5">
                    <div className="font-semibold text-slate-900">{u.name}</div>
                    <div className="text-xs text-slate-500">{u.email}</div>
                  </td>
                  <td className="px-5 py-3.5 text-xs text-slate-600">{u.phone}</td>
                  <td className="px-5 py-3.5">
                    <select
                      value={u.role}
                      disabled={u.id === currentUser.id}
                      onChange={(e) =>
                        updateUser(u.id, { role: e.target.value as UserRole })
                      }
                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-800 disabled:bg-slate-100"
                    >
                      <option value="ADMIN">Admin / Owner</option>
                      <option value="STAFF">Staff / Manager</option>
                      <option value="DELIVERY">Delivery Person</option>
                    </select>
                  </td>
                  <td className="px-5 py-3.5">
                    <StatusBadge status={u.isActive ? "ACTIVE" : "INACTIVE"} />
                  </td>
                  <td className="px-5 py-3.5 text-right">
                    <button
                      type="button"
                      disabled={u.id === currentUser.id}
                      onClick={() => {
                        const res = updateUser(u.id, { isActive: !u.isActive });
                        if (!res.ok) {
                          pushToast({
                            type: "error",
                            title: "Blocked",
                            description: res.error,
                          });
                        }
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                    >
                      <Power className="h-3.5 w-3.5" />
                      {u.isActive ? "Deactivate" : "Reactivate"}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* RBAC Matrix Reference (SRS Section 2.2) */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
          <ShieldCheck className="h-4 w-4 text-teal-700" />
          RBAC Permission Matrix (SRS §2.2)
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          {(["ADMIN", "STAFF", "DELIVERY"] as const).map((role) => (
            <div key={role} className="rounded-xl border border-slate-200 bg-slate-50 p-4">
              <span
                className={`inline-block rounded-full border px-2.5 py-0.5 text-xs font-semibold ${ROLE_META[role].badgeClass}`}
              >
                {ROLE_META[role].label}
              </span>
              <p className="mt-2 text-xs leading-relaxed text-slate-600">
                {ROLE_META[role].description}
              </p>
            </div>
          ))}
        </div>
      </div>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Create GasFlow User"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Full Name *</label>
            <input
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Email *</label>
              <input
                type="email"
                required
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Phone</label>
              <input
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Role</label>
            <select
              value={form.role}
              onChange={(e) => setForm({ ...form, role: e.target.value as UserRole })}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="ADMIN">Admin / Owner</option>
              <option value="STAFF">Staff / Manager</option>
              <option value="DELIVERY">Delivery Person</option>
            </select>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-xl bg-teal-700 px-4 py-2 text-xs font-semibold text-white"
            >
              Create User
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
