import React,{useEffect,useLayoutEffect,useRef,useState} from 'react';
import {Search,Upload,ArrowUpRight,History,TrendingUp,Info,Wallet,X,Check,Pencil} from 'lucide-react';
import {apiGet,apiPost,apiPatch,invalidatePayrollReads} from './payrollApi.js';
import {useDatabaseSession} from './payrollSession.js';
import {usePayrollSourceRefresh} from '../../payrollSourceRefresh.js';
import PayrollOperations,{Field,Editor,Table,BulkImport} from './PayrollOperations.jsx';
import EarningDeduction from './EarningDeduction.jsx';
import PayrollSettings from './PayrollSettings.jsx';
import PayrollReports from './PayrollReports.jsx';
import SalaryDrawer from './SalaryDrawer.jsx';
import SalaryImport from './SalaryImport.jsx';
import SalaryMasters from './SalaryMasters.jsx';
import BankMasters from './BankMasters.jsx';
import BankEditor from './BankEditor.jsx';
import './bankParity.css';
import IncrementWizard from './IncrementWizard.jsx';
import SalaryDays from './SalaryDays.jsx';
import BillBookPage from './BillBookPage.jsx';
import SalaryLoan2Page from './SalaryLoan2Page.jsx';
import {payrollPages,payrollOperations,salaryMasterPages,navigatePayroll,payrollHref,payrollFeature} from './payrollNavigation.js';

import './monitorPayroll.css';
import './payrollReferenceOverrides.css';
import { appLocale } from "../../school-locale.js";
export const endpoint='/payroll',today=()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');};
export const display=v=>v===null||v===undefined||v===''?'—':String(v);
export const amount=(v,currency)=>v===null||v===undefined||v===''?'—':Number(v).toLocaleString(appLocale(),{...(currency?{style:'currency',currency}:{}),minimumFractionDigits:2,maximumFractionDigits:2});
export const salaryDate=value=>value?new Date(value+'T00:00:00Z').toLocaleDateString(appLocale(),{day:'2-digit',month:'short',year:'numeric',timeZone:'UTC'}):'—';
export function readPayrollCorrectionTarget(search=typeof window==='undefined'?'':window.location.search){
 const params=new URLSearchParams(search),staffId=params.get('payrollStaff')||'',rawMonth=params.get('payrollMonth')||'',rawDate=params.get('payrollDate')||'',fix=params.get('payrollFix')||'employee';
 const validDate=value=>/^20\d{2}-(0[1-9]|1[0-2])-\d{2}$/.test(value)&&Number.isFinite(Date.parse(value+'T00:00:00Z'))&&new Date(value+'T00:00:00Z').toISOString().slice(0,10)===value;
 const month=rawMonth||rawDate.slice(0,7),date=rawDate||(month?month+'-01':'');
 const error=staffId&&!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(staffId)?'This employee correction link is invalid. Open the employee from the payroll list.':staffId&&!month?'This payroll correction link needs a payroll month.':month&&!/^20\d{2}-(0[1-9]|1[0-2])$/.test(month)||date&&!validDate(date)||rawMonth&&rawDate&&rawDate.slice(0,7)!==rawMonth?'This payroll correction period is invalid. Choose the employee and payroll month again.':!['employee','override','leave'].includes(fix)?'This payroll correction action is invalid.':null;
 return {staffId,month,date,fix,error,requested:['payrollStaff','payrollMonth','payrollDate','payrollFix'].some(key=>params.has(key))};
}
const salaryMoney=(value,currency)=>value==null?'—':Number(value).toLocaleString(appLocale(),{...(currency?{style:'currency',currency}:{}),minimumFractionDigits:Number(value)%1?2:0,maximumFractionDigits:2});
const modeLabel=row=>row.statutory_basic==null?'Actual':'As Per Law';
export const salaryRowsAtDate=(rows,date)=>rows.map(row=>({...row,correction_effective_from:date}));
export function Dialog({title,subtitle,close,children,drawer=false,footer,headerActions,className=''}){
 const dialog=useRef(null);
 useEffect(()=>{const handler=e=>{if(e.key==='Escape'&&[...document.querySelectorAll('.mh-dialog')].at(-1)===dialog.current)close();};document.addEventListener('keydown',handler);return()=>document.removeEventListener('keydown',handler);},[close]);
 return <div className={'mh-overlay '+(drawer?'mh-drawer-overlay':'')}><section ref={dialog} className={'mh-dialog '+(drawer?'mh-drawer':'')+' '+className} role="dialog" aria-modal="true" aria-label={title}><header><div><h2><Wallet size={17}/>{title}</h2>{subtitle&&<p>{subtitle}</p>}</div><button aria-label="Close dialog" onClick={close}><X size={18}/></button></header>{headerActions}<div className="mh-dialog-body">{children}</div>{footer&&<footer>{footer}</footer>}</section></div>;
}
export function Metrics({items}){return <div className="mh-metrics">{items.map(([label,value,note,tone])=><div className={tone||''} key={label}><small>{label}</small><strong>{display(value)}</strong>{note&&<span>{note}</span>}</div>)}</div>;}
export function Empty({title='No employees in this view',text='Only saved records from this school are shown.'}){return <div className="mh-empty"><Wallet size={33}/><h3>{title}</h3><p>{text}</p></div>;}
export function Filter({label,options,value,set}){return <select aria-label={label} value={value||''} onChange={e=>set(e.target.value)}><option value="">{label}</option>{options.map(o=><option key={o.id??o.value} value={o.id??o.value}>{o.label}</option>)}</select>;}
export function EmployeeFilters({meta,filters,set,extra,children}){
 const field=(name,value)=>set({...filters,[name]:value});
 return <div className="mh-filters"><label className="mh-search"><Search size={16}/><input aria-label="Search name or code" placeholder="Search name or code..." value={filters.search||''} onChange={e=>field('search',e.target.value)}/></label><Filter label="All Categories" options={meta.options.categories} value={filters.category} set={v=>field('category',v)}/><Filter label="All Departments" options={meta.options.departments} value={filters.department} set={v=>field('department',v)}/><Filter label="All Shifts" options={meta.options.shifts} value={filters.shift} set={v=>field('shift',v)}/>{extra}{children}</div>;
}
export function filterEmployees(rows,f,meta){return rows.filter(r=>{const staff=meta.options.staff.find(s=>s.id===(r.staff_id||r.id));return (!f.search||[r.name,r.employee_name,r.employee_code,staff?.label].filter(Boolean).join(' ').toLowerCase().includes(f.search.toLowerCase()))&&(!f.category||staff?.category_id===f.category)&&(!f.department||r.department_id===f.department)&&(!f.shift||r.shift_id===f.shift);});}
function PageSize({size,setSize}) {
 return <select aria-label="Rows per page" value={size} onChange={e=>setSize(Number(e.target.value))}>
  {[10,25,50,100].map(n=><option key={n}>{n}</option>)}
 </select>;
}
function Pager({count,page,set,size,setSize,showSize=true}){
 return <div className="mh-pager">
  <span>Showing {count?(page-1)*size+1:0} to {Math.min(page*size,count)} of {count} employees</span>
  {showSize&&<PageSize size={size} setSize={value=>{setSize(value);set(1);}}/>}
  <button disabled={page<=1} onClick={()=>set(page-1)}>Previous</button><span className="mh-badge">{page}</span>
  <button disabled={page>=Math.ceil(count/size)} onClick={()=>set(page+1)}>Next</button>
 </div>;
}
function SalaryHistory({history,close}){
 const [year,Year]=useState(''),[month,Month]=useState(''),[type,Type]=useState('');
 const rows=[...history.rows].sort((a,b)=>b.effective_from.localeCompare(a.effective_from));
 const years=[...new Set(rows.map(row=>row.effective_from.slice(0,4)))].map(value=>({value,label:value}));
 const months=Array.from({length:12},(_,i)=>({value:String(i+1).padStart(2,'0'),label:new Date(Date.UTC(2020,i,1)).toLocaleDateString(appLocale(),{month:'long',timeZone:'UTC'})}));
 const visible=rows.filter(row=>(!year||row.effective_from.startsWith(year))&&(!month||row.effective_from.slice(5,7)===month)&&(!type||row.input_type===type));
 return <Dialog drawer className="sw-salary-history" title="Salary History" subtitle={[history.staff.name||history.staff.employee_name,history.staff.employee_code,history.staff.joining_date?'Joined '+salaryDate(history.staff.joining_date):null].filter(Boolean).join(' · ')} close={close} footer={<><span/><button onClick={close}>Close</button></>}>
  <div className="mh-filters">
   <Filter label="All years" options={years} value={year} set={Year}/>
   <Filter label="All months" options={months} value={month} set={Month}/>
   <Filter label="All types" options={[{value:'gross',label:'Gross'},{value:'ctc',label:'CTC'}]} value={type} set={Type}/>
   <button onClick={()=>{Year('');Month('');Type('');}}>Clear filters</button>
  </div>
  <p>Showing {visible.length} of {rows.length} records · newest first</p>
  <Table rows={visible.map(row=>({...row,effective_from:salaryDate(row.effective_from),input_type:row.input_type==='ctc'?'CTC':'Gross'}))} columns={[['effective_from','Effective From'],['input_type','Type'],['frequency','Frequency'],['input_amount','Salary'],['gross_amount','Gross'],['reason','Reason'],['notes','Notes']]}/>
 </Dialog>;
}
export default function PayrollModule(){
 const session=useDatabaseSession(),readPage=()=>new URLSearchParams(window.location.search).get('payrollPage')||'salary';
 const [page,Page]=useState(readPage),[meta,Meta]=useState(null),[refresh,Refresh]=useState(0),[error,ErrorValue]=useState(''),[notice,Notice]=useState(''),[busy,Busy]=useState(false),[rows,Rows]=useState([]),[filters,Filters]=useState({}),[editor,EditorValue]=useState(null),[drawer,Drawer]=useState(null),[history,HistoryValue]=useState(null),[importOpen,ImportOpen]=useState(false),[guide,Guide]=useState(false),[index,Index]=useState(1),[size,Size]=useState(50),[selected,Selected]=useState([]);
 const openedCorrection=useRef('');
 useLayoutEffect(()=>{window.scrollTo({top:0,behavior:'instant'});},[page]);
 const reload=()=>{invalidatePayrollReads();Refresh(v=>v+1);},can=(feature,action='view')=>session.can('payroll.'+feature,action);
 usePayrollSourceRefresh(session.workspaceUser?.school?.id||session.user?.school?.id,reload,page!=='settings');
 const task=async(fn,message)=>{Busy(true);ErrorValue('');Notice('');try{const value=await fn();if(message)Notice(message);return value;}catch(e){ErrorValue(e.message);return undefined;}finally{Busy(false);}};
 useEffect(()=>{const change=()=>{Page(readPage());Filters({});Index(1);Drawer(null);HistoryValue(null);EditorValue(null);ImportOpen(false);Notice('');Guide(false);};window.addEventListener('payroll:navigate',change);window.addEventListener('popstate',change);return()=>{window.removeEventListener('payroll:navigate',change);window.removeEventListener('popstate',change);};},[]);
 useEffect(()=>{let active=true;apiGet(endpoint+'/meta').then(data=>active&&Meta(data)).catch(e=>active&&ErrorValue(e.message));return()=>{active=false;};},[refresh,page]);
 useEffect(()=>{let active=true;Rows([]);ErrorValue('');if(!meta||!['salary','bank'].includes(page))return;const target=readPayrollCorrectionTarget(),targetKey=window.location.search;
  if(page==='salary'&&target.error){ErrorValue(target.error);return;}
  const path=page==='salary'?'/salary-summary?as_of='+encodeURIComponent(target.staffId&&target.date?target.date:today()):'/records/bank';
  apiGet(endpoint+path).then(data=>{if(!active)return;const saved=(page==='salary'?salaryRowsAtDate(data.rows,data.as_of):data.rows).map(r=>({...r,...(page==='bank'?(()=>{const c=meta.options.staff.find(c=>c.id===r.staff_id);return {department_id:c?.department_id,shift_id:c?.shift_id};})():{})})).sort((a,b)=>(a.name||a.employee_name||'').localeCompare(b.name||b.employee_name||''));Rows(saved);
   if(page==='salary'&&target.staffId&&openedCorrection.current!==targetKey){openedCorrection.current=targetKey;const employee=saved.find(row=>row.staff_id===target.staffId);if(!employee||!meta.options.staff.some(row=>row.id===target.staffId)){ErrorValue('This employee is unavailable in your school. Refresh the payroll list or ask an authorized administrator.');return;}if(!can('salary')){ErrorValue('Your role does not allow employee salary details.');return;}Drawer({...employee,correction_effective_from:target.date||undefined});Notice('Review the salary revision for '+(employee.name||employee.employee_name)+' covering '+(target.date||today())+'. Saving a revision is an explicit action.');}
  }).catch(e=>active&&ErrorValue(e.message));return()=>{active=false;};},[page,refresh,!!meta]);
 if(page==='bill-book')return <BillBookPage meta={meta} can={can} schoolName={session.user?.school?.name||''}/>;
 if(page==='salary-loan-2')return <SalaryLoan2Page canView={can('loans')} meta={meta} can={can} refresh={refresh}/>;
 if(!meta)return <div className="monitor-payroll"><p role="status">{error||'Loading employee payroll…'}</p><button onClick={reload}>Retry</button></div>;
 const isMasterPage=salaryMasterPages.some(([key])=>key===page);
 const title=page==='earning-deduction'?'Earning / Deduction Entry':page==='increments'?'Bulk Salary Increment':page==='mappings'?'Muster Mappings':[...payrollPages,...payrollOperations,...salaryMasterPages].find(([key])=>key===page)?.[1]||'Employee Salary';
 const subtitle={salary:'Each employee has an individual salary.',bank:'Bank name, IFSC and account number per employee.',days:'Choose how each employee’s salary days are calculated.',increments:'Apply CTC increment by category, department or shift — gross is derived from CTC plan.',payslips:'View payslips in preview, then download PDF when ready.',settings:'Configure payroll settings separately for each financial year.',mappings:'Manage attendance aggregation and split mappings.',bonus:'Eligible and not eligible employees by bonus run.',gratuity:'Eligible and not eligible employees by gratuity run.'}[page];
 const lookup=(kind,id)=>meta.options[kind].find(o=>o.id===id)?.label;
 const filtered=filterEmployees(rows,filters,meta).filter(r=>(!filters.type||r.input_type===filters.type)&&(!filters.mode||(filters.mode==='law'?r.statutory_basic!=null:r.revision_id&&r.statutory_basic==null))&&(!filters.basis||r.basis===filters.basis)&&(!filters.bankStatus||(filters.bankStatus==='complete')===!!(r.bank_name&&r.ifsc_code&&r.bank_account_number)));
 const visiblePage=Math.min(index,Math.max(1,Math.ceil(filtered.length/size)));
 const setFilter=(patch)=>{Filters({...filters,...patch});Index(1);};
 const pageRows=page==='bank'?filtered:filtered.slice((visiblePage-1)*size,visiblePage*size),configured=filtered.filter(r=>r.revision_id),average=key=>{const valid=configured.filter(r=>r[key]!==null),currencies=new Set(valid.map(r=>r.currency));return valid.length&&currencies.size===1?amount(valid.reduce((n,r)=>n+Number(r[key]),0)/valid.length,valid[0].currency):'—';};
 const openHistory=staff=>task(async()=>HistoryValue({staff,rows:(await apiGet(endpoint+'/records/revisions')).rows.filter(r=>r.staff_id===staff.staff_id)}));
 const edit=(kind,record)=>EditorValue({kind,record});
 const save=body=>task(async()=>{const {kind,record}=editor,def=meta.forms[kind],key=record?.[def.key||'id'];await (key&&!['bank','employees','days','assignments'].includes(kind)?apiPatch(endpoint+'/records/'+kind+'/'+key,body):apiPost(endpoint+'/records/'+kind,body));EditorValue(null);reload();},'Changes saved.');
 const saveDays=(row,patch)=>task(async()=>{const body=Object.fromEntries(meta.forms.employees.fields.map(f=>[f.name,row[f.name]??null]));await apiPost(endpoint+'/records/employees',{...body,...patch});reload();},'Salary-day setup saved.');
 return <div className={"monitor-payroll mh-page-"+page} aria-busy={busy}>
  <div className="mh-breadcrumb">Dashboard <span>›</span> {isMasterPage?'Salary Masters':'Salary Payroll'} <span>›</span><strong>{title}</strong></div>
  {!isMasterPage&&<header className="mh-page-heading"><div><h1>{title}</h1>{subtitle&&<p>{session.user?.school?.name?session.user.school.name+' · ':''}{subtitle}</p>}</div></header>}
  {error&&<div className="mh-alert error" role="alert">{error}</div>}{notice&&<div className="mh-alert success" role="status"><Check size={16}/>{notice}</div>}{busy&&<p className="mh-loading" role="status">Processing…</p>}
  {!can(payrollFeature(page))?<p role="alert">Your role does not allow this page.</p>:<>
  {['salary','bank'].includes(page)&&<>
   <div className="mh-callout"><p><Info size={16}/>{page==='salary'?(rows[0]?.correction_effective_from&&rows[0].correction_effective_from!==today()?'Salary as of '+salaryDate(rows[0].correction_effective_from)+'. Later revisions are not shown. Set salary uses this date.':'Payroll uses the salary rule effective for each month. The list shows each employee’s current rule.'):'Set bank details for payroll register and bank transfer. Use Import Excel for first-time bulk setup.'}</p><div className="mh-inline-actions">{page==='salary'&&<button aria-expanded={guide} onClick={()=>Guide(!guide)}><Info size={14}/>Guide⌄</button>}<button disabled={!can(page==='bank'?'bank':'salary','create')} onClick={()=>ImportOpen(true)}><Upload size={14}/>{page==='salary'?'Import Salary':'Import Bank Details'}</button>{page==='salary'&&<a className="sw-payroll-button" href={payrollHref('increments')} onClick={event=>{if(event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;event.preventDefault();navigatePayroll('increments');}}><ArrowUpRight size={14}/>Bulk Increment</a>}</div></div>
   {guide&&<div className="mh-alert"><p>Open an employee’s salary to compare the current salary with a draft. Changes create an effective-date revision. Increments apply to CTC; arrears are recorded separately. Missing policy inputs must be configured first.</p></div>}
  </>}
  {['salary','bank'].includes(page)&&<div className="mh-card mh-register">
   <EmployeeFilters meta={meta} filters={filters} set={v=>{Filters(v);Index(1);}} extra={<>
    {page==='salary'&&<><Filter label="All Types" options={meta.choices.filter(c=>c.kind==='salary_type').map(c=>({value:c.value,label:c.label}))} value={filters.type} set={type=>setFilter({type})}/><Filter label="All Modes" options={[{value:'actual',label:'Actual'},{value:'law',label:'As Per Law'}]} value={filters.mode} set={mode=>setFilter({mode})}/></>}
    {page==='bank'&&<Filter label="All" options={[{value:'complete',label:'Complete'},{value:'missing',label:'Missing'}]} value={filters.bankStatus} set={bankStatus=>Filters({...filters,bankStatus})}/>}
    {page==='days'&&<Filter label="All bases" options={meta.choices.filter(c=>c.kind==='basis').map(c=>({value:c.value,label:c.label}))} value={filters.basis} set={basis=>Filters({...filters,basis})}/>}
   </>}>{page==='salary'&&<PageSize size={size} setSize={value=>{Size(value);Index(1);}}/>}</EmployeeFilters>
   {page==='salary'&&<div className="sw-salary-range">{filtered.length?(visiblePage-1)*size+1:0} – {Math.min(visiblePage*size,filtered.length)} of {filtered.length} employees</div>}
    {page==='salary'&&<Metrics items={[["Salary Configured",configured.length+' / '+filtered.length,'Employees (filtered)','green'],['Pending Salary',filtered.length-configured.length,null,'orange'],['Average Gross',average('gross'),null,'green'],['Average Total CTC',average('total_ctc'),null,'blue']]}/>}
   {page==='days'&&selected.length>0&&<div className="mh-bulk-bar"><span>{selected.length} employees selected</span><button onClick={()=>EditorValue({bulkDays:true})}>Update selected employees</button></div>}
    <div className="mh-table-wrap"><table className="mh-table">{page==='salary'&&<colgroup>{[4,14,8,10,8,9,15,11,11,10].map((width,i)=><col key={i} style={{width:width+'%'}}/>)}</colgroup>}<thead><tr>{page==='days'&&<th><input aria-label="Select visible employees" type="checkbox" checked={!!pageRows.length&&pageRows.every(r=>selected.includes(r.staff_id))} onChange={e=>Selected(e.target.checked?[...new Set([...selected,...pageRows.map(r=>r.staff_id)])]:selected.filter(id=>!pageRows.some(r=>r.staff_id===id)))}/></th>}{(page==='salary'?['#','Employee','Category','Department','Shift','Salary Type','Salary','Total CTC','Effective','Actions']:page==='bank'?['Code','Name','Department','Bank Name','IFSC','Account No.','Status','Action']:['Code','Name','Department','Category','Salary Calculation Basis','Fixed Salary','Eligibility']).map(h=><th key={h}>{h}</th>)}</tr></thead><tbody>
   {pageRows.map((r,i)=>{const staff=meta.options.staff.find(s=>s.id===r.staff_id),category=lookup('categories',staff?.category_id),name=r.name||r.employee_name;return <tr key={r.staff_id}>
    {page==='days'&&<td><input aria-label={'Select '+name} type="checkbox" checked={selected.includes(r.staff_id)} onChange={e=>Selected(e.target.checked?[...selected,r.staff_id]:selected.filter(id=>id!==r.staff_id))}/></td>}
    {page==='salary'?<>
     <td>{(visiblePage-1)*size+i+1}</td>
     <td className="mh-employee"><strong title={name}>{name}</strong>{r.employee_code&&<small>{r.employee_code}</small>}</td>
     <td>{category||'—'}</td><td>{lookup('departments',r.department_id)||'—'}</td><td>{lookup('shifts',r.shift_id)||'—'}</td>
     <td>{r.revision_id?<div className="sw-salary-badges"><span className={'mh-badge '+(r.input_type==='ctc'?'blue':'green')}>{r.input_type==='ctc'?'CTC':'Gross'}</span><span className={'mh-badge '+(r.statutory_basic==null?'actual':'law')}>{modeLabel(r)}</span></div>:'—'}</td>
     <td><button className="mh-salary-value" title="Edit salary from Salary Details" onClick={()=>Drawer(r)}>{r.amount==null?'Set salary':salaryMoney(r.amount,r.currency)}{r.frequency&&<small>/{r.frequency==='month'?'mo':'day'}</small>}</button></td>
      <td><div className="mh-salary-auto"><small>TOTAL CTC / MO</small><strong title={r.issue||undefined}>{salaryMoney(r.total_ctc,r.currency)}</strong>{r.issue&&<small className="mh-issue">{r.issue}</small>}</div></td>
     <td>{r.effective_from?<button className="mh-text-button sw-salary-effective" onClick={()=>openHistory(r)}><span>{salaryDate(r.effective_from)}</span><small>{modeLabel(r)}</small></button>:<span className="sw-no-salary">No Salary</span>}</td>
     <td><div className="mh-row-actions">
      <button className="mh-action-salary-details" aria-label={'Salary Details for '+name} title="Salary Details" onClick={()=>Drawer(r)}><Wallet size={16}/></button>
      <button className="mh-action-increment" disabled={!can('increments')} aria-label={'Add Increment for '+name} title="Add Increment" onClick={()=>Drawer({...r,increment:true})}><TrendingUp size={16}/></button>
      <button className="mh-action-history" aria-label={'History for '+name} title="View Full History" onClick={()=>openHistory(r)}><History size={16}/></button>
     </div></td>
    </>:
    page==='bank'?<><td>{display(r.employee_code)}</td><td>{name}</td><td>{display(lookup('departments',r.department_id))}</td><td>{display(r.bank_name)}</td><td className="mh-monospace">{display(r.ifsc_code)}</td><td className="mh-monospace">{display(r.bank_account_number)}</td><td><span className={'mh-badge '+(r.bank_name&&r.ifsc_code&&r.bank_account_number?'green':'yellow')}>{r.bank_name&&r.ifsc_code&&r.bank_account_number?'Complete':'Missing'}</span></td><td><button className="mh-text-button" onClick={()=>edit('bank',r)}><Pencil size={14}/>Edit</button></td></>:
    <><td>{display(r.employee_code)}</td><td><strong>{name}</strong></td><td>{display(lookup('departments',r.department_id))}</td><td>{display(category)}</td><td><select aria-label={'Salary basis for '+name} disabled={busy||!can('days','create')} value={r.basis||''} onChange={e=>saveDays(r,{basis:e.target.value})}><option value="">—</option>{meta.choices.filter(c=>c.kind==='basis').map(c=><option key={c.value} value={c.value}>{c.label}</option>)}</select></td><td><button className={'mh-toggle '+(r.fixed_salary?'on':'')} disabled={busy||!r.basis||!can('days','create')} onClick={()=>saveDays(r,{fixed_salary:r.fixed_salary!==true})}><span/>{r.fixed_salary==null?'—':r.fixed_salary?'On':'Off'}</button></td><td><button className="mh-text-button" onClick={()=>edit('employees',r)}>Configure</button></td></>}
   </tr>;})}</tbody></table>{!pageRows.length&&<Empty/>}</div>
   {page!=='bank'&&<Pager count={filtered.length} page={visiblePage} set={Index} size={size} setSize={Size} showSize={page!=='salary'}/>}
  </div>}
  {page==='days'&&<SalaryDays meta={meta} can={can} reload={reload} correctionTarget={readPayrollCorrectionTarget()}/>}
  {page==='increments'&&<IncrementWizard sourceVersion={refresh} meta={meta} task={task} can={can} saved={reload}/>}
  {page==='earning-deduction'&&<EarningDeduction schoolName={session.user?.school?.name} meta={meta} canSave={can('salary','edit')} canCreateComponent={can('settings','create')} canManageComponents={can('settings','edit')} canDeleteComponent={can('components','delete')} onSync={reload} correctionTarget={readPayrollCorrectionTarget()}/>}
  {page==='bank-masters'&&<BankMasters meta={meta} task={task} can={can} reload={reload} busy={busy} schoolName={session.user?.school?.name}/>}
  {isMasterPage&&page!=='bank-masters'&&<SalaryMasters correctionTarget={readPayrollCorrectionTarget()} key={page} page={page} title={title} meta={meta} task={task} can={can} reload={reload} busy={busy} schoolName={session.user?.school?.name}/>}
  {page==='settings'&&<PayrollSettings meta={meta} task={task} can={can} reload={reload} correctionTarget={readPayrollCorrectionTarget()}/>}
  {['payslips','mappings','bonus','gratuity'].includes(page)&&<PayrollReports key={page} page={page} meta={meta} task={task} can={can} reload={reload}/>}
  {['runs','loans','payments'].includes(page)&&<PayrollOperations key={page} initialTab={page} embedded/>}
  </>}
  {drawer&&<SalaryDrawer key={drawer.staff_id} sourceVersion={refresh} employee={drawer} employees={filtered} meta={meta} can={can} task={task} busy={busy} close={()=>Drawer(null)} change={Drawer} history={openHistory} saved={()=>{Drawer(null);reload();}}/>}
  {history&&<SalaryHistory history={history} close={()=>HistoryValue(null)}/>}
  {editor?.kind==='bank'&&<BankEditor meta={meta} record={editor.record} can={can} busy={busy} close={()=>EditorValue(null)} save={save}/>}
  {editor?.kind&&editor.kind!=='bank'&&<div className="mh-editor"><Editor key={editor.kind+JSON.stringify(editor.record)} meta={{...meta,forms:{...meta.forms,[editor.kind]:{...meta.forms[editor.kind],fields:meta.forms[editor.kind].fields.filter(f=>(!editor.record?.staff_id||f.name!=='staff_id')&&(editor.kind!=='components'||f.name!=='code'))}}}} kind={editor.kind} record={editor.record} close={()=>EditorValue(null)} save={body=>save({...body,...(editor.record?.staff_id?{staff_id:editor.record.staff_id}:{})})}/></div>}
  {editor?.bulkDays&&<BulkDays meta={meta} selected={selected} rows={rows} task={task} close={()=>EditorValue(null)} saved={()=>{EditorValue(null);Selected([]);reload();}}/>}
  {importOpen&&page==='salary'&&<SalaryImport staff={meta.options.staff} task={task} busy={busy} close={()=>ImportOpen(false)} saved={count=>{ImportOpen(false);Notice(count===1?'1 employee salary imported.':count+' employee salaries imported.');reload();}}/>}
  {importOpen&&page==='bank'&&<Dialog title="Import Employee Bank Details" subtitle="Download template, fill bank_name, ifsc_code and account_number, preview, then import." close={()=>ImportOpen(false)}><BulkImport kind="bank" meta={meta} task={task} close={()=>ImportOpen(false)} done={()=>{ImportOpen(false);reload();}}/></Dialog>}
 </div>;
}
function BulkDays({meta,selected,rows,task,close,saved}){
 const [basis,Basis]=useState(''),[fixed,Fixed]=useState('');
 return <Dialog title="Update Salary Days" subtitle={selected.length+' selected employees'} close={close} footer={<><button onClick={close}>Cancel</button><button className="mh-primary" onClick={()=>task(async()=>{if(!basis&&fixed==='')throw Error('Choose a basis or fixed-salary setting.');const input=selected.map(id=>{const row=rows.find(r=>r.staff_id===id),body=Object.fromEntries(meta.forms.employees.fields.map(f=>[f.name,row[f.name]??null]));return {...body,...(basis?{basis}:{}),...(fixed!==''?{fixed_salary:fixed==='true'}:{})};});await apiPost(endpoint+'/import/employees',{rows:input,preview:false});saved();},'Selected employees updated.')}>Save Changes</button></>}><Field meta={meta} f={{label:'Salary Calculation Basis',choices:'basis'}} value={basis} set={Basis}/><Field meta={meta} f={{label:'Fixed Salary',boolean:true}} value={fixed===''?null:fixed==='true'} set={v=>Fixed(v===null?'':String(v))}/></Dialog>;
}
