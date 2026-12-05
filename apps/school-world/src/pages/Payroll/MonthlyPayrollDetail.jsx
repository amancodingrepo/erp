import React,{useEffect,useId,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {ArrowLeft, BookOpen, CalendarDays, ChevronDown, Clock3, Download, Eye, FileDown, FileSpreadsheet, FileText, Landmark, ListTree, LockKeyhole, RefreshCw, Search as SearchIcon, SlidersHorizontal} from 'lucide-react';
import './monthlyPayrollDetail.css';
import PayrollLossOfPay from './PayrollLossOfPay.jsx';
import {navigatePayroll} from './payrollNavigation.js';
import { appLocale, currencyCode } from "../../school-locale.js";

const amount=(value,currency)=>new Intl.NumberFormat(appLocale(),{style:'currency',currency:currency||currencyCode(),minimumFractionDigits:2,maximumFractionDigits:2}).format(Number(value)||0);
const decimal=value=>String(Number(value||0));
const monthTitle=value=>new Intl.DateTimeFormat(appLocale(),{month:'long',year:'numeric'}).format(new Date(Number(value.slice(0,4)),Number(value.slice(5,7))-1,1));

function PaidDays({entry,expanded,onToggle}){
  const tooltipId=useId();
  const [position,Position]=useState(null);
  const show=event=>{
    const bounds=event.currentTarget.getBoundingClientRect();
    Position({left:Math.min(innerWidth-124,Math.max(124,bounds.left+bounds.width/2)),top:bounds.bottom+100>innerHeight?bounds.top-6:bounds.bottom+6,above:bounds.bottom+100>innerHeight});
  };
  useEffect(()=>{
    if(!position)return;
    const hide=()=>Position(null);
    window.addEventListener('scroll',hide,true);
    window.addEventListener('resize',hide);
    return ()=>{window.removeEventListener('scroll',hide,true);window.removeEventListener('resize',hide);};
  },[position]);
  return <>
    <button type="button" className="pr-run-days" aria-label={`${decimal(entry.paid_days)} of ${decimal(entry.base_days)} paid days for ${entry.employee_name}`} aria-expanded={expanded} aria-describedby={position?tooltipId:undefined}
      onMouseEnter={show} onMouseLeave={event=>{if(document.activeElement!==event.currentTarget)Position(null);}} onFocus={show} onBlur={()=>Position(null)}
      onKeyDown={event=>{if(event.key==='Escape')Position(null);}} onClick={()=>{Position(null);onToggle();}}>
      <strong>{decimal(entry.paid_days)}/{decimal(entry.base_days)}</strong>
      <small>Base {decimal(entry.base_days)}</small>
    </button>
    {position&&createPortal(<div id={tooltipId} className="pr-run-days-tooltip" role="tooltip" data-above={position.above} style={{left:position.left,top:position.top}}>
      <strong>Paid days · {entry.employee_name}</strong>
      <span>{decimal(entry.paid_days)} paid days / {decimal(entry.base_days)} base days</span>
      <span>Open the breakdown for saved payroll details.</span>
    </div>,document.body)}
  </>;
}

export default function MonthlyPayrollDetail({detail,meta,schoolName='',guideNotes='',busy=false,canLock=false,onLock,onCustomize,onBack,onReport,onReportExport,onExport,onBankExport,payslipsHref,onPayslip,onPayments,onRegenerateEntry,onLockEntry}){
  const {run,entries=[],lines=[],review_notices:reviewNotices=[]}=detail;
  const locked=run.status==='locked';
  const [search,Search]=useState(''),[category,Category]=useState(''),[department,Department]=useState(''),[shift,Shift]=useState(''),[sort,Sort]=useState('pay'),[days,Days]=useState('all'),[scope,Scope]=useState('all'),[pageSize,PageSize]=useState(50),[page,Page]=useState(1),[expanded,Expanded]=useState(null),[reports,Reports]=useState(false);
  const reportMenu=useRef(null);
  const reportsButton=useRef(null);
  useEffect(()=>{
    if(!reports)return;
    const closeOnOutside=event=>{if(!reportMenu.current?.contains(event.target))Reports(false);};
    const closeOnEscape=event=>{
      if(event.key!=='Escape')return;
      Reports(false);
      if(reportMenu.current?.contains(document.activeElement))reportsButton.current?.focus();
    };
    document.addEventListener('pointerdown',closeOnOutside);
    document.addEventListener('keydown',closeOnEscape);
    return ()=>{
      document.removeEventListener('pointerdown',closeOnOutside);
      document.removeEventListener('keydown',closeOnEscape);
    };
  },[reports]);
  const staff=new Map((meta?.options?.staff||[]).map(item=>[item.id,item]));
  const categories=new Map((meta?.options?.categories||[]).map(item=>[item.id,item.label]));
  const departments=new Map((meta?.options?.departments||[]).map(item=>[item.id,item.label]));
  const shifts=new Map((meta?.options?.shifts||[]).map(item=>[item.id,item.label]));
  const entryLines=new Map();
  const adjustedEntries=new Set();
  for(const line of lines){
    if(!entryLines.has(line.entry_id))entryLines.set(line.entry_id,[]);
    entryLines.get(line.entry_id).push(line);
    if(line.line_key?.startsWith('A_'))adjustedEntries.add(line.entry_id);
  }
  const labelFor=(entry,kind)=>(locked?entry['snapshot_'+kind+'_name']:entry['current_'+kind])||({category:categories,department:departments,shift:shifts}[kind]).get(staff.get(entry.staff_id)?.[kind+'_id'])||'—';
  const choices=kind=>[...new Set(entries.map(entry=>labelFor(entry,kind)))].filter(value=>value!=='—').sort((a,b)=>a.localeCompare(b));
  const filtered=(()=>{
    const q=search.trim().toLocaleLowerCase();
    return entries.filter(entry=>{
      const paidDays=Number(entry.paid_days);
      const inScope=scope==='all'||scope==='paid'&&paidDays>0||scope==='zero'&&paidDays===0||scope==='no-pay'&&entry.net!=null&&Number(entry.net)===0||scope==='locked'&&locked||scope==='adjusted'&&adjustedEntries.has(entry.id);
      return inScope&&(!q||`${entry.employee_name} ${entry.employee_code}`.toLocaleLowerCase().includes(q))&&(!category||labelFor(entry,'category')===category)&&(!department||labelFor(entry,'department')===department)&&(!shift||labelFor(entry,'shift')===shift)&&(days==='all'||(days==='zero'?paidDays===0:paidDays>0));
    }).sort((a,b)=>sort==='name'?a.employee_name.localeCompare(b.employee_name):sort==='days'?Number(b.paid_days)-Number(a.paid_days):Number(b.net)-Number(a.net));
  })();
  const currentPage=Math.min(page,Math.max(1,Math.ceil(filtered.length/pageSize)));
  const visible=filtered.slice((currentPage-1)*pageSize,currentPage*pageSize);
  const start=run.month.slice(0,7),[year,month]=start.split('-').map(Number),last=new Date(year,month,0).getDate();
  const moneyByCurrency=Object.entries(entries.reduce((s,e)=>{const c=e.currency||currencyCode();if(!s[c])s[c]={gross:0,net:0};s[c].gross+=Number(e.gross||0);s[c].net+=Number(e.net||0);return s;},{}));
  const noticesByMessage=new Map();
  for (const {message,name} of reviewNotices) {
    if (!noticesByMessage.has(message)) noticesByMessage.set(message,[]);
    noticesByMessage.get(message).push(name);
  }
  const update=(setter,value)=>{setter(value);Page(1);};
  return <div className="pr-run-detail">
    <section className="pr-run-command" aria-label="Payroll run summary">
    <div className="pr-run-header">
      <div>
        <h2>{monthTitle(start)} Payroll{schoolName&&` · ${schoolName}`}{Number(run.run_sequence)>1&&` · Run #${run.run_sequence}`} <span className={locked?'locked':'calculated'}>{locked?'LOCKED':'CALCULATED'}</span></h2>
        <div className="pr-run-meta">
          <span><CalendarDays size={13} aria-hidden="true"/>{start}-01 → {start}-{String(last).padStart(2,'0')}</span>
          <span title="The employees included in this saved run">Saved scope</span>
          {moneyByCurrency.map(([code,value])=><React.Fragment key={code}><span>Gross <strong>{amount(value.gross,code)}</strong></span><span>Net <strong>{amount(value.net,code)}</strong></span></React.Fragment>)}
          <span><strong>{entries.length}</strong> {entries.length===1?'employee':'employees'}</span>
          <span className="pr-run-state-count" data-locked={locked}>{locked?entries.length:0} locked · {locked?0:entries.length} open</span>
        </div>
      </div>
      <button type="button" onClick={onBack}><ArrowLeft aria-hidden="true" size={15}/>Back</button>
    </div>
    <div className="pr-run-actions">
      {onCustomize&&<>
        <button type="button" onClick={()=>onCustomize('regenerate')} disabled={busy||locked}><RefreshCw aria-hidden="true" size={15}/>Regenerate</button>
        <button type="button" onClick={()=>onCustomize('customize')} disabled={busy||run.status==='locked'}><SlidersHorizontal aria-hidden="true" size={15}/>Customize</button>
      </>}
      {run.status==='draft'&&canLock&&<button type="button" className="pr-primary" onClick={onLock} disabled={busy||detail.review_stale}><LockKeyhole aria-hidden="true" size={15}/>Lock {entries.length}</button>}
      <div className="pr-run-report-wrap" ref={reportMenu}>
        <button type="button" ref={reportsButton} aria-expanded={reports} onClick={()=>Reports(value=>!value)}><FileDown aria-hidden="true" size={15}/>Reports <ChevronDown aria-hidden="true" size={12}/></button>
        {reports&&<div className="pr-run-report-menu" role="group" aria-label="Payroll reports">
          <strong>ATTENDANCE MUSTER</strong>
          <button type="button" onClick={()=>{Reports(false);onReport('muster');}}><Eye size={14} aria-hidden="true"/>View on screen</button>
          {onReportExport&&<>
            <button type="button" onClick={()=>{Reports(false);onReportExport('muster','pdf');}}><Download size={14} aria-hidden="true"/>Download PDF file</button>
            <button type="button" onClick={()=>{Reports(false);onReportExport('muster','xlsx');}}><FileSpreadsheet size={14} aria-hidden="true"/>Download Excel file</button>
          </>}
          <strong>SALARY REGISTER</strong>
          <button type="button" onClick={()=>{Reports(false);onReport('register');}}><Eye size={14} aria-hidden="true"/>View on screen</button>
          {onReportExport&&<button type="button" onClick={()=>{Reports(false);onReportExport('register','xlsx');}}><FileSpreadsheet size={14} aria-hidden="true"/>Download Excel file</button>}
          {onExport&&<>
            <strong>PAYROLL EXPORT</strong>
            <button type="button" onClick={()=>{Reports(false);onExport('csv');}}><Download size={14} aria-hidden="true"/>Download CSV</button>
            <button type="button" onClick={()=>{Reports(false);onExport('xlsx');}}><FileSpreadsheet size={14} aria-hidden="true"/>Download Excel</button>
          </>}
        </div>}
      </div>
      <button type="button" onClick={()=>onReport('challan')}><Landmark aria-hidden="true" size={15}/>Challan</button>
      <button type="button" className="pr-run-bill pr-primary" disabled={busy||!entries.length||!locked||!payslipsHref} onClick={()=>navigatePayroll('bill-book',{payrollMonth:run.month.slice(0,7)})}><BookOpen aria-hidden="true" size={15}/>Generate Bill Book</button>
      {run.status==='locked'&&onBankExport&&<button type="button" onClick={onBankExport}>Bank instructions</button>}
      {guideNotes&&<details className="pr-run-guide"><summary>Guide</summary><p>{guideNotes}</p></details>}
      {payslipsHref&&<a className="pr-run-payslip-list" href={payslipsHref} target="_blank" rel="noopener" title="Open the payslip register for this month in a new tab"><FileText aria-hidden="true" size={15}/>Payslip list</a>}
    </div>
    </section>
    {detail.review_stale&&<p className="pr-error" role="alert">{detail.review_error||'Payroll source changed. Regenerate and review before locking.'}</p>}
    {noticesByMessage.size>0&&<details className="pr-run-notices">
      <summary>Tax policy used · {reviewNotices.length} {reviewNotices.length===1?'employee':'employees'}</summary>
      {Array.from(noticesByMessage,([message,names])=><div key={message} className="pr-run-notice-group">
        <p>{message}</p>
        <small>{names.join(', ')}</small>
      </div>)}
    </details>}
    <section className="pr-run-roster" aria-label="Payroll employees">
    <div className="pr-run-scope" role="group" aria-label="Filter saved payroll entries">
      {[
        ['all',`All ${entries.length}`],
        ['paid',`Paid days ${entries.filter(entry=>Number(entry.paid_days)>0).length}`],
        ['zero',`Zero paid days ${entries.filter(entry=>Number(entry.paid_days)===0).length}`],
        ['no-pay',`No pay ${entries.filter(entry=>entry.net!=null&&Number(entry.net)===0).length}`],
        ['locked',`Locked ${locked?entries.length:0}`,LockKeyhole],
        ['adjusted',`Adjusted ${entries.filter(entry=>adjustedEntries.has(entry.id)).length}`,Clock3],
      ].map(([value,label,Icon])=><button type="button" key={value} className={scope===value?'active':''} aria-pressed={scope===value} onClick={()=>update(Scope,value)}>{Icon&&<Icon size={12} aria-hidden="true"/>}{label}</button>)}
    </div>
    <div className="pr-run-filters"><label className="pr-run-search"><SearchIcon size={14} aria-hidden="true"/><input aria-label="Search employee name or code" placeholder="Search name or code" value={search} onChange={event=>update(Search,event.target.value)}/></label><select aria-label="Category" value={category} onChange={event=>update(Category,event.target.value)}><option value="">Category</option>{choices('category').map(label=><option key={label} value={label}>{label}</option>)}</select><select aria-label="Shift" value={shift} onChange={event=>update(Shift,event.target.value)}><option value="">Shift</option>{choices('shift').map(label=><option key={label} value={label}>{label}</option>)}</select><select aria-label="Department" value={department} onChange={event=>update(Department,event.target.value)}><option value="">Dept</option>{choices('department').map(label=><option key={label} value={label}>{label}</option>)}</select><select aria-label="Sort" value={sort} onChange={event=>update(Sort,event.target.value)}><option value="pay">Sort: Pay</option><option value="name">Sort: Name</option><option value="days">Sort: Days</option></select><select aria-label="Paid days" value={days} onChange={event=>update(Days,event.target.value)}><option value="all">Days: All</option><option value="paid">Paid days</option><option value="zero">Zero days</option></select><select aria-label="Rows per page" value={pageSize} onChange={event=>{PageSize(Number(event.target.value));Page(1);}}><option value="50">50</option><option value="100">100</option></select><small>{filtered.length?`${(currentPage-1)*pageSize+1}–${Math.min(currentPage*pageSize,filtered.length)} / ${filtered.length}`:'0 employees'}</small></div>
    <div className="pr-run-table-scroll" role="region" aria-label="Payroll employee table" tabIndex={0}><table className="pr-run-table"><thead><tr><th>Employee</th><th>Paid Days</th><th>OT</th><th>Rate</th><th className="earn">Earn</th><th className="ded">Ded</th><th>Net</th><th className="pr-run-overtime-heading">Overtime</th><th className="pay">Pay</th><th>Actions</th></tr></thead><tbody>{visible.map(entry=>{const rowLines=entryLines.get(entry.id)||[],overtime=rowLines.find(line=>line.line_key==='OVERTIME'),isOpen=expanded===entry.id,currency=entry.currency;return <React.Fragment key={entry.id}><tr className={run.status==='locked'?'pr-run-row-locked':undefined}><td><button type="button" className="pr-run-employee" aria-expanded={isOpen} onClick={()=>Expanded(isOpen?null:entry.id)}>{isOpen?'⌄':'›'} <span><strong>{locked&&<LockKeyhole size={12} aria-hidden="true"/>}{entry.employee_name}</strong><small>{entry.employee_code} · {labelFor(entry,'category')} · {labelFor(entry,'shift')}</small></span></button></td><td><PaidDays entry={entry} expanded={isOpen} onToggle={()=>Expanded(isOpen?null:entry.id)}/></td><td>{overtime?<span className="pr-run-ot-badge" title="Overtime included in this saved payroll">OT YES</span>:run.include_overtime===false?<span className="pr-run-ot-badge muted" title="Overtime excluded from this saved run">OT NO</span>:'—'}</td><td title="Contract monthly rate is not stored in this payroll snapshot">—</td><td className="earn">{amount(entry.gross,currency)}</td><td className="ded">−{amount(entry.deductions,currency)}</td><td className="pr-run-net">{amount(entry.net,currency)}</td><td className="pr-run-overtime" title={overtime?'Overtime is included in the saved earnings and pay':undefined}>{overtime?<><span className="pr-run-overtime-label">OT +</span><span className="pr-run-overtime-amount">{amount(overtime.amount,currency)}</span></>:'—'}</td><td className="pay"><span>{amount(entry.net,currency)}</span></td><td><div className="pr-run-row-actions">
        <button type="button" className="pr-run-row-action pr-action-breakdown" title="Breakdown" aria-label="Breakdown" aria-expanded={isOpen} onClick={()=>Expanded(isOpen?null:entry.id)}><ListTree aria-hidden="true" size={16}/></button>{run.status==='draft'&&onRegenerateEntry&&<button type="button" className="pr-run-row-action pr-action-regenerate" title="Recalculate this employee from current saved payroll inputs" aria-label="Regenerate" disabled={busy} onClick={()=>onRegenerateEntry(entry)}><RefreshCw aria-hidden="true" size={16}/></button>}{run.status==='draft'&&onLockEntry&&<button type="button" className="pr-run-row-action pr-action-lock" title="Lock employee payroll" aria-label="Lock employee payroll" disabled={busy||detail.review_stale} onClick={()=>onLockEntry(entry)}><LockKeyhole aria-hidden="true" size={16}/></button>}{run.status==='locked'&&onPayslip&&<button type="button" className="pr-run-row-action pr-action-payslip" title="Payslip" aria-label="Payslip" onClick={()=>onPayslip(entry)}><FileText aria-hidden="true" size={16}/></button>}
      </div></td></tr>{isOpen&&<tr className="pr-run-breakdown-row"><td colSpan="10"><div className="pr-run-flow"><div><small>1 · Earnings</small><strong className="earn">{amount(entry.gross,currency)}</strong></div><div><small>2 · Deductions</small><strong className="ded">−{amount(entry.deductions,currency)}</strong></div><div><small>3 · Net Salary</small><strong>{amount(entry.net,currency)}</strong></div><div><small>4 · Pay</small><strong className="pay">{amount(entry.net,currency)}</strong></div></div><div className="pr-run-paid-days"><strong>How paid days are added</strong><span>Saved payroll snapshot: {decimal(entry.paid_days)} paid days of {decimal(entry.base_days)} base days. Review Attendance Management for daily records.</span></div><PayrollLossOfPay entry={entry}/><div className="pr-run-lines"><section><h4>Earnings</h4>{rowLines.filter(line=>line.type==='earning').map(line=><p key={line.line_key}><span>{line.label}</span><strong className="earn">+{amount(line.amount,currency)}</strong></p>)}</section><section><h4>Deductions</h4>{rowLines.filter(line=>line.type==='deduction').map(line=><p key={line.line_key}><span>{line.label}</span><strong className="ded">−{amount(line.amount,currency)}</strong></p>)}</section><section><h4>Employer cost</h4>{rowLines.filter(line=>line.type==='employer').map(line=><p key={line.line_key}><span>{line.label}</span><strong>{amount(line.amount,currency)}</strong></p>)}<p><span>Total CTC this month</span><strong>{amount(Number(entry.gross)+Number(entry.employer_cost),currency)}</strong></p></section></div>{onPayments&&run.status==='locked'&&<button type="button" onClick={()=>onPayments(entry)}>View payment records</button>}</td></tr>}</React.Fragment>})}{!visible.length&&<tr><td colSpan={10} className="pr-run-empty">No employees match these filters.</td></tr>}</tbody></table></div>
    {filtered.length>pageSize&&<div className="pr-run-pagination"><button type="button" disabled={currentPage===1} onClick={()=>Page(currentPage-1)}>Previous</button><span>{currentPage} / {Math.ceil(filtered.length/pageSize)}</span><button type="button" disabled={currentPage*pageSize>=filtered.length} onClick={()=>Page(currentPage+1)}>Next</button></div>}
    </section>
  </div>;
}
