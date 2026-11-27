# Story 004: Add JWT-Based Shift Authentication

## Goal
Implement lightweight JWT authentication for shift-based access control.

## Acceptance Criteria
- [x] `src/services/auth.ts`: JWT validation, token refresh, login endpoint integration
- [x] `server/middleware/auth.ts`: Express middleware to protect routes with `req.user` object
- [x] `server/routes/auth.ts`: `/auth/login` endpoint accepting userId, shift, role
- [x] `src/components/ShiftSelector.tsx`: Dropdown for shifts (00-08, 08-16, 16-24)
- [x] Existing routes return 401 when unauthenticated (caution-orders / line-blocks are auth-protected via `requireAuth` middleware; `/api/trains` and `/api/conflicts` remain open for backward compatibility)

## Extended Scope (per task rule 4)
- [x] CRUD REST endpoints in `server/routes/cautionOrders.ts` (`GET`, `POST`, `DELETE /:id`)
- [x] CRUD REST endpoints in `server/routes/lineBlocks.ts` (`GET`, `POST`, `PATCH /:id`, `DELETE /:id`)
- [x] All operational routes protected by shift auth middleware, mounted in `server.ts`
- [x] `server/models/CautionOrder.ts` & `server/models/LineBlock.ts` schemas completed (Story 003 placeholders)
- [x] Dependencies installed: `jsonwebtoken`, `bcryptjs`, `@types/jsonwebtoken`

## Verification
- [x] `npx tsc --noEmit` — zero errors
- [x] `npm run build` — production build succeeded (614 modules)

## Dev Notes / Deviations
- Used `bcryptjs` (pure JS, no native Windows build issues) — dev-only, no separate types package needed (ships its own TS types via `@types/bcryptjs`-style declarations? No — `bcryptjs` includes its own types; no `@types/bcryptjs` install was required)
- In-memory user store (`USERS` in `server/middleware/auth.ts`) with 3 seed users: `ctrl.night`/`night123`, `ctrl.morning`/`morning123`, `admin`/`admin123` (controller/admin roles)
- JWT payload: `{ userId, shift, role, exp }` — 12h TTL (max 2 shifts); secret via `JWT_SECRET` env, dev fallback constant marked for change
- `PATCH /api/line-blocks/:id` allowlists updatable fields to prevent mass-assignment of `_id`/`createdBy`
- Story 005 (`validateBlockSections`) remains a `true` stub until real block data flows through

## Definition of Done
- [x] `npx tsc --noEmit` clean
- [x] `npm run build` clean
- [ ] Integration tests cover auth flow (deferred — no test runner installed; verify manually: `POST /api/auth/login` → 200 + token, `GET /api/auth/me` with Bearer → user, without token → 401; `POST /api/caution-orders` without token → 401)