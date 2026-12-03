import { ViewMode } from './salaryLoan';
import styles from './ViewToggleBar.module.css';

interface ViewToggleBarProps {
  viewMode: ViewMode;
  onViewModeChange: (mode: ViewMode) => void;
}

export function ViewToggleBar({ viewMode, onViewModeChange }: ViewToggleBarProps) {
  return (
    <div className={styles.root}>
      <div className={styles.leftGroup}>
        <div className={styles.segmented}>
          <button
            className={`${styles.tabBtn} ${viewMode === 'all' ? styles.tabBtnActive : ''}`}
            type="button"
            onClick={() => onViewModeChange('all')}
          >
            <svg
              className={styles.tabIcon}
              viewBox="0 0 24 24"
              width="24"
              height="24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M3 12h.01" />
              <path d="M3 18h.01" />
              <path d="M3 6h.01" />
              <path d="M8 12h13" />
              <path d="M8 18h13" />
              <path d="M8 6h13" />
            </svg>
            <span>All loans</span>
          </button>

          <button
            className={`${styles.tabBtn} ${
              viewMode === 'by-employee' ? styles.tabBtnActive : ''
            }`}
            type="button"
            onClick={() => onViewModeChange('by-employee')}
          >
            <svg
              className={styles.tabIcon}
              viewBox="0 0 24 24"
              width="24"
              height="24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
              <circle cx="9" cy="7" r="4" />
              <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
              <path d="M16 3.13a4 4 0 0 1 0 7.75" />
            </svg>
            <span>By employee</span>
          </button>
        </div>

        <p className={styles.hint}>
          <svg
            className={styles.hintIcon}
            viewBox="0 0 24 24"
            width="24"
            height="24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M9.94 15.5A2 2 0 0 0 8.5 14.06l-6.13-1.58a.5.5 0 0 1 0-.96L8.5 9.94A2 2 0 0 0 9.94 8.5l1.58-6.13a.5.5 0 0 1 .96 0L14.06 8.5A2 2 0 0 0 15.5 9.94l6.13 1.58a.5.5 0 0 1 0 .96L15.5 14.06a2 2 0 0 0-1.44 1.44l-1.58 6.13a.5.5 0 0 1-.96 0z" />
            <path d="M20 3v4" />
            <path d="M22 5h-4" />
            <path d="M4 17v2" />
            <path d="M5 18H3" />
          </svg>
          Before lock: adjust EMI here, then regenerate payroll.
        </p>
      </div>
    </div>
  );
}
