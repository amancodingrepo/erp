import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { apiDelete, apiGet, apiPost, downloadApiFile } from '../payrollApi.js';
import { navigatePayroll } from '../payrollNavigation.js';
import { FilterBar } from './FilterBar';
import { LoanDetailPage } from './LoanDetailPage';
import { InstallmentReportModal, LoanSummaryModal } from './LoanReports';
import { LoansTable } from './LoansTable';
import { NewLoanPage } from './NewLoanPage';
import { PaginationFooter } from './PaginationFooter';
import { SummaryBar } from './SummaryBar';
import { TopActionsBar, type InstallmentAction, type SummaryAction } from './TopActionsBar';
import { ViewToggleBar } from './ViewToggleBar';
import type { LoanStatus, SalaryLoan, ViewMode } from './salaryLoan';
import styles from './App.module.css';

const API = '/payroll/loans';
const PAGE_SIZE = 10;
const today = () => {
  const day = new Date();
  return `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`;
};
const dateLabel = (value: string) => value ? new Date(`${value.slice(0, 10)}T00:00:00Z`).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' }) : '—';
const finite = (value: unknown) => Number.isFinite(Number(value)) ? Number(value) : 0;
const statusLabel = (status: string, recovered: number): LoanStatus => status === 'draft' ? 'Submitted' : status === 'closed' ? 'Closed' : status === 'cancelled' ? 'Rejected' : recovered > 0 ? 'Active' : 'Approved';

function mapLoan(row: any, month: string): SalaryLoan {
  return {
    id: String(row.id), staffId: row.staff_id, reference: row.reference,
    date: dateLabel(row.application_date), month: row.application_date?.slice(0, 7) || month,
    empCode: row.employee_code || '', empName: row.employee_name || '',
    department: row.department_name || '—', role: row.role || '', currency: row.currency || null,
    loanAmount: finite(row.principal), planEmi: finite(row.plan_emi), planMonths: finite(row.installments),
    emiDue: row.status === 'draft' || row.emi_due == null ? null : finite(row.emi_due),
    cutFromSalary: row.status === 'draft' || row.cut == null ? null : finite(row.cut),
    pendingInTable: row.status === 'draft' || row.pending == null ? null : finite(row.pending),
    recoveredAmount: row.pending == null ? finite(row.recovered) : Math.max(0, finite(row.principal) - finite(row.pending)),
    status: statusLabel(row.status, row.recovered == null ? Math.max(0, finite(row.principal) - finite(row.pending)) : finite(row.recovered)), isLowSalary: !!row.low_salary,
    emiOverflowRule: row.shortfall === 'extend' ? 'Create new month' : 'Add to next EMI',
    purpose: row.purpose || '', notes: row.remarks || '', createdBy: row.created_by_name || '',
  };
}

export default function SalaryLoan2App({ meta, can, refresh = 0 }: { meta: any; can: (feature: string, action?: string) => boolean; refresh?: number }) {
  const [month, setMonth] = useState(() => today().slice(0, 7));
  const [appliedMonth, setAppliedMonth] = useState(month);
  const [dashboard, setDashboard] = useState<any>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<LoanStatus | 'All'>('All');
  const [lowSalaryOnly, setLowSalaryOnly] = useState(false);
  const [viewMode, setViewMode] = useState<ViewMode>('all');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [currentPage, setCurrentPage] = useState(1);
  const [creatingLoan, setCreatingLoan] = useState(false);
  const [editingLoan, setEditingLoan] = useState<any>(null);
  const [allLoans, setAllLoans] = useState<SalaryLoan[]>([]);
  const [viewingLoan, setViewingLoan] = useState<SalaryLoan | null>(null);
  const [showSummaryModal, setShowSummaryModal] = useState(false);
  const [showInstallmentModal, setShowInstallmentModal] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [revision, setRevision] = useState(0);
  const inFlight = useRef(false);
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let active = true;
    setLoading(true); setError('');
    apiGet(`${API}/dashboard?month=${encodeURIComponent(appliedMonth || month)}&all_months=${appliedMonth ? 0 : 1}`)
      .then(result => { if (active) setDashboard(result); })
      .catch(issue => { if (active) setError(issue.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [appliedMonth, month, revision, refresh]);

  useEffect(() => {
    let active = true;
    apiGet(`${API}/dashboard?month=${encodeURIComponent(month)}&all_months=1`)
      .then((result: any) => { if (active) setAllLoans((result.rows || []).map((row: any) => mapLoan(row, month))); })
      .catch(issue => { if (active) setError(issue.message); });
    return () => { active = false; };
  }, [month, revision, refresh]);

  const loans = useMemo(() => (dashboard?.rows || []).map((row: any) => mapLoan(row, appliedMonth || month)), [dashboard, appliedMonth, month]);
  const filteredLoans = useMemo(() => loans.filter((loan: SalaryLoan) => {
    const query = searchQuery.trim().toLocaleLowerCase();
    return (statusFilter === 'All' || loan.status === statusFilter)
      && (!lowSalaryOnly || loan.isLowSalary)
      && (!query || [loan.empName, loan.empCode, loan.department, loan.reference].some(value => String(value || '').toLocaleLowerCase().includes(query)));
  }), [loans, searchQuery, statusFilter, lowSalaryOnly]);
  const totalPages = Math.max(1, Math.ceil(filteredLoans.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedLoans = filteredLoans.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);
  const totals = useMemo(() => filteredLoans.reduce((sum: any, loan: SalaryLoan) => ({
    total: sum.total + loan.loanAmount,
    recovered: sum.recovered + loan.recoveredAmount,
    pending: sum.pending + (loan.pendingInTable ?? Math.max(0, loan.loanAmount - loan.recoveredAmount)),
    submitted: sum.submitted + Number(loan.status === 'Submitted'),
  }), { total: 0, recovered: 0, pending: 0, submitted: 0 }), [filteredLoans]);

  async function run<T>(action: () => Promise<T>, success = ''): Promise<T | null> {
    if (inFlight.current) return null;
    inFlight.current = true; setBusy(true); setError(''); setNotice('');
    try { const result = await action(); if (success) setNotice(success); return result; }
    catch (issue: any) { setError(issue.message || 'The loan action failed.'); return null; }
    finally { inFlight.current = false; setBusy(false); }
  }
  const reload = () => setRevision(value => value + 1);
  const report = (kind: 'summary' | 'installments', format: 'pdf' | 'xlsx') => run(() => downloadApiFile(
    `${API}/report?kind=${kind}&format=${format}&month=${encodeURIComponent(appliedMonth || month)}&all_months=${appliedMonth ? 0 : 1}`,
    `salary-loan-${kind}-${appliedMonth || month}.${format}`
  ));
  const reportAction = (kind: 'summary' | 'installments', action: SummaryAction | InstallmentAction) => {
    if (action === 'export-pdf') {
      if (kind === 'summary') setShowSummaryModal(true);
      else setShowInstallmentModal(true);
    }
    else void report(kind, 'xlsx');
  };
  const exportCsv = (kind: 'summary' | 'installments') => {
    const rows = kind === 'summary'
      ? [
          ['Code', 'Employee', 'Dept', 'Loan', 'Recovered', 'Pending', 'Status'],
          ...filteredLoans.map((loan: SalaryLoan) => [loan.empCode, loan.empName, loan.department, loan.loanAmount, loan.recoveredAmount, Math.max(0, loan.loanAmount - loan.recoveredAmount), loan.status]),
        ]
      : [
          ['Loan #', 'Employee', 'Plan', 'Plan EMI', 'EMI Due', 'Cut from Salary', 'Status'],
          ...filteredLoans.map((loan: SalaryLoan) => [loan.reference || '', `${loan.empCode} — ${loan.empName}`, loan.planMonths, loan.planEmi, loan.emiDue ?? '', loan.cutFromSalary ?? '', loan.status]),
        ];
    const csv = rows.map(row => row.map(value => `"${String(value).replaceAll('"', '""')}"`).join(',')).join('\r\n');
    const url = URL.createObjectURL(new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `salary-loan-${kind}-${appliedMonth || month}.csv`;
    document.body.append(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };
  const openLoan = async (loan: SalaryLoan): Promise<boolean> => {
    const result: any = await run(() => apiGet(`${API}/${loan.id}`));
    if (!result?.loan) return false;
    const saved = mapLoan({ ...result.loan, pending: finite(result.loan.principal) - finite(result.loan.recovered) }, appliedMonth || month);
    saved.guarantors = (result.guarantors || []).map((entry: any) => ({ name: entry.name || '', department: entry.department_name || entry.department || '—' }));
    try { const creator: any = await apiGet(`${API}/${loan.id}/creator`); saved.createdBy = creator.created_by_name || ''; } catch { saved.createdBy = ''; }
    setViewingLoan(saved);
    return true;
  };
  const loadAllLoans = async () => {
    const result: any = await apiGet(`${API}/dashboard?month=${encodeURIComponent(month)}&all_months=1`);
    setAllLoans((result.rows || []).map((row: any) => mapLoan(row, month)));
  };
  const startNewLoan = async () => {
    if (!can('loans', 'create')) { setError('Your role cannot create salary loans.'); return; }
    const result = await run(loadAllLoans);
    if (result !== null) { setEditingLoan(null); setCreatingLoan(true); }
  };
  const startEditLoan = async (loan: SalaryLoan) => {
    if (['Approved', 'Active', 'Closed'].includes(loan.status)) {
      if (!loan.staffId || !can('loans', 'view')) { setError('This loan detail is unavailable.'); return; }
      navigatePayroll('loans', { payrollStaff: loan.staffId, payrollLoan: loan.id, payrollMonth: loan.month });
      return;
    }
    if (!can('loans', 'create')) { setError('Only an authorized user can edit a submitted or rejected request.'); return; }
    const result: any = await run(async () => { const [detail] = await Promise.all([apiGet(`${API}/${loan.id}`), loadAllLoans()]); return detail; });
    if (!result?.loan) return;
    setEditingLoan(result);
    setViewingLoan(null);
    setCreatingLoan(true);
  };
  const changeStatus = async (id: string, next: LoanStatus) => {
    const loan = loans.find((item: SalaryLoan) => item.id === id);
    if (!loan || loan.status !== 'Submitted' || !can('approvals', 'edit')) { setError('Only a submitted loan can be approved or rejected by an authorized approver.'); return; }
    if (next === 'Approved') {
      if (!window.confirm(`Approve the saved loan for ${loan.empName}?`)) return;
      const result = await run(() => apiPost(`${API}/${id}/approve`, {}), 'Loan approved. EMI schedule saved.');
      if (result) { reload(); if (viewingLoan?.id === id) void openLoan(loan); }
    } else if (next === 'Rejected') {
      const reason = window.prompt('Enter a rejection reason (at least 3 characters):');
      if (reason === null) return;
      if (reason.trim().length < 3) { setError('Enter a rejection reason of at least 3 characters.'); return; }
      const result = await run(() => apiPost(`${API}/${id}/reject`, { reason: reason.trim() }), 'Loan request rejected.');
      if (result) { reload(); if (viewingLoan?.id === id) void openLoan(loan); }
    } else setError('This status is controlled by saved loan repayments and payroll.');
  };
  const createLoan = async (body: any) => {
    if (inFlight.current) return;
    inFlight.current = true; setBusy(true); setError(''); setNotice('');
    try {
      if (editingLoan?.loan) await apiPost(`${API}/${editingLoan.loan.id}/resubmit`, body);
      else await apiPost('/payroll/records/loans', body);
      setCreatingLoan(false); setEditingLoan(null); setNotice('Loan submitted for approval.'); reload();
    } catch (issue: any) { setError(issue.message); throw issue; }
    finally { inFlight.current = false; setBusy(false); }
  };
  const importExcel = async (file: File | undefined) => {
    if (!file) return;
    await run(async () => {
      if (!can('loans', 'create')) throw new Error('Your role cannot import salary loans.');
      if (file.size > 2 * 1024 * 1024) throw new Error('Choose an Excel or CSV file smaller than 2 MB.');
      const X = await import('xlsx');
      const workbook = X.read(await file.arrayBuffer(), { type: 'array', cellDates: false });
      if (!workbook.SheetNames.length) throw new Error('Choose a loan worksheet.');
      const rows: any[] = X.utils.sheet_to_json(workbook.Sheets[workbook.SheetNames[0]], { defval: '', raw: false });
      if (!rows.length || rows.length > 500) throw new Error('Choose 1–500 loan rows.');
      const review: any = await apiPost(`${API}/import/preview`, { rows });
      if (review.issues?.length) throw new Error(`Import needs corrections: ${review.issues.slice(0, 3).map((item: any) => item.message || item.error).join(' | ')}`);
      if (!review.count || !window.confirm(`Import ${review.count} reviewed loan request${review.count === 1 ? '' : 's'}? Approval remains a separate action.`)) return null;
      const saved = await apiPost(`${API}/import`, { rows, source_hash: review.source_hash });
      setNotice(`${saved.count} loan request${saved.count === 1 ? '' : 's'} imported for approval.`);
      reload(); return saved;
    });
    if (fileInput.current) fileInput.current.value = '';
  };
  const deleteLoan = async (loanId: string) => {
    const loan = loans.find((item: SalaryLoan) => item.id === loanId) || (viewingLoan?.id === loanId ? viewingLoan : null);
    if (!loan || !['Submitted', 'Rejected'].includes(loan.status) || !can('loans', 'edit')) {
      setError('Only an authorized user can delete a submitted or rejected request without an EMI schedule or repayment.');
      return;
    }
    if (!window.confirm(`Permanently delete ${loan.reference || 'this salary-loan request'} for ${loan.empName}? This cannot be undone.`)) return;
    const result = await run(() => apiDelete(`${API}/${loanId}`), 'Loan request deleted.');
    if (result) { setViewingLoan(null); setSelectedIds(current => current.filter(id => id !== loanId)); reload(); }
  };
  const toggleOne = (id: string) => setSelectedIds(current => current.includes(id) ? current.filter(item => item !== id) : [...current, id]);
  const toggleAll = () => {
    const visible = paginatedLoans.map((loan: SalaryLoan) => loan.id);
    setSelectedIds(current => visible.every((id: string) => current.includes(id)) ? current.filter(id => !visible.includes(id)) : [...new Set([...current, ...visible])]);
  };

  return <div style={{ '--font': '"Instrument Sans", ui-sans-serif, system-ui, sans-serif, "Apple Color Emoji", "Segoe UI Emoji", "Segoe UI Symbol", "Noto Color Emoji"', fontFamily: 'var(--font)' } as CSSProperties} aria-busy={busy}>
    <input ref={fileInput} type="file" accept=".xlsx,.xls,.csv" hidden aria-label="Import salary loans" onChange={event => { void importExcel(event.target.files?.[0]); }} />
    {error && <p role="alert">{error}</p>}
    {notice && <p role="status">{notice}</p>}
    {loading && <p role="status">Loading salary loans…</p>}
    {viewingLoan ? <LoanDetailPage loan={viewingLoan} canApprove={can('approvals', 'edit')} canDelete={can('loans', 'edit') && ['Submitted', 'Rejected'].includes(viewingLoan.status)} onBack={() => setViewingLoan(null)} onChangeStatus={changeStatus} onEditLoan={startEditLoan} onPrintLoan={() => window.print()} onDeleteLoan={deleteLoan} />
    : creatingLoan ? <NewLoanPage defaultMonth={month} loans={allLoans} editRecord={editingLoan} employees={(meta?.options?.staff || []).map((person: any) => ({
      ...person, department_name: meta?.options?.departments?.find((department: any) => department.id === person.department_id)?.label || ''
    }))} onCancel={() => { setCreatingLoan(false); setEditingLoan(null); }} onCreate={createLoan} />
    : <div className={styles.pageContent}>
      <TopActionsBar
        onOpenNewLoan={() => { void startNewLoan(); }}
        onOpenSettings={() => { const url = new URL(window.location.href); url.searchParams.set('payrollSetting', 'loans'); window.history.replaceState({}, '', url.pathname + url.search); navigatePayroll('settings'); }}
        onImportExcel={() => fileInput.current?.click()}
        onPrintBlankForm={() => { void run(() => downloadApiFile(`${API}/blank-form?format=pdf`, 'salary-loan-blank-form.pdf')); }}
        onSummaryAction={action => reportAction('summary', action)}
        onInstallmentAction={action => reportAction('installments', action)}
      />
      <div className={styles.sectionWrap}>
        <FilterBar searchQuery={searchQuery} onSearchChange={value => { setSearchQuery(value); setCurrentPage(1); }} statusFilter={statusFilter} onStatusFilterChange={value => { setStatusFilter(value); setCurrentPage(1); }} lowSalaryOnly={lowSalaryOnly} onToggleLowSalary={() => { setLowSalaryOnly(value => !value); setCurrentPage(1); }} selectedMonth={month} onMonthChange={setMonth} onApplyMonth={() => { setAppliedMonth(month); setCurrentPage(1); }} onAllMonths={() => { setAppliedMonth(''); setCurrentPage(1); }} />
        <SummaryBar totalLoansCount={filteredLoans.length} totalAmount={totals.total} recoveredAmount={totals.recovered} pendingAmount={totals.pending} currency={dashboard?.currency || null} submittedCount={totals.submitted} statusFilter={statusFilter} onFilterByStatus={value => { setStatusFilter(value); setCurrentPage(1); }} />
        <div className={styles.tableCard}>
          <ViewToggleBar viewMode={viewMode} onViewModeChange={setViewMode} />
          <LoansTable loans={paginatedLoans} allLoans={allLoans.length ? allLoans : loans} selectedMonth={appliedMonth} viewMode={viewMode} selectedIds={selectedIds} canApprove={can('approvals', 'edit')} canDelete={can('loans', 'edit')} onToggleSelectAll={toggleAll} onToggleSelectOne={toggleOne} onChangeStatus={changeStatus} onViewLoan={openLoan} onEditLoan={startEditLoan} onFilterByEmployee={code => { setSearchQuery(code); setAppliedMonth(''); setViewMode('all'); setCurrentPage(1); }} onPrintLoan={loan => { void openLoan(loan).then(opened => { if (opened) window.print(); }); }} onDeleteLoan={deleteLoan} />
          <PaginationFooter currentPage={safePage} totalPages={totalPages} startIndex={filteredLoans.length ? (safePage - 1) * PAGE_SIZE + 1 : 0} endIndex={Math.min(safePage * PAGE_SIZE, filteredLoans.length)} totalCount={filteredLoans.length} onPageChange={setCurrentPage} />
        </div>
      </div>
    </div>}
    {showSummaryModal && <LoanSummaryModal loans={filteredLoans} currency={dashboard?.currency || null} onClose={() => setShowSummaryModal(false)} onExportCsv={() => exportCsv('summary')} />}
    {showInstallmentModal && <InstallmentReportModal loans={filteredLoans} currency={dashboard?.currency || null} onClose={() => setShowInstallmentModal(false)} onExportCsv={() => exportCsv('installments')} />}
  </div>;
}
