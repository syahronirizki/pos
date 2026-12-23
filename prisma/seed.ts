import { PrismaClient, Permission, ProductStatus, CustomerMembershipLevel } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  console.log('🌱 Starting database seed...');

  // Create default tenant
  const tenant = await prisma.tenant.upsert({
    where: { slug: 'demo' },
    update: {},
    create: {
      name: 'Demo Store',
      slug: 'demo',
      currency: 'IDR',
      timezone: 'Asia/Jakarta',
      settings: {
        general: {
          businessName: 'Demo Store',
          address: 'Jl. Sudirman No. 123, Jakarta',
          phone: '+62 21 1234567',
          email: 'info@demostore.com',
          taxId: '12.345.678.9-012.000',
        },
        tax: {
          defaultTaxRate: 11,
          taxInclusive: false,
          serviceChargeRate: 0,
          serviceChargeInclusive: false,
        },
        payment: {
          acceptedMethods: ['CASH', 'QRIS', 'DEBIT_CARD', 'CREDIT_CARD', 'BANK_TRANSFER', 'E_WALLET'],
          cashRounding: 'ROUND_NEAREST',
          cashRoundingUnit: 100,
        },
        receipt: {
          header: 'Thank you for shopping with us!',
          footer: 'Please keep this receipt for warranty/returns',
          showLogo: true,
          showTaxBreakdown: true,
          showLoyaltyPoints: true,
          printCopies: 1,
        },
        inventory: {
          lowStockAlertThreshold: 10,
          allowNegativeStock: false,
          autoReorderEnabled: false,
        },
        pos: {
          quickAmounts: [50000, 100000, 200000, 500000],
          requireCustomerForDiscount: false,
          holdTransactionTimeout: 60,
        },
      },
    },
  });

  console.log('✅ Tenant created:', tenant.name);

  // Create default roles with permissions
  const rolePermissions: Record<string, Permission[]> = {
    SUPER_ADMIN: Object.values(Permission),
    OWNER: [
      'USER_CREATE', 'USER_READ', 'USER_UPDATE', 'USER_DELETE',
      'ROLE_MANAGE', 'PERMISSION_MANAGE',
      'BRANCH_CREATE', 'BRANCH_READ', 'BRANCH_UPDATE', 'BRANCH_DELETE',
      'PRODUCT_CREATE', 'PRODUCT_READ', 'PRODUCT_UPDATE', 'PRODUCT_DELETE', 'PRODUCT_ARCHIVE', 'PRODUCT_BULK_IMPORT', 'PRODUCT_BULK_EXPORT',
      'INVENTORY_READ', 'INVENTORY_ADJUST', 'INVENTORY_TRANSFER', 'INVENTORY_OPNAME', 'INVENTORY_PURCHASE_ORDER', 'INVENTORY_RECEIVE', 'INVENTORY_VALUATION',
      'TRANSACTION_CREATE', 'TRANSACTION_READ', 'TRANSACTION_HOLD', 'TRANSACTION_RESUME', 'TRANSACTION_CANCEL', 'TRANSACTION_REFUND', 'TRANSACTION_VOID', 'TRANSACTION_REPRINT',
      'PAYMENT_PROCESS', 'PAYMENT_REFUND', 'PAYMENT_RECONCILE',
      'CUSTOMER_CREATE', 'CUSTOMER_READ', 'CUSTOMER_UPDATE', 'CUSTOMER_DELETE', 'CUSTOMER_LOYALTY',
      'EMPLOYEE_CREATE', 'EMPLOYEE_READ', 'EMPLOYEE_UPDATE', 'EMPLOYEE_DELETE', 'EMPLOYEE_SHIFT_MANAGE',
      'REPORT_SALES', 'REPORT_INVENTORY', 'REPORT_FINANCIAL', 'REPORT_EMPLOYEE', 'REPORT_EXPORT',
      'SETTINGS_GENERAL', 'SETTINGS_TAX', 'SETTINGS_PAYMENT', 'SETTINGS_RECEIPT',
    ],
    MANAGER: [
      'USER_READ', 'USER_UPDATE',
      'BRANCH_READ', 'BRANCH_UPDATE',
      'PRODUCT_CREATE', 'PRODUCT_READ', 'PRODUCT_UPDATE', 'PRODUCT_ARCHIVE', 'PRODUCT_BULK_IMPORT', 'PRODUCT_BULK_EXPORT',
      'INVENTORY_READ', 'INVENTORY_ADJUST', 'INVENTORY_TRANSFER', 'INVENTORY_OPNAME', 'INVENTORY_PURCHASE_ORDER', 'INVENTORY_RECEIVE', 'INVENTORY_VALUATION',
      'TRANSACTION_CREATE', 'TRANSACTION_READ', 'TRANSACTION_HOLD', 'TRANSACTION_RESUME', 'TRANSACTION_CANCEL', 'TRANSACTION_REFUND', 'TRANSACTION_VOID', 'TRANSACTION_REPRINT',
      'PAYMENT_PROCESS', 'PAYMENT_REFUND', 'PAYMENT_RECONCILE',
      'CUSTOMER_CREATE', 'CUSTOMER_READ', 'CUSTOMER_UPDATE', 'CUSTOMER_LOYALTY',
      'EMPLOYEE_CREATE', 'EMPLOYEE_READ', 'EMPLOYEE_UPDATE', 'EMPLOYEE_SHIFT_MANAGE',
      'REPORT_SALES', 'REPORT_INVENTORY', 'REPORT_FINANCIAL', 'REPORT_EMPLOYEE', 'REPORT_EXPORT',
      'SETTINGS_GENERAL', 'SETTINGS_TAX', 'SETTINGS_PAYMENT', 'SETTINGS_RECEIPT',
    ],
    CASHIER: [
      'PRODUCT_READ',
      'INVENTORY_READ',
      'TRANSACTION_CREATE', 'TRANSACTION_READ', 'TRANSACTION_HOLD', 'TRANSACTION_RESUME', 'TRANSACTION_CANCEL',
      'PAYMENT_PROCESS',
      'CUSTOMER_READ', 'CUSTOMER_CREATE',
      'EMPLOYEE_READ', 'EMPLOYEE_SHIFT_MANAGE',
    ],
    INVENTORY_STAFF: [
      'PRODUCT_CREATE', 'PRODUCT_READ', 'PRODUCT_UPDATE', 'PRODUCT_ARCHIVE', 'PRODUCT_BULK_IMPORT', 'PRODUCT_BULK_EXPORT',
      'INVENTORY_READ', 'INVENTORY_ADJUST', 'INVENTORY_TRANSFER', 'INVENTORY_OPNAME', 'INVENTORY_PURCHASE_ORDER', 'INVENTORY_RECEIVE', 'INVENTORY_VALUATION',
      'CUSTOMER_READ',
      'REPORT_INVENTORY', 'REPORT_EXPORT',
    ],
  };

  // Create roles
  for (const [roleName, permissions] of Object.entries(rolePermissions)) {
    const role = await prisma.role.upsert({
      where: { tenantId_name: { name: roleName, tenantId: tenant.id } },
      update: {},
      create: {
        tenantId: tenant.id,
        name: roleName,
        description: `Default ${roleName} role`,
        isSystem: true,
        permissions: {
          create: permissions.map((p) => ({ permission: p })),
        },
      },
    });
    console.log(`✅ Role created: ${role.name}`);
  }

  // Create main branch
  const mainBranch = await prisma.branch.upsert({
    where: { tenantId_code: { tenantId: tenant.id, code: 'MAIN' } },
    update: {},
    create: {
      tenantId: tenant.id,
      name: 'Main Store',
      code: 'MAIN',
      address: 'Jl. Sudirman No. 123, Jakarta',
      phone: '+62 21 1234567',
      email: 'main@demostore.com',
      isMain: true,
      isActive: true,
    },
  });

  console.log('✅ Main branch created:', mainBranch.name);

  // Create admin user
  const passwordHash = await bcrypt.hash('password123', 12);
  const pinHash = await bcrypt.hash('123456', 12);

  const adminUser = await prisma.user.upsert({
    where: { tenantId_email: { email: 'admin@pospro.com', tenantId: tenant.id } },
    update: {},
    create: {
      tenantId: tenant.id,
      email: 'admin@pospro.com',
      name: 'Admin User',
      passwordHash,
      isActive: true,
      emailVerified: new Date(),
    },
  });

  console.log('✅ Admin user created:', adminUser.email);

  // Create admin employee
  const ownerRole = await prisma.role.findFirst({
    where: { name: 'OWNER', tenantId: tenant.id },
  });

  const adminEmployee = await prisma.employee.upsert({
    where: { tenantId_employeeCode: { employeeCode: 'EMP-001', tenantId: tenant.id } },
    update: {},
    create: {
      tenantId: tenant.id,
      branchId: mainBranch.id,
      userId: adminUser.id,
      employeeCode: 'EMP-001',
      firstName: 'Admin',
      lastName: 'User',
      phone: '+62 812 3456 7890',
      roleId: ownerRole!.id,
      pinHash,
      isActive: true,
      hireDate: new Date(),
    },
  });

  console.log('✅ Admin employee created:', adminEmployee.employeeCode);

  // Create cashier user
  const cashierUser = await prisma.user.upsert({
    where: { tenantId_email: { email: 'cashier@pospro.com', tenantId: tenant.id } },
    update: {},
    create: {
      tenantId: tenant.id,
      email: 'cashier@pospro.com',
      name: 'Cashier User',
      passwordHash,
      isActive: true,
      emailVerified: new Date(),
    },
  });

  const cashierRole = await prisma.role.findFirst({
    where: { name: 'CASHIER', tenantId: tenant.id },
  });

  const cashierEmployee = await prisma.employee.upsert({
    where: { tenantId_employeeCode: { employeeCode: 'EMP-002', tenantId: tenant.id } },
    update: {},
    create: {
      tenantId: tenant.id,
      branchId: mainBranch.id,
      userId: cashierUser.id,
      employeeCode: 'EMP-002',
      firstName: 'Cashier',
      lastName: 'User',
      phone: '+62 812 3456 7891',
      roleId: cashierRole!.id,
      pinHash,
      isActive: true,
      hireDate: new Date(),
    },
  });

  console.log('✅ Cashier employee created:', cashierEmployee.employeeCode);

  // Create inventory staff user
  const inventoryUser = await prisma.user.upsert({
    where: { tenantId_email: { email: 'inventory@pospro.com', tenantId: tenant.id } },
    update: {},
    create: {
      tenantId: tenant.id,
      email: 'inventory@pospro.com',
      name: 'Inventory Staff',
      passwordHash,
      isActive: true,
      emailVerified: new Date(),
    },
  });

  const inventoryRole = await prisma.role.findFirst({
    where: { name: 'INVENTORY_STAFF', tenantId: tenant.id },
  });

  const inventoryEmployee = await prisma.employee.upsert({
    where: { tenantId_employeeCode: { employeeCode: 'EMP-003', tenantId: tenant.id } },
    update: {},
    create: {
      tenantId: tenant.id,
      branchId: mainBranch.id,
      userId: inventoryUser.id,
      employeeCode: 'EMP-003',
      firstName: 'Inventory',
      lastName: 'Staff',
      phone: '+62 812 3456 7892',
      roleId: inventoryRole!.id,
      pinHash,
      isActive: true,
      hireDate: new Date(),
    },
  });

  console.log('✅ Inventory employee created:', inventoryEmployee.employeeCode);

  // Create categories
  // parentId is nullable: Postgres treats NULLs as distinct, so compound-unique upsert can't match. Find-or-create instead.
  const topCategory = async (name: string, description: string, sortOrder: number) =>
    (await prisma.category.findFirst({ where: { tenantId: tenant.id, name, parentId: null } })) ??
    prisma.category.create({ data: { tenantId: tenant.id, name, description, sortOrder, isActive: true } });

  const beveragesCategory = await topCategory('Beverages', 'Drinks and beverages', 1);
  const snacksCategory = await topCategory('Snacks', 'Snacks and light meals', 2);
  const foodCategory = await topCategory('Food', 'Main dishes and meals', 3);

  console.log('✅ Categories created');

  // Create products
  const products = [
    {
      name: 'Coffee Beans 500g',
      sku: 'COF-500',
      barcode: '1234567890123',
      description: 'Premium Arabica coffee beans, medium roast',
      costPrice: 55000,
      sellingPrice: 85000,
      categoryId: beveragesCategory.id,
      trackInventory: true,
      lowStockThreshold: 10,
    },
    {
      name: 'Green Tea 250ml',
      sku: 'TEA-250',
      barcode: '1234567890124',
      description: 'Refreshing green tea, sugar-free',
      costPrice: 7000,
      sellingPrice: 12000,
      categoryId: beveragesCategory.id,
      trackInventory: true,
      lowStockThreshold: 20,
    },
    {
      name: 'Chocolate Bar',
      sku: 'SNK-CHO',
      barcode: '1234567890125',
      description: 'Dark chocolate 70% cocoa',
      costPrice: 11000,
      sellingPrice: 18000,
      categoryId: snacksCategory.id,
      trackInventory: true,
      lowStockThreshold: 15,
    },
    {
      name: 'Potato Chips',
      sku: 'SNK-CHI',
      barcode: '1234567890126',
      description: 'Crispy potato chips, original flavor',
      costPrice: 14000,
      sellingPrice: 22000,
      categoryId: snacksCategory.id,
      trackInventory: true,
      lowStockThreshold: 10,
    },
    {
      name: 'Chicken Sandwich',
      sku: 'FOD-SAN',
      barcode: '1234567890127',
      description: 'Grilled chicken sandwich with lettuce and tomato',
      costPrice: 22000,
      sellingPrice: 35000,
      categoryId: foodCategory.id,
      trackInventory: true,
      lowStockThreshold: 5,
    },
    {
      name: 'Beef Burger',
      sku: 'FOD-BUR',
      barcode: '1234567890128',
      description: 'Juicy beef burger with cheese and special sauce',
      costPrice: 28000,
      sellingPrice: 45000,
      categoryId: foodCategory.id,
      trackInventory: true,
      lowStockThreshold: 5,
    },
  ];

  for (const productData of products) {
    const product = await prisma.product.upsert({
      where: { tenantId_sku: { sku: productData.sku, tenantId: tenant.id } },
      update: {},
      create: {
        tenantId: tenant.id,
        ...productData,
        status: ProductStatus.ACTIVE,
      },
    });
    console.log(`✅ Product created: ${product.name}`);
  }

  // Create inventory for main branch
  const allProducts = await prisma.product.findMany({
    where: { tenantId: tenant.id },
  });

  for (const product of allProducts) {
    const existing = await prisma.inventory.findFirst({
      where: { branchId: mainBranch.id, productId: product.id, variantId: null },
    });
    if (!existing) {
      await prisma.inventory.create({
        data: {
          tenantId: tenant.id,
          branchId: mainBranch.id,
          productId: product.id,
          quantity: Math.floor(Math.random() * 100) + 20,
          reservedQty: 0,
        },
      });
    }
  }

  console.log('✅ Inventory initialized');

  // Create sample customers
  const customers = [
    {
      firstName: 'John',
      lastName: 'Doe',
      email: 'john@example.com',
      phone: '081234567890',
      address: 'Jl. Thamrin No. 10, Jakarta',
      membershipLevel: CustomerMembershipLevel.GOLD,
      loyaltyPoints: 1250,
    },
    {
      firstName: 'Jane',
      lastName: 'Smith',
      email: 'jane@example.com',
      phone: '081234567891',
      address: 'Jl. Sudirman No. 45, Jakarta',
      membershipLevel: CustomerMembershipLevel.SILVER,
      loyaltyPoints: 500,
    },
    {
      firstName: 'Bob',
      lastName: 'Wilson',
      email: 'bob@example.com',
      phone: '081234567892',
      address: 'Jl. Gatot Subroto No. 20, Jakarta',
      membershipLevel: CustomerMembershipLevel.BRONZE,
      loyaltyPoints: 50,
    },
  ];

  for (const customerData of customers) {
    await prisma.customer.upsert({
      where: { tenantId_email: { email: customerData.email!, tenantId: tenant.id } },
      update: {},
      create: {
        tenantId: tenant.id,
        customerCode: `CUST-${Math.random().toString(36).substring(2, 8).toUpperCase()}`,
        ...customerData,
        isActive: true,
      },
    });
  }

  console.log('✅ Sample customers created');

  // Create supplier
  const supplier = await prisma.supplier.upsert({
    where: { id: 'supplier-1' },
    update: {},
    create: {
      id: 'supplier-1',
      tenantId: tenant.id,
      name: 'PT Coffee Supply Indonesia',
      contactPerson: 'Budi Santoso',
      email: 'budi@coffeesupply.co.id',
      phone: '021-555-1234',
      address: 'Jl. Raya Bogor KM 25, Jakarta',
      taxId: '12.345.678.9-012.000',
      paymentTerms: 30,
      isActive: true,
    },
  });

  console.log('✅ Supplier created:', supplier.name);

  // Create sample discounts
  await prisma.discount.upsert({
    where: { tenantId_code: { code: 'MEMBER10', tenantId: tenant.id } },
    update: {},
    create: {
      tenantId: tenant.id,
      name: 'Member 10% Off',
      description: '10% discount for members',
      type: 'PERCENTAGE',
      value: 10,
      applicableTo: 'ALL',
      isActive: true,
      requiresCode: true,
      code: 'MEMBER10',
      stackable: false,
      priority: 10,
    },
  });

  await prisma.discount.upsert({
    where: { tenantId_code: { code: 'SAVE5K', tenantId: tenant.id } },
    update: {},
    create: {
      tenantId: tenant.id,
      name: 'Save Rp 5.000',
      description: 'Flat Rp 5.000 off minimum purchase Rp 50.000',
      type: 'FIXED_AMOUNT',
      value: 5000,
      minPurchaseAmount: 50000,
      applicableTo: 'ALL',
      isActive: true,
      requiresCode: true,
      code: 'SAVE5K',
      stackable: false,
      priority: 5,
    },
  });

  console.log('✅ Sample discounts created');

  // Create default settings
  const settings = [
    { key: 'business.name', value: 'Demo Store', category: 'GENERAL', isPublic: true },
    { key: 'business.address', value: 'Jl. Sudirman No. 123, Jakarta', category: 'GENERAL', isPublic: true },
    { key: 'business.phone', value: '+62 21 1234567', category: 'GENERAL', isPublic: true },
    { key: 'business.email', value: 'info@demostore.com', category: 'GENERAL', isPublic: true },
    { key: 'tax.defaultRate', value: 11, category: 'TAX', isPublic: true },
    { key: 'tax.inclusive', value: false, category: 'TAX', isPublic: true },
    { key: 'payment.acceptedMethods', value: ['CASH', 'QRIS', 'DEBIT_CARD', 'CREDIT_CARD', 'BANK_TRANSFER', 'E_WALLET'], category: 'PAYMENT', isPublic: true },
    { key: 'receipt.header', value: 'Thank you for shopping with us!', category: 'RECEIPT', isPublic: true },
    { key: 'receipt.footer', value: 'Please keep this receipt for warranty/returns', category: 'RECEIPT', isPublic: true },
    { key: 'inventory.lowStockThreshold', value: 10, category: 'INVENTORY', isPublic: true },
  ];

  for (const setting of settings) {
    await prisma.setting.upsert({
      where: { tenantId_key: { key: setting.key, tenantId: tenant.id } },
      update: {},
      create: {
        tenantId: tenant.id,
        ...setting,
      },
    });
  }

  console.log('✅ Default settings created');

  console.log('🎉 Database seed completed successfully!');
}

main()
  .catch((e) => {
    console.error('❌ Seed failed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });