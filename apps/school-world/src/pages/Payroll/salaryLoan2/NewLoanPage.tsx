import { FormEvent, useEffect, useRef, useState } from 'react';
import { apiGet } from '../payrollApi.js';
import { formatINR, SalaryLoan } from './salaryLoan';
import styles from './NewLoanPage.module.css';

interface NewLoanPageProps {
  defaultMonth: string;
  loans: SalaryLoan[];
  employees: Array<Record<string, any>>;
  editRecord?: any;
  onCancel: () => void;
  onCreate: (loan: Record<string, unknown>) => Promise<void>;
}

interface EmployeeOption {
  id: string;
  empCode: string;
  empName: string;
  department: string;
  role: string;
  joiningDate: string;
}

const OVERFLOW_OPTIONS = ['Add to next EMI', 'Create new month'] as const;
type OverflowOption = (typeof OVERFLOW_OPTIONS)[number];

interface GuarantorSlotState {
  manual: boolean;
  empCode: string;
  manualName: string;
  manualDept: string;
}

function formatDisplayDate(isoDate: string): string {
  if (!isoDate) return '—';
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) return isoDate;
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${String(d).padStart(2, '0')} ${months[m - 1]} ${y}`;
}

interface NewLoanDraft {
  selectedEmpCode: string;
  applicationDate: string;
  loanAmount: string;
  purpose: string;
  planMonths: number;
  overflowRule: OverflowOption;
  remarks: string;
}

function emptyDraft(defaultDate: string): NewLoanDraft {
  return {
    selectedEmpCode: '',
    applicationDate: defaultDate,
    loanAmount: '',
    purpose: '',
    planMonths: 3,
    overflowRule: 'Add to next EMI',
    remarks: '',
  };
}

export function NewLoanPage({ defaultMonth, loans, employees, editRecord, onCancel, onCreate }: NewLoanPageProps) {
  const initialDate =
    defaultMonth && /^\d{4}-\d{2}$/.test(defaultMonth)
      ? `${defaultMonth}-${String(Math.min(new Date().getDate(), 28)).padStart(2, '0')}`
      : new Date().toLocaleDateString('en-CA');

  const previous = editRecord?.loan;
  const initialDraft = previous ? {
    selectedEmpCode: previous.employee_code || '', applicationDate: String(previous.application_date).slice(0, 10),
    loanAmount: String(previous.principal), purpose: previous.purpose || '', planMonths: Number(previous.installments),
    overflowRule: previous.shortfall === 'extend' ? 'Create new month' as OverflowOption : 'Add to next EMI' as OverflowOption,
    remarks: String(previous.remarks || '').split(/\r?\n/).filter(line => !/^Rejected:\s*/i.test(line)).join('\n'),
  } : emptyDraft(initialDate);
  const employeeDirectory: EmployeeOption[] = employees.filter(item => item.is_active !== false).map(item => ({
    id: item.id, empCode: String(item.employee_code || ''), empName: item.name || item.label || '',
    department: item.department_name || '—', role: item.category_name || '',
    joiningDate: item.joining_date ? formatDisplayDate(item.joining_date) : '—',
  }));
  const [saving, setSaving] = useState(false);
  const [eligibility, setEligibility] = useState<any>(null);

  const [selectedEmpCode, setSelectedEmpCode] = useState<string>(initialDraft.selectedEmpCode);
  const [employeeOpen, setEmployeeOpen] = useState(false);
  const [employeeSearch, setEmployeeSearch] = useState('');

  const [applicationDate, setApplicationDate] = useState(initialDraft.applicationDate);
  const [loanAmount, setLoanAmount] = useState(initialDraft.loanAmount);
  const [purpose, setPurpose] = useState(initialDraft.purpose);
  const [planMonths, setPlanMonths] = useState<number>(initialDraft.planMonths);
  const [showMoreMonths, setShowMoreMonths] = useState(initialDraft.planMonths > 12);

  const [overflowRule, setOverflowRule] = useState<OverflowOption>(initialDraft.overflowRule);
  const [overflowOpen, setOverflowOpen] = useState(false);

  const [remarks, setRemarks] = useState(initialDraft.remarks);
  const [guideOpen, setGuideOpen] = useState(false);

  const [guarantors, setGuarantors] = useState<GuarantorSlotState[]>(() => Array.from({ length: 3 }, (_, index) => {
    const item = editRecord?.guarantors?.[index];
    return item ? { manual: !item.staff_id, empCode: item.staff_id ? item.employee_code || '' : '', manualName: item.staff_id ? '' : item.name || '', manualDept: item.staff_id ? '' : item.department || '' }
      : { manual: false, empCode: '', manualName: '', manualDept: '' };
  }));
  const [openGuarantorIdx, setOpenGuarantorIdx] = useState<number | null>(null);
  const [guarantorSearch, setGuarantorSearch] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    const employee = employeeDirectory.find(item => item.empCode === selectedEmpCode);
    if (!employee || !applicationDate) { setEligibility(null); return; }
    let active = true;
    setEligibility(null);
    const query = `month=${encodeURIComponent(applicationDate.slice(0, 7))}&staff_id=${encodeURIComponent(employee.id)}`;
    apiGet(`/payroll/loans/eligibility?${query}`)
      .then(result => { if (active) setEligibility(result); })
      .catch(() => { if (active) setEligibility(null); });
    return () => { active = false; };
  }, [selectedEmpCode, applicationDate, employees]);

  const pageRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      if (!target.closest('[data-dropdown-root]')) {
        setEmployeeOpen(false);
        setOverflowOpen(false);
        setOpenGuarantorIdx(null);
        setGuideOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const selectedEmployee = employeeDirectory.find((e) => e.empCode === selectedEmpCode) || null;
  const employeeLoans = selectedEmployee
    ? loans.filter((l) => l.empCode === selectedEmployee.empCode)
    : [];
  const openLoan = employeeLoans.find(
    (l) => l.status === 'Submitted' || l.status === 'Approved' || l.status === 'Active'
  );
  const lastLoanDate = eligibility?.last_loan_date ? formatDisplayDate(eligibility.last_loan_date) : '—';
  const activeMonths = Math.max(1, Math.round(planMonths || 3));
  const parsedAmount = Number(loanAmount);
  const validAmount = Number.isFinite(parsedAmount) && parsedAmount > 0 ? parsedAmount : 0;
  const maxEmi = eligibility?.maximum_emi == null ? null : Number(eligibility.maximum_emi);
  const maxForMonths = maxEmi == null ? null : maxEmi * activeMonths;

  const filteredEmployees = employeeDirectory.filter((emp) => {
    const q = employeeSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      emp.empName.toLowerCase().includes(q) ||
      emp.empCode.toLowerCase().includes(q) ||
      emp.department.toLowerCase().includes(q)
    );
  });

  const updateGuarantor = (idx: number, patch: Partial<GuarantorSlotState>) => {
    setGuarantors((prev) => prev.map((g, i) => (i === idx ? { ...g, ...patch } : g)));
  };

  const handleSelectApplicant = (empCode: string) => {
    setSelectedEmpCode(empCode);
    // Clear any guarantor slot that previously held the applicant
    setGuarantors((prev) =>
      prev.map((g) => (g.empCode === empCode ? { ...g, empCode: '' } : g))
    );
    setEmployeeOpen(false);
    setEmployeeSearch('');
    setErrorMsg(null);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedEmployee) {
      setErrorMsg('Please select an employee.');
      return;
    }
    const amt = Number(loanAmount);
    if (!Number.isFinite(amt) || amt <= 0) {
      setErrorMsg('Please enter a valid loan amount.');
      return;
    }
    if (!purpose.trim()) {
      setErrorMsg('Purpose is required.');
      return;
    }
    const months = Math.max(1, Math.round(planMonths || 3));
    if (eligibility?.max_months != null && months > Number(eligibility.max_months)) {
      setErrorMsg(`Choose no more than ${eligibility.max_months} EMI months under this school's saved policy.`);
      return;
    }
    const resolvedGuarantors = guarantors
      .map((slot): string | { name: string; code: string; department: string } | null => {
        if (slot.manual) {
          const name = slot.manualName.trim();
          if (!name) return null;
          return {
            name, code: '', department: slot.manualDept.trim(),
          };
        }
        const emp = employeeDirectory.find((item) => item.empCode === slot.empCode);
        if (!emp) return null;
        return emp.id;
      })
      .filter((item): item is string | { name: string; code: string; department: string } => item !== null);
    if (resolvedGuarantors.length !== 3 || new Set(resolvedGuarantors.map(value => typeof value === 'string' ? value : value.name.trim().toLocaleLowerCase())).size !== 3 || resolvedGuarantors.includes(selectedEmployee.id)) {
      setErrorMsg('Choose three different guarantors, excluding the applicant.');
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(applicationDate)) {
      setErrorMsg('Choose a valid application date.');
      return;
    }
    setSaving(true); setErrorMsg(null);
    try {
      await onCreate({
        staff_id: selectedEmployee.id, application_date: applicationDate,
        start_month: previous?.start_month && String(previous.start_month).slice(0, 7) >= applicationDate.slice(0, 7)
          ? String(previous.start_month).slice(0, 7) : applicationDate.slice(0, 7), principal: amt,
        installments: months, shortfall: overflowRule === 'Create new month' ? 'extend' : 'carry',
        purpose: purpose.trim(), remarks: remarks.trim(), guarantors: resolvedGuarantors,
      });
    } catch (issue: any) { setErrorMsg(issue.message || 'The loan was not saved.'); }
    finally { setSaving(false); }
  };

  const handleCancelClick = () => onCancel();

  const isCustomMonth = planMonths > 12 || showMoreMonths;

  return (
    <div className={styles.page} ref={pageRef}>
      <div className={styles.pageHeader}>
        <div className={styles.titleWrap}>
          <h1 className={styles.pageTitle}>{previous ? 'Edit Salary Loan' : 'New Salary Loan'}</h1>
        </div>
      </div>

      <div className={styles.centerWrap}>
        <form className={styles.card} onSubmit={handleSubmit} noValidate>
          <div className={styles.cardHeader}>
            <div className={styles.cardHeaderRow}>
              <div className={styles.cardHeaderLeft}>
                <p className={styles.cardTitle}>Loan Request</p>
                <p className={styles.cardSubtitle}>
                  Select employee, amount, EMI months and 3 guarantors
                </p>
              </div>

              <div className={styles.guideAnchor} data-dropdown-root>
                <button
                  type="button"
                  className={styles.guideBtn}
                  onClick={() => setGuideOpen((prev) => !prev)}
                  aria-expanded={guideOpen}
                >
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
                    <circle cx="12" cy="12" r="10" />
                    <path d="M12 16v-4" />
                    <path d="M12 8h.01" />
                  </svg>
                  <span>Guide</span>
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
                    <path d="m6 9 6 6 6-6" />
                  </svg>
                </button>

                {guideOpen && (
                  <div className={styles.guidePopover} role="dialog" aria-label="New loan guide">
                    <p className={styles.guideTitle}>Loan Request Guide</p>
                    <ul className={styles.guideList}>
                      <li>Pick the applicant employee, application date, loan amount, and purpose.</li>
                      <li>Choose 1–12 EMI months or click More for longer repayment schedules.</li>
                      <li>Select up to 3 distinct guarantors (or switch any slot to Manual entry).</li>
                    </ul>
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className={styles.formBody}>
            {/* Row 1: Employee + Application Date */}
            <div className={`row g-2 ${styles.rowGrid2}`}>
              <div className={`col-12 col-md-6 ${styles.fieldGroup}`} data-dropdown-root>
                <label className={styles.fieldLabel}>Employee</label>
                <div className={styles.comboboxWrap}>
                  <button
                    type="button"
                    role="combobox"
                    aria-expanded={employeeOpen}
                    className={styles.comboboxBtn}
                    onClick={() => {
                      setEmployeeOpen((prev) => !prev);
                      setOverflowOpen(false);
                      setOpenGuarantorIdx(null);
                    }}
                  >
                    <span className={styles.comboboxTextWrap}>
                      {selectedEmployee ? (
                        <span className={styles.selectedText}>
                          {selectedEmployee.empName.replace(/\s+/g, ' ').trim()} ({selectedEmployee.empCode})
                        </span>
                      ) : (
                        <span className={styles.placeholderText}>Select employee...</span>
                      )}
                    </span>
                    <svg
                      className={`${styles.icon16} ${styles.iconMuted}`}
                      viewBox="0 0 24 24"
                      width="24"
                      height="24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="m7 15 5 5 5-5" />
                      <path d="m7 9 5-5 5 5" />
                    </svg>
                  </button>

                  {employeeOpen && (
                    <div className={styles.comboboxPopover}>
                      <div className={styles.comboboxSearchRow}>
                        <input
                          type="text"
                          className={styles.comboboxSearchInput}
                          placeholder="Search name or code..."
                          value={employeeSearch}
                          onChange={(e) => setEmployeeSearch(e.target.value)}
                          autoFocus
                        />
                      </div>
                      <div className={styles.comboboxList} role="listbox">
                        {filteredEmployees.length === 0 ? (
                          <div className={styles.comboboxEmpty}>No employee found</div>
                        ) : (
                          filteredEmployees.map((emp) => {
                            const isSelected = emp.empCode === selectedEmpCode;
                            return (
                              <button
                                key={emp.empCode}
                                type="button"
                                role="option"
                                aria-selected={isSelected}
                                className={`${styles.comboboxOption} ${
                                  isSelected ? styles.comboboxOptionSelected : ''
                                }`}
                                onClick={() => handleSelectApplicant(emp.empCode)}
                              >
                                <span className={styles.comboboxOptMain}>
                                  {emp.empCode} · {emp.empName}
                                </span>
                                <span className={styles.comboboxOptDept}>{emp.department}</span>
                              </button>
                            );
                          })
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </div>

              <div className={`col-12 col-md-6 ${styles.fieldGroup}`}>
                <label className={styles.fieldLabel} htmlFor="new-loan-date">
                  Application Date
                </label>
                <input
                  id="new-loan-date"
                  type="date"
                  className={styles.dateInput}
                  value={applicationDate}
                  onChange={(e) => setApplicationDate(e.target.value)}
                />
              </div>
            </div>

            {/* Employee Summary & Loan Limits Card */}
            {selectedEmployee && (
              <div className={styles.empSummaryCard}>
                <div className={`row g-2 ${styles.empSummaryGrid}`}>
                  <div className={`col-6 col-sm-4 ${styles.empSummaryCol}`}>
                    <p className={styles.empSummaryLabel}>Joining date</p>
                    <p className={styles.empSummaryValue}>{eligibility?.joining_date ? formatDisplayDate(eligibility.joining_date) : '—'}</p>
                  </div>
                  <div className={`col-6 col-sm-4 ${styles.empSummaryCol}`}>
                    <p className={styles.empSummaryLabel}>Last loan date</p>
                    <p className={styles.empSummaryValue}>{lastLoanDate}</p>
                  </div>
                  <div className={`col-12 col-sm-4 ${styles.empSummaryCol}`}>
                    <p className={styles.empSummaryLabel}>Salary</p>
                    <p className={`${styles.empSummaryValue} ${styles.tabularNums}`}>
                      {eligibility?.monthly_agreed_gross == null ? '—' : formatINR(Number(eligibility.monthly_agreed_gross), eligibility.currency)}
                    </p>
                  </div>
                </div>

                {openLoan && (() => {
                  const balance = Math.max(0, openLoan.loanAmount - openLoan.recoveredAmount);
                  const paidMonths =
                    openLoan.planEmi > 0
                      ? Math.min(openLoan.planMonths, Math.round(openLoan.recoveredAmount / openLoan.planEmi))
                      : 0;
                  const leftMonths = Math.max(0, openLoan.planMonths - paidMonths);

                  return (
                    <div className={styles.openLoanBox}>
                      <p className={styles.openLoanTitle}>
                        Open loan request · {openLoan.status}
                      </p>
                      <div className={styles.openLoanRow}>
                        <span className={styles.openLoanItem}>
                          Balance :{' '}
                          <strong className={styles.openLoanStrong}>{formatINR(balance, openLoan.currency)}</strong>
                        </span>
                        <span className={styles.openLoanItem}>
                          Monthly EMI :{' '}
                          <strong className={styles.openLoanStrong}>
                            {formatINR(openLoan.planEmi, openLoan.currency)}
                          </strong>
                        </span>
                        <span className={styles.openLoanItem}>
                          EMI progress :{' '}
                          <strong className={styles.openLoanStrong}>
                            {paidMonths} / {openLoan.planMonths}
                          </strong>{' '}
                          <span className={styles.mutedInline}>( {leftMonths} left )</span>
                        </span>
                      </div>
                    </div>
                  );
                })()}

                <div className={styles.limitsSection}>
                  <p className={styles.limitsTitle}>Loan limits</p>
                  <div className={styles.limitsRow}>
                    <span className={styles.openLoanItem}>
                      Max loan :{' '}
                      <strong className={styles.limitsStrong}>
                        {eligibility?.max_loan == null ? '—' : formatINR(Number(eligibility.max_loan), eligibility.currency)}
                      </strong>{' '}
                      <span className={styles.mutedInline}>( ref. )</span>
                    </span>
                    <span className={styles.openLoanItem}>
                      Max EMI :{' '}
                      <strong className={styles.limitsStrong}>
                        {maxEmi == null ? '—' : formatINR(maxEmi, eligibility.currency)}
                      </strong>{' '}
                      <span className={styles.mutedInline}>( ref. )</span>
                    </span>
                    <span className={styles.openLoanItem}>
                      Max for {activeMonths} months :{' '}
                      <strong className={styles.limitsStrong}>
                        {maxForMonths == null ? '—' : formatINR(maxForMonths, eligibility.currency)}
                      </strong>
                    </span>
                  </div>
                </div>
              </div>
            )}

            {/* Row 2: Loan Amount + Purpose */}
            <div className={`row g-2 ${styles.rowGrid2}`}>
              <div className={`col-12 col-md-6 ${styles.fieldGroup}`}>
                <label className={styles.fieldLabel} htmlFor="new-loan-amount">
                  Loan Amount
                </label>
                <input
                  id="new-loan-amount"
                  type="number"
                  min={0}
                  step="any"
                  className={styles.amountInput}
                  value={loanAmount}
                  onChange={(e) => {
                    setLoanAmount(e.target.value);
                    setErrorMsg(null);
                  }}
                />
              </div>

              <div className={`col-12 col-md-6 ${styles.fieldGroup}`}>
                <label className={styles.fieldLabel} htmlFor="new-loan-purpose">
                  Purpose <span className={styles.requiredStar}>*</span>
                </label>
                <input
                  id="new-loan-purpose"
                  type="text"
                  className={styles.textInput}
                  placeholder="e.g. personal, medical"
                  value={purpose}
                  onChange={(e) => {
                    setPurpose(e.target.value);
                    setErrorMsg(null);
                  }}
                />
              </div>
            </div>

            {/* Row 3: Installment months */}
            <div className={styles.monthsBlock}>
              <label className={styles.fieldLabelCompact}>Installment months</label>
              <div className={styles.monthsRow}>
                {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((m) => (
                  <button
                    key={m}
                    type="button"
                    disabled={eligibility?.max_months != null && m > Number(eligibility.max_months)}
                    className={`${styles.monthBtn} ${
                      planMonths === m && !showMoreMonths ? styles.monthBtnActive : ''
                    }`}
                    onClick={() => {
                      setPlanMonths(m);
                      setShowMoreMonths(false);
                    }}
                  >
                    {m}
                  </button>
                ))}
                <button
                  type="button"
                  className={`${styles.monthBtn} ${styles.moreBtn} ${
                    isCustomMonth ? styles.monthBtnActive : ''
                  }`}
                  disabled={eligibility?.max_months != null && Number(eligibility.max_months) <= 12}
                  onClick={() => {
                    setShowMoreMonths((prev) => {
                      const next = !prev;
                      if (next && planMonths <= 12) setPlanMonths(Math.min(15, Number(eligibility?.max_months) || 120));
                      return next;
                    });
                  }}
                >
                  More
                </button>
                {showMoreMonths && (
                  <input
                    type="number"
                    min={1}
                    max={Number(eligibility?.max_months) || 120}
                    aria-label="Custom installment months"
                    className={styles.customMonthsInput}
                    value={planMonths}
                    onChange={(e) => setPlanMonths(Math.max(1, Number(e.target.value) || 1))}
                  />
                )}
              </div>
            </div>

            {/* Row 4: If EMI > salary */}
            <div className={styles.overflowBlock} data-dropdown-root>
              <label className={styles.fieldLabelCompact}>If EMI &gt; salary</label>
              <button
                type="button"
                role="combobox"
                aria-expanded={overflowOpen}
                className={styles.selectBtn}
                onClick={() => {
                  setOverflowOpen((prev) => !prev);
                  setEmployeeOpen(false);
                  setOpenGuarantorIdx(null);
                }}
              >
                <span>{overflowRule}</span>
                <svg
                  className={`${styles.icon16} ${styles.iconMuted}`}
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

              {overflowOpen && (
                <div className={styles.selectMenu} role="listbox">
                  {OVERFLOW_OPTIONS.map((option) => {
                    const active = overflowRule === option;
                    return (
                      <button
                        key={option}
                        type="button"
                        role="option"
                        aria-selected={active}
                        className={`${styles.selectOption} ${
                          active ? styles.selectOptionActive : ''
                        }`}
                        onClick={() => {
                          setOverflowRule(option);
                          setOverflowOpen(false);
                        }}
                      >
                        {active && (
                          <svg
                            className={styles.selectCheck}
                            viewBox="0 0 24 24"
                            width="24"
                            height="24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          >
                            <path d="M20 6 9 17l-5-5" />
                          </svg>
                        )}
                        <span>{option}</span>
                      </button>
                    );
                  })}
                </div>
              )}

              <p className={styles.helperText}>
                Only for this loan — if salary is less than EMI.
              </p>
            </div>

            {/* Row 5: Remarks (optional) */}
            <div className={styles.remarksBlock}>
              <label className={styles.fieldLabel} htmlFor="new-loan-remarks">
                Remarks <span className={styles.optionalText}>( optional )</span>
              </label>
              <textarea
                id="new-loan-remarks"
                className={styles.textarea}
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
              />
            </div>

            {/* Row 6: Guarantors (Surety) */}
            <div className={styles.guarantorsSection}>
              <div className={styles.guarantorsHeader}>
                <p className={styles.guarantorsTitle}>Guarantors (Surety)</p>
                <p className={styles.guarantorsRule}>
                  3 different employees — applicant cannot be guarantor
                </p>
              </div>

              <div className={`row g-2 ${styles.guarantorsGrid}`}>
                {guarantors.map((slot, idx) => {
                  const pickedEmp = employeeDirectory.find((e) => e.empCode === slot.empCode);
                  const usedCodes = new Set(
                    guarantors
                      .map((g, i) => (i !== idx && !g.manual ? g.empCode : ''))
                      .filter(Boolean)
                  );
                  if (selectedEmpCode) usedCodes.add(selectedEmpCode);

                  const isOpen = openGuarantorIdx === idx;
                  const matchingEmps = employeeDirectory.filter((emp) => {
                    const q = guarantorSearch.trim().toLowerCase();
                    if (!q) return true;
                    return (
                      emp.empName.toLowerCase().includes(q) ||
                      emp.empCode.toLowerCase().includes(q) ||
                      emp.department.toLowerCase().includes(q)
                    );
                  });

                  return (
                    <div key={idx} className="col-12 col-md-4">
                      <div className={styles.guarantorCard}>
                      <div className={styles.guarantorCardHeader}>
                        <span className={styles.guarantorLabel}>Guarantor {idx + 1}</span>
                        <button
                          type="button"
                          className={styles.manualToggleBtn}
                          onClick={() => {
                            updateGuarantor(idx, { manual: !slot.manual });
                            setOpenGuarantorIdx(null);
                          }}
                        >
                          {slot.manual ? 'List' : 'Manual'}
                        </button>
                      </div>

                      {slot.manual ? (
                        <div>
                          <input
                            type="text"
                            className={`${styles.textInput} ${styles.manualInput}`}
                            placeholder="Guarantor name..."
                            value={slot.manualName}
                            onChange={(e) =>
                              updateGuarantor(idx, { manualName: e.target.value })
                            }
                          />
                          <input
                            type="text"
                            className={`${styles.textInput} ${styles.manualDeptInput}`}
                            placeholder="Department (optional)"
                            value={slot.manualDept}
                            onChange={(e) =>
                              updateGuarantor(idx, { manualDept: e.target.value })
                            }
                          />
                        </div>
                      ) : (
                        <div className={styles.guarantorControlWrap} data-dropdown-root>
                          <button
                            type="button"
                            role="combobox"
                            aria-expanded={isOpen}
                            className={`${styles.comboboxBtn} ${styles.guarantorComboboxBtn}`}
                            onClick={() => {
                              setOpenGuarantorIdx((prev) => (prev === idx ? null : idx));
                              setGuarantorSearch('');
                              setEmployeeOpen(false);
                              setOverflowOpen(false);
                            }}
                          >
                            <span className={styles.comboboxTextWrap}>
                              {pickedEmp ? (
                                <span className={styles.selectedText}>{pickedEmp.empName}</span>
                              ) : (
                                <span className={styles.placeholderText}>Search employee...</span>
                              )}
                            </span>
                            <svg
                              className={`${styles.icon16} ${styles.iconMuted}`}
                              viewBox="0 0 24 24"
                              width="24"
                              height="24"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="2"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            >
                              <path d="m7 15 5 5 5-5" />
                              <path d="m7 9 5-5 5 5" />
                            </svg>
                          </button>

                          {isOpen && (
                            <div className={styles.comboboxPopover}>
                              <div className={styles.comboboxSearchRow}>
                                <input
                                  type="text"
                                  className={styles.comboboxSearchInput}
                                  placeholder="Search employee..."
                                  value={guarantorSearch}
                                  onChange={(e) => setGuarantorSearch(e.target.value)}
                                  autoFocus
                                />
                              </div>
                              <div className={styles.comboboxList} role="listbox">
                                {matchingEmps.length === 0 ? (
                                  <div className={styles.comboboxEmpty}>No employee found</div>
                                ) : (
                                  matchingEmps.map((emp) => {
                                    const disabled = usedCodes.has(emp.empCode);
                                    const selected = emp.empCode === slot.empCode;
                                    return (
                                      <button
                                        key={emp.empCode}
                                        type="button"
                                        role="option"
                                        disabled={disabled}
                                        aria-selected={selected}
                                        className={`${styles.comboboxOption} ${
                                          selected ? styles.comboboxOptionSelected : ''
                                        } ${disabled ? styles.comboboxOptionDisabled : ''}`}
                                        onClick={() => {
                                          updateGuarantor(idx, { empCode: emp.empCode });
                                          setOpenGuarantorIdx(null);
                                          setGuarantorSearch('');
                                        }}
                                      >
                                        <span className={styles.comboboxOptMain}>
                                          {emp.empCode} · {emp.empName}
                                        </span>
                                        <span className={styles.comboboxOptDept}>
                                          {emp.department}
                                        </span>
                                      </button>
                                    );
                                  })
                                )}
                              </div>
                            </div>
                          )}

                          <p className={styles.helperText}>Pick employee from list</p>
                        </div>
                      )}
                    </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          <div className={styles.cardFooter}>
            <div className={styles.footerLeft}>
              {errorMsg ? (
                <span className={styles.errorMsg}>{errorMsg}</span>
              ) : (() => {
                const roundedEmi = Math.round((validAmount / activeMonths) * 100) / 100;
                const totalScheduled = Number((roundedEmi * activeMonths).toFixed(2));
                return (
                  <p className={styles.emiPreview}>
                    EMI:{' '}
                    <strong className={styles.emiStrong}>
                      {formatINR(roundedEmi, eligibility?.currency)}
                    </strong>{' '}
                    <span>× {activeMonths} =</span>{' '}
                    <strong className={styles.emiStrong}>{formatINR(totalScheduled, eligibility?.currency)}</strong>
                  </p>
                );
              })()}
            </div>
            <div className={styles.footerBtns}>
              <button type="button" className={styles.cancelBtn} onClick={handleCancelClick}>
                Cancel
              </button>
              <button type="submit" className={styles.submitBtn} disabled={saving}>
                {saving ? 'Submitting…' : previous ? 'Save' : 'Submit'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
