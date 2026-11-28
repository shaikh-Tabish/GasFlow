import { UserRole } from '@prisma/client';

export type PermissionAction =
  | 'view:dashboard'
  | 'view:customers' | 'edit:customers' | 'delete:customers'
  | 'view:products' | 'edit:products'
  | 'view:inventory' | 'adjust:inventory'
  | 'view:purchases' | 'create:purchases' | 'confirm:purchases'
  | 'view:orders' | 'create:orders' | 'cancel:orders'
  | 'view:deliveries' | 'assign:deliveries' | 'dispatch:deliveries' | 'complete:deliveries'
  | 'view:invoices' | 'create:invoices'
  | 'record:payments' | 'void:payments'
  | 'view:reports'
  | 'manage:users';

const ROLE_PERMISSIONS: Record<UserRole, Set<PermissionAction>> = {
  ADMIN: new Set<PermissionAction>([
    'view:dashboard', 'view:customers', 'edit:customers', 'delete:customers',
    'view:products', 'edit:products', 'view:inventory', 'adjust:inventory',
    'view:purchases', 'create:purchases', 'confirm:purchases',
    'view:orders', 'create:orders', 'cancel:orders',
    'view:deliveries', 'assign:deliveries', 'dispatch:deliveries', 'complete:deliveries',
    'view:invoices', 'create:invoices', 'record:payments', 'void:payments',
    'view:reports', 'manage:users',
  ]),
  STAFF: new Set<PermissionAction>([
    'view:dashboard', 'view:customers', 'edit:customers',
    'view:products', 'edit:products', 'view:inventory',
    'view:purchases', 'create:purchases', 'confirm:purchases',
    'view:orders', 'create:orders', 'cancel:orders',
    'view:deliveries', 'assign:deliveries', 'dispatch:deliveries', 'complete:deliveries',
    'view:invoices', 'create:invoices', 'record:payments',
    'view:reports',
  ]),
  DELIVERY: new Set<PermissionAction>([
    'view:dashboard', 'view:products',
    'view:deliveries', 'complete:deliveries',
  ]),
};

export function hasPermission(role: UserRole, action: PermissionAction): boolean {
  return ROLE_PERMISSIONS[role]?.has(action) ?? false;
}

export function requirePermission(action: PermissionAction) {
  return (role: UserRole): boolean => hasPermission(role, action);
}
