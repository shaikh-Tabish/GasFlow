import { PrismaClient, UserRole } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  console.log('🌱 Starting Clean GasFlow Database Setup...');

  // Clean existing tables in reverse dependency order
  await prisma.payment.deleteMany();
  await prisma.invoiceItem.deleteMany();
  await prisma.invoice.deleteMany();
  await prisma.deliveryItem.deleteMany();
  await prisma.delivery.deleteMany();
  await prisma.orderItem.deleteMany();
  await prisma.order.deleteMany();
  await prisma.inventoryTransaction.deleteMany();
  await prisma.inventoryItem.deleteMany();
  await prisma.purchaseItem.deleteMany();
  await prisma.purchase.deleteMany();
  await prisma.product.deleteMany();
  await prisma.customer.deleteMany();
  await prisma.supplier.deleteMany();
  await prisma.user.deleteMany();

  console.log('🧹 Purged all existing records.');

  // 1. Initial Administrator User
  const defaultPasswordHash = await bcrypt.hash('gasflow123', 10);
  const adminUser = await prisma.user.create({
    data: {
      id: 'u-admin',
      name: 'Administrator',
      email: 'admin@gasflow.in',
      password: defaultPasswordHash,
      role: UserRole.ADMIN,
      phone: '+91 98000 00000',
      isActive: true,
    },
  });
  console.log(`✅ Created initial Administrator: ${adminUser.email}`);

  // 2. Standard LPG Cylinder SKUs & 0 Stock Inventory
  const products = [
    {
      id: 'p-19',
      name: '19 kg Commercial LPG',
      sku: 'CYL-19KG',
      capacityKg: 19,
      category: 'Commercial Standard',
      sellingPrice: 1850,
      isActive: true,
      lowStockThreshold: 20,
    },
    {
      id: 'p-47',
      name: '47.5 kg Heavy Commercial (LOT)',
      sku: 'CYL-47KG',
      capacityKg: 47.5,
      category: 'Heavy Duty / LOT',
      sellingPrice: 4620,
      isActive: true,
      lowStockThreshold: 8,
    },
    {
      id: 'p-35',
      name: '35 kg Industrial Cylinder',
      sku: 'CYL-35KG',
      capacityKg: 35,
      category: 'Industrial Manifold',
      sellingPrice: 3420,
      isActive: true,
      lowStockThreshold: 15,
    },
    {
      id: 'p-05',
      name: '5 kg FTL Commercial',
      sku: 'CYL-05KG',
      capacityKg: 5,
      category: 'Compact / Quick Swap',
      sellingPrice: 540,
      isActive: true,
      lowStockThreshold: 10,
    },
  ];

  for (const p of products) {
    const { lowStockThreshold, ...prodData } = p;
    await prisma.product.create({
      data: {
        ...prodData,
        inventory: {
          create: {
            fullOnHand: 0,
            fullReserved: 0,
            emptyOnHand: 0,
            lowStockThreshold,
          },
        },
      },
    });
  }
  console.log(`✅ Created ${products.length} standard LPG products with clean 0-stock inventory.`);

  // 3. Primary LPG Supplier (Go Gas)
  const supplier = await prisma.supplier.create({
    data: {
      id: 's-gogas',
      name: 'Go Gas',
      contactPerson: 'Depot Manager',
      phone: '+91 22 4000 0000',
      address: 'Go Gas Bottling Plant & Terminal',
      isActive: true,
    },
  });
  console.log(`✅ Created primary supplier: ${supplier.name}`);

  console.log('🎉 GasFlow Clean Database Ready for Use!');
}

main()
  .catch((e) => {
    console.error('❌ Error during setup:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
