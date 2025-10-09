# Clinical Management System – Implementation Plan

## Current Frontend Snapshot

- **Authentication UI:** Fully wired to the FastAPI backend. Users authenticate against `/auth/login`, role approval is enforced, and the dashboard selection now depends on the authenticated role. (Remaining: persist tokens across reloads and add route guards.)
- **Reception View:** `PatientRegistration` calls live `/reception` APIs, performs patient deduplication by phone, auto-assigns based on actual queue length, and refreshes queue data via React Query. Backend APIs for editing/cancelling visits and returning visit history are now available; UI wiring and polish for those flows is underway.
- **Doctor Dashboard:** Now receives queue data in real time via the `/doctor/ws` WebSocket, supports availability toggles and patient status updates, and uses toasts for feedback. (Remaining: surface richer visit history/context and add lightweight offline handling.)
- **Clinic Display:** Connected to the WebSocket feed at `/queue/ws` and reflects real-time queue changes, including current/next patients per doctor. (Remaining: audio/visual announcements and offline/fallback messaging.)
- **Routing & Layout:** Core navigation, layout shell, and toast utilities are in place. (Remaining: introduce role-based route protection and session-aware redirects.)
- **Backend & Data Layer:** FastAPI backend with SQLite, JWT auth, queue management, and admin reporting endpoints is implemented and already powering the UI. (Remaining: CSV/Excel export endpoints, advanced user management, and automated tests.)

## Requirement Coverage & Gaps

### Admin Role

- ✅ Approval workflow is live: admins can view pending users and approve them.
- ✅ Reporting dashboards show daily/weekly/monthly summaries and doctor-level visit details.
- ⚠️ CSV/Excel export endpoints and advanced account lifecycle management (edit/deactivate) remain outstanding.

### Doctor Role

- ✅ Secure login with approval gating, personal queue retrieval, availability toggles, and status transitions are implemented.
- ✅ Queue updates are persisted and broadcast to other views.
- ✅ Dashboard now streams updates over WebSocket with automatic reconnection.
- ⚠️ Still need richer patient context/audit history and subtle offline cues.

### Reception / OPD Staff

- ✅ Registration form hit live APIs, performs deduplication by phone, handles manual/automatic doctor assignment, and triggers queue refreshes.
- ✅ Backend endpoints support editing/canceling registrations and exposing recent visit history.
- ⚠️ Frontend UI needs finishing touches for the edit/cancel flows, clearer duplicate patient feedback, and inline history presentation.

### Clinic Display

- ✅ Subscribes to live WebSocket updates and renders current/next patients per doctor.
- ⚠️ Announcement cues, configurable idle states, and offline/health indicators remain to be implemented.

### Reports & Analytics

- ✅ Aggregate endpoints and UI tables/charts are available for summaries and doctor drill-downs.
- ⚠️ CSV/Excel export pipeline, pagination for large datasets, and retention policies are still pending.

### Cross-Cutting Concerns

- ✅ `.env` template, API client wrapper, and role-based FastAPI dependencies are in place.
- ⚠️ Add role-based routing guards on the frontend, password reset flows, automated testing, and CI/deployment docs.

## Technical Deliverables Still Outstanding

1. **Backend Enhancements:**

   - Extend admin APIs for account edits/deactivation and CSV/Excel exports.
   - Harden queue logic (date-scoped auto-assignment, audit trails) and add unit tests.
   - Introduce migrations/alembic scripting for future schema changes.
2. **Real-Time Queue Improvements:**

   - ✅ Feed doctor dashboards via WebSocket/SSE (doctor-specific WebSocket implemented with reconnect logic).
   - ⚠️ Add heartbeat/retry metrics and broader observability around broadcaster connections.
3. **Reception Workflow Enhancements:**

   - ✅ Support editing/canceling registrations and surfacing recent visit history (new FastAPI endpoints in place).
   - ⚠️ Improve duplicate detection messaging and complete frontend UI for reassignment/edit flows.
4. **Doctor Experience:**

   - Surface patient context/history, notification cues when new patients enter the queue, and offline handling.
   - Capture status change audits for reporting.
5. **Admin Console:**

   - Finish CSV/Excel export actions and wire them to backend endpoints.
   - Add broader user/profile management and clinic configuration settings.
6. **Clinic Display Enhancements:**

   - Implement audio/visual announcements, configurable idle messaging, and health indicators.
   - Provide a fallback view when the real-time feed is unavailable.
7. **Reporting & Analytics:**

   - Introduce pagination/filters for large datasets and retention policies.
   - Automate scheduled exports or email digests if required by stakeholders.
8. **Quality & Ops:**

   - Add automated tests (backend + frontend), linting/formatting enforcement, and CI.
   - Document environment setup, `.env` usage, and deployment playbooks.

## Phased Implementation Plan

1. **Phase 1 – Backend & Auth Baseline** ✅ *Completed*

   - FastAPI, SQLite models, JWT auth, approval workflow, and core queue/reporting endpoints are live.
   - Follow-ups: add migrations and automated test coverage.
2. **Phase 2 – Reception & Doctor Workflows** 

   - Frontend is consuming live APIs; queue management, auto-assignment, and availability gating work end-to-end.
   - **Completed this iteration:**
     - Added doctor-scoped WebSocket endpoint with reconnect handling and wired the doctor dashboard to live updates.
     - Extended FastAPI reception routes to support visit edits, cancellations, and recent history lookups.
     - Updated queue broadcast logic to ensure the "current" patient is always maintained when visits change.
   - **Still to finish in Phase 2:**
     - Finalize reception UI for edit/cancel workflows, including duplicate guidance messaging and prior-visit surfacing.
     - Add audit logging/analytics around reception edits and doctor status changes.
     - Harden the realtime layer with connection health metrics and fallbacks where necessary.
3. **Phase 3 – Admin Console & Reporting** ⚠️ *In Progress*

   - Admin approvals and reporting dashboards exist, with drill-down views.
   - Remaining: exports, broader account management, and pagination/retention policies.
   - **Outstanding Phase 3 tasks:**
     - Implement CSV/Excel export endpoints plus frontend download actions.
     - Add account lifecycle controls (edit details, deactivate/reactivate users, manage doctor specialties).
     - Introduce pagination, filtering, and retention policies for large report datasets.
     - Document analytics usage guidelines and integrate scheduled export/report delivery if required.
4. **Phase 4 – Clinic Display & Announcements** 🚧 *Partially Started*

   - Real-time updates are live; next up are announcement cues, configurability, and offline states.
5. **Phase 5 – Hardening & Launch Readiness** ⏳ *Not Started*

   - Testing, CI/CD, documentation, observability, and security hardening still pending.

## Risks & Considerations

- **Security:** Ensure password storage, session handling, and input validation meet medical data privacy expectations.
- **Scalability:** Even with SQLite, design for potential migration to PostgreSQL if the clinic scales.
- **Real-Time Reliability:** Decide between WebSockets, Server-Sent Events, or polling based on infrastructure constraints.
- **Change Management:** Provide training materials/documentation for clinic staff and administrators.
