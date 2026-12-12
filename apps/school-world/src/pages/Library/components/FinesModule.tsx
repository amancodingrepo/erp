import { printLibraryDocument } from './ModuleShared';
import { FormEvent, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Download,
  IndianRupee,
  Plus,
  Printer,
  QrCode,
  Receipt,
  Search,
  X,
} from 'lucide-react';
import {
  FineReason,
  FineRecord,
  FineStatus,
  formatINR,
  formatShortDate,
  LibrarySettings,
  Member,
  PaymentMode,
  TODAY_ISO,
} from '../types';
import { exportCsvFile, getPillToneClass, GuideButton } from './ModuleShared';
import { UpiQrModal } from './UpiQrModal';
import styles from './LibraryStyles.module.css';

interface FinesModuleProps {
  fines: FineRecord[];
  members: Member[];
  settings?: LibrarySettings;
  canCollectFines?: boolean;
  canWaiveFine?: boolean;
  activeSchoolId?: string;
  onReplaceServerState?: (state: unknown) => void;
  onCollectPayment: (fineId: number, mode: PaymentMode) => Promise<unknown>;
  onWaiveFine: (fineId: number) => void;
  onAddManualFine: (fine: Omit<FineRecord, 'id' | 'fineNo'>) => void;
  onNotify: (msg: string) => void;
}

export function FinesModule({
  fines,
  members,
  settings,
  canCollectFines = false,
  canWaiveFine = false,
  activeSchoolId,
  onReplaceServerState,
  onCollectPayment,
  onWaiveFine,
  onAddManualFine,
  onNotify,
}: FinesModuleProps) {
  const [search, setSearch] = useState('');
  const [statusTab, setStatusTab] = useState<'All' | FineStatus>('All');
  const [reasonFilter, setReasonFilter] = useState<'All' | FineReason>('All');
  const [collectTarget, setCollectTarget] = useState<FineRecord | null>(null);
  const [upiQrTarget, setUpiQrTarget] = useState<FineRecord | null>(null);
  const liveUpiFine = fines.find(fine=>fine.id===upiQrTarget?.id && fine.status==='Unpaid') ?? null;
  const [receiptTarget, setReceiptTarget] = useState<FineRecord | null>(null);
  const [payMode, setPayMode] = useState<PaymentMode>('UPI');
  const [showNewModal, setShowNewModal] = useState(false);

  const [newMemberId, setNewMemberId] = useState<number>(members[0]?.id ?? 0);
  const [newReason, setNewReason] = useState<FineReason>('Damaged Book');
  const [newAmount, setNewAmount] = useState('');
  const [newBookTitle, setNewBookTitle] = useState('');
  const [newNotes, setNewNotes] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return fines.filter((f) => {
      if (statusTab !== 'All' && f.status !== statusTab) return false;
      if (reasonFilter !== 'All' && f.reason !== reasonFilter) return false;
      if (q) {
        const m = members.find((mem) => mem.id === f.memberId);
        const hit =
          f.fineNo.toLowerCase().includes(q) ||
          (f.receiptNo?.toLowerCase().includes(q) ?? false) ||
          (f.bookTitle?.toLowerCase().includes(q) ?? false) ||
          (m?.name.toLowerCase().includes(q) ?? false) ||
          (m?.cardNo.toLowerCase().includes(q) ?? false);
        if (!hit) return false;
      }
      return true;
    });
  }, [fines, members, search, statusTab, reasonFilter]);

  const totals = useMemo(() => {
    const unpaid = fines.filter((f) => f.status === 'Unpaid').reduce((s, f) => s + f.amount, 0);
    const paid = fines.filter((f) => f.status === 'Paid').reduce((s, f) => s + f.amount, 0);
    const waived = fines.filter((f) => f.status === 'Waived').reduce((s, f) => s + f.amount, 0);
    return { unpaid, paid, waived };
  }, [fines]);

  const handleConfirmCollect = async (e: FormEvent) => {
    e.preventDefault();
    try {
    if (!collectTarget) return;
    if(!canCollectFines)throw new Error('Your School World role cannot collect fines.');
    await onCollectPayment(collectTarget.id, payMode);
    setCollectTarget(null);
    } catch { /* The controller displays the server error; retain this form. */ }
  };

  const handleAddFine = async (e: FormEvent) => {
    e.preventDefault();
    try {
    const amt = Number(newAmount);
    if (!newAmount.trim() || !Number.isFinite(amt) || amt <= 0) return;
    await onAddManualFine({
      memberId: newMemberId,
      reason: newReason,
      amount: amt,
      bookTitle: newBookTitle.trim() || undefined,
      createdDate: TODAY_ISO,
      status: 'Unpaid',
      notes: newNotes.trim() || undefined,
    });
    setShowNewModal(false);
    setNewBookTitle('');
    setNewNotes('');
    } catch { /* The controller displays the server error; retain this form. */ }
  };

  const receiptMember = receiptTarget
    ? members.find((m) => m.id === receiptTarget.memberId) ?? null
    : null;

  return (
    <div className={styles.modulePage}>
      <div className={styles.topHeaderRow}>
        <div className={styles.pageHeadingGroup}>
          <h1 className={styles.pageTitle}>Fines &amp; Fee Collection</h1>
          <p className={styles.pageSub}>
            Overdue penalties, damaged/lost book charges, official payment receipts, and fee waivers
          </p>
        </div>
        <div className={styles.actionsWrap}>
          <button
            type="button"
            className={`${styles.btn} ${styles.btnTintEmerald}`}
            onClick={() => {
              exportCsvFile(
                'library-fines-ledger.csv',
                ['Fine No', 'Member', 'Reason', 'Book', 'Amount', 'Status', 'Paid Date', 'Receipt'],
                filtered.map((f) => [
                  f.fineNo,
                  members.find((m) => m.id === f.memberId)?.name ?? '',
                  f.reason,
                  f.bookTitle ?? '',
                  f.amount,
                  f.status,
                  f.paidDate ?? '',
                  f.receiptNo ?? '',
                ])
              );
              onNotify('Exported Fines Ledger CSV');
            }}
          >
            <Download size={14} />
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            className={`${styles.btn} ${styles.btnAmber}`}
            onClick={() => setShowNewModal(true)}
          >
            <Plus size={15} />
            <span>Add Penalty</span>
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
              placeholder="Search fine no., receipt #, member name, card, or book..."
            />
          </div>
          <select
            className={styles.filterSelect}
            value={reasonFilter}
            onChange={(e) => setReasonFilter(e.target.value as 'All' | FineReason)}
          >
            <option value="All">All Reasons</option>
            <option value="Late Return">Late Return</option>
            <option value="Damaged Book">Damaged Book</option>
            <option value="Lost Book">Lost Book</option>
            <option value="Card Replacement">Card Replacement</option>
            <option value="Other">Other</option>
          </select>
        </div>
        <GuideButton
          title="Fine Collection Guide"
          steps={[
            'Late return and lost book fines are automatically posted when returns are processed.',
            'Click Collect to record Cash, UPI, Card, or Payroll fee recovery with a Receipt No.',
            'Click Receipt on paid rows to view or print an official payment receipt.',
          ]}
        />
      </div>

      <div className={styles.summaryBar}>
        <span className={styles.summaryStrong}>{filtered.length} fine records</span>
        <span className={styles.divider}>|</span>
        <span>
          Unpaid Due: <span className={styles.summaryCrimson}>{formatINR(totals.unpaid)}</span>
        </span>
        <span>
          Collected: <span className={styles.summaryGreen}>{formatINR(totals.paid)}</span>
        </span>
        <span>
          Waived: <span className={styles.summaryNavy}>{formatINR(totals.waived)}</span>
        </span>
      </div>

      <div className={styles.tableCard}>
        <div className={styles.viewToggleBar}>
          <div className={styles.segmented}>
            {(['All', 'Unpaid', 'Paid', 'Waived'] as const).map((t) => (
              <button
                key={t}
                type="button"
                className={`${styles.tabBtn} ${statusTab === t ? styles.tabBtnActive : ''}`}
                onClick={() => setStatusTab(t)}
              >
                {t}
              </button>
            ))}
          </div>
        </div>

        <div className={`${styles.tableWrap} table-responsive d-none d-md-block`}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Fine #</th>
                <th>Member</th>
                <th>Reason &amp; Reference</th>
                <th>Created</th>
                <th className={styles.numRight}>Amount</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className={styles.emptyRow}>
                    No fine records found.
                  </td>
                </tr>
              ) : (
                filtered.map((f) => {
                  const m = members.find((mem) => mem.id === f.memberId);
                  const tone =
                    f.status === 'Paid' ? 'green' : f.status === 'Unpaid' ? 'red' : 'slate';
                  return (
                    <tr key={f.id}>
                      <td className={styles.tabNums}>
                        <div className={styles.cellPrimary}>{f.fineNo}</div>
                        {f.receiptNo && <div className={styles.cellSub}>{f.receiptNo}</div>}
                      </td>
                      <td>
                        <div className={styles.cellPrimary}>{m?.name ?? '—'}</div>
                        <div className={styles.cellSub}>
                          {m?.cardNo} · {m?.type}
                        </div>
                      </td>
                      <td>
                        <div className={styles.cellPrimary}>
                          {f.reason}
                          {f.overdueDays ? ` (${f.overdueDays} days)` : ''}
                        </div>
                        <div className={styles.cellSub}>
                          {f.bookTitle || f.notes || 'Library counter entry'}
                        </div>
                      </td>
                      <td className={styles.tabNums}>{formatShortDate(f.createdDate)}</td>
                      <td className={`${styles.numRight} ${styles.tabNums} ${styles.cellPrimary}`}>
                        {formatINR(f.amount)}
                      </td>
                      <td>
                        <span className={getPillToneClass(tone)}>{f.status}</span>
                        {f.paymentMode && (
                          <div className={styles.cellSub}>{f.paymentMode}</div>
                        )}
                      </td>
                      <td>
                        {f.status === 'Unpaid' ? (
                          <div className="d-flex flex-wrap gap-1">
                            <button
                              type="button"
                              className={`${styles.btn} ${styles.btnSuccess} ${styles.btnSm}`}
                              disabled={!canCollectFines}
                              onClick={() => {
                                setCollectTarget(f);
                                setPayMode('UPI');
                              }}
                            >
                              <IndianRupee size={12} />
                              <span>Collect</span>
                            </button>
                            {settings?.upiConfig?.enabled !== false && (
                              <button
                                type="button"
                                className={`${styles.btn} ${styles.btnTintBlue} ${styles.btnSm}`}
                                disabled={!canCollectFines}
                                onClick={() => setUpiQrTarget(f)}
                              >
                                <QrCode size={12} />
                                <span>UPI QR</span>
                              </button>
                            )}
                            <button
                              type="button"
                              className={`${styles.btn} ${styles.btnTintAmber} ${styles.btnSm}`}
                              disabled={!canWaiveFine}
                              onClick={() => { void Promise.resolve(onWaiveFine(f.id)).catch(() => {}); }}
                            >
                              Waive
                            </button>
                          </div>
                        ) : f.status === 'Paid' ? (
                          <button
                            type="button"
                            className={`${styles.btn} ${styles.btnTintViolet} ${styles.btnSm}`}
                            onClick={() => setReceiptTarget(f)}
                          >
                            <Receipt size={12} />
                            <span>Receipt</span>
                          </button>
                        ) : (
                          <span className={styles.cellSub}>
                            <CheckCircle2 size={13} style={{ verticalAlign: '-2px', marginRight: 4 }} />
                            Waived
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <div className={`${styles.mobileList} d-block d-md-none`}>
          {filtered.length === 0 ? (
            <div className={styles.emptyRow}>No fine records found.</div>
          ) : (
            filtered.map((f) => {
              const m = members.find((mem) => mem.id === f.memberId);
              const tone =
                f.status === 'Paid' ? 'green' : f.status === 'Unpaid' ? 'red' : 'slate';
              return (
                <div key={f.id} className={styles.mobileCard}>
                  <div className={styles.mobileCardHeader}>
                    <div>
                      <div className={styles.cellPrimary}>{m?.name ?? '—'}</div>
                      <div className={styles.cellSub}>
                        {f.fineNo} · {f.reason}
                      </div>
                    </div>
                    <span className={getPillToneClass(tone)}>{f.status}</span>
                  </div>
                  <div className="row g-2">
                    <div className="col-6">
                      <div className={styles.mobileMetric}>
                        <span className={styles.mobileMetricLabel}>Amount</span>
                        <span className={styles.mobileMetricVal}>{formatINR(f.amount)}</span>
                      </div>
                    </div>
                    <div className="col-6">
                      <div className={styles.mobileMetric}>
                        <span className={styles.mobileMetricLabel}>Created</span>
                        <span className={styles.mobileMetricVal}>
                          {formatShortDate(f.createdDate)}
                        </span>
                      </div>
                    </div>
                  </div>
                  <div className="d-flex justify-content-end gap-2">
                    {f.status === 'Unpaid' && (
                      <>
                        <button
                          type="button"
                          className={`${styles.btn} ${styles.btnOutline} ${styles.btnSm}`}
                          disabled={!canWaiveFine}
                          onClick={() => { void Promise.resolve(onWaiveFine(f.id)).catch(() => {}); }}
                        >
                          Waive
                        </button>
                        <button
                          type="button"
                          className={`${styles.btn} ${styles.btnPrimary} ${styles.btnSm}`}
                          disabled={!canCollectFines}
                          onClick={() => {
                            setCollectTarget(f);
                            setPayMode('UPI');
                          }}
                        >
                          Collect
                        </button>
                      </>
                    )}
                    {f.status === 'Paid' && (
                      <button
                        type="button"
                        className={`${styles.btn} ${styles.btnOutline} ${styles.btnSm}`}
                        onClick={() => setReceiptTarget(f)}
                      >
                        Receipt
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {collectTarget && (
        <div className={styles.backdrop} role="dialog" aria-modal="true">
          <form className={styles.modal} onSubmit={handleConfirmCollect}>
            <div className={styles.modalHeader}>
              <h3 className={styles.modalTitle}>Collect Fine — {collectTarget.fineNo}</h3>
              <button
                type="button"
                className={styles.modalCloseBtn}
                onClick={() => setCollectTarget(null)}
              >
                <X size={16} />
              </button>
            </div>
            <div className={styles.modalBody}>
              <div className={styles.mobileMetric}>
                <div className="d-flex justify-content-between">
                  <span>{members.find((m) => m.id === collectTarget.memberId)?.name}</span>
                  <strong>{formatINR(collectTarget.amount)}</strong>
                </div>
                <div className={styles.cellSub}>{collectTarget.reason}</div>
              </div>
              <div>
                <label className={styles.fieldLabel}>Payment Mode</label>
                <select
                  className={styles.select}
                  value={payMode}
                  onChange={(e) => setPayMode(e.target.value as PaymentMode)}
                >
                  <option value="UPI">UPI / QR</option>
                  <option value="Cash">Cash Counter</option>
                  <option value="Card">Debit / Credit Card</option>
                  <option value="Payroll / Fee">Payroll / Semester Fee Deduction</option>
                </select>
              </div>
              {payMode === 'UPI' && settings?.upiConfig?.enabled !== false && (
                <div>
                  <button
                    type="button"
                    className={`${styles.btn} ${styles.btnTintBlue} ${styles.btnSm}`}
                    disabled={!canCollectFines}
                    onClick={() => {
                      const t = collectTarget;
                      setCollectTarget(null);
                      setUpiQrTarget(t);
                    }}
                  >
                    <QrCode size={13} />
                    <span>Show Scannable UPI QR Code ({settings?.upiConfig?.upiVpa || 'UPI'})</span>
                  </button>
                </div>
              )}
            </div>
            <div className={styles.modalFooter}>
              <span className={styles.cellSub}>Auto-generates official receipt number</span>
              <div className="d-flex gap-2">
                <button
                  type="button"
                  className={`${styles.btn} ${styles.btnOutline}`}
                  onClick={() => setCollectTarget(null)}
                >
                  Cancel
                </button>
                <button type="submit" className={`${styles.btn} ${styles.btnPrimary}`}>
                  Confirm Payment
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {receiptTarget && (
        <div className={styles.backdrop} role="dialog" aria-modal="true">
          <div className={styles.modal}>
            <div className={styles.modalHeader}>
              <h3 className={styles.modalTitle}>
                Official Fee Receipt — {receiptTarget.receiptNo || receiptTarget.fineNo}
              </h3>
              <button
                type="button"
                className={styles.modalCloseBtn}
                onClick={() => setReceiptTarget(null)}
              >
                <X size={16} />
              </button>
            </div>
            <div className={styles.modalBody}>
              <div
                style={{
                  border: '1px dashed #cbd5e1',
                  borderRadius: 8,
                  padding: 14,
                  backgroundColor: '#f8fafc',
                }}
              >
                <div className="d-flex justify-content-between align-items-start mb-2">
                  <div>
                    <div className={styles.cellPrimary} style={{ fontSize: 15, color: '#1e2978' }}>
                      School World Central Library
                    </div>
                    <div className={styles.cellSub}>Fee &amp; Penalty Payment Receipt</div>
                  </div>
                  <span className={getPillToneClass('green')}>PAID</span>
                </div>

                <div className={styles.kvRow}>
                  <span className={styles.kvKey}>Receipt No.</span>
                  <span className={`${styles.kvVal} ${styles.tabNums}`}>
                    {receiptTarget.receiptNo || '—'}
                  </span>
                </div>
                <div className={styles.kvRow}>
                  <span className={styles.kvKey}>Fine Reference</span>
                  <span className={`${styles.kvVal} ${styles.tabNums}`}>{receiptTarget.fineNo}</span>
                </div>
                <div className={styles.kvRow}>
                  <span className={styles.kvKey}>Member</span>
                  <span className={styles.kvVal}>
                    {receiptMember?.name ?? '—'} ({receiptMember?.cardNo})
                  </span>
                </div>
                <div className={styles.kvRow}>
                  <span className={styles.kvKey}>Penalty Reason</span>
                  <span className={styles.kvVal}>{receiptTarget.reason}</span>
                </div>
                {receiptTarget.bookTitle && (
                  <div className={styles.kvRow}>
                    <span className={styles.kvKey}>Book Title</span>
                    <span className={styles.kvVal}>{receiptTarget.bookTitle}</span>
                  </div>
                )}
                <div className={styles.kvRow}>
                  <span className={styles.kvKey}>Payment Mode</span>
                  <span className={styles.kvVal}>{receiptTarget.paymentMode || '—'}</span>
                </div>
                <div className={styles.kvRow}>
                  <span className={styles.kvKey}>Payment Date</span>
                  <span className={`${styles.kvVal} ${styles.tabNums}`}>
                    {formatShortDate(receiptTarget.paidDate || receiptTarget.createdDate)}
                  </span>
                </div>
                <div className={styles.kvRow}>
                  <span className={styles.kvKey} style={{ fontWeight: 700, color: '#0f172a' }}>
                    Amount Received
                  </span>
                  <span
                    className={`${styles.kvVal} ${styles.tabNums}`}
                    style={{ fontSize: 15, fontWeight: 700, color: '#065f46' }}
                  >
                    {formatINR(receiptTarget.amount)}
                  </span>
                </div>
              </div>
            </div>
            <div className={styles.modalFooter}>
              <span className={styles.cellSub}>Authorized Library Accounts Desk</span>
              <div className="d-flex gap-2">
                <button
                  type="button"
                  className={`${styles.btn} ${styles.btnOutline}`}
                  onClick={() => setReceiptTarget(null)}
                >
                  Close
                </button>
                <button
                  type="button"
                  className={`${styles.btn} ${styles.btnPrimary}`}
                  onClick={(e) => {
                    onNotify(`Printing receipt ${receiptTarget.receiptNo || receiptTarget.fineNo}...`);
                    printLibraryDocument(e.currentTarget);
                  }}
                >
                  <Printer size={14} />
                  <span>Print Receipt</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {showNewModal && (
        <div className={styles.backdrop} role="dialog" aria-modal="true">
          <form className={styles.modal} onSubmit={handleAddFine}>
            <div className={styles.modalHeader}>
              <h3 className={styles.modalTitle}>Post Manual Penalty / Fee</h3>
              <button
                type="button"
                className={styles.modalCloseBtn}
                onClick={() => setShowNewModal(false)}
              >
                <X size={16} />
              </button>
            </div>
            <div className={styles.modalBody}>
              <div>
                <label className={styles.fieldLabel}>Member</label>
                <select
                  className={styles.select}
                  value={newMemberId}
                  onChange={(e) => setNewMemberId(Number(e.target.value))}
                >
                  {members.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.cardNo} · {m.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="row g-2">
                <div className="col-6">
                  <label className={styles.fieldLabel}>Reason</label>
                  <select
                    className={styles.select}
                    value={newReason}
                    onChange={(e) => setNewReason(e.target.value as FineReason)}
                  >
                    <option value="Damaged Book">Damaged Book</option>
                    <option value="Lost Book">Lost Book</option>
                    <option value="Card Replacement">Card Replacement</option>
                    <option value="Late Return">Late Return</option>
                    <option value="Other">Other</option>
                  </select>
                </div>
                <div className="col-6">
                  <label className={styles.fieldLabel}>Amount (₹)</label>
                  <input
                    type="number"
                    step="0.01"
                    min={1}
                    className={styles.input}
                    value={newAmount}
                    onChange={(e) => setNewAmount(e.target.value)}
                  />
                </div>
              </div>
              <div>
                <label className={styles.fieldLabel}>Book Title (Optional)</label>
                <input
                  className={styles.input}
                  value={newBookTitle}
                  onChange={(e) => setNewBookTitle(e.target.value)}
                />
              </div>
              <div>
                <label className={styles.fieldLabel}>Notes</label>
                <input
                  className={styles.input}
                  value={newNotes}
                  onChange={(e) => setNewNotes(e.target.value)}
                />
              </div>
            </div>
            <div className={styles.modalFooter}>
              <span />
              <div className="d-flex gap-2">
                <button
                  type="button"
                  className={`${styles.btn} ${styles.btnOutline}`}
                  onClick={() => setShowNewModal(false)}
                >
                  Cancel
                </button>
                <button type="submit" className={`${styles.btn} ${styles.btnPrimary}`}>
                  Post Fine
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {liveUpiFine && (
        <UpiQrModal
          open={Boolean(liveUpiFine)}
          onClose={() => setUpiQrTarget(null)}
          amount={liveUpiFine.amount}
          memberName={members.find((m) => m.id === liveUpiFine.memberId)?.name ?? ''}
          referenceLabel={liveUpiFine.fineNo}
          upiConfig={settings?.upiConfig}
          fineId={liveUpiFine.id}
          activeSchoolId={activeSchoolId}
          existingPaymentLinkUrl={liveUpiFine.paymentLinkUrl}
          onStateUpdated={onReplaceServerState}
          onNotify={onNotify}
          onMarkPaidViaUpi={async () => {
            if(!canCollectFines)throw new Error('Your School World role cannot collect fines.');
            await onCollectPayment(liveUpiFine.id, 'UPI');
            setUpiQrTarget(null);
          }}
        />
      )}
    </div>
  );
}
