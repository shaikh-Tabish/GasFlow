import { UserRole } from "@/types/gasflow";

export type ModuleKey =
  | "dashboard"
  | "customers"
  | "products"
  | "inventory"
  | "purchases"
  | "orders"
  | "deliveries"
  | "invoices"
  | "reports"
  | "users";

export type PermissionAction =
  | "view:dashboard"
  | "view:customers"
  | "edit:customers"
  | "delete:customers"
  | "view:products"
  | "edit:products"
  | "view:inventory"
  | "adjust:inventory"
  | "view:purchases"
  | "create:purchases"
  | "confirm:purchases"
  | "view:orders"
  | "create:orders"
  | "cancel:orders"
  | "view:deliveries"
  | "assign:deliveries"
  | "dispatch:deliveries"
  | "complete:deliveries"
  | "view:invoices"
  | "create:invoices"
  | "record:payments"
  | "void:payments"
  | "view:reports"
  | "manage:users";

const ROLE_PERMISSIONS: Record<UserRole, Set<PermissionAction>> = {
  ADMIN: new Set([
    "view:dashboard",
    "view:customers",
    "edit:customers",
    "delete:customers",
    "view:products",
    "edit:products",
    "view:inventory",
    "adjust:inventory",
    "view:purchases",
    "create:purchases",
    "confirm:purchases",
    "view:orders",
    "create:orders",
    "cancel:orders",
    "view:deliveries",
    "assign:deliveries",
    "dispatch:deliveries",
    "complete:deliveries",
    "view:invoices",
    "create:invoices",
    "record:payments",
    "void:payments",
    "view:reports",
    "manage:users",
  ]),
  STAFF: new Set([
    "view:dashboard",
    "view:customers",
    "edit:customers",
    "view:products",
    "edit:products",
    "view:inventory",
    "view:purchases",
    "create:purchases",
    "confirm:purchases",
    "view:orders",
    "create:orders",
    "cancel:orders",
    "view:deliveries",
    "assign:deliveries",
    "dispatch:deliveries",
    "complete:deliveries",
    "view:invoices",
    "create:invoices",
    "record:payments",
    "view:reports",
  ]),
  DELIVERY: new Set([
    "view:dashboard",
    "view:products",
    "view:deliveries",
    "complete:deliveries",
  ]),
};

export function hasPermission(role: UserRole, action: PermissionAction): boolean {
  return ROLE_PERMISSIONS[role]?.has(action) ?? false;
}

export function canAccessModule(role: UserRole, mod: ModuleKey): boolean {
  switch (mod) {
    case "dashboard":
      return hasPermission(role, "view:dashboard");
    case "customers":
      return hasPermission(role, "view:customers");
    case "products":
      return hasPermission(role, "view:products");
    case "inventory":
      return hasPermission(role, "view:inventory");
    case "purchases":
      return hasPermission(role, "view:purchases");
    case "orders":
      return hasPermission(role, "view:orders");
    case "deliveries":
      return hasPermission(role, "view:deliveries");
    case "invoices":
      return hasPermission(role, "view:invoices");
    case "reports":
      return hasPermission(role, "view:reports");
    case "users":
      return hasPermission(role, "manage:users");
    default:
      return false;
  }
}

export const ROLE_META: Record<
  UserRole,
  { label: string; shortLabel: string; description: string; badgeClass: string }
> = {
  ADMIN: {
    label: "Admin / Owner",
    shortLabel: "Admin",
    description:
      "Full control across users, manual stock adjustments, payment voids, pricing, and business analytics.",
    badgeClass: "bg-teal-950 text-teal-100 border-teal-700/40",
  },
  STAFF: {
    label: "Staff / Manager",
    shortLabel: "Staff",
    description:
      "Operational access to customers, orders, Go Gas purchases, dispatches, invoicing, and collections.",
    badgeClass: "bg-sky-50 text-sky-800 border-sky-200",
  },
  DELIVERY: {
    label: "Delivery Person",
    shortLabel: "Delivery",
    description:
      "Mobile-friendly view of assigned deliveries, customer contact details, full deliveries & empty returns.",
    badgeClass: "bg-amber-50 text-amber-800 border-amber-200",
  },
};
