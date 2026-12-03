import React,{useEffect,useId,useRef,useState} from 'react';
import {Check,ChevronsUpDown,Search} from 'lucide-react';

export default function SettingsStateChoice({value,onChange,options=[],disabled=false}){
 const [open,Open]=useState(false),[query,Query]=useState('');
 const container=useRef(null),openingDirection=useRef(null),listId=useId();
 const close=(restore=true)=>{Open(false);if(restore)container.current?.querySelector('[role=combobox]')?.focus();};
 useEffect(()=>{if(!open)return;const outside=event=>{if(!container.current?.contains(event.target))Open(false);};document.addEventListener('pointerdown',outside);const direction=openingDirection.current;openingDirection.current=null;if(direction){const items=container.current?.querySelectorAll('[role=option]');(direction==='last'?items?.[items.length-1]:items?.[0])?.focus();}return()=>document.removeEventListener('pointerdown',outside);},[open]);
 useEffect(()=>{if(disabled)Open(false);},[disabled]);
 const states=[...new Set([...options.map(option=>option.label),value].filter(Boolean))].sort((a,b)=>a.localeCompare(b));
 const select=state=>{onChange(state);close();};
 const openWithKeyboard=direction=>{
  if(open){const items=container.current?.querySelectorAll('[role=option]');(direction==='last'?items?.[items.length-1]:items?.[0])?.focus();}
  else{Query('');openingDirection.current=direction;Open(true);}
 };
 const navigate=event=>{
  if(event.key==='Escape'){event.preventDefault();event.stopPropagation();close();return;}
  if(!['ArrowDown','ArrowUp','Home','End'].includes(event.key))return;
  if(event.target.tagName==='INPUT'&&['Home','End'].includes(event.key))return;
  const items=[...container.current.querySelectorAll('[role=option]')];if(!items.length)return;
  event.preventDefault();
  const current=items.indexOf(document.activeElement),next=event.key==='Home'?0:event.key==='End'?items.length-1:event.key==='ArrowDown'?(current+1)%items.length:current<0?items.length-1:(current-1+items.length)%items.length;
  items[next].focus();
 };
 return <div className="sw-settings-state" ref={container} onBlur={event=>{if(!event.currentTarget.contains(event.relatedTarget))Open(false);}}><span className="sw-settings-input-label">State</span><button type="button" role="combobox" aria-label="State" aria-expanded={open} aria-haspopup="listbox" aria-controls={open?listId:undefined} disabled={disabled} onKeyDown={event=>{if(['ArrowDown','ArrowUp'].includes(event.key)){event.preventDefault();openWithKeyboard(event.key==='ArrowUp'?'last':'first');}else if(event.key==='Escape'&&open){event.preventDefault();event.stopPropagation();close();}}} onClick={()=>{Query('');Open(!open);}}>{value||'Select state'}<ChevronsUpDown size={16}/></button>{open&&<div className="sw-settings-state-menu" onKeyDown={navigate}><div><Search size={14}/><input autoFocus aria-label="Search or enter state" placeholder="Search state…" value={query} onChange={event=>Query(event.target.value)} onKeyDown={event=>{if(event.key==='Enter'&&query.trim()){event.preventDefault();select(query.trim());}}}/></div><div id={listId} role="listbox" aria-label="Saved states">{states.filter(state=>state.toLowerCase().includes(query.toLowerCase())).map(state=><button key={state} type="button" role="option" tabIndex={-1} aria-selected={value===state} onClick={()=>select(state)}>{state}{value===state&&<Check size={14}/>}</button>)}{query.trim()&&!states.some(state=>state.toLowerCase()===query.trim().toLowerCase())&&<button type="button" role="option" aria-selected={false} tabIndex={-1} onClick={()=>select(query.trim())}>Use “{query.trim()}”</button>}{!states.length&&!query&&<p>No saved states. Enter the applicable state.</p>}</div></div>}</div>;
}
