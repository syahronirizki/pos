'use server';

import { auth } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { hasPermission, assertPermission } from '@/lib/permissions';
import { PERMISSIONS } from '@/lib/permissions';
import { ProductInput, ProductSearchParams, ProductWithRelations } from '@/types';
import { generateSKU, slugify } from '@/lib/utils';
import { toPlain } from '@/lib/serialize';
import { revalidatePath } from 'next/cache';
import { Prisma } from '@prisma/client';

/**
 * Get products with search, filter, and pagination
 */
export async function getProducts(params: ProductSearchParams = {}): Promise<{
  products: ProductWithRelations[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}> {
  const session = await auth();
  assertPermission(session?.user, PERMISSIONS.PRODUCT.READ);

  const {
    query,
    categoryId,
    status = 'ACTIVE',
    lowStock,
    sortBy = 'name',
    sortOrder = 'asc',
    page = 1,
    limit = 20,
  } = params;

  const tenantId = session!.user.tenantId;
  const branchIds = session!.user.branchIds;

  const where: Prisma.ProductWhereInput = {
    tenantId,
    status,
    ...(categoryId && { categoryId }),
    ...(query && {
      OR: [
        { name: { contains: query, mode: 'insensitive' } },
        { sku: { contains: query, mode: 'insensitive' } },
        { barcode: { contains: query, mode: 'insensitive' } },
        { description: { contains: query, mode: 'insensitive' } },
      ],
    }),
  };

  // Low stock filter requires joining with inventory
  if (lowStock) {
    // Prisma can't compare columns across models, so find matching IDs in SQL.
    const lowStockRows = await prisma.$queryRaw<{ id: string }[]>`
      SELECT DISTINCT p.id FROM "Product" p
      JOIN "Inventory" i ON i."productId" = p.id
      WHERE p."tenantId" = ${tenantId}
        AND i."branchId" = ANY(${branchIds})
        AND i.quantity <= p."lowStockThreshold"`;
    where.id = { in: lowStockRows.map((r) => r.id) };
  }

  const orderBy: Prisma.ProductOrderByWithRelationInput = {
    [sortBy]: sortOrder,
  };

  const [products, total] = await Promise.all([
    prisma.product.findMany({
      where,
      orderBy,
      skip: (page - 1) * limit,
      take: limit,
      include: {
        category: { select: { id: true, name: true } },
        variants: {
          where: { isActive: true },
          include: {
            inventories: {
              where: { branchId: { in: branchIds } },
              include: { branch: { select: { id: true, name: true, code: true } } },
            },
          },
          orderBy: { sortOrder: 'asc' },
        },
        inventories: {
          where: { branchId: { in: branchIds } },
          include: { branch: { select: { id: true, name: true, code: true } } },
        },
      },
    }),
    prisma.product.count({ where }),
  ]);

  return {
    products: toPlain(products) as ProductWithRelations[],
    total,
    page,
    limit,
    totalPages: Math.ceil(total / limit),
  };
}

/**
 * Products for the POS grid: active items with stock at one branch, as plain numbers.
 */
export async function getPosProducts(branchId: string) {
  const session = await auth();
  assertPermission(session?.user, PERMISSIONS.PRODUCT.READ);

  const { tenantId, branchIds, role } = session!.user;
  if (!branchIds.includes(branchId) && !['OWNER', 'SUPER_ADMIN'].includes(role)) {
    throw new Error('FORBIDDEN: No access to this branch');
  }

  // ponytail: loads whole catalog; switch to paged getProducts once catalogs exceed ~500 items.
  const products = await prisma.product.findMany({
    where: { tenantId, status: 'ACTIVE', deletedAt: null },
    orderBy: { name: 'asc' },
    take: 500,
    select: {
      id: true,
      name: true,
      sku: true,
      barcode: true,
      sellingPrice: true,
      costPrice: true,
      image: true,
      trackInventory: true,
      allowNegativeStock: true,
      lowStockThreshold: true,
      category: { select: { id: true, name: true } },
      inventories: { where: { branchId, variantId: null }, select: { quantity: true, reservedQty: true } },
    },
  });

  return products.map((p) => ({
    ...p,
    sellingPrice: Number(p.sellingPrice),
    costPrice: Number(p.costPrice),
    variants: [] as unknown[],
    inventories: p.inventories.map((i) => ({ quantity: Number(i.quantity), reservedQty: Number(i.reservedQty) })),
  }));
}

/**
 * Get single product by ID
 */
export async function getProduct(id: string): Promise<ProductWithRelations | null> {
  const session = await auth();
  assertPermission(session?.user, PERMISSIONS.PRODUCT.READ);

  const product = await prisma.product.findFirst({
    where: { id, tenantId: session!.user.tenantId },
    include: {
      category: { select: { id: true, name: true } },
      variants: {
        where: { isActive: true },
        include: {
          inventories: {
            include: { branch: { select: { id: true, name: true, code: true } } },
          },
        },
        orderBy: { sortOrder: 'asc' },
      },
      inventories: {
        include: { branch: { select: { id: true, name: true, code: true } } },
      },
      images: { orderBy: { sortOrder: 'asc' } },
    },
  });

  return toPlain(product) as ProductWithRelations | null;
}

/**
 * Get product by barcode (for POS scanning)
 */
export async function getProductByBarcode(barcode: string) {
  const session = await auth();
  assertPermission(session?.user, PERMISSIONS.PRODUCT.READ);

  const product = await prisma.product.findFirst({
    where: {
      tenantId: session!.user.tenantId,
      OR: [
        { barcode },
        { variants: { some: { barcode } } },
      ],
      status: 'ACTIVE',
    },
    include: {
      variants: {
        where: { isActive: true },
        include: {
          inventories: {
            where: { branchId: { in: session!.user.branchIds } },
            include: { branch: true },
          },
        },
      },
      inventories: {
        where: { branchId: { in: session!.user.branchIds } },
        include: { branch: true },
      },
    },
  });

  if (!product) return null;

  // If barcode matches variant, return variant data
  const matchedVariant = product.variants.find((v) => v.barcode === barcode);
  if (matchedVariant) {
    return {
      ...product,
      matchedVariant,
      selectedVariant: matchedVariant,
    };
  }

  return product;
}

/**
 * Create new product
 */
export async function createProduct(input: ProductInput): Promise<{ success: boolean; data?: ProductWithRelations; error?: string }> {
  const session = await auth();
  assertPermission(session?.user, PERMISSIONS.PRODUCT.CREATE);

  const tenantId = session!.user.tenantId;

  try {
    // Generate SKU if not provided
    const sku = input.sku || generateSKU(input.name);

    // Check SKU uniqueness
    const existingSku = await prisma.product.findUnique({
      where: { tenantId_sku: { sku, tenantId } },
    });
    if (existingSku) {
      return { success: false, error: 'SKU already exists' };
    }

    // Check barcode uniqueness if provided
    if (input.barcode) {
      const existingBarcode = await prisma.product.findFirst({
        where: { tenantId, barcode: input.barcode },
      });
      if (existingBarcode) {
        return { success: false, error: 'Barcode already exists' };
      }
    }

    // Validate variant barcodes
    if (input.variants?.length) {
      for (const variant of input.variants) {
        if (variant.barcode) {
          const existing = await prisma.productVariant.findFirst({
            where: { product: { tenantId }, barcode: variant.barcode },
          });
          if (existing) {
            return { success: false, error: `Variant barcode ${variant.barcode} already exists` };
          }
        }
      }
    }

    const product = await prisma.product.create({
      data: {
        tenantId,
        categoryId: input.categoryId,
        sku,
        barcode: input.barcode,
        name: input.name,
        description: input.description,
        costPrice: input.costPrice,
        sellingPrice: input.sellingPrice,
        compareAtPrice: input.compareAtPrice,
        trackInventory: input.trackInventory ?? true,
        allowNegativeStock: input.allowNegativeStock ?? false,
        lowStockThreshold: input.lowStockThreshold ?? 10,
        weight: input.weight,
        dimensions: input.dimensions,
        tags: input.tags ?? [],
        variants: input.variants
          ? {
              create: input.variants.map((v, index) => ({
                sku: v.sku || `${sku}-${v.name.toUpperCase().replace(/\s+/g, '-')}`,
                barcode: v.barcode,
                name: v.name,
                attributes: v.attributes,
                costPrice: v.costPrice,
                sellingPrice: v.sellingPrice,
                compareAtPrice: v.compareAtPrice,
                trackInventory: v.trackInventory ?? true,
                lowStockThreshold: v.lowStockThreshold ?? 5,
                weight: v.weight,
                sortOrder: v.sortOrder ?? index,
              })),
            }
          : undefined,
        images: input.images
          ? {
              create: input.images.map((url, index) => ({
                url,
                sortOrder: index,
                isPrimary: index === 0,
              })),
            }
          : undefined,
      },
      include: {
        category: { select: { id: true, name: true } },
        variants: {
          where: { isActive: true },
          orderBy: { sortOrder: 'asc' },
          include: {
            inventories: {
              where: { branchId: { in: session!.user.branchIds } },
              include: { branch: { select: { id: true, name: true, code: true } } },
            },
          },
        },
        inventories: { include: { branch: { select: { id: true, name: true, code: true } } } },
        images: { orderBy: { sortOrder: 'asc' } },
      },
    });

    // Create inventory records for all branches
    const branches = await prisma.branch.findMany({
      where: { tenantId, isActive: true },
      select: { id: true },
    });

    await prisma.inventory.createMany({
      data: branches.map((branch) => ({
        tenantId,
        branchId: branch.id,
        productId: product.id,
        quantity: 0,
        reservedQty: 0,
      })),
      skipDuplicates: true,
    });

    // Create variant inventories
    if (product.variants.length) {
      await prisma.inventory.createMany({
        data: product.variants.flatMap((variant) =>
          branches.map((branch) => ({
            tenantId,
            branchId: branch.id,
            productId: product.id,
            variantId: variant.id,
            quantity: 0,
            reservedQty: 0,
          }))
        ),
        skipDuplicates: true,
      });
    }

    // Audit log
    await prisma.auditLog.create({
      data: {
        tenantId,
        userId: session!.user.id,
        employeeId: session!.user.employeeId,
        action: 'CREATE',
        entityType: 'Product',
        entityId: product.id,
        newValues: { name: product.name, sku: product.sku },
      },
    });

    revalidatePath('/products');
    revalidatePath('/pos');

    return { success: true, data: toPlain(product) as ProductWithRelations };
  } catch (error) {
    console.error('Create product error:', error);
    return { success: false, error: 'Failed to create product' };
  }
}

/**
 * Update product
 */
export async function updateProduct(
  id: string,
  input: Partial<ProductInput>
): Promise<{ success: boolean; data?: ProductWithRelations; error?: string }> {
  const session = await auth();
  assertPermission(session?.user, PERMISSIONS.PRODUCT.UPDATE);

  const tenantId = session!.user.tenantId;

  try {
    const existing = await prisma.product.findFirst({
      where: { id, tenantId },
    });

    if (!existing) {
      return { success: false, error: 'Product not found' };
    }

    // Check SKU uniqueness if changing
    if (input.sku && input.sku !== existing.sku) {
      const existingSku = await prisma.product.findUnique({
        where: { tenantId_sku: { sku: input.sku, tenantId } },
      });
      if (existingSku) {
        return { success: false, error: 'SKU already exists' };
      }
    }

    // Check barcode uniqueness if changing
    if (input.barcode && input.barcode !== existing.barcode) {
      const existingBarcode = await prisma.product.findFirst({
        where: { tenantId, barcode: input.barcode, NOT: { id } },
      });
      if (existingBarcode) {
        return { success: false, error: 'Barcode already exists' };
      }
    }

    // Prepare update data
    const updateData: Prisma.ProductUncheckedUpdateInput = {};
    
    if (input.name !== undefined) updateData.name = input.name;
    if (input.description !== undefined) updateData.description = input.description;
    if (input.categoryId !== undefined) updateData.categoryId = input.categoryId;
    if (input.sku !== undefined) updateData.sku = input.sku;
    if (input.barcode !== undefined) updateData.barcode = input.barcode;
    if (input.costPrice !== undefined) updateData.costPrice = input.costPrice;
    if (input.sellingPrice !== undefined) updateData.sellingPrice = input.sellingPrice;
    if (input.compareAtPrice !== undefined) updateData.compareAtPrice = input.compareAtPrice;
    if (input.trackInventory !== undefined) updateData.trackInventory = input.trackInventory;
    if (input.allowNegativeStock !== undefined) updateData.allowNegativeStock = input.allowNegativeStock;
    if (input.lowStockThreshold !== undefined) updateData.lowStockThreshold = input.lowStockThreshold;
    if (input.weight !== undefined) updateData.weight = input.weight;
    if (input.dimensions !== undefined) updateData.dimensions = input.dimensions;
    if (input.tags !== undefined) updateData.tags = input.tags;
    if (input.status !== undefined) updateData.status = input.status;

    const product = await prisma.product.update({
      where: { id },
      data: updateData,
      include: {
        category: { select: { id: true, name: true } },
        variants: {
          where: { isActive: true },
          orderBy: { sortOrder: 'asc' },
          include: {
            inventories: {
              where: { branchId: { in: session!.user.branchIds } },
              include: { branch: { select: { id: true, name: true, code: true } } },
            },
          },
        },
        inventories: { include: { branch: { select: { id: true, name: true, code: true } } } },
        images: { orderBy: { sortOrder: 'asc' } },
      },
    });

    // Audit log
    await prisma.auditLog.create({
      data: {
        tenantId,
        userId: session!.user.id,
        employeeId: session!.user.employeeId,
        action: 'UPDATE',
        entityType: 'Product',
        entityId: product.id,
        oldValues: { name: existing.name, sku: existing.sku, sellingPrice: existing.sellingPrice },
        newValues: { name: product.name, sku: product.sku, sellingPrice: product.sellingPrice },
      },
    });

    revalidatePath('/products');
    revalidatePath(`/products/${id}`);
    revalidatePath('/pos');

    return { success: true, data: toPlain(product) as ProductWithRelations };
  } catch (error) {
    console.error('Update product error:', error);
    return { success: false, error: 'Failed to update product' };
  }
}

/**
 * Archive product (soft delete)
 */
export async function archiveProduct(id: string): Promise<{ success: boolean; error?: string }> {
  const session = await auth();
  assertPermission(session?.user, PERMISSIONS.PRODUCT.ARCHIVE);

  const tenantId = session!.user.tenantId;

  try {
    const product = await prisma.product.findFirst({
      where: { id, tenantId },
    });

    if (!product) {
      return { success: false, error: 'Product not found' };
    }

    await prisma.product.update({
      where: { id },
      data: { status: 'ARCHIVED' },
    });

    await prisma.auditLog.create({
      data: {
        tenantId,
        userId: session!.user.id,
        employeeId: session!.user.employeeId,
        action: 'UPDATE',
        entityType: 'Product',
        entityId: id,
        oldValues: { status: 'ACTIVE' },
        newValues: { status: 'ARCHIVED' },
      },
    });

    revalidatePath('/products');
    revalidatePath('/pos');

    return { success: true };
  } catch (error) {
    console.error('Archive product error:', error);
    return { success: false, error: 'Failed to archive product' };
  }
}

/**
 * Delete product (hard delete - only if no transactions)
 */
export async function deleteProduct(id: string): Promise<{ success: boolean; error?: string }> {
  const session = await auth();
  assertPermission(session?.user, PERMISSIONS.PRODUCT.DELETE);

  const tenantId = session!.user.tenantId;

  try {
    // Check if product has transaction history
    const transactionCount = await prisma.transactionItem.count({
      where: { productId: id },
    });

    if (transactionCount > 0) {
      return { success: false, error: 'Cannot delete product with transaction history. Archive instead.' };
    }

    await prisma.product.delete({
      where: { id },
    });

    await prisma.auditLog.create({
      data: {
        tenantId,
        userId: session!.user.id,
        employeeId: session!.user.employeeId,
        action: 'DELETE',
        entityType: 'Product',
        entityId: id,
      },
    });

    revalidatePath('/products');
    revalidatePath('/pos');

    return { success: true };
  } catch (error) {
    console.error('Delete product error:', error);
    return { success: false, error: 'Failed to delete product' };
  }
}

/**
 * Bulk import products (CSV/Excel)
 */
export async function bulkImportProducts(
  products: ProductInput[]
): Promise<{ success: number; failed: number; errors: string[] }> {
  const session = await auth();
  assertPermission(session?.user, PERMISSIONS.PRODUCT.BULK_IMPORT);

  const tenantId = session!.user.tenantId;
  const errors: string[] = [];
  let success = 0;
  let failed = 0;

  for (const [index, product] of products.entries()) {
    try {
      const result = await createProduct(product);
      if (result.success) {
        success++;
      } else {
        failed++;
        errors.push(`Row ${index + 1}: ${result.error}`);
      }
    } catch (error) {
      failed++;
      errors.push(`Row ${index + 1}: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  await prisma.auditLog.create({
    data: {
      tenantId,
      userId: session!.user.id,
      employeeId: session!.user.employeeId,
      action: 'BULK_OPERATION',
      entityType: 'Product',
      metadata: { operation: 'import', success, failed, total: products.length },
    },
  });

  revalidatePath('/products');
  revalidatePath('/pos');

  return { success, failed, errors };
}

/**
 * Get categories for product form
 */
export async function getCategories() {
  const session = await auth();
  assertPermission(session?.user, PERMISSIONS.PRODUCT.READ);

  const categories = await prisma.category.findMany({
    where: { tenantId: session!.user.tenantId, isActive: true },
    orderBy: { sortOrder: 'asc' },
    include: {
      children: {
        where: { isActive: true },
        orderBy: { sortOrder: 'asc' },
      },
    },
  });

  return toPlain(categories);
}

/**
 * Create category
 */
export async function createCategory(input: {
  name: string;
  description?: string;
  parentId?: string;
  image?: string;
  sortOrder?: number;
  taxRate?: number;
}) {
  const session = await auth();
  assertPermission(session?.user, PERMISSIONS.PRODUCT.CREATE);

  const category = await prisma.category.create({
    data: {
      tenantId: session!.user.tenantId,
      ...input,
    },
  });

  return toPlain(category);
}

/**
 * Update category
 */
export async function updateCategory(
  id: string,
  input: { name?: string; description?: string; parentId?: string; image?: string; sortOrder?: number; taxRate?: number; isActive?: boolean }
) {
  const session = await auth();
  assertPermission(session?.user, PERMISSIONS.PRODUCT.UPDATE);

  const category = await prisma.category.update({
    where: { id, tenantId: session!.user.tenantId },
    data: input,
  });

  return toPlain(category);
}