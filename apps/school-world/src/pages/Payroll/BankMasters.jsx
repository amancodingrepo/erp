import React,{useState} from 'react';
import {Download,Landmark,Pencil,Plus,Archive} from 'lucide-react';
import {apiPatch,apiPost} from './payrollApi.js';
import {Dialog,endpoint,Empty,salaryDate} from './PayrollModule.jsx';

const fields=[
 ['bank_code','Bank Code'],
 ['bank_name','Bank Name'],
 ['branch_name','Branch Name'],
 ['ifsc_code','IFSC Code']
];
const blank=Object.fromEntries(fields.map(([key])=>[key,'']));

export default function BankMasters({meta,task,can,reload,busy,schoolName}){
 const [record,Record]=useState(null),[archive,ArchiveTarget]=useState(null),[error,ErrorValue]=useState('');
 const rows=meta.options.bankMasters||[];
 const edit=row=>{ErrorValue('');Record(row?{...row}:{...blank});};
 const submit=event=>{
  event.preventDefault();
  task(async()=>{
   try{
    ErrorValue('');
    const body=Object.fromEntries(fields.map(([field])=>[field,record[field].trim()]));
    if(record.id)await apiPatch(endpoint+'/records/bankMasters/'+record.id,body);
    else await apiPost(endpoint+'/records/bankMasters',body);
    Record(null);reload();
   }catch(issue){ErrorValue(issue.message);throw issue;}
  },'Bank master saved.');
 };
 const download=()=>task(async()=>{
  const XLSX=await import('xlsx'),book=XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book,XLSX.utils.aoa_to_sheet([
   [...fields.map(([,label])=>label),'Created At'],...rows.map(row=>[...fields.map(([key])=>row[key]),row.created_on])
  ]),'Banks');
  XLSX.writeFile(book,'bank-masters.xlsx');
 });
 return <>
  <header className="mh-page-heading">
   <div><h1>Bank Master Management</h1><p>{schoolName&&schoolName+' · '}Bank branches for employee bank details</p></div>
   <div className="mh-inline-actions">
    <button disabled={busy||!rows.length} onClick={download}><Download size={15}/>Download Report</button>
    {can('settings','create')&&<button className="mh-primary" disabled={busy} onClick={()=>edit()}><Plus size={15}/>Add Bank</button>}
   </div>
  </header>
  <section className="mh-card">
   <div className="mh-table-wrap"><table className="mh-table">
    <thead><tr><th scope="col">#</th>{fields.map(([key,label])=><th scope="col" key={key}>{label}</th>)}<th scope="col">Created At</th><th scope="col">Actions</th></tr></thead>
    <tbody>{rows.map((row,i)=><tr key={row.id}><td>{i+1}</td>{fields.map(([key])=><td key={key}>{row[key]}</td>)}<td>{salaryDate(row.created_on)}</td><td>{can('settings','edit')&&<div className="mh-row-actions">
     <button disabled={busy} aria-label={'Edit '+row.bank_name+' '+row.branch_name} title="Edit" onClick={()=>edit(row)}><Pencil size={15}/></button>
     <button disabled={busy} aria-label={'Archive '+row.bank_name+' '+row.branch_name} title="Archive" onClick={()=>ArchiveTarget(row)}><Archive size={15}/></button>
    </div>}</td></tr>)}</tbody>
   </table></div>
   {!rows.length&&<Empty title="No bank masters" text="Add a bank branch to make it available in Employee Bank."/>}
  </section>
  {record&&<Dialog title={record.id?'Edit Bank Master':'Add Bank Master'} close={()=>Record(null)} footer={<><span/><button disabled={busy} onClick={()=>Record(null)}>Cancel</button><button form="sw-bank-master-form" className="mh-primary" disabled={busy} type="submit">Save</button></>}>
   <form id="sw-bank-master-form" onSubmit={submit}>
    <div className="mh-two-column">{fields.map(([key,label])=><label key={key}>{label}<input required maxLength={key==='ifsc_code'?11:160} value={record[key]} onChange={event=>Record({...record,[key]:event.target.value})} autoComplete="off"/></label>)}</div>
    {error&&<p role="alert">{error}</p>}
   </form>
  </Dialog>}
  {archive&&<Dialog title="Archive Bank Master" close={()=>ArchiveTarget(null)} footer={<><span/><button disabled={busy} onClick={()=>ArchiveTarget(null)}>Cancel</button><button className="mh-primary" disabled={busy} onClick={()=>task(async()=>{await apiPost(endpoint+'/bank-masters/'+archive.id+'/archive',{});ArchiveTarget(null);reload();},'Bank master archived.')}>Archive</button></>}>
   <p><Landmark size={16}/> {archive.bank_name} · {archive.branch_name} · {archive.ifsc_code}</p>
  </Dialog>}
 </>;
}
