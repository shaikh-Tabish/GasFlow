import {
  Customer,
  Delivery,
  InventoryItem,
  InventoryTransaction,
  Invoice,
  Order,
  Payment,
  Product,
  Purchase,
  Supplier,
  User,
} from "@/types/gasflow";

// Initial clean Administrator account
export const SEED_USERS: User[] = [
  {
    id: "u-admin",
    name: "Administrator",
    email: "admin@gasflow.in",
    role: "ADMIN",
    phone: "+91 98000 00000",
    isActive: true,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
];

// Clean: 0 customers (ready for user to add actual commercial clients)
export const SEED_CUSTOMERS: Customer[] = [];

// Standard Commercial LPG Cylinder SKUs
export const SEED_PRODUCTS: Product[] = [
  {
    id: "p-19",
    name: "19 kg Commercial LPG",
    sku: "CYL-19KG",
    capacityKg: 19,
    category: "Commercial Standard",
    sellingPrice: 1850,
    isActive: true,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    id: "p-47",
    name: "47.5 kg Heavy Commercial (LOT)",
    sku: "CYL-47KG",
    capacityKg: 47.5,
    category: "Heavy Duty / LOT",
    sellingPrice: 4620,
    isActive: true,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    id: "p-35",
    name: "35 kg Industrial Cylinder",
    sku: "CYL-35KG",
    capacityKg: 35,
    category: "Industrial Manifold",
    sellingPrice: 3420,
    isActive: true,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    id: "p-05",
    name: "5 kg FTL Commercial",
    sku: "CYL-05KG",
    capacityKg: 5,
    category: "Compact / Quick Swap",
    sellingPrice: 540,
    isActive: true,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
];

// Primary LPG Supplier (Go Gas)
export const SEED_SUPPLIERS: Supplier[] = [
  {
    id: "s-gogas",
    name: "Go Gas",
    contactPerson: "Depot Manager",
    phone: "+91 22 4000 0000",
    address: "Go Gas Bottling Plant & Terminal",
    isActive: true,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
];

// Clean: 0 initial purchases
export const SEED_PURCHASES: Purchase[] = [];

// Clean initial inventory: 0 on-hand, 0 reserved, 0 empty
export const SEED_INVENTORY: InventoryItem[] = [
  {
    id: "inv-19",
    productId: "p-19",
    fullOnHand: 0,
    fullReserved: 0,
    emptyOnHand: 0,
    lowStockThreshold: 20,
    updatedAt: new Date().toISOString(),
  },
  {
    id: "inv-47",
    productId: "p-47",
    fullOnHand: 0,
    fullReserved: 0,
    emptyOnHand: 0,
    lowStockThreshold: 8,
    updatedAt: new Date().toISOString(),
  },
  {
    id: "inv-35",
    productId: "p-35",
    fullOnHand: 0,
    fullReserved: 0,
    emptyOnHand: 0,
    lowStockThreshold: 15,
    updatedAt: new Date().toISOString(),
  },
  {
    id: "inv-05",
    productId: "p-05",
    fullOnHand: 0,
    fullReserved: 0,
    emptyOnHand: 0,
    lowStockThreshold: 10,
    updatedAt: new Date().toISOString(),
  },
];

// Clean: 0 orders, 0 deliveries, 0 invoices, 0 payments, 0 transactions
export const SEED_ORDERS: Order[] = [];
export const SEED_DELIVERIES: Delivery[] = [];
export const SEED_INVOICES: Invoice[] = [];
export const SEED_PAYMENTS: Payment[] = [];
export const SEED_TRANSACTIONS: InventoryTransaction[] = [];
