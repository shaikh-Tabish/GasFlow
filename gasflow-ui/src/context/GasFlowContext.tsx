"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import {
  ActionResult,
  Customer,
  CustomerCategory,
  Delivery,
  DeliveryStatus,
  InventoryItem,
  InventoryTransaction,
  Invoice,
  InvoiceStatus,
  Order,
  Payment,
  PaymentMethod,
  Product,
  Purchase,
  StockCondition,
  Supplier,
  User,
  UserRole,
} from "@/types/gasflow";
import {
  SEED_CUSTOMERS,
  SEED_DELIVERIES,
  SEED_INVENTORY,
  SEED_INVOICES,
  SEED_ORDERS,
  SEED_PAYMENTS,
  SEED_PRODUCTS,
  SEED_PURCHASES,
  SEED_SUPPLIERS,
  SEED_TRANSACTIONS,
  SEED_USERS,
} from "@/data/seed";
import { hasPermission } from "@/lib/rbac";
import { todayIsoDate } from "@/lib/format";

export interface ToastMessage {
  id: string;
  type: "success" | "error" | "info";
  title: string;
  description?: string;
}

interface GasFlowState {
  users: User[];
  customers: Customer[];
  products: Product[];
  suppliers: Supplier[];
  purchases: Purchase[];
  inventory: InventoryItem[];
  transactions: InventoryTransaction[];
  orders: Order[];
  deliveries: Delivery[];
  invoices: Invoice[];
  payments: Payment[];
  currentUserId: string | null;
}

const STORAGE_KEY = "gasflow_production_v1";

function createInitialState(): GasFlowState {
  return {
    users: SEED_USERS,
    customers: SEED_CUSTOMERS,
    products: SEED_PRODUCTS,
    suppliers: SEED_SUPPLIERS,
    purchases: SEED_PURCHASES,
    inventory: SEED_INVENTORY,
    transactions: SEED_TRANSACTIONS,
    orders: SEED_ORDERS,
    deliveries: SEED_DELIVERIES,
    invoices: SEED_INVOICES,
    payments: SEED_PAYMENTS,
    currentUserId: "u-admin",
  };
}

interface GasFlowContextValue extends GasFlowState {
  currentUser: User | null;
  hydrated: boolean;
  toasts: ToastMessage[];
  dismissToast: (id: string) => void;
  pushToast: (toast: Omit<ToastMessage, "id">) => void;

  // Auth & Role Switching
  loginAsUser: (userId: string) => void;
  loginWithEmail: (email: string) => ActionResult<User>;
  logout: () => void;
  resetDemoData: () => void;

  // Helpers
  getCustomerOutstanding: (customerId: string) => number;
  getAvailableStock: (productId: string) => number;

  // Users (Admin)
  createUser: (input: {
    name: string;
    email: string;
    role: UserRole;
    phone: string;
  }) => ActionResult<User>;
  updateUser: (
    userId: string,
    patch: Partial<Pick<User, "name" | "email" | "role" | "phone" | "isActive">>
  ) => ActionResult;

  // Customers
  createCustomer: (input: {
    businessName: string;
    contactPerson: string;
    phone: string;
    deliveryAddress: string;
    customerType: CustomerCategory;
  }) => ActionResult<Customer>;
  updateCustomer: (
    customerId: string,
    patch: Partial<
      Pick<
        Customer,
        "businessName" | "contactPerson" | "phone" | "deliveryAddress" | "customerType" | "isActive"
      >
    >
  ) => ActionResult;
  deleteCustomerSafe: (customerId: string) => ActionResult;

  // Products
  createProduct: (input: {
    name: string;
    sku: string;
    capacityKg: number;
    category: string;
    sellingPrice: number;
  }) => ActionResult<Product>;
  updateProduct: (
    productId: string,
    patch: Partial<
      Pick<Product, "name" | "sku" | "capacityKg" | "category" | "sellingPrice" | "isActive">
    >
  ) => ActionResult;

  // Inventory
  adjustInventory: (input: {
    productId: string;
    condition: StockCondition;
    quantityDelta: number;
    notes: string;
  }) => ActionResult;

  // Suppliers & Purchases
  createSupplier: (input: {
    name: string;
    contactPerson: string;
    phone: string;
    address: string;
  }) => ActionResult<Supplier>;
  createPurchase: (input: {
    supplierId: string;
    purchaseDate: string;
    items: { productId: string; quantity: number; unitCost: number }[];
    notes?: string;
    confirmImmediately?: boolean;
  }) => ActionResult<Purchase>;
  confirmPurchase: (purchaseId: string) => ActionResult;

  // Orders
  createOrder: (input: {
    customerId: string;
    items: { productId: string; quantity: number }[];
    notes?: string;
    confirmImmediately?: boolean;
  }) => ActionResult<Order>;
  confirmOrder: (orderId: string) => ActionResult;
  cancelOrder: (orderId: string, reason: string) => ActionResult;

  // Deliveries
  assignDelivery: (input: {
    orderId: string;
    assignedTo: string;
    remarks?: string;
  }) => ActionResult<Delivery>;
  dispatchDelivery: (deliveryId: string) => ActionResult;
  completeDelivery: (input: {
    deliveryId: string;
    outcome: Extract<DeliveryStatus, "DELIVERED" | "PARTIAL" | "FAILED">;
    items: { productId: string; deliveredFullQty: number; returnedEmptyQty: number }[];
    remarks: string;
  }) => ActionResult;

  // Invoices & Payments
  createInvoiceForOrder: (orderId: string) => ActionResult<Invoice>;
  recordPayment: (input: {
    invoiceId: string;
    amount: number;
    paymentDate: string;
    method: PaymentMethod;
    referenceNo: string;
    idempotencyKey?: string;
  }) => ActionResult<Payment>;
  voidPayment: (paymentId: string, reason: string) => ActionResult;
  voidInvoice: (invoiceId: string, reason: string) => ActionResult;
}

const GasFlowContext = createContext<GasFlowContextValue | null>(null);

function makeId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export function GasFlowProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<GasFlowState>(createInitialState);
  const [hydrated, setHydrated] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as GasFlowState;
        if (parsed && Array.isArray(parsed.users) && Array.isArray(parsed.products)) {
          setState(parsed);
        }
      }
    } catch {
      // Fall back to seeded demo data
    } finally {
      setHydrated(true);
    }
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota errors
    }
  }, [state, hydrated]);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback((toast: Omit<ToastMessage, "id">) => {
    const id = makeId("toast");
    setToasts((prev) => [...prev.slice(-3), { ...toast, id }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const currentUser = useMemo(
    () => state.users.find((u) => u.id === state.currentUserId) ?? null,
    [state.users, state.currentUserId]
  );

  const loginAsUser = useCallback(
    (userId: string) => {
      const user = state.users.find((u) => u.id === userId && u.isActive);
      if (!user) {
        pushToast({ type: "error", title: "Account inactive or not found" });
        return;
      }
      setState((prev) => ({ ...prev, currentUserId: user.id }));
      pushToast({
        type: "info",
        title: `Signed in as ${user.name}`,
        description: `Active role: ${user.role}`,
      });
    },
    [state.users, pushToast]
  );

  const loginWithEmail = useCallback(
    (email: string): ActionResult<User> => {
      const normalized = email.trim().toLowerCase();
      const user = state.users.find((u) => u.email.toLowerCase() === normalized);
      if (!user) {
        return { ok: false, error: "No GasFlow user found with that email address." };
      }
      if (!user.isActive) {
        return { ok: false, error: "This user account has been deactivated by an Admin." };
      }
      setState((prev) => ({ ...prev, currentUserId: user.id }));
      return { ok: true, data: user };
    },
    [state.users]
  );

  const logout = useCallback(() => {
    setState((prev) => ({ ...prev, currentUserId: null }));
  }, []);

  const resetDemoData = useCallback(() => {
    const fresh = createInitialState();
    setState(fresh);
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(fresh));
    } catch {
      // Ignore
    }
    pushToast({
      type: "info",
      title: "Clean workspace initialized",
      description: "Clean state ready: 0 orders, 0 invoices, 0 customer balance.",
    });
  }, [pushToast]);

  const getCustomerOutstanding = useCallback(
    (customerId: string) =>
      state.invoices
        .filter((inv) => inv.customerId === customerId && inv.status !== "VOID")
        .reduce((sum, inv) => sum + inv.outstandingBalance, 0),
    [state.invoices]
  );

  const getAvailableStock = useCallback(
    (productId: string) => {
      const item = state.inventory.find((i) => i.productId === productId);
      if (!item) return 0;
      return Math.max(0, item.fullOnHand - item.fullReserved);
    },
    [state.inventory]
  );

  const createUser = useCallback(
    (input: {
      name: string;
      email: string;
      role: UserRole;
      phone: string;
    }): ActionResult<User> => {
      if (!currentUser || !hasPermission(currentUser.role, "manage:users")) {
        return { ok: false, error: "403 Forbidden: Only Admin / Owner can create users." };
      }
      const emailNorm = input.email.trim().toLowerCase();
      if (!input.name.trim() || !emailNorm) {
        return { ok: false, error: "Name and email are required." };
      }
      if (state.users.some((u) => u.email.toLowerCase() === emailNorm)) {
        return { ok: false, error: "A user with this email already exists." };
      }
      const nowIso = new Date().toISOString();
      const newUser: User = {
        id: makeId("u"),
        name: input.name.trim(),
        email: emailNorm,
        role: input.role,
        phone: input.phone.trim(),
        isActive: true,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      setState((prev) => ({ ...prev, users: [newUser, ...prev.users] }));
      pushToast({ type: "success", title: "User created", description: newUser.name });
      return { ok: true, data: newUser };
    },
    [currentUser, state.users, pushToast]
  );

  const updateUser = useCallback(
    (
      userId: string,
      patch: Partial<Pick<User, "name" | "email" | "role" | "phone" | "isActive">>
    ): ActionResult => {
      if (!currentUser || !hasPermission(currentUser.role, "manage:users")) {
        return { ok: false, error: "403 Forbidden: Only Admin / Owner can update users." };
      }
      if (userId === currentUser.id && patch.isActive === false) {
        return { ok: false, error: "You cannot deactivate your own active session account." };
      }
      setState((prev) => ({
        ...prev,
        users: prev.users.map((u) =>
          u.id === userId ? { ...u, ...patch, updatedAt: new Date().toISOString() } : u
        ),
      }));
      pushToast({ type: "success", title: "User account updated" });
      return { ok: true };
    },
    [currentUser, pushToast]
  );

  const createCustomer = useCallback(
    (input: {
      businessName: string;
      contactPerson: string;
      phone: string;
      deliveryAddress: string;
      customerType: CustomerCategory;
    }): ActionResult<Customer> => {
      if (!currentUser || !hasPermission(currentUser.role, "edit:customers")) {
        return { ok: false, error: "403 Forbidden: Insufficient permissions." };
      }
      if (!input.businessName.trim() || !input.contactPerson.trim() || !input.phone.trim()) {
        return {
          ok: false,
          error: "Business name, contact person, and phone number are required.",
        };
      }
      const nowIso = new Date().toISOString();
      const customer: Customer = {
        id: makeId("c"),
        businessName: input.businessName.trim(),
        contactPerson: input.contactPerson.trim(),
        phone: input.phone.trim(),
        deliveryAddress: input.deliveryAddress.trim(),
        customerType: input.customerType,
        isActive: true,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      setState((prev) => ({ ...prev, customers: [customer, ...prev.customers] }));
      pushToast({
        type: "success",
        title: "Customer added",
        description: customer.businessName,
      });
      return { ok: true, data: customer };
    },
    [currentUser, pushToast]
  );

  const updateCustomer = useCallback(
    (
      customerId: string,
      patch: Partial<
        Pick<
          Customer,
          | "businessName"
          | "contactPerson"
          | "phone"
          | "deliveryAddress"
          | "customerType"
          | "isActive"
        >
      >
    ): ActionResult => {
      if (!currentUser || !hasPermission(currentUser.role, "edit:customers")) {
        return { ok: false, error: "403 Forbidden: Insufficient permissions." };
      }
      setState((prev) => ({
        ...prev,
        customers: prev.customers.map((c) =>
          c.id === customerId ? { ...c, ...patch, updatedAt: new Date().toISOString() } : c
        ),
      }));
      pushToast({ type: "success", title: "Customer record updated" });
      return { ok: true };
    },
    [currentUser, pushToast]
  );

  const deleteCustomerSafe = useCallback(
    (customerId: string): ActionResult => {
      if (!currentUser || !hasPermission(currentUser.role, "delete:customers")) {
        return {
          ok: false,
          error: "403 Forbidden: Only Admin / Owner can hard-delete customer records.",
        };
      }
      const hasOrders = state.orders.some((o) => o.customerId === customerId);
      const hasDeliveries = state.deliveries.some((d) => d.customerId === customerId);
      const hasInvoices = state.invoices.some((i) => i.customerId === customerId);
      const hasPayments = state.payments.some((p) => p.customerId === customerId);
      if (hasOrders || hasDeliveries || hasInvoices || hasPayments) {
        return {
          ok: false,
          error:
            "Cannot delete customer with linked orders, deliveries, invoices, or payments. Deactivate the customer instead to preserve audit history.",
        };
      }
      setState((prev) => ({
        ...prev,
        customers: prev.customers.filter((c) => c.id !== customerId),
      }));
      pushToast({ type: "success", title: "Customer deleted" });
      return { ok: true };
    },
    [currentUser, state.orders, state.deliveries, state.invoices, state.payments, pushToast]
  );

  const createProduct = useCallback(
    (input: {
      name: string;
      sku: string;
      capacityKg: number;
      category: string;
      sellingPrice: number;
    }): ActionResult<Product> => {
      if (!currentUser || !hasPermission(currentUser.role, "edit:products")) {
        return { ok: false, error: "403 Forbidden: Insufficient permissions." };
      }
      const skuUpper = input.sku.trim().toUpperCase();
      if (!input.name.trim() || !skuUpper || input.capacityKg <= 0 || input.sellingPrice <= 0) {
        return {
          ok: false,
          error: "Provide a valid product name, unique SKU, capacity (kg), and selling price.",
        };
      }
      if (state.products.some((p) => p.sku.toUpperCase() === skuUpper)) {
        return { ok: false, error: `SKU "${skuUpper}" already exists.` };
      }
      const nowIso = new Date().toISOString();
      const product: Product = {
        id: makeId("p"),
        name: input.name.trim(),
        sku: skuUpper,
        capacityKg: Number(input.capacityKg),
        category: input.category.trim() || "Commercial",
        sellingPrice: Number(input.sellingPrice),
        isActive: true,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      const invItem: InventoryItem = {
        id: makeId("inv"),
        productId: product.id,
        fullOnHand: 0,
        fullReserved: 0,
        emptyOnHand: 0,
        lowStockThreshold: 10,
        updatedAt: nowIso,
      };
      setState((prev) => ({
        ...prev,
        products: [...prev.products, product],
        inventory: [...prev.inventory, invItem],
      }));
      pushToast({ type: "success", title: "Cylinder product added", description: product.name });
      return { ok: true, data: product };
    },
    [currentUser, state.products, pushToast]
  );

  const updateProduct = useCallback(
    (
      productId: string,
      patch: Partial<
        Pick<Product, "name" | "sku" | "capacityKg" | "category" | "sellingPrice" | "isActive">
      >
    ): ActionResult => {
      if (!currentUser || !hasPermission(currentUser.role, "edit:products")) {
        return { ok: false, error: "403 Forbidden: Insufficient permissions." };
      }
      if (patch.sellingPrice !== undefined && patch.sellingPrice <= 0) {
        return { ok: false, error: "Selling price must be greater than zero." };
      }
      setState((prev) => ({
        ...prev,
        products: prev.products.map((p) =>
          p.id === productId ? { ...p, ...patch, updatedAt: new Date().toISOString() } : p
        ),
      }));
      pushToast({
        type: "success",
        title: "Product updated",
        description:
          patch.sellingPrice !== undefined
            ? "New price applies to future orders only; historical orders remain unchanged."
            : undefined,
      });
      return { ok: true };
    },
    [currentUser, pushToast]
  );

  const adjustInventory = useCallback(
    (input: {
      productId: string;
      condition: StockCondition;
      quantityDelta: number;
      notes: string;
    }): ActionResult => {
      if (!currentUser || !hasPermission(currentUser.role, "adjust:inventory")) {
        return {
          ok: false,
          error: "403 Forbidden: Only Admin / Owner can perform manual stock adjustments.",
        };
      }
      if (!input.quantityDelta || input.quantityDelta === 0) {
        return { ok: false, error: "Adjustment quantity cannot be zero." };
      }
      if (!input.notes.trim()) {
        return { ok: false, error: "A mandatory audit reason note is required." };
      }
      const inv = state.inventory.find((i) => i.productId === input.productId);
      if (!inv) {
        return { ok: false, error: "Inventory record not found for product." };
      }
      const nowIso = new Date().toISOString();
      let newBalance = 0;
      if (input.condition === "FULL") {
        const nextFull = inv.fullOnHand + input.quantityDelta;
        if (nextFull < 0) {
          return { ok: false, error: "Stock guardrail: Full cylinders on-hand cannot be negative." };
        }
        if (nextFull < inv.fullReserved) {
          return {
            ok: false,
            error: `Stock guardrail: Full on-hand (${nextFull}) cannot drop below reserved stock (${inv.fullReserved}).`,
          };
        }
        newBalance = nextFull;
      } else {
        const nextEmpty = inv.emptyOnHand + input.quantityDelta;
        if (nextEmpty < 0) {
          return {
            ok: false,
            error: "Stock guardrail: Empty cylinders on-hand cannot be negative.",
          };
        }
        newBalance = nextEmpty;
      }

      const tx: InventoryTransaction = {
        id: makeId("tx"),
        productId: input.productId,
        condition: input.condition,
        transactionType: "ADJUSTMENT",
        quantityDelta: input.quantityDelta,
        balanceAfter: newBalance,
        referenceType: "MANUAL",
        referenceId: inv.id,
        referenceCode: `ADJ-${Date.now().toString().slice(-4)}`,
        notes: input.notes.trim(),
        performedBy: currentUser.id,
        createdAt: nowIso,
      };

      setState((prev) => ({
        ...prev,
        inventory: prev.inventory.map((i) =>
          i.productId !== input.productId
            ? i
            : {
                ...i,
                fullOnHand: input.condition === "FULL" ? newBalance : i.fullOnHand,
                emptyOnHand: input.condition === "EMPTY" ? newBalance : i.emptyOnHand,
                updatedAt: nowIso,
              }
        ),
        transactions: [tx, ...prev.transactions],
      }));
      pushToast({
        type: "success",
        title: "Inventory adjusted",
        description: `${input.condition} stock ${input.quantityDelta > 0 ? "+" : ""}${input.quantityDelta} logged.`,
      });
      return { ok: true };
    },
    [currentUser, state.inventory, pushToast]
  );

  const createSupplier = useCallback(
    (input: {
      name: string;
      contactPerson: string;
      phone: string;
      address: string;
    }): ActionResult<Supplier> => {
      if (!currentUser || !hasPermission(currentUser.role, "create:purchases")) {
        return { ok: false, error: "403 Forbidden: Insufficient permissions." };
      }
      if (!input.name.trim()) {
        return { ok: false, error: "Supplier name is required." };
      }
      const nowIso = new Date().toISOString();
      const sup: Supplier = {
        id: makeId("s"),
        name: input.name.trim(),
        contactPerson: input.contactPerson.trim(),
        phone: input.phone.trim(),
        address: input.address.trim(),
        isActive: true,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      setState((prev) => ({ ...prev, suppliers: [...prev.suppliers, sup] }));
      pushToast({ type: "success", title: "Supplier added", description: sup.name });
      return { ok: true, data: sup };
    },
    [currentUser, pushToast]
  );

  const createPurchase = useCallback(
    (input: {
      supplierId: string;
      purchaseDate: string;
      items: { productId: string; quantity: number; unitCost: number }[];
      notes?: string;
      confirmImmediately?: boolean;
    }): ActionResult<Purchase> => {
      if (!currentUser || !hasPermission(currentUser.role, "create:purchases")) {
        return { ok: false, error: "403 Forbidden: Insufficient permissions." };
      }
      if (!input.supplierId || input.items.length === 0) {
        return { ok: false, error: "Select a supplier and at least one cylinder line item." };
      }
      if (input.items.some((it) => it.quantity <= 0 || it.unitCost <= 0)) {
        return { ok: false, error: "Quantity and unit cost must be positive values." };
      }

      const lineItems = input.items.map((it) => ({
        productId: it.productId,
        quantity: Number(it.quantity),
        unitCost: Number(it.unitCost),
        lineTotal: Number(it.quantity) * Number(it.unitCost),
      }));
      const totalAmount = lineItems.reduce((s, l) => s + l.lineTotal, 0);
      const nowIso = new Date().toISOString();
      const nextNum = 101 + state.purchases.length;
      const status = input.confirmImmediately ? "CONFIRMED" : "DRAFT";

      const purchase: Purchase = {
        id: makeId("pur"),
        purchaseNumber: `PUR-2026-0${nextNum}`,
        supplierId: input.supplierId,
        purchaseDate: input.purchaseDate || todayIsoDate(),
        items: lineItems,
        totalAmount,
        status,
        confirmedAt: status === "CONFIRMED" ? nowIso : undefined,
        createdBy: currentUser.id,
        notes: input.notes?.trim(),
      };

      setState((prev) => {
        let nextInventory = prev.inventory;
        const newTxs: InventoryTransaction[] = [];

        if (status === "CONFIRMED") {
          nextInventory = prev.inventory.map((inv) => {
            const added = lineItems
              .filter((li) => li.productId === inv.productId)
              .reduce((s, li) => s + li.quantity, 0);
            if (!added) return inv;
            const nextFull = inv.fullOnHand + added;
            newTxs.push({
              id: makeId("tx"),
              productId: inv.productId,
              condition: "FULL",
              transactionType: "PURCHASE_IN",
              quantityDelta: added,
              balanceAfter: nextFull,
              referenceType: "PURCHASE",
              referenceId: purchase.id,
              referenceCode: purchase.purchaseNumber,
              notes: `Confirmed purchase from supplier`,
              performedBy: currentUser.id,
              createdAt: nowIso,
            });
            return { ...inv, fullOnHand: nextFull, updatedAt: nowIso };
          });
        }

        return {
          ...prev,
          purchases: [purchase, ...prev.purchases],
          inventory: nextInventory,
          transactions: [...newTxs, ...prev.transactions],
        };
      });

      pushToast({
        type: "success",
        title:
          status === "CONFIRMED"
            ? `${purchase.purchaseNumber} confirmed`
            : `${purchase.purchaseNumber} saved as Draft`,
        description:
          status === "CONFIRMED"
            ? "Full-cylinder stock updated & audit log recorded."
            : "Confirm purchase once cylinders are unloaded at depot.",
      });
      return { ok: true, data: purchase };
    },
    [currentUser, state.purchases.length, pushToast]
  );

  const confirmPurchase = useCallback(
    (purchaseId: string): ActionResult => {
      if (!currentUser || !hasPermission(currentUser.role, "confirm:purchases")) {
        return { ok: false, error: "403 Forbidden: Insufficient permissions." };
      }
      const purchase = state.purchases.find((p) => p.id === purchaseId);
      if (!purchase) {
        return { ok: false, error: "Purchase record not found." };
      }
      // BR-04: Guarded idempotent check
      if (purchase.status === "CONFIRMED") {
        return {
          ok: false,
          error: `${purchase.purchaseNumber} is already confirmed. Duplicate stock addition blocked.`,
        };
      }
      const nowIso = new Date().toISOString();
      setState((prev) => {
        const target = prev.purchases.find((p) => p.id === purchaseId);
        if (!target || target.status === "CONFIRMED") return prev;

        const newTxs: InventoryTransaction[] = [];
        const nextInv = prev.inventory.map((inv) => {
          const added = target.items
            .filter((li) => li.productId === inv.productId)
            .reduce((s, li) => s + li.quantity, 0);
          if (!added) return inv;
          const nextFull = inv.fullOnHand + added;
          newTxs.push({
            id: makeId("tx"),
            productId: inv.productId,
            condition: "FULL",
            transactionType: "PURCHASE_IN",
            quantityDelta: added,
            balanceAfter: nextFull,
            referenceType: "PURCHASE",
            referenceId: target.id,
            referenceCode: target.purchaseNumber,
            notes: "Confirmed supplier purchase batch",
            performedBy: currentUser.id,
            createdAt: nowIso,
          });
          return { ...inv, fullOnHand: nextFull, updatedAt: nowIso };
        });

        return {
          ...prev,
          purchases: prev.purchases.map((p) =>
            p.id === purchaseId ? { ...p, status: "CONFIRMED", confirmedAt: nowIso } : p
          ),
          inventory: nextInv,
          transactions: [...newTxs, ...prev.transactions],
        };
      });

      pushToast({
        type: "success",
        title: `${purchase.purchaseNumber} confirmed`,
        description: "Full-cylinder stock incremented exactly once.",
      });
      return { ok: true };
    },
    [currentUser, state.purchases, pushToast]
  );

  const createOrder = useCallback(
    (input: {
      customerId: string;
      items: { productId: string; quantity: number }[];
      notes?: string;
      confirmImmediately?: boolean;
    }): ActionResult<Order> => {
      if (!currentUser || !hasPermission(currentUser.role, "create:orders")) {
        return { ok: false, error: "403 Forbidden: Insufficient permissions." };
      }
      const customer = state.customers.find((c) => c.id === input.customerId);
      if (!customer) {
        return { ok: false, error: "Please select a valid customer." };
      }
      if (!customer.isActive) {
        return { ok: false, error: "Cannot create orders for an inactive customer." };
      }
      if (input.items.length === 0 || input.items.some((i) => i.quantity <= 0)) {
        return { ok: false, error: "Add at least one cylinder item with positive quantity." };
      }

      // Aggregate quantities by productId for BR-01 stock check
      const aggregated = new Map<string, number>();
      for (const item of input.items) {
        aggregated.set(item.productId, (aggregated.get(item.productId) ?? 0) + item.quantity);
      }

      if (input.confirmImmediately) {
        for (const [productId, reqQty] of aggregated.entries()) {
          const avail = getAvailableStock(productId);
          if (reqQty > avail) {
            const prod = state.products.find((p) => p.id === productId);
            return {
              ok: false,
              error: `Insufficient stock for ${prod?.name ?? productId}: requested ${reqQty}, available ${avail} full cylinders.`,
            };
          }
        }
      }

      const lineItems = Array.from(aggregated.entries()).map(([productId, quantity]) => {
        const prod = state.products.find((p) => p.id === productId)!;
        return {
          productId,
          quantity,
          unitPriceSnapshot: prod.sellingPrice,
          lineTotal: quantity * prod.sellingPrice,
        };
      });
      const totalAmount = lineItems.reduce((s, l) => s + l.lineTotal, 0);
      const nowIso = new Date().toISOString();
      const orderNum = 1001 + state.orders.length;

      const order: Order = {
        id: makeId("ord"),
        orderNumber: `ORD-2026-${orderNum}`,
        customerId: customer.id,
        items: lineItems,
        totalAmount,
        status: input.confirmImmediately ? "CONFIRMED" : "PENDING",
        notes: input.notes?.trim(),
        createdBy: currentUser.id,
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      setState((prev) => {
        let nextInv = prev.inventory;
        const newTxs: InventoryTransaction[] = [];

        if (order.status === "CONFIRMED") {
          nextInv = prev.inventory.map((inv) => {
            const qty = aggregated.get(inv.productId) ?? 0;
            if (!qty) return inv;
            const nextReserved = inv.fullReserved + qty;
            newTxs.push({
              id: makeId("tx"),
              productId: inv.productId,
              condition: "FULL",
              transactionType: "RESERVE",
              quantityDelta: qty,
              balanceAfter: nextReserved,
              referenceType: "ORDER",
              referenceId: order.id,
              referenceCode: order.orderNumber,
              notes: `Reserved full stock for ${customer.businessName}`,
              performedBy: currentUser.id,
              createdAt: nowIso,
            });
            return { ...inv, fullReserved: nextReserved, updatedAt: nowIso };
          });
        }

        return {
          ...prev,
          orders: [order, ...prev.orders],
          inventory: nextInv,
          transactions: [...newTxs, ...prev.transactions],
        };
      });

      pushToast({
        type: "success",
        title: `${order.orderNumber} ${order.status === "CONFIRMED" ? "confirmed" : "created"}`,
        description:
          order.status === "CONFIRMED"
            ? "Full cylinder stock reserved."
            : "Saved as Pending. Confirm to reserve stock.",
      });
      return { ok: true, data: order };
    },
    [currentUser, state.customers, state.products, state.orders.length, getAvailableStock, pushToast]
  );

  const confirmOrder = useCallback(
    (orderId: string): ActionResult => {
      if (!currentUser || !hasPermission(currentUser.role, "create:orders")) {
        return { ok: false, error: "403 Forbidden: Insufficient permissions." };
      }
      const order = state.orders.find((o) => o.id === orderId);
      if (!order) return { ok: false, error: "Order not found." };
      if (order.status !== "PENDING") {
        return { ok: false, error: `Only PENDING orders can be confirmed (current: ${order.status}).` };
      }

      for (const item of order.items) {
        const avail = getAvailableStock(item.productId);
        if (item.quantity > avail) {
          const prod = state.products.find((p) => p.id === item.productId);
          return {
            ok: false,
            error: `Insufficient full stock for ${prod?.name ?? item.productId}: requested ${item.quantity}, available ${avail}.`,
          };
        }
      }

      const nowIso = new Date().toISOString();
      const customer = state.customers.find((c) => c.id === order.customerId);
      setState((prev) => {
        const newTxs: InventoryTransaction[] = [];
        const nextInv = prev.inventory.map((inv) => {
          const item = order.items.find((i) => i.productId === inv.productId);
          if (!item) return inv;
          const nextReserved = inv.fullReserved + item.quantity;
          newTxs.push({
            id: makeId("tx"),
            productId: inv.productId,
            condition: "FULL",
            transactionType: "RESERVE",
            quantityDelta: item.quantity,
            balanceAfter: nextReserved,
            referenceType: "ORDER",
            referenceId: order.id,
            referenceCode: order.orderNumber,
            notes: `Reserved stock for ${customer?.businessName ?? "customer"}`,
            performedBy: currentUser.id,
            createdAt: nowIso,
          });
          return { ...inv, fullReserved: nextReserved, updatedAt: nowIso };
        });

        return {
          ...prev,
          orders: prev.orders.map((o) =>
            o.id === orderId ? { ...o, status: "CONFIRMED", updatedAt: nowIso } : o
          ),
          inventory: nextInv,
          transactions: [...newTxs, ...prev.transactions],
        };
      });

      pushToast({
        type: "success",
        title: `${order.orderNumber} confirmed`,
        description: "Full cylinders reserved and ready for delivery assignment.",
      });
      return { ok: true };
    },
    [currentUser, state.orders, state.products, state.customers, getAvailableStock, pushToast]
  );

  const cancelOrder = useCallback(
    (orderId: string, reason: string): ActionResult => {
      if (!currentUser || !hasPermission(currentUser.role, "cancel:orders")) {
        return { ok: false, error: "403 Forbidden: Insufficient permissions." };
      }
      const order = state.orders.find((o) => o.id === orderId);
      if (!order) return { ok: false, error: "Order not found." };
      if (!["PENDING", "CONFIRMED", "ASSIGNED"].includes(order.status)) {
        return {
          ok: false,
          error: `Cannot cancel order in ${order.status} state. Once dispatched, record delivery outcome instead.`,
        };
      }
      if (!reason.trim()) {
        return { ok: false, error: "Please provide a cancellation reason." };
      }

      const nowIso = new Date().toISOString();
      const shouldReleaseStock = order.status === "CONFIRMED" || order.status === "ASSIGNED";

      setState((prev) => {
        let nextInv = prev.inventory;
        const newTxs: InventoryTransaction[] = [];

        if (shouldReleaseStock) {
          nextInv = prev.inventory.map((inv) => {
            const item = order.items.find((i) => i.productId === inv.productId);
            if (!item) return inv;
            const nextReserved = Math.max(0, inv.fullReserved - item.quantity);
            newTxs.push({
              id: makeId("tx"),
              productId: inv.productId,
              condition: "FULL",
              transactionType: "RELEASE",
              quantityDelta: -item.quantity,
              balanceAfter: nextReserved,
              referenceType: "ORDER",
              referenceId: order.id,
              referenceCode: order.orderNumber,
              notes: `Released reserved stock on cancellation: ${reason.trim()}`,
              performedBy: currentUser.id,
              createdAt: nowIso,
            });
            return { ...inv, fullReserved: nextReserved, updatedAt: nowIso };
          });
        }

        return {
          ...prev,
          orders: prev.orders.map((o) =>
            o.id === orderId
              ? {
                  ...o,
                  status: "CANCELLED",
                  cancelledAt: nowIso,
                  cancelReason: reason.trim(),
                  updatedAt: nowIso,
                }
              : o
          ),
          deliveries: prev.deliveries.map((d) =>
            d.orderId === orderId && d.status === "ASSIGNED"
              ? {
                  ...d,
                  status: "CANCELLED",
                  remarks: `Order cancelled: ${reason.trim()}`,
                  updatedBy: currentUser.id,
                }
              : d
          ),
          inventory: nextInv,
          transactions: [...newTxs, ...prev.transactions],
        };
      });

      pushToast({
        type: "info",
        title: `${order.orderNumber} cancelled`,
        description: shouldReleaseStock
          ? "Reserved full stock released and delivery queue cleared."
          : "Order marked as cancelled.",
      });
      return { ok: true };
    },
    [currentUser, state.orders, pushToast]
  );

  const assignDelivery = useCallback(
    (input: { orderId: string; assignedTo: string; remarks?: string }): ActionResult<Delivery> => {
      if (!currentUser || !hasPermission(currentUser.role, "assign:deliveries")) {
        return { ok: false, error: "403 Forbidden: Insufficient permissions." };
      }
      const order = state.orders.find((o) => o.id === input.orderId);
      if (!order || order.status !== "CONFIRMED") {
        return { ok: false, error: "Only CONFIRMED orders can be assigned for delivery." };
      }
      const driver = state.users.find(
        (u) => u.id === input.assignedTo && u.role === "DELIVERY" && u.isActive
      );
      if (!driver) {
        return { ok: false, error: "Select an active Delivery Person." };
      }
      const nowIso = new Date().toISOString();
      const delNum = 801 + state.deliveries.length;

      const delivery: Delivery = {
        id: makeId("del"),
        deliveryNumber: `DEL-2026-0${delNum}`,
        orderId: order.id,
        customerId: order.customerId,
        assignedTo: driver.id,
        status: "ASSIGNED",
        assignedAt: nowIso,
        items: order.items.map((i) => ({
          productId: i.productId,
          orderedQty: i.quantity,
          dispatchedQty: 0,
          deliveredFullQty: 0,
          returnedEmptyQty: 0,
        })),
        remarks: input.remarks?.trim(),
        updatedBy: currentUser.id,
      };

      setState((prev) => ({
        ...prev,
        deliveries: [delivery, ...prev.deliveries],
        orders: prev.orders.map((o) =>
          o.id === order.id ? { ...o, status: "ASSIGNED", updatedAt: nowIso } : o
        ),
      }));

      pushToast({
        type: "success",
        title: `${order.orderNumber} assigned to ${driver.name}`,
        description: delivery.deliveryNumber,
      });
      return { ok: true, data: delivery };
    },
    [currentUser, state.orders, state.users, state.deliveries.length, pushToast]
  );

  const dispatchDelivery = useCallback(
    (deliveryId: string): ActionResult => {
      if (!currentUser || !hasPermission(currentUser.role, "dispatch:deliveries")) {
        return { ok: false, error: "403 Forbidden: Insufficient permissions." };
      }
      const delivery = state.deliveries.find((d) => d.id === deliveryId);
      if (!delivery || delivery.status !== "ASSIGNED") {
        return { ok: false, error: "Only ASSIGNED deliveries can be dispatched." };
      }
      const order = state.orders.find((o) => o.id === delivery.orderId);
      const customer = state.customers.find((c) => c.id === delivery.customerId);

      // Guard non-negative onHand & reserved
      for (const item of delivery.items) {
        const inv = state.inventory.find((i) => i.productId === item.productId);
        if (!inv || inv.fullOnHand < item.orderedQty || inv.fullReserved < item.orderedQty) {
          return {
            ok: false,
            error: "Stock guardrail: Full on-hand or reserved quantity is insufficient for dispatch.",
          };
        }
      }

      const nowIso = new Date().toISOString();
      setState((prev) => {
        const newTxs: InventoryTransaction[] = [];
        const nextInv = prev.inventory.map((inv) => {
          const item = delivery.items.find((i) => i.productId === inv.productId);
          if (!item) return inv;
          const nextOnHand = inv.fullOnHand - item.orderedQty;
          const nextReserved = inv.fullReserved - item.orderedQty;
          newTxs.push({
            id: makeId("tx"),
            productId: inv.productId,
            condition: "FULL",
            transactionType: "DISPATCH_OUT",
            quantityDelta: -item.orderedQty,
            balanceAfter: nextOnHand,
            referenceType: "DELIVERY",
            referenceId: delivery.id,
            referenceCode: delivery.deliveryNumber,
            notes: `Dispatched ${order?.orderNumber ?? ""} to ${customer?.businessName ?? ""}`,
            performedBy: currentUser.id,
            createdAt: nowIso,
          });
          return {
            ...inv,
            fullOnHand: nextOnHand,
            fullReserved: nextReserved,
            updatedAt: nowIso,
          };
        });

        return {
          ...prev,
          deliveries: prev.deliveries.map((d) =>
            d.id === deliveryId
              ? {
                  ...d,
                  status: "DISPATCHED",
                  dispatchedAt: nowIso,
                  items: d.items.map((it) => ({ ...it, dispatchedQty: it.orderedQty })),
                  updatedBy: currentUser.id,
                }
              : d
          ),
          orders: prev.orders.map((o) =>
            o.id === delivery.orderId ? { ...o, status: "DISPATCHED", updatedAt: nowIso } : o
          ),
          inventory: nextInv,
          transactions: [...newTxs, ...prev.transactions],
        };
      });

      pushToast({
        type: "success",
        title: `${delivery.deliveryNumber} dispatched`,
        description: "Full-cylinder on-hand & reserved balances deducted.",
      });
      return { ok: true };
    },
    [currentUser, state.deliveries, state.orders, state.customers, state.inventory, pushToast]
  );

  const completeDelivery = useCallback(
    (input: {
      deliveryId: string;
      outcome: Extract<DeliveryStatus, "DELIVERED" | "PARTIAL" | "FAILED">;
      items: { productId: string; deliveredFullQty: number; returnedEmptyQty: number }[];
      remarks: string;
    }): ActionResult => {
      if (!currentUser || !hasPermission(currentUser.role, "complete:deliveries")) {
        return { ok: false, error: "403 Forbidden: Insufficient permissions." };
      }
      const delivery = state.deliveries.find((d) => d.id === input.deliveryId);
      if (!delivery) return { ok: false, error: "Delivery record not found." };
      if (currentUser.role === "DELIVERY" && delivery.assignedTo !== currentUser.id) {
        return { ok: false, error: "403 Forbidden: You can only update your own assigned deliveries." };
      }
      if (delivery.status !== "DISPATCHED") {
        return {
          ok: false,
          error: "Delivery must be in DISPATCHED status before recording completion outcome.",
        };
      }
      if ((input.outcome === "PARTIAL" || input.outcome === "FAILED") && !input.remarks.trim()) {
        return {
          ok: false,
          error: "Remarks / failure reason is mandatory for Partial or Failed deliveries.",
        };
      }

      for (const line of delivery.items) {
        const submitted = input.items.find((i) => i.productId === line.productId);
        if (!submitted) {
          return { ok: false, error: "All product lines must include explicit delivered/returned quantities." };
        }
        if (submitted.deliveredFullQty < 0 || submitted.returnedEmptyQty < 0) {
          return { ok: false, error: "Quantities cannot be negative." };
        }
        if (submitted.deliveredFullQty > line.dispatchedQty) {
          return {
            ok: false,
            error: `Delivered full quantity (${submitted.deliveredFullQty}) cannot exceed dispatched quantity (${line.dispatchedQty}).`,
          };
        }
        if (input.outcome === "FAILED" && submitted.deliveredFullQty > 0) {
          return {
            ok: false,
            error: "A FAILED delivery cannot have delivered full cylinders > 0. Use PARTIAL instead.",
          };
        }
      }

      const nowIso = new Date().toISOString();
      const customer = state.customers.find((c) => c.id === delivery.customerId);
      const orderStatus =
        input.outcome === "DELIVERED"
          ? "DELIVERED"
          : input.outcome === "PARTIAL"
          ? "PARTIALLY_DELIVERED"
          : "FAILED";

      setState((prev) => {
        const newTxs: InventoryTransaction[] = [];
        const nextInv = prev.inventory.map((inv) => {
          const line = delivery.items.find((l) => l.productId === inv.productId);
          const sub = input.items.find((s) => s.productId === inv.productId);
          if (!line || !sub) return inv;

          let nextFull = inv.fullOnHand;
          let nextEmpty = inv.emptyOnHand;

          const undeliveredFull = line.dispatchedQty - sub.deliveredFullQty;
          if (undeliveredFull > 0) {
            nextFull += undeliveredFull;
            newTxs.push({
              id: makeId("tx"),
              productId: inv.productId,
              condition: "FULL",
              transactionType: "RETURN_IN",
              quantityDelta: undeliveredFull,
              balanceAfter: nextFull,
              referenceType: "DELIVERY",
              referenceId: delivery.id,
              referenceCode: delivery.deliveryNumber,
              notes: `Undelivered full cylinders returned to depot (${input.outcome})`,
              performedBy: currentUser.id,
              createdAt: nowIso,
            });
          }

          if (sub.returnedEmptyQty > 0) {
            nextEmpty += sub.returnedEmptyQty;
            newTxs.push({
              id: makeId("tx"),
              productId: inv.productId,
              condition: "EMPTY",
              transactionType: "RETURN_IN",
              quantityDelta: sub.returnedEmptyQty,
              balanceAfter: nextEmpty,
              referenceType: "DELIVERY",
              referenceId: delivery.id,
              referenceCode: delivery.deliveryNumber,
              notes: `Validated empty cylinder returns from ${customer?.businessName ?? "customer"}`,
              performedBy: currentUser.id,
              createdAt: nowIso,
            });
          }

          return {
            ...inv,
            fullOnHand: nextFull,
            emptyOnHand: nextEmpty,
            updatedAt: nowIso,
          };
        });

        return {
          ...prev,
          deliveries: prev.deliveries.map((d) =>
            d.id === delivery.id
              ? {
                  ...d,
                  status: input.outcome,
                  completedAt: nowIso,
                  remarks: input.remarks.trim(),
                  updatedBy: currentUser.id,
                  items: d.items.map((l) => {
                    const sub = input.items.find((s) => s.productId === l.productId)!;
                    return {
                      ...l,
                      deliveredFullQty: sub.deliveredFullQty,
                      returnedEmptyQty: sub.returnedEmptyQty,
                    };
                  }),
                }
              : d
          ),
          orders: prev.orders.map((o) =>
            o.id === delivery.orderId ? { ...o, status: orderStatus, updatedAt: nowIso } : o
          ),
          inventory: nextInv,
          transactions: [...newTxs, ...prev.transactions],
        };
      });

      pushToast({
        type: "success",
        title: `${delivery.deliveryNumber} marked ${input.outcome}`,
        description: "Full undelivered & empty cylinder return balances reconciled.",
      });
      return { ok: true };
    },
    [currentUser, state.deliveries, state.customers, pushToast]
  );

  const createInvoiceForOrder = useCallback(
    (orderId: string): ActionResult<Invoice> => {
      if (!currentUser || !hasPermission(currentUser.role, "create:invoices")) {
        return { ok: false, error: "403 Forbidden: Insufficient permissions." };
      }
      const order = state.orders.find((o) => o.id === orderId);
      if (!order) return { ok: false, error: "Order not found." };
      if (order.status === "CANCELLED" || order.status === "FAILED") {
        return { ok: false, error: `Cannot invoice an order with status ${order.status}.` };
      }
      const existing = state.invoices.find((i) => i.orderId === orderId && i.status !== "VOID");
      if (existing) {
        return {
          ok: false,
          error: `Invoice ${existing.invoiceNumber} already exists for this order.`,
        };
      }

      const delivery = state.deliveries.find(
        (d) => d.orderId === orderId && (d.status === "DELIVERED" || d.status === "PARTIAL")
      );

      const invoiceItems = order.items
        .map((oi) => {
          const delItem = delivery?.items.find((di) => di.productId === oi.productId);
          const billedQty = delivery ? delItem?.deliveredFullQty ?? 0 : oi.quantity;
          return {
            productId: oi.productId,
            quantity: billedQty,
            unitPrice: oi.unitPriceSnapshot,
            lineTotal: billedQty * oi.unitPriceSnapshot,
          };
        })
        .filter((i) => i.quantity > 0);

      if (invoiceItems.length === 0) {
        return { ok: false, error: "No billable delivered quantities found for this order." };
      }

      const totalAmount = invoiceItems.reduce((s, l) => s + l.lineTotal, 0);
      const issueDate = todayIsoDate();
      const due = new Date();
      due.setDate(due.getDate() + 15);
      const dueDate = due.toISOString().slice(0, 10);
      const invNum = 2001 + state.invoices.length;

      const invoice: Invoice = {
        id: makeId("inv"),
        invoiceNumber: `INV-2026-${invNum}`,
        orderId: order.id,
        customerId: order.customerId,
        issueDate,
        dueDate,
        items: invoiceItems,
        totalAmount,
        paidAmount: 0,
        outstandingBalance: totalAmount,
        status: "UNPAID",
        createdBy: currentUser.id,
      };

      setState((prev) => ({ ...prev, invoices: [invoice, ...prev.invoices] }));
      pushToast({
        type: "success",
        title: `${invoice.invoiceNumber} generated`,
        description: `Total billed based on ${delivery ? "actual delivered" : "ordered"} quantities.`,
      });
      return { ok: true, data: invoice };
    },
    [currentUser, state.orders, state.invoices, state.deliveries, pushToast]
  );

  const recordPayment = useCallback(
    (input: {
      invoiceId: string;
      amount: number;
      paymentDate: string;
      method: PaymentMethod;
      referenceNo: string;
      idempotencyKey?: string;
    }): ActionResult<Payment> => {
      if (!currentUser || !hasPermission(currentUser.role, "record:payments")) {
        return { ok: false, error: "403 Forbidden: Insufficient permissions." };
      }
      const invoice = state.invoices.find((i) => i.id === input.invoiceId);
      if (!invoice) return { ok: false, error: "Invoice not found." };
      if (invoice.status === "VOID") {
        return { ok: false, error: "Cannot record payment against a VOID invoice." };
      }
      if (invoice.status === "PAID" || invoice.outstandingBalance <= 0) {
        return { ok: false, error: "This invoice is already fully paid." };
      }
      if (!input.amount || input.amount <= 0) {
        return { ok: false, error: "Payment amount must be greater than zero." };
      }
      if (input.amount > invoice.outstandingBalance) {
        return {
          ok: false,
          error: `Overpayment blocked: amount exceeds remaining balance (${invoice.outstandingBalance}).`,
        };
      }
      const refTrim = input.referenceNo.trim();
      const idemKey = input.idempotencyKey || `${invoice.id}-${input.amount}-${refTrim}`;
      if (
        refTrim &&
        state.payments.some(
          (p) =>
            p.status === "VALID" &&
            p.invoiceId === invoice.id &&
            p.referenceNo.toLowerCase() === refTrim.toLowerCase()
        )
      ) {
        return {
          ok: false,
          error: `Duplicate payment blocked: reference "${refTrim}" is already recorded on this invoice.`,
        };
      }
      if (state.payments.some((p) => p.idempotencyKey === idemKey && p.status === "VALID")) {
        return { ok: false, error: "Duplicate payment submission prevented." };
      }

      const nowIso = new Date().toISOString();
      const payNum = 5001 + state.payments.length;
      const payment: Payment = {
        id: makeId("pay"),
        paymentNumber: `PAY-2026-${payNum}`,
        invoiceId: invoice.id,
        customerId: invoice.customerId,
        amount: Number(input.amount),
        paymentDate: input.paymentDate || todayIsoDate(),
        method: input.method,
        referenceNo: refTrim || `RCPT-${payNum}`,
        idempotencyKey: idemKey,
        status: "VALID",
        recordedBy: currentUser.id,
        createdAt: nowIso,
      };

      setState((prev) => {
        const nextPayments = [payment, ...prev.payments];
        const nextInvoices = prev.invoices.map((inv) => {
          if (inv.id !== invoice.id) return inv;
          const validPaid = nextPayments
            .filter((p) => p.invoiceId === inv.id && p.status === "VALID")
            .reduce((s, p) => s + p.amount, 0);
          const remaining = Math.max(0, inv.totalAmount - validPaid);
          const status: InvoiceStatus =
            remaining === 0 ? "PAID" : validPaid > 0 ? "PARTIALLY_PAID" : "UNPAID";
          return {
            ...inv,
            paidAmount: validPaid,
            outstandingBalance: remaining,
            status,
          };
        });
        return { ...prev, payments: nextPayments, invoices: nextInvoices };
      });

      pushToast({
        type: "success",
        title: `${payment.paymentNumber} recorded`,
        description: "Invoice & customer outstanding balances recalculated.",
      });
      return { ok: true, data: payment };
    },
    [currentUser, state.invoices, state.payments, pushToast]
  );

  const voidPayment = useCallback(
    (paymentId: string, reason: string): ActionResult => {
      if (!currentUser || !hasPermission(currentUser.role, "void:payments")) {
        return {
          ok: false,
          error: "403 Forbidden: Only Admin / Owner can void or correct payment entries.",
        };
      }
      const payment = state.payments.find((p) => p.id === paymentId);
      if (!payment || payment.status === "VOIDED") {
        return { ok: false, error: "Payment not found or already voided." };
      }
      if (!reason.trim()) {
        return { ok: false, error: "Please provide a reason for voiding this payment." };
      }

      setState((prev) => {
        const nextPayments = prev.payments.map((p) =>
          p.id === paymentId ? { ...p, status: "VOIDED" as const, voidReason: reason.trim() } : p
        );
        const nextInvoices = prev.invoices.map((inv) => {
          if (inv.id !== payment.invoiceId || inv.status === "VOID") return inv;
          const validPaid = nextPayments
            .filter((p) => p.invoiceId === inv.id && p.status === "VALID")
            .reduce((s, p) => s + p.amount, 0);
          const remaining = Math.max(0, inv.totalAmount - validPaid);
          const status: InvoiceStatus =
            remaining === 0 ? "PAID" : validPaid > 0 ? "PARTIALLY_PAID" : "UNPAID";
          return {
            ...inv,
            paidAmount: validPaid,
            outstandingBalance: remaining,
            status,
          };
        });
        return { ...prev, payments: nextPayments, invoices: nextInvoices };
      });

      pushToast({
        type: "info",
        title: `${payment.paymentNumber} voided`,
        description: "Invoice outstanding balance automatically restored.",
      });
      return { ok: true };
    },
    [currentUser, state.payments, pushToast]
  );

  const voidInvoice = useCallback(
    (invoiceId: string, reason: string): ActionResult => {
      if (!currentUser || !hasPermission(currentUser.role, "void:payments")) {
        return {
          ok: false,
          error: "403 Forbidden: Only Admin / Owner can void an issued invoice.",
        };
      }
      const invoice = state.invoices.find((i) => i.id === invoiceId);
      if (!invoice || invoice.status === "VOID") {
        return { ok: false, error: "Invoice not found or already void." };
      }
      if (invoice.paidAmount > 0) {
        return {
          ok: false,
          error: "Void all valid payments on this invoice before voiding the invoice itself.",
        };
      }
      if (!reason.trim()) {
        return { ok: false, error: "Provide a mandatory void reason." };
      }

      setState((prev) => ({
        ...prev,
        invoices: prev.invoices.map((inv) =>
          inv.id === invoiceId
            ? { ...inv, status: "VOID", outstandingBalance: 0, voidReason: reason.trim() }
            : inv
        ),
      }));
      pushToast({ type: "info", title: `${invoice.invoiceNumber} voided` });
      return { ok: true };
    },
    [currentUser, state.invoices, pushToast]
  );

  const value: GasFlowContextValue = {
    ...state,
    currentUser,
    hydrated,
    toasts,
    dismissToast,
    pushToast,
    loginAsUser,
    loginWithEmail,
    logout,
    resetDemoData,
    getCustomerOutstanding,
    getAvailableStock,
    createUser,
    updateUser,
    createCustomer,
    updateCustomer,
    deleteCustomerSafe,
    createProduct,
    updateProduct,
    adjustInventory,
    createSupplier,
    createPurchase,
    confirmPurchase,
    createOrder,
    confirmOrder,
    cancelOrder,
    assignDelivery,
    dispatchDelivery,
    completeDelivery,
    createInvoiceForOrder,
    recordPayment,
    voidPayment,
    voidInvoice,
  };

  return <GasFlowContext.Provider value={value}>{children}</GasFlowContext.Provider>;
}

export function useGasFlow(): GasFlowContextValue {
  const ctx = useContext(GasFlowContext);
  if (!ctx) {
    throw new Error("useGasFlow must be used inside GasFlowProvider");
  }
  return ctx;
}
