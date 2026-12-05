import React,{useEffect,useMemo,useState} from 'react';
import {ArrowLeft,Download,FileSpreadsheet,Landmark,Search} from 'lucide-react';
import {apiGet,downloadApiFile} from './payrollApi.js';
import './monthlyPayrollReports.css';
import { appLocale, currencyCode } from "../../school-locale.js";

const paths={muster:'muster',register:'salary-register',challan:'challans'};
const labels={muster:'Attendance Muster',register:'Excel View',challan:'Statutory Challan Report'};
const missing=value=>value===null||value===undefined||value===''?'—':String(value);
const money=(value,currency)=>{
 if(value===null||value===undefined||!currency||!Number.isFinite(Number(value)))return '—';
 try{return new Intl.NumberFormat(appLocale(),{style:'currency',currency,minimumFractionDigits:2,maximumFractionDigits:2}).format(Number(value));}catch{return '—';}
};
const firstMonthDate=month=>/^\d{4}-(0[1-9]|1[0-2])$/.test(month)?`${month}-01`:null;
const periodEnd=month=>{const start=firstMonthDate(month);if(!start)return null;const [year,number]=month.split('-').map(Number);return `${month}-${String(new Date(Date.UTC(year,number,0)).getUTCDate()).padStart(2,'0')}`;};
const rangeText=month=>firstMonthDate(month)?`${firstMonthDate(month)} → ${periodEnd(month)}`:'—';

export function reportUrl(mode,month,runId,format,filters={}){
 if(!paths[mode]||!firstMonthDate(month))throw new Error('Choose a valid payroll report and month.');
 const query=new URLSearchParams({month});
 if(runId)query.set('run_id',runId);
 if(format)query.set('format',format);
 for(const key of ['search','category','department','shift','status'])if(filters[key])query.set(key,filters[key]);
 return `/payroll/${paths[mode]}?${query}`;
}

export function filterReportRows(rows,{search='',category='',department='',shift='',status=''}={}){
 const needle=search.trim().toLocaleLowerCase();
 return (rows||[]).filter(row=>{
  if(needle&&!`${row.employee_name||''} ${row.employee_code||''}`.toLocaleLowerCase().includes(needle))return false;
  return (!category||row.category===category)&&(!department||row.department===department)&&(!shift||row.shift===shift)&&(!status||row.lock_status===status);
 });
}

export function challanTotalsForRows(rows){
 const totals={};
 const cents=value=>{const text=String(value);if(!/^\d+(?:\.\d{1,2})?$/.test(text))return null;const [whole,fraction='']=text.split('.');return BigInt(whole)*100n+BigInt(fraction.padEnd(2,'0'));};
 const decimal=value=>`${value/100n}.${String(value%100n).padStart(2,'0')}`;
 for(const row of rows||[]){
  const currency=row.currency||currencyCode(),group=totals[currency]||(totals[currency]={account_1:null,account_2:null,account_10:null,pf_deposit:null,employee_pf:null,pf_wages:null,employer_pf:null,esi:null,pt:null});
  for(const [field,source] of [['account_1','account_1'],['account_2','account_2'],['account_10','account_10'],['pf_deposit','challan'],['employee_pf','employee_pf'],['employer_pf','employer_pf'],['esi','esic'],['pt','pt']]){
   if(row[source]===null||row[source]===undefined)continue;
   const amount=cents(row[source]);if(amount===null)continue;
   group[field]=decimal((group[field]===null?0n:cents(group[field]))+amount);
  }
 }
 return totals;
}

const options=(rows,key)=>[...new Set(rows.map(row=>row[key]).filter(value=>value!==null&&value!==undefined&&value!==''))].sort((a,b)=>String(a).localeCompare(String(b)));

function ReportFilters({rows,filters,setFilters}){
 const [draft,SetDraft]=useState(filters.search);
 useEffect(()=>SetDraft(filters.search),[filters.search]);
 const update=(key,value)=>setFilters(current=>({...current,[key]:value}));
 return <form className="mpr-filters" onSubmit={event=>{event.preventDefault();update('search',draft);}}>
  <label className="mpr-search"><Search size={15}/><input aria-label="Search name or code" placeholder="Search name or code..." value={draft} onChange={event=>SetDraft(event.target.value)}/></label>
  {([['category','All Categories','category'],['department','All Departments','department'],['shift','All Shifts','shift'],['status','All Lock Status','lock_status']]).map(([key,title,field])=><select key={key} aria-label={title} value={filters[key]} onChange={event=>update(key,event.target.value)}><option value="">{title}</option>{options(rows,field).map(value=><option key={value} value={value}>{value==='locked'?'Locked':value==='draft'?'Open':value}</option>)}</select>)}
  <button type="submit">Search</button>
 </form>;
}

function RegisterTable({rows}){
 const components=type=>[...new Map(rows.flatMap(row=>(row.breakdown||[]).filter(line=>line.type===type&&line.key!=='OVERTIME').map(line=>[line.key,line.label]))).entries()];
 const earnings=components('earning'),deductions=components('deduction');
 const lineAmount=(row,key)=>{const line=(row.breakdown||[]).find(item=>item.key===key);return line?money(line.amount,row.currency):'—';};
 const earnedCtc=row=>row.earned_ctc==null?money(Number(row.gross||0)+Number(row.employer_cost||0),row.currency):money(row.earned_ctc,row.currency);
 return <div className="mpr-scroll" role="region" aria-label="Salary register table" tabIndex={0}><table className="mpr-table"><thead><tr className="mpr-groups"><th colSpan="6">Employee</th><th>Rate</th><th colSpan="2">Attendance</th><th>Overtime</th><th colSpan={earnings.length+1}>Earnings</th><th colSpan={deductions.length+1}>Deductions</th><th>Bank</th><th className="mpr-positive">Net</th><th colSpan="2">CTC</th><th>Payment</th><th>Lock</th></tr><tr><th>#</th><th>Code</th><th>Name</th><th>Category</th><th>Department</th><th>Shift</th><th>Monthly gross rate</th><th>Work</th><th>Paid</th><th>OT amount</th>{earnings.map(([key,label])=><th key={key}>{label}</th>)}<th>Total salary</th>{deductions.map(([key,label])=><th key={key}>{label}</th>)}<th>Total deductions</th><th>Account</th><th>Net</th><th>Earned CTC</th><th>Contract CTC</th><th>Recorded</th><th>Status</th></tr></thead><tbody>{rows.map((row,index)=><tr key={row.entry_id||`${row.run_id}-${row.staff_id}-${index}`}><td>{index+1}</td><td>{missing(row.employee_code)}</td><td className="mpr-employee">{missing(row.employee_name)}</td><td>{missing(row.category)}</td><td>{missing(row.department)}</td><td>{missing(row.shift)}</td><td>{money(row.rate,row.currency)}</td><td>{missing(row.base_days)}</td><td>{missing(row.paid_days)}</td><td>{lineAmount(row,'OVERTIME')}</td>{earnings.map(([key])=><td key={key}>{lineAmount(row,key)}</td>)}<td>{money(row.gross,row.currency)}</td>{deductions.map(([key])=><td key={key} className="mpr-negative">{lineAmount(row,key)}</td>)}<td className="mpr-negative">{money(row.deductions,row.currency)}</td><td>{missing(row.bank)}</td><td className="mpr-positive">{money(row.net,row.currency)}</td><td>{earnedCtc(row)}</td><td>{money(row.contract_ctc,row.currency)}</td><td>{money(row.paid,row.currency)}</td><td><span className={'mpr-status '+(row.lock_status==='locked'?'locked':'open')}>{row.lock_status==='locked'?'Locked':'Open'}</span></td></tr>)}</tbody></table></div>;
}

function MusterTable({days,rows}){
 return <div className="mpr-scroll" role="region" aria-label="Attendance muster table" tabIndex={0}><table className="mpr-table mpr-muster-table"><thead><tr><th>Code</th><th>Employee</th>{days.map(day=><th key={day} title={day}>{day.slice(-2)}</th>)}<th>Present</th><th>Absent</th><th>Leave</th><th>Late</th><th>Missing</th></tr></thead><tbody>{rows.map((row,index)=>{const daily=new Map((row.daily||[]).map(day=>[day.date,day.status]));return <tr key={row.staff_id||index}><td>{missing(row.employee_code)}</td><td className="mpr-employee">{missing(row.employee_name)}</td>{days.map(day=><td key={day} className="mpr-day">{missing(daily.get(day))}</td>)}<td>{missing(row.total_present)}</td><td>{missing(row.total_absent)}</td><td>{missing(row.total_leave)}</td><td>{missing(row.total_late)}</td><td>{missing(row.missing_days)}</td></tr>;})}</tbody></table></div>;
}

export function ChallanCards({data}){
 const groups=Object.entries(data?.totals_by_currency||{}).map(([currency,totals])=>({currency,...totals}));
 if(!groups.length)return <p className="mpr-muted">No saved statutory amounts are available for this payroll period.</p>;
 const cards=[['account_1','A/C 1 — Employees PF','Employee PF + employer EPF'],['account_2','A/C 2 — Pension (EPS)','Employer EPS'],['account_10','A/C 10 — Admin','Saved administration contribution'],['pf_deposit','Total PF Deposit','A/C 1 + 2 + 10'],['employee_pf','Employee PF total','Employee contribution']];
 return groups.map(group=><section key={group.currency} className="mpr-challan-group" aria-label={`${group.currency} PF challan totals`}><h3>{group.currency} · EPFO PF Challan</h3><div className="mpr-challan-cards">{cards.map(([key,title,note])=><div key={key}><small>{title}</small><p>{note}</p><strong>{money(group[key],group.currency)}</strong></div>)}</div><div className="mpr-challan-totals"><span>PF wages: <strong>{money(group.pf_wages,group.currency)}</strong></span><span>Employer share: <strong>{money(group.employer_pf,group.currency)}</strong></span><span>ESIC total: <strong>{money(group.esi,group.currency)}</strong></span><span>Professional tax: <strong>{money(group.pt,group.currency)}</strong></span></div></section>);
}

export function ChallanTable({rows}){
 const fields=[['employee_code','Code'],['employee_name','Employee'],['department','Dept'],['uan','UAN'],['paid','Paid'],['gross','Gross'],['pf_wages','PF Wages'],['employee_pf','Emp PF'],['eps','EPS'],['employer_pf','EPF Empr'],['admin','Admin'],['account_1','A/C 1'],['account_2','A/C 2'],['account_10','A/C 10'],['challan','Challan'],['esic','ESIC'],['pt','PT']];
 const moneyFields=new Set(fields.slice(5).map(([key])=>key));
 return <div className="mpr-scroll" role="region" aria-label="Statutory challan table" tabIndex={0}><table className="mpr-table"><thead><tr><th>#</th>{fields.map(([key,label])=><th key={key}>{label}</th>)}</tr></thead><tbody>{rows.map((row,index)=><tr key={row.entry_id||`${row.run_id}-${row.staff_id}-${index}`}><td>{index+1}</td>{fields.map(([key])=><td key={key} className={['employee_pf','pt'].includes(key)?'mpr-negative':''}>{moneyFields.has(key)?money(row[key],row.currency):missing(row[key])}</td>)}</tr>)}</tbody></table></div>;
}

export default function MonthlyPayrollReports({month,mode='register',runId=null,onBack=()=>{},onModeChange=()=>{}}){
 const [data,Data]=useState(null),[loading,Loading]=useState(true),[error,ErrorMessage]=useState(''),[downloading,Downloading]=useState(false);
 const [filters,SetFilters]=useState({search:'',category:'',department:'',shift:'',status:''});
 const [page,Page]=useState(1),[size,Size]=useState(50);
 useEffect(()=>{let active=true;Data(null);ErrorMessage('');Loading(true);SetFilters({search:'',category:'',department:'',shift:'',status:''});Page(1);apiGet(reportUrl(mode,month,runId)).then(result=>{if(active)Data(result);}).catch(error=>{if(active)ErrorMessage(error.message);}).finally(()=>{if(active)Loading(false);});return()=>{active=false;};},[mode,month,runId]);
 const rows=useMemo(()=>filterReportRows(data?.rows||[],filters),[data,filters]);
 const maxPage=Math.max(1,Math.ceil(rows.length/size)),currentPage=Math.min(page,maxPage),visible=rows.slice((currentPage-1)*size,currentPage*size);
 const exportReport=async format=>{Downloading(true);ErrorMessage('');try{await downloadApiFile(reportUrl(mode,month,runId,format,filters),`${mode}-${month}.${format}`);}catch(error){ErrorMessage(error.message);}finally{Downloading(false);}};
 const runCount=data?.runs?.length;
 return <section className="mpr-page" aria-busy={loading||downloading}>
  <div className="mpr-breadcrumb"><button type="button" onClick={onBack}>Generate Payroll</button><span>›</span><span>{labels[mode]||'Payroll Report'}</span></div>
  <header className="mpr-title"><div><h1>{labels[mode]||'Payroll Report'}</h1><p>{month} Payroll · {rangeText(month)}{runCount!=null?` · ${runCount} run${runCount===1?'':'s'}`:''}</p></div></header>
  <div className="mpr-actions"><strong>{labels[mode]}</strong><span>{month} Payroll · {rangeText(month)}</span><div><button type="button" onClick={onBack}><ArrowLeft size={15}/>Detail View</button>{mode!=='register'&&<button type="button" onClick={()=>onModeChange('register')}><FileSpreadsheet size={15}/>Excel View</button>}{mode!=='challan'&&<button type="button" onClick={()=>onModeChange('challan')}><Landmark size={15}/>Challan Report</button>}{mode!=='muster'&&<button type="button" onClick={()=>onModeChange('muster')}>Attendance Muster</button>}<button type="button" className="mpr-primary" disabled={loading||downloading||!data} onClick={()=>exportReport('xlsx')}><Download size={15}/>{downloading?'Preparing…':'Download Excel'}</button>{mode==='muster'&&<button type="button" disabled={loading||downloading||!data} onClick={()=>exportReport('pdf')}><Download size={15}/>Download PDF file</button>}</div></div>
  {error&&<div className="mpr-error" role="alert">{error}<button type="button" onClick={()=>{Data(null);Loading(true);ErrorMessage('');apiGet(reportUrl(mode,month,runId)).then(Data).catch(e=>ErrorMessage(e.message)).finally(()=>Loading(false));}}>Retry</button></div>}
  {mode==='challan'&&data&&<><p className="mpr-muted">Saved payroll contributions for review. File or pay the statutory challan in the relevant government portal.</p><ChallanCards data={{totals_by_currency:challanTotalsForRows(rows)}}/></>}
  {data&&<ReportFilters rows={data.rows||[]} filters={filters} setFilters={value=>{SetFilters(value);Page(1);}}/>}
  {loading?<p className="mpr-muted" role="status">Loading {labels[mode]}…</p>:data&&<>{rows.length?mode==='muster'?<MusterTable days={data.days||[]} rows={visible}/>:mode==='challan'?<ChallanTable rows={visible}/>:<RegisterTable rows={visible}/>:<p className="mpr-empty">{data.rows?.length?'No employees match these filters.':'No saved payroll records for this report.'}</p>}{rows.length>0&&<div className="mpr-pages"><span>Showing {(currentPage-1)*size+1} to {Math.min(currentPage*size,rows.length)} of {rows.length} employees</span><label>Rows per page<select aria-label="Rows per page" value={size} onChange={event=>{Size(Number(event.target.value));Page(1);}}>{[25,50,100].map(value=><option key={value}>{value}</option>)}</select></label><button type="button" disabled={currentPage===1} onClick={()=>Page(currentPage-1)}>Previous</button><span>{currentPage} / {maxPage}</span><button type="button" disabled={currentPage>=maxPage} onClick={()=>Page(currentPage+1)}>Next</button></div>}</>}
 </section>;
}
