import { FormEvent, useEffect, useMemo, useState } from 'react';
import { BellRing, CalendarClock, Check, Plus, Search, X } from 'lucide-react';
import {
  addDaysISO,
  Book,
  formatShortDate,
  LibrarySettings,
  Member,
  Reservation,
  TODAY_ISO,
} from '../types';
import { getPillToneClass, GuideButton } from './ModuleShared';
import styles from './LibraryStyles.module.css';

interface ReservationsModuleProps {
  books: Book[];
  members: Member[];
  reservations: Reservation[];
  settings: LibrarySettings;
  initialBookId?: number;
  onInitialBookConsumed?: () => void;
  onPlaceHold: (bookId: number, memberId: number) => void;
  onMarkReady: (reservationId: number) => void;
  onFulfillToIssue: (reservation: Reservation) => void;
  onCancelHold: (reservationId: number) => void;
}

export function ReservationsModule({
  books,
  members,
  reservations,
  settings,
  initialBookId,
  onInitialBookConsumed,
  onPlaceHold,
  onMarkReady,
  onFulfillToIssue,
  onCancelHold,
}: ReservationsModuleProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'All' | Reservation['status']>('All');
  const [showNewModal, setShowNewModal] = useState(false);
  const [bookId, setBookId] = useState<number>(books[0]?.id ?? 0);
  const [memberId, setMemberId] = useState<number>(members[0]?.id ?? 0);

  useEffect(() => {
    if (!initialBookId) return;
    setBookId(initialBookId);
    setShowNewModal(true);
    onInitialBookConsumed?.();
  }, [initialBookId]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return reservations.filter((r) => {
      if (statusFilter !== 'All' && r.status !== statusFilter) return false;
      if (q) {
        const bk = books.find((b) => b.id === r.bookId);
        const mem = members.find((m) => m.id === r.memberId);
        const hit =
          r.holdNo.toLowerCase().includes(q) ||
          (bk?.title.toLowerCase().includes(q) ?? false) ||
          (mem?.name.toLowerCase().includes(q) ?? false) ||
          (mem?.cardNo.toLowerCase().includes(q) ?? false);
        if (!hit) return false;
      }
      return true;
    });
  }, [reservations, books, members, search, statusFilter]);

  const waitingCount = reservations.filter((r) => r.status === 'Waiting').length;
  const readyCount = reservations.filter((r) => r.status === 'Ready').length;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    try {
    await onPlaceHold(bookId, memberId);
    setShowNewModal(false);
    } catch { /* The controller displays the server error; retain this form. */ }
  };

  return (
    <div className={styles.modulePage}>
      <div className={styles.topHeaderRow}>
        <div className={styles.pageHeadingGroup}>
          <h1 className={styles.pageTitle}>Reservations &amp; Holds Queue</h1>
          <p className={styles.pageSub}>
            Manage book hold requests, pickup notifications, and direct hold-to-issue conversion
          </p>
        </div>
        <div className={styles.actionsWrap}>
          <button
            type="button"
            className={`${styles.btn} ${styles.btnAmber}`}
            onClick={() => setShowNewModal(true)}
          >
            <Plus size={15} />
            <span>Place Hold</span>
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
              placeholder="Search hold no., book title, or member..."
            />
          </div>
          <select
            className={styles.filterSelect}
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'All' | Reservation['status'])}
          >
            <option value="All">All Statuses</option>
            <option value="Waiting">Waiting</option>
            <option value="Ready">Ready for Pickup</option>
            <option value="Fulfilled">Fulfilled</option>
            <option value="Cancelled">Cancelled</option>
          </select>
        </div>
        <GuideButton
          title="Reservation Queue Guide"
          steps={[
            'Place Hold adds a member to the priority queue for any catalog title.',
            'Click Notify Ready when a returned copy is placed on the hold shelf.',
            `Ready holds stay reserved for ${settings.holdExpiryDays} days before expiry.`,
          ]}
        />
      </div>

      <div className={styles.summaryBar}>
        <span className={styles.summaryStrong}>{filtered.length} holds</span>
        <span className={styles.divider}>|</span>
        <span>
          Waiting in Queue: <span className={styles.summaryAmber}>{waitingCount}</span>
        </span>
        <span>
          Ready for Pickup: <span className={styles.summaryGreen}>{readyCount}</span>
        </span>
      </div>

      <div className={styles.tableCard}>
        <div className={`${styles.tableWrap} table-responsive d-none d-md-block`}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Hold #</th>
                <th>Book Title</th>
                <th>Requested By</th>
                <th>Dates</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className={styles.emptyRow}>
                    No reservations match your filter.
                  </td>
                </tr>
              ) : (
                filtered.map((res) => {
                  const bk = books.find((b) => b.id === res.bookId);
                  const mem = members.find((m) => m.id === res.memberId);
                  const avail = bk ? bk.copies.filter((c) => c.status === 'Available').length : 0;
                  const tone =
                    res.status === 'Ready'
                      ? 'green'
                      : res.status === 'Waiting'
                        ? 'amber'
                        : res.status === 'Fulfilled'
                          ? 'indigo'
                          : 'slate';
                  return (
                    <tr key={res.id}>
                      <td className={styles.tabNums}>
                        <div className={styles.cellPrimary}>{res.holdNo}</div>
                        <div className={styles.cellSub}>Priority #{res.priority}</div>
                      </td>
                      <td>
                        <div className={styles.cellPrimary}>{bk?.title ?? '—'}</div>
                        <div className={styles.cellSub}>
                          {avail} copy available · {bk?.rackShelf}
                        </div>
                      </td>
                      <td>
                        <div className={styles.cellPrimary}>{mem?.name ?? '—'}</div>
                        <div className={styles.cellSub}>
                          {mem?.cardNo} · {mem?.type}
                        </div>
                      </td>
                      <td className={styles.tabNums}>
                        <div>Req: {formatShortDate(res.requestedDate)}</div>
                        <div className={styles.cellSub}>Exp: {formatShortDate(res.expiryDate)}</div>
                      </td>
                      <td>
                        <span className={getPillToneClass(tone)}>{res.status}</span>
                      </td>
                      <td>
                        <div className="d-flex flex-wrap gap-1">
                          {res.status === 'Waiting' && (
                            <button
                              type="button"
                              className={`${styles.btn} ${styles.btnTintBlue} ${styles.btnSm}`}
                              onClick={() => { void Promise.resolve(onMarkReady(res.id)).catch(() => {}); }}
                            >
                              <BellRing size={12} />
                              <span>Notify Ready</span>
                            </button>
                          )}
                          {(res.status === 'Waiting' || res.status === 'Ready') && (
                            <>
                              <button
                                type="button"
                                className={`${styles.btn} ${styles.btnSuccess} ${styles.btnSm}`}
                                disabled={avail === 0}
                                onClick={() => { void Promise.resolve(onFulfillToIssue(res)).catch(() => {}); }}
                              >
                                <Check size={12} />
                                <span>Issue Now</span>
                              </button>
                              <button
                                type="button"
                                className={`${styles.btn} ${styles.btnDanger} ${styles.btnSm}`}
                                onClick={() => { void Promise.resolve(onCancelHold(res.id)).catch(() => {}); }}
                              >
                                Cancel
                              </button>
                            </>
                          )}
                        </div>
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
            <div className={styles.emptyRow}>No reservations match your filter.</div>
          ) : (
            filtered.map((res) => {
              const bk = books.find((b) => b.id === res.bookId);
              const mem = members.find((m) => m.id === res.memberId);
              const avail = bk ? bk.copies.filter((c) => c.status === 'Available').length : 0;
              const tone =
                res.status === 'Ready'
                  ? 'green'
                  : res.status === 'Waiting'
                    ? 'amber'
                    : res.status === 'Fulfilled'
                      ? 'indigo'
                      : 'slate';
              return (
                <div key={res.id} className={styles.mobileCard}>
                  <div className={styles.mobileCardHeader}>
                    <div>
                      <div className={styles.cellPrimary}>{bk?.title ?? '—'}</div>
                      <div className={styles.cellSub}>
                        {res.holdNo} · Priority #{res.priority}
                      </div>
                    </div>
                    <span className={getPillToneClass(tone)}>{res.status}</span>
                  </div>
                  <div className="row g-2">
                    <div className="col-6">
                      <div className={styles.mobileMetric}>
                        <span className={styles.mobileMetricLabel}>Member</span>
                        <span className={styles.mobileMetricVal}>{mem?.name ?? '—'}</span>
                      </div>
                    </div>
                    <div className="col-6">
                      <div className={styles.mobileMetric}>
                        <span className={styles.mobileMetricLabel}>Expires</span>
                        <span className={styles.mobileMetricVal}>
                          {formatShortDate(res.expiryDate)}
                        </span>
                      </div>
                    </div>
                  </div>
                  {(res.status === 'Waiting' || res.status === 'Ready') && (
                    <div className="d-flex justify-content-end flex-wrap gap-2">
                      {res.status === 'Waiting' && (
                        <button
                          type="button"
                          className={`${styles.btn} ${styles.btnOutline} ${styles.btnSm}`}
                          onClick={() => { void Promise.resolve(onMarkReady(res.id)).catch(() => {}); }}
                        >
                          Notify Ready
                        </button>
                      )}
                      <button
                        type="button"
                        className={`${styles.btn} ${styles.btnPrimary} ${styles.btnSm}`}
                        disabled={avail === 0}
                        onClick={() => { void Promise.resolve(onFulfillToIssue(res)).catch(() => {}); }}
                      >
                        Issue Now
                      </button>
                      <button
                        type="button"
                        className={`${styles.btn} ${styles.btnDanger} ${styles.btnSm}`}
                        onClick={() => { void Promise.resolve(onCancelHold(res.id)).catch(() => {}); }}
                      >
                        Cancel
                      </button>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>

      {showNewModal && (
        <div className={styles.backdrop} role="dialog" aria-modal="true">
          <form className={styles.modal} onSubmit={handleSubmit}>
            <div className={styles.modalHeader}>
              <h3 className={styles.modalTitle}>Place Book Hold / Reservation</h3>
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
                <label className={styles.fieldLabel}>Catalog Book</label>
                <select
                  className={styles.select}
                  value={bookId}
                  onChange={(e) => setBookId(Number(e.target.value))}
                >
                  {books
                    .filter((b) => !b.isReferenceOnly)
                    .map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.title} ({b.copies.filter((c) => c.status === 'Available').length} avail)
                      </option>
                    ))}
                </select>
              </div>
              <div>
                <label className={styles.fieldLabel}>Member</label>
                <select
                  className={styles.select}
                  value={memberId}
                  onChange={(e) => setMemberId(Number(e.target.value))}
                >
                  {members
                    .filter((m) => m.status === 'Active')
                    .map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.cardNo} · {m.name} ({m.type})
                      </option>
                    ))}
                </select>
              </div>
              <div className={styles.mobileMetric}>
                <CalendarClock size={13} style={{ marginRight: 6, verticalAlign: '-2px' }} />
                Hold Expiry Window: {formatShortDate(addDaysISO(TODAY_ISO, settings.holdExpiryDays))}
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
                  Place Hold
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
