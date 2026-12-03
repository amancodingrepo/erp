import React,{useEffect,useRef,useState} from 'react';
import {Save,Plus,ShieldCheck,ReceiptIndianRupee,HandHeart,Percent,Calculator,WalletCards,Gift,Award,FileText,HandCoins} from 'lucide-react';
import {apiGet,apiPost} from './payrollApi.js';
import {useDatabaseSession} from './payrollSession.js';
import {Field} from './PayrollOperations.jsx';
import {endpoint} from './PayrollModule.jsx';
import {payrollHref} from './payrollNavigation.js';
import SettingsPanels from './SettingsPanels.jsx';
import BenefitScheduleFields from './BenefitScheduleFields.jsx';
import {Toggle,SettingsDialog as Dialog} from './SettingsControls.jsx';
import SettingsStateChoice from './SettingsStateChoice.jsx';
import {INCOME_TAX_CALCULATION_KEYS,appendPayrollSlab,buildIncomeTaxRevision,incomeSlabsAreContiguous,normalizeIncomeSlabs,parseIncomeAmount} from './incomeTaxUtils.js';
import './settingsParity.css';

const sections=[['pf-esi','PF / ESI'],['professional-tax','Professional Tax'],['lwf','Labour Welfare Fund'],['income-tax','Income Tax'],['salary-rules','Salary Rules'],['loans','Salary Loans'],['ctc','CTC'],['bonus','Bonus'],['gratuity','Gratuity']];
const sectionIcons={'pf-esi':ShieldCheck,'professional-tax':ReceiptIndianRupee,lwf:HandHeart,'income-tax':Percent,'salary-rules':Calculator,loans:HandCoins,ctc:WalletCards,bonus:Gift,gratuity:Award};
const headings={'pf-esi':'PF / ESI Settings','professional-tax':'Professional Tax',lwf:'Labour Welfare Fund','income-tax':'Income Tax Slabs','salary-rules':'Salary Rules',loans:'Salary Loan Settings',ctc:'CTC Calculation',bonus:'Bonus Settings',gratuity:'Gratuity Settings'};
const descriptions={'professional-tax':'Configure salary slabs and optional state-specific PT rules.',lwf:'Employee contribution is deducted only in the configured contribution months. Employer contribution is recorded separately as a company statutory cost.','income-tax':'Configure annual taxable income ranges and applicable tax rates. TDS will be calculated automatically during payroll processing.','salary-rules':'Working days and government wage rules for the active school.',loans:'Set the maximum EMI term and the share of available salary recoverable each month.',ctc:'Configure employer contributions included in CTC.',bonus:'Configure bonus calculation and eligibility.',gratuity:'Configure service eligibility, wage formula and CTC provision.'};
const labelOverrides={pt_state:'State',lwf_employee:'Employee contribution',lwf_employer:'Employer contribution',standard_deduction:'Standard Deduction (annual)',bonus_percent:'Bonus (%)',bonus_cap:'Max Bonus',bonus_base:'Calculate on',bonus_min_days:'Minimum paid days',bonus_lookback:'Lookback months',gratuity_min_years:'Minimum Service Years',gratuity_continuous_days:'Continuous Service Days',gratuity_wage_days:'Wage Days',gratuity_month_days:'Month Days',gratuity_base:'Calculate on',gratuity_cap:'Maximum Gratuity',gratuity_round_year:'Round service remainder over six months up',gratuity_ctc_percent:'Monthly CTC provision (%)',standard_days:'Standard Working Days',ctc_pf:'Employer PF',ctc_esi:'Employer ESI',ctc_bonus:'Bonus',ctc_gratuity:'Gratuity'};
const present=value=>value!==''&&value!==null&&value!==undefined;
const emptyPolicy=(year)=>({title:year.label,academic_year_id:year.id,effective_from:year.start_date?.endsWith('-01')?year.start_date:'',currency:'',values:{},slabs:[],weekoffs:[],lwf_months:[]});
const incomePolicySnapshot=policy=>JSON.parse(JSON.stringify({...policy,slabs:normalizeIncomeSlabs(policy?.slabs||[])}));

export function correctionAcademicYear(years,target){return target?.requested?target.error||!target.month?'':years.find(year=>year.start_date<=target.month+'-01'&&year.end_date>=target.month+'-01')?.id||'':years[0]?.id||'';}
export function correctionPolicy(policies,target){return target?.requested?policies.filter(policy=>!target.error&&policy.effective_from<=(target.date||target.month+'-01')).sort((a,b)=>b.effective_from.localeCompare(a.effective_from)||b.revision-a.revision)[0]:policies[0];}
export const latestTaxSettingsPolicy=policies=>[...policies].sort((a,b)=>b.revision-a.revision||b.effective_from.localeCompare(a.effective_from))[0];
export default function PayrollSettings({meta,task,can,reload,correctionTarget}){
 const session=useDatabaseSession(),years=meta.academicYears||[];
 const [scheduleDrafts,ScheduleDrafts]=useState({}),[scheduleRetries,ScheduleRetries]=useState({});
 const [section,Section]=useState(()=>{const key=new URLSearchParams(window.location.search).get('payrollSetting');return sections.some(([value])=>value===key)?key:'pf-esi';});
 const [chosen,Chosen]=useState(()=>correctionAcademicYear(years,correctionTarget)),[policy,Policy]=useState(null),[newYear,NewYear]=useState(false),[saving,Saving]=useState(false),[loading,Loading]=useState(false),[issue,Issue]=useState(''),[issueAction,IssueAction]=useState(null),[retry,Retry]=useState(0);
 const inFlight=useRef(false),tablist=useRef(null),panel=useRef(null),loadedPolicy=useRef(null),editable=can('settings','edit')&&issueAction?.type!=='refresh';
 const year=years.find(item=>item.id===chosen),policies=meta.policies.filter(item=>item.academic_year_id===chosen||(!item.academic_year_id&&year?.start_date&&year?.end_date&&item.effective_from>=year.start_date&&item.effective_from<=year.end_date));
 const selectedPolicy=['professional-tax','income-tax'].includes(section)&&!correctionTarget?.error?latestTaxSettingsPolicy(policies):correctionPolicy(policies,correctionTarget);
 const baseline=loadedPolicy.current?.chosen===chosen&&loadedPolicy.current?.id===policy?.id?loadedPolicy.current.snapshot:null;
 const same=(left,right)=>JSON.stringify(left)===JSON.stringify(right);
 const incomeSlabs=items=>(items||[]).filter(item=>item.tax_type==='income').map(({lower_amount,upper_amount,rate})=>[lower_amount,upper_amount,rate]);
 const incomeMeta=item=>[item?.title,item?.effective_from,item?.currency];
 const incomeSlabsDirty=section==='income-tax'&&Boolean(policy?.id&&baseline)&&!same(incomeSlabs(policy.slabs),incomeSlabs(baseline.slabs));
 const incomeCalculationDirty=section==='income-tax'&&Boolean(policy?.id&&baseline)&&(!same(INCOME_TAX_CALCULATION_KEYS.map(key=>policy.values?.[key]??null),INCOME_TAX_CALCULATION_KEYS.map(key=>baseline.values?.[key]??null))||!same(incomeMeta(policy),incomeMeta(baseline)));
 const scheduleAttempt=scheduleRetries[section]??0;
 const retrySchedule=()=>ScheduleRetries(previous=>({...previous,[section]:(previous[section]??0)+1}));
 useEffect(()=>{if(loadedPolicy.current?.chosen===chosen&&loadedPolicy.current?.id===selectedPolicy?.id&&loadedPolicy.current?.retry===retry)return;loadedPolicy.current=null;Policy(null);Issue('');IssueAction(null);Loading(Boolean(selectedPolicy));if(!selectedPolicy)return;let active=true;
  apiGet(endpoint+'/policies/'+selectedPolicy.id).then(p=>{if(active){const normalized={...p,slabs:normalizeIncomeSlabs(p.slabs)};loadedPolicy.current={chosen,id:p.id,retry,snapshot:incomePolicySnapshot(normalized)};Policy({...normalized,academic_year_id:chosen});}}).catch(error=>{if(active){Issue(error.message);IssueAction({type:'load'});}}).finally(()=>{if(active)Loading(false);});
  return()=>{active=false;};
 },[chosen,selectedPolicy?.id,retry]);
 useEffect(()=>{
  if(!['bonus','gratuity'].includes(section)||!policy?.id)return;
  const kind=section;
  const draft=scheduleDrafts[kind];
  if(draft?.year===chosen&&draft.attempt===scheduleAttempt&&!draft.loading)return;
  let active=true;
  const request={year:chosen,attempt:scheduleAttempt};
  ScheduleDrafts(previous=>({...previous,[kind]:{...request,rows:[],loading:true}}));
  apiGet(endpoint+'/benefit-schedules?kind='+kind+'&policy_id='+encodeURIComponent(policy.id)).then(data=>{
   if(active)ScheduleDrafts(previous=>({...previous,[kind]:{...data,...request,loading:false,dirty:false}}));
  }).catch(error=>{if(active)ScheduleDrafts(previous=>({...previous,[kind]:{...request,rows:[],loading:false,error:error.message}}));});
  return()=>{active=false;};
 },[section,chosen,policy?.id,scheduleAttempt]);
 const update=(key,value)=>Policy(p=>{
  const values={...p.values,[key]:value};
  if(['employer_pf_percent','employer_pension_percent'].includes(key)){
   const parts=[values.employer_pf_percent,values.employer_pension_percent];
   values.employee_pf_percent=parts.every(present)?String(Math.round(parts.reduce((total,part)=>total+Number(part),0)*10000)/10000):null;
  }
  return {...p,values};
 });
 const adoptSaved=(saved,notesOnly=false)=>{
  loadedPolicy.current={chosen,id:saved.id,retry,snapshot:incomePolicySnapshot(saved)};
  if(notesOnly)Policy(previous=>({...previous,id:saved.id,revision:saved.revision,values:{...previous.values,guide_notes:saved.values.guide_notes??'',guide_notes_visible:saved.values.guide_notes_visible===true}}));
  else{ScheduleDrafts({});ScheduleRetries(previous=>({bonus:(previous.bonus??0)+1,gratuity:(previous.gratuity??0)+1}));Policy({...saved,slabs:normalizeIncomeSlabs(saved.slabs),academic_year_id:chosen});}
  reload();
 };
 const refreshSaved=(id,notesOnly)=>{
  if(inFlight.current)return;
  inFlight.current=true;Saving(true);Issue('');IssueAction(null);
  return task(async()=>{try{adoptSaved(await apiGet(endpoint+'/policies/'+id),notesOnly);}catch(error){Issue(error.message);IssueAction({type:'refresh',id,notesOnly});throw error;}finally{inFlight.current=false;Saving(false);}},'Saved changes loaded.');
 };
 const save=()=>{
  if(inFlight.current)return;
  const invalid=Array.from(panel.current?.querySelectorAll('input,select,textarea')||[]).find(input=>!input.closest('[data-payroll-preview]')&&!input.checkValidity());
  if(invalid){for(let ancestor=invalid.parentElement;ancestor&&ancestor!==panel.current;ancestor=ancestor.parentElement)if(ancestor.tagName==='DETAILS')ancestor.open=true;invalid.reportValidity();return;}
  inFlight.current=true;Saving(true);Issue('');IssueAction(null);let savedId=null;
  return task(async()=>{try{
   if(!policy)throw Error('Choose a saved policy or configure a financial year first.');
   const benefit_schedules=Object.entries(scheduleDrafts).filter(([,draft])=>draft.year===chosen&&draft.dirty).map(([kind,draft])=>({kind,rows:draft.rows,source_hash:draft.source_hash}));
   if(['bonus','gratuity'].includes(section)&&policy.id&&(!scheduleDrafts[section]||scheduleDrafts[section].loading||scheduleDrafts[section].error))throw Error('Load the saved benefit dates before saving.');
   const result=await apiPost(endpoint+'/policies',{...policy,slabs:section==='income-tax'?normalizeIncomeSlabs(policy.slabs):policy.slabs,benefit_schedules,academic_year_id:chosen,values:Object.fromEntries(Object.entries(policy.values).filter(([,value])=>present(value)))});
   savedId=result.id;
   const saved=await apiGet(endpoint+'/policies/'+result.id);
   adoptSaved(saved);
  }catch(error){Issue(error.message);IssueAction(savedId?{type:'refresh',id:savedId,notesOnly:false}:{type:'save'});throw error;}finally{inFlight.current=false;Saving(false);}},'Changes saved.');
 };
 const saveIncomeTaxSettings=part=>{
  if(inFlight.current||!policy?.id||section!=='income-tax'||!['slabs','calculation'].includes(part))return;
  const keys=part==='calculation'?INCOME_TAX_CALCULATION_KEYS:[];
  const administration=Array.from(panel.current?.querySelectorAll('.sw-policy-administration input')||[]);
  const effectiveInput=administration.find(input=>input.type==='date');
  const titleInput=administration.find(input=>input.parentElement?.textContent?.includes('Policy name'));
  const currencyInput=administration.find(input=>input.parentElement?.textContent?.includes('Currency'));
  effectiveInput?.setCustomValidity(!effectiveInput.value.endsWith('-01')?'Choose the first day of a month.':'');
  titleInput?.setCustomValidity(titleInput.value.trim()?'':'Enter a policy name.');
  currencyInput?.setCustomValidity(/^[A-Z]{3}$/.test(currencyInput.value)?'':'Enter a three-letter currency code in uppercase.');
  const inputs=part==='slabs'?Array.from(panel.current?.querySelectorAll('.sw-tax-slabs input')||[]):Array.from(panel.current?.querySelectorAll('.sw-tax-calculation input')||[]);
  for(const input of inputs){
   if(!input.dataset.policyKey||input.disabled||input.value==='')continue;
   const definition=meta.policyKeys.find(item=>item.key===input.dataset.policyKey),raw=input.value.replace(/,/g,'').trim(),number=Number(raw);
   const valid=/^\d{1,12}(?:\.\d{1,4})?$/.test(raw)&&Number.isFinite(number)&&(definition?.min_value==null||number>=Number(definition.min_value))&&(definition?.max_value==null||number<=Number(definition.max_value));
   input.setCustomValidity(valid?'':'Enter a valid amount within the allowed range.');
  }
  const invalid=[...inputs,...administration].find(input=>!input.checkValidity());
  if(invalid){for(let ancestor=invalid.parentElement;ancestor&&ancestor!==panel.current;ancestor=ancestor.parentElement)if(ancestor.tagName==='DETAILS')ancestor.open=true;invalid.reportValidity();return;}
  const incomeSlabs=policy.slabs.filter(slab=>slab.tax_type==='income');
  if(part==='slabs'&&(!incomeSlabsAreContiguous(incomeSlabs)||incomeSlabs.some(slab=>parseIncomeAmount(slab.lower_amount)===null||slab.upper_amount!=null&&slab.upper_amount!==''&&parseIncomeAmount(slab.upper_amount)===null||slab.rate==null||slab.rate===''||!Number.isInteger(Number(slab.rate))))){Issue('Enter consecutive slab amounts and whole-number tax rates before saving.');return;}
  inFlight.current=true;Saving(true);Issue('');IssueAction(null);let savedId=null;
  return task(async()=>{try{
   const base=await apiGet(endpoint+'/policies/'+policy.id),next=buildIncomeTaxRevision(base,policy,part,chosen);
   const result=await apiPost(endpoint+'/policies',next);
   savedId=result.id;
   const saved=await apiGet(endpoint+'/policies/'+result.id);
   loadedPolicy.current={chosen,id:saved.id,retry,snapshot:incomePolicySnapshot(saved)};
   Policy(previous=>({...previous,id:saved.id,revision:saved.revision,...(part==='slabs'?{slabs:[...previous.slabs.filter(slab=>slab.tax_type!=='income'),...normalizeIncomeSlabs(saved.slabs).filter(slab=>slab.tax_type==='income')]}:{values:{...previous.values,...Object.fromEntries(keys.map(key=>[key,saved.values[key]??null]))}})}));
   reload();
  }catch(error){Issue(error.message);IssueAction(savedId?{type:'refresh',id:savedId,notesOnly:false}:{type:'income-tax',part});throw error;}finally{inFlight.current=false;Saving(false);}},part==='slabs'?'Income tax slabs saved.':'Income tax calculation rules saved.');
 };
 const saveNotes=()=>{
  if(inFlight.current||!policy?.id)return;
  inFlight.current=true;Saving(true);Issue('');IssueAction(null);let savedId=null;
  return task(async()=>{try{
   const base=await apiGet(endpoint+'/policies/'+policy.id);
   const values={...base.values,guide_notes:policy.values.guide_notes??'',guide_notes_visible:policy.values.guide_notes_visible===true};
   const result=await apiPost(endpoint+'/policies',{...base,academic_year_id:chosen,values:Object.fromEntries(Object.entries(values).filter(([,value])=>present(value)))});
   savedId=result.id;
   const saved=await apiGet(endpoint+'/policies/'+result.id);
   adoptSaved(saved,true);
  }catch(error){Issue(error.message);IssueAction(savedId?{type:'refresh',id:savedId,notesOnly:true}:{type:'notes'});throw error;}finally{inFlight.current=false;Saving(false);}},'Payroll guide notes saved.');
 };
 const retryIssue=()=>{if(issueAction?.type==='load')Retry(value=>value+1);else if(issueAction?.type==='refresh')refreshSaved(issueAction.id,issueAction.notesOnly);else if(issueAction?.type==='notes')saveNotes();else if(issueAction?.type==='income-tax')saveIncomeTaxSettings(issueAction.part);else save();};
 const selectSection=key=>{Section(key);const url=new URL(window.location.href);url.searchParams.set('payrollSetting',key);window.history.replaceState({},'',url.pathname+url.search);};
 const field=(definition,label)=>definition.key==='guide_notes'?<label key={definition.key} className="sw-payroll-guide-notes">{label||definition.label}<textarea rows={4} maxLength={8000} value={policy?.values?.[definition.key]??''} onChange={event=>update(definition.key,event.target.value)}/></label>:definition.value_type==='boolean'?<label key={definition.key} className="sw-settings-toggle"><span>{label||labelOverrides[definition.key]||definition.label}</span><input type="checkbox" aria-checked={policy?.values?.[definition.key]==null?'mixed':policy.values[definition.key]} ref={input=>{if(input)input.indeterminate=policy?.values?.[definition.key]==null;}} checked={policy?.values?.[definition.key]===true} onChange={event=>update(definition.key,event.target.checked)}/><span className={'sw-settings-switch '+(policy?.values?.[definition.key]===true?'on':'')} aria-hidden="true"/>{policy?.values?.[definition.key]==null&&<small>Not configured</small>}</label>:<Field key={definition.key} meta={meta} f={{label:label||labelOverrides[definition.key]||definition.label,type:definition.value_type==='number'?'number':'text',choices:definition.choice_kind,min:definition.min_value,max:definition.max_value,step:'0.0001'}} value={policy?.values?.[definition.key]} set={value=>update(definition.key,value)}/>;
 const noPolicyMessage=!years.length?'Add an academic year in school settings first.':!year?'Select an academic year.':!year.start_date||!year.end_date?'Set the start and end dates for this academic year in school settings.':loading?'Loading saved payroll settings…':'No payroll policy saved for this academic year.';
 const enabledKey={'professional-tax':'pt_enabled',lwf:'lwf_enabled','income-tax':'income_tax_enabled',ctc:'ctc_enabled',bonus:'bonus_enabled',gratuity:'gratuity_enabled'}[section];
 const enableDefinition=meta.policyKeys.find(key=>key.key===enabledKey);
 const compact=['ctc','bonus','gratuity'].includes(section),HeadingIcon=sectionIcons[section];
 const slabRows=policy?.slabs.filter(row=>row.tax_type===(section==='professional-tax'?'pt':'income'))||[];
 const addSlabDisabled=section==='income-tax'&&slabRows.length>0&&(slabRows.at(-1).upper_amount==null||slabRows.at(-1).upper_amount==='');
 const addSlab=()=>{const tax_type=section==='professional-tax'?'pt':'income';Policy(previous=>appendPayrollSlab(previous,tax_type));};
 return <section className="mh-card mh-settings sw-settings-parity">
  {correctionTarget?.requested&&!chosen&&<p role="alert" className="mh-alert error">{correctionTarget.error||('No saved academic year covers '+(correctionTarget.month||'this payroll period')+'. Choose or configure the correct year before changing payroll settings.')}</p>}
  <div className="mh-year-bar"><div><strong>FINANCIAL YEAR</strong><p>Select a year to load and save settings separately for each financial year.</p></div><select aria-label="Financial Year" value={chosen} disabled={saving} onChange={event=>{Policy(null);ScheduleDrafts({});ScheduleRetries({});Chosen(event.target.value);}}><option value="">Select academic year</option>{years.map(item=><option key={item.id} value={item.id}>{item.label}{item.is_current?' (Current)':''}</option>)}</select>{editable&&year?.start_date&&year?.end_date&&!selectedPolicy&&!policy&&<button onClick={()=>NewYear(true)}><Plus size={14}/>Configure year</button>}</div>
  <div ref={tablist} className="mh-settings-tabs" role="tablist" aria-label="Payroll settings" onKeyDown={event=>{if(!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;event.preventDefault();const current=sections.findIndex(([key])=>key===section),next=event.key==='Home'?0:event.key==='End'?sections.length-1:(current+(event.key==='ArrowRight'?1:-1)+sections.length)%sections.length;selectSection(sections[next][0]);tablist.current?.querySelectorAll('[role=tab]')[next]?.focus();}}>{sections.map(([key,label])=>{const Icon=sectionIcons[key];return <button id={'payroll-settings-tab-'+key} type="button" role="tab" aria-label={label} aria-controls={'payroll-settings-panel-'+key} aria-selected={section===key} tabIndex={section===key?0:-1} className={section===key?'active':''} key={key} onClick={()=>selectSection(key)}><Icon size={16} strokeWidth={2} aria-hidden="true"/>{key==='lwf'?<><span className="sw-lwf-long">{label}</span><span className="sw-lwf-short">LWF</span></>:<span>{label}</span>}</button>;})}</div>
  {['professional-tax','income-tax'].includes(section)&&<p className="mh-alert" role="status">Saved PT / TDS changes apply to all unlocked payroll in this financial year. Locked payroll and issued payslips keep their saved deductions. Other payroll rules still use their effective date.</p>}
  <div ref={panel} className={"mh-settings-content sw-settings-panel-"+section+(compact?" sw-settings-panel-compact":"")} role="tabpanel" id={'payroll-settings-panel-'+section} aria-labelledby={'payroll-settings-tab-'+section} aria-busy={loading||saving}>
   <header><div className="sw-settings-heading"><h2>{compact&&<HeadingIcon size={16} aria-hidden="true"/>}{headings[section]}</h2>{compact&&policy?<><span className="sw-settings-school-badge">{session.user?.school?.name||'Current school'}</span><span className="sw-settings-year-label">{year?.label}</span></>:<p>{policy?(section==='pf-esi'?'Configure employee & employer contribution rates for '+year?.label:section==='income-tax'?<>Configure annual taxable income ranges and applicable tax rates.<br/>TDS will be calculated automatically during payroll processing.</>:descriptions[section]):noPolicyMessage}</p>}</div><div className="sw-settings-header-actions">{['bonus','gratuity'].includes(section)&&can(section,'view')&&<a href={payrollHref(section)} className="sw-settings-report-link"><FileText size={14}/>{section==='bonus'?'Bonus':'Gratuity'} Report</a>}{policy&&section==='professional-tax'&&<SettingsStateChoice value={policy.values.pt_state} onChange={value=>update('pt_state',value)} options={meta.options.states} disabled={!editable||saving}/>} {policy&&['professional-tax','income-tax'].includes(section)&&<button type="button" className="sw-settings-outline" disabled={!editable||saving||addSlabDisabled} onClick={addSlab}><Plus size={14}/>Add Slab</button>}{policy&&enableDefinition&&!['professional-tax','income-tax'].includes(section)&&<fieldset disabled={!editable||saving} className="sw-settings-enablement"><Toggle label="Enabled" value={policy.values[enabledKey]} onChange={value=>update(enabledKey,value)}/></fieldset>}<button type="button" className="mh-primary" disabled={!policy||!year?.start_date||!year?.end_date||!editable||saving||section==='income-tax'&&Boolean(policy.id)&&!incomeSlabsDirty&&!incomeCalculationDirty} onClick={section==='income-tax'&&policy?.id?()=>saveIncomeTaxSettings(incomeSlabsDirty?'slabs':'calculation'):save}><Save size={14}/>{saving?'Saving…':compact?'Save':'Save Changes'}</button></div></header>
   {issue&&<div role="alert" className="mh-alert error"><span>{issue}</span><button type="button" disabled={saving||loading} onClick={retryIssue}>Retry</button></div>}
   {!policy&&(section==='professional-tax'||section==='income-tax')&&<StoredSlabs section={section}/>}
   <fieldset className="sw-payroll-settings-fields sw-settings-panel-body" disabled={!editable||saving}>
    {policy&&<><SettingsPanels section={section} policy={policy} setPolicy={Policy} meta={meta} update={update} editable={editable} saving={saving} save={save} saveIncomeTaxSettings={saveIncomeTaxSettings} saveNotes={saveNotes} field={field} calculationDirty={incomeCalculationDirty}/>{['bonus','gratuity'].includes(section)&&<BenefitScheduleFields kind={section} needsPolicySave={!policy.id} draft={scheduleDrafts[section]?.year===chosen?scheduleDrafts[section]:null} editable={editable&&!saving} retry={retrySchedule} onChange={rows=>ScheduleDrafts(previous=>({...previous,[section]:{...previous[section],rows,dirty:true}}))}/>}<details className="mh-policy-meta sw-policy-administration"><summary>Effective date and currency</summary><div className="mh-policy-effective"><label>Policy name<input required maxLength={160} value={policy.title||''} onChange={event=>Policy({...policy,title:event.target.value})}/></label><label>Effective From<input required type="date" min={year?.start_date} max={year?.end_date} value={policy.effective_from||''} onChange={event=>Policy({...policy,effective_from:event.target.value})}/></label><label>Currency<input required maxLength={3} pattern="[A-Z]{3}" value={policy.currency||''} onChange={event=>Policy({...policy,currency:event.target.value.toUpperCase()})}/></label></div></details></>}
   </fieldset>
  </div>
  {newYear&&year&&<NewPolicy year={year} close={()=>NewYear(false)} save={next=>{Policy(next);NewYear(false);}}/>}
 </section>;
}
function StoredSlabs({section}){
 const [rows,setRows]=useState(null),[error,setError]=useState('');
 useEffect(()=>{let active=true;apiGet('/payroll/slabs').then(body=>{if(active)setRows(body.rows||[]);}).catch(issue=>{if(active)setError(issue.message);});return()=>{active=false;};},[]);
 const kind=section==='professional-tax'?'PT':'TDS',shown=(rows||[]).filter(row=>row.kind===kind);
 return <div className="mh-alert" role="status"><p>Stored {kind} slabs for this school.</p>{error&&<p role="alert">{error}</p>}{rows&&!shown.length&&<p>No saved {kind} slabs.</p>}{!!shown.length&&<table><thead><tr><th>From</th><th>To</th><th>Rate</th><th>Tax amount</th></tr></thead><tbody>{shown.map(row=><tr key={row.id}><td>{row.min_amount??'—'}</td><td>{row.max_amount??'—'}</td><td>{row.rate??'—'}</td><td>{row.tax_amount??'—'}</td></tr>)}</tbody></table>}</div>;
}
function NewPolicy({year,close,save}){
 const [policy,Policy]=useState(()=>emptyPolicy(year));
 return <Dialog title={'Configure payroll for '+year.label} close={close}><form onSubmit={event=>{event.preventDefault();save(policy);}}><div className="mh-two-column">{[['title','Policy name','text'],['effective_from','Effective From','date'],['currency','Currency','text']].map(([key,label,type])=><label key={key}>{label}<input type={type} required min={type==='date'?year.start_date:undefined} max={type==='date'?year.end_date:undefined} maxLength={key==='currency'?3:undefined} value={policy[key]} onChange={event=>Policy({...policy,[key]:key==='currency'?event.target.value.toUpperCase():event.target.value})}/></label>)}</div><p className="mh-muted">Choose a month-start effective date, configure the rules, then save the settings.</p><div className="sw-settings-new-footer"><button type="button" onClick={close}>Cancel</button><button type="submit" className="mh-primary">Configure settings</button></div></form></Dialog>;
}
