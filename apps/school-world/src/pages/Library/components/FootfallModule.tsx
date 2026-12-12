import { FormEvent, useMemo, useRef, useState, useEffect } from 'react';
import {
  DoorOpen,
  Download,
  LogIn,
  LogOut,
  Search,
  UserCheck,
  Users,
} from 'lucide-react';
import {
  FootfallPurpose,
  FootfallRecord,
  formatShortDate,
  getTodayISO,
  Member,
  MemberType,
} from '../types';
import { exportCsvFile, getPillToneClass } from './ModuleShared';
import styles from './LibraryStyles.module.css';

interface FootfallModuleProps {
  footfallLogs: FootfallRecord[];
  footfallPurposes: string[];
  footfallZones: string[];
  members: Member[];
  onCheckInOut: (payload: {
    visitorCode: string;
    visitorName?: string;
    visitorType?: MemberType;
    department?: string;
    purpose?: FootfallPurpose;
    zone?: string;
  }) => Promise<{ mode: 'IN' | 'OUT'; record: FootfallRecord } | null>;
  onMarkExit: (visitId: number) => Promise<unknown>;
  onNotify: (msg: string) => void;
}


export function FootfallModule({
  footfallLogs,
  footfallPurposes = [],
  footfallZones = [],
  members,
  onCheckInOut,
  onMarkExit,
  onNotify,
}: FootfallModuleProps) {
  const today = getTodayISO();
  const [scanInput, setScanInput] = useState('');
  const PURPOSES = footfallPurposes;
  const ZONES = footfallZones;
  const [purpose, setPurpose] = useState<FootfallPurpose | ''>('');
  const [zone, setZone] = useState('');
  const saving = useRef(false);
  useEffect(()=>{if(!PURPOSES.includes(purpose))setPurpose((PURPOSES[0] || '') as FootfallPurpose);},[PURPOSES.join('|')]);
  useEffect(()=>{if(!ZONES.includes(zone))setZone(ZONES[0] || '');},[ZONES.join('|')]);

  // Walk-in visitor fields (when school uses Open Campus or visitor isn't scanned by card)
  const [walkInName, setWalkInName] = useState('');
  const [walkInType, setWalkInType] = useState<MemberType>('Student');
  const [walkInDept, setWalkInDept] = useState('');

  const [dateFilter, setDateFilter] = useState(today);
  const [statusFilter, setStatusFilter] = useState<'All' | 'Inside' | 'Exited'>('All');
  const [search, setSearch] = useState('');

  const todayLogs = useMemo(
    () => footfallLogs.filter((f) => f.date === today),
    [footfallLogs, today]
  );
  const insideNowCount = useMemo(
    () => footfallLogs.filter((f) => f.status === 'Inside').length,
    [footfallLogs]
  );
  const studentVisitsToday = useMemo(
    () => todayLogs.filter((f) => f.visitorType === 'Student').length,
    [todayLogs]
  );
  const staffFacultyToday = useMemo(
    () => todayLogs.filter((f) => f.visitorType === 'Staff' || f.visitorType === 'Faculty').length,
    [todayLogs]
  );

  const zoneBreakdown = useMemo(() => {
    const map = new Map<string, number>();
    footfallLogs
      .filter((f) => f.status === 'Inside')
      .forEach((f) => {
        map.set(f.zone, (map.get(f.zone) ?? 0) + 1);
      });
    return ZONES.map((z) => ({ zone: z, count: map.get(z) ?? 0 }));
  }, [footfallLogs]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return footfallLogs.filter((f) => {
      if (dateFilter && f.date !== dateFilter) return false;
      if (statusFilter !== 'All' && f.status !== statusFilter) return false;
      if (!q) return true;
      return (
        f.visitorName.toLowerCase().includes(q) ||
        f.visitorCode.toLowerCase().includes(q) ||
        f.visitNo.toLowerCase().includes(q) ||
        f.department.toLowerCase().includes(q) ||
        f.purpose.toLowerCase().includes(q)
      );
    });
  }, [footfallLogs, dateFilter, statusFilter, search]);

  const handleQuickScanSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const code = scanInput.trim();
    if (!code) {
      onNotify('Enter Member Card No., Roll No., RFID UID, or Student Name.');
      return;
    }
    if(saving.current)return;
    if(!purpose || !zone){onNotify('Save a library purpose and zone before recording a visit.');return;}
    saving.current=true;
    try {
    const res = await onCheckInOut({
      visitorCode: code,
      visitorName: walkInName.trim() || undefined,
      visitorType: walkInType,
      department: walkInDept.trim() || undefined,
      purpose,
      zone,
    });
    if (res) {
      setScanInput('');
      setWalkInName('');
      setWalkInDept('');
    }
    } catch(error:any){onNotify(error.message || 'Unable to save visit.');} finally {saving.current=false;}
  };

  return (
    <div className={styles.modulePage}>
      <div className={styles.topHeaderRow}>
        <div className={styles.pageHeadingGroup}>
          <h1 className={styles.pageTitle}>Daily Footfall &amp; Gate Entry-Exit Counter</h1>
          <p className={styles.pageSub}>
            Real-time student &amp; staff check-in/check-out register, live inside-library headcount, and zone occupancy
          </p>
        </div>
        <div className={styles.actionsWrap}>
          <button
            type="button"
            className={`${styles.btn} ${styles.btnTintEmerald}`}
            onClick={() => {
              exportCsvFile(
                `library-footfall-${dateFilter || 'all'}.csv`,
                ['Visit No', 'Date', 'Visitor Code', 'Name', 'Role', 'Department', 'Purpose', 'Zone', 'Entry Time', 'Exit Time', 'Status'],
                filtered.map((f) => [
                  f.visitNo,
                  f.date,
                  f.visitorCode,
                  f.visitorName,
                  f.visitorType,
                  f.department,
                  f.purpose,
                  f.zone,
                  f.entryTime,
                  f.exitTime || '',
                  f.status,
                ])
              );
              onNotify('Exported Daily Footfall Register CSV');
            }}
          >
            <Download size={14} />
            <span>Export Footfall CSV</span>
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="row g-3">
        <div className="col-6 col-xl-3">
          <div className={`${styles.kpiCard} ${styles.kpiCardBlue}`}>
            <div className={styles.kpiLabel}>INSIDE LIBRARY NOW</div>
            <div className={`${styles.kpiValue} ${styles.kpiValueBlue}`}>{insideNowCount}</div>
            <div className={styles.kpiSub}>Active unchecked-out visitors</div>
          </div>
        </div>
        <div className="col-6 col-xl-3">
          <div className={`${styles.kpiCard} ${styles.kpiCardEmerald}`}>
            <div className={styles.kpiLabel}>TODAY&apos;S TOTAL VISITS</div>
            <div className={`${styles.kpiValue} ${styles.kpiValueEmerald}`}>{todayLogs.length}</div>
            <div className={styles.kpiSub}>{formatShortDate(today)}</div>
          </div>
        </div>
        <div className="col-6 col-xl-3">
          <div className={`${styles.kpiCard} ${styles.kpiCardPurple}`}>
            <div className={styles.kpiLabel}>STUDENTS TODAY</div>
            <div className={`${styles.kpiValue} ${styles.kpiValuePurple}`}>{studentVisitsToday}</div>
            <div className={styles.kpiSub}>Campus reading &amp; borrowing</div>
          </div>
        </div>
        <div className="col-6 col-xl-3">
          <div className={`${styles.kpiCard} ${styles.kpiCardAmber}`}>
            <div className={styles.kpiLabel}>FACULTY &amp; STAFF TODAY</div>
            <div className={`${styles.kpiValue} ${styles.kpiValueAmber}`}>{staffFacultyToday}</div>
            <div className={styles.kpiSub}>Teaching &amp; admin visitors</div>
          </div>
        </div>
      </div>

      {/* Gate Check-In / Check-Out Scanner Bar */}
      <div className="row g-3">
        <div className="col-12 col-lg-8">
          <form className={styles.cardBox} onSubmit={handleQuickScanSubmit}>
            <div className={styles.cardBoxHeader}>
              <h2 className={styles.cardBoxTitle}>
                <DoorOpen size={15} style={{ marginRight: 6, verticalAlign: '-2px', color: '#059669' }} />
                Quick Gate Check-In / Check-Out Toggle
              </h2>
              <span className={`${styles.pill} ${styles.pillIndigo}`}>
                Auto-detects Inside &rarr; Out
              </span>
            </div>
            <div className={styles.cardBoxBody}>
              <div className="row g-2 align-items-end">
                <div className="col-12 col-md-5">
                  <label className={styles.fieldLabel}>
                    Card No. / Roll No. / RFID UID / Name *
                  </label>
                  <input
                    className={styles.input}
                    value={scanInput}
                    onChange={(e) => setScanInput(e.target.value)}
                    placeholder="Scan e.g. MEM-2026-001 or type Roll No..."
                    list="footfall-members-list"
                  />
                  <datalist id="footfall-members-list">
                    {members.map((m) => (
                      <option key={m.id} value={m.cardNo}>
                        {m.name} ({m.type} · {m.department})
                      </option>
                    ))}
                  </datalist>
                </div>
                <div className="col-6 col-md-4">
                  <label className={styles.fieldLabel}>Visit Purpose</label>
                  <select
                    className={styles.select}
                    value={purpose}
                    onChange={(e) => setPurpose(e.target.value as FootfallPurpose)}
                  >
                    {PURPOSES.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="col-6 col-md-3">
                  <label className={styles.fieldLabel}>Library Zone</label>
                  <select
                    className={styles.select}
                    value={zone}
                    onChange={(e) => setZone(e.target.value)}
                  >
                    {ZONES.map((z) => (
                      <option key={z} value={z}>
                        {z}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Optional quick walk-in metadata */}
                <div className="col-12 col-md-5">
                  <label className={styles.fieldLabel}>Walk-In Full Name (if new Roll No.)</label>
                  <input
                    className={styles.input}
                    value={walkInName}
                    onChange={(e) => setWalkInName(e.target.value)}
                    placeholder="Optional for registered cards"
                  />
                </div>
                <div className="col-6 col-md-3">
                  <label className={styles.fieldLabel}>Role (Walk-In)</label>
                  <select
                    className={styles.select}
                    value={walkInType}
                    onChange={(e) => setWalkInType(e.target.value as MemberType)}
                  >
                    <option value="Student">Student</option>
                    <option value="Staff">Staff</option>
                    <option value="Faculty">Faculty</option>
                    <option value="Researcher">Researcher</option>
                  </select>
                </div>
                <div className="col-6 col-md-2">
                  <label className={styles.fieldLabel}>Class / Dept</label>
                  <input
                    className={styles.input}
                    value={walkInDept}
                    onChange={(e) => setWalkInDept(e.target.value)}
                    placeholder="Class 10-A"
                  />
                </div>
                <div className="col-12 col-md-2">
                  <button
                    type="submit"
                    className={`${styles.btn} ${styles.btnSuccess}`}
                    style={{ width: '100%', justifyContent: 'center' }}
                  >
                    <LogIn size={14} />
                    <span>Log Entry/Exit</span>
                  </button>
                </div>
              </div>

              <div className="d-flex flex-wrap gap-2 mt-3 pt-2 border-top align-items-center">
                <span className={styles.cellSub}>1-Click Demo Tap:</span>
                {members.slice(0, 4).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    className={`${styles.btn} ${styles.btnTintCyan} ${styles.btnSm}`}
                    onClick={async () => {
                      if(saving.current)return;
                      if(!purpose || !zone){onNotify('Select a database purpose and zone.');return;}
                      saving.current=true;
                      try{await onCheckInOut({visitorCode:m.cardNo,purpose,zone});}
                      catch(error:any){onNotify(error.message || 'Unable to save visit.');}
                      finally{saving.current=false;}
                    }}
                  >
                    <UserCheck size={12} />
                    <span>
                      {m.name.split(' ')[0]} ({m.type})
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </form>
        </div>

        <div className="col-12 col-lg-4">
          <div className={styles.cardBox} style={{ height: '100%' }}>
            <div className={styles.cardBoxHeader}>
              <h2 className={styles.cardBoxTitle}>
                <Users size={15} style={{ marginRight: 6, verticalAlign: '-2px', color: '#4f46e5' }} />
                Live Occupancy by Zone
              </h2>
            </div>
            <div className={styles.cardBoxBody} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {zoneBreakdown.map((item) => (
                <div
                  key={item.zone}
                  className="d-flex align-items-center justify-content-between p-2 rounded border bg-light"
                >
                  <span style={{ fontSize: 12.5, fontWeight: 600, color: '#0f172a' }}>{item.zone}</span>
                  <span className={getPillToneClass(item.count > 0 ? 'green' : 'slate')}>
                    {item.count} Inside
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Footfall Table */}
      <div className={styles.cardBox}>
        <div className={styles.cardBoxHeader}>
          <h2 className={styles.cardBoxTitle}>Gate Entry-Exit Register ({filtered.length})</h2>
          <div className="d-flex flex-wrap align-items-center gap-2">
            <div className={styles.searchWrap} style={{ minWidth: 200 }}>
              <Search className={styles.searchIcon} />
              <input
                className={styles.searchInput}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search visitor, card, purpose..."
              />
            </div>
            <input
              type="date"
              className={styles.input}
              style={{ width: 145 }}
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              aria-label="Filter by date"
            />
            {dateFilter && (
              <button
                type="button"
                className={`${styles.btn} ${styles.btnOutline} ${styles.btnSm}`}
                onClick={() => setDateFilter('')}
              >
                All Dates
              </button>
            )}
            <div className={styles.segmented}>
              {(['All', 'Inside', 'Exited'] as const).map((s) => (
                <button
                  key={s}
                  type="button"
                  className={`${styles.tabBtn} ${statusFilter === s ? styles.tabBtnActive : ''}`}
                  onClick={() => setStatusFilter(s)}
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className={`${styles.tableWrap} table-responsive`}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Visit #</th>
                <th>Visitor</th>
                <th>Role &amp; Dept</th>
                <th>Purpose &amp; Zone</th>
                <th>Entry Time</th>
                <th>Exit Time</th>
                <th>Status</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={8} className={styles.emptyRow}>
                    No gate footfall logs match the current filter.
                  </td>
                </tr>
              ) : (
                filtered.map((f) => (
                  <tr key={f.id}>
                    <td className={styles.tabNums}>
                      <div className={styles.cellPrimary}>{f.visitNo}</div>
                      <div className={styles.cellSub}>{formatShortDate(f.date)}</div>
                    </td>
                    <td>
                      <div className={styles.cellPrimary}>{f.visitorName}</div>
                      <div className={styles.cellSub}>{f.visitorCode}</div>
                    </td>
                    <td>
                      <span className={getPillToneClass(f.visitorType === 'Student' ? 'indigo' : 'amber')}>
                        {f.visitorType}
                      </span>
                      <div className={styles.cellSub}>{f.department}</div>
                    </td>
                    <td>
                      <div className={styles.cellPrimary}>{f.purpose}</div>
                      <div className={styles.cellSub}>{f.zone}</div>
                    </td>
                    <td className={`${styles.tabNums} ${styles.cellPrimary}`}>{f.entryTime}</td>
                    <td className={styles.tabNums}>{f.exitTime || '—'}</td>
                    <td>
                      <span className={getPillToneClass(f.status === 'Inside' ? 'green' : 'slate')}>
                        {f.status}
                      </span>
                    </td>
                    <td>
                      {f.status === 'Inside' ? (
                        <button
                          type="button"
                          className={`${styles.btn} ${styles.btnTintRose} ${styles.btnSm}`}
                          onClick={() => {void onMarkExit(f.id).catch((error:any)=>onNotify(error.message));}}
                        >
                          <LogOut size={12} />
                          <span>Check Out</span>
                        </button>
                      ) : (
                        <span className={styles.cellSub}>Completed</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
