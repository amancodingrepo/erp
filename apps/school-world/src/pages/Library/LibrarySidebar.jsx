import React,{useEffect,useRef,useState} from 'react';
import {ChevronRight} from 'lucide-react';
import {librarySections,libraryHref,navigateLibrary,readLibraryPage} from './libraryNavigation.js';
import styles from './App.module.css';

export default function LibrarySidebar(){
 const [page,setPage]=useState(()=>readLibraryPage(window.location.search));
 const menu=useRef(null);
 useEffect(()=>{const update=()=>setPage(readLibraryPage(window.location.search));window.addEventListener('library:navigate',update);window.addEventListener('popstate',update);return()=>{window.removeEventListener('library:navigate',update);window.removeEventListener('popstate',update);};},[]);
 useEffect(()=>{menu.current?.querySelector('[aria-current="page"]')?.scrollIntoView({block:'nearest'});},[]);
 return <div ref={menu} aria-label="Library Management pages" style={{'--font':'"Instrument Sans", ui-sans-serif, system-ui, sans-serif',fontFamily:'var(--font)'}}>
  {librarySections.map(section=><section key={section.label}>
   <div className={styles.navSectionLabel}>{section.label}</div>
   <div className={styles.navList}>
    {section.items.map(item=>{const Icon=item.icon;return <a key={item.id} href={libraryHref(item.id)} style={{textDecoration:'none'}} className={`${styles.navItem} ${page===item.id?styles.navItemActive:''}`} aria-current={page===item.id?'page':undefined} onClick={event=>{
     if(event.ctrlKey||event.metaKey||event.shiftKey||event.altKey||event.button!==0)return;
     event.preventDefault();navigateLibrary(item.id);
    }}><span className={styles.navItemLeft}><Icon className={styles.navIcon}/><span>{item.label}</span></span>{item.chevron&&<ChevronRight className={styles.navChev}/>}</a>;})}
   </div>
  </section>)}
 </div>;
}
