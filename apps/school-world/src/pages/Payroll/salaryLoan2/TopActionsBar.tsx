import { useEffect, useRef, useState } from 'react';
import menuStyles from './DropdownMenu.module.css';
import styles from './TopActionsBar.module.css';

export type SummaryAction = 'export-excel' | 'export-pdf';
export type InstallmentAction = 'export-excel' | 'export-pdf';

interface TopActionsBarProps {
  onOpenNewLoan: () => void;
  onOpenSettings: () => void;
  onImportExcel: () => void;
  onPrintBlankForm: () => void;
  onSummaryAction: (action: SummaryAction) => void;
  onInstallmentAction: (action: InstallmentAction) => void;
}

export function TopActionsBar({
  onOpenNewLoan,
  onOpenSettings,
  onImportExcel,
  onPrintBlankForm,
  onSummaryAction,
  onInstallmentAction,
}: TopActionsBarProps) {
  const [openMenu, setOpenMenu] = useState<'summary' | 'installment' | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  return (
    <div ref={rootRef} className={styles.root}>
      <div className={styles.wrap}>
        <div className={styles.dropdownGroup}>
          <div className={styles.dropdownWrap}>
            <button
              className={`${styles.btn} ${styles.btnOutline} ${styles.btnPad10} ${
                openMenu === 'summary' ? styles.btnOpen : ''
              }`}
              type="button"
              aria-expanded={openMenu === 'summary'}
              onClick={() => setOpenMenu((prev) => (prev === 'summary' ? null : 'summary'))}
            >
              <svg
                className={styles.icon}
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
              <span>Loan Summary</span>
              <svg
                className={`${styles.icon} ${styles.iconChevron} ${
                  openMenu === 'summary' ? styles.iconChevronOpen : ''
                }`}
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
            {openMenu === 'summary' && (
              <div
                role="menu"
                className={`${menuStyles.menu} ${menuStyles.menuSummary}`}
                style={{ position: 'absolute', top: 'calc(100% + 4px)', left: 0 }}
              >
                <div className={menuStyles.groupLabel}>Loan Summary Report</div>
                <button
                  type="button"
                  role="menuitem"
                  className={menuStyles.item}
                  onClick={() => {
                    onSummaryAction('export-excel');
                    setOpenMenu(null);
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
                    <path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z" />
                    <path d="M14 2v4a2 2 0 0 0 2 2h4" />
                    <path d="M8 13h2" />
                    <path d="M14 13h2" />
                    <path d="M8 17h2" />
                    <path d="M14 17h2" />
                  </svg>
                  <span>Export Excel</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  className={menuStyles.item}
                  onClick={() => {
                    onSummaryAction('export-pdf');
                    setOpenMenu(null);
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
                    <path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z" />
                    <path d="M14 2v4a2 2 0 0 0 2 2h4" />
                    <path d="M12 18v-6" />
                    <path d="m9 15 3 3 3-3" />
                  </svg>
                  <span>Export PDF</span>
                </button>
              </div>
            )}
          </div>

          <div className={styles.dropdownWrap}>
            <button
              className={`${styles.btn} ${styles.btnOutline} ${styles.btnPad10} ${
                openMenu === 'installment' ? styles.btnOpen : ''
              }`}
              type="button"
              aria-expanded={openMenu === 'installment'}
              onClick={() => setOpenMenu((prev) => (prev === 'installment' ? null : 'installment'))}
            >
              <svg
                className={styles.icon}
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
              <span>Installment Report</span>
              <svg
                className={`${styles.icon} ${styles.iconChevron} ${
                  openMenu === 'installment' ? styles.iconChevronOpen : ''
                }`}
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
            {openMenu === 'installment' && (
              <div
                role="menu"
                className={`${menuStyles.menu} ${menuStyles.menuInstallment}`}
                style={{ position: 'absolute', top: 'calc(100% + 4px)', left: 0 }}
              >
                <div className={menuStyles.groupLabel}>Loan Installment Report</div>
                <button
                  type="button"
                  role="menuitem"
                  className={menuStyles.item}
                  onClick={() => {
                    onInstallmentAction('export-excel');
                    setOpenMenu(null);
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
                    <path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z" />
                    <path d="M14 2v4a2 2 0 0 0 2 2h4" />
                    <path d="M8 13h2" />
                    <path d="M14 13h2" />
                    <path d="M8 17h2" />
                    <path d="M14 17h2" />
                  </svg>
                  <span>Export Excel</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  className={menuStyles.item}
                  onClick={() => {
                    onInstallmentAction('export-pdf');
                    setOpenMenu(null);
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
                    <path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z" />
                    <path d="M14 2v4a2 2 0 0 0 2 2h4" />
                    <path d="M12 18v-6" />
                    <path d="m9 15 3 3 3-3" />
                  </svg>
                  <span>Export PDF</span>
                </button>
              </div>
            )}
          </div>
        </div>

        <button
          className={`${styles.btn} ${styles.btnOutline} ${styles.btnPad12}`}
          type="button"
          onClick={onPrintBlankForm}
        >
          <svg
            className={styles.icon}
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
          <span>Print Blank Form</span>
        </button>

        <button
          className={`${styles.btn} ${styles.btnOutline} ${styles.btnPad12}`}
          type="button"
          onClick={onOpenSettings}
        >
          <svg
            className={styles.icon}
            viewBox="0 0 24 24"
            width="24"
            height="24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z" />
            <circle cx="12" cy="12" r="3" />
          </svg>
          <span>Loan settings</span>
        </button>

        <button
          className={`${styles.btn} ${styles.btnOutline} ${styles.btnPad12}`}
          type="button"
          onClick={onImportExcel}
        >
          <svg
            className={styles.icon}
            viewBox="0 0 24 24"
            width="24"
            height="24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z" />
            <path d="M14 2v4a2 2 0 0 0 2 2h4" />
            <path d="M12 12v6" />
            <path d="m15 15-3-3-3 3" />
          </svg>
          <span>Import Excel</span>
        </button>

        <button
          className={`${styles.btn} ${styles.btnPrimary} ${styles.btnPad12}`}
          type="button"
          onClick={onOpenNewLoan}
        >
          <svg
            className={styles.icon}
            viewBox="0 0 24 24"
            width="24"
            height="24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M5 12h14" />
            <path d="M12 5v14" />
          </svg>
          <span>New Loan</span>
        </button>
      </div>
    </div>
  );
}
