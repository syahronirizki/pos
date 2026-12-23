'use server';

import { auth } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { assertPermission } from '@/lib/permissions';
import { PERMISSIONS } from '@/lib/permissions';
import { revalidatePath } from 'next/cache';
import type { Prisma } from '@prisma/client';

export interface SettingEntry {
  key: string;
  category: string;
  value: unknown;
}

/**
 * Load all tenant settings (key/value rows).
 */
export async function getSettings() {
  const session = await auth();
  assertPermission(session?.user, PERMISSIONS.SETTINGS.GENERAL);

  const tenantId = session!.user.tenantId;
  return prisma.setting.findMany({
    where: { tenantId },
    orderBy: [{ category: 'asc' }, { key: 'asc' }],
  });
}

/**
 * Upsert a batch of settings in one call.
 */
export async function updateSettings(
  entries: SettingEntry[]
): Promise<{ success: boolean; error?: string }> {
  const session = await auth();
  assertPermission(session?.user, PERMISSIONS.SETTINGS.GENERAL);

  const tenantId = session!.user.tenantId;

  try {
    for (const entry of entries) {
      await prisma.setting.upsert({
        where: { tenantId_key: { tenantId, key: entry.key } },
        update: { value: entry.value as Prisma.InputJsonValue, category: entry.category },
        create: {
          tenantId,
          key: entry.key,
          category: entry.category,
          value: entry.value as Prisma.InputJsonValue,
          isPublic: true,
        },
      });
    }

    await prisma.auditLog.create({
      data: {
        tenantId,
        userId: session!.user.id,
        employeeId: session!.user.employeeId,
        action: 'UPDATE',
        entityType: 'Setting',
        entityId: tenantId,
        metadata: { keys: entries.map((e) => e.key) },
      },
    });

    revalidatePath('/dashboard/settings');
    revalidatePath('/pos');
    revalidatePath('/dashboard');

    return { success: true };
  } catch (error) {
    console.error('Update settings error:', error);
    return { success: false, error: error instanceof Error ? error.message : 'Failed to save settings' };
  }
}
