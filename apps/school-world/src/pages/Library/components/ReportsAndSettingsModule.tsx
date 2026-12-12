import {bookValuation,totalBookValuation,monthlyLibraryActivity} from '../libraryValues';
import { ChangeEvent, FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRightLeft,
  Award,
  BarChart3,
  BellRing,
  BookOpen,
  Building2,
  Calendar,
  Database,
  Download,
  History,
  ImagePlus,
  IndianRupee,
  KeyRound,
  Lock,
  PieChart as PieIcon,
  Printer,
  QrCode,
  RotateCcw,
  Save,
  Search,
  Send,
  ShieldCheck,
  Trash2,
  TrendingUp,
  Unlock,
  Upload,
  Users,
  X,
} from 'lucide-react';
import {
  ActivityLogEntry,
  AutoSmsConfig,
  Book,
  CirculationRecord,
  countChargeableOverdueDays,
  DbStatusSummary,
  diffDaysISO,
  DigitalResource,
  ErpDeskRole,
  FineRecord,
  formatINR,
  formatShortDate,
  LibraryAccessMode,
  LibrarySettings,
  Member,
  MemberType,
  PurchaseOrder,
  ReadingSeat,
  Reservation,
  RolePermissionSet,
  SchoolTenant,
  SerialSubscription,
  SmsDispatchLog,
  StockAuditSession,
  TODAY_ISO,
  Vendor,
} from '../types';
import {
  ChartDatum,
  CirculationActivityChart,
  HorizontalBarChart,
  PieDonutChart,
  VIBRANT_PALETTE,
} from './Charts';
import { exportCsvFile, getPillToneClass } from './ModuleShared';
import styles from './LibraryStyles.module.css';

interface ReportsModuleProps {
  books: Book[];
  members: Member[];
  circulations: CirculationRecord[];
  fines: FineRecord[];
  reservations: Reservation[];
  vendors: Vendor[];
  purchaseOrders: PurchaseOrder[];
  serials: SerialSubscription[];
  digitalResources: DigitalResource[];
  seats: ReadingSeat[];
  auditSessions: StockAuditSession[];
  activityLogs?: ActivityLogEntry[];
  settings: LibrarySettings;
  onNotify: (msg: string) => void;
}

type ReportTab =
  | 'analytics'
  | 'overdue'
  | 'inventory'
  | 'fines'
  | 'circulation'
  | 'members-summary'
  | 'procurement'
  | 'activity';

export function ReportsModule({
  books,
  members,
  circulations,
  fines,
  reservations,
  vendors,
  purchaseOrders,
  serials,
  digitalResources,
  seats,
  auditSessions,
  activityLogs = [],
  settings,
  onNotify,
}: ReportsModuleProps) {
  const [reportType, setReportType] = useState<ReportTab>('analytics');
  const [categoryMetric, setCategoryMetric] = useState<'copies' | 'value'>('copies');
  const [tableSearch, setTableSearch] = useState('');

  const overdueRows = useMemo(
    () =>
      circulations.filter(
        (c) =>
          (c.status === 'Issued' || c.status === 'Overdue') &&
          diffDaysISO(TODAY_ISO, c.dueDate) > 0
      ),
    [circulations]
  );

  // Executive KPI computations
  const kpis = useMemo(() => {
    const totalCopies = books.reduce((s, b) => s + b.copies.length, 0);
    const totalValuation = totalBookValuation(books);
    const issuedCopies = books.reduce(
      (s, b) => s + b.copies.filter((c) => c.status === 'Issued').length,
      0
    );
    const circulationRate = totalCopies > 0 ? Math.round((issuedCopies / totalCopies) * 100) : 0;

    const paidFines = fines.filter((f) => f.status === 'Paid').reduce((s, f) => s + f.amount, 0);
    const unpaidFines = fines.filter((f) => f.status === 'Unpaid').reduce((s, f) => s + f.amount, 0);
    const totalCollectable = paidFines + unpaidFines;
    const recoveryRate =
      totalCollectable > 0 ? Math.round((paidFines / totalCollectable) * 100) : null;

    const accruedOverdue = overdueRows.reduce((s, r) => {
      const calc = countChargeableOverdueDays(r.dueDate, TODAY_ISO, settings);
      return s + calc.chargeableDays * settings.dailyFineRate;
    }, 0);

    const poSpend = purchaseOrders
      .filter((p) => p.status !== 'Cancelled')
      .reduce((s, p) => s + p.quantity * p.unitPrice, 0);
    const serialSpend = serials.reduce((s, x) => s + x.annualCost, 0);
    const digitalViews = digitalResources.reduce((s, d) => s + d.downloads, 0);

    return {
      totalCopies,
      totalValuation,
      issuedCopies,
      circulationRate,
      paidFines,
      unpaidFines,
      recoveryRate,
      accruedOverdue,
      poSpend,
      serialSpend,
      digitalViews,
    };
  }, [books, fines, overdueRows, settings, purchaseOrders, serials, digitalResources]);

  // Chart 1: Subject Category Distribution (Copies or Valuation)
  const categoryPieData: ChartDatum[] = useMemo(() => {
    const map = new Map<string, { copies: number; value: number | null; titles: number }>();
    books.forEach((b) => {
      const prev = map.get(b.category) ?? { copies: 0, value: 0, titles: 0 };
      prev.copies += b.copies.length;
      const value=bookValuation(b);prev.value=prev.value==null||value==null?null:prev.value+value;
      prev.titles += 1;
      map.set(b.category, prev);
    });
    return Array.from(map.entries())
      .sort((a, b) =>
        categoryMetric === 'copies' ? b[1].copies - a[1].copies : (b[1].value??-1) - (a[1].value??-1)
      )
      .map(([cat, info], idx) => ({
        label: cat,
        value: categoryMetric === 'copies' ? info.copies : info.value,
        color: VIBRANT_PALETTE[idx % VIBRANT_PALETTE.length],
        subLabel: `${info.titles} titles · ${info.copies} copies`,
      }));
  }, [books, categoryMetric]);

  // Chart 2: Copy Status & Shelf Health
  const copyHealthPieData: ChartDatum[] = useMemo(() => {
    const counts = { Available: 0, Issued: 0, Reserved: 0, Repair: 0, Lost: 0 };
    books.forEach((b) =>
      b.copies.forEach((c) => {
        counts[c.status] = (counts[c.status] ?? 0) + 1;
      })
    );
    return [
      { label: 'Available on Shelf', value: counts.Available, color: '#10b981' },
      { label: 'Issued Out', value: counts.Issued, color: '#4f46e5' },
      { label: 'Reserved / On Hold', value: counts.Reserved, color: '#f59e0b' },
      { label: 'Under Repair / Binding', value: counts.Repair, color: '#f97316' },
      { label: 'Lost / Written Off', value: counts.Lost, color: '#ef4444' },
    ];
  }, [books]);

  // Chart 3: Fines Breakdown by Reason
  const fineReasonPieData: ChartDatum[] = useMemo(() => {
    const map = new Map<string, { amount: number; count: number }>();
    fines.forEach((f) => {
      const prev = map.get(f.reason) ?? { amount: 0, count: 0 };
      prev.amount += f.amount;
      prev.count += 1;
      map.set(f.reason, prev);
    });
    const reasonColors: Record<string, string> = {
      'Late Return': '#f59e0b',
      'Damaged Book': '#f97316',
      'Lost Book': '#ef4444',
      'Card Replacement': '#0ea5e9',
      Other: '#8b5cf6',
    };
    return Array.from(map.entries()).map(([reason, info], idx) => ({
      label: reason,
      value: info.amount,
      color: reasonColors[reason] || VIBRANT_PALETTE[idx % VIBRANT_PALETTE.length],
      subLabel: `${info.count} penalty record(s)`,
    }));
  }, [fines]);

  // Chart 4: Member Tier Borrowing Share
  const memberTierPieData: ChartDatum[] = useMemo(() => {
    const map = new Map<MemberType, { members: number; loans: number }>([
      ['Student', { members: 0, loans: 0 }],
      ['Faculty', { members: 0, loans: 0 }],
      ['Researcher', { members: 0, loans: 0 }],
      ['Staff', { members: 0, loans: 0 }],
    ]);
    members.forEach((m) => {
      const entry = map.get(m.type);
      if (entry) entry.members += 1;
    });
    circulations.forEach((c) => {
      const mem = members.find((m) => m.id === c.memberId);
      if (mem) {
        const entry = map.get(mem.type);
        if (entry) entry.loans += 1;
      }
    });
    const colors: Record<MemberType, string> = {
      Student: '#4f46e5',
      Faculty: '#10b981',
      Researcher: '#0ea5e9',
      Staff: '#ec4899',
    };
    return Array.from(map.entries()).map(([tier, info]) => ({
      label: `${tier}s`,
      value: info.loans,
      color: colors[tier],
      subLabel: `${info.members} registered · ${info.loans} total loans`,
    }));
  }, [members, circulations]);

  // Chart 5: Budget & Spend Allocation Pie (Books POs vs Serials vs Paid Fines Offset)
  const budgetAllocationPie: ChartDatum[] = useMemo(() => {
    const receivedVal = purchaseOrders
      .filter((p) => p.status === 'Received')
      .reduce((s, p) => s + p.quantity * p.unitPrice, 0);
    const pipelineVal = purchaseOrders
      .filter((p) => p.status !== 'Received' && p.status !== 'Cancelled')
      .reduce((s, p) => s + p.quantity * p.unitPrice, 0);
    const serialVal = serials.reduce((s, x) => s + x.annualCost, 0);
    return [
      { label: 'Received Book POs', value: receivedVal, color: '#10b981' },
      { label: 'Active PO Pipeline', value: pipelineVal, color: '#0ea5e9' },
      { label: 'Serials & Journals', value: serialVal, color: '#8b5cf6' },
      { label: 'Pending Fine Recovery', value: kpis.unpaidFines, color: '#f59e0b' },
    ];
  }, [purchaseOrders, serials, kpis.unpaidFines]);

  // Chart 6: Reading Room & Audit Readiness Bar Data
  const departmentBorrowBars = useMemo(() => {
    const deptMap = new Map<string, { loans: number; active: number }>();
    circulations.forEach((c) => {
      const mem = members.find((m) => m.id === c.memberId);
      const dept = mem?.department || 'General';
      const prev = deptMap.get(dept) ?? { loans: 0, active: 0 };
      prev.loans += 1;
      if (c.status === 'Issued' || c.status === 'Overdue') prev.active += 1;
      deptMap.set(dept, prev);
    });
    return Array.from(deptMap.entries())
      .sort((a, b) => b[1].loans - a[1].loans)
      .slice(0, 6)
      .map(([dept, stats], idx) => ({
        label: dept,
        value: stats.loans,
        secondaryValue: stats.active,
        color: VIBRANT_PALETTE[idx % VIBRANT_PALETTE.length],
        secondaryColor: '#10b981',
        meta: `${stats.active} active`,
      }));
  }, [circulations, members]);

  // Counts come only from saved circulation rows and the server calendar.
  const monthlyTrend=useMemo(()=>monthlyLibraryActivity(circulations,TODAY_ISO),[circulations,TODAY_ISO]);

  // Top Borrowed Titles & Top Active Members
  const topBooks = useMemo(() => {
    const counts = new Map<number, number>();
    circulations.forEach((c) => counts.set(c.bookId, (counts.get(c.bookId) ?? 0) + 1));
    return books
      .map((b) => ({
        book: b,
        borrows: counts.get(b.id) ?? 0,
        holds: reservations.filter((r) => r.bookId === b.id && r.status !== 'Cancelled').length,
      }))
      .sort((a, b) => b.borrows - a.borrows || b.holds - a.holds)
      .slice(0, 5);
  }, [books, circulations, reservations]);

  const memberSummaryRows = useMemo(() => {
    const q = tableSearch.trim().toLowerCase();
    return members
      .map((m) => {
        const myLoans = circulations.filter((c) => c.memberId === m.id);
        const activeCount = myLoans.filter(
          (c) => c.status === 'Issued' || c.status === 'Overdue'
        ).length;
        const overdueCount = myLoans.filter(
          (c) =>
            (c.status === 'Issued' || c.status === 'Overdue') &&
            diffDaysISO(TODAY_ISO, c.dueDate) > 0
        ).length;
        const paidFine = fines
          .filter((f) => f.memberId === m.id && f.status === 'Paid')
          .reduce((s, f) => s + f.amount, 0);
        const unpaidFine = fines
          .filter((f) => f.memberId === m.id && f.status === 'Unpaid')
          .reduce((s, f) => s + f.amount, 0);
        return {
          member: m,
          totalLoans: myLoans.length,
          activeCount,
          overdueCount,
          paidFine,
          unpaidFine,
        };
      })
      .filter((row) => {
        if (!q) return true;
        return (
          row.member.name.toLowerCase().includes(q) ||
          row.member.cardNo.toLowerCase().includes(q) ||
          row.member.department.toLowerCase().includes(q)
        );
      });
  }, [members, circulations, fines, tableSearch]);

  const handleExportCurrent = () => {
    if (reportType === 'overdue') {
      exportCsvFile(
        'overdue-defaulters-report.csv',
        [
          'Loan No',
          'Book',
          'Accession',
          'Member',
          'Due Date',
          'Working Days Late',
          'Excluded Holidays',
          'Est Fine',
        ],
        overdueRows.map((r) => {
          const calc = countChargeableOverdueDays(r.dueDate, TODAY_ISO, settings);
          return [
            r.loanNo,
            books.find((b) => b.id === r.bookId)?.title ?? '',
            r.accessionNo,
            members.find((m) => m.id === r.memberId)?.name ?? '',
            r.dueDate,
            calc.workingOverdueDays,
            calc.excludedHolidayDays,
            calc.chargeableDays * settings.dailyFineRate,
          ];
        })
      );
    } else if (reportType === 'activity') {
      exportCsvFile(
        'staff-activity-audit-log.csv',
        ['Log ID', 'Timestamp', 'Actor', 'Module', 'Action', 'Details'],
        activityLogs.map((l) => [l.id, l.timestamp, l.actor, l.module, l.action, l.details])
      );
    } else if (reportType === 'inventory' || reportType === 'analytics') {
      exportCsvFile(
        'inventory-valuation-report.csv',
        ['ISBN', 'Title', 'Category', 'Copies', 'Available', 'Unit Price', 'Total Value'],
        books.map((b) => [
          b.isbn,
          b.title,
          b.category,
          b.copies.length,
          b.copies.filter((c) => c.status === 'Available').length,
          b.price,
          bookValuation(b) ?? '',
        ])
      );
    } else if (reportType === 'fines') {
      exportCsvFile(
        'fines-financial-report.csv',
        ['Fine No', 'Member', 'Reason', 'Amount', 'Status', 'Payment Mode', 'Receipt'],
        fines.map((f) => [
          f.fineNo,
          members.find((m) => m.id === f.memberId)?.name ?? '',
          f.reason,
          f.amount,
          f.status,
          f.paymentMode ?? '',
          f.receiptNo ?? '',
        ])
      );
    } else if (reportType === 'members-summary') {
      exportCsvFile(
        'member-activity-summary.csv',
        ['Card No', 'Member', 'Tier', 'Department', 'Total Loans', 'Active', 'Overdue', 'Paid Fines', 'Unpaid Fines'],
        memberSummaryRows.map((r) => [
          r.member.cardNo,
          r.member.name,
          r.member.type,
          r.member.department,
          r.totalLoans,
          r.activeCount,
          r.overdueCount,
          r.paidFine,
          r.unpaidFine,
        ])
      );
    } else if (reportType === 'procurement') {
      exportCsvFile(
        'acquisitions-and-serials-spend.csv',
        ['Type', 'Reference', 'Title', 'Vendor', 'Amount', 'Status'],
        [
          ...purchaseOrders.map((po) => [
            'Purchase Order',
            po.poNumber,
            po.bookTitle,
            vendors.find((v) => v.id === po.vendorId)?.name ?? '',
            po.quantity * po.unitPrice,
            po.status,
          ]),
          ...serials.map((s) => [
            'Serial Subscription',
            s.issn,
            s.title,
            s.vendorName,
            s.annualCost,
            s.status,
          ]),
        ]
      );
    } else {
      exportCsvFile(
        'circulation-activity-report.csv',
        ['Loan No', 'Book', 'Member', 'Issue Date', 'Due Date', 'Return Date', 'Renewals', 'Status'],
        circulations.map((c) => [
          c.loanNo,
          books.find((b) => b.id === c.bookId)?.title ?? '',
          members.find((m) => m.id === c.memberId)?.name ?? '',
          c.issueDate,
          c.dueDate,
          c.returnDate ?? '',
          c.renewalCount,
          c.status,
        ])
      );
    }
    onNotify('Report exported as CSV');
  };

  return (
    <div className={styles.modulePage}>
      <div className={styles.topHeaderRow}>
        <div className={styles.pageHeadingGroup}>
          <h1 className={styles.pageTitle}>Reports &amp; Visual Analytics</h1>
          <p className={styles.pageSub}>
            Interactive pie charts, circulation trends, financial recovery breakdowns, and printable registers
          </p>
        </div>
        <div className={styles.actionsWrap}>
          <button
            type="button"
            className={`${styles.btn} ${styles.btnTintViolet}`}
            onClick={() => {
              onNotify('Opening print preview...');
              window.print();
            }}
          >
            <Printer size={14} />
            <span>Print Report</span>
          </button>
          <button
            type="button"
            className={`${styles.btn} ${styles.btnSuccess}`}
            onClick={handleExportCurrent}
          >
            <Download size={14} />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {/* Executive KPI Strip with Colorful Accents */}
      <div className="row g-2">
        <div className="col-6 col-md-4 col-xl-2">
          <div className={styles.kpiCard}>
            <div className={styles.kpiLabel}>Collection Value</div>
            <div className={styles.kpiValue} style={{ color: '#1e2978' }}>
              {formatINR(kpis.totalValuation)}
            </div>
            <div className={styles.kpiMeta}>{kpis.totalCopies} total shelf copies</div>
          </div>
        </div>
        <div className="col-6 col-md-4 col-xl-2">
          <div className={styles.kpiCard}>
            <div className={styles.kpiLabel}>Circulation Rate</div>
            <div className={styles.kpiValue} style={{ color: '#4f46e5' }}>
              {kpis.circulationRate}%
            </div>
            <div className={styles.kpiMeta}>{kpis.issuedCopies} copies currently out</div>
          </div>
        </div>
        <div className="col-6 col-md-4 col-xl-2">
          <div className={styles.kpiCard}>
            <div className={styles.kpiLabel}>Fine Recovery</div>
            <div className={styles.kpiValue} style={{ color: '#10b981' }}>
              {kpis.recoveryRate==null?'—':`${kpis.recoveryRate}%`}
            </div>
            <div className={styles.kpiMeta}>Collected: {formatINR(kpis.paidFines)}</div>
          </div>
        </div>
        <div className="col-6 col-md-4 col-xl-2">
          <div className={styles.kpiCard}>
            <div className={styles.kpiLabel}>Overdue Exposure</div>
            <div className={styles.kpiValue} style={{ color: '#ef4444' }}>
              {formatINR(kpis.unpaidFines + kpis.accruedOverdue)}
            </div>
            <div className={styles.kpiMeta}>{overdueRows.length} active overdue loans</div>
          </div>
        </div>
        <div className="col-6 col-md-4 col-xl-2">
          <div className={styles.kpiCard}>
            <div className={styles.kpiLabel}>Procurement + Serials</div>
            <div className={styles.kpiValue} style={{ color: '#0ea5e9' }}>
              {formatINR(kpis.poSpend + kpis.serialSpend)}
            </div>
            <div className={styles.kpiMeta}>
              {purchaseOrders.length} POs · {serials.length} journals
            </div>
          </div>
        </div>
        <div className="col-6 col-md-4 col-xl-2">
          <div className={styles.kpiCard}>
            <div className={styles.kpiLabel}>E-Library &amp; Seats</div>
            <div className={styles.kpiValue} style={{ color: '#8b5cf6' }}>
              {kpis.digitalViews}
            </div>
            <div className={styles.kpiMeta}>
              Digital views · {seats.filter((s) => s.status === 'Occupied').length}/{seats.length} seats
            </div>
          </div>
        </div>
      </div>

      {/* Report Tab Switcher */}
      <div className={styles.tableCard}>
        <div className={styles.viewToggleBar}>
          <div className={styles.segmented}>
            {(
              [
                ['analytics', 'Visual Charts & Pie Reports'],
                ['overdue', `Overdue (${overdueRows.length})`],
                ['inventory', `Inventory (${books.length})`],
                ['fines', `Fines (${fines.length})`],
                ['circulation', `Circulation (${circulations.length})`],
                ['members-summary', `Members (${members.length})`],
                ['procurement', `Spend (${purchaseOrders.length + serials.length})`],
                ['activity', `Activity Log (${activityLogs.length})`],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                className={`${styles.tabBtn} ${reportType === key ? styles.tabBtnActive : ''}`}
                onClick={() => setReportType(key)}
              >
                {key === 'analytics' && <PieIcon size={13} />}
                {key === 'activity' && <History size={13} />}
                <span>{label}</span>
              </button>
            ))}
          </div>

          {reportType !== 'analytics' && (
            <div className={styles.searchWrap} style={{ maxWidth: 240, flex: '0 1 240px' }}>
              <Search className={styles.searchIcon} />
              <input
                className={styles.searchInput}
                value={tableSearch}
                onChange={(e) => setTableSearch(e.target.value)}
                placeholder="Filter table rows..."
              />
            </div>
          )}
        </div>

        {reportType === 'analytics' ? (
          <div style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 12 }}>
            {/* Row 1: Category Pie Chart + Shelf Health Donut Chart */}
            <div className="row g-2">
              <div className="col-12 col-lg-6">
                <div className="d-flex flex-column gap-2" style={{ height: '100%' }}>
                  <div className="d-flex justify-content-end">
                    <div className={styles.segmented}>
                      <button
                        type="button"
                        className={`${styles.tabBtn} ${categoryMetric === 'copies' ? styles.tabBtnActive : ''}`}
                        style={{ height: 24, fontSize: 11 }}
                        onClick={() => setCategoryMetric('copies')}
                      >
                        <BookOpen size={12} />
                        <span>By Copies Count</span>
                      </button>
                      <button
                        type="button"
                        className={`${styles.tabBtn} ${categoryMetric === 'value' ? styles.tabBtnActive : ''}`}
                        style={{ height: 24, fontSize: 11 }}
                        onClick={() => setCategoryMetric('value')}
                      >
                        <IndianRupee size={12} />
                        <span>By Asset Value (₹)</span>
                      </button>
                    </div>
                  </div>
                  <PieDonutChart
                    title="Collection Mix by Subject Category"
                    subtitle={
                      categoryMetric === 'copies'
                        ? 'Distribution of physical accession copies across subjects'
                        : 'Asset valuation share by subject department'
                    }
                    data={categoryPieData}
                    defaultMode="pie"
                    centerLabel={categoryMetric === 'copies' ? 'Copies' : 'Value'}
                    formatValue={(v) => (categoryMetric === 'copies' ? `${v} copies` : formatINR(v))}
                  />
                </div>
              </div>

              <div className="col-12 col-lg-6">
                <PieDonutChart
                  title="Shelf Health & Copy Status Distribution"
                  subtitle="Real-time status of every barcoded book copy across stacks"
                  data={copyHealthPieData}
                  defaultMode="donut"
                  centerLabel="All Copies"
                  formatValue={(v) => `${v} copies`}
                />
              </div>
            </div>

            {/* Row 2: Fines Pie + Member Tier Pie + Budget Allocation Pie */}
            <div className="row g-2">
              <div className="col-12 col-lg-4">
                <PieDonutChart
                  title="Fines & Penalties by Reason"
                  subtitle="Financial distribution across late, damage & lost claims"
                  data={fineReasonPieData}
                  defaultMode="donut"
                  centerLabel="Total Billed"
                  formatValue={(v) => formatINR(v)}
                  size={168}
                  legendPosition="bottom"
                />
              </div>
              <div className="col-12 col-lg-4">
                <PieDonutChart
                  title="Borrowing Share by Member Tier"
                  subtitle="Total circulation transactions per membership tier"
                  data={memberTierPieData}
                  defaultMode="pie"
                  centerLabel="Loans"
                  formatValue={(v) => `${v} loans`}
                  size={168}
                  legendPosition="bottom"
                />
              </div>
              <div className="col-12 col-lg-4">
                <PieDonutChart
                  title="Acquisitions & Periodicals Spend"
                  subtitle="Budget distribution across POs, journals & pending recovery"
                  data={budgetAllocationPie}
                  defaultMode="donut"
                  centerLabel="Budget"
                  formatValue={(v) => formatINR(v)}
                  size={168}
                  legendPosition="bottom"
                />
              </div>
            </div>

            {/* Row 3: Monthly Multi-Series Trend Chart + Department Borrowing Bar Chart */}
            <div className="row g-2">
              <div className="col-12 col-lg-7">
                <CirculationActivityChart data={monthlyTrend} />
              </div>
              <div className="col-12 col-lg-5">
                <HorizontalBarChart
                  title="Borrowing Volume by Department"
                  subtitle="Total loans vs currently active books per department"
                  items={departmentBorrowBars}
                  primaryLegend="Total Loans"
                  secondaryLegend="Active Now"
                  formatValue={(v) => `${v} loans`}
                />
              </div>
            </div>

            {/* Row 4: Top Circulating Titles + Audit & Seat Utilization Snapshot */}
            <div className="row g-2">
              <div className="col-12 col-lg-7">
                <div className={styles.cardBox} style={{ height: '100%' }}>
                  <div className={styles.cardBoxHeader}>
                    <h3 className={styles.cardBoxTitle}>
                      <Award size={14} style={{ verticalAlign: '-2px', marginRight: 6, color: '#f59e0b' }} />
                      Most Circulated &amp; High-Demand Titles
                    </h3>
                    <span className={styles.cellSub}>Ranked by total issues + holds</span>
                  </div>
                  <div className={styles.tableWrap}>
                    <table className={styles.table}>
                      <thead>
                        <tr>
                          <th>#</th>
                          <th>Title &amp; Category</th>
                          <th className={styles.numRight}>Copies</th>
                          <th className={styles.numRight}>Total Issues</th>
                          <th className={styles.numRight}>Holds</th>
                        </tr>
                      </thead>
                      <tbody>
                        {topBooks.map((item, idx) => (
                          <tr key={item.book.id}>
                            <td className={styles.tabNums}>
                              <span
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  width: 22,
                                  height: 22,
                                  borderRadius: 6,
                                  backgroundColor: VIBRANT_PALETTE[idx % VIBRANT_PALETTE.length],
                                  color: '#ffffff',
                                  fontSize: 11,
                                  fontWeight: 700,
                                }}
                              >
                                {idx + 1}
                              </span>
                            </td>
                            <td>
                              <div className={styles.cellPrimary}>{item.book.title}</div>
                              <div className={styles.cellSub}>
                                {item.book.author} · {item.book.category}
                              </div>
                            </td>
                            <td className={`${styles.numRight} ${styles.tabNums}`}>
                              {item.book.copies.length}
                            </td>
                            <td className={`${styles.numRight} ${styles.tabNums} ${styles.cellPrimary}`}>
                              {item.borrows}
                            </td>
                            <td className={`${styles.numRight} ${styles.tabNums}`}>{item.holds}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>

              <div className="col-12 col-lg-5">
                <div className={styles.cardBox} style={{ height: '100%' }}>
                  <div className={styles.cardBoxHeader}>
                    <h3 className={styles.cardBoxTitle}>
                      <TrendingUp size={14} style={{ verticalAlign: '-2px', marginRight: 6, color: '#10b981' }} />
                      Operational Health Snapshot
                    </h3>
                    <span className={styles.cellSub}>Audit, seats &amp; digital usage</span>
                  </div>
                  <div className={styles.cardBoxBody}>
                    <div className="d-flex flex-column gap-2">
                      {(['Silent Study', 'Reference Hall', 'Digital Cubicle'] as const).map(
                        (zone, idx) => {
                          const zSeats = seats.filter((s) => s.zone === zone);
                          const zOcc = zSeats.filter((s) => s.status === 'Occupied').length;
                          const pct =
                            zSeats.length > 0 ? Math.round((zOcc / zSeats.length) * 100) : 0;
                          const col = ['#4f46e5', '#0ea5e9', '#8b5cf6'][idx];
                          return (
                            <div key={zone}>
                              <div className="d-flex justify-content-between mb-1" style={{ fontSize: 12 }}>
                                <span className={styles.cellPrimary}>{zone}</span>
                                <span className={styles.cellSub}>
                                  {zOcc}/{zSeats.length} occupied ({pct}%)
                                </span>
                              </div>
                              <div
                                style={{
                                  height: 7,
                                  borderRadius: 9999,
                                  backgroundColor: '#f1f5f9',
                                  overflow: 'hidden',
                                }}
                              >
                                <div
                                  style={{
                                    width: `${pct}%`,
                                    height: '100%',
                                    backgroundColor: col,
                                    borderRadius: 9999,
                                  }}
                                />
                              </div>
                            </div>
                          );
                        }
                      )}

                      <div
                        className="pt-2 mt-1 d-flex flex-column gap-1"
                        style={{ borderTop: '1px solid #f1f5f9', fontSize: 12 }}
                      >
                        <div className={styles.kvRow}>
                          <span className={styles.kvKey}>Latest Stock Audit</span>
                          <span className={styles.kvVal}>
                            {auditSessions[0]?.auditCode || 'None'} ({auditSessions[0]?.status || '—'})
                          </span>
                        </div>
                        <div className={styles.kvRow}>
                          <span className={styles.kvKey}>Active Reservations Queue</span>
                          <span className={styles.kvVal}>
                            {reservations.filter((r) => r.status === 'Waiting' || r.status === 'Ready').length} active holds
                          </span>
                        </div>
                        <div className={styles.kvRow}>
                          <span className={styles.kvKey}>Digital License Capacity</span>
                          <span className={styles.kvVal}>
                            {digitalResources.reduce((s, d) => s + d.activeUsers, 0)} /{' '}
                            {digitalResources.reduce((s, d) => s + d.licenseSeats, 0)} seats active
                          </span>
                        </div>
                        <div className={styles.kvRow}>
                          <span className={styles.kvKey}>Expiring Print Serials</span>
                          <span className={styles.kvVal} style={{ color: '#d97706' }}>
                            {serials.filter((s) => s.status !== 'Active').length} subscription(s)
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className={styles.tableWrap}>
            {reportType === 'overdue' && (
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th>Loan #</th>
                    <th>Borrower</th>
                    <th>Book &amp; Copy</th>
                    <th>Due Date</th>
                    <th className={styles.numRight}>Late Days</th>
                    <th className={styles.numRight}>Accrued Fine</th>
                  </tr>
                </thead>
                <tbody>
                  {overdueRows
                    .filter((r) => {
                      const q = tableSearch.trim().toLowerCase();
                      if (!q) return true;
                      const bTitle = books.find((b) => b.id === r.bookId)?.title ?? '';
                      const mName = members.find((m) => m.id === r.memberId)?.name ?? '';
                      return (
                        r.loanNo.toLowerCase().includes(q) ||
                        bTitle.toLowerCase().includes(q) ||
                        mName.toLowerCase().includes(q)
                      );
                    })
                    .map((r) => {
                      const calc = countChargeableOverdueDays(r.dueDate, TODAY_ISO, settings);
                      const fine = calc.chargeableDays * settings.dailyFineRate;
                      const mem = members.find((m) => m.id === r.memberId);
                      return (
                        <tr key={r.id}>
                          <td className={styles.tabNums}>{r.loanNo}</td>
                          <td>
                            <div className={styles.cellPrimary}>{mem?.name}</div>
                            <div className={styles.cellSub}>
                              {mem?.cardNo} · {mem?.phone}
                            </div>
                          </td>
                          <td>
                            {books.find((b) => b.id === r.bookId)?.title} ({r.accessionNo})
                          </td>
                          <td className={styles.tabNums}>{formatShortDate(r.dueDate)}</td>
                          <td className={`${styles.numRight} ${styles.summaryCrimson}`}>
                            {calc.workingOverdueDays}
                            {calc.excludedHolidayDays > 0 ? ` (-${calc.excludedHolidayDays} hol.)` : ''}
                          </td>
                          <td className={`${styles.numRight} ${styles.tabNums}`}>{formatINR(fine)}</td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>
            )}

            {reportType === 'inventory' && (
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th>Call No.</th>
                    <th>Title</th>
                    <th>Category</th>
                    <th className={styles.numRight}>Copies</th>
                    <th className={styles.numRight}>Available</th>
                    <th className={styles.numRight}>Unit Price</th>
                    <th className={styles.numRight}>Total Value</th>
                  </tr>
                </thead>
                <tbody>
                  {books
                    .filter((b) => {
                      const q = tableSearch.trim().toLowerCase();
                      return (
                        !q ||
                        b.title.toLowerCase().includes(q) ||
                        b.category.toLowerCase().includes(q) ||
                        b.isbn.toLowerCase().includes(q)
                      );
                    })
                    .map((b) => (
                      <tr key={b.id}>
                        <td className={styles.tabNums}>{b.callNumber}</td>
                        <td>
                          <div className={styles.cellPrimary}>{b.title}</div>
                          <div className={styles.cellSub}>
                            {b.author} · {b.rackShelf}
                          </div>
                        </td>
                        <td>{b.category}</td>
                        <td className={`${styles.numRight} ${styles.tabNums}`}>{b.copies.length}</td>
                        <td className={`${styles.numRight} ${styles.tabNums} ${styles.summaryGreen}`}>
                          {b.copies.filter((c) => c.status === 'Available').length}
                        </td>
                        <td className={`${styles.numRight} ${styles.tabNums}`}>
                          {formatINR(b.price)}
                        </td>
                        <td className={`${styles.numRight} ${styles.tabNums} ${styles.cellPrimary}`}>
                          {formatINR(bookValuation(b))}
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            )}

            {reportType === 'fines' && (
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th>Fine #</th>
                    <th>Member</th>
                    <th>Reason</th>
                    <th className={styles.numRight}>Amount</th>
                    <th>Status</th>
                    <th>Mode &amp; Receipt</th>
                  </tr>
                </thead>
                <tbody>
                  {fines
                    .filter((f) => {
                      const q = tableSearch.trim().toLowerCase();
                      const mName = members.find((m) => m.id === f.memberId)?.name ?? '';
                      return (
                        !q ||
                        f.fineNo.toLowerCase().includes(q) ||
                        mName.toLowerCase().includes(q) ||
                        f.reason.toLowerCase().includes(q)
                      );
                    })
                    .map((f) => (
                      <tr key={f.id}>
                        <td className={styles.tabNums}>{f.fineNo}</td>
                        <td>{members.find((m) => m.id === f.memberId)?.name}</td>
                        <td>
                          <div>{f.reason}</div>
                          {f.bookTitle && <div className={styles.cellSub}>{f.bookTitle}</div>}
                        </td>
                        <td className={`${styles.numRight} ${styles.tabNums}`}>
                          {formatINR(f.amount)}
                        </td>
                        <td>
                          <span
                            className={getPillToneClass(
                              f.status === 'Paid' ? 'green' : f.status === 'Unpaid' ? 'red' : 'slate'
                            )}
                          >
                            {f.status}
                          </span>
                        </td>
                        <td className={styles.tabNums}>
                          {f.receiptNo ? `${f.paymentMode} · ${f.receiptNo}` : '—'}
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            )}

            {reportType === 'circulation' && (
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th>Loan #</th>
                    <th>Book &amp; Copy</th>
                    <th>Member</th>
                    <th>Issue</th>
                    <th>Due / Return</th>
                    <th className={styles.numRight}>Renewals</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {circulations
                    .filter((c) => {
                      const q = tableSearch.trim().toLowerCase();
                      const bTitle = books.find((b) => b.id === c.bookId)?.title ?? '';
                      const mName = members.find((m) => m.id === c.memberId)?.name ?? '';
                      return (
                        !q ||
                        c.loanNo.toLowerCase().includes(q) ||
                        bTitle.toLowerCase().includes(q) ||
                        mName.toLowerCase().includes(q)
                      );
                    })
                    .map((c) => (
                      <tr key={c.id}>
                        <td className={styles.tabNums}>{c.loanNo}</td>
                        <td>
                          <div className={styles.cellPrimary}>
                            {books.find((b) => b.id === c.bookId)?.title}
                          </div>
                          <div className={styles.cellSub}>{c.accessionNo}</div>
                        </td>
                        <td>{members.find((m) => m.id === c.memberId)?.name}</td>
                        <td className={styles.tabNums}>{formatShortDate(c.issueDate)}</td>
                        <td className={styles.tabNums}>
                          {c.returnDate ? formatShortDate(c.returnDate) : formatShortDate(c.dueDate)}
                        </td>
                        <td className={`${styles.numRight} ${styles.tabNums}`}>{c.renewalCount}</td>
                        <td>
                          <span
                            className={getPillToneClass(
                              c.status === 'Returned'
                                ? 'green'
                                : c.status === 'Overdue'
                                  ? 'red'
                                  : 'indigo'
                            )}
                          >
                            {c.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            )}

            {reportType === 'members-summary' && (
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th>Card #</th>
                    <th>Member &amp; Dept</th>
                    <th>Tier</th>
                    <th className={styles.numRight}>Total Loans</th>
                    <th className={styles.numRight}>Active</th>
                    <th className={styles.numRight}>Overdue</th>
                    <th className={styles.numRight}>Paid Fines</th>
                    <th className={styles.numRight}>Unpaid Dues</th>
                  </tr>
                </thead>
                <tbody>
                  {memberSummaryRows.map((r) => (
                    <tr key={r.member.id}>
                      <td className={styles.tabNums}>{r.member.cardNo}</td>
                      <td>
                        <div className={styles.cellPrimary}>{r.member.name}</div>
                        <div className={styles.cellSub}>{r.member.department}</div>
                      </td>
                      <td>{r.member.type}</td>
                      <td className={`${styles.numRight} ${styles.tabNums}`}>{r.totalLoans}</td>
                      <td className={`${styles.numRight} ${styles.tabNums}`}>{r.activeCount}</td>
                      <td
                        className={`${styles.numRight} ${styles.tabNums} ${
                          r.overdueCount > 0 ? styles.summaryCrimson : ''
                        }`}
                      >
                        {r.overdueCount}
                      </td>
                      <td className={`${styles.numRight} ${styles.tabNums} ${styles.summaryGreen}`}>
                        {formatINR(r.paidFine)}
                      </td>
                      <td
                        className={`${styles.numRight} ${styles.tabNums} ${
                          r.unpaidFine > 0 ? styles.summaryCrimson : ''
                        }`}
                      >
                        {formatINR(r.unpaidFine)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}

            {reportType === 'procurement' && (
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th>Type</th>
                    <th>Ref / ISSN</th>
                    <th>Title</th>
                    <th>Supplier</th>
                    <th className={styles.numRight}>Spend</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {purchaseOrders.map((po) => (
                    <tr key={`po-${po.id}`}>
                      <td>Book Purchase Order</td>
                      <td className={styles.tabNums}>{po.poNumber}</td>
                      <td>
                        <div className={styles.cellPrimary}>{po.bookTitle}</div>
                        <div className={styles.cellSub}>Qty: {po.quantity} copies</div>
                      </td>
                      <td>{vendors.find((v) => v.id === po.vendorId)?.name ?? '—'}</td>
                      <td className={`${styles.numRight} ${styles.tabNums} ${styles.cellPrimary}`}>
                        {formatINR(po.quantity * po.unitPrice)}
                      </td>
                      <td>
                        <span
                          className={getPillToneClass(
                            po.status === 'Received' ? 'green' : po.status === 'Ordered' ? 'indigo' : 'amber'
                          )}
                        >
                          {po.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                  {serials.map((s) => (
                    <tr key={`ser-${s.id}`}>
                      <td>Periodical Subscription</td>
                      <td className={styles.tabNums}>{s.issn}</td>
                      <td>
                        <div className={styles.cellPrimary}>{s.title}</div>
                        <div className={styles.cellSub}>{s.frequency}</div>
                      </td>
                      <td>{s.vendorName}</td>
                      <td className={`${styles.numRight} ${styles.tabNums} ${styles.cellPrimary}`}>
                        {formatINR(s.annualCost)}
                      </td>
                      <td>
                        <span
                          className={getPillToneClass(s.status === 'Active' ? 'green' : 'amber')}
                        >
                          {s.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            {reportType === 'activity' && (
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th>Time</th>
                    <th>Actor</th>
                    <th>Module</th>
                    <th>Action</th>
                    <th>Details</th>
                  </tr>
                </thead>
                <tbody>
                  {activityLogs
                    .filter((l) => {
                      const q = tableSearch.trim().toLowerCase();
                      return (
                        !q ||
                        l.actor.toLowerCase().includes(q) ||
                        l.module.toLowerCase().includes(q) ||
                        l.action.toLowerCase().includes(q) ||
                        l.details.toLowerCase().includes(q)
                      );
                    })
                    .map((l) => (
                      <tr key={l.id}>
                        <td className={styles.tabNums} style={{ whiteSpace: 'nowrap' }}>
                          {l.timestamp.replace('T', ' ').slice(0, 16)}
                        </td>
                        <td className={styles.cellPrimary}>{l.actor}</td>
                        <td>
                          <span className={`${styles.pill} ${styles.pillIndigo}`}>{l.module}</span>
                        </td>
                        <td className={styles.cellPrimary}>{l.action}</td>
                        <td>{l.details}</td>
                      </tr>
                    ))}
                  {activityLogs.length === 0 && (
                    <tr>
                      <td colSpan={5} className={styles.emptyRow}>
                        No activity audit logs recorded yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

interface IntegrationMetadata {
  currentRole?:string;
  canEditSettings?:boolean;
  canManageRoles?:boolean;
  canManageBackup?:boolean;
  canTransferBooks?:boolean;
  dbStatus?: { connected:boolean; storageMode?:string; schemaName:string; rlsEnabled:boolean; tableCount?:number; publicTables?:unknown[] };
  schools?:Array<{id:string;schoolName:string;schoolCode:string;city?:string}>;
  sources?:Array<{key:'students'|'staff';label:string}>;
  brandingUrl?:string;
  brandingHref?:string;
  schoolManagementHref?:string;
  activeSchoolId?:string;
  canManageSchools?:boolean;
  canManageBranding?:boolean;
  brandingUnavailableReason?:string;
}

type TransferSchool = {id:string;schoolName:string;schoolCode:string;shelves:Array<{id:number;shelfCode:string;shelfLabel?:string}>};
interface SettingsModuleProps {
  settings:LibrarySettings; books?:Book[]; smsLogs?:SmsDispatchLog[];
  onSaveSettings:(next:LibrarySettings)=>Promise<any>|void;
  onResetDemoData:()=>Promise<unknown>|void;
  onLoadIntegration?:()=>Promise<IntegrationMetadata>;
  onSyncMembers?:(source:'students'|'staff')=>Promise<any>;
  onDownloadSchema?:()=>Promise<unknown>;
  onManageBranding?:()=>Promise<unknown>|void;
  onManageSchools?:()=>Promise<unknown>|void;
  onNotify?:(message:string)=>void;
  onPreviewAutoSms?:(payload:any)=>Promise<any>;
  onRunAutoSms?:(payload:any)=>Promise<any>;
  onTestSms?:(payload:any)=>Promise<any>;
  onExportBackup?:()=>Promise<unknown>;
  onPreviewBackup?:(bundle:unknown)=>Promise<any>;
  onRestoreBackup?:(payload:{previewToken:string;bundle:unknown})=>Promise<any>;
  onLoadTransferTargets?:()=>Promise<{schools:TransferSchool[]}>;
  onTransferBook?:(payload:any)=>Promise<any>;
}

export function SettingsModule({settings,books=[],smsLogs=[],onSaveSettings:saveSettings,onResetDemoData,onLoadIntegration,onSyncMembers,onDownloadSchema,onManageBranding,onManageSchools,onNotify,onPreviewAutoSms,onRunAutoSms,onTestSms,onExportBackup,onPreviewBackup,onRestoreBackup,onLoadTransferTargets,onTransferBook}:SettingsModuleProps){
  const [settingsTab,setSettingsTab]=useState<'policies'|'auto-sms'|'roles-transfers'|'schools-db'>('policies');
  const [draft,setDraft]=useState<LibrarySettings>(settings);
  const [integration,setIntegration]=useState<IntegrationMetadata|null>(null);
  const [integrationLoading,setIntegrationLoading]=useState(false);
  const [erpSource,setErpSource]=useState('');
  const [error,setError]=useState<string|null>(null);
  const [busy,setBusy]=useState<string|null>(null);
  const busyRef=useRef(false);
  const [smsTargetFilter,setSmsTargetFilter]=useState<MemberType|'All'>('All');
  const [smsPreviewItems,setSmsPreviewItems]=useState<SmsDispatchLog[]|null>(null);
  const [smsBusy,setSmsBusy]=useState(false);
  const [testSmsPhone,setTestSmsPhone]=useState('');
  const [testSmsBusy,setTestSmsBusy]=useState(false);
  const [trfTargetSchoolId,setTrfTargetSchoolId]=useState('');
  const [trfSelectedCopyKey,setTrfSelectedCopyKey]=useState('');
  const [trfTargetShelf,setTrfTargetShelf]=useState('');
  const [trfNotes,setTrfNotes]=useState('');
  const [trfBusy,setTrfBusy]=useState(false);
  const [transferSchools,setTransferSchools]=useState<TransferSchool[]>([]);
  const [selectedRole,setSelectedRole]=useState<ErpDeskRole>(()=>Object.keys(settings.rolePermissions||{})[0] as ErpDeskRole);
  const [policyAccessMode,setPolicyAccessMode]=useState<LibraryAccessMode>(settings.accessMode);
  const [policyOpacEnabled,setPolicyOpacEnabled]=useState(settings.opacEnabled);
  const [savingGovernance,setSavingGovernance]=useState(false);
  const [governanceUnlocked,setGovernanceUnlocked]=useState(false);
  const [newHolidayDate,setNewHolidayDate]=useState('');
  const [newHolidayLabel,setNewHolidayLabel]=useState('');
  const restoreFileInputRef=useRef<HTMLInputElement>(null);
  const [pendingRestorePayload,setPendingRestorePayload]=useState<{fileName:string;booksCount:number;membersCount:number;circulationsCount:number;rawState:unknown;previewToken:string}|null>(null);
  const [restoringBackup,setRestoringBackup]=useState(false);
  const dbStatus=integration?.dbStatus;
  const schools=integration?.schools||[];
  const sources=integration?.sources||[];
  const isSuperAdmin=integration?.currentRole === 'superadmin' || integration?.currentRole === 'super_admin';
  const accessLockedForDesk=Boolean(settings.accessModeLocked && !(isSuperAdmin&&governanceUnlocked));
  const logoUrl=integration?.brandingUrl && (/^(\/(?!\/)|https:\/\/)/.test(integration.brandingUrl) || /^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(integration.brandingUrl)) ? integration.brandingUrl : undefined;
  const brandingAvailable=integration?.canManageBranding === true || (integration?.canManageBranding !== false && Boolean(integration?.brandingHref));
  const smsCfg=draft.autoSmsConfig!;
  const upiCfg=draft.upiConfig!;
  const rolePerms=draft.rolePermissions!;
  const otherSchools=transferSchools;
  const transferableCopies=useMemo(()=>books.flatMap(b=>b.copies.filter(c=>c.status==='Available').map(c=>({key:`${b.id}::${c.accessionNo}`,bookId:b.id,title:b.title,accessionNo:c.accessionNo,rack:c.rackLocation}))),[books]);
  useEffect(()=>{if(!otherSchools.some(s=>s.id===trfTargetSchoolId)){setTrfTargetSchoolId(otherSchools[0]?.id||'');setTrfTargetShelf('');}},[otherSchools,trfTargetSchoolId]);
  useEffect(()=>{if(!transferableCopies.some(c=>c.key===trfSelectedCopyKey))setTrfSelectedCopyKey(transferableCopies[0]?.key||'');},[transferableCopies,trfSelectedCopyKey]);
  useEffect(()=>{setDraft(settings);setPolicyAccessMode(settings.accessMode);setPolicyOpacEnabled(settings.opacEnabled);},[settings]);
  useEffect(()=>{let active=true;if(!onLoadIntegration)return;setIntegrationLoading(true);onLoadIntegration().then(next=>{if(active)setIntegration(next);}).catch(e=>{if(active)setError(e.message||'Could not load library integration.');}).finally(()=>{if(active)setIntegrationLoading(false);});return()=>{active=false;};},[onLoadIntegration]);
  useEffect(()=>{let active=true;if(settingsTab!=='roles-transfers'||!onLoadTransferTargets)return;onLoadTransferTargets().then(next=>{if(active)setTransferSchools(next.schools);}).catch(e=>{if(active)setError(e.message||'Could not load transfer destinations.');});return()=>{active=false;};},[settingsTab,onLoadTransferTargets]);
  async function runAction(name:string,action?:()=>Promise<any>|void){
    if(!action||busyRef.current)return;
    busyRef.current=true;setBusy(name);setError(null);
    try{return await action();}catch(e:any){setError(e.message||'The action could not be completed.');return undefined;}finally{busyRef.current=false;setBusy(null);}
  }
  const onSaveSettings=async(next:LibrarySettings)=>runAction('save',()=>saveSettings(next));
  const updatePolicy=(tier:MemberType,field:'maxBooks'|'loanDays'|'maxRenewals',val:number)=>setDraft(prev=>({...prev,policies:{...prev.policies,[tier]:{...prev.policies[tier],[field]:Math.max(field==='loanDays'?1:0,Number.isFinite(val)?val:0)}}}));
  const handleSubmit=async(e:FormEvent)=>{e.preventDefault();await onSaveSettings(draft);};
  const handleSaveGovernancePolicy=async()=>{setSavingGovernance(true);await runAction('governance',()=>saveSettings({...draft,accessMode:policyAccessMode,opacEnabled:policyOpacEnabled,accessModeLocked:true}));setSavingGovernance(false);};
  const handleDownloadFullBackup=async()=>runAction('backup',onExportBackup);
  const handleSelectRestoreFile=async(e:ChangeEvent<HTMLInputElement>)=>{
    const file=e.target.files?.[0];e.target.value='';if(!file)return;
    await runAction('preview-backup',async()=>{if(!onPreviewBackup)throw new Error('Backup preview is unavailable.');if(file.size>5*1024*1024)throw new Error('Backup file must be smaller than 5 MB.');const bundle=JSON.parse(await file.text());const preview=await onPreviewBackup(bundle);if(!preview?.previewToken)throw new Error('The database did not validate this backup.');const summary=preview.summary||{};setPendingRestorePayload({fileName:file.name,booksCount:summary.books??summary.booksCount??0,membersCount:summary.members??summary.membersCount??0,circulationsCount:summary.circulations??summary.circulationsCount??0,rawState:bundle,previewToken:preview.previewToken});});
  };
  const handleConfirmRestore=async()=>{if(!pendingRestorePayload||!onRestoreBackup)return;setRestoringBackup(true);await runAction('restore',async()=>{await onRestoreBackup({previewToken:pendingRestorePayload.previewToken,bundle:pendingRestorePayload.rawState});setPendingRestorePayload(null);});setRestoringBackup(false);};
  const handleDownloadSchemaSql=async()=>runAction('schema',onDownloadSchema);
  const handleSyncFromErp=async(e:FormEvent)=>{e.preventDefault();if(!onSyncMembers||!sources.some(s=>s.key===erpSource))return;await runAction('sync',async()=>{const r=await onSyncMembers(erpSource as 'students'|'staff');onNotify?.(r?.message||'Members synchronized from saved school records.');});};
  const testSms=async()=>{setTestSmsBusy(true);await runAction('sms-test',async()=>{if(!onTestSms)throw new Error('SMS test is unavailable.');await saveSettings(draft);const r=await onTestSms({phone:testSmsPhone.trim()});onNotify?.(r.message||r.statusText||'Provider response received.');});setTestSmsBusy(false);};
  const previewSms=async()=>{setSmsBusy(true);await runAction('sms-preview',async()=>{if(!onPreviewAutoSms)throw new Error('SMS preview is unavailable.');await saveSettings(draft);const r=await onPreviewAutoSms({targetMemberType:smsTargetFilter,includeAllOverdue:true});setSmsPreviewItems(r.items||[]);onNotify?.(r.message||`Preview: ${(r.items||[]).length} reminder(s)`);});setSmsBusy(false);};
  const dispatchSms=async()=>{setSmsBusy(true);await runAction('sms-run',async()=>{if(!onRunAutoSms)throw new Error('SMS dispatch is unavailable.');await saveSettings(draft);const r=await onRunAutoSms({targetMemberType:smsTargetFilter,includeAllOverdue:true});setSmsPreviewItems(r.items||[]);onNotify?.(r.message||'SMS batch results refreshed from database.');});setSmsBusy(false);};
  const handleTransfer=async(e:FormEvent)=>{e.preventDefault();setTrfBusy(true);await runAction('transfer',async()=>{if(!onTransferBook||!trfTargetSchoolId||!trfTargetShelf||!trfSelectedCopyKey)throw new Error('Select a copy, destination school and destination shelf.');const [id,...acc]=trfSelectedCopyKey.split('::');await onTransferBook({bookId:Number(id),accessionNo:acc.join('::'),toSchoolId:trfTargetSchoolId,targetShelfCode:trfTargetShelf,notes:trfNotes.trim()});setTrfNotes('');setTrfSelectedCopyKey('');});setTrfBusy(false);};

  if(!smsCfg||!upiCfg||!rolePerms)return <div className={styles.modulePage} role="status">Loading library settings…</div>;

  return (
    <div className={styles.modulePage}>
      <div className={styles.topHeaderRow}>
        <div className={styles.pageHeadingGroup}>
          <h1 className={styles.pageTitle}>Library Settings, Multi-School &amp; DB</h1>
          <p className={styles.pageSub}>
            Configure access mode, OPAC kiosk, holiday calendar, backup and the campus library database
          </p>
        </div>
        <div className={styles.actionsWrap}>
          <div className={styles.segmented}>
            <button
              type="button"
              className={`${styles.tabBtn} ${settingsTab === 'policies' ? styles.tabBtnActive : ''}`}
              onClick={() => setSettingsTab('policies')}
            >
              Policies &amp; UPI
            </button>
            <button
              type="button"
              className={`${styles.tabBtn} ${settingsTab === 'auto-sms' ? styles.tabBtnActive : ''}`}
              onClick={() => setSettingsTab('auto-sms')}
            >
              Auto-SMS (Staff / Student)
            </button>
            <button
              type="button"
              className={`${styles.tabBtn} ${settingsTab === 'roles-transfers' ? styles.tabBtnActive : ''}`}
              onClick={() => setSettingsTab('roles-transfers')}
            >
              Roles &amp; Branch Transfer
            </button>
            <button
              type="button"
              className={`${styles.tabBtn} ${settingsTab === 'schools-db' ? styles.tabBtnActive : ''}`}
              onClick={() => setSettingsTab('schools-db')}
            >
              Multi-School &amp; DB
            </button>
          </div>
          <button
            type="button"
            className={`${styles.btn} ${styles.btnDanger}`}
            disabled={busy !== null} onClick={() => void runAction('reload',onResetDemoData)}
          >
            <RotateCcw size={14} />
            <span>Refresh from database</span>
          </button>
        </div>
      </div>

      {error && <div className={styles.summaryCrimson} role="alert">{error}</div>}

      {settingsTab === 'policies' && (
        <div className={styles.centerWrap} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {/* Point 4: School Library Access Mode, OPAC ON/OFF & One-Time Lock */}
          <div className={styles.cardBox}>
            <div className={styles.cardBoxHeader}>
              <h2 className={styles.cardBoxTitle}>
                <ShieldCheck size={15} style={{ marginRight: 6, verticalAlign: '-2px', color: '#1e2978' }} />
                School Library Access Mode &amp; Student OPAC Control
              </h2>
              <span
                className={getPillToneClass(
                  settings.accessModeLocked ? (governanceUnlocked ? 'amber' : 'red') : 'green'
                )}
              >
                {settings.accessModeLocked
                  ? governanceUnlocked
                    ? 'Super Admin Unlocked'
                    : 'Locked (Super Admin Only)'
                  : 'Initial Setup (Unlocked)'}
              </span>
            </div>
            <div className={styles.cardBoxBody} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div className="row g-2">
                <div className="col-12 col-md-6">
                  <label
                    style={{
                      display: 'block',
                      padding: 12,
                      borderRadius: 10,
                      border:
                        policyAccessMode === 'open_all'
                          ? '2px solid #4f46e5'
                          : '1px solid #cbd5e1',
                      backgroundColor: policyAccessMode === 'open_all' ? '#eef2ff' : '#ffffff',
                      cursor: accessLockedForDesk ? 'not-allowed' : 'pointer',
                      opacity: accessLockedForDesk ? 0.75 : 1,
                    }}
                  >
                    <div className="d-flex align-items-center gap-2">
                      <input
                        type="radio"
                        name="schoolAccessMode"
                        checked={policyAccessMode === 'open_all'}
                        disabled={accessLockedForDesk}
                        onChange={() => setPolicyAccessMode('open_all')}
                      />
                      <strong style={{ fontSize: 13 }}>
                        Open Access (All Students &amp; Staff)
                      </strong>
                    </div>
                    <div className={styles.cellSub} style={{ marginTop: 4 }}>
                      All students and staff get library access directly using Name / Roll No.
                      without creating separate member cards beforehand.
                    </div>
                  </label>
                </div>
                <div className="col-12 col-md-6">
                  <label
                    style={{
                      display: 'block',
                      padding: 12,
                      borderRadius: 10,
                      border:
                        policyAccessMode === 'membership_required'
                          ? '2px solid #4f46e5'
                          : '1px solid #cbd5e1',
                      backgroundColor:
                        policyAccessMode === 'membership_required' ? '#eef2ff' : '#ffffff',
                      cursor: accessLockedForDesk ? 'not-allowed' : 'pointer',
                      opacity: accessLockedForDesk ? 0.75 : 1,
                    }}
                  >
                    <div className="d-flex align-items-center gap-2">
                      <input
                        type="radio"
                        name="schoolAccessMode"
                        checked={policyAccessMode === 'membership_required'}
                        disabled={accessLockedForDesk}
                        onChange={() => setPolicyAccessMode('membership_required')}
                      />
                      <strong style={{ fontSize: 13 }}>
                        Membership Basis (Registered Cards Only)
                      </strong>
                    </div>
                    <div className={styles.cellSub} style={{ marginTop: 4 }}>
                      Only registered active library members can borrow or reserve books; enforces
                      expiry dates and book quotas strictly.
                    </div>
                  </label>
                </div>
              </div>

              <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 p-2 rounded border bg-light">
                <label
                  className="d-inline-flex align-items-center gap-2"
                  style={{
                    fontSize: 12.5,
                    fontWeight: 600,
                    cursor: accessLockedForDesk ? 'not-allowed' : 'pointer',
                  }}
                >
                  <input
                    type="checkbox"
                    checked={policyOpacEnabled}
                    disabled={accessLockedForDesk}
                    onChange={(e) => setPolicyOpacEnabled(e.target.checked)}
                  />
                  <span>
                    Enable Student OPAC Search View button (Self-service book &amp; shelf search)
                  </span>
                </label>

                <div className="d-flex flex-wrap gap-2">
                  {settings.accessModeLocked && !governanceUnlocked ? (
                    <button
                      type="button"
                      className={`${styles.btn} ${styles.btnAmber} ${styles.btnSm}`}
                      onClick={() => {
                        if(isSuperAdmin)setGovernanceUnlocked(true);else setError('Only the authenticated School World Super Admin can change a locked access mode.');
                      }}
                    >
                      <KeyRound size={13} />
                      <span>Super Admin Unlock to Change</span>
                    </button>
                  ) : (
                    <>
                      {governanceUnlocked && (
                        <button
                          type="button"
                          className={`${styles.btn} ${styles.btnOutline} ${styles.btnSm}`}
                          onClick={() => {
                            setGovernanceUnlocked(false);
                            setPolicyAccessMode(settings.accessMode);
                            setPolicyOpacEnabled(settings.opacEnabled);
                            onNotify?.('Re-locked Super Admin governance controls');
                          }}
                        >
                          <Lock size={13} />
                          <span>Lock View</span>
                        </button>
                      )}
                      <button
                        type="button"
                        className={`${styles.btn} ${styles.btnPrimary} ${styles.btnSm}`}
                        disabled={savingGovernance}
                        onClick={() => {
                          if (!settings.accessModeLocked && !window.confirm('Lock the library access mode? Regular staff will not be able to change it afterward.')) return;
                          void handleSaveGovernancePolicy();
                        }}
                      >
                        <Unlock size={13} />
                        <span>
                          {savingGovernance
                            ? 'Saving...'
                            : settings.accessModeLocked
                              ? 'Save Changes (Super Admin)'
                              : 'Confirm & Lock Access Mode'}
                        </span>
                      </button>
                    </>
                  )}
                </div>
              </div>
              <div className={styles.cellSub}>
                Note: Once confirmed and locked, this Access Mode &amp; OPAC choice cannot be changed
                from regular Library Desk — only verified Super Admin can unlock and modify it.
              </div>
            </div>
          </div>

          <form onSubmit={handleSubmit}>
            <div className={styles.cardBox}>
              <div className={styles.cardBoxHeader}>
                <h2 className={styles.cardBoxTitle}>General, Branding &amp; Fine Policy</h2>
              </div>
            <div className={styles.cardBoxBody}>
              <div className="row g-2 align-items-end">
                <div className="col-12 col-md-5">
                  <label className={styles.fieldLabel}>Library Name</label>
                  <input
                    className={styles.input}
                    value={draft.libraryName}
                    onChange={(e) => setDraft({ ...draft, libraryName: e.target.value })}
                  />
                </div>
                <div className="col-6 col-md-3">
                  <label className={styles.fieldLabel}>Branch Code</label>
                  <input
                    className={styles.input}
                    value={draft.branchCode}
                    onChange={(e) => setDraft({ ...draft, branchCode: e.target.value })}
                  />
                </div>
                <div className="col-6 col-md-4">
                  <label className={styles.fieldLabel}>Academic Term</label>
                  <input
                    className={styles.input}
                    value={draft.academicTerm}
                    onChange={(e) => setDraft({ ...draft, academicTerm: e.target.value })}
                  />
                </div>

                <div className="col-12">
                  <div className="d-flex flex-wrap align-items-center gap-3 py-2">
                    {logoUrl ? (
                      <img src={logoUrl} alt="School logo preview" style={{ width:42,height:42,borderRadius:8,objectFit:'cover',border:'1px solid #cbd5e1' }}/>
                    ) : (
                      <div style={{width:42,height:42,borderRadius:8,backgroundColor:'#eef2ff',color:'#1e2978',display:'flex',alignItems:'center',justifyContent:'center'}}><ImagePlus size={18}/></div>
                    )}
                    <div>
                      <button type="button" className={`${styles.btn} ${styles.btnOutline} ${styles.btnSm}`} disabled={!brandingAvailable || !onManageBranding || busy !== null} onClick={() => void runAction('branding',onManageBranding)}>
                        <ImagePlus size={13}/><span>School Branding</span>
                      </button>
                      <div className={styles.cellSub} style={{marginTop:3}}>Uses the saved School World logo and branding.</div>
                      {integration && !brandingAvailable && <div className={styles.cellSub}>{integration.brandingUnavailableReason || 'School branding is managed by Super Admin.'}</div>}
                    </div>
                  </div>
                </div>

                <div className="col-6 col-md-2">
                  <label className={styles.fieldLabel}>Daily Late Fine (₹)</label>
                  <input
                    type="number"
                    min={0}
                    className={styles.input}
                    value={draft.dailyFineRate}
                    onChange={(e) =>
                      setDraft({ ...draft, dailyFineRate: Math.max(0, Number(e.target.value) || 0) })
                    }
                  />
                </div>
                <div className="col-6 col-md-2">
                  <label className={styles.fieldLabel}>Grace Days</label>
                  <input
                    type="number"
                    min={0}
                    className={styles.input}
                    value={draft.gracePeriodDays}
                    onChange={(e) =>
                      setDraft({ ...draft, gracePeriodDays: Math.max(0, Number(e.target.value) || 0) })
                    }
                  />
                </div>
                <div className="col-6 col-md-2">
                  <label className={styles.fieldLabel}>Hold Expiry (Days)</label>
                  <input
                    type="number"
                    min={1}
                    className={styles.input}
                    value={draft.holdExpiryDays}
                    onChange={(e) =>
                      setDraft({ ...draft, holdExpiryDays: Math.max(1, Number(e.target.value) || 1) })
                    }
                  />
                </div>
                <div className="col-6 col-md-3">
                  <label className={styles.fieldLabel}>Lost Book Multiplier</label>
                  <input
                    type="number"
                    step="0.1"
                    min={1}
                    className={styles.input}
                    value={draft.lostBookMultiplier}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        lostBookMultiplier: Math.max(1, Number(e.target.value) || 1),
                      })
                    }
                  />
                </div>
                <div className="col-12 col-md-3">
                  <label className={styles.fieldLabel}>Block Issue Over Unpaid Fine (₹)</label>
                  <input
                    type="number"
                    min={0}
                    className={styles.input}
                    value={draft.maxUnpaidFineLimit ?? ''}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        maxUnpaidFineLimit: e.target.value === '' ? null : Math.max(0, Number(e.target.value) || 0),
                      })
                    }
                  />
                </div>
                <div className="col-12 d-flex flex-wrap gap-4 mt-2">
                  <label className="d-inline-flex align-items-center gap-2" style={{ fontSize: 12.5, cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={draft.blockExpiredMembers ?? true}
                      onChange={(e) =>
                        setDraft({ ...draft, blockExpiredMembers: e.target.checked })
                      }
                    />
                    <span>Block book issue if member card is expired</span>
                  </label>
                  <label className="d-inline-flex align-items-center gap-2" style={{ fontSize: 12.5, cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={draft.allowRenewalWithHold}
                      onChange={(e) =>
                        setDraft({ ...draft, allowRenewalWithHold: e.target.checked })
                      }
                    />
                    <span>Allow loan renewals even when another member has a waiting hold</span>
                  </label>
                </div>
                <div className="col-12 mt-2">
                  <label className={styles.fieldLabel}>
                    Overdue Alert Webhook URL (Optional HTTPS endpoint for bulk alerts)
                  </label>
                  <input
                    type="url"
                    className={styles.input}
                    value={draft.alertWebhookUrl ?? ''}
                    onChange={(e) =>
                      setDraft({ ...draft, alertWebhookUrl: e.target.value })
                    }
                    placeholder="https://your-school-erp.example.com/webhooks/library-overdue"
                  />
                </div>
              </div>
            </div>

            {/* Point 2: Holiday & Weekly Off Calendar */}
            <div className={styles.cardBoxHeader} style={{ borderTop: '1px solid #f1f5f9' }}>
              <h2 className={styles.cardBoxTitle}>
                <Calendar size={15} style={{ marginRight: 6, verticalAlign: '-2px' }} />
                Holiday &amp; Sunday Calendar (Excluded from Fines &amp; Due Dates)
              </h2>
            </div>
            <div className={styles.cardBoxBody} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <label
                className="d-inline-flex align-items-center gap-2"
                style={{ fontSize: 12.5, cursor: 'pointer', fontWeight: 600 }}
              >
                <input
                  type="checkbox"
                  checked={draft.excludeSundays ?? true}
                  onChange={(e) => setDraft({ ...draft, excludeSundays: e.target.checked })}
                />
                <span>
                  Exclude Sundays from overdue fines &amp; auto-shift Sunday due dates to Monday
                </span>
              </label>

              <div className="row g-2 align-items-end">
                <div className="col-5 col-md-4">
                  <label className={styles.fieldLabel}>Holiday Date</label>
                  <input
                    type="date"
                    className={styles.input}
                    value={newHolidayDate}
                    onChange={(e) => setNewHolidayDate(e.target.value)}
                  />
                </div>
                <div className="col-7 col-md-5">
                  <label className={styles.fieldLabel}>Holiday Name / Occasion</label>
                  <input
                    className={styles.input}
                    value={newHolidayLabel}
                    onChange={(e) => setNewHolidayLabel(e.target.value)}
                    placeholder="e.g. Diwali Break"
                  />
                </div>
                <div className="col-12 col-md-3">
                  <button
                    type="button"
                    className={`${styles.btn} ${styles.btnTintCyan}`}
                    style={{ width: '100%', justifyContent: 'center' }}
                    onClick={() => {
                      if (!newHolidayDate || !newHolidayLabel.trim()) {setError('Enter the actual holiday date and name.');return;}
                      const list = [...(draft.holidays ?? [])];
                      if (!list.some((h) => h.date === newHolidayDate)) {
                        list.push({
                          date: newHolidayDate,
                          label: newHolidayLabel.trim(),
                        });
                        list.sort((a, b) => a.date.localeCompare(b.date));
                        setDraft({ ...draft, holidays: list });
                      }
                      setNewHolidayDate('');
                      setNewHolidayLabel('');
                    }}
                  >
                    + Add Holiday
                  </button>
                </div>
              </div>

              {(draft.holidays ?? []).length > 0 && (
                <div className="d-flex flex-wrap gap-2">
                  {(draft.holidays ?? []).map((h) => (
                    <span
                      key={h.date}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 6,
                        padding: '4px 10px',
                        borderRadius: 8,
                        border: '1px solid #cbd5e1',
                        backgroundColor: '#f8fafc',
                        fontSize: 12,
                      }}
                    >
                      <strong>{formatShortDate(h.date)}</strong> · {h.label}
                      <button
                        type="button"
                        aria-label={`Remove ${h.label}`}
                        onClick={() =>
                          setDraft({
                            ...draft,
                            holidays: (draft.holidays ?? []).filter((x) => x.date !== h.date),
                          })
                        }
                        style={{
                          border: 'none',
                          background: 'transparent',
                          padding: 0,
                          color: '#dc2626',
                          cursor: 'pointer',
                          display: 'inline-flex',
                        }}
                      >
                        <Trash2 size={12} />
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div className={styles.cardBoxHeader} style={{ borderTop: '1px solid #f1f5f9' }}>
              <h2 className={styles.cardBoxTitle}>Member Tier Quotas &amp; Loan Durations</h2>
            </div>
            <div className={styles.tableWrap}>
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th>Member Tier</th>
                    <th>Max Active Books</th>
                    <th>Loan Period (Days)</th>
                    <th>Max Renewals</th>
                  </tr>
                </thead>
                <tbody>
                  {(['Student', 'Faculty', 'Staff', 'Researcher'] as MemberType[]).map((tier) => (
                    <tr key={tier}>
                      <td className={styles.cellPrimary}>{tier}</td>
                      <td>
                        <input
                          type="number"
                          min={0}
                          className={styles.input}
                          style={{ maxWidth: 110 }}
                          value={draft.policies[tier].maxBooks}
                          onChange={(e) => updatePolicy(tier, 'maxBooks', Number(e.target.value))}
                        />
                      </td>
                      <td>
                        <input
                          type="number"
                          min={1}
                          className={styles.input}
                          style={{ maxWidth: 110 }}
                          value={draft.policies[tier].loanDays}
                          onChange={(e) => updatePolicy(tier, 'loanDays', Number(e.target.value))}
                        />
                      </td>
                      <td>
                        <input
                          type="number"
                          min={0}
                          className={styles.input}
                          style={{ maxWidth: 110 }}
                          value={draft.policies[tier].maxRenewals}
                          onChange={(e) => updatePolicy(tier, 'maxRenewals', Number(e.target.value))}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className={styles.modalFooter}>
              <span className={styles.cellSub}>
                A max of 0 turns borrowing off for that tier. Changes apply to Issue, Return, Renewal and fine calculations.
              </span>
              <button type="submit" className={`${styles.btn} ${styles.btnSuccess}`}>
                <Save size={14} />
                <span>Save Library Policies</span>
              </button>
            </div>
          </div>
          </form>

          {/* Online UPI QR & Fee Gateway Configuration */}
          <div className={styles.cardBox}>
            <div className={styles.cardBoxHeader}>
              <h2 className={styles.cardBoxTitle}>
                <QrCode size={15} style={{ marginRight: 6, verticalAlign: '-2px', color: '#4f46e5' }} />
                Online Fine Collection — UPI QR &amp; Payment Link
              </h2>
              <label className="d-inline-flex align-items-center gap-2" style={{ fontSize: 12.5, fontWeight: 600, cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={upiCfg.enabled}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      upiConfig: { ...upiCfg, enabled: e.target.checked },
                    })
                  }
                />
                <span>Enable UPI QR in Fines &amp; Student OPAC</span>
              </label>
            </div>
            <div className={styles.cardBoxBody}>
              <div className="row g-2 align-items-end">
                <div className="col-12 col-md-3">
                  <label className={styles.fieldLabel}>Payment Gateway Mode</label>
                  <select
                    className={styles.select}
                    value={upiCfg.paymentGatewayProvider ?? 'Direct UPI VPA'}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        upiConfig: {
                          ...upiCfg,
                          paymentGatewayProvider: e.target.value as 'Direct UPI VPA' | 'Razorpay Link',
                        },
                      })
                    }
                  >
                    <option value="Direct UPI VPA">Direct UPI QR &amp; Link</option>
                    <option value="Razorpay Link">Razorpay Payment Links</option>
                  </select>
                </div>
                <div className="col-12 col-md-3">
                  <label className={styles.fieldLabel}>School UPI ID (VPA) *</label>
                  <input
                    className={styles.input}
                    value={upiCfg.upiVpa}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        upiConfig: { ...upiCfg, upiVpa: e.target.value },
                      })
                    }
                    placeholder="e.g. schoolworld.library@sbi"
                  />
                </div>
                <div className="col-12 col-md-3">
                  <label className={styles.fieldLabel}>Payee Display Name</label>
                  <input
                    className={styles.input}
                    value={upiCfg.payeeName}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        upiConfig: { ...upiCfg, payeeName: e.target.value },
                      })
                    }
                    placeholder="School World Central Library"
                  />
                </div>
                <div className="col-12 col-md-3">
                  <label className={styles.fieldLabel}>Fee Payment Page URL (Optional)</label>
                  <input
                    type="url"
                    className={styles.input}
                    value={upiCfg.paymentGatewayUrl ?? ''}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        upiConfig: { ...upiCfg, paymentGatewayUrl: e.target.value },
                      })
                    }
                    placeholder="https://rzp.io/i/school-fine"
                  />
                </div>
              </div>
              <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mt-2">
                <span className={styles.cellSub}>
                  Generates dynamic UPI QR codes &amp; Razorpay Payment Links via server-side API credentials (`RAZORPAY_KEY_ID` / `RAZORPAY_KEY_SECRET`).
                </span>
                <button
                  type="button"
                  className={`${styles.btn} ${styles.btnPrimary} ${styles.btnSm}`}
                  disabled={busy !== null || integration?.canEditSettings !== true} onClick={() => void onSaveSettings(draft)}
                >
                  <Save size={13} />
                  <span>Save UPI Settings</span>
                </button>
              </div>
            </div>
          </div>

          {/* Point 7: 1-Click Full Backup & Restore */}
          <div className={styles.cardBox}>
            <div className={styles.cardBoxHeader}>
              <h2 className={styles.cardBoxTitle}>
                <Database size={15} style={{ marginRight: 6, verticalAlign: '-2px', color: '#0ea5e9' }} />
                1-Click Full Data Backup &amp; Restore (.json)
              </h2>
            </div>
            <div className={styles.cardBoxBody}>
              <div className="d-flex flex-wrap align-items-center justify-content-between gap-2">
                <div className={styles.cellSub} style={{ maxWidth: 560 }}>
                  Download a complete JSON snapshot (catalog, copies, racks, members, circulation
                  history, fines, audit logs, and holidays) or restore a previously saved backup file.
                </div>
                <div className="d-flex flex-wrap gap-2">
                  <button
                    type="button"
                    className={`${styles.btn} ${styles.btnViolet} ${styles.btnSm}`}
                    disabled={busy !== null || integration?.canManageBackup !== true} onClick={() => void handleDownloadFullBackup()}
                  >
                    <Download size={13} />
                    <span>Download Full Backup (.json)</span>
                  </button>
                  <button
                    type="button"
                    className={`${styles.btn} ${styles.btnTintBlue} ${styles.btnSm}`}
                    disabled={busy !== null || integration?.canManageBackup !== true} onClick={() => restoreFileInputRef.current?.click()}
                  >
                    <Upload size={13} />
                    <span>Restore Backup (.json)</span>
                  </button>
                  <input
                    ref={restoreFileInputRef}
                    type="file"
                    accept="application/json,.json"
                    style={{ display: 'none' }}
                    onChange={handleSelectRestoreFile}
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {settingsTab === 'auto-sms' && (
        <div className={styles.centerWrap} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {/* Global Schedule & Gateway Card */}
          <div className={styles.cardBox}>
            <div className={styles.cardBoxHeader}>
              <h2 className={styles.cardBoxTitle}>
                <BellRing size={15} style={{ marginRight: 6, verticalAlign: '-2px', color: '#059669' }} />
                Auto-Scheduled SMS / WhatsApp Alerts (Staff vs Student Separation)
              </h2>
              <label className="d-inline-flex align-items-center gap-2" style={{ fontSize: 12.5, fontWeight: 700, cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={smsCfg.masterEnabled}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      autoSmsConfig: { ...smsCfg, masterEnabled: e.target.checked },
                    })
                  }
                />
                <span>{smsCfg.masterEnabled ? 'Scheduler Active (ON)' : 'Scheduler Paused (OFF)'}</span>
              </label>
            </div>
            <div className={styles.cardBoxBody}>
              <div className="row g-2 align-items-end">
                <div className="col-6 col-md-2">
                  <label className={styles.fieldLabel}>Daily Run Time</label>
                  <input
                    type="time"
                    className={styles.input}
                    value={smsCfg.dailySendTime}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        autoSmsConfig: { ...smsCfg, dailySendTime: e.target.value },
                      })
                    }
                  />
                </div>
                <div className="col-6 col-md-3">
                  <label className={styles.fieldLabel}>Channel</label>
                  <select
                    className={styles.select}
                    value={smsCfg.channel}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        autoSmsConfig: {
                          ...smsCfg,
                          channel: e.target.value as AutoSmsConfig['channel'],
                        },
                      })
                    }
                  >
                    <option value="SMS + WhatsApp">SMS + WhatsApp</option>
                    <option value="SMS">SMS Only</option>
                    <option value="WhatsApp">WhatsApp Only</option>
                  </select>
                </div>
                <div className="col-6 col-md-3">
                  <label className={styles.fieldLabel}>SMS / API Provider</label>
                  <select
                    className={styles.select}
                    value={smsCfg.provider}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        autoSmsConfig: {
                          ...smsCfg,
                          provider: e.target.value as AutoSmsConfig['provider'],
                        },
                      })
                    }
                  >
                    <option value="ERP Webhook">ERP Webhook (HTTPS)</option>
                    <option value="MSG91">MSG91 (DLT India)</option>
                    <option value="Fast2SMS">Fast2SMS</option>
                    <option value="Twilio">Twilio (SMS + WhatsApp)</option>
                    <option value="WhatsApp Cloud">Meta WhatsApp Cloud API</option>
                  </select>
                </div>
                <div className="col-6 col-md-2">
                  <label className={styles.fieldLabel}>DLT Sender ID</label>
                  <input
                    className={styles.input}
                    maxLength={10}
                    value={smsCfg.senderId}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        autoSmsConfig: { ...smsCfg, senderId: e.target.value.toUpperCase() },
                      })
                    }
                  />
                </div>
                <div className="col-6 col-md-3">
                  <label className={styles.fieldLabel}>DLT / WhatsApp Template ID</label>
                  <input
                    className={styles.input}
                    value={
                      smsCfg.provider === 'WhatsApp Cloud'
                        ? smsCfg.whatsappTemplateName ?? ''
                        : smsCfg.dltTemplateId ?? ''
                    }
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        autoSmsConfig:
                          smsCfg.provider === 'WhatsApp Cloud'
                            ? { ...smsCfg, whatsappTemplateName: e.target.value }
                            : { ...smsCfg, dltTemplateId: e.target.value },
                      })
                    }
                    placeholder={
                      smsCfg.provider === 'WhatsApp Cloud'
                        ? 'library_due_reminder'
                        : '1107169000000000000'
                    }
                  />
                </div>
                <div className="col-6 col-md-2">
                  <button
                    type="button"
                    className={`${styles.btn} ${styles.btnSuccess}`}
                    style={{ width: '100%', justifyContent: 'center' }}
                    disabled={busy !== null || integration?.canEditSettings !== true} onClick={() => void onSaveSettings(draft)}
                  >
                    <Save size={14} />
                    <span>Save Rules</span>
                  </button>
                </div>
                <div className="col-12 mt-2 d-flex flex-wrap align-items-center justify-content-between gap-2">
                  <label className="d-inline-flex align-items-center gap-2" style={{ fontSize: 12.5, cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={smsCfg.excludeSundaysAndHolidays}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          autoSmsConfig: { ...smsCfg, excludeSundaysAndHolidays: e.target.checked },
                        })
                      }
                    />
                    <span>Do not send automated reminders on Sundays &amp; School Holidays</span>
                  </label>
                  <div className="d-flex flex-wrap align-items-center gap-2">
                    <input
                      className={styles.input}
                      style={{ width: 175 }}
                      value={testSmsPhone}
                      onChange={(e) => setTestSmsPhone(e.target.value)}
                      placeholder="Test mobile (10 digits)"
                    />
                    <button
                      type="button"
                      className={`${styles.btn} ${styles.btnTintBlue} ${styles.btnSm}`}
                      disabled={testSmsBusy || busy !== null}
                      onClick={() => void testSms()}
                    >
                      <Send size={13} />
                      <span>{testSmsBusy ? 'Sending...' : 'Send Live Test'}</span>
                    </button>
                  </div>
                </div>
                <div className="col-12">
                  <span className={styles.cellSub}>
                    Provider API keys (`MSG91_AUTH_KEY`, `FAST2SMS_API_KEY`, `TWILIO_AUTH_TOKEN`, `WHATSAPP_CLOUD_TOKEN`) are configured securely in server environment variables.
                    {smsCfg.lastRunAt ? ` Last scheduled run: ${smsCfg.lastRunAt}` : ''}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* 4 Separate Audience Cards (Function 1: Staff/Student ON-OFF + Function 2: Timing + Function 3: Custom Templates) */}
          <div className="row g-3">
            {(['Staff', 'Student', 'Faculty', 'Researcher'] as MemberType[]).map((audType) => {
              const rule = smsCfg.audiences[audType];
              const isOn = rule.enabled;
              return (
                <div key={audType} className="col-12 col-lg-6">
                  <div className={styles.cardBox} style={{ height: '100%' }}>
                    <div
                      className={styles.cardBoxHeader}
                      style={{ backgroundColor: isOn ? '#ecfdf5' : '#fef2f2' }}
                    >
                      <div className="d-flex align-items-center gap-2">
                        <h3 className={styles.cardBoxTitle} style={{ margin: 0 }}>
                          {audType} Auto-SMS Rules
                        </h3>
                        <span className={getPillToneClass(isOn ? 'green' : 'red')}>
                          {isOn ? 'AUTO SMS ON' : 'OFF (SKIPPED)'}
                        </span>
                      </div>
                      <label className="d-inline-flex align-items-center gap-2" style={{ fontSize: 12.5, fontWeight: 700, cursor: 'pointer' }}>
                        <input
                          type="checkbox"
                          checked={isOn}
                          onChange={(e) =>
                            setDraft({
                              ...draft,
                              autoSmsConfig: {
                                ...smsCfg,
                                audiences: {
                                  ...smsCfg.audiences,
                                  [audType]: { ...rule, enabled: e.target.checked },
                                },
                              },
                            })
                          }
                        />
                        <span>{isOn ? 'Enabled' : 'Disabled'}</span>
                      </label>
                    </div>
                    <div className={styles.cardBoxBody} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                      <div className="row g-2 align-items-end">
                        <div className="col-4">
                          <label className={styles.fieldLabel}>Before Due (Days)</label>
                          <input
                            type="number"
                            min={0}
                            max={15}
                            className={styles.input}
                            value={rule.sendBeforeDueDays}
                            onChange={(e) =>
                              setDraft({
                                ...draft,
                                autoSmsConfig: {
                                  ...smsCfg,
                                  audiences: {
                                    ...smsCfg.audiences,
                                    [audType]: {
                                      ...rule,
                                      sendBeforeDueDays: Math.max(0, Number(e.target.value) || 0),
                                    },
                                  },
                                },
                              })
                            }
                          />
                        </div>
                        <div className="col-4">
                          <label className={styles.fieldLabel}>Overdue Repeat Days</label>
                          <input
                            className={styles.input}
                            value={rule.overdueRepeatDays.join(', ')}
                            onChange={(e) => {
                              const nums = e.target.value
                                .split(',')
                                .map((s) => Number(s.trim()))
                                .filter((n) => Number.isFinite(n) && n > 0);
                              setDraft({
                                ...draft,
                                autoSmsConfig: {
                                  ...smsCfg,
                                  audiences: {
                                    ...smsCfg.audiences,
                                    [audType]: { ...rule, overdueRepeatDays: nums },
                                  },
                                },
                              });
                            }}
                            placeholder="1, 3, 7"
                          />
                        </div>
                        <div className="col-4">
                          <label className="d-inline-flex align-items-center gap-2 pb-1" style={{ fontSize: 12, cursor: 'pointer' }}>
                            <input
                              type="checkbox"
                              checked={rule.sendOnDueDate}
                              onChange={(e) =>
                                setDraft({
                                  ...draft,
                                  autoSmsConfig: {
                                    ...smsCfg,
                                    audiences: {
                                      ...smsCfg.audiences,
                                      [audType]: { ...rule, sendOnDueDate: e.target.checked },
                                    },
                                  },
                                })
                              }
                            />
                            <span>Send on Due Date</span>
                          </label>
                        </div>
                      </div>

                      <div>
                        <label className={styles.fieldLabel}>Before-Due Message Template</label>
                        <textarea
                          className={styles.textarea}
                          style={{ minHeight: 54, fontSize: 12 }}
                          value={rule.templateBeforeDue}
                          onChange={(e) =>
                            setDraft({
                              ...draft,
                              autoSmsConfig: {
                                ...smsCfg,
                                audiences: {
                                  ...smsCfg.audiences,
                                  [audType]: { ...rule, templateBeforeDue: e.target.value },
                                },
                              },
                            })
                          }
                        />
                      </div>
                      <div>
                        <label className={styles.fieldLabel}>Overdue Message Template</label>
                        <textarea
                          className={styles.textarea}
                          style={{ minHeight: 54, fontSize: 12 }}
                          value={rule.templateOverdue}
                          onChange={(e) =>
                            setDraft({
                              ...draft,
                              autoSmsConfig: {
                                ...smsCfg,
                                audiences: {
                                  ...smsCfg.audiences,
                                  [audType]: { ...rule, templateOverdue: e.target.value },
                                },
                              },
                            })
                          }
                        />
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Preview & Test Dispatch Runner */}
          <div className={styles.cardBox}>
            <div className={styles.cardBoxHeader}>
              <h2 className={styles.cardBoxTitle}>
                <Send size={15} style={{ marginRight: 6, verticalAlign: '-2px', color: '#2563eb' }} />
                Test Audience Separation &amp; Run Auto-SMS Batch
              </h2>
              <div className="d-flex flex-wrap align-items-center gap-2">
                <select
                  className={styles.filterSelect}
                  value={smsTargetFilter}
                  onChange={(e) => setSmsTargetFilter(e.target.value as MemberType | 'All')}
                >
                  <option value="All">All Audiences (Respect ON/OFF)</option>
                  <option value="Staff">Staff Only</option>
                  <option value="Student">Students Only</option>
                  <option value="Faculty">Faculty Only</option>
                  <option value="Researcher">Researchers Only</option>
                </select>
                <button
                  type="button"
                  className={`${styles.btn} ${styles.btnTintBlue} ${styles.btnSm}`}
                  disabled={smsBusy || busy !== null}
                  onClick={() => void previewSms()}
                >
                  <span>Preview Queue</span>
                </button>
                <button
                  type="button"
                  className={`${styles.btn} ${styles.btnSuccess} ${styles.btnSm}`}
                  disabled={smsBusy || busy !== null}
                  onClick={() => void dispatchSms()}
                >
                  <Send size={13} />
                  <span>{smsBusy ? 'Running...' : 'Save & Run Batch Now'}</span>
                </button>
              </div>
            </div>
            <div className={styles.cardBoxBody}>
              <div className={styles.cellSub} style={{ marginBottom: 10 }}>
                Variables supported in templates: <code>{'{name}'}</code>, <code>{'{book}'}</code>,{' '}
                <code>{'{accession}'}</code>, <code>{'{dueDate}'}</code>, <code>{'{fine}'}</code>,{' '}
                <code>{'{library}'}</code>. Turn e.g. <strong>Staff ON</strong> and <strong>Student OFF</strong> above, then click Preview Queue to verify separation.
              </div>
              <div className={styles.tableWrap} style={{ maxHeight: 300, overflowY: 'auto' }}>
                <table className={styles.table}>
                  <thead>
                    <tr>
                      <th>Time</th>
                      <th>Audience</th>
                      <th>Recipient</th>
                      <th>Trigger</th>
                      <th>Message Preview</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(smsPreviewItems ?? smsLogs).slice(0, 30).map((item, idx) => (
                      <tr key={`${item.id}-${idx}`}>
                        <td className={styles.tabNums}>{item.sentAt}</td>
                        <td>
                          <span className={getPillToneClass(item.audienceType === 'Student' ? 'indigo' : 'amber')}>
                            {item.audienceType}
                          </span>
                        </td>
                        <td>
                          <div className={styles.cellPrimary}>{item.memberName}</div>
                          <div className={styles.cellSub}>{item.phone} · {item.loanNo}</div>
                        </td>
                        <td className={styles.cellSub}>{item.triggerType}</td>
                        <td style={{ fontSize: 12, maxWidth: 360 }}>{item.message}</td>
                        <td>
                          <span
                            className={getPillToneClass(
                              item.status === 'Dispatched'
                                ? 'green'
                                : item.status === 'Previewed'
                                  ? 'indigo'
                                  : item.status === 'Skipped (Audience OFF)'
                                    ? 'amber'
                                    : 'red'
                            )}
                          >
                            {item.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                    {(smsPreviewItems ?? smsLogs).length === 0 && (
                      <tr>
                        <td colSpan={6} className={styles.emptyRow}>
                          Click &quot;Preview Queue&quot; to inspect eligible reminders per audience.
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

      {settingsTab === 'roles-transfers' && (
        <div className="row g-3">
          {/* Parent ERP Role Permissions Matrix */}
          <div className="col-12 col-xl-7">
            <div className={styles.cardBox} style={{ height: '100%' }}>
              <div className={styles.cardBoxHeader}>
                <h2 className={styles.cardBoxTitle}>
                  <Users size={15} style={{ marginRight: 6, verticalAlign: '-2px', color: '#4f46e5' }} />
                  Parent ERP Role Permissions Matrix
                </h2>
                <div className="d-flex align-items-center gap-2">
                  <span className={styles.cellSub}>Role to configure:</span>
                  <select
                    className={styles.filterSelect}
                    value={selectedRole}
                    onChange={(e) => setSelectedRole(e.target.value as ErpDeskRole)}
                  >
                    <option value="super_admin">Super Admin</option>
                    <option value="school_admin">School Admin</option>
                    <option value="librarian">Head Librarian</option>
                    <option value="assistant">Desk Assistant</option>
                    <option value="student">Student / Viewer</option>
                  </select>
                </div>
              </div>
              <div className={styles.tableWrap}>
                <table className={styles.table}>
                  <thead>
                    <tr>
                      <th>Capability</th>
                      <th>Super Admin</th>
                      <th>School Admin</th>
                      <th>Librarian</th>
                      <th>Assistant</th>
                      <th>Student</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(
                      [
                        ['canWaiveFine', 'Waive Unpaid Fines'],
                        ['canDeleteBook', 'Delete Catalog Books'],
                        ['canEditSettings', 'Edit Library Policies'],
                        ['canManageBackup', 'Full JSON Backup / Restore'],
                        ['canTransferBooks', 'Inter-Branch Book Transfer'],
                        ['canApprovePO', 'Approve Purchase Orders'],
                        ['canExportReports', 'Export Audit Reports'],
                        ['canCollectFines', 'Collect Counter / UPI Fines'],
                      ] as Array<[keyof RolePermissionSet, string]>
                    ).map(([permKey, permLabel]) => (
                      <tr key={permKey}>
                        <td className={styles.cellPrimary}>{permLabel}</td>
                        {(['super_admin', 'school_admin', 'librarian', 'assistant', 'student'] as ErpDeskRole[]).map(
                          (roleKey) => (
                            <td key={roleKey} style={{ textAlign: 'center' }}>
                              <input
                                type="checkbox"
                                checked={rolePerms[roleKey][permKey]}
                                disabled={busy !== null || integration?.canManageRoles !== true || roleKey === 'super_admin' || roleKey !== selectedRole}
                                onChange={(e) =>
                                  setDraft({
                                    ...draft,
                                    rolePermissions: {
                                      ...rolePerms,
                                      [roleKey]: {
                                        ...rolePerms[roleKey],
                                        [permKey]: e.target.checked,
                                      },
                                    },
                                  })
                                }
                              />
                            </td>
                          )
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className={styles.modalFooter}>
                <span className={styles.cellSub}>
                  Controls button &amp; action access when connected with Parent School ERP roles.
                </span>
                <button
                  type="button"
                  className={`${styles.btn} ${styles.btnSuccess} ${styles.btnSm}`}
                  disabled={busy !== null || integration?.canManageRoles !== true} onClick={() => void onSaveSettings(draft)}
                >
                  <Save size={13} />
                  <span>Save Role Matrix</span>
                </button>
              </div>
            </div>
          </div>

          {/* Inter-Branch / Inter-School Book Transfer */}
          <div className="col-12 col-xl-5">
            <div className={styles.cardBox} style={{ height: '100%' }}>
              <div className={styles.cardBoxHeader}>
                <h2 className={styles.cardBoxTitle}>
                  <ArrowRightLeft size={15} style={{ marginRight: 6, verticalAlign: '-2px', color: '#059669' }} />
                  Inter-Branch / Inter-School Book Transfer
                </h2>
              </div>
              <div className={styles.cardBoxBody} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                {otherSchools.length === 0 ? (
                  <div className="p-3 rounded border bg-light" style={{ fontSize: 12.5, color: '#475569' }}>
                    No authorized destination school is available for your School World account.
                  </div>
                ) : (
                  <form
                    onSubmit={handleTransfer}
                    style={{ display: 'flex', flexDirection: 'column', gap: 10 }}
                  >
                    <div>
                      <label className={styles.fieldLabel}>Available Copy to Transfer *</label>
                      <select
                        className={styles.select}
                        value={trfSelectedCopyKey}
                        onChange={(e) => setTrfSelectedCopyKey(e.target.value)}
                      >
                        {transferableCopies.map((c) => (
                          <option key={c.key} value={c.key}>
                            {c.accessionNo} — {c.title} ({c.rack})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className={styles.fieldLabel}>Destination Branch / School *</label>
                      <select
                        className={styles.select}
                        value={trfTargetSchoolId}
                        onChange={(e) => {setTrfTargetSchoolId(e.target.value);setTrfTargetShelf('');}}
                      >
                        {otherSchools.map((sch) => (
                          <option key={sch.id} value={sch.id}>
                            {sch.schoolName} ({sch.schoolCode})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className={styles.fieldLabel}>Destination shelf *</label>
                      <select className={styles.select} value={trfTargetShelf} required onChange={(e) => setTrfTargetShelf(e.target.value)}>
                        <option value="">Select destination shelf</option>
                        {(otherSchools.find((s) => s.id === trfTargetSchoolId)?.shelves ?? []).map((s:any) => <option key={s.id} value={s.shelfCode}>{s.shelfLabel || s.shelfCode}</option>)}
                      </select>
                    </div>
                    <div>
                      <label className={styles.fieldLabel}>Transfer Memo / Reason</label>
                      <input
                        className={styles.input}
                        value={trfNotes}
                        onChange={(e) => setTrfNotes(e.target.value)}
                        placeholder="e.g. Sent for Class 12 Board Prep batch"
                      />
                    </div>
                    <button
                      type="submit"
                      className={`${styles.btn} ${styles.btnPrimary}`}
                      disabled={trfBusy || busy !== null || !integration?.canTransferBooks || !trfTargetShelf || transferableCopies.length === 0}
                    >
                      <ArrowRightLeft size={14} />
                      <span>{trfBusy ? 'Transferring...' : 'Transfer Book Copy to Branch'}</span>
                    </button>
                  </form>
                )}

                <div style={{ borderTop: '1px solid #e2e8f0', paddingTop: 10 }}>
                  <div style={{ fontSize: 12.5, fontWeight: 700, marginBottom: 6 }}>
                    Recent Inter-Branch Transfers ({(draft.branchTransfers ?? []).length})
                  </div>
                  {(draft.branchTransfers ?? []).length === 0 ? (
                    <div className={styles.cellSub}>No inter-branch transfers recorded yet.</div>
                  ) : (
                    <div className="d-flex flex-column gap-2" style={{ maxHeight: 220, overflowY: 'auto' }}>
                      {(draft.branchTransfers ?? []).map((tr) => (
                        <div key={tr.id} className="p-2 rounded border bg-light" style={{ fontSize: 12 }}>
                          <div className={styles.cellPrimary}>
                            {tr.transferNo} · {tr.accessionNo} — {tr.bookTitle}
                          </div>
                          <div className={styles.cellSub}>
                            {tr.fromSchoolName} &rarr; {tr.toSchoolName} ({formatShortDate(tr.date)})
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {settingsTab === 'schools-db' && (
        <div className="row g-3">
          {/* Railway PostgreSQL Connection & Schema */}
          <div className="col-12 col-lg-6">
            <div className={styles.cardBox} style={{ height: '100%' }}>
              <div className={styles.cardBoxHeader}>
                <h2 className={styles.cardBoxTitle}>
                  <Database size={15} style={{ marginRight: 6, verticalAlign: '-2px' }} />
                  Campus library database
                </h2>
                <button
                  type="button"
                  className={`${styles.btn} ${styles.btnOutline} ${styles.btnSm}`}
                  disabled={busy !== null || !integration?.dbStatus?.connected || !onDownloadSchema} onClick={() => void runAction('schema',onDownloadSchema)}
                >
                  <Download size={13} />
                  <span>Download Schema SQL</span>
                </button>
              </div>
              <div className={styles.cardBoxBody} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div className={styles.mobileMetric}>
                  <div className="d-flex justify-content-between align-items-center">
                    <span style={{ fontSize: 12.5, fontWeight: 600 }}>Active Storage Mode</span>
                    <span
                      className={getPillToneClass(
                        dbStatus?.connected ? 'green' : 'amber'
                      )}
                    >
                      {integrationLoading ? 'Checking database status…' : !dbStatus ? 'Database status unavailable' : dbStatus.connected ? (dbStatus.rlsEnabled ? 'PostgreSQL connected · RLS active' : 'PostgreSQL connected') : 'Database unavailable'}
                    </span>
                  </div>
                  <div className={styles.cellSub} style={{ marginTop: 4 }}>
                    {dbStatus ? <>{dbStatus.tableCount ?? dbStatus.publicTables?.length ?? '—'} library tables in <strong>{dbStatus.schemaName}</strong>. Records stay on this campus.{dbStatus.rlsEnabled ? ' Row level security is active.' : ' Row level security is not used here.'}</> : 'Database metadata is read from the current campus workspace.'}
                  </div>
                </div>

                {dbStatus?.connected && (
                  <form onSubmit={handleSyncFromErp} style={{display:'flex',flexDirection:'column',gap:8}}>
                    <div style={{fontSize:12.5,fontWeight:700,color:'#0f172a'}}>Sync Members from Existing School World Records</div>
                    <div className="row g-2">
                      <div className="col-12">
                        <label className={styles.fieldLabel}>Existing School Source</label>
                        <select className={styles.select} value={erpSource} disabled={busy !== null || !sources.length} onChange={(e)=>setErpSource(e.target.value)}>
                          <option value="">Select source</option>
                          {sources.map((source)=><option key={source.key} value={source.key}>{source.label}</option>)}
                        </select>
                      </div>
                    </div>
                    <div className={styles.cellSub}>Only records belonging to the authenticated school are read. Existing source links prevent duplicate members.</div>
                    {!sources.length && <div className={styles.cellSub}>No authorized source is available for this workspace.</div>}
                    <button type="submit" disabled={!erpSource || busy !== null || !onSyncMembers} className={`${styles.btn} ${styles.btnPrimary} ${styles.btnSm}`}>{busy === 'sync' ? 'Importing…' : 'Import Non-Duplicate Members Now'}</button>
                  </form>
                )}

                {!dbStatus?.connected && <div style={{fontSize:12,color:'#475569',lineHeight:1.55}}>Database status must be available before importing members or downloading the saved schema. No local or sample-data fallback is used.</div>}
              </div>
            </div>
          </div>

          {/* Multi-School Tenant Manager */}
          <div className="col-12 col-lg-6">
            <div className={styles.cardBox} style={{ height: '100%' }}>
              <div className={styles.cardBoxHeader}>
                <h2 className={styles.cardBoxTitle}>
                  <Building2 size={15} style={{ marginRight: 6, verticalAlign: '-2px' }} />
                  Schools Registry ({schools.length})
                </h2>
              </div>
              <div className={styles.cardBoxBody} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div className="d-flex flex-column gap-2">
                  {schools.map((sch) => {
                    const isCurrent = sch.id === integration?.activeSchoolId || schools.length === 1;
                    return (
                      <div
                        key={sch.id}
                        className="d-flex align-items-center justify-content-between p-2 rounded border"
                        style={{ backgroundColor: isCurrent ? '#eef2ff' : '#ffffff' }}
                      >
                        <div>
                          <div className={styles.cellPrimary}>
                            {sch.schoolName} ({sch.schoolCode})
                          </div>
                          <div className={styles.cellSub}>
                            {sch.city ? `${sch.city} · ` : ''}Tenant ID: {sch.id}
                          </div>
                        </div>
                        {isCurrent && <span className={`${styles.pill} ${styles.pillIndigo}`}>Active Workspace</span>}
                      </div>
                    );
                  })}
                </div>

                {integration?.canManageSchools && onManageSchools && (
                  <div style={{borderTop:'1px solid #e2e8f0',paddingTop:10}}>
                    <div style={{fontSize:12.5,fontWeight:700,marginBottom:6}}>Manage Schools in School World</div>
                    <button type="button" className={`${styles.btn} ${styles.btnPrimary} ${styles.btnSm}`} disabled={busy !== null} onClick={()=>void runAction('schools',onManageSchools)}><Building2 size={13}/><span>School Management</span></button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* In-App Restore Confirmation Modal */}
      {pendingRestorePayload && (
        <div className={styles.backdrop} role="dialog" aria-modal="true">
          <div className={styles.modal}>
            <div className={styles.modalHeader}>
              <h3 className={styles.modalTitle}>Confirm Backup Restore</h3>
              <button
                type="button"
                className={styles.modalCloseBtn}
                disabled={restoringBackup} onClick={() => setPendingRestorePayload(null)}
              >
                <X size={16} />
              </button>
            </div>
            <div className={styles.modalBody}>
              <div className={styles.mobileMetric}>
                <div className={styles.cellPrimary}>{pendingRestorePayload.fileName}</div>
                <div className={styles.cellSub}>
                  Contains {pendingRestorePayload.booksCount} book title(s),{' '}
                  {pendingRestorePayload.membersCount} borrower(s), and{' '}
                  {pendingRestorePayload.circulationsCount} circulation record(s).
                </div>
              </div>
              {error && <div className={styles.errorText} role="alert">{error}</div>}
              <div style={{ fontSize: 12.5, color: '#b45309' }}>
                Restoring this backup will overwrite the active school library data in storage. Locked
                Access Mode governance remains protected unless Super Admin is unlocked.
              </div>
            </div>
            <div className={styles.modalFooter}>
              <span />
              <div className="d-flex gap-2">
                <button
                  type="button"
                  className={`${styles.btn} ${styles.btnOutline}`}
                  disabled={restoringBackup} onClick={() => setPendingRestorePayload(null)}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className={`${styles.btn} ${styles.btnDanger}`}
                  disabled={restoringBackup}
                  onClick={() => void handleConfirmRestore()}
                >
                  <Upload size={14} />
                  <span>{restoringBackup ? 'Restoring...' : 'Restore Backup Now'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
