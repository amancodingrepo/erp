import React,{useEffect,useLayoutEffect,useRef,useState} from 'react';
import PayrollLossOfPay from './PayrollLossOfPay.jsx';
import {ArrowLeft,CalendarDays,Check,CheckCircle2,ChevronDown,ChevronRight,ChevronsUpDown,Clock3,HelpCircle,Info,Search,SlidersHorizontal,Tags,TriangleAlert,UserRoundCheck,UsersRound} from 'lucide-react';
import { appLocale } from "../../school-locale.js";

const useBrowserLayoutEffect=typeof window==='undefined'?useEffect:useLayoutEffect;
export const WizardIcon=({as:Icon,...props})=><Icon aria-hidden="true" size={13} strokeWidth={1.7} {...props}/>;
export const basisLabel=basis=>({calendar:'Calendar Month',standard:'Branch Days',working:'Working Days'}[basis]||'Not configured');
export function WizardSelect({value,onChange,children,disabled=false,'aria-label':label='Choose option'}){
 const [open,Open]=useState(false),[query,Query]=useState(''),[up,Up]=useState(false),root=useRef(null),trigger=useRef(null),list=useRef(null);
 const options=React.Children.toArray(children).flatMap(child=>React.isValidElement(child)&&child.type===React.Fragment?React.Children.toArray(child.props.children):[child]).filter(React.isValidElement).map(child=>({value:String(child.props.value??''),label:child.props.children,disabled:child.props.disabled})),selected=options.find(option=>option.value===String(value??'')),shown=options.filter(option=>String(option.label).toLowerCase().includes(query.toLowerCase()));
 useEffect(()=>{const close=event=>{if(!root.current?.contains(event.target))Open(false);};document.addEventListener('pointerdown',close);return()=>document.removeEventListener('pointerdown',close);},[]);
 useBrowserLayoutEffect(()=>{if(open){const rect=trigger.current?.getBoundingClientRect();Up(!!rect&&window.innerHeight-rect.bottom<260&&rect.top>260);}},[open]);
 const close=()=>{Open(false);trigger.current?.focus();};
 const keys=event=>{if(event.key==='Escape'){event.preventDefault();event.stopPropagation();close();}else if(['ArrowDown','ArrowUp'].includes(event.key)){event.preventDefault();const items=[...list.current.querySelectorAll('[role=option]:not(:disabled)')],index=items.indexOf(document.activeElement);items[index<0?(event.key==='ArrowDown'?0:items.length-1):(index+(event.key==='ArrowDown'?1:-1)+items.length)%items.length]?.focus();}};
 return <div className="pr-wizard-combo" ref={root} onBlur={event=>{if(!event.currentTarget.contains(event.relatedTarget))Open(false);}}><button type="button" ref={trigger} role="combobox" aria-label={label} aria-expanded={open} aria-haspopup="listbox" disabled={disabled} onClick={()=>{Query('');Open(!open);}} onKeyDown={event=>{if(['ArrowDown','ArrowUp'].includes(event.key)){event.preventDefault();Query('');Open(true);}if(event.key==='Escape')close();}}>{selected?.label||'Select'}<WizardIcon as={ChevronsUpDown}/></button>{open&&<div className={'pr-wizard-combo-menu'+(up?' above':'')} onKeyDown={keys}><div><WizardIcon as={Search}/><input autoFocus aria-label={'Search '+label.toLowerCase()} placeholder="Search…" value={query} onChange={event=>Query(event.target.value)}/></div><div role="listbox" aria-label={label} ref={list}>{shown.map(option=><button type="button" role="option" tabIndex={-1} aria-selected={option.value===String(value??'')} key={option.value} disabled={option.disabled} onClick={()=>{onChange({target:{value:option.value}});close();}}>{option.value===String(value??'')?<WizardIcon as={Check}/>:<span className="pr-wizard-combo-check"/>}{option.label}</button>)}{!shown.length&&<p>No matching options</p>}</div></div>}</div>;
}
export function scopeCounts(people,rows){const facts=new Map(rows.map(row=>[row.staff_id,row]));return {withSalary:people.filter(person=>facts.get(person.id)?.has_salary===true).length,noSalary:people.filter(person=>facts.get(person.id)?.has_salary===false).length,noEarnings:people.filter(person=>facts.get(person.id)?.has_earnings===false).length,unconfigured:people.filter(person=>!facts.has(person.id)).length};}

export function ScopeSummary({people,rows,loading,error,onRetry,description,onReview}){
 const counts=scopeCounts(people,rows),facts=new Map(rows.map(row=>[row.staff_id,row]));
 const fixed=people.filter(person=>facts.get(person.id)?.fixed_salary===true).length,attendance=people.filter(person=>facts.get(person.id)?.fixed_salary===false).length,incomplete=people.filter(person=>{const row=facts.get(person.id);return row&&(!row.basis||row.fixed_salary==null);}).length;
 const actualMonth=people.filter(person=>facts.get(person.id)?.basis==='calendar').length;
 return <div className="pr-wizard-staff-summary" aria-live="polite">{loading?<p role="status">Loading saved salary and earning configuration…</p>:error?<p className="pr-wizard-warning" role="alert">{error} <button type="button" onClick={onRetry}>Retry</button></p>:<><div className="pr-wizard-summary-line"><WizardIcon as={UsersRound}/><strong>{people.length} Employees</strong><span className="pr-wizard-badge green">{counts.withSalary} With Salary</span><span className="pr-wizard-badge amber">{counts.noEarnings} No Earnings</span><span className="pr-wizard-badge amber">{counts.noSalary} no salary</span><small>· {attendance} attendance {fixed} fixed · {actualMonth} actual month</small></div><p>{people.length} employees will be included in this payroll scope. Counts use saved salary revisions and earning configuration for the selected month.</p>{(counts.noSalary>0||counts.noEarnings>0)&&<p className="pr-wizard-summary-warning"><WizardIcon as={TriangleAlert}/>{counts.noSalary} employees have no salary; {counts.noEarnings} have no configured earnings. Review them before finalizing payroll. {onReview&&<><button type="button" className="pr-correction-link" onClick={()=>onReview('salary')}>Review missing salaries</button> <button type="button" className="pr-correction-link" onClick={()=>onReview('earnings')}>Review missing earnings</button></>}</p>}{incomplete>0&&<p className="pr-wizard-summary-warning"><WizardIcon as={TriangleAlert}/>{incomplete} employees need salary-days configuration. Review Salary Days before generating. {onReview&&<button type="button" className="pr-correction-link" onClick={()=>onReview('days')}>Review these employees</button>}</p>}{counts.unconfigured>0&&<p className="pr-wizard-summary-warning">Salary configuration could not be loaded for {counts.unconfigured} employees.</p>}<small>{description}</small></>}</div>;
}

export function IncludeHelp(){const panel=useRef(null);useEffect(()=>{const close=event=>{if(event.key==='Escape'||event.type==='pointerdown'&&!panel.current?.contains(event.target))panel.current?.removeAttribute('open');};document.addEventListener('pointerdown',close);document.addEventListener('keydown',close);return()=>{document.removeEventListener('pointerdown',close);document.removeEventListener('keydown',close);};},[]);return <details ref={panel} className="pr-wizard-help"><summary><WizardIcon as={HelpCircle}/>Help</summary><div role="note">{[['All','Every active employee in this school.'],['Category','Only employees in selected categories.'],['Shift','Only employees on selected shifts.'],['Pick','Manually choose specific employees by name or code.']].map(([title,description])=><p key={title}><strong>{title}</strong><span>{description}</span></p>)}</div></details>;}
export const scopeModes=[['all','All',UsersRound],['category','Category',Tags],['shift','Shift',Clock3],['pick','Pick',UserRoundCheck]];
export {ArrowLeft,CalendarDays,CheckCircle2,ChevronDown,ChevronRight,Info,TriangleAlert};

export function PreviewHeading({people,rows,totals,onBack,onGenerate,disabled,generateLabel='Generate Payroll'}){
 const counts=scopeCounts(people,rows),facts=new Map(rows.map(row=>[row.staff_id,row])),money=(value,currency)=>new Intl.NumberFormat(appLocale(),{style:'currency',currency,minimumFractionDigits:0,maximumFractionDigits:2}).format(value);
 return <div className="pr-wizard-preview-heading"><div className="pr-wizard-preview-summary"><h3>Step 3 — Preview &amp; Generate</h3><div className="pr-wizard-chips">
  <span className="green"><WizardIcon as={CheckCircle2}/>{counts.withSalary} With Salary</span><span className="amber">{counts.noEarnings} No Earnings</span><span className="neutral">{counts.noSalary} No Salary</span>
  {Object.entries(totals).map(([currency,total])=><span className="pr-wizard-gross" key={currency}>Total gross: {money(total,currency)}</span>)}{!Object.keys(totals).length&&<span className="pr-wizard-gross">Total gross: —</span>}
  {['calendar','standard','working'].map(basis=>{const count=people.filter(person=>{const fact=facts.get(person.id);return fact?.has_salary===true&&fact.basis===basis;}).length;return (basis!=='working'||count>0)&&<span key={basis} title="Salary-configured employees using this days basis" className={basis==='calendar'?'purple':'pr-wizard-standard'}>{count} {basis==='calendar'?'Calendar Month Days':basis==='standard'?'Branch Standard Days':'Working Days'}</span>;})}
 </div></div><div className="pr-wizard-preview-actions"><button type="button" onClick={onBack}>Back</button><button type="button" className="pr-primary" disabled={disabled} onClick={onGenerate}>{generateLabel}</button></div></div>;
}

export function PreviewCorrections({issues,renderCorrection}) {
 if (!issues.length) return null;
 return <details className="pr-preview-corrections">
  <summary>
   <WizardIcon as={TriangleAlert}/>
   <strong role="alert">Resolve {issues.length} payroll correction{issues.length===1?'':'s'} before generating</strong>
   <span className="pr-preview-corrections-label">Review</span>
   <WizardIcon as={ChevronDown}/>
  </summary>
  <ul>{issues.map((issue,index)=><li key={index}>{renderCorrection(issue)}</li>)}</ul>
 </details>;
}

export function PreviewList({people,rows,entries,issues,categories,shifts,departments,renderCorrection}){
 const [salary,Salary]=useState('all'),[expanded,Expanded]=useState(false),[query,Query]=useState(''),[search,SearchValue]=useState(''),[category,Category]=useState(''),[shift,Shift]=useState(''),[department,Department]=useState(''),[limit,Limit]=useState(50),[page,Page]=useState(1);
 const facts=new Map(rows.map(row=>[row.staff_id,row])),calculated=new Map(entries.map(row=>[row.staff_id,row])),counts=scopeCounts(people,rows);
 const problems = new Map();
 for (const issue of issues) {
  if (!issue.staff_id) continue;
  const employeeIssues = problems.get(issue.staff_id) || [];
  employeeIssues.push(issue);
  problems.set(issue.staff_id, employeeIssues);
 }
 const filter=(key,value)=>{key(value);Page(1);};
 const shown=people.filter(person=>{const fact=facts.get(person.id);return (salary==='all'||salary==='yes'&&fact?.has_salary===true||salary==='no'&&fact?.has_salary===false)&&(!category||person.category_id===category)&&(!shift||person.shift_id===shift)&&(!department||person.department_id===department)&&(!search||`${person.label} ${person.employee_code||''}`.toLowerCase().includes(search.toLowerCase()));});
 const pages=Math.max(1,Math.ceil(shown.length/limit)),current=Math.min(page,pages),lookup=(options,id)=>options.find(row=>row.id===id)?.label||'—';
 return <>
  <div className="pr-wizard-list-head"><small>SHOW LIST</small>{[['yes',`${counts.withSalary} Has Salary`,CheckCircle2],['no',`${counts.noSalary} No Salary`,TriangleAlert],['all',`${people.length} All in scope`,null]].map(([key,label,Icon])=><button type="button" key={key} className={salary===key?'active':''} aria-pressed={salary===key} onClick={()=>filter(Salary,key)}>{Icon&&<WizardIcon as={Icon}/>} {label}</button>)}<small>All employees in this scope will be generated</small></div><section className="pr-wizard-preview-filters"><button type="button" className="pr-wizard-filter-toggle" aria-expanded={expanded} onClick={()=>Expanded(!expanded)}><WizardIcon as={SlidersHorizontal}/>Filter preview list {!expanded&&<small>({shown.length} rows)</small>}<WizardIcon as={ChevronDown}/></button>{expanded&&<div className="pr-wizard-filter-grid"><label>Search<form onSubmit={event=>{event.preventDefault();filter(SearchValue,query);}}><span><WizardIcon as={Search}/><input aria-label="Search employees" placeholder="Name or code..." value={query} onChange={event=>Query(event.target.value)}/></span><button className="pr-primary" type="submit">Go</button></form></label><label>Salary<WizardSelect aria-label="Salary filter" value={salary} onChange={event=>filter(Salary,event.target.value)}><option value="all">All in scope</option><option value="yes">Has Salary</option><option value="no">No Salary</option></WizardSelect></label><label>Category<WizardSelect aria-label="Category filter" value={category} onChange={event=>filter(Category,event.target.value)}><option value="">All Categories</option>{categories.map(row=><option key={row.id} value={row.id}>{row.label}</option>)}</WizardSelect></label><label>Shift<WizardSelect aria-label="Shift filter" value={shift} onChange={event=>filter(Shift,event.target.value)}><option value="">All Shifts</option>{shifts.map(row=><option key={row.id} value={row.id}>{row.label}</option>)}</WizardSelect></label><label>Department<WizardSelect aria-label="Department filter" value={department} onChange={event=>filter(Department,event.target.value)}><option value="">All Departments</option>{departments.map(row=><option key={row.id} value={row.id}>{row.label}</option>)}</WizardSelect></label><label>Per page<WizardSelect aria-label="Per page" value={limit} onChange={event=>filter(Limit,Number(event.target.value))}>{[25,50,100,200].map(value=><option key={value} value={value}>{value} per page</option>)}</WizardSelect></label></div>}</section>
  <div className="pr-wizard-table" role="region" aria-label="Payroll preview employees" tabIndex={0}>
   <table>
    <thead><tr>{['Code','Name','Category','Shift','Department','Days basis','Gross','Status'].map(label=><th scope="col" key={label}>{label}</th>)}</tr></thead>
    <tbody>
     {shown.slice((current-1)*limit,current*limit).map(person=>{
      const row = calculated.get(person.id);
      const employeeIssues = problems.get(person.id) || [];
      const basis = facts.get(person.id)?.basis;
      const gross = row ? new Intl.NumberFormat(appLocale(),{style:'currency',currency:row.currency,minimumFractionDigits:0,maximumFractionDigits:2}).format(Number(row.gross)) : '—';
      return <tr key={person.id}>
       <td>{person.employee_code || '—'}</td>
       <td>{person.label}</td>
       <td>{lookup(categories,person.category_id)}</td>
       <td>{lookup(shifts,person.shift_id)}</td>
       <td>{lookup(departments,person.department_id)}</td>
       <td><span className={'pr-wizard-badge '+(basis==='calendar'?'purple':basis?'green':'neutral')}>{basisLabel(basis)}</span></td>
       <td>{gross}{row&&<PayrollLossOfPay entry={row}/>}</td>
       <td>
        {employeeIssues.length > 0 && renderCorrection
         ? <details className="pr-preview-row-issues">
            <summary aria-label={`Correction required for ${person.label}`}>
             <span className="pr-wizard-badge amber">Correction required</span>
             <WizardIcon as={ChevronDown}/>
            </summary>
            <ul>{employeeIssues.map((issue,index)=><li key={index}>{renderCorrection(issue)}</li>)}</ul>
           </details>
         : <span className={'pr-wizard-badge '+(employeeIssues.length?'amber':row?'green':'neutral')}>
            {employeeIssues.length?'Correction required':row?'Ready':'Not calculated'}
           </span>}
       </td>
      </tr>;
     })}
     {!shown.length && <tr><td colSpan={8}>No employees match these filters.</td></tr>}
    </tbody>
   </table>
  </div>
  <div className="pr-wizard-pagination">
   <small aria-live="polite">{shown.length} employees · Page {current} of {pages}</small>
   <button type="button" disabled={current<=1} onClick={()=>Page(current-1)}>Previous</button>
   <button type="button" disabled={current>=pages} onClick={()=>Page(current+1)}>Next</button>
  </div>
 </>;
}
