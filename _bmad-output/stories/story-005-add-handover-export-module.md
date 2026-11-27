# Story 005: Add Shift Handover & Export Module

## Goal
Implement shift handover workflow and export functionality for reports.

## Acceptance Criteria
- [ ] `src/components/HandoverPanel.tsx`: UI for handover workflow with checklist
- [ ] `src/services/export.ts`: PDF generation, CSV, JSON export logic
- [ ] `server/routes/export.ts`: API endpoints for report generation
- [ ] Handover flow: preparation → confirmation → handoff → archive
- [ ] PDF includes 24-hour chart, active blocks, caution orders

## Implementation Notes
- Use `react-to-print` for PDF export
- Generate chart SVG snapshot from MasterChart
- Integrate with shift selector for current shift context
- Add validation that all active conflicts are documented before handoff

## Definition of Done
- Handover flow works end-to-end
- Export reports generate correctly
- Integration tests cover workflow