# Report generation notes

Written 27 November 2026 while starting `docs/report-generation-plan.md`. Runs 1–8 are in the sections below.

## What was decided

- Campus settings `reports.definitions` and `reports.boardProfile` hold the school’s definitions and board profile. An empty campus has no row. The catalog then uses a seed of the 29 readers that already run, so those keys keep working. The seed is the reader contract (source, columns, filters, and the grouping that reader already applies). It does not contain a school name, logo, board, or category list.
- Saving must still include every live key. A school hides a report with `hidden: true`. An empty list is rejected so a save cannot wipe the catalog. Keys that are not one of the 29 readers are stored and listed with `blocked: true`. Running one still returns “report not found”. No sample rows are added.
- Columns and filters on a live key must be a subset of what that reader returns today. The filter ids stay `classId`, `sectionId`, `from`, `to`, and `feeGroupId`. The plan’s names `class`, `session`, and `feeHead` were not aliased.
- `head-collection` reads fee-invoice lines, so its source is `fee-invoices`. The plan text said payments. The reader won.
- `groupBy`, `sort`, and `subtotal` are saved when they name real columns. They are not applied unless they match the grouping the reader already uses. The catalog field `pending` lists what was saved and not applied. The screen shows that list. Subtotal rows are not invented.
- The PDF header is the campus row plus the board profile: name, address, `boardName`, `affiliationNo`, `principalName`, the current session’s name, the definition title, and the filter values that resolved inside this campus. Empty fields are left out. There is no fallback word such as “Campus” or “CBSE”.
- The logo is the image stored on `school-world-config.logoDataUrl` and served at `/api/school/logo`. PNG and JPEG are drawn in the PDF. WebP is shown in the browser and left out of the PDF, because this PDF writer has no WebP decoder. Remote URLs, including an older `campus.logo` address, are not downloaded.
- The time in the footer uses the campus `timezone` and `dateFormat`. The name is the signed-in user’s stored name, or their username when the name is blank.
- `PUT /api/v1/reports` requires `settings.campus.edit`. Running a report stays staff-only, as before.
- Staff Report View and the School World desk report pages take titles and filters from `GET /api/v1/reports`. The desk pages still exist. The school shell Reports module is the one combined screen from run 8.
- Class-teacher principals in `academics.principals` are per class. They are not copied into the header. A principal line appears only when `reports.boardProfile.principalName` is set. Affiliation number and board name are not columns on `Campus`. They are read from that same profile.

## Not started, on purpose

- GPS trip reports, teacher-performance scores, and statutory PF/ESI/TDS rates. The plan marks these blocked or out of scope. Period attendance and RFID are listed in run 4 and stay blocked.
- Hindi in the PDF file. The table PDF is Helvetica, which cannot draw Devanagari. The screen title goes through the School World dictionary. The PDF header keeps the definition title the campus saved. A campus title that is not in the dictionary stays as saved, including on the screen.
- Teacher performance stays blocked. CBSE working papers and state scholarship lists were not part of runs 6, 7, or 8.

## Confirmed on 27 November 2026

- The uploaded school logo is the only logo. An older `campus.logo` value does not replace it, including when that value is a web address.
- WebP stays on screen from `/api/school/logo` and stays out of the PDF. This PDF writer draws JPEG and flattened PNG only.
- `head-collection` stays on fee-invoice lines. The fee head is the description stored on the line. The live rows are unchanged.
- Sort is applied to the table. A subtotal row is added when the definition asks for it, and only for columns whose cells are already numbers. Text amounts are not parsed into money. A `groupBy` the reader does not apply is still listed as pending and is not re-summed.
- The strength reader does apply `class`, `section`, and `gender` in any non-empty combination, because those are the fields it already stores.
- Filter ids stay `classId`, `sectionId`, `from`, `to`, and `feeGroupId`. The academic session is the campus current session, then the session marked current. No year is invented. A report that needs a session and finds none returns no rows.
- The principal line remains `reports.boardProfile.principalName`.

## Run 2

Student variants are definitions on the student reader. An empty campus lists them with the original 29. A campus that already saved the 29 still loads; the variants are added when that key is absent. Hiding one means saving it with `hidden: true`.

- House, category, religion, and nationality counts use the stored name. A blank stays blank. Category labels are not renamed.
- Age is completed years on the session start date when that date is stored, otherwise on the report date in the campus timezone. There are no age bands.
- RTE students and the RTE count read `Student.isRte`. The count uses the same class, section, and gender grain as strength.
- Students without a fee invoice are active students enrolled in the working session who have no invoice for that session.
- Parent and sibling lists a student who shares a guardian with another active student in the same campus. The relation text is the value stored on the link.
- Corporate students are listed and blocked. `Student` has no corporate flag, so the report is not filled.

Detail variants use the same 500-row cap as the student list. Strength counts do not.

## Run 3

Fee variants are definitions beside the four live fee readers. Those four keep their row shapes: daily collection, head collection, the due-line list, and the payment log. An empty campus lists the new keys with the earlier catalog. A campus that already saved the 29 still loads. The variants are added when that key is absent.

- Collection by date and by method sums non-cancelled payments with a positive amount. The date is the same UTC date slice the daily collection column already prints. The method is the stored payment method. Class, section, and fee group filters are applied. These two are not cut off at 500 rows before the sum.
- Fee head outstanding is the head-wise defaulter grain. It groups open invoice lines with a remaining balance by the description stored on the line. Dues by class groups those same lines by the current class name. The live dues report stays the line list. Consolidated, detailed, summary, payable, and school-fee-detail titles are not separate copies.
- A line balance is the stored amount plus fine, minus discount, minus paid, converted back to paise. Open invoices are the same DUE and PARTIAL statuses the live dues search uses.
- Fee refunds are payments whose note starts with `refund of `. Fee reversals are payments whose note starts with `contra of `. Both keep the signed amount the writer stored and use the 500-row cap. Cancelled rows stay in the list and are marked from `cancelledAt`.
- Cheque bounces are the rows in the campus setting `fees.chequeBounces`. The reason is the text stored there. A payment that is still in this campus adds the student and the amount. A missing payment still shows the receipt, time, and reason from the setting. A cancelled cheque that was never written into that setting is not treated as a bounce.
- Fee concessions are the standing assignments in `fees.concessions`. The discount name is the fee-discount name when that id still exists, otherwise the stored id.
- Fee structure reads fee masters for the working session only. No working session means no rows. A class filter keeps masters for that class and masters stored with no class. The installment name is printed as stored. The source is `fee-masters`, because no earlier reader covered fee masters.
- Route-wise dues are unpaid lines for students who have a transport row. The route name is the stored in-route. Students without transport are left out.
- Special collection and fee approval are listed and blocked. Payment has no special-collection flag and no fee-approval status.
- New money columns are numbers, so a numeric subtotal can add them. The live dues and daily-collection amounts stay text. Rollup definitions ask for a subtotal. Detail lists do not, until a campus turns that on.

## Run 4

Attendance variants sit beside the three live class reports. Those three keep their columns. An empty campus lists the new keys. A campus that already saved the 29 still loads.

- Staff attendance is the register of `StaffAttendance`: date, employee number, name, category, department, designation, status, and the stored in and out times. The register stops at 1,000 rows, the same cap as the student register.
- Staff attendance summary counts those marks by date, category, and status. Any non-empty subset of those three fields is applied. The count is not cut off before grouping.
- The category filter is the name stored on `hr.staffExtras`. Matching ignores letter case. The cell prints the stored name. A blank category stays blank. Driver is not its own report. A school that stored the category `Driver` filters this report with that name.
- Status is the stored attendance status.
- Period attendance is listed and blocked. A student mark can store a subject id, and the daily mark stores an empty subject id. It does not store a timetable period.
- RFID attendance is listed and blocked. A mark can be tagged `manual`, `rfid`, or `gps` in `attendance.sources`. That tag is not a device swipe, a card number, or a reader id.
- The new filter id is `category`. The earlier ids are unchanged. The class attendance readers do not accept it.

## Run 5

The term report card is one table on the same runner. Live exam reports keep their columns. An empty campus lists the new keys. A campus that already saved the 29 still loads.

- Each subject mark is a row: admission number, name, current class and section, term, the word `subject`, the stored subject name, maximum marks, marks, grade letter, present-day count, and a remark. A co-scholastic entry for that student is another row with the word `co-scholastic`, the stored aspect name, the stored grade, and the stored remark. Maximum marks and marks stay blank on that row.
- The term cell is the stored performance-template term name when the exam name matches it, ignoring letter case. Otherwise it is the exam name. Terms are the ones on an active performance template assigned to a user of this campus. No assignment means the exam name is printed. Co-scholastic rows have no term.
- A mark that already stores a grade id prints that grade’s letter. Otherwise the letter is the campus grade band that contains marks divided by maximum marks. No band leaves the grade blank. An absent mark leaves marks and, unless a grade id is stored, the grade blank.
- The remark on subject rows is the result-remark register band that contains the student’s total marks over total maximum, counting only marks that have a maximum. Co-scholastic rows keep the remark stored on the entry.
- Present days are daily attendance rows (`subjectId` empty) with status PRESENT, for the same date window as the report. A date filter uses the exam subject date, or the exam group start date when the subject has none. A mark with neither date is left out of a dated run.
- The card stops at 500 students, the same cap as the student list. The mark query reads up to 5,000 rows first.
- Teacher performance is listed and blocked. A mark does not store the teacher who taught the subject. Class-subject staff is not turned into a score.
- The PDF is still the one table. This definition does not ask for a subtotal, so present days are not added down the page.

## Run 6

Statutory packs are four definitions on the same runner. Each one is still one table. An empty campus lists them. A campus that already saved earlier keys still loads; these keys are added when absent. `boards` is empty, so an empty profile does not hide them. The school can hide a key by saving `hidden: true`. Column order is the order saved on the definition.

- `udise-enrolment` counts active students who have a current enrollment, by class, portal gender code, and portal category code. Any non-empty subset of those three is applied. A student with a missing code stays in the count under a blank code, so the buckets still add up to the class.
- `udise-students` is the identity sheet: admission number, name, date of birth, PEN, APAAR, class, section, portal gender, portal category, portal minority, RTE, and admission date. It stops at 500 students, ordered by admission number.
- `udise-exceptions` lists a required field that is blank, or a stored label that is not in a map that already has codes. Gender and category are required. A blank minority is not a gap. The exception row keeps the stored label. `SC` is not rewritten as `ST`. The list stops at 500 gap rows after every matching student is scanned.
- Portal codes come from `reports.boardProfile.maps`. An empty map prints the stored label and does not treat a filled gender or category as a gap. A non-empty map returns the code on a case-insensitive match, otherwise a blank code. The exception row still shows the stored words.
- `Student` has no CWSN field and no medium of instruction. Those columns are not invented. The CWSN map stays on the profile and is not applied.
- `admission-register` prints stored gender and category, not portal codes. It includes every student status. A class or section filter uses the current enrollment. With no class filter, a student without a current enrollment still appears, and class and section stay blank. The guardian cell is the father link, or the first guardian when there is no father. Admission dates use `from` and `to`. The list stops at 500 students.
- The transfer certificate stays the existing `CERTIFICATE` print template. The runner fills `name`, `admissionNo`, `class`, `section`, `campus`, `dob`, `admissionDate`, `gender`, `category`, `pen`, `apaarId`, `religion`, `nationality`, `admittedClass`, `minority`, `rte`, `father`, and `mother` from the student row. A missing value stays blank. The certificate PDF layout and the fallback bonafide sentence are unchanged. The School World certificate screen lists those same tokens.

## Run 7

The remaining live modules are definitions on the same runner. Each one is still one table. An empty campus lists them hidden. A campus with rows for that module lists the key, unless the school saved `hidden: true`. No rows hides the key again. The 29 live readers keep their columns, including library issues, payroll slips, store orders, hostel students, and notice views.

- Class timetable and teacher timetable are the working session's `TimetableSlot` rows. Weekday is the stored number. Period, subject, class, section, and staff names are the stored names. A slot with no subject or staff leaves that cell blank. No working session means no rows.
- Library stock lists books with author and publisher as stored. Status is `lost` or `weeded` when those ledgers have a quantity, and `stock` for a book that still has copies or has neither ledger. The category filter matches that status. A book can appear once for each status that applies, so the definition does not ask for a subtotal.
- Payroll elements lists slip lines whose code matches a pay element the campus already has. The amount is the stored line amount. PF, ESI, PT, and TDS are added from the slip only when that element exists and the lines did not already include the code. A line with no matching element is left out. Loan appears only when the campus saved that element. This report does not apply a rate, and it does not create the default pay elements.
- Store orders by category adds the inventory category name to the order. The category filter matches that stored name. `Uniform` is not a special case. The live store-order columns are unchanged.
- Day care roll reads `StudentDaycare`. Day care visits read `DaycareVisit`. Both follow the current class and section filters. Visits also use `from` and `to`.
- Hostel rooms lists each room with capacity and the count of allocations that have not left. The live hostel roll is unchanged.
- Messages lists `Message` subject, stored status, sent time, and recipient count. Notice approval and notice push are listed and blocked. There is no approval clock and no push provider.
- Detail lists stop at 500 rows. Timetable slots are not cut off before the table is built.

## Run 8

The school shell Reports module is one screen. It lists the campus definitions from `GET /api/v1/reports`, hides a definition the campus saved as hidden, and does not run a blocked key. The filters on the form are the filter ids on the selected definition. The table is the columns and rows that run returns. CSV, Excel, and PDF use the same runner and the same filters. The older desk pages that open one pack of keys are unchanged.

Titles on that screen go through the School World dictionary, keyed by the definition title. `Category strength` is `श्रेणी संख्या` when the language is Hindi. The cells do not go through the dictionary. The dictionary already has keys for the words `SC` and `ST` for other screens. Those keys are not applied to a report cell, so both labels stay as stored. A title the campus renamed, and that is not a dictionary key, stays as saved. The PDF is still the one table, with the saved title and those category labels.

## Checked on 28 November 2026

- `tsc --noEmit` in `apps/erp` exited 0 after run 7.
- Vitest: `schema.test.ts`, `definitions.test.ts`, `aggregate.test.ts`, `fees-refund.test.ts`, and `templates.test.ts` — 31 tests passed. An empty campus produces no timetable, library, payroll-element, store, daycare, hostel-room, or message rows, and those definitions stay hidden. Store categories `Uniform` and `Books` stay distinct, and a filter for `uniform` keeps `Uniform`. A payroll line amount of 10 is not replaced by the slip’s PF figure, a line with no pay element is left out, and ESI is included only because that element exists. Library status keeps `stock`, `lost`, and `weeded`. Message statuses `sent` and `queued` stay as stored. The earlier `SC` / `ST` and report-card checks still pass.
- The staff Report View and the School World certificate screen were not opened in a browser in this pass. The integration test `src/test/reports.test.ts` was not run.
