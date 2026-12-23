'use client';

import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { CartItem, AppliedDiscount, CartState } from '@/types';
import { generateId } from '@/lib/utils';

interface PosCartStore extends CartState {
  // Actions
  addItem: (item: Omit<CartItem, 'id' | 'totalAmount' | 'discountAmount' | 'taxAmount'>) => void;
  updateQuantity: (itemId: string, quantity: number) => void;
  removeItem: (itemId: string) => void;
  applyDiscount: (discount: AppliedDiscount | null) => void;
  setCustomer: (customerId: string | null) => void;
  setNotes: (notes: string) => void;
  setHeldTransaction: (transactionId: string | null) => void;
  loadCart: (payload: { items: CartItem[]; customerId: string | null; notes?: string | null; heldTransactionId: string }) => void;
  clear: () => void;
  clearPersisted: () => void;
  
  // Computed
  getSubtotal: () => number;
  getDiscountAmount: () => number;
  getTaxAmount: () => number;
  getTotalAmount: () => number;
  getItemCount: () => number;
  getTotalQuantity: () => number;
}

const initialState: CartState = {
  items: [],
  customerId: null,
  discount: null,
  notes: '',
  heldTransactionId: null,
};

export const usePosCart = create<PosCartStore>()(
  persist(
    (set, get) => ({
      ...initialState,

      addItem: (itemData) => {
        const { items } = get();
        const existingIndex = items.findIndex(
          (item) => item.productId === itemData.productId && item.variantId === itemData.variantId
        );

        const discountAmount = itemData.discountValue
          ? itemData.discountType === 'PERCENTAGE'
            ? (itemData.unitPrice * itemData.quantity * itemData.discountValue) / 100
            : itemData.discountValue
          : 0;

        const netAmount = itemData.unitPrice * itemData.quantity - discountAmount;
        const taxAmount = (netAmount * itemData.taxRate) / 100;
        const totalAmount = netAmount + taxAmount;

        const newItem: CartItem = {
          ...itemData,
          id: generateId('cart'),
          discountAmount,
          taxAmount,
          totalAmount: Math.round(totalAmount * 100) / 100,
        };

        if (existingIndex >= 0) {
          const updatedItems = [...items];
          const existingItem = updatedItems[existingIndex];
          const newQuantity = existingItem.quantity + newItem.quantity;
          const newDiscountAmount = (existingItem.discountValue
            ? existingItem.discountType === 'PERCENTAGE'
              ? (existingItem.unitPrice * newQuantity * existingItem.discountValue) / 100
              : existingItem.discountValue
            : 0);
          const newNetAmount = existingItem.unitPrice * newQuantity - newDiscountAmount;
          const newTaxAmount = (newNetAmount * existingItem.taxRate) / 100;

          updatedItems[existingIndex] = {
            ...existingItem,
            quantity: newQuantity,
            discountAmount: newDiscountAmount,
            taxAmount: newTaxAmount,
            totalAmount: Math.round((newNetAmount + newTaxAmount) * 100) / 100,
          };
          set({ items: updatedItems });
        } else {
          set({ items: [...items, newItem] });
        }
      },

      updateQuantity: (itemId, quantity) => {
        if (quantity <= 0) {
          get().removeItem(itemId);
          return;
        }

        const { items } = get();
        const itemIndex = items.findIndex((item) => item.id === itemId);
        if (itemIndex === -1) return;

        const item = items[itemIndex];
        const discountAmount = item.discountValue
          ? item.discountType === 'PERCENTAGE'
            ? (item.unitPrice * quantity * item.discountValue) / 100
            : item.discountValue
          : 0;
        const netAmount = item.unitPrice * quantity - discountAmount;
        const taxAmount = (netAmount * item.taxRate) / 100;

        const updatedItems = [...items];
        updatedItems[itemIndex] = {
          ...item,
          quantity,
          discountAmount,
          taxAmount,
          totalAmount: Math.round((netAmount + taxAmount) * 100) / 100,
        };
        set({ items: updatedItems });
      },

      removeItem: (itemId) => {
        const { items } = get();
        set({ items: items.filter((item) => item.id !== itemId) });
      },

      applyDiscount: (discount) => {
        set({ discount });
      },

      setCustomer: (customerId) => {
        set({ customerId });
      },

      setNotes: (notes) => {
        set({ notes });
      },

      setHeldTransaction: (heldTransactionId) => {
        set({ heldTransactionId });
      },

      loadCart: ({ items, customerId, notes, heldTransactionId }) => {
        set({ items, customerId, notes: notes ?? '', heldTransactionId, discount: null });
      },

      clear: () => {
        set({ ...initialState, items: [], customerId: null, discount: null, notes: '', heldTransactionId: null });
      },

      clearPersisted: () => {
        set(initialState);
      },

      getSubtotal: () => {
        const { items, discount } = get();
        let subtotal = items.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0);
        if (discount?.scope === 'TRANSACTION') {
          if (discount.type === 'PERCENTAGE') {
            subtotal -= (subtotal * discount.value) / 100;
          } else {
            subtotal -= discount.amount;
          }
        }
        return Math.round(subtotal * 100) / 100;
      },

      getDiscountAmount: () => {
        const { items, discount } = get();
        let discountAmount = items.reduce((sum, item) => sum + item.discountAmount, 0);
        if (discount?.scope === 'TRANSACTION') {
          const subtotal = items.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0);
          if (discount.type === 'PERCENTAGE') {
            discountAmount += (subtotal * discount.value) / 100;
          } else {
            discountAmount += discount.amount;
          }
        }
        return Math.round(discountAmount * 100) / 100;
      },

      getTaxAmount: () => {
        const { items } = get();
        return Math.round(items.reduce((sum, item) => sum + item.taxAmount, 0) * 100) / 100;
      },

      getTotalAmount: () => {
        const { items, discount } = get();
        const subtotal = items.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0);
        const itemDiscounts = items.reduce((sum, item) => sum + item.discountAmount, 0);
        let totalDiscount = itemDiscounts;
        
        if (discount?.scope === 'TRANSACTION') {
          if (discount.type === 'PERCENTAGE') {
            totalDiscount += (subtotal * discount.value) / 100;
          } else {
            totalDiscount += discount.amount;
          }
        }
        
        const netAmount = subtotal - totalDiscount;
        const taxAmount = items.reduce((sum, item) => sum + item.taxAmount, 0);
        // Service charge would be added here based on settings
        return Math.round((netAmount + taxAmount) * 100) / 100;
      },

      getItemCount: () => {
        const { items } = get();
        return items.length;
      },

      getTotalQuantity: () => {
        const { items } = get();
        return items.reduce((sum, item) => sum + item.quantity, 0);
      },
    }),
    {
      name: 'pos-cart-storage',
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({
        items: state.items,
        customerId: state.customerId,
        discount: state.discount,
        notes: state.notes,
        heldTransactionId: state.heldTransactionId,
      }),
      version: 1,
      onRehydrateStorage: () => (state) => {
        if (state) {
          // Validate cart items on hydration (remove stale items after 24h)
          const now = Date.now();
          const validItems = state.items.filter((item) => {
            // In a real app, you'd check item timestamp
            return true; // For now, keep all items
          });
          if (validItems.length !== state.items.length) {
            state.items = validItems;
          }
        }
      },
    }
  )
);

/**
 * Hook for POS keyboard shortcuts
 */
export function usePosKeyboardShortcuts() {
  // This would be implemented with a library like 'hotkeys-js' or custom useEffect
  // For now, returning empty handlers
  return {
    handleKeyDown: (event: KeyboardEvent) => {
      // F1 - Help
      // F2 - Search products
      // F3 - Customer lookup
      // F4 - Discount
      // F5 - Hold transaction
      // F6 - Payment
      // F7 - Refund
      // F8 - Void
      // F9 - Reprint
      // F10 - Settings
      // Escape - Clear search / Close modal
      // Enter - Add to cart / Confirm
    },
  };
}

/**
 * Cart sync for offline support
 */
export function useCartSync() {
  const { items, customerId, discount, notes, heldTransactionId, clear } = usePosCart();

  // In a real implementation, this would:
  // 1. Detect online/offline status
  // 2. Queue transactions when offline
  // 3. Sync when online
  // 4. Handle conflicts

  const isOnline = typeof navigator !== 'undefined' ? navigator.onLine : true;

  return {
    isOnline,
    pendingCount: 0, // Would track queued transactions
    sync: async () => {
      // Sync logic here
    },
  };
}