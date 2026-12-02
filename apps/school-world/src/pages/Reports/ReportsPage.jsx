import React, { useEffect, useMemo, useRef, useState } from "react";
import { apiGet } from "../../api.js";
import { tExact } from "../../i18n.jsx";

function rowsOf(result) {
  if (Array.isArray(result?.data)) return result.data;
  if (Array.isArray(result)) return result;
  return [];
}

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

export default function ReportsPage({ t }) {
  const [catalog, setCatalog] = useState([]);
  const [catalogState, setCatalogState] = useState("loading");
  const [banner, setBanner] = useState(null);
  const [catalogError, setCatalogError] = useState("");
  const [key, setKey] = useState("");
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [classes, setClasses] = useState([]);
  const [feeGroups, setFeeGroups] = useState([]);
  const [result, setResult] = useState(null);
  const [ranKey, setRanKey] = useState("");
  const [ranQuery, setRanQuery] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [q, setQ] = useState("");
  const runToken = useRef(0);

  useEffect(() => {
    apiGet("/v1/reports")
      .then((body) => {
        const definitions = body?.definitions || body?.data || [];
        setCatalog(definitions);
        setCatalogState("ready");
        setBanner(body?.banner || null);
        const first = definitions.find((row) => row && !row.hidden && !row.blocked);
        if (first) setKey(first.key);
      })
      .catch((reason) => {
        setCatalogState("error");
        setCatalogError(reason.message || t("The report list could not be loaded."));
      });
  }, [t]);

  const visible = catalog.filter((row) => row && !row.hidden && !row.blocked);
  const blocked = catalog.filter((row) => row && !row.hidden && row.blocked);
  const meta = catalog.find((row) => row.key === key) || { filters: [], title: "", pending: [] };
  const uses = (name) => meta.filters.includes(name);
  const sections = classes.find((row) => row.id === filters.classId)?.sections || [];

  useEffect(() => {
    if (!visible.some((row) => row.filters.some((filter) => filter === "classId" || filter === "sectionId" || filter === "feeGroupId"))) return;
    apiGet("/v1/classes").then((body) => setClasses(rowsOf(body))).catch(() => setClasses([]));
    apiGet("/v1/fee-groups").then((body) => setFeeGroups(rowsOf(body))).catch(() => setFeeGroups([]));
  }, [catalog]);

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

  async function run() {
    if (!key) return;
    if (uses("from") && uses("to") && filters.from && filters.to && filters.to < filters.from) {
      runToken.current += 1;
      setError(t("The end date is before the start date."));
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
      const body = await apiGet("/v1/reports/" + snapshotKey + (snapshotQuery ? "?" + snapshotQuery : ""));
      if (token !== runToken.current) return;
      setResult(body);
      setRanKey(snapshotKey);
      setRanQuery(snapshotQuery);
    } catch (reason) {
      if (token !== runToken.current) return;
      setResult(null);
      setError(reason.message || t("Could not run this report."));
    } finally {
      if (token === runToken.current) setLoading(false);
    }
  }

  useEffect(() => {
    setResult(null);
    setQ("");
    if (key) run();
  }, [key]);

  const set = (name) => (event) => setFilters((current) => ({
    ...current,
    [name]: event.target.value,
    ...(name === "classId" ? { sectionId: "" } : {}),
  }));
  const term = q.trim().toLowerCase();
  const rows = result?.rows || [];
  const columns = result?.columns || [];
  const shown = term
    ? rows.filter((row) => columns.some((column) => String(row[column] ?? "").toLowerCase().includes(term)))
    : rows;
  const download = (format) => "/api/v1/reports/" + ranKey + "?" + (ranQuery ? ranQuery + "&" : "") + "format=" + format;
  const title = tExact(result?.title || meta.title || "");
  const filtersDiffer = Boolean(result && (ranKey !== key || ranQuery !== query));

  return <>
    <div className="module-note">{t("Pick a saved report, set its filters, and download the same table.")}</div>
    {catalogError || error ? <div className="module-note">{catalogError || error}</div> : null}
    {banner && (banner.schoolName || banner.logoUrl) ? (
      <section className="module-card">
        <div className="module-card-title">
          {banner.logoUrl ? <img src={banner.logoUrl} alt={banner.schoolName || ""} style={{ height: 48, width: 48, objectFit: "contain" }} /> : null}
          <div>
            {[banner.schoolName, banner.address, [banner.boardName, banner.affiliationNo].filter(Boolean).join(" "), banner.principalName, banner.sessionName].filter(Boolean).map((line, index) => <p key={index} style={{ margin: 0 }}>{line}</p>)}
          </div>
        </div>
      </section>
    ) : null}
    <section className="module-card">
      <div className="module-card-title">
        <h2>{t("Report")}</h2>
        {result && ranKey ? (
          <span>
            <a className="module-secondary-button" href={download("csv")}>{t("CSV")}</a>{" "}
            <a className="module-secondary-button" href={download("xlsx")}>{t("Excel")}</a>{" "}
            <a className="module-secondary-button" href={download("pdf")} target="_blank" rel="noreferrer">{t("PDF")}</a>
          </span>
        ) : null}
      </div>
      {catalogState === "loading" ? <p className="module-note">{t("Loading reports…")}</p> : null}
      {catalogState === "ready" && !visible.length && !catalogError ? <p className="module-note">{t("No report is available.")}</p> : null}
      <form className="module-form-grid" onSubmit={(event) => { event.preventDefault(); run(); }}>
        {visible.length > 0 && (
          <label>{t("Report")}
            <select value={key} onChange={(event) => chooseReport(event.target.value)}>
              {visible.map((row) => <option key={row.key} value={row.key}>{tExact(row.title)}</option>)}
            </select>
          </label>
        )}
        {(uses("classId") || uses("sectionId")) && (
          <label>{t("Class")}
            <select value={filters.classId} onChange={set("classId")}>
              <option value="">{t("All classes")}</option>
              {classes.map((row) => <option key={row.id} value={row.id}>{row.name}</option>)}
            </select>
          </label>
        )}
        {uses("sectionId") && (
          <label>{t("Section")}
            <select value={filters.sectionId} onChange={set("sectionId")} disabled={!filters.classId}>
              <option value="">{t("All sections")}</option>
              {sections.map((row) => <option key={row.id} value={row.id}>{row.name}</option>)}
            </select>
          </label>
        )}
        {uses("feeGroupId") && (
          <label>{t("Fee group")}
            <select value={filters.feeGroupId} onChange={set("feeGroupId")}>
              <option value="">{t("All fee groups")}</option>
              {feeGroups.map((row) => <option key={row.id} value={row.id}>{row.name}</option>)}
            </select>
          </label>
        )}
        {uses("from") && <label>{t("From")}<input type="date" value={filters.from} onChange={set("from")} /></label>}
        {uses("to") && <label>{t("To")}<input type="date" value={filters.to} onChange={set("to")} /></label>}
        {uses("category") && <label>{t(categoryLabel(key))}<input value={filters.category} onChange={set("category")} /></label>}
        <div className="module-actions-row">
          <button type="submit" className="module-primary-button" disabled={loading || !key}>{loading ? t("Running…") : t("Run report")}</button>
        </div>
      </form>
      {filtersDiffer ? <p className="module-note">{t("Run the report again before downloading. These filters are not in the table yet.")}</p> : null}
      {meta.pending?.length ? <p className="module-note">{t("Not applied on this run")}: {meta.pending.join(", ")}</p> : null}
      {blocked.length ? <p className="module-note">{t("These reports have no campus record to read.")} {blocked.map((row) => tExact(row.title)).join(", ")}</p> : null}
    </section>
    {result && (
      <section className="module-card">
        <div className="module-card-title"><h2>{title}</h2><span>{rows.length} {t("rows")}</span></div>
        {result.truncated ? <p className="module-note">{t("This report stopped at its row limit. Narrow the filters to see the rest.")}</p> : null}
        {rows.length > 0 && (
          <form className="module-form-grid" onSubmit={(event) => event.preventDefault()}>
            <label>{t("Search these rows")}<input value={q} onChange={(event) => setQ(event.target.value)} /></label>
          </form>
        )}
        <div className="module-table-wrap">
          <table className="module-table">
            <thead>
              <tr>{columns.map((column) => <th key={column}>{heading(column)}</th>)}</tr>
            </thead>
            <tbody>
              {shown.length ? shown.map((row, index) => (
                <tr key={index}>
                  {columns.map((column) => <td key={column}>{cell(row[column])}</td>)}
                </tr>
              )) : (
                <tr><td colSpan={columns.length || 1}>{term ? t("No row matches.") : t("No rows for these filters.")}</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    )}
    {!result && loading ? <p className="module-note">{t("Running…")}</p> : null}
  </>;
}
