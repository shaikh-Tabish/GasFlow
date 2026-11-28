"use client";

import React, { useState } from "react";
import { Cylinder, Edit3, Info, Plus, Power } from "lucide-react";
import { useGasFlow } from "@/context/GasFlowContext";
import { canAccessModule, hasPermission } from "@/lib/rbac";
import { formatCurrency } from "@/lib/format";
import { Product } from "@/types/gasflow";
import { PageHeader, RestrictedView } from "@/components/ui/PageHelpers";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { Modal } from "@/components/ui/Modal";

export default function ProductsPage() {
  const { currentUser, products, inventory, createProduct, updateProduct, pushToast } =
    useGasFlow();
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Product | null>(null);
  const [form, setForm] = useState({
    name: "",
    sku: "",
    capacityKg: "19",
    category: "Commercial Standard",
    sellingPrice: "1850",
  });

  if (!currentUser) return null;
  if (!canAccessModule(currentUser.role, "products")) {
    return <RestrictedView moduleName="Cylinder Products" />;
  }

  const canEdit = hasPermission(currentUser.role, "edit:products");

  const openNew = () => {
    setEditing(null);
    setForm({
      name: "",
      sku: "",
      capacityKg: "19",
      category: "Commercial Standard",
      sellingPrice: "1850",
    });
    setModalOpen(true);
  };

  const openEdit = (p: Product) => {
    setEditing(p);
    setForm({
      name: p.name,
      sku: p.sku,
      capacityKg: String(p.capacityKg),
      category: p.category,
      sellingPrice: String(p.sellingPrice),
    });
    setModalOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const payload = {
      name: form.name,
      sku: form.sku,
      capacityKg: Number(form.capacityKg),
      category: form.category,
      sellingPrice: Number(form.sellingPrice),
    };
    const res = editing ? updateProduct(editing.id, payload) : createProduct(payload);
    if (!res.ok) {
      pushToast({ type: "error", title: "Validation error", description: res.error });
      return;
    }
    setModalOpen(false);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Commercial Cylinders"
        description="Maintain LPG cylinder SKUs, capacities, categories, and independent selling prices."
        actions={
          canEdit && (
            <button
              type="button"
              onClick={openNew}
              className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-teal-800"
            >
              <Plus className="h-4 w-4" />
              Add Cylinder Type
            </button>
          )
        }
      />

      <div className="flex items-start gap-2.5 rounded-xl border border-sky-200 bg-sky-50/70 px-4 py-3 text-xs text-sky-900">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-sky-600" />
        <span>
          <strong>Price Snapshot Integrity:</strong> Each cylinder type holds an independent
          selling price. Updating a selling price applies only to future orders and never alters
          existing orders or issued invoices.
        </span>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {products.map((prod) => {
          const inv = inventory.find((i) => i.productId === prod.id);
          const avail = inv ? Math.max(0, inv.fullOnHand - inv.fullReserved) : 0;
          return (
            <div
              key={prod.id}
              className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
                    <Cylinder className="h-5 w-5" />
                  </div>
                  <StatusBadge status={prod.isActive ? "ACTIVE" : "INACTIVE"} />
                </div>
                <div className="mt-3 font-mono-code text-xs font-semibold text-teal-700">
                  {prod.sku} · {prod.capacityKg} kg
                </div>
                <h3 className="mt-1 text-base font-bold text-slate-900">{prod.name}</h3>
                <p className="text-xs text-slate-500">{prod.category}</p>
              </div>

              <div className="mt-4 border-t border-slate-100 pt-3">
                <div className="flex items-baseline justify-between">
                  <span className="text-xs text-slate-500">Selling Price</span>
                  <span className="text-lg font-bold text-slate-900 tabular-nums">
                    {formatCurrency(prod.sellingPrice)}
                  </span>
                </div>
                <div className="mt-1.5 flex items-center justify-between text-xs text-slate-500">
                  <span>Available Full</span>
                  <span className="font-semibold text-teal-700 tabular-nums">{avail} units</span>
                </div>
                {canEdit && (
                  <div className="mt-3 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => openEdit(prod)}
                      className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-200 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => updateProduct(prod.id, { isActive: !prod.isActive })}
                      className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-50"
                      title={prod.isActive ? "Deactivate SKU" : "Activate SKU"}
                    >
                      <Power className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? "Edit Cylinder Product" : "Add Cylinder Product"}
        subtitle="Price changes apply prospectively to new orders only."
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Product Name *
            </label>
            <input
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="e.g., 19 kg Commercial LPG"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">SKU *</label>
              <input
                required
                value={form.sku}
                onChange={(e) => setForm({ ...form, sku: e.target.value })}
                placeholder="CYL-19KG"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-mono-code uppercase"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Capacity (kg) *
              </label>
              <input
                required
                type="number"
                step="0.5"
                min="1"
                value={form.capacityKg}
                onChange={(e) => setForm({ ...form, capacityKg: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Category</label>
              <input
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Unit Selling Price (₹) *
              </label>
              <input
                required
                type="number"
                min="1"
                value={form.sellingPrice}
                onChange={(e) => setForm({ ...form, sellingPrice: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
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
              className="rounded-xl bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800"
            >
              {editing ? "Update Cylinder" : "Create Cylinder"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
