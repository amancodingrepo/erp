import { LibraryBarcode } from './LibraryBarcode';
import { printLibraryDocument } from './ModuleShared';
import { FormEvent, useMemo, useState } from 'react';
import {
  CreditCard,
  Download,
  Edit3,
  Eye,
  FileCheck,
  Plus,
  Printer,
  RefreshCw,
  Search,
  UserCheck,
  UserX,
  X,
} from 'lucide-react';
import {
  addDaysISO,
  Book,
  CirculationRecord,
  FineRecord,
  formatINR,
  formatShortDate,
  LibrarySettings,
  Member,
  MemberStatus,
  MemberType,
  TODAY_ISO,
} from '../types';
import {
  exportCsvFile,
  getPillToneClass,
  GuideButton,
  ModulePagination,
} from './ModuleShared';
import {exportNoDuesCertificatePdf} from './BarcodeLabelsPdf';
import styles from './LibraryStyles.module.css';

interface MembersModuleProps {
  members: Member[];
  books: Book[];
  circulations: CirculationRecord[];
  fines: FineRecord[];
  settings: LibrarySettings;
  onAddMember: (member: Omit<Member, 'id'>) => void;
  onUpdateMember: (member: Member) => void;
  onToggleStatus: (memberId: number, status: MemberStatus) => void;
  onIssueToMember: (memberId: number) => void;
  onNotify: (msg: string) => void;
  onCheckNoDues: (memberId:number) => Promise<any>;
}

export function MembersModule({
  members,
  books,
  circulations,
  fines,
  settings,
  onAddMember,
  onUpdateMember,
  onToggleStatus,
  onIssueToMember,
  onNotify,
  onCheckNoDues,
}: MembersModuleProps) {
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'All' | MemberType>('All');
  const [statusFilter, setStatusFilter] = useState<'All' | MemberStatus>('All');
  const [page, setPage] = useState(1);

  const [detailMemberId, setDetailMemberId] = useState<number | null>(null);
  const [detailTab, setDetailTab] = useState<'loans' | 'fines' | 'card'>('loans');
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<Member | null>(null);

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [department, setDepartment] = useState('');
  const [mType, setMType] = useState<MemberType>('Student');
  const [expiryDate, setExpiryDate] = useState('');
  const [address, setAddress] = useState('');
  const [rfidCardUid, setRfidCardUid] = useState('');
  const [err, setErr] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return members.filter((m) => {
      if (typeFilter !== 'All' && m.type !== typeFilter) return false;
      if (statusFilter !== 'All' && m.status !== statusFilter) return false;
      if (q) {
        const hit =
          m.name.toLowerCase().includes(q) ||
          m.cardNo.toLowerCase().includes(q) ||
          (m.rfidCardUid ?? '').toLowerCase().includes(q) ||
          m.department.toLowerCase().includes(q) ||
          m.email.toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [members, search, typeFilter, statusFilter]);

  const activeMember = detailMemberId
    ? members.find((m) => m.id === detailMemberId) ?? null
    : null;

  const openAdd = () => {
    setEditing(null);
    setName('');
    setEmail('');
    setPhone('');
    setDepartment('');
    setMType('Student');
    setExpiryDate(addDaysISO(TODAY_ISO, 365));
    setAddress('');
    setRfidCardUid('');
    setErr(null);
    setShowForm(true);
  };

  const openEdit = (m: Member) => {
    setEditing(m);
    setName(m.name);
    setEmail(m.email);
    setPhone(m.phone);
    setDepartment(m.department);
    setMType(m.type);
    setExpiryDate(m.expiryDate);
    setAddress(m.address || '');
    setRfidCardUid(m.rfidCardUid || '');
    setErr(null);
    setShowForm(true);
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    try {
    if (!name.trim() || !department.trim()) {
      setErr('Member name and department are required.');
      return;
    }
    if (!expiryDate) {
      setErr('Choose the date this card stays valid.');
      return;
    }
    if (editing) {
      await onUpdateMember({
        ...editing,
        name: name.trim(),
        email: email.trim() || editing.email,
        phone: phone.trim() || editing.phone,
        department: department.trim(),
        type: mType,
        expiryDate,
        address: address.trim() || undefined,
        rfidCardUid: rfidCardUid.trim().toUpperCase(),
      });
      setShowForm(false);
      return;
    }

    await onAddMember({
      cardNo: '',
      rfidCardUid: rfidCardUid.trim().toUpperCase(),
      name: name.trim(),
      email: email.trim(),
      phone: phone.trim(),
      department: department.trim(),
      type: mType,
      status: 'Active',
      joinedDate: TODAY_ISO,
      expiryDate,
      address: address.trim() || undefined,
    });
    setShowForm(false);
    } catch { /* The controller displays the server error; retain this form. */ }
  };

  if (activeMember) {
    const policy = settings.policies[activeMember.type];
    const memberLoans = circulations.filter((c) => c.memberId === activeMember.id);
    const activeLoans = memberLoans.filter(
      (c) => c.status === 'Issued' || c.status === 'Overdue'
    );
    const memberFines = fines.filter((f) => f.memberId === activeMember.id);
    const unpaidSum = memberFines
      .filter((f) => f.status === 'Unpaid')
      .reduce((s, f) => s + f.amount, 0);

    return (
      <div className={styles.modulePage}>
        <div className={styles.topHeaderRow}>
          <div className={styles.pageHeadingGroup}>
            <h1 className={styles.pageTitle}>Member Profile</h1>
            <p className={styles.pageSub}>
              {activeMember.cardNo} · {activeMember.type} Membership
            </p>
          </div>
          <div className={styles.actionsWrap}>
            <button
              type="button"
              className={`${styles.btn} ${styles.btnOutline}`}
              onClick={() => openEdit(activeMember)}
            >
              <Edit3 size={14} />
              <span>Edit</span>
            </button>
            <button
              type="button"
              className={`${styles.btn} ${styles.btnOutline}`}
              onClick={async () => { try {
                const nextExpiry = addDaysISO(activeMember.expiryDate, 365);
                await onUpdateMember({ ...activeMember, expiryDate: nextExpiry, status: 'Active' });
                onNotify(`Renewed ${activeMember.cardNo} validity until ${formatShortDate(nextExpiry)}`);
              } catch { /* Controller reports rejection. */ } }}
            >
              <RefreshCw size={14} />
              <span>Renew +1 Yr</span>
            </button>
            <button
              type="button"
              className={`${styles.btn} ${styles.btnOutline}`}
              onClick={async () => {
                try {
                  const clearance=await onCheckNoDues(activeMember.id);
                  exportNoDuesCertificatePdf(clearance.member || activeMember, clearance.settings || settings, undefined, clearance);
                  onNotify(`Downloaded No-Dues Clearance Certificate PDF for ${activeMember.cardNo}`);
                }catch(error:any){onNotify(error.message || 'Unable to issue No-Dues certificate.');}
              }}
            >
              <FileCheck size={14} />
              <span>No-Dues PDF</span>
            </button>
            <button
              type="button"
              className={`${styles.btn} ${styles.btnOutline}`}
              onClick={(e) => {
                setDetailTab('card');
                onNotify(`Preparing Library ID Card print for ${activeMember.cardNo}`);
                const trigger = e.currentTarget;
                requestAnimationFrame(() => printLibraryDocument(trigger));
              }}
            >
              <Printer size={14} />
              <span>Print ID Card</span>
            </button>
            {activeMember.status === 'Active' ? (
              <button
                type="button"
                className={`${styles.btn} ${styles.btnDanger}`}
                onClick={() => { void Promise.resolve(onToggleStatus(activeMember.id, 'Suspended')).catch(() => {}); }}
              >
                <UserX size={14} />
                <span>Suspend</span>
              </button>
            ) : (
              <button
                type="button"
                className={`${styles.btn} ${styles.btnPrimary}`}
                onClick={() => { void Promise.resolve(onToggleStatus(activeMember.id, 'Active')).catch(() => {}); }}
              >
                <UserCheck size={14} />
                <span>Activate</span>
              </button>
            )}
          </div>
        </div>

        <div className={styles.centerWrap}>
          <div className={styles.cardBox}>
            <div className={styles.cardBoxHeader}>
              <div>
                <div className="d-flex flex-wrap align-items-center gap-2">
                  <h2 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>
                    {activeMember.name}
                  </h2>
                  <span
                    className={getPillToneClass(
                      activeMember.status === 'Active' ? 'green' : 'red'
                    )}
                  >
                    {activeMember.status}
                  </span>
                </div>
                <div className={styles.cellSub}>
                  {activeMember.cardNo} · {activeMember.department} · {activeMember.type}
                </div>
              </div>
              <button
                type="button"
                className={`${styles.btn} ${styles.btnPrimary} ${styles.btnSm}`}
                disabled={activeMember.status !== 'Active'}
                onClick={() => { void Promise.resolve(onIssueToMember(activeMember.id)).catch(() => {}); }}
              >
                <Plus size={14} />
                <span>Issue Book</span>
              </button>
            </div>

            <div style={{ padding: '10px 16px', borderBottom: '1px solid #f1f5f9' }}>
              <div className="row g-2">
                <div className="col-6 col-md-3">
                  <div className={styles.detailKpiBox}>
                    <div className={styles.kpiLabel}>Active Quota</div>
                    <div className={styles.cellPrimary} style={{ fontSize: 15 }}>
                      {activeLoans.length} / {policy.maxBooks}
                    </div>
                  </div>
                </div>
                <div className="col-6 col-md-3">
                  <div className={styles.detailKpiBox}>
                    <div className={styles.kpiLabel}>Loan Period</div>
                    <div className={styles.cellPrimary} style={{ fontSize: 15 }}>
                      {policy.loanDays} Days
                    </div>
                  </div>
                </div>
                <div className="col-6 col-md-3">
                  <div className={styles.detailKpiBox}>
                    <div className={styles.kpiLabel}>Total Borrowed</div>
                    <div className={styles.cellPrimary} style={{ fontSize: 15 }}>
                      {memberLoans.length} books
                    </div>
                  </div>
                </div>
                <div className="col-6 col-md-3">
                  <div className={styles.detailKpiBox}>
                    <div className={styles.kpiLabel}>Pending Fines</div>
                    <div
                      className={`${styles.cellPrimary} ${
                        unpaidSum > 0 ? styles.summaryCrimson : styles.summaryGreen
                      }`}
                      style={{ fontSize: 15 }}
                    >
                      {formatINR(unpaidSum)}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div className="row g-0">
              <div className={`col-12 col-md-5 ${styles.detailSplitCol}`}>
                <div className={styles.cardBoxTitle} style={{ marginBottom: 8 }}>
                  Contact &amp; Card Metadata
                </div>
                <div className={styles.kvRow}>
                  <span className={styles.kvKey}>Library Card</span>
                  <span className={styles.kvVal}>{activeMember.cardNo}</span>
                </div>
                <div className={styles.kvRow}>
                  <span className={styles.kvKey}>Email</span>
                  <span className={styles.kvVal}>{activeMember.email}</span>
                </div>
                <div className={styles.kvRow}>
                  <span className={styles.kvKey}>Phone</span>
                  <span className={styles.kvVal}>{activeMember.phone}</span>
                </div>
                <div className={styles.kvRow}>
                  <span className={styles.kvKey}>Joined / Valid Till</span>
                  <span className={styles.kvVal}>
                    {formatShortDate(activeMember.joinedDate)} →{' '}
                    {formatShortDate(activeMember.expiryDate)}
                  </span>
                </div>
                <div className={styles.kvRow}>
                  <span className={styles.kvKey}>RFID Smart Card</span>
                  <span className={`${styles.kvVal} ${styles.tabNums}`}>
                    {activeMember.rfidCardUid ? activeMember.rfidCardUid : 'Not paired'}
                  </span>
                </div>
              </div>

              <div className={`col-12 col-md-7 ${styles.detailSplitColLast}`}>
                <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-2">
                  <div className={styles.segmented}>
                    <button
                      type="button"
                      className={`${styles.tabBtn} ${detailTab === 'loans' ? styles.tabBtnActive : ''}`}
                      style={{ height: 26, fontSize: 11.5 }}
                      onClick={() => setDetailTab('loans')}
                    >
                      Loans ({memberLoans.length})
                    </button>
                    <button
                      type="button"
                      className={`${styles.tabBtn} ${detailTab === 'fines' ? styles.tabBtnActive : ''}`}
                      style={{ height: 26, fontSize: 11.5 }}
                      onClick={() => setDetailTab('fines')}
                    >
                      Fines ({memberFines.length})
                    </button>
                    <button
                      type="button"
                      className={`${styles.tabBtn} ${detailTab === 'card' ? styles.tabBtnActive : ''}`}
                      style={{ height: 26, fontSize: 11.5 }}
                      onClick={() => setDetailTab('card')}
                    >
                      ID Card
                    </button>
                  </div>
                </div>

                {detailTab === 'loans' && (
                  <div className={styles.tableWrap}>
                    <table className={styles.table}>
                      <thead>
                        <tr>
                          <th>Loan #</th>
                          <th>Book</th>
                          <th>Due / Ret</th>
                          <th>Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {memberLoans.length === 0 ? (
                          <tr>
                            <td colSpan={4} className={styles.emptyRow}>
                              No loans yet.
                            </td>
                          </tr>
                        ) : (
                          memberLoans.map((l) => (
                            <tr key={l.id}>
                              <td className={styles.tabNums}>{l.loanNo}</td>
                              <td>
                                <div className={styles.cellPrimary}>
                                  {books.find((b) => b.id === l.bookId)?.title}
                                </div>
                                <div className={styles.cellSub}>{l.accessionNo}</div>
                              </td>
                              <td className={styles.tabNums}>
                                {l.returnDate
                                  ? formatShortDate(l.returnDate)
                                  : formatShortDate(l.dueDate)}
                              </td>
                              <td>
                                <span
                                  className={getPillToneClass(
                                    l.status === 'Returned'
                                      ? 'green'
                                      : l.status === 'Overdue'
                                        ? 'red'
                                        : 'indigo'
                                  )}
                                >
                                  {l.status}
                                </span>
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                )}

                {detailTab === 'fines' && (
                  <div className={styles.tableWrap}>
                    <table className={styles.table}>
                      <thead>
                        <tr>
                          <th>Fine #</th>
                          <th>Reason</th>
                          <th className={styles.numRight}>Amount</th>
                          <th>Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {memberFines.length === 0 ? (
                          <tr>
                            <td colSpan={4} className={styles.emptyRow}>
                              Zero fine history for this member.
                            </td>
                          </tr>
                        ) : (
                          memberFines.map((f) => (
                            <tr key={f.id}>
                              <td className={styles.tabNums}>
                                <div>{f.fineNo}</div>
                                {f.receiptNo && <div className={styles.cellSub}>{f.receiptNo}</div>}
                              </td>
                              <td>
                                <div className={styles.cellPrimary}>{f.reason}</div>
                                <div className={styles.cellSub}>{f.bookTitle || f.createdDate}</div>
                              </td>
                              <td className={`${styles.numRight} ${styles.tabNums}`}>
                                {formatINR(f.amount)}
                              </td>
                              <td>
                                <span
                                  className={getPillToneClass(
                                    f.status === 'Paid' ? 'green' : f.status === 'Unpaid' ? 'red' : 'slate'
                                  )}
                                >
                                  {f.status}
                                </span>
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                )}

                {detailTab === 'card' && (
                  <div data-library-print="member-card"
                    style={{
                      border: '1px solid #c7d2fe',
                      borderRadius: 10,
                      padding: 14,
                      background: 'linear-gradient(135deg, #f8fafc 0%, #eef2ff 100%)',
                    }}
                  >
                    <div className="d-flex justify-content-between align-items-start mb-2">
                      <div>
                        <div style={{ fontSize: 11, fontWeight: 700, color: '#1e2978', letterSpacing: '0.04em' }}>
                          {settings.libraryName.toUpperCase()} · MEMBER ID CARD
                        </div>
                        <div className={styles.cellPrimary} style={{ fontSize: 16, marginTop: 2 }}>
                          {activeMember.name}
                        </div>
                        <div className={styles.cellSub}>
                          {activeMember.department} · {activeMember.type} Tier
                        </div>
                      </div>
                      <span
                        className={getPillToneClass(activeMember.status === 'Active' ? 'green' : 'red')}
                      >
                        {activeMember.status}
                      </span>
                    </div>
                    <div className="d-flex justify-content-between align-items-end mt-3 pt-2" style={{ borderTop: '1px dashed #cbd5e1' }}>
                      <div>
                        <div className={styles.cellSub}>Card No: {activeMember.cardNo}</div>
                        <div className={styles.cellSub}>
                          Valid Till: {formatShortDate(activeMember.expiryDate)}
                        </div>
                        {activeMember.rfidCardUid && <div className={styles.cellSub} style={{color:'#1e2978',fontWeight:600}}>RFID Chip: {activeMember.rfidCardUid}</div>}
                      </div>
                      <div style={{ textAlign: 'right' }}>
                        <LibraryBarcode value={activeMember.cardNo} height={22} width={112} margin={0} />
                        <div className={styles.cellSub} style={{ fontSize: 10 }}>
                          {activeMember.cardNo}
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>

          <button
            type="button"
            className={styles.backLink}
            onClick={() => setDetailMemberId(null)}
          >
            ← Back to Members
          </button>
        </div>
      </div>
    );
  }

  const pageSize = 8;
  const safePage = Math.min(page, Math.max(1, Math.ceil(filtered.length / pageSize)));
  const paged = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);

  return (
    <div className={styles.modulePage}>
      <div className={styles.topHeaderRow}>
        <div className={styles.pageHeadingGroup}>
          <h1 className={styles.pageTitle}>Members &amp; Library Cards</h1>
          <p className={styles.pageSub}>
            Student, faculty, staff &amp; researcher profiles, quotas, and card validity
          </p>
        </div>
        <div className={styles.actionsWrap}>
          <button
            type="button"
            className={`${styles.btn} ${styles.btnTintEmerald}`}
            onClick={() => {
              exportCsvFile(
                'library-members.csv',
                ['Card No', 'Name', 'Type', 'Department', 'Email', 'Phone', 'Status', 'Expiry'],
                filtered.map((m) => [
                  m.cardNo,
                  m.name,
                  m.type,
                  m.department,
                  m.email,
                  m.phone,
                  m.status,
                  m.expiryDate,
                ])
              );
              onNotify('Exported Members CSV');
            }}
          >
            <Download size={14} />
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            className={`${styles.btn} ${styles.btnSuccess}`}
            onClick={openAdd}
          >
            <Plus size={15} />
            <span>Add Member</span>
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
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Card no., name, department, or email..."
            />
          </div>
          <select
            className={styles.filterSelect}
            value={typeFilter}
            onChange={(e) => {
              setTypeFilter(e.target.value as 'All' | MemberType);
              setPage(1);
            }}
          >
            <option value="All">All Types</option>
            <option value="Student">Student</option>
            <option value="Faculty">Faculty</option>
            <option value="Staff">Staff</option>
            <option value="Researcher">Researcher</option>
          </select>
          <select
            className={styles.filterSelect}
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as 'All' | MemberStatus);
              setPage(1);
            }}
          >
            <option value="All">All Status</option>
            <option value="Active">Active</option>
            <option value="Suspended">Suspended</option>
            <option value="Expired">Expired</option>
          </select>
        </div>
        <GuideButton
          title="Membership Quota Guide"
          steps={[
            'Each member tier inherits max books & loan days from Library Settings.',
            'Suspended or expired cards are automatically blocked at the Issue Desk.',
            'Click any member name to inspect active loans, unpaid fines, and ID card.',
          ]}
        />
      </div>

      <div className={styles.summaryBar}>
        <span className={styles.summaryStrong}>{filtered.length} members</span>
        <span className={styles.divider}>|</span>
        <span>
          Active:{' '}
          <span className={styles.summaryGreen}>
            {members.filter((m) => m.status === 'Active').length}
          </span>
        </span>
        <span>
          Suspended:{' '}
          <span className={styles.summaryCrimson}>
            {members.filter((m) => m.status === 'Suspended').length}
          </span>
        </span>
      </div>

      <div className={styles.tableCard}>
        <div className={`${styles.tableWrap} d-none d-md-block`}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Card #</th>
                <th>Member Name &amp; Dept</th>
                <th>Tier</th>
                <th className={styles.numRight}>Active Loans</th>
                <th className={styles.numRight}>Pending Fines</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {paged.map((m) => {
                const activeCount = circulations.filter(
                  (c) =>
                    c.memberId === m.id &&
                    (c.status === 'Issued' || c.status === 'Overdue')
                ).length;
                const unpaid = fines
                  .filter((f) => f.memberId === m.id && f.status === 'Unpaid')
                  .reduce((s, f) => s + f.amount, 0);
                const maxQuota = settings.policies[m.type].maxBooks;
                return (
                  <tr key={m.id}>
                    <td className={styles.tabNums}>
                      <div className={styles.cellPrimary}>{m.cardNo}</div>
                      <div className={styles.cellSub}>
                        Exp {formatShortDate(m.expiryDate)}
                      </div>
                    </td>
                    <td>
                      <button
                        type="button"
                        className={styles.cellLink}
                        onClick={() => setDetailMemberId(m.id)}
                      >
                        {m.name}
                      </button>
                      <div className={styles.cellSub}>
                        {m.department} · {m.phone}
                      </div>
                    </td>
                    <td>
                      <span className={getPillToneClass('indigo')}>{m.type}</span>
                    </td>
                    <td className={`${styles.numRight} ${styles.tabNums}`}>
                      {activeCount} / {maxQuota}
                    </td>
                    <td
                      className={`${styles.numRight} ${styles.tabNums} ${
                        unpaid > 0 ? styles.summaryCrimson : ''
                      }`}
                    >
                      {formatINR(unpaid)}
                    </td>
                    <td>
                      <span
                        className={getPillToneClass(
                          m.status === 'Active' ? 'green' : 'red'
                        )}
                      >
                        {m.status}
                      </span>
                    </td>
                    <td>
                      <div className={styles.actionGroup}>
                        <button
                          type="button"
                          className={styles.actionIconBtn}
                          title="View Member"
                          onClick={() => setDetailMemberId(m.id)}
                        >
                          <Eye size={14} />
                        </button>
                        <span className={styles.actionSep} />
                        <button
                          type="button"
                          className={styles.actionIconBtn}
                          disabled={m.status !== 'Active'}
                          onClick={() => { void Promise.resolve(onIssueToMember(m.id)).catch(() => {}); }}
                        >
                          Issue
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Mobile Card View */}
        <div className={`${styles.mobileList} d-block d-md-none`}>
          {paged.map((m) => {
            const activeCount = circulations.filter(
              (c) =>
                c.memberId === m.id &&
                (c.status === 'Issued' || c.status === 'Overdue')
            ).length;
            const unpaid = fines
              .filter((f) => f.memberId === m.id && f.status === 'Unpaid')
              .reduce((s, f) => s + f.amount, 0);
            return (
              <div key={m.id} className={styles.mobileCard}>
                <div className={styles.mobileCardHeader}>
                  <div>
                    <div className={styles.cellSub}>
                      {m.cardNo} · {m.type}
                    </div>
                    <button
                      type="button"
                      className={styles.cellLink}
                      onClick={() => setDetailMemberId(m.id)}
                    >
                      {m.name}
                    </button>
                    <div className={styles.cellSub}>{m.department}</div>
                  </div>
                  <span
                    className={getPillToneClass(m.status === 'Active' ? 'green' : 'red')}
                  >
                    {m.status}
                  </span>
                </div>
                <div className="row g-2">
                  <div className="col-6">
                    <div className={styles.mobileMetric}>
                      <span className={styles.mobileMetricLabel}>Active Loans</span>
                      <span className={styles.mobileMetricVal}>
                        {activeCount} / {settings.policies[m.type].maxBooks}
                      </span>
                    </div>
                  </div>
                  <div className="col-6">
                    <div className={styles.mobileMetric}>
                      <span className={styles.mobileMetricLabel}>Pending Fine</span>
                      <span className={styles.mobileMetricVal}>{formatINR(unpaid)}</span>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        <ModulePagination
          page={safePage}
          pageSize={pageSize}
          totalCount={filtered.length}
          itemLabel="members"
          onPageChange={setPage}
        />
      </div>

      {showForm && (
        <div className={styles.backdrop} role="dialog" aria-modal="true">
          <form className={styles.modal} onSubmit={handleSave}>
            <div className={styles.modalHeader}>
              <h3 className={styles.modalTitle}>
                <CreditCard size={15} style={{ marginRight: 6, verticalAlign: '-2px' }} />
                {editing ? `Edit Member — ${editing.cardNo}` : 'Register Library Member'}
              </h3>
              <button
                type="button"
                className={styles.modalCloseBtn}
                onClick={() => setShowForm(false)}
              >
                <X size={16} />
              </button>
            </div>
            <div className={styles.modalBody}>
              <div className="row g-2">
                <div className="col-12 col-sm-7">
                  <label className={styles.fieldLabel}>Full Name *</label>
                  <input
                    className={styles.input}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Member full name"
                  />
                </div>
                <div className="col-12 col-sm-5">
                  <label className={styles.fieldLabel}>Membership Tier</label>
                  <select
                    className={styles.select}
                    value={mType}
                    onChange={(e) => setMType(e.target.value as MemberType)}
                  >
                    <option value="Student">Student</option>
                    <option value="Faculty">Faculty</option>
                    <option value="Staff">Staff</option>
                    <option value="Researcher">Researcher</option>
                  </select>
                </div>
                <div className="col-12 col-sm-6">
                  <label className={styles.fieldLabel}>Department *</label>
                  <input
                    className={styles.input}
                    value={department}
                    onChange={(e) => setDepartment(e.target.value)}
                    placeholder="e.g. Computer Science"
                  />
                </div>
                <div className="col-12 col-sm-6">
                  <label className={styles.fieldLabel}>Card Valid Until</label>
                  <input
                    type="date"
                    className={styles.input}
                    value={expiryDate}
                    onChange={(e) => setExpiryDate(e.target.value)}
                  />
                </div>
                <div className="col-12 col-sm-6">
                  <label className={styles.fieldLabel}>Email</label>
                  <input
                    type="email"
                    className={styles.input}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                </div>
                <div className="col-12 col-sm-6">
                  <label className={styles.fieldLabel}>Phone</label>
                  <input
                    className={styles.input}
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                  />
                </div>
                <div className="col-12 col-sm-7">
                  <label className={styles.fieldLabel}>Address / Hostel</label>
                  <input
                    className={styles.input}
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                  />
                </div>
                <div className="col-12 col-sm-5">
                  <label className={styles.fieldLabel}>RFID Smart Card UID</label>
                  <input
                    className={styles.input}
                    value={rfidCardUid}
                    onChange={(e) => setRfidCardUid(e.target.value)}
                    placeholder="e.g. RF-MEM-009"
                  />
                </div>
              </div>
              {err && <div className={styles.errorText}>{err}</div>}
            </div>
            <div className={styles.modalFooter}>
              <span />
              <div className="d-flex gap-2">
                <button
                  type="button"
                  className={`${styles.btn} ${styles.btnOutline}`}
                  onClick={() => setShowForm(false)}
                >
                  Cancel
                </button>
                <button type="submit" className={`${styles.btn} ${styles.btnPrimary}`}>
                  {editing ? 'Save Changes' : 'Issue Card'}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
