import { formatINR } from './salaryLoan';
import type { SalaryLoan } from './salaryLoan';
import styles from './LoanModals.module.css';

interface ReportModalProps {
  loans: SalaryLoan[];
  currency: string | null;
  onClose: () => void;
  onExportCsv: () => void;
}

export function LoanSummaryModal({ loans, currency, onClose, onExportCsv }: ReportModalProps) {
  const totalLoan = loans.reduce((s, l) => s + l.loanAmount, 0);
  const totalRecovered = loans.reduce((s, l) => s + l.recoveredAmount, 0);
  const totalPending = Math.max(0, totalLoan - totalRecovered);

  return (
    <div className={styles.backdrop} onClick={onClose}>
      <div className={`${styles.modal} ${styles.modalWide}`} onClick={(e) => e.stopPropagation()}>
        <div className={styles.header}>
          <h3 className={styles.title}>Employee Loan Summary</h3>
          <button type="button" className={styles.closeBtn} onClick={onClose} aria-label="Close">
            ×
          </button>
        </div>
        <div className={styles.body}>
          <div className={styles.detailList}>
            <div>
              <div className={styles.detailLabel}>Total Loans</div>
              <div className={styles.detailVal}>{loans.length}</div>
            </div>
            <div>
              <div className={styles.detailLabel}>Sanctioned Total</div>
              <div className={styles.detailVal}>{formatINR(totalLoan, currency)}</div>
            </div>
            <div>
              <div className={styles.detailLabel}>Recovered</div>
              <div className={styles.detailVal}>{formatINR(totalRecovered, currency)}</div>
            </div>
            <div>
              <div className={styles.detailLabel}>Net Pending</div>
              <div className={styles.detailVal}>{formatINR(totalPending, currency)}</div>
            </div>
          </div>

          <div className={styles.reportTableWrap}>
            <table data-salary-loan-report className={styles.reportTable}>
              <thead>
                <tr>
                  <th>Code</th>
                  <th>Employee</th>
                  <th>Dept</th>
                  <th className={styles.numRight}>Loan</th>
                  <th className={styles.numRight}>Recovered</th>
                  <th className={styles.numRight}>Pending</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {loans.map((l) => (
                  <tr key={l.id}>
                    <td>{l.empCode}</td>
                    <td>{l.empName}</td>
                    <td>{l.department}</td>
                    <td className={styles.numRight}>{formatINR(l.loanAmount, l.currency)}</td>
                    <td className={styles.numRight}>{formatINR(l.recoveredAmount, l.currency)}</td>
                    <td className={styles.numRight}>
                      {formatINR(Math.max(0, l.loanAmount - l.recoveredAmount), l.currency)}
                    </td>
                    <td>{l.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
        <div className={styles.footer}>
          <button type="button" className={styles.btnSecondary} onClick={onClose}>
            Close
          </button>
          <button type="button" className={styles.btnPrimary} onClick={onExportCsv}>
            Download CSV
          </button>
        </div>
      </div>
    </div>
  );
}

export function InstallmentReportModal({ loans, onClose, onExportCsv }: ReportModalProps) {
  return (
    <div className={styles.backdrop} onClick={onClose}>
      <div className={`${styles.modal} ${styles.modalWide}`} onClick={(e) => e.stopPropagation()}>
        <div className={styles.header}>
          <h3 className={styles.title}>Monthly Installment Report</h3>
          <button type="button" className={styles.closeBtn} onClick={onClose} aria-label="Close">
            ×
          </button>
        </div>
        <div className={styles.body}>
          <div className={styles.reportTableWrap}>
            <table data-salary-loan-report className={styles.reportTable}>
              <thead>
                <tr>
                  <th>Loan #</th>
                  <th>Employee</th>
                  <th>Plan</th>
                  <th className={styles.numRight}>Plan EMI</th>
                  <th className={styles.numRight}>EMI Due</th>
                  <th className={styles.numRight}>Cut from Salary</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {loans.map((l) => (
                  <tr key={l.id}>
                    <td>{l.reference || '—'}</td>
                    <td>
                      {l.empCode} — {l.empName}
                    </td>
                    <td>{l.planMonths} mo.</td>
                    <td className={styles.numRight}>{formatINR(l.planEmi, l.currency)}</td>
                    <td className={styles.numRight}>
                      {l.emiDue !== null ? formatINR(l.emiDue, l.currency) : '—'}
                    </td>
                    <td className={styles.numRight}>
                      {l.cutFromSalary !== null ? formatINR(l.cutFromSalary, l.currency) : '—'}
                    </td>
                    <td>{l.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
        <div className={styles.footer}>
          <button type="button" className={styles.btnSecondary} onClick={onClose}>
            Close
          </button>
          <button type="button" className={styles.btnPrimary} onClick={onExportCsv}>
            Export CSV
          </button>
        </div>
      </div>
    </div>
  );
}
