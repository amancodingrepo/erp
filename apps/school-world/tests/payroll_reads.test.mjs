import assert from 'node:assert/strict';
import test from 'node:test';
import { ApiError, apiPost, createPayrollApi, downloadApiFile, payrollDownloadPath, payslipPdfPath, resolvePayrollWrite } from '../src/pages/Payroll/payrollApi.js';
import { createPayrollSourceBus } from '../src/payrollSourceRefresh.js';

const STAFF = '/v1/staff?status=all';
const STRUCTURE = '/v1/payroll/structure';
const COMPONENTS = '/v1/payroll/records/components';

function transport(calls) {
  return async path => {
    calls.push(path);
    if (path === STAFF) {
      return { data: [{ id: 's1', firstName: 'Ada', lastName: 'Lovelace', employeeId: 'E1', departmentId: 'd1', department: { id: 'd1', name: 'Science' }, isActive: true }] };
    }
    if (path === STRUCTURE) {
      return { data: [{ id: 'line1', amount: '100.00', staff: { id: 's1' }, element: { kind: 'EARNING', name: 'Basic' } }] };
    }
    if (path === COMPONENTS) return { data: [{ id: 'el1', name: 'Basic', label: 'Basic', code: 'BASIC', type: 'earning', calculation: 'percent', base: 'gross', value: '40', is_active: true, archived_at: null, primary_component: true, is_statutory: false }] };
    if (path.startsWith('/v1/payroll/')) return { data: [] };
    throw new Error('unexpected ' + path);
  };
}

function withPage(search) {
  const previous = globalThis.window;
  globalThis.window = { location: { search } };
  return () => {
    if (previous === undefined) delete globalThis.window;
    else globalThis.window = previous;
  };
}

async function flush() {
  await new Promise(resolve => setTimeout(resolve, 0));
}

test('salary meta and salary summary share one staff read and skip elements', async () => {
  const calls = [];
  const restore = withPage('?payrollPage=salary');
  try {
    const api = createPayrollApi(transport(calls));
    const [meta, summary] = await Promise.all([
      api.apiGet('/payroll/meta'),
      api.apiGet('/payroll/salary-summary?as_of=2026-12-03'),
    ]);
    assert.deepEqual(calls.filter(path => path === STAFF), [STAFF]);
    assert.equal(calls.filter(path => path === COMPONENTS).length, 0);
    assert.equal(calls.filter(path => path === '/v1/payroll/elements').length, 0);
    assert.deepEqual(calls.filter(path => path === STRUCTURE), [STRUCTURE]);
    assert.equal(meta.options.staff[0].employee_code, 'E1');
    assert.equal(meta.options.components.length, 0);
    assert.equal(summary.as_of, '2026-12-03');
    assert.equal(summary.rows[0].gross, 100);
    assert.equal(summary.rows[0].statutory_basic, null);
    assert.equal(summary.rows[0].currency, null);
    assert.equal(summary.rows[0].revision_id, 'line1');
  } finally {
    restore();
  }
});

test('a component page fetches saved components once across two meta reads', async () => {
  const calls = [];
  const restore = withPage('?payrollPage=salary-components');
  try {
    const api = createPayrollApi(transport(calls));
    const first = await api.apiGet('/payroll/meta');
    const second = await api.apiGet('/payroll/meta');
    assert.deepEqual(calls.filter(path => path === COMPONENTS), [COMPONENTS]);
    assert.equal(calls.filter(path => path === '/v1/payroll/elements').length, 0);
    assert.deepEqual(calls.filter(path => path === STAFF), [STAFF]);
    assert.equal(first.options.components[0].type, 'earning');
    assert.equal(first.options.components[0].calculation, 'percent');
    assert.equal(first.options.components[0].value, '40');
    assert.equal(first.options.components[0].primary_component, true);
    assert.equal(second.options.components[0].code, 'BASIC');
  } finally {
    restore();
  }
});

test('two overlapping reads of the same payroll run list make one request', async () => {
  let calls = 0;
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  const api = createPayrollApi(async path => {
    assert.equal(path, '/v1/payroll/runs');
    calls += 1;
    await gate;
    return { data: [{ id: 'run1', year: 2026, month: 12, status: 'DRAFT', slips: [] }] };
  });
  const pending = Promise.all([api.apiGet('/payroll/runs'), api.apiGet('/payroll/runs')]);
  release();
  const [left, right] = await pending;
  assert.equal(calls, 1);
  assert.equal(left.rows[0].month, '2026-12-01');
  assert.equal(right.rows[0].run_sequence, null);
  assert.equal(left.rows[0].gross, null);
});

test('slice 4 reads hit v1 and loan extras stay unavailable', async () => {
  const calls = [];
  const api = createPayrollApi(async path => {
    calls.push(path);
    if (path.startsWith('/v1/payroll/leave-packages')) return { data: { policies: [], assignments: [] } };
    if (path.startsWith('/v1/payroll/wage-catalog')) return { data: { zones: [], skills: [], rates: [], assignments: [] } };
    if (path.startsWith('/v1/payroll/runs/scope')) return { data: { month: '2026-12-01', rows: [], school_name: null } };
    if (path.startsWith('/v1/payroll/')) return { data: [] };
    throw new Error('unexpected ' + path);
  });
  const packages = await api.apiGet('/payroll/leave-packages');
  const wages = await api.apiGet('/payroll/wage-catalog');
  assert.deepEqual(packages, { policies: [], assignments: [] });
  assert.deepEqual(wages, { zones: [], skills: [], rates: [], assignments: [] });
  const bank = await api.apiGet('/payroll/records/bank');
  const scope = await api.apiGet('/payroll/runs/scope?month=2026-12');
  assert.deepEqual(calls, [
    '/v1/payroll/leave-packages',
    '/v1/payroll/wage-catalog',
    '/v1/payroll/records/bank',
    '/v1/payroll/runs/scope?month=2026-12',
  ]);
  assert.deepEqual(bank, { rows: [] });
  assert.deepEqual(scope, { month: '2026-12-01', rows: [], school_name: null });
  assert.equal(resolvePayrollWrite('POST', '/payroll/runs'), '/v1/payroll/runs/draft');
  assert.equal(resolvePayrollWrite('POST', '/payroll/records/bank'), '/v1/payroll/records/bank');
  assert.equal(resolvePayrollWrite('POST', '/payroll/benefits/lock'), '/v1/payroll/benefits/lock');
  assert.equal(resolvePayrollWrite('PUT', '/payroll/wage-assignments'), '/v1/payroll/wage-assignments');
  assert.equal(resolvePayrollWrite('POST', '/payroll/leave-packages/assign'), '/v1/payroll/leave-packages/assign');
  assert.equal(resolvePayrollWrite('POST', '/payroll/mappings'), '/v1/payroll/mappings');
  assert.equal(resolvePayrollWrite('POST', '/payroll/records/mappings'), '/v1/payroll/records/mappings');
  assert.equal(resolvePayrollWrite('POST', '/payroll/wage-catalog'), null);
  assert.equal(resolvePayrollWrite('POST', '/payroll/components/c1/archive'), '/v1/payroll/components/c1/archive');
  assert.equal(resolvePayrollWrite('POST', '/payroll/components/c1/restore'), '/v1/payroll/components/c1/restore');
  assert.equal(resolvePayrollWrite('DELETE', '/payroll/components/c1'), '/v1/payroll/components/c1');
  assert.equal(resolvePayrollWrite('PATCH', '/payroll/assignments/s1/c1'), '/v1/payroll/assignments/s1/c1');
  assert.equal(resolvePayrollWrite('POST', '/payroll/assignments/remove'), '/v1/payroll/assignments/remove');
  assert.equal(resolvePayrollWrite('POST', '/payroll/payments/p1/reverse'), '/v1/payroll/payments/p1/reverse');
  assert.equal(resolvePayrollWrite('POST', '/payroll/loans/import'), null);
  assert.equal(resolvePayrollWrite('POST', '/payroll/loans/l1/approve'), null);
  await assert.rejects(apiPost('/payroll/loans/import', {}), error => error instanceof ApiError && error.status === 501);
  await assert.rejects(apiPost('/payroll/loans/l1/approve', {}), error => error instanceof ApiError && error.status === 501);
  assert.equal(payslipPdfPath('/payroll/benefits/pdf?kind=bonus'), null);
  assert.equal(payrollDownloadPath('/payroll/benefits/pdf?kind=bonus'), '/v1/payroll/benefits/pdf?kind=bonus');
  const fetched = [];
  const previousFetch = globalThis.fetch;
  const previousDocument = globalThis.document;
  delete globalThis.document;
  globalThis.fetch = async url => {
    fetched.push(String(url));
    return {
      ok: true,
      status: 200,
      headers: { get: name => name === 'content-type' ? 'application/pdf' : '' },
      blob: async () => { throw new Error('download link started'); },
    };
  };
  try {
    const response = await downloadApiFile('/payroll/benefits/pdf?kind=bonus');
    assert.equal(response.status, 200);
    assert.deepEqual(fetched, ['/api/v1/payroll/benefits/pdf?kind=bonus']);
    assert.equal(calls.length, 4);
  } finally {
    globalThis.fetch = previousFetch;
    if (previousDocument === undefined) delete globalThis.document;
    else globalThis.document = previousDocument;
  }
});

test('payslip preview is one html read and a 422 pdf does not download a file', async () => {
  const calls = [];
  const api = createPayrollApi(async path => {
    calls.push(path);
    if (path.startsWith('/v1/payroll/payslips/')) return '<html>Payslip</html>';
    if (path.startsWith('/v1/payroll/payslip-register')) {
      return { data: { entries: [], months: [], runs: [], downloaded_count: 0, run: null } };
    }
    throw new Error('unexpected ' + path);
  });
  const html = await api.apiGet('/payroll/payslips/e1');
  const register = await api.apiGet('/payroll/payslip-register?month=2026-12');
  assert.equal(html, '<html>Payslip</html>');
  assert.equal(register.downloaded_count, 0);
  assert.deepEqual(calls, [
    '/v1/payroll/payslips/e1?format=html',
    '/v1/payroll/payslip-register?month=2026-12',
  ]);
  const fetched = [];
  const previousFetch = globalThis.fetch;
  const previousDocument = globalThis.document;
  globalThis.fetch = async url => {
    fetched.push(String(url));
    return {
      ok: false,
      status: 422,
      headers: { get: () => 'application/json' },
      json: async () => ({ error: 'unsupported_unicode', message: 'This payslip contains characters the PDF font cannot draw.' }),
    };
  };
  globalThis.document = { createElement() { throw new Error('download started'); } };
  try {
    await assert.rejects(
      downloadApiFile('/payroll/payslips/e1/pdf', 'payslip-E1.pdf'),
      error => error instanceof ApiError && error.status === 422 && error.code === 'unsupported_unicode',
    );
    assert.deepEqual(fetched, ['/api/v1/payroll/payslips/e1?format=pdf']);
    assert.equal(calls.length, 2);
  } finally {
    globalThis.fetch = previousFetch;
    if (previousDocument === undefined) delete globalThis.document;
    else globalThis.document = previousDocument;
  }
});

test('a failed read is not cached and an explicit invalidate fetches again', async () => {
  let calls = 0;
  const api = createPayrollApi(async () => {
    calls += 1;
    if (calls === 1) throw new Error('down');
    return { data: [] };
  });
  await assert.rejects(api.apiGet('/payroll/runs'), /down/);
  await api.apiGet('/payroll/runs');
  await api.apiGet('/payroll/runs');
  assert.equal(calls, 2);
  api.invalidate();
  await api.apiGet('/payroll/runs');
  assert.equal(calls, 3);
});

test('one policy broadcast schedules one refresh and keeps the campus id case', async () => {
  const messages = [];
  const bus = createPayrollSourceBus(null, null, class FakeChannel {
    constructor() { this.onmessage = null; }
    postMessage(body) { messages.push(body); }
    close() {}
  });
  let mixed = 0;
  let lower = 0;
  bus.subscribe('Seed-Campus-Main', () => { mixed += 1; });
  bus.subscribe('seed-campus-main', () => { lower += 1; });
  bus.publish('seed-campus-main');
  bus.publish('seed-campus-main');
  await flush();
  assert.equal(lower, 1);
  assert.equal(mixed, 0);
  bus.publish('Seed-Campus-Main');
  await flush();
  assert.equal(mixed, 1);
  assert.equal(lower, 1);
  assert.deepEqual(messages[0], { type: 'policy-saved', schoolId: 'seed-campus-main' });
  assert.equal(messages.at(-1).schoolId, 'Seed-Campus-Main');
});
