# Stock Opname Completion Design

## Intent
Complete the existing Stock Opname implementation into a safe, resumable physical-inventory workflow for managers and inventory staff. Preserve current inventory and permission behavior; replace the current one-shot adjustment with a recorded count session.

## Goals
- Start and resume one active opname per branch.
- Count every inventory row, including zero-variance rows.
- Show expected, actual, and variance before finalization.
- Finalize atomically: update inventory, create OPNAME movements, update count timestamps, and write an audit log.
- Enforce tenant, branch, and `INVENTORY_OPNAME` access on every action.
- Provide loading, empty, invalid-input, failure, success, and disabled states.

## Non-goals
- Barcode/camera scanning.
- Multi-user live collaboration.
- Stock transfer, exports, or new payment behavior.
- New dependencies or broad inventory refactoring.

## Anti-goals
- Silent stock changes from an unconfirmed form.
- Client-supplied expected quantities or prices being trusted.
- Cross-tenant or unauthorized branch access.

## Constraints and assumptions
- Existing uncommitted schema/UI/action changes are user work and remain intact unless corrected.
- Existing `StockOpname`, `OpnameItem`, `InventoryMovement`, `AuditLog`, and permission models are reused.
- `INVENTORY_OPNAME` is already granted to MANAGER, OWNER, SUPER_ADMIN, and INVENTORY_STAFF.
- The active branch defaults to the first accessible branch; no new branch selector is added unless existing branch APIs make it straightforward.
- Counts are non-negative decimals, matching `Inventory.quantity` precision.

## Approaches
1. **One-shot adjustment** — current implementation. Smallest code, but no resumability, no review, no opname record, and weak audit trace. Rejected.
2. **Recorded session with server-side finalization** — recommended. Creates a session and items from server inventory, saves counts, previews variance, finalizes in one transaction. Fits the existing schema and release specification with limited change.
3. **Collaborative real-time counting** — supports multiple counters but requires locking/conflict rules and new UI/state infrastructure. Out of scope.

## User flow
1. Open Inventory → Opname.
2. Load the active opname or start a new one for the selected branch.
3. Review inventory rows; enter actual quantities and optional item notes.
4. See live variance per row and summary count.
5. Save draft without changing inventory.
6. Finalize after all rows have valid counts.
7. Receive confirmation; finalized session becomes read-only.

## Data behavior
- `StockOpname` stores tenant, branch, unique opname number, status, starter, completion metadata, notes, and timestamps.
- `OpnameItem.expectedQty` is copied server-side when the session starts.
- `actualQty` remains nullable while draft counts are incomplete.
- `variance = actualQty - expectedQty` is calculated server-side when saving/finalizing.
- Finalization rejects incomplete or already finalized sessions.
- Each non-zero variance creates one `InventoryMovement` with `referenceType = StockOpname` and the opname ID as `referenceId`.
- Inventory updates, movements, timestamps, session completion, and audit log occur in one Prisma transaction.

## Server actions
- `getActiveStockOpname(branchId?)`: authorized active session plus items.
- `startStockOpname({ branchId, notes? })`: validates branch access, creates session/items from active inventory.
- `saveStockOpname({ opnameId, items, notes? })`: validates ownership/access, updates draft counts only.
- `finalizeStockOpname({ opnameId })`: validates completeness/status, applies adjustments atomically.
- `cancelStockOpname({ opnameId })`: marks an unfinished session cancelled; no inventory mutation.

Existing `performStockOpname` becomes a compatibility wrapper only if current callers require it; otherwise it is replaced by the recorded workflow.

## Validation and authorization
- Require authenticated user and `PERMISSIONS.INVENTORY.OPNAME`.
- Verify `tenantId` from session on every query.
- Verify branch is assigned or user is OWNER/SUPER_ADMIN.
- Reject empty sessions, duplicate item IDs, missing inventory rows, NaN/infinite quantities, negative quantities, and counts exceeding Decimal precision.
- Reject finalization when any item lacks `actualQty`.
- Never trust client `expectedQty`, inventory IDs outside the session, or branch IDs outside access.

## UX decisions
- Use the existing table/card/input/button components.
- Keep the dense table layout appropriate for inventory counting.
- Add explicit status and action area: Draft, item count, variance total, Save Draft, Finalize, Cancel.
- Use plain text feedback and existing toast patterns.
- Disable actions during mutations and after completion.
- Keep keyboard-friendly numeric inputs and visible labels; support horizontal scrolling on narrow screens.

## Acceptance criteria
- **AC-001 Start:** Given an authorized user and accessible branch, when starting opname, then a draft session and server-derived items are created.
- **AC-002 Resume:** Given an active session, when opening the page, then saved counts and session status load.
- **AC-003 Save draft:** Given valid partial counts, when saving, then counts persist and inventory remains unchanged.
- **AC-004 Variance:** Given an actual count, then displayed variance equals actual minus expected.
- **AC-005 Invalid count:** Given a negative, non-numeric, or invalid-precision count, when saving/finalizing, then the request is rejected with no mutation.
- **AC-006 Finalize:** Given every item has a valid count, when finalizing, then inventory, movements, timestamps, session status, and audit log update atomically.
- **AC-007 Incomplete finalize:** Given any missing count, when finalizing, then no inventory changes occur and a clear error is shown.
- **AC-008 Read-only:** Given a completed or cancelled session, when opened, then counts/actions are read-only.
- **AC-009 Authorization:** Given a user without permission or branch access, when calling any action, then access is denied and no data changes.
- **AC-010 Empty branch:** Given a branch with no tracked inventory, then the page shows an empty state and prevents starting/finalizing.
- **AC-011 Failure:** Given a database/action failure, then the UI exits loading state and shows an actionable error.
- **AC-012 Regression:** Existing inventory adjustment and transaction behavior remain unchanged.

## Definition of done
- Actions and UI implement the flow above.
- Prisma schema validates/generated client succeeds.
- Relevant unit/assert check covers variance and finalize validation.
- `bun run lint`, `bun run type-check`, and `bun run build` pass.
- Existing working-tree changes remain preserved.
- No secrets or unrelated files change.
