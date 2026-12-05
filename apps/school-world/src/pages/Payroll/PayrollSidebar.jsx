import React,{useEffect,useState,useRef} from 'react';
import {Wallet,Landmark,CalendarDays,TrendingUp,FileText,BookOpen,Settings,GitBranch,Gift,Award,Play,HandCoins,CreditCard,ListPlus,Layers,ChevronDown,SlidersHorizontal} from 'lucide-react';
import {useDatabaseSession} from './payrollSession.js';
import {payrollPages,payrollOperations,salaryMasterPages,payrollHref,navigatePayroll,payrollFeature} from './payrollNavigation.js';

const icons={salary:Wallet,bank:Landmark,days:CalendarDays,increments:TrendingUp,payslips:FileText,'bill-book':BookOpen,settings:Settings,mappings:GitBranch,bonus:Gift,gratuity:Award,runs:Play,'salary-loan-2':HandCoins,loans:HandCoins,payments:CreditCard,'earning-deduction':ListPlus,'salary-components':Layers,'deduction-master':SlidersHorizontal,'bank-masters':Landmark};
const isMaster=page=>salaryMasterPages.some(([key])=>key===page);

export default function PayrollSidebar(){
 const session=useDatabaseSession();
 const read=()=>new URLSearchParams(window.location.search).get('payrollPage')||'salary';
 const [page,Page]=useState(read),[mastersOpen,MastersOpen]=useState(()=>isMaster(read()));
 const menu=useRef(null);
 useEffect(()=>{
  const update=()=>{const next=read();Page(next);if(isMaster(next))MastersOpen(true);};
  window.addEventListener('payroll:navigate',update);window.addEventListener('popstate',update);
  return()=>{window.removeEventListener('payroll:navigate',update);window.removeEventListener('popstate',update);};
 },[]);
 useEffect(()=>{
  const menuEl=menu.current;
  if(!menuEl)return;
  const nav=menuEl.closest('nav');
  const narrow=window.matchMedia('(max-width: 900px)').matches;
  const scroller=narrow?menuEl:(nav||menuEl);
  const initial=menuEl.querySelector('[aria-current=page]')||menuEl;
  if(narrow){
   scroller.scrollLeft+=initial.getBoundingClientRect().left-scroller.getBoundingClientRect().left-12;
  }else if(nav){
   nav.scrollTop=(isMaster(read())?initial:menuEl).offsetTop-nav.offsetTop-45;
  }
 },[]);
 const can=page=>session.can('payroll.'+payrollFeature(page));
 const links=items=>items.filter(([key])=>can(key)).map(([key,label])=>{
  const Icon=icons[key];
  return <a key={key} href={payrollHref(key)} className={page===key?'active':''} aria-current={page===key?'page':undefined} onClick={event=>{
   if(event.ctrlKey||event.metaKey||event.shiftKey||event.altKey||event.button!==0)return;
   event.preventDefault();navigatePayroll(key);
  }}><Icon size={14}/><span>{label}</span></a>;
 });
 return <div ref={menu} className="mh-sidebar-submenu" aria-label="Employee Payroll pages">
  {links(payrollPages)}
  {salaryMasterPages.some(([key])=>can(key))&&<div className="sw-payroll-master-menu">
   <button type="button" aria-expanded={mastersOpen} aria-controls="sw-payroll-master-links" onClick={()=>MastersOpen(open=>!open)}><Layers size={14}/><span>Salary Masters</span><ChevronDown size={13}/></button>
   {mastersOpen&&<div id="sw-payroll-master-links">{links(salaryMasterPages)}</div>}
  </div>}
  {links(payrollOperations)}
 </div>;
}
