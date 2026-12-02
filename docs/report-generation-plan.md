# Report generation plan

The School Diary hub’s long report list was left out of scope on purpose. Daily use already runs through one report API. This plan brings the rest of that list in as configurable definitions on the same API. It does not add one page per report.

Written 21 November 2026 from the live runner, `docs/school-diary-erp-spec/06-reports-catalog.md`, `15-reports-analysis.md`, and current CBSE, state-board, and UDISE+ practice.

## Decision

- One runner stays: `GET /api/v1/reports`, `GET /api/v1/reports/{key}`, `POST /api/v1/reports/{key}/run`, and the csv, xlsx, and pdf exports that already exist.
- A report is a saved definition: which facts to read, how to group them, which columns and filters to offer, and which board pack it belongs to.
- Definitions, labels, columns, filters, grade bands, fee heads, attendance statuses, categories, and school header text come from campus data and Setting JSON.
- The only fixed part is the layout: a header band, a filter line, a table, and a page footer. The words inside those slots are data.
- Class 10 and Class 12 board marksheets stay with the board. This app prepares the school’s own registers, working papers, and internal report cards.
- A report whose facts are not in this database is listed as blocked. It is not filled with sample rows.

## What is already built

`apps/erp/src/lib/reports/keys.ts` has 29 live keys:

`students`, `strength`, `daily-collection`, `head-collection`, `dues`, `attendance-register`, `daily-attendance`, `attendance-percent`, `notice-views`, `exam-results`, `user-log`, `payment-log`, `audit`, `staff`, `disabled-students`, `library-issues`, `payroll`, `visitors`, `store-orders`, `result-summary`, `exam-absent`, `consolidated-performance`, `admission-tests`, `fuel-logs`, `transport-students`, `hostel-students`, `student-log`, `backlog`, `admission-summary`.

Aliases already fold School Diary names onto those keys (`paid_fee` → `daily-collection`, and the rest in the reports memory). Aggregators in `aggregate.ts` group by the values stored on the row. They do not keep their own gender, status, or channel lists. PDF and Excel are already table exports.

The catalog in `06-reports-catalog.md` names about 110 hub and transport exports. Most of them are filters and groupings of facts this database already has. The work is to describe those variants, not to invent 110 screens.

## What Indian schools actually have to produce

Sources checked on 21 November 2026:

- CBSE affiliation bye-laws, admission and transfer rules: a school keeps an admission register in the form the State or the relevant Sangathan prescribes, and issues a transfer certificate in the board’s annexure when the school is affiliated. The legal board marksheet for Classes 10 and 12 is issued by CBSE, not by the school ERP. https://www.cbse.gov.in/examin~1/admissionmt.htm and https://www.cbse.gov.in/cbsenew/aff_bye_laws.html
- CBSE public disclosure (2026 notice, reported by Times of India): the school site must show identity, affiliation, recognition, safety certificates, fee structure, academic calendar, SMC, PTA, and the last three years of board results. Those are documents and published figures, not 80 operational grids. https://timesofindia.indiatimes.com/education/news/cbse-issues-notice-on-mandatory-public-disclosure-norms-heres-what-affiliated-schools-need-to-upload/articleshow/126508498.cms
- CBSE School Academic Performance Report Card for 2024–25 (CBSE HQ, 31 October 2025): CBSE itself sends each affiliated school a card with Class 10 and 12 subject averages, comparison with state and national CBSE averages, gender split, and sports participation against cluster and zonal figures. This app can prepare the school’s own subject, gender, and activity working papers. It must not invent state or national averages. https://x.com/cbseindia29/status/1984290637957710178
- UDISE+ / SDMS: schools report enrolment by class, section, gender, and social category, plus student identity (name, date of birth, PEN), admission, medium, RTE 12(1)(c) where it applies, minority, and CWSN. Category totals have to match the class total. Gender and category labels must be the ones stored on the student, mapped to the portal codes in settings. https://www.proems.in/guides/udise-plus-apaar-id/
- State boards, including MPBSE for a Madhya Pradesh campus: the same registers (admission, attendance, fee, leaving certificate, category and scholarship lists) with a different prescribed layout and a different board code. The board is a campus setting. Subjects, grades, and class names stay the school’s own masters.

Internal report cards (primary through Class 9, and the school’s term cards in higher classes) are a fixed table: subject rows, mark or grade columns taken from the exam and grade masters, and a co-scholastic block taken from the co-scholastic aspects already stored for the campus. Pass marks, grade bands, and term names are not written into the layout.

## Configuration rules

Stored on the campus, not in source code:

| Setting | Holds |
| --- | --- |
| School profile already used by print templates | Name, address, affiliation number, board name, logo, principal name |
| `reports.boardProfile` | `cbse`, a state code such as `mpbse`, or `both`. Which statutory packs are offered. Portal code maps for gender, category, minority, and CWSN. |
| `reports.definitions[]` | One object per report variant. See the shape below. |
| Existing masters | Classes, sections, subjects, fee heads, grades, houses, categories, attendance statuses, routes, sessions |

Definition shape:

```json
{
  "key": "dues",
  "title": "Due fees",
  "pack": "fees",
  "boards": ["cbse", "mpbse"],
  "source": "fee-invoices",
  "groupBy": ["class", "feeHead"],
  "filters": ["session", "class", "section", "from", "to", "feeHead"],
  "columns": ["admissionNo", "studentName", "class", "feeHead", "due"],
  "sort": ["class", "studentName"]
}
```

- `source` is a small set of fact readers that already match Prisma models (`students`, `attendance`, `payments`, `fee-invoices`, `exam-marks`, `staff`, `library-issues`, `payroll-slips`, `visitors`, `store-orders`, `transport`, `hostel`, `notices`, `admissions`, `audit`).
- `groupBy`, `filters`, and `columns` use field ids. The reader returns those fields from the row. A column that the source does not have is rejected when the definition is saved.
- Labels for the screen and the file header go through the existing English/Hindi dictionary, keyed by the definition title. The dictionary is data. New titles get a key. They are not painted into the PDF component.
- A school can hide a definition, rename its title, and turn columns on or off without a release.
- Payment methods, cheque statuses, fee heads, and installment names stay the values already on `Payment` and fee masters. The old vendor list (Cash, UPI, and the rest) is not copied in as a fixed enum.

Layout, and only the layout, is code:

- Header band: logo, school name, address, board line, report title, session, and the filter values that were applied.
- Body: one table. Grouped reports add a subtotal row when the definition asks for `subtotal: true`.
- Footer: page number, generated time, and the user who ran it.
- File name: definition key plus the export extension. The same table feeds HTML, CSV, Excel, and PDF.

Certificates that already have a body (transfer certificate, fee receipt) stay on `PrintTemplate`. This module fills their fields. It does not redesign those documents.

## Catalog mapped onto this project

Each line is a definition, or a blocked item. Live keys are reused.

### Students and admissions

Facts: `Student`, `StudentEnrollment`, `Guardian`, `Application`, `AdmissionEnquiry`.

| Catalog name | Definition | Live key or new |
| --- | --- | --- |
| All student details, selected details, classwise, academic-year wise, enrolled, admitted | Same student source, different default columns and filters | `students` |
| Strength, student count, new-admission strength | Group by class, section, and the gender value on the student | `strength` |
| Housewise, agewise, categorywise, religionwise, nationality | Same strength reader, `groupBy` changes | new definitions, same source |
| Admission information, admission form | Application and enquiry rows | `admission-summary` |
| Admission tests | | `admission-tests` |
| RTE, RTE count | Filter `students` where the RTE flag on the student is set. The flag is a field, not a hardcoded list. | new, source `students` |
| Parent sibling, corporate students | Columns from guardians and the corporate flag if the student row has it | new if the field exists, else blocked |
| Admission form PDFs | Print template batch, not a grid | stays on print templates |

### Attendance

Facts: `StudentAttendance`, `StaffAttendance`, working-day calendar.

| Catalog name | Definition |
| --- | --- |
| Daily class attendance, classwise, present students, attendance log | `daily-attendance` and `attendance-register` with date, class, status filters |
| Attendance percent | `attendance-percent` (present over working days, leave exempt, as already built) |
| Staff attendance, driver attendance | `staff` attendance source, filter by staff category. Driver is a category value, not a separate page. |
| Periodwise | Blocked until a period-attendance fact exists. Timetable slots exist; per-period marks do not. |
| RFID swipe reports | Blocked. This app stores attendance status, not device swipes. |

### Fees

Facts: `FeeInvoice`, `FeeInvoiceLine`, `Payment`, `FeeType`, `FeeDiscount`.

One fee source. Variants differ by `groupBy` only.

| Catalog name | Grouping | Live key |
| --- | --- | --- |
| Paid fee, datewise paid, daily collection, special collection | payment, or payment date | `daily-collection` |
| Fee type wise paid, fee type wise outstanding | fee head | `head-collection` |
| Due, consolidated, detailed, summary, payable, school fee details | invoice balance | `dues` |
| Accounting, invoice | method and head | `payment-log` |
| Concession, refund, reverse, cheque bounce, approval | status on the payment or discount row | new definitions on `payments` where that status is already stored |
| Students without fees | students with no invoice in the session | new, source `students` |
| Proposed fee structure, template summary | fee masters, not payments | new, source fee masters |
| Routewise payable | dues plus the student’s route | new, join transport assignment |
| Headwise defaulters | dues grouped by head, balance greater than zero | `head-collection` filter |

### Examinations and the internal report card

Facts: `Exam`, `ExamMark`, `Grade`, `Subject`, performance template terms already in the database.

| Catalog name | Live key |
| --- | --- |
| Result summary, result analysis, student result analysis | `result-summary`, `exam-results` |
| Absent students | `exam-absent` |
| Consolidated performance | `consolidated-performance` |
| Optional subjects | `StudentOptionalSubject` |
| Teacher performance | Blocked until marks can be tied to the teacher who taught the subject. Do not invent a score. |
| Term report card | New print layout over `exam-marks`. Columns and grade bands come from `Grade` and the performance template. |

The report card layout is the one fixed academic layout: student identity line, a subject table, a co-scholastic table, attendance days, and a remarks line. Subject names, max marks, and grades are rows.

### Staff, payroll, library, store, front office

| Pack | Facts already in Prisma | Live key | Blocked until the rows mean something |
| --- | --- | --- | --- |
| Staff list, class teacher, pending documents | `Staff`, class-teacher setting, `StudentDocument` pattern for staff docs | `staff` | Pending documents only if a document status is stored |
| Payslip, bank salary, PF, ESI, TDS, loan | `PayrollSlip`, `PayElement`, `PayrollTaxSlab` | `payroll` | PF, ESI, TDS, and loan only when those elements exist as pay elements. No statutory percentages in code. |
| Library lists and circulation | `Book`, `BookIssue` | `library-issues` | Author, publisher, lost, weeded, and stock variants are column filters on book status |
| Store orders | `StoreItem` and order rows the store module writes | `store-orders` | Uniform is a category filter |
| Visitors | `Visitor` | `visitors` | |
| Notices and messages | `Notice`, `NoticeRead`, `Message` | `notice-views` | Approval efficiency and push status stay blocked. There is no approval clock and no push provider. |
| Audit | `AuditLog` | `audit`, `user-log`, `student-log` | |

### Transport, hostel, daycare

| Catalog name | Decision |
| --- | --- |
| Student route list, fuel | `transport-students`, `fuel-logs` |
| Route fees | Fee definition joined to route |
| GPS trip, overspeed, playback, distance, rescheduled routes | Blocked. Transport here is routes, pickup, and staff-posted pings, not a live device stream. |
| Hostel roll | `hostel-students` |
| Day care | `StudentDaycare` and `DaycareVisit` when those rows are in use. Otherwise the definition stays hidden. |

### Timetable

`TimetableSlot` can feed a class timetable and a teacher timetable as two groupings of the same source. That pair is in scope. It is not a new product area.

## Board packs

A pack is a named set of definition keys turned on by `reports.boardProfile`. The school can turn any key off.

- **Registers (every board).** Admission register, attendance register, strength, fee receipts, due list, staff list, transfer-certificate print.
- **CBSE working papers.** Subject-wise and gender-wise internal results for the classes the school marks as board classes, three-year result summary from stored exam marks, fee structure export, staff qualification list from staff fields that exist. No national or state average column unless someone types those figures into a setting.
- **State working papers (MPBSE or whichever code is set).** The same registers with the state’s column order stored on the board profile. Category and RTE lists for scholarship and enrolment returns.
- **UDISE working sheet.** One grouped export: class × gender × category, plus a student-level sheet with the identity fields the portal asks for. Codes come from `reports.boardProfile.maps`. Students missing a required mapped field appear on an exception list, not as a guessed category.

## Work, in order

Each run lands on `main` only when that run is asked for. None of these runs add a route per report. None of them copy a vendor page.

1. **Definition store.** Read and write `reports.definitions` and `reports.boardProfile` for the campus. Validate `source`, `columns`, and `filters` against the field lists. Seed definitions for the 29 live keys by pointing at the readers that already run. The catalog screen lists definitions, not a handwritten menu.
2. **Student and strength variants.** House, age, category, religion, nationality, RTE, and “no fee invoice” as definitions on the current student and strength readers.
3. **Fee variants.** The fee groupings in the table above, including concession, reverse, bounce, and refund only where the payment row already stores that state.
4. **Attendance variants.** Staff and driver as a category filter. Leave periodwise and RFID marked blocked in the catalog.
5. **Exam report card.** Fixed layout bound to exam marks, grades, and the performance template. Teacher-performance stays blocked.
6. **Statutory packs.** Board profile, UDISE working sheet and exception list, admission-register column set, and the existing transfer-certificate print template fed from the student row.
7. **Remaining live modules.** Timetable, library status filters, payroll element filters, store category filter, daycare, hostel, notices. Hidden when the campus has no rows.
8. **School World desk.** One reports screen in the school shell: pick a definition, set filters from that definition, show the table, download csv, xlsx, and pdf. Hindi titles go through the existing dictionary.

A run is done when its definitions run from campus data, a unit test covers an empty campus and a campus with two different category labels, and the PDF is still the same table layout.

## Explicitly not in this module

- One Next or School World page per School Diary path.
- Live GPS, RFID hardware logs, push-notification delivery, and notice-approval timers.
- CBSE or state-board marksheets, affiliation certificates, fire and building certificates, or any figure that has to come from the board’s portal.
- Statutory PF, ESI, or TDS rates written in code.
- A second database, or a database per school.

## This document

This file is the plan. Implementation starts at run 1 when that run is asked for. The 29 current keys keep working while definitions are added around them.
