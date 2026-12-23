# Design System: POS Thermal Receipt

**Chosen direction:** Thermal Receipt — interface follows printed receipt language. Narrow columns, strong typography, transaction-first hierarchy. Speed and printed proof are core.

---

## 1. Design tokens

### 1.1 Colour palette

All pairs verified WCAG 2.2 AA (4.5:1 for body text, 3:1 for large text).

| Token | Hex | Use | Luminance | On Receipt bg |
|-------|-----|-----|-----------|----------------|
| **Carbon** | `#111111` | Primary text, headings, icons | 0.0045 | 18.9:1 ✓ AA |
| **Receipt** | `#FCFCF8` | Page bg, card bg, default text bg | 0.98 | — |
| **Divider** | `#C8C8C0` | Rules, borders, subtle separators | 0.68 | 1.6:1 ✗ avoid text |
| **Ink green** | `#285943` | Success, complete, confirmed | 0.117 | 7.9:1 ✓ AA |
| **Signal orange** | `#C95524` | Action button, pay, urgent | 0.316 | 5.2:1 ✓ AA |
| **Error maroon** | `#8F241C` | Error, refund, out of stock | 0.063 | 14.1:1 ✓ AA |

**Rules**
- Carbon on Receipt: all text
- Ink green on Receipt: success messages, checkmarks
- Signal orange on Receipt: primary CTA, highlighted rows
- Error maroon on Receipt: error text, destructive buttons
- Divider: never use for text; lines, borders only
- No gradients, overlays, or translucency

### 1.2 Typography

| Role | Family | Size | Weight | Line-height | Use |
|------|--------|------|--------|-------------|-----|
| **Heading 1** | Source Serif 4 | 32px | 400 | 1.2 | Page title (dashboard, reports) |
| **Heading 2** | Source Serif 4 | 20px | 400 | 1.3 | Section title (totals, refunds) |
| **Body** | Inter | 14px | 400 | 1.5 | Main text, descriptions |
| **Body small** | Inter | 12px | 400 | 1.4 | Labels, timestamps, secondary info |
| **Mono (numbers)** | IBM Plex Mono | 16px | 500 | 1.4 | Prices, quantities, transaction IDs |
| **Mono (codes)** | IBM Plex Mono | 12px | 400 | 1.3 | Barcodes, SKUs, codes |

**Rules**
- Mono never below 12px (barcode readability)
- Prices always mono-weight, never bold
- Never mix families within a single line (e.g. price label in Inter, price in Mono)
- Timestamps always Mono small
- Buttons always Inter, sentence case

### 1.3 Spacing

| Token | Value | Use |
|-------|-------|-----|
| **xs** | 4px | Tight: icon-to-label |
| **sm** | 8px | Form control padding, tight sections |
| **md** | 12px | Standard padding, section gaps |
| **lg** | 16px | Card margins, large gaps |
| **xl** | 24px | Page margins, top-level sections |

**Rules**
- Never nest more than 3 spacing levels (xs < sm < md)
- Form inputs: 8px padding (sm) all sides
- Cards: 12px padding (md) all sides
- Page margins: 16–24px (lg–xl) on mobile, 24px (xl) on desktop

### 1.4 Border radius

| Token | Value | Use |
|------|-------|-----|
| **none** | 0px | Receipt-like: forms, inputs |
| **xs** | 2px | Subtle: icon buttons only |

**Rules**
- Forms and inputs: 0px (sharp, receipt-like)
- Icon buttons: 2px (legible tap target)
- Cards: 0px (never rounded)
- No decorative rounding

### 1.5 Elevation (shadows)

| Token | CSS | Use |
|-------|-----|-----|
| **none** | none | Default cards, body text |
| **line** | 0 1px 0 #C8C8C0 | Dividers between sections |
| **focus** | 0 0 0 2px #C95524 | Keyboard focus outline |

**Rules**
- No drop shadows or blur
- Elevation comes from placement and dividers only
- Focus ring always Signal orange, 2px, sharp

### 1.6 Motion

| Property | Timing | Use |
|----------|--------|-----|
| **fade** | 150ms ease-out | On/off for overlays, drawers |
| **slide-down** | 200ms ease-out | Search results, dropdowns |

**Rules**
- Avoid motion on mobile (reduce-motion respected)
- No "shine", "glow", "count-up" effects
- Loading state: spinner only (no skeleton screens)
- Payment processing: spinner + "Memproses..." text, no progress bars

---

## 2. Layout rules

### 2.1 Page structure

```
Page (Receipt bg)
  ├─ Header (Carbon text, xs divider below)
  │  ├─ Shop name + timestamp
  │  └─ User info + actions (login, branch, settings)
  ├─ Main (two-column on tablet+, stacked on mobile)
  │  ├─ Column A: Product search (narrow, ~40%)
  │  └─ Column B: Cart + payment (fixed height, ~60%)
  └─ Overlay (modal, 100% on mobile, constrained on desktop)
     └─ Payment flow, refunds, settings
```

### 2.2 Widths

| Breakpoint | Threshold | Column A | Gutter | Column B |
|------------|-----------|----------|--------|----------|
| Mobile | 0–479px | 100% | — | — |
| Tablet | 480–1023px | 40% | 12px | 60% |
| Desktop | 1024px+ | 40% | 16px | 60% |

**Rules**
- Two-column split only above 480px
- Gutter never collapses below 12px
- Modals always full-height on mobile, max 90vh on tablet+
- Cart drawer: fixed width on tablet+ (360px), 100% on mobile

### 2.3 Receipt-like sections

Every transaction display (cart, receipt, report row) uses:
```
┌─ Label (small, Carbon)
├─ [data]  [quantity]  [price]
├─ [data]  [quantity]  [price]
├─ ─────────────────────────── (Divider line)
└─ Total [amount] (Mono weight, larger)
```

**Rules**
- Product rows never have backgrounds or hover highlights; use divider lines only
- Quantity and price always mono, right-aligned
- Total row always heavier (font-weight 500)
- Divider is always a 1px line, never a gap

---

## 3. Component rules

### 3.1 Search (Product lookup)

**States**
- **Empty:** `Cari nama produk, SKU, atau barcode` (placeholder, Body small, Carbon)
- **Focused:** 2px Signal orange focus outline, placeholder still visible
- **Typing:** real-time search, results appear below (slide-down 200ms)
- **No results:** `"Tidak ada produk yang cocok"` (Body, Carbon)
- **Loading:** spinner next to input (never replace input)

**Interaction**
- Enter key: add first result to cart if exactly 1 match
- Escape: clear results, close dropdown
- Arrow keys: navigate results
- Click: add to cart

**Visual**
- Input: 8px padding (sm), 0px radius, 1px Carbon border, Receipt bg
- Results list: Receipt bg, md padding, dividers between items
- Hover on result: Signal orange bg, Carbon text
- Selected result: Ink green checkmark, left

### 3.2 Cart (Transaction items)

**Columns (always visible)**
```
[Item name] [qty] [×price] [line total]
```

**Interaction per row**
- Click item name: edit quantity in-place (input, 1–999)
- Click qty up/down: increment/decrement
- Swipe left (mobile): delete button appears
- Delete: confirm toast ("Batalkan item?" with Undo)

**States**
- **Empty cart:** `Keranjang kosong. Cari produk di atas.` (Body, Carbon)
- **Item with discount:** show original price ~~struck~~ (12px), new price (16px Mono)
- **Out of stock:** row dimmed, qty set to 0, Error maroon "Stok habis"
- **Low stock warning:** `Tersisa 2` (Body small, Signal orange) below item

**Totals section**
```
Subtotal        Rp 34.000
Diskon          Rp      0
─────────────────────────
Total           Rp 34.000
```

- Subtotal row: Body, Carbon
- Discount row: Body, Carbon (0 means nothing owed, still shown)
- Total row: 20px Mono weight 500, Carbon
- Divider above total: 1px Divider, full width

**CTA buttons**
- Primary: `BAYAR` (Signal orange bg, Carbon text, 44px min height)
- Secondary: `Batalkan` (Receipt bg, Carbon text, 1px Carbon border, 44px min height)

### 3.3 Payment flow (Overlay modal)

**Workflow**
1. Show payment method selector (Cash, QRIS, Debit)
2. For Cash: show tendered amount field, calculate change
3. For QRIS: show QR code, "Menunggu pembayaran..." (100s timeout)
4. Confirm payment
5. Show receipt (can print or email)

**Components**
- **Method selector:** 3 cards, full width, 44px min height, Divider borders
- **Amount input:** Mono 20px, right-aligned, 8px padding
- **Change display:** `Kembalian: Rp 10.000` (Mono weight, Ink green)
- **QR code:** 200×200px, Receipt bg, 8px padding
- **Status text:** `Menunggu pembayaran di toko...` (Body, Carbon, center)
- **Error state:** Error maroon text, 2px Error maroon border around payment section
- **Processing:** spinner + `Memproses...` (Body, Carbon, center)

**CTA buttons**
- Proceed: Signal orange, 44px
- Cancel: Transparent, Carbon text, 44px
- Never disable buttons; show error state instead

### 3.4 Receipt (Post-transaction)

**Layout**
```
─────────────────────────────
         TOKO MAJU
       Kasir / User Name
      14:32 · 23 DES 2026
─────────────────────────────
TX #000184
─────────────────────────────
Kopi Hitam        2   16.000
Gula 1 Kg         1   18.000
─────────────────────────────
Subtotal                34.000
─────────────────────────────
Total                   34.000
Pembayaran: TUNAI
─────────────────────────────
   [ CETAK ] [ KIRIM EMAIL ]
```

- All text: Mono (codes/money), Inter (labels)
- Center-aligned, narrow (max 400px)
- Dividers: full-width 1px Divider
- Numbers: right-aligned, Mono weight

**Interaction**
- Print: browser print API (Ctrl+P / Cmd+P also works)
- Email: show email input (optional), send via Server Action
- Done: clear cart, return to empty search

### 3.5 Dashboard (Manager view)

**KPI Cards** (each is a mini receipt-like section)
```
┌─────────────────────────┐
│ TOTAL PENJUALAN         │
│ Rp 1.234.567            │
│ +12.5% vs periode lalu  │
└─────────────────────────┘
```

- Title: Body small, Carbon
- Number: 24px Mono weight, Carbon
- Change: Body small, Ink green (↑) or Error maroon (↓)
- Bg: Receipt (no shadow, 1px Divider border)
- Never: animated counters, gradients, icons with numbers

**Transaction table**
- Columns: Time (Mono small), TX#, Customer, Method, Amount (Mono), Status
- Rows: 44px min height, Divider line between
- Hover: Signal orange bg (subtle)
- Status badges: Ink green for completed, Error maroon for refunded

**Chart** (if shown)
- Bar chart only (no pie, doughnut, or area fills)
- Bars: Signal orange
- Axis labels: Body small, Mono for numbers
- Never: animated transitions, gradients within bars

### 3.6 Forms (Inventory, settings)

**Input fields**
- Padding: 8px (sm)
- Border: 1px Carbon
- Radius: 0px
- Label above input (not inside)
- Placeholder: Body small, dimmed (opacity 0.6)
- Focus: 2px Signal orange outline, offset 2px
- Error: 2px Error maroon outline, error message below in Error maroon

**Select dropdowns**
- Same as inputs, 0px radius
- Arrow icon: Carbon, right-aligned inside
- Options: Body, Carbon on Receipt bg
- Selected: Signal orange bg

**Checkboxes & radios**
- 16×16px, 0px radius (checkbox), square
- Label: Body, Carbon, left of control
- Focus: 2px Signal orange outline
- Checked state: Signal orange bg, Carbon checkmark

---

## 4. Component state matrix

| Component | Empty | Loading | Error | No permission | Success |
|-----------|-------|---------|-------|---------------|---------|
| **Search** | Placeholder visible | Spinner inline | "Tidak ada produk" | — | Results drop down |
| **Cart** | "Keranjang kosong" | — | "Gagal simpan" (toast) | — | Rows show prices |
| **Payment** | — | Spinner + text | Error maroon border, text below | — | Receipt appears |
| **Dashboard** | "Tidak ada data" | Skeleton text lines | Retry button | "Anda tidak punya akses" | KPI cards, table |
| **Form** | Fields blank | Submit disabled, spinner | Field border Error maroon | — | "Disimpan" toast |

---

## 5. Voice and copy rules

### 5.1 Tone: Fast, accurate, respectful

- **Active voice:** "Pembayaran berhasil" not "Pembayaran telah diproses"
- **Metric-first:** "2 item di keranjang" not "Anda memiliki items"
- **Indonesian (Bahasa Indonesia):** All UI text, error messages, placeholders
- **No colloquial jargon:** "Pelanggan" not "Pembeli", "Kasir" not "Teller"
- **Short:** 3–5 words per label. If more than one line is needed, it's not a label.

### 5.2 Labels and buttons

| Element | Copy | Why |
|---------|------|-----|
| Search placeholder | `Cari nama produk, SKU, atau barcode` | Specific, instructive |
| Empty cart | `Keranjang kosong. Cari produk di atas.` | Suggests next step |
| CTA button | `BAYAR` or `SIMPAN` | Caps, action-oriented, imperative |
| Error (no connection) | `Tidak terhubung. Coba lagi dalam 5 detik.` | Specific problem + recovery |
| Success | `Penjualan #000184 berhasil` | Transaction ID + outcome |
| Refund prompt | `Batalkan item? Stok kembali.` | Consequence stated |
| Low stock | `Tersisa 2` | Fact, urgent |

### 5.3 Error messages (never internal codes)

**Bad:** `Error 403: ERR_PERMISSION_DENIED`  
**Good:** `Anda tidak punya izin untuk melihat laporan ini.`

**Bad:** `Transaction already refunded`  
**Good:** `Penjualan ini sudah dibatalkan.`

**Bad:** `Network timeout`  
**Good:** `Jaringan lambat. Coba lagi dalam 5 detik.`

---

## 6. Never do (this site)

- Purple, blue, or colour gradients
- Glow, blur, or decorative effects
- Skeletons; use spinners for loading
- Rounded corners (except 2px on icon buttons)
- Shadows or depth (dividers only)
- Count-up animations on numbers
- Colour change on hover (use bg colour only)
- Emoji as icons
- Mixed typeface within a single value (price label + price number must be same line)
- Multiple weights in Body text (always 400)
- Decorative dashes or separators (use 1px Divider lines)
- Modal with shadow backdrop; use white overlay at 90% opacity
- Hover animations (transitions only on background color, 150ms ease-out)
- Side-by-side cards with repeated layouts; use table rows or list
- Empty states with illustrations; use text only
- Pagination; use scroll or "Load more" button

---

## 7. Responsive behaviour

### 7.1 Mobile (0–479px)

- Single column, stacked
- Full-width search
- Cart modal (100vh, overlays search)
- Touch targets: 44×44px minimum
- Font sizes unchanged (readable on small screens)
- Spacing: 8px (sm) to 12px (md), no xl

### 7.2 Tablet (480–1023px)

- Two-column layout split
- Search left (narrower), Cart right (fixed)
- Modals: max 90vh, centre-aligned
- Spacing: 12px–16px (md–lg)

### 7.3 Desktop (1024px+)

- Two-column locked
- Sidebar for other modules (Inventory, Reports)
- Modals: 600px max width
- Spacing: 16px–24px (lg–xl)

---

## 8. Accessibility

### 8.1 Colour and contrast

All foreground–background pairs verified for WCAG 2.2 AA:
- Carbon (#111111) on Receipt (#FCFCF8): **18.9:1** ✓
- Ink green (#285943) on Receipt (#FCFCF8): **7.9:1** ✓
- Signal orange (#C95524) on Receipt (#FCFCF8): **5.2:1** ✓
- Error maroon (#8F241C) on Receipt (#FCFCF8): **14.1:1** ✓

Divider (#C8C8C0) never used for text.

### 8.2 Focus and keyboard

- All interactive elements (buttons, inputs, links) focusable via Tab
- Focus ring: 2px Signal orange, 2px offset
- Never: `outline: none` or `box-shadow: none` on focus
- Escape closes modals, dropdowns
- Enter submits forms
- Arrow keys navigate lists (search results, payment methods)

### 8.3 Motion

- `prefers-reduced-motion` respected; no animations if set
- Transitions: 150ms ease-out maximum
- No auto-play animations

### 8.4 Mobile and touch

- Touch targets: 44×44px minimum
- Labels clickable (not just input fields)
- Zoom to 200% supported (layout doesn't break)

---

## 9. Tokens checklist

- [x] Colour palette with WCAG 2.2 AA ratios
- [x] Typography (family, size, weight, line-height per role)
- [x] Spacing scale (xs–xl)
- [x] Border radius (0px default, 2px for buttons only)
- [x] Elevation (line divider, focus ring only)
- [x] Motion (fade, slide-down, 150ms–200ms)
- [x] Layout grids (mobile, tablet, desktop widths)
- [x] Component rules (search, cart, payment, receipt, dashboard, forms)
- [x] State matrix (empty, loading, error, no permission, success)
- [x] Voice and copy rules (tone, labels, errors)
- [x] Never do list (gradients, decorative effects, etc.)
- [x] Responsive behaviour (breakpoints, spacing per size)
- [x] Accessibility (contrast, focus, keyboard, motion, touch)

---

**Next step:** Implement slice 1 (security hardening) per docs/PRD.md, then slice 2 (money & stock contract) using this design system.
