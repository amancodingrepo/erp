import React from 'react';
import {payrollCorrectionActions} from './payrollCorrections.js';

export default function PayrollCorrectionLinks({issue,staff,month,can=()=>false,canFeature=()=>false,onLocal,onOpen,compact=false}){
 const actions=payrollCorrectionActions(issue,{staff,month}),message=issue.error||issue.message||'',name=issue.name||staff?.find(row=>row.id===issue.staff_id)?.label;
 const allowed=action=>!action.href||(action.absoluteFeature?canFeature(action.feature):can(action.feature));
 const first=actions.find(allowed)||{command:'help',label:'Ask an authorized administrator'},others=actions.filter(action=>action!==first);
 const link=(action,label)=>action.href?<a key={action.href} href={action.href} target="_blank" rel="noopener noreferrer" onClick={onOpen} title={action.label+' (opens a separate tab)'}>{label}</a>:<button key={action.command} type="button" className="pr-correction-link" onClick={()=>onLocal?.(action.command)}>{label}</button>;
 return <span className="pr-correction-message">{first?link(first,compact?'Correct this issue':`${name?name+': ':''}${message}`):<span>{name?name+': ':''}{message}</span>}{!compact&&<span className="pr-correction-actions">{first&&<small>{first.label}</small>}{others.filter(allowed).map(action=>link(action,action.label))}{actions.some(action=>!allowed(action))&&<small>An authorized administrator is needed for restricted corrections.</small>}</span>}</span>;
}
