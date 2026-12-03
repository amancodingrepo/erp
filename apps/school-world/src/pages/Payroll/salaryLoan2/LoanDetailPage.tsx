import { formatINR, Guarantor, LoanStatus, SalaryLoan } from './salaryLoan';
import styles from './LoanDetailPage.module.css';

interface LoanDetailPageProps {
  loan: SalaryLoan;
  onBack: () => void;
  onChangeStatus: (id: string, status: LoanStatus) => void;
  onEditLoan: (loan: SalaryLoan) => void;
  onPrintLoan: (loan: SalaryLoan) => void;
  onDeleteLoan: (id: string) => void;
  canApprove: boolean;
  canDelete: boolean;
}

function getBadgeClass(status: LoanStatus): string {
  switch (status) {
    case 'Submitted':
      return styles.badgeSubmitted;
    case 'Approved':
      return styles.badgeApproved;
    case 'Active':
      return styles.badgeActive;
    case 'Closed':
      return styles.badgeClosed;
    case 'Rejected':
      return styles.badgeRejected;
  }
}

export function LoanDetailPage({
  loan,
  onBack,
  onChangeStatus,
  onEditLoan,
  onPrintLoan,
  onDeleteLoan,
  canApprove,
  canDelete,
}: LoanDetailPageProps) {
  const pendingBalance = Math.max(0, loan.loanAmount - loan.recoveredAmount);
  const guarantors = loan.guarantors || [];

  const bannerText =
    loan.status === 'Submitted'
      ? 'Waiting for approval. After approve, EMI will be deducted from salary payroll.'
      : loan.status === 'Approved'
        ? 'Approved. EMI will be deducted automatically during the next salary payroll run.'
        : loan.status === 'Rejected'
          ? 'This loan request has been rejected and will not be deducted from payroll.'
          : loan.status === 'Closed'
            ? 'This salary loan has been fully recovered and closed.'
            : 'Active recovery in progress through monthly salary payroll.';

  const bannerClass =
    loan.status === 'Approved' || loan.status === 'Active'
      ? `${styles.banner} ${styles.bannerApproved}`
      : loan.status === 'Rejected'
        ? `${styles.banner} ${styles.bannerRejected}`
        : styles.banner;

  return (
    <div className={styles.page}>
      {/* 1. Top Page Header (1064x41px) */}
      <div className={styles.pageHeader}>
        <div className={styles.titleWrap}>
          <h1 className={styles.pageTitle}>Salary Loan</h1>
        </div>
        <div className={styles.headerActions}>
          <button
            type="button"
            className={`${styles.headerBtn} ${styles.btnOutline}`}
            onClick={() => onEditLoan(loan)}
          >
            <span className={styles.iconSlot}>
              <svg
                className={styles.icon16}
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
            </span>
            <span>Edit</span>
          </button>

          <button
            type="button"
            className={`${styles.headerBtn} ${styles.btnOutline}`}
            onClick={() => onPrintLoan(loan)}
          >
            <span className={styles.iconSlot}>
              <svg
                className={styles.icon16}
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
            </span>
            <span>Print</span>
          </button>

          {canDelete && <button
            type="button"
            className={`${styles.headerBtn} ${styles.btnDelete}`}
            onClick={() => onDeleteLoan(loan.id)}
          >
            <span className={styles.iconSlot}>
              <svg
                className={styles.icon16}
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
            </span>
            <span>Delete</span>
          </button>}
        </div>
      </div>

      {/* Centered Card + Back Link */}
      <div className={styles.centerWrap}>
        <div className={styles.card}>
          {/* 2. Card Header (705x63px) */}
          <div className={styles.cardHeader}>
            <div className={styles.cardHeaderRow}>
              <div className={styles.empMeta}>
                <div className={styles.empTitleRow}>
                  <h2 className={styles.empName}>{loan.empName}</h2>
                  <span className={`${styles.statusBadge} ${getBadgeClass(loan.status)}`}>
                    {loan.status}
                  </span>
                </div>
                <p className={styles.empSub}>
                  {loan.empCode} · {loan.department}{loan.role ? ` · ${loan.role}` : ''}
                </p>
              </div>

              {loan.status === 'Submitted' && canApprove && <div className={styles.cardDecisionBtns}>
                <button
                  type="button"
                  className={`${styles.decisionBtn} ${styles.btnReject}`}
                  onClick={() => onChangeStatus(loan.id, 'Rejected')}
                >
                  <svg
                    className={styles.decisionIcon}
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

                <button
                  type="button"
                  className={`${styles.decisionBtn} ${styles.btnApprove}`}
                  onClick={() => onChangeStatus(loan.id, 'Approved')}
                >
                  <svg
                    className={styles.decisionIcon}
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
              </div>}
            </div>
          </div>

          {/* 3. Approval Banner (705x33px) */}
          <div className={bannerClass}>{bannerText}</div>

          {/* 4. KPI Row (705x70px) */}
          <div className={styles.kpiRowWrap}>
            <div className="row g-2">
              <div className="col-6 col-md-3">
                <div className={styles.kpiBox}>
                  <div className={styles.kpiLabel}>Loan</div>
                  <div className={styles.kpiVal}>{formatINR(loan.loanAmount, loan.currency)}</div>
                </div>
              </div>

              <div className="col-6 col-md-3">
                <div className={styles.kpiBox}>
                  <div className={styles.kpiLabel}>Original plan</div>
                  <div className={styles.kpiVal}>
                    {loan.planMonths} mo. × {formatINR(loan.planEmi, loan.currency)}
                  </div>
                </div>
              </div>

              <div className="col-6 col-md-3">
                <div className={styles.kpiBox}>
                  <div className={styles.kpiLabel}>Recovered (Payroll)</div>
                  <div className={`${styles.kpiVal} ${styles.kpiRecovered}`}>
                    {formatINR(loan.recoveredAmount, loan.currency)}
                  </div>
                </div>
              </div>

              <div className="col-6 col-md-3">
                <div className={styles.kpiBox}>
                  <div className={styles.kpiLabel}>Pending Balance</div>
                  <div className={`${styles.kpiVal} ${styles.kpiPending}`}>
                    {formatINR(pendingBalance, loan.currency)}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* 5. Loan Details & Guarantors (705x143px) */}
          <div className={`row g-0 ${styles.splitGrid}`}>
            <div className={`col-12 col-md-6 ${styles.detailsCol}`}>
              <p className={styles.sectionHeading}>Loan Details</p>
              <div className={styles.detailRow}>
                <span className={styles.detailKey}>Application</span>
                <span className={styles.detailVal}>{loan.date}</span>
              </div>
              <div className={styles.detailRow}>
                <span className={styles.detailKey}>If EMI &gt; salary</span>
                <span className={styles.detailVal}>
                  {loan.emiOverflowRule || '—'}
                </span>
              </div>
              <div className={styles.purposeBlock}>
                <span className={styles.detailKey}>Purpose</span>
                <p className={styles.purposeText}>{loan.purpose || '—'}</p>
              </div>
            </div>

            <div className={`col-12 col-md-6 ${styles.guarantorsCol}`}>
              <p className={styles.guarantorsHeading}>Guarantors</p>
              <div className={styles.guarantorTableWrap}>
                <table data-salary-loan-guarantors className={styles.guarantorTable}>
                  <thead>
                    <tr>
                      <th className={styles.colIdx}>#</th>
                      <th className={styles.colName}>Name</th>
                      <th className={styles.colDept}>Dept</th>
                    </tr>
                  </thead>
                  <tbody>
                    {guarantors.map((g, index) => (
                      <tr key={`${g.name}-${index}`}>
                        <td className={styles.colIdx}>{index + 1}</td>
                        <td className={styles.colName}>{g.name}</td>
                        <td className={styles.colDept}>{g.department}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* 6. Card Footer (705x32px) */}
          <div className={styles.cardFooter}>
            <span className={styles.createdBy}>Created by : {loan.createdBy || '—'}</span>
          </div>
        </div>

        {/* 7. Back to list link (73x32px) */}
        <a
          className={styles.backLink}
          href="#/payroll/salary-loans"
          onClick={(e) => {
            e.preventDefault();
            onBack();
          }}
        >
          ← Back to list
        </a>
      </div>
    </div>
  );
}
