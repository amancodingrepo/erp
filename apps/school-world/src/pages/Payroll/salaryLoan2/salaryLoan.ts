export type LoanStatus = 'Submitted' | 'Approved' | 'Active' | 'Closed' | 'Rejected';

export type ViewMode = 'all' | 'by-employee';

export interface Guarantor {
  name: string;
  department: string;
}

export interface SalaryLoan {
  id: string;
  staffId?: string;
  reference?: string;
  date: string;
  month: string; // YYYY-MM
  empCode: string;
  empName: string;
  department: string;
  role?: string;
  currency?: string | null;
  loanAmount: number;
  planEmi: number;
  planMonths: number;
  emiDue: number | null;
  cutFromSalary: number | null;
  pendingInTable: number | null;
  recoveredAmount: number;
  status: LoanStatus;
  isLowSalary?: boolean;
  emiOverflowRule?: string;
  purpose?: string;
  createdBy?: string;
  guarantors?: Guarantor[];
  notes?: string;
}

export function formatINR(value: number, currency: string | null | undefined): string {
  if (!currency) return '—';
  return new Intl.NumberFormat('en-IN', { style: 'currency', currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
}

export function formatMonthLabel(monthStr: string): string {
  if (!monthStr) return 'All months';
  const [yearStr, monthNumStr] = monthStr.split('-');
  const year = Number(yearStr);
  const monthIdx = Number(monthNumStr) - 1;
  const names = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December',
  ];
  if (Number.isNaN(year) || monthIdx < 0 || monthIdx > 11) return monthStr;
  return `${names[monthIdx]}, ${year}`;
}

export function formatShortMonthLabel(monthStr: string): string {
  if (!monthStr) return 'All mo.';
  const [yearStr, monthNumStr] = monthStr.split('-');
  const year = Number(yearStr);
  const monthIdx = Number(monthNumStr) - 1;
  const names = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  if (Number.isNaN(year) || monthIdx < 0 || monthIdx > 11) return monthStr;
  return `${names[monthIdx]} ${year}`;
}
