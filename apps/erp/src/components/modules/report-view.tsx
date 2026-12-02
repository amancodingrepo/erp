"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import type { ReportKey } from "@/lib/reports/keys";

type ReportPayload = {
  title: string;
  columns: string[];
  rows: Array<Record<string, string | number | null>>;
  truncated?: boolean;
};

function cell(value: string | number | null | undefined) {
  if (value == null || value === "") return "—";
  const text = String(value);
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(text)) return text;
  const date = new Date(text);
  if (Number.isNaN(date.getTime())) return text;
  const pad = (part: number) => String(part).padStart(2, "0");
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())} ${pad(date.getUTCHours())}:${pad(date.getUTCMinutes())} UTC`;
}

function categoryRole(reportKey: string) {
  if (reportKey === "library-stock") return "library";
  if (reportKey === "payroll-elements") return "pay";
  if (reportKey === "store-category") return "inventory";
  return "staff";
}

function categoryLabel(reportKey: string) {
  if (reportKey === "library-stock") return "Library status";
  if (reportKey === "payroll-elements") return "Pay element";
  if (reportKey === "store-category") return "Inventory category";
  return "Staff category";
}

type ReportDefinition = {
  key: string;
  title: string;
  filters: string[];
  hidden?: boolean;
  blocked?: boolean;
  pending?: string[];
};

type ReportBanner = {
  schoolName: string;
  address: string;
  boardName: string;
  affiliationNo: string;
  principalName: string;
  sessionName: string;
  logoUrl: string;
};

const SELECT =
  "h-10 w-full rounded-md border border-[var(--rule)] bg-[var(--paper)] px-3 text-sm";

export default function ReportView({ reportKey }: { reportKey: ReportKey }) {
  const [key, setKey] = useState<string>(reportKey);
  const [data, setData] = useState<ReportPayload | null>(null);
  const [feeGroups, setFeeGroups] = useState<Array<{ id: string; name: string }>>([]);
  const [classes, setClasses] = useState<Array<{ id: string; name: string; sections: { id: string; name: string }[] }>>([]);
  const [classId, setClassId] = useState("");
  const [sectionId, setSectionId] = useState("");
  const [feeGroupId, setFeeGroupId] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [category, setCategory] = useState("");
  const [definitions, setDefinitions] = useState<ReportDefinition[]>([]);
  const [banner, setBanner] = useState<ReportBanner | null>(null);
  const [listError, setListError] = useState("");
  const [error, setError] = useState("");
  const [ranKey, setRanKey] = useState("");
  const [ranQuery, setRanQuery] = useState("");
  const runToken = useRef(0);

  useEffect(() => {
    setClassId("");
    setSectionId("");
    setFeeGroupId("");
    setFrom("");
    setTo("");
    setCategory("");
    setData(null);
    setKey(reportKey);
  }, [reportKey]);

  useEffect(() => {
    Promise.all([
      fetch("/api/v1/fee-groups").then((r) => r.json()),
      fetch("/api/v1/classes").then((r) => r.json()),
      fetch("/api/v1/reports").then(async (r) => ({ ok: r.ok, body: await r.json() })),
    ]).then(([g, c, reports]) => {
      setFeeGroups(g.data ?? []);
      setClasses(c.data ?? []);
      if (!reports.ok) {
        setListError(reports.body?.message || reports.body?.error || "");
        return;
      }
      setDefinitions(reports.body.definitions ?? reports.body.data ?? []);
      setBanner(reports.body.banner ?? null);
    });
  }, []);

  const selected = definitions.find((row) => row.key === key);
  const allows = (filter: string) => (selected ? selected.filters.includes(filter) : false);
  const choices = definitions.filter((row) => !row.blocked && (!row.hidden || row.key === key));

  const sections = classes.find((c) => c.id === classId)?.sections ?? [];

  function query() {
    const params = new URLSearchParams();
    if (allows("classId") && classId) params.set("classId", classId);
    if (allows("sectionId") && sectionId) params.set("sectionId", sectionId);
    if (allows("feeGroupId") && feeGroupId) params.set("feeGroupId", feeGroupId);
    if (allows("from") && from) params.set("from", from);
    if (allows("to") && to) params.set("to", to);
    if (allows("category") && category.trim()) params.set("category", category.trim());
    return params.toString();
  }

  function chooseReport(nextKey: string) {
    const next = definitions.find((row) => row.key === nextKey);
    const allowed = new Set(next?.filters ?? []);
    if (!allowed.has("classId") && !allowed.has("sectionId")) setClassId("");
    if (!allowed.has("sectionId")) setSectionId("");
    if (!allowed.has("feeGroupId")) setFeeGroupId("");
    if (!allowed.has("from")) setFrom("");
    if (!allowed.has("to")) setTo("");
    if (!allowed.has("category") || categoryRole(key) !== categoryRole(nextKey)) setCategory("");
    setKey(nextKey);
  }

  async function load(event?: FormEvent) {
    event?.preventDefault();
    if (allows("from") && allows("to") && from && to && to < from) {
      runToken.current += 1;
      setError("The end date is before the start date.");
      setData(null);
      return;
    }
    const token = ++runToken.current;
    const snapshotKey = key;
    const snapshotQuery = query();
    setError("");
    const res = await fetch(`/api/v1/reports/${snapshotKey}${snapshotQuery ? `?${snapshotQuery}` : ""}`);
    if (token !== runToken.current) return;
    const body = await res.json().catch(() => null);
    if (!res.ok) {
      setData(null);
      setError(body?.message || body?.error || "Could not run this report.");
      return;
    }
    setData(body);
    setRanKey(snapshotKey);
    setRanQuery(snapshotQuery);
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return (
    <div className="space-y-4">
      {banner ? (
        <div className="flex items-center gap-3">
          {banner.logoUrl ? (
            <img src={banner.logoUrl} alt={banner.schoolName} className="h-12 w-12 object-contain" />
          ) : null}
          <div>
            {[banner.schoolName, banner.address, [banner.boardName, banner.affiliationNo].filter(Boolean).join(" "), banner.principalName, banner.sessionName]
              .filter(Boolean)
              .map((line, index) => (
                <p key={index}>{line}</p>
              ))}
          </div>
        </div>
      ) : null}
      {listError ? <p>{listError}</p> : null}
      {error ? <p>{error}</p> : null}
      {selected?.pending?.length ? <p>Not applied on this run: {selected.pending.join(", ")}</p> : null}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="font-display text-4xl">{data?.title || selected?.title || key}</h1>
        {data && ranKey ? (
          <div className="flex gap-3 text-sm">
            <a className="underline" href={`/api/v1/reports/${ranKey}?${ranQuery ? `${ranQuery}&` : ""}format=csv`}>
              Download CSV
            </a>
            <a className="underline" href={`/api/v1/reports/${ranKey}/export.xlsx${ranQuery ? `?${ranQuery}` : ""}`}>
              Download Excel
            </a>
            <a className="underline" href={`/api/v1/reports/${ranKey}/export.pdf${ranQuery ? `?${ranQuery}` : ""}`}>
              Download PDF
            </a>
          </div>
        ) : null}
      </div>
      {data && (ranKey !== key || ranQuery !== query()) ? (
        <p>Run the report again before downloading. These filters are not in the table yet.</p>
      ) : null}
      <form className="grid gap-3 sm:grid-cols-6" onSubmit={load}>
        <div>
          <Label>Report</Label>
          <select
            className={SELECT}
            value={key}
            onChange={(e) => chooseReport(e.target.value)}
          >
            {choices.map((row) => (
              <option key={row.key} value={row.key}>
                {row.title}
              </option>
            ))}
          </select>
        </div>
        {allows("classId") || allows("sectionId") ? <div>
          <Label>Class</Label>
          <select
            className={SELECT}
            value={classId}
            onChange={(e) => {
              setClassId(e.target.value);
              setSectionId("");
            }}
          >
            <option value="">All</option>
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div> : null}
        {allows("sectionId") ? <div>
          <Label>Section</Label>
          <select
            className={SELECT}
            value={sectionId}
            onChange={(e) => setSectionId(e.target.value)}
          >
            <option value="">All</option>
            {sections.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </div> : null}
        {allows("feeGroupId") ? <div>
          <Label>Fee group</Label>
          <select
            className={SELECT}
            value={feeGroupId}
            onChange={(e) => setFeeGroupId(e.target.value)}
          >
            <option value="">All</option>
            {feeGroups.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name}
              </option>
            ))}
          </select>
        </div> : null}
        {allows("from") ? <div>
          <Label>From</Label>
          <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        </div> : null}
        {allows("to") ? <div>
          <Label>To</Label>
          <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
        </div> : null}
        {allows("category") ? <div>
          <Label>{categoryLabel(key)}</Label>
          <Input value={category} onChange={(e) => setCategory(e.target.value)} />
        </div> : null}
        <Button type="submit" className="self-end">
          Run
        </Button>
      </form>
      {data?.truncated ? <p>This report stopped at its row limit. Narrow the filters to see the rest.</p> : null}
      {data?.columns ? (
        <div className="overflow-x-auto border border-[var(--rule)]">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="bg-[var(--ink)] text-[var(--paper)]">
              <tr>
                {data.columns.map((c) => (
                  <th key={c} className="px-3 py-2 font-medium">
                    {c}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.rows.map((row, i) => (
                <tr key={i} className="odd:bg-[var(--paper-2)]">
                  {data.columns.map((c) => (
                    <td key={c} className="px-3 py-2">
                      {cell(row[c])}
                    </td>
                  ))}
                </tr>
              ))}
              {!data.rows.length ? (
                <tr>
                  <td className="px-3 py-6 text-center text-[var(--muted)]" colSpan={data.columns.length}>
                    No rows
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      ) : null}
    </div>
  );
}
