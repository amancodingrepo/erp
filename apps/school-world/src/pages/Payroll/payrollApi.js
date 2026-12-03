import { ApiError, apiRequest as transport } from '../../api.js';

const STAFF_PATH = '/v1/staff?status=all';
const STRUCTURE_PATH = '/v1/payroll/structure';
const ELEMENTS_PATH = '/v1/payroll/elements';
const RUNS_PATH = '/v1/payroll/runs';
const LOANS_PATH = '/v1/payroll/loans';
const SLABS_PATH = '/v1/payroll/slabs';

const componentPages = new Set(['salary-components', 'deduction-master', 'earning-deduction']);

function payrollPage() {
  if (typeof window === 'undefined') return 'salary';
  return new URLSearchParams(window.location.search).get('payrollPage') || 'salary';
}

function rowsOf(body) {
  if (Array.isArray(body)) return body;
  if (body && Array.isArray(body.data)) return body.data;
  if (body && Array.isArray(body.rows)) return body.rows;
  return [];
}

function personName(row) {
  return [row?.firstName, row?.lastName].filter(Boolean).join(' ').trim() || null;
}

function mapStaff(rows) {
  const departments = new Map();
  const staff = rows.map(row => {
    const departmentId = row.departmentId || row.department?.id || null;
    const departmentName = row.department?.name || null;
    if (departmentId && departmentName && !departments.has(departmentId)) {
      departments.set(departmentId, { id: departmentId, label: departmentName });
    }
    return {
      id: row.id,
      label: personName(row),
      employee_code: row.employeeId ?? null,
      category_id: null,
      department_id: departmentId,
      shift_id: null,
      is_active: row.isActive !== false,
      bank_name: null,
    };
  });
  return { staff, departments: [...departments.values()] };
}

function mapComponent(row) {
  return {
    id: row.id,
    label: row.name ?? null,
    name: row.name ?? null,
    code: row.code ?? null,
    type: row.kind === 'DEDUCTION' ? 'deduction' : 'earning',
    is_active: true,
    archived_at: null,
    value: null,
    calculation: null,
    base: null,
    primary_component: false,
    is_statutory: row.isStatutory === true,
  };
}

const form = (feature, fields) => ({ feature, key: 'id', fields });

function emptyMeta(staffBundle, components) {
  return {
    options: {
      categories: [],
      departments: staffBundle.departments,
      shifts: [],
      staff: staffBundle.staff,
      components,
      states: [],
      genders: [],
      bankMasters: [],
    },
    forms: {
      employees: form('days', [
        { name: 'staff_id', label: 'Employee', lookup: 'staff' },
        { name: 'basis', label: 'Salary Calculation Basis', choices: 'basis' },
        { name: 'fixed_salary', label: 'Fixed Salary', boolean: true },
      ]),
      bank: form('bank', [
        { name: 'bank_name', label: 'Bank name' },
        { name: 'ifsc_code', label: 'IFSC' },
        { name: 'bank_account_number', label: 'Account number' },
        { name: 'bank_account_holder', label: 'Account holder' },
        { name: 'bank_account_type', label: 'Account type' },
        { name: 'upi_id', label: 'UPI' },
      ]),
      days: form('days', [
        { name: 'staff_id', label: 'Employee', lookup: 'staff' },
        { name: 'month', label: 'Month', type: 'month' },
        { name: 'paid_days', label: 'Paid days', type: 'number' },
        { name: 'overtime_hours', label: 'Overtime', type: 'number' },
        { name: 'tds_amount', label: 'TDS', type: 'number' },
        { name: 'reason', label: 'Reason' },
      ]),
      components: form('settings', [
        { name: 'name', label: 'Name' },
        { name: 'type', label: 'Type', choices: 'component_type' },
      ]),
      revisions: form('salary', [
        { name: 'staff_id', label: 'Employee', lookup: 'staff' },
        { name: 'effective_from', label: 'Effective from', type: 'date' },
        { name: 'reason', label: 'Reason' },
      ]),
      assignments: form('salary', [
        { name: 'staff_id', label: 'Employee', lookup: 'staff' },
        { name: 'component_id', label: 'Component', lookup: 'components' },
      ]),
      loans: form('loans', [
        { name: 'installments', label: 'Installments', type: 'number', max: 360 },
      ]),
    },
    choices: [
      { kind: 'salary_type', value: 'gross', label: 'Gross' },
      { kind: 'salary_type', value: 'ctc', label: 'CTC' },
      { kind: 'basis', value: 'calendar', label: 'Calendar days' },
      { kind: 'basis', value: 'working', label: 'Working days' },
      { kind: 'component_type', value: 'earning', label: 'Earning' },
      { kind: 'component_type', value: 'deduction', label: 'Deduction' },
    ],
    policies: [],
    academicYears: [],
    policyKeys: [],
    currency: null,
  };
}

function sumAmounts(lines) {
  if (!lines.length) return null;
  return lines.reduce((total, line) => total + Number(line.amount || 0), 0);
}

function salarySummary(staffRows, structureRows, asOf) {
  const linesByStaff = new Map();
  for (const line of structureRows) {
    const staffId = line.staff?.id;
    if (!staffId) continue;
    const list = linesByStaff.get(staffId) || [];
    list.push(line);
    linesByStaff.set(staffId, list);
  }
  return {
    as_of: asOf || null,
    rows: staffRows.map(person => {
      const lines = linesByStaff.get(person.id) || [];
      const earnings = lines.filter(line => line.element?.kind === 'EARNING');
      return {
        staff_id: person.id,
        name: person.label,
        employee_name: person.label,
        employee_code: person.employee_code,
        department_id: person.department_id,
        shift_id: person.shift_id,
        revision_id: lines[0]?.id ?? null,
        statutory_basic: null,
        input_type: null,
        gross: sumAmounts(earnings),
        ctc: null,
        total_ctc: null,
        currency: null,
      };
    }),
  };
}

function mapRun(run) {
  const slips = Array.isArray(run.slips) ? run.slips : [];
  const month = String(run.month).padStart(2, '0');
  const sum = key => slips.reduce((total, slip) => total + Number(slip[key] || 0), 0);
  return {
    id: run.id,
    month: `${run.year}-${month}-01`,
    status: String(run.status || '').toLowerCase(),
    employees: slips.length,
    run_sequence: null,
    gross: slips.length ? sum('gross') : null,
    net: slips.length ? sum('net') : null,
    staff_ids: slips.map(slip => slip.staffId),
    slips,
    created_at: null,
    created_by_name: null,
  };
}

function mapLoanRow(loan, staffById) {
  const person = staffById.get(loan.staffId);
  return {
    id: loan.id,
    staff_id: loan.staffId,
    employee_name: person?.label ?? null,
    employee_code: person?.employee_code ?? null,
    reference: null,
    department_name: null,
    application_date: loan.issuedOn || null,
    amount: loan.amount,
    balance: loan.balance,
    outstanding: loan.balance,
    status: null,
    has_skipped: null,
    low_salary: null,
    note: loan.note ?? null,
  };
}

function loanDetail(row) {
  const recovered = row.amount == null || row.balance == null ? null : Number(row.amount) - Number(row.balance);
  return {
    loan: {
      ...row,
      principal: row.amount ?? null,
      recovered,
      installments: null,
      plan_emi: null,
      currency: null,
      purpose: row.note ?? null,
      remarks: null,
      approved_at: null,
      start_month: null,
    },
    guarantors: [],
    installments: [],
    repayments: [],
  };
}

function mapSlab(row) {
  return {
    id: row.id,
    kind: row.kind,
    min_amount: row.minAmount ?? null,
    max_amount: row.maxAmount ?? null,
    rate: row.rate ?? null,
    tax_amount: row.taxAmount ?? null,
  };
}

function splitPath(path) {
  const value = String(path || '');
  const mark = value.indexOf('?');
  return mark === -1 ? [value, ''] : [value.slice(0, mark), value.slice(mark + 1)];
}

function emptyCollection(pathname) {
  if (pathname === '/payroll/leave-packages') return { policies: [], assignments: [] };
  if (pathname === '/payroll/wage-catalog') return { zones: [], skills: [], rates: [], assignments: [] };
  if (pathname === '/payroll/payslip-register') return { entries: [], months: [], runs: [] };
  if (pathname === '/payroll/benefits') return { entries: [], months: [], locked: false, currency: null, policy_id: null };
  if (pathname === '/payroll/mappings') return { rows: [], members: [] };
  if (pathname === '/payroll/runs/scope') return null;
  return { rows: [], entries: [], months: [] };
}

export function createPayrollClient(request) {
  const inflight = new Map();
  const settled = new Map();
  function invalidate() {
    settled.clear();
  }
  function readV1(path) {
    if (settled.has(path)) return Promise.resolve(settled.get(path));
    const pending = inflight.get(path);
    if (pending) return pending;
    const job = Promise.resolve()
      .then(() => request(path))
      .then(body => {
        settled.set(path, body);
        inflight.delete(path);
        return body;
      }, error => {
        inflight.delete(path);
        throw error;
      });
    inflight.set(path, job);
    return job;
  }
  return { readV1, invalidate, inflight, settled };
}

export function createPayrollApi(request) {
  const client = createPayrollClient(request);
  const read = client.readV1;

  async function staffBundle() {
    return mapStaff(rowsOf(await read(STAFF_PATH)));
  }

  async function apiGet(path) {
    const [pathname, search] = splitPath(path);
    const page = payrollPage();
    if (pathname === '/payroll/meta') {
      const bundle = await staffBundle();
      const components = componentPages.has(page) ? rowsOf(await read(ELEMENTS_PATH)).map(mapComponent) : [];
      return emptyMeta(bundle, components);
    }
    if (pathname === '/payroll/salary-summary') {
      const asOf = new URLSearchParams(search).get('as_of');
      const [bundle, structure] = await Promise.all([staffBundle(), read(STRUCTURE_PATH)]);
      return salarySummary(bundle.staff, rowsOf(structure), asOf);
    }
    if (pathname === '/payroll/runs') {
      return { rows: rowsOf(await read(RUNS_PATH)).map(mapRun) };
    }
    if (pathname === '/payroll/runs/scope') {
      const month = new URLSearchParams(search).get('month') || '';
      return { month: /^\d{4}-\d{2}$/.test(month) ? `${month}-01` : null, rows: [], school_name: null };
    }
    const runMatch = pathname.match(/^\/payroll\/runs\/([^/]+)$/);
    if (runMatch) {
      const [runsBody, bundle] = await Promise.all([read(RUNS_PATH), staffBundle()]);
      const run = rowsOf(runsBody).map(mapRun).find(item => item.id === runMatch[1]);
      if (!run) throw new ApiError('Payroll run not found.', 404, 'not_found');
      const people = new Map(bundle.staff.map(person => [person.id, person]));
      return {
        run,
        lines: [],
        entries: run.slips.map(slip => {
          const person = people.get(slip.staffId);
          const parts = [slip.pf, slip.esi, slip.pt, slip.tds];
          return {
            id: slip.id,
            staff_id: slip.staffId,
            employee_name: person?.label ?? null,
            employee_code: slip.employeeId ?? person?.employee_code ?? null,
            gross: slip.gross ?? null,
            net: slip.net ?? null,
            deductions: parts.every(part => part == null || part === '') ? null : parts.reduce((total, part) => total + Number(part || 0), 0),
            paid_days: null,
            base_days: null,
            currency: null,
          };
        }),
      };
    }
    if (pathname === '/payroll/slabs') {
      // Existing slabs GET can still insert defaults. This client adds none.
      return { rows: rowsOf(await read(SLABS_PATH)).map(mapSlab) };
    }
    if (pathname === '/payroll/loans' || pathname === '/payroll/loans/dashboard') {
      const [loansBody, bundle] = await Promise.all([read(LOANS_PATH), staffBundle()]);
      const people = new Map(bundle.staff.map(person => [person.id, person]));
      const rows = rowsOf(loansBody).map(loan => mapLoanRow(loan, people));
      return { rows, summary: {}, currency: null };
    }
    const loanMatch = pathname.match(/^\/payroll\/loans\/([^/]+)$/);
    if (loanMatch && !['preview', 'import', 'report', 'dashboard'].includes(loanMatch[1])) {
      const [loansBody, bundle] = await Promise.all([read(LOANS_PATH), staffBundle()]);
      const people = new Map(bundle.staff.map(person => [person.id, person]));
      const loan = rowsOf(loansBody).find(item => item.id === loanMatch[1]);
      if (!loan) throw new ApiError('Loan not found.', 404, 'not_found');
      return loanDetail(mapLoanRow(loan, people));
    }
    if (pathname.startsWith('/payroll/policies/')) {
      throw new ApiError('No payroll policy is saved.', 404, 'not_found');
    }
    return emptyCollection(pathname);
  }

  return { apiGet, invalidate: client.invalidate, readV1: read };
}

function unavailable() {
  return Promise.reject(new ApiError('This payroll action is not available yet.', 501, 'not_available'));
}

const live = createPayrollApi(path => transport(path, { method: 'GET' }));

export const invalidatePayrollReads = () => live.invalidate();
export const apiGet = path => live.apiGet(path);
export const apiPost = () => unavailable();
export const apiPut = () => unavailable();
export const apiPatch = () => unavailable();
export const apiDelete = () => unavailable();
export function apiRequest(path, options = {}) {
  const method = String(options.method || 'GET').toUpperCase();
  if (method === 'GET') return apiGet(path);
  return unavailable();
}
export function downloadApiFile() {
  return unavailable();
}

export { ApiError };
