# Project Management Plan (PMP)

**Team:** Serpent (Group 11, Section 1)  
**Last updated:** 2026-12-13

| Section | Content | Required by | Status |
|---|---|---|---|
| PMP-1 | Project, Jira setup, team and roles | Week 5 | Done |
| PMP-2 | Work packages (epics) and sprint plan | Week 5 / 6 | Done |
| PMP-3 | Progress review: mid-term (v0.1) | Week 7 | Done (status as of 15 Nov; updated at v0.1) |
| PMP-4 | Progress review: v0.2 | Week 9 | Done (status as of 29 Nov) |
| PMP-5 | Progress review: final (v1.0) | Week 11 | Not started |
| PMP-6 | Retrospective | Week 11 | Done (13 Dec) |

---

## PMP-1. Project and Team

### Project and Jira Setup

**Project in one sentence:** A web-based decision support platform where parents and the specialists they link (teachers, psychologists, doctors, coaches) share one schedule, task list and observation record for a child, with an AI summary that supports, but never makes, decisions.  
**Jira project key:** SCRUM  
**Jira board link:** https://serpent0seng383.atlassian.net/jira/software/projects/SCRUM/boards/1  
**GitHub repository:** https://github.com/ygiray/Serpent  
**CI pipeline:** https://github.com/ygiray/Serpent/actions

### Team and Roles

| Name | Jira / GitHub username | Role |
|---|---|---|
| Yusuf Giray Çakıcı | ygiray | Project Manager and developer (full stack): Jira board, PMP; owner of M2 |
| İlker Bulut | ilkerbdev | Developer (full stack), team contact person; owner of M1 |
| Kerem Elmacı | keremelmaci | Developer (full stack); owner of M4, M5 |
| Rahman Ateş | rahmanats10 | Developer (full stack); owner of M3, M8 |
| Rasül Hakan Fidan | RHF29 | Tester and developer (full stack): test planning, weekly meeting notes; owner of M6, M7 |

### Working Agreements

- Every task has exactly one assignee and belongs to one epic.
- Commit messages and branch names start with the Jira key, e.g. `SCRUM-12 Add login API`, branch `SCRUM-12-login-api`.
- All changes go to `main` through a pull request reviewed by at least one other member.
- A task is **Done** only when its pull request is merged into `main`.
- Weekly team meeting; notes are committed to `docs/meetings/`.
- Every member owns at least one module and writes its requirements (SRS), design part (SDD), code and tests.

---

## PMP-2. Plan

### Work Packages (Epics)

| Epic | Owner | Number of tasks | Planned sprint(s) |
|---|---|---|---|
| M1 – Login and roles | İlker Bulut | 9 | Sprint 1, 2, 4 |
| M2 – Linking specialists | Yusuf Giray Çakıcı | 6 | Sprint 2, 4 |
| M3 – Weekly schedule | Rahman Ateş | 5 | Sprint 2, 4 |
| M4 – Tasks | Kerem Elmacı | 6 | Sprint 2, 4 |
| M5 – Specialist entries | Kerem Elmacı | 5 | Sprint 3, 4 |
| M6 – Documents | Rasül Hakan Fidan | 5 | Sprint 3, 4 |
| M7 – Weekly statistics | Rasül Hakan Fidan | 4 | Sprint 3, 4 |
| M8 – Role-based AI summary | Rahman Ateş | 6 | Sprint 3, 4 |
| SRS – Requirements specification | Yusuf Giray Çakıcı | 5 | Sprint 1 |
| DESIGN – Software design document | Yusuf Giray Çakıcı | 5 | Sprint 1 |
| PMP-1 … PMP-6 | Yusuf Giray Çakıcı | 3 each | Sprint 1 (PMP-1, 2), 2 (PMP-3), 3 (PMP-4), 4 (PMP-5, 6) |

### Sprint Plan

Two-week sprints aligned with the course schedule.

| Sprint | Weeks | Sprint goal | Ends with |
|---|---|---|---|
| Sprint 1 | Week 5–6 (24 Oct – 7 Nov) | Set up repo, CI and a walking skeleton (React → Express → SQLite); write SRS and SDD | Walking skeleton (v0.0), Week 5; SRS + SDD, Week 6 |
| Sprint 2 | Week 7–8 (8 Nov – 21 Nov) | Login with roles, linking specialists, weekly schedule and tasks (M1–M4); first E2E test in CI | Release v0.1, mid-term (Week 8) |
| Sprint 3 | Week 9–10 (22 Nov – 5 Dec) | Specialist entries, documents, weekly statistics and AI summary (M5–M8); branch coverage ≥ 40%; E2E tests for 3 critical flows | Release v0.2, Week 10 |
| Sprint 4 | Week 11–12 (6 Dec – 19 Dec) | Fix bugs found in testing, E2E test for each of M1–M8, branch coverage ≥ 60%, final report and demo | Release v1.0, final (Week 12) |

---

## PMP-3. Progress Review: Mid-term (v0.1)

**Status as of:** 2026-11-15 (end of Week 7, middle of Sprint 2). This table will be updated when v0.1 is released (2026-11-21).

**Jira board screenshot:**

![Jira board, Sprint 2, 2026-11-15 (1/2)](img/pmp3-jira-board_1_.png)
![Jira board, Sprint 2, 2026-11-15 (2/2)](img/pmp3-jira-board_2_.png)

**Sprint 2 in numbers:** 23 tasks – 9 Done, 14 To Do. The backend of M1–M4 is in `main` (50 backend tests and 20 frontend tests, backend branch coverage 74 %); frontend pages and the first E2E test are planned for Week 8.

| Epic | Planned for this point | Status (Done / In progress / Not started) |
|---|---|---|
| SRS | SRS final version (Week 6) | Done |
| DESIGN | SDD final version (Week 6) | Done |
| PMP-1, PMP-2 | Project, team, epics and sprint plan | Done |
| PMP-3 | Mid-term progress review | Done (this section; updated at v0.1) |
| M1 – Login and roles | Users table and seed, login API with JWT, auth middleware, login page, tests and E2E login test | In progress – backend done (SCRUM-26, 27, 28, 98); login page (SCRUM-29) and tests/E2E (SCRUM-31) in Week 8 |
| M2 – Linking specialists | Link/unlink API, child access check, linked specialists page, specialist's children list, API tests | In progress – API and access check done (SCRUM-36, 48); pages and API tests (SCRUM-49, 50, 51) in Week 8 |
| M3 – Weekly schedule | Events API, access rules, weekly view, tests | In progress – events API done (SCRUM-37); access rules, weekly view and tests (SCRUM-39, 40, 41) in Week 8 |
| M4 – Tasks | Tasks API, assign task form, child's task list, assigner's status list, tests and E2E test | In progress – tasks API and assign form done (SCRUM-68, 69); lists and tests (SCRUM-70, 71, 72) in Week 8 |
| M5 – Specialist entries | Planned for Sprint 3 | Not started (as planned) |
| M6 – Documents | Planned for Sprint 3 | Not started (as planned) |
| M7 – Weekly statistics | Planned for Sprint 3 | Not started (as planned) |
| M8 – Role-based AI summary | Planned for Sprint 3 | Not started (as planned) |

**Changes to the plan (if any):**

1. **Sprint 1 → Sprint 1b.** Sprint 1 was closed early in Jira by mistake. Its open SRS and DESIGN tasks were moved to a new Sprint 1b, which ended on 2026-11-08 with both documents delivered.
2. **M7 owner changed.** M7 (Weekly statistics) moved from İlker Bulut to Rasül Hakan Fidan to balance the workload; the PMP-2 table and Jira were updated.
3. **Late deliveries in Sprint 1.** PMP-2 and the walking skeleton (v0.0) were delivered later than planned (Week 5).
4. **Workload balanced inside Sprint 2.** Every member does backend and frontend work in every sprint. Because no M6/M7 work is planned in Sprint 2, four Sprint 2 tasks were reassigned to Rasül Hakan Fidan at sprint planning (SCRUM-27, 50, 51, 70). The module–sprint plan in PMP-2 is unchanged; tasks will be rebalanced the same way in Sprint 3.
5. **New task for a shared backend structure (SCRUM-98).** To avoid merge conflicts when five members add tables and routes at the same time, each module now adds its own files (`server/src/schema/*.sql`, `server/src/routes/*.js`), which the app loads automatically; shared test helpers were added at the same time.
6. **Week 7 milestones slipped by one to two days.** The backend of M1–M4 was planned to be in `main` by 2026-11-14 and was merged on 2026-11-15. One pull request (#18) waited five days for review. Since then the project manager checks open pull requests every day.
7. **Process changes.** `main` is protected (pull request, one approval and passing CI required). The weekly team meeting is fixed to Sundays at 20:00.

---

## PMP-4. Progress Review: v0.2

**Status as of:** 2026-11-29 (end of Week 9). Sprint 2 is still open; release v0.1 (planned for Week 8) has not been tagged yet, and Sprint 3 has not started.

**Jira board screenshot:**

![Jira board, Sprint 2, 2026-11-29](img/pmp4-jira-board.png)

**In numbers:** Sprint 2 has 24 tasks – 13 Done, 11 To Do. No new pull requests were merged after 2026-11-15. The backend of M1–M4 is complete and tested (50 backend tests, 20 frontend tests, backend branch coverage 74 %); the frontend pages, the remaining tests and the first E2E test of Sprint 2 are open. None of the 19 Sprint 3 tasks (M5–M8, PMP-4) has started.

| Epic | Planned for this point (end of Week 9) | Status (Done / In progress / Not started) |
|---|---|---|
| SRS, DESIGN | Final versions (Week 6) | Done |
| PMP-1, PMP-2, PMP-3 | Project, plan, mid-term review | Done |
| PMP-4 | Progress review at Week 9 | Done (this section) |
| M1 – Login and roles | Complete, with login page and E2E login test (v0.1) | In progress – backend done (SCRUM-26, 27, 28, 98); login page and routing (SCRUM-29), tests and E2E (SCRUM-31) open |
| M2 – Linking specialists | Complete (v0.1) | In progress – API and access check done (SCRUM-36, 48); pages and API tests (SCRUM-49, 50, 51) open |
| M3 – Weekly schedule | Complete (v0.1) | In progress – events API done (SCRUM-37); access rules, weekly view and tests (SCRUM-39, 40, 41) open |
| M4 – Tasks | Complete (v0.1) | In progress – tasks API and assign form done (SCRUM-68, 69); task lists, tests and E2E (SCRUM-70, 71, 72) open |
| M5 – Specialist entries | Entries API and access rules in progress (Sprint 3) | Not started – behind plan |
| M6 – Documents | Upload and download API in progress (Sprint 3) | Not started – behind plan |
| M7 – Weekly statistics | Statistics API in progress (Sprint 3) | Not started – behind plan |
| M8 – Role-based AI summary | AI client with mock mode in progress (Sprint 3) | Not started – behind plan |

**Changes to the plan (if any):**

1. **Two weeks without progress (16–29 Nov).** During the mid-term exam period no work was done on the project, and the weekly team meetings of 22 and 29 November were not held. As a result, release v0.1 and the first E2E test in CI (Week 8) were missed, and Sprint 3 did not start on 22 November.
2. **Sprint 2 extended to 2026-12-03.** Sprint 2 stays open until its 11 remaining tasks are done, so that the work is not mixed with Sprint 3. Recovery plan: frontend foundation (SCRUM-29) on 30 Nov; all Sprint 2 pull requests open by 2 Dec, 20:00; release v0.1 tagged on 3 Dec.
3. **Sprint 3 starts in parallel on 1 Dec.** The backend APIs of M5–M8 depend only on the existing middleware, so they are started before the Sprint 2 frontend is finished (the same backend-first approach that worked in Week 7). Release v0.2 (Week 10, 6 Dec) remains the target; items that are not finished by then move to Sprint 4 and are reported in PMP-5.
4. **Workload rebalanced for Sprint 3.** As agreed on 2026-11-08, Sprint 3 tasks are rebalanced so that every member has backend and frontend work; the new owners are set at Sprint 3 planning and updated in Jira and in the PMP-2 table.
5. **Process changes.** The project manager checks Jira and open pull requests every day until v0.2, and the team meeting on Sunday 6 Dec reviews v0.2.

---

## PMP-5. Progress Review: Final (v1.0)

**Jira board screenshot:**  

| Epic | Planned for this point | Status (Done / In progress / Not started) |
|---|---|---|
| | | |

**Changes to the plan (if any):**

---

## PMP-6. Retrospective

Written on 2026-12-13 (Week 11), one week before Release v1.0. The team will add to it after the final evaluation if anything changes.

### What worked well in using Jira

1. **One owner per task, one epic per module.** Every task had a single assignee and belonged to one of the epics M1–M8, SRS, DESIGN or PMP-1 … PMP-6. The board showed at a glance who was responsible for what, and the PMP-2 table matched the board.
2. **Jira keys everywhere.** Branch names, commit messages and pull request titles start with the Jira key (for example `SCRUM-36-links-api`, "SCRUM-36 Add link/unlink specialist API (#22)"). With squash merging, each task became one commit on `main`, so every change can be traced from the task to the code and back.
3. **"Done" means merged.** A task moved to Done only after its pull request was merged. The board screenshots in PMP-3 and PMP-4 therefore show the real state of the code.
4. **Dependencies made visible.** In Sprint 2 the order SCRUM-27 → SCRUM-28 / 26 → SCRUM-36 → SCRUM-48 was written into the weekly plan, so members knew whom they were waiting for. When a shared backend structure was missing, a new task was added (SCRUM-98) instead of doing the work silently.
5. **Changes to the plan were recorded in Jira.** When the workload was unbalanced, tasks were reassigned (M7 to İlker; SCRUM-51, 91 and 54 to Giray), the end date of Sprint 2 was moved, and each change was also written in the PMP.
6. **Jira together with protected `main` and CI.** Every pull request needs one approval and passing checks (backend tests, frontend tests and build, and from v0.1 the Playwright E2E tests). Broken code was caught before it reached `main`; for example an `App.jsx` with leftover merge-conflict lines led to a smoke test that now runs on every pull request.

### What we would do differently

1. **Plan the exam weeks.** Almost no work was done from 16 to 29 November and from 6 to 12 December. Because of this, Release v0.1 (Week 8) and Release v0.2 (Week 10) were not delivered on time. We would put the exam weeks into the sprint plan from the start, with smaller goals for those weeks, instead of planning every week at full capacity.
2. **Shorter sprints.** Two-week sprints were too long for a course with deliverables every week: problems became visible only at the end of the sprint. One-week sprints that end on the Sunday of each deliverable would have matched the course better.
3. **Keep the board up to date every day.** Tasks were often not moved to "In Progress" when work started; some were moved to Done before the code was merged (SCRUM-50), and others stayed in To Do for a week after their pull request was merged (SCRUM-49, 91). We would check the board and the open pull requests every day and use due dates on tasks, which we did not use.
4. **Act earlier when a member is silent.** Some tasks (M5 and M7) had not started two weeks after their planned start. We would ask after two days without progress and reassign the task after four, instead of waiting until the deadline.
5. **Smaller pull requests, merged every day.** Work often arrived on the last day in large batches. This caused stacked pull requests, merge conflicts in shared files such as `App.jsx`, and reviews late at night. We would ask for small pull requests during the week and split shared files earlier, as we did on the backend with the automatic schema and route loaders.
6. **Review without a bottleneck.** One pull request (PR #18) waited five days for review, and because the rule "the last pusher cannot approve" applied to the project manager too, some pull requests were merged with a bypass. We would name a second reviewer for every pull request.
7. **Sprint handling in Jira.** Sprint 1 was closed early by mistake and had to be continued as Sprint 1b. We would learn the sprint controls before the first sprint and agree on who starts and closes sprints.
8. **Record AI tool use as we go.** Some code and documents were written with AI assistants. We would note this in each pull request description from the start, so that the final report can list it exactly.
