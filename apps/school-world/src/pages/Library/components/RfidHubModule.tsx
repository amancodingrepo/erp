import { FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  CreditCard,
  Radio,
  ShieldAlert,
  ShieldCheck,
  Usb,
  Volume2,
  VolumeX,
  Wifi,
} from 'lucide-react';
import {
  addDaysISO,
  AuditItemStatus,
  Book,
  BookCondition,
  CirculationRecord,
  FineRecord,
  formatINR,
  TODAY_ISO,
  LibrarySettings,
  Member,
  RfidGateLogEntry,
  StockAuditSession,
} from '../types';
import { getPillToneClass, GuideButton } from './ModuleShared';
import styles from './LibraryStyles.module.css';

interface RfidHubModuleProps {
  books: Book[];
  members: Member[];
  circulations: CirculationRecord[];
  fines: FineRecord[];
  auditSessions: StockAuditSession[];
  settings: LibrarySettings;
  gateLogs: RfidGateLogEntry[];
  activityLogs?: Array<any>;
  onIssueBook: (payload: {
    bookId: number;
    accessionNo: string;
    memberId: number;
    issueDate: string;
    dueDate: string;
    remarks?: string;
  }) => Promise<unknown>;
  onReturnBook: (payload: {
    circulationId: number;
    returnDate: string;
    condition: BookCondition;
    damageFine: number;
    remarks?: string;
  }) => Promise<unknown>;
  onBindBookRfid: (bookId: number, accessionNo: string, rfidUid: string) => Promise<unknown>;
  onBindMemberRfid: (memberId: number, rfidCardUid: string) => Promise<unknown>;
  onGateScan: (tagUid: string, gateName: string) => Promise<RfidGateLogEntry>;
  onBulkVerifyAudit: (sessionId: number, accessionNos: string[], status: AuditItemStatus) => Promise<unknown>;
  onNotify: (msg: string) => void;
}

function formatEventTime(value:string|undefined){
  if(!value)return '—';
  const date=new Date(value);return Number.isNaN(date.getTime())?value:date.toLocaleTimeString('en-GB',{timeZone:'Asia/Kolkata',hour:'2-digit',minute:'2-digit',second:'2-digit'});
}

type SerialPortLike = {
  open: (opts: { baudRate: number }) => Promise<void>;
  close: () => Promise<void>;
  readable?: ReadableStream<Uint8Array> | null;
};

function playScanBeep(kind: 'ok' | 'alarm') {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    if (kind === 'ok') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(880, ctx.currentTime);
      gain.gain.setValueAtTime(0.08, ctx.currentTime);
      osc.start();
      osc.stop(ctx.currentTime + 0.12);
    } else {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(320, ctx.currentTime);
      gain.gain.setValueAtTime(0.14, ctx.currentTime);
      osc.start();
      osc.stop(ctx.currentTime + 0.35);
    }
    window.setTimeout(() => void ctx.close(), 500);
  } catch {
    // Ignore audio context restrictions
  }
}

export function RfidHubModule({
  books,
  members,
  circulations,
  fines,
  auditSessions,
  settings,
  gateLogs,
  activityLogs = [],
  onIssueBook,
  onReturnBook,
  onBindBookRfid,
  onBindMemberRfid,
  onGateScan,
  onBulkVerifyAudit,
  onNotify,
}: RfidHubModuleProps) {
  const [tab, setTab] = useState<'kiosk' | 'gate' | 'enroll' | 'hardware'>('kiosk');
  const [soundEnabled, setSoundEnabled] = useState(true);

  // Web Serial Reader State
  const [serialConnected, setSerialConnected] = useState(false);
  const [lastSerialUid, setLastSerialUid] = useState<string>('');
  const serialPortRef = useRef<SerialPortLike | null>(null);
  const serialReaderRef = useRef<ReadableStreamDefaultReader<Uint8Array> | null>(null);
  const mounted = useRef(true);
  const serialEpoch = useRef(0);
  const connecting = useRef(false);
  const latestReaderHandler = useRef<(uid:string)=>void>(()=>{});
  const busyRef = useRef(false);
  const [busy,setBusy] = useState(false);
  const serialLast = useRef({uid:'',at:0});
  useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;serialEpoch.current+=1;const reader=serialReaderRef.current,port=serialPortRef.current;serialReaderRef.current=null;serialPortRef.current=null;void (async()=>{try{await reader?.cancel();}catch{}try{reader?.releaseLock();}catch{}try{await port?.close();}catch{}})();};},[]);
  async function saveAction(action:()=>Promise<unknown>) {
    if(busyRef.current){onNotify('Wait for the current library action to finish, then scan again.');return false;}
    busyRef.current=true;setBusy(true);
    try{await action();return true;}
    catch(error:any){if(soundEnabled)playScanBeep('alarm');if(mounted.current)onNotify(error?.message || 'The library action was not saved.');return false;}
    finally{busyRef.current=false;if(mounted.current)setBusy(false);}
  }

  // Kiosk State
  const [kioskMode, setKioskMode] = useState<'issue' | 'return'>('issue');
  const [memberScan, setMemberScan] = useState('');
  const [activeMemberId, setActiveMemberId] = useState<number | null>(null);
  const [bookScan, setBookScan] = useState('');
  const kioskHistory = activityLogs.filter(log=>log.source==='rfid-kiosk' || log.source==='RFID Kiosk').map(log=>({
    id:log.id,time:formatEventTime(log.timestamp || log.createdAt),action:log.action==='issueBook'?'Issued':log.action==='returnBook'?'Returned':log.action,
    accessionNo:log.accessionNo || '',title:log.bookTitle || '',memberName:log.memberName || '',rfidUid:log.tagUid || ''
  }));

  // Security Gate State
  const [gateName, setGateName] = useState('');
  const [gateInput, setGateInput] = useState('');

  // Enrollment & UHF Audit State
  const [enrollBookId, setEnrollBookId] = useState<number>(0);
  const [enrollAccNo, setEnrollAccNo] = useState<string>('');
  const [enrollBookUid, setEnrollBookUid] = useState('');

  const [enrollMemberId, setEnrollMemberId] = useState<number>(0);
  const [enrollMemberUid, setEnrollMemberUid] = useState('');

  const [auditSessionId, setAuditSessionId] = useState<number>(0);
  const [uhfBatchInput, setUhfBatchInput] = useState('');
  const [uhfResult, setUhfResult] = useState<{
    matched: number;
    unmatched: string[];
  } | null>(null);

  const today = TODAY_ISO;

  const totalTaggedCopies = useMemo(
    () => books.reduce((s, b) => s + b.copies.filter((c) => Boolean(c.rfidUid)).length, 0),
    [books]
  );
  const totalCopies = useMemo(
    () => books.reduce((s, b) => s + b.copies.length, 0),
    [books]
  );
  const taggedMembersCount = useMemo(
    () => members.filter((m) => Boolean(m.rfidCardUid)).length,
    [members]
  );
  const alarmCount = useMemo(
    () => gateLogs.filter((l) => l.verdict === 'ALARM').length,
    [gateLogs]
  );

  const activeMember = members.find((m) => m.id === activeMemberId) ?? null;
  const activeMemberLoans = activeMember
    ? circulations.filter(
        (c) => c.memberId === activeMember.id && (c.status === 'Issued' || c.status === 'Overdue')
      ).length
    : 0;
  const activeMemberFines = activeMember
    ? fines
        .filter((f) => f.memberId === activeMember.id && f.status === 'Unpaid')
        .reduce((s, f) => s + f.amount, 0)
    : 0;

  const enrollBook = books.find((b) => b.id === enrollBookId) ?? null;

  const handleIncomingReaderUid = (rawUid: string) => {
    const uid = rawUid.trim();
    if (!uid) return;
    const now=Date.now();
    if(serialLast.current.uid===uid && now-serialLast.current.at<1000)return;
    serialLast.current={uid,at:now};
    setLastSerialUid(uid);

    if (tab === 'gate') {
      void triggerGateCheck(uid);
      return;
    }
    if (tab === 'enroll') {
      if (document.activeElement?.getAttribute('data-rfid-target') === 'member') {
        setEnrollMemberUid(uid);
      } else {
        setEnrollBookUid(uid);
      }
      if (soundEnabled) playScanBeep('ok');
      onNotify(`RFID Reader captured UID: ${uid}`);
      return;
    }

    // Kiosk mode: auto-detect member card vs book tag
    const matchedMem = members.find(
      (m) =>
        m.rfidCardUid?.toLowerCase() === uid.toLowerCase() ||
        m.cardNo.toLowerCase() === uid.toLowerCase()
    );
    if (matchedMem) {
      setActiveMemberId(matchedMem.id);
      setMemberScan(uid);
      if (soundEnabled) playScanBeep('ok');
      onNotify(`RFID Member Loaded: ${matchedMem.name} (${matchedMem.cardNo})`);
      return;
    }
    void processKioskBookTap(uid);
  };

  latestReaderHandler.current = handleIncomingReaderUid;
  const closeReader = async (notify=false) => {
    serialEpoch.current += 1;
    const reader=serialReaderRef.current,port=serialPortRef.current;
    serialReaderRef.current=null;serialPortRef.current=null;
    try{await reader?.cancel();}catch{}
    try{reader?.releaseLock();}catch{}
    try{await port?.close();}catch{}
    if(mounted.current)setSerialConnected(false);
    if(notify&&mounted.current)onNotify('Disconnected USB/Serial RFID Reader');
  };
  const connectWebSerial = async () => {
    if(connecting.current||serialPortRef.current)return;
    const nav=navigator as unknown as {serial?:{requestPort:()=>Promise<SerialPortLike>}};
    if(!nav.serial){onNotify('Web Serial is unavailable in this browser. Use a keyboard-wedge reader or enter the saved code manually.');return;}
    connecting.current=true;
    const epoch=++serialEpoch.current;
    let port:SerialPortLike|null=null,reader:ReadableStreamDefaultReader<Uint8Array>|null=null;
    try{
      port=await nav.serial.requestPort();
      if(!mounted.current||epoch!==serialEpoch.current)return;
      await port.open({baudRate:9600});
      if(!mounted.current||epoch!==serialEpoch.current){try{await port.close();}catch{}return;}
      if(!port.readable)throw new Error('This reader does not expose a readable serial stream.');
      serialPortRef.current=port;reader=port.readable.getReader();serialReaderRef.current=reader;
      setSerialConnected(true);onNotify('Connected to selected USB/Serial reader (9600 baud).');
      const decoder=new TextDecoder();let buffer='';
      while(mounted.current&&epoch===serialEpoch.current){
        const next=await reader.read();if(next.done)break;
        buffer+=decoder.decode(next.value,{stream:true});
        if(buffer.length>10000)throw new Error('Reader data exceeded the supported scan length.');
        const lines=buffer.split(/[\r\n]+/);buffer=lines.pop()||'';
        for(const line of lines){if(line.trim()&&mounted.current&&epoch===serialEpoch.current)latestReaderHandler.current(line.trim());}
      }
    }catch(error:any){if(mounted.current&&epoch===serialEpoch.current)onNotify(error?.name==='NotFoundError'?'No serial reader selected.':error?.message||'Unable to read the selected device.');}
    finally{
      connecting.current=false;
      try{await reader?.cancel();}catch{}try{reader?.releaseLock();}catch{}try{await port?.close();}catch{}
      if(serialPortRef.current===port){serialPortRef.current=null;serialReaderRef.current=null;if(mounted.current)setSerialConnected(false);}
    }
  };
  const disconnectWebSerial = () => closeReader(true);

  const handleMemberLookup = (e: FormEvent) => {
    e.preventDefault();
    const q = memberScan.trim().toLowerCase();
    if (!q) return;
    const exact=members.filter(m=>m.rfidCardUid?.toLowerCase()===q||m.cardNo.toLowerCase()===q);
    const named=members.filter(m=>m.name.toLowerCase()===q);
    const candidates=exact.length?exact:named;
    if(candidates.length>1){onNotify('More than one member matches. Use the exact saved card number.');return;}
    const found=candidates[0];
    if (!found) {
      if (soundEnabled) playScanBeep('alarm');
      onNotify(`No member matched RFID/Card "${memberScan.trim()}"`);
      return;
    }
    setActiveMemberId(found.id);
    if (soundEnabled) playScanBeep('ok');
    onNotify(`Selected ${found.name} (${found.cardNo})`);
  };

  const processKioskBookTap = async (rawCode: string) => {
    const code=rawCode.trim().toLowerCase();if(!code)return;
    let book:Book|undefined,accessionNo='';
    for(const candidate of books){const copy=candidate.copies.find(c=>[c.rfidUid,c.barcode,c.accessionNo].some(v=>v?.toLowerCase()===code));if(copy){book=candidate;accessionNo=copy.accessionNo;break;}}
    if(!book||!accessionNo){onNotify('No saved book copy matches this code.');if(soundEnabled)playScanBeep('alarm');return;}
    if(kioskMode==='return'){
      const loan=circulations.find(c=>c.bookId===book!.id&&c.accessionNo===accessionNo&&['Issued','Overdue'].includes(c.status));
      if(!loan){onNotify('This copy has no active loan to return.');return;}
      const saved=await saveAction(()=>onReturnBook({circulationId:loan.id,returnDate:today,condition:'Good',damageFine:0,remarks:'RFID Kiosk Return'}));
      if(saved&&mounted.current){if(soundEnabled)playScanBeep('ok');setBookScan('');}return;
    }
    if(!activeMember){onNotify('Select or scan a member before issuing a book.');return;}
    const rule=settings.policies[activeMember.type];if(!rule){onNotify('Save a borrowing policy for this member type first.');return;}
    const saved=await saveAction(()=>onIssueBook({bookId:book!.id,accessionNo,memberId:activeMember.id,issueDate:today,dueDate:addDaysISO(today,rule.loanDays),remarks:'RFID Kiosk Issue'}));
    if(saved&&mounted.current){if(soundEnabled)playScanBeep('ok');setBookScan('');}
  };

  const triggerGateCheck = async (tagUid: string) => {
    const clean=tagUid.trim();if(!clean)return;
    if(!gateName.trim()){onNotify('Enter the gate name before recording a check.');return;}
    await saveAction(async()=>{const entry=await onGateScan(clean,gateName.trim());if(mounted.current){if(soundEnabled)playScanBeep(entry.verdict==='AUTHORIZED'?'ok':'alarm');setGateInput('');}});
  };
  const handleSaveBookRfid = async (e:FormEvent) => {
    e.preventDefault();if(!enrollBook||!enrollAccNo||!enrollBookUid.trim())return;
    if(await saveAction(()=>onBindBookRfid(enrollBook.id,enrollAccNo,enrollBookUid.trim()))){if(mounted.current)setEnrollBookUid('');if(soundEnabled)playScanBeep('ok');}
  };
  const handleSaveMemberRfid = async (e:FormEvent) => {
    e.preventDefault();if(!enrollMemberId||!enrollMemberUid.trim())return;
    if(await saveAction(()=>onBindMemberRfid(enrollMemberId,enrollMemberUid.trim()))){if(mounted.current)setEnrollMemberUid('');if(soundEnabled)playScanBeep('ok');}
  };
  const handleRunUhfAuditSweep = async (e:FormEvent) => {
    e.preventDefault();const target=auditSessions.find(s=>s.id===auditSessionId&&s.status==='In Progress');
    if(!target){onNotify('Select an active Stock Audit session first.');return;}
    const tokens=[...new Set(uhfBatchInput.split(/[\s,;]+/).map(t=>t.trim().toLowerCase()).filter(Boolean))];if(!tokens.length)return;
    const found=new Set<string>(),unmatched:string[]=[];
    for(const token of tokens){let accession:string|undefined;for(const b of books){const copy=b.copies.find(c=>[c.rfidUid,c.accessionNo,c.barcode].some(v=>v?.toLowerCase()===token));if(copy){accession=copy.accessionNo;break;}}if(accession&&target.items.some(i=>i.accessionNo===accession))found.add(accession);else unmatched.push(token);}
    if(!found.size){onNotify('No scanned copies belong to this audit session.');return;}
    if(await saveAction(()=>onBulkVerifyAudit(target.id,[...found],'Verified'))){if(mounted.current)setUhfResult({matched:found.size,unmatched});if(soundEnabled)playScanBeep('ok');}
  };

  return (
    <div className={styles.modulePage}>
      <div className={styles.topHeaderRow}>
        <div className={styles.pageHeadingGroup}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <h1 className={styles.pageTitle}>RFID Smart Desk &amp; EAS Security Gate</h1>
            <GuideButton
              title="RFID Smart Desk & Security Gate Guide"
              steps={[
                'Plug in any USB HID RFID reader (keyboard-wedge) OR click Connect USB/Serial Reader (Web Serial API).',
                'Select or scan a saved member card, then a registered copy to commit Issue/Return to the database.',
                'Gate checks compare saved loan status and log a software verdict; this interface does not write a physical EAS security bit.',
                'UHF Audit Sweep: paste or stream handheld RFID scans to verify dozens of shelf copies in one click.',
              ]}
            />
          </div>
          <p className={styles.pageSub}>
            HF 13.56MHz / UHF RFID issue-return kiosk, database-backed exit gate monitor, tag pairing &amp; bulk shelf audit
          </p>
        </div>

        <div className={styles.actionsWrap}>
          <button
            type="button"
            className={`${styles.btn} ${styles.btnOutline}`}
            onClick={() => setSoundEnabled((s) => !s)}
          >
            {soundEnabled ? <Volume2 size={14} /> : <VolumeX size={14} />}
            <span>{soundEnabled ? 'Scan Sound On' : 'Sound Muted'}</span>
          </button>

          {serialConnected ? (
            <button
              type="button"
              className={`${styles.btn} ${styles.btnOutline}`}
              onClick={() => void disconnectWebSerial()}
            >
              <Usb size={14} />
              <span>Reader Connected · Disconnect</span>
            </button>
          ) : (
            <button
              type="button"
              className={`${styles.btn} ${styles.btnPrimary}`}
              onClick={() => void connectWebSerial()}
            >
              <Usb size={14} />
              <span>Connect USB/Serial RFID</span>
            </button>
          )}
        </div>
      </div>

      {/* KPI Strip */}
      <div className="row g-2">
        <div className="col-6 col-xl-3">
          <div className={styles.kpiCard}>
            <div className={styles.kpiLabel}>RFID Tagged Books</div>
            <div className={styles.kpiValue} style={{ color: '#1e2978' }}>
              {totalTaggedCopies} / {totalCopies}
            </div>
            <div className={styles.kpiMeta}>Physical copies paired with RFID UID</div>
          </div>
        </div>
        <div className="col-6 col-xl-3">
          <div className={styles.kpiCard}>
            <div className={styles.kpiLabel}>Smart Card Members</div>
            <div className={styles.kpiValue} style={{ color: '#059669' }}>
              {taggedMembersCount} / {members.length}
            </div>
            <div className={styles.kpiMeta}>Student &amp; faculty contactless ID cards</div>
          </div>
        </div>
        <div className="col-6 col-xl-3">
          <div className={styles.kpiCard}>
            <div className={styles.kpiLabel}>Reader Interface</div>
            <div className={styles.kpiValue} style={{ color: '#4f46e5', fontSize: 18 }}>
              {serialConnected ? 'Web Serial Live' : 'Manual / HID Input'}
            </div>
            <div className={styles.kpiMeta}>
              {lastSerialUid ? `Last UID: ${lastSerialUid}` : 'Reader connection is not verified'}
            </div>
          </div>
        </div>
        <div className="col-6 col-xl-3">
          <div className={styles.kpiCard}>
            <div className={styles.kpiLabel}>EAS Gate Alarms</div>
            <div
              className={styles.kpiValue}
              style={{ color: alarmCount > 0 ? '#dc2626' : '#16a34a' }}
            >
              {alarmCount}
            </div>
            <div className={styles.kpiMeta}>{gateLogs.length} total pedestal gate checks</div>
          </div>
        </div>
      </div>

      {/* Sub-navigation Tabs */}
      <div className={styles.tableCard}>
        <div className={styles.viewToggleBar}>
          <div className={styles.segmented}>
            <button
              type="button"
              className={`${styles.tabBtn} ${tab === 'kiosk' ? styles.tabBtnActive : ''}`}
              onClick={() => setTab('kiosk')}
            >
              <Radio size={13} />
              <span>Rapid RFID Kiosk</span>
            </button>
            <button
              type="button"
              className={`${styles.tabBtn} ${tab === 'gate' ? styles.tabBtnActive : ''}`}
              onClick={() => setTab('gate')}
            >
              <ShieldAlert size={13} />
              <span>EAS Security Gate ({gateLogs.length})</span>
            </button>
            <button
              type="button"
              className={`${styles.tabBtn} ${tab === 'enroll' ? styles.tabBtnActive : ''}`}
              onClick={() => setTab('enroll')}
            >
              <CreditCard size={13} />
              <span>Tag Pairing &amp; UHF Audit</span>
            </button>
            <button
              type="button"
              className={`${styles.tabBtn} ${tab === 'hardware' ? styles.tabBtnActive : ''}`}
              onClick={() => setTab('hardware')}
            >
              <Wifi size={13} />
              <span>Hardware Integration Guide</span>
            </button>
          </div>
        </div>

        <div style={{ padding: 14 }}>
          {tab === 'kiosk' && (
            <div className="row g-3">
              <div className="col-12 col-lg-5">
                <div className={styles.cardBox}>
                  <div className={styles.cardBoxHeader}>
                    <h2 className={styles.cardBoxTitle}>1. Member Smart Card Tap</h2>
                    <div className={styles.segmented}>
                      <button
                        type="button"
                        className={`${styles.tabBtn} ${kioskMode === 'issue' ? styles.tabBtnActive : ''}`}
                        style={{ height: 24, fontSize: 11 }}
                        onClick={() => setKioskMode('issue')}
                      >
                        Auto-Issue
                      </button>
                      <button
                        type="button"
                        className={`${styles.tabBtn} ${kioskMode === 'return' ? styles.tabBtnActive : ''}`}
                        style={{ height: 24, fontSize: 11 }}
                        onClick={() => setKioskMode('return')}
                      >
                        Auto-Return
                      </button>
                    </div>
                  </div>
                  <div className={styles.cardBoxBody}>
                    <form onSubmit={handleMemberLookup} className="d-flex gap-2 mb-2">
                      <input
                        className={styles.input}
                        value={memberScan}
                        onChange={(e) => setMemberScan(e.target.value)}
                        placeholder="Tap Smart Card (e.g. RF-MEM-001 or MEM-2026-001)"
                      />
                      <button disabled={busy} type="submit" className={`${styles.btn} ${styles.btnOutline}`}>
                        Load
                      </button>
                    </form>

                    {/* Quick Test Member Chips */}
                    <div className="d-flex flex-wrap gap-1 mb-3">
                      {members.slice(0, 3).map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          className={`${styles.btn} ${
                            activeMember?.id === m.id ? styles.btnPrimary : styles.btnOutline
                          } ${styles.btnSm}`}
                          onClick={() => {
                            setActiveMemberId(m.id);
                            setMemberScan(m.rfidCardUid || m.cardNo);
                            if (soundEnabled) playScanBeep('ok');
                          }}
                        >
                          <CreditCard size={12} />
                          <span>{m.rfidCardUid || m.cardNo}</span>
                        </button>
                      ))}
                    </div>

                    {activeMember ? (
                      <div
                        style={{
                          padding: 10,
                          borderRadius: 8,
                          backgroundColor: '#f8fafc',
                          border: '1px solid #e2e8f0',
                          fontSize: 12.5,
                        }}
                      >
                        <div className="d-flex justify-content-between align-items-center mb-1">
                          <strong>{activeMember.name}</strong>
                          <span
                            className={getPillToneClass(
                              activeMember.status === 'Active' ? 'green' : 'red'
                            )}
                          >
                            {activeMember.status}
                          </span>
                        </div>
                        <div className={styles.cellSub}>
                          {activeMember.cardNo} · {activeMember.type} · RFID:{' '}
                          <code>{activeMember.rfidCardUid || 'Not Paired'}</code>
                        </div>
                        <div className="d-flex gap-3 mt-2" style={{ fontSize: 12 }}>
                          <span>
                            Quota:{' '}
                            <strong>
                              {activeMemberLoans}/{settings.policies[activeMember.type].maxBooks}
                            </strong>
                          </span>
                          <span>
                            Unpaid Fines: <strong>{formatINR(activeMemberFines)}</strong>
                          </span>
                        </div>
                      </div>
                    ) : (
                      <div className={styles.cellSub}>Tap a member smart card to begin issuing.</div>
                    )}

                    <hr style={{ margin: '14px 0', borderColor: '#e2e8f0' }} />

                    <label className={styles.fieldLabel}>
                      2. Tap Book RFID Tag ({kioskMode === 'issue' ? 'Save Issue' : 'Save Return'})
                    </label>
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        void processKioskBookTap(bookScan);
                      }}
                      className="d-flex gap-2 mb-2"
                    >
                      <input
                        className={styles.input}
                        value={bookScan}
                        onChange={(e) => setBookScan(e.target.value)}
                        placeholder="Scan or enter a saved book tag or accession"
                      />
                      <button disabled={busy} type="submit" className={`${styles.btn} ${styles.btnPrimary}`}>
                        <ArrowLeftRight size={14} />
                        <span>{kioskMode === 'issue' ? 'Issue' : 'Return'}</span>
                      </button>
                    </form>
                    <div className="d-flex flex-wrap gap-1">
                      
                      
                    </div>
                  </div>
                </div>
              </div>

              <div className="col-12 col-lg-7">
                <div className={styles.cardBox} style={{ height: '100%' }}>
                  <div className={styles.cardBoxHeader}>
                    <h2 className={styles.cardBoxTitle}>Live RFID Kiosk Activity</h2>
                    <span className={styles.cellSub}>Saved database issue/return activity</span>
                  </div>
                  <div className={styles.tableWrap}>
                    <table className={styles.table}>
                      <thead>
                        <tr>
                          <th>Time</th>
                          <th>RFID / Copy</th>
                          <th>Member</th>
                          <th>Saved Library Action</th>
                        </tr>
                      </thead>
                      <tbody>
                        {kioskHistory.map((h) => (
                          <tr key={h.id}>
                            <td className={styles.tabNums}>{h.time}</td>
                            <td>
                              <div className={styles.cellPrimary}>{h.title}</div>
                              <div className={styles.cellSub}>
                                {h.accessionNo} · <code>{h.rfidUid}</code>
                              </div>
                            </td>
                            <td>{h.memberName}</td>
                            <td>
                              <span
                                className={getPillToneClass(
                                  h.action === 'Blocked'
                                    ? 'red'
                                    : h.action.startsWith('Issued')
                                      ? 'green'
                                      : 'indigo'
                                )}
                              >
                                {h.action}
                              </span>
                            </td>
                          </tr>
                        ))}
                        {kioskHistory.length === 0 && (
                          <tr>
                            <td colSpan={4} className={styles.emptyRow}>
                              Select or scan a saved member and copy on the left to record Issue/Return.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </div>
          )}

          {tab === 'gate' && (
            <div className="row g-3">
              <div className="col-12">
                <div className="d-flex flex-wrap align-items-end justify-content-between gap-2 mb-3">
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      void triggerGateCheck(gateInput);
                    }}
                    className="d-flex flex-wrap align-items-end gap-2"
                    style={{ flex: '1 1 520px' }}
                  >
                    <div style={{ minWidth: 180 }}>
                      <label className={styles.fieldLabel}>Pedestal Gate Name</label>
                      <input
                        className={styles.input}
                        required
                        value={gateName}
                        onChange={(e) => setGateName(e.target.value)}
                      />
                    </div>
                    <div style={{ flex: '1 1 240px' }}>
                      <label className={styles.fieldLabel}>Live Gate Antenna Read (RFID UID)</label>
                      <input
                        className={styles.input}
                        value={gateInput}
                        onChange={(e) => setGateInput(e.target.value)}
                        placeholder="Scan or enter the tag passing the gate"
                      />
                    </div>
                    <button disabled={busy} type="submit" className={`${styles.btn} ${styles.btnPrimary}`}>
                      <ShieldCheck size={14} />
                      <span>Verify Gate Pass</span>
                    </button>
                  </form>

                  <div className="d-flex gap-2 flex-wrap">
                    
                    
                  </div>
                </div>

                <div className={styles.tableWrap}>
                  <table className={styles.table}>
                    <thead>
                      <tr>
                        <th>Timestamp</th>
                        <th>Gate</th>
                        <th>Tag UID / Accession</th>
                        <th>Book Title</th>
                        <th>Copy Status</th>
                        <th>Security Verdict</th>
                      </tr>
                    </thead>
                    <tbody>
                      {gateLogs.map((log) => (
                        <tr key={log.id}>
                          <td className={styles.tabNums}>{formatEventTime(log.timestamp)}</td>
                          <td>{log.gateName}</td>
                          <td>
                            <div className={styles.tabNums}>{log.tagUid}</div>
                            {log.accessionNo && (
                              <div className={styles.cellSub}>
                                {log.accessionNo} · {log.rackLocation}
                              </div>
                            )}
                          </td>
                          <td>{log.bookTitle ?? 'Unknown Item'}</td>
                          <td>{log.copyStatus}</td>
                          <td>
                            <span
                              className={getPillToneClass(
                                log.verdict === 'AUTHORIZED'
                                  ? 'green'
                                  : log.verdict === 'ALARM'
                                    ? 'red'
                                    : 'amber'
                              )}
                            >
                              {log.verdict === 'AUTHORIZED'
                                ? 'AUTHORIZED EXIT'
                                : log.verdict === 'ALARM'
                                  ? 'UNISSUED: CHECK REQUIRED'
                                  : 'UNKNOWN TAG'}
                            </span>
                          </td>
                        </tr>
                      ))}
                      {gateLogs.length === 0 && (
                        <tr>
                          <td colSpan={6} className={styles.emptyRow}>
                            No saved gate events yet. Enter or scan a registered tag and record a gate check.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {tab === 'enroll' && (
            <div className="row g-3">
              <div className="col-12 col-lg-6">
                <div className={styles.cardBox}>
                  <div className={styles.cardBoxHeader}>
                    <h2 className={styles.cardBoxTitle}>
                      <BookOpen size={14} style={{ marginRight: 6, verticalAlign: '-2px' }} />
                      Pair RFID Tag to Book Copy
                    </h2>
                  </div>
                  <form className={styles.cardBoxBody} onSubmit={handleSaveBookRfid}>
                    <div className="row g-2">
                      <div className="col-12">
                        <label className={styles.fieldLabel}>Select Book Title</label>
                        <select
                          className={styles.select}
                          value={enrollBook?.id ?? 0}
                          onChange={(e) => {
                            const bid = Number(e.target.value);
                            setEnrollBookId(bid);
                            const bk = books.find((b) => b.id === bid);
                            setEnrollAccNo('');
                          }}
                        >
                          <option value={0}>Select a book</option>
                          {books.map((b) => (
                            <option key={b.id} value={b.id}>
                              {b.title} ({b.copies.length} copies)
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="col-12 col-sm-5">
                        <label className={styles.fieldLabel}>Copy Accession #</label>
                        <select
                          className={styles.select}
                          value={enrollAccNo}
                          onChange={(e) => setEnrollAccNo(e.target.value)}
                        >
                          <option value="">Select a copy</option>
                          {(enrollBook?.copies ?? []).map((cp) => (
                            <option key={cp.accessionNo} value={cp.accessionNo}>
                              {cp.accessionNo} {cp.rfidUid ? `(${cp.rfidUid})` : '(Untagged)'}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="col-12 col-sm-7">
                        <label className={styles.fieldLabel}>Tap / Enter RFID Tag UID *</label>
                        <input
                          className={styles.input}
                          value={enrollBookUid}
                          onChange={(e) => setEnrollBookUid(e.target.value)}
                          placeholder="e.g. E28011700000020A1012"
                          required
                        />
                      </div>
                    </div>
                    <button disabled={busy} type="submit" className={`${styles.btn} ${styles.btnPrimary} mt-3`}>
                      Save Book RFID Tag
                    </button>
                  </form>
                </div>
              </div>

              <div className="col-12 col-lg-6">
                <div className={styles.cardBox}>
                  <div className={styles.cardBoxHeader}>
                    <h2 className={styles.cardBoxTitle}>
                      <CreditCard size={14} style={{ marginRight: 6, verticalAlign: '-2px' }} />
                      Pair RFID Smart Card to Member
                    </h2>
                  </div>
                  <form className={styles.cardBoxBody} onSubmit={handleSaveMemberRfid}>
                    <div className="row g-2">
                      <div className="col-12">
                        <label className={styles.fieldLabel}>Select Library Member</label>
                        <select
                          className={styles.select}
                          value={enrollMemberId}
                          onChange={(e) => setEnrollMemberId(Number(e.target.value))}
                        >
                          <option value={0}>Select a member</option>
                          {members.map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.cardNo} — {m.name}{' '}
                              {m.rfidCardUid ? `[${m.rfidCardUid}]` : '[No RFID Card]'}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="col-12">
                        <label className={styles.fieldLabel}>Tap / Enter Smart Card UID *</label>
                        <input
                          className={styles.input}
                          data-rfid-target="member"
                          value={enrollMemberUid}
                          onChange={(e) => setEnrollMemberUid(e.target.value)}
                          placeholder="e.g. RF-MEM-009"
                          required
                        />
                      </div>
                    </div>
                    <button disabled={busy} type="submit" className={`${styles.btn} ${styles.btnPrimary} mt-3`}>
                      Bind Member Smart Card
                    </button>
                  </form>
                </div>
              </div>

              <div className="col-12">
                <div className={styles.cardBox}>
                  <div className={styles.cardBoxHeader}>
                    <h2 className={styles.cardBoxTitle}>
                      <ClipboardCheck size={14} style={{ marginRight: 6, verticalAlign: '-2px' }} />
                      UHF Handheld Bulk Shelf Audit Sweep
                    </h2>
                    <span className={styles.cellSub}>
                      Verify scanned copies that belong to the selected audit session
                    </span>
                  </div>
                  <form className={styles.cardBoxBody} onSubmit={handleRunUhfAuditSweep}>
                    <div className="row g-2 align-items-end">
                      <div className="col-12 col-md-4">
                        <label className={styles.fieldLabel}>Target Stock Audit Session</label>
                        <select
                          className={styles.select}
                          value={auditSessionId}
                          onChange={(e) => setAuditSessionId(Number(e.target.value))}
                        >
                          <option value={0}>Select an active audit</option>
                          {auditSessions.filter(s=>s.status==='In Progress').map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.auditCode} — {s.title} ({s.status})
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="col-12 col-md-8">
                        <label className={styles.fieldLabel}>
                          RFID UIDs / Accession Numbers (newline or comma separated)
                        </label>
                        <textarea
                          className={styles.input}
                          style={{ height: 68, paddingTop: 6 }}
                          value={uhfBatchInput}
                          onChange={(e) => setUhfBatchInput(e.target.value)}
                          placeholder="Paste scanned RFID UIDs or saved accession numbers"
                        />
                      </div>
                    </div>
                    <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mt-2">
                      
                      <button disabled={busy} type="submit" className={`${styles.btn} ${styles.btnPrimary}`}>
                        Reconcile &amp; Mark Verified
                      </button>
                    </div>
                    {uhfResult && (
                      <div
                        style={{
                          marginTop: 10,
                          padding: '8px 12px',
                          borderRadius: 8,
                          backgroundColor: '#f0fdf4',
                          border: '1px solid #bbf7d0',
                          fontSize: 12.5,
                        }}
                      >
                        <strong>Audit Sweep Complete:</strong> Verified{' '}
                        <strong>{uhfResult.matched}</strong> copy(s) in active session.
                        {uhfResult.unmatched.length > 0 && (
                          <span style={{ color: '#b45309', marginLeft: 8 }}>
                            ({uhfResult.unmatched.length} tag(s) not in this audit scope:{' '}
                            {uhfResult.unmatched.slice(0, 5).join(', ')})
                          </span>
                        )}
                      </div>
                    )}
                  </form>
                </div>
              </div>
            </div>
          )}

          {tab === 'hardware' && (
            <div className="row g-3" style={{ fontSize: 13 }}>
              <div className="col-12 col-md-6">
                <div className={styles.cardBox}>
                  <div className={styles.cardBoxHeader}>
                    <h3 className={styles.cardBoxTitle}>Recommended School / College RFID Hardware</h3>
                  </div>
                  <div className={styles.cardBoxBody}>
                    <ul style={{ paddingLeft: 18, margin: 0, display: 'flex', flexDirection: 'column', gap: 8 }}>
                      <li>
                        <strong>Book Tags:</strong> HF 13.56MHz ISO-15693 (Library standard, reliable
                        EAS anti-theft bit, 50×50mm inside-cover adhesive tag) OR UHF Gen2 (best for
                        fast whole-shelf audit).
                      </li>
                      <li>
                        <strong>Desk Reader/Writer Pad:</strong> USB HID Keyboard-Wedge or USB-Serial
                        desktop pad placed beside the Circulation PC.
                      </li>
                      <li>
                        <strong>Student Smart Cards:</strong> 13.56MHz MIFARE Classic / DESFire ID
                        cards paired once in <em>Tag Pairing</em>.
                      </li>
                      <li>
                        <strong>Security Exit Gate:</strong> Single/Dual-aisle HF/UHF EAS pedestal at
                        library exit door connected via TCP/Serial bridge.
                      </li>
                    </ul>
                  </div>
                </div>
              </div>
              <div className="col-12 col-md-6">
                <div className={styles.cardBox}>
                  <div className={styles.cardBoxHeader}>
                    <h3 className={styles.cardBoxTitle}>Reader Connection Options</h3>
                  </div>
                  <div className={styles.cardBoxBody}>
                    <ul style={{ paddingLeft: 18, margin: 0, display: 'flex', flexDirection: 'column', gap: 8 }}>
                      <li>
                        <strong>1. Plug-and-Play USB Keyboard-Wedge:</strong> Click any scan box in
                        Circulation or RFID Kiosk and tap a card/book — enters the saved UID and Enter into the focused scan input.
                      </li>
                      <li>
                        <strong>2. Direct Browser Web Serial:</strong> Click{' '}
                        <em>Connect USB/Serial RFID</em> above in Chrome/Edge to stream serial COM
                        reads from the selected compatible device.
                      </li>
                      <li>
                        <strong>3. TCP / EAS Gate Bridge API:</strong> The authenticated Library action records a software gate verdict. A physical gate bridge and EAS write acknowledgement are not configured by this page.
                      </li>
                    </ul>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
