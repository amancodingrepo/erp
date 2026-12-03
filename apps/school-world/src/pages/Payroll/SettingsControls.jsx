import React,{useEffect,useLayoutEffect,useRef,useState} from 'react';
import {CircleHelp,Building2,Layers,Users,Plus,Trash2} from 'lucide-react';
import {Dialog as PayrollDialog} from './PayrollModule.jsx';
import {formatPolicyNumericValue} from './incomeTaxUtils.js';

const inertOwners=new Map();
const focusableIn=dialog=>[...dialog.querySelectorAll('button,input,select,textarea,a[href],[tabindex],[contenteditable="true"]')].filter(element=>element.tabIndex>=0&&!element.matches(':disabled')&&!element.closest('[inert]')&&element.getClientRects().length);
export function SettingsDialog(props){
 const host=useRef(null);
 useLayoutEffect(()=>{
  const dialog=host.current?.querySelector('.mh-dialog');
  if(!dialog)return;
  const opener=document.activeElement,background=[];
  for(let branch=dialog;branch?.parentElement;branch=branch.parentElement){
   for(const sibling of branch.parentElement.children){
    if(sibling===branch||!(sibling instanceof HTMLElement))continue;
    const owner=inertOwners.get(sibling)||{count:0,original:sibling.getAttribute('inert')};
    owner.count++;inertOwners.set(sibling,owner);sibling.setAttribute('inert','');background.push(sibling);
   }
   if(branch.parentElement===document.body)break;
  }
  const topmost=()=>[...document.querySelectorAll('.mh-dialog')].at(-1)===dialog;
  const focusFirst=()=>{const target=focusableIn(dialog)[0]||dialog;if(target===dialog&&!dialog.hasAttribute('tabindex'))dialog.tabIndex=-1;target.focus({preventScroll:true});};
  const contain=event=>{if(topmost()&&!dialog.contains(event.target))focusFirst();};
  const trap=event=>{
   if(event.key!=='Tab'||!topmost())return;
   const items=focusableIn(dialog),first=items[0],last=items.at(-1);
   if(!first){event.preventDefault();focusFirst();}
   else if(!dialog.contains(document.activeElement)||event.shiftKey&&document.activeElement===first){event.preventDefault();(event.shiftKey?last:first).focus();}
   else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus();}
  };
  document.addEventListener('focusin',contain);document.addEventListener('keydown',trap);
  if(topmost())focusFirst();
  return()=>{
   document.removeEventListener('focusin',contain);document.removeEventListener('keydown',trap);
   for(const element of background){const owner=inertOwners.get(element);if(!owner)continue;if(--owner.count===0){if(owner.original===null)element.removeAttribute('inert');else element.setAttribute('inert',owner.original);inertOwners.delete(element);}}
   queueMicrotask(()=>{if(opener instanceof HTMLElement&&opener.isConnected&&!opener.matches(':disabled')&&!opener.closest('[inert]'))opener.focus({preventScroll:true});});
  };
 },[]);
 return <div ref={host} style={{display:'contents'}}><PayrollDialog {...props}/></div>;
}

export function Help({label,children}){
 const [open,setOpen]=useState(false);
 return <span className="sw-settings-help"><button type="button" aria-label={'Help: '+label} aria-expanded={open} onClick={()=>setOpen(!open)} onBlur={()=>setOpen(false)}><CircleHelp size={14}/></button>{open&&<span role="tooltip">{children}</span>}</span>;
}
export function Toggle({label,value,onChange,disabled=false,compact=false}){
 return <label className={'sw-settings-toggle'+(compact?' compact':'')}><span>{label}</span><input type="checkbox" role="switch" aria-label={label} aria-checked={value==null?'mixed':value} ref={input=>{if(input)input.indeterminate=value==null;}} checked={value===true} disabled={disabled} onChange={event=>onChange(event.target.checked)}/><span className={'sw-settings-switch '+(value===true?'on':'')} aria-hidden="true"/>{value==null&&<small>Not configured</small>}</label>;
}
export function Scope({feature,policy,setPolicy,meta,children,label='Apply to'}){
 const scope=policy.policy_rules?.[feature]||{mode:'everyone',ids:[]};
 const options=scope.mode==='category'?meta.options.categories:meta.options.departments;
 const change=next=>setPolicy(previous=>({...previous,policy_rules:{...previous.policy_rules,[feature]:next}}));
 const componentKeys=[['ctc_pf','Employer PF'],['ctc_esi','Employer ESI'],['ctc_bonus','Bonus'],['ctc_gratuity','Gratuity']];
 const percentKey={bonus:'bonus_percent',gratuity:'gratuity_ctc_percent',loans:'loan_max_annual_salary_percent'}[feature];
 const percentLabel={bonus:'bonus',gratuity:'CTC provision',loans:'loan maximum'}[feature];
 const rows=scope.ids.map(id=>({id,...scope.overrides?.find(row=>row.id===id)}));
 const setRows=next=>change({...scope,ids:next.map(row=>row.id),overrides:next});
 const edit=(index,key,value)=>setRows(rows.map((row,i)=>i===index?{...row,[key]:value}:row));
 const targetName=scope.mode==='category'?'category':'department';
 const benefit=feature!=='ctc';
 const addRule=<button type="button" className="sw-scope-rule-add" aria-label={'Add '+targetName+' rule'} disabled={!options.length||rows.length>=options.length||rows.some(row=>!row.id)} onClick={()=>setRows([...rows,{id:''}])}><Plus size={16} aria-hidden="true"/>{benefit?'Add':'Add '+targetName+' rule'}</button>;
 return <div className={'sw-payroll-scope sw-scope-'+feature}><div className="sw-scope-heading"><h3>{label}</h3><div className="sw-settings-scope-modes" role="group" aria-label={label}>{[['everyone','Everyone',Building2],['category','By category',Layers],['department','By department',Users]].map(([mode,title,Icon])=><button key={mode} type="button" aria-pressed={scope.mode===mode} onClick={()=>{if(scope.mode!==mode)change({mode,ids:[]});}}><Icon size={14} aria-hidden="true"/>{title}</button>)}</div></div>{scope.mode==='everyone'?children:<div className={"sw-scope-rule-editor"+(benefit?" sw-scope-benefit-editor":"")}><p className={benefit?"sw-scope-visually-hidden":undefined}>{feature==='ctc'?'Choose the employer-cost components included in CTC for each saved '+targetName+'.':'Set the '+percentLabel+' percentage for each saved '+targetName+'. Blank percentages inherit the saved default.'}</p>{benefit&&<div className="sw-scope-rule-toolbar">{addRule}</div>}{rows.map((row,index)=><div className={'sw-scope-rule-row '+(feature==='ctc'?'sw-scope-ctc-row':'')} key={index}><label><span className={benefit?'sw-scope-visually-hidden':undefined}>{scope.mode==='category'?'Category':'Department'}</span><select required aria-label={feature+' '+targetName+' for rule '+(index+1)} value={row.id} onChange={event=>edit(index,'id',event.target.value)}><option value="">Select {targetName}</option>{options.map(option=><option key={option.id} value={option.id} disabled={scope.ids.includes(option.id)&&option.id!==row.id}>{option.label}</option>)}</select></label>{feature==='ctc'?componentKeys.map(([key,title])=><Toggle key={key} label={title} value={row[key]??policy.values[key]} onChange={value=>edit(index,key,value)}/>):<label><span className="sw-scope-visually-hidden">{percentLabel} %</span><input type="number" min="0" max="100" step="0.0001" aria-label={feature+' percentage for rule '+(index+1)} placeholder={policy.values[percentKey]==null?'Inherit':String(policy.values[percentKey])} value={row.percentage??''} onChange={event=>edit(index,'percentage',event.target.value===''?null:event.target.value)}/></label>}<button type="button" className="sw-scope-rule-remove" aria-label={'Remove '+feature+' rule '+(index+1)} onClick={()=>setRows(rows.filter((_,i)=>i!==index))}><Trash2 size={14}/></button></div>)}{(!options.length||benefit&&!rows.length)&&<p className={benefit?'sw-scope-rule-empty':undefined}>{!options.length?<>No saved {targetName==='category'?'categories':'departments'}.</>:<>No {targetName} rules added.</>}</p>}{!benefit&&addRule}</div>}</div>;
}
export function PolicyInput({name,label,help,policy,definition,update,choices=[],currency,segmented=false,disabled=false,required=false,integerSelect=false}){
 if(!definition)return null;
 const value=policy.values[name];
 const labelContent=<span className="sw-settings-input-label">{label||definition.label}{help&&<Help label={label||definition.label}>{help}</Help>}</span>;
 if(definition.value_type==='boolean')return <Toggle label={label||definition.label} value={value} onChange={next=>update(name,next)}/>;
 if(segmented)return <div className="sw-settings-field">{labelContent}<div className="sw-settings-segments" role="group" aria-label={label||definition.label}>{choices.filter(choice=>choice.kind===definition.choice_kind).map(choice=><button type="button" key={choice.value} aria-pressed={value===choice.value} onClick={()=>update(name,choice.value)}>{choice.label}</button>)}</div></div>;
 const numericOptions=integerSelect?Array.from({length:Number(definition.max_value)-Number(definition.min_value)+1},(_,index)=>Number(definition.min_value)+index):[];
 return <label className="sw-settings-field">{labelContent}{definition.choice_kind||integerSelect?<select required={required} disabled={disabled} value={value??''} onChange={event=>update(name,event.target.value||null)}><option value="">Not configured</option>{integerSelect?numericOptions.map(day=><option key={day} value={day}>{day}{day===26?' (Act covered)':day===30?' (Non-covered)':''}</option>):choices.filter(choice=>choice.kind===definition.choice_kind).map(choice=><option key={choice.value} value={choice.value}>{choice.label}</option>)}</select>:<span className={currency?'sw-settings-money':'sw-settings-input'}>{currency&&<span aria-hidden="true">{currency}</span>}<input data-policy-key={name} required={required} disabled={disabled} aria-label={label||definition.label} type={definition.value_type==='number'&&currency?'text':definition.value_type==='number'?'number':'text'} inputMode={definition.value_type==='number'&&currency?'decimal':undefined} pattern={definition.value_type==='number'&&currency?'[0-9,]+(\\.[0-9]{0,4})?':undefined} min={definition.value_type==='number'&&!currency?definition.min_value??undefined:undefined} max={definition.value_type==='number'&&!currency?definition.max_value??undefined:undefined} step={['gratuity_month_days','gratuity_wage_days','bonus_lookback'].includes(name)?'1':'0.0001'} value={definition.value_type==='number'?formatPolicyNumericValue(value,Boolean(currency)):value??''} onChange={event=>update(name,definition.value_type==='number'&&currency?event.target.value.replace(/,/g,''):event.target.value)}/></span>}</label>;
}
export function StandardDeduction({policy,meta,update,currency}){
 const value=policy.values.standard_deduction;
 const [enabled,Enabled]=useState(Number(value)>0),previous=useRef(value);
 useEffect(()=>{Enabled(Number(value)>0);previous.current=value;},[policy.id]);
 const toggle=next=>{Enabled(next);if(next)update('standard_deduction',Number(previous.current)>0?previous.current:'');else{previous.current=value;update('standard_deduction',0);}};
 return <div className="sw-standard-deduction"><div className="sw-standard-deduction-heading"><div><h3>Standard Deduction</h3><p>Reduces annual taxable salary income before slab calculation.</p></div><Toggle label="Enable standard deduction" value={enabled} onChange={toggle}/></div><div className="sw-standard-amount"><PolicyInput name="standard_deduction" label="Annual Amount" definition={meta.policyKeys.find(row=>row.key==='standard_deduction')} policy={policy} update={update} currency={currency} disabled={!enabled} required={enabled}/></div></div>;
}
