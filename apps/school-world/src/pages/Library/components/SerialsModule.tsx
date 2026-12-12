import { FormEvent, useState } from 'react';
import { History, Newspaper, Plus, RefreshCw, Search, X } from 'lucide-react';
import {
  formatINR,
  formatShortDate,
  SerialFrequency,
  SerialStatus,
  SerialSubscription,
  TODAY_ISO,
} from '../types';
import { getPillToneClass, GuideButton } from './ModuleShared';
import styles from './LibraryStyles.module.css';

interface SerialsModuleProps {
  serials: SerialSubscription[];
  onCheckInIssue: (serialId: number, issueLabel: string) => void;
  onRenewSerial: (serialId: number) => void;
  onAddSerial: (sub: Omit<SerialSubscription, 'id' | 'issues'>) => void;
}

export function SerialsModule({
  serials,
  onCheckInIssue,
  onRenewSerial,
  onAddSerial,
}: SerialsModuleProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'All' | SerialStatus>('All');
  const [checkInTarget, setCheckInTarget] = useState<SerialSubscription | null>(null);
  const [historyTarget, setHistoryTarget] = useState<SerialSubscription | null>(null);
  const [issueLabel, setIssueLabel] = useState('');
  const [showAddModal, setShowAddModal] = useState(false);

  const [title, setTitle] = useState('');
  const [issn, setIssn] = useState('');
  const [publisher, setPublisher] = useState('');
  const [category, setCategory] = useState('');
  const [frequency, setFrequency] = useState<SerialFrequency>('Monthly');
  const [cost, setCost] = useState('');

  const filtered = serials.filter((s) => {
    if (statusFilter !== 'All' && s.status !== statusFilter) return false;
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      s.title.toLowerCase().includes(q) ||
      s.issn.toLowerCase().includes(q) ||
      s.category.toLowerCase().includes(q) ||
      s.publisher.toLowerCase().includes(q)
    );
  });

  const handleCheckIn = async (e: FormEvent) => {
    e.preventDefault();
    try {
    if (!checkInTarget || !issueLabel.trim()) return;
    await onCheckInIssue(checkInTarget.id, issueLabel.trim());
    setCheckInTarget(null);
    } catch { /* The controller displays the server error; retain this form. */ }
  };

  const handleAdd = async (e: FormEvent) => {
    e.preventDefault();
    try {
    if (!title.trim()) return;
    await onAddSerial({
      title: title.trim(),
      issn: issn.trim(),
      publisher: publisher.trim(),
      category: category.trim(),
      frequency,
      vendorName: '',
      annualCost: Math.max(0, Number(cost) || 0),
      startDate: TODAY_ISO,
      endDate: '',
      status: 'Active',
    });
    setShowAddModal(false);
    setTitle('');
    setIssn('');
    setPublisher('');
    } catch { /* The controller displays the server error; retain this form. */ }
  };

  return (
    <div className={styles.modulePage}>
      <div className={styles.topHeaderRow}>
        <div className={styles.pageHeadingGroup}>
          <h1 className={styles.pageTitle}>Serials, Journals &amp; Periodicals</h1>
          <p className={styles.pageSub}>
            Manage ISSN journal subscriptions, incoming issue check-ins, full arrival logs, and renewals
          </p>
        </div>
        <div className={styles.actionsWrap}>
          <button
            type="button"
            className={`${styles.btn} ${styles.btnPrimary}`}
            onClick={() => setShowAddModal(true)}
          >
            <Plus size={15} />
            <span>Add Subscription</span>
          </button>
        </div>
      </div>

      <div className={styles.filterRoot}>
        <div className={styles.filterCard}>
          <div className={styles.searchWrap}>
            <Search className={styles.searchIcon} />
            <input
              className={styles.searchInput}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search journal title, ISSN, publisher, or subject..."
            />
          </div>
          <select
            className={styles.filterSelect}
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'All' | SerialStatus)}
          >
            <option value="All">All Subscriptions</option>
            <option value="Active">Active</option>
            <option value="Expiring Soon">Expiring Soon</option>
            <option value="Expired">Expired</option>
          </select>
        </div>
        <GuideButton
          title="Serials Control Guide"
          steps={[
            'Use Check-In whenever a new print journal/magazine arrives at the desk.',
            'Click History to inspect all previously checked-in volumes and condition logs.',
            'Expiring subscriptions highlight in amber for timely vendor renewal.',
          ]}
        />
      </div>

      <div className={styles.summaryBar}>
        <span className={styles.summaryStrong}>{filtered.length} subscriptions</span>
        <span className={styles.divider}>|</span>
        <span>
          Annual Spend:{' '}
          <span className={styles.summaryNavy}>
            {formatINR(filtered.reduce((s, x) => s + x.annualCost, 0))}
          </span>
        </span>
        <span>
          Total Issues Logged:{' '}
          <span className={styles.summaryGreen}>
            {filtered.reduce((s, x) => s + x.issues.length, 0)}
          </span>
        </span>
      </div>

      <div className={styles.tableCard}>
        <div className={`${styles.tableWrap} table-responsive d-none d-md-block`}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>ISSN</th>
                <th>Publication &amp; Publisher</th>
                <th>Frequency</th>
                <th>Latest Issue Logged</th>
                <th className={styles.numRight}>Annual Cost</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className={styles.emptyRow}>
                    No serial subscriptions match your search.
                  </td>
                </tr>
              ) : (
                filtered.map((s) => (
                  <tr key={s.id}>
                    <td className={styles.tabNums}>{s.issn}</td>
                    <td>
                      <div className={styles.cellPrimary}>{s.title}</div>
                      <div className={styles.cellSub}>
                        {s.publisher} · {s.category}
                      </div>
                    </td>
                    <td>{s.frequency}</td>
                    <td>
                      {s.issues[0] ? (
                        <>
                          <div className={styles.cellPrimary}>{s.issues[0].issueLabel}</div>
                          <div className={styles.cellSub}>
                            Rec: {formatShortDate(s.issues[0].receivedDate)} ({s.issues.length} logged)
                          </div>
                        </>
                      ) : (
                        <span className={styles.cellSub}>No issue checked in</span>
                      )}
                    </td>
                    <td className={`${styles.numRight} ${styles.tabNums}`}>
                      {formatINR(s.annualCost)}
                    </td>
                    <td>
                      <span
                        className={getPillToneClass(
                          s.status === 'Active' ? 'green' : 'amber'
                        )}
                      >
                        {s.status}
                      </span>
                      <div className={styles.cellSub}>Ends {formatShortDate(s.endDate)}</div>
                    </td>
                    <td>
                      <div className="d-flex flex-wrap gap-1">
                        <button
                          type="button"
                          className={`${styles.btn} ${styles.btnPrimary} ${styles.btnSm}`}
                          onClick={() => {
                            setCheckInTarget(s);
                            setIssueLabel('');
                          }}
                        >
                          <Newspaper size={12} />
                          <span>Check-In</span>
                        </button>
                        <button
                          type="button"
                          className={`${styles.btn} ${styles.btnOutline} ${styles.btnSm}`}
                          onClick={() => setHistoryTarget(s)}
                        >
                          <History size={12} />
                          <span>Log ({s.issues.length})</span>
                        </button>
                        <button
                          type="button"
                          className={`${styles.btn} ${styles.btnOutline} ${styles.btnSm}`}
                          onClick={() => { void Promise.resolve(onRenewSerial(s.id)).catch(() => {}); }}
                        >
                          <RefreshCw size={12} />
                          <span>Renew</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className={`${styles.mobileList} d-block d-md-none`}>
          {filtered.length === 0 ? (
            <div className={styles.emptyRow}>No serial subscriptions match your search.</div>
          ) : (
            filtered.map((s) => (
              <div key={s.id} className={styles.mobileCard}>
                <div className={styles.mobileCardHeader}>
                  <div>
                    <div className={styles.cellPrimary}>{s.title}</div>
                    <div className={styles.cellSub}>
                      ISSN {s.issn} · {s.frequency}
                    </div>
                  </div>
                  <span className={getPillToneClass(s.status === 'Active' ? 'green' : 'amber')}>
                    {s.status}
                  </span>
                </div>
                <div className="row g-2">
                  <div className="col-6">
                    <div className={styles.mobileMetric}>
                      <span className={styles.mobileMetricLabel}>Latest Issue</span>
                      <span className={styles.mobileMetricVal}>
                        {s.issues[0]?.issueLabel ?? 'None logged'}
                      </span>
                    </div>
                  </div>
                  <div className="col-6">
                    <div className={styles.mobileMetric}>
                      <span className={styles.mobileMetricLabel}>Annual Cost</span>
                      <span className={styles.mobileMetricVal}>{formatINR(s.annualCost)}</span>
                    </div>
                  </div>
                </div>
                <div className="d-flex justify-content-end flex-wrap gap-2">
                  <button
                    type="button"
                    className={`${styles.btn} ${styles.btnOutline} ${styles.btnSm}`}
                    onClick={() => setHistoryTarget(s)}
                  >
                    Log ({s.issues.length})
                  </button>
                  <button
                    type="button"
                    className={`${styles.btn} ${styles.btnOutline} ${styles.btnSm}`}
                    onClick={() => { void Promise.resolve(onRenewSerial(s.id)).catch(() => {}); }}
                  >
                    Renew
                  </button>
                  <button
                    type="button"
                    className={`${styles.btn} ${styles.btnPrimary} ${styles.btnSm}`}
                    onClick={() => {
                      setCheckInTarget(s);
                      setIssueLabel('');
                    }}
                  >
                    Check-In
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {historyTarget && (
        <div className={styles.backdrop} role="dialog" aria-modal="true">
          <div className={styles.modal}>
            <div className={styles.modalHeader}>
              <h3 className={styles.modalTitle}>Arrival Log — {historyTarget.title}</h3>
              <button
                type="button"
                className={styles.modalCloseBtn}
                onClick={() => setHistoryTarget(null)}
              >
                <X size={16} />
              </button>
            </div>
            <div className={styles.modalBody}>
              <div className={styles.mobileMetric}>
                <div className={styles.cellSub}>
                  ISSN: {historyTarget.issn} · {historyTarget.frequency} · Vendor: {historyTarget.vendorName}
                </div>
              </div>
              <div className={styles.tableWrap}>
                <table className={styles.table}>
                  <thead>
                    <tr>
                      <th>#</th>
                      <th>Volume / Issue</th>
                      <th>Received Date</th>
                      <th>Condition</th>
                    </tr>
                  </thead>
                  <tbody>
                    {historyTarget.issues.length === 0 ? (
                      <tr>
                        <td colSpan={4} className={styles.emptyRow}>
                          No issues logged yet.
                        </td>
                      </tr>
                    ) : (
                      historyTarget.issues.map((iss, idx) => (
                        <tr key={iss.id}>
                          <td className={styles.tabNums}>{idx + 1}</td>
                          <td className={styles.cellPrimary}>{iss.issueLabel}</td>
                          <td className={styles.tabNums}>{formatShortDate(iss.receivedDate)}</td>
                          <td>
                            <span
                              className={getPillToneClass(
                                iss.condition === 'Good' ? 'green' : 'amber'
                              )}
                            >
                              {iss.condition}
                            </span>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
            <div className={styles.modalFooter}>
              <span className={styles.cellSub}>
                Subscription valid until {formatShortDate(historyTarget.endDate)}
              </span>
              <button
                type="button"
                className={`${styles.btn} ${styles.btnOutline}`}
                onClick={() => setHistoryTarget(null)}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {checkInTarget && (
        <div className={styles.backdrop} role="dialog" aria-modal="true">
          <form className={styles.modal} onSubmit={handleCheckIn}>
            <div className={styles.modalHeader}>
              <h3 className={styles.modalTitle}>Check-In Issue — {checkInTarget.title}</h3>
              <button
                type="button"
                className={styles.modalCloseBtn}
                onClick={() => setCheckInTarget(null)}
              >
                <X size={16} />
              </button>
            </div>
            <div className={styles.modalBody}>
              <div>
                <label className={styles.fieldLabel}>Volume / Issue Label</label>
                <input
                  className={styles.input}
                  value={issueLabel}
                  onChange={(e) => setIssueLabel(e.target.value)}
                  required
                />
              </div>
            </div>
            <div className={styles.modalFooter}>
              <span />
              <div className="d-flex gap-2">
                <button
                  type="button"
                  className={`${styles.btn} ${styles.btnOutline}`}
                  onClick={() => setCheckInTarget(null)}
                >
                  Cancel
                </button>
                <button type="submit" className={`${styles.btn} ${styles.btnPrimary}`}>
                  Log Arrival
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {showAddModal && (
        <div className={styles.backdrop} role="dialog" aria-modal="true">
          <form className={styles.modal} onSubmit={handleAdd}>
            <div className={styles.modalHeader}>
              <h3 className={styles.modalTitle}>Add Periodical Subscription</h3>
              <button
                type="button"
                className={styles.modalCloseBtn}
                onClick={() => setShowAddModal(false)}
              >
                <X size={16} />
              </button>
            </div>
            <div className={styles.modalBody}>
              <div className="row g-2">
                <div className="col-12">
                  <label className={styles.fieldLabel}>Journal / Magazine Title *</label>
                  <input
                    className={styles.input}
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    required
                  />
                </div>
                <div className="col-6">
                  <label className={styles.fieldLabel}>ISSN</label>
                  <input
                    className={styles.input}
                    value={issn}
                    onChange={(e) => setIssn(e.target.value)}
                  />
                </div>
                <div className="col-6">
                  <label className={styles.fieldLabel}>Frequency</label>
                  <select
                    className={styles.select}
                    value={frequency}
                    onChange={(e) => setFrequency(e.target.value as SerialFrequency)}
                  >
                    <option value="Daily">Daily</option>
                    <option value="Weekly">Weekly</option>
                    <option value="Monthly">Monthly</option>
                    <option value="Quarterly">Quarterly</option>
                  </select>
                </div>
                <div className="col-6">
                  <label className={styles.fieldLabel}>Publisher</label>
                  <input
                    className={styles.input}
                    value={publisher}
                    onChange={(e) => setPublisher(e.target.value)}
                  />
                </div>
                <div className="col-6">
                  <label className={styles.fieldLabel}>Subject / Category</label>
                  <input
                    className={styles.input}
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                  />
                </div>
                <div className="col-12">
                  <label className={styles.fieldLabel}>Annual Cost (₹)</label>
                  <input
                    type="number"
                    step="0.01"
                    className={styles.input}
                    value={cost}
                    onChange={(e) => setCost(e.target.value)}
                  />
                </div>
              </div>
            </div>
            <div className={styles.modalFooter}>
              <span />
              <div className="d-flex gap-2">
                <button
                  type="button"
                  className={`${styles.btn} ${styles.btnOutline}`}
                  onClick={() => setShowAddModal(false)}
                >
                  Cancel
                </button>
                <button type="submit" className={`${styles.btn} ${styles.btnPrimary}`}>
                  Save Subscription
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
