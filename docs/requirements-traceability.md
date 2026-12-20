# Requirements traceability

Where each requirement is implemented and how it is verified.

## Functional requirements

| ID | Requirement | Implementation | Verified by |
|---|---|---|---|
| FR-01 | Register an account | `POST /api/auth/register` ([auth.js](../backend/src/routes/auth.js)), Register tab | `auth.test.js`, Playwright `test_register_new_account_opens_dashboard` |
| FR-02 | Log in with email + password | `POST /api/auth/login` | `auth.test.js`, Selenium `test_login_and_logout` |
| FR-03 | Log out securely | `POST /api/auth/logout` revokes the token id (`revoked_tokens` table) | `auth.test.js` "logout revokes the token", Selenium |
| FR-04 | View / update profile | `GET/PUT /api/users/me` ([users.js](../backend/src/routes/users.js)), Profile page | `auth.test.js`, Pylenium `test_update_profile` |
| FR-05 | View available dates | `GET /api/slots/dates` ([slots.js](../backend/src/routes/slots.js)) | `appointments.test.js` |
| FR-06 | Time slots for a date | `GET /api/slots?date=` | `appointments.test.js` |
| FR-07 | Select date and time slot | Booking page (date grid → slot grid) | Playwright booking flow |
| FR-08 | Submit a booking request | `POST /api/appointments` (status `pending`) | `appointments.test.js`, Playwright |
| FR-09 | Unique appointment ID | `APT-YYYYMMDD-XXXXXXXX` + `UNIQUE` column | `appointments.test.js` (format), Playwright |
| FR-10 | Prevent booking a reserved slot | Pre-check + DB `UNIQUE (slot_date, slot_time, active)` → HTTP 409; UI disables booked slots | `appointments.test.js`, Selenium `test_already_booked_slot_cannot_be_selected` |
| FR-11 | Reason / description | `reason` field (3–500 chars) | `appointments.test.js` |
| FR-12 | Appointment history | `GET /api/appointments?status=` , My Appointments page with status filter | `appointments.test.js`, Playwright |
| FR-13 | Details and status | `GET /api/appointments/:id` (owner only), Details dialog | `appointments.test.js`, Pylenium `test_view_appointment_details` |
| FR-14 | Cancel pending/approved, with rules | `PATCH /api/appointments/:id/cancel`; rule: at least `CANCELLATION_CUTOFF_HOURS` (default 2h) before the slot | `appointments.test.js`, Playwright |
| FR-15 | Reschedule to another free slot | `PATCH /api/appointments/:id/reschedule` | `appointments.test.js`, Selenium `test_reschedule_appointment` |
| — | Approve bookings (project title) | `PATCH /api/appointments/:id/confirm` (pending → approved) | `appointments.test.js`, Playwright |
| — | Manage available time slots (project title) | Slots generated from config: `SLOT_DAY_START`, `SLOT_DAY_END`, `SLOT_DURATION_MINUTES`, `SLOT_WORKING_DAYS`, `BOOKING_WINDOW_DAYS` (ConfigMap / env) | `slots.unit.test.js` |

## Non-functional requirements

| ID | How it is met |
|---|---|
| NFR-01/02 | Lightweight static frontend (gzip, no framework), indexed queries; Prometheus `SlowResponses` alert at p95 > 3 s; latency panels in Grafana |
| NFR-03/22/23 | Stateless API, connection pooling; Kubernetes Deployment with 2+ replicas and HPA (2–6 pods) |
| NFR-04 | Indexes on `appointments(user_id)` and `appointments(slot_date)` |
| NFR-05 | bcrypt password hashes ([auth.js](../backend/src/routes/auth.js)) |
| NFR-06/07 | JWT authentication on every protected route; users can only access their own appointments (others return 404) |
| NFR-08 | Server-side validation ([validate.js](../backend/src/utils/validate.js)), parameterised SQL, JSON body limit, rate limit on auth, Helmet headers, CSP in Nginx, HTML escaping in the UI |
| NFR-09 | HTTPS in production: Nginx TLS config + certificate installed by Ansible; HTTP redirects to HTTPS |
| NFR-10 | DB unique constraint (works across replicas) |
| NFR-11 | PostgreSQL on a persistent volume (Docker volume / Kubernetes PV+PVC); `restart: always` |
| NFR-12 | Central error handler, graceful shutdown, health checks, container restart policies, Kubernetes self-healing |
| NFR-13 | Health/readiness probes, multiple replicas, `AppointmentBackendDown` alert |
| NFR-14/15/17 | Simple 3-step booking flow; responsive CSS (desktop / tablet / mobile menu) |
| NFR-16 | Toast messages and inline form errors for every action |
| NFR-18/21 | Three tiers in three images; deployable independently |
| NFR-19 | ESLint + EditorConfig; SonarQube quality gate |
| NFR-20 | Structured JSON logs for requests, logins, bookings, errors |
| NFR-24/26 | Dockerfiles, docker-compose, Kubernetes manifests |
| NFR-25 | Standard HTML/CSS/ES2020 only; tested with Chromium (Chrome/Edge engine) |
| NFR-27 | Terraform + Ansible deployment on AWS EC2, optional ECS Fargate |
