import React, { useEffect, useState } from "react";
import {
  AlertTriangle, Archive, Building2, CircleAlert, CircleCheck, CirclePause, Clock, GraduationCap, IndianRupee, Pencil,
  ReceiptIndianRupee, School, Search, UserRound, UserRoundX, UserSearch, Users, Wallet, Wrench,
} from "lucide-react";
import { formatNumber } from "../../school-locale.js";
import { billFor, billingMoney as formatMoney, billingState, cyclePer, isMainOrg, orgStudents, orgUsers, studentsIn } from "./org-billing.js";
import HoldButton from "./HoldButton.jsx";
import ToneIcon from "./ToneIcon.jsx";

const PAGE = 25;

const hasCampus = (org, test) => (org.campuses || []).some(test);

const FILTERS = [
  ["all", "All", () => true],
  ["soon", "Due soon", (org, state) => state.tone === "soon"],
  ["overdue", "Overdue", (org, state) => state.tone === "overdue"],
  ["unset", "No charge set", (org, state) => state.tone === "unset"],
  ["paused", "Paused", (org) => !org.active],
  ["maintenance", "In maintenance", (org) => hasCampus(org, (campus) => campus.maintenance)],
  ["principal", "No principal", (org) => hasCampus(org, (campus) => !campus.principalUsername)],
];

// Overdue first (longest overdue first), then due soon (nearest first), then the API's order.
function rank({ org, state }) {
  if (org.archived) return 3;
  return state.tone === "overdue" ? 0 : state.tone === "soon" ? 1 : 2;
}

function byUrgency(a, b) {
  const group = rank(a);
  return group - rank(b) || (group < 2 ? a.state.msLeft - b.state.msLeft : 0);
}

function Figures({ overview, loading, archived }) {
  const show = (value, format = formatNumber) => overview ? format(value ?? 0) : loading ? "…" : "–";
  const collected = Number(overview?.collected) || 0;
  const outstanding = Number(overview?.outstanding) || 0;
  const hasFees = collected + outstanding > 0;
  return <section className="ovw-figures" aria-label="Platform totals" aria-busy={loading && !overview}>
    <dl>
      <div><dt><ToneIcon icon={Wallet} tone="green" />School fees collected</dt><dd>{show(collected, formatMoney)}</dd></div>
      <div><dt><ToneIcon icon={ReceiptIndianRupee} tone="amber" />School fees outstanding</dt><dd>{show(outstanding, formatMoney)}</dd></div>
      <div><dt><ToneIcon icon={School} tone="blue" />Schools</dt><dd>{show(overview?.schools)}</dd>{archived > 0 && <dd className="ovw-aside">{formatNumber(archived)} archived</dd>}</div>
      <div><dt><ToneIcon icon={GraduationCap} tone="violet" />Students</dt><dd>{show(overview?.students)}</dd></div>
      <div><dt><ToneIcon icon={Building2} tone="teal" />Active campuses</dt><dd>{show(overview?.activeCampuses)}</dd>{overview && <dd className="ovw-aside">of {formatNumber(overview.campuses ?? 0)}</dd>}</div>
      <div><dt><ToneIcon icon={Users} tone="rose" />Active accounts</dt><dd>{show(overview?.accounts)}</dd></div>
    </dl>
    {hasFees && <div className="ovw-split" aria-hidden="true"><span style={{ flexGrow: collected }} /><span style={{ flexGrow: outstanding }} /></div>}
  </section>;
}

function CampusActions({ campus, busy, openCampus, openProfile, supportLogin }) {
  return <>
    <button type="button" className="ovw-button is-primary" disabled={busy} aria-label={"Open " + campus.name} onClick={() => openCampus(campus.id)}>Open</button>
    <button type="button" className="ovw-button" disabled={busy} aria-label={"Profile of " + campus.name} onClick={() => openProfile(campus.id)}>Profile</button>
    <button type="button" className="ovw-button" disabled={busy} aria-label={"Support sign-in to " + campus.name} onClick={() => supportLogin(campus.id)}>Support</button>
  </>;
}

function Timer({ org, state }) {
  if (state.tone === "unset") return <span className="ovw-renews">{state.label}</span>;
  const Icon = state.tone === "overdue" ? AlertTriangle : state.tone === "soon" ? Clock : null;
  return <time className={Icon ? "ovw-timer" : "ovw-renews"} dateTime={org.billing.renewsOn}>{Icon && <Icon size={16} aria-hidden="true" />}{state.label}</time>;
}

function Payment({ billing, bill, overdue }) {
  const [Icon, tone] = billing.payment === "full" && !overdue ? [CircleCheck, "green"] : billing.payment === "advance" ? [Clock, "amber"] : [CircleAlert, "rose"];
  return <span className="ovw-with-icon"><Icon size={16} className={"ovw-tone is-" + tone} aria-hidden="true" />{paymentText(billing, bill, overdue)}</span>;
}

function paymentText(billing, bill, overdue) {
  // Once the date has passed, "full" was the previous cycle; an unpaid balance still needs to show.
  if (billing.payment === "full") return overdue ? "Renewal not paid" : "Paid in full";
  if (billing.payment === "advance") return `${formatMoney(bill.received)} advance, ${formatMoney(bill.balance)} due`;
  return "Not paid";
}

function SchoolCard({ org, state, busy, onEdit, onPause, onPauseAssist, onResume, onBilling, ...actions }) {
  const campuses = org.campuses || [];
  const only = campuses.length === 1 ? campuses[0] : null;
  const students = orgStudents(org);
  const bill = org.billing && billFor(org.billing, students);
  const titleId = "ovw-org-" + org.id;
  const notes = [
    !org.active && ["Paused", CirclePause],
    org.archived && ["Archived", Archive],
    hasCampus(org, (campus) => campus.maintenance) && ["Maintenance", Wrench],
    hasCampus(org, (campus) => !campus.principalUsername) && ["No principal", UserRoundX],
  ].filter(Boolean);
  const urgent = state.tone === "overdue" && org.active;

  let service = null;
  if (!org.active) {
    service = <button type="button" className="ovw-button ovw-service" disabled={busy} aria-label={"Resume service for " + org.name} onClick={() => onResume(org)}>Resume service</button>;
  } else if (!isMainOrg(org)) {
    const users = orgUsers(org);
    service = <HoldButton label="Pause service" className={"ovw-service " + (urgent ? "is-danger-fill" : "is-danger")} disabled={busy} aria-label={"Pause service for " + org.name} title={`Hold for 5 seconds. ${formatNumber(users)} ${users === 1 ? "user is" : "users are"} signed out until you resume.`} onHold={() => onPause(org)} onAssist={() => onPauseAssist(org)} />;
  }

  return <article className={"ovw-card is-" + state.tone} aria-labelledby={titleId}>
    <header>
      <p>{org.code}</p>
      <Timer org={org} state={state} />
      <button type="button" className="ovw-button" disabled={busy} aria-label={"Edit " + org.name} onClick={() => onEdit(org)}><Pencil size={14} aria-hidden="true" />Edit</button>
      <h3 className="ovw-titled"><ToneIcon icon={School} tone="blue" /><span id={titleId}>{org.name}</span></h3>
    </header>
    <dl className="ovw-stats">
      <div><dt><GraduationCap size={16} className="ovw-tone is-violet" aria-hidden="true" />Students</dt><dd>{formatNumber(students)}</dd></div>
      <div><dt><UserRound size={16} className="ovw-tone is-rose" aria-hidden="true" />Users</dt><dd>{formatNumber(orgUsers(org))}</dd></div>
      <div><dt><IndianRupee size={16} className="ovw-tone is-green" aria-hidden="true" />Per student</dt><dd className={org.billing ? undefined : "is-unset"}>{org.billing ? <>{formatMoney(org.billing.ratePerStudent)} <small>per {cyclePer(org.billing.cycle)}</small></> : "Not set"}</dd></div>
    </dl>
    {bill && <p className="ovw-bill">
      <strong>This cycle {formatMoney(bill.total)}</strong>
      <Payment billing={org.billing} bill={bill} overdue={state.tone === "overdue"} />
    </p>}
    {notes.length > 0 && <ul className="ovw-status">{notes.map(([note, Icon]) => <li key={note} className="ovw-with-icon"><Icon size={16} aria-hidden="true" />{note}</li>)}</ul>}
    <div className="ovw-actions">
      {only && <CampusActions campus={only} busy={busy} {...actions} />}
      <button type="button" className="ovw-button" disabled={busy} aria-label={"Billing for " + org.name} onClick={() => onBilling(org)}>Billing</button>
      {service}
    </div>
    {campuses.length > 1 && <details>
      <summary>{campuses.length} campuses</summary>
      <ul className="ovw-campuses">{campuses.map((campus) => <li key={campus.id}>
        <strong>{campus.name}</strong>
        <span>{campus.code || "No code"}, {formatNumber(studentsIn(org, campus))} students, {formatNumber(campus.userCount ?? 0)} users</span>
        <span>{campus.principalUsername ? "Principal: " + campus.principalUsername : "No principal"}{campus.maintenance && ", in maintenance"}</span>
        <div className="ovw-actions"><CampusActions campus={campus} busy={busy} {...actions} /></div>
      </li>)}</ul>
    </details>}
  </article>;
}

function Register({ orgs, visibleOrgs, orgQuery, setOrgQuery, showArchived, setShowArchived, loading, loaded, retry, ...cardProps }) {
  const [filter, setFilter] = useState("all");
  const [limit, setLimit] = useState(PAGE);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(timer);
  }, []);
  const entries = visibleOrgs.map((org) => ({ org, state: billingState(org.billing, now) }));
  const matches = FILTERS.find(([id]) => id === filter)[2];
  const rows = entries.filter(({ org, state }) => matches(org, state)).sort(byUrgency);
  const shown = rows.slice(0, limit);

  let body;
  if (!orgs.length && loading) {
    body = <div className="ovw-skeleton" role="status"><span className="ovw-sr">Loading organisations…</span>{[0, 1, 2, 3, 4, 5].map((row) => <i key={row} />)}</div>;
  } else if (!orgs.length && !loaded) {
    body = <div className="ovw-empty"><strong>The school list did not load.</strong><p>Check the connection, then try again.</p><button type="button" className="ovw-button" onClick={retry}>Try again</button></div>;
  } else if (!orgs.length) {
    body = <div className="ovw-empty"><strong>No schools yet.</strong><p>Create the first organisation with the form on this page.</p></div>;
  } else if (!rows.length) {
    body = <div className="ovw-empty"><strong>No organisations match.</strong><button type="button" className="ovw-button" onClick={() => { setOrgQuery(""); setFilter("all"); }}>Clear search and filter</button></div>;
  } else {
    body = <>
      <div className="ovw-cards">{shown.map(({ org, state }) => <SchoolCard key={org.id} org={org} state={state} {...cardProps} />)}</div>
      <footer className="ovw-more">
        <span role="status">Showing {formatNumber(shown.length)} of {formatNumber(rows.length)}</span>
        {rows.length > shown.length && <button type="button" className="ovw-button" onClick={() => setLimit(limit + PAGE)}>Show {Math.min(PAGE, rows.length - shown.length)} more</button>}
      </footer>
    </>;
  }

  return <section className="ovw-register" aria-labelledby="ovw-register-title">
    <div className="ovw-toolbar">
      <h2 id="ovw-register-title">Schools</h2>
      <label className="ovw-search"><span className="ovw-sr">Find a school</span><Search size={16} aria-hidden="true" /><input type="search" value={orgQuery} onChange={(event) => { setOrgQuery(event.target.value); setLimit(PAGE); }} placeholder="Name or code" /></label>
    </div>
    <div className="ovw-filters">
      <div role="group" aria-label="Filter schools">
        {FILTERS.map(([id, label, test]) => <button type="button" key={id} aria-pressed={filter === id} onClick={() => { setFilter(id); setLimit(PAGE); }}>{label} <span>{loaded || orgs.length ? formatNumber(entries.filter(({ org, state }) => test(org, state)).length) : ""}</span></button>)}
      </div>
      <label><input type="checkbox" checked={showArchived} onChange={(event) => setShowArchived(event.target.checked)} /> Show archived</label>
    </div>
    {body}
  </section>;
}

// The platform total counts archived schools; the list hides them.
const archivedCount = (orgs, overview) => orgs.length ? overview.schools - orgs.filter((org) => !org.archived).length : 0;

export default function OperatorOverview({ overview, loading, busy, studentQuery, setStudentQuery, findStudents, students, studentSearched, createForm, ...register }) {
  return <div className="ovw">
    <Figures overview={overview} loading={loading} archived={overview && archivedCount(register.orgs, overview)} />
    <Register loading={loading} loaded={Boolean(overview)} busy={busy} {...register} />
    <aside className="ovw-rail">
      <section aria-labelledby="ovw-student-title">
        <h2 id="ovw-student-title" className="ovw-titled"><ToneIcon icon={UserSearch} tone="violet" />Find a student</h2>
        <form className="ovw-student" onSubmit={findStudents}>
          <label htmlFor="ovw-student-query">Student across every organisation</label>
          <input id="ovw-student-query" type="search" value={studentQuery} onChange={(event) => setStudentQuery(event.target.value)} minLength={2} required />
          <button type="submit" className="ovw-button" disabled={busy}>Search</button>
        </form>
        <div role="status">
          {students.length > 0 && <ul className="ovw-results">{students.map((row) => <li key={row.id}>
            <strong>{row.firstName} {row.lastName || ""}</strong><span>{row.admissionNo}</span>
            <small>{row.orgName}, {row.campusCode || row.campusName}</small>
          </li>)}</ul>}
          {studentSearched && !students.length && <p>No students match.</p>}
        </div>
      </section>
      <section aria-labelledby="ovw-create-title">
        <h2 id="ovw-create-title" className="ovw-titled"><ToneIcon icon={School} tone="green" />Add an organisation</h2>
        {createForm}
      </section>
    </aside>
  </div>;
}
