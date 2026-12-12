import { FormEvent, useMemo, useState } from 'react';
import {
  BookPlus,
  CheckCircle2,
  Download,
  ExternalLink,
  Plus,
  Search,
  Send,
  ShoppingBag,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import {
  Book,
  BookRequestRecord,
  BookRequestStatus,
  BookRequestType,
  BookRequestUrgency,
  formatINR,
  formatShortDate,
  MaintenanceIssueType,
  MaintenanceStatus,
  MaintenanceTicket,
  Member,
  TODAY_ISO,
} from '../types';
import {
  exportCsvFile,
  getPillToneClass,
  GuideButton,
  ModulePagination,
} from './ModuleShared';
import styles from './LibraryStyles.module.css';

interface BindingRepairModuleProps {
  tickets: MaintenanceTicket[];
  books: Book[];
  onCreateTicket: (payload: {
    bookId: number;
    accessionNo: string;
    issueType: MaintenanceIssueType;
    vendorName: string;
    expectedReturnDate: string;
    estimatedCost: number;
    notes?: string;
  }) => void;
  onUpdateTicketStatus: (ticketId: number, nextStatus: MaintenanceStatus) => void;
  onNotify: (msg: string) => void;
}

export function BindingRepairModule({
  tickets,
  books,
  onCreateTicket,
  onUpdateTicketStatus,
  onNotify,
}: BindingRepairModuleProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'All' | MaintenanceStatus>('All');
  const [page, setPage] = useState(1);
  const [showNew, setShowNew] = useState(false);

  const [selectedBookId, setSelectedBookId] = useState<number>(books[0]?.id ?? 0);
  const selectedBook = books.find((b) => b.id === selectedBookId) ?? books[0];
  const [selectedAcc, setSelectedAcc] = useState<string>(
    selectedBook?.copies[0]?.accessionNo ?? ''
  );
  const [issueType, setIssueType] = useState<MaintenanceIssueType>('Spine Binding');
  const [vendorName, setVendorName] = useState('');
  const [expectedDate, setExpectedDate] = useState('');
  const [estCost, setEstCost] = useState('');
  const [notes, setNotes] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tickets.filter((t) => {
      if (statusFilter !== 'All' && t.status !== statusFilter) return false;
      if (!q) return true;
      const bk = books.find((b) => b.id === t.bookId);
      return (
        t.ticketNo.toLowerCase().includes(q) ||
        t.accessionNo.toLowerCase().includes(q) ||
        t.vendorName.toLowerCase().includes(q) ||
        t.issueType.toLowerCase().includes(q) ||
        (bk?.title.toLowerCase().includes(q) ?? false) ||
        (bk?.rackShelf.toLowerCase().includes(q) ?? false)
      );
    });
  }, [tickets, books, search, statusFilter]);

  const counts = useMemo(() => {
    const inQueue = tickets.filter((t) => t.status === 'In Queue').length;
    const atBindery = tickets.filter((t) => t.status === 'At Bindery').length;
    const completed = tickets.filter((t) => t.status === 'Completed').length;
    const weeded = tickets.filter((t) => t.status === 'Weeded').length;
    const totalSpend = tickets.reduce((s, t) => s + t.estimatedCost, 0);
    return { inQueue, atBindery, completed, weeded, totalSpend };
  }, [tickets]);

  const pageSize = 8;
  const safePage = Math.min(page, Math.max(1, Math.ceil(filtered.length / pageSize)));
  const paged = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);

  const handleOpenNew = () => {
    const firstBk = books[0];
    if (firstBk) {
      setSelectedBookId(firstBk.id);
      setSelectedAcc(firstBk.copies[0]?.accessionNo ?? '');
    }
    setIssueType('Spine Binding');
    setVendorName('');
    setExpectedDate('');
    setEstCost('');
    setNotes('');
    setShowNew(true);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    try {
    if (!selectedBookId || !selectedAcc) return;
    await onCreateTicket({
      bookId: selectedBookId,
      accessionNo: selectedAcc,
      issueType,
      vendorName: vendorName.trim(),
      expectedReturnDate: expectedDate || TODAY_ISO,
      estimatedCost: Math.max(0, Number(estCost) || 0),
      notes: notes.trim() || undefined,
    });
    setShowNew(false);
    } catch { /* The controller displays the server error; retain this form. */ }
  };

  return (
    <div className={styles.modulePage}>
      <div className={styles.topHeaderRow}>
        <div className={styles.pageHeadingGroup}>
          <h1 className={styles.pageTitle}>Binding, Repair &amp; Preservation Desk</h1>
          <p className={styles.pageSub}>
            Track damaged copies, bindery dispatches, conservation costs, and shelf restoration
          </p>
        </div>

        <div className={styles.actionsWrap}>
          <button
            type="button"
            className={`${styles.btn} ${styles.btnOutline}`}
            onClick={() => {
              exportCsvFile(
                'library-binding-repair.csv',
                ['Ticket #', 'Accession No', 'Book Title', 'Issue', 'Vendor', 'Sent Date', 'Est Cost', 'Status'],
                filtered.map((t) => [
                  t.ticketNo,
                  t.accessionNo,
                  books.find((b) => b.id === t.bookId)?.title ?? '',
                  t.issueType,
                  t.vendorName,
                  t.sentDate,
                  t.estimatedCost,
                  t.status,
                ])
              );
              onNotify('Exported Binding & Repair log CSV');
            }}
          >
            <Download size={14} />
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            className={`${styles.btn} ${styles.btnPrimary}`}
            onClick={handleOpenNew}
          >
            <Plus size={15} />
            <span>Log Repair Ticket</span>
          </button>
        </div>
      </div>

      <div className={styles.filterRoot}>
        <div className={styles.filterCard}>
          <div className={styles.searchWrap}>
            <Search className={styles.searchIcon} />
            <input
              type="text"
              className={styles.searchInput}
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Ticket #, accession no., book title, vendor, or rack..."
            />
          </div>

          <select
            className={styles.filterSelect}
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as 'All' | MaintenanceStatus);
              setPage(1);
            }}
          >
            <option value="All">All Statuses</option>
            <option value="In Queue">In Queue ({counts.inQueue})</option>
            <option value="At Bindery">At Bindery ({counts.atBindery})</option>
            <option value="Completed">Completed ({counts.completed})</option>
            <option value="Weeded">Weeded ({counts.weeded})</option>
          </select>
        </div>

        <GuideButton
          title="Binding & Preservation Guide"
          steps={[
            'Logging a repair ticket automatically marks the accession copy as Repair in the catalog.',
            'Click Complete Repair when the book returns from bindery to restore it to its home shelf.',
            'Use Mark Weeded for irreparable copies to retire them cleanly from active shelf counts.',
          ]}
        />
      </div>

      <div className={styles.summaryBar}>
        <span className={styles.summaryStrong}>{tickets.length} tickets</span>
        <span className={styles.divider}>|</span>
        <span>
          In Queue: <span className={styles.summaryAmber}>{counts.inQueue}</span>
        </span>
        <span>
          At Bindery: <span className={styles.summaryNavy}>{counts.atBindery}</span>
        </span>
        <span>
          Completed: <span className={styles.summaryGreen}>{counts.completed}</span>
        </span>
        <span>
          Weeded: <span className={styles.summaryCrimson}>{counts.weeded}</span>
        </span>
        <span className={styles.divider}>|</span>
        <span>
          Bindery Budget: <span className={styles.summaryNavy}>{formatINR(counts.totalSpend)}</span>
        </span>
      </div>

      <div className={styles.tableCard}>
        <div className={`${styles.tableWrap} table-responsive d-none d-md-block`}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Ticket #</th>
                <th>Book &amp; Accession Copy</th>
                <th>Damage / Service</th>
                <th>Bindery / Unit</th>
                <th>Expected Return</th>
                <th className={styles.numRight}>Est. Cost</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {paged.length === 0 ? (
                <tr>
                  <td colSpan={8} className={styles.emptyRow}>
                    No repair or binding tickets match your filter.
                  </td>
                </tr>
              ) : (
                paged.map((t) => {
                  const bk = books.find((b) => b.id === t.bookId);
                  const tone =
                    t.status === 'Completed'
                      ? 'green'
                      : t.status === 'At Bindery'
                        ? 'indigo'
                        : t.status === 'In Queue'
                          ? 'amber'
                          : 'red';
                  return (
                    <tr key={t.id}>
                      <td className={`${styles.cellPrimary} ${styles.tabNums}`}>
                        {t.ticketNo}
                        <div className={styles.cellSub}>{formatShortDate(t.sentDate)}</div>
                      </td>
                      <td>
                        <div className={styles.cellPrimary}>{bk?.title ?? 'Unknown Title'}</div>
                        <div className={styles.cellSub}>
                          {t.accessionNo} · Home: {bk?.rackShelf ?? '—'}
                        </div>
                      </td>
                      <td>
                        <div>{t.issueType}</div>
                        {t.notes && <div className={styles.cellSub}>{t.notes}</div>}
                      </td>
                      <td>{t.vendorName}</td>
                      <td className={styles.tabNums}>{formatShortDate(t.expectedReturnDate)}</td>
                      <td className={`${styles.numRight} ${styles.tabNums}`}>
                        {formatINR(t.estimatedCost)}
                      </td>
                      <td>
                        <span className={getPillToneClass(tone)}>{t.status}</span>
                      </td>
                      <td>
                        <div className="d-flex flex-wrap gap-1">
                          {t.status === 'In Queue' && (
                            <button
                              type="button"
                              className={`${styles.btn} ${styles.btnOutline} ${styles.btnSm}`}
                              onClick={() => { void Promise.resolve(onUpdateTicketStatus(t.id, 'At Bindery')).catch(() => {}); }}
                            >
                              <Send size={12} />
                              <span>Dispatch</span>
                            </button>
                          )}
                          {(t.status === 'In Queue' || t.status === 'At Bindery') && (
                            <>
                              <button
                                type="button"
                                className={`${styles.btn} ${styles.btnPrimary} ${styles.btnSm}`}
                                onClick={() => { void Promise.resolve(onUpdateTicketStatus(t.id, 'Completed')).catch(() => {}); }}
                              >
                                <CheckCircle2 size={12} />
                                <span>Restore Shelf</span>
                              </button>
                              <button
                                type="button"
                                className={`${styles.btn} ${styles.btnDanger} ${styles.btnSm}`}
                                onClick={() => { void Promise.resolve(onUpdateTicketStatus(t.id, 'Weeded')).catch(() => {}); }}
                                title="Retire & Weed Copy"
                              >
                                <Trash2 size={12} />
                              </button>
                            </>
                          )}
                          {(t.status === 'Completed' || t.status === 'Weeded') && (
                            <span className={styles.cellSub}>Closed</span>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <div className={`${styles.mobileList} d-block d-md-none`}>
          {paged.length === 0 ? (
            <div className={styles.emptyRow}>No repair or binding tickets match your filter.</div>
          ) : (
            paged.map((t) => {
              const bk = books.find((b) => b.id === t.bookId);
              const tone =
                t.status === 'Completed'
                  ? 'green'
                  : t.status === 'At Bindery'
                    ? 'indigo'
                    : t.status === 'In Queue'
                      ? 'amber'
                      : 'red';
              return (
                <div key={t.id} className={styles.mobileCard}>
                  <div className={styles.mobileCardHeader}>
                    <div>
                      <div className={styles.cellPrimary}>{bk?.title ?? 'Unknown Title'}</div>
                      <div className={styles.cellSub}>
                        {t.ticketNo} · {t.accessionNo}
                      </div>
                    </div>
                    <span className={getPillToneClass(tone)}>{t.status}</span>
                  </div>
                  <div className="row g-2">
                    <div className="col-6">
                      <div className={styles.mobileMetric}>
                        <span className={styles.mobileMetricLabel}>Service</span>
                        <span className={styles.mobileMetricVal}>{t.issueType}</span>
                      </div>
                    </div>
                    <div className="col-6">
                      <div className={styles.mobileMetric}>
                        <span className={styles.mobileMetricLabel}>Est. Cost</span>
                        <span className={styles.mobileMetricVal}>{formatINR(t.estimatedCost)}</span>
                      </div>
                    </div>
                  </div>
                  <div className={styles.cellSub}>
                    {t.vendorName} · Expected {formatShortDate(t.expectedReturnDate)}
                  </div>
                  {(t.status === 'In Queue' || t.status === 'At Bindery') && (
                    <div className="d-flex justify-content-end flex-wrap gap-2">
                      {t.status === 'In Queue' && (
                        <button
                          type="button"
                          className={`${styles.btn} ${styles.btnOutline} ${styles.btnSm}`}
                          onClick={() => { void Promise.resolve(onUpdateTicketStatus(t.id, 'At Bindery')).catch(() => {}); }}
                        >
                          Dispatch
                        </button>
                      )}
                      <button
                        type="button"
                        className={`${styles.btn} ${styles.btnPrimary} ${styles.btnSm}`}
                        onClick={() => { void Promise.resolve(onUpdateTicketStatus(t.id, 'Completed')).catch(() => {}); }}
                      >
                        Restore Shelf
                      </button>
                      <button
                        type="button"
                        className={`${styles.btn} ${styles.btnDanger} ${styles.btnSm}`}
                        onClick={() => { void Promise.resolve(onUpdateTicketStatus(t.id, 'Weeded')).catch(() => {}); }}
                      >
                        Weed
                      </button>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        <ModulePagination
          page={safePage}
          pageSize={pageSize}
          totalCount={filtered.length}
          itemLabel="tickets"
          onPageChange={setPage}
        />
      </div>

      {showNew && (
        <div className={styles.backdrop} role="dialog" aria-modal="true">
          <form className={styles.modal} onSubmit={handleSubmit}>
            <div className={styles.modalHeader}>
              <h3 className={styles.modalTitle}>
                <Wrench size={15} style={{ verticalAlign: '-2px', marginRight: 6 }} />
                Log Binding / Repair Ticket
              </h3>
              <button
                type="button"
                className={styles.modalCloseBtn}
                onClick={() => setShowNew(false)}
              >
                <X size={16} />
              </button>
            </div>
            <div className={styles.modalBody}>
              <div>
                <label className={styles.fieldLabel}>Select Book *</label>
                <select
                  className={styles.select}
                  value={selectedBookId}
                  onChange={(e) => {
                    const id = Number(e.target.value);
                    setSelectedBookId(id);
                    const bk = books.find((b) => b.id === id);
                    setSelectedAcc(bk?.copies[0]?.accessionNo ?? '');
                  }}
                >
                  {books.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.title} ({b.rackShelf})
                    </option>
                  ))}
                </select>
              </div>
              <div className="row g-2">
                <div className="col-6">
                  <label className={styles.fieldLabel}>Accession Copy *</label>
                  <select
                    className={styles.select}
                    value={selectedAcc}
                    onChange={(e) => setSelectedAcc(e.target.value)}
                  >
                    {(selectedBook?.copies ?? []).map((c) => (
                      <option key={c.accessionNo} value={c.accessionNo}>
                        {c.accessionNo} ({c.status})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="col-6">
                  <label className={styles.fieldLabel}>Issue / Service Type</label>
                  <select
                    className={styles.select}
                    value={issueType}
                    onChange={(e) => setIssueType(e.target.value as MaintenanceIssueType)}
                  >
                    <option value="Spine Binding">Spine Binding</option>
                    <option value="Torn Pages">Torn Pages</option>
                    <option value="Cover Replacement">Cover Replacement</option>
                    <option value="Water Damage">Water Damage</option>
                    <option value="Weeding Review">Weeding Review</option>
                  </select>
                </div>
                <div className="col-12">
                  <label className={styles.fieldLabel}>Bindery / Conservation Vendor</label>
                  <input
                    className={styles.input}
                    value={vendorName}
                    onChange={(e) => setVendorName(e.target.value)}
                  />
                </div>
                <div className="col-6">
                  <label className={styles.fieldLabel}>Expected Return Date</label>
                  <input
                    type="date"
                    className={styles.input}
                    value={expectedDate}
                    onChange={(e) => setExpectedDate(e.target.value)}
                  />
                </div>
                <div className="col-6">
                  <label className={styles.fieldLabel}>Estimated Cost (₹)</label>
                  <input
                    type="number"
                    step="0.01"
                    min={0}
                    className={styles.input}
                    value={estCost}
                    onChange={(e) => setEstCost(e.target.value)}
                  />
                </div>
                <div className="col-12">
                  <label className={styles.fieldLabel}>Condition Notes</label>
                  <textarea
                    className={styles.textarea}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Describe page numbers, spine wear, or binding instruction..."
                  />
                </div>
              </div>
            </div>
            <div className={styles.modalFooter}>
              <span className={styles.cellSub}>Marks copy status as Repair</span>
              <div className="d-flex gap-2">
                <button
                  type="button"
                  className={`${styles.btn} ${styles.btnOutline}`}
                  onClick={() => setShowNew(false)}
                >
                  Cancel
                </button>
                <button type="submit" className={`${styles.btn} ${styles.btnPrimary}`}>
                  Create Ticket
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

interface BookRequestsModuleProps {
  requests: BookRequestRecord[];
  members: Member[];
  onAddRequest: (req: Omit<BookRequestRecord, 'id' | 'requestNo'>) => void;
  onUpdateStatus: (requestId: number, status: BookRequestStatus) => void;
  vendors: import('../types').Vendor[];
  onConvertRequestToPO: (request: BookRequestRecord, options: { vendorId: number; quantity: number }) => Promise<unknown>;
  onNotify: (msg: string) => void;
}

export function BookRequestsModule({
  requests,
  members,
  onAddRequest,
  onUpdateStatus,
  onConvertRequestToPO,
  vendors,
  onNotify,
}: BookRequestsModuleProps) {
  const [convertTarget, setConvertTarget] = useState<BookRequestRecord | null>(null);
  const [convertVendor, setConvertVendor] = useState('');
  const [convertQuantity, setConvertQuantity] = useState('');
  const [tab, setTab] = useState<'all' | BookRequestType>('all');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'All' | BookRequestStatus>('All');
  const [page, setPage] = useState(1);
  const [showNew, setShowNew] = useState(false);

  const [reqType, setReqType] = useState<BookRequestType>('Purchase Suggestion');
  const [memberId, setMemberId] = useState<number>(members[0]?.id ?? 0);
  const [title, setTitle] = useState('');
  const [author, setAuthor] = useState('');
  const [isbn, setIsbn] = useState('');
  const [category, setCategory] = useState('');
  const [partnerLibrary, setPartnerLibrary] = useState('');
  const [urgency, setUrgency] = useState<BookRequestUrgency>('Normal');
  const [estPrice, setEstPrice] = useState('');
  const [notes, setNotes] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return requests.filter((r) => {
      if (tab !== 'all' && r.requestType !== tab) return false;
      if (statusFilter !== 'All' && r.status !== statusFilter) return false;
      if (!q) return true;
      const mem = members.find((m) => m.id === r.requestedByMemberId);
      return (
        r.requestNo.toLowerCase().includes(q) ||
        r.title.toLowerCase().includes(q) ||
        r.author.toLowerCase().includes(q) ||
        r.isbn.toLowerCase().includes(q) ||
        (r.partnerLibrary?.toLowerCase().includes(q) ?? false) ||
        (mem?.name.toLowerCase().includes(q) ?? false)
      );
    });
  }, [requests, members, tab, statusFilter, search]);

  const stats = useMemo(() => {
    const pending = requests.filter((r) => r.status === 'Pending Review').length;
    const illActive = requests.filter((r) => r.requestType === 'Inter-Library Loan').length;
    const poConverted = requests.filter((r) => Boolean(r.linkedPoNumber)).length;
    return { pending, illActive, poConverted };
  }, [requests]);

  const pageSize = 8;
  const safePage = Math.min(page, Math.max(1, Math.ceil(filtered.length / pageSize)));
  const paged = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    try {
    if (!title.trim() || !author.trim()) return;
    await onAddRequest({
      title: title.trim(),
      author: author.trim(),
      isbn: isbn.trim(),
      category: category.trim(),
      requestType: reqType,
      requestedByMemberId: memberId,
      partnerLibrary: reqType === 'Inter-Library Loan' ? partnerLibrary.trim() : undefined,
      requestedDate: TODAY_ISO,
      urgency,
      status: 'Pending Review',
      estimatedPrice: reqType === 'Inter-Library Loan' ? 0 : Math.max(0, Number(estPrice) || 0),
      notes: notes.trim() || undefined,
    });
    setShowNew(false);
    setTitle('');
    setAuthor('');
    setNotes('');
    } catch { /* The controller displays the server error; retain this form. */ }
  };

  return (
    <div className={styles.modulePage}>
      <div className={styles.topHeaderRow}>
        <div className={styles.pageHeadingGroup}>
          <h1 className={styles.pageTitle}>ILL &amp; Book Purchase Requests</h1>
          <p className={styles.pageSub}>
            Patron purchase suggestions, faculty course reserves, and DELNET Inter-Library Loan (ILL) desk
          </p>
        </div>

        <div className={styles.actionsWrap}>
          <button
            type="button"
            className={`${styles.btn} ${styles.btnOutline}`}
            onClick={() => {
              exportCsvFile(
                'library-ill-requests.csv',
                ['Request #', 'Type', 'Title', 'Author', 'Member', 'Urgency', 'Status', 'Linked PO'],
                filtered.map((r) => [
                  r.requestNo,
                  r.requestType,
                  r.title,
                  r.author,
                  members.find((m) => m.id === r.requestedByMemberId)?.name ?? '',
                  r.urgency,
                  r.status,
                  r.linkedPoNumber ?? '',
                ])
              );
              onNotify('Exported Book Requests & ILL CSV');
            }}
          >
            <Download size={14} />
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            className={`${styles.btn} ${styles.btnPrimary}`}
            onClick={() => setShowNew(true)}
          >
            <Plus size={15} />
            <span>New Book / ILL Request</span>
          </button>
        </div>
      </div>

      <div className={styles.filterRoot}>
        <div className={styles.filterCard}>
          <div className={styles.searchWrap}>
            <Search className={styles.searchIcon} />
            <input
              type="text"
              className={styles.searchInput}
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search request #, book title, ISBN, member, or partner library..."
            />
          </div>

          <select
            className={styles.filterSelect}
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as 'All' | BookRequestStatus);
              setPage(1);
            }}
          >
            <option value="All">All Statuses</option>
            <option value="Pending Review">Pending Review</option>
            <option value="Approved for PO">Approved for PO</option>
            <option value="Borrowed via ILL">Borrowed via ILL</option>
            <option value="Fulfilled">Fulfilled</option>
            <option value="Declined">Declined</option>
          </select>
        </div>

        <GuideButton
          title="ILL & Purchase Request Guide"
          steps={[
            'Click Approve -> PO on any Purchase Suggestion to instantly generate a Purchase Order.',
            'Use Borrowed via ILL to track books borrowed from partner DELNET libraries.',
            'Course Reserve urgency highlights faculty syllabus requests for priority acquisition.',
          ]}
        />
      </div>

      <div className={styles.summaryBar}>
        <span className={styles.summaryStrong}>{requests.length} total requests</span>
        <span className={styles.divider}>|</span>
        <span>
          Pending Review: <span className={styles.summaryAmber}>{stats.pending}</span>
        </span>
        <span>
          Inter-Library Loans: <span className={styles.summaryNavy}>{stats.illActive}</span>
        </span>
        <span>
          Converted to PO: <span className={styles.summaryGreen}>{stats.poConverted}</span>
        </span>
      </div>

      <div className={styles.tableCard}>
        <div className={styles.viewToggleBar}>
          <div className={styles.segmented}>
            <button
              type="button"
              className={`${styles.tabBtn} ${tab === 'all' ? styles.tabBtnActive : ''}`}
              onClick={() => {
                setTab('all');
                setPage(1);
              }}
            >
              <BookPlus size={14} />
              <span>All ({requests.length})</span>
            </button>
            <button
              type="button"
              className={`${styles.tabBtn} ${tab === 'Purchase Suggestion' ? styles.tabBtnActive : ''}`}
              onClick={() => {
                setTab('Purchase Suggestion');
                setPage(1);
              }}
            >
              <ShoppingBag size={14} />
              <span>Purchase Suggestions</span>
            </button>
            <button
              type="button"
              className={`${styles.tabBtn} ${tab === 'Inter-Library Loan' ? styles.tabBtnActive : ''}`}
              onClick={() => {
                setTab('Inter-Library Loan');
                setPage(1);
              }}
            >
              <ExternalLink size={14} />
              <span>Inter-Library Loans (ILL)</span>
            </button>
          </div>
          <p className={styles.hintText}>
            Approved purchase suggestions sync directly with Acquisitions &amp; POs.
          </p>
        </div>

        <div className={`${styles.tableWrap} table-responsive d-none d-md-block`}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Request #</th>
                <th>Requested Title &amp; Author</th>
                <th>Type &amp; Partner</th>
                <th>Requested By</th>
                <th>Urgency</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {paged.length === 0 ? (
                <tr>
                  <td colSpan={7} className={styles.emptyRow}>
                    No requests match your filters.
                  </td>
                </tr>
              ) : (
                paged.map((r) => {
                  const mem = members.find((m) => m.id === r.requestedByMemberId);
                  const statusTone =
                    r.status === 'Fulfilled' || r.status === 'Approved for PO'
                      ? 'green'
                      : r.status === 'Borrowed via ILL'
                        ? 'indigo'
                        : r.status === 'Pending Review'
                          ? 'amber'
                          : 'red';
                  const urgTone =
                    r.urgency === 'Course Reserve'
                      ? 'red'
                      : r.urgency === 'High'
                        ? 'amber'
                        : 'slate';
                  return (
                    <tr key={r.id}>
                      <td className={`${styles.cellPrimary} ${styles.tabNums}`}>
                        {r.requestNo}
                        <div className={styles.cellSub}>{formatShortDate(r.requestedDate)}</div>
                      </td>
                      <td>
                        <div className={styles.cellPrimary}>{r.title}</div>
                        <div className={styles.cellSub}>
                          {r.author} · ISBN {r.isbn}
                        </div>
                      </td>
                      <td>
                        <div className={styles.cellPrimary}>{r.requestType}</div>
                        <div className={styles.cellSub}>
                          {r.partnerLibrary
                            ? r.partnerLibrary
                            : r.estimatedPrice > 0
                              ? `Est. ${formatINR(r.estimatedPrice)}`
                              : r.category}
                        </div>
                      </td>
                      <td>
                        <div className={styles.cellPrimary}>{mem?.name ?? '—'}</div>
                        <div className={styles.cellSub}>
                          {mem?.cardNo} · {mem?.type}
                        </div>
                      </td>
                      <td>
                        <span className={getPillToneClass(urgTone)}>{r.urgency}</span>
                      </td>
                      <td>
                        <span className={getPillToneClass(statusTone)}>{r.status}</span>
                        {r.linkedPoNumber && (
                          <div className={styles.cellSub}>PO: {r.linkedPoNumber}</div>
                        )}
                      </td>
                      <td>
                        <div className="d-flex flex-wrap gap-1">
                          {r.status === 'Pending Review' &&
                            r.requestType === 'Purchase Suggestion' && (
                              <button
                                type="button"
                                className={`${styles.btn} ${styles.btnPrimary} ${styles.btnSm}`}
                                onClick={() => { setConvertTarget(r); setConvertVendor(''); setConvertQuantity(''); }}
                              >
                                <ShoppingBag size={12} />
                                <span>Approve → PO</span>
                              </button>
                            )}
                          {r.status === 'Pending Review' &&
                            r.requestType === 'Inter-Library Loan' && (
                              <button
                                type="button"
                                className={`${styles.btn} ${styles.btnPrimary} ${styles.btnSm}`}
                                onClick={() => { void Promise.resolve(onUpdateStatus(r.id, 'Borrowed via ILL')).catch(() => {}); }}
                              >
                                <ExternalLink size={12} />
                                <span>Mark Borrowed</span>
                              </button>
                            )}
                          {(r.status === 'Approved for PO' || r.status === 'Borrowed via ILL') && (
                            <button
                              type="button"
                              className={`${styles.btn} ${styles.btnOutline} ${styles.btnSm}`}
                              onClick={() => { void Promise.resolve(onUpdateStatus(r.id, 'Fulfilled')).catch(() => {}); }}
                            >
                              <CheckCircle2 size={12} />
                              <span>Fulfill</span>
                            </button>
                          )}
                          {r.status === 'Pending Review' && (
                            <button
                              type="button"
                              className={`${styles.btn} ${styles.btnDanger} ${styles.btnSm}`}
                              onClick={() => { void Promise.resolve(onUpdateStatus(r.id, 'Declined')).catch(() => {}); }}
                            >
                              Decline
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <div className={`${styles.mobileList} d-block d-md-none`}>
          {paged.length === 0 ? (
            <div className={styles.emptyRow}>No requests match your filters.</div>
          ) : (
            paged.map((r) => {
              const mem = members.find((m) => m.id === r.requestedByMemberId);
              const statusTone =
                r.status === 'Fulfilled' || r.status === 'Approved for PO'
                  ? 'green'
                  : r.status === 'Borrowed via ILL'
                    ? 'indigo'
                    : r.status === 'Pending Review'
                      ? 'amber'
                      : 'red';
              return (
                <div key={r.id} className={styles.mobileCard}>
                  <div className={styles.mobileCardHeader}>
                    <div>
                      <div className={styles.cellPrimary}>{r.title}</div>
                      <div className={styles.cellSub}>
                        {r.requestNo} · {r.author}
                      </div>
                    </div>
                    <span className={getPillToneClass(statusTone)}>{r.status}</span>
                  </div>
                  <div className="row g-2">
                    <div className="col-6">
                      <div className={styles.mobileMetric}>
                        <span className={styles.mobileMetricLabel}>Requested By</span>
                        <span className={styles.mobileMetricVal}>{mem?.name ?? '—'}</span>
                      </div>
                    </div>
                    <div className="col-6">
                      <div className={styles.mobileMetric}>
                        <span className={styles.mobileMetricLabel}>Type / Urgency</span>
                        <span className={styles.mobileMetricVal}>{r.urgency}</span>
                      </div>
                    </div>
                  </div>
                  <div className="d-flex justify-content-end flex-wrap gap-2">
                    {r.status === 'Pending Review' &&
                      r.requestType === 'Purchase Suggestion' && (
                        <button
                          type="button"
                          className={`${styles.btn} ${styles.btnPrimary} ${styles.btnSm}`}
                          onClick={() => { setConvertTarget(r); setConvertVendor(''); setConvertQuantity(''); }}
                        >
                          Approve → PO
                        </button>
                      )}
                    {r.status === 'Pending Review' &&
                      r.requestType === 'Inter-Library Loan' && (
                        <button
                          type="button"
                          className={`${styles.btn} ${styles.btnPrimary} ${styles.btnSm}`}
                          onClick={() => { void Promise.resolve(onUpdateStatus(r.id, 'Borrowed via ILL')).catch(() => {}); }}
                        >
                          Mark Borrowed
                        </button>
                      )}
                    {(r.status === 'Approved for PO' || r.status === 'Borrowed via ILL') && (
                      <button
                        type="button"
                        className={`${styles.btn} ${styles.btnOutline} ${styles.btnSm}`}
                        onClick={() => { void Promise.resolve(onUpdateStatus(r.id, 'Fulfilled')).catch(() => {}); }}
                      >
                        Fulfill
                      </button>
                    )}
                    {r.status === 'Pending Review' && (
                      <button
                        type="button"
                        className={`${styles.btn} ${styles.btnDanger} ${styles.btnSm}`}
                        onClick={() => { void Promise.resolve(onUpdateStatus(r.id, 'Declined')).catch(() => {}); }}
                      >
                        Decline
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>

        <ModulePagination
          page={safePage}
          pageSize={pageSize}
          totalCount={filtered.length}
          itemLabel="requests"
          onPageChange={setPage}
        />
      </div>

      {convertTarget && <div className={styles.backdrop} role="dialog" aria-modal="true">
        <form className={styles.modal} onSubmit={async e => { e.preventDefault(); try { await onConvertRequestToPO(convertTarget, { vendorId: Number(convertVendor), quantity: Number(convertQuantity) }); setConvertTarget(null); } catch { /* Keep input on API failure. */ } }}>
          <div className={styles.modalHeader}><h3 className={styles.modalTitle}>Create Purchase Order</h3><button type="button" className={styles.modalCloseBtn} onClick={() => setConvertTarget(null)}><X size={16}/></button></div>
          <div className={styles.modalBody}>
            <div className={styles.cellPrimary}>{convertTarget.title}</div>
            <label className={styles.fieldLabel}>Vendor *</label>
            <select className={styles.select} value={convertVendor} onChange={e => setConvertVendor(e.target.value)} required><option value="">Select vendor...</option>{vendors.map(v => <option key={v.id} value={v.id}>{v.name}</option>)}</select>
            <label className={styles.fieldLabel}>Quantity *</label>
            <input type="number" min={1} step={1} className={styles.input} value={convertQuantity} onChange={e => setConvertQuantity(e.target.value)} required />
          </div>
          <div className={styles.modalFooter}><span/><div className="d-flex gap-2"><button type="button" className={`${styles.btn} ${styles.btnOutline}`} onClick={() => setConvertTarget(null)}>Cancel</button><button type="submit" className={`${styles.btn} ${styles.btnPrimary}`}>Create PO</button></div></div>
        </form>
      </div>}
      {showNew && (
        <div className={styles.backdrop} role="dialog" aria-modal="true">
          <form className={`${styles.modal} ${styles.modalWide}`} onSubmit={handleSave}>
            <div className={styles.modalHeader}>
              <h3 className={styles.modalTitle}>Submit Book Purchase / ILL Request</h3>
              <button
                type="button"
                className={styles.modalCloseBtn}
                onClick={() => setShowNew(false)}
              >
                <X size={16} />
              </button>
            </div>
            <div className={styles.modalBody}>
              <div className="row g-2">
                <div className="col-12 col-sm-6">
                  <label className={styles.fieldLabel}>Request Type *</label>
                  <select
                    className={styles.select}
                    value={reqType}
                    onChange={(e) => setReqType(e.target.value as BookRequestType)}
                  >
                    <option value="Purchase Suggestion">Purchase Suggestion</option>
                    <option value="Inter-Library Loan">Inter-Library Loan (ILL)</option>
                  </select>
                </div>
                <div className="col-12 col-sm-6">
                  <label className={styles.fieldLabel}>Requested By Member *</label>
                  <select
                    className={styles.select}
                    value={memberId}
                    onChange={(e) => setMemberId(Number(e.target.value))}
                  >
                    {members.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.cardNo} · {m.name} ({m.type})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="col-12 col-sm-8">
                  <label className={styles.fieldLabel}>Book Title *</label>
                  <input
                    className={styles.input}
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Enter requested title"
                    required
                  />
                </div>
                <div className="col-12 col-sm-4">
                  <label className={styles.fieldLabel}>ISBN-13</label>
                  <input
                    className={styles.input}
                    value={isbn}
                    onChange={(e) => setIsbn(e.target.value)}
                  />
                </div>
                <div className="col-12 col-sm-6">
                  <label className={styles.fieldLabel}>Author(s) *</label>
                  <input
                    className={styles.input}
                    value={author}
                    onChange={(e) => setAuthor(e.target.value)}
                    required
                  />
                </div>
                <div className="col-6 col-sm-3">
                  <label className={styles.fieldLabel}>Category</label>
                  <input
                    className={styles.input}
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                  />
                </div>
                <div className="col-6 col-sm-3">
                  <label className={styles.fieldLabel}>Urgency</label>
                  <select
                    className={styles.select}
                    value={urgency}
                    onChange={(e) => setUrgency(e.target.value as BookRequestUrgency)}
                  >
                    <option value="Normal">Normal</option>
                    <option value="High">High</option>
                    <option value="Course Reserve">Course Reserve</option>
                  </select>
                </div>
                {reqType === 'Inter-Library Loan' ? (
                  <div className="col-12">
                    <label className={styles.fieldLabel}>Partner / Lending Library</label>
                    <input
                      className={styles.input}
                      value={partnerLibrary}
                      onChange={(e) => setPartnerLibrary(e.target.value)}
                      placeholder="e.g. IIT Bombay Central Library (DELNET)"
                    />
                  </div>
                ) : (
                  <div className="col-12 col-sm-6">
                    <label className={styles.fieldLabel}>Estimated Price (₹)</label>
                    <input
                      type="number"
                    step="0.01"
                      min={0}
                      className={styles.input}
                      value={estPrice}
                      onChange={(e) => setEstPrice(e.target.value)}
                    />
                  </div>
                )}
                <div className="col-12">
                  <label className={styles.fieldLabel}>Justification / Syllabus Notes</label>
                  <textarea
                    className={styles.textarea}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Department recommendation or course code..."
                  />
                </div>
              </div>
            </div>
            <div className={styles.modalFooter}>
              <span />
              <div className="d-flex gap-2">
                <button
                  type="button"
                  className={`${styles.btn} ${styles.btnOutline}`}
                  onClick={() => setShowNew(false)}
                >
                  Cancel
                </button>
                <button type="submit" className={`${styles.btn} ${styles.btnPrimary}`}>
                  Submit Request
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
