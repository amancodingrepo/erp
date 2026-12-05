# Employee Payroll — copy and wire into this School World

Executable plan for integrating MonitorHR-matching payroll from `pakhi-hub/school-world` branch `school-world-railway-clone` (`school_diary_fullstack_release_v2`) into this repo (`amancodingrepo/erp`). This file is the document the implementer follows. After approval, save it unchanged as `docs/payroll-integration.md`, then implement the slices below. Do not implement, merge, push, or deploy until this plan is approved.

Source of truth for behavior: `employee-payroll.md`, `payroll-government-wages.md`, `payroll-payslip-rendering.md`, `payroll-verification-status.md`. `platform-control-center.md`, `receipt-design-library.md`, and `school-logo-receipts.md` are follow-on notes, not this payroll engine.

The source app is a different Node/Postgres stack. Copy its payroll UI, CSS, and calculation rules. Do not replace this repo with that stack.

## Decisions already made

- School World (Vite, `apps/school-world`) gets a new module named **Employee Payroll**. Query key is `payrollPage`, same as the source `payrollNavigation.js`.
- Data lives in this ERP (Next route handlers under `apps/erp/src/app/api/v1/payroll`, Prisma, campus-scoped `Staff.id`). There is one employee master: `Staff`. Do not add a second employee table, school partitions, or the source RLS.
- Existing thinner screens stay where they are: Campus registry `hr-payroll.jsx` (`/staff/staffpayroll/*`) and staff shell `payroll-ops.tsx`. The new module does not mount those screens, so the same resource is not fetched twice on one page.
- New handlers do not call `ensurePayrollDefaults`. That function, in `apps/erp/src/lib/services/payroll.ts`, upserts Basic/DA/HRA/PF/ESI/PT/TDS and, when a campus has zero slabs, inserts hardcoded PT and TDS numbers (`payroll-statutory.ts`: PF 12% ceiling 15000, ESI 0.75% ceiling 21000, PT 0/125/208, TDS bands). The source docs forbid seeded statutory rates and invented wage numbers. Leave the old function on the old routes for this work. A later, separate change can stop that seed. Do not copy those constants into the new engine.
- Empty means null in storage and an em dash in the UI. Do not invent GPS, RFID, sample rows, skill names, zone names, or government rates.
- Payslip PDFs use Helvetica/Times (WinAnsi). Hindi titles stay out of the PDF. Do not embed a font. Do not replace Devanagari with `?`. Unsupported Unicode returns 422. The UI then opens HTML print and does not record a download. Preview never marks a slip downloaded.
- Do not `db push`. Schema changes are Prisma migrations only. Do not restart the killed local servers (Next 3010, Vite 5173, Obscura 9222) as part of planning. Do not SSH-mutate Lightsail. Do not use SkillGod.
- The source verification doc (22 November 2026) does not claim 100% MonitorHR calculation parity. This plan does not claim it either. Acceptance is: copied class names and tokens, one request per resource, generation blocked when required inputs are missing, and the payslip download rules above.

## What to copy

Fetch with GitHub CLI from `repos/pakhi-hub/school-world/contents/<path>?ref=school-world-railway-clone`. Land files under `apps/school-world/src/pages/Payroll/` keeping source filenames. Copy CSS byte-for-byte, including the Instrument Sans import.

UI:

- `src/pages/Payroll/PayrollModule.jsx`, `PayrollSidebar.jsx`, `PayrollOperations.jsx`, `PayrollSettings.jsx`, `PayrollReports.jsx`, `PayrollWizardParts.jsx`, `SalaryDrawer.jsx`, `SalaryDays.jsx`, `SalaryImport.jsx`, `SalaryMasters.jsx`, `IncrementWizard.jsx`, `BankEditor.jsx`, `BankMasters.jsx`, `EarningDeduction.jsx`, `BenefitScheduleFields.jsx`, `BillBookPage.jsx`, `ProfessionalTaxRules.jsx`, `WageRules.jsx`, `SettingsPanels.jsx`, `SettingsControls.jsx`, `SettingsStateChoice.jsx`, `PayrollLossOfPay.jsx`, `PayrollCorrectionLinks.jsx`, `SalaryLoanRequest.jsx`, `SalaryLoanDashboard.jsx`, `SalaryLoan2Page.jsx`, and `salaryLoan2/*`
- `src/pages/Payroll/MonthlyPayrollOverview.jsx` and the Detail, Reports, Wizard siblings
- `src/pages/Attendance/PayrollMonthAttendance.jsx` and its CSS, only for the mappings page

CSS (all of these, unedited except a path fix if an `@import` is relative):

- `payroll.css`, `monitorPayroll.css`, `bankParity.css`, `incrementParity.css`, `salaryDaysParity.css`, `settingsParity.css`, `reportParity.css`, `wageRules.css`, `earningDeduction.css`, monthly payroll CSS, bill-book CSS, `salaryDetails.css`, `salaryMasters.css`, salary-loan CSS, `payrollReferenceOverrides.css`

Client helpers, copied then pointed at this API:

- `src/payrollNavigation.js`, `src/payrollSourceRefresh.js`, `componentNames.js`, `payrollBillBook.js`, `payrollCorrections.js`, `incomeTaxUtils.js`, `salaryFrequency.js`, `benefitReportState.js`
- `shared/payrollComponentNames.js` and `shared/payrollProfessionalTaxDraft.js` only when they are labels and draft-shape checks. Drop any numeric statutory or wage constants.

Server behavior to reimplement in TypeScript, not pasted as Express:

- `server/payrollEngine.js`, `payrollData.js`, `payrollExtras.js`, `payrollPayslipPdf.js`, `payrollPayslipSnapshots.js`, `payrollWageEngine.js`, `payrollWageCalculation.js`, `payrollWageMasters.js`, `payrollLeavePackages.js`, `payrollLoanApi.js`, `payrollPolicyRules.js`, `payrollProfessionalTax.js`, `payrollBenefitSchedules.js`, `payrollMusterPdf.js`, `payrollSalaryJournalPdf.js`, `payrollAdjustmentEntries.js`
- Read migrations `040` through `063`, `071`, and `073` as the field list. Do not apply those SQL files. `040` adds only `bank_account_holder`, `bank_account_type`, `upi_id`. `041` is a nullable ESI wage base separate from gross and PF basic. `060` is leave packages. `061` snapshots profile at lock and blocks later snapshot edits. `062` is zones, skills, rates, and assignments, all empty.

## What not to copy

- Express app, `authenticate` / RLS / school-partition helpers, migrations `023` and `024`.
- Platform control center. This ERP already has its own superadmin.
- Receipt design library as a product. Payslip header may use an existing campus logo, left aligned, when one is already stored. If there is no logo, leave the slot empty. Do not invent a school name, address, or motto.
- Source route file `server/payrollRoutes.js` (39 `app.*('/api/payroll/...')` registrations). Re-home those paths under `/api/v1/payroll` as listed below.

## Visual contract

Wrap the module in `.monitor-payroll`. Do not restyle it onto Campus `Screen` / `Panel`.

From `monitorPayroll.css` and `payroll.css`:

- Font: Instrument Sans 400–700 from `fonts.bunny.net`, on `.monitor-payroll`. Body size 13px. Color `#202333`. Monospace stays Consolas.
- Accent `#302a7e`. Primary hover `#211d60`. Focus outline `#aca6df`. Settings tab active `#393288`. Sidebar submenu active: inset 3px `#302a7e`, background `#eeecf7`.
- Hero (where `payroll.css` still uses it): gradient 115deg `#163d77` to `#6247ae`, radius 20px, h1 30px (23px under 700px).
- Cards border `#e6e7ed`. Page heading border `#f4f4f7`.
- Salary metrics: green `#e9fbf4` / `#007653` / `#073c32`; orange `#fdf5ea` / `#a53505` / `#592305`; blue `#edf3ff` / `#214fac` / `#172c63`. Monitor metric chips: green `#edfcf5` / `#49977e`, orange `#fff8ef` / `#c08149`, blue `#f0f6ff` / `#597cae`.
- Earnings `#087a55`. Deductions `#bc2537`.
- Loan page text `#111827`, submit `#1e2978` hover `#182160`, selected months `#183457`, required `#dc2626`.
- Month selected and monthly primary `#1e2978`. Lock button `#63b99d`.
- Alerts stay the source palettes (error `#fff0ed` / `#a12d24`, notice `#e7f8f2` / `#14664d`, plus the monitor warning/error/success sets).

Settings tabs use the source icons: ShieldCheck, ReceiptIndianRupee, HandHeart, Percent, Calculator, WalletCards, Gift, Award. Eight tabs, four columns collapsing to eight on a wide row. School World chrome (sidebar, top bar) stays the host. Payroll content is full width under a horizontal nav row at 390px.

Pages from `payrollNavigation.js`:

- Module: salary, bank, days, increments, payslips, bill-book, settings, mappings, bonus, gratuity.
- Operations: runs, earning-deduction, salary-loan-2, loans, payments.
- Masters: salary-components, deduction-master, bank-masters.

`payrollHref` sets `module=Employee Payroll` and `payrollPage`, and strips `view`, `payrollStaff`, `payrollMonth`, `payrollDate`, `payrollFix`, `payrollLoan`, `payrollLoanReference`, `payrollWage`. `navigatePayroll` uses `history.pushState` and the `payroll:navigate` event. Wire that event in the module root only.

## Mount

1. Add `[Wallet, "Employee Payroll"]` to `navItems` in `apps/school-world/src/main.jsx`.
2. Add the module description and a `case "Employee Payroll"` in `apps/school-world/src/app/SidebarModulePage.jsx` that renders `PayrollModule` once.
3. Read `payrollPage` from the URL inside `PayrollModule` only. Do not also register the same pages in `apps/school-world/src/pages/Campus/registry.js`.
4. Staff shell `/staff/staffpayroll/*` is unchanged in these slices.

## One client, no double calls

Add `apps/school-world/src/pages/Payroll/payrollApi.js`:

- All copied components call this client. It prefixes `/api/v1/payroll`. It does not call `/api/payroll`.
- In-flight map keyed by `METHOD + path + stable body`. A second identical call while the first is in flight returns the same promise.
- After a settled response, a short-lived result cache (same key) serves the mount that follows a policy broadcast in the same turn. A new key, an explicit reload, or a failed response bypasses the cache.
- One loader hook, `usePayrollQuery(path)`, aborts on unmount and ignores a stale request key. Pages must not combine `useEffect` fetch with `useLoad` for the same path.
- `usePayrollSourceRefresh` (from the copied helper): channel `school-world-payroll-policy-invalidations`; message is only `{ type: 'policy-saved', schoolId }` where `schoolId` is this campus id; one queued microtask refresh; `focus` and `visibilitychange` also schedule that one refresh. A notification does not authorize a write.
- Lists that need staff and one payroll resource use one `Promise.all` inside the hook (the way `useLoad` already batches). They do not each fetch `/v1/staff` again if the parent already passed the rows.
- Payslip preview is `GET` and does not call the download marker. A successful direct PDF may mark downloaded once. The 422 HTML-print path must not call it. Do not fire both a blob download request and a separate “record download” request for the same click.

## API map

Existing handlers, reuse as-is for the old screens. The new UI uses them only where the shape already matches, and only through `payrollApi.js`.

| Existing | Used by new UI for |
| --- | --- |
| `GET/POST /api/v1/payroll/elements` | Salary component and deduction masters, until the archive/restore routes exist. One GET on that page. |
| `GET/POST /api/v1/payroll/structure` | Employee salary amounts that are already a staff + element + amount. One GET with elements. |
| `GET/POST /api/v1/payroll/slabs` | Read-only display of slabs the old seed already stored. New settings do not POST these defaults. |
| `GET/POST /api/v1/payroll/runs` | Old one-shot month generate. New Run Monthly Payroll must not call this POST. It uses preview and lock below. |
| `GET /api/v1/payroll/slips/:id` and alias `GET /api/v1/payslips/:id` | Slip JSON for a slip that already exists. |
| `GET/POST /api/v1/payroll/loans`, `POST .../loans/:id/repay` | Loan list and one repayment. Extend for three guarantors, approve, resubmit, installment, reconcile-currency. |
| `POST /api/v1/payroll/income-tax` | Leave on the old register screen. New TDS uses the policy engine and does not call this on settings mount. |

Source routes to add under `/api/v1/payroll` when that slice starts. Same permission as today’s payroll routes (`fees.master.view` for reads, `fees.master.edit` for writes) so this does not invent a second RBAC matrix. Lock and approve stay on edit.

- `GET /meta` — page catalogue and empty policy flags. No rate payload invented.
- `GET/POST /records/:kind`, `PATCH /records/:kind/:id`, `POST /import/:kind` — kinds limited to `salary`, `bank`, `days`, `components`, `deductions`, `bank-masters`, `mappings`. Unknown kind is 404.
- `PATCH /assignments/:staffId/:componentId`
- `DELETE /components/:id`, `POST /components/:id/archive|restore`, `POST /bank-masters/:id/archive`
- `GET /policies/:id`, `POST /policies` — financial year April–March. Save is one transaction with bonus/gratuity schedule rows. Reject stale hash, duplicate titles, bad dates, and dates that fall in a locked run. Body rates are whatever the user typed. Missing rates stay null.
- `POST /professional-tax/preview` — draft only, no write.
- `POST /increments/preview` and `POST /increments/apply` — apply uses the preview hash and exact amounts. Reject zero fixed and zero percent. Reject a daily-salary row in a bulk CTC batch.
- `GET /runs`, `GET /runs/scope`, `POST /runs/preview`, `POST /runs` (draft), `GET /runs/:id`, `DELETE /runs/:id` (draft only), `POST /runs/:id/lock`, `POST /runs/:id/entries/:entryId/lock|regenerate`
- `GET /muster`, `GET /salary-register`, `GET /challans`, `GET /export`
- `GET /payslips/:id`, `GET /payslips/:id?format=html|pdf`
- `GET/POST /payments` — journal of an external payment. Does not move fee or bank money. Online payout stays unconfigured. A bank CSV download is not a transfer.
- `GET /benefits`, `POST /benefits/lock` — bonus and gratuity estimates, not statutory advice.
- Loan extras listed above.

Generation blocks, with a field error, when any of these is missing: saved FY policy, salary structure (gross or CTC, one mode), salary days for that month, or a wage zone + skill + rate when the policy mode needs government wages. Do not fill the gap with a default.

Government wages (`payroll-government-wages.md`):

- Optional. Modes are “PF only” and “Both — PF + salary day conversion”.
- Equivalent days are audit-only. `paid_days` does not change.
- Paise adjustment reconciles the stored total. It is not extra pay.
- The 13000 vs 26000 / 26 days example is synthetic. Do not store it.

Other product rules:

- Locks are idempotent. Locking an already locked run or entry returns the same snapshot.
- Migration-061 behavior: lock copies name, designation, department, and bank fields onto the entry. Later edits to that snapshot are rejected. Payslips from before snapshots say that optional profile and bank lines use current staff records.
- UAN is null until a real value is saved.
- Loans require three guarantors.
- Bonus, gratuity, and TDS figures are estimates.
- Setup order the UI should show, without auto-creating rows: staff, settings and FY, salary days, revisions (Gross or CTC), bank import, preview then draft then lock, external payment journals, loans, bonus and gratuity.

## Prisma (new migration, empty data)

Add models keyed by `campusId` and `Staff.id`. Amounts are `Decimal(12, 2)`. No `createMany` of rates in the migration.

- `StaffBank`: `staffId` unique, `accountHolder`, `accountType`, `upiId`, account number and IFSC as strings. Account numbers keep leading zeros (store as text).
- `PayrollPolicy`: campus, FY start year, currency, JSON document, `contentHash`, bonus and gratuity schedule JSON. One current policy per campus FY.
- `SalaryRevision`: staff, effective date, mode `GROSS` or `CTC`, amount, component lines JSON.
- `SalaryDay`: staff, year, month, paid days, basis. Unique on staff + year + month.
- `PayrollEntry`: run, staff, status `DRAFT` or `LOCKED`, gross, deductions JSON, net, snapshot JSON, `downloadedAt` null, `lockedAt`. Keep the existing `PayrollSlip` rows. New runs write `PayrollEntry`. Do not dual-write a slip and an entry for the same click.
- `PayrollPayment`: entry or run, amount, method, external reference, recorded at. No link that posts a fee receipt.
- `WageZone`, `WageSkill`, `WageRate` (zone, skill, effective date, amount nullable until saved), `StaffWageSkill`.
- `LeavePackage` and `StaffLeavePackage` from migration 060. Caps are whatever was saved. No default day counts.
- Professional-tax extra conditions stay inside the policy JSON (source 063 tables) unless a column is required for a unique constraint. Do not seed bands.

`Staff` itself is unchanged apart from the bank relation.

## Payslip rendering

- `GET ?format=html` returns the source payslip markup. It does not set `downloadedAt`.
- `GET ?format=pdf` builds a landscape A4 PDF with Helvetica/Times through the existing PDF helper in `apps/erp/src/lib/pdf/simple.ts`. If any string is outside WinAnsi, respond 422 with a stable code `unsupported_unicode` and do not write `downloadedAt`.
- A 200 PDF response sets `downloadedAt` once inside the same request. It does not expose a second “mark downloaded” call for the UI to hit.
- UI: preview button uses HTML. Download uses PDF. On 422, open the HTML print view and show the error. Combined preview uses one Print / Save PDF action and does not send an undefined id.
- Logo: if the campus already has a logo file, draw it on the left. Otherwise omit it.

## Slices

Each slice is one commit, tests green, no deploy.

### 1. Shell and CSS, existing reads only

- Copy CSS, navigation, refresh bus, and the module shell.
- Mount Employee Payroll.
- Salary, components, deductions, slabs, old run list, and loans render from the existing GET routes, once each.
- Bank, days, increments, settings, mappings, bonus, gratuity, bill book, payments, and the new run wizard render their real empty state. Actions that need a missing handler are disabled, not fake-successful.
- Confirm in the network log: opening a page fires each required GET once. Policy broadcast fires one refresh, not two.

### 2. Policy, bank, days, revisions, draft, lock, journals, increments

**Status: complete** (checked 2026-12-04). The migration file is in the repo and has not been applied. `engine.test.ts` covers the six cases below (7 tests in that file, including component archive and payment reversal). Loan extras stay out: the migration has no loan tables, so approve, reject, resubmit, installment, reconcile-currency, and loan import still return 501. The existing loan list and repay routes are unchanged. Payslips are slice 3. Wages, leave, benefits, muster, bill book, and mappings are slice 4.

- Prisma migration and the handlers in the API map except wages, leave, benefits, muster, and bill book.
- Bank CSV import: template columns match the source five-column template; preview then import; reimport skips existing bank rows; rollback the batch on a bad row; leading zeros preserved.
- Increment preview does not write. Apply writes once and is rejected when the hash is stale.
- Draft create is one POST. Lock is one POST and is idempotent.
- Tests in `apps/erp` (vitest from `apps/erp`, not the repo root): missing policy blocks preview; lock snapshot rejects a later edit; second lock does not change amounts; payment journal does not create a fee `Payment`; increment zero is rejected; bank import keeps leading zeros.

### 3. Payslips

**Status: complete on the local erp database** (checked 2026-12-04). HTML preview does not set `downloadedAt`. A successful PDF sets that timestamp once, and a second PDF leaves it unchanged. A missing payslip returns 404 `not_found`. A Devanagari name in the payslip snapshot returns 422 `unsupported_unicode` with the print-preview message and does not change `downloadedAt`. Obscura, signed in to School World at `http://127.0.0.1:5173`, opened the June 2098 payslip: the preview footer says the status updates on download, and the 422 path shows that alert with one Print / Save PDF button and the note that the download was not recorded. The local check row is one locked payslip for 2098-06, employee EMP-001. School and staff names were not renamed. `Employee Payroll` is in the URL module list so payslip links open that module. `payslip.test.ts` has 7 passing tests. This check used the local database only.

- HTML and PDF handlers and the UI fallback.
- Tests: preview leaves `downloadedAt` null; PDF 200 sets it; a second GET does not change the timestamp; Devanagari in a name returns 422 and leaves `downloadedAt` null; another campus’s slip is 404.

### 4. Wages, leave packages, bonus, gratuity, mappings, bill book, muster

**Status: live-checked on the local erp database** (checked 2026-12-05). A local API pass recorded 19 of 19 checks after two route fixes: the payroll catch-all exports PUT, and DELETE does not read a JSON body. The pass created a wage zone, skill, rate, and leave package, then deleted them and left the wage catalog empty. The locked June 2098 payslip `cmx8tfvq70009o9jg7njadc4w` stayed LOCKED, gross 25000, `downloadedAt` `2026-12-04T10:03:31.577Z`. Obscura, signed in to School World at `http://127.0.0.1:5173`, showed Attendance Mappings with Create New Mapping and no saved mappings; Bill Book for December 2026 (`payrollMonth=2026-12`) with “Locked payroll bills and payments” and no salary bills; and Bonus Report with “Eligible and not eligible employees by bonus run” plus the saved-rule calculation note. Salary Rules for the current academic year says no payroll policy is saved for that year, so the Government Wage Rules block stays unmounted. The only saved policy remains FY 2098, “Slice 3 payslip check 2098-06”. Obscura measured the payroll settings tabs and the payroll page row at 1366×900 and 390×844. All nine settings tabs stay inside the tab list, and choosing CTC selects that tab. At 1366 the page does not scroll sideways. At 390 the payroll page row scrolls inside its own bar, the open page stays in view, and the page itself stays 390 wide. `slice4.test.ts` has 9 passing tests, including the PUT export and the empty DELETE body. Wage catalogs start empty. A preview asks for a saved zone, skill, and rate only when wage rules are enabled with a known mode, or when an older policy still uses the English labels “PF only” or “Both — PF + salary day conversion”. PF-only mode writes no equivalent days and does not change paid days. Both-mode stores the audit equivalent-days figure and the paise remainder, and leaves paid days unchanged. The remainder reconciles the stored total and is not extra pay. Leave assignment requires a saved package. Benefit amounts use only numbers saved on the policy; a missing fact stays pending. Report Excel is one CSV download, and report PDF or CSV handlers do not set `downloadedAt`. Mappings save one payload. Loan approve and loan import stay unavailable. No MonitorHR numerical parity is claimed.

- Empty wage masters. Calculation runs only with a saved zone, skill, and rate.
- PF-only mode does not change paid days. Both-mode writes the audit equivalent-days figure and leaves paid days unchanged.
- Leave package assignment is explicit. No default package.
- Bonus and gratuity reports use the saved schedule. Excel/PDF export is one request and does not mark salary slips downloaded.
- Attendance mappings CRUD under `records/mappings`, one save.

## Tests and UI check

- Backend: `apps/erp` vitest for the new payroll file. Do not add a test that expects the old PF/ESI/PT/TDS seed on the new routes.
- Frontend: a node test that the payroll loader dedupes two subscribers of the same key to one `fetch`, and that the 422 branch does not call a download URL.
- After the UI slices, and only once a dev server is already running or the user asks to start one: Obscura against the School World origin. Exercise salary (one load), settings save (one POST, one refresh), payslip preview (no download write), PDF 422 (print fallback, register stays not downloaded). Check 1366×900 and 390×844 for the settings tabs and the payroll nav row. Do not fall back to Chrome unless Obscura cannot do the check.
- Do not claim MonitorHR numerical parity. The source’s own verification status still leaves equivalent-input calculation parity open.

## Out of scope

- Editing the shipped report runner.
- Platform control center, receipt-design library, and a new school identity on receipts.
- Seeding statutory rates or wage tables, including by calling `ensurePayrollDefaults` from new code.
- Removing the old seed (separate decision).
- Deploy, Lightsail, `db push`, force-push, or restarting killed local servers.
