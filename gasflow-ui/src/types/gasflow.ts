export type UserRole = "ADMIN" | "STAFF" | "DELIVERY";

export interface User {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  phone: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export type CustomerCategory =
  | "RESTAURANT"
  | "HOTEL"
  | "CATERING"
  | "BAKERY"
  | "INDUSTRIAL"
  | "COMMERCIAL";

export interface Customer {
  id: string;
  businessName: string;
  contactPerson: string;
  phone: string;
  deliveryAddress: string;
  customerType: CustomerCategory;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Product {
  id: string;
  name: string;
  sku: string;
  capacityKg: number;
  category: string;
  sellingPrice: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Supplier {
  id: string;
  name: string;
  contactPerson: string;
  phone: string;
  address: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PurchaseLineItem {
  productId: string;
  quantity: number;
  unitCost: number;
  lineTotal: number;
}

export type PurchaseStatus = "DRAFT" | "CONFIRMED";

export interface Purchase {
  id: string;
  purchaseNumber: string;
  supplierId: string;
  purchaseDate: string;
  items: PurchaseLineItem[];
  totalAmount: number;
  status: PurchaseStatus;
  confirmedAt?: string;
  createdBy: string;
  notes?: string;
}

export interface InventoryItem {
  id: string;
  productId: string;
  fullOnHand: number;
  fullReserved: number;
  emptyOnHand: number;
  lowStockThreshold: number;
  updatedAt: string;
}

export type StockCondition = "FULL" | "EMPTY";

export type InventoryTransactionType =
  | "PURCHASE_IN"
  | "RESERVE"
  | "RELEASE"
  | "DISPATCH_OUT"
  | "RETURN_IN"
  | "ADJUSTMENT";

export type InventoryReferenceType = "PURCHASE" | "ORDER" | "DELIVERY" | "MANUAL";

export interface InventoryTransaction {
  id: string;
  productId: string;
  condition: StockCondition;
  transactionType: InventoryTransactionType;
  quantityDelta: number;
  balanceAfter: number;
  referenceType: InventoryReferenceType;
  referenceId: string;
  referenceCode: string;
  notes: string;
  performedBy: string;
  createdAt: string;
}

export type OrderStatus =
  | "PENDING"
  | "CONFIRMED"
  | "ASSIGNED"
  | "DISPATCHED"
  | "DELIVERED"
  | "PARTIALLY_DELIVERED"
  | "FAILED"
  | "CANCELLED";

export interface OrderLineItem {
  productId: string;
  quantity: number;
  unitPriceSnapshot: number;
  lineTotal: number;
}

export interface Order {
  id: string;
  orderNumber: string;
  customerId: string;
  items: OrderLineItem[];
  totalAmount: number;
  status: OrderStatus;
  notes?: string;
  createdBy: string;
  cancelledAt?: string;
  cancelReason?: string;
  createdAt: string;
  updatedAt: string;
}

export type DeliveryStatus =
  | "ASSIGNED"
  | "DISPATCHED"
  | "DELIVERED"
  | "PARTIAL"
  | "FAILED"
  | "CANCELLED";

export interface DeliveryLineItem {
  productId: string;
  orderedQty: number;
  dispatchedQty: number;
  deliveredFullQty: number;
  returnedEmptyQty: number;
}

export interface Delivery {
  id: string;
  deliveryNumber: string;
  orderId: string;
  customerId: string;
  assignedTo: string;
  status: DeliveryStatus;
  assignedAt: string;
  dispatchedAt?: string;
  completedAt?: string;
  items: DeliveryLineItem[];
  remarks?: string;
  updatedBy: string;
}

export type InvoiceStatus = "UNPAID" | "PARTIALLY_PAID" | "PAID" | "VOID";

export interface InvoiceLineItem {
  productId: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
}

export interface Invoice {
  id: string;
  invoiceNumber: string;
  orderId: string;
  customerId: string;
  issueDate: string;
  dueDate: string;
  items: InvoiceLineItem[];
  totalAmount: number;
  paidAmount: number;
  outstandingBalance: number;
  status: InvoiceStatus;
  createdBy: string;
  voidReason?: string;
}

export type PaymentMethod = "CASH" | "BANK_TRANSFER" | "UPI" | "CHEQUE" | "OTHER";
export type PaymentStatus = "VALID" | "VOIDED";

export interface Payment {
  id: string;
  paymentNumber: string;
  invoiceId: string;
  customerId: string;
  amount: number;
  paymentDate: string;
  method: PaymentMethod;
  referenceNo: string;
  idempotencyKey: string;
  status: PaymentStatus;
  recordedBy: string;
  voidReason?: string;
  createdAt: string;
}

export interface ActionResult<T = void> {
  ok: boolean;
  error?: string;
  data?: T;
}
