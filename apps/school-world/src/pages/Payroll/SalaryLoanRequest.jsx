import React, {useRef, useState} from 'react';

const presets = Array.from({length: 12}, (_, index) => index + 1);
const blankGuarantor = {manual: false, staffId: '', name: '', code: '', department: ''};

function localDate() {
  const date = new Date();
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 10);
}

function EmployeePicker({label, value, update, employees, placeholder}) {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const selected = employees.find(employee => employee.id === value);
  const search = query.trim().toLocaleLowerCase();
  const matches = employees.filter(employee =>
    [employee.label, employee.employee_code].some(text => text?.toLocaleLowerCase().includes(search))
  );
  return <div className="pr-loan-picker" onBlur={event => {
    if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
  }} onKeyDown={event => {
    if (event.key === 'Escape') {
      event.currentTarget.querySelector('button')?.focus();
      setOpen(false);
    }
  }}>
    <button type="button" className="pr-loan-picker-button" aria-label={label}
      aria-expanded={open} onClick={() => {setQuery('');setOpen(!open);}}>
      {selected?.label || placeholder}<span aria-hidden="true">⌄</span>
    </button>
    {open && <div className="pr-loan-picker-menu">
      <input autoFocus type="search" aria-label={'Search ' + label.toLowerCase()}
        placeholder="Search employee..." value={query} onChange={event => setQuery(event.target.value)}/>
      <ul>
        {matches.map(employee => <li key={employee.id}>
          <button type="button" aria-pressed={employee.id === value} onClick={event => {
            event.currentTarget.closest('.pr-loan-picker').querySelector('button').focus();
            update(employee.id);
            setOpen(false);
          }}>{employee.label}{employee.employee_code && <small>{employee.employee_code}</small>}</button>
        </li>)}
        {!matches.length && <li className="pr-loan-no-match">No employees found.</li>}
      </ul>
    </div>}
  </div>;
}

export default function SalaryLoanRequest({meta, busy: parentBusy, error, close, save, record = null, savedGuarantors = [], resubmitting = false}) {
  const [submitting, setSubmitting] = useState(false);
  const inFlight = useRef(false);
  const busy = parentBusy || submitting;
  const [data, setData] = useState(() => {
    const applicationDate = record?.application_date?.slice(0, 10) || localDate();
    const remarks = String(record?.remarks || '').split(/\r?\n/).filter(line => !/^Rejected:\s*/i.test(line)).join('\n').trim();
    return {staff_id:record?.staff_id||'',application_date:applicationDate,start_month:record?.start_month?.slice(0,7)||applicationDate.slice(0,7),principal:record?.principal??'',purpose:record?.purpose||'',shortfall:record?.shortfall||'carry',remarks};
  });
  const [months, setMonths] = useState(record?.installments||3);
  const [custom, setCustom] = useState((record?.installments||3)>12);
  const [guarantors, setGuarantors] = useState(() => savedGuarantors.length===3?savedGuarantors.map(person=>person.staff_id?{...blankGuarantor,staffId:person.staff_id}:{manual:true,staffId:'',name:person.name||'',code:person.employee_code||'',department:person.department||''}):Array.from({length: 3}, () => ({...blankGuarantor})));
  const [validation, setValidation] = useState('');
  const [dismissedError, setDismissedError] = useState(false);
  const staff = meta.options.staff.filter(employee => employee.is_active !== false);
  const maximum = meta.forms.loans.fields.find(field => field.name === 'installments').max;
  const set = (key, value) => {setValidation('');setDismissedError(true);setData(previous => ({...previous, [key]: value}));};
  const changeMonths = value => {setValidation('');setDismissedError(true);setMonths(value);};
  const updateGuarantor = (index, update) => {setValidation('');setDismissedError(true);setGuarantors(previous =>
    previous.map((guarantor, position) => position === index ? {...guarantor, ...update} : guarantor)
  );};

  async function submit(event) {
    event.preventDefault();
    if (busy || inFlight.current) return;
    if (!data.staff_id || guarantors.some(entry => !entry.manual && !entry.staffId)) {
      setValidation('Select an employee and provide all three guarantors.');
      return;
    }
    if (!data.purpose.trim()) {
      setValidation('Enter the purpose of the loan.');
      return;
    }
    if (!Number.isFinite(Number(data.principal)) || Number(data.principal) <= 0 ||
        !Number.isInteger(Number(months)) || Number(months) < 1 || Number(months) > maximum) {
      setValidation('Enter a positive loan amount and a valid number of installment months.');
      return;
    }
    if (!/^20\d{2}-(0[1-9]|1[0-2])$/.test(data.start_month) || data.start_month < data.application_date.slice(0, 7)) {
      setValidation('Choose an EMI start month on or after the application month.');
      return;
    }
    const normalise = value => String(value || '').trim().toLocaleLowerCase();
    const identities = [staff.find(employee => employee.id === data.staff_id),
      ...guarantors.filter(entry => !entry.manual).map(entry => staff.find(employee => employee.id === entry.staffId))]
      .filter(Boolean).map(employee => ({name: normalise(employee.label), code: normalise(employee.employee_code)}));
    for (const entry of guarantors.filter(entry => entry.manual)) {
      const name = normalise(entry.name), code = normalise(entry.code);
      if (!name || identities.some(previous => previous.name === name || code && previous.code === code)) {
        setValidation('Provide three different guarantors, excluding the applicant. Enter a name for each manual guarantor.');
        return;
      }
      identities.push({name, code});
    }
    setValidation('');setDismissedError(false);
    inFlight.current = true;
    setSubmitting(true);
    try { await save({
      ...data,
      purpose: data.purpose.trim(),
      installments: Number(months),
      guarantors: guarantors.map(entry => entry.manual
        ? {name: entry.name.trim(), code: entry.code.trim(), department: entry.department.trim()}
        : entry.staffId),
    }); } catch (issue) {
      setValidation(issue.message);
    } finally {
      inFlight.current = false;
      setSubmitting(false);
    }
  }

  return <section className="payroll pr-loan-page" aria-busy={busy}>
    <nav className="pr-loan-breadcrumb" aria-label="Salary Loan breadcrumb">
      <button type="button" onClick={close} disabled={busy}>Salary Loan</button><span aria-hidden="true">›</span>
      <strong aria-current="page">{resubmitting ? 'Edit & resubmit' : 'New Loan'}</strong>
    </nav>
    <h1>{resubmitting ? 'Edit & Resubmit Salary Loan' : 'New Salary Loan'}</h1>
    <form className="pr-loan-card" onSubmit={submit}>
      <header className="pr-loan-header">
        <div><h2>{resubmitting ? 'Rejected Loan Request' : 'Loan Request'}</h2><p>{resubmitting ? 'Review and correct the request, then submit it again for approval.' : 'Select employee, amount, EMI months and 3 guarantors'}</p></div>
        <details className="pr-loan-guide"><summary>ⓘ Guide</summary>
          <p>Approve the loan to schedule EMIs in payroll. When salary is below the EMI, the balance carries to the next EMI or a new month. Use the schedule to adjust or skip an installment.</p>
        </details>
      </header>
      <div className="pr-loan-fields">
        <div className="pr-loan-grid">
          <div><span className="pr-loan-label">Employee</span>
            <EmployeePicker label="Employee" value={data.staff_id} employees={staff}
              placeholder="Select employee..." update={staffId => {
                set('staff_id', staffId);
                setGuarantors(previous => previous.map(entry => entry.staffId === staffId
                  ? {...entry, staffId: ''} : entry));
              }}/>
          </div>
          <label>Application Date<input type="date" required value={data.application_date}
            onChange={event => {setValidation('');setDismissedError(true);setData(previous=>{const application_date=event.target.value,start_month=previous.start_month<event.target.value.slice(0,7)?event.target.value.slice(0,7):previous.start_month;return {...previous,application_date,start_month};});}}/></label>
          <label>EMI Start Month<input type="month" required min={data.application_date.slice(0,7)} value={data.start_month}
            onChange={event => set('start_month', event.target.value)}/><small>Choose an open payroll month on or after the application month.</small></label>
          <label>Loan Amount<input type="number" required min="0.01" step="0.01" value={data.principal}
            onChange={event => set('principal', event.target.value)}/></label>
          <label><span>Purpose <span className="pr-loan-required">*</span></span>
            <input required maxLength={160} placeholder="e.g. personal, medical" value={data.purpose}
              onChange={event => set('purpose', event.target.value)}/></label>
        </div>
        <fieldset className="pr-loan-installments"><legend>Installment months</legend>
          <div className="pr-loan-months">
            {presets.map(count => <button key={count} type="button" aria-pressed={!custom && months === count}
              onClick={() => {changeMonths(count);setCustom(false);}}>{count}</button>)}
            <button type="button" aria-pressed={custom} onClick={() => {changeMonths(13);setCustom(true);}}>More</button>
          </div>
          {custom && <label className="pr-loan-custom">Custom installment months
            <input type="number" min="13" max={maximum} required value={months}
              onChange={event => changeMonths(event.target.value)}/>
            <small>Up to {maximum} months</small>
          </label>}
        </fieldset>
        <label>If EMI &gt; salary
          <select value={data.shortfall} onChange={event => set('shortfall', event.target.value)}>
            <option value="carry">Add to next EMI</option>
            <option value="extend">Create new month</option>
          </select>
          <small>Only for this loan — if salary is less than EMI.</small>
        </label>
        <label><span>Remarks <small>(optional)</small></span>
          <textarea rows={3} maxLength={500} value={data.remarks}
            onChange={event => set('remarks', event.target.value)}/>
        </label>
        <fieldset className="pr-loan-surety">
          <legend>Guarantors (Surety)</legend>
          <p>3 different employees — applicant cannot be guarantor</p>
          <div className="pr-loan-guarantors">
            {guarantors.map((entry, index) => {
              const label = 'Guarantor ' + (index + 1);
              const available = staff.filter(employee => employee.id !== data.staff_id &&
                !guarantors.some((choice, position) => position !== index && choice.staffId === employee.id));
              return <div key={label} className="pr-loan-guarantor">
                <div><strong>{label}</strong><button type="button"
                  onClick={() => updateGuarantor(index, {...blankGuarantor, manual: !entry.manual})}>
                  {entry.manual ? 'Search' : 'Manual'}
                </button></div>
                {entry.manual ? <div className="pr-loan-manual">
                  <input aria-label={label + ' name'} placeholder="Name" required maxLength={160}
                    value={entry.name} onChange={event => updateGuarantor(index, {name: event.target.value})}/>
                  <input aria-label={label + ' code'} placeholder="Code" maxLength={80}
                    value={entry.code} onChange={event => updateGuarantor(index, {code: event.target.value})}/>
                  <input aria-label={label + ' department'} placeholder="Dept" maxLength={160}
                    value={entry.department} onChange={event => updateGuarantor(index, {department: event.target.value})}/>
                </div> : <>
                  <EmployeePicker label={label} value={entry.staffId} employees={available}
                    placeholder="Search employee..." update={staffId => updateGuarantor(index, {staffId})}/>
                  <small>Pick employee from list</small>
                </>}
              </div>;
            })}
          </div>
        </fieldset>
        {(validation || error&&!dismissedError) && <p role="alert" className="pr-error">{validation || error}</p>}
      </div>
      <footer><button type="button" onClick={close} disabled={busy}>Cancel</button>
        <button type="submit" className="pr-loan-submit" disabled={busy}>{busy ? (resubmitting?'Resubmitting…':'Submitting…') : (resubmitting?'Resubmit for approval':'Submit')}</button>
      </footer>
    </form>
  </section>;
}
