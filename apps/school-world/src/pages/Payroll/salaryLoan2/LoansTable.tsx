import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  formatINR,
  formatShortMonthLabel,
  LoanStatus,
  SalaryLoan,
  ViewMode,
} from './salaryLoan';
import menuStyles from './DropdownMenu.module.css';
import styles from './LoansTable.module.css';

interface LoansTableProps {
  loans: SalaryLoan[];
  allLoans: SalaryLoan[];
  selectedMonth: string;
  viewMode: ViewMode;
  selectedIds: string[];
  onToggleSelectAll: () => void;
  onToggleSelectOne: (id: string) => void;
  onChangeStatus: (id: string, nextStatus: LoanStatus) => void;
  onViewLoan: (loan: SalaryLoan) => void;
  onEditLoan: (loan: SalaryLoan) => void;
  onFilterByEmployee: (empCode: string) => void;
  onPrintLoan: (loan: SalaryLoan) => void;
  onDeleteLoan: (id: string) => void;
  canApprove: boolean;
  canDelete: boolean;
}

interface FloatingMenuState {
  type: 'status' | 'action';
  loan: SalaryLoan;
  top: number;
  left: number;
}

const STATUS_TOOLTIPS: Record<LoanStatus, string> = {
  Submitted: 'Waiting for loan approval',
  Approved: 'Approved for payroll EMI schedule',
  Active: 'Active EMI recovery in progress',
  Closed: 'Fully recovered and closed',
  Rejected: 'Loan request rejected',
};

function getPillClass(status: LoanStatus): string {
  switch (status) {
    case 'Submitted':
      return styles.pillSubmitted;
    case 'Approved':
      return styles.pillApproved;
    case 'Active':
      return styles.pillActive;
    case 'Closed':
      return styles.pillClosed;
    case 'Rejected':
      return styles.pillRejected;
  }
}

export function LoansTable({
  loans,
  allLoans,
  selectedMonth,
  viewMode,
  selectedIds,
  onToggleSelectAll,
  onToggleSelectOne,
  onChangeStatus,
  onViewLoan,
  onEditLoan,
  onFilterByEmployee,
  onPrintLoan,
  onDeleteLoan,
  canApprove,
  canDelete,
}: LoansTableProps) {
  const [floatingMenu, setFloatingMenu] = useState<FloatingMenuState | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const portalMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        portalMenuRef.current?.contains(target) ||
        rootRef.current?.contains(target)
      ) {
        return;
      }
      setFloatingMenu(null);
    };
    const handleScrollOrResize = () => setFloatingMenu(null);

    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('scroll', handleScrollOrResize, true);
    window.addEventListener('resize', handleScrollOrResize);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('scroll', handleScrollOrResize, true);
      window.removeEventListener('resize', handleScrollOrResize);
    };
  }, []);

  const allSelected = loans.length > 0 && loans.every((l) => selectedIds.includes(l.id));
  const emiSubLabel = selectedMonth ? formatShortMonthLabel(selectedMonth) : 'All mo.';

  const displayRows: Array<SalaryLoan & { groupedCount?: number }> =
    viewMode === 'all'
      ? loans
      : Object.values(
          loans.reduce<Record<string, SalaryLoan & { groupedCount: number }>>((acc, item) => {
            if (!acc[item.empCode]) {
              acc[item.empCode] = { ...item, groupedCount: 1 };
            } else {
              const existing = acc[item.empCode];
              existing.loanAmount += item.loanAmount;
              existing.planEmi += item.planEmi;
              existing.recoveredAmount += item.recoveredAmount;
              existing.groupedCount += 1;
              if (item.emiDue !== null) {
                existing.emiDue = (existing.emiDue ?? 0) + item.emiDue;
              }
              if (item.cutFromSalary !== null) {
                existing.cutFromSalary = (existing.cutFromSalary ?? 0) + item.cutFromSalary;
              }
              if (item.pendingInTable !== null) {
                existing.pendingInTable = (existing.pendingInTable ?? 0) + item.pendingInTable;
              }
            }
            return acc;
          }, {})
        );

  const openStatusMenu = (loan: SalaryLoan, buttonEl: HTMLButtonElement) => {
    if (viewMode !== 'all' || !canApprove || loan.status !== 'Submitted') return;
    if (floatingMenu?.type === 'status' && floatingMenu.loan.id === loan.id) {
      setFloatingMenu(null);
      return;
    }
    const rect = buttonEl.getBoundingClientRect();
    const menuHeight = 101;
    const fitsBelow = rect.bottom + 4 + menuHeight <= window.innerHeight - 8;
    setFloatingMenu({
      type: 'status',
      loan,
      top: fitsBelow ? rect.bottom + 4 : Math.max(8, rect.top - menuHeight - 4),
      left: Math.min(rect.left, window.innerWidth - 192 - 8),
    });
  };

  const openActionMenu = (loan: SalaryLoan, buttonEl: HTMLButtonElement) => {
    if (floatingMenu?.type === 'action' && floatingMenu.loan.id === loan.id) {
      setFloatingMenu(null);
      return;
    }
    const rect = buttonEl.getBoundingClientRect();
    const menuHeight = 306;
    const fitsBelow = rect.bottom + 4 + menuHeight <= window.innerHeight - 8;
    setFloatingMenu({
      type: 'action',
      loan,
      top: fitsBelow ? rect.bottom + 4 : Math.max(8, rect.top - menuHeight - 4),
      left: Math.max(8, rect.right - 208),
    });
  };

  return (
    <div ref={rootRef} className={styles.root}>
      <div className={`${styles.tableWrap} d-none d-md-block`}>
        <table data-salary-loan-table className={styles.table}>
        <thead className={styles.thead}>
          <tr className={styles.headRow}>
            <th className={`${styles.th} ${styles.thCheckbox}`}>
              <button
                className={`${styles.checkboxBtn} ${allSelected ? styles.checkboxChecked : ''}`}
                role="checkbox"
                aria-checked={allSelected}
                aria-label="Select all"
                type="button"
                onClick={onToggleSelectAll}
              >
                {allSelected && (
                  <svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M20 6 9 17l-5-5" />
                  </svg>
                )}
              </button>
            </th>
            <th className={`${styles.th} ${styles.thDate}`}>Date</th>
            <th className={`${styles.th} ${styles.thEmployee}`}>Employee</th>
            <th className={`${styles.th} ${styles.thLoan}`}>Loan</th>
            <th className={`${styles.th} ${styles.thPlanEmi}`}>Plan EMI</th>
            <th className={`${styles.th} ${styles.thEmiDue}`}>
              EMI due
              <span className={styles.thSub}>{emiSubLabel}</span>
            </th>
            <th className={`${styles.th} ${styles.thCut}`}>
              Cut
              <span className={styles.thSub}>from salary</span>
            </th>
            <th className={`${styles.th} ${styles.thPending}`}>Pending</th>
            <th className={`${styles.th} ${styles.thStatus}`}>Status</th>
            <th className={`${styles.th} ${styles.thActions}`}>Actions</th>
          </tr>
        </thead>

        <tbody className={styles.tbody}>
          {displayRows.length === 0 ? (
            <tr>
              <td colSpan={10} className={styles.emptyRow}>
                No salary loans match the current filters.
              </td>
            </tr>
          ) : (
            displayRows.map((loan) => {
              const isSelected = selectedIds.includes(loan.id);
              return (
                <tr key={loan.id} className={styles.bodyRow}>
                  <td className={`${styles.td} ${styles.tdCheckbox}`}>
                    <button
                      className={`${styles.checkboxBtn} ${isSelected ? styles.checkboxChecked : ''}`}
                      role="checkbox"
                      aria-checked={isSelected}
                      aria-label="Select"
                      type="button"
                      onClick={() => onToggleSelectOne(loan.id)}
                    >
                      {isSelected && (
                        <svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M20 6 9 17l-5-5" />
                        </svg>
                      )}
                    </button>
                  </td>

                  <td className={`${styles.td} ${styles.tdDate}`}>
                    <a
                      className={styles.dateLink}
                      href={`#loan-${loan.id}`}
                      title={`Loan ${loan.reference || ''}`}
                      onClick={(e) => {
                        e.preventDefault();
                        onViewLoan(loan);
                      }}
                    >
                      {loan.date}
                    </a>
                  </td>

                  <td className={`${styles.td} ${styles.tdEmployee}`}>
                    <div className={styles.empBox}>
                      <div className={`${styles.truncate} ${styles.empCode}`}>
                        {loan.empCode}
                        {loan.groupedCount && loan.groupedCount > 1
                          ? ` • ${loan.groupedCount} loans`
                          : ''}
                      </div>
                      <a
                        className={`${styles.truncate} ${styles.empName}`}
                        href={`#loan-${loan.id}`}
                        title={loan.empName}
                        onClick={(e) => {
                          e.preventDefault();
                          onViewLoan(loan);
                        }}
                      >
                        {loan.empName}
                      </a>
                      <div className={`${styles.truncate} ${styles.empDept}`}>
                        {loan.department}
                      </div>
                    </div>
                  </td>

                  <td className={`${styles.td} ${styles.tdLoan}`}>
                    <div className={`${styles.truncate} ${styles.loanAmt}`}>
                      {formatINR(loan.loanAmount, loan.currency)}
                    </div>
                  </td>

                  <td className={`${styles.td} ${styles.tdPlanEmi}`}>
                    <div className={`${styles.truncate} ${styles.planEmiAmt}`}>
                      {formatINR(loan.planEmi, loan.currency)}
                    </div>
                    <div className={styles.planMonths}>Plan {loan.planMonths} mo.</div>
                  </td>

                  <td className={`${styles.td} ${styles.tdEmiDue}`}>
                    {loan.emiDue !== null ? (
                      <span className={styles.val12}>{formatINR(loan.emiDue, loan.currency)}</span>
                    ) : (
                      <span className={styles.dashMuted}>—</span>
                    )}
                  </td>

                  <td className={`${styles.td} ${styles.tdCut}`}>
                    {loan.cutFromSalary !== null ? (
                      <span className={styles.val12}>{formatINR(loan.cutFromSalary, loan.currency)}</span>
                    ) : (
                      <span className={styles.dashMuted}>—</span>
                    )}
                  </td>

                  <td className={`${styles.td} ${styles.tdPending}`}>
                    {loan.pendingInTable !== null ? (
                      <span className={styles.val12}>{formatINR(loan.pendingInTable, loan.currency)}</span>
                    ) : (
                      <span className={styles.dashMuted}>—</span>
                    )}
                  </td>

                  <td className={`${styles.td} ${styles.tdStatus}`}>
                    <button
                      className={styles.statusBtn}
                      type="button"
                      disabled={viewMode !== 'all' || !canApprove || loan.status !== 'Submitted'}
                      title={canApprove && loan.status === 'Submitted' ? 'Click to approve or reject' : STATUS_TOOLTIPS[loan.status]}
                      onClick={(e) => openStatusMenu(loan, e.currentTarget)}
                    >
                      <div className={styles.statusPillWrap}>
                        <span
                          className={`${styles.statusPill} ${getPillClass(loan.status)}`}
                          title={STATUS_TOOLTIPS[loan.status]}
                        >
                          <svg
                            className={styles.pillIcon}
                            viewBox="0 0 24 24"
                            width="24"
                            height="24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          >
                            <circle cx="12" cy="12" r="10" />
                            <polyline points="12 6 12 12 16 14" />
                          </svg>
                          <span className={styles.pillText}>{loan.status}</span>
                        </span>
                      </div>
                      <svg
                        className={styles.statusChev}
                        viewBox="0 0 24 24"
                        width="24"
                        height="24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <path d="m6 9 6 6 6-6" />
                      </svg>
                    </button>
                  </td>

                  <td className={`${styles.td} ${styles.tdActions}`}>
                    <div className={styles.actionsEnd}>
                      <div className={styles.actionGroup}>
                        <a
                          className={styles.viewBtn}
                          href={`#loan-${loan.id}`}
                          title="View"
                          onClick={(e) => {
                            e.preventDefault();
                            onViewLoan(loan);
                          }}
                        >
                          <svg
                            className={styles.svg16}
                            viewBox="0 0 24 24"
                            width="24"
                            height="24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          >
                            <path d="M2.06 12.35a1 1 0 0 1 0-.7 10.75 10.75 0 0 1 19.88 0 1 1 0 0 1 0 .7 10.75 10.75 0 0 1-19.88 0" />
                            <circle cx="12" cy="12" r="3" />
                          </svg>
                        </a>
                        <span className={styles.actionSep} />
                        <div className={styles.moreWrap}>
                          <button
                            className={styles.moreBtn}
                            type="button"
                            title="Actions"
                            onClick={(e) => openActionMenu(loan, e.currentTarget)}
                          >
                            <svg
                              className={styles.svg16}
                              viewBox="0 0 24 24"
                              width="24"
                              height="24"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="2"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            >
                              <circle cx="12" cy="12" r="1" />
                              <circle cx="19" cy="12" r="1" />
                              <circle cx="5" cy="12" r="1" />
                            </svg>
                          </button>
                        </div>
                      </div>
                    </div>
                  </td>
                </tr>
              );
            })
          )}
        </tbody>
      </table>
      </div>

      {/* Mobile card list (Bootstrap < md) */}
      <div className={`${styles.mobileList} d-block d-md-none`}>
        <div className={styles.mobileSelectBar}>
          <button
            className={`${styles.checkboxBtn} ${allSelected ? styles.checkboxChecked : ''}`}
            role="checkbox"
            aria-checked={allSelected}
            aria-label="Select all"
            type="button"
            onClick={onToggleSelectAll}
          >
            {allSelected && (
              <svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                <path d="M20 6 9 17l-5-5" />
              </svg>
            )}
          </button>
          <span className={styles.mobileSelectLabel}>
            {displayRows.length === 0
              ? 'No loans'
              : allSelected
                ? `All ${displayRows.length} selected`
                : `Select all (${displayRows.length})`}
          </span>
        </div>

        {displayRows.length === 0 ? (
          <div className={styles.emptyRow}>No salary loans match the current filters.</div>
        ) : (
          displayRows.map((loan) => {
            const isSelected = selectedIds.includes(loan.id);
            return (
              <div key={`m-${loan.id}`} className={styles.mobileCard}>
                <div className={styles.mobileCardTop}>
                  <div className={styles.mobileCardIdentity}>
                    <button
                      className={`${styles.checkboxBtn} ${isSelected ? styles.checkboxChecked : ''}`}
                      role="checkbox"
                      aria-checked={isSelected}
                      aria-label="Select"
                      type="button"
                      onClick={() => onToggleSelectOne(loan.id)}
                    >
                      {isSelected && (
                        <svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M20 6 9 17l-5-5" />
                        </svg>
                      )}
                    </button>
                    <div className={styles.mobileEmpText}>
                      <div className={styles.empCode}>
                        {loan.empCode}
                        {loan.groupedCount && loan.groupedCount > 1
                          ? ` • ${loan.groupedCount} loans`
                          : ''}{' '}
                        · {loan.department}
                      </div>
                      <a
                        className={styles.mobileEmpName}
                        href={`#loan-${loan.id}`}
                        onClick={(e) => {
                          e.preventDefault();
                          onViewLoan(loan);
                        }}
                      >
                        {loan.empName}
                      </a>
                    </div>
                  </div>

                  <button
                    className={styles.statusBtn}
                    type="button"
                    disabled={viewMode !== 'all' || !canApprove || loan.status !== 'Submitted'}
                    title={canApprove && loan.status === 'Submitted' ? 'Click to approve or reject' : STATUS_TOOLTIPS[loan.status]}
                    onClick={(e) => openStatusMenu(loan, e.currentTarget)}
                  >
                    <div className={styles.statusPillWrap}>
                      <span
                        className={`${styles.statusPill} ${getPillClass(loan.status)}`}
                        title={STATUS_TOOLTIPS[loan.status]}
                      >
                        <svg
                          className={styles.pillIcon}
                          viewBox="0 0 24 24"
                          width="24"
                          height="24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        >
                          <circle cx="12" cy="12" r="10" />
                          <polyline points="12 6 12 12 16 14" />
                        </svg>
                        <span className={styles.pillText}>{loan.status}</span>
                      </span>
                    </div>
                    <svg
                      className={styles.statusChev}
                      viewBox="0 0 24 24"
                      width="24"
                      height="24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="m6 9 6 6 6-6" />
                    </svg>
                  </button>
                </div>

                <div className={`row g-2 ${styles.mobileMetricsRow}`}>
                  <div className="col-6">
                    <div className={styles.mobileMetricBox}>
                      <span className={styles.mobileMetricLabel}>Loan</span>
                      <span className={styles.mobileMetricVal}>{formatINR(loan.loanAmount, loan.currency)}</span>
                    </div>
                  </div>
                  <div className="col-6">
                    <div className={styles.mobileMetricBox}>
                      <span className={styles.mobileMetricLabel}>Plan EMI</span>
                      <span className={styles.mobileMetricVal}>
                        {formatINR(loan.planEmi, loan.currency)}{' '}
                        <span className={styles.mobileMetricSub}>({loan.planMonths} mo.)</span>
                      </span>
                    </div>
                  </div>
                  <div className="col-6">
                    <div className={styles.mobileMetricBox}>
                      <span className={styles.mobileMetricLabel}>EMI due ({emiSubLabel})</span>
                      <span className={styles.mobileMetricVal}>
                        {loan.emiDue !== null ? formatINR(loan.emiDue, loan.currency) : '—'}
                      </span>
                    </div>
                  </div>
                  <div className="col-6">
                    <div className={styles.mobileMetricBox}>
                      <span className={styles.mobileMetricLabel}>Pending</span>
                      <span className={styles.mobileMetricVal}>
                        {loan.pendingInTable !== null ? formatINR(loan.pendingInTable, loan.currency) : '—'}
                      </span>
                    </div>
                  </div>
                </div>

                <div className={styles.mobileCardBottom}>
                  <div className={styles.mobileDateWrap}>
                    <a
                      className={styles.dateLink}
                      href={`#loan-${loan.id}`}
                      onClick={(e) => {
                        e.preventDefault();
                        onViewLoan(loan);
                      }}
                    >
                      {loan.date}
                    </a>
                    {loan.cutFromSalary !== null && (
                      <span className={styles.mobileCutBadge}>
                        Cut: {formatINR(loan.cutFromSalary, loan.currency)}
                      </span>
                    )}
                  </div>

                  <div className={styles.actionGroup}>
                    <a
                      className={styles.viewBtn}
                      href={`#loan-${loan.id}`}
                      title="View"
                      onClick={(e) => {
                        e.preventDefault();
                        onViewLoan(loan);
                      }}
                    >
                      <svg
                        className={styles.svg16}
                        viewBox="0 0 24 24"
                        width="24"
                        height="24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <path d="M2.06 12.35a1 1 0 0 1 0-.7 10.75 10.75 0 0 1 19.88 0 1 1 0 0 1 0 .7 10.75 10.75 0 0 1-19.88 0" />
                        <circle cx="12" cy="12" r="3" />
                      </svg>
                    </a>
                    <span className={styles.actionSep} />
                    <div className={styles.moreWrap}>
                      <button
                        className={styles.moreBtn}
                        type="button"
                        title="Actions"
                        onClick={(e) => openActionMenu(loan, e.currentTarget)}
                      >
                        <svg
                          className={styles.svg16}
                          viewBox="0 0 24 24"
                          width="24"
                          height="24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        >
                          <circle cx="12" cy="12" r="1" />
                          <circle cx="19" cy="12" r="1" />
                          <circle cx="5" cy="12" r="1" />
                        </svg>
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {floatingMenu &&
        createPortal(
          <div
            ref={portalMenuRef}
            role="menu"
            className={`${menuStyles.menu} ${
              floatingMenu.type === 'status'
                ? menuStyles.menuStatus
                : menuStyles.menuRecordActions
            }`}
            style={{
              position: 'fixed',
              top: `${floatingMenu.top}px`,
              left: `${floatingMenu.left}px`,
            }}
          >
            {floatingMenu.type === 'status' ? (
              <>
                <div className={menuStyles.groupLabel}>Change status</div>
                <button
                  type="button"
                  role="menuitem"
                  className={menuStyles.item}
                  onClick={() => {
                    onChangeStatus(floatingMenu.loan.id, 'Approved');
                    setFloatingMenu(null);
                  }}
                >
                  <svg
                    className={`${menuStyles.icon} ${menuStyles.iconApprove}`}
                    viewBox="0 0 24 24"
                    width="24"
                    height="24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M21.8 10A10 10 0 1 1 17 3.34" />
                    <path d="m9 11 3 3L22 4" />
                  </svg>
                  <span>Approve</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  className={`${menuStyles.item} ${menuStyles.itemDanger}`}
                  onClick={() => {
                    onChangeStatus(floatingMenu.loan.id, 'Rejected');
                    setFloatingMenu(null);
                  }}
                >
                  <svg
                    className={menuStyles.icon}
                    viewBox="0 0 24 24"
                    width="24"
                    height="24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <circle cx="12" cy="12" r="10" />
                    <path d="m15 9-6 6" />
                    <path d="m9 9 6 6" />
                  </svg>
                  <span>Reject</span>
                </button>
              </>
            ) : (
              <>
                {viewMode === 'all' && canApprove && floatingMenu.loan.status === 'Submitted' && <><div className={menuStyles.groupLabel}>Change status</div>
                <button
                  type="button"
                  role="menuitem"
                  className={menuStyles.item}
                  onClick={() => {
                    onChangeStatus(floatingMenu.loan.id, 'Approved');
                    setFloatingMenu(null);
                  }}
                >
                  <svg
                    className={`${menuStyles.icon} ${menuStyles.iconApprove}`}
                    viewBox="0 0 24 24"
                    width="24"
                    height="24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M21.8 10A10 10 0 1 1 17 3.34" />
                    <path d="m9 11 3 3L22 4" />
                  </svg>
                  <span>Approve</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  className={`${menuStyles.item} ${menuStyles.itemDanger}`}
                  onClick={() => {
                    onChangeStatus(floatingMenu.loan.id, 'Rejected');
                    setFloatingMenu(null);
                  }}
                >
                  <svg
                    className={menuStyles.icon}
                    viewBox="0 0 24 24"
                    width="24"
                    height="24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <circle cx="12" cy="12" r="10" />
                    <path d="m15 9-6 6" />
                    <path d="m9 9 6 6" />
                  </svg>
                  <span>Reject</span>
                </button>

                <div className={menuStyles.separator} role="separator" /></>}

                <div className={menuStyles.groupLabel}>Record</div>
                <a
                  role="menuitem"
                  className={menuStyles.item}
                  href={`#loan-${floatingMenu.loan.id}`}
                  onClick={(e) => {
                    e.preventDefault();
                    onViewLoan(floatingMenu.loan);
                    setFloatingMenu(null);
                  }}
                >
                  <svg
                    className={menuStyles.icon}
                    viewBox="0 0 24 24"
                    width="24"
                    height="24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M2.06 12.35a1 1 0 0 1 0-.7 10.75 10.75 0 0 1 19.88 0 1 1 0 0 1 0 .7 10.75 10.75 0 0 1-19.88 0" />
                    <circle cx="12" cy="12" r="3" />
                  </svg>
                  <span>View</span>
                </a>
                <button
                  type="button"
                  role="menuitem"
                  className={menuStyles.item}
                  onClick={() => {
                    onFilterByEmployee(floatingMenu.loan.empCode);
                    setFloatingMenu(null);
                  }}
                >
                  <svg
                    className={menuStyles.icon}
                    viewBox="0 0 24 24"
                    width="24"
                    height="24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
                    <path d="M3 3v5h5" />
                    <path d="M12 7v5l4 2" />
                  </svg>
                  <span>
                    All loans (
                    {allLoans.filter((l) => l.empCode === floatingMenu.loan.empCode).length})
                  </span>
                </button>
                {viewMode === 'all' && <a
                  role="menuitem"
                  className={menuStyles.item}
                  href={`#loan-${floatingMenu.loan.id}/edit`}
                  onClick={(e) => {
                    e.preventDefault();
                    onEditLoan(floatingMenu.loan);
                    setFloatingMenu(null);
                  }}
                >
                  <svg
                    className={menuStyles.icon}
                    viewBox="0 0 24 24"
                    width="24"
                    height="24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M12 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
                    <path d="M18.38 2.63a1 1 0 0 1 3 3l-9.02 9.01a2 2 0 0 1-.85.5l-2.87.84a.5.5 0 0 1-.62-.62l.84-2.87a2 2 0 0 1 .5-.85z" />
                  </svg>
                  <span>Edit</span>
                </a>}
                <a
                  role="menuitem"
                  className={menuStyles.item}
                  href={`#loan-${floatingMenu.loan.id}/print`}
                  onClick={(e) => {
                    e.preventDefault();
                    onPrintLoan(floatingMenu.loan);
                    setFloatingMenu(null);
                  }}
                >
                  <svg
                    className={menuStyles.icon}
                    viewBox="0 0 24 24"
                    width="24"
                    height="24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" />
                    <path d="M6 9V3a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v6" />
                    <rect x="6" y="14" width="12" height="8" rx="1" />
                  </svg>
                  <span>Print</span>
                </a>

                {viewMode === 'all' && canDelete && ['Submitted', 'Rejected'].includes(floatingMenu.loan.status) && <><div className={menuStyles.separator} role="separator" />

                <button
                  type="button"
                  role="menuitem"
                  className={`${menuStyles.item} ${menuStyles.itemDanger}`}
                  onClick={() => {
                    onDeleteLoan(floatingMenu.loan.id);
                    setFloatingMenu(null);
                  }}
                >
                  <svg
                    className={menuStyles.icon}
                    viewBox="0 0 24 24"
                    width="24"
                    height="24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M3 6h18" />
                    <path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6" />
                    <path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2" />
                    <line x1="10" x2="10" y1="11" y2="17" />
                    <line x1="14" x2="14" y1="11" y2="17" />
                  </svg>
                  <span>Delete</span>
                </button></>}
              </>
            )}
          </div>,
          document.body
        )}
    </div>
  );
}
