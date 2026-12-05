import {componentDisplayName} from './componentNames.js';
import React,{useEffect,useRef,useState} from 'react';
import {convertSalaryFrequency} from './salaryFrequency.js';
import {TrendingUp,History,ChevronLeft,ChevronRight} from 'lucide-react';
import {apiPost} from './payrollApi.js';
import {Field} from './PayrollOperations.jsx';
import {Dialog,amount,endpoint,today,salaryDate} from './PayrollModule.jsx';
import './salaryDetails.css';
import { appLocale, currencyCode, currencySymbol } from "../../school-locale.js";

const salaryAmount=(value,currency)=>value==null?'—':new Intl.NumberFormat(appLocale(),{style:'currency',currency:currency||currencyCode(),minimumFractionDigits:0,maximumFractionDigits:2}).format(Number(value));
const shortName=employee=>(employee?.name||employee?.employee_name||'').trim().split(/\s+/)[0];
const bases={calendar:'Calendar Month Days',standard:'Branch Standard Days',working:'Working Days'};
const moneyInput=currency=>currency===currencyCode()?`${currencySymbol()}`:currency;
export function SalaryDeductionBreakdown({preview,currency}){
 const lines=preview.locked_payroll?preview.estimated_deduction_lines||[]:[...(preview.lines||[]).filter(line=>line.type==='deduction'),...(preview.estimated_deduction_lines||[])];
 return lines.length>0?<div className="sw-salary-deductions"><h3>{preview.locked_payroll?'Locked payroll · saved deductions':'Employee deductions · full-month estimate'}</h3><dl>{lines.map(line=><div key={line.key}><dt><span className="sw-salary-sign">− </span>{componentDisplayName(line)}</dt><dd>− {salaryAmount(line.amount,currency)}</dd></div>)}</dl></div>:null;
}

export function SalaryComparison({employee,preview,currency,date}){
 const currentGross=employee.monthly_gross??(employee.frequency==='day'?null:employee.gross),currentCtc=employee.monthly_ctc??(employee.frequency==='day'?null:employee.ctc);
 return <div className="mh-salary-comparison">
  <div><small>CURRENT SALARY {employee.revision_id&&<span className="mh-badge green">Active</span>}</small><p>Gross<strong>{salaryAmount(currentGross,currency)}</strong></p><p>Agreed CTC<strong>{salaryAmount(currentCtc,currency)}</strong></p><small>Effective · {salaryDate(employee.effective_from)}</small></div>
  <div className="draft"><small>DRAFT PREVIEW <span className="mh-badge">Draft</span></small><p>Gross<strong>{salaryAmount(preview?.monthly_gross??(preview?.frequency==='day'?null:preview?.gross),currency)}</strong></p><p>Agreed CTC<strong>{salaryAmount(preview?.monthly_ctc??(preview?.frequency==='day'?null:preview?.ctc),currency)}</strong></p><small>Effective · {salaryDate(date)}</small></div>
 </div>;
}

function ChoiceButtons({label,options,value,onChange,disabled=false}){
 return <div><h3>{label}</h3><div className="mh-segments">{options.map(([key,text])=>
  <button type="button" aria-pressed={value===key} disabled={disabled&&value!==key} className={value===key?'active':''} key={key} onClick={()=>onChange(key)}>{text}</button>)}</div></div>;
}

function SalaryInputs({values,setValue,computed,currency,law=false,frequencyReady=true,frequencyNote=''}){
 const prefix=law?'Law ':'',period=values.frequency==='day'?'Daily':'Monthly';
 const entered=values.type==='ctc'?'CTC':'Gross',auto=values.type==='ctc'?'Gross':'CTC';
 return <>
  <div className="mh-two-column">
   <ChoiceButtons label="Salary Type" options={[['ctc','CTC'],['gross','Gross']]} value={values.type} onChange={value=>setValue('type',value)}/>
   <div><ChoiceButtons label="Frequency" options={[['day','Day'],['month','Month']]} value={values.frequency} disabled={Number(values.amount)>0&&!frequencyReady} onChange={value=>setValue('frequency',value)}/>
    {Number(values.amount)>0&&!frequencyReady&&<p className="mh-muted" role="status">Wait for the current salary preview and saved salary-day basis before changing frequency.</p>}
    {frequencyNote&&<p className="mh-muted" role="status">{frequencyNote}</p>}
    {!law&&<p className="mh-muted">How you enter the amount — not payroll paid days. Paid days use Salary Calculation Basis (Branch Standard / Calendar Month / Working Days) with attendance.</p>}</div>
  </div>
  <div className="mh-two-column sw-salary-inputs">
   <label>{prefix+period+' '+entered}<span className="sw-salary-amount"><span aria-hidden="true">{moneyInput(currency)}</span><input aria-label={prefix+period+' '+entered} required type="number" min="0.01" step="0.01" value={values.amount} onChange={event=>setValue('amount',event.target.value)}/></span></label>
   <label>{prefix+period+' '+auto+' (Auto)'}<output>{salaryAmount(values.type==='ctc'?computed?.gross:computed?.ctc,currency)}</output></label>
  </div>
 </>;
}

export default function SalaryDrawer({employee,employees,meta,task,busy,can,close,change,history,saved,sourceVersion=0}){
 const activeLaw=employee.statutory_basic!=null;
 const [mode,Mode]=useState(activeLaw?'law':'actual');
 const [editActual,EditActual]=useState(!activeLaw);
 const [actual,Actual]=useState({type:employee.input_type||'gross',frequency:employee.frequency||'month',amount:employee.amount??''});
 const [law,Law]=useState({type:employee.law_input_type||'gross',frequency:employee.law_frequency||'month',amount:employee.law_input_amount??employee.statutory_gross??''});
 const [lawChanged,LawChanged]=useState(false);
 const actualFrequency=useRef(null),lawFrequency=useRef(null);
 const [frequencyNotes,FrequencyNotes]=useState({actual:'',law:''});
 const [date,DateValue]=useState(()=>{const requested=employee.correction_effective_from||today();return employee.joining_date>requested?employee.joining_date:requested;});
 const [reason,Reason]=useState(''),[notes,Notes]=useState('');
 const [state,State]=useState(null),[saveError,SaveError]=useState('');
 const [increment,Increment]=useState(employee.increment?{type:'percent',value:''}:null);

 const legacyLaw=mode==='law'&&activeLaw&&employee.law_input_amount==null&&!lawChanged;
 const readyLaw=mode!=='law'||legacyLaw||Number(law.amount)>0;
 const payload={
  staff_id:employee.staff_id,effective_from:date,input_type:actual.type,frequency:actual.frequency,input_amount:actual.amount,
  ...(legacyLaw?{statutory_basic:employee.statutory_basic,statutory_gross:employee.statutory_gross}:mode==='law'&&readyLaw?
    {law_input_type:law.type,law_frequency:law.frequency,law_input_amount:law.amount}:{})
 };
 const requestKey=JSON.stringify(payload);
 const previewKey=sourceVersion+':'+requestKey;
 const validDate=!!date&&(!employee.joining_date||date>=employee.joining_date);
 const canPreview=validDate&&Number(actual.amount)>0&&readyLaw;
 const preview=state?.key===previewKey?state.preview:null;
 const issue=state?.key===previewKey?state.error:null;
 useEffect(()=>{
  if(!canPreview)return;
  let alive=true;
  const timer=setTimeout(()=>{
   apiPost(endpoint+'/salary-preview',JSON.parse(requestKey))
    .then(result=>{if(alive)State({key:previewKey,preview:result});})
    .catch(error=>{if(alive)State({key:previewKey,error:error.message});});
  },300);
  return ()=>{alive=false;clearTimeout(timer);};
 },[canPreview,requestKey,previewKey]);

 const currency=preview?.currency||employee.currency||currencyCode();
 const index=employees.findIndex(e=>e.staff_id===employee.staff_id);
 const lines=preview?.lines||[];
 const earnings=lines.filter(line=>line.type==='earning');
 const estimatedDeductions=preview?.estimated_deduction_lines||[];
 const extraLines=preview?.extra_lines||[];
 const employerCosts=lines.filter(line=>line.type==='employer');
 const frequencyReady=Number.isInteger(preview?.comparison_days)&&preview.comparison_days>0;
 const updateSalary=(kind,key,value)=>{
  const values=kind==='actual'?actual:law,set=kind==='actual'?Actual:Law,anchor=kind==='actual'?actualFrequency:lawFrequency;
  if(key==='frequency'){
   const result=convertSalaryFrequency(values,value,preview?.comparison_days,anchor.current,`${date}:${sourceVersion}:${preview?.policy_id}:${values.type}`);
   FrequencyNotes(notes=>({...notes,[kind]:result.error||(result.rounded?'Daily rate rounded to two decimals. Review the recalculated monthly equivalent before saving.':'')}));
   if(result.error)return;
   anchor.current=result.anchor;set(result.values);
  }else{anchor.current=null;FrequencyNotes(notes=>({...notes,[kind]:''}));set(previous=>({...previous,[key]:value}));}
  if(kind==='law')LawChanged(true);
 };
 const setActual=(key,value)=>updateSalary('actual',key,value);
 const setLaw=(key,value)=>updateSalary('law',key,value);
 const chooseMode=value=>{Mode(value);EditActual(value==='actual'||!Number(actual.amount));SaveError('');};
 const navigation=<div className="mh-employee-nav">
  <button type="button" disabled={index<=0||busy} aria-label="Previous employee" onClick={()=>change(employees[index-1])}><ChevronLeft size={14}/>{shortName(employees[index-1])||'Previous'}</button>
  <span aria-label="Employee position">{index+1} / {employees.length}</span>
  <button type="button" disabled={index<0||index>=employees.length-1||busy} aria-label="Next employee" onClick={()=>change(employees[index+1])}>{shortName(employees[index+1])||'Next'}<ChevronRight size={14}/></button>
 </div>;
 const applyIncrement=()=>task(async()=>{
  const result=await apiPost(endpoint+'/increments/preview',{staff_ids:[employee.staff_id],effective_from:date,type:increment.type,value:increment.value});
  Actual({type:'ctc',frequency:'month',amount:result.rows[0].new_ctc});
  actualFrequency.current=null;FrequencyNotes(notes=>({...notes,actual:''}));
  Reason(previous=>previous||'Salary increment');Increment(null);EditActual(true);
 });
 const save=()=>task(async()=>{
  SaveError('');
  try {
   await apiPost(endpoint+'/records/revisions',{...payload,reason:reason.trim()||'Salary revision',notes});
   saved();
  } catch(error) {
   SaveError(error.message);
   throw error;
  }
 },'Salary revision saved.');

 return <Dialog drawer className="sw-salary-drawer" headerActions={navigation} title="Salary Details" subtitle={(employee.name||employee.employee_name)+(employee.employee_code?' #'+employee.employee_code:'')} close={close} footer={<>
  <button disabled={busy||!can('increments')} onClick={()=>Increment({type:'percent',value:''})}><TrendingUp size={14}/>Add Increment</button>
  <button disabled={busy} onClick={()=>history(employee)}><History size={14}/>View Full History</button>
  <span/><button onClick={close}>Close</button><button className="mh-primary" disabled={busy||!preview||!!preview.locked_payroll||!can('salary','create')} onClick={save}>Save Salary Revision</button>
 </>}>
  <section className="mh-form-section sw-salary-mode">
   <div className="sw-salary-mode-heading"><h4>PF / ESIC MODE</h4><span className="mh-badge green">Current: {activeLaw?'As Per Law':'Same as Actual'}</span></div>
   <div className="mh-choice-cards">
    <button aria-pressed={mode==='actual'} className={mode==='actual'?'selected':''} onClick={()=>chooseMode('actual')}><strong>{mode==='actual'?'●':'○'} Same as Actual {mode==='actual'&&!activeLaw&&<span className="mh-badge green">Active</span>}</strong><small>Pay + PF / ESIC = Actual</small></button>
    <button aria-pressed={mode==='law'} className={mode==='law'?'selected':''} onClick={()=>chooseMode('law')}><strong>{mode==='law'?'●':'○'} As Per Law {mode==='law'&&<span className="mh-badge green">{activeLaw?'Active':'Selected'}</span>}</strong><small>Pay = Actual · PF / ESIC = Law base · cut if flags ON</small></button>
   </div>
   {(mode==='law')!==activeLaw&&<p className="mh-muted">Save the salary revision to apply the new rule.</p>}
  </section>
  {editActual&&<>
   <h4>ACTUAL SALARY</h4><SalaryComparison employee={employee} preview={preview} currency={currency} date={date}/>
   <section className="mh-form-section">
    <SalaryInputs values={actual} setValue={setActual} computed={preview} currency={currency} frequencyReady={frequencyReady} frequencyNote={frequencyNotes.actual}/>
    {preview?.comparison_days&&<p className="sw-salary-rate"><strong>{salaryAmount(preview.monthly_gross,currency)} Gross / mo ≈ {salaryAmount(Number(preview.monthly_gross)/preview.comparison_days,currency)} / day</strong> ({preview.comparison_days} days · {bases[preview.basis]}) · CTC {salaryAmount(preview.monthly_ctc,currency)} / mo</p>}
   </section>
  </>}
  {mode==='law'&&<section className="mh-form-section">
   <div className="sw-salary-mode-heading"><h4>LAW — PF / ESIC</h4><button onClick={()=>EditActual(!editActual)}>{editActual?'Hide Actual':'Edit Actual'}</button></div>
   <p className="mh-muted">Enter Law CTC or Gross for PF / ESIC. Actual monthly pay · Gross {salaryAmount(preview?.monthly_gross??employee.monthly_gross??(employee.frequency==='day'?null:employee.gross),currency)} · CTC {salaryAmount(preview?.monthly_ctc??employee.monthly_ctc??(employee.frequency==='day'?null:employee.ctc),currency)}</p>
   <SalaryInputs values={law} setValue={setLaw} computed={preview?.law} currency={currency} law frequencyReady={frequencyReady} frequencyNote={frequencyNotes.law}/>
  </section>}
  {preview&&<section className="sw-salary-calculation" aria-label="Salary calculation">
   <p className="sw-salary-verified" role="status">✓ Salary structure calculated</p>
   <div className="sw-salary-gross" aria-label="Salary breakdown">
    <div className="sw-salary-total-row"><h3>Gross Salary</h3><strong>{salaryAmount(preview.monthly_gross,currency)}</strong></div>
    <div className="sw-salary-equation">
     <span className="sw-salary-equals">=</span>
     <dl>{earnings.map((line,index)=><div key={line.key}><dt>{index>0&&<span className="sw-salary-sign">+ </span>}{componentDisplayName(line)}</dt><dd>{salaryAmount(line.amount,currency)}</dd></div>)}</dl>
    </div>
   </div>
   {employerCosts.length>0&&<div className="sw-salary-employer">
    <div className="sw-salary-total-row"><h3>Employer Cost</h3><strong>+ {salaryAmount(preview.monthly_employer,currency)}</strong></div>
    <dl>{employerCosts.map(line=><div key={line.key}><dt><span className="sw-salary-sign">+ </span>{componentDisplayName(line)}</dt><dd>{salaryAmount(line.amount,currency)}</dd></div>)}</dl>
   </div>}
   {extraLines.length>0&&<div className="sw-salary-total-row sw-salary-base-ctc"><h3>Agreed CTC</h3><strong>{salaryAmount(preview.monthly_ctc,currency)}</strong></div>}
   <p className="sw-salary-formula">Gross = {earnings.map(line=>componentDisplayName(line)).join(' + ')} · Agreed CTC = Gross{employerCosts.map(line=>' + '+componentDisplayName(line)).join('')}</p>
   {extraLines.length>0&&<div className="sw-salary-extras" aria-label="Extra monthly earnings and deductions">
    <h3>Extra earnings / deductions</h3>
    <p>Extra earnings add to this month’s Total CTC. Extra deductions reduce net pay only.</p>
    <dl>{extraLines.map(line=><div key={line.key}><dt><span className="sw-salary-sign">{line.type==='deduction'?'−':'+'} </span>{componentDisplayName(line)}</dt><dd>{line.type==='deduction'?'−':'+'} {salaryAmount(line.amount,currency)}</dd></div>)}</dl>
   </div>}
   <div className="sw-salary-ctc sw-salary-total-row"><h3>Total CTC</h3><strong>{salaryAmount(preview.monthly_ctc_with_extras??preview.monthly_ctc,currency)}</strong></div>
   <SalaryDeductionBreakdown preview={preview} currency={currency}/>
   {!preview.locked_payroll&&preview.tax_policy_revision!=null&&<p className="sw-salary-deduction-note">PT / TDS use the latest saved tax rules for this financial year (revision {preview.tax_policy_revision}). These rules apply to unlocked payroll; locked payroll keeps its saved amounts.</p>}
   {!preview.locked_payroll&&estimatedDeductions.some(line=>line.key==='TDS')&&<p className="sw-salary-deduction-note">Projected TDS annualizes agreed monthly Gross. One-off extra earnings are not included in this tax projection.</p>}
   {preview.deduction_notes?.map(note=><p className="sw-salary-deduction-note" key={note}>{note}</p>)}
   {preview.deduction_issues?.map(issue=><p className="mh-issue" role="alert" key={issue}>{issue}</p>)}
   <div className="sw-salary-ready"><strong>{preview.locked_payroll?'Locked payroll preserved':'✓ Salary structure ready'}</strong><p>{preview.locked_payroll?'The deductions above are recorded payroll amounts. This locked month cannot be changed here. Choose an open effective month for a new salary revision.':'These deductions are estimates. The monthly payroll run applies paid days, overrides and final records. Review and click Save Salary Revision to apply the agreed salary.'}</p></div>
  </section>}
  <section className="mh-form-section">
   <div className="mh-two-column">
    <label>Effective From<input type="date" required min={employee.joining_date||undefined} value={date} onChange={event=>DateValue(event.target.value)}/></label>
    <Field meta={meta} f={{label:'Reason',placeholder:'e.g. Salary correction'}} value={reason} set={Reason}/>
   </div>
   <label>Notes<textarea placeholder="Optional notes" rows={1} maxLength={500} value={notes} onChange={event=>Notes(event.target.value)}/></label>
   {employee.correction_effective_from&&date>employee.correction_effective_from&&<p className="mh-issue" role="status">This revision starts after the displayed salary date ({salaryDate(employee.correction_effective_from)}). It will not cover that earlier date. Choose an effective date covering the payroll period you are correcting.</p>}
   {saveError&&<p className="mh-issue" role="alert">{saveError}</p>}
   {!preview&&<p className="mh-issue" role="status">{issue||(!validDate?'Choose an effective date on or after joining.':!Number(actual.amount)?'Enter the actual salary amount to preview the calculation.':!readyLaw?'Enter the law salary amount to preview the calculation.':'Calculating salary…')}</p>}
  </section>
  {increment&&<section className="mh-form-section"><h3>Add Increment (CTC)</h3><div className="mh-two-column"><label>Type<select value={increment.type} onChange={e=>Increment({...increment,type:e.target.value})}><option value="percent">Percentage</option><option value="fixed">Fixed amount</option></select></label><label>Value<input type="number" min="0" step="0.01" value={increment.value} onChange={e=>Increment({...increment,value:e.target.value})}/></label></div><button disabled={busy||!validDate} onClick={applyIncrement}>Preview increment</button></section>}
 </Dialog>;
}
