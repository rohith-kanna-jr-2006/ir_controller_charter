# Story 005: Add Shift Handover & Export Module

## Goal
Implement shift handover workflow and export functionality for reports.

## Acceptance Criteria
- [x] `src/components/HandoverPanel.tsx`: UI for handover workflow with checklist
- [x] `src/services/export.ts`: PDF (native print), CSV, JSON export logic
- [x] `server/routes/export.ts`: API endpoint `GET /api/export/shift-report` (auth-protected)
- [x] Handover flow: preparation → confirmation → handoff → archive
- [x] PDF includes 24-hour chart, active blocks, caution orders

## Implementation Notes
- PDF via native browser print: `exportService.exportPDF` clones the live chart SVG into a standalone document and opens the print dialog (browser print-to-PDF). No `react-to-print`, no jspdf/pdfjs — per the no-heavy-libs constraint.
- `HandoverPanel` four stages: PREPARATION (board state summary) → CONFIRMATION (critical conflicts must be acknowledged) → HANDOFF (JSON/CSV/PDF export; export required before archive) → ARCHIVE.
- Conflict validation: handoff blocked until every critical conflict is acknowledged (`canHandoff`).
- `MasterChart.tsx` renders caution-order + line-block overlays (dashed vertical markers for caution orders; shaded shift-window rects for active blocks), clipped to the chart, without touching train-path drawing.
- `App.tsx`: shift overlays fetched on auth (auth-protected), conflicts memoized via the shared engine, `HandoverPanel` modal + header "Handover" button; `ShiftSelector` now reports logout to parent.
- `server/routes/export.ts` mounted at `/api/export` in `server.ts`; assembled by `CautionOrder` + `LineBlock` queries scoped to the JWT shift.

## Deviations
- `react-to-print` not used (story said "use react-to-print"; native print is smaller and satisfies the PDF criterion — no dependency added).
- `HandoverPanel` pulls the chart SVG via `document.querySelector('main svg')` instead of plumbing a ref through `MasterChart` — acceptable shortcut; upgrade to a ref if the DOM structure ever changes.

## Definition of Done
- [x] `npx tsc --noEmit` — zero errors
- [x] `npm run build` — production build succeeded (616 modules)
- [ ] Integration tests cover workflow (deferred — no test runner installed; verify manually: login → handover panel → acknowledge conflicts → export JSON/CSV → print)
