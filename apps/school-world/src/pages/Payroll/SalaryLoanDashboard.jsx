import React, {useEffect, useMemo, useRef, useState} from 'react';
import {apiGet, apiPost, downloadApiFile} from './payrollApi.js';
import {validCorrectionMonth} from './payrollCorrections.js';
import {
  CalendarDays, CheckCircle2, ChevronLeft, ChevronRight, Download, Eye,
  FileSpreadsheet, FileText, HandCoins, Info, Plus, Printer, Search,
  Settings, SlidersHorizontal, Upload, X
} from 'lucide-react';
import './salaryLoanDashboard.css';
import { appLocale } from "../../school-locale.js";

const api = '/payroll/loans';
const requiredColumns = [
  'employee_code', 'application_date', 'principal', 'installments', 'purpose',
  'shortfall', 'remarks', 'guarantor_1_code', 'guarantor_2_code', 'guarantor_3_code'
];
const columns = ['employee_code','application_date','start_month','principal','installments','purpose','shortfall','remarks','guarantor_1_code','guarantor_2_code','guarantor_3_code'];
const dash = value => value === null || value === undefined || value === '' ? '—' : String(value);
const currentMonth = () => {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 7);
};
const monthLabel = month => month ? new Date(`${month.slice(0, 7)}-01T00:00:00Z`).toLocaleDateString('en-GB', {month: 'long', year: 'numeric', timeZone: 'UTC'}) : '—';
const dayLabel = value => value ? new Date(`${String(value).slice(0, 10)}T00:00:00Z`).toLocaleDateString('en-GB', {day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC'}) : '—';
const amount = (value, currency) => {
  if (value === null || value === undefined || value === '') return '—';
  const number = Number(value);
  if (!Number.isFinite(number)) return '—';
  if (!currency) return number.toLocaleString(appLocale(), {minimumFractionDigits: 2, maximumFractionDigits: 2});
  try { return new Intl.NumberFormat(appLocale(), {style: 'currency', currency, minimumFractionDigits: 2, maximumFractionDigits: 2}).format(number); }
  catch { return `${currency} ${number.toFixed(2)}`; }
};
const labelStatus = status => ({draft: 'Submitted', approved: 'Approved', cancelled: 'Rejected', closed: 'Closed'}[status] || dash(status));
const shiftMonth = (month, delta) => {
  const date = new Date(`${month}-01T00:00:00Z`);
  date.setUTCMonth(date.getUTCMonth() + delta);
  return date.toISOString().slice(0, 7);
};
const safeRows = rows => Array.isArray(rows) ? rows : [];
export function readLoanCorrection(search=''){
 const query=new URLSearchParams(search),staff=query.get('payrollStaff'),loan=query.get('payrollLoan'),reference=query.get('payrollLoanReference'),month=query.get('payrollMonth');
 if(!staff&&!loan&&!reference)return null;
 const uuid=value=>/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(value||'');
 return !uuid(staff)||loan&&!uuid(loan)||month&&!validCorrectionMonth(month)?{error:'This payroll loan correction link is invalid.'}:{staff:staff.toLowerCase(),loan:loan?.toLowerCase(),reference,month};
}

function Dialog({title, children, close, busy, submit, submitLabel, danger = false}) {
  return <div className="sld-overlay" onMouseDown={event => { if (event.target === event.currentTarget && !busy) close(); }}>
    <section role="dialog" aria-modal="true" aria-label={title} className="sld-dialog" onKeyDown={event => { if (event.key === 'Escape' && !busy) close(); }}>
      <header><h3>{title}</h3><button type="button" aria-label="Close" disabled={busy} onClick={close}><X size={18}/></button></header>
      {submit ? <form onSubmit={event => { event.preventDefault(); submit(); }}>{children}<footer><button type="button" disabled={busy} onClick={close}>Cancel</button><button type="submit" className={danger ? 'sld-danger' : 'sld-primary'} disabled={busy}>{busy ? 'Saving…' : submitLabel}</button></footer></form>
        : <div>{children}<footer><button type="button" onClick={close}>Close</button></footer></div>}
    </section>
  </div>;
}

function SummaryCard({label, value, tone}) {
  return <div className={`sld-summary-card ${tone || ''}`}><span>{label}</span><strong>{value}</strong></div>;
}

export function SalaryLoanSummary({summary = {}, rowCount = 0, currency = null, onStatusChange = () => {}}) {
  return <>
    <div className="sld-metrics"><span><strong>{summary.count ?? rowCount}</strong> loans</span>{!summary.by_currency && <><span>Total: <strong>{amount(summary.principal, currency)}</strong></span><span>Recovered: <strong className="sld-green">{amount(summary.recovered, currency)}</strong></span><span>Pending: <strong className="sld-red">{amount(summary.pending, currency)}</strong></span></>}{Object.entries(summary.status_counts || {}).map(([key, value]) => <button key={key} onClick={() => onStatusChange(key)}>{labelStatus(key)}: {value}</button>)}</div>
    {summary.by_currency && <div className="sld-currency-totals" aria-label="Loan totals by currency">{summary.by_currency.map(group => <div key={group.currency || 'unverified'}><strong>{group.currency || 'Historical currency unverified'} · {group.count} loans</strong><span>Total {amount(group.principal, group.currency)}</span><span>Recovered <b className="sld-green">{amount(group.recovered, group.currency)}</b></span><span>Pending <b className="sld-red">{amount(group.pending, group.currency)}</b></span></div>)}</div>}
  </>;
}

export default function SalaryLoanDashboard({meta, can, onNew, onResubmit, onSettings, refresh = 0}) {
  const [correction, setCorrection] = useState(()=>readLoanCorrection(typeof window==='undefined'?'':window.location.search));
  const [month, setMonth] = useState(()=>correction?.month||currentMonth());
  const [monthInput, setMonthInput] = useState(month);
  const [allMonths, setAllMonths] = useState(Boolean(correction&&!correction.error));
  const [dashboard, setDashboard] = useState(null);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('all');
  const [lowSalary, setLowSalary] = useState(false);
  const [grouped, setGrouped] = useState(false);
  const [page, setPage] = useState(1);
  const [detail, setDetail] = useState(null);
  const [emiPreview, setEmiPreview] = useState(null);
  const [modal, setModal] = useState(null);
  const [form, setForm] = useState({});
  const [file, setFile] = useState(null);
  const [importRows, setImportRows] = useState([]);
  const [importReview, setImportReview] = useState(null);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [revision, setRevision] = useState(0);
  const inFlight = useRef(false);
  const correctionRead = useRef(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    apiGet(`${api}/dashboard?month=${encodeURIComponent(month)}&all_months=${allMonths ? 1 : 0}`)
      .then(result => { if (active) setDashboard(result); })
      .catch(issue => { if (active) setError(issue.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [month, allMonths, refresh, revision]);

  useEffect(()=>{
    if(!correction||correctionRead.current||!dashboard)return;
    correctionRead.current=true;
    if(correction.error){setError(correction.error);return;}
    if(!meta.options.staff.some(person=>person.id===correction.staff)){setError('The linked employee is unavailable in this school.');return;}
    const row=safeRows(dashboard.rows).find(row=>row.staff_id===correction.staff&&(correction.loan?row.id===correction.loan:correction.reference?row.reference===correction.reference:false));
    if((correction.loan||correction.reference)&&!row){setError('The linked loan is unavailable for this employee.');return;}
    if(row)openLoan(row.id);
  },[dashboard,correction,meta]);

  const rows = useMemo(() => {
    const needle = search.trim().toLocaleLowerCase();
    const filtered = safeRows(dashboard?.rows).filter(row => {
      if(correction&&(correction.error||row.staff_id!==correction.staff))return false;
      if (status !== 'all' && !(status === 'skip' ? row.has_skipped : row.status === status)) return false;
      if (lowSalary && !row.low_salary) return false;
      return !needle || [row.employee_name, row.employee_code, row.reference, row.department_name]
        .some(value => String(value ?? '').toLocaleLowerCase().includes(needle));
    });
    return grouped ? filtered.sort((left, right) => String(left.employee_name || '').localeCompare(String(right.employee_name || '')) || String(left.application_date || '').localeCompare(String(right.application_date || ''))) : filtered;
  }, [dashboard, search, status, lowSalary, grouped,correction]);
  const displayed = rows.slice((page - 1) * 10, page * 10);
  const totalPages = Math.max(1, Math.ceil(rows.length / 10));
  const currency = dashboard?.currency || dashboard?.summary?.currency || null;
  const summary = dashboard?.summary || {};

  function changeFilter(setter, value) { setter(value); setPage(1); }
  async function task(callback, success) {
    if (inFlight.current) return;
    inFlight.current = true; setBusy(true); setError(''); setNotice('');
    try { const result = await callback(); if (success) setNotice(success); return result; }
    catch (issue) { setError(issue.message); return null; }
    finally { inFlight.current = false; setBusy(false); }
  }
  const reload = () => setRevision(value => value + 1);
  async function openLoan(id) {
    await task(async () => { setDetail(await apiGet(`${api}/${id}`)); setEmiPreview(null); }, null);
  }
  function openModal(kind, record = null) { setForm({}); setError(''); setModal({kind, record}); }
  async function mutate(path, body, success) {
    const result = await task(async () => apiPost(path, body), success);
    if (!result) return;
    setModal(null); reload();
    if (detail?.loan?.id) setDetail(await apiGet(`${api}/${detail.loan.id}`).catch(() => null));
  }
  async function showEmi(record) {
    const result = await task(() => apiGet(`${api}/preview?month=${encodeURIComponent(month)}&staff_id=${encodeURIComponent(record.staff_id)}`));
    if (result) { setEmiPreview({record, ...result}); setModal({kind: 'emi', record}); }
  }
  const report = (kind, format) => task(() => downloadApiFile(
    `${api}/report?kind=${kind}&format=${format}&month=${encodeURIComponent(month)}&all_months=${allMonths ? 1 : 0}`,
    `salary-loan-${kind}-${month}.${format === 'xlsx' ? 'xlsx' : 'pdf'}`
  ));

  async function downloadTemplate() {
    await task(async () => {
      const X = await import('xlsx'), book = X.utils.book_new();
      const sheet = X.utils.aoa_to_sheet([columns]);
      for (const [address, cell] of Object.entries(sheet)) if (!address.startsWith('!')) cell.z = '@';
      X.utils.book_append_sheet(book, sheet, 'Import Loans');
      X.utils.book_append_sheet(book, X.utils.aoa_to_sheet([
        ['employee_code', 'employee_name'],
        ...safeRows(meta?.options?.staff).filter(row => row.employee_code).map(row => [String(row.employee_code), row.label])
      ]), 'Employee Codes');
      X.utils.book_append_sheet(book, X.utils.aoa_to_sheet([
        ['Rule', 'Value'], ['Date format', 'YYYY-MM-DD'], ['Principal', 'Greater than zero'],
        ['Installments', '1 through the saved maximum'], ['start_month', 'Optional; enter YYYY-MM as text; defaults to the application month'], ['Shortfall', 'carry or extend'],
        ['Guarantors', 'Three distinct saved employee codes, excluding the borrower'],
        ['Approval', 'Imported requests remain submitted until separately approved']
      ]), 'Instructions');
      X.writeFile(book, 'salary-loan-import-template.xlsx');
    });
  }
  async function chooseFile(nextFile) {
    setFile(nextFile || null); setImportRows([]); setImportReview(null); setError('');
    if (!nextFile) return;
    await task(async () => {
      if (nextFile.size > 2 * 1024 * 1024) throw Error('Choose a file smaller than 2 MB.');
      const X = await import('xlsx');
      const book = X.read(await nextFile.arrayBuffer(), {type: 'array', cellDates: false});
      if (!book.SheetNames.length) throw Error('Choose an Excel or CSV file with a loan worksheet.');
      const records = X.utils.sheet_to_json(book.Sheets[book.SheetNames[0]], {defval: '', raw: false});
      if (!records.length || records.length > 500) throw Error('Choose 1–500 loan rows.');
      const unknown = Object.keys(records[0]).filter(name => !columns.includes(name));
      if (unknown.length || !requiredColumns.every(name => Object.hasOwn(records[0], name))) throw Error(`Use the template columns exactly. ${unknown.length ? `Unknown: ${unknown.join(', ')}.` : 'Some required columns are missing.'}`);
      setImportRows(records.map(record => Object.fromEntries(columns.map(name => [name, String(record[name] ?? '').trim()]))));
    });
  }
  async function previewImport() {
    const result = await task(() => apiPost(`${api}/import/preview`, {rows: importRows}));
    if (result) setImportReview(result);
  }
  async function applyImport() {
    if (!importReview?.source_hash || safeRows(importReview.issues).length || !importReview.count) return;
    const result = await task(() => apiPost(`${api}/import`, {rows: importRows, source_hash: importReview.source_hash}), 'Reviewed loan requests imported. Approval is still required.');
    if (result) { setModal(null); setFile(null); setImportRows([]); setImportReview(null); reload(); }
  }

  return <section className="sld" aria-busy={busy || loading}>
    {correction&&<p className="sld-notice" role="status">Payroll correction: {meta.options.staff.find(person=>person.id===correction.staff)?.label||'Unavailable employee'} · {correction.month||month}. <button type="button" onClick={()=>setCorrection(null)}>Show all employees</button></p>}
    {!detail && <>
      <div className="sld-toolbar">
        <h2>Salary Loan</h2>
        <div className="sld-toolbar-actions">
          <details><summary><SlidersHorizontal size={16}/>Loan Summary</summary><div className="sld-menu"><button onClick={() => report('summary', 'xlsx')}><FileSpreadsheet size={16}/>Export Excel</button><button onClick={() => report('summary', 'pdf')}><FileText size={16}/>Export PDF</button></div></details>
          <details><summary><CalendarDays size={16}/>Installment Report</summary><div className="sld-menu"><button onClick={() => report('installments', 'xlsx')}><FileSpreadsheet size={16}/>Export Excel</button><button onClick={() => report('installments', 'pdf')}><FileText size={16}/>Export PDF</button></div></details>
          <button onClick={() => task(() => downloadApiFile(`${api}/blank-form?format=pdf`, 'salary-loan-blank-form.pdf'))}><Printer size={16}/>Print Blank Form</button>
          <button disabled={!can('settings')} onClick={onSettings}><Settings size={16}/>Loan settings</button>
          {can('loans', 'create') && <button onClick={() => openModal('import')}><Upload size={16}/>Import Excel</button>}
          {can('loans', 'create') && <button className="sld-primary" onClick={onNew}><Plus size={17}/>New Loan</button>}
        </div>
      </div>
      <div className="sld-filters">
        <label className="sld-search"><Search size={17}/><input aria-label="Search salary loans" placeholder="Name or employee code" value={search} onChange={event => changeFilter(setSearch, event.target.value)}/></label>
        <select aria-label="Loan status" value={status} onChange={event => changeFilter(setStatus, event.target.value)}><option value="all">All</option><option value="draft">Submitted</option><option value="approved">Approved</option><option value="cancelled">Rejected</option><option value="skip">Skip</option><option value="closed">Closed</option></select>
        <button className={lowSalary ? 'sld-filter-active' : ''} aria-pressed={lowSalary} onClick={() => changeFilter(setLowSalary, !lowSalary)}>⚠ Low salary</button>
        <div className="sld-month"><button aria-label="Previous month" onClick={() => {const next = shiftMonth(month, -1); setMonth(next); setMonthInput(next); setAllMonths(false);}}><ChevronLeft size={18}/></button><input type="month" aria-label="Select month" value={monthInput} onChange={event => setMonthInput(event.target.value)}/><button aria-label="Next month" onClick={() => {const next = shiftMonth(month, 1); setMonth(next); setMonthInput(next); setAllMonths(false);}}><ChevronRight size={18}/></button><button className="sld-primary" onClick={() => {if (!/^20\d{2}-(0[1-9]|1[0-2])$/.test(monthInput)) {setError('Choose a valid month.'); return;} setMonth(monthInput); setAllMonths(false);}}>Go</button><button className={allMonths ? 'sld-filter-active' : ''} aria-pressed={allMonths} onClick={() => setAllMonths(!allMonths)}>All mo.</button></div>
        <details className="sld-guide"><summary><Info size={16}/>Guide</summary><div className="sld-guide-body">Submitted loans must be approved before any EMI is included in payroll. Monthly payroll previews show the planned recovery; locking posts the actual cut once. Adjust or defer unlocked installments from the loan schedule.</div></details>
      </div>
      {error && <p role="alert" className="sld-error">{error}</p>}
      {notice && <p role="status" className="sld-notice">{notice}</p>}
      {loading ? <p role="status">Loading salary loans…</p> : <>
        <SalaryLoanSummary summary={summary} rowCount={safeRows(dashboard?.rows).length} currency={currency} onStatusChange={value => changeFilter(setStatus, value)}/>
        {safeRows(dashboard?.rows).some(row => row.currency_unverified) && <p className="sld-hint" role="status">Historical approved loans without a saved currency snapshot are shown without a currency symbol. Review their original approval records before interpreting their amounts.</p>}
        {lowSalary && <p className="sld-hint">Showing loans where recorded payroll could not cover this month’s full EMI. <button onClick={() => changeFilter(setLowSalary, false)}>Clear</button></p>}
        <div className="sld-register">
          <div className="sld-view-switch"><button className={!grouped ? 'active' : ''} onClick={() => setGrouped(false)}>☷ All loans</button><button className={grouped ? 'active' : ''} onClick={() => setGrouped(true)}>♧ By employee</button></div>
          <div className="sld-scroll"><table><thead><tr><th>Date</th><th>Employee</th><th>Loan</th><th>Plan EMI</th><th>EMI due <small>{allMonths ? 'selected period' : monthLabel(month)}</small></th><th>Cut <small>from salary</small></th><th>Pending</th><th>Status</th><th>Actions</th></tr></thead><tbody>
            {!displayed.length ? <tr><td colSpan="9" className="sld-empty">{lowSalary ? 'No low-salary EMI shortfall loans for this filter.' : 'No saved salary loans for this filter.'}</td></tr> : displayed.map((row, index) => <React.Fragment key={row.id}>
              {grouped && (index === 0 || displayed[index - 1].staff_id !== row.staff_id) && <tr className="sld-group"><td colSpan="9">{dash(row.employee_name)} · {dash(row.employee_code)}</td></tr>}
              <tr><td>{dayLabel(row.application_date)}</td><td><button className="sld-link" onClick={() => openLoan(row.id)}><strong>{dash(row.employee_name)}</strong></button><small>{dash(row.employee_code)} · {dash(row.department_name)}</small></td><td><strong>{amount(row.principal, row.currency)}</strong></td><td>{amount(row.plan_emi, row.currency)}<small>Plan {dash(row.installments)} mo.</small></td><td>{amount(row.emi_due, row.currency)}</td><td>{row.cut == null || Number(row.cut) === 0 ? <><span>—</span><small>Not cut yet</small></> : <strong className="sld-green">{amount(row.cut, row.currency)}</strong>}</td><td><strong className="sld-red">{amount(row.pending, row.currency)}</strong><small>Done {dash(row.done_count)} / {dash(row.schedule_count)}</small></td><td><span className={`sld-status sld-status-${row.status}`}>{labelStatus(row.status)}</span></td><td><div className="sld-row-actions"><button aria-label={`View ${row.employee_name} loan`} title="View" onClick={() => openLoan(row.id)}><Eye size={16}/></button>{row.status === 'approved' && can('salary', 'view') && <button aria-label={`Manage EMI for ${row.employee_name}`} title="Manage EMI" onClick={() => showEmi(row)}><HandCoins size={16}/></button>}<details><summary aria-label={`Actions for ${row.employee_name}`}>⋮</summary><div className="sld-menu"><button onClick={() => openLoan(row.id)}>View</button>{row.status === 'approved' && can('salary', 'view') && <button onClick={() => showEmi(row)}>Manage EMI</button>}</div></details></div></td></tr>
            </React.Fragment>)}
          </tbody></table></div>
          <footer><span>Showing {rows.length ? (page - 1) * 10 + 1 : 0} to {Math.min(page * 10, rows.length)} of {rows.length} salary loans</span><div><button disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button><strong>{page}</strong><button disabled={page >= totalPages} onClick={() => setPage(page + 1)}>Next</button></div></footer>
        </div>
      </>}
    </>}

    {detail && <>
      <div className="sld-toolbar"><div><button className="sld-back" onClick={() => {setDetail(null); setEmiPreview(null);}}>← Back to list</button><h2>Salary Loan</h2></div><button onClick={() => task(() => downloadApiFile(`${api}/blank-form?format=pdf`, 'salary-loan-blank-form.pdf'))}><Printer size={16}/>Print Blank Form</button></div>
      {error && <p role="alert" className="sld-error">{error}</p>}
      {notice && <p role="status" className="sld-notice">{notice}</p>}
      <article className="sld-detail">
        <header><div><h3>{dash(detail.loan.employee_name)} <span className={`sld-status sld-status-${detail.loan.status}`}>{labelStatus(detail.loan.status)}</span></h3><p>{dash(detail.loan.employee_code)} · {dash(detail.loan.department_name)}</p></div><div>{detail.loan.status === 'draft' && can('approvals', 'edit') && <><button className="sld-danger-outline" onClick={() => openModal('reject', detail.loan)}>Reject</button><button className="sld-primary" onClick={() => openModal('approve', detail.loan)}>Approve</button></>}{detail.loan.status === 'cancelled' && can('loans', 'create') && <button className="sld-primary" onClick={() => onResubmit?.({loan:detail.loan,guarantors:detail.guarantors})}>Edit &amp; resubmit</button>}{detail.loan.currency_unverified && can('approvals', 'edit') && <button onClick={() => openModal('reconcile', detail.loan)}>Verify historical currency</button>}{detail.loan.status === 'approved' && <>{can('salary', 'view') && <button onClick={() => showEmi(detail.loan)}>Manage EMI</button>}{can('loans', 'edit') && <button onClick={() => openModal('repay', detail.loan)}>Record received repayment</button>}</>}</div></header>
        {detail.loan.status === 'draft' && <p className="sld-hint">Waiting for approval. After approval, EMIs are calculated in salary payroll.</p>}
        {detail.loan.currency_unverified && <p className="sld-hint" role="status">Historical loan currency was not saved at approval. Amounts below omit a currency symbol, and future EMI deductions pause until an approver verifies the original record.</p>}
        <div className="sld-detail-metrics"><SummaryCard label="Loan" value={amount(detail.loan.principal, detail.loan.currency)}/><SummaryCard label="Original plan" value={`${dash(detail.loan.installments)} mo. × ${amount(detail.loan.plan_emi ?? (Number(detail.loan.installments) ? Number(detail.loan.principal) / Number(detail.loan.installments) : null), detail.loan.currency)}`}/><SummaryCard label="Recovered (payroll and recorded)" value={amount(detail.loan.recovered, detail.loan.currency)} tone="sld-green"/><SummaryCard label="Pending balance" value={amount(Number(detail.loan.principal) - Number(detail.loan.recovered), detail.loan.currency)} tone="sld-red"/></div>
        <div className="sld-detail-columns"><section><h4>Loan Details</h4><dl><dt>Application</dt><dd>{dayLabel(detail.loan.application_date)}</dd><dt>Approved on</dt><dd>{dayLabel(detail.loan.approved_at)}</dd><dt>EMI starts</dt><dd>{monthLabel(detail.loan.start_month)}</dd><dt>If EMI &gt; salary</dt><dd>{detail.loan.shortfall === 'extend' ? 'Create new month' : 'Add to next EMI'}</dd><dt>Purpose</dt><dd>{dash(detail.loan.purpose)}</dd><dt>Remarks</dt><dd>{dash(detail.loan.remarks)}</dd></dl></section><section><h4>Guarantors</h4><table><thead><tr><th>#</th><th>Name</th><th>Dept</th></tr></thead><tbody>{safeRows(detail.guarantors).map((person, index) => <tr key={`${person.staff_id || person.name}-${index}`}><td>{index + 1}</td><td>{dash(person.name)}</td><td>{dash(person.department)}</td></tr>)}</tbody></table></section></div>
        {detail.loan.status !== 'draft' && <section className="sld-schedule"><h4>EMI Schedule &amp; Skip</h4><p>{safeRows(detail.installments).length} scheduled installments · Changes allowed only before payroll is locked.</p><div className="sld-scroll"><table><thead><tr><th>#</th><th>Month</th><th>EMI due</th><th>Cut</th><th>Status</th><th>Actions</th></tr></thead><tbody>{safeRows(detail.installments).map((item, index) => {
          const recordedCut = item.cut ?? item.recovered;
          return <tr key={item.month}><td>{index + 1}</td><td>{monthLabel(item.month)}</td><td>{amount(item.amount, detail.loan.currency)}</td><td>{amount(recordedCut, detail.loan.currency)}</td><td>{item.skipped ? 'Skipped' : item.status ? dash(item.status) : 'Scheduled'}</td><td><div className="sld-row-actions">{detail.loan.status === 'approved' && can('loans', 'edit') && !item.skipped && <><button onClick={() => openModal('adjust', item)}>Adjust EMI</button><button onClick={() => openModal('skip', item)}>Skip</button></>}</div></td></tr>;
        })}</tbody></table></div><p className="sld-hint">When salary cannot cover an EMI, payroll recovers only the available amount and carries or extends the shortfall according to this loan’s saved choice.</p></section>}
        <section className="sld-schedule"><h4>Recorded recoveries</h4><div className="sld-scroll"><table><thead><tr><th>Date</th><th>Amount</th><th>Reference</th><th>Payroll entry</th></tr></thead><tbody>{safeRows(detail.repayments).length ? detail.repayments.map(item => <tr key={item.id}><td>{dayLabel(item.paid_on)}</td><td>{amount(item.amount, detail.loan.currency)}</td><td>{dash(item.reference)}</td><td>{item.entry_id ? 'Payroll' : 'External'}</td></tr>) : <tr><td colSpan="4">No recorded recoveries</td></tr>}</tbody></table></div></section>
      </article>
    </>}

    {modal?.kind === 'import' && <Dialog title="Import Salary Loans" close={() => setModal(null)} busy={busy}>
      <p>Download the template, use saved employee codes, then preview all rows. Every imported request remains submitted until it is approved.</p>
      <div className="sld-import-actions"><button onClick={downloadTemplate} disabled={busy}><Download size={16}/>Download Template</button><label>Choose Excel or CSV<input type="file" accept=".xlsx,.csv" disabled={busy} onChange={event => chooseFile(event.target.files?.[0])}/></label></div>
      <details><summary>Import rules</summary><ul><li>Use dates in YYYY-MM-DD format and a positive amount.</li><li>Use three different saved guarantor codes, excluding the applicant.</li><li>Duplicate or invalid rows block the whole import.</li><li>Import does not approve a loan or disburse funds.</li></ul></details>
      {file && <p>{file.name} · {importRows.length} rows loaded</p>}
      {error && <p role="alert" className="sld-error">{error}</p>}
      {importReview && <><p role="status">{importReview.count || 0} valid rows</p>{safeRows(importReview.issues).length > 0 && <ul className="sld-import-errors">{importReview.issues.map((issue, index) => <li key={index}>Row {dash(issue.row ?? issue.index)}: {dash(issue.error ?? issue.message)}</li>)}</ul>}</>}
      <div className="sld-import-actions"><button disabled={busy || !importRows.length} onClick={previewImport}>Preview</button><button className="sld-primary" disabled={busy || !importReview?.source_hash || safeRows(importReview?.issues).length > 0 || !importReview?.count} onClick={applyImport}>Import {importReview?.count || 0} valid rows</button></div>
    </Dialog>}
    {modal?.kind === 'emi' && emiPreview && <Dialog title="Manage EMI — payroll recovery" close={() => {setModal(null); setEmiPreview(null);}} busy={busy}>
      <p>{dash(modal.record?.employee_name)} · {monthLabel(month)}</p>
      <div className="sld-detail-metrics"><SummaryCard label="Salary before loan" value={amount(emiPreview.salary_before_loan, currency)}/><SummaryCard label="Take-home" value={amount(emiPreview.take_home, currency)}/><SummaryCard label="Total EMI due" value={amount(emiPreview.total_due, currency)}/><SummaryCard label="Shortfall" value={amount(emiPreview.shortfall, currency)} tone="sld-red"/></div>
      {emiPreview.issue && <p role="alert" className="sld-error">{emiPreview.issue}</p>}
      {safeRows(emiPreview.issues).map((issue, index) => <p role="alert" className="sld-error" key={index}>{typeof issue === 'string' ? issue : dash(issue.message ?? issue.error)}</p>)}
      <div className="sld-scroll"><table><thead><tr><th>Loan</th><th>This month due</th><th>Will cut</th><th>Shortfall</th><th>Action</th></tr></thead><tbody>{safeRows(emiPreview.recovery).map(item => <tr key={item.loan_id}><td>{dash(item.reference)}</td><td>{amount(item.due, currency)}</td><td className="sld-green">{amount(item.amount, currency)}</td><td className="sld-red">{amount(item.shortfall, currency)}</td><td><button onClick={() => {setModal(null); openLoan(item.loan_id);}}>View EMI</button></td></tr>)}</tbody></table></div>
      <p className="sld-hint">This is a preview. The actual recovery posts only when the reviewed payroll is locked.</p>
    </Dialog>}
    {modal?.kind === 'approve' && <Dialog title="Approve loan?" close={() => setModal(null)} busy={busy} submitLabel="Approve" submit={() => mutate(`${api}/${modal.record.id}/approve`, {}, 'Loan approved. EMI schedule saved for payroll.')}><p>Approve {amount(modal.record.principal, currency)} for {dash(modal.record.employee_name)}? EMI will be included in the next eligible payroll preview.</p>{error && <p role="alert" className="sld-error">{error}</p>}</Dialog>}
    {modal?.kind === 'reconcile' && <Dialog title="Verify historical loan currency" close={() => setModal(null)} busy={busy} submitLabel="Verify currency" submit={() => mutate(`${api}/${modal.record.id}/reconcile-currency`, form, 'Historical loan currency verified with an audit record.')}><p>Check the original signed loan approval and existing repayment records. This decision determines the currency used for future EMI deductions and is saved in the audit log.</p><label>Saved policy and currency<select required value={form.policy_id || ''} onChange={event => setForm({...form, policy_id: event.target.value})}><option value="">Choose policy</option>{safeRows(meta?.policies).filter(policy => policy.effective_from <= modal.record.start_month).map(policy => <option key={policy.id} value={policy.id}>{policy.currency} · {policy.title} · {monthLabel(policy.effective_from)}</option>)}</select></label><label>Original approval evidence<input required minLength="10" maxLength="500" value={form.evidence || ''} onChange={event => setForm({...form, evidence: event.target.value})} placeholder="Record number, signed document, or audit reference"/></label>{error && <p role="alert" className="sld-error">{error}</p>}</Dialog>}
    {modal?.kind === 'reject' && <Dialog title="Reject loan?" close={() => setModal(null)} busy={busy} submitLabel="Reject" danger submit={() => {if (String(form.reason || '').trim().length < 3) {setError('Enter a rejection reason of at least 3 characters.'); return;} mutate(`${api}/${modal.record.id}/reject`, {reason: form.reason.trim()}, 'Loan request rejected.');}}><p>Reject the submitted request for {dash(modal.record.employee_name)}. No EMI will be scheduled.</p><label>Reason<input required minLength="3" maxLength="500" value={form.reason || ''} onChange={event => setForm({...form, reason: event.target.value})}/></label>{error && <p role="alert" className="sld-error">{error}</p>}</Dialog>}
    {modal?.kind === 'skip' && <Dialog title="Skip EMI month?" close={() => setModal(null)} busy={busy} submitLabel="Skip month" submit={() => mutate(`${api}/${detail.loan.id}/installment`, {month: modal.record.month, action: 'skip'}, 'Installment deferred to the next available month.')}><p>Skip {monthLabel(modal.record.month)}? This shifts the remaining unpaid schedule forward. A locked payroll month cannot be changed.</p>{error && <p role="alert" className="sld-error">{error}</p>}</Dialog>}
    {modal?.kind === 'adjust' && <Dialog title="Adjust EMI" close={() => setModal(null)} busy={busy} submitLabel="Save adjustment" submit={() => mutate(`${api}/${detail.loan.id}/installment`, {month: modal.record.month, action: 'adjust', amount: form.amount}, 'Installment adjusted; the remaining balance stays in the schedule.')}><p>{monthLabel(modal.record.month)} · Current EMI {amount(modal.record.amount, currency)}</p><label>New EMI amount<input type="number" required min="0.01" step="0.01" value={form.amount || ''} onChange={event => setForm({...form, amount: event.target.value})}/></label>{error && <p role="alert" className="sld-error">{error}</p>}</Dialog>}
    {modal?.kind === 'repay' && <Dialog title="Record received repayment" close={() => setModal(null)} busy={busy} submitLabel="Save record" submit={() => mutate(`${api}/${detail.loan.id}/repay`, form, 'External loan repayment recorded.')}><p>Record only funds already received outside this application. This action does not initiate a transfer.</p><label>Actual date<input type="date" required value={form.paid_on || ''} onChange={event => setForm({...form, paid_on: event.target.value})}/></label><label>Amount<input type="number" required min="0.01" max={Number(detail.loan.principal) - Number(detail.loan.recovered)} step="0.01" value={form.amount || ''} onChange={event => setForm({...form, amount: event.target.value})}/></label><label>External reference<input required maxLength="160" value={form.reference || ''} onChange={event => setForm({...form, reference: event.target.value})}/></label>{error && <p role="alert" className="sld-error">{error}</p>}</Dialog>}
  </section>;
}
