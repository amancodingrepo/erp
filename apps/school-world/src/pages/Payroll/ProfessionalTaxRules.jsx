import React,{useEffect,useRef,useState} from 'react';
import {Plus,Trash2,ChevronDown} from 'lucide-react';
import {apiPost} from './payrollApi.js';
import {Toggle} from './SettingsControls.jsx';
import {professionalTaxDraftIssues} from '../../../shared/payrollProfessionalTaxDraft.js';

const emptyRules={enabled:false,gender:null,months_mode:'all',annual_ceiling:null,months:[],special_months:[]};
const months=Array.from({length:12},(_,index)=>({value:index+1,label:new Date(Date.UTC(2020,index,1)).toLocaleDateString('en',{month:'short',timeZone:'UTC'})}));
export default function ProfessionalTaxRules({policy,setPolicy,meta,currency,editable,saving}){
 const rules={...emptyRules,...policy.pt_rules},genders=meta.options.genders||[];
 const draftIssues=professionalTaxDraftIssues(rules),showEditor=rules.enabled||draftIssues.length>0;
 const [scenario,Scenario]=useState({salary:'',month:'',gender:'',already_deducted:''}),[preview,Preview]=useState(null),[busy,Busy]=useState(false),[issue,Issue]=useState('');
 const [expanded,Expanded]=useState({policy:true,special:false,summary:false,preview:false});
 const revision=useRef(0),inFlight=useRef(false);
 const invalidSpecial=draftIssues.some(message=>message.startsWith('Special month rule'));
 const invalidPolicy=draftIssues.some(message=>message.includes('annual PT ceiling'))||rules.enabled&&rules.months_mode==='selected'&&!rules.months.length;
 const open=key=>expanded[key]||key==='special'&&invalidSpecial||key==='policy'&&invalidPolicy;
 const toggle=key=>Expanded(previous=>({...previous,[key]:!open(key)}));
 const disclosure=(key,title,description,content,action)=>{
  const id='payroll-pt-'+key+'-'+(policy.id||'new');
  return <section className={'sw-pt-accordion sw-pt-accordion-'+key}>
   <div className="sw-pt-accordion-heading"><button type="button" id={id+'-trigger'} className="sw-pt-accordion-trigger" aria-expanded={open(key)} aria-controls={id+'-content'} onClick={()=>toggle(key)}><ChevronDown size={14} aria-hidden="true"/><span><span className="sw-pt-accordion-title">{title}</span>{description&&<span className="sw-pt-accordion-summary">{description}</span>}</span></button>{action}</div>
   <div id={id+'-content'} role="region" aria-labelledby={id+'-trigger'} className="sw-pt-accordion-content" hidden={!open(key)}>{content}</div>
  </section>;
 };
 useEffect(()=>{revision.current++;Preview(null);Issue('');},[policy.id,policy.pt_rules,policy.slabs]);
 const update=patch=>setPolicy(previous=>({...previous,pt_rules:{...emptyRules,...previous.pt_rules,...patch}}));
 const scenarioChange=(key,value)=>{revision.current++;Scenario(previous=>({...previous,[key]:value}));Preview(null);Issue('');};
 const special=(index,key,value)=>update({special_months:rules.special_months.map((row,i)=>i===index?{...row,[key]:value}:row)});
 const genderSelect=(value,onChange,label)=> <select aria-label={label} value={value||''} onChange={event=>onChange(event.target.value||null)}><option value="">All</option>{genders.map(row=><option key={row.label} value={row.label}>{row.label}</option>)}</select>;
 const calculate=async()=>{
  if(inFlight.current)return;
  inFlight.current=true;Busy(true);Issue('');const token=revision.current;
  try{
   const result=await apiPost('/payroll/professional-tax/preview',{policy_id:policy.id,pt_rules:rules,slabs:policy.slabs,salary:scenario.salary,month:scenario.month?scenario.month+'-01':'',gender:scenario.gender||null,already_deducted:scenario.already_deducted||'0'});
   if(token===revision.current)Preview(result);
  }catch(error){if(token===revision.current){Preview(null);Issue(error.message);}}
  finally{inFlight.current=false;Busy(false);}
 };
 const summary=[rules.gender||'All employees',rules.months_mode==='selected'?'Selected months: '+rules.months.map(value=>months.find(row=>row.value===value)?.label).join(', '):'All months',...(rules.annual_ceiling!=null&&rules.annual_ceiling!==''?['Annual ceiling '+currency+rules.annual_ceiling]:[]),...rules.special_months.map(row=>(months.find(month=>month.value===Number(row.month))?.label||'Choose month')+' '+currency+(row.amount||'—')+(row.gender?' · '+row.gender:''))];
 const policyFields=<div className="sw-pt-policy-grid">
  <label>Gender{genderSelect(rules.gender,gender=>update({gender}),'Professional-tax gender')}<small>Determines which employees this PT policy applies to.</small></label>
  <div className="sw-settings-field"><span>Applicable Months</span><div className="sw-pt-month-mode" role="radiogroup" aria-label="Professional-tax applicable months">{[['all','All months'],['selected','Selected months']].map(([mode,label])=><label key={mode}><input type="radio" name="pt-months-mode" checked={rules.months_mode===mode} onChange={()=>update({months_mode:mode})}/>{label}</label>)}</div><small>Determines when this policy applies.</small>{rules.months_mode==='selected'&&<div className="sw-contribution-months">{months.map(month=><button type="button" key={month.value} aria-pressed={rules.months.includes(month.value)} onClick={()=>update({months:rules.months.includes(month.value)?rules.months.filter(value=>value!==month.value):[...rules.months,month.value].sort((a,b)=>a-b)})}>{month.label}</button>)}</div>}</div>
  <label>Annual PT Ceiling<span className="sw-settings-money"><span aria-hidden="true">{currency}</span><input aria-label="Annual PT ceiling" type="number" min="0" step="0.01" value={rules.annual_ceiling??''} onChange={event=>update({annual_ceiling:event.target.value===''?null:event.target.value})}/></span><small>Maximum PT deductible from an employee during the financial year.</small></label>
 </div>;
 const specialRows=rules.special_months.length?<div className="sw-tax-table"><table><thead><tr><th>Month</th><th>PT Amount</th><th>Gender</th><th>Action</th></tr></thead><tbody>{rules.special_months.map((row,index)=><tr key={index}><td><select required aria-label={'Month for PT rule '+(index+1)} value={row.month} onChange={event=>special(index,'month',event.target.value===''?'':Number(event.target.value))}><option value="">Select month</option>{months.map(month=><option key={month.value} value={month.value}>{month.label}</option>)}</select></td><td><input required aria-label={'Amount for PT rule '+(index+1)} type="number" min="0" step="0.01" value={row.amount} onChange={event=>special(index,'amount',event.target.value)}/></td><td>{genderSelect(row.gender,gender=>special(index,'gender',gender),'Gender for PT rule '+(index+1))}</td><td className="sw-tax-action"><button type="button" aria-label={'Remove PT rule '+(index+1)} onClick={()=>update({special_months:rules.special_months.filter((_,i)=>i!==index)})}><Trash2 size={14}/></button></td></tr>)}</tbody></table></div>:<p>No special month overrides.</p>;
 const addRule=<button type="button" className="sw-pt-add-rule" onClick={()=>{Expanded(previous=>({...previous,special:true}));update({special_months:[...rules.special_months,{month:'',amount:'',gender:null}]});}}><Plus size={14}/>Add Rule</button>;
 const previewFields=<div className="sw-pt-preview-content" data-payroll-preview>
  <p>Preview the current unsaved rules for an entered scenario. This does not save payroll or change employee records.</p>
  <fieldset disabled={busy} className="sw-payroll-settings-fields"><div className="sw-settings-four-column"><label>Monthly salary<span className="sw-settings-money"><span aria-hidden="true">{currency}</span><input aria-label="PT preview salary" type="number" min="0" step="0.01" value={scenario.salary} onChange={event=>scenarioChange('salary',event.target.value)}/></span></label><label>Month<input aria-label="PT preview month" type="month" value={scenario.month} onChange={event=>scenarioChange('month',event.target.value)}/></label><label>Gender{genderSelect(scenario.gender,gender=>scenarioChange('gender',gender),'PT preview gender')}</label><label>PT already deducted this year<input aria-label="PT preview prior deductions" type="number" min="0" step="0.01" value={scenario.already_deducted} onChange={event=>scenarioChange('already_deducted',event.target.value)}/></label></div></fieldset>
  <button type="button" className="sw-settings-outline" disabled={!policy.id||busy||scenario.salary===''||!scenario.month} onClick={calculate}>{busy?'Calculating…':'Calculate preview'}</button>{!policy.id&&<p>Save the payroll policy before calculating a preview.</p>}{issue&&<p role="alert" className="mh-alert error">{issue}</p>}{preview&&<p role="status" className="sw-pt-preview-result">{preview.currency} {preview.amount} · {scenario.month} · Scenario preview</p>}
 </div>;
 return <section className="sw-pt-additional">
  <div className="sw-settings-box-heading sw-pt-rules-heading"><div><h3>Additional Rules</h3><p>{rules.enabled?'Optional conditions that modify the standard salary-slab PT.':'Slab-only PT is active for this state.'}</p></div><span className="sw-pt-rules-enablement"><span>{rules.enabled?'ON':'OFF'}</span><Toggle label="Enable professional-tax additional rules" value={rules.enabled} disabled={!editable||saving} onChange={enabled=>update({enabled})}/></span></div>
  {showEditor?<div className="sw-pt-rule-body sw-pt-accordion-body">
   {!rules.enabled&&<div role="alert" className="mh-alert error"><p>Additional rules are OFF. Fix or remove these unsaved values before saving; valid saved rules remain retained.</p><ul>{draftIssues.map(message=><li key={message}>{message}</li>)}</ul></div>}
   {disclosure('policy','Policy Settings',null,policyFields)}
   {disclosure('special','Special Month Rules',rules.special_months.length?rules.special_months.length+' special month '+(rules.special_months.length===1?'override.':'overrides.'):'No special month overrides.',specialRows,addRule)}
   {disclosure('summary','How this will calculate',rules.gender||'All employees',<p className="sw-pt-calculation-summary">{summary.join(' · ')}</p>)}
   {rules.enabled&&disclosure('preview','PT Calculation Preview',null,previewFields)}
  </div>:<p className="sw-pt-rule-off">Slab-only PT is active for this state.</p>}
 </section>;
}
