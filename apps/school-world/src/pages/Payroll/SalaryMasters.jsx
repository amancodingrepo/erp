import React,{useEffect,useRef,useState} from 'react';
import {Archive,Layers,Pencil,Plus,RotateCcw,Search,Trash2,Users} from 'lucide-react';
import {apiDelete,apiGet,apiPatch,apiPost} from './payrollApi.js';
import {Dialog,Empty,amount,endpoint} from './PayrollModule.jsx';
import {componentDisplayName,findComponentByName} from './componentNames.js';
import './salaryMasters.css';
import { currencyCode, currencySymbol } from "../../school-locale.js";

const types={earning:'Earning',deduction:'Deduction',employer:'Employer cost'};
const option=(value,label)=>({value,label});
const payload=row=>({
 name:row.label.trim(),type:row.type,calculation:row.calculation,base:row.base,value:row.value,
 rounding:row.rounding,primary_component:row.primary_component,is_active:row.is_active,entry_mode:row.entry_mode||'month'
});

const calculationLabel=row=>row.calculation==='fixed'?'Fixed amount':row.base==='basic'?'On Basic':'On Gross';
const rateLabel=row=>row.calculation==='fixed'?amount(row.value,currencyCode()):Number(row.value)+'%';

function Select({label,value,options,onChange}){
 return <label>{label}<select value={value} onChange={event=>onChange(event.target.value)}>{options.map(item=><option key={item.value} value={item.value}>{item.label}</option>)}</select></label>;
}

function ComponentEditor({row,deductions,schoolName,busy,close,save,components,useExisting}){
 const [form,Form]=useState({...row,label:row.label?componentDisplayName(row):''}),[error,ErrorValue]=useState('');
 const field=(key,value)=>Form(previous=>({...previous,[key]:value}));
 const existing=findComponentByName(components,form.label,form.id);
 const isFixed=form.calculation==='fixed';
 const title=row.id?(deductions?'Edit Deduction Type':'Edit Salary Component'):(deductions?'Add Deduction Type':'Add Salary Component');
 const submit=async event=>{
  event.preventDefault();ErrorValue('');
  if(existing)return;
  try{await save({...form,label:row.id&&form.label===componentDisplayName(row)?row.label:form.label});}catch(issue){ErrorValue(issue.message);}
 };
 return <Dialog title={title} close={close} footer={<><span/><button disabled={busy} onClick={close}>Cancel</button><button form="sw-salary-master-form" className="mh-primary" type="submit" disabled={busy||!!existing}>Save</button></>}>
  <form id="sw-salary-master-form" onSubmit={submit}>
   <label>{deductions?'Deduction Name':'Component Name'}<input required maxLength={160} value={form.label} onChange={event=>field('label',event.target.value)}/></label>
   {existing&&<div className="sw-master-existing" role="status"><p>{componentDisplayName(existing)} already exists in the shared component master{existing.archived_at?' and is archived':''}. Use this record to avoid a duplicate.</p><button type="button" disabled={busy} onClick={()=>useExisting(existing)}>{existing.archived_at?'Restore existing component':'Open existing component'}</button></div>}
   <p className="sw-master-preview">{form.label.trim()||'New component'} · {calculationLabel(form)} · {rateLabel(form)}</p>
   {schoolName&&<label>Branch<input disabled value={schoolName}/></label>}
   <div className="mh-two-column">
    {!deductions&&<>
     <Select label="Component Group" value={String(form.primary_component)} options={[option('false','Custom group'),option('true','Primary group')]} onChange={value=>field('primary_component',value==='true')}/>
     <Select label="Type" value={form.type} options={Object.entries(types).map(([value,label])=>option(value,label))} onChange={value=>field('type',value)}/>
    </>}
    <Select label="Status" value={String(form.is_active)} options={[option('true','Active'),option('false','Inactive')]} onChange={value=>field('is_active',value==='true')}/>
    {form.type==='deduction'&&isFixed&&<Select label="Calculation Mode" value={form.entry_mode||'month'} options={[option('day','Per Day'),option('month','Per Month')]} onChange={value=>field('entry_mode',value)}/>}
   </div>
   <div className="mh-two-column">
    <Select label="Calculation Type" value={isFixed?'fixed':form.base} options={[...(!deductions||form.calculation==='percent'&&form.base==='gross'?[option('gross','On Gross')]:[]),option('basic','On Basic'),option('fixed','Fixed amount')]} onChange={value=>Form(previous=>({...previous,calculation:value==='fixed'?'fixed':'percent',base:value==='fixed'?'gross':value}))}/>
    <label>{isFixed?`Amount (${currencySymbol()})`:'Percentage on '+(form.base==='basic'?'Basic':'Gross')+' (%)'}<input type="number" required min="0" max={isFixed?undefined:'100'} step={isFixed?'0.01':'0.0001'} value={form.value} onChange={event=>field('value',event.target.value)}/></label>
    <Select label="Amount rounding" value={form.rounding} options={[option('rupee','Nearest rupee'),option('paise','Nearest paise')]} onChange={value=>field('rounding',value)}/>
   </div>
   {error&&<p role="alert" className="sw-master-error">{error}</p>}
  </form>
 </Dialog>;
}

function Assignment({record,staff,can,task,close,busy,reload,targetStaff}){
 const defaults=()=>({useMaster:Number(record.value)>0,calculation:record.calculation,base:record.base,value:Number(record.value)>0?String(Number(record.value)):''});
 const [employee,Employee]=useState(targetStaff||''),[assigned,Assigned]=useState(null),[pending,Pending]=useState(null),[error,ErrorValue]=useState('');
 const [editing,Editing]=useState(null),[values,Values]=useState(defaults);
 const correctionHandled=useRef(false);
 useEffect(()=>{if(!assigned||!targetStaff||correctionHandled.current)return;correctionHandled.current=true;const existing=assigned.find(row=>row.staff_id===targetStaff);if(existing){edit(existing);}else Employee(targetStaff);},[assigned,targetStaff]);
 const canAssign=record.is_active&&!record.archived_at&&can('salary','create');
 const canEdit=can('salary','edit');
 const readAssignments=async()=>{
  const {rows}=await apiGet(endpoint+'/records/assignments?component_id='+record.id);
  Assigned(rows);
 };
 useEffect(()=>{
  let current=true;
  apiGet(endpoint+'/records/assignments?component_id='+record.id).then(
   ({rows})=>{if(current)Assigned(rows);},
   issue=>{if(current)ErrorValue(issue.message);}
  );
  return ()=>{current=false;};
 },[record.id]);
 const reset=()=>{Employee('');Editing(null);Values(defaults());Pending(null);};
 const rule=row=>{
  const source=row.calculation==null?record:row;
  return source.calculation==='percent'?Number(source.value)+'% of '+(source.base==='basic'?'Basic':'Gross'):amount(source.value,currencyCode())+' / month';
 };
 const effective=values.useMaster?record:values;
 const validValue=Number(effective.value)>0&&(effective.calculation!=='percent'||Number(effective.value)<=100);
 const save=()=>task(async()=>{
  ErrorValue('');
  const body=values.useMaster?{calculation:null,base:null,value:null}:{calculation:values.calculation,base:values.calculation==='fixed'?'gross':values.base,value:values.value};
  try {
   if(editing)await apiPatch(endpoint+'/assignments/'+editing.staff_id+'/'+record.id,body);
   else await apiPost(endpoint+'/records/assignments',{staff_id:employee,component_id:record.id,...body});
   await readAssignments();reset();reload();
  } catch(issue){ErrorValue(issue.message);throw issue;}
 },editing?'Employee component value updated.':'Component assigned with employee value.');
 const unassign=()=>task(async()=>{
  ErrorValue('');
  try {
   await apiPost(endpoint+'/assignments/remove',{staff_id:pending.staff_id,component_id:record.id});
   await readAssignments();reset();reload();
  } catch(issue){ErrorValue(issue.message);throw issue;}
 },'Component unassigned.');
 const edit=row=>{
  Editing(row);Employee('');Pending(null);ErrorValue('');
  Values({useMaster:row.calculation==null&&Number(record.value)>0,calculation:row.calculation??record.calculation,base:row.base??record.base,value:String(Number(row.value??record.value))});
 };
 const available=staff.filter(row=>(!targetStaff||row.id===targetStaff)&&!assigned?.some(item=>item.staff_id===row.id));
 return <Dialog title="Manage Assignments" subtitle={componentDisplayName(record)} close={close} footer={<><span/><button disabled={busy} onClick={close}>Close</button>{editing&&<button disabled={busy} onClick={reset}>Cancel edit</button>}{(editing?canEdit:canAssign)&&<button className="mh-primary" disabled={busy||(!editing&&!employee)||!assigned||!!pending||!validValue} onClick={save}>{editing?'Save employee value':'Assign'}</button>}</>}>
  <p className="sw-assignment-default">Master default · {rule(record)}</p>
  {error&&<p role="alert" className="sw-master-error">{error}</p>}
  {assigned ? <>
   <h3>Assigned employees</h3>
   {assigned.filter(row=>!targetStaff||row.staff_id===targetStaff).length ? <ul className="sw-master-assignees">{assigned.filter(row=>!targetStaff||row.staff_id===targetStaff).map(row=><li key={row.staff_id}>
    <div><strong>{row.employee_name}</strong>{row.employee_code&&<small className="sw-assignment-rule">{row.employee_code}</small>}<small className="sw-assignment-rule">{rule(row)} · {row.calculation==null?'Master default':'Employee value'}</small></div>
    <div className="sw-assignment-actions">
     {canEdit&&<button disabled={busy||!!pending} aria-label={'Edit value for '+row.employee_name} onClick={()=>edit(row)}>Edit value</button>}
     {canEdit&&<button disabled={busy||!!pending} aria-label={'Unassign '+row.employee_name} onClick={()=>{Pending(row);Editing(null);}}>Unassign</button>}
    </div>
   </li>)}</ul> : <p>No employees assigned.</p>}
   {pending&&<div className="sw-master-unassign">
    <p>Unassign {componentDisplayName(record)} from {pending.employee_name}?</p>
    <button disabled={busy} onClick={()=>Pending(null)}>Cancel</button>
    <button className="mh-primary" disabled={busy} onClick={unassign}>Confirm Unassign</button>
   </div>}
   {!pending&&(editing||canAssign)&&<div className="sw-assignment-editor">
    {editing?<h3>Edit value · {editing.employee_name}</h3>:<Select label="Employee" value={employee} options={[option('','Select employee'),...available.map(row=>option(row.id,row.label+(row.employee_code?' · '+row.employee_code:'')))]} onChange={Employee}/>}
    {(editing||employee)&&<>
    <label className="sw-assignment-inherit"><input type="checkbox" checked={values.useMaster} disabled={busy} onChange={event=>Values(previous=>({...previous,useMaster:event.target.checked}))}/>Use master default</label>
    {!values.useMaster&&<>
     <Select label="Calculation" value={values.calculation} options={[option('fixed','Fixed amount'),option('percent','Percentage')]} onChange={value=>Values(previous=>({...previous,calculation:value}))}/>
     <div className="mh-two-column">
      {values.calculation==='percent'&&<Select label="Calculate on" value={values.base} options={[option('basic','Basic'),option('gross','Gross')]} onChange={value=>Values(previous=>({...previous,base:value}))}/>}
      <label>{values.calculation==='percent'?'Percentage (%)':`Monthly amount (${currencySymbol()})`}<input type="number" min={values.calculation==='percent'?'0.0001':'0.01'} max={values.calculation==='percent'?'100':undefined} step={values.calculation==='percent'?'0.0001':'0.01'} value={values.value} disabled={busy} onChange={event=>Values(previous=>({...previous,value:event.target.value}))}/></label>
     </div>
    </>}
    {!validValue&&<p className="sw-master-error" role="status">Enter an amount above zero or a percentage above zero and up to 100. The master default is {rule(record)}.</p>}
    </>}
   </div>}
  </> : !error&&<p role="status">Loading assignments…</p>}
 </Dialog>;
}

function RestoreComponent({record,conflict,busy,task,close,reload}){
 const [name,Name]=useState(''),[error,ErrorValue]=useState('');
 const restore=()=>task(async()=>{
  ErrorValue('');
  try {
   await apiPost(endpoint+'/components/'+record.id+'/restore',name.trim()?{name:name.trim()}:{});
   close();reload();
  } catch(issue){ErrorValue(issue.message);throw issue;}
 },'Salary component restored.');
 return <Dialog title="Restore Salary Component" subtitle={componentDisplayName(record)} close={close} footer={<><span/><button disabled={busy} onClick={close}>Cancel</button><button className="mh-primary" disabled={busy||(conflict&&!name.trim())} onClick={restore}>Restore</button></>}>
  <p>{conflict?'An unarchived component already uses this name. Enter a different name to restore this component.':'Restore this component to the master list with its saved settings and employee assignments.'}</p>
  {(conflict||error)&&<label>Component name<input maxLength={160} value={name} onChange={event=>Name(event.target.value)}/></label>}
  {error&&<p role="alert" className="sw-master-error">{error}</p>}
 </Dialog>;
}

function DeleteComponent({record,busy,task,close,reload}){
 const [error,ErrorValue]=useState('');
 const remove=()=>task(async()=>{
  ErrorValue('');
  try {
   await apiDelete(endpoint+'/components/'+record.id);
   close();reload();
  } catch(issue){ErrorValue(issue.message);throw issue;}
 },'Salary component deleted.');
 return <Dialog title="Delete Salary Component" subtitle={componentDisplayName(record)} close={close} footer={<><span/><button disabled={busy} onClick={close}>Cancel</button><button className="sw-master-delete" disabled={busy} onClick={remove}>Delete</button></>}>
  <p>Permanently delete {componentDisplayName(record)}?</p>
  {record.primary_component&&record.is_active&&!record.archived_at&&<p>This Primary component applies automatically. Deleting it can change future salary calculations.</p>}
  {error&&<p role="alert" className="sw-master-error">{error}</p>}
 </Dialog>;
}

export default function SalaryMasters({page,title,meta,task,can,reload,busy,schoolName,correctionTarget}){
 const deductions=page==='deduction-master';
 const targetId=correctionTarget?.staffId,person=meta.options.staff.find(row=>row.id===targetId);
 const [correctionAssignments,CorrectionAssignments]=useState(null),[correctionError,CorrectionError]=useState('');
 useEffect(()=>{if(!targetId||!person)return;if(!can('salary')){CorrectionError('Your role cannot review employee component assignments.');return;}let active=true;apiGet(endpoint+'/records/assignments').then(data=>{if(active)CorrectionAssignments(data.rows.filter(row=>row.staff_id===targetId));}).catch(error=>{if(active)CorrectionError(error.message);});return()=>{active=false;};},[targetId]);
 const [query,Query]=useState(''),[type,Type]=useState(''),[status,Status]=useState(''),[size,Size]=useState(10),[current,Current]=useState(1);
 const [editor,Editor]=useState(null),[archive,ArchiveTarget]=useState(null),[assignment,AssignmentTarget]=useState(null),[restore,RestoreTarget]=useState(null),[remove,DeleteTarget]=useState(null);
 const all=meta.options.components.filter(row=>!deductions||row.type==='deduction');
 const rows=all.filter(row=>(!targetId||person&&!correctionTarget.error&&!correctionError&&correctionAssignments&&(row.primary_component||correctionAssignments.some(item=>item.component_id===row.id)))&&(!type||row.type===type)&&(status==='archived'?!!row.archived_at:!row.archived_at&&(!status||String(row.is_active)===status))&&row.label.toLowerCase().includes(query.trim().toLowerCase()));
 const last=Math.max(1,Math.ceil(rows.length/size)),pageNumber=Math.min(last,current),start=(pageNumber-1)*size;
 const visible=rows.slice(start,start+size);
 const primary=all.filter(row=>!row.archived_at&&row.is_active&&row.primary_component&&row.type==='earning');
 const grossTotal=primary.filter(row=>row.calculation==='percent'&&row.base==='gross').reduce((sum,row)=>sum+Number(row.value),0);
 const saveComponent=async row=>{
  let error;
  await task(async()=>{
   try {
    if(row.id)await apiPatch(endpoint+'/records/components/'+row.id,payload(row));
    else await apiPost(endpoint+'/records/components',payload(row));
    Editor(null);reload();
   } catch(issue){error=issue;throw issue;}
  },'Salary component saved.');
  if(error)throw error;
 };
 const newComponent=()=>Editor({label:'',type:deductions?'deduction':'earning',calculation:deductions?'fixed':'percent',base:'gross',value:'0',rounding:'rupee',primary_component:false,is_active:true,entry_mode:deductions?'day':'month'});
 const setFilter=setter=>value=>{setter(value);Current(1);};

 return <div className={'sw-salary-masters'+(deductions?' sw-deduction-master':'')}>
  {targetId&&<p className="mh-alert" role={correctionError||!person||correctionTarget.error?'alert':'status'}>{correctionError||correctionTarget.error||(!person?'The linked employee is unavailable in this school.':correctionAssignments?'Review primary and assigned components for '+person.label+'. Primary master changes affect all applicable employees; use Manage Assignments for employee-specific values.':'Loading employee component assignments…')}</p>}<header className="mh-page-heading"><div><h1>{title}</h1><p>{schoolName&&schoolName+' · '}{deductions?'Used in Earning / Deduction Entry':'Earnings and deductions for the salary structure'}</p></div>
   {can('settings','create')&&<button className="mh-primary" disabled={busy} onClick={newComponent}><Plus size={15}/>{deductions?'Add Deduction Type':'Add Component'}</button>}
  </header>
  {!deductions&&<section className="sw-master-structure">
   <Layers size={19}/><div>
    <h2>Active salary structure</h2><p>Primary earnings apply by default. Assign custom components to individual employees.</p>
    <div className="sw-master-tags">
     {primary.map(row=><span className="sw-master-chip" key={row.id}>
      <strong className="sw-master-chip-name">{componentDisplayName(row)}</strong>
      <strong className="sw-master-chip-rate">{rateLabel(row)}</strong>
      {row.calculation==='percent'&&<span className="sw-master-chip-basis">{calculationLabel(row).toLowerCase()}</span>}
     </span>)}
     {primary.length>0?<strong className="sw-master-total">Total on gross: {Number(grossTotal.toFixed(4))}%</strong>:<span>No active primary earnings</span>}
    </div>
   </div>
  </section>}
  <section className="mh-card sw-master-register">
   <div className="mh-filters">
    <label className="mh-search"><Search size={15}/><input aria-label={deductions?'Search deduction':'Search components'} placeholder={deductions?'Search deduction…':'Search components…'} value={query} onChange={event=>setFilter(Query)(event.target.value)}/></label>
    {!deductions&&<select aria-label="All Types" value={type} onChange={event=>setFilter(Type)(event.target.value)}><option value="">All Types</option>{Object.entries(types).map(([value,label])=><option key={value} value={value}>{label}</option>)}</select>}
    <select aria-label="All Status" value={status} onChange={event=>setFilter(Status)(event.target.value)}><option value="">All Status</option><option value="true">Active</option><option value="false">Inactive</option><option value="archived">Archived</option></select>
    <select aria-label="Rows per page" value={size} onChange={event=>setFilter(Size)(Number(event.target.value))}>{[10,25,50,100].map(value=><option key={value}>{value}</option>)}</select>
    <span className="sw-master-count">{rows.length} items{!deductions&&<> · {rows.filter(row=>row.type==='earning').length} earnings · {rows.filter(row=>row.type==='deduction').length} deductions</>} {status==='archived'?'· Archived':<>· {rows.filter(row=>row.is_active).length} active</>}</span>
   </div>
   <div className="mh-table-wrap"><table className="mh-table">
    <thead><tr>{(deductions?['#','Deduction','Amount','Mode','Automation','Status','Actions']:['#','Component','Group','Type','Calculation','Rate','Status','Actions']).map(label=><th key={label} scope="col">{label}</th>)}</tr></thead>
    <tbody>{visible.map((row,index)=><tr key={row.id}>
     <td>{start+index+1}</td><td><strong>{componentDisplayName(row)}</strong><small>{calculationLabel(row)}</small></td>
     {deductions?<><td>{rateLabel(row)}</td><td>{row.calculation==='percent'?'Percentage':row.entry_mode==='day'?'Per Day':'Per Month'}</td><td>Manual</td></>:<>
      <td><span className={'sw-master-badge '+(row.primary_component?'is-primary':'is-custom')}>{row.primary_component?'Primary':'Custom'}</span></td><td><span className={'sw-master-badge type-'+row.type}>{types[row.type]}</span></td><td><span className="sw-master-badge">{calculationLabel(row)}</span></td><td className="sw-master-rate">{rateLabel(row)}</td>
     </>}
     <td>{row.archived_at?<span className="sw-master-badge">Archived</span>:<button disabled={busy||!can('settings','edit')} className={'sw-master-toggle '+(row.is_active?'on':'')} aria-pressed={row.is_active} title={row.is_active?'Active':'Inactive'} aria-label={(row.is_active?'Deactivate ':'Activate ')+componentDisplayName(row)} onClick={()=>task(async()=>{await apiPatch(endpoint+'/records/components/'+row.id,payload({...row,is_active:!row.is_active}));reload();},row.is_active?'Component deactivated.':'Component activated.')}><span aria-hidden="true"/></button>}</td>
     <td><div className="mh-row-actions">
      {can('settings','edit')&&(row.archived_at?<button disabled={busy} title="Restore" aria-label={'Restore '+componentDisplayName(row)} onClick={()=>RestoreTarget(row)}><RotateCcw size={15}/></button>:<><button disabled={busy} title="Edit" aria-label={'Edit '+componentDisplayName(row)} onClick={()=>Editor(row)}><Pencil size={15}/></button><button disabled={busy} title="Archive" aria-label={'Archive '+componentDisplayName(row)} onClick={()=>ArchiveTarget(row)}><Archive size={15}/></button></>)}
      {!deductions&&!row.primary_component&&can('salary')&&<button disabled={busy} title="Manage Assignments" aria-label={'Manage Assignments for '+componentDisplayName(row)} onClick={()=>AssignmentTarget(row)}><Users size={15}/></button>}
      {!deductions&&can('components','delete')&&<button disabled={busy} className="sw-master-delete" title="Delete" aria-label={'Delete '+componentDisplayName(row)} onClick={()=>DeleteTarget(row)}><Trash2 size={15}/></button>}
     </div></td>
    </tr>)}</tbody>
   </table>{!rows.length&&<Empty title={deductions?'No matching deductions':'No matching salary components'} text={query||type||status?'Change the search or filters to find a record.':'Add a component to configure this school’s payroll.'}/>}</div>
   <div className="mh-pager">
    <span>Showing {rows.length?start+1:0} to {Math.min(start+size,rows.length)} of {rows.length} {deductions?'deduction types':'salary components'}</span>
    <button disabled={pageNumber===1} onClick={()=>Current(pageNumber-1)}>Previous</button><span className="sw-master-page-number" aria-current="page">{pageNumber}</span><button disabled={pageNumber===last} onClick={()=>Current(pageNumber+1)}>Next</button>
   </div>
  </section>
  {editor&&<ComponentEditor key={editor.id||'new'} row={editor} deductions={deductions} schoolName={schoolName} busy={busy} save={saveComponent} components={meta.options.components} useExisting={row=>task(async()=>{
   if(row.archived_at)await apiPost(endpoint+'/components/'+row.id+'/restore',{});
   Editor({...row,archived_at:null});reload();
  })} close={()=>Editor(null)}/>}
  {archive&&<Dialog title="Archive Salary Component" close={()=>ArchiveTarget(null)} footer={<><span/><button disabled={busy} onClick={()=>ArchiveTarget(null)}>Cancel</button><button disabled={busy} className="mh-primary" onClick={()=>task(async()=>{await apiPost(endpoint+'/components/'+archive.id+'/archive',{});ArchiveTarget(null);reload();},'Salary component archived.')}>Archive</button></>}>
   <p>Archive {componentDisplayName(archive)} from component choices? Components applied to employees or used in saved earning or deduction entries cannot be archived.</p>
  </Dialog>}
  {assignment&&<Assignment targetStaff={targetId} record={assignment} staff={meta.options.staff} can={can} task={task} busy={busy} reload={reload} close={()=>AssignmentTarget(null)}/>}
  {remove&&<DeleteComponent record={remove} busy={busy} task={task} close={()=>DeleteTarget(null)} reload={reload}/>}
  {restore&&<RestoreComponent record={restore} conflict={!!findComponentByName(meta.options.components.filter(row=>!row.archived_at),restore.label,restore.id)} busy={busy} task={task} close={()=>RestoreTarget(null)} reload={reload}/>}
 </div>;
}
