import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  BellRing,
  BookOpen,
  BookPlus,
  Camera,
  CheckCircle2,
  FolderTree,
  IndianRupee,
  Layers,
  PieChart,
  Plus,
  Search,
  ShoppingCart,
  Users,
  Wrench,
} from 'lucide-react';
import {
  Book,
  CirculationRecord,
  countChargeableOverdueDays,
  diffDaysISO,
  FineRecord,
  formatINR,
  formatShortDate,
  LibraryModuleId,
  LibrarySettings,
  Member,
  PurchaseOrder,
  ReadingSeat,
  Reservation,
  SerialSubscription,
  TODAY_ISO,
} from '../types';
import { CameraScannerModal } from './CameraScannerModal';
import { PieDonutChart, VIBRANT_PALETTE } from './Charts';
import { getPillToneClass } from './ModuleShared';
import styles from './LibraryStyles.module.css';

interface DashboardModuleProps {
  books: Book[];
  members: Member[];
  circulations: CirculationRecord[];
  reservations: Reservation[];
  fines: FineRecord[];
  seats: ReadingSeat[];
  purchaseOrders?: PurchaseOrder[];
  serials?: SerialSubscription[];
  settings: LibrarySettings;
  onNavigate: (moduleId: LibraryModuleId) => void;
  onOpenQuickIssue: (bookId?: number, memberId?: number) => void;
  onQuickReturn: (circulationId: number) => void;
}

export function DashboardModule({
  books,
  members,
  circulations,
  reservations,
  fines,
  seats,
  purchaseOrders = [],
  serials = [],
  settings,
  onNavigate,
  onOpenQuickIssue,
  onQuickReturn,
}: DashboardModuleProps) {
  const [quickQuery, setQuickQuery] = useState('');
  const [camOpen, setCamOpen] = useState(false);

  const stats = useMemo(() => {
    const totalCopies = books.reduce((s, b) => s + b.copies.length, 0);
    const availableCopies = books.reduce(
      (s, b) => s + b.copies.filter((c) => c.status === 'Available').length,
      0
    );
    const reservedCopies = books.reduce(
      (s, b) => s + b.copies.filter((c) => c.status === 'Reserved').length,
      0
    );
    const repairCopies = books.reduce(
      (s, b) => s + b.copies.filter((c) => c.status === 'Repair' || c.status === 'Lost').length,
      0
    );
    const issuedLoans = circulations.filter(
      (c) => c.status === 'Issued' || c.status === 'Overdue'
    );
    const overdueLoans = circulations.filter(
      (c) =>
        (c.status === 'Issued' || c.status === 'Overdue') &&
        diffDaysISO(TODAY_ISO, c.dueDate) > 0
    );
    const activeMembers = members.filter((m) => m.status === 'Active').length;
    const unpaidFineTotal = fines
      .filter((f) => f.status === 'Unpaid')
      .reduce((s, f) => s + f.amount, 0);
    const paidFineTotal = fines
      .filter((f) => f.status === 'Paid')
      .reduce((s, f) => s + f.amount, 0);
    const activeHolds = reservations.filter(
      (r) => r.status === 'Waiting' || r.status === 'Ready'
    ).length;
    const readyHolds = reservations.filter((r) => r.status === 'Ready').length;
    const occupiedSeats = seats.filter((s) => s.status === 'Occupied').length;
    const pendingPOs = purchaseOrders.filter(
      (p) => p.status !== 'Received' && p.status !== 'Cancelled'
    ).length;
    const expiringSerials = serials.filter((s) => s.status !== 'Active').length;

    return {
      totalTitles: books.length,
      totalCopies,
      availableCopies,
      reservedCopies,
      repairCopies,
      issuedCount: issuedLoans.length,
      overdueLoans,
      activeMembers,
      unpaidFineTotal,
      paidFineTotal,
      activeHolds,
      readyHolds,
      occupiedSeats,
      totalSeats: seats.length,
      pendingPOs,
      expiringSerials,
    };
  }, [books, circulations, members, fines, reservations, seats, purchaseOrders, serials]);

  const categoryBreakdown = useMemo(() => {
    const map = new Map<string, { titles: number; copies: number; available: number }>();
    books.forEach((b) => {
      const prev = map.get(b.category) ?? { titles: 0, copies: 0, available: 0 };
      prev.titles += 1;
      prev.copies += b.copies.length;
      prev.available += b.copies.filter((c) => c.status === 'Available').length;
      map.set(b.category, prev);
    });
    return Array.from(map.entries()).sort((a, b) => b[1].copies - a[1].copies);
  }, [books]);

  const shelfPieData = useMemo(
    () => [
      { label: 'Available on Shelf', value: stats.availableCopies, color: '#10b981' },
      { label: 'Issued Out', value: stats.issuedCount, color: '#4f46e5' },
      { label: 'Reserved Hold', value: stats.reservedCopies, color: '#f59e0b' },
      { label: 'Repair / Lost', value: stats.repairCopies, color: '#ef4444' },
    ],
    [stats]
  );

  const quickMatches = useMemo(() => {
    const q = quickQuery.trim().toLowerCase();
    const qNorm = q.replace(/[\s/]+/g, '');
    if (!q) return { books: [], activeLoans: [], members: [] };

    const matchingBooks = books
      .filter(
        (b) =>
          b.title.toLowerCase().includes(q) ||
          b.author.toLowerCase().includes(q) ||
          b.isbn.toLowerCase().includes(q) ||
          b.callNumber.toLowerCase().includes(q) ||
          b.rackShelf.toLowerCase().includes(q) ||
          b.rackShelf.toLowerCase().replace(/[\s/]+/g, '').includes(qNorm) ||
          b.copies.some(
            (c) =>
              c.accessionNo.toLowerCase().includes(q) ||
              c.barcode.toLowerCase().includes(q) ||
              c.rackLocation.toLowerCase().includes(q) ||
              c.rackLocation.toLowerCase().replace(/[\s/]+/g, '').includes(qNorm)
          )
      )
      .slice(0, 6);

    const matchingLoans = circulations
      .filter((c) => {
        if (c.status !== 'Issued' && c.status !== 'Overdue') return false;
        const bk = books.find((b) => b.id === c.bookId);
        const mem = members.find((m) => m.id === c.memberId);
        return (
          c.loanNo.toLowerCase().includes(q) ||
          c.accessionNo.toLowerCase().includes(q) ||
          (bk?.title.toLowerCase().includes(q) ?? false) ||
          (mem?.name.toLowerCase().includes(q) ?? false) ||
          (mem?.cardNo.toLowerCase().includes(q) ?? false)
        );
      })
      .slice(0, 4);

    const matchingMembers = members
      .filter(
        (m) =>
          m.name.toLowerCase().includes(q) ||
          m.cardNo.toLowerCase().includes(q) ||
          m.department.toLowerCase().includes(q)
      )
      .slice(0, 4);

    return { books: matchingBooks, activeLoans: matchingLoans, members: matchingMembers };
  }, [quickQuery, books, circulations, members]);

  const recentLoans = useMemo(() => circulations.slice(0, 6), [circulations]);

  return (
    <div className={styles.modulePage}>
      <div className={styles.topHeaderRow}>
        <div className={styles.pageHeadingGroup}>
          <h1 className={styles.pageTitle}>Library Overview</h1>
          <p className={styles.pageSub}>
            {[settings.libraryName, settings.branchCode].filter(Boolean).join(' · ')}
            {settings.academicTerm ? ` · Academic Term ${settings.academicTerm}` : ''}
          </p>
        </div>

        <div className={styles.actionsWrap}>
          <button
            type="button"
            className={`${styles.btn} ${styles.btnTintCyan}`}
            onClick={() => onNavigate('racks')}
          >
            <FolderTree size={15} />
            <span>Racks &amp; Shelves</span>
          </button>
          <button
            type="button"
            className={`${styles.btn} ${styles.btnTintBlue}`}
            onClick={() => onNavigate('catalog')}
          >
            <BookOpen size={15} />
            <span>Catalog</span>
          </button>
          <button
            type="button"
            className={`${styles.btn} ${styles.btnTintViolet}`}
            onClick={() => onNavigate('reports')}
          >
            <PieChart size={15} />
            <span>Visual Reports</span>
          </button>
          <button
            type="button"
            className={`${styles.btn} ${styles.btnSuccess}`}
            onClick={() => onOpenQuickIssue()}
          >
            <Plus size={15} />
            <span>Quick Issue Book</span>
          </button>
        </div>
      </div>
      {(['Student', 'Faculty', 'Staff', 'Researcher'] as const).some((tier) => (settings.policies?.[tier]?.maxBooks ?? 0) < 1) && (
        <p role="status" style={{ margin: '0 0 12px', padding: '10px 12px', borderRadius: 8, background: '#fff7ed', color: '#9a3412', fontSize: 13, lineHeight: 1.45 }}>
          Borrowing is turned off for {(['Student', 'Faculty', 'Staff', 'Researcher'] as const).filter((tier) => (settings.policies?.[tier]?.maxBooks ?? 0) < 1).join(', ')} because Max Active Books is 0. Set it in Library Settings before issuing a book.
        </p>
      )}

      {/* KPI Strip */}
      <div className="row g-2">
        <div className="col-6 col-md-4 col-xl-2">
          <div className={`${styles.kpiCard} ${styles.kpiCardBlue}`}>
            <div className={styles.kpiLabel}>Catalog Stock</div>
            <div className={`${styles.kpiValue} ${styles.summaryBlue}`}>{stats.totalCopies}</div>
            <div className={styles.kpiMeta}>{stats.totalTitles} unique titles</div>
          </div>
        </div>
        <div className="col-6 col-md-4 col-xl-2">
          <div className={`${styles.kpiCard} ${styles.kpiCardGreen}`}>
            <div className={styles.kpiLabel}>Available Now</div>
            <div className={`${styles.kpiValue} ${styles.summaryGreen}`}>
              {stats.availableCopies}
            </div>
            <div className={styles.kpiMeta}>Ready on shelf</div>
          </div>
        </div>
        <div className="col-6 col-md-4 col-xl-2">
          <div className={`${styles.kpiCard} ${styles.kpiCardPink}`}>
            <div className={styles.kpiLabel}>Issued Out</div>
            <div className={`${styles.kpiValue} ${styles.summaryPink}`}>
              {stats.issuedCount}
            </div>
            <div className={styles.kpiMeta}>{stats.activeHolds} holds queued</div>
          </div>
        </div>
        <div className="col-6 col-md-4 col-xl-2">
          <div className={`${styles.kpiCard} ${styles.kpiCardRed}`}>
            <div className={styles.kpiLabel}>Overdue Loans</div>
            <div className={`${styles.kpiValue} ${styles.summaryCrimson}`}>
              {stats.overdueLoans.length}
            </div>
            <div className={styles.kpiMeta}>Fine: {formatINR(settings.dailyFineRate)}/day</div>
          </div>
        </div>
        <div className="col-6 col-md-4 col-xl-2">
          <div className={`${styles.kpiCard} ${styles.kpiCardOrange}`}>
            <div className={styles.kpiLabel}>Unpaid Fines</div>
            <div className={`${styles.kpiValue} ${styles.summaryAmber}`}>
              {formatINR(stats.unpaidFineTotal)}
            </div>
            <div className={styles.kpiMeta}>Collected: {formatINR(stats.paidFineTotal)}</div>
          </div>
        </div>
        <div className="col-6 col-md-4 col-xl-2">
          <div className={`${styles.kpiCard} ${styles.kpiCardPurple}`}>
            <div className={styles.kpiLabel}>Members &amp; Seats</div>
            <div className={`${styles.kpiValue} ${styles.summaryPurple}`}>{stats.activeMembers}</div>
            <div className={styles.kpiMeta}>
              Reading hall: {stats.occupiedSeats}/{stats.totalSeats} seats
            </div>
          </div>
        </div>
      </div>

      {/* Live Operational Alerts Strip */}
      <div className={styles.summaryBar}>
        <span className={styles.summaryStrong}>Desk Alerts:</span>
        <button
          type="button"
          className={styles.summaryLinkBtn}
          onClick={() => onNavigate('reservations')}
        >
          <BellRing size={13} style={{ color: '#16a34a', flexShrink: 0 }} />
          <span>
            Ready Holds: <span className={styles.summaryGreen}>{stats.readyHolds}</span>
          </span>
        </button>
        <span className={styles.divider}>|</span>
        <button
          type="button"
          className={styles.summaryLinkBtn}
          onClick={() => onNavigate('acquisitions')}
        >
          <ShoppingCart size={13} style={{ color: '#4f46e5', flexShrink: 0 }} />
          <span>
            Pending POs: <span className={styles.summaryNavy}>{stats.pendingPOs}</span>
          </span>
        </button>
        <span className={styles.divider}>|</span>
        <button
          type="button"
          className={styles.summaryLinkBtn}
          onClick={() => onNavigate('serials')}
        >
          <AlertTriangle size={13} style={{ color: '#ea580c', flexShrink: 0 }} />
          <span>
            Expiring Journals: <span className={styles.summaryAmber}>{stats.expiringSerials}</span>
          </span>
        </button>
      </div>

      {/* Quick Barcode / Search Desk */}
      <div className={styles.cardBox}>
        <div className={styles.cardBoxHeader}>
          <h2 className={styles.cardBoxTitle}>Quick Issue, Return &amp; Member Lookup Counter</h2>
          <span className={styles.cellSub}>
            Scan barcode, accession no. (e.g. ACC-1002), ISBN, loan no., or member card (MEM-2026-001)
          </span>
        </div>
        <div className={styles.cardBoxBody}>
          <div className="row g-2 align-items-center">
            <div className="col-12 col-md-8">
              <div className={styles.searchWrap} style={{ height: 34 }}>
                <Search className={styles.searchIcon} />
                <input
                  type="text"
                  className={styles.searchInput}
                  style={{ height: 34 }}
                  value={quickQuery}
                  onChange={(e) => setQuickQuery(e.target.value)}
                  placeholder="Type ACC-1001, Clean Code, R-A1, Shelf 2, MEM-2026-001, or ISBN..."
                />
              </div>
            </div>
            <div className="col-12 col-md-4 d-flex gap-2 justify-content-md-end">
              <button
                type="button"
                className={`${styles.btn} ${styles.btnTintViolet}`}
                onClick={() => setCamOpen(true)}
              >
                <Camera size={14} />
                <span>Scan</span>
              </button>
              <button
                type="button"
                className={`${styles.btn} ${styles.btnTintBlue}`}
                onClick={() => onNavigate('circulation')}
              >
                <ArrowLeftRight size={14} />
                <span>Circulation Desk</span>
              </button>
              <button
                type="button"
                className={`${styles.btn} ${styles.btnSuccess}`}
                onClick={() => onOpenQuickIssue()}
              >
                <Plus size={14} />
                <span>Issue Book</span>
              </button>
            </div>
          </div>

          {quickQuery.trim() && (
            <div className="row g-2 mt-2">
              <div className="col-12 col-lg-4">
                <div className={styles.mobileMetric} style={{ height: '100%' }}>
                  <span className={styles.mobileMetricLabel}>Matching Books</span>
                  {quickMatches.books.length === 0 ? (
                    <span className={styles.cellSub}>No matching catalog titles.</span>
                  ) : (
                    quickMatches.books.map((b) => {
                      const avail = b.copies.filter((c) => c.status === 'Available').length;
                      return (
                        <div
                          key={b.id}
                          className="d-flex align-items-center justify-content-between py-1"
                          style={{ borderBottom: '1px solid #e2e8f0' }}
                        >
                          <div style={{ minWidth: 0 }}>
                            <div className={styles.cellPrimary} style={{ fontSize: 12 }}>
                              {b.title}
                            </div>
                            <div className={styles.cellSub}>
                              {b.rackShelf} · {b.callNumber} · {avail}/{b.copies.length} avail
                            </div>
                          </div>
                          <button
                            type="button"
                            className={`${styles.btn} ${styles.btnPrimary} ${styles.btnSm}`}
                            disabled={avail === 0 || b.isReferenceOnly}
                            onClick={() => onOpenQuickIssue(b.id)}
                          >
                            Issue
                          </button>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>

              <div className="col-12 col-lg-4">
                <div className={styles.mobileMetric} style={{ height: '100%' }}>
                  <span className={styles.mobileMetricLabel}>Active Loans (Quick Return)</span>
                  {quickMatches.activeLoans.length === 0 ? (
                    <span className={styles.cellSub}>No active loans match query.</span>
                  ) : (
                    quickMatches.activeLoans.map((loan) => {
                      const bk = books.find((b) => b.id === loan.bookId);
                      const mem = members.find((m) => m.id === loan.memberId);
                      return (
                        <div
                          key={loan.id}
                          className="d-flex align-items-center justify-content-between py-1"
                          style={{ borderBottom: '1px solid #e2e8f0' }}
                        >
                          <div style={{ minWidth: 0 }}>
                            <div className={styles.cellPrimary} style={{ fontSize: 12 }}>
                              {loan.accessionNo} · {bk?.title}
                            </div>
                            <div className={styles.cellSub}>
                              {mem?.name} · Due {formatShortDate(loan.dueDate)}
                            </div>
                          </div>
                          <button
                            type="button"
                            className={`${styles.btn} ${styles.btnOutline} ${styles.btnSm}`}
                            onClick={() => onQuickReturn(loan.id)}
                          >
                            Return
                          </button>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>

              <div className="col-12 col-lg-4">
                <div className={styles.mobileMetric} style={{ height: '100%' }}>
                  <span className={styles.mobileMetricLabel}>Member Quota &amp; Dues Lookup</span>
                  {quickMatches.members.length === 0 ? (
                    <span className={styles.cellSub}>No matching members found.</span>
                  ) : (
                    quickMatches.members.map((m) => {
                      const activeCnt = circulations.filter(
                        (c) => c.memberId === m.id && (c.status === 'Issued' || c.status === 'Overdue')
                      ).length;
                      const maxBooks = settings.policies[m.type].maxBooks;
                      const dueAmt = fines
                        .filter((f) => f.memberId === m.id && f.status === 'Unpaid')
                        .reduce((s, f) => s + f.amount, 0);
                      return (
                        <div
                          key={m.id}
                          className="d-flex align-items-center justify-content-between py-1"
                          style={{ borderBottom: '1px solid #e2e8f0' }}
                        >
                          <div style={{ minWidth: 0 }}>
                            <div className={styles.cellPrimary} style={{ fontSize: 12 }}>
                              {m.name} ({m.cardNo})
                            </div>
                            <div className={styles.cellSub}>
                              Quota {activeCnt}/{maxBooks} · Dues:{' '}
                              <span style={{ color: dueAmt > 0 ? '#dc2626' : '#16a34a', fontWeight: 600 }}>
                                {formatINR(dueAmt)}
                              </span>
                            </div>
                          </div>
                          <button
                            type="button"
                            className={`${styles.btn} ${styles.btnOutline} ${styles.btnSm}`}
                            disabled={m.status !== 'Active' || activeCnt >= maxBooks}
                            onClick={() => onOpenQuickIssue(undefined, m.id)}
                          >
                            Issue
                          </button>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Overdue Alerts + Colorful Shelf Donut + Subject Breakdown */}
      <div className="row g-2">
        <div className="col-12 col-lg-6">
          <div className={styles.cardBox} style={{ height: '100%' }}>
            <div className={styles.cardBoxHeader}>
              <h2 className={styles.cardBoxTitle}>
                <AlertTriangle size={14} style={{ verticalAlign: '-2px', marginRight: 6, color: '#dc2626' }} />
                Overdue Returns Requiring Action ({stats.overdueLoans.length})
              </h2>
              <button
                type="button"
                className={`${styles.btn} ${styles.btnOutline} ${styles.btnSm}`}
                onClick={() => onNavigate('circulation')}
              >
                View All
              </button>
            </div>
            <div className={styles.tableWrap}>
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th>Loan / Copy</th>
                    <th>Member</th>
                    <th>Due Date</th>
                    <th className={styles.numRight}>Est. Fine</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {stats.overdueLoans.length === 0 ? (
                    <tr>
                      <td colSpan={5} className={styles.emptyRow}>
                        <CheckCircle2 size={16} style={{ verticalAlign: '-3px', marginRight: 6, color: '#16a34a' }} />
                        No overdue books right now.
                      </td>
                    </tr>
                  ) : (
                    stats.overdueLoans.map((loan) => {
                      const book = books.find((b) => b.id === loan.bookId);
                      const member = members.find((m) => m.id === loan.memberId);
                      const calc = countChargeableOverdueDays(loan.dueDate, TODAY_ISO, settings);
                      const estFine = calc.chargeableDays * settings.dailyFineRate;
                      return (
                        <tr key={loan.id}>
                          <td>
                            <div className={styles.cellPrimary}>{book?.title ?? 'Unknown'}</div>
                            <div className={styles.cellSub}>
                              {loan.loanNo} · {loan.accessionNo}
                            </div>
                          </td>
                          <td>
                            <div className={styles.cellPrimary}>{member?.name ?? '—'}</div>
                            <div className={styles.cellSub}>
                              {member?.cardNo} · {member?.type}
                            </div>
                          </td>
                          <td>
                            <div className={styles.summaryCrimson}>{formatShortDate(loan.dueDate)}</div>
                            <div className={styles.cellSub}>
                              {calc.workingOverdueDays} working day(s)
                              {calc.excludedHolidayDays > 0 ? ` (${calc.excludedHolidayDays} hol. excl.)` : ''}
                            </div>
                          </td>
                          <td className={`${styles.numRight} ${styles.summaryAmber}`}>
                            {formatINR(estFine)}
                          </td>
                          <td>
                            <button
                              type="button"
                              className={`${styles.btn} ${styles.btnAmber} ${styles.btnSm}`}
                              onClick={() => onQuickReturn(loan.id)}
                            >
                              Return Book
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <div className="col-12 col-lg-6">
          <PieDonutChart
            title="Live Shelf & Circulation Mix"
            subtitle="Interactive copy breakdown across all racks & loans"
            data={shelfPieData}
            defaultMode="donut"
            centerLabel="Total Copies"
            formatValue={(v) => `${v} copies`}
            size={180}
          />
        </div>
      </div>

      {/* Subject Distribution Bars + Recent Circulation Activity + Quick Access */}
      <div className="row g-2">
        <div className="col-12 col-lg-4">
          <div className={styles.cardBox} style={{ height: '100%' }}>
            <div className={styles.cardBoxHeader}>
              <h2 className={styles.cardBoxTitle}>Collection by Subject</h2>
              <button
                type="button"
                className={`${styles.btn} ${styles.btnOutline} ${styles.btnSm}`}
                onClick={() => onNavigate('catalog')}
              >
                Browse
              </button>
            </div>
            <div className={styles.cardBoxBody}>
              <div className="d-flex flex-column gap-2">
                {categoryBreakdown.map(([cat, info], idx) => {
                  const pct = info.copies > 0 ? Math.round((info.available / info.copies) * 100) : 0;
                  const barCol = VIBRANT_PALETTE[idx % VIBRANT_PALETTE.length];
                  return (
                    <div key={cat}>
                      <div className="d-flex justify-content-between align-items-center mb-1" style={{ fontSize: 12 }}>
                        <span className={styles.cellPrimary}>{cat}</span>
                        <span className={styles.cellSub}>
                          {info.available}/{info.copies} avail · {info.titles} titles
                        </span>
                      </div>
                      <div
                        style={{
                          height: 6,
                          width: '100%',
                          borderRadius: 9999,
                          backgroundColor: '#f1f5f9',
                          overflow: 'hidden',
                        }}
                      >
                        <div
                          style={{
                            width: `${pct}%`,
                            height: '100%',
                            backgroundColor: barCol,
                            borderRadius: 9999,
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        <div className="col-12 col-lg-5">
          <div className={styles.cardBox} style={{ height: '100%' }}>
            <div className={styles.cardBoxHeader}>
              <h2 className={styles.cardBoxTitle}>Recent Circulation Activity</h2>
              <span className={styles.cellSub}>Latest issues &amp; returns</span>
            </div>
            <div className={styles.tableWrap}>
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th>Loan #</th>
                    <th>Book &amp; Accession</th>
                    <th>Member</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {recentLoans.map((loan) => {
                    const bk = books.find((b) => b.id === loan.bookId);
                    const mem = members.find((m) => m.id === loan.memberId);
                    const isOverdue =
                      (loan.status === 'Issued' || loan.status === 'Overdue') &&
                      diffDaysISO(TODAY_ISO, loan.dueDate) > 0;
                    const tone =
                      loan.status === 'Returned'
                        ? 'slate'
                        : isOverdue
                          ? 'red'
                          : 'indigo';
                    return (
                      <tr key={loan.id}>
                        <td className={styles.tabNums}>{loan.loanNo}</td>
                        <td>
                          <div className={styles.cellPrimary}>{bk?.title}</div>
                          <div className={styles.cellSub}>{loan.accessionNo}</div>
                        </td>
                        <td>
                          <div>{mem?.name}</div>
                          <div className={styles.cellSub}>{mem?.cardNo}</div>
                        </td>
                        <td>
                          <span className={getPillToneClass(tone)}>
                            {isOverdue ? 'Overdue' : loan.status}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <div className="col-12 col-lg-3">
          <div className={styles.cardBox} style={{ height: '100%' }}>
            <div className={styles.cardBoxHeader}>
              <h2 className={styles.cardBoxTitle}>Quick Module Access</h2>
            </div>
            <div className={styles.cardBoxBody}>
              <div className="row g-2">
                <div className="col-6 col-lg-12">
                  <button
                    type="button"
                    className={`${styles.btn} ${styles.btnTintBlue}`}
                    style={{ width: '100%', justifyContent: 'flex-start' }}
                    onClick={() => onNavigate('racks')}
                  >
                    <FolderTree size={14} />
                    <span>Racks &amp; Shelves</span>
                  </button>
                </div>
                <div className="col-6 col-lg-12">
                  <button
                    type="button"
                    className={`${styles.btn} ${styles.btnTintCyan}`}
                    style={{ width: '100%', justifyContent: 'flex-start' }}
                    onClick={() => onNavigate('reports')}
                  >
                    <PieChart size={14} />
                    <span>Pie Charts &amp; Analytics</span>
                  </button>
                </div>
                <div className="col-6 col-lg-12">
                  <button
                    type="button"
                    className={`${styles.btn} ${styles.btnTintEmerald}`}
                    style={{ width: '100%', justifyContent: 'flex-start' }}
                    onClick={() => onNavigate('requests')}
                  >
                    <BookPlus size={14} />
                    <span>ILL &amp; Book Requests</span>
                  </button>
                </div>
                <div className="col-6 col-lg-12">
                  <button
                    type="button"
                    className={`${styles.btn} ${styles.btnTintAmber}`}
                    style={{ width: '100%', justifyContent: 'flex-start' }}
                    onClick={() => onNavigate('binding')}
                  >
                    <Wrench size={14} />
                    <span>Binding &amp; Repair</span>
                  </button>
                </div>
                <div className="col-6 col-lg-12">
                  <button
                    type="button"
                    className={`${styles.btn} ${styles.btnTintViolet}`}
                    style={{ width: '100%', justifyContent: 'flex-start' }}
                    onClick={() => onNavigate('members')}
                  >
                    <Users size={14} />
                    <span>Members &amp; ID Cards</span>
                  </button>
                </div>
                <div className="col-6 col-lg-12">
                  <button
                    type="button"
                    className={`${styles.btn} ${styles.btnDanger}`}
                    style={{ width: '100%', justifyContent: 'flex-start' }}
                    onClick={() => onNavigate('fines')}
                  >
                    <IndianRupee size={14} />
                    <span>Fines &amp; Receipts</span>
                  </button>
                </div>
                <div className="col-6 col-lg-12">
                  <button
                    type="button"
                    className={`${styles.btn} ${styles.btnTintCyan}`}
                    style={{ width: '100%', justifyContent: 'flex-start' }}
                    onClick={() => onNavigate('reading-room')}
                  >
                    <Layers size={14} />
                    <span>Reading Hall Seats</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
      {camOpen && (
        <CameraScannerModal
          title="Quick Lookup Barcode / QR Scan"
          onDetected={(code) => {
            setQuickQuery(code);
            setCamOpen(false);
          }}
          onClose={() => setCamOpen(false)}
        />
      )}
    </div>
  );
}
