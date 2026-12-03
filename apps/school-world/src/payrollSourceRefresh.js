import {useEffect,useRef} from 'react';

const channelName='school-world-payroll-policy-invalidations';
const campusId=/^[A-Za-z0-9][A-Za-z0-9_-]{0,80}$/;
const schoolKey=value=>typeof value==='string'&&campusId.test(value.trim())?value.trim():null;

// Notifications carry only a tenant identifier. All records are fetched again
// through the authenticated API; a notification cannot authorize any action.
export function createPayrollSourceBus(target,visibility,Channel){
 const listeners=new Set();let channel=null;
 const emit=schoolId=>{for(const item of listeners)if(item.schoolId===schoolId)item.schedule();};
 const open=()=>{if(channel||!Channel)return;try{channel=new Channel(channelName);channel.onmessage=event=>{const value=event.data;if(value&&typeof value==='object'&&Object.keys(value).length===2&&value.type==='policy-saved'&&schoolKey(value.schoolId))emit(schoolKey(value.schoolId));};}catch{channel=null;}};
 const close=()=>{channel?.close();channel=null;};
 return {
  publish(value){const schoolId=schoolKey(value);if(!schoolId)return;emit(schoolId);open();try{channel?.postMessage({type:'policy-saved',schoolId});}catch{/* Focus refresh also works when channel transport is unavailable. */}if(!listeners.size)close();},
  subscribe(value,refresh){const schoolId=schoolKey(value);if(!schoolId)return ()=>{};let active=true,queued=false;
   const schedule=()=>{if(queued||!active)return;queued=true;queueMicrotask(()=>{queued=false;if(active)refresh();});};
   const returned=()=>{if(visibility?.visibilityState!=='hidden')schedule();};
   const item={schoolId,schedule};listeners.add(item);open();target?.addEventListener('focus',returned);visibility?.addEventListener('visibilitychange',returned);
   return ()=>{active=false;listeners.delete(item);target?.removeEventListener('focus',returned);visibility?.removeEventListener('visibilitychange',returned);if(!listeners.size)close();};
  }
 };
}
let runtimeBus;
const bus=()=>typeof window==='undefined'?null:(runtimeBus??=createPayrollSourceBus(window,document,window.BroadcastChannel));
export const notifyPayrollPolicySaved=schoolId=>bus()?.publish(schoolId);
export function usePayrollSourceRefresh(schoolId,onRefresh,enabled=true){
 const current=useRef(onRefresh);current.current=onRefresh;
 useEffect(()=>enabled?bus()?.subscribe(schoolId,()=>current.current()):undefined,[schoolId,enabled]);
}
