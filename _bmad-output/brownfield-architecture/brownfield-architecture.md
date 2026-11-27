# Brownfield Enhancement Architecture

## Overview
This document outlines the incremental enhancement path for the Indian Railways Controller Master Chart system, focusing on extracting business logic from the frontend, extending the data model, and adding operational features without disrupting existing functionality.

## 1. Logic Extraction: D3 Math & Conflict Engine

### Current State
- All chart rendering logic and conflict detection live in `MasterChart.tsx`
- Business rules for block sections, precedence, and overtaking are duplicated between frontend rendering and backend validation (none exists yet)

### Target Architecture
- `src/utils/chartMath.ts`: Pure TypeScript module containing:
  - Time normalization (day offset handling)
  - Distance-to-KM mapping
  - Train path calculation and segment breaking
  - SVG coordinate transformation
- `src/utils/conflictEngine.ts`: Business logic module containing:
  - Block section definition parsing
  - Precedence rule enforcement (P1 > P2 > ... > P9)
  - Overtake detection algorithm
  - Crossing point calculation

### Implementation Strategy
1. Create `chartMath.ts` with existing functions extracted from `MasterChart.tsx`
2. Create `conflictEngine.ts` with extracted conflict logic
3. Update `MasterChart.tsx` to import and use these utilities
4. Create backend API endpoints that call `conflictEngine.ts` for server-side validation

## 2. Data Model Extension

### New Schemas
- `CautionOrder.ts`: Collection for operational markers
  - `stationCode`, `section`, `type` (SLOW/STOP/ENGINEERING), `startTime`, `endTime`, `reason`, `createdBy`, `shift`
- `LineBlock.ts`: Collection for line possession
  - `section`, `blockType` (SINGLE/DOUBLE/LOOP), `startKm`, `endKm`, `direction`, `status` (ACTIVE/COMPLETED/CANCELLED), `shift`

### Extensions to Existing Models
- `Train.ts`: Add `cautionOrders` (ref), `lineBlocks` (ref), `shiftId`
- `Stop.ts`: Add `cautionOverride` flag

### Migration Path
1. Create new schema files in `server/models/`
2. Update existing `Train` schema with new fields using `$addToSet` migration
3. Add seed data for initial Caution Orders and Line Blocks

## 3. Authentication & Authorization

### JWT-Based Shift Authentication
- `src/services/auth.ts`: JWT validation and refresh token handling
- `server/middleware/auth.ts`: Express middleware for route protection
- `server/routes/auth.ts`: `/auth/login` endpoint for shift-based auth
- `src/components/ShiftSelector.tsx`: UI for shift selection (00-08, 08-16, 16-24)

### Authorization Rules
- Shift-based access control (current shift only)
- Admin role for maintenance functions
- JWT payload: `userId`, `shift`, `role`, `exp`

## 4. Shift Handover & Export Module

### Shift Handover Workflow
1. **Preparation (5 mins before shift end):** Auto-generate handover checklist
2. **Confirmation:** Current controller confirms all active blocks/orders are documented
3. **Handoff:** Next controller acknowledges and takes over
4. **Archive:** Previous controller's session is locked

### Export Formats
- **PDF Report:** 24-hour chart with active blocks, caution orders, train movements
- **CSV:** Timetable with actual vs. scheduled times
- **JSON:** Raw data for external systems

## 5. Integration Points

### Frontend
- MasterChart.tsx → chartMath.ts + conflictEngine.ts
- New components: ShiftSelector, HandoverPanel, ExportButton
- Updated TrainPath interface to include shift context

### Backend
- auth middleware → all protected routes
- conflictEngine.ts → new `/api/conflicts/validate` endpoint
- Train model → embedded cautionOrders/lineBlocks references

### Data Migration
- Seed scripts updated to include initial operational data
- Backward compatibility maintained for existing trains/stops

## 6. Rollout Strategy

### Phase 1: Logic Extraction (Week 1)
- Extract math utilities
- Create conflict engine
- Backend validation API
- Unit tests for both modules

### Phase 2: Data Model Extension (Week 2)
- Add CautionOrder and LineBlock schemas
- Update Train model
- Seed initial operational data
- Integration tests

### Phase 3: Authentication (Week 3)
- JWT auth implementation
- Shift selector UI
- Protect existing routes
- End-to-end tests

### Phase 4: Export & Handover (Week 4)
- Handover workflow UI
- Export module
- PDF generation
- User acceptance testing

## 7. Risks & Mitigations
- **Risk:** Breaking existing chart rendering during extraction
  - **Mitigation:** Comprehensive visual regression tests
- **Risk:** Data migration failures
  - **Mitigation:** Dry-run migration in staging
- **Risk:** Performance impact of server-side validation
  - **Mitigation:** Cache results, batch validation
- **Risk:** User resistance to new auth flow
  - **Mitigation:** Gradual rollout with opt-in
