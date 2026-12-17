import { useEffect, useState, useMemo } from 'react';
import {readLibraryPage,validLibraryPage} from './libraryNavigation.js';
import {hrefOneLayerAbove} from '../../navigation.js';
import LibrarySidebar from './LibrarySidebar.jsx';
import {
  Armchair,
  ArrowLeftRight,
  BarChart3,
  BellRing,
  X,
  BookOpen,
  BookPlus,
  CalendarClock,
  ChevronRight,
  ClipboardCheck,
  FileText,
  FolderTree,
  IndianRupee,
  Laptop,
  LayoutDashboard,
  Newspaper,
  PanelLeft,
  PlayCircle,
  Search,
  Settings,
  ShoppingCart,
  Users,
  Wrench,
} from 'lucide-react';
import { AcquisitionsModule } from './components/AcquisitionsModule';
import { ReadingRoomModule, StockAuditModule } from './components/AuditAndSeatsModule';
import {
  BindingRepairModule,
  BookRequestsModule,
} from './components/BindingAndRequestsModule';
import { CatalogModule } from './components/CatalogModule';
import { CirculationModule } from './components/CirculationModule';
import { DashboardModule } from './components/DashboardModule';
import { DigitalLibraryModule } from './components/DigitalLibraryModule';
import { FinesModule } from './components/FinesModule';
import { MembersModule } from './components/MembersModule';
import { RacksAndShelvesModule } from './components/RacksAndShelvesModule';
import { ReportsModule, SettingsModule } from './components/ReportsAndSettingsModule';
import { ReservationsModule } from './components/ReservationsModule';
import { SerialsModule } from './components/SerialsModule';
import { WalkthroughModule } from './components/WalkthroughModule';
import {FootfallModule} from './components/FootfallModule';
import {StudentOpacPortal} from './components/StudentOpacPortal';
import {apiGet,apiPost} from '../../api.js';
import {useRef} from 'react';
import {
  addDaysISO,
  AuditItemStatus,
  Book,
  BookCondition,
  BookCopy,
  BookRequestRecord,
  BookRequestStatus,
  CirculationRecord,
  diffDaysISO,
  DigitalResource,
  FineRecord,
  formatINR,
  formatShortDate,
  LibraryModuleId,
  LibraryRack,
  LibrarySettings,
  LibraryShelf,
  MaintenanceIssueType,
  MaintenanceStatus,
  MaintenanceTicket,
  Member,
  MemberStatus,
  PaymentMode,
  PurchaseOrder,
  PurchaseOrderStatus,
  ReadingSeat,
  Reservation,
  SerialSubscription,
  StockAuditSession,
  TODAY_ISO,
  setLibraryToday,
  Vendor,
} from './types';
import {RfidHubModule} from './components/RfidHubModule';
import libStyles from './components/LibraryStyles.module.css';
import styles from './App.module.css';

const MODULE_LABELS: Record<LibraryModuleId, string> = {
  dashboard: 'Dashboard',
  catalog: 'Catalog & Books',
  racks: 'Racks & Shelves',
  circulation: 'Circulation Desk',
  'rfid-hub': 'RFID & Smart Kiosk',
  footfall: 'Footfall & Gate Log',
  reservations: 'Reservations & Holds',
  members: 'Members & Cards',
  fines: 'Fines & Payments',
  acquisitions: 'Acquisitions & POs',
  requests: 'ILL & Book Requests',
  serials: 'Serials & Journals',
  digital: 'Digital E-Library',
  binding: 'Binding & Repair',
  audit: 'Stock Audit & Weeding',
  'reading-room': 'Reading Room & Seats',
  reports: 'Reports & Analytics',
  settings: 'Library Settings',
  walkthrough: 'Walkthrough & PDF',
};

export default function App() {
  const [activeModule, setActiveModule] = useState<LibraryModuleId>(()=>readLibraryPage(window.location.search) as LibraryModuleId);
  const [navOpen, setNavOpen] = useState(() => window.matchMedia('(min-width: 992px)').matches);
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 991.98px)');
    const closeOnPhone = () => { if (mq.matches) setNavOpen(false); };
    mq.addEventListener('change', closeOnPhone);
    return () => mq.removeEventListener('change', closeOnPhone);
  }, []);

  const [data, setData] = useState<any>(null);
  const opacLookupEpoch=useRef(0);
  const opacSelectedMember=useRef<number|null>(null);
  const [opacData,setOpacData]=useState<any>(null);
  const [opacViewOpen,setOpacViewOpen]=useState(false);
  const [opacRestricted,setOpacRestricted]=useState(false);
  const [opacError,setOpacError]=useState<string|null>(null);
  async function reloadOpac(signal?:AbortSignal){
    const epoch=++opacLookupEpoch.current;
    const member=opacSelectedMember.current;
    const next=await apiGet('/library/opac/state'+(member?'?memberId='+member:''));
    if(epoch===opacLookupEpoch.current&&!signal?.aborted){setLibraryToday(next.currentDate);setOpacData(next);}
    return next;
  }
  async function openOpac(){try{opacSelectedMember.current=null;setOpacError(null);await reloadOpac();setOpacViewOpen(true);}catch(e:any){showToast(e.message);}}
  async function opacMutate(action:string,payload:any){
    if(pending.current)throw new Error('Another library action is still saving.');
    pending.current=true;
    try{const key=JSON.stringify({opac:true,action,payload});if(unresolvedRequest.current?.key!==key)unresolvedRequest.current={key,id:crypto.randomUUID()};
      const result=await apiPost('/library/opac/actions',{action,payload,revision:opacData.revision,requestId:unresolvedRequest.current.id});unresolvedRequest.current=null;
      await reloadOpac();if(!opacRestricted)await reloadData();return result;
    }catch(e:any){if(e.status===409)await reloadOpac().catch(()=>{});else if(e.status)unresolvedRequest.current=null;setOpacError(e.message);throw e;}finally{pending.current=false;}
  }
  const revision = useRef<number>(0);
  const navigationEpoch = useRef<number>(0);
  const pending = useRef(false);
  const unresolvedRequest = useRef<{key:string,id:string}|null>(null);
  const {books=[], racks=[], shelves=[], members=[], circulations=[], reservations=[], fines=[], vendors=[], purchaseOrders=[], bookRequests=[], serials=[], digitalResources=[], maintenanceTickets=[], auditSessions=[], seats=[], gateLogs=[], activityLogs=[], footfallLogs=[], smsLogs=[], branchTransfers=[], options={}, settings} = data || {};
  const settingsWithTransfers=useMemo(()=>settings?{...settings,branchTransfers}:null,[settings,branchTransfers]);
  async function reloadData() {
    try { const next = await apiGet('/library/state'); setLibraryToday(next.currentDate); revision.current=next.revision; setData(next); }
    catch (error:any) {
      if(error.status===403){try{const next=await reloadOpac();setData(next);setOpacRestricted(true);setOpacViewOpen(true);return;}catch(opacFailure:any){showToast(opacFailure.message);return;}}
      showToast(error.message);
    }
  }
  async function mutate(action:string, payload:any={}, expectedRevision?:number) {
    if(pending.current) { const e=new Error('Another library action is still saving.'); showToast(e.message); throw e; }
    pending.current=true;
    try {
      const key=JSON.stringify({action,payload});
      if(unresolvedRequest.current?.key!==key)unresolvedRequest.current={key,id:crypto.randomUUID()};
      const next=await apiPost('/library/actions',{action,payload,revision:expectedRevision ?? revision.current,requestId:unresolvedRequest.current.id});
      unresolvedRequest.current=null;
      setLibraryToday(next.currentDate); revision.current=next.revision; setData(next); showToast(next.message || 'Saved to database'); return next;
    } catch(error:any) { showToast(error.message); if(error.status && error.status!==409)unresolvedRequest.current=null; if(error.status===409) await reloadData(); throw error; }
    finally {pending.current=false;}
  }
  useEffect(()=>{void reloadData();},[]);

  const [readyHoldAlert,setReadyHoldAlert]=useState<any>(null);
  const openManagement=(kind:string)=>window.parent.postMessage({type:'schoolworld:library:management',kind},window.location.origin);
  const [selectedReserveBook,setSelectedReserveBook] = useState<number|undefined>(undefined);
  const [catalogBookDraft,setCatalogBookDraft] = useState<any>(null);
  const [catalogRackFilter, setCatalogRackFilter] = useState<string | undefined>(undefined);
  const [issueModalOpen, setIssueModalOpen] = useState(false);
  const [preselectedBookId, setPreselectedBookId] = useState<number | undefined>(undefined);
  const [preselectedAccession, setPreselectedAccession] = useState<string | undefined>(undefined);
  const [preselectedMemberId, setPreselectedMemberId] = useState<number | undefined>(undefined);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  useEffect(()=>{
    const receive=(event:MessageEvent)=>{
      if(event.origin!==window.location.origin || event.source!==window.parent)return;
      if(event.data?.type==='schoolworld:library:management-error'){showToast(String(event.data.message||'Unable to open school management.'));return;}
      if(event.data?.type!=='schoolworld:library:navigate' || !validLibraryPage(event.data.page))return;
      navigationEpoch.current=event.data.epoch;
      setActiveModule(event.data.page);
    };
    const restore=()=>{
      const page=readLibraryPage(window.location.search) as LibraryModuleId;
      setActiveModule(page);
      if(window.parent!==window)window.parent.postMessage({type:'schoolworld:library:page',page,epoch:navigationEpoch.current},window.location.origin);
    };
    window.addEventListener('message',receive);window.addEventListener('popstate',restore);window.addEventListener('library:navigate',restore);
    if(window.parent!==window)window.parent.postMessage({type:'schoolworld:library:ready'},window.location.origin);
    return()=>{window.removeEventListener('message',receive);window.removeEventListener('popstate',restore);window.removeEventListener('library:navigate',restore);};
  },[]);
  const showToast = (msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => {
      setToastMsg((prev) => (prev === msg ? null : prev));
    }, 2800);
  };

  const navigateModule = (id: LibraryModuleId) => {
    setActiveModule(id);
    const url=new URL(window.location.href);url.searchParams.set('libraryPage',id);window.history.replaceState({},'',url.pathname+url.search);
    window.dispatchEvent(new Event('library:navigate'));
    if(window.parent!==window)window.parent.postMessage({type:'schoolworld:library:page',page:id,epoch:navigationEpoch.current},window.location.origin);
  };

  const openIssueFlow = (bookId?: number, accessionNo?: string, memberId?: number) => {
    setPreselectedBookId(bookId);
    setPreselectedAccession(accessionNo);
    setPreselectedMemberId(memberId);
    navigateModule('circulation');
    setIssueModalOpen(true);
  };

  const closeIssueFlow = () => {
    setIssueModalOpen(false);
    setPreselectedBookId(undefined);
    setPreselectedAccession(undefined);
    setPreselectedMemberId(undefined);
  };

  const handleAddBook = async (payload:any) => mutate('addBook', payload);
  const handleUpdateBook = async (payload:any) => mutate('updateBook', payload);
  const handleAddMember = async (payload:any) => mutate('addMember', payload);
  const handleUpdateMember = async (payload:any) => mutate('updateMember', payload);
  const handleAddManualFine = async (payload:any) => mutate('addManualFine', payload);
  const handleAddPO = async (payload:any) => mutate('addPO', payload);
  const handleAddVendor = async (payload:any) => mutate('addVendor', payload);
  const handleAddSerial = async (payload:any) => mutate('addSerial', payload);
  const handleAddDigital = async (payload:any) => mutate('addDigital', payload);
  const handleAddBookRequest = async (payload:any) => mutate('addBookRequest', payload);
  const handleSaveSettings = async (payload:any) => mutate('saveSettings', payload);
  const handleCreateRack = async (payload:any) => mutate('createRack', payload);
  const handleCreateShelf = async (payload:any) => mutate('createShelf', payload);
  const handleReturnBook = async (payload:any) => {const result=await mutate('returnBook',payload);if(result.readyHoldAlert)setReadyHoldAlert(result.readyHoldAlert);return result;};
  const handleCreateMaintenanceTicket = async (payload:any) => mutate('createMaintenanceTicket', payload);
  const handleDeleteBook = async (bookId:number) => mutate('deleteBook', {bookId});
  const handleDeleteShelf = async (shelfId:number) => mutate('deleteShelf', {shelfId});
  const handleRenewLoan = async (circulationId:number) => mutate('renewLoan', {circulationId});
  const handleMarkLost = async (circulationId:number) => mutate('markLost', {circulationId});
  const handleMarkHoldReady = async (reservationId:number) => mutate('markHoldReady', {reservationId});
  const handleCancelHold = async (reservationId:number) => mutate('cancelHold', {reservationId});
  const handleWaiveFine = async (fineId:number) => mutate('waiveFine', {fineId});
  const handleRenewSerial = async (serialId:number) => mutate('renewSerial', {serialId});
  const handleCompleteAudit = async (sessionId:number) => mutate('completeAudit', {sessionId});
  const handleReleaseSeat = async (seatId:number) => mutate('releaseSeat', {seatId});
  const handleToggleSeatMaintenance = async (seatId:number) => mutate('toggleSeatMaintenance', {seatId});
  const handleAddCopy = async (bookId:number, copy:BookCopy) => mutate('addCopy', {bookId,copy});
  const handleMoveBookToShelf = async (bookId:number, targetShelfCode:string) => mutate('moveBookToShelf', {bookId,targetShelfCode});
  const handlePlaceHold = async (bookId:number, memberId:number) => mutate('placeHold', {bookId,memberId});
  const handleToggleMemberStatus = async (memberId:number, status:MemberStatus) => mutate('toggleMemberStatus', {memberId,status});
  const handleCollectFine = async (fineId:number, mode:PaymentMode) => mutate('collectFine', {fineId,mode});
  const handleUpdatePOStatus = async (poId:number,status:PurchaseOrderStatus) => mutate('updatePOStatus', {poId,status});
  const handleCheckInSerialIssue = async (serialId:number,issueLabel:string) => mutate('checkInSerialIssue', {serialId,issueLabel});
  const handleUpdateMaintenanceStatus = async (ticketId:number,nextStatus:MaintenanceStatus) => mutate('updateMaintenanceStatus', {ticketId,nextStatus});
  const handleUpdateBookRequestStatus = async (requestId:number,status:BookRequestStatus) => mutate('updateBookRequestStatus', {requestId,status});
  const handleStartAuditSession = async (title:string,section:string) => mutate('startAuditSession', {title,section});
  const handleUpdateAuditItem = async (sessionId:number,accessionNo:string,auditStatus:AuditItemStatus) => mutate('updateAuditItem', {sessionId,accessionNo,auditStatus});
  const handleCheckInSeat = async (seatId:number,memberId:number) => mutate('checkInSeat', {seatId,memberId});
  const handleIssueBook = async (payload:any) => {await mutate('issueBook',payload); closeIssueFlow();};
  const handleReceivePOIntoCatalog = async (po:PurchaseOrder,targetShelfCode?:string) => {
    if(!books.some((book:Book)=>book.isbn && book.isbn.replace(/[-\s]/g,'')===po.isbn.replace(/[-\s]/g,''))){setCatalogBookDraft({...po,title:po.bookTitle,price:po.unitPrice,rackShelf:targetShelfCode});navigateModule('catalog');return;}
    return mutate('receivePO',{poId:po.id,targetShelfCode});
  };
  const handleFulfillHoldToIssue = async (reservation:Reservation) => mutate('fulfillHoldToIssue',{reservationId:reservation.id});
  const handleConvertRequestToPO = async (req:BookRequestRecord,details:any) => mutate('convertRequestToPO',{requestId:req.id,...details});
  const handleAccessDigital = async (id:number) => mutate('accessDigital',{id});
  const handleBrowseCatalogByRack = (filter:string) => {setCatalogRackFilter(filter);navigateModule('catalog');};
  const handleStartAuditForRack = async (section:string) => {await handleStartAuditSession(section,section);navigateModule('audit');};
  const handleResetDemoData = async () => {await reloadData();};
  async function downloadDatabaseBackup(){
    const bundle=await apiGet('/library/backup/export');
    const blob=new Blob([JSON.stringify(bundle,null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');
    a.href=url;a.download='school-world-library-backup-'+data.currentDate+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  async function refreshAfter<T>(action:()=>Promise<T>){const result=await action();await reloadData();return result;}


  const parentHref = hrefOneLayerAbove(window.location.href);
  if(!settings) return <div className={styles.shell}><div className={styles.loadingPanel} role="status"><a className={styles.breadcrumbLink} href={parentHref || '/'} target="_top">School World</a><p>{toastMsg || 'Loading library…'}</p></div></div>;
  if(opacViewOpen&&opacData)return <>
    <StudentOpacPortal schoolName={opacData.school?.schoolName||settings.libraryName} schoolCode={opacData.school?.schoolCode||settings.branchCode}
      activeSchoolId={opacData.activeSchoolId} books={opacData.books||[]} members={opacData.members||[]} circulations={opacData.circulations||[]}
      reservations={opacData.reservations||[]} fines={opacData.fines||[]} digitalResources={opacData.digitalResources||[]} settings={opacData.settings}
      identity={opacData.identity}
      onLookupAccount={async(query:string,signal?:AbortSignal)=>{
        if(!opacData.identity?.canLookupBorrowers||signal?.aborted)return;
        const q=query.trim().toLowerCase();
        const matches=members.filter((m:Member)=>[m.cardNo,m.name].some(v=>v?.toLowerCase()===q));
        if(matches.length!==1){opacLookupEpoch.current++;setOpacError(q?'Enter an exact, unique borrower card or name.':null);return;}
        opacSelectedMember.current=matches[0].id;
        await reloadOpac(signal);if(!signal?.aborted)setOpacError(null);
      }}
      onReplaceServerState={()=>void reloadOpac().catch((e:any)=>setOpacError(e.message))}
      onPlaceOpacHold={(payload:any)=>opacMutate('placeHold',payload)}
      onAccessDigital={(id:number)=>opacMutate('accessDigital',{id})}
      onExitOpac={()=>{opacLookupEpoch.current++;opacSelectedMember.current=null;if(opacRestricted)window.top?.location.assign('/');else setOpacViewOpen(false);}}
    />
    {(opacError||toastMsg)&&<div className={styles.toast} role="status">{opacError||toastMsg}</div>}
  </>;
  return (
    <div className={styles.shell}>
      {navOpen && <button type="button" className={styles.sidebarBackdrop} aria-label="Close library menu" onClick={() => setNavOpen(false)} />}
      <aside className={navOpen ? styles.sidebar : `${styles.sidebar} ${styles.sidebarCollapsed}`}>
        <LibrarySidebar />
      </aside>
      <main className={styles.mainInset}>
        <header className={styles.topBar}>
          <div className={styles.topLeft}>
            <button type="button" className={styles.sidebarToggleBtn} aria-label={navOpen ? 'Hide library menu' : 'Show library menu'} aria-expanded={navOpen} onClick={() => setNavOpen((open) => !open)}>
              <PanelLeft size={16} />
            </button>
            <div>
              <div className={styles.breadcrumbs}>
                <a className={styles.breadcrumbLink} href={parentHref || '/'} target="_top">School World</a>
                <ChevronRight size={13} />
                <button
                  type="button"
                  onClick={() => navigateModule('dashboard')}
                  style={{
                    border: 'none',
                    background: 'transparent',
                    padding: 0,
                    color: 'inherit',
                    font: 'inherit',
                    cursor: 'pointer',
                  }}
                >
                  Dashboard
                </button>
                <ChevronRight size={13} />
                <span>Library</span>
                <ChevronRight size={13} />
                <span className={styles.breadcrumbCurrent}>{MODULE_LABELS[activeModule]}</span>
              </div>
              <div className={styles.subDate}>{new Date((data.currentDate || TODAY_ISO)+'T12:00:00').toLocaleDateString('en-GB',{weekday:'short',day:'numeric',month:'short',year:'numeric'})}</div>
            </div>
          </div>
          <div className={styles.topRight} style={{display:'flex',alignItems:'center',gap:8,flexWrap:'wrap'}}>
            {settings.opacEnabled&&<button type="button" onClick={()=>void openOpac()} style={{display:'inline-flex',alignItems:'center',gap:6,height:30,padding:'0 11px',borderRadius:8,border:'1px solid #0369a1',backgroundColor:'#0284c7',color:'#ffffff',fontSize:12,fontWeight:600,cursor:'pointer'}}><Search size={13}/><span>Student OPAC</span></button>}
            <button
              type="button"
              onClick={() => navigateModule('walkthrough')}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                height: 30,
                padding: '0 11px',
                borderRadius: 8,
                border: activeModule === 'walkthrough' ? '1px solid #5b21b6' : '1px solid #c4b5fd',
                backgroundColor: activeModule === 'walkthrough' ? '#7c3aed' : '#f5f3ff',
                color: activeModule === 'walkthrough' ? '#ffffff' : '#6d28d9',
                fontSize: 12,
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              <PlayCircle size={14} />
              <span>Walkthrough &amp; PDF</span>
            </button>
          </div>
        </header>

        <div className={styles.pageContent}>
          {activeModule === 'dashboard' && (
            <DashboardModule
              books={books}
              members={members}
              circulations={circulations}
              reservations={reservations}
              fines={fines}
              seats={seats}
              purchaseOrders={purchaseOrders}
              serials={serials}
              settings={settings}
              onNavigate={navigateModule}
              onOpenQuickIssue={(bookId, memberId) => openIssueFlow(bookId, undefined, memberId)}
              onQuickReturn={(circulationId) => {
                handleReturnBook({
                  circulationId,
                  returnDate: TODAY_ISO,
                  condition: 'Good',
                  damageFine: 0,
                }).catch(()=>{});
              }}
            />
          )}

          {activeModule === 'catalog' && (
            <CatalogModule
              books={books}
              circulations={circulations}
              members={members}
              racks={racks}
              shelves={shelves}
              settings={settings}
              initialRackFilter={catalogRackFilter}
              initialBookDraft={catalogBookDraft}
              onBookDraftConsumed={()=>setCatalogBookDraft(null)}
              onClearInitialRackFilter={() => setCatalogRackFilter(undefined)}
              onCreateShelf={handleCreateShelf}
              onNavigateToRacks={() => navigateModule('racks')}
              onAddBook={handleAddBook}
              onPreviewBulkBooks={(payload:any)=>apiPost('/library/import-preview',payload)}
              onBulkAddBooks={(payload:any,previewRevision:number)=>mutate('addBulkBooks',payload,previewRevision)}
              canDeleteBook={data.capabilities?.canDeleteBook===true}
              onPreviewCatalogRecords={(payload:any)=>apiPost('/library/catalog/import-preview',payload)}
              onImportCatalogRecords={(payload:any,expectedRevision?:number)=>mutate('importCatalogRecords',payload,expectedRevision)}
              onUpdateBook={handleUpdateBook}
              onDeleteBook={handleDeleteBook}
              onAddCopy={handleAddCopy}
              onIssueBook={(bookId, accessionNo) => openIssueFlow(bookId, accessionNo, undefined)}
              onReserveBook={(bookId:number) => {setSelectedReserveBook(bookId);navigateModule('reservations');}}
              onNotify={showToast}
            />
          )}

          {activeModule === 'racks' && (
            <RacksAndShelvesModule
              racks={racks}
              shelves={shelves}
              books={books}
              onCreateRack={handleCreateRack}
              onCreateShelf={handleCreateShelf}
              onDeleteShelf={handleDeleteShelf}
              onMoveBookToShelf={handleMoveBookToShelf}
              onBrowseCatalogByRack={handleBrowseCatalogByRack}
              onStartAuditForRack={handleStartAuditForRack}
              onNotify={showToast}
            />
          )}

          {activeModule === 'circulation' && (
            <CirculationModule
              books={books}
              members={members}
              circulations={circulations}
              settings={settings}
              fines={fines}
              issueModalOpen={issueModalOpen}
              preselectedBookId={preselectedBookId}
              preselectedAccession={preselectedAccession}
              preselectedMemberId={preselectedMemberId}
              onOpenIssueModal={(bookId, accessionNo, memberId) =>
                openIssueFlow(bookId, accessionNo, memberId)
              }
              onCloseIssueModal={closeIssueFlow}
              onBulkIssueBooks={(payload:any)=>mutate('bulkIssueBooks',payload)}
              onDispatchOverdueAlerts={(circulationId?:number)=>refreshAfter(()=>apiPost('/library/alerts/dispatch-overdue',{circulationId}))}
              onIssueBook={handleIssueBook}
              onReturnBook={handleReturnBook}
              onSendReminder={(circulationId:number)=>mutate('sendReminder',{circulationId})}
              onRenewLoan={handleRenewLoan}
              onMarkLost={handleMarkLost}
              onNotify={showToast}
            />
          )}

          {activeModule === 'footfall' && <FootfallModule footfallLogs={footfallLogs} members={members}
            footfallPurposes={options.footfallPurposes||[]} footfallZones={options.footfallZones||[]}
            onCheckInOut={(payload:any)=>mutate('footfallCheckInOut',payload)} onMarkExit={(visitId:number)=>mutate('markFootfallExit',{visitId})} onNotify={showToast}/>}
          {activeModule === 'reservations' && (
            <ReservationsModule
              books={books}
              members={members}
              reservations={reservations}
              initialBookId={selectedReserveBook}
              onInitialBookConsumed={()=>setSelectedReserveBook(undefined)}
              settings={settings}
              onPlaceHold={handlePlaceHold}
              onMarkReady={handleMarkHoldReady}
              onFulfillToIssue={handleFulfillHoldToIssue}
              onCancelHold={handleCancelHold}
            />
          )}

          {activeModule === 'members' && (
            <MembersModule
              members={members}
              books={books}
              circulations={circulations}
              fines={fines}
              settings={settings}
              onCheckNoDues={(id:number)=>apiGet('/library/members/'+id+'/no-dues')}
              onAddMember={handleAddMember}
              onUpdateMember={handleUpdateMember}
              onToggleStatus={handleToggleMemberStatus}
              onIssueToMember={(memberId) => openIssueFlow(undefined, undefined, memberId)}
              onNotify={showToast}
            />
          )}

          {activeModule === 'fines' && (
            <FinesModule
              fines={fines}
              members={members}
              settings={settings} activeSchoolId={data.activeSchoolId}
              canCollectFines={data.capabilities?.canCollectFines===true} canWaiveFine={data.capabilities?.canWaiveFine===true}
              onReplaceServerState={()=>void reloadData()}
              onCollectPayment={handleCollectFine}
              onWaiveFine={handleWaiveFine}
              onAddManualFine={handleAddManualFine}
              onNotify={showToast}
            />
          )}

          {activeModule === 'acquisitions' && (
            <AcquisitionsModule
              vendors={vendors}
              purchaseOrders={purchaseOrders}
              shelves={shelves}
              onAddPO={handleAddPO}
              onUpdatePOStatus={handleUpdatePOStatus}
              onReceiveIntoCatalog={handleReceivePOIntoCatalog}
              onAddVendor={handleAddVendor}
            />
          )}

          {activeModule === 'requests' && (
            <BookRequestsModule
              requests={bookRequests}
              vendors={vendors}
              members={members}
              onAddRequest={handleAddBookRequest}
              onUpdateStatus={handleUpdateBookRequestStatus}
              onConvertRequestToPO={handleConvertRequestToPO}
              onNotify={showToast}
            />
          )}

          {activeModule === 'serials' && (
            <SerialsModule
              serials={serials}
              onCheckInIssue={handleCheckInSerialIssue}
              onRenewSerial={handleRenewSerial}
              onAddSerial={handleAddSerial}
            />
          )}

          {activeModule === 'digital' && (
            <DigitalLibraryModule
              resources={digitalResources}
              onNotify={showToast}
              onAccessResource={handleAccessDigital}
              onCloseResource={async()=>{}}
              onAddResource={handleAddDigital}
            />
          )}

          {activeModule === 'binding' && (
            <BindingRepairModule
              tickets={maintenanceTickets}
              books={books}
              onCreateTicket={handleCreateMaintenanceTicket}
              onUpdateTicketStatus={handleUpdateMaintenanceStatus}
              onNotify={showToast}
            />
          )}

          {activeModule === 'audit' && (
            <StockAuditModule
              books={books}
              sessions={auditSessions}
              racks={racks}
              shelves={shelves}
              onStartAuditSession={handleStartAuditSession}
              onUpdateAuditItem={handleUpdateAuditItem}
              onCompleteAudit={handleCompleteAudit}
            />
          )}

          {activeModule === 'reading-room' && (
            <ReadingRoomModule
              seats={seats}
              members={members}
              onCheckInSeat={handleCheckInSeat}
              onAddSeat={(payload:any)=>mutate('addSeat',payload)}
              onReleaseSeat={handleReleaseSeat}
              onToggleMaintenance={handleToggleSeatMaintenance}
            />
          )}

          {activeModule === 'reports' && (
            <ReportsModule
              books={books}
              members={members}
              circulations={circulations}
              fines={fines}
              reservations={reservations}
              vendors={vendors}
              purchaseOrders={purchaseOrders}
              serials={serials}
              digitalResources={digitalResources}
              seats={seats}
              auditSessions={auditSessions}
              activityLogs={activityLogs}
              settings={settings}
              onNotify={showToast}
            />
          )}

          {activeModule === 'settings' && (
            <SettingsModule
              settings={settingsWithTransfers} books={books} smsLogs={smsLogs}
              onPreviewAutoSms={(payload:any)=>apiPost('/library/alerts/preview-auto-sms',payload)}
              onRunAutoSms={(payload:any)=>refreshAfter(()=>apiPost('/library/alerts/run-auto-sms',payload))}
              onTestSms={(payload:any)=>apiPost('/library/alerts/test-gateway',payload)}
              onExportBackup={downloadDatabaseBackup}
              onPreviewBackup={(bundle:unknown)=>apiPost('/library/backup/preview',{bundle})}
              onRestoreBackup={(payload:any)=>mutate('restoreBackup',payload)}
              onLoadTransferTargets={()=>apiGet('/library/transfer-targets')}
              onTransferBook={(payload:any)=>mutate('transferBook',payload)}
              onSaveSettings={handleSaveSettings}
              onResetDemoData={handleResetDemoData}
              onLoadIntegration={()=>apiGet('/library/integration')}
              onSyncMembers={(source:string)=>mutate('syncMembers',{source})}
              onDownloadSchema={()=>apiGet('/library/schema-sql').then((response:any)=>{const blob=response instanceof Response?response.blob():Promise.resolve(new Blob([typeof response==='string'?response:JSON.stringify(response)],{type:'text/sql'}));return blob.then((file:Blob)=>{const url=URL.createObjectURL(file);const a=document.createElement('a');a.href=url;a.download='school-world-library-schema.sql';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);});})}
              onManageBranding={()=>openManagement('branding')}
              onManageSchools={()=>openManagement('schools')}
              onNotify={showToast}
            />
          )}
          {activeModule === 'rfid-hub' && <RfidHubModule
            books={books} members={members} circulations={circulations} fines={fines}
            auditSessions={auditSessions} settings={settings} gateLogs={gateLogs} activityLogs={activityLogs}
            onBindBookRfid={(bookId:number,accessionNo:string,rfidUid:string)=>mutate('bindBookRfid',{bookId,accessionNo,rfidUid})}
            onBindMemberRfid={(memberId:number,rfidCardUid:string)=>mutate('bindMemberRfid',{memberId,rfidCardUid})}
            onGateScan={(tagUid:string,gateName:string)=>mutate('checkGate',{tagUid,gateName}).then(result=>result.gateEntry)}
            onBulkVerifyAudit={(sessionId:number,accessionNos:string[],auditStatus:AuditItemStatus)=>mutate('bulkVerifyAudit',{sessionId,accessionNos,auditStatus})}
            onIssueBook={(payload:any)=>mutate('issueBook',{...payload,source:'rfid-kiosk'})}
            onReturnBook={(payload:any)=>handleReturnBook({...payload,source:'rfid-kiosk'})}
            onNotify={showToast}
          />}
          {activeModule === 'walkthrough' && <WalkthroughModule data={data} onNavigate={navigateModule} onNotify={showToast} />}
        </div>
      </main>

      {/* Prominent Hold Pickup Alert Modal when returning a reserved title */}
      {readyHoldAlert && (
        <div
          className={libStyles.backdrop}
          role="dialog"
          aria-modal="true"
          aria-label="Reserved Book Pickup Alert"
        >
          <div className={libStyles.modal} style={{ maxWidth: 460 }}>
            <div className={libStyles.modalHeader} style={{ backgroundColor: '#ecfdf5' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <BellRing size={17} style={{ color: '#059669' }} />
                <h2 className={libStyles.modalTitle} style={{ color: '#065f46' }}>
                  Reserved Book Ready for Pickup!
                </h2>
              </div>
              <button
                type="button"
                className={libStyles.modalCloseBtn}
                aria-label="Close hold alert"
                onClick={() => setReadyHoldAlert(null)}
              >
                <X size={15} />
              </button>
            </div>
            <div className={libStyles.modalBody}>
              <div
                style={{
                  padding: '10px 12px',
                  borderRadius: 8,
                  backgroundColor: '#f8fafc',
                  border: '1px solid #e2e8f0',
                  fontSize: 13,
                  lineHeight: 1.5,
                }}
              >
                <div style={{ fontWeight: 700, color: '#0f172a', marginBottom: 4 }}>
                  Hold {readyHoldAlert.holdNo} has been automatically promoted to READY.
                </div>
                <div>
                  <strong>Book:</strong> {readyHoldAlert.bookTitle} ({readyHoldAlert.accessionNo})
                </div>
                <div>
                  <strong>Notify Member:</strong> {readyHoldAlert.memberName}{' '}
                  {readyHoldAlert.memberCardNo ? `(${readyHoldAlert.memberCardNo})` : ''}
                </div>
                <div>
                  <strong>Hold Copy Until:</strong> {formatShortDate(readyHoldAlert.expiryDate)}
                </div>
              </div>
              <div style={{ fontSize: 12, color: '#64748b', marginTop: 10 }}>
                Do not shelve this copy back into open stacks — keep it on the Hold Pickup shelf until{' '}
                {formatShortDate(readyHoldAlert.expiryDate)}.
              </div>
            </div>
            <div className={libStyles.modalFooter}>
              <button
                type="button"
                className={`${libStyles.btn} ${libStyles.btnOutline}`}
                onClick={() => setReadyHoldAlert(null)}
              >
                Acknowledge
              </button>
              <button
                type="button"
                className={`${libStyles.btn} ${libStyles.btnPrimary}`}
                onClick={() => {
                  setReadyHoldAlert(null);
                  navigateModule('reservations');
                }}
              >
                Open Reservations &amp; Issue
              </button>
            </div>
          </div>
        </div>
      )}

      {toastMsg && (
        <div className={styles.toast} role="status" aria-live="polite">
          <FileText size={14} style={{ display: 'inline', marginRight: 6, verticalAlign: '-2px' }} />
          {toastMsg}
        </div>
      )}
    </div>
  );
}
