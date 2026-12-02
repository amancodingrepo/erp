import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Button, DataTable, Field, Form, Notice, Panel, Row, Screen,
  apiCall, plural, rowsOf, useLoad
} from "../kit.jsx";

// Each desk page lists the keys it already opened. Titles, columns and filters come from
// GET /v1/reports (campus definitions), not from a menu written in this file.

function heading(key) {
  const words = String(key).replace(/([a-z0-9])([A-Z])/g, "$1 $2").replace(/[_-]+/g, " ").trim().toLowerCase();
  return words ? words[0].toUpperCase() + words.slice(1) : key;
}

function cell(value) {
  if (value == null || value === "") return "-";
  const text = String(value);
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(text)) return text;
  const date = new Date(text);
  if (Number.isNaN(date.getTime())) return text;
  const pad = (part) => String(part).padStart(2, "0");
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())} ${pad(date.getUTCHours())}:${pad(date.getUTCMinutes())} UTC`;
}

function categoryRole(reportKey) {
  if (reportKey === "library-stock") return "library";
  if (reportKey === "payroll-elements") return "pay";
  if (reportKey === "store-category") return "inventory";
  return "staff";
}

function categoryLabel(reportKey) {
  if (reportKey === "library-stock") return "Library status";
  if (reportKey === "payroll-elements") return "Pay element";
  if (reportKey === "store-category") return "Inventory category";
  return "Staff category";
}

const EMPTY_FILTERS = { classId: "", sectionId: "", feeGroupId: "", from: "", to: "", category: "" };

function ReportScreen({ title, hint, keys }) {
  const [catalog, setCatalog] = useState([]);
  const [catalogState, setCatalogState] = useState("loading");
  const [banner, setBanner] = useState(null);
  const [catalogError, setCatalogError] = useState("");
  useEffect(() => {
    apiCall("GET", "/v1/reports")
      .then((body) => {
        setCatalog(body.definitions || body.data || []);
        setCatalogState("ready");
        setBanner(body.banner || null);
      })
      .catch((reason) => {
        setCatalogState("error");
        setCatalogError(reason.message || "The report list could not be loaded.");
      });
  }, []);
  const visible = keys
    .map((item) => catalog.find((row) => row.key === item))
    .filter((row) => row && !row.hidden && !row.blocked);
  const [key, setKey] = useState(keys[0]);
  const meta = catalog.find((row) => row.key === key) || { filters: [], title: "", pending: [] };
  const uses = (name) => meta.filters.includes(name);
  const needsMasters = visible.some((row) => row.filters.some((filter) => filter === "classId" || filter === "sectionId" || filter === "feeGroupId"));
  const { data: masters } = useLoad(needsMasters ? ["/v1/classes", "/v1/fee-groups"] : []);
  const classes = rowsOf(masters["/v1/classes"]);
  const feeGroups = rowsOf(masters["/v1/fee-groups"]);
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [result, setResult] = useState(null);
  const [ranKey, setRanKey] = useState("");
  const [ranQuery, setRanQuery] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [q, setQ] = useState("");
  const runToken = useRef(0);
  const sections = classes.find((row) => row.id === filters.classId)?.sections || [];

  const query = useMemo(() => {
    const params = new URLSearchParams();
    if (uses("classId") && filters.classId) params.set("classId", filters.classId);
    if (uses("sectionId") && filters.sectionId) params.set("sectionId", filters.sectionId);
    if (uses("feeGroupId") && filters.feeGroupId) params.set("feeGroupId", filters.feeGroupId);
    if (uses("from") && filters.from) params.set("from", filters.from);
    if (uses("to") && filters.to) params.set("to", filters.to);
    if (uses("category") && filters.category.trim()) params.set("category", filters.category.trim());
    return params.toString();
  }, [key, filters, catalog]);

  function chooseReport(nextKey) {
    const next = catalog.find((row) => row.key === nextKey);
    const allowed = new Set(next?.filters || []);
    setFilters((current) => {
      const nextFilters = { ...EMPTY_FILTERS };
      for (const name of Object.keys(EMPTY_FILTERS)) {
        if (allowed.has(name)) nextFilters[name] = current[name];
      }
      if (categoryRole(key) !== categoryRole(nextKey)) nextFilters.category = "";
      return nextFilters;
    });
    setKey(nextKey);
  }

  useEffect(() => {
    if (catalogState !== "ready") return;
    if (visible.length && !visible.some((row) => row.key === key)) chooseReport(visible[0].key);
  }, [catalogState]);

  async function run() {
    if (catalogState !== "ready") return;
    if (uses("from") && uses("to") && filters.from && filters.to && filters.to < filters.from) {
      runToken.current += 1;
      setError("The end date is before the start date.");
      setResult(null);
      setLoading(false);
      return;
    }
    const token = ++runToken.current;
    const snapshotKey = key;
    const snapshotQuery = query;
    setLoading(true);
    setError("");
    try {
      const body = await apiCall("GET", "/v1/reports/" + snapshotKey + (snapshotQuery ? "?" + snapshotQuery : ""));
      if (token !== runToken.current) return;
      setResult(body);
      setRanKey(snapshotKey);
      setRanQuery(snapshotQuery);
    } catch (reason) {
      if (token !== runToken.current) return;
      setResult(null);
      setError(reason.message || "Could not run this report.");
    } finally {
      if (token === runToken.current) setLoading(false);
    }
  }
  useEffect(() => {
    setResult(null);
    setQ("");
    if (catalogState === "ready" && visible.some((row) => row.key === key)) run();
  }, [key, catalogState]);

  const set = (name) => (event) => setFilters((current) => ({ ...current, [name]: event.target.value, ...(name === "classId" ? { sectionId: "" } : {}) }));
  const term = q.trim().toLowerCase();
  const rows = result?.rows || [];
  const columns = result?.columns || [];
  const shown = term ? rows.filter((row) => columns.some((column) => String(row[column] ?? "").toLowerCase().includes(term))) : rows;
  const download = (format) => "/api/v1/reports/" + ranKey + "?" + (ranQuery ? ranQuery + "&" : "") + "format=" + format;
  const filtersDiffer = Boolean(result && (ranKey !== key || ranQuery !== query));

  return (
    <Screen title={title} hint={hint}>
      <Notice status={{ error: error || catalogError }} />
      {banner && (banner.schoolName || banner.logoUrl) ? (
        <Panel>
          <Row>
            {banner.logoUrl ? <img src={banner.logoUrl} alt={banner.schoolName || ""} style={{ height: 48, width: 48, objectFit: "contain" }} /> : null}
            <div>
              {[banner.schoolName, banner.address, [banner.boardName, banner.affiliationNo].filter(Boolean).join(" "), banner.principalName, banner.sessionName].filter(Boolean).map((line, index) => <p key={index} style={{ margin: 0 }}>{line}</p>)}
            </div>
          </Row>
        </Panel>
      ) : null}
      <Panel
        actions={result && ranKey && (
          <Row>
            <a className="ck-btn ck-btn-ghost" href={download("csv")}>CSV</a>
            <a className="ck-btn ck-btn-ghost" href={download("xlsx")}>Excel</a>
            <a className="ck-btn ck-btn-ghost" href={download("pdf")} target="_blank" rel="noreferrer">PDF</a>
          </Row>
        )}
      >
        <Form onSubmit={(event) => { event.preventDefault(); run(); }}>
          {visible.length > 1 && (
            <Field label="Report">
              <select value={key} onChange={(event) => chooseReport(event.target.value)}>
                {visible.map((row) => <option key={row.key} value={row.key}>{row.title}</option>)}
              </select>
            </Field>
          )}
          {(uses("classId") || uses("sectionId")) && (
            <Field label="Class">
              <select value={filters.classId} onChange={set("classId")}>
                <option value="">All classes</option>
                {classes.map((row) => <option key={row.id} value={row.id}>{row.name}</option>)}
              </select>
            </Field>
          )}
          {uses("sectionId") && (
            <Field label="Section">
              <select value={filters.sectionId} onChange={set("sectionId")} disabled={!filters.classId}>
                <option value="">All sections</option>
                {sections.map((row) => <option key={row.id} value={row.id}>{row.name}</option>)}
              </select>
            </Field>
          )}
          {uses("feeGroupId") && (
            <Field label="Fee group">
              <select value={filters.feeGroupId} onChange={set("feeGroupId")}>
                <option value="">All fee groups</option>
                {feeGroups.map((row) => <option key={row.id} value={row.id}>{row.name}</option>)}
              </select>
            </Field>
          )}
          {uses("from") && <Field label="From"><input type="date" value={filters.from} onChange={set("from")} /></Field>}
          {uses("to") && <Field label="To"><input type="date" value={filters.to} onChange={set("to")} /></Field>}
          {uses("category") && <Field label={categoryLabel(key)}><input value={filters.category} onChange={set("category")} /></Field>}
          <Button type="submit" disabled={loading || catalogState !== "ready"}>{loading ? "Running…" : "Run report"}</Button>
        </Form>
        {catalogState === "loading" ? <p style={{ margin: "8px 0 0" }}>Loading reports…</p> : null}
        {filtersDiffer ? <p style={{ margin: "8px 0 0" }}>Run the report again before downloading. These filters are not in the table yet.</p> : null}
        {meta.pending?.length ? <p style={{ margin: "8px 0 0" }}>Not applied on this run: {meta.pending.join(", ")}</p> : null}
      </Panel>
      {result && (
        <Panel title={(result.title || meta.title || key) + " · " + plural(rows.length, "row")}>
          {result.truncated ? <p style={{ margin: "0 0 8px" }}>This report stopped at its row limit. Narrow the filters to see the rest.</p> : null}
          {rows.length > 0 && (
            <Form onSubmit={(event) => event.preventDefault()}>
              <Field label="Search these rows" wide><input value={q} onChange={(event) => setQ(event.target.value)} /></Field>
            </Form>
          )}
          <DataTable
            rows={shown}
            rowKey={(row, index) => index}
            empty={term ? "No row matches." : "No rows for these filters."}
            columns={columns.map((column) => ({ key: column, label: heading(column), render: (row) => cell(row[column]) }))}
          />
        </Panel>
      )}
      {!result && loading && <p>Running report…</p>}
    </Screen>
  );
}

export function StudentReports() {
  return (
    <ReportScreen
      title="Student information report"
      hint="Students by class and section, strength by the values stored on the student, RTE, students with no fee invoice in the current session, and siblings."
      keys={[
        "students",
        "strength",
        "strength-house",
        "strength-age",
        "strength-category",
        "strength-religion",
        "strength-nationality",
        "rte",
        "rte-count",
        "students-without-fees",
        "parent-sibling",
        "disabled-students",
      ]}
    />
  );
}
export function FinanceReports() {
  return (
    <ReportScreen
      title="Finance reports"
      hint="Collections, outstanding fees, refunds, reversals, cheque bounces, concessions, and the fee structure for the current session."
      keys={[
        "daily-collection",
        "collection-by-date",
        "collection-by-method",
        "head-collection",
        "head-outstanding",
        "dues",
        "dues-by-class",
        "routewise-dues",
        "fee-refunds",
        "fee-reversals",
        "cheque-bounces",
        "fee-concessions",
        "fee-structure",
      ]}
    />
  );
}
export function AttendanceReports() {
  return (
    <ReportScreen
      title="Attendance reports"
      hint="Class attendance, the monthly register, and staff attendance filtered by the category stored on the staff record."
      keys={["attendance-percent", "daily-attendance", "attendance-register", "staff-attendance", "staff-attendance-summary"]}
    />
  );
}
export function ExamReports() {
  return <ReportScreen title="Examination reports" hint="Marks, result summaries, absentees and consolidated performance." keys={["exam-results", "result-summary", "exam-absent", "consolidated-performance"]} />;
}
export function HrReport() {
  return <ReportScreen title="Human resource report" hint="Every staff member with department, designation and contact details." keys={["staff"]} />;
}
export function PayrollReport() {
  return <ReportScreen title="Staff payroll report" hint="Generated payslips with gross pay, deductions and net pay." keys={["payroll"]} />;
}
export function LibraryReport() {
  return <ReportScreen title="Library report" hint="Every book issue, when it was due and returned, and any fine." keys={["library-issues"]} />;
}
export function FrontOfficeReport() {
  return <ReportScreen title="Front office report" hint="Everyone signed in and out at the gate." keys={["visitors"]} />;
}
export function PaymentLogReport() {
  return <ReportScreen title="Payment log" hint="Fee payments received, with how they were paid." keys={["payment-log"]} />;
}
export function UserLogReport() {
  return <ReportScreen title="User log" hint="Who signed in, and when." keys={["user-log"]} />;
}
export function AuditTrailReport() {
  return <ReportScreen title="Audit trail" hint="Changes made in the system and who made them." keys={["audit"]} />;
}
export function AdmissionReport() {
  return <ReportScreen title="Admission report" hint="Admission test results for applicants." keys={["admission-tests"]} />;
}
export function AdmissionSummaryReport() {
  return <ReportScreen title="Admission summarized report" hint="Applications per program by status, and the application fee collected. Pick dates to count only applications made in that period." keys={["admission-summary"]} />;
}
export function TransportReport() {
  return <ReportScreen title="Transport report" hint="Students using school transport, with route, pickup point and vehicle." keys={["transport-students"]} />;
}
export function HostelReport() {
  return <ReportScreen title="Hostel report" hint="Students staying in the hostel, with room and since when." keys={["hostel-students"]} />;
}
export function StudentLogReport() {
  return <ReportScreen title="Student log update" hint="Changes made to student records: who changed what, and when." keys={["student-log"]} />;
}
export function BacklogReport() {
  return <ReportScreen title="Backlog" hint="Finalised papers a student failed (below the pass marks) or missed. Draft marks are not counted." keys={["backlog"]} />;
}
