# Story 002: Extract Conflict Engine

## Goal
Extract crossing/precedence conflict detection logic from `MasterChart.tsx` into `src/utils/conflictEngine.ts`.

## Acceptance Criteria
- [ ] `conflictEngine.ts` contains:
  - `detectOvertake(train1: TrainPath, train2: TrainPath): boolean`
  - `findCrossings(trains: TrainPath[]): Array<{x: number, y: number, type: 'crossing'|'overtake'}>`
  - `validateBlockSections(trains: TrainPath[], blocks: LineBlock[]): boolean`
- [ ] Backend API endpoint `/api/conflicts/validate` calls this engine
- [ ] Frontend imports engine for visual highlighting
- [ ] Unit tests verify all detection scenarios

## Implementation Notes
- Copy overtake detection algorithm from `MasterChart.tsx`
- Implement section block validation using priority rules (P1 > P2 > ... > P9)
- Create Express route in `server/routes/conflicts.ts`
- Add Jest tests for all scenarios

## Definition of Done
- Backend endpoint returns valid JSON response
- Frontend highlights conflicts using engine output
- 100% test coverage for conflict detection logic