# Story 004: Add JWT-Based Shift Authentication

## Goal
Implement lightweight JWT authentication for shift-based access control.

## Acceptance Criteria
- [ ] `src/services/auth.ts`: JWT validation, token refresh, login endpoint integration
- [ ] `server/middleware/auth.ts`: Express middleware to protect routes with `req.user` object
- [ ] `server/routes/auth.ts`: `/auth/login` endpoint accepting userId, shift, role
- [ ] `src/components/ShiftSelector.tsx`: Dropdown for shifts (00-08, 08-16, 16-24)
- [ ] Existing routes return 401 when unauthenticated

## Implementation Notes
- JWT payload: `userId`, `shift`, `role`, `exp`
- Use existing `bcrypt` dependency (add if missing)
- Simple in-memory user store for now (users.json)
- Protect all existing API routes

## Definition of Done
- Login works for test users
- Protected routes reject unauthorized requests
- Frontend shows shift selector on login
- Integration tests cover auth flow