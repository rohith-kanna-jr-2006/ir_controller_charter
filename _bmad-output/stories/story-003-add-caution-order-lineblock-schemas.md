# Story 003: Add CautionOrder and LineBlock Schemas

## Goal
Add Mongoose schemas for operational markers and line blocks, extending existing Train model.

## Acceptance Criteria
- [ ] `server/models/CautionOrder.ts`: New schema with fields for station, section, type, time windows, reason, shift
- [ ] `server/models/LineBlock.ts`: New schema for block sections with status tracking
- [ ] `server/models/Train.ts`: Updated with `cautionOrders` (Array of ObjectId references) and `lineBlocks` (Array of ObjectId references)
- [ ] Migration script runs without data loss
- [ ] Seed data includes sample Caution Orders and Line Blocks

## Implementation Notes
- Use existing field types from `types.ts` where applicable
- Add indexes on `station`, `section`, `shift` for performance
- Create `seed.js` entries for initial operational data
- Update `Train` schema with `$addToSet` migration approach

## Definition of Done
- MongoDB collections created successfully
- Existing trains remain intact after migration
- New documents can be created/queried
- Integration tests pass