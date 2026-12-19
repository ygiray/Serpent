# Software Design Document (SDD)

**Team name:** Serpent (Group 11)  
**Version:** ☐ First version (Week 6) ☒ Final (v1.0, Week 12)  
**Last updated:** 2026-12-19

---

## 1. Architecture Overview

**Owner:** Giray (SCRUM-47)

Serpent is a client–server web application. A React single-page application in the browser talks to an Express REST API over HTTP with JSON. The backend is layered: middleware checks the JWT and the user's access to the requested child, each module's route file validates the request and applies its rules, and the data is read and written with prepared SQL statements on a single SQLite database file. Calculations that are worth testing on their own are kept in a service (`services/statsService.js` for M7). The AI summary is produced by one backend module that either calls the Gemini API or, in mock mode, returns a fixed response; the frontend never calls the AI provider directly. Everything runs locally by following the README; there is no cloud deployment.

```mermaid
flowchart LR
    User(["Parent / Specialist / Child"]) --> Browser

    subgraph Browser["Browser"]
        UI["React SPA (Vite)<br/>pages per role"]
    end

    subgraph Server["Express backend (Node.js)"]
        Auth["Middleware<br/>authenticate, requireRole,<br/>requireChildAccess"]
        Routes["Routes, one file per module<br/>validation and rules"]
        Services["Services<br/>statsService (M7)"]
        Data["better-sqlite3<br/>prepared statements"]
        AI["AI module<br/>gemini | mock"]
    end

    DB[("SQLite<br/>serpent.db")]
    Gemini["Gemini API<br/>(external)"]

    UI -- "HTTP + JSON<br/>Authorization: Bearer JWT" --> Auth
    Auth --> Routes
    Routes --> Services
    Routes --> Data --> DB
    Routes --> AI
    AI -. "only when AI_MODE=gemini" .-> Gemini
```

**Main design decisions**

- **Access control in the backend.** Hiding a button is not enough. Every request about a child goes through one shared middleware that checks the current parent / linked-specialist / child relation in the database, not only the role in the token (FR-M2-05, NFR-02).
- **One AI module with a mock.** `AI_MODE=mock` (default in tests and CI) returns a fixed summary without a network call; `AI_MODE=gemini` calls the Gemini API with a key from `server/.env`, which is never committed (NFR-04).
- **The AI only sees allowed data.** The backend selects the records the requesting user may see for the chosen week and sends only those, with a role-specific prompt (parent or specialist) (NFR-03).
- **Testable app.** The Express app is created by `createApp(db)` so tests can pass an in-memory SQLite database; the E2E tests start the real server with a separate, freshly seeded database file (`server/e2e.db`).
- **One file per module, loaded automatically (SCRUM-98).** `app.js` mounts every file in `server/src/routes/` and `db.js` runs every file in `server/src/schema/` in name order (`010-users.sql` … `080-summaries.sql`). Each member added a module in their own files, so shared files rarely changed and merge conflicts stayed small.
- **Deny by default.** `requireChildAccess` starts from "no access" and allows a request only if the user is the child's parent, a currently linked specialist or the child. Modules that the child must not see (entries, documents, statistics, AI summaries) add `requireRole('parent', 'specialist')`.

### Technology Stack

| Layer | Technology |
|---|---|
| Frontend | React 18, Vite 5, React Router 7 |
| Backend | Node.js 22, Express 5 |
| Database | SQLite via better-sqlite3; synthetic data from a seed script |
| Authentication | JWT (jsonwebtoken, valid for 24 hours), passwords hashed with bcrypt (bcryptjs) |
| File upload | multer (one file, at most 10 MB, type checked from the file content); files stored in `server/uploads/` under random names, not committed |
| AI | Gemini API (`gemini-2.5-flash`) through a single backend module, with a mandatory mock mode |
| Testing | Jest + Supertest (backend unit and API tests), Vitest + React Testing Library (frontend), Playwright with Chromium (end-to-end); see Section 7 |
| CI | GitHub Actions (`.github/workflows/main.yml`): backend tests, frontend tests and build, and E2E tests on every push and pull request; `main` accepts changes only through pull requests with one approval and passing checks |

---

## 2. Module Design

**Owner:** each module owner, as in the SRS. The table names the files of each module as they are in v1.0. All backend files are in `server/src/`, all frontend files in `client/src/`. Every child endpoint goes through `middleware/childAccess.js` (`requireChildAccess`).

| Module | Frontend | Backend | Table | Requirements |
|---|---|---|---|---|
| M1 | `pages/Login.jsx`, `context/AuthContext.jsx` (token in `localStorage`, current user from `/api/auth/me`), `components/RequireRole.jsx` (route guard, sends other roles to their own home), `api.js` (`fetchWithToken`) | `routes/auth.js` (`login`, `me`), `middleware/auth.js` (`authenticate`, `requireRole`), `seed.js` | `users` | FR-M1-01 … 09 |
| M2 | `pages/LinkedSpecialists.jsx` (parent), `pages/ParentDashboard.jsx`, `pages/SpecialistDashboard.jsx` | `routes/links.js`, `routes/children.js` (children the user may see), `middleware/childAccess.js` | `children`, `specialist_links` | FR-M2-01 … 08 |
| M3 | `pages/WeeklySchedule.jsx` (week view and event form, shared by all roles; the child sees no form) | `routes/events.js` (week filter, end after start) | `events` | FR-M3-01 … 07 |
| M4 | `components/TaskForm.jsx`, `pages/TaskAssignment.jsx`, `pages/AssignedTasks.jsx`, `pages/ChildTasks.jsx` | `routes/tasks.js` (validation, `assignedBy=me` and week filters, child marks done) | `tasks` | FR-M4-01 … 08 |
| M5 | `pages/Entries.jsx` (entry form for specialists, list with "edited" label, edit for the author) | `routes/entries.js` (author check, `isEdited` and `updatedAt`) | `entries` | FR-M5-01 … 06 |
| M6 | `pages/Documents.jsx` (upload, list, view, download) | `routes/documents.js` with multer (type and size check) | `documents` | FR-M6-01 … 06 |
| M7 | `components/StatsWidget.jsx` (on both dashboards; week buttons, total and per-area rate) | `routes/stats.js` (one SQL query grouped by `developmentArea`), `services/statsService.js` (rates, week range) | – (reads `tasks`) | FR-M7-01 … 05 |
| M8 | `pages/AiSummary.jsx` (week picker, "AI-generated" label, source links, "Faydalı" / "Hatalı" feedback) | `routes/summaries.js` (collects the week's allowed records), `ai/index.js` (`mock` or `gemini`), `ai/prompts.js` (parent and specialist prompts, safety rules) | `ai_summaries` | FR-M8-01 … 09 |

---

## 3. Data Model

**Owner:** İlker (SCRUM-42)

Each child has one parent and may have one child login account. A specialist can be linked to many children and a child can have many specialists, through `specialist_links`. Unlinking deletes the link row, so access ends immediately. All child records (events, tasks, entries, documents, AI summaries) belong to one child and store the user who created them.

```mermaid
erDiagram
    USERS ||--o{ CHILDREN : "is parent of"
    USERS |o--o| CHILDREN : "is login of"
    USERS ||--o{ SPECIALIST_LINKS : "specialist in"
    CHILDREN ||--o{ SPECIALIST_LINKS : "has"
    CHILDREN ||--o{ EVENTS : "has"
    CHILDREN ||--o{ TASKS : "has"
    CHILDREN ||--o{ ENTRIES : "has"
    CHILDREN ||--o{ DOCUMENTS : "has"
    CHILDREN ||--o{ AI_SUMMARIES : "has"
    USERS ||--o{ EVENTS : "creates"
    USERS ||--o{ TASKS : "assigns"
    USERS ||--o{ ENTRIES : "writes"
    USERS ||--o{ DOCUMENTS : "uploads"
    USERS ||--o{ AI_SUMMARIES : "requests"

    USERS {
        int id PK
        string email UK
        string passwordHash
        string name
        string role "parent | specialist | child"
        datetime createdAt
    }
    CHILDREN {
        int id PK
        int parentId FK
        int userId FK "child login, nullable"
        string name
        date birthDate
    }
    SPECIALIST_LINKS {
        int id PK
        int childId FK
        int specialistId FK
        string specialistType
        datetime createdAt
    }
    EVENTS {
        int id PK
        int childId FK
        int createdBy FK
        string title
        string description
        datetime startsAt
        datetime endsAt
        datetime createdAt
    }
    TASKS {
        int id PK
        int childId FK
        int assignedBy FK
        string title
        string description
        string developmentArea
        date dueDate
        string status "pending | done"
        datetime completedAt
        datetime createdAt
    }
    ENTRIES {
        int id PK
        int childId FK
        int specialistId FK
        date entryDate
        string text
        string developmentArea
        boolean isEdited
        datetime createdAt
        datetime updatedAt
    }
    DOCUMENTS {
        int id PK
        int childId FK
        int uploadedBy FK
        string fileName
        string storedName
        string mimeType
        int sizeBytes
        datetime uploadedAt
    }
    AI_SUMMARIES {
        int id PK
        int childId FK
        int requestedBy FK
        string readerRole "parent | specialist"
        date weekStart
        string text
        string sourceRecords "JSON list of record ids"
        string feedback "helpful | incorrect | null"
        datetime createdAt
    }
```

Constraints (enforced by SQLite, foreign keys switched on in `db.js`):

- `users.email` is unique; `users.role` is `parent`, `specialist` or `child`; `children.userId` is unique.
- `(childId, specialistId)` in `specialist_links` is unique (FR-M2-08); `specialistType` is one of the five specialist types.
- `events.endsAt` must be later than `startsAt` (FR-M3-02).
- `tasks.developmentArea` is one of the five development areas, `entries.developmentArea` is one of them or empty; `tasks.status` is `pending` or `done`.
- `documents.mimeType` is `application/pdf`, `image/jpeg` or `image/png`; `storedName` is unique.
- `ai_summaries.readerRole` is `parent` or `specialist`; `feedback` is `helpful`, `incorrect` or empty.
- Every child record uses `ON DELETE CASCADE` on `childId`. Dates are stored as text (`YYYY-MM-DD`, times in UTC).

---

## 4. API / Interfaces

**Owner:** Kerem (SCRUM-67)

Conventions: base path `/api`; the "Who" column lists the roles that may call the endpoint (P = parent of the child, S = currently linked specialist, C = the child); everything about a child is under `/api/children/:childId/...` and goes through the `requireChildAccess` middleware; JSON field names in camelCase; the JWT is sent as `Authorization: Bearer <token>`; errors return `{ "error": "message" }` with 400 (invalid data), 401 (no or invalid token), 403 (no access to this child or action) or 404 (not found); `week` parameters are the date of the week's Monday (`YYYY-MM-DD`).

| Method | Endpoint | Description | Who | Module |
|---|---|---|---|---|
| GET | `/api/health` | Health check (walking skeleton) | anyone | – |
| POST | `/api/auth/login` | Accepts email and password; returns a token and the user with role; 401 with one message for a wrong email or password | anyone | M1 |
| GET | `/api/auth/me` | Returns the logged-in user (used after a page refresh) | any user | M1 |
| GET | `/api/children` | Children the user may see: a parent's own, a specialist's linked ones (with `specialistType`), the child's own profile | P, S, C | M2 |
| GET | `/api/children/:childId/links` | Specialists linked to the child | P | M2 |
| POST | `/api/children/:childId/links` | Links a registered specialist with `{ email, specialistType }`; 404 unregistered email, 409 already linked | P | M2 |
| DELETE | `/api/children/:childId/links/:linkId` | Removes the link; access ends with the specialist's next request | P | M2 |
| GET | `/api/children/:childId/events?week=` | Events of the week, ordered by start time | P, S, C | M3 |
| POST | `/api/children/:childId/events` | Adds an event `{ title, description?, startsAt, endsAt }` | P, S | M3 |
| PATCH | `/api/children/:childId/events/:eventId` | *Planned for FR-M3-06, not implemented in v1.0* | – | M3 |
| DELETE | `/api/children/:childId/events/:eventId` | *Planned for FR-M3-06, not implemented in v1.0* | – | M3 |
| GET | `/api/children/:childId/tasks?week=&assignedBy=me` | The child's tasks, optionally only one week or only the caller's tasks | P, S, C | M4 |
| POST | `/api/children/:childId/tasks` | Assigns a task `{ title, description?, developmentArea, dueDate }` with status `pending` | P, S | M4 |
| PATCH | `/api/children/:childId/tasks/:taskId` | Marks the task done with `{ status: "done" }` and saves `completedAt` | C | M4 |
| GET | `/api/children/:childId/entries` | Entries, newest first, with author name and specialist type | P, S | M5 |
| POST | `/api/children/:childId/entries` | Adds an entry `{ entryDate, text, developmentArea? }` | S | M5 |
| PATCH | `/api/children/:childId/entries/:entryId` | Edits the entry and marks it as edited; 403 for anyone but the author | S (author) | M5 |
| GET | `/api/children/:childId/documents` | Documents, newest first, with uploader | P, S | M6 |
| POST | `/api/children/:childId/documents` | Uploads one PDF, JPEG or PNG file of at most 10 MB (`multipart/form-data`, field `file`) | P, S | M6 |
| GET | `/api/children/:childId/documents/:documentId/file` | Returns the file for viewing; `?download=1` returns it as a download | P, S | M6 |
| GET | `/api/children/:childId/stats?week=` | Completion rate of the week (default: this week), in total and per development area | P, S | M7 |
| POST | `/api/children/:childId/summaries` | Creates an AI summary for `{ weekStart }` with the prompt of the caller's role; 503 if the AI is not available | P, S | M8 |
| GET | `/api/children/:childId/summaries?week=` | The caller's earlier summaries, optionally for one week | P, S | M8 |
| GET | `/api/children/:childId/summaries/:summaryId` | One summary with its source records | P, S | M8 |
| PATCH | `/api/children/:childId/summaries/:summaryId` | Saves `{ feedback: "helpful" \| "incorrect" }` | P, S | M8 |

---

## 5. Critical Flows

**Owner:** Rahman (SCRUM-81). Same three flows as SRS Section 4; one sequence diagram each, using the endpoints from Section 4. Each flow is an automated Playwright test (`1-login.e2e.js`, `2-linking.e2e.js`, `3-tasks.e2e.js`).

### Flow 1: Login and role-based screens

```mermaid
sequenceDiagram
    actor U as User
    participant F as React
    participant B as Express
    participant D as SQLite

    U->>F: Enter email and password, click "Log in"
    F->>B: POST /api/auth/login { email, password }
    B->>D: SELECT user WHERE email = ?
    D-->>B: User row or nothing
    alt user exists and password is correct
        B->>B: Create JWT with userId and role
        B-->>F: 200 { token, user }
        F->>F: Save token, pick home screen by role
        F-->>U: Parent dashboard / Specialist children list / Child "My tasks"
    else wrong email or password
        B-->>F: 401 { error: "Invalid email or password" }
        F-->>U: Show error, stay on login screen
    end
```

### Flow 2: Parent links and unlinks a specialist; an unlinked specialist is denied access

```mermaid
sequenceDiagram
    actor P as Parent
    actor S as Specialist
    participant F as React
    participant B as Express
    participant D as SQLite

    P->>F: Enter specialist email and type, click "Link"
    F->>B: POST /api/children/12/links (Bearer parent JWT)
    B->>B: Verify JWT, check that parent owns child 12
    B->>D: SELECT user WHERE email = ? AND role = specialist
    alt no registered specialist
        B-->>F: 404 { error }
        F-->>P: Show "No registered specialist with this email"
    else specialist found
        B->>D: INSERT INTO specialist_links
        B-->>F: 201 { link }
        F-->>P: Specialist added to linked list
    end

    P->>F: Click "Unlink" and confirm
    F->>B: DELETE /api/children/12/links/7
    B->>D: DELETE FROM specialist_links WHERE id = 7 AND childId = 12
    B-->>F: 204 No Content
    F-->>P: Specialist removed from list

    S->>F: Open child 12 (old token still valid)
    F->>B: GET /api/children/12/tasks (Bearer specialist JWT)
    B->>B: Verify JWT (valid)
    B->>D: SELECT link WHERE childId = 12 AND specialistId = ?
    D-->>B: No row
    B-->>F: 403 { error: "No access to this child" }
    F-->>S: Show access denied, no child data
```

### Flow 3: Specialist assigns a task, the child marks it done, the specialist sees the status

```mermaid
sequenceDiagram
    actor S as Specialist
    actor C as Child
    participant F as React
    participant B as Express
    participant D as SQLite

    S->>F: Fill in task form, click "Assign"
    F->>B: POST /api/children/12/tasks { title, description, developmentArea, dueDate }
    B->>B: Verify JWT, check specialist is linked to child 12, validate fields
    B->>D: INSERT task (status = pending, assignedBy = specialist)
    B-->>F: 201 { task }
    F-->>S: Task shown as pending in "Assigned tasks"

    C->>F: Open "My tasks"
    F->>B: GET /api/children/12/tasks (Bearer child JWT)
    B->>D: SELECT tasks WHERE childId = 12
    B-->>F: 200 [ tasks ]
    C->>F: Click "Mark as done"
    F->>B: PATCH /api/children/12/tasks/45 { status: "done" }
    B->>B: Check that the user is child 12
    B->>D: UPDATE task SET status = done, completedAt = now
    B-->>F: 200 { task }
    F-->>C: Task shown as done

    S->>F: Open "Assigned tasks"
    F->>B: GET /api/children/12/tasks?assignedBy=me
    B->>D: SELECT tasks WHERE childId = 12 AND assignedBy = ?
    B-->>F: 200 [ tasks ]
    F-->>S: Task shown with status "done"
```

---

## 6. User Interface

**Owner:** Rasül (SCRUM-83). Section 6.1 shows the wireframes drawn before development, Section 6.2 the screens of v1.0. All image files are in `docs/img/`.

### 6.1 Wireframes (Week 6)

| Screen | Image | Module |
|---|---|---|
| Login: email, password, "Log in" button, error message area | [login.png](img/login.png) | M1 |
| Parent – weekly dashboard: weekly schedule, task list with "Assign task", recent specialist entries, weekly statistics, AI summary card | [parent-dashboard.png](img/parent-dashboard.png) | M3, M4, M5, M7, M8 |
| Child – my tasks: task list with "Mark as done", upcoming events | [child-tasks.png](img/child-tasks.png) | M1, M3, M4 |
| Specialist – child profile and new entry: linked children list, entry form, entries with "edited" badge, AI summary | [specialist-child.png](img/specialist-child.png) | M2, M5, M8 |
| Specialist – assigning and tracking tasks: task form, assigned tasks with status | [specialist-tasks.png](img/specialist-tasks.png) | M4 |
| Parent – linked specialists: email + type form, list, "Unlink" with confirmation | [linked-specialists.png](img/linked-specialists.png) | M2 |
| Parent – documents: upload form, list (name, type, uploader, date), view/download | [documents.png](img/documents.png) | M6 |

The wireframes show the intended layout. Where a wireframe differs from the SRS, the SRS applies: the child's menu has no Documents item (FR-M6-05); only PDF, JPEG and PNG files of at most 10 MB are accepted (FR-M6-02); tasks have only the statuses "pending" and "done" and no priority field (FR-M4-03). The screens of v1.0 follow the SRS (Section 6.2).

### 6.2 Implemented Screens (v1.0)

Screenshots of v1.0 with the seed accounts and sample records of one week (14–20 December 2026).

| Screen | Image | Module |
|---|---|---|
| Login | [app-login.png](img/app-login.png) | M1 |
| Parent dashboard: menu, the child's pages, weekly statistics | [app-parent-dashboard.png](img/app-parent-dashboard.png) | M2, M7 |
| Parent – linked specialists | [app-linked-specialists.png](img/app-linked-specialists.png) | M2 |
| Weekly schedule with the event form | [app-weekly-schedule.png](img/app-weekly-schedule.png) | M3 |
| Specialist dashboard: linked children, their pages and weekly statistics | [app-specialist-dashboard.png](img/app-specialist-dashboard.png) | M2, M7 |
| Specialist – assign a task | [app-task-assign.png](img/app-task-assign.png) | M4 |
| Specialist – assigned tasks with status | [app-assigned-tasks.png](img/app-assigned-tasks.png) | M4 |
| Child – my tasks | [app-child-tasks.png](img/app-child-tasks.png) | M1, M3, M4 |
| Specialist entries with the "edited" label | [app-entries.png](img/app-entries.png) | M5 |
| Documents | [app-documents.png](img/app-documents.png) | M6 |
| AI summary with label, sources and feedback | [app-ai-summary.png](img/app-ai-summary.png) | M8 |

Differences from the wireframes: the parent dashboard links to separate pages for the schedule, tasks, entries, documents and the AI summary instead of showing all of them on one screen, and the weekly statistics are shown on both dashboards.

---

## 7. Testing and Continuous Integration

**Owner:** Giray

| Level | Tool | Where | What is tested |
|---|---|---|---|
| Unit | Jest | `server/tests/statsService.test.js`, `prompts.test.js`, `ai.test.js`, `childAccess.test.js`, `auth.middleware.test.js` | Calculations, prompts, AI client and middleware without the database or with a minimal app |
| API | Jest + Supertest | the other files in `server/tests/` | Every endpoint against an in-memory database: valid data, validation errors (400), no token (401), wrong role or no access to the child (403), unknown records (404) |
| Frontend | Vitest + React Testing Library | `client/src/**/*.test.jsx` | Every page and component with a mocked `fetch`: rendering, forms, error messages, role differences |
| End-to-end | Playwright (Chromium) | `client/e2e/` | Real browser, real backend and a freshly seeded database (`server/e2e.db`), AI in mock mode |

**End-to-end test for each module (v1.0)**

| Module | Test | What the user does |
|---|---|---|
| M1 | `1-login.e2e.js` | Wrong password, each role reaches its home screen, a child is sent back from a parent screen, log out |
| M2 | `2-linking.e2e.js` | Parent links a specialist, the specialist sees the child, loses access after unlinking |
| M3 | `m3-events.e2e.js` | Parent adds an event, the child sees it; an event that ends before it starts is rejected |
| M4 | `3-tasks.e2e.js` | Specialist assigns a task, the child marks it done, the specialist sees it as done |
| M5 | `m5-entries.e2e.js` | Specialist adds an entry, the parent reads it without a form, the child cannot open the page |
| M6 | `server/tests/m6-e2e.test.js` | Whole document flow through the API: parent and specialist upload and download, child and unlinked users are denied |
| M7 | `server/tests/m7-e2e.test.js` | Statistics change as the child completes tasks; only the parent and linked specialist see them |
| M8 | `m8-summary.e2e.js` | Parent and specialist create AI-generated summaries with sources and feedback; a child cannot open the page |

**Coverage (v1.0):** backend 95 % of lines and 84 % of branches; frontend 79 % of lines and 82 % of branches (`npx jest --coverage`, `npx vitest run --coverage`). The course target is 60 % branch coverage.

**CI:** `.github/workflows/main.yml` runs three jobs on every push and pull request: *Backend tests* (`npm test` in `server/`), *Frontend tests and build* (`npm test` and `npm run build` in `client/`) and *E2E tests* (Playwright with Chromium; the report is uploaded when a test fails). The AI always runs in mock mode, so CI needs no API key (NFR-04).

---

## 8. Change Log

| Date | Change | By |
|---|---|---|
| 2026-11-06 | First version: skeleton, architecture overview, technology stack, M2 module design | Giray |
| 2026-11-07 | API endpoint list, M4 and M5 module design | Kerem |
| 2026-11-07 | Sequence diagrams of the three critical flows, M3 and M8 module design | Rahman |
| 2026-11-07 | UI wireframes | Rasül |
| 2026-11-07 | Data model (ER diagram) | İlker |
| 2026-11-08 | Consistency review: M1, M6 and M7 module design, API list ordered by module, wireframe notes, guidance notes removed | Giray |
| 2026-12-19 | Final version (v1.0): architecture and stack as built, module design with real file names, all constraints, API list with roles, screenshots of v1.0 (Section 6.2), testing and CI (Section 7) | Giray |
