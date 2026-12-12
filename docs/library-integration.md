# Library Management — copy and wire into this School World

How Library Management from `pakhi-hub/school-world` branch `school-world-railway-clone` (`school_diary_fullstack_release_v2`) was copied into this repo (`amancodingrepo/erp`). Behavior follows `school_diary_fullstack_release_v2/docs/library-final-release-20261208.md` (Library Final, approved 8 Dec 2026). The source app is a different Node/Postgres stack. Copy its library UI. Do not replace this repo with that stack, and do not apply the source SQL as written.

## Decisions

- School World (Vite, `apps/school-world`) gets one module named **Library Management**. Query key is `libraryPage`. The library’s own navigation stays inside the iframe. The host sidebar stays the single School World list. Do not add a second sidebar and do not register Campus registry screens.
- The desk UI is the source React app, iframed from `library.html`, so its Bootstrap CSS stays off the host page. The iframe address is `${import.meta.env.BASE_URL}library.html` (production `/school-world/library.html`). `library.html` is a Vite rollup input. Its script src is relative (`./src/pages/Library/main.tsx`).
- Data lives in this ERP (Next, Prisma, Postgres), campus-scoped. `library_*.school_id` is `text` and stores `Campus.id`. Existing thin `Book`, `LibraryMember`, and `BookIssue` tables, and `/api/v1/library`, stay. The new desk uses `/api/library/*` because the copied `api.js` already prefixes `/api`.
- Do not add `public.schools`, LIST partitions, row level security, `access_roles`, `school_storage_tables`, or `platform_module_policies`. Do not `db push`. The schema is the Prisma migration `apps/erp/prisma/migrations/20261210120000_library_management/migration.sql`.
- Member identity comes from this ERP’s `"Student"` and `"Staff"` rows for the signed-in campus. Branding comes from the existing campus logo (`Setting` key `school-world-config`, `logoDataUrl`). Holidays come only from `library_holidays`. `schoolCalendarHolidays` returns an empty list.
- `X-Workspace-School` is set by the iframe only so the copied `main.tsx` can boot. The API ignores it and uses the signed-in campus from the `erp_token` cookie.
- Automatic SMS and WhatsApp stay inactive. `dispatchMessages`, `testMessageGateway`, and `sendReminder` fail with “Email/SMS delivery is not configured for this library. No reminder was sent.” Preview of reminder text can still run. No messaging worker is started.
- Empty metadata stays null. Do not insert sample books or sample members. Visit-option labels and SMS rule rows are configuration, inserted when a campus opens the desk.
- Do not claim 100% acceptance. Hindi canvas PDF, RFID/barcode hardware, and real provider delivery were not verified here.

## What was copied

Fetch with GitHub CLI from `repos/pakhi-hub/school-world/contents/<path>?ref=school-world-railway-clone` using `Accept: application/vnd.github.raw`. Write files as UTF-8. PowerShell `>` writes UTF-16; do not use it for these files.

UI, landed under `apps/school-world` with source filenames:

- `library.html`
- `src/pages/Library/App.module.css`, `LibraryApp.tsx`, `LibraryModule.jsx`, `LibrarySidebar.jsx`, `bootstrap.min.css`, `index.css`, `libraryNavigation.js`, `libraryValues.ts`, `main.tsx`, `types.ts`
- `src/pages/Library/components/` (catalog, circulation, members, fines, acquisitions, reports, OPAC, RFID, footfall, PDFs, and the other desk modules)

Server engine, landed under `apps/erp/src/lib/library-engine/` and then patched for this database:

- `libraryBulkImport.js`, `libraryFinalAccess.js`, `libraryFinalBackup.js`, `libraryFinalCatalog.js`, `libraryFinalCore.js`, `libraryFinalProviders.js`, `libraryFinalRoutes.js`, `libraryFinalTransfer.js`, `libraryModel.js`, `libraryRoutes.js`, `librarySmart.js`

Do not copy Questionnaire Library, receipt-design library, or the source server test suite.

Packages added for the UI: `jspdf`, `qrcode`, `@fontsource-variable/instrument-sans`. The ERP API package adds `pg` (and `@types/pg`). `next.config.ts` lists `pg` in `serverExternalPackages`.

## Host fixes after the copy

1. `apps/school-world/src/api.js` exports `setWorkspaceSchool`. The iframe calls it. Requests may send `X-Workspace-School`. The server does not read that header.
2. `apps/school-world/src/schoolNavItems.jsx` adds `[Library, "Library Management"]` immediately above Employee Payroll.
3. `apps/school-world/src/navigation.js` adds `"Library Management"` to `KNOWN_MODULES`. Without that, `?module=Library Management` does not open the module.
4. `apps/school-world/src/app/SidebarModulePage.jsx` renders `LibraryModule` and hides the host page heading, the same way Employee Payroll does. It does not pass a library sidebar.
5. `apps/school-world/vite.config.js` adds `library.html` as a rollup input.
6. `apps/erp/next.config.ts` uses `X-Frame-Options: SAMEORIGIN` and `frame-ancestors 'self'`. `DENY` / `frame-ancestors 'none'` blanks same-origin iframes, including this desk and the existing campus desk.

Same-origin writes: the Vite proxy sends `Host` of the API (`127.0.0.1:3010`) while the browser `Origin` stays `127.0.0.1:5173` or `localhost:5173`. `assertLibraryOrigin` allows that pair in local dev. Any other mismatched origin is 403.

## Schema

One new migration, transformed from source library SQL 074, then 075, then 076, plus `library_role_grants`:

- `school_id`, `destination_school_id`, `actor_id`, `student_id`, and `person_id` are `text`. `school_id` references `"Campus"(id)`.
- `request_id` and payment tokens stay `uuid`. Surrogate ids stay `bigint` so the UI’s numeric ids and `nextval(pg_get_serial_sequence(...))` still work.
- No foreign keys to `public.students` or `public.people`. No trailing comma after the `library_member_sources` foreign key. `library_sms_repeat_days.school_id` is `text`, matching `library_sms_rules`.
- Do not insert `platform_module_policies`. That table does not exist here.

Apply with Prisma migrate on a database that already has `_prisma_migrations`. Do not `db push`. Do not run a full `migrate deploy` against a database that was created with `db push` and has no migration history. Local Postgres is often down; do not claim the tables exist until the migration has been applied and a query has been observed.

## API

`apps/erp/src/app/api/library/[[...slug]]/route.ts` builds a small Express-shaped app, calls `registerLibraryRoutes` once, and dispatches the incoming request through every handler on the matched route. Paths stay `/api/library/*`.

Auth uses the existing cookie session (`requireCampusUser`). The desk gate allows `school_admin`, `principal`, `staff`, `teacher`, and `transport_admin`. Students and parents are refused on the desk with “Use the authenticated Student OPAC for borrower access.” OPAC and payment routes also allow `student` and `parent`. OPAC stays off until a school admin enables it (`opac_enabled` defaults to false).

`req.user.person_id` is the signed-in user id. OPAC matches `"Student"."userId"` or `"Staff"."userId"` through `library_member_sources`. The campus id is `principal.campusId` only.

Engine errors carry `{status, message}`. The dispatcher returns JSON `{error, message}` with that status. Unexpected errors become 500 `{error:"internal_error", message:"Library request failed."}` and the engine message is not shown.

Role matrix rows live in `library_role_grants`. When a campus has no rows, school admin and librarian are all capabilities true, assistant can collect fines and export reports, and student is all false. Super admin is display-only all true. Button checks use `roleAccess`: school admin, principal, and platform super admin allow every library action; teacher, staff, and transport admin can view, create, and edit, and cannot delete. That is wider than the saved matrix. School admin can save the matrix.

Inter-campus transfer is limited to platform super admin (`SuperAdmin` or `PlatformAdmin`). Destination ids are campus cuids (`^[A-Za-z0-9_-]{8,64}$`), not UUIDs. Other campuses are read from `"Campus"`.

Backup and schema SQL list ordinary `public.library_*` tables (`relkind = 'r'`). They do not emit `PARTITION BY` or `ENABLE ROW LEVEL SECURITY`. The integration report says `rlsEnabled: false`.

Member sync reads active students (`status = 'ACTIVE'`, card `"admissionNo"`) and active staff (card `"employeeId"`). Faculty is a staff row whose designation name matches teacher, faculty, or lecturer. Sync refuses to run until the current `AcademicSession` has an end date on or after today.

Razorpay payment links stay in the engine and run only when a real key is configured and a user creates a link. They are not seeded.

## What not to copy

- Express app, `authenticate`, RLS, school partitions, `public.schools`, and `access_roles`.
- A second library product on top of `Book` / `LibraryMember` / `BookIssue`. Those routes stay at `/api/v1/library`.
- Sample catalog rows, JSONB business records, and an SMS/WhatsApp worker.
- Platform superadmin logout from the iframe management message. This host has no `session.canonicalUser`, so that path does not run.

## Verification

From `apps/erp`, with `NODE_OPTIONS=--max-old-space-size=8192`:

- `npx tsc --noEmit` completed with no errors.
- `src/lib/library-engine/host.test.ts` and `src/lib/security-headers.test.ts` passed (6 tests).
- `npm run test:unit` reported 409 passed and 2 timeouts (`notices-route-audience`, `default-credentials`) while another database script was running. Those 2 files passed on their own immediately afterwards (7 tests).

The local database `erp` has no `_prisma_migrations` table, so `prisma migrate deploy` was not used. The new SQL file was applied in one transaction. It created 35 `library_*` tables and left `Book`, `LibraryMember`, and `BookIssue` in place.

Observed on 2026-12-11, signed in as the seed admin through Vite `http://127.0.0.1:5173` with `ERP_API_TARGET=http://127.0.0.1:3010`:

- `GET /api/library/state` returned 200 with revision 0, no books, and the desk keys the UI reads (`books`, `racks`, `shelves`, `members`, `circulations`, `fines`, `settings`, and the rest of the state).
- `POST /api/library/actions` added a book with a blank ISBN and a null price, then deleted it. The catalog was empty afterwards and the revision moved from 0 to 2.
- Signed-in `library.html?libraryPage=dashboard` left “Loading library…” and showed the dashboard: Main Campus, Academic Term 2025-26, catalog stock 0. Logged-out `library.html` rendered `unauthenticated`, and Next logged `GET /api/library/state` 401.
- The shell URL `?module=Library%20Management&libraryPage=dashboard` mounted the library iframe with `src` `/library.html?libraryPage=dashboard`. Obscura loaded that frame document (`readyState` complete, module script tags present) and did not run those scripts: `#root` stayed empty and the frame recorded no subresource requests. The same page opened as the top-level document did render the dashboard.
- Issue and return used the active seed student admission number. For that check the Student policy `maxBooks` was raised from 0 to 1 and access mode was set to `open_all`, then both were restored (`membership_required`, `maxBooks` 0). The copy went Issued, then Returned the same day, with no fine and the copy Available. The test book, member, loan, and activity rows were removed. That campus then had 0 books, 0 members, 0 loans, and 0 library activity events.

Playwright (Chromium 1255) on 2026-12-11, same signed-in shell, checked all 19 library pages inside the Library Management iframe at 1440×900, 1280×800, 768×900, and 390×844. No page grew the document past the viewport horizontally, including the host page around the iframe. The library sidebar is inside that iframe. Clicking a sidebar link switches the desk. Dashboard text matched `GET /api/library/state`: library name Main Campus, academic term 2025-26, catalog stock 0, active members 0, daily fine ₹0.00. The hold modal showed Hold Expiry Window 12 Dec 2026, which is the API date 2026-12-11 plus `holdExpiryDays` 1. The settings form showed the same library name, term, and fine. One `GET /api/auth/me` 401 was logged before sign-in.

Not observed: Hindi canvas PDF output, RFID or barcode hardware, a real SMS or WhatsApp delivery, or Razorpay capture. Automatic messaging stays inactive.

Do not push or deploy as part of this integration. Do not run a full `prisma migrate deploy` against this local database.
