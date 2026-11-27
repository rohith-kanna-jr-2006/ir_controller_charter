# Project Context & Rules: Indian Railways Section Controller Master Chart

## 1. Existing Architecture & Stack (DO NOT CHANGE STACK)
- **Codebase Maturity:** 55% Complete Functional Prototype (refer to `PROJECT_AUDIT_REPORT.md`).
- **Language:** TypeScript (`.ts` / `.tsx`) — maintain strict type safety matching existing files (`server.ts`, `MasterChart.tsx`). Do NOT convert to plain JS or replace Vite with Webpack.
- **Frontend:** React 19, Vite, D3.js (Time-Distance Master Chart rendering).
- **Backend:** Node.js, Express (`npm run server:dev` on port 5000), MongoDB with Mongoose (`Train` and `Stop` schemas).
- **Incremental Extension Rule:** Extend existing Mongoose schemas (`Train`, `Stop`) and API routes incrementally. Never rewrite working D3 rendering from scratch—refactor math/conflict logic out of `MasterChart.tsx` `useEffect` into clean TypeScript utility modules (`src/utils/chartMath.ts`, `src/utils/conflictEngine.ts`).

## 2. Indian Railways Section Control Domain Rules
- Plot X-axis as 24-hour time (`HH:MM`, handling midnight rollover `23:55 -> 00:15` accurately) and Y-axis as cumulative station distance (km).
- Enforce block section occupancy rules (single-line vs. double-line sections, loop line capacity at stations).
- Support Caution Orders (speed restrictions over km ranges/time windows) and Line Blocks / Engineering Possessions visually on the D3 chart and in backend conflict checks.
- Generate printable/exportable Shift Handover Reports (00-08, 08-16, 16-24 shifts).
