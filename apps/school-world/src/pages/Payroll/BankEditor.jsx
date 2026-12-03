import React,{useRef,useState} from 'react';
import {Dialog} from './PayrollModule.jsx';
import {Field} from './PayrollOperations.jsx';

export default function BankEditor({meta,record,close,save,can,busy=false}){
 const [data,Data]=useState(Object.fromEntries(meta.forms.bank.fields.map(field=>[field.name,record?.[field.name]??null])));
 const [error,ErrorValue]=useState(''),[pending,Pending]=useState(false),inFlight=useRef(false);
 const set=(key,value)=>{ErrorValue('');Data(previous=>({...previous,[key]:value}));};
 const masterBanks=meta.options.bankMasters||[];
 const selected=masterBanks.find(bank=>bank.bank_name===data.bank_name&&bank.ifsc_code===data.ifsc_code);
 const names=[...new Set(meta.options.staff.map(staff=>staff.bank_name).filter(Boolean))].sort();
 const selectBank=value=>{
  const bank=masterBanks.find(entry=>entry.id===value);
  if(bank){ErrorValue('');Data(previous=>({...previous,bank_name:bank.bank_name,ifsc_code:bank.ifsc_code}));return;}
  set('bank_name',value.startsWith('name:')?value.slice(5):null);
 };
 const submit=async event=>{
  event.preventDefault();if(inFlight.current||busy)return;
  const body={...data,bank_name:String(data.bank_name||'').trim(),ifsc_code:String(data.ifsc_code||'').trim().toUpperCase(),bank_account_number:String(data.bank_account_number||'').trim()};
  if(!body.bank_name){ErrorValue('Enter a bank name.');return;}
  if(!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(body.ifsc_code)){ErrorValue('Enter a valid 11-character IFSC code.');return;}
  if(!/^\d{6,34}$/.test(body.bank_account_number)){ErrorValue('Enter a 6–34 digit account number.');return;}
  inFlight.current=true;Pending(true);ErrorValue('');
  try{await save(body);}catch(issue){ErrorValue(issue.message);}finally{inFlight.current=false;Pending(false);}
 };
 const saving=busy||pending;
 const fields=[['bank_name','Bank Name'],['ifsc_code','IFSC Code'],['bank_account_type','Account Type'],['bank_account_number','Account Number'],['bank_account_holder','Account Holder Name']];
 return <Dialog title={'Bank Details — '+(record.employee_name||record.name||'—')} close={()=>{if(!saving)close();}} footer={<><button disabled={saving} onClick={close}>Cancel</button><button form="payroll-bank-details" type="submit" className="mh-primary" disabled={saving||!can('bank','create')}>{saving?'Saving…':'Save'}</button></>}>
  {error&&<p className="mh-alert error" role="alert">{error}</p>}
  <form id="payroll-bank-details" onSubmit={submit}>
   <fieldset disabled={saving} className="sw-bank-fields">
    <label>Select Bank<select value={selected?.id||(names.includes(data.bank_name)?'name:'+data.bank_name:'')} onChange={event=>selectBank(event.target.value)}>
     <option value="">Select saved bank</option>
     {!!masterBanks.length&&<optgroup label="Bank Masters">{masterBanks.map(bank=><option value={bank.id} key={bank.id}>{[bank.bank_name,bank.branch_name,bank.ifsc_code].filter(Boolean).join(' · ')}</option>)}</optgroup>}
     {!!names.length&&<optgroup label="Previously used banks">{names.map(name=><option value={'name:'+name} key={name}>{name}</option>)}</optgroup>}
    </select></label>
    <div className="mh-two-column">{fields.map(([key,label])=><Field key={key} meta={meta} f={{...meta.forms.bank.fields.find(field=>field.name===key),label,required:['bank_name','ifsc_code','bank_account_number'].includes(key)}} value={data[key]} set={value=>set(key,value)}/>)}</div>
   </fieldset>
  </form>
 </Dialog>;
}
