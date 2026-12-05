import React,{useEffect,useRef,useState} from 'react';
import {CalendarDays,Check,ChevronRight,History as HistoryIcon,Minus,Plus,Pencil,RefreshCw,Save,Trash2,X} from 'lucide-react';
import {apiDelete,apiGet,apiPatch,apiPost} from './payrollApi.js';
import {componentDisplayName,findComponentByName} from './componentNames.js';
import './earningDeduction.css';
import { appLocale, currencyCode, currencySymbol } from "../../school-locale.js";

const endpoint='/payroll/adjustment-entries';
const localDate=()=>{
 const now=new Date();
 return new Date(now.getTime()-now.getTimezoneOffset()*60000).toISOString().slice(0,10);
};
const newForm=()=>({staff_id:'',month:localDate().slice(0,7),entry_date:localDate(),remarks:'',earning_heading:'Earnings',deduction_heading:'Deductions',lines:[]});
const paise=value=>Math.round((Number(value)||0)*100);
const legacyBasicBase='545565';
const fixedTotal=line=>Math.round(paise(line.rate)*(line.mode==='day'?paise(line.days):100)/100);
const lineTotal=(line,bases)=>{
 if(line.mode!=='percent')return fixedTotal(line);
 if(line.amount!=null&&!line.recalculate_percentage)return paise(line.amount);
 const base=bases?.[line.percentage_base];
 if(base==null)return 0;
 const rate=Math.round(Number(line.percentage||0)*10000);
 if(!Number.isFinite(rate)||rate<0||rate>1000000)return 0;
 return Number((BigInt(paise(base))*BigInt(rate)+500000n)/1000000n);
};
const total=(lines,type,bases)=>lines.filter(line=>line.type===type).reduce((sum,line)=>sum+lineTotal(line,bases),0);
const formatPeriod=(date,options)=>new Intl.DateTimeFormat(appLocale(),{...options,timeZone:'UTC'}).format(new Date(date+'T00:00:00Z'));
const signedMoney=value=>(value>0?'+':value<0?'−':'')+money(Math.abs(value));
const fromEntry=entry=>({...entry,month:entry.month.slice(0,7),lines:entry.lines.map(line=>({...line,legacy:!line.component_id,savedComponent:true}))});
const money=paiseValue=>new Intl.NumberFormat(appLocale(),{style:'currency',currency:currencyCode(),minimumFractionDigits:0,maximumFractionDigits:2}).format(paiseValue/100);

function EntryCard({type,heading,lines,masters,onHeading,onAdd,onChange,onRemove,onCreate,onManage,bases,basesError,locked,recurringIds}){
 const [draft,Draft]=useState(null);
 const earning=type==='earning';
 return <section className={'ed-card ed-'+type}>
  <header>
   <div>
    {draft===null?<div className="ed-inline"><h3>{heading}</h3><button type="button" aria-label={'Edit '+heading+' heading'} onClick={()=>Draft(heading)}><Pencil size={14}/></button></div>:<div className="ed-inline">
     <input aria-label="Section heading" autoFocus maxLength={60} value={draft} onChange={e=>Draft(e.target.value)} onKeyDown={e=>{if(e.key==='Enter')e.preventDefault();if(e.key==='Escape')Draft(null);}}/>
     <button type="button" aria-label="Save heading" disabled={!draft.trim()} onClick={()=>{onHeading(draft.trim());Draft(null);}}><Check size={14}/></button>
     <button type="button" aria-label="Cancel heading" onClick={()=>Draft(null)}><X size={14}/></button>
    </div>}
    <p>{earning?'Select saved earning components':'Select saved deduction components'}</p>
   </div>
   <div className="ed-inline">{onManage&&<button type="button" onClick={onManage}>Manage components</button>}{onCreate&&<button type="button" onClick={onCreate}>Create {earning?'earning':'deduction'} component</button>}<button type="button" className="ed-add" onClick={onAdd} disabled={!masters.some(item=>!lines.some(line=>line.component_id===item.id))}><Plus size={15}/>Add New</button></div>
  </header>
  {!lines.length?<p className="ed-empty">No {earning?'earnings':'deductions'} added yet</p>:<>
   {lines.map((line,index)=><div className="ed-line" key={line.id}>
    <label>{earning?'Earning Component':'Deduction Component'}<select required={!line.legacy} value={line.component_id||''} onChange={e=>{
     const master=masters.find(item=>item.id===e.target.value);
     onChange(line.id,master?{component_id:master.id,name:componentDisplayName(master),legacy:false,savedComponent:false,mode:master.calculation==='percent'?'percent':master.entry_mode||'month',percentage:master.calculation==='percent'?String(Number(master.value)):'',percentage_base:master.base==='gross'?'gross':'basic',rate:master.calculation==='fixed'&&Number(master.value)>0?String(Number(master.value)):''}:{component_id:null,name:'',legacy:false,rate:''});
    }}>
     <option value="">{line.legacy?componentDisplayName(line.name)+' (saved legacy entry)':'Select a saved component'}</option>
     {line.component_id&&!masters.some(item=>item.id===line.component_id)&&<option value={line.component_id}>{componentDisplayName(line.name)} (saved entry)</option>}
     {masters.map(item=><option key={item.id} value={item.id} disabled={lines.some(other=>other.id!==line.id&&other.component_id===item.id)}>{componentDisplayName(item)}</option>)}
    </select></label>
    {recurringIds.has(line.component_id)&&<p className="ed-extra-warning" role="status">{componentDisplayName(line.name)} is already included in this employee’s salary. This entry adds an extra {earning?'earning':'deduction'} of {money(lineTotal(line,bases))} for this month.</p>}
    <fieldset><legend>{earning?'Calculation':'How to enter?'}</legend><div className="ed-inline ed-segment">
     <button type="button" aria-pressed={line.mode==='month'} onClick={()=>onChange(line.id,{mode:'month'})}>{earning?'Per Month':`Per Month — direct ${currencySymbol()}`}</button>
     <button type="button" aria-pressed={line.mode==='day'} onClick={()=>onChange(line.id,{mode:'day'})}>{earning?'Per Day':'Per Day — rate × days'}</button>
     <button type="button" aria-pressed={line.mode==='percent'} onClick={()=>onChange(line.id,{mode:'percent',percentage_base:line.percentage_base==='gross'?'gross':'basic'})}>Percentage</button>
    </div></fieldset>
    {line.mode==='percent'?<div className="ed-amounts">
     <label>Calculate on<select aria-label={earning?'Earning percentage base':'Deduction percentage base'} value={line.percentage_base===legacyBasicBase?'basic':line.percentage_base||'basic'} onChange={e=>onChange(line.id,{percentage_base:e.target.value})}><option value="basic">Basic</option><option value="gross">Gross</option></select></label>
     <label>Percentage (%)<input required type="number" min="0.0001" max="100" step="0.0001" value={line.percentage||''} onChange={e=>onChange(line.id,{percentage:e.target.value,percentage_base:line.percentage_base===legacyBasicBase?'basic':line.percentage_base||'basic'})}/></label>
    </div>:<div className="ed-amounts">
     <label>{line.mode==='day'?`Rate per day (${currencySymbol()})`:`Monthly amount (${currencySymbol()})`}<input type="number" min="0.01" step="0.01" required value={line.rate} onChange={e=>onChange(line.id,{rate:e.target.value})}/></label>
     {line.mode==='day'&&<label>No. of days<input type="number" min="0.01" max="366" step="0.01" required value={line.days} onChange={e=>onChange(line.id,{days:e.target.value})}/></label>}
    </div>}
    <div className="ed-line-total"><div>{earning?'Earning':'Deduction'} this month<strong>{money(lineTotal(line,bases))}</strong>
     {line.mode==='percent'&&<small>{line.base_amount!=null&&!line.recalculate_percentage
      ?line.percentage+'% of '+(line.percentage_base==='gross'?'Gross':'Basic')+' · '+money(paise(line.base_amount))+' (saved base)'
      :bases?.[line.percentage_base]!=null?line.percentage+'% of '+(line.percentage_base==='gross'?'Gross':'Basic')+' · '+money(paise(bases[line.percentage_base]))
      :basesError||'Loading employee salary base…'}</small>}
     {line.mode==='day'&&<small>{line.days||0} days × {money(paise(line.rate))} / day</small>}</div>
     <button type="button" aria-label={'Remove '+type+' '+(index+1)} onClick={()=>onRemove(line.id)}><Trash2 size={15}/></button></div>
   </div>)}
   <footer>{earning?'Earnings':'Deductions'} total <strong>{money(total(lines,type,bases))}</strong></footer>
  </>}
 </section>;
}

export default function EarningDeduction({schoolName,meta,canSave,canCreateComponent,canManageComponents,canDeleteComponent,onSync,correctionTarget}){
 const formRef=useRef(null);
 const [form,Form]=useState(()=>{const target=correctionTarget;return target&&!target.error&&target.staffId&&meta.options.staff.some(item=>item.id===target.staffId)?{...newForm(),staff_id:target.staffId,...(target.month?{month:target.month,entry_date:target.month+'-01'}:{})}:newForm();}),[search,Search]=useState(''),[open,Open]=useState(false);
 const [history,History]=useState(null),[refresh,Refresh]=useState(0),[saving,Saving]=useState(false);
 const [error,ErrorValue]=useState(()=>correctionTarget?.error||(correctionTarget?.staffId&&!meta.options.staff.some(item=>item.id===correctionTarget.staffId)?'This employee is unavailable in your school. Open the employee from the payroll list.':'')),[notice,Notice]=useState(''),[generation,Generation]=useState(0);
 const staff=meta.options.staff.find(item=>item.id===form.staff_id);
 const catalog=meta.options.components.filter(item=>!item.archived_at);
 const [manageType,ManageType]=useState(null);
 const [componentType,ComponentType]=useState(null);
 const [assignments,Assignments]=useState([]);
 const [assignmentScope,AssignmentScope]=useState(null);
 const masters=assignmentScope===form.staff_id?catalog.filter(item=>item.is_active).map(item=>{
  const assignment=assignments.find(row=>row.staff_id===form.staff_id&&row.component_id===item.id);
  return !item.primary_component&&assignment?.calculation!=null?{...item,calculation:assignment.calculation,base:assignment.base,value:assignment.value}:item;
 }):[];
 useEffect(()=>{
  let active=true;
  Assignments([]);AssignmentScope(null);
  if(form.staff_id)apiGet('/payroll/records/assignments').then(({rows})=>{if(active){Assignments(rows.filter(row=>row.staff_id===form.staff_id));AssignmentScope(form.staff_id);}}).catch(issue=>{if(active)ErrorValue('Unable to check salary assignments. '+issue.message);});
  return ()=>{active=false;};
 },[form.staff_id,refresh]);
 const recurringIds=new Set(meta.options.components.filter(row=>row.is_active&&(row.primary_component?!row.archived_at:assignments.some(item=>item.staff_id===form.staff_id&&item.component_id===row.id))).map(row=>row.id));

 const patch=fields=>Form(previous=>({...previous,...fields}));
 const reset=()=>{LoadedScope(null);Form(newForm());Search('');Open(false);History(null);ErrorValue('');Notice('');Generation(n=>n+1);};
 useEffect(()=>{
  if(!form.staff_id)return;
  let active=true;
  History(null);
  apiGet(endpoint+'?staff_id='+encodeURIComponent(form.staff_id))
   .then(({rows})=>{if(active)History({staff:form.staff_id,rows});})
   .catch(error=>{if(active)History({staff:form.staff_id,error:error.message});});
  return()=>{active=false;};
 },[form.staff_id,refresh]);
 const currentHistory=history?.staff===form.staff_id?history:null;
 const rows=currentHistory?.rows;
 const scope=form.staff_id+':'+form.month;
 const [loadedScope,LoadedScope]=useState(null);
 const entryReady=loadedScope===scope;
 useEffect(()=>{
  if(!form.staff_id||!form.month||!rows||entryReady)return;
  const entry=rows.find(row=>row.month.slice(0,7)===form.month);
  if(entry)Form(fromEntry(entry));
  LoadedScope(scope);
 },[rows,scope,entryReady]);
 const add=type=>Form(previous=>({...previous,lines:[...previous.lines,{id:crypto.randomUUID(),type,mode:'month',rate:'',days:'1',name:'',component_id:null}]}));
 const change=(id,fields)=>{
  if(fields.component_id&&form.lines.some(line=>line.id!==id&&line.component_id===fields.component_id)){
   ErrorValue('This component is already added. Edit the existing line.');return;
  }
  Form(previous=>({...previous,lines:previous.lines.map(line=>line.id===id?{...line,...fields,...(Object.keys(fields).some(key=>['mode','percentage','percentage_base','component_id'].includes(key)&&fields[key]!==line[key])?{amount:null,base_amount:null,recalculate_percentage:true}:{})}:line)}));
 };
 const remove=id=>Form(previous=>({...previous,lines:previous.lines.filter(line=>line.id!==id)}));
 const selectEmployee=employee=>{
  if(form.staff_id!==employee.id)changeScope(employee.id,form.month);
  Search('');Open(false);ErrorValue('');Notice('');
 };
 function changeScope(staffId,month){
  LoadedScope(null);
  Form({...newForm(),staff_id:staffId,month});
  ErrorValue('');Notice('');Generation(n=>n+1);
 }
 const matches=meta.options.staff.filter(item=>item.is_active!==false&&[item.label,item.employee_code].some(v=>String(v??'').toLowerCase().includes(search.trim().toLowerCase())));
 const [salaryBases,SalaryBases]=useState(null);
 const hasPercent=form.lines.some(line=>line.mode==='percent');
 useEffect(()=>{
  if(!form.staff_id||!form.month||!hasPercent)return;
  let active=true;
  SalaryBases({scope,loading:true});
  apiGet(endpoint+'/salary-bases?'+new URLSearchParams({staff_id:form.staff_id,month:form.month}))
   .then(data=>{if(active)SalaryBases({scope,data});})
   .catch(issue=>{if(active)SalaryBases({scope,error:issue.message});});
  return ()=>{active=false;};
 },[form.staff_id,form.month,scope,hasPercent,refresh]);
 const bases=salaryBases?.scope===scope?salaryBases.data:null;
 const basesError=salaryBases?.scope===scope?salaryBases.error:null;
 const lines=form.lines;
 const missingBase=lines.some(line=>line.mode==='percent'&&(line.amount==null||line.recalculate_percentage)&&bases?.[line.percentage_base]==null);
 const earnings=total(lines,'earning',bases),deductions=total(lines,'deduction',bases);
 async function save(event){
  event.preventDefault();
  if(!canSave||!staff||!entryReady||saving||form.locked||missingBase)return;
  ErrorValue('');Notice('');
  if(!form.lines.length&&!form.id){ErrorValue('Add at least one earning or deduction.');return;}
  const componentIds=form.lines.map(line=>line.component_id).filter(Boolean);
  if(new Set(componentIds).size!==componentIds.length){ErrorValue('A component is repeated. Edit its existing line and remove the duplicate before saving.');return;}
  Saving(true);
  try{
   await apiPost(endpoint,{...form,lines:lines.map(({savedComponent,...line})=>line)});
   History(null);
   changeScope(form.staff_id,form.month);
   Refresh(n=>n+1);
   Notice(form.lines.length?'Record saved.':'All earnings and deductions removed for this employee and month.');
  }catch(error){ErrorValue(error.message);}
  finally{Saving(false);}
 }
 function load(entry){
  Form(fromEntry(entry));
  LoadedScope(entry.staff_id+':'+entry.month.slice(0,7));
  ErrorValue('');Notice((entry.locked?'Viewing':'Loaded')+' saved entry for '+formatPeriod(entry.month,{month:'long',year:'numeric'})+'.');Generation(n=>n+1);
  formRef.current?.focus({preventScroll:true});
  formRef.current?.scrollIntoView({block:'start',behavior:'smooth'});
 }
 return <div className="ed-page">
   <p className="ed-subtitle">{schoolName?schoolName+' · ':''}Monthly extra earnings and deductions. PF, ESI, professional tax and TDS are calculated separately in payroll.</p>
  <form ref={formRef} tabIndex={-1} aria-label="Earnings and deductions entry" onSubmit={save} className="ed-form ed-entry-form">
   {notice&&<p className="ed-entry-notice" role="status">{notice}</p>}
   <div className="ed-top">
    <label>Salary Month<input type="month" required disabled={saving} value={form.month} onChange={e=>changeScope(form.staff_id,e.target.value)}/></label>
    <label>Entry Date<input type="date" required value={form.entry_date} onChange={e=>patch({entry_date:e.target.value})}/></label>
    <div className="ed-employee" onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget))Open(false);}}>
     <span>Employee Selection</span>
     <button className="ed-select" type="button" aria-label="Employee Selection" aria-expanded={open} disabled={saving} onClick={()=>Open(!open)}>{staff?[staff.employee_code,staff.label].filter(Boolean).join(' · '):'Search by code or name...'}<span aria-hidden="true">⌄</span></button>
     {open&&<div className="ed-popover"><input type="search" aria-label="Search employees" placeholder="Search by code or name..." autoFocus value={search} onChange={e=>Search(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();if(matches.length===1)selectEmployee(matches[0]);}if(e.key==='Escape')Open(false);}}/>
      <ul>{matches.map(item=><li key={item.id}><button type="button" onClick={()=>selectEmployee(item)}>{[item.employee_code,item.label].filter(Boolean).join(' · ')}</button></li>)}{!matches.length&&<li>No employees found</li>}</ul>
     </div>}
    </div>
    <div className="ed-inline ed-actions"><button type="submit" className="ed-save" disabled={!staff||!entryReady||!canSave||saving||form.locked||missingBase}><Save size={15}/>{saving?'Saving…':'Save Record'}</button>
     <button type="button" disabled={saving} onClick={()=>{History(null);changeScope(form.staff_id,form.month);Refresh(n=>n+1);onSync();}}><RefreshCw size={14}/>Sync</button>
     <button type="button" disabled={saving} aria-label="Clear form" title="Clear form" onClick={reset}><X size={16}/></button></div>
   </div>
   {staff&&<div className="ed-staff">{[['Employee Name',staff.label],['Employee Code',staff.employee_code],['Category',meta.options.categories?.find(item=>item.id===staff.category_id)?.label],['Branch',schoolName],['Department / Designation',meta.options.departments.find(item=>item.id===staff.department_id)?.label]].map(([label,value])=><div key={label}><small>{label}</small><strong>{value||'—'}</strong></div>)}</div>}
   {form.locked&&<p role="status">This payroll month is locked.</p>}
   {staff&&!entryReady&&!currentHistory?.error&&form.month&&<p role="status">Loading saved earnings and deductions…</p>}
   <fieldset className="ed-editable" disabled={!canSave||saving||form.locked}>
    <div className="ed-cards">
     {['earning','deduction'].map(type=><EntryCard key={type+generation} type={type} heading={form[type+'_heading']} lines={lines.filter(line=>line.type===type)} masters={staff&&entryReady?masters.filter(item=>item.type===type):[]} bases={bases} basesError={basesError} recurringIds={recurringIds} locked={form.locked} onCreate={canCreateComponent?()=>{ManageType(null);ComponentType(type);}:undefined} onManage={canManageComponents||canDeleteComponent?()=>{ComponentType(null);ManageType(type);}:undefined} onHeading={heading=>patch({[type+'_heading']:heading})} onAdd={()=>add(type)} onChange={change} onRemove={remove}/>)}
    </div>
    {!!form.lines.length&&<div className="ed-totals"><span className="ed-money-earning">Earnings: <strong>{money(earnings)}</strong></span><Minus size={14} aria-hidden="true"/><span className="ed-money-deduction">Deductions: <strong>{money(deductions)}</strong></span><span aria-hidden="true">=</span><strong className="ed-money-net">Net: {signedMoney(earnings-deductions)}</strong></div>}
    <label className="ed-remarks">Common Payroll Remarks / Internal Notes<input maxLength={500} placeholder="Enter common notes or reasons for these adjustments..." value={form.remarks} onChange={e=>patch({remarks:e.target.value})}/></label>
   </fieldset>
   {error&&<p className="ed-error" role="alert">{error}</p>}
  </form>
  {manageType&&<ManageComponents canDelete={canDeleteComponent} key={manageType} type={manageType} components={catalog.filter(item=>item.type===manageType)} close={()=>ManageType(null)} deleted={id=>{
   Form(previous=>({...previous,lines:previous.lines.map(line=>line.component_id===id&&!line.savedComponent?{...line,component_id:null,name:''}:line)}));
   onSync();
  }}/>}
  {componentType&&<CreateComponent components={meta.options.components} canManage={canManageComponents} type={componentType} close={()=>ComponentType(null)} saved={component=>{
   ComponentType(null);
   if(staff&&entryReady&&component&&!form.lines.some(line=>line.component_id===component.id)){
    Form(previous=>({...previous,lines:[...previous.lines,{id:crypto.randomUUID(),type:component.type,mode:component.calculation==='percent'?'percent':component.entry_mode||'month',rate:component.calculation==='fixed'?String(Number(component.value)):'',days:'1',name:componentDisplayName(component),component_id:component.id,percentage:component.calculation==='percent'?String(Number(component.value)):'',percentage_base:component.base==='gross'?'gross':'basic'}]}));
   }
   Notice('Component selected from the shared master.');onSync();
  }}/>}
  <section className="ed-history ed-entry-history">
   <header><div className="ed-inline"><span className="ed-history-icon"><HistoryIcon size={18} aria-hidden="true"/></span><div><h2>Entry History</h2><p>{staff?'Saved entries for '+staff.label:'Select an employee above to view their history'}</p></div></div>
    {staff&&<div className="ed-inline">{rows&&<span className="ed-history-tag">{rows.length} {rows.length===1?'entry':'entries'}</span>}<button type="button" onClick={()=>Refresh(n=>n+1)}><RefreshCw size={14}/>Refresh</button></div>}</header>
   {!staff?<div className="ed-empty"><strong>No Employee Selected</strong><p>Search and select an employee at the top to see their complete earnings &amp; deductions history.</p></div>:history?.staff!==form.staff_id?<p role="status">Loading entry history…</p>:history.error?<p role="alert">{history.error}</p>:!rows.length?<div className="ed-empty"><strong>No Past Entries Found</strong><p>This employee has no recorded earnings or deductions yet.</p></div>:
    <ul className="ed-history-list">{rows.map(entry=>{
     const earned=total(entry.lines,'earning'),deducted=total(entry.lines,'deduction'),net=earned-deducted;
     const period=formatPeriod(entry.month,{month:'long',year:'numeric'});
     return <li key={entry.id}>
      <div className="ed-history-period"><span className="ed-history-tag">{period}</span></div>
      <div className="ed-history-record">
       <div className="ed-history-entry">
        <span className="ed-history-icon"><CalendarDays size={17} aria-hidden="true"/></span>
        <div><small>Entry date</small><strong>{formatPeriod(entry.entry_date,{day:'numeric',month:'short',year:'numeric'})}</strong></div>
        <ul className="ed-history-components" aria-label="Saved components">{entry.lines.map(line=>
         <li key={line.id} className={'ed-history-chip ed-money-'+line.type}>{componentDisplayName(line.name)} · {line.type==='deduction'?'−':''}{money(lineTotal(line))}</li>
        )}</ul>
        {entry.remarks&&<p>{entry.remarks}</p>}
       </div>
       <dl className="ed-history-amounts">
        <div className="ed-money-earning"><dt>Earnings</dt><dd>{money(earned)}</dd></div>
        <div className="ed-money-deduction"><dt>Deductions</dt><dd>{money(deducted)}</dd></div>
        <div className={'ed-history-net '+(net>0?'ed-money-earning':net<0?'ed-money-deduction':'ed-money-net')}><dt>Net</dt><dd>{signedMoney(net)}</dd></div>
       </dl>
       <button type="button" disabled={saving} aria-label={entry.locked?'View '+period:'Load '+period} onClick={()=>load(entry)}><ChevronRight size={14} aria-hidden="true"/>{entry.locked?'View':'Load'}</button>
      </div>
     </li>;
    })}</ul>}

  </section>
 </div>;
}

function CreateComponent({type,close,saved,components,canManage}){
 const [name,Name]=useState(''),[value,Value]=useState(''),[busy,Busy]=useState(false),[error,ErrorValue]=useState(''),[calculation,Calculation]=useState('fixed');
 const existing=findComponentByName(components,name);
 async function submit(event){
  event.preventDefault();
  if(busy||existing)return;
  ErrorValue('');Busy(true);
  try{
   const created=await apiPost('/payroll/records/components',{name:name.trim(),type,calculation,base:calculation==='percent'?'basic':'gross',value:value||'0',rounding:'paise',is_active:true});
   saved({id:created.id,label:name.trim(),type,calculation,value:value||'0',entry_mode:'month'});
  }catch(error){ErrorValue(error.message);}
  finally{Busy(false);}
 }
 return <section className={'ed-history ed-component-panel ed-'+type} aria-label="Create salary component">
  <header><h2>Create {type} component</h2><button type="button" disabled={busy} onClick={close}>Close</button></header>
  <form className="ed-form" onSubmit={submit}>
   <div className="ed-top">
    <label>Component name<input required maxLength={160} value={name} onChange={e=>Name(e.target.value)}/></label>
    <label>Calculation<select value={calculation} onChange={e=>{Calculation(e.target.value);Value('');}}><option value="fixed">Fixed amount</option><option value="percent">Percentage</option></select></label>
    <label>{calculation==='percent'?'Default percentage (%)':'Default amount (optional)'}<input type="number" min={calculation==='percent'?'0.0001':'0'} max={calculation==='percent'?'100':undefined} step={calculation==='percent'?'0.0001':'0.01'} required={calculation==='percent'} value={value} onChange={e=>Value(e.target.value)}/></label>
    <button className="ed-save" disabled={busy||!name.trim()||!!existing}>{busy?'Saving…':'Save Component'}</button>
   </div>
   {existing&&<div className="ed-existing-component" role="status">
    <p>{componentDisplayName(existing)} already exists in the shared {existing.type} master{existing.archived_at?' and is archived':!existing.is_active?' and is inactive':''}.</p>
    {existing.type===type?<button type="button" disabled={busy||((existing.archived_at||!existing.is_active)&&!canManage)} onClick={async()=>{
     Busy(true);ErrorValue('');
     try{
      if(existing.archived_at)await apiPost('/payroll/components/'+existing.id+'/restore',{});
      if(!existing.is_active)await apiPatch('/payroll/records/components/'+existing.id,{name:existing.label,type:existing.type,calculation:existing.calculation,base:existing.base,value:existing.value,rounding:existing.rounding,primary_component:existing.primary_component,is_active:true,entry_mode:existing.entry_mode||'month'});
      saved(existing);
     }catch(issue){ErrorValue(issue.message);}finally{Busy(false);}
    }}>{existing.archived_at?'Restore and use existing component':!existing.is_active?'Activate and use existing component':'Use existing component'}</button>:<p>Choose a different name for the {type} component.</p>}
   </div>}
   {error&&<p className="ed-error" role="alert">{error}</p>}
  </form>
 </section>;
}

function ManageComponents({type,components,close,deleted,canDelete}){
 const [selected,Select]=useState(null),[busy,Busy]=useState(false),[error,ErrorValue]=useState(''),[notice,Notice]=useState('');
 async function remove(){
  Busy(true);ErrorValue('');Notice('');
  try{
   await apiDelete('/payroll/components/'+selected.id);
   deleted(selected.id);
   Notice(componentDisplayName(selected)+' deleted.');
   Select(null);
  }catch(error){ErrorValue(error.message);}
  finally{Busy(false);}
 }
 return <section className={'ed-history ed-component-panel ed-'+type} aria-label={'Manage '+type+' components'}>
  <header><h2>Manage {type} components</h2><button type="button" disabled={busy} onClick={close}>Close</button></header>
  {!components.length?<p className="ed-empty">No saved {type} components.</p>:<div className="ed-history-scroll"><table>
   <thead><tr><th>Component name</th><th>Action</th></tr></thead>
   <tbody>{components.map(item=><tr key={item.id}><td>{componentDisplayName(item)}</td><td>
    <button type="button" disabled={busy||!canDelete} aria-label={'Delete '+componentDisplayName(item)} onClick={()=>{Select(item);ErrorValue('');Notice('');}}><Trash2 size={15}/>Delete</button>
   </td></tr>)}</tbody>
  </table></div>}
  {selected&&<div className="ed-form">
   <p>Permanently delete {componentDisplayName(selected)}? Components applied to employees or used in saved entries cannot be deleted.</p>
   <div className="ed-inline"><button type="button" disabled={busy||!canDelete} onClick={remove}>{busy?'Deleting…':'Confirm delete'}</button>
   <button type="button" disabled={busy} onClick={()=>{Select(null);ErrorValue('');}}>Cancel</button></div>
  </div>}
  {error&&<p className="ed-error" role="alert">{error}</p>}{notice&&<p role="status">{notice}</p>}
 </section>;
}
