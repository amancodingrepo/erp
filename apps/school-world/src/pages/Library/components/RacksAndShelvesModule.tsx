import { FormEvent, useMemo, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  ClipboardCheck,
  Download,
  Eye,
  FolderTree,
  Layers,
  MapPin,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  Book,
  LibraryRack,
  LibraryShelf,
} from '../types';
import {
  exportCsvFile,
  getPillToneClass,
  GuideButton,
  ModulePagination,
} from './ModuleShared';
import styles from './LibraryStyles.module.css';

interface RacksAndShelvesModuleProps {
  racks: LibraryRack[];
  shelves: LibraryShelf[];
  books: Book[];
  onCreateRack: (payload: {
    rackCode: string;
    rackName: string;
    wingFloor: string;
    subjectSection: string;
    initialShelfCount: number;
    defaultCapacity: number;
    notes?: string;
  }) => void;
  onCreateShelf: (payload: {
    rackId: number;
    shelfLabel: string;
    levelNumber: number;
    capacity: number;
    subjectFocus: string;
  }) => void;
  onDeleteShelf: (shelfId: number) => void;
  onMoveBookToShelf: (bookId: number, targetShelfCode: string) => void;
  onBrowseCatalogByRack: (rackOrShelfFilter: string) => void;
  onStartAuditForRack: (rackOrShelfLabel: string) => void;
  onNotify: (msg: string) => void;
}

function matchesRackOrShelf(bookRackShelf: string, rackCode: string, shelfCode?: string): boolean {
  const bNorm = bookRackShelf.trim().toLowerCase();
  if (shelfCode) {
    return bNorm === shelfCode.trim().toLowerCase();
  }
  const rNorm = rackCode.trim().toLowerCase();
  return bNorm === rNorm || bNorm.startsWith(`${rNorm} `) || bNorm.startsWith(`${rNorm}/`);
}

export function RacksAndShelvesModule({
  racks,
  shelves,
  books,
  onCreateRack,
  onCreateShelf,
  onDeleteShelf,
  onMoveBookToShelf,
  onBrowseCatalogByRack,
  onStartAuditForRack,
  onNotify,
}: RacksAndShelvesModuleProps) {
  const [viewMode, setViewMode] = useState<'racks' | 'shelves'>('racks');
  const [search, setSearch] = useState('');
  const [wingFilter, setWingFilter] = useState('All');
  const [rackFilter, setRackFilter] = useState('All');
  const [page, setPage] = useState(1);

  const [showCreateRack, setShowCreateRack] = useState(false);
  const [showCreateShelf, setShowCreateShelf] = useState(false);
  const [inspectTarget, setInspectTarget] = useState<{
    type: 'rack' | 'shelf';
    rack: LibraryRack;
    shelf?: LibraryShelf;
  } | null>(null);

  // Create Rack Form State
  const [newRackCode, setNewRackCode] = useState('');
  const [newRackName, setNewRackName] = useState('');
  const [newWingFloor, setNewWingFloor] = useState('');
  const [newSubjectSection, setNewSubjectSection] = useState('');
  const [newShelfCount, setNewShelfCount] = useState('');
  const [newDefaultCap, setNewDefaultCap] = useState('');
  const [newRackNotes, setNewRackNotes] = useState('');
  const [rackErr, setRackErr] = useState<string | null>(null);

  // Create Shelf Form State
  const [targetRackId, setTargetRackId] = useState<number>(racks[0]?.id ?? 0);
  const [newShelfLabel, setNewShelfLabel] = useState('');
  const [newLevelNum, setNewLevelNum] = useState('');
  const [newShelfCap, setNewShelfCap] = useState('');
  const [newSubjectFocus, setNewSubjectFocus] = useState('');
  const [shelfErr, setShelfErr] = useState<string | null>(null);

  const wings = useMemo(() => {
    const set = new Set(racks.map((r) => r.wingFloor));
    return ['All', ...Array.from(set).sort()];
  }, [racks]);

  const shelfStatsMap = useMemo(() => {
    const map = new Map<number, { titles: Book[]; totalCopies: number; availCopies: number }>();
    shelves.forEach((sh) => {
      const placed = books.filter((b) => matchesRackOrShelf(b.rackShelf, '', sh.shelfCode));
      const totalCopies = placed.reduce((s, b) => s + b.copies.length, 0);
      const availCopies = placed.reduce(
        (s, b) => s + b.copies.filter((c) => c.status === 'Available').length,
        0
      );
      map.set(sh.id, { titles: placed, totalCopies, availCopies });
    });
    return map;
  }, [shelves, books]);

  const rackStatsMap = useMemo(() => {
    const map = new Map<
      number,
      {
        rackShelves: LibraryShelf[];
        titles: Book[];
        totalCopies: number;
        availCopies: number;
        totalCapacity: number;
      }
    >();
    racks.forEach((rk) => {
      const rackShelves = shelves.filter((s) => s.rackId === rk.id);
      const placed = books.filter((b) => matchesRackOrShelf(b.rackShelf, rk.rackCode));
      const totalCopies = placed.reduce((s, b) => s + b.copies.length, 0);
      const availCopies = placed.reduce(
        (s, b) => s + b.copies.filter((c) => c.status === 'Available').length,
        0
      );
      const totalCapacity = rackShelves.reduce((s, sh) => s + sh.capacity, 0);
      map.set(rk.id, {
        rackShelves,
        titles: placed,
        totalCopies,
        availCopies,
        totalCapacity,
      });
    });
    return map;
  }, [racks, shelves, books]);

  const filteredRacks = useMemo(() => {
    const q = search.trim().toLowerCase();
    return racks.filter((rk) => {
      if (wingFilter !== 'All' && rk.wingFloor !== wingFilter) return false;
      if (rackFilter !== 'All' && rk.rackCode !== rackFilter) return false;
      if (!q) return true;
      const st = rackStatsMap.get(rk.id);
      const shelfMatch =
        st?.rackShelves.some(
          (sh) =>
            sh.shelfCode.toLowerCase().includes(q) ||
            sh.subjectFocus.toLowerCase().includes(q)
        ) ?? false;
      const bookMatch =
        st?.titles.some(
          (b) =>
            b.title.toLowerCase().includes(q) ||
            b.callNumber.toLowerCase().includes(q)
        ) ?? false;
      return (
        rk.rackCode.toLowerCase().includes(q) ||
        rk.rackName.toLowerCase().includes(q) ||
        rk.wingFloor.toLowerCase().includes(q) ||
        rk.subjectSection.toLowerCase().includes(q) ||
        shelfMatch ||
        bookMatch
      );
    });
  }, [racks, wingFilter, rackFilter, search, rackStatsMap]);

  const filteredShelves = useMemo(() => {
    const q = search.trim().toLowerCase();
    return shelves.filter((sh) => {
      const parent = racks.find((r) => r.id === sh.rackId);
      if (wingFilter !== 'All' && parent?.wingFloor !== wingFilter) return false;
      if (rackFilter !== 'All' && parent?.rackCode !== rackFilter) return false;
      if (!q) return true;
      const st = shelfStatsMap.get(sh.id);
      const bookMatch =
        st?.titles.some(
          (b) =>
            b.title.toLowerCase().includes(q) ||
            b.author.toLowerCase().includes(q) ||
            b.callNumber.toLowerCase().includes(q)
        ) ?? false;
      return (
        sh.shelfCode.toLowerCase().includes(q) ||
        sh.shelfLabel.toLowerCase().includes(q) ||
        sh.subjectFocus.toLowerCase().includes(q) ||
        (parent?.rackName.toLowerCase().includes(q) ?? false) ||
        (parent?.wingFloor.toLowerCase().includes(q) ?? false) ||
        bookMatch
      );
    });
  }, [shelves, racks, wingFilter, rackFilter, search, shelfStatsMap]);

  const overallSummary = useMemo(() => {
    const totalCap = shelves.reduce((s, sh) => s + sh.capacity, 0);
    const totalPlacedCopies = books.reduce((s, b) => s + b.copies.length, 0);
    const emptyShelves = shelves.filter(
      (sh) => (shelfStatsMap.get(sh.id)?.titles.length ?? 0) === 0
    ).length;
    const utilPct = totalCap > 0 ? Math.min(100, Math.round((totalPlacedCopies / totalCap) * 100)) : 0;
    return { totalCap, totalPlacedCopies, emptyShelves, utilPct };
  }, [shelves, books, shelfStatsMap]);

  const openCreateRackModal = () => {
    setNewRackCode('');
    setNewRackName('');
    setNewWingFloor('');
    setNewSubjectSection('');
    setNewShelfCount('');
    setNewDefaultCap('');
    setNewRackNotes('');
    setRackErr(null);
    setShowCreateRack(true);
  };

  const openCreateShelfModal = (preselectRackId?: number) => {
    const rkId = preselectRackId ?? racks[0]?.id ?? 0;
    const existingCount = shelves.filter((s) => s.rackId === rkId).length;
    setTargetRackId(rkId);
    setNewShelfLabel(`Shelf ${existingCount + 1}`);
    setNewLevelNum(String(existingCount + 1));
    setNewShelfCap('');
    setNewSubjectFocus('');
    setShelfErr(null);
    setShowCreateShelf(true);
  };

  const handleSaveRack = async (e: FormEvent) => {
    e.preventDefault();
    try {
    const code = newRackCode.trim().toUpperCase();
    if (!code || !newRackName.trim()) {
      setRackErr('Rack Code and Rack Name are required.');
      return;
    }
    if (racks.some((r) => r.rackCode.toUpperCase() === code)) {
      setRackErr(`Rack code "${code}" already exists.`);
      return;
    }
    if (!newShelfCount.trim() || Number(newShelfCount) < 1 || Number(newShelfCount) > 12 || !newDefaultCap.trim() || Number(newDefaultCap) < 5 || Number(newDefaultCap) > 200) { setRackErr('Enter 1–12 shelves and capacity from 5–200.'); return; }
    await onCreateRack({
      rackCode: code,
      rackName: newRackName.trim(),
      wingFloor: newWingFloor.trim(),
      subjectSection: newSubjectSection.trim(),
      initialShelfCount: Number(newShelfCount),
      defaultCapacity: Number(newDefaultCap),
      notes: newRackNotes.trim() || undefined,
    });
    setShowCreateRack(false);
    } catch { /* The controller displays the server error; retain this form. */ }
  };

  const handleSaveShelf = async (e: FormEvent) => {
    e.preventDefault();
    try {
    const parent = racks.find((r) => r.id === targetRackId);
    if (!parent) {
      setShelfErr('Please choose a valid parent rack.');
      return;
    }
    if (!newShelfLabel.trim()) {
      setShelfErr('Shelf Label is required.');
      return;
    }
    const candidateCode = `${parent.rackCode} / ${newShelfLabel.trim()}`;
    if (shelves.some((s) => s.shelfCode.toLowerCase() === candidateCode.toLowerCase())) {
      setShelfErr(`Shelf "${candidateCode}" already exists.`);
      return;
    }
    if (!newShelfCap.trim() || Number(newShelfCap) < 5 || Number(newShelfCap) > 200 || !newLevelNum.trim() || Number(newLevelNum) < 1) { setShelfErr('Enter a shelf level and capacity from 5–200.'); return; }
    await onCreateShelf({
      rackId: targetRackId,
      shelfLabel: newShelfLabel.trim(),
      levelNumber: Number(newLevelNum),
      capacity: Number(newShelfCap),
      subjectFocus: newSubjectFocus.trim() || parent.subjectSection,
    });
    setShowCreateShelf(false);
    } catch { /* The controller displays the server error; retain this form. */ }
  };

  const pageSize = 10;
  const activeCount = viewMode === 'racks' ? filteredRacks.length : filteredShelves.length;
  const safePage = Math.min(page, Math.max(1, Math.ceil(activeCount / pageSize)));
  const pagedRacks = filteredRacks.slice((safePage - 1) * pageSize, safePage * pageSize);
  const pagedShelves = filteredShelves.slice((safePage - 1) * pageSize, safePage * pageSize);

  const selectedRackForShelf = racks.find((r) => r.id === targetRackId);
  const shelfCodePreview = selectedRackForShelf
    ? `${selectedRackForShelf.rackCode} / ${newShelfLabel.trim() || 'Shelf'}`
    : '';

  const inspectedBooks = useMemo(() => {
    if (!inspectTarget) return [];
    if (inspectTarget.type === 'shelf' && inspectTarget.shelf) {
      return books.filter((b) =>
        matchesRackOrShelf(b.rackShelf, '', inspectTarget.shelf!.shelfCode)
      );
    }
    return books.filter((b) => matchesRackOrShelf(b.rackShelf, inspectTarget.rack.rackCode));
  }, [inspectTarget, books]);

  return (
    <div className={styles.modulePage}>
      <div className={styles.topHeaderRow}>
        <div className={styles.pageHeadingGroup}>
          <h1 className={styles.pageTitle}>Racks &amp; Shelves Architecture</h1>
          <p className={styles.pageSub}>
            Create physical library racks, multi-level shelves, capacity limits, and inspect book placement
          </p>
        </div>

        <div className={styles.actionsWrap}>
          <button
            type="button"
            className={`${styles.btn} ${styles.btnTintEmerald}`}
            onClick={() => {
              exportCsvFile(
                'library-racks-shelves.csv',
                ['Rack Code', 'Rack Name', 'Wing / Floor', 'Shelf Code', 'Level', 'Subject Focus', 'Placed Copies', 'Capacity'],
                shelves.map((sh) => {
                  const parent = racks.find((r) => r.id === sh.rackId);
                  const st = shelfStatsMap.get(sh.id);
                  return [
                    parent?.rackCode ?? '',
                    parent?.rackName ?? '',
                    parent?.wingFloor ?? '',
                    sh.shelfCode,
                    sh.levelNumber,
                    sh.subjectFocus,
                    st?.totalCopies ?? 0,
                    sh.capacity,
                  ];
                })
              );
              onNotify('Exported Racks & Shelves directory CSV');
            }}
          >
            <Download size={14} />
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            className={`${styles.btn} ${styles.btnTintCyan}`}
            onClick={() => openCreateShelfModal()}
          >
            <Layers size={14} />
            <span>Create Shelf</span>
          </button>
          <button
            type="button"
            className={`${styles.btn} ${styles.btnInfo}`}
            onClick={openCreateRackModal}
          >
            <Plus size={15} />
            <span>Create Rack</span>
          </button>
        </div>
      </div>

      {/* Filter Bar */}
      <div className={styles.filterRoot}>
        <div className={styles.filterCard}>
          <div className={styles.searchWrap}>
            <Search className={styles.searchIcon} />
            <input
              type="text"
              className={styles.searchInput}
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search rack code (R-A1), shelf, wing, subject, or book title..."
            />
          </div>

          <select
            className={styles.filterSelect}
            value={wingFilter}
            onChange={(e) => {
              setWingFilter(e.target.value);
              setPage(1);
            }}
            aria-label="Filter by floor or wing"
          >
            {wings.map((w) => (
              <option key={w} value={w}>
                {w === 'All' ? 'All Wings & Floors' : w}
              </option>
            ))}
          </select>

          <select
            className={styles.filterSelect}
            value={rackFilter}
            onChange={(e) => {
              setRackFilter(e.target.value);
              setPage(1);
            }}
            aria-label="Filter by rack"
          >
            <option value="All">All Racks ({racks.length})</option>
            {racks.map((rk) => (
              <option key={rk.id} value={rk.rackCode}>
                {rk.rackCode} · {rk.rackName}
              </option>
            ))}
          </select>
        </div>

        <GuideButton
          title="Rack & Shelf Management Guide"
          steps={[
            'Use Create Rack to add a physical bay and auto-generate numbered shelves in one step.',
            'Click Inspect on any Rack or Shelf to view placed titles or move books between shelves.',
            'Click Browse Catalog to jump directly to Catalog & Books filtered to that shelf.',
          ]}
        />
      </div>

      {/* Summary Bar */}
      <div className={styles.summaryBar}>
        <span className={styles.summaryStrong}>{racks.length} racks</span>
        <span className={styles.divider}>|</span>
        <span>
          Total Shelves: <span className={styles.summaryNavy}>{shelves.length}</span>
        </span>
        <span>
          Empty Shelves Ready: <span className={styles.summaryGreen}>{overallSummary.emptyShelves}</span>
        </span>
        <span>
          Copies Shelved: <span className={styles.summaryNavy}>{overallSummary.totalPlacedCopies}</span> /{' '}
          {overallSummary.totalCap} slots
        </span>
        <span className={styles.divider}>|</span>
        <span>
          Utilization: <span className={styles.summaryAmber}>{overallSummary.utilPct}%</span>
        </span>
      </div>

      {/* Table / Matrix Card */}
      <div className={styles.tableCard}>
        <div className={styles.viewToggleBar}>
          <div className={styles.segmented}>
            <button
              type="button"
              className={`${styles.tabBtn} ${viewMode === 'racks' ? styles.tabBtnActive : ''}`}
              onClick={() => {
                setViewMode('racks');
                setPage(1);
              }}
            >
              <FolderTree size={14} />
              <span>Rack Directory ({filteredRacks.length})</span>
            </button>
            <button
              type="button"
              className={`${styles.tabBtn} ${viewMode === 'shelves' ? styles.tabBtnActive : ''}`}
              onClick={() => {
                setViewMode('shelves');
                setPage(1);
              }}
            >
              <Layers size={14} />
              <span>Shelf Matrix ({filteredShelves.length})</span>
            </button>
          </div>
          <p className={styles.hintText}>
            Newly created shelves immediately appear inside Add/Edit Book &amp; Catalog search.
          </p>
        </div>

        {viewMode === 'racks' ? (
          <>
            <div className={`${styles.tableWrap} d-none d-md-block`}>
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th>Rack Code</th>
                    <th>Rack Name &amp; Subject</th>
                    <th>Wing / Floor</th>
                    <th className={styles.numRight}>Shelves</th>
                    <th className={styles.numRight}>Titles / Copies</th>
                    <th>Capacity Fill</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {pagedRacks.length === 0 ? (
                    <tr>
                      <td colSpan={7} className={styles.emptyRow}>
                        No racks match your search or wing filter.
                      </td>
                    </tr>
                  ) : (
                    pagedRacks.map((rk) => {
                      const st = rackStatsMap.get(rk.id) ?? {
                        rackShelves: [],
                        titles: [],
                        totalCopies: 0,
                        availCopies: 0,
                        totalCapacity: 0,
                      };
                      const pct =
                        st.totalCapacity > 0
                          ? Math.min(100, Math.round((st.totalCopies / st.totalCapacity) * 100))
                          : 0;
                      const barColor = pct > 85 ? '#dc2626' : pct > 55 ? '#f59e0b' : '#4f46e5';
                      return (
                        <tr key={rk.id}>
                          <td>
                            <button
                              type="button"
                              className={styles.cellLink}
                              onClick={() => setInspectTarget({ type: 'rack', rack: rk })}
                            >
                              {rk.rackCode}
                            </button>
                            <div className={styles.cellSub}>{st.availCopies} avail</div>
                          </td>
                          <td>
                            <div className={styles.cellPrimary}>{rk.rackName}</div>
                            <div className={styles.cellSub}>{rk.subjectSection}</div>
                          </td>
                          <td>
                            <div className="d-flex align-items-center gap-1">
                              <MapPin size={12} style={{ color: '#64748b', flexShrink: 0 }} />
                              <span>{rk.wingFloor}</span>
                            </div>
                          </td>
                          <td className={`${styles.numRight} ${styles.tabNums}`}>
                            <span className={styles.cellPrimary}>{st.rackShelves.length}</span>
                          </td>
                          <td className={`${styles.numRight} ${styles.tabNums}`}>
                            <div className={styles.cellPrimary}>{st.titles.length} titles</div>
                            <div className={styles.cellSub}>{st.totalCopies} copies</div>
                          </td>
                          <td style={{ minWidth: 140 }}>
                            <div className="d-flex justify-content-between" style={{ fontSize: 11 }}>
                              <span className={styles.tabNums}>
                                {st.totalCopies} / {st.totalCapacity}
                              </span>
                              <span className={styles.cellSub}>{pct}%</span>
                            </div>
                            <div
                              style={{
                                height: 6,
                                borderRadius: 9999,
                                backgroundColor: '#f1f5f9',
                                overflow: 'hidden',
                                marginTop: 4,
                              }}
                            >
                              <div
                                style={{
                                  width: `${pct}%`,
                                  height: '100%',
                                  backgroundColor: barColor,
                                }}
                              />
                            </div>
                          </td>
                          <td>
                            <div className={styles.actionGroup}>
                              <button
                                type="button"
                                className={styles.actionIconBtn}
                                title="Inspect Books in Rack"
                                onClick={() => setInspectTarget({ type: 'rack', rack: rk })}
                              >
                                <Eye size={14} />
                                <span>Inspect</span>
                              </button>
                              <span className={styles.actionSep} />
                              <button
                                type="button"
                                className={styles.actionIconBtn}
                                title="Add Shelf to Rack"
                                onClick={() => openCreateShelfModal(rk.id)}
                              >
                                <Plus size={13} />
                                <span>Shelf</span>
                              </button>
                              <span className={styles.actionSep} />
                              <button
                                type="button"
                                className={styles.actionIconBtn}
                                title="Open in Catalog"
                                onClick={() => onBrowseCatalogByRack(rk.rackCode)}
                              >
                                <BookOpen size={13} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Mobile Cards */}
            <div className={`${styles.mobileList} d-block d-md-none`}>
              {pagedRacks.map((rk) => {
                const st = rackStatsMap.get(rk.id) ?? {
                  rackShelves: [],
                  titles: [],
                  totalCopies: 0,
                  availCopies: 0,
                  totalCapacity: 0,
                };
                return (
                  <div key={rk.id} className={styles.mobileCard}>
                    <div className={styles.mobileCardHeader}>
                      <div>
                        <button
                          type="button"
                          className={styles.cellLink}
                          onClick={() => setInspectTarget({ type: 'rack', rack: rk })}
                        >
                          {rk.rackCode} · {rk.rackName}
                        </button>
                        <div className={styles.cellSub}>{rk.wingFloor}</div>
                      </div>
                      <span className={getPillToneClass('indigo')}>{st.rackShelves.length} shelves</span>
                    </div>
                    <div className="row g-2">
                      <div className="col-6">
                        <div className={styles.mobileMetric}>
                          <span className={styles.mobileMetricLabel}>Books Placed</span>
                          <span className={styles.mobileMetricVal}>
                            {st.titles.length} titles ({st.totalCopies} copies)
                          </span>
                        </div>
                      </div>
                      <div className="col-6">
                        <div className={styles.mobileMetric}>
                          <span className={styles.mobileMetricLabel}>Capacity</span>
                          <span className={styles.mobileMetricVal}>
                            {st.totalCopies} / {st.totalCapacity}
                          </span>
                        </div>
                      </div>
                    </div>
                    <div className="d-flex justify-content-end gap-2">
                      <button
                        type="button"
                        className={`${styles.btn} ${styles.btnOutline} ${styles.btnSm}`}
                        onClick={() => openCreateShelfModal(rk.id)}
                      >
                        + Shelf
                      </button>
                      <button
                        type="button"
                        className={`${styles.btn} ${styles.btnPrimary} ${styles.btnSm}`}
                        onClick={() => setInspectTarget({ type: 'rack', rack: rk })}
                      >
                        Inspect
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        ) : (
          <>
            <div className={`${styles.tableWrap} table-responsive d-none d-md-block`}>
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th>Shelf Code</th>
                    <th>Parent Rack &amp; Wing</th>
                    <th className={styles.numRight}>Level</th>
                    <th>Subject Focus</th>
                    <th className={styles.numRight}>Titles / Copies</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {pagedShelves.length === 0 ? (
                    <tr>
                      <td colSpan={7} className={styles.emptyRow}>
                        No shelves match your filters.
                      </td>
                    </tr>
                  ) : (
                    pagedShelves.map((sh) => {
                      const parent = racks.find((r) => r.id === sh.rackId);
                      const st = shelfStatsMap.get(sh.id) ?? {
                        titles: [],
                        totalCopies: 0,
                        availCopies: 0,
                      };
                      const isFull = st.totalCopies >= sh.capacity;
                      const isEmpty = st.totalCopies === 0;
                      const tone = isFull ? 'red' : isEmpty ? 'slate' : 'green';
                      const statusLabel = isFull ? 'Full' : isEmpty ? 'Empty' : 'Active';
                      return (
                        <tr key={sh.id}>
                          <td>
                            <button
                              type="button"
                              className={styles.cellLink}
                              onClick={() =>
                                parent && setInspectTarget({ type: 'shelf', rack: parent, shelf: sh })
                              }
                            >
                              {sh.shelfCode}
                            </button>
                          </td>
                          <td>
                            <div className={styles.cellPrimary}>{parent?.rackName ?? '—'}</div>
                            <div className={styles.cellSub}>{parent?.wingFloor ?? '—'}</div>
                          </td>
                          <td className={`${styles.numRight} ${styles.tabNums}`}>
                            Level {sh.levelNumber}
                          </td>
                          <td>{sh.subjectFocus}</td>
                          <td className={`${styles.numRight} ${styles.tabNums}`}>
                            <span className={styles.cellPrimary}>{st.titles.length}</span> titles ·{' '}
                            <span>
                              {st.totalCopies}/{sh.capacity}
                            </span>{' '}
                            copies
                          </td>
                          <td>
                            <span className={getPillToneClass(tone)}>{statusLabel}</span>
                          </td>
                          <td>
                            <div className={styles.actionGroup}>
                              <button
                                type="button"
                                className={styles.actionIconBtn}
                                onClick={() =>
                                  parent && setInspectTarget({ type: 'shelf', rack: parent, shelf: sh })
                                }
                              >
                                <Eye size={14} />
                                <span>Books</span>
                              </button>
                              <span className={styles.actionSep} />
                              <button
                                type="button"
                                className={styles.actionIconBtn}
                                title="Search in Catalog"
                                onClick={() => onBrowseCatalogByRack(sh.shelfCode)}
                              >
                                <BookOpen size={13} />
                              </button>
                              {isEmpty && (
                                <>
                                  <span className={styles.actionSep} />
                                  <button
                                    type="button"
                                    className={styles.actionIconBtn}
                                    title="Delete empty shelf"
                                    onClick={() => onDeleteShelf(sh.id)}
                                  >
                                    <Trash2 size={13} style={{ color: '#dc2626' }} />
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
              {pagedShelves.length === 0 ? (
                <div className={styles.emptyRow}>No shelves match your filters.</div>
              ) : (
                pagedShelves.map((sh) => {
                  const parent = racks.find((r) => r.id === sh.rackId);
                  const st = shelfStatsMap.get(sh.id) ?? {
                    titles: [],
                    totalCopies: 0,
                    availCopies: 0,
                  };
                  const isFull = st.totalCopies >= sh.capacity;
                  const isEmpty = st.totalCopies === 0;
                  const tone = isFull ? 'red' : isEmpty ? 'slate' : 'green';
                  const statusLabel = isFull ? 'Full' : isEmpty ? 'Empty' : 'Active';
                  return (
                    <div key={sh.id} className={styles.mobileCard}>
                      <div className={styles.mobileCardHeader}>
                        <div>
                          <button
                            type="button"
                            className={styles.cellLink}
                            onClick={() =>
                              parent && setInspectTarget({ type: 'shelf', rack: parent, shelf: sh })
                            }
                          >
                            {sh.shelfCode}
                          </button>
                          <div className={styles.cellSub}>
                            {parent?.rackName ?? '—'} · Level {sh.levelNumber}
                          </div>
                        </div>
                        <span className={getPillToneClass(tone)}>{statusLabel}</span>
                      </div>
                      <div className="row g-2">
                        <div className="col-6">
                          <div className={styles.mobileMetric}>
                            <span className={styles.mobileMetricLabel}>Subject Focus</span>
                            <span className={styles.mobileMetricVal}>{sh.subjectFocus}</span>
                          </div>
                        </div>
                        <div className="col-6">
                          <div className={styles.mobileMetric}>
                            <span className={styles.mobileMetricLabel}>Occupancy</span>
                            <span className={styles.mobileMetricVal}>
                              {st.titles.length} titles · {st.totalCopies}/{sh.capacity}
                            </span>
                          </div>
                        </div>
                      </div>
                      <div className="d-flex justify-content-end gap-2">
                        <button
                          type="button"
                          className={`${styles.btn} ${styles.btnOutline} ${styles.btnSm}`}
                          onClick={() => onBrowseCatalogByRack(sh.shelfCode)}
                        >
                          Catalog
                        </button>
                        {isEmpty && (
                          <button
                            type="button"
                            className={`${styles.btn} ${styles.btnDanger} ${styles.btnSm}`}
                            onClick={() => onDeleteShelf(sh.id)}
                          >
                            Delete
                          </button>
                        )}
                        <button
                          type="button"
                          className={`${styles.btn} ${styles.btnPrimary} ${styles.btnSm}`}
                          onClick={() =>
                            parent && setInspectTarget({ type: 'shelf', rack: parent, shelf: sh })
                          }
                        >
                          Books
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </>
        )}

        <ModulePagination
          page={safePage}
          pageSize={pageSize}
          totalCount={activeCount}
          itemLabel={viewMode === 'racks' ? 'racks' : 'shelves'}
          onPageChange={setPage}
        />
      </div>

      {/* Create Rack Modal */}
      {showCreateRack && (
        <div className={styles.backdrop} role="dialog" aria-modal="true">
          <form className={`${styles.modal} ${styles.modalWide}`} onSubmit={handleSaveRack}>
            <div className={styles.modalHeader}>
              <h3 className={styles.modalTitle}>Create New Library Rack &amp; Shelves</h3>
              <button
                type="button"
                className={styles.modalCloseBtn}
                onClick={() => setShowCreateRack(false)}
              >
                <X size={16} />
              </button>
            </div>
            <div className={styles.modalBody}>
              <div className="row g-2">
                <div className="col-12 col-sm-4">
                  <label className={styles.fieldLabel}>Rack Code *</label>
                  <input
                    className={styles.input}
                    value={newRackCode}
                    onChange={(e) => setNewRackCode(e.target.value)}
                    placeholder="e.g. R-F1"
                    required
                  />
                </div>
                <div className="col-12 col-sm-8">
                  <label className={styles.fieldLabel}>Rack Title / Name *</label>
                  <input
                    className={styles.input}
                    value={newRackName}
                    onChange={(e) => setNewRackName(e.target.value)}
                    placeholder="e.g. Cloud Computing & DevOps"
                    required
                  />
                </div>
                <div className="col-12 col-sm-6">
                  <label className={styles.fieldLabel}>Floor &amp; Wing *</label>
                  <input
                    className={styles.input}
                    value={newWingFloor}
                    onChange={(e) => setNewWingFloor(e.target.value)}
                    placeholder="e.g. Ground Floor · East Tech Wing"
                  />
                </div>
                <div className="col-12 col-sm-6">
                  <label className={styles.fieldLabel}>Subject Section *</label>
                  <input
                    className={styles.input}
                    value={newSubjectSection}
                    onChange={(e) => setNewSubjectSection(e.target.value)}
                    placeholder="e.g. Computer Science"
                  />
                </div>
                <div className="col-6">
                  <label className={styles.fieldLabel}>Auto-Create Shelves (1–12)</label>
                  <input
                    type="number"
                    min={1}
                    max={12}
                    className={styles.input}
                    value={newShelfCount}
                    onChange={(e) => setNewShelfCount(e.target.value)}
                  />
                </div>
                <div className="col-6">
                  <label className={styles.fieldLabel}>Capacity per Shelf (Copies)</label>
                  <input
                    type="number"
                    min={5}
                    max={200}
                    className={styles.input}
                    value={newDefaultCap}
                    onChange={(e) => setNewDefaultCap(e.target.value)}
                  />
                </div>
                <div className="col-12">
                  <label className={styles.fieldLabel}>Location Notes</label>
                  <textarea
                    className={styles.textarea}
                    value={newRackNotes}
                    onChange={(e) => setNewRackNotes(e.target.value)}
                    placeholder="Optional aisle or bay instructions..."
                  />
                </div>
              </div>
              {rackErr && <div className={styles.errorText}>{rackErr}</div>}
            </div>
            <div className={styles.modalFooter}>
              <span className={styles.cellSub}>
                Will auto-generate {Number(newShelfCount) || 0} shelves inside{' '}
                {newRackCode.trim().toUpperCase() || 'Rack'}
              </span>
              <div className="d-flex gap-2">
                <button
                  type="button"
                  className={`${styles.btn} ${styles.btnOutline}`}
                  onClick={() => setShowCreateRack(false)}
                >
                  Cancel
                </button>
                <button type="submit" className={`${styles.btn} ${styles.btnPrimary}`}>
                  Create Rack
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Create Shelf Modal */}
      {showCreateShelf && (
        <div className={styles.backdrop} role="dialog" aria-modal="true">
          <form className={styles.modal} onSubmit={handleSaveShelf}>
            <div className={styles.modalHeader}>
              <h3 className={styles.modalTitle}>Create New Shelf</h3>
              <button
                type="button"
                className={styles.modalCloseBtn}
                onClick={() => setShowCreateShelf(false)}
              >
                <X size={16} />
              </button>
            </div>
            <div className={styles.modalBody}>
              <div>
                <label className={styles.fieldLabel}>Parent Rack *</label>
                <select
                  className={styles.select}
                  value={targetRackId}
                  onChange={(e) => {
                    const id = Number(e.target.value);
                    setTargetRackId(id);
                    const count = shelves.filter((s) => s.rackId === id).length;
                    setNewShelfLabel(`Shelf ${count + 1}`);
                    setNewLevelNum(String(count + 1));
                  }}
                >
                  {racks.map((rk) => (
                    <option key={rk.id} value={rk.id}>
                      {rk.rackCode} · {rk.rackName} ({rk.wingFloor})
                    </option>
                  ))}
                </select>
              </div>
              <div className="row g-2">
                <div className="col-6">
                  <label className={styles.fieldLabel}>Shelf Label *</label>
                  <input
                    className={styles.input}
                    value={newShelfLabel}
                    onChange={(e) => setNewShelfLabel(e.target.value)}
                    placeholder="e.g. Shelf 5"
                    required
                  />
                </div>
                <div className="col-3">
                  <label className={styles.fieldLabel}>Level #</label>
                  <input
                    type="number"
                    min={1}
                    className={styles.input}
                    value={newLevelNum}
                    onChange={(e) => setNewLevelNum(e.target.value)}
                  />
                </div>
                <div className="col-3">
                  <label className={styles.fieldLabel}>Capacity</label>
                  <input
                    type="number"
                    min={5}
                    className={styles.input}
                    value={newShelfCap}
                    onChange={(e) => setNewShelfCap(e.target.value)}
                  />
                </div>
              </div>
              <div>
                <label className={styles.fieldLabel}>Subject Focus</label>
                <input
                  className={styles.input}
                  value={newSubjectFocus}
                  onChange={(e) => setNewSubjectFocus(e.target.value)}
                  placeholder={selectedRackForShelf?.subjectSection || 'e.g. Distributed Systems'}
                />
              </div>
              <div className={styles.summaryBar}>
                <span className={styles.summaryStrong}>Generated Shelf Code:</span>
                <span className={styles.summaryNavy}>{shelfCodePreview}</span>
              </div>
              {shelfErr && <div className={styles.errorText}>{shelfErr}</div>}
            </div>
            <div className={styles.modalFooter}>
              <span />
              <div className="d-flex gap-2">
                <button
                  type="button"
                  className={`${styles.btn} ${styles.btnOutline}`}
                  onClick={() => setShowCreateShelf(false)}
                >
                  Cancel
                </button>
                <button type="submit" className={`${styles.btn} ${styles.btnPrimary}`}>
                  Create Shelf
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Rack / Shelf Book Inspector Modal */}
      {inspectTarget && (
        <div className={styles.backdrop} role="dialog" aria-modal="true">
          <div className={`${styles.modal} ${styles.modalWide}`}>
            <div className={styles.modalHeader}>
              <div>
                <h3 className={styles.modalTitle}>
                  {inspectTarget.type === 'shelf' && inspectTarget.shelf
                    ? `${inspectTarget.shelf.shelfCode} — Shelf Books`
                    : `${inspectTarget.rack.rackCode} · ${inspectTarget.rack.rackName}`}
                </h3>
                <div className={styles.cellSub}>
                  {inspectTarget.rack.wingFloor} · {inspectedBooks.length} title(s) placed
                </div>
              </div>
              <button
                type="button"
                className={styles.modalCloseBtn}
                onClick={() => setInspectTarget(null)}
              >
                <X size={16} />
              </button>
            </div>
            <div className={styles.modalBody}>
              {inspectTarget.type === 'rack' && (
                <div className="d-flex flex-wrap gap-1">
                  {shelves
                    .filter((s) => s.rackId === inspectTarget.rack.id)
                    .map((sh) => {
                      const cnt = shelfStatsMap.get(sh.id)?.totalCopies ?? 0;
                      return (
                        <button
                          key={sh.id}
                          type="button"
                          className={`${styles.btn} ${styles.btnOutline} ${styles.btnSm}`}
                          onClick={() =>
                            setInspectTarget({ type: 'shelf', rack: inspectTarget.rack, shelf: sh })
                          }
                        >
                          <span>
                            {sh.shelfLabel} ({cnt}/{sh.capacity})
                          </span>
                        </button>
                      );
                    })}
                </div>
              )}

              <div className={styles.tableWrap}>
                <table className={styles.table}>
                  <thead>
                    <tr>
                      <th>Call No.</th>
                      <th>Book Title &amp; Author</th>
                      <th>Current Shelf</th>
                      <th className={styles.numRight}>Copies</th>
                      <th>Reassign Shelf</th>
                    </tr>
                  </thead>
                  <tbody>
                    {inspectedBooks.length === 0 ? (
                      <tr>
                        <td colSpan={5} className={styles.emptyRow}>
                          No books currently placed on this{' '}
                          {inspectTarget.type === 'shelf' ? 'shelf' : 'rack'}.
                        </td>
                      </tr>
                    ) : (
                      inspectedBooks.map((bk) => (
                        <tr key={bk.id}>
                          <td className={`${styles.cellPrimary} ${styles.tabNums}`}>
                            {bk.callNumber}
                          </td>
                          <td>
                            <div className={styles.cellPrimary}>{bk.title}</div>
                            <div className={styles.cellSub}>{bk.author}</div>
                          </td>
                          <td>
                            <span className={getPillToneClass('indigo')}>{bk.rackShelf}</span>
                          </td>
                          <td className={`${styles.numRight} ${styles.tabNums}`}>
                            {bk.copies.filter((c) => c.status === 'Available').length}/{bk.copies.length}
                          </td>
                          <td>
                            <select
                              className={styles.filterSelect}
                              value={bk.rackShelf}
                              onChange={(e) => onMoveBookToShelf(bk.id, e.target.value)}
                              aria-label={`Move ${bk.title} to another shelf`}
                            >
                              {!shelves.some((s) => s.shelfCode === bk.rackShelf) && (
                                <option value={bk.rackShelf}>{bk.rackShelf}</option>
                              )}
                              {shelves.map((sh) => (
                                <option key={sh.id} value={sh.shelfCode}>
                                  {sh.shelfCode}
                                </option>
                              ))}
                            </select>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
            <div className={styles.modalFooter}>
              <button
                type="button"
                className={`${styles.btn} ${styles.btnOutline}`}
                onClick={async () => {
                  const label =
                    inspectTarget.type === 'shelf' && inspectTarget.shelf
                      ? inspectTarget.shelf.shelfCode
                      : inspectTarget.rack.rackCode;
                  try {
                    await onStartAuditForRack(label);
                    setInspectTarget(null);
                  } catch { /* The controller reports the API error; keep inspection open. */ }
                }}
              >
                <ClipboardCheck size={14} />
                <span>Audit This {inspectTarget.type === 'shelf' ? 'Shelf' : 'Rack'}</span>
              </button>
              <div className="d-flex gap-2">
                <button
                  type="button"
                  className={`${styles.btn} ${styles.btnOutline}`}
                  onClick={() => setInspectTarget(null)}
                >
                  Close
                </button>
                <button
                  type="button"
                  className={`${styles.btn} ${styles.btnPrimary}`}
                  onClick={() => {
                    const targetCode =
                      inspectTarget.type === 'shelf' && inspectTarget.shelf
                        ? inspectTarget.shelf.shelfCode
                        : inspectTarget.rack.rackCode;
                    setInspectTarget(null);
                    onBrowseCatalogByRack(targetCode);
                  }}
                >
                  <span>Browse in Catalog</span>
                  <ArrowRight size={14} />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
