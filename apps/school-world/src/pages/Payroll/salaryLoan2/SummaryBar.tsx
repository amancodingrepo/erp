import { formatINR, LoanStatus } from './salaryLoan';
import styles from './SummaryBar.module.css';

interface SummaryBarProps {
  totalLoansCount: number;
  totalAmount: number;
  recoveredAmount: number;
  pendingAmount: number;
  currency: string | null;
  submittedCount: number;
  statusFilter: LoanStatus | 'All';
  onFilterByStatus: (status: LoanStatus | 'All') => void;
}

export function SummaryBar({
  totalLoansCount,
  totalAmount,
  recoveredAmount,
  pendingAmount,
  currency,
  submittedCount,
  statusFilter,
  onFilterByStatus,
}: SummaryBarProps) {
  return (
    <div className={styles.root}>
      <span className={styles.loansCount}>
        <strong className={styles.countNum}>{totalLoansCount}</strong> loans
      </span>
      <span className={styles.divider}>|</span>
      <span className={styles.metricBlock}>
        Total: <strong className={styles.totalVal}>{formatINR(totalAmount, currency)}</strong>
      </span>
      <span className={styles.metricBlock}>
        Recovered: <strong className={styles.recoveredVal}>{formatINR(recoveredAmount, currency)}</strong>
      </span>
      <span className={styles.metricBlock}>
        Pending: <strong className={styles.pendingVal}>{formatINR(pendingAmount, currency)}</strong>
      </span>
      <span className={styles.divider}>|</span>
      <div className={styles.pillsWrap}>
        <button
          type="button"
          className={`${styles.statusPillBtn} ${
            statusFilter === 'Submitted' ? styles.statusPillBtnActive : ''
          }`}
          onClick={() =>
            onFilterByStatus(statusFilter === 'Submitted' ? 'All' : 'Submitted')
          }
          title="Filter by Submitted loans"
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
          <span>Submitted: {submittedCount}</span>
        </button>
      </div>
    </div>
  );
}
