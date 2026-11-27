# Story 001: Extract Chart Math Utilities

## Goal
Extract reusable time, distance, and coordinate transformation functions from `MasterChart.tsx` into `src/utils/chartMath.ts`.

## Acceptance Criteria
- [ ] `chartMath.ts` contains pure functions for:
  - `normalizeTime(Date, Date, Date): Date` (handles day offset normalization)
  - `kmToY(km: number, stations: Station[]): number` (maps km to SVG Y coordinate)
  - `calculateTrainSegment(stops: Stop[]): Array<{start: Date, end: Date, kmStart: number, kmEnd: number}>`
- [ ] `MasterChart.tsx` imports and uses these functions instead of inline implementations
- [ ] All existing chart rendering still works visually (no regression)
- [ ] Unit tests cover each function with edge cases (multi-day travel, boundary conditions)

## Implementation Notes
- Copy functions from `MasterChart.tsx` (normalizeTime, yScale logic, segment breaking)
- Add TypeScript types matching existing interfaces
- Update imports in `MasterChart.tsx`
- Run `npm test` to verify no breaking changes
- Commit with clear commit message

## Definition of Done
- Code review approved
- Visual regression test passed
- Unit test coverage >80% for extracted functions