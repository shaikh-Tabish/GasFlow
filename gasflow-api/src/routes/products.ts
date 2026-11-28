import { Router, Response, NextFunction } from 'express';
import prisma from '../lib/prisma';
import { authenticate, AuthRequest } from '../middleware/auth';
import { requirePermission } from '../middleware/rbac';
import { createError } from '../middleware/errorHandler';

const router = Router();
router.use(authenticate, requirePermission('view:products'));

// GET /api/products
router.get('/', async (_req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const products = await prisma.product.findMany({
      orderBy: { name: 'asc' },
      include: { inventory: true },
    });
    res.json({ ok: true, data: products });
  } catch (err) {
    next(err);
  }
});

// GET /api/products/:id
router.get('/:id', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const product = await prisma.product.findUnique({
      where: { id: req.params.id },
      include: { inventory: true },
    });
    if (!product) return next(createError('Product not found.', 404, 'NOT_FOUND'));
    res.json({ ok: true, data: product });
  } catch (err) {
    next(err);
  }
});

// POST /api/products — also creates InventoryItem with zero balances
router.post('/', requirePermission('edit:products'), async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { name, sku, capacityKg, category, sellingPrice, lowStockThreshold } = req.body;
    if (!name || !sku || capacityKg === undefined || !category || sellingPrice === undefined) {
      return next(createError('name, sku, capacityKg, category, sellingPrice are required.', 400, 'VALIDATION_ERROR'));
    }

    const skuExists = await prisma.product.findUnique({ where: { sku } });
    if (skuExists) return next(createError('A product with this SKU already exists.', 409, 'DUPLICATE'));

    const product = await prisma.product.create({
      data: {
        name: String(name).trim(),
        sku: String(sku).trim().toUpperCase(),
        capacityKg: parseFloat(String(capacityKg)),
        category: String(category).trim(),
        sellingPrice: parseFloat(String(sellingPrice)),
        inventory: {
          create: {
            fullOnHand: 0,
            fullReserved: 0,
            emptyOnHand: 0,
            lowStockThreshold: lowStockThreshold ? parseInt(String(lowStockThreshold)) : 10,
          },
        },
      },
      include: { inventory: true },
    });

    res.status(201).json({ ok: true, data: product });
  } catch (err) {
    next(err);
  }
});

// PUT /api/products/:id
router.put('/:id', requirePermission('edit:products'), async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { id } = req.params;
    const existing = await prisma.product.findUnique({ where: { id } });
    if (!existing) return next(createError('Product not found.', 404, 'NOT_FOUND'));

    const { name, sellingPrice, category, isActive, lowStockThreshold } = req.body;
    const productData: Record<string, unknown> = {};
    if (name !== undefined) productData.name = String(name).trim();
    if (sellingPrice !== undefined) productData.sellingPrice = parseFloat(String(sellingPrice));
    if (category !== undefined) productData.category = String(category).trim();
    if (isActive !== undefined) productData.isActive = Boolean(isActive);

    const product = await prisma.product.update({
      where: { id },
      data: productData,
      include: { inventory: true },
    });

    // Update lowStockThreshold on inventory if provided
    if (lowStockThreshold !== undefined && product.inventory) {
      await prisma.inventoryItem.update({
        where: { productId: id },
        data: { lowStockThreshold: parseInt(String(lowStockThreshold)) },
      });
    }

    res.json({ ok: true, data: product });
  } catch (err) {
    next(err);
  }
});

export default router;
