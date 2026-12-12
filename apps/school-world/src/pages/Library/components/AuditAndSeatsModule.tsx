import { FormEvent, useState } from 'react';
import {
  Armchair,
  Barcode,
  Camera,
  CheckCircle2,
  ClipboardCheck,
  Download,
  PlugZap,
  Plus,
  Search,
  Wrench,
  X,
} from 'lucide-react';
import {
  AuditItemStatus,
  Book,
  LibraryRack,
  LibraryShelf,
  Member,
  ReadingSeat,
  SeatZone,
  StockAuditSession,
  formatShortDate,
} from '../types';
import { exportCsvFile, getPillToneClass, GuideButton } from './ModuleShared';
import {CameraScannerModal} from './CameraScannerModal';
import styles from './LibraryStyles.module.css';

interface StockAuditModuleProps {
  sessions: StockAuditSession[];
  books?: Book[];
  racks?: LibraryRack[];
  shelves?: LibraryShelf[];
  onStartAuditSession: (title: string, section: string) => void;
  onUpdateAuditItem: (sessionId: number, accessionNo: string, status: AuditItemStatus) => void;
  onCompleteAudit: (sessionId: number) => void;
}

export function StockAuditModule({
  sessions,
  books = [],
  racks = [],
  shelves = [],
  onStartAuditSession,
  onUpdateAuditItem,
  onCompleteAudit,
}: StockAuditModuleProps) {
  const [selectedId, setSelectedId] = useState<number>(sessions[0]?.id ?? 0);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'All' | AuditItemStatus>('All');
  const [rackFilter, setRackFilter] = useState('All');
  const [scanInput, setScanInput] = useState('');
  const [showCameraScan, setShowCameraScan] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [title, setTitle] = useState('');
  const [section, setSection] = useState('All Sections');

  const activeSession = sessions.find((s) => s.id === selectedId) || sessions[0];
  const filteredItems = activeSession
    ? activeSession.items.filter((i) => {
        if (statusFilter !== 'All' && i.auditStatus !== statusFilter) return false;
        if (rackFilter !== 'All') {
          const loc = i.rackLocation.toLowerCase();
          const rf = rackFilter.toLowerCase();
          if (!loc.startsWith(rf) && loc !== rf) return false;
        }
        const q = search.trim().toLowerCase();
        if (!q) return true;
        return (
          i.accessionNo.toLowerCase().includes(q) ||
          i.bookTitle.toLowerCase().includes(q) ||
          i.rackLocation.toLowerCase().includes(q)
        );
      })
    : [];

  const verifiedCount = activeSession
    ? activeSession.items.filter((i) => i.auditStatus === 'Verified').length
    : 0;
  const missingCount = activeSession
    ? activeSession.items.filter((i) => i.auditStatus === 'Missing').length
    : 0;
  const damagedCount = activeSession
    ? activeSession.items.filter((i) => i.auditStatus === 'Damaged').length
    : 0;
  const pendingCount = activeSession
    ? activeSession.items.filter((i) => i.auditStatus === 'Pending').length
    : 0;

  const handleStart = async (e: FormEvent) => {
    e.preventDefault();
    try {
    if (!title.trim()) return;
    await onStartAuditSession(title.trim(), section.trim() || 'All Stacks');
    setShowNew(false);
    setTitle('');
    } catch { /* The controller displays the server error; retain this form. */ }
  };

  const resolveAuditScanMatch = (rawCode: string) => {
    if (!activeSession) return undefined;
    const norm = rawCode.trim().toUpperCase();
    const direct = activeSession.items.find((i) => i.accessionNo.toUpperCase() === norm);
    if (direct) return direct;
    // Also match via book barcode or rfidUid
    for (const book of books) {
      const matchedCopy = book.copies.find(
        (c) =>
          c.accessionNo.toUpperCase() === norm ||
          c.barcode.toUpperCase() === norm ||
          (c.rfidUid && c.rfidUid.toUpperCase() === norm)
      );
      if (matchedCopy) {
        const hit = activeSession.items.find(
          (i) => i.accessionNo.toUpperCase() === matchedCopy.accessionNo.toUpperCase()
        );
        if (hit) return hit;
      }
    }
    return undefined;
  };

  const handleQuickScan = async (e: FormEvent) => {
    e.preventDefault();
    try {
    if (!activeSession || !scanInput.trim()) return;
    const match = resolveAuditScanMatch(scanInput);
    if (match) {
      await onUpdateAuditItem(activeSession.id, match.accessionNo, 'Verified');
      setScanInput('');
    }    } catch { /* The controller displays the server error; retain this form. */ }
  };

  return (
    <div className={styles.modulePage}>
      <div className={styles.topHeaderRow}>
        <div className={styles.pageHeadingGroup}>
          <h1 className={styles.pageTitle}>Stock Audit &amp; Shelf Verification</h1>
          <p className={styles.pageSub}>
            Physical barcode verification, missing/damaged reconciliation, and binding queue
          </p>
        </div>
        <div className={styles.actionsWrap}>
          {activeSession && (
            <button
              type="button"
              className={`${styles.btn} ${styles.btnOutline}`}
              onClick={() =>
                exportCsvFile(
                  `${activeSession.auditCode}-verification.csv`,
                  ['Accession No', 'Book Title', 'Rack Location', 'Expected Status', 'Audit Status', 'Checked At'],
                  activeSession.items.map((it) => [
                    it.accessionNo,
                    it.bookTitle,
                    it.rackLocation,
                    it.expectedStatus,
                    it.auditStatus,
                    it.checkedAt ?? '',
                  ])
                )
              }
            >
              <Download size={14} />
              <span>Export CSV</span>
            </button>
          )}
          {activeSession && activeSession.status === 'In Progress' && (
            <button
              type="button"
              className={`${styles.btn} ${styles.btnOutline}`}
              onClick={() => { void Promise.resolve(onCompleteAudit(activeSession.id)).catch(() => {}); }}
            >
              <CheckCircle2 size={14} />
              <span>Finalize Audit</span>
            </button>
          )}
          <button
            type="button"
            className={`${styles.btn} ${styles.btnPrimary}`}
            onClick={() => setShowNew(true)}
          >
            <Plus size={15} />
            <span>Start Audit Session</span>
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
              placeholder="Search accession no., title, or rack location..."
            />
          </div>
          <select
            className={styles.filterSelect}
            value={activeSession?.id ?? ''}
            onChange={(e) => setSelectedId(Number(e.target.value))}
          >
            {sessions.map((s) => (
              <option key={s.id} value={s.id}>
                {s.auditCode} · {s.title} ({s.status})
              </option>
            ))}
          </select>
          <select
            className={styles.filterSelect}
            value={rackFilter}
            onChange={(e) => setRackFilter(e.target.value)}
            aria-label="Filter by rack"
          >
            <option value="All">All Racks &amp; Shelves</option>
            {racks.map((r) => (
              <option key={r.id} value={r.rackCode}>
                Rack: {r.rackCode}
              </option>
            ))}
          </select>
          <select
            className={styles.filterSelect}
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'All' | AuditItemStatus)}
          >
            <option value="All">All Statuses</option>
            <option value="Pending">Pending ({pendingCount})</option>
            <option value="Verified">Verified ({verifiedCount})</option>
            <option value="Missing">Missing ({missingCount})</option>
            <option value="Damaged">Damaged ({damagedCount})</option>
          </select>
        </div>
        <GuideButton
          title="Stock Audit Guide"
          steps={[
            'Type or scan an Accession No. (e.g. ACC-1001) in the scanner box to verify immediately.',
            'Click Missing or Damaged on shelf exceptions, then Export CSV or Finalize Audit.',
          ]}
        />
      </div>

      {activeSession && (
        <>
          {activeSession.status === 'In Progress' && (
            <form className={styles.cardBox} onSubmit={handleQuickScan}>
              <div className={styles.cardBoxBody}>
                <div className="row g-2 align-items-center">
                  <div className="col-12 col-md-8">
                    <div className={styles.searchWrap} style={{ height: 32 }}>
                      <Barcode className={styles.searchIcon} />
                      <input
                        className={styles.searchInput}
                        style={{ height: 32 }}
                        value={scanInput}
                        onChange={(e) => setScanInput(e.target.value)}
                        placeholder="Quick Barcode / RFID / Accession Verify (e.g. ACC-1002 or RF-BK-1001 + Enter)..."
                      />
                    </div>
                  </div>
                  <div className="col-12 col-md-4 d-flex gap-2 justify-content-md-end">
                    <button
                      type="button"
                      className={`${styles.btn} ${styles.btnOutline}`}
                      onClick={() => setShowCameraScan(true)}
                    >
                      <Camera size={14} />
                      <span>Camera Scan</span>
                    </button>
                    <button type="submit" className={`${styles.btn} ${styles.btnPrimary}`}>
                      <CheckCircle2 size={14} />
                      <span>Verify Scanned Copy</span>
                    </button>
                  </div>
                </div>
              </div>
            </form>
          )}

          <div className={styles.summaryBar}>
            <span className={styles.summaryStrong}>
              <ClipboardCheck size={13} style={{ verticalAlign: '-2px', marginRight: 5 }} />
              {activeSession.auditCode}
            </span>
            <span>Started {formatShortDate(activeSession.startedDate)}</span>
            <span className={styles.divider}>|</span>
            <span>
              Pending: <span className={styles.summaryNavy}>{pendingCount}</span>
            </span>
            <span>
              Verified: <span className={styles.summaryGreen}>{verifiedCount}</span>
            </span>
            <span>
              Missing: <span className={styles.summaryCrimson}>{missingCount}</span>
            </span>
            <span>
              Damaged: <span className={styles.summaryAmber}>{damagedCount}</span>
            </span>
          </div>

          <div className={styles.tableCard}>
            <div className={styles.tableWrap}>
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th>Accession No.</th>
                    <th>Book Title</th>
                    <th>Rack Shelf</th>
                    <th>Expected State</th>
                    <th>Audit Status</th>
                    <th>Mark Shelf Check</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredItems.map((item) => {
                    const tone =
                      item.auditStatus === 'Verified'
                        ? 'green'
                        : item.auditStatus === 'Missing'
                          ? 'red'
                          : item.auditStatus === 'Damaged'
                            ? 'amber'
                            : 'slate';
                    return (
                      <tr key={item.accessionNo}>
                        <td className={`${styles.cellPrimary} ${styles.tabNums}`}>
                          {item.accessionNo}
                        </td>
                        <td className={styles.cellPrimary}>{item.bookTitle}</td>
                        <td>{item.rackLocation}</td>
                        <td>{item.expectedStatus}</td>
                        <td>
                          <span className={getPillToneClass(tone)}>{item.auditStatus}</span>
                        </td>
                        <td>
                          <div className="d-flex flex-wrap gap-1">
                            {(['Verified', 'Missing', 'Damaged'] as AuditItemStatus[]).map(
                              (st) => (
                                <button
                                  key={st}
                                  type="button"
                                  disabled={activeSession.status === 'Completed'}
                                  className={`${styles.btn} ${
                                    item.auditStatus === st ? styles.btnPrimary : styles.btnOutline
                                  } ${styles.btnSm}`}
                                  onClick={() =>
                                    onUpdateAuditItem(activeSession.id, item.accessionNo, st)
                                  }
                                >
                                  {st}
                                </button>
                              )
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {showCameraScan && activeSession && (
        <CameraScannerModal
          title="Audit Copy Camera / Barcode Scan"
          onDetected={async (code) => {
            const norm = code.trim().toUpperCase();
            setScanInput(norm);
            const match = resolveAuditScanMatch(norm);
            try {
              if (match) {
                await onUpdateAuditItem(activeSession.id, match.accessionNo, 'Verified');
                setScanInput('');
              }
              setShowCameraScan(false);
            } catch { setShowCameraScan(false); /* Keep scanned input for retry; controller reports error. */ }
          }}
          onClose={() => setShowCameraScan(false)}
        />
      )}

      {showNew && (
        <div className={styles.backdrop} role="dialog" aria-modal="true">
          <form className={styles.modal} onSubmit={handleStart}>
            <div className={styles.modalHeader}>
              <h3 className={styles.modalTitle}>Start New Stock Audit</h3>
              <button
                type="button"
                className={styles.modalCloseBtn}
                onClick={() => setShowNew(false)}
              >
                <X size={16} />
              </button>
            </div>
            <div className={styles.modalBody}>
              <div>
                <label className={styles.fieldLabel}>Audit Session Title *</label>
                <input
                  className={styles.input}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Full Library Year-End Verification"
                  required
                />
              </div>
              <div>
                <label className={styles.fieldLabel}>Target Stack / Rack / Shelf</label>
                {racks.length > 0 || shelves.length > 0 ? (
                  <select
                    className={styles.select}
                    value={section}
                    onChange={(e) => setSection(e.target.value)}
                  >
                    <option value="All Sections">All Sections (Full Library Catalog)</option>
                    {racks.map((r) => (
                      <option key={`ar-${r.id}`} value={r.rackCode}>
                        Rack: {r.rackCode} — {r.rackName}
                      </option>
                    ))}
                    {shelves.map((s) => (
                      <option key={`as-${s.id}`} value={s.shelfCode}>
                        Shelf: {s.shelfCode}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    className={styles.input}
                    value={section}
                    onChange={(e) => setSection(e.target.value)}
                  />
                )}
              </div>
            </div>
            <div className={styles.modalFooter}>
              <span className={styles.cellSub}>Imports all catalog copies as Pending</span>
              <div className="d-flex gap-2">
                <button
                  type="button"
                  className={`${styles.btn} ${styles.btnOutline}`}
                  onClick={() => setShowNew(false)}
                >
                  Cancel
                </button>
                <button type="submit" className={`${styles.btn} ${styles.btnPrimary}`}>
                  Create Audit
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

interface ReadingRoomModuleProps {
  seats: ReadingSeat[];
  members: Member[];
  onAddSeat: (payload: { seatCode: string; zone: SeatZone; hasPower: boolean }) => Promise<unknown>;
  onCheckInSeat: (seatId: number, memberId: number) => void;
  onReleaseSeat: (seatId: number) => void;
  onToggleMaintenance: (seatId: number) => void;
}

export function ReadingRoomModule({
  seats,
  members,
  onCheckInSeat,
  onAddSeat,
  onReleaseSeat,
  onToggleMaintenance,
}: ReadingRoomModuleProps) {
  const [showAddSeat, setShowAddSeat] = useState(false);
  const [seatCode, setSeatCode] = useState('');
  const [seatZone, setSeatZone] = useState<SeatZone>('Silent Study');
  const [seatPower, setSeatPower] = useState(false);
  const [zoneFilter, setZoneFilter] = useState<'All' | SeatZone>('All');
  const [powerOnly, setPowerOnly] = useState(false);
  const [assignSeat, setAssignSeat] = useState<ReadingSeat | null>(null);
  const [memberId, setMemberId] = useState<number>(members[0]?.id ?? 0);

  const filtered = seats.filter(
    (s) => (zoneFilter === 'All' || s.zone === zoneFilter) && (!powerOnly || s.hasPower)
  );
  const avail = seats.filter((s) => s.status === 'Available').length;
  const occupied = seats.filter((s) => s.status === 'Occupied').length;

  const handleAssign = async (e: FormEvent) => {
    e.preventDefault();
    try {
    if (!assignSeat) return;
    await onCheckInSeat(assignSeat.id, memberId);
    setAssignSeat(null);
    } catch { /* The controller displays the server error; retain this form. */ }
  };

  return (
    <div className={styles.modulePage}>
      <div className={styles.topHeaderRow}>
        <div className={styles.pageHeadingGroup}>
          <h1 className={styles.pageTitle}>Reading Room &amp; Seat Allocation</h1>
          <p className={styles.pageSub}>
            Monitor silent study hall occupancy, reference desks, power cubicles, and member check-ins
          </p>
        </div>
      </div>

      <div className={styles.actionsWrap}><button type="button" className={`${styles.btn} ${styles.btnPrimary}`} onClick={() => setShowAddSeat(true)}>Add Seat</button></div>
      {showAddSeat && <div className={styles.backdrop} role="dialog" aria-modal="true"><form className={styles.modal} onSubmit={async e => { e.preventDefault(); try { await onAddSeat({ seatCode: seatCode.trim(), zone: seatZone, hasPower: seatPower }); setShowAddSeat(false); setSeatCode(''); } catch { /* Controller reports API rejection. */ } }}>
        <div className={styles.modalHeader}><h3 className={styles.modalTitle}>Add Reading Seat</h3><button type="button" className={styles.modalCloseBtn} onClick={() => setShowAddSeat(false)}>×</button></div>
        <div className={styles.modalBody}><label className={styles.fieldLabel}>Seat Code *</label><input className={styles.input} value={seatCode} onChange={e => setSeatCode(e.target.value)} required/><label className={styles.fieldLabel}>Zone</label><select className={styles.select} value={seatZone} onChange={e => setSeatZone(e.target.value as SeatZone)}>{(['Silent Study','Reference Hall','Digital Cubicle'] as SeatZone[]).map(zone => <option key={zone}>{zone}</option>)}</select><label className={styles.fieldLabel}><input type="checkbox" checked={seatPower} onChange={e => setSeatPower(e.target.checked)}/> Power available</label></div>
        <div className={styles.modalFooter}><span/><div className="d-flex gap-2"><button type="button" className={`${styles.btn} ${styles.btnOutline}`} onClick={() => setShowAddSeat(false)}>Cancel</button><button type="submit" className={`${styles.btn} ${styles.btnPrimary}`}>Save Seat</button></div></div>
      </form></div>}
      {/* Zone Occupancy Progress Cards */}
      <div className="row g-2">
        {(['Silent Study', 'Reference Hall', 'Digital Cubicle'] as SeatZone[]).map((zone, idx) => {
          const zSeats = seats.filter((s) => s.zone === zone);
          const zOcc = zSeats.filter((s) => s.status === 'Occupied').length;
          const zAvail = zSeats.filter((s) => s.status === 'Available').length;
          const pct = zSeats.length > 0 ? Math.round((zOcc / zSeats.length) * 100) : 0;
          const color = ['#4f46e5', '#0ea5e9', '#8b5cf6'][idx];
          return (
            <div key={zone} className="col-12 col-md-4">
              <div className={styles.kpiCard}>
                <div className="d-flex justify-content-between align-items-center mb-1">
                  <span className={styles.kpiLabel} style={{ margin: 0 }}>
                    {zone}
                  </span>
                  <span className={styles.cellSub}>
                    {zAvail} free · {zOcc}/{zSeats.length} used
                  </span>
                </div>
                <div style={{ height: 7, borderRadius: 9999, backgroundColor: '#f1f5f9', overflow: 'hidden', marginTop: 6 }}>
                  <div
                    style={{
                      width: `${pct}%`,
                      height: '100%',
                      backgroundColor: color,
                      borderRadius: 9999,
                    }}
                  />
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <div className={styles.summaryBar}>
        <span className={styles.summaryStrong}>{seats.length} total seats</span>
        <span className={styles.divider}>|</span>
        <span>
          Available: <span className={styles.summaryGreen}>{avail}</span>
        </span>
        <span>
          Occupied: <span className={styles.summaryNavy}>{occupied}</span>
        </span>
        <div className="d-flex flex-wrap align-items-center gap-2" style={{ marginLeft: 'auto' }}>
          <button
            type="button"
            className={`${styles.warnToggleBtn} ${powerOnly ? styles.warnToggleActive : ''}`}
            onClick={() => setPowerOnly((p) => !p)}
          >
            <PlugZap size={13} />
            <span>Power Outlet Only</span>
          </button>
          <select
            className={styles.filterSelect}
            value={zoneFilter}
            onChange={(e) => setZoneFilter(e.target.value as 'All' | SeatZone)}
          >
            <option value="All">All Zones</option>
            <option value="Silent Study">Silent Study</option>
            <option value="Reference Hall">Reference Hall</option>
            <option value="Digital Cubicle">Digital Cubicle</option>
          </select>
        </div>
      </div>

      <div className="row g-2">
        {filtered.map((seat) => {
          const occupant = seat.memberId
            ? members.find((m) => m.id === seat.memberId)
            : null;
          const cardCls =
            seat.status === 'Occupied'
              ? `${styles.seatCard} ${styles.seatOccupied}`
              : seat.status === 'Reserved'
                ? `${styles.seatCard} ${styles.seatReserved}`
                : seat.status === 'Maintenance'
                  ? `${styles.seatCard} ${styles.seatMaintenance}`
                  : styles.seatCard;
          const tone =
            seat.status === 'Available'
              ? 'green'
              : seat.status === 'Occupied'
                ? 'indigo'
                : seat.status === 'Reserved'
                  ? 'amber'
                  : 'red';
          return (
            <div key={seat.id} className="col-6 col-md-4 col-lg-3">
              <div className={cardCls}>
                <div className="d-flex justify-content-between align-items-center">
                  <span className={styles.cellPrimary}>
                    <Armchair size={14} style={{ verticalAlign: '-2px', marginRight: 5 }} />
                    {seat.seatCode}
                  </span>
                  <span className={getPillToneClass(tone)}>{seat.status}</span>
                </div>
                <div className={styles.cellSub}>
                  {seat.zone} {seat.hasPower ? '· Power Outlet' : ''}
                </div>
                {occupant ? (
                  <div style={{ fontSize: 12 }}>
                    <div className={styles.cellPrimary}>{occupant.name}</div>
                    <div className={styles.cellSub}>
                      {occupant.cardNo} {seat.checkInTime ? `· In ${seat.checkInTime}` : ''}
                    </div>
                  </div>
                ) : (
                  <div className={styles.cellSub}>Unassigned</div>
                )}

                <div className="d-flex gap-1 mt-auto pt-1">
                  {seat.status === 'Available' ? (
                    <>
                      <button
                        type="button"
                        className={`${styles.btn} ${styles.btnPrimary} ${styles.btnSm}`}
                        style={{ flex: 1 }}
                        onClick={() => setAssignSeat(seat)}
                      >
                        Check-In
                      </button>
                      <button
                        type="button"
                        className={`${styles.btn} ${styles.btnOutline} ${styles.btnSm}`}
                        onClick={() => { void Promise.resolve(onToggleMaintenance(seat.id)).catch(() => {}); }}
                        title="Toggle Maintenance"
                      >
                        <Wrench size={12} />
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      className={`${styles.btn} ${styles.btnOutline} ${styles.btnSm}`}
                      style={{ width: '100%' }}
                      onClick={() => { void Promise.resolve(onReleaseSeat(seat.id)).catch(() => {}); }}
                    >
                      {seat.status === 'Maintenance' ? 'Mark Ready' : 'Check-Out'}
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {assignSeat && (
        <div className={styles.backdrop} role="dialog" aria-modal="true">
          <form className={styles.modal} onSubmit={handleAssign}>
            <div className={styles.modalHeader}>
              <h3 className={styles.modalTitle}>
                Check-In Member — Seat {assignSeat.seatCode} ({assignSeat.zone})
              </h3>
              <button
                type="button"
                className={styles.modalCloseBtn}
                onClick={() => setAssignSeat(null)}
              >
                <X size={16} />
              </button>
            </div>
            <div className={styles.modalBody}>
              <div>
                <label className={styles.fieldLabel}>Select Active Member</label>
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
            </div>
            <div className={styles.modalFooter}>
              <span />
              <div className="d-flex gap-2">
                <button
                  type="button"
                  className={`${styles.btn} ${styles.btnOutline}`}
                  onClick={() => setAssignSeat(null)}
                >
                  Cancel
                </button>
                <button type="submit" className={`${styles.btn} ${styles.btnPrimary}`}>
                  Confirm Check-In
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
