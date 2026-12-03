import {componentDisplayName} from './componentNames.js';
import React,{useState} from 'react';
import {Download} from 'lucide-react';
import {apiPost} from './payrollApi.js';
import {Dialog,amount,endpoint,today} from './PayrollModule.jsx';

export default function SalaryImport({staff,task,busy,close,saved}){
 const [date,DateValue]=useState(()=>today().slice(0,7)+'-01');
 const [overwrite,Overwrite]=useState(false),[rows,Rows]=useState([]),[review,Review]=useState(null);
 const [error,ErrorValue]=useState('');
 const run=fn=>task(async()=>{ErrorValue('');try{await fn();}catch(issue){ErrorValue(issue.message);}});
 const template=()=>run(async()=>{
  const XLSX=await import('xlsx');
  const book=XLSX.utils.book_new();
  const employees=staff.filter(employee=>employee.employee_code!=null&&employee.employee_code!=='');
  XLSX.utils.book_append_sheet(book,XLSX.utils.aoa_to_sheet([
   ['employee_code','employee_name','gross_amount'],...employees.map(employee=>[String(employee.employee_code),employee.label,null])
  ]),'Employee Salary');
  XLSX.writeFile(book,'employee-salary-template.xlsx');
 });
 const load=file=>{
  Rows([]);Review(null);ErrorValue('');
  if(!file)return;
  run(async()=>{
   if(file.size>2*1024*1024)throw Error('Choose a spreadsheet smaller than 2 MB.');
   const XLSX=await import('xlsx'),book=XLSX.read(await file.arrayBuffer(),{type:'array'});
   const sheet=book.Sheets[book.SheetNames[0]];
   const codes=XLSX.utils.sheet_to_json(sheet,{defval:null,raw:false});
   const values=XLSX.utils.sheet_to_json(sheet,{defval:null,raw:true});
   if(!codes.length||!Object.hasOwn(codes[0],'employee_code')||!Object.hasOwn(codes[0],'gross_amount'))throw Error('Use the template columns employee_code and gross_amount.');
   const filled=codes.map((row,i)=>({...row,gross_amount:values[i].gross_amount})).filter(row=>row.gross_amount!=null&&String(row.gross_amount).trim()!=='');
   if(!filled.length||filled.length>500)throw Error('Enter gross amounts for 1–500 employees.');
   const seen=new Set();
   Rows(filled.map(row=>{
    const code=String(row.employee_code??'').trim(),matches=staff.filter(employee=>String(employee.employee_code??'')===code);
    if(!code||matches.length!==1)throw Error('Employee code '+(code||'(blank)')+' must match one employee.');
    if(seen.has(code))throw Error('Employee code '+code+' appears more than once.');
    seen.add(code);
    const gross=String(row.gross_amount).trim();
    if(!/^\d+(?:\.\d{1,2})?$/.test(gross)||Number(gross)<=0)throw Error('Enter a positive gross amount with up to two decimals for '+code+'.');
    return {staff_id:matches[0].id,input_type:'gross',frequency:'month',input_amount:gross,reason:'Salary spreadsheet import'};
   }));
  });
 };
 const submit=preview=>run(async()=>{
  const result=await apiPost(endpoint+'/import/revisions',{rows:rows.map(row=>({...row,effective_from:date})),preview,overwrite_existing:overwrite});
  if(preview)Review(result);else saved(result.count);
 });
 const label=id=>staff.find(employee=>employee.id===id)?.label||'—';
 return <Dialog title="Import Employee Salary" className="sw-salary-import" close={close} footer={<>
  <button disabled={busy} onClick={close}>Cancel</button><span/>
  <button disabled={busy||!date||!rows.length} onClick={()=>submit(true)}>Preview</button>
  <button className="mh-primary" disabled={busy||!review?.count} onClick={()=>submit(false)}>Import {review?.count||0} {review?.count===1?'employee':'employees'}</button>
 </>}>
  <p>Download the template, enter each employee’s monthly gross, choose an effective date and preview the salary split before importing.</p>
  <button disabled={busy} onClick={template}><Download size={15}/>Download Template</button>
  <div className="mh-two-column">
   <label>Excel file<input disabled={busy} type="file" accept=".xlsx,.csv" onChange={event=>load(event.target.files?.[0])}/></label>
   <label>Effective From<input disabled={busy} type="date" value={date} onChange={event=>{DateValue(event.target.value);Review(null);}}/></label>
  </div>
  <label className="sw-import-check"><input disabled={busy} type="checkbox" checked={overwrite} onChange={event=>{Overwrite(event.target.checked);Review(null);}}/>Add a new revision for employees who already have a salary</label>
  {error&&<p className="mh-issue" role="alert">{error}</p>}
  {review&&<div className="mh-table-wrap">
   <table className="mh-table"><thead><tr>{['Employee','Gross','Earnings','CTC'].map(name=><th key={name}>{name}</th>)}</tr></thead><tbody>
   {review.rows.map(row=><tr key={row.staff_id}><td>{label(row.staff_id)}</td>{row.skipped?<td colSpan={3}>Skipped · salary already exists</td>:<>
    <td>{amount(row.gross,row.currency)}</td><td>{row.earnings.map(line=><div key={line.key}>{componentDisplayName(line)} · {amount(line.amount,row.currency)}</div>)}</td><td>{amount(row.ctc,row.currency)}</td>
   </>}</tr>)}
   </tbody></table>
  </div>}
 </Dialog>;
}
