import React,{useEffect,useMemo,useRef} from 'react';
import {useDatabaseSession} from '../../DatabaseSession.jsx';
import {navigateLibrary,readLibraryPage,validLibraryPage} from './libraryNavigation.js';
export default function LibraryModule(){
 const session=useDatabaseSession();
 const frame=useRef(null);
 const sessionRef=useRef(session);sessionRef.current=session;
 const navigationEpoch=useRef(0);
 const acceptingChildNavigation=useRef(false);
 const school=session.workspaceUser?session.user?.school?.id:null;
 const src=useMemo(()=>{const params=new URLSearchParams({libraryPage:readLibraryPage(window.location.search)});if(school)params.set('workspaceSchool',school);const base=import.meta.env.BASE_URL||'/';const prefix=base.endsWith('/')?base:base+'/';return prefix+'library.html?'+params;},[school]);
 useEffect(()=>{
  const update=()=>{if(!acceptingChildNavigation.current)navigationEpoch.current+=1;frame.current?.contentWindow?.postMessage({type:'schoolworld:library:navigate',page:readLibraryPage(window.location.search),epoch:navigationEpoch.current},window.location.origin);};
  const receive=event=>{
   if(event.origin!==window.location.origin||event.source!==frame.current?.contentWindow)return;
   if(event.data?.type==='schoolworld:library:management'){
    const current=sessionRef.current;
    if(!['branding','schools'].includes(event.data.kind)||current.canonicalUser?.role!=='super_admin'||!current.workspaceUser)return;
    const schoolId=current.user?.school?.id;
    if(event.data.kind==='branding'&&!schoolId)return;
    void current.logout().then(()=>{
     const params=new URLSearchParams(event.data.kind==='branding'?{schoolProfile:schoolId}:{manageSchools:'1'});
     window.history.replaceState({},'',window.location.pathname+'?'+params);window.dispatchEvent(new PopStateEvent('popstate'));
    }).catch(error=>{frame.current?.contentWindow?.postMessage({type:'schoolworld:library:management-error',message:error.message||'Unable to open school management.'},window.location.origin);});
    return;
   }
   if(event.data?.type==='schoolworld:library:ready'){update();return;}
   if(event.data?.type!=='schoolworld:library:page'||!validLibraryPage(event.data.page))return;
   if(event.data.epoch!==navigationEpoch.current){update();return;}
   if(readLibraryPage(window.location.search)!==event.data.page){acceptingChildNavigation.current=true;try{navigateLibrary(event.data.page);}finally{acceptingChildNavigation.current=false;}}
  };
  window.addEventListener('library:navigate',update);window.addEventListener('popstate',update);window.addEventListener('message',receive);
  return()=>{window.removeEventListener('library:navigate',update);window.removeEventListener('popstate',update);window.removeEventListener('message',receive);};
 },[]);
 return <iframe ref={frame} title="Library Management" src={src} style={{display:'block',border:0,width:'100%',height:'calc(100vh - 90px)',minHeight:500}}/>;
}
