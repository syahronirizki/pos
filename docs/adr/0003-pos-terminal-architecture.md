# ADR 0003: POS Terminal Architecture & Offline Strategy

## Status
Accepted

## Context
The POS terminal is the primary interface for cashiers. It must be:
- Extremely fast (< 50ms interactions)
- Work offline during network interruptions
- Support touch and keyboard workflows
- Handle barcode scanners (keyboard wedge + camera)
- Print receipts reliably

## Decision

### Client-Side Architecture

**Framework:** Next.js 15 with React 19
**POS Route:** `/pos` - separate layout minimizing chrome
**State Management:** Zustand for cart (ephemeral, client-only)
**Data Fetching:** React Query for products, customers, settings
**Offline Persistence:** localStorage + Service Worker

### Cart State (Zustand Store)

```typescript
// Client-only, not persisted to server until payment
interface CartState {
  items: CartItem[];
  customerId: string | null;
  discount: AppliedDiscount | null;
  notes: string;
  heldTransactionId: string | null;
  
  // Actions
  addItem: (product, variant?, qty?) => void;
  updateQuantity: (itemId, qty) => void;
  removeItem: (itemId) => void;
  applyDiscount: (discount) => void;
  setCustomer: (customerId) => void;
  setNotes: (notes) => void;
  hold: () => Promise<string>;
  resume: (transactionId) => Promise<void>;
  clear: () => void;
}
```

### Offline Strategy

#### 1. Cart Persistence
- Every cart mutation → `localStorage.setItem('pos-cart', JSON.stringify(cart))`
- Version timestamp for conflict detection
- On load: hydrate from localStorage if valid (< 24h old)

#### 2. Product Catalog Caching
- Service Worker caches `/api/products` response (stale-while-revalidate)
- IndexedDB for full product search index (MiniSearch/Fuse.js)
- Background sync on reconnect

#### 3. Transaction Queue
```typescript
interface QueuedTransaction {
  id: string; // UUID generated client-side
  idempotencyKey: string; // For payment deduplication
  cart: CartState;
  payments: PaymentInput[];
  createdAt: number;
  retries: number;
  status: 'pending' | 'syncing' | 'failed' | 'synced';
}
```
- Stored in IndexedDB (`idb` library)
- Background sync via Service Worker `sync` event
- Exponential backoff: 1s, 5s, 30s, 5m, 30m
- Max 24h retry, then alert user

#### 4. Idempotency Keys
- Generated per transaction attempt: `pos-${branchId}-${timestamp}-${random}`
- Sent with payment request
- Server rejects duplicate idempotency keys
- Allows safe retry without double-charging

#### 5. Conflict Resolution
- **Cart:** Last-write-wins (user intent preserved)
- **Inventory:** Server-authoritative (prevent oversell)
- **Customer:** Merge locally edited fields, server wins on conflicts
- **UI:** Show "pending sync" badge, allow manual retry

### Payment Processing

#### Online Flow
1. User selects payment method(s)
2. Client generates idempotency key
3. Server Action: `processPayment(transactionId, payments, idempotencyKey)`
4. Server validates stock, creates transaction + payments atomically
5. Payment provider integration (Midtrans, Xendit, manual)
6. On success: release reserved stock, print receipt, clear cart
7. On failure: show error, preserve cart, allow retry

#### Offline Flow
1. User selects "Cash" only (no provider needed)
2. Transaction queued locally with `status: 'pending'`
3. Receipt printed locally (template-based)
4. Background sync when online:
   - Server validates stock still available
   - Creates transaction, updates inventory
   - Marks queue item `synced`
5. If stock changed: alert user, allow adjustment

### Barcode Scanning

#### Keyboard Wedge (USB/Bluetooth Scanners)
- Listen for rapid keydown events (< 50ms between chars)
- Detect "Enter" suffix (configurable)
- Extract barcode, trigger product lookup
- Works with zero configuration

#### Camera Scanning (Future)
- `@mediapipe/tasks-vision` barcode detector
- WebAssembly, runs in browser
- No native dependencies
- Fallback to manual entry

### Receipt Printing

#### Browser Print API (Phase 1)
- Generate HTML receipt template
- `window.print()` with print CSS
- Supports any printer (thermal via browser)

#### Raw ESC/POS (Phase 2)
- Web USB / Web Bluetooth API
- Direct thermal printer control
- Faster, no print dialog
- Requires HTTPS, user gesture

#### Cloud Print (Future)
- Server-generated PDF → print node (Raspberry Pi + CUPS)
- Centralized receipt management
- Works with any network printer

### Performance Optimizations

#### Product Grid
- `react-window` virtualization (10k+ products)
- 50ms debounce on search
- Preload adjacent categories
- Image lazy loading with blur placeholder

#### Bundle Size
- Dynamic import for POS components (`next/dynamic`)
- `framer-motion` only on POS route
- Chart library only on dashboard
- Tree-shaking via ES modules

#### Caching Strategy
- Products: 5min SWR, 30min stale
- Categories: 10min SWR
- Settings: 1min SWR (frequent changes)
- Cart: Never cached (local state)

### Accessibility
- Keyboard navigation: Tab, Arrows, Enter, Escape
- ARIA labels on all interactive elements
- Focus management in modals/drawers
- High contrast mode support
- Reduced motion respect
- Screen reader announcements for cart changes

## Alternatives Considered

### Electron / Tauri Desktop App
**Pros:** Native printer access, true offline, hardware integration
**Cons:** Separate build/deploy, no web access, auto-update complexity

### PWA Only
**Pros:** Installable, offline-first, single codebase
**Cons:** Limited printer access, no cash drawer control, iOS PWA limitations

### Local-First with ElectricSQL / Replicache
**Pros:** Sophisticated sync, conflict resolution
**Cons:** Overkill for POS, added complexity, learning curve

## Consequences

### Positive
- Single codebase for web + potential PWA
- Immediate deployment, no app store
- Works on any device with browser
- Leverages Next.js caching/optimization

### Negative
- Printer integration requires user interaction
- Cash drawer requires hardware bridge (future)
- Camera scanning needs HTTPS
- Offline sync complexity

## Mitigation
- Phase 1: Browser print + manual cash drawer
- Phase 2: Web USB/Bluetooth for thermal printers
- Phase 3: Local print agent for headless printing
- Document offline behavior clearly for users

## References
- [Service Worker Background Sync](https://developer.mozilla.org/en-US/docs/Web/API/Background_Synchronization_API)
- [Web USB API](https://developer.mozilla.org/en-US/docs/Web/API/USB_API)
- [Idempotency Keys Pattern](https://stripe.com/docs/api/idempotent_requests)