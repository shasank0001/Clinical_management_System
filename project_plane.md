# Clinical Management System – Implementation Plan

## Current Frontend Snapshot
- **Authentication UI:** Landing page offers a mock login form with hard-coded demo accounts. No real authentication, approval workflow, or session management exists yet.
- **Reception View:** `PatientRegistration` component captures basic patient details and supports manual/auto doctor selection, but relies on static doctor data, random token generation, and has no persistence or validation beyond required fields.
- **Doctor Dashboard:** `DoctorDashboard` displays a mock queue, allows marking patients as done/no-show, and toggling availability, though all actions update local state only and do not affect other views.
- **Clinic Display:** `ClinicDisplay` renders a visually rich waiting-room screen but pulls from fixed mock data and doesn’t react to doctor or reception actions.
- **Routing & Layout:** React Router is configured for `/` and fallback routes, and shared layout/toast utilities are in place. React Query is set up but unused because there are no API calls.
- **Backend & Data Layer:** No FastAPI backend, SQLite schema, or API contracts currently exist.

## Requirement Coverage & Gaps
### Admin Role
- _(Gaps)_ User onboarding, doctor approval workflow, profile management, and account lifecycle controls are absent.
- _(Gaps)_ Reporting dashboards, filters (daily/weekly/monthly), and CSV/Excel export endpoints/UI have not been started.
- _(Gaps)_ There is no admin UI shell or navigation to surface these capabilities.

### Doctor Role
- _(Partially Visual)_ Dashboard scaffolding exists, but it must be wired to live queue data scoped per doctor.
- _(Gaps)_ Status changes (done/no-show, availability toggles) must update the central queue, trigger notifications to reception/clinic display, and persist to the database.
- _(Gaps)_ Secure doctor authentication and approval gating are missing.

### Reception / OPD Staff
- _(Partially Visual)_ Registration form UI is present, but it lacks:
  - Server-side validation, deduplication, and patient history retrieval.
  - Deterministic token generation logic and collision handling.
  - Manual/automatic doctor assignment backed by queue lengths from the database.
  - Feedback loops to notify doctors and update the clinic display in real time.

### Clinic Display
- _(Gaps)_ Must subscribe to live queue updates (WebSocket/SSE) to reflect current/next patients per doctor.
- _(Gaps)_ Needs announcement triggers (visual and optional audio) when a doctor advances the queue.
- _(Gaps)_ Requires configurable refresh/idle behaviour and resilience against data source outages.

### Reports & Analytics
- _(Gaps)_ FastAPI endpoints and SQL queries for visit aggregates by doctor/date range.
- _(Gaps)_ Frontend reporting UI (filters, tables, charts) and CSV/Excel export pipeline.
- _(Gaps)_ Data retention, pagination, and access control policies.

### Cross-Cutting Concerns
- No user management, password reset, or role-based routing guards.
- No environment configuration, API clients, or error boundary handling.
- No testing (unit/integration/e2e) or CI pipeline.
- No deployment scripting or infrastructure documentation.

## Technical Deliverables Still Outstanding
1. **Backend Foundation (FastAPI + SQLite):**
   - Define data models: Users, Roles, Doctors, Patients, Visits, Tokens, Status History.
   - Implement CRUD endpoints, authentication (JWT sessions, password hashing), and role approval flows.
   - Seed data scripts and migrations.

2. **Real-Time Queue Infrastructure:**
   - Design queue state machine (waiting/current/done/no-show).
   - Expose WebSocket/SSE endpoints to broadcast queue updates to doctors and clinic display.
   - Ensure doctor availability toggles pause intake logic on the server.

3. **Reception Workflow Integration:**
   - Wire registration form to backend API, including validation, token generation, and doctor assignment strategy.
   - Provide feedback on duplicates and allow editing/canceling registrations.

4. **Doctor Dashboard Logic:**
   - Fetch doctor-specific queue, allow advancing the queue, and update availability via API mutations.
   - Surface audit history and patient contact details with consent handling.

5. **Admin Console:**
   - Build UI for doctor approvals, user management, and system configuration.
   - Implement reporting dashboards with filters and export buttons tied to backend endpoints.

6. **Clinic Display Enhancements:**
   - Subscribe to live data feed, show synchronized current/next tokens, and trigger announcements.
   - Add fallback/offline state messaging.

7. **Reporting & Export Services:**
   - Implement aggregation queries (daily/weekly/monthly per doctor) and streaming CSV/Excel downloads.
   - Create frontend tables/charts using cached React Query hooks.

8. **Quality & Ops:**
   - Add automated tests (FastAPI unit tests, React component and integration tests).
   - Configure linting/formatting, Prettier, and CI checks.
   - Document environment setup, `.env` handling, and deployment strategy (local + cloud option).

## Phased Implementation Plan
1. **Phase 1 – Backend & Auth Baseline**
   - Scaffold FastAPI project, set up SQLite with SQLAlchemy or Tortoise ORM, and implement role-based JWT auth.
   - Create initial API contracts for login, user approval, patient registration, queue retrieval, and status updates.

2. **Phase 2 – Reception & Doctor Workflows**
   - Connect React frontend to new APIs via React Query.
   - Build live queue management and ensure doctor availability gating works end-to-end.
   - Establish WebSocket channel for queue events consumed by both dashboard and clinic display.

3. **Phase 3 – Admin Console & Reporting**
   - Deliver admin UI for doctor management and approval workflows.
   - Implement reporting views with filters and exports, backed by analytics endpoints.

4. **Phase 4 – Clinic Display & Announcements**
   - Enable real-time display updates, announcements, and offline states.
   - Polish UX, add accessible audio/visual cues, and support configuration options.

5. **Phase 5 – Hardening & Launch Readiness**
   - Write comprehensive tests, set up CI/CD, and document deployment.
   - Optimize performance, add telemetry/logging, and finalize security reviews.

## Risks & Considerations
- **Security:** Ensure password storage, session handling, and input validation meet medical data privacy expectations.
- **Scalability:** Even with SQLite, design for potential migration to PostgreSQL if the clinic scales.
- **Real-Time Reliability:** Decide between WebSockets, Server-Sent Events, or polling based on infrastructure constraints.
- **Change Management:** Provide training materials/documentation for clinic staff and administrators.
