import { FormEvent, useMemo, useState, useEffect, useRef } from 'react';
import {
  ArrowLeft,
  BookOpen,
  CalendarClock,
  ExternalLink,
  IndianRupee,
  Laptop,
  MapPin,
  QrCode,
  Search,
  X,
} from 'lucide-react';
import {
  Book,
  CirculationRecord,
  countChargeableOverdueDays,
  DigitalResource,
  FineRecord,
  formatINR,
  formatShortDate,
  getTodayISO,
  LibrarySettings,
  Member,
  Reservation,
} from '../types';
import { getPillToneClass } from './ModuleShared';
import { UpiQrModal } from './UpiQrModal';
import styles from './LibraryStyles.module.css';

export interface OpacHoldRequestPayload {
  bookId: number;
  memberId?: number;
  borrowerName?: string;
  borrowerCode?: string;
  borrowerDepartment?: string;
}

interface StudentOpacPortalProps {
  schoolName?: string;
  schoolCode?: string;
  activeSchoolId?: string;
  books: Book[];
  members: Member[];
  circulations: CirculationRecord[];
  reservations: Reservation[];
  fines: FineRecord[];
  digitalResources: DigitalResource[];
  settings: LibrarySettings;
  identity: {memberId?:number;canLookupBorrowers?:boolean};
  onAccessDigital?: (id:number) => Promise<any>;
  onReplaceServerState?: (state: unknown) => void;
  onPlaceOpacHold: (payload: OpacHoldRequestPayload) => Promise<void> | void;
  onLookupAccount?: (query:string,signal?:AbortSignal)=>Promise<void>;
  onExitOpac: () => void;
}

export function StudentOpacPortal({
  schoolName,
  schoolCode,
  activeSchoolId,
  books,
  members,
  circulations,
  reservations,
  fines,
  digitalResources,
  settings,
  identity,
  onAccessDigital,
  onReplaceServerState,
  onPlaceOpacHold,
  onExitOpac,
  onLookupAccount,
}: StudentOpacPortalProps) {
  const [tab, setTab] = useState<'catalog' | 'my-account' | 'digital'>('catalog');
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [lookupCardOrName, setLookupCardOrName] = useState('');
  const lookupRequest=useRef(0);
  const lookupCallback=useRef(onLookupAccount);lookupCallback.current=onLookupAccount;
  useEffect(()=>{
    if(!identity?.canLookupBorrowers||!lookupCallback.current)return;
    const id=++lookupRequest.current,controller=new AbortController();
    const timer=setTimeout(()=>{void lookupCallback.current?.(lookupCardOrName,controller.signal).catch((e:any)=>{if(id===lookupRequest.current&&!controller.signal.aborted)setDigitalError(e.message);});},350);
    return()=>{lookupRequest.current++;controller.abort();clearTimeout(timer);};
  },[lookupCardOrName,identity?.canLookupBorrowers]);

  const [holdModalBook, setHoldModalBook] = useState<Book | null>(null);
  const [holdMemberId, setHoldMemberId] = useState<number>(0);
  const [holdBorrowerName, setHoldBorrowerName] = useState('');
  const [holdBorrowerCode, setHoldBorrowerCode] = useState('');
  const [holdBorrowerDept, setHoldBorrowerDept] = useState('');
  const [holdSubmitting, setHoldSubmitting] = useState(false);
  const [holdErr, setHoldErr] = useState<string | null>(null);
  const [upiModalOpen, setUpiModalOpen] = useState(false);
  const [digitalError,setDigitalError]=useState('');

  const today = getTodayISO();
  const isOpenAccess = settings.accessMode === 'open_all';

  const categories = useMemo(
    () => ['All', ...Array.from(new Set(books.map((b) => b.category))).sort()],
    [books]
  );

  const filteredBooks = useMemo(() => {
    const q = search.trim().toLowerCase();
    return books.filter((b) => {
      if (categoryFilter !== 'All' && b.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        b.title.toLowerCase().includes(q) ||
        b.author.toLowerCase().includes(q) ||
        b.isbn.toLowerCase().includes(q) ||
        b.rackShelf.toLowerCase().includes(q) ||
        b.category.toLowerCase().includes(q)
      );
    });
  }, [books, search, categoryFilter]);

  const matchedMember = useMemo(() => {
    if(!identity?.canLookupBorrowers)return members.find(member=>member.id===identity?.memberId) ?? null;
    const q = lookupCardOrName.trim().toLowerCase();
    if (!q) return null;
    return (
      members.find(
        (m) =>
          m.cardNo.toLowerCase() === q ||
          m.name.toLowerCase().includes(q) ||
          m.email.toLowerCase() === q
      ) ?? null
    );
  }, [lookupCardOrName, members, identity]);

  const myCirculations = useMemo(() => {
    if (!matchedMember) return [];
    return circulations.filter((c) => c.memberId === matchedMember.id);
  }, [circulations, matchedMember]);

  const myReservations = useMemo(() => {
    if (!matchedMember) return [];
    return reservations.filter((r) => r.memberId === matchedMember.id);
  }, [reservations, matchedMember]);

  const myFines = useMemo(() => {
    if (!matchedMember) return [];
    return fines.filter((f) => f.memberId === matchedMember.id);
  }, [fines, matchedMember]);

  const activeLoans = myCirculations.filter(
    (c) => c.status === 'Issued' || c.status === 'Overdue'
  );
  const unpaidFinesTotal = myFines
    .filter((f) => f.status === 'Unpaid')
    .reduce((sum, f) => sum + f.amount, 0);

  const openHoldModal = (book: Book) => {
    setHoldModalBook(book);
    setHoldMemberId(matchedMember?.id ?? 0);
    setHoldBorrowerName(matchedMember?.name ?? '');
    setHoldBorrowerCode(matchedMember?.cardNo ?? '');
    setHoldBorrowerDept(matchedMember?.department ?? '');
    setHoldErr(null);
  };

  const handleConfirmHold = async (e: FormEvent) => {
    e.preventDefault();
    if (!holdModalBook || holdSubmitting) return;
    if(!identity?.canLookupBorrowers && !identity?.memberId){setHoldErr('Your signed-in account is not linked to a library borrower.');return;}
    if (!isOpenAccess && !holdMemberId) {
      setHoldErr('Membership Basis mode: select your registered library card number.');
      return;
    }
    if (isOpenAccess && !holdMemberId && !holdBorrowerName.trim() && !holdBorrowerCode.trim()) {
      setHoldErr('Enter your Name or Roll / Admission ID to reserve.');
      return;
    }

    setHoldErr(null);
    setHoldSubmitting(true);
    try {
      await onPlaceOpacHold({
        bookId: holdModalBook.id,
        memberId: identity?.canLookupBorrowers ? holdMemberId || undefined : identity?.memberId,
        borrowerName: holdBorrowerName.trim() || undefined,
        borrowerCode: holdBorrowerCode.trim() || undefined,
        borrowerDepartment: holdBorrowerDept.trim() || undefined,
      });
      setHoldModalBook(null);
    } catch(error:any){setHoldErr(error.message || 'Unable to save hold.');}
    finally {
      setHoldSubmitting(false);
    }
  };

  return (
    <div style={{ minHeight: '100vh', backgroundColor: '#f8fafc', paddingBottom: 40 }}>
      <header
        style={{
          backgroundColor: '#ffffff',
          borderBottom: '1px solid #e2e8f0',
          padding: '12px 24px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 12,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          {settings.logoDataUrl && (
            <img
              src={settings.logoDataUrl}
              alt="School logo"
              style={{ width: 34, height: 34, borderRadius: 8, objectFit: 'cover' }}
            />
          )}
          <div>
            <div style={{ fontSize: 15, fontWeight: 700, color: '#0f172a' }}>
              {settings.libraryName} · Student OPAC Kiosk
            </div>
            <div style={{ fontSize: 12, color: '#64748b' }}>
              {[schoolName || settings.libraryName, schoolCode || settings.branchCode].filter(Boolean).join(' · ')} ·{' '}
              {isOpenAccess
                ? 'Open Campus Access (All Students & Staff)'
                : 'Membership Card Access'}
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <div className={styles.segmented}>
            <button
              type="button"
              className={`${styles.tabBtn} ${tab === 'catalog' ? styles.tabBtnActive : ''}`}
              onClick={() => setTab('catalog')}
            >
              Search Books ({books.length})
            </button>
            <button
              type="button"
              className={`${styles.tabBtn} ${tab === 'my-account' ? styles.tabBtnActive : ''}`}
              onClick={() => setTab('my-account')}
            >
              Check My Loans &amp; Fines
            </button>
            <button
              type="button"
              className={`${styles.tabBtn} ${tab === 'digital' ? styles.tabBtnActive : ''}`}
              onClick={() => setTab('digital')}
            >
              Digital E-Library ({digitalResources.length})
            </button>
          </div>
          <button
            type="button"
            className={`${styles.btn} ${styles.btnTeal} ${styles.btnSm}`}
            onClick={onExitOpac}
          >
            <ArrowLeft size={13} />
            <span>Back to Library Desk</span>
          </button>
        </div>
      </header>

      <div style={{ maxWidth: 1220, margin: '20px auto', padding: '0 20px' }}>
        {tab === 'catalog' && (
          <div className={styles.modulePage}>
            <div className={styles.filterRoot}>
              <div className={styles.filterCard}>
                <div className={styles.searchWrap}>
                  <Search className={styles.searchIcon} />
                  <input
                    className={styles.searchInput}
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search title, author, ISBN, shelf location..."
                  />
                </div>
                <select
                  className={styles.filterSelect}
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value)}
                >
                  {categories.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat === 'All' ? 'All Categories' : cat}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="row g-3">
              {filteredBooks.map((book) => {
                const availCount = book.copies.filter((c) => c.status === 'Available').length;
                return (
                  <div key={book.id} className="col-12 col-md-6 col-xl-4">
                    <div className={styles.cardBox} style={{ height: '100%' }}>
                      <div
                        className={styles.cardBoxBody}
                        style={{ display: 'flex', flexDirection: 'column', gap: 8, height: '100%' }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                          <span className={`${styles.pill} ${styles.pillIndigo}`}>
                            {book.category}
                          </span>
                          <span
                            className={`${styles.pill} ${
                              availCount > 0 ? styles.pillGreen : styles.pillAmber
                            }`}
                          >
                            {availCount}/{book.copies.length} Available
                          </span>
                        </div>
                        <div style={{ fontSize: 14, fontWeight: 700, color: '#0f172a' }}>
                          {book.title}
                        </div>
                        <div style={{ fontSize: 12, color: '#475569' }}>
                          {book.author} · {book.publisher} ({book.publishYear})
                        </div>
                        <div
                          style={{
                            fontSize: 11.5,
                            color: '#64748b',
                            display: 'flex',
                            alignItems: 'center',
                            gap: 5,
                          }}
                        >
                          <MapPin size={12} />
                          <span>
                            {book.rackShelf} · Call No: {book.callNumber} · ISBN: {book.isbn}
                          </span>
                        </div>
                        <div
                          style={{
                            marginTop: 'auto',
                            paddingTop: 8,
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                          }}
                        >
                          <span style={{ fontSize: 11.5, color: '#64748b' }}>
                            {book.isReferenceOnly ? 'Reference Only (In-Library)' : 'Borrowable'}
                          </span>
                          <button
                            type="button"
                            className={`${styles.btn} ${styles.btnSuccess} ${styles.btnSm}`}
                            disabled={book.isReferenceOnly}
                            onClick={() => openHoldModal(book)}
                          >
                            <CalendarClock size={13} />
                            <span>Reserve / Hold</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
              {filteredBooks.length === 0 && (
                <div className="col-12">
                  <div className={styles.emptyState}>No books match your search.</div>
                </div>
              )}
            </div>
          </div>
        )}

        {tab === 'my-account' && (
          <div className={styles.modulePage}>
            <div className={styles.cardBox}>
              <div className={styles.cardBoxBody}>
                <div className="row g-2 align-items-end">
                  <div className="col-12 col-md-7">
                    <label className={styles.fieldLabel}>
                      Look Up Your Borrowed Books, Holds &amp; Fines
                    </label>
                    <input
                      className={styles.input}
                      value={identity?.canLookupBorrowers ? lookupCardOrName : matchedMember?.cardNo || ''}
                      disabled={!identity?.canLookupBorrowers}
                      onChange={(e) => setLookupCardOrName(e.target.value)}
                      placeholder="Enter Roll / Card No. (e.g. MEM-2026-001) or Student Name..."
                    />
                  </div>
                  <div className="col-12 col-md-5">
                    {matchedMember ? (
                      <div className={styles.mobileMetric}>
                        <div className={styles.cellPrimary}>{matchedMember.name}</div>
                        <div className={styles.cellSub}>
                          {matchedMember.cardNo} · {matchedMember.department} · {matchedMember.type}
                        </div>
                      </div>
                    ) : (
                      <div className={styles.cellSub}>
                        Your signed-in account is not linked to a library borrower.
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {matchedMember && (
              <>
                <div className="row g-3">
                  <div className="col-12 col-md-4">
                    <div className={`${styles.kpiCard} ${styles.kpiCardBlue}`}>
                      <div className={styles.kpiLabel}>ACTIVE BORROWED BOOKS</div>
                      <div className={`${styles.kpiValue} ${styles.kpiValueBlue}`}>
                        {activeLoans.length}
                      </div>
                      <div className={styles.kpiSub}>
                        Policy: {settings.policies[matchedMember.type].loanDays} days/loan
                      </div>
                    </div>
                  </div>
                  <div className="col-12 col-md-4">
                    <div className={`${styles.kpiCard} ${styles.kpiCardPurple}`}>
                      <div className={styles.kpiLabel}>ACTIVE HOLDS</div>
                      <div className={`${styles.kpiValue} ${styles.kpiValuePurple}`}>
                        {
                          myReservations.filter(
                            (r) => r.status === 'Waiting' || r.status === 'Ready'
                          ).length
                        }
                      </div>
                      <div className={styles.kpiSub}>Check Ready holds for counter pickup</div>
                    </div>
                  </div>
                  <div className="col-12 col-md-4">
                    <div className={`${styles.kpiCard} ${styles.kpiCardOrange}`}>
                      <div className={styles.kpiLabel}>UNPAID FINES</div>
                      <div className={`${styles.kpiValue} ${styles.kpiValueOrange}`}>
                        {formatINR(unpaidFinesTotal)}
                      </div>
                      <div className={styles.kpiSub}>
                        Daily late rate: {formatINR(settings.dailyFineRate)}/day (excl. Sundays &amp;
                        holidays)
                      </div>
                      {unpaidFinesTotal > 0 && settings.upiConfig?.enabled !== false && (
                        <button
                          type="button"
                          className={`${styles.btn} ${styles.btnTintBlue} ${styles.btnSm} mt-2`}
                          onClick={() => setUpiModalOpen(true)}
                        >
                          <QrCode size={13} />
                          <span>Pay Now via UPI QR</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                <div className={styles.cardBox}>
                  <div className={styles.cardBoxHeader}>
                    <h2 className={styles.cardBoxTitle}>
                      <BookOpen size={15} style={{ marginRight: 6, verticalAlign: '-2px' }} />
                      Circulation History
                    </h2>
                  </div>
                  <div className={styles.tableWrap}>
                    <table className={styles.table}>
                      <thead>
                        <tr>
                          <th>Loan No</th>
                          <th>Book &amp; Accession</th>
                          <th>Issued</th>
                          <th>Due Date</th>
                          <th>Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {myCirculations.map((c) => {
                          const bk = books.find((b) => b.id === c.bookId);
                          const isLate =
                            (c.status === 'Issued' || c.status === 'Overdue') &&
                            countChargeableOverdueDays(c.dueDate, today, settings)
                              .workingOverdueDays > 0;
                          const st = isLate ? 'Overdue' : c.status;
                          return (
                            <tr key={c.id}>
                              <td className={styles.cellMono}>{c.loanNo}</td>
                              <td>
                                <div className={styles.cellPrimary}>
                                  {bk?.title ?? `Book #${c.bookId}`}
                                </div>
                                <div className={styles.cellSub}>{c.accessionNo}</div>
                              </td>
                              <td>{formatShortDate(c.issueDate)}</td>
                              <td>{formatShortDate(c.dueDate)}</td>
                              <td>
                                <span
                                  className={getPillToneClass(
                                    st === 'Returned'
                                      ? 'green'
                                      : st === 'Overdue' || st === 'Lost'
                                        ? 'red'
                                        : 'indigo'
                                  )}
                                >
                                  {st}
                                </span>
                              </td>
                            </tr>
                          );
                        })}
                        {myCirculations.length === 0 && (
                          <tr>
                            <td colSpan={5} className={styles.emptyState}>
                              No borrowing records yet.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>

                <div className={styles.cardBox}>
                  <div className={styles.cardBoxHeader}>
                    <h2 className={styles.cardBoxTitle}>
                      <IndianRupee size={15} style={{ marginRight: 6, verticalAlign: '-2px' }} />
                      Holds &amp; Reservations
                    </h2>
                  </div>
                  <div className={styles.tableWrap}>
                    <table className={styles.table}>
                      <thead>
                        <tr>
                          <th>Hold No</th>
                          <th>Book Title</th>
                          <th>Pickup / Expiry</th>
                          <th>Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {myReservations.map((r) => {
                          const bk = books.find((b) => b.id === r.bookId);
                          return (
                            <tr key={r.id}>
                              <td className={styles.cellMono}>{r.holdNo}</td>
                              <td className={styles.cellPrimary}>
                                {bk?.title ?? `Book #${r.bookId}`}
                              </td>
                              <td>{formatShortDate(r.expiryDate)}</td>
                              <td>
                                <span
                                  className={getPillToneClass(
                                    r.status === 'Ready' || r.status === 'Fulfilled'
                                      ? 'green'
                                      : r.status === 'Waiting'
                                        ? 'amber'
                                        : 'slate'
                                  )}
                                >
                                  {r.status}
                                </span>
                              </td>
                            </tr>
                          );
                        })}
                        {myReservations.length === 0 && (
                          <tr>
                            <td colSpan={4} className={styles.emptyState}>
                              No holds placed.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </>
            )}
          </div>
        )}

        {tab === 'digital' && (
          <div className="row g-3">
            {digitalError && <div className={styles.errorText} role="alert">{digitalError}</div>}
            {digitalResources.map((d) => (
              <div key={d.id} className="col-12 col-md-6 col-xl-4">
                <div className={styles.cardBox} style={{ height: '100%' }}>
                  <div className={styles.cardBoxBody}>
                    <div className="d-flex justify-content-between align-items-center mb-2">
                      <span className={`${styles.pill} ${styles.pillIndigo}`}>{d.format}</span>
                      <span className={styles.cellSub}>{d.fileSize}</span>
                    </div>
                    <div className={styles.cellPrimary}>{d.title}</div>
                    <div className={styles.cellSub}>
                      {d.author} · {d.category}
                    </div>
                    <div className="mt-3">
                      <a
                        href={d.accessUrl.startsWith('https://') ? d.accessUrl : '#'}
                        target="_blank"
                        rel="noreferrer"
                        onClick={async (event) => {
                          event.preventDefault();
                          setDigitalError('');
                          const reader=window.open('about:blank','_blank');
                          if(reader)reader.opener=null;
                          try{
                            if(!onAccessDigital)throw new Error('Digital access is unavailable.');
                            const result=await onAccessDigital(d.id);
                            const url=new URL(result?.accessUrl || d.accessUrl);
                            if(url.protocol!=='https:' || url.username || url.password)throw new Error('A secure resource URL is required.');
                            if(reader)reader.location.replace(url.href);
                            else setDigitalError('Allow popups to open this resource.');
                          }catch(error:any){reader?.close();setDigitalError(error.message || 'Unable to access this resource.');}
                        }}
                        className={`${styles.btn} ${styles.btnInfo} ${styles.btnSm}`}
                      >
                        <Laptop size={13} />
                        <span>Open Resource</span>
                        <ExternalLink size={12} />
                      </a>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Reserve / Place Hold Modal */}
      {holdModalBook && (
        <div className={styles.backdrop} role="dialog" aria-modal="true">
          <form className={styles.modal} onSubmit={handleConfirmHold}>
            <div className={styles.modalHeader}>
              <h3 className={styles.modalTitle}>Reserve Book — {holdModalBook.title}</h3>
              <button
                type="button"
                className={styles.modalCloseBtn}
                onClick={() => setHoldModalBook(null)}
              >
                <X size={16} />
              </button>
            </div>
            <div className={styles.modalBody}>
              {!isOpenAccess ? (
                <div>
                  <label className={styles.fieldLabel}>Select Your Library Card *</label>
                  <select
                    className={styles.select}
                    value={holdMemberId}
                    onChange={(e) => setHoldMemberId(Number(e.target.value))}
                  >
                    <option value={0}>Choose library member...</option>
                    {members.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.cardNo} · {m.name} ({m.type})
                      </option>
                    ))}
                  </select>
                </div>
              ) : (
                <div className="row g-2">
                  <div className="col-12">
                    <label className={styles.fieldLabel}>Existing Record (Optional)</label>
                    <select
                      className={styles.select}
                      value={holdMemberId}
                      disabled={!identity?.canLookupBorrowers}
                      onChange={(e) => {
                        const id = Number(e.target.value);
                        setHoldMemberId(id);
                        const m = members.find((x) => x.id === id);
                        if (m) {
                          setHoldBorrowerName(m.name);
                          setHoldBorrowerCode(m.cardNo);
                          setHoldBorrowerDept(m.department);
                        }
                      }}
                    >
                      <option value={0}>Or enter Student Name &amp; Roll below...</option>
                      {members.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.cardNo} · {m.name} ({m.department})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="col-6">
                    <label className={styles.fieldLabel}>Student / Staff Name *</label>
                    <input
                      className={styles.input}
                      value={holdBorrowerName}
                      readOnly={!identity?.canLookupBorrowers}
                      onChange={(e) => setHoldBorrowerName(e.target.value)}
                      placeholder="Full Name"
                    />
                  </div>
                  <div className="col-6">
                    <label className={styles.fieldLabel}>Roll No. / ID *</label>
                    <input
                      className={styles.input}
                      value={holdBorrowerCode}
                      readOnly={!identity?.canLookupBorrowers}
                      onChange={(e) => setHoldBorrowerCode(e.target.value)}
                      placeholder="e.g. ROLL-104"
                    />
                  </div>
                  <div className="col-12">
                    <label className={styles.fieldLabel}>Class / Section / Department</label>
                    <input
                      className={styles.input}
                      value={holdBorrowerDept}
                      readOnly={!identity?.canLookupBorrowers}
                      onChange={(e) => setHoldBorrowerDept(e.target.value)}
                      placeholder="e.g. Class X-A"
                    />
                  </div>
                </div>
              )}
              {holdErr && <div className={styles.errorText}>{holdErr}</div>}
            </div>
            <div className={styles.modalFooter}>
              <span className={styles.cellSub}>Rack: {holdModalBook.rackShelf}</span>
              <div className="d-flex gap-2">
                <button
                  type="button"
                  className={`${styles.btn} ${styles.btnOutline}`}
                  onClick={() => setHoldModalBook(null)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className={`${styles.btn} ${styles.btnPrimary}`}
                  disabled={holdSubmitting}
                >
                  <CalendarClock size={14} />
                  <span>{holdSubmitting ? 'Reserving...' : 'Confirm Hold'}</span>
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {matchedMember && unpaidFinesTotal > 0 && (
        <UpiQrModal
          open={upiModalOpen}
          onClose={() => setUpiModalOpen(false)}
          amount={unpaidFinesTotal}
          memberName={matchedMember.name}
          referenceLabel={`${matchedMember.cardNo} Fines`}
          upiConfig={settings.upiConfig}
          fineId={myFines.filter((f) => f.status === 'Unpaid').length === 1 ? myFines.find((f) => f.status === 'Unpaid')?.id : undefined}
          activeSchoolId={activeSchoolId}
          existingPaymentLinkUrl={myFines.filter((f)=>f.status==='Unpaid').length===1 ? myFines.find((f) => f.status === 'Unpaid')?.paymentLinkUrl : undefined}
          onStateUpdated={onReplaceServerState}
        />
      )}
    </div>
  );
}
