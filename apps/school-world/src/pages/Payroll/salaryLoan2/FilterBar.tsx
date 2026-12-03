import { useEffect, useRef, useState } from 'react';
import { formatMonthLabel, LoanStatus } from './salaryLoan';
import styles from './FilterBar.module.css';

interface FilterBarProps {
  searchQuery: string;
  onSearchChange: (value: string) => void;
  statusFilter: LoanStatus | 'All';
  onStatusFilterChange: (value: LoanStatus | 'All') => void;
  lowSalaryOnly: boolean;
  onToggleLowSalary: () => void;
  selectedMonth: string; // YYYY-MM or '' for All mo.
  onMonthChange: (month: string) => void;
  onApplyMonth: () => void;
  onAllMonths: () => void;
}

const STATUS_OPTIONS: Array<LoanStatus | 'All'> = [
  'All',
  'Submitted',
  'Approved',
  'Active',
  'Closed',
  'Rejected',
];

const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function FilterBar({
  searchQuery,
  onSearchChange,
  statusFilter,
  onStatusFilterChange,
  lowSalaryOnly,
  onToggleLowSalary,
  selectedMonth,
  onMonthChange,
  onApplyMonth,
  onAllMonths,
}: FilterBarProps) {
  const [statusOpen, setStatusOpen] = useState(false);
  const [monthOpen, setMonthOpen] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);

  const parsedYear = selectedMonth ? Number(selectedMonth.split('-')[0]) : new Date().getFullYear();
  const [pickerYear, setPickerYear] = useState<number>(parsedYear || new Date().getFullYear());
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (selectedMonth) {
      const yr = Number(selectedMonth.split('-')[0]);
      if (!Number.isNaN(yr)) setPickerYear(yr);
    }
  }, [selectedMonth]);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setStatusOpen(false);
        setMonthOpen(false);
        setGuideOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const stepMonth = (delta: number) => {
    const base = selectedMonth || `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}`;
    const [y, m] = base.split('-').map(Number);
    const d = new Date(y, m - 1 + delta, 1);
    const nextStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    onMonthChange(nextStr);
  };

  return (
    <div ref={rootRef} className={styles.root}>
      <div className={styles.filterCard}>
        <div className={styles.searchWrap}>
          <svg
            className={styles.searchIcon}
            viewBox="0 0 24 24"
            width="24"
            height="24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <circle cx="11" cy="11" r="8" />
            <path d="m21 21-4.3-4.3" />
          </svg>
          <input
            className={styles.searchInput}
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Name or employee code"
            aria-label="Name or employee code"
          />
        </div>

        <div className={styles.dropdownWrap}>
          <button
            className={styles.comboboxBtn}
            role="combobox"
            aria-expanded={statusOpen}
            type="button"
            onClick={() => {
              setStatusOpen((prev) => !prev);
              setMonthOpen(false);
              setGuideOpen(false);
            }}
          >
            <span className={styles.comboboxLabel}>{statusFilter}</span>
            <svg
              className={`${styles.svg16} ${styles.chevMuted}`}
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
          {statusOpen && (
            <div className={styles.dropdownMenu}>
              {STATUS_OPTIONS.map((opt) => (
                <button
                  key={opt}
                  type="button"
                  className={`${styles.dropdownItem} ${
                    statusFilter === opt ? styles.dropdownItemActive : ''
                  }`}
                  onClick={() => {
                    onStatusFilterChange(opt);
                    setStatusOpen(false);
                  }}
                >
                  <span>{opt}</span>
                  {statusFilter === opt && <span>✓</span>}
                </button>
              ))}
            </div>
          )}
        </div>

        <button
          className={`${styles.btnBase} ${styles.lowSalaryBtn} ${
            lowSalaryOnly ? styles.lowSalaryBtnActive : ''
          }`}
          type="button"
          onClick={onToggleLowSalary}
          title="Filter loans where EMI exceeds net salary threshold"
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
            <path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3" />
            <path d="M12 9v4" />
            <path d="M12 17h.01" />
          </svg>
          <span>Low salary</span>
        </button>

        <button
          className={`${styles.btnBase} ${styles.iconBtn}`}
          type="button"
          title="Previous month"
          onClick={() => stepMonth(-1)}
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
            <path d="m15 18-6-6 6-6" />
          </svg>
        </button>

        <div className={styles.monthInputWrap}>
          <button
            type="button"
            className={styles.monthBtn}
            title="Select month"
            onClick={() => {
              setMonthOpen((prev) => !prev);
              setStatusOpen(false);
              setGuideOpen(false);
            }}
          >
            {selectedMonth ? formatMonthLabel(selectedMonth) : 'All months'}
          </button>
          {monthOpen && (
            <div className={styles.monthPopover}>
              <div className={styles.monthYearRow}>
                <button
                  type="button"
                  className={styles.monthYearBtn}
                  onClick={() => setPickerYear((y) => y - 1)}
                >
                  ‹
                </button>
                <span>{pickerYear}</span>
                <button
                  type="button"
                  className={styles.monthYearBtn}
                  onClick={() => setPickerYear((y) => y + 1)}
                >
                  ›
                </button>
              </div>
              <div className={styles.monthGrid}>
                {SHORT_MONTHS.map((mName, idx) => {
                  const val = `${pickerYear}-${String(idx + 1).padStart(2, '0')}`;
                  const active = selectedMonth === val;
                  return (
                    <button
                      key={mName}
                      type="button"
                      className={`${styles.monthCell} ${active ? styles.monthCellActive : ''}`}
                      onClick={() => {
                        onMonthChange(val);
                        setMonthOpen(false);
                      }}
                    >
                      {mName}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        <button
          className={`${styles.btnBase} ${styles.iconBtn}`}
          type="button"
          title="Next month"
          onClick={() => stepMonth(1)}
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
            <path d="m9 18 6-6-6-6" />
          </svg>
        </button>

        <button
          className={`${styles.btnBase} ${styles.goBtn}`}
          type="button"
          onClick={onApplyMonth}
        >
          Go
        </button>

        <button
          className={`${styles.btnBase} ${styles.allMoBtn} ${
            selectedMonth === '' ? styles.allMoBtnActive : ''
          }`}
          type="button"
          onClick={onAllMonths}
        >
          All mo.
        </button>
      </div>

      <div className={styles.guideWrap}>
        <button
          className={`${styles.btnBase} ${styles.guideBtn}`}
          type="button"
          title="Salary Loan & EMI Workflow Guide"
          aria-label="Guide"
          aria-expanded={guideOpen}
          onClick={() => {
            setGuideOpen((prev) => !prev);
            setStatusOpen(false);
            setMonthOpen(false);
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
            <circle cx="12" cy="12" r="10" />
            <path d="M12 16v-4" />
            <path d="M12 8h.01" />
          </svg>
          <span className={styles.guideLabel}>Guide</span>
          <svg
            className={`${styles.svg16} ${styles.guideChevron}`}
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

        {guideOpen && (
          <div className={styles.guidePopover}>
            <h4 className={styles.guideTitle}>Salary Loan &amp; EMI Workflow</h4>
            <ol className={styles.guideList}>
              <li>New loans start in <strong>Submitted</strong> status awaiting approval.</li>
              <li>Approve or activate a loan to schedule monthly EMI deductions.</li>
              <li>Before payroll lock, adjust due EMIs here and regenerate payroll.</li>
              <li>Use <strong>Low salary</strong> to spot cases where EMI exceeds net pay.</li>
            </ol>
          </div>
        )}
      </div>
    </div>
  );
}
