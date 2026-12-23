import { Decimal } from '@prisma/client/runtime/library';

/**
 * Server actions can't return Prisma Decimal instances to client components.
 * Converts Decimals to numbers (Dates become ISO strings, as with any JSON round-trip).
 */
export function toPlain<T>(value: T): T {
  return JSON.parse(
    JSON.stringify(value, function (this: Record<string, unknown>, key, v) {
      const raw = this[key];
      return Decimal.isDecimal(raw) ? raw.toNumber() : v;
    })
  );
}
