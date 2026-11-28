"use client";

import React from "react";
import { AlertCircle, CheckCircle2, Info, X } from "lucide-react";
import { useGasFlow } from "@/context/GasFlowContext";

export function ToastContainer() {
  const { toasts, dismissToast } = useGasFlow();

  if (toasts.length === 0) return null;

  return (
    <div className="pointer-events-none fixed right-4 bottom-20 z-50 flex w-full max-w-sm flex-col gap-2.5 sm:bottom-5">
      {toasts.map((toast) => {
        const icon =
          toast.type === "success" ? (
            <CheckCircle2 className="h-5 w-5 text-emerald-600" />
          ) : toast.type === "error" ? (
            <AlertCircle className="h-5 w-5 text-rose-600" />
          ) : (
            <Info className="h-5 w-5 text-sky-600" />
          );

        const border =
          toast.type === "success"
            ? "border-emerald-200 bg-white"
            : toast.type === "error"
            ? "border-rose-200 bg-rose-50/95"
            : "border-slate-200 bg-white";

        return (
          <div
            key={toast.id}
            className={`pointer-events-auto flex items-start gap-3 rounded-xl border p-3.5 shadow-lg transition-all ${border}`}
          >
            <div className="mt-0.5 shrink-0">{icon}</div>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-slate-900">{toast.title}</p>
              {toast.description && (
                <p className="mt-0.5 text-xs text-slate-600">{toast.description}</p>
              )}
            </div>
            <button
              type="button"
              onClick={() => dismissToast(toast.id)}
              className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
