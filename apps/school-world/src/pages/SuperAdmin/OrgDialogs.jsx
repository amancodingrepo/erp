import React, { useEffect, useRef, useState } from "react";
import { Copy, X } from "lucide-react";
import { apiGet } from "../../api.js";
import { formatNumber, moneyLabel } from "../../school-locale.js";
import {
  CYCLES, billFor, billingForm, billingMoney as formatMoney, billingPayload, cyclePer, nextRenewal, orgStudents, orgUsers, todayInIndia,
} from "./org-billing.js";

export function BoardOptions({ empty }) {
  return <>
    <option value="">{empty}</option>
    <option value="cbse">CBSE</option>
    <option value="icse">ICSE</option>
    <option value="mpbse">Madhya Pradesh Board</option>
    <option value="state">Another state board</option>
  </>;
}

/** The billing inputs, used by the create form, the billing dialog and quick edit. */
export function BillingFields({ value, onChange, optional = false }) {
  const set = (patch) => onChange({ ...value, ...patch });
  const setCycle = (cycle) => set({ cycle, ...(value.dateEdited ? {} : { renewsOn: nextRenewal(todayInIndia(), cycle) }) });
  return <>
    <label>{moneyLabel("Charge per student")}<input type="number" inputMode="decimal" min="0" max="1000000" step="0.01" required={!optional} value={value.rate} onChange={(event) => set({ rate: event.target.value })} /></label>
    <label>Renewal cycle<select value={value.cycle} onChange={(event) => setCycle(event.target.value)}>
      {CYCLES.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
    </select></label>
    <label>Payment<select value={value.payment} onChange={(event) => set({ payment: event.target.value })}>
      <option value="none">Not paid</option>
      <option value="advance">Advance received</option>
      <option value="full">Paid in full</option>
    </select></label>
    {value.payment === "advance" && <label>{moneyLabel("Advance received")}<input type="number" inputMode="decimal" min="0.01" max="1000000000" step="0.01" required value={value.advance} onChange={(event) => set({ advance: event.target.value })} /></label>}
    <label>Next renewal date<input type="date" required value={value.renewsOn} onChange={(event) => set({ renewsOn: event.target.value, dateEdited: true })} /></label>
  </>;
}

// A native modal dialog: the browser traps focus and handles Escape; focus returns to the opener.
// Title and buttons stay put while the fields scroll.
function ModalDialog({ title, subtitle, action, submitLabel, danger = false, onClose, children }) {
  const ref = useRef(null);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState("");
  useEffect(() => {
    const dialog = ref.current;
    const opener = document.activeElement;
    dialog.showModal();
    return () => { dialog.close(); opener?.focus?.(); };
  }, []);
  // Closes on success; on failure it stays open and says why.
  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setFailure("");
    try {
      await action(event);
      onClose();
    } catch (error) {
      setFailure(error.message);
      setBusy(false);
    }
  }
  return <dialog
    ref={ref}
    className="ovw-dialog"
    aria-labelledby="ovw-dialog-title"
    onCancel={(event) => { event.preventDefault(); if (!busy) onClose(); }}
    onClose={(event) => { if (!event.currentTarget.open) onClose(); }}
  >
    <form onSubmit={submit} aria-busy={busy}>
      <header>
        <div><h2 id="ovw-dialog-title">{title}</h2>{subtitle && <p>{subtitle}</p>}</div>
        <button type="button" className="ovw-icon-button" aria-label="Close" disabled={busy} onClick={onClose}><X size={18} aria-hidden="true" /></button>
      </header>
      <div className="ovw-dialog-body">{children}</div>
      <footer>
        {failure && <p className="ovw-failure" role="alert">{failure}</p>}
        <button type="button" className="ovw-button" disabled={busy} onClick={onClose}>Cancel</button>
        <button type="submit" className={"ovw-button " + (danger ? "is-danger-fill" : "is-primary")} disabled={busy}>{busy ? "Saving…" : submitLabel}</button>
      </footer>
    </form>
  </dialog>;
}

async function copyText(value) {
  const text = String(value || "");
  try {
    await navigator.clipboard.writeText(text);
    return;
  } catch {
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    document.body.appendChild(area);
    area.select();
    document.execCommand("copy");
    area.remove();
  }
}

function loginLines(account) {
  return [
    account.school ? "School: " + account.school : "",
    account.campusCode ? "Campus code: " + account.campusCode : "",
    "Username: " + account.username,
    "Password: " + account.password,
  ].filter(Boolean).join("\n");
}

/** One-time username and password. The value is not stored for a later lookup. */
export function CredentialDialog({ accounts, onClose }) {
  const ref = useRef(null);
  const [copied, setCopied] = useState("");
  useEffect(() => {
    const dialog = ref.current;
    const opener = document.activeElement;
    dialog.showModal();
    return () => { dialog.close(); opener?.focus?.(); };
  }, []);
  async function copy(key, value) {
    await copyText(value);
    setCopied(key);
  }
  const all = accounts.map(loginLines).join("\n\n");
  return <dialog
    ref={ref}
    className="ovw-dialog ovw-credential"
    aria-labelledby="ovw-credential-title"
    onCancel={(event) => { event.preventDefault(); onClose(); }}
    onClose={(event) => { if (!event.currentTarget.open) onClose(); }}
  >
    <header>
      <div>
        <h2 id="ovw-credential-title">Sign-in details</h2>
        <p>Copy this now. The password is not shown again.</p>
      </div>
      <button type="button" className="ovw-icon-button" aria-label="Close" onClick={onClose}><X size={18} aria-hidden="true" /></button>
    </header>
    <div className="ovw-dialog-body">
      {accounts.map((account, index) => <section key={account.campusCode + "-" + account.username + "-" + index} className="ovw-credential-card">
        {(account.school || account.campusCode) && <p className="ovw-credential-school">{account.school}{account.campusCode ? " · " + account.campusCode : ""}</p>}
        <div>
          <span>Username</span>
          <div className="ovw-credential-row">
            <code>{account.username}</code>
            <button type="button" className="ovw-button" onClick={() => copy("user-" + index, account.username)}><Copy size={15} aria-hidden="true" />{copied === "user-" + index ? "Copied" : "Copy"}</button>
          </div>
        </div>
        <div>
          <span>Password</span>
          <div className="ovw-credential-row">
            <code>{account.password}</code>
            <button type="button" className="ovw-button" onClick={() => copy("pass-" + index, account.password)}><Copy size={15} aria-hidden="true" />{copied === "pass-" + index ? "Copied" : "Copy"}</button>
          </div>
        </div>
      </section>)}
      <p className="ovw-hint">Sign in with this username and password. The first sign-in asks for a new password of at least 12 characters. Type this password as the current one.</p>
    </div>
    <footer>
      <button type="button" className="ovw-button" onClick={() => copy("all", all)}><Copy size={15} aria-hidden="true" />{copied === "all" ? "Copied" : "Copy login"}</button>
      <button type="button" className="ovw-button is-primary" onClick={onClose}>Done</button>
    </footer>
  </dialog>;
}

function BillSummary({ org, form }) {
  const students = orgStudents(org);
  const { total } = billFor(billingPayload(form), students);
  return <p className="ovw-summary" role="status"><span>{formatNumber(students)} {students === 1 ? "student" : "students"}</span><strong>{formatMoney(total)} per {cyclePer(form.cycle)}</strong></p>;
}

export function BillingDialog({ org, onSave, onClose }) {
  const [form, setForm] = useState(() => billingForm(org.billing));
  return <ModalDialog title="Billing" subtitle={org.name} submitLabel="Save billing" action={() => onSave(org, billingPayload(form))} onClose={onClose}>
    <div className="ovw-fields"><BillingFields value={form} onChange={setForm} /></div>
    <BillSummary org={org} form={form} />
    {org.billing && <div className="ovw-next">
      <p>Has the school paid for the next cycle?</p>
      <button type="button" className="ovw-button" disabled={!form.renewsOn} onClick={() => setForm({ ...form, renewsOn: nextRenewal(form.renewsOn, form.cycle), payment: "full", dateEdited: true })}>Move to next cycle</button>
    </div>}
  </ModalDialog>;
}

const CONTACT = ["phone", "email", "address"];
const contactOf = (branch) => Object.fromEntries(CONTACT.map((key) => [key, branch[key] || ""]));

/** Name, contact and billing in one place. Only what changed is sent. */
export function QuickEditDialog({ org, onSave, onClose }) {
  const only = org.campuses?.length === 1 ? org.campuses[0] : null;
  const [name, setName] = useState(org.name);
  const [saved, setSaved] = useState(null);
  const [contact, setContact] = useState({ phone: "", email: "", address: "" });
  const [contactError, setContactError] = useState("");
  const [billing, setBilling] = useState(() => billingForm(org.billing));
  const [before] = useState(() => JSON.stringify(billingPayload(billing)));
  const campusId = only?.id;

  useEffect(() => {
    if (!campusId) return undefined;
    let live = true;
    apiGet("/v1/branches/" + encodeURIComponent(campusId))
      .then((branch) => { if (live) { setSaved(contactOf(branch)); setContact(contactOf(branch)); } })
      .catch((error) => { if (live) setContactError(error.message); });
    return () => { live = false; };
  }, [campusId]);

  function save() {
    const changes = {};
    if (name.trim() !== org.name) changes.name = name.trim();
    if (saved) {
      const changed = CONTACT.filter((key) => contact[key].trim() !== saved[key]);
      if (changed.length) changes.contact = Object.fromEntries(changed.map((key) => [key, contact[key].trim()]));
    }
    const payload = billingPayload(billing);
    if (billing.rate !== "" && JSON.stringify(payload) !== before) changes.billing = payload;
    return onSave(org, changes);
  }

  const contactInput = (key, props) => <input {...props} disabled={!saved} value={contact[key]} onChange={(event) => setContact({ ...contact, [key]: event.target.value })} />;
  return <ModalDialog title="Quick edit" subtitle={org.code} submitLabel="Save changes" action={save} onClose={onClose}>
    <fieldset className="ovw-fields">
      <legend>School</legend>
      <label className="is-wide">Name<input value={name} onChange={(event) => setName(event.target.value)} required minLength={2} /></label>
      {only && <>
        <label>Phone{contactInput("phone", { type: "tel" })}</label>
        <label>Email{contactInput("email", { type: "email" })}</label>
        <label className="is-wide">Address{contactInput("address", {})}</label>
        {contactError && <p className="ovw-failure is-wide" role="alert">Contact details did not load: {contactError}</p>}
      </>}
      {!only && <p className="ovw-hint is-wide">Each campus has its own contact details. Edit them with Profile on that campus.</p>}
    </fieldset>
    <fieldset className="ovw-fields">
      <legend>Billing</legend>
      <BillingFields value={billing} onChange={setBilling} optional={!org.billing} />
      {!org.billing && billing.rate === "" && <p className="ovw-hint is-wide">Billing is saved once you enter a charge.</p>}
    </fieldset>
    {billing.rate !== "" && <BillSummary org={org} form={billing} />}
  </ModalDialog>;
}

export function ProfileDialog({ profile, onSave, onClose }) {
  const [form, setForm] = useState(profile);
  const field = (key) => ({ value: form[key], onChange: (event) => setForm({ ...form, [key]: event.target.value }) });
  return <ModalDialog title="Campus profile" subtitle={profile.name} submitLabel="Save profile" action={() => onSave(form)} onClose={onClose}>
    <fieldset className="ovw-fields">
      <legend>Contact</legend>
      <label className="is-wide">Name<input {...field("name")} required minLength={2} /></label>
      <label>Phone<input type="tel" {...field("phone")} /></label>
      <label>Email<input type="email" {...field("email")} /></label>
      <label className="is-wide">Address<input {...field("address")} /></label>
      <label>Timezone<input {...field("timezone")} required /></label>
    </fieldset>
    <fieldset className="ovw-fields">
      <legend>Board</legend>
      <label>Board<select {...field("board")}><BoardOptions empty="Not set" /></select></label>
      <label>Affiliation number<input maxLength={60} {...field("affiliationNo")} /></label>
      {form.board === "state" && <label className="is-wide">State board name<input maxLength={160} required {...field("boardName")} /></label>}
    </fieldset>
  </ModalDialog>;
}

export function RestoreDialog({ restore, onRestore, onClose }) {
  const [confirm, setConfirm] = useState("");
  const { preview, code } = restore;
  return <ModalDialog title="Restore preview" subtitle={preview.name} submitLabel="Restore" action={() => onRestore(confirm)} onClose={onClose}>
    <p>This writes {preview.campuses} campuses, {preview.sessions} sessions and {preview.students} students.</p>
    <div className="ovw-fields"><label className="is-wide">Type {code} to confirm<input value={confirm} onChange={(event) => setConfirm(event.target.value)} required autoComplete="off" /></label></div>
  </ModalDialog>;
}

/** For assistive technology, which cannot hold the pause button. */
export function PauseDialog({ org, onPause, onClose }) {
  const users = orgUsers(org);
  return <ModalDialog title="Pause service?" subtitle={org.name} submitLabel="Pause service" danger action={() => onPause(org)} onClose={onClose}>
    <p>Its {formatNumber(users)} {users === 1 ? "user is" : "users are"} signed out and cannot sign in until you resume. No data is deleted.</p>
  </ModalDialog>;
}
