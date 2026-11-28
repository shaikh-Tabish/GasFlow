import { Router, Response, NextFunction } from 'express';
import prisma from '../lib/prisma';
import { authenticate, AuthRequest } from '../middleware/auth';
import { requirePermission } from '../middleware/rbac';

const router = Router();
router.use(authenticate, requirePermission('view:reports'));

// GET /api/reports/sales
router.get('/sales', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { startDate, endDate, customerId, productId } = req.query;
    const where: Record<string, unknown> = {
      status: { in: ['CONFIRMED', 'ASSIGNED', 'DISPATCHED', 'DELIVERED', 'PARTIALLY_DELIVERED'] },
    };
    if (customerId) where.customerId = String(customerId);
    if (startDate || endDate) {
      where.createdAt = {};
      if (startDate) (where.createdAt as Record<string, unknown>).gte = new Date(String(startDate));
      if (endDate) (where.createdAt as Record<string, unknown>).lte = new Date(String(endDate));
    }

    const orders = await prisma.order.findMany({
      where,
      include: {
        customer: { select: { id: true, businessName: true, customerType: true } },
        items: {
          include: { product: { select: { id: true, name: true, sku: true } } },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    const filteredOrders = productId
      ? orders.filter((o) => o.items.some((it) => it.productId === productId))
      : orders;

    const totalRevenue = filteredOrders.reduce((sum, o) => sum + o.totalAmount, 0);
    const orderCount = filteredOrders.length;
    const avgOrderValue = orderCount > 0 ? totalRevenue / orderCount : 0;

    // Group sales by product
    const productSalesMap: Record<string, { sku: string; name: string; quantity: number; revenue: number }> = {};
    for (const o of filteredOrders) {
      for (const it of o.items) {
        if (productId && it.productId !== productId) continue;
        if (!productSalesMap[it.productId]) {
          productSalesMap[it.productId] = {
            sku: it.product.sku,
            name: it.product.name,
            quantity: 0,
            revenue: 0,
          };
        }
        productSalesMap[it.productId].quantity += it.quantity;
        productSalesMap[it.productId].revenue += it.lineTotal;
      }
    }

    res.json({
      ok: true,
      data: {
        summary: {
          totalRevenue,
          orderCount,
          avgOrderValue: Math.round(avgOrderValue),
        },
        productBreakdown: Object.values(productSalesMap),
        orders: filteredOrders,
      },
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/reports/purchases
router.get('/purchases', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { startDate, endDate, supplierId, productId } = req.query;
    const where: Record<string, unknown> = {};
    if (supplierId) where.supplierId = String(supplierId);
    if (startDate || endDate) {
      where.purchaseDate = {};
      if (startDate) (where.purchaseDate as Record<string, unknown>).gte = new Date(String(startDate));
      if (endDate) (where.purchaseDate as Record<string, unknown>).lte = new Date(String(endDate));
    }

    const purchases = await prisma.purchase.findMany({
      where,
      include: {
        supplier: { select: { id: true, name: true } },
        items: { include: { product: { select: { id: true, name: true, sku: true } } } },
      },
      orderBy: { purchaseDate: 'desc' },
    });

    const filtered = productId
      ? purchases.filter((p) => p.items.some((it) => it.productId === productId))
      : purchases;

    const totalSpend = filtered.reduce((sum, p) => sum + p.totalAmount, 0);
    const totalPurchases = filtered.length;

    res.json({
      ok: true,
      data: {
        summary: { totalSpend, totalPurchases },
        purchases: filtered,
      },
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/reports/inventory
router.get('/inventory', async (_req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const items = await prisma.inventoryItem.findMany({
      include: {
        product: { select: { id: true, name: true, sku: true, capacityKg: true, sellingPrice: true } },
      },
    });

    const totalFullStock = items.reduce((s, it) => s + it.fullOnHand, 0);
    const totalEmptyStock = items.reduce((s, it) => s + it.emptyOnHand, 0);
    const totalReservedStock = items.reduce((s, it) => s + it.fullReserved, 0);
    const lowStockAlerts = items.filter((it) => (it.fullOnHand - it.fullReserved) <= it.lowStockThreshold);

    res.json({
      ok: true,
      data: {
        summary: {
          totalFullStock,
          totalEmptyStock,
          totalReservedStock,
          lowStockCount: lowStockAlerts.length,
        },
        items,
        lowStockAlerts,
      },
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/reports/deliveries
router.get('/deliveries', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { startDate, endDate, assignedToId } = req.query;
    const where: Record<string, unknown> = {};
    if (assignedToId) where.assignedToId = String(assignedToId);
    if (startDate || endDate) {
      where.assignedAt = {};
      if (startDate) (where.assignedAt as Record<string, unknown>).gte = new Date(String(startDate));
      if (endDate) (where.assignedAt as Record<string, unknown>).lte = new Date(String(endDate));
    }

    const deliveries = await prisma.delivery.findMany({
      where,
      include: {
        customer: { select: { id: true, businessName: true } },
        assignedTo: { select: { id: true, name: true } },
        items: { include: { product: { select: { id: true, name: true, sku: true } } } },
      },
      orderBy: { updatedAt: 'desc' },
    });

    const total = deliveries.length;
    const delivered = deliveries.filter((d) => d.status === 'DELIVERED').length;
    const partial = deliveries.filter((d) => d.status === 'PARTIAL').length;
    const failed = deliveries.filter((d) => d.status === 'FAILED').length;
    const active = deliveries.filter((d) => ['ASSIGNED', 'DISPATCHED'].includes(d.status)).length;
    const successRate = total > 0 ? Math.round(((delivered + partial * 0.5) / total) * 100) : 0;

    res.json({
      ok: true,
      data: {
        summary: { total, delivered, partial, failed, active, successRate },
        deliveries,
      },
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/reports/outstanding
router.get('/outstanding', async (_req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const unpaidInvoices = await prisma.invoice.findMany({
      where: { status: { in: ['UNPAID', 'PARTIALLY_PAID'] } },
      include: {
        customer: { select: { id: true, businessName: true, phone: true } },
      },
      orderBy: { dueDate: 'asc' },
    });

    const now = new Date();
    let current = 0; // not overdue
    let overdue1_30 = 0; // 1-30 days overdue
    let overdue31_60 = 0;
    let overdue60Plus = 0;

    for (const inv of unpaidInvoices) {
      const diffMs = now.getTime() - new Date(inv.dueDate).getTime();
      const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));
      if (diffDays <= 0) {
        current += inv.outstandingBalance;
      } else if (diffDays <= 30) {
        overdue1_30 += inv.outstandingBalance;
      } else if (diffDays <= 60) {
        overdue31_60 += inv.outstandingBalance;
      } else {
        overdue60Plus += inv.outstandingBalance;
      }
    }

    const totalOutstanding = unpaidInvoices.reduce((s, inv) => s + inv.outstandingBalance, 0);

    res.json({
      ok: true,
      data: {
        summary: {
          totalOutstanding,
          current,
          overdue1_30,
          overdue31_60,
          overdue60Plus,
        },
        invoices: unpaidInvoices,
      },
    });
  } catch (err) {
    next(err);
  }
});

export default router;
