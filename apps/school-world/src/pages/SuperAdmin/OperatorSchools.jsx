import React from "react";
import { ChevronDown, Search, School as SchoolIcon } from "lucide-react";
import { ORG_MODULE_ROWS } from "../../org-modules.js";
import { formatNumber } from "../../school-locale.js";
import HoldButton from "./HoldButton.jsx";
import ToneIcon from "./ToneIcon.jsx";
import { BoardOptions } from "./OrgDialogs.jsx";
import { isMainOrg, orgStudents, orgUsers, studentsIn } from "./org-billing.js";

const plural = (count, one, many) => formatNumber(count) + " " + (count === 1 ? one : many);
const modulesOn = (modules) => ORG_MODULE_ROWS.filter(([id]) => modules?.[id] !== false).length + " of " + ORG_MODULE_ROWS.length + " on";

function Section({ title, state, children }) {
  return <details className="osc-section">
    <summary><span>{title}</span>{state && <small>{state}</small>}<ChevronDown size={16} aria-hidden="true" /></summary>
    <div>{children}</div>
  </details>;
}

function ModuleSwitches({ modules, busy, onChange }) {
  return <div className="db-org-modules">
    {ORG_MODULE_ROWS.map(([id, label]) => <label key={id}>
      <input type="checkbox" checked={modules?.[id] !== false} disabled={busy} onChange={(event) => onChange(id, event.target.checked)} />
      {label}
    </label>)}
  </div>;
}

function Campus({ org, campus, busy, actions }) {
  const { openCampus, openProfile, supportLogin, setCampusFlag, saveCampusGeofence } = actions;
  const spot = campus.geofence || {};
  const located = spot.latitude != null && spot.longitude != null;
  return <li>
    <div className="osc-campus">
      <div>
        <strong>{campus.name}</strong>
        <p>{campus.code || "No code"}, {plural(studentsIn(org, campus), "student", "students")}, {campus.principalUsername ? "principal: " + campus.principalUsername : "no principal"}</p>
      </div>
      <div className="ovw-actions">
        <label className="osc-check"><input type="checkbox" checked={campus.maintenance === true} disabled={busy} onChange={(event) => setCampusFlag(org, campus, "maintenance", event.target.checked)} /> Maintenance</label>
        <button type="button" className="ovw-button is-primary" disabled={busy} aria-label={"Open " + campus.name} onClick={() => openCampus(campus.id)}>Open</button>
        <button type="button" className="ovw-button" disabled={busy} aria-label={"Profile of " + campus.name} onClick={() => openProfile(campus.id)}>Profile</button>
        <button type="button" className="ovw-button" disabled={busy} aria-label={"Support sign-in to " + campus.name} onClick={() => supportLogin(campus.id)}>Support</button>
      </div>
    </div>
    <Section title="Campus modules" state={modulesOn(campus.modules)}>
      <ModuleSwitches modules={campus.modules} busy={busy} onChange={(id, on) => setCampusFlag(org, campus, id, on)} />
    </Section>
    <Section title="Campus location" state={located ? "Within " + (spot.radiusMeters ?? 200) + " m" : "Not set"}>
      <form className="db-org-create" key={[spot.latitude, spot.longitude, spot.radiusMeters].join(":")} onSubmit={(event) => saveCampusGeofence(event, org, campus)}>
        <label>Latitude<input name="latitude" inputMode="decimal" required defaultValue={spot.latitude ?? ""} placeholder="22.7196" /></label>
        <label>Longitude<input name="longitude" inputMode="decimal" required defaultValue={spot.longitude ?? ""} placeholder="75.8577" /></label>
        <label>Radius (m)<input name="radiusMeters" type="number" min={10} max={20000} step={1} required defaultValue={spot.radiusMeters ?? 200} /></label>
        <button type="submit" className="ovw-button" disabled={busy}>Save location</button>
      </form>
    </Section>
  </li>;
}

function School({ org, busy, actions }) {
  const { onEdit, onPause, onPauseAssist, onResume, renameOrg, addCampus, archiveOrg, downloadBackup, previewRestore, setModule, setOrgGeofence } = actions;
  const mainOrg = isMainOrg(org);
  const students = orgStudents(org);
  const campuses = org.campuses || [];
  const archiveNote = mainOrg
    ? "The main organisation stays on the platform."
    : !org.archived && students > 0 ? "Move its students before archiving." : "";
  return <article className="osc-school" aria-labelledby={"osc-" + org.id}>
    <header>
      <div>
        <h3 id={"osc-" + org.id}>{org.name}</h3>
        <p>{org.code}, {plural(campuses.length, "campus", "campuses")}, {plural(students, "student", "students")}, {plural(orgUsers(org), "user", "users")}</p>
      </div>
      <span className={"osc-state " + (org.archived ? "" : org.active ? "is-live" : "is-paused")}>{org.archived ? "Archived" : org.active ? "Active" : "Paused"}</span>
    </header>
    <div className="ovw-actions">
      <button type="button" className="ovw-button" disabled={busy} aria-label={"Edit " + org.name} onClick={() => onEdit(org)}>Edit</button>
      <button type="button" className="ovw-button" disabled={busy} onClick={() => downloadBackup(org)}>Download backup</button>
      <label className="ovw-button osc-file" aria-disabled={busy}>Restore<input type="file" accept="application/json" aria-label={"Restore " + org.name + " from a backup"} disabled={busy} onChange={(event) => previewRestore(event, org)} /></label>
      <button type="button" className="ovw-button" disabled={busy || Boolean(archiveNote)} aria-describedby={archiveNote ? "osc-note-" + org.id : undefined} onClick={() => archiveOrg(org)}>{org.archived ? "Unarchive" : "Archive"}</button>
      {!org.active
        ? <button type="button" className="ovw-button osc-end" disabled={busy} aria-label={"Resume service for " + org.name} onClick={() => onResume(org)}>Resume service</button>
        : !mainOrg && <HoldButton label="Pause service" className="is-danger osc-end" disabled={busy} aria-label={"Pause service for " + org.name} title="Hold for 5 seconds to pause" onHold={() => onPause(org)} onAssist={() => onPauseAssist(org)} />}
      {archiveNote && <p id={"osc-note-" + org.id} className="osc-note">{archiveNote}</p>}
    </div>
    <ul className="osc-campuses">{campuses.map((campus) => <Campus key={campus.id} org={org} campus={campus} busy={busy} actions={actions} />)}</ul>
    <div>
      <Section title="Name and code">
        <form className="db-org-create" onSubmit={(event) => renameOrg(event, org)}>
          <label>Name<input name="name" defaultValue={org.name} key={org.id + org.name} required minLength={2} /></label>
          <label>Code<input name="code" defaultValue={org.code} key={org.id + org.code} required minLength={2} /></label>
          <button type="submit" className="ovw-button" disabled={busy}>Rename</button>
        </form>
      </Section>
      <Section title="Add a campus">
        <form className="db-org-create" onSubmit={(event) => addCampus(event, org)}>
          <label>Campus name<input name="name" required minLength={2} /></label>
          <label>Code<input name="code" required minLength={2} /></label>
          <label>Board<select name="board" required defaultValue=""><BoardOptions empty="Choose a board" /></select></label>
          <label>State board name<input name="boardName" maxLength={160} placeholder="For another state board" /></label>
          <label>Affiliation number<input name="affiliationNo" maxLength={60} /></label>
          <button type="submit" className="ovw-button" disabled={busy || org.archived}>Add campus</button>
        </form>
      </Section>
      <Section title="Organisation modules" state={modulesOn(org.modules)}>
        <ModuleSwitches modules={org.modules} busy={busy} onChange={(id, on) => setModule(org, id, on)} />
      </Section>
      <Section title="Location attendance" state={org.geofenceEnabled === true ? "On" : "Off"}>
        <div className="db-org-modules"><label>
          <input type="checkbox" checked={org.geofenceEnabled === true} disabled={busy} onChange={(event) => setOrgGeofence(org, event.target.checked)} />
          Geolocation check-in
        </label></div>
        <p className="osc-note">Off until you turn it on. Each campus uses its own coordinates and starts at a 200 m radius. Staff and students can check in only inside that circle.</p>
      </Section>
    </div>
  </article>;
}

export default function OperatorSchools({ orgs, visibleOrgs, orgQuery, setOrgQuery, loading, busy, createForm, ...actions }) {
  return <div className="osc">
    <section className="osc-create" aria-labelledby="osc-create-title">
      <h2 id="osc-create-title" className="ovw-titled"><ToneIcon icon={SchoolIcon} tone="green" />Add an organisation</h2>
      {createForm}
    </section>
    <div className="ovw-toolbar">
      <h2>{loading && !orgs.length ? "Organisations" : plural(visibleOrgs.length, "organisation", "organisations")}</h2>
      <label className="ovw-search"><span className="ovw-sr">Find a school</span><Search size={16} aria-hidden="true" /><input type="search" value={orgQuery} onChange={(event) => setOrgQuery(event.target.value)} placeholder="Name or code" /></label>
    </div>
    {loading && !orgs.length ? <p role="status">Loading organisations…</p> : <div className="osc-list">
      {!visibleOrgs.length && <p>No organisations match.</p>}
      {visibleOrgs.map((org) => <School key={org.id} org={org} busy={busy} actions={actions} />)}
    </div>}
  </div>;
}
