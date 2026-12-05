import { ApiError, apiRequest as transport } from '../../api.js';

const STAFF_PATH = '/v1/staff?status=all';
const STRUCTURE_PATH = '/v1/payroll/structure';
const COMPONENTS_PATH = '/v1/payroll/records/components';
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
  const type = row.type || (row.kind === 'DEDUCTION' ? 'deduction' : 'earning');
  return {
    id: row.id,
    label: row.label ?? row.name ?? null,
    name: row.name ?? null,
    code: row.code ?? null,
    type,
    is_active: row.is_active !== false,
    archived_at: row.archived_at ?? null,
    value: row.value ?? null,
    calculation: row.calculation ?? null,
    base: row.base ?? null,
    rounding: row.rounding ?? null,
    primary_component: row.primary_component === true,
    entry_mode: row.entry_mode || 'month',
    is_statutory: row.is_statutory === true || row.isStatutory === true,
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

function amountSum(rows, key) {
  if (!rows.length || rows.every(row => row[key] == null || row[key] === '')) return null;
  return rows.reduce((total, row) => total + Number(row[key] || 0), 0);
}

function mapRun(run) {
  const slips = Array.isArray(run.slips) ? run.slips : [];
  const entries = Array.isArray(run.entries) ? run.entries : [];
  const people = slips.length ? slips : entries;
  const month = String(run.month).padStart(2, '0');
  return {
    id: run.id,
    month: `${run.year}-${month}-01`,
    status: String(run.status || '').toLowerCase(),
    employees: people.length,
    run_sequence: null,
    gross: amountSum(people, 'gross'),
    net: amountSum(people, 'net'),
    staff_ids: people.map(person => person.staffId),
    slips,
    entries,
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

function unwrapData(body) {
  if (body && typeof body === 'object' && Object.prototype.hasOwnProperty.call(body, 'data')) return body.data;
  return body;
}

function asRows(body) {
  const data = unwrapData(body);
  if (Array.isArray(data)) return { rows: data };
  if (data && Array.isArray(data.rows)) return data;
  return { rows: [] };
}

function applyRevisions(summary, revisions, asOf) {
  const latest = new Map();
  for (const row of revisions) {
    if (asOf && row.effective_from && row.effective_from > asOf) continue;
    const current = latest.get(row.staff_id);
    if (!current || String(row.effective_from || '') > String(current.effective_from || '')) latest.set(row.staff_id, row);
  }
  return {
    ...summary,
    rows: summary.rows.map(row => {
      const revision = latest.get(row.staff_id);
      if (!revision) return row;
      const type = String(revision.input_type || '').toLowerCase();
      const amount = revision.input_amount == null ? null : Number(revision.input_amount);
      return {
        ...row,
        revision_id: revision.id || row.revision_id,
        input_type: revision.input_type ?? null,
        gross: type === 'gross' && amount != null ? amount : row.gross,
        ctc: type === 'ctc' && amount != null ? amount : row.ctc,
        total_ctc: type === 'ctc' && amount != null ? amount : row.total_ctc,
      };
    }),
  };
}

const WRITE_ROOTS = [
  '/payroll/records',
  '/payroll/import',
  '/payroll/policies',
  '/payroll/increments',
  '/payroll/runs',
  '/payroll/payments',
  '/payroll/professional-tax',
  '/payroll/salary-preview',
  '/payroll/bank-masters',
  '/payroll/components',
  '/payroll/assignments',
  '/payroll/wage-skills',
  '/payroll/wage-zones',
  '/payroll/wage-rates',
  '/payroll/wage-assignments',
  '/payroll/leave-packages',
  '/payroll/leave-package-policies',
  '/payroll/benefits',
  '/payroll/mappings',
];

const V1_READS = [
  '/payroll/leave-packages',
  '/payroll/wage-catalog',
  '/payroll/benefits',
  '/payroll/benefit-schedules',
  '/payroll/mappings',
  '/payroll/muster',
  '/payroll/salary-register',
  '/payroll/challans',
  '/payroll/export',
];

export function resolvePayrollWrite(method, path) {
  const [pathname] = splitPath(path);
  const verb = String(method || 'GET').toUpperCase();
  if (verb === 'GET' || verb === 'HEAD') return null;
  if (verb === 'POST' && pathname === '/payroll/runs') return '/v1/payroll/runs/draft';
  if (WRITE_ROOTS.some(root => pathname === root || pathname.startsWith(root + '/'))) return `/v1${pathname}`;
  return null;
}

function splitPath(path) {
  const value = String(path || '');
  const mark = value.indexOf('?');
  return mark === -1 ? [value, ''] : [value.slice(0, mark), value.slice(mark + 1)];
}

function emptyCollection(pathname) {
  if (pathname === '/payroll/leave-packages') return { policies: [], assignments: [] };
  if (pathname === '/payroll/wage-catalog') return { zones: [], skills: [], rates: [], assignments: [] };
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
      const components = componentPages.has(page) ? asRows(await read(COMPONENTS_PATH)).rows.map(mapComponent) : [];
      const meta = emptyMeta(bundle, components);
      if (page === 'settings' || page === 'runs') {
        const catalog = unwrapData(await read('/v1/payroll/catalog')) || {};
        meta.academicYears = Array.isArray(catalog.academicYears) ? catalog.academicYears : [];
        meta.policies = Array.isArray(catalog.policies) ? catalog.policies : [];
        meta.policyKeys = Array.isArray(catalog.policyKeys) ? catalog.policyKeys : [];
      }
      if (page === 'bank-masters') {
        meta.options.bankMasters = asRows(await read('/v1/payroll/records/bankMasters')).rows;
      }
      return meta;
    }
    if (pathname === '/payroll/salary-summary') {
      const asOf = new URLSearchParams(search).get('as_of');
      const [bundle, structure, revisions] = await Promise.all([
        staffBundle(),
        read(STRUCTURE_PATH),
        read('/v1/payroll/records/revisions'),
      ]);
      return applyRevisions(salarySummary(bundle.staff, rowsOf(structure), asOf), rowsOf(revisions), asOf);
    }
    if (pathname === '/payroll/runs') {
      return { rows: rowsOf(await read(RUNS_PATH)).map(mapRun) };
    }
    if (pathname === '/payroll/runs/scope') {
      return unwrapData(await read(`/v1/payroll/runs/scope?${search}`));
    }
    const runMatch = pathname.match(/^\/payroll\/runs\/([^/]+)$/);
    if (runMatch && !['preview', 'draft', 'scope'].includes(runMatch[1])) {
      return unwrapData(await read(`/v1/payroll/runs/${runMatch[1]}`));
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
    if (pathname.startsWith('/payroll/records') || pathname === '/payroll/payments' || pathname.startsWith('/payroll/policies/')) {
      const query = search ? `?${search}` : '';
      const body = await read(`/v1${pathname}${query}`);
      if (pathname.startsWith('/payroll/policies/')) return unwrapData(body);
      return asRows(body);
    }
    const slip = pathname.match(/^\/payroll\/payslips\/([^/]+)$/);
    if (slip && slip[1] !== 'pdf') {
      return read(`/v1/payroll/payslips/${encodeURIComponent(slip[1])}?format=html`);
    }
    if (pathname === '/payroll/payslip-print') {
      return read(`/v1/payroll/payslip-print${search ? `?${search}` : ''}`);
    }
    if (pathname === '/payroll/payslip-register') {
      return unwrapData(await read(`/v1/payroll/payslip-register${search ? `?${search}` : ''}`));
    }
    if (V1_READS.some(root => pathname === root)) {
      return unwrapData(await read(`/v1${pathname}${search ? `?${search}` : ''}`));
    }
    return emptyCollection(pathname);
  }

  return { apiGet, invalidate: client.invalidate, readV1: read };
}

function unavailable() {
  return Promise.reject(new ApiError('This payroll action is not available yet.', 501, 'not_available'));
}

function write(method, path, body) {
  const target = resolvePayrollWrite(method, path);
  if (!target) return unavailable();
  return transport(target, { method, body }).then(unwrapData);
}

const live = createPayrollApi(path => transport(path, { method: 'GET' }));

export const invalidatePayrollReads = () => live.invalidate();
export const apiGet = path => live.apiGet(path);
export const apiPost = (path, body) => write('POST', path, body);
export const apiPut = (path, body) => write('PUT', path, body);
export const apiPatch = (path, body) => write('PATCH', path, body);
export const apiDelete = path => write('DELETE', path);
async function fetchPayrollFile(target) {
  const response = await fetch(`/api${target}`, { method: 'GET', credentials: 'same-origin' });
  const type = response.headers.get('content-type') || '';
  if (!response.ok) {
    let code = 'API_ERROR';
    let message = `Request failed (${response.status}).`;
    if (type.includes('application/json')) {
      const body = await response.json().catch(() => ({}));
      code = body.error || code;
      message = body.message || message;
    }
    throw new ApiError(message, response.status, code);
  }
  return response;
}

export async function apiRequest(path, options = {}) {
  const method = String(options.method || 'GET').toUpperCase();
  if (method === 'GET') {
    const target = payrollDownloadPath(path);
    if (target) return fetchPayrollFile(target);
    return apiGet(path);
  }
  return write(method, path, options.body);
}
export function payrollDownloadPath(path) {
  const payslip = payslipPdfPath(path);
  if (payslip) return payslip;
  const [pathname, search] = splitPath(path);
  const query = search ? `?${search}` : '';
  if (pathname === '/payroll/benefits/pdf' || pathname === '/payroll/benefits/export' || pathname === '/payroll/bill-book/salary-journal.pdf') {
    return `/v1${pathname}${query}`;
  }
  if (['/payroll/muster', '/payroll/salary-register', '/payroll/challans', '/payroll/export'].includes(pathname) && /(^|&)format=/.test(search)) {
    return `/v1${pathname}${query}`;
  }
  return null;
}

export function payslipPdfPath(path) {
  const [pathname, search] = splitPath(path);
  if (pathname === '/payroll/payslips/pdf') {
    return `/v1/payroll/payslips?format=pdf${search ? `&${search}` : ''}`;
  }
  const folder = pathname.match(/^\/payroll\/payslips\/([^/]+)\/pdf$/);
  if (folder) return `/v1/payroll/payslips/${encodeURIComponent(folder[1])}?format=pdf`;
  const dotted = pathname.match(/^\/payroll\/payslips\/([^/]+)\.pdf$/);
  if (dotted) return `/v1/payroll/payslips/${encodeURIComponent(dotted[1])}?format=pdf`;
  return null;
}

export async function downloadApiFile(path, fallbackName = 'export.csv') {
  const target = payrollDownloadPath(path);
  if (!target) return unavailable();
  const response = await fetchPayrollFile(target);
  const type = response.headers.get('content-type') || '';
  const file = type.includes('application/pdf') || type.includes('text/csv') || type.includes('spreadsheet') || type.includes('octet-stream');
  if (!file) throw new ApiError('The download endpoint did not return a file.', 502, 'not_pdf');
  if (typeof document === 'undefined' || typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') return response;
  const blob = await response.blob();
  const disposition = response.headers.get('content-disposition') || '';
  const name = disposition.match(/filename="?([^";]+)"?/i)?.[1] || fallbackName;
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  if (typeof window !== 'undefined') window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  return response;
}

export { ApiError };
