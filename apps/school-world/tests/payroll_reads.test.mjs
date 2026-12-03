import assert from 'node:assert/strict';
import test from 'node:test';
import { ApiError, apiPost, createPayrollApi, downloadApiFile } from '../src/pages/Payroll/payrollApi.js';
import { createPayrollSourceBus } from '../src/payrollSourceRefresh.js';

const STAFF = '/v1/staff?status=all';
const STRUCTURE = '/v1/payroll/structure';
const ELEMENTS = '/v1/payroll/elements';

function transport(calls) {
  return async path => {
    calls.push(path);
    if (path === STAFF) {
      return { data: [{ id: 's1', firstName: 'Ada', lastName: 'Lovelace', employeeId: 'E1', departmentId: 'd1', department: { id: 'd1', name: 'Science' }, isActive: true }] };
    }
    if (path === STRUCTURE) {
      return { data: [{ id: 'line1', amount: '100.00', staff: { id: 's1' }, element: { kind: 'EARNING', name: 'Basic' } }] };
    }
    if (path === ELEMENTS) return { data: [{ id: 'el1', name: 'Basic', code: 'BASIC', kind: 'EARNING', isStatutory: false }] };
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
    assert.equal(calls.filter(path => path === ELEMENTS).length, 0);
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

test('a component page fetches elements once across two meta reads', async () => {
  const calls = [];
  const restore = withPage('?payrollPage=salary-components');
  try {
    const api = createPayrollApi(transport(calls));
    const first = await api.apiGet('/payroll/meta');
    const second = await api.apiGet('/payroll/meta');
    assert.deepEqual(calls.filter(path => path === ELEMENTS), [ELEMENTS]);
    assert.deepEqual(calls.filter(path => path === STAFF), [STAFF]);
    assert.equal(first.options.components[0].type, 'earning');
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

test('missing payroll collections and writes do not call the network', async () => {
  const calls = [];
  const api = createPayrollApi(transport(calls));
  const bank = await api.apiGet('/payroll/records/bank');
  const packages = await api.apiGet('/payroll/leave-packages');
  const scope = await api.apiGet('/payroll/runs/scope?month=2026-12');
  assert.equal(calls.length, 0);
  assert.deepEqual(bank, { rows: [], entries: [], months: [] });
  assert.deepEqual(packages, { policies: [], assignments: [] });
  assert.deepEqual(scope, { month: '2026-12-01', rows: [], school_name: null });
  await assert.rejects(apiPost('/payroll/records/bank', {}), error => error instanceof ApiError && error.status === 501);
  await assert.rejects(downloadApiFile('/payroll/payslips/1.pdf'), error => error instanceof ApiError && error.status === 501);
  assert.equal(calls.length, 0);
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
