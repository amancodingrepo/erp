import { printLibraryDocument } from './ModuleShared';
import { FormEvent, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  Barcode,
  BellRing,
  Camera,
  CheckCircle2,
  Copy,
  Download,
  Layers,
  Mail,
  MessageSquare,
  Plus,
  Printer,
  RefreshCw,
  Search,
  Send,
  X,
} from 'lucide-react';
import {
  addDaysISO,
  Book,
  BookCondition,
  CirculationRecord,
  countChargeableOverdueDays,
  diffDaysISO,
  FineRecord,
  getTodayISO,
  formatINR,
  formatShortDate,
  LibrarySettings,
  Member,
  MemberType,
  shiftOffHolidaysISO,
  TODAY_ISO,
} from '../types';
import {
  exportCsvFile,
  getPillToneClass,
  GuideButton,
  ModulePagination,
} from './ModuleShared';
import {CameraScannerModal} from './CameraScannerModal';
import styles from './LibraryStyles.module.css';

export interface IssueBookPayload {
  bookId: number;
  accessionNo: string;
  memberId?: number;
  borrowerName?: string;
  borrowerCode?: string;
  borrowerDepartment?: string;
  borrowerType?: MemberType;
  issueDate: string;
  dueDate: string;
  remarks?: string;
}

export interface BulkIssueBookPayload {
  items: Array<{
    bookId: number;
    accessionNo: string;
    memberId?: number;
    borrowerName?: string;
    borrowerCode?: string;
    borrowerDepartment?: string;
    borrowerType?: MemberType;
  }>;
  issueDate: string;
  dueDate: string;
  batchLabel?: string;
}

interface CirculationModuleProps {
  books: Book[];
  members: Member[];
  circulations: CirculationRecord[];
  fines?: FineRecord[];
  settings: LibrarySettings;
  issueModalOpen: boolean;
  preselectedBookId?: number;
  preselectedAccession?: string;
  preselectedMemberId?: number;
  onOpenIssueModal: (bookId?: number, accessionNo?: string, memberId?: number) => void;
  onCloseIssueModal: () => void;
  onIssueBook: (payload: IssueBookPayload) => Promise<unknown>;
  onBulkIssueBooks?: (payload: BulkIssueBookPayload) => Promise<unknown>;
  onReturnBook: (payload: {
    circulationId: number;
    returnDate: string;
    condition: BookCondition;
    damageFine: number;
    remarks?: string;
  }) => void;
  onRenewLoan: (circulationId: number) => void;
  onMarkLost: (circulationId: number) => void;
  onDispatchOverdueAlerts?: (circulationId?: number) => Promise<void> | void;
  onNotify: (msg: string) => void;
  onSendReminder: (circulationId: number) => Promise<void>;
}

export function CirculationModule({
  books,
  members,
  circulations,
  fines = [],
  settings,
  issueModalOpen,
  preselectedBookId,
  preselectedAccession,
  preselectedMemberId,
  onOpenIssueModal,
  onCloseIssueModal,
  onIssueBook,
  onBulkIssueBooks,
  onReturnBook,
  onRenewLoan,
  onMarkLost,
  onDispatchOverdueAlerts,
  onNotify,
  onSendReminder,
}: CirculationModuleProps) {
  const issuing=useRef(false);
  const [search, setSearch] = useState('');
  const [tab, setTab] = useState<'all' | 'active' | 'overdue' | 'returned'>('all');
  const [overdueOnly, setOverdueOnly] = useState(false);
  const [page, setPage] = useState(1);

  const isOpenAccess = settings.accessMode === 'open_all';

  // Fast Scanner Counter State
  const [scanMode, setScanMode] = useState<'issue' | 'return'>('return');
  const [scanCardInput, setScanCardInput] = useState('');
  const [scanBookInput, setScanBookInput] = useState('');
  const [scanCamTarget, setScanCamTarget] = useState<'card' | 'book' | null>(null);

  const [returnTarget, setReturnTarget] = useState<CirculationRecord | null>(null);
  const [returnDate, setReturnDate] = useState(TODAY_ISO);
  const [returnCondition, setReturnCondition] = useState<BookCondition>('Good');
  const [damageFee, setDamageFee] = useState('0');
  const [returnRemarks, setReturnRemarks] = useState('');

  const [slipLoan, setSlipLoan] = useState<CirculationRecord | null>(null);
  const [reminderLoan, setReminderLoan] = useState<
    (CirculationRecord & { book?: Book; member?: Member; overdueDays: number }) | null
  >(null);
  const [dispatchingAlerts, setDispatchingAlerts] = useState(false);

  // Issue form state synced when modal opens
  const [selBookId, setSelBookId] = useState<number>(preselectedBookId || 0);
  const [selAccession, setSelAccession] = useState<string>(preselectedAccession || '');
  const [selMemberId, setSelMemberId] = useState<number>(preselectedMemberId || 0);
  const [borrowerInputMode, setBorrowerInputMode] = useState<'quick' | 'member'>(
    preselectedMemberId ? 'member' : isOpenAccess ? 'quick' : 'member'
  );
  const [quickBorrowerName, setQuickBorrowerName] = useState('');
  const [quickBorrowerCode, setQuickBorrowerCode] = useState('');
  const [quickBorrowerDept, setQuickBorrowerDept] = useState('');
  const [quickBorrowerType, setQuickBorrowerType] = useState<MemberType>('Student');
  const [issueDate, setIssueDate] = useState(TODAY_ISO);
  const [customDueDate, setCustomDueDate] = useState('');
  const [issueRemarks, setIssueRemarks] = useState('');
  const [issueErr, setIssueErr] = useState<string | null>(null);

  // Book Bank / Bulk Class-Set Issue Modal State
  const [bulkModalOpen, setBulkModalOpen] = useState(false);
  const [bulkBatchLabel, setBulkBatchLabel] = useState('');
  const [bulkIssueDate, setBulkIssueDate] = useState(TODAY_ISO);
  const [bulkDueDate, setBulkDueDate] = useState(() =>
    settings.policies.Staff ? shiftOffHolidaysISO(addDaysISO(TODAY_ISO, settings.policies.Staff.loanDays), settings) : ''
  );
  const [bulkAssignMode, setBulkAssignMode] = useState<'custodian' | 'per_student'>('custodian');
  const [bulkCustodianMode, setBulkCustodianMode] = useState<'quick' | 'member'>(
    isOpenAccess ? 'quick' : 'member'
  );
  const [bulkCustodianMemberId, setBulkCustodianMemberId] = useState<number>(0);
  const [bulkCustodianName, setBulkCustodianName] = useState('');
  const [bulkCustodianCode, setBulkCustodianCode] = useState('');
  const [bulkCustodianDept, setBulkCustodianDept] = useState('');
  const [bulkCopySearch, setBulkCopySearch] = useState('');
  const [selectedBulkAccessions, setSelectedBulkAccessions] = useState<string[]>([]);
  const [perStudentAssigns, setPerStudentAssigns] = useState<
    Record<string, { memberId?: number; borrowerName: string; borrowerCode: string }>
  >({});
  const [bulkSubmitting, setBulkSubmitting] = useState(false);
  const [bulkErr, setBulkErr] = useState<string | null>(null);

  const effectiveBookId = selBookId || preselectedBookId || 0;
  const effectiveMemberId = selMemberId || preselectedMemberId || 0;
  const activeBorrowerMode =
    !isOpenAccess ? 'member' : preselectedMemberId ? 'member' : borrowerInputMode;

  const selectedBook = books.find((b) => b.id === effectiveBookId) ?? null;
  const availableCopies = selectedBook
    ? selectedBook.copies.filter((c) => c.status === 'Available')
    : [];
  const effectiveAccession =
    (selAccession && availableCopies.some((c) => c.accessionNo === selAccession)
      ? selAccession
      : preselectedAccession && availableCopies.some((c) => c.accessionNo === preselectedAccession)
        ? preselectedAccession
        : availableCopies[0]?.accessionNo) || '';

  const selectedMember = members.find((m) => m.id === effectiveMemberId) ?? null;
  const effectiveBorrowerType: MemberType =
    activeBorrowerMode === 'quick'
      ? quickBorrowerType
      : selectedMember?.type ?? 'Student';
  const memberPolicy = settings.policies[effectiveBorrowerType] ?? settings.policies.Student;
  const memberActiveLoans = selectedMember
    ? circulations.filter(
        (c) =>
          c.memberId === selectedMember.id &&
          (c.status === 'Issued' || c.status === 'Overdue')
      ).length
    : 0;
  const memberUnpaidFines = selectedMember
    ? fines
        .filter((f) => f.memberId === selectedMember.id && f.status === 'Unpaid')
        .reduce((sum, f) => sum + f.amount, 0)
    : 0;
  const todayIso = getTodayISO();
  const isMemberExpired = Boolean(
    !isOpenAccess &&
      selectedMember &&
      settings.blockExpiredMembers &&
      selectedMember.expiryDate &&
      selectedMember.expiryDate < todayIso
  );
  const rawAutoDueDate = addDaysISO(issueDate, memberPolicy.loanDays);
  const holidayAdjustedDueDate = shiftOffHolidaysISO(rawAutoDueDate, settings);
  const computedDueDate = customDueDate || holidayAdjustedDueDate;

  const enriched = useMemo(() => {
    return circulations.map((c) => {
      const book = books.find((b) => b.id === c.bookId);
      const member = members.find((m) => m.id === c.memberId);
      const isActive = c.status === 'Issued' || c.status === 'Overdue';
      const overdueDays = isActive ? Math.max(0, diffDaysISO(TODAY_ISO, c.dueDate)) : 0;
      const effectiveStatus = isActive && overdueDays > 0 ? 'Overdue' : c.status;
      return { ...c, book, member, overdueDays, effectiveStatus };
    });
  }, [circulations, books, members]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return enriched.filter((row) => {
      if (tab === 'active' && row.effectiveStatus !== 'Issued' && row.effectiveStatus !== 'Overdue')
        return false;
      if (tab === 'overdue' && row.effectiveStatus !== 'Overdue') return false;
      if (tab === 'returned' && row.effectiveStatus !== 'Returned') return false;
      if (overdueOnly && row.effectiveStatus !== 'Overdue') return false;
      if (q) {
        const hit =
          row.loanNo.toLowerCase().includes(q) ||
          row.accessionNo.toLowerCase().includes(q) ||
          (row.book?.title.toLowerCase().includes(q) ?? false) ||
          (row.book?.rackShelf.toLowerCase().includes(q) ?? false) ||
          (row.member?.name.toLowerCase().includes(q) ?? false) ||
          (row.member?.cardNo.toLowerCase().includes(q) ?? false);
        if (!hit) return false;
      }
      return true;
    });
  }, [enriched, tab, overdueOnly, search]);

  const summary = useMemo(() => {
    const active = enriched.filter(
      (r) => r.effectiveStatus === 'Issued' || r.effectiveStatus === 'Overdue'
    ).length;
    const overdue = enriched.filter((r) => r.effectiveStatus === 'Overdue').length;
    const returned = enriched.filter((r) => r.effectiveStatus === 'Returned').length;
    return { active, overdue, returned };
  }, [enriched]);

  const pageSize = 8;
  const safePage = Math.min(page, Math.max(1, Math.ceil(filtered.length / pageSize)));
  const paged = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);

  const handleSubmitIssue = async (e: FormEvent) => {
    e.preventDefault();
    if(issuing.current)return;issuing.current=true;
    try {
    if (!selectedBook) {
      setIssueErr('Please select a book to issue.');
      return;
    }
    if (selectedBook.isReferenceOnly) {
      setIssueErr('Reference-only books cannot be issued outside the library.');
      return;
    }
    if (!effectiveAccession) {
      setIssueErr('No available copy for this title.');
      return;
    }

    if (activeBorrowerMode === 'quick') {
      if (!quickBorrowerCode.trim()) {
        setIssueErr('Enter the student/staff roll or ID code from School World.');
        return;
      }
      await onIssueBook({
        bookId: selectedBook.id,
        accessionNo: effectiveAccession,
        borrowerName: quickBorrowerName.trim() || undefined,
        borrowerCode: quickBorrowerCode.trim() || undefined,
        borrowerDepartment: quickBorrowerDept.trim() || undefined,
        borrowerType: quickBorrowerType,
        issueDate,
        dueDate: computedDueDate,
        remarks: issueRemarks.trim() || undefined,
      });
    } else {
      if (!selectedMember) {
        setIssueErr('Please select a library member.');
        return;
      }
      if (selectedMember.status === 'Suspended') {
        setIssueErr(`Borrower is Suspended. Cannot issue books.`);
        return;
      }
      if (!isOpenAccess) {
        if (selectedMember.status !== 'Active') {
          setIssueErr(`Member is ${selectedMember.status}. Cannot issue books.`);
          return;
        }
        if (isMemberExpired) {
          setIssueErr(
            `Membership expired on ${formatShortDate(selectedMember.expiryDate)}. Renew card before issuing.`
          );
          return;
        }
        if (memberPolicy.maxBooks <= 0) {
          setIssueErr(`${selectedMember.type} borrowing is turned off. Open Library Settings and set Max Active Books to at least 1.`);
          return;
        }
        if (memberActiveLoans >= memberPolicy.maxBooks) {
          setIssueErr(
            `Quota reached: ${selectedMember.type}s can hold ${memberPolicy.maxBooks} active book${memberPolicy.maxBooks === 1 ? '' : 's'}. Return one, or raise the quota in Library Settings.`
          );
          return;
        }
      }
      const maxFineLimit = settings.maxUnpaidFineLimit ?? Infinity;
      if (memberUnpaidFines > maxFineLimit) {
        setIssueErr(
          `Unpaid fines (${formatINR(memberUnpaidFines)}) exceed policy limit (${formatINR(maxFineLimit)}). Collect or waive fines first.`
        );
        return;
      }

      await onIssueBook({
        bookId: selectedBook.id,
        accessionNo: effectiveAccession,
        memberId: selectedMember.id,
        issueDate,
        dueDate: computedDueDate,
        remarks: issueRemarks.trim() || undefined,
      });
    }

    setSelBookId(0);
    setSelAccession('');
    setSelMemberId(0);
    setQuickBorrowerName('');
    setQuickBorrowerCode('');
    setQuickBorrowerDept('');
    setCustomDueDate('');
    setIssueRemarks('');
    setIssueErr(null);
    } catch(error:any) {setIssueErr(error.message);} finally {issuing.current=false;}
  };

  const handleFastScannerSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if(issuing.current)return;issuing.current=true;
    try {
    const bookCode = scanBookInput.trim().toLowerCase();
    if (!bookCode) {
      onNotify('Scan or enter a Book Accession No., Barcode, or RFID UID.');
      return;
    }

    if (scanMode === 'return') {
      const activeLoan = circulations.find((c) => {
        if (c.status !== 'Issued' && c.status !== 'Overdue') return false;
        if (c.accessionNo.toLowerCase() === bookCode || c.loanNo.toLowerCase() === bookCode) {
          return true;
        }
        const bk = books.find((b) => b.id === c.bookId);
        return Boolean(
          bk?.copies.some(
            (cp) =>
              cp.accessionNo === c.accessionNo &&
              (cp.barcode.toLowerCase() === bookCode || cp.rfidUid?.toLowerCase() === bookCode)
          )
        );
      });
      if (!activeLoan) {
        onNotify(`No active issued loan found matching "${scanBookInput.trim()}".`);
        return;
      }
      setScanBookInput('');
      openReturnModal(activeLoan);
      return;
    }

    // Fast Scan to Issue
    const rawCard = scanCardInput.trim();
    const cardCode = rawCard.toLowerCase();
    if (!cardCode) {
      onNotify(
        isOpenAccess
          ? 'Enter Student Roll/ID, Name, or Member Card first.'
          : 'Scan or enter Member Card No. (e.g. MEM-2026-001) first.'
      );
      return;
    }
    const matchedMember = members.find(
      (m) =>
        m.cardNo.toLowerCase() === cardCode ||
        (m.rfidCardUid && m.rfidCardUid.toLowerCase() === cardCode) ||
        m.email.toLowerCase() === cardCode 
    );
    if (!matchedMember && !isOpenAccess) {
      onNotify(`Member not found for "${rawCard}".`);
      return;
    }
    if (matchedMember) {
      if (matchedMember.status === 'Suspended') {
        onNotify(`Blocked: ${matchedMember.name} is Suspended.`);
        return;
      }
      if (!isOpenAccess) {
        if (matchedMember.status !== 'Active') {
          onNotify(`Blocked: ${matchedMember.name} is ${matchedMember.status}.`);
          return;
        }
        if (
          settings.blockExpiredMembers &&
          matchedMember.expiryDate &&
          matchedMember.expiryDate < todayIso
        ) {
          onNotify(`Blocked: ${matchedMember.name}'s card expired on ${matchedMember.expiryDate}.`);
          return;
        }
        const mPolicy = settings.policies[matchedMember.type];
        const mActive = circulations.filter(
          (c) => c.memberId === matchedMember.id && (c.status === 'Issued' || c.status === 'Overdue')
        ).length;
        if (mPolicy.maxBooks <= 0) {
          onNotify(`${matchedMember.type} borrowing is turned off. Open Library Settings and set Max Active Books to at least 1.`);
          return;
        }
        if (mActive >= mPolicy.maxBooks) {
          onNotify(`Blocked: ${matchedMember.name} reached max quota (${mPolicy.maxBooks} books). Raise it in Library Settings or return a book.`);
          return;
        }
      }
      const mUnpaid = fines
        .filter((f) => f.memberId === matchedMember.id && f.status === 'Unpaid')
        .reduce((s, f) => s + f.amount, 0);
      if (mUnpaid > (settings.maxUnpaidFineLimit ?? Infinity)) {
        onNotify(
          `Blocked: ${matchedMember.name} has ${formatINR(mUnpaid)} unpaid fines (limit ${formatINR(settings.maxUnpaidFineLimit ?? Infinity)}).`
        );
        return;
      }
    }

    let matchedBook: Book | undefined;
    let matchedCopyAcc = '';
    for (const bk of books) {
      const cp = bk.copies.find(
        (c) =>
          c.accessionNo.toLowerCase() === bookCode ||
          c.barcode.toLowerCase() === bookCode ||
          c.rfidUid?.toLowerCase() === bookCode
      );
      if (cp) {
        matchedBook = bk;
        matchedCopyAcc = cp.accessionNo;
        break;
      }
    }
    if (!matchedBook || !matchedCopyAcc) {
      onNotify(`Book copy not found for "${scanBookInput.trim()}".`);
      return;
    }
    if (matchedBook.isReferenceOnly) {
      onNotify(`Blocked: "${matchedBook.title}" is Reference-Only.`);
      return;
    }
    const targetCopy = matchedBook.copies.find((c) => c.accessionNo === matchedCopyAcc);
    if (!targetCopy || targetCopy.status !== 'Available') {
      onNotify(`Copy ${matchedCopyAcc} is currently ${targetCopy?.status ?? 'unavailable'}.`);
      return;
    }

    const loanPolicy = matchedMember
      ? settings.policies[matchedMember.type]
      : settings.policies.Student;
    const due = shiftOffHolidaysISO(addDaysISO(todayIso, loanPolicy.loanDays), settings);

    await onIssueBook(
      matchedMember
        ? {
            bookId: matchedBook.id,
            accessionNo: matchedCopyAcc,
            memberId: matchedMember.id,
            issueDate: todayIso,
            dueDate: due,
            remarks: 'Fast Scanner Desk',
          }
        : {
            bookId: matchedBook.id,
            accessionNo: matchedCopyAcc,
            borrowerCode: rawCard,
            borrowerType: 'Student',
            issueDate: todayIso,
            dueDate: due,
            remarks: 'Fast Scanner Desk (Open Access)',
          }
    );
    setScanBookInput('');
    } catch(error:any) {onNotify(error.message || 'Unable to save scanned loan.');} finally{issuing.current=false;}
  };

  const openReturnModal = (loan: CirculationRecord) => {
    setReturnTarget(loan);
    setReturnDate(TODAY_ISO);
    setReturnCondition('Good');
    setDamageFee('0');
    setReturnRemarks('');
  };

  const handleConfirmReturn = async (e: FormEvent) => {
    e.preventDefault();
    try {
    if (!returnTarget) return;
    await onReturnBook({
      circulationId: returnTarget.id,
      returnDate,
      condition: returnCondition,
      damageFine: Math.max(0, Number(damageFee) || 0),
      remarks: returnRemarks.trim() || undefined,
    });
    setReturnTarget(null);
    } catch { /* The controller displays the server error; retain this form. */ }
  };

  const returnLateStats = useMemo(() => {
    if (!returnTarget) {
      return { rawDays: 0, workingDays: 0, excludedHolidays: 0, chargeableDays: 0, lateFine: 0 };
    }
    const calc = countChargeableOverdueDays(returnTarget.dueDate, returnDate, settings);
    return {
      rawDays: calc.calendarDays,
      workingDays: calc.workingOverdueDays,
      excludedHolidays: calc.excludedHolidayDays,
      chargeableDays: calc.chargeableDays,
      lateFine: calc.chargeableDays * settings.dailyFineRate,
    };
  }, [returnTarget, returnDate, settings]);

  const allAvailableBulkCopies = useMemo(() => {
    const q = bulkCopySearch.trim().toLowerCase();
    const list: Array<{ book: Book; accessionNo: string; barcode: string; rackLocation: string }> = [];
    for (const bk of books) {
      if (bk.isReferenceOnly) continue;
      for (const cp of bk.copies) {
        if (cp.status !== 'Available') continue;
        if (
          q &&
          !bk.title.toLowerCase().includes(q) &&
          !bk.category.toLowerCase().includes(q) &&
          !cp.accessionNo.toLowerCase().includes(q)
        ) {
          continue;
        }
        list.push({
          book: bk,
          accessionNo: cp.accessionNo,
          barcode: cp.barcode,
          rackLocation: cp.rackLocation,
        });
      }
    }
    return list;
  }, [books, bulkCopySearch]);

  const handleDispatchBulkAlerts = async (circulationId?: number) => {
    if (!onDispatchOverdueAlerts) return;
    setDispatchingAlerts(true);
    try {
      await onDispatchOverdueAlerts(circulationId);
    } catch(error:any){onNotify(error.message || 'Unable to dispatch alerts.');throw error;}
    finally {
      setDispatchingAlerts(false);
    }
  };

  const handleSubmitBulkIssue = async (e: FormEvent) => {
    e.preventDefault();
    if (!onBulkIssueBooks || bulkSubmitting) return;
    if (selectedBulkAccessions.length === 0) {
      setBulkErr('Select at least one available book copy to issue.');
      return;
    }

    const items: BulkIssueBookPayload['items'] = [];
    for (const acc of selectedBulkAccessions) {
      const match = allAvailableBulkCopies.find((x) => x.accessionNo === acc);
      if (!match) continue;
      if (bulkAssignMode === 'custodian') {
        if (bulkCustodianMode === 'member' || !isOpenAccess) {
          if (!bulkCustodianMemberId) {
            setBulkErr('Select a Custodian / Class Representative member.');
            return;
          }
          items.push({
            bookId: match.book.id,
            accessionNo: acc,
            memberId: bulkCustodianMemberId,
          });
        } else {
          if (!bulkCustodianName.trim() && !bulkCustodianCode.trim()) {
            setBulkErr('Enter Custodian / Teacher name or staff ID.');
            return;
          }
          items.push({
            bookId: match.book.id,
            accessionNo: acc,
            borrowerName: bulkCustodianName.trim() || undefined,
            borrowerCode: bulkCustodianCode.trim() || undefined,
            borrowerDepartment: bulkCustodianDept.trim() || undefined,
            borrowerType: 'Staff',
          });
        }
      } else {
        const row = perStudentAssigns[acc];
        if (!row || (!row.memberId && !row.borrowerName.trim() && !row.borrowerCode.trim())) {
          setBulkErr(`Assign a borrower/student for copy ${acc}.`);
          return;
        }
        items.push({
          bookId: match.book.id,
          accessionNo: acc,
          memberId: row.memberId,
          borrowerName: row.borrowerName.trim() || undefined,
          borrowerCode: row.borrowerCode.trim() || undefined,
          borrowerDepartment: bulkCustodianDept.trim() || undefined,
          borrowerType: 'Student',
        });
      }
    }

    setBulkErr(null);
    setBulkSubmitting(true);
    try {
      const ok = await onBulkIssueBooks({
        items,
        issueDate: bulkIssueDate,
        dueDate: shiftOffHolidaysISO(bulkDueDate, settings),
        batchLabel: bulkBatchLabel.trim() || undefined,
      });
      if (ok !== false) {
        setBulkModalOpen(false);
        setSelectedBulkAccessions([]);
        setPerStudentAssigns({});
        setBulkBatchLabel('');
      }
    } catch(error:any){setBulkErr(error.message || 'Unable to save this issue batch.');}
    finally {
      setBulkSubmitting(false);
    }
  };

  return (
    <div className={styles.modulePage}>
      <div className={styles.topHeaderRow}>
        <div className={styles.pageHeadingGroup}>
          <h1 className={styles.pageTitle}>Circulation Desk</h1>
          <p className={styles.pageSub}>
            {isOpenAccess
              ? 'Open Access Mode: Issue to any student/staff without pre-registered cards · Sunday & Holiday smart fines'
              : 'Membership Basis Mode: Strict active card, expiry & quota checks · Sunday & Holiday smart fines'}
          </p>
        </div>

        <div className={styles.actionsWrap}>
          {onDispatchOverdueAlerts && summary.overdue > 0 && (
            <button
              type="button"
              className={`${styles.btn} ${styles.btnAmber}`}
              disabled={dispatchingAlerts}
              onClick={() => void handleDispatchBulkAlerts().catch(()=>{})}
            >
              <BellRing size={14} />
              <span>
                {dispatchingAlerts
                  ? 'Sending Alerts...'
                  : `Send Overdue Alerts (${summary.overdue})`}
              </span>
            </button>
          )}
          {onBulkIssueBooks && (
            <button
              type="button"
              className={`${styles.btn} ${styles.btnInfo}`}
              onClick={() => {
                setBulkErr(null);
                setBulkDueDate(settings.policies.Staff ? shiftOffHolidaysISO(addDaysISO(TODAY_ISO,settings.policies.Staff.loanDays),settings) : '');
                setBulkModalOpen(true);
              }}
            >
              <Layers size={14} />
              <span>Book Bank / Bulk Issue</span>
            </button>
          )}
          <button
            type="button"
            className={`${styles.btn} ${styles.btnTintEmerald}`}
            onClick={() => {
              exportCsvFile(
                'circulation-ledger.csv',
                ['Loan No', 'Accession', 'Book', 'Member', 'Card No', 'Issue Date', 'Due Date', 'Return Date', 'Status'],
                filtered.map((r) => [
                  r.loanNo,
                  r.accessionNo,
                  r.book?.title ?? '',
                  r.member?.name ?? '',
                  r.member?.cardNo ?? '',
                  r.issueDate,
                  r.dueDate,
                  r.returnDate ?? '',
                  r.effectiveStatus,
                ])
              );
              onNotify('Exported Circulation Ledger CSV');
            }}
          >
            <Download size={14} />
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            className={`${styles.btn} ${styles.btnSuccess}`}
            onClick={() => {
              setIssueErr(null);
              setBorrowerInputMode(isOpenAccess ? 'quick' : 'member');
              onOpenIssueModal();
            }}
          >
            <Plus size={15} />
            <span>Issue Book</span>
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
              placeholder="Search loan no., ACC-..., book, or member..."
            />
          </div>

          <button
            type="button"
            className={`${styles.warnToggleBtn} ${overdueOnly ? styles.warnToggleActive : ''}`}
            onClick={() => {
              setOverdueOnly((p) => !p);
              setPage(1);
            }}
          >
            <AlertTriangle size={14} />
            <span>Overdue only</span>
          </button>
        </div>

        <GuideButton
          title="Circulation Rules Guide"
          steps={[
            'Loan duration & max book quota apply automatically based on Member Type.',
            `Grace period is ${settings.gracePeriodDays} day(s); overdue fine is ${formatINR(settings.dailyFineRate)}/day.`,
            'Returning an overdue or damaged book automatically logs an Unpaid Fine record.',
          ]}
        />
      </div>

      {/* Fast Scan-to-Issue / Scan-to-Return Counter */}
      <form className={styles.cardBox} onSubmit={handleFastScannerSubmit}>
        <div className={styles.cardBoxBody}>
          <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-2">
            <div className="d-flex align-items-center gap-2">
              <Barcode size={15} style={{ color: '#1e2978' }} />
              <strong style={{ fontSize: 13, color: '#0f172a' }}>
                Fast Scan-to-Issue / Scan-to-Return Counter
              </strong>
            </div>
            <div className={styles.segmented}>
              <button
                type="button"
                className={`${styles.tabBtn} ${scanMode === 'return' ? styles.tabBtnActive : ''}`}
                onClick={() => setScanMode('return')}
              >
                Scan to Return
              </button>
              <button
                type="button"
                className={`${styles.tabBtn} ${scanMode === 'issue' ? styles.tabBtnActive : ''}`}
                onClick={() => setScanMode('issue')}
              >
                Scan to Issue
              </button>
            </div>
          </div>

          <div className="row g-2 align-items-center">
            {scanMode === 'issue' && (
              <div className="col-12 col-md-4">
                <div className="d-flex gap-1">
                  <input
                    className={styles.input}
                    value={scanCardInput}
                    onChange={(e) => setScanCardInput(e.target.value)}
                    placeholder={
                      isOpenAccess
                        ? '1. Student Roll/Name or Card (No card needed)...'
                        : '1. Scan Member Card (MEM-2026-001)...'
                    }
                  />
                  <button
                    type="button"
                    className={`${styles.btn} ${styles.btnOutline}`}
                    onClick={() => setScanCamTarget('card')}
                    title="Scan Member Card with Camera"
                  >
                    <Camera size={14} />
                  </button>
                </div>
              </div>
            )}
            <div className={scanMode === 'issue' ? 'col-12 col-md-5' : 'col-12 col-md-9'}>
              <div className="d-flex gap-1">
                <input
                  className={styles.input}
                  value={scanBookInput}
                  onChange={(e) => setScanBookInput(e.target.value)}
                  placeholder={
                    scanMode === 'issue'
                      ? '2. Scan Book Barcode / ACC-1002 & press Enter...'
                      : 'Scan Book Barcode / Accession (ACC-1001) / Loan # & press Enter...'
                  }
                />
                <button
                  type="button"
                  className={`${styles.btn} ${styles.btnOutline}`}
                  onClick={() => setScanCamTarget('book')}
                  title="Scan Book Barcode with Camera"
                >
                  <Camera size={14} />
                </button>
              </div>
            </div>
            <div className="col-12 col-md-3 d-flex justify-content-md-end">
              <button type="submit" className={`${styles.btn} ${styles.btnPrimary}`} style={{ width: '100%', justifyContent: 'center' }}>
                <CheckCircle2 size={14} />
                <span>{scanMode === 'issue' ? 'Instant Issue' : 'Find & Return'}</span>
              </button>
            </div>
          </div>
        </div>
      </form>

      {/* Summary Bar */}
      <div className={styles.summaryBar}>
        <span className={styles.summaryStrong}>{filtered.length} records</span>
        <span className={styles.divider}>|</span>
        <span>
          Active Out: <span className={styles.summaryNavy}>{summary.active}</span>
        </span>
        <span>
          Overdue: <span className={styles.summaryCrimson}>{summary.overdue}</span>
        </span>
        <span>
          Returned: <span className={styles.summaryGreen}>{summary.returned}</span>
        </span>
      </div>

      <div className={styles.tableCard}>
        <div className={styles.viewToggleBar}>
          <div className={styles.segmented}>
            {(
              [
                ['all', `All (${enriched.length})`],
                ['active', `Active (${summary.active})`],
                ['overdue', `Overdue (${summary.overdue})`],
                ['returned', `Returned (${summary.returned})`],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                className={`${styles.tabBtn} ${tab === key ? styles.tabBtnActive : ''}`}
                onClick={() => {
                  setTab(key);
                  setPage(1);
                }}
              >
                {label}
              </button>
            ))}
          </div>
          <p className={styles.hintText}>
            <ArrowLeftRight size={13} />
            <span>Renewals allowed up to member policy limit when no hold blocks title</span>
          </p>
        </div>

        {/* Desktop & Tablet Table */}
        <div className={`${styles.tableWrap} d-none d-md-block`}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Loan #</th>
                <th>Book &amp; Copy</th>
                <th>Borrower</th>
                <th>Issue / Due</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {paged.length === 0 ? (
                <tr>
                  <td colSpan={6} className={styles.emptyRow}>
                    No circulation transactions found.
                  </td>
                </tr>
              ) : (
                paged.map((row) => {
                  const tone =
                    row.effectiveStatus === 'Returned'
                      ? 'green'
                      : row.effectiveStatus === 'Overdue'
                        ? 'red'
                        : row.effectiveStatus === 'Lost'
                          ? 'amber'
                          : 'indigo';
                  const isOut =
                    row.effectiveStatus === 'Issued' || row.effectiveStatus === 'Overdue';
                  return (
                    <tr key={row.id}>
                      <td className={styles.tabNums}>
                        <div className={styles.cellPrimary}>{row.loanNo}</div>
                        <div className={styles.cellSub}>
                          {row.renewalCount > 0 ? `Renewed ×${row.renewalCount}` : 'Original'}
                        </div>
                      </td>
                      <td>
                        <div className={styles.cellPrimary}>{row.book?.title ?? '—'}</div>
                        <div className={styles.cellSub}>
                          {row.accessionNo} · {row.book?.callNumber}
                        </div>
                      </td>
                      <td>
                        <div className={styles.cellPrimary}>{row.member?.name ?? '—'}</div>
                        <div className={styles.cellSub}>
                          {row.member?.cardNo} · {row.member?.type}
                        </div>
                      </td>
                      <td className={styles.tabNums}>
                        <div>{formatShortDate(row.issueDate)}</div>
                        <div
                          className={
                            row.effectiveStatus === 'Overdue'
                              ? styles.summaryCrimson
                              : styles.cellSub
                          }
                        >
                          {row.returnDate
                            ? `Ret: ${formatShortDate(row.returnDate)}`
                            : `Due: ${formatShortDate(row.dueDate)}`}
                          {row.overdueDays > 0 ? ` (${row.overdueDays}d late)` : ''}
                        </div>
                      </td>
                      <td>
                        <span className={getPillToneClass(tone)}>{row.effectiveStatus}</span>
                      </td>
                      <td>
                        <div className="d-flex flex-wrap gap-1">
                          {isOut && (
                            <>
                              <button
                                type="button"
                                className={`${styles.btn} ${styles.btnInfo} ${styles.btnSm}`}
                                onClick={() => openReturnModal(row)}
                              >
                                <CheckCircle2 size={13} />
                                <span>Return</span>
                              </button>
                              <button
                                type="button"
                                className={`${styles.btn} ${styles.btnTintEmerald} ${styles.btnSm}`}
                                title="Renew Due Date"
                                onClick={() => { void Promise.resolve(onRenewLoan(row.id)).catch(() => {}); }}
                              >
                                <RefreshCw size={12} />
                                <span>Renew</span>
                              </button>
                              <button
                                type="button"
                                className={`${styles.btn} ${styles.btnDanger} ${styles.btnSm}`}
                                onClick={() => { void Promise.resolve(onMarkLost(row.id)).catch(() => {}); }}
                              >
                                Lost
                              </button>
                            </>
                          )}
                          {row.effectiveStatus === 'Overdue' && (
                            <button
                              type="button"
                              className={`${styles.btn} ${styles.btnTintAmber} ${styles.btnSm}`}
                              title="Send Overdue Reminder"
                              onClick={() => setReminderLoan(row)}
                            >
                              <Mail size={12} />
                            </button>
                          )}
                          <button
                            type="button"
                            className={`${styles.btn} ${styles.btnTintViolet} ${styles.btnSm}`}
                            title="Print Loan Slip"
                            onClick={() => setSlipLoan(row)}
                          >
                            <Printer size={12} />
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

        {/* Mobile Card View */}
        <div className={`${styles.mobileList} d-block d-md-none`}>
          {paged.length === 0 ? (
            <div className={styles.emptyRow}>No circulation transactions found.</div>
          ) : (
            paged.map((row) => {
              const tone =
                row.effectiveStatus === 'Returned'
                  ? 'green'
                  : row.effectiveStatus === 'Overdue'
                    ? 'red'
                    : row.effectiveStatus === 'Lost'
                      ? 'amber'
                      : 'indigo';
              const isOut =
                row.effectiveStatus === 'Issued' || row.effectiveStatus === 'Overdue';
              return (
                <div key={row.id} className={styles.mobileCard}>
                  <div className={styles.mobileCardHeader}>
                    <div>
                      <div className={styles.cellSub}>
                        {row.loanNo} · {row.accessionNo}
                      </div>
                      <div className={styles.cellPrimary}>{row.book?.title}</div>
                      <div className={styles.cellSub}>
                        {row.member?.name} ({row.member?.cardNo})
                      </div>
                    </div>
                    <span className={getPillToneClass(tone)}>{row.effectiveStatus}</span>
                  </div>
                  <div className="row g-2">
                    <div className="col-6">
                      <div className={styles.mobileMetric}>
                        <span className={styles.mobileMetricLabel}>Issued</span>
                        <span className={styles.mobileMetricVal}>
                          {formatShortDate(row.issueDate)}
                        </span>
                      </div>
                    </div>
                    <div className="col-6">
                      <div className={styles.mobileMetric}>
                        <span className={styles.mobileMetricLabel}>
                          {row.returnDate ? 'Returned' : 'Due Date'}
                        </span>
                        <span className={styles.mobileMetricVal}>
                          {row.returnDate
                            ? formatShortDate(row.returnDate)
                            : formatShortDate(row.dueDate)}
                        </span>
                      </div>
                    </div>
                  </div>
                  <div className="d-flex flex-wrap gap-1 justify-content-end">
                    {isOut && (
                      <>
                        <button
                          type="button"
                          className={`${styles.btn} ${styles.btnPrimary} ${styles.btnSm}`}
                          onClick={() => openReturnModal(row)}
                        >
                          Return
                        </button>
                        <button
                          type="button"
                          className={`${styles.btn} ${styles.btnOutline} ${styles.btnSm}`}
                          onClick={() => { void Promise.resolve(onRenewLoan(row.id)).catch(() => {}); }}
                        >
                          Renew
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      className={`${styles.btn} ${styles.btnOutline} ${styles.btnSm}`}
                      onClick={() => setSlipLoan(row)}
                    >
                      Slip
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        <ModulePagination
          page={safePage}
          pageSize={pageSize}
          totalCount={filtered.length}
          itemLabel="transactions"
          onPageChange={setPage}
        />
      </div>

      {/* Issue Book Modal */}
      {issueModalOpen && (
        <div className={styles.backdrop} role="dialog" aria-modal="true">
          <form className={styles.modal} onSubmit={handleSubmitIssue}>
            <div className={styles.modalHeader}>
              <h3 className={styles.modalTitle}>Issue Book to Member</h3>
              <button
                type="button"
                className={styles.modalCloseBtn}
                onClick={onCloseIssueModal}
              >
                <X size={16} />
              </button>
            </div>
            <div className={styles.modalBody}>
              <div>
                <label className={styles.fieldLabel}>Select Book *</label>
                <select
                  className={styles.select}
                  value={effectiveBookId}
                  onChange={(e) => {
                    setSelBookId(Number(e.target.value));
                    setSelAccession('');
                    setIssueErr(null);
                  }}
                >
                  <option value={0}>Choose a catalog title...</option>
                  {books.map((b) => {
                    const av = b.copies.filter((c) => c.status === 'Available').length;
                    return (
                      <option
                        key={b.id}
                        value={b.id}
                        disabled={av === 0 || b.isReferenceOnly}
                      >
                        {b.title} ({av} avail{b.isReferenceOnly ? ' · Ref Only' : ''})
                      </option>
                    );
                  })}
                </select>
              </div>

              {selectedBook && (
                <div>
                  <label className={styles.fieldLabel}>Accession Copy / Barcode *</label>
                  <select
                    className={styles.select}
                    value={effectiveAccession}
                    onChange={(e) => setSelAccession(e.target.value)}
                  >
                    {availableCopies.map((c) => (
                      <option key={c.accessionNo} value={c.accessionNo}>
                        {c.accessionNo} · Barcode {c.barcode} ({c.condition}{c.rackLocation ? ` · ${c.rackLocation}` : ''})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {isOpenAccess ? (
                <div>
                  <div className="d-flex align-items-center justify-content-between mb-2">
                    <label className={styles.fieldLabel} style={{ marginBottom: 0 }}>
                      Borrower (Open Campus Access) *
                    </label>
                    <div className={styles.segmented}>
                      <button
                        type="button"
                        className={`${styles.tabBtn} ${activeBorrowerMode === 'quick' ? styles.tabBtnActive : ''}`}
                        onClick={() => {
                          setSelMemberId(0);
                          setBorrowerInputMode('quick');
                          setIssueErr(null);
                        }}
                      >
                        Quick Student / Staff
                      </button>
                      <button
                        type="button"
                        className={`${styles.tabBtn} ${activeBorrowerMode === 'member' ? styles.tabBtnActive : ''}`}
                        onClick={() => {
                          setBorrowerInputMode('member');
                          setIssueErr(null);
                        }}
                      >
                        Existing Record ({members.length})
                      </button>
                    </div>
                  </div>

                  {activeBorrowerMode === 'quick' ? (
                    <div className="row g-2">
                      <div className="col-6">
                        <input
                          className={styles.input}
                          value={quickBorrowerName}
                          onChange={(e) => setQuickBorrowerName(e.target.value)}
                          placeholder="Student / Staff Full Name *"
                        />
                      </div>
                      <div className="col-6">
                        <input
                          className={styles.input}
                          value={quickBorrowerCode}
                          onChange={(e) => setQuickBorrowerCode(e.target.value)}
                          placeholder="Roll No. / Admission / Staff ID"
                        />
                      </div>
                      <div className="col-6">
                        <input
                          className={styles.input}
                          value={quickBorrowerDept}
                          onChange={(e) => setQuickBorrowerDept(e.target.value)}
                          placeholder="Class / Section / Dept (e.g. X-A)"
                        />
                      </div>
                      <div className="col-6">
                        <select
                          className={styles.select}
                          value={quickBorrowerType}
                          onChange={(e) => {
                            setQuickBorrowerType(e.target.value as MemberType);
                            setCustomDueDate('');
                          }}
                        >
                          <option value="Student">Student ({settings.policies.Student.loanDays}d)</option>
                          <option value="Staff">Staff ({settings.policies.Staff.loanDays}d)</option>
                          <option value="Faculty">Faculty ({settings.policies.Faculty.loanDays}d)</option>
                        </select>
                      </div>
                    </div>
                  ) : (
                    <select
                      className={styles.select}
                      value={effectiveMemberId}
                      onChange={(e) => {
                        setSelMemberId(Number(e.target.value));
                        setCustomDueDate('');
                        setIssueErr(null);
                      }}
                    >
                      <option value={0}>Choose campus borrower...</option>
                      {members.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.cardNo} · {m.name} ({m.type})
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              ) : (
                <div>
                  <label className={styles.fieldLabel}>Select Library Member *</label>
                  <select
                    className={styles.select}
                    value={effectiveMemberId}
                    onChange={(e) => {
                      setSelMemberId(Number(e.target.value));
                      setCustomDueDate('');
                      setIssueErr(null);
                    }}
                  >
                    <option value={0}>Choose member...</option>
                    {members.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.cardNo} · {m.name} ({m.type} · {m.status})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {activeBorrowerMode === 'member' && selectedMember && memberPolicy && (
                <div className={styles.mobileMetric}>
                  <div className="d-flex flex-wrap justify-content-between gap-2" style={{ fontSize: 12 }}>
                    <span>
                      Policy: <strong>{selectedMember.type}</strong> ({memberPolicy.loanDays} days)
                    </span>
                    {!isOpenAccess && (
                      <span>
                        Quota: <strong>{memberActiveLoans}</strong> / {memberPolicy.maxBooks} active
                      </span>
                    )}
                    <span>
                      Unpaid Fines:{' '}
                      <strong style={{ color: memberUnpaidFines > (settings.maxUnpaidFineLimit ?? Infinity) ? '#dc2626' : '#16a34a' }}>
                        {formatINR(memberUnpaidFines)}
                      </strong>
                    </span>
                    {!isOpenAccess && (
                      <span>
                        Valid Till:{' '}
                        <strong style={{ color: isMemberExpired ? '#dc2626' : '#0f172a' }}>
                          {formatShortDate(selectedMember.expiryDate)}
                        </strong>
                      </span>
                    )}
                  </div>
                </div>
              )}

              <div className="row g-2">
                <div className="col-6">
                  <label className={styles.fieldLabel}>Issue Date</label>
                  <input
                    type="date"
                    className={styles.input}
                    value={issueDate}
                    onChange={(e) => setIssueDate(e.target.value)}
                  />
                </div>
                <div className="col-6">
                  <label className={styles.fieldLabel}>
                    Due Date{' '}
                    {!customDueDate && holidayAdjustedDueDate !== rawAutoDueDate && (
                      <span style={{ color: '#059669', fontWeight: 600 }}>(Holiday-shifted)</span>
                    )}
                  </label>
                  <input
                    type="date"
                    className={styles.input}
                    value={computedDueDate}
                    onChange={(e) => setCustomDueDate(e.target.value)}
                  />
                </div>
              </div>

              <div>
                <label className={styles.fieldLabel}>Remarks (Optional)</label>
                <input
                  className={styles.input}
                  value={issueRemarks}
                  onChange={(e) => setIssueRemarks(e.target.value)}
                  placeholder="Optional counter notes..."
                />
              </div>

              {issueErr && <div className={styles.errorText}>{issueErr}</div>}
            </div>
            <div className={styles.modalFooter}>
              <span className={styles.cellSub}>
                Due on {formatShortDate(computedDueDate)}
                {!customDueDate && holidayAdjustedDueDate !== rawAutoDueDate ? ' (off Sunday/Holiday)' : ''}
              </span>
              <div className="d-flex gap-2">
                <button
                  type="button"
                  className={`${styles.btn} ${styles.btnOutline}`}
                  onClick={onCloseIssueModal}
                >
                  Cancel
                </button>
                <button type="submit" className={`${styles.btn} ${styles.btnPrimary}`}>
                  Confirm Issue
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Return Book Modal */}
      {returnTarget && (
        <div className={styles.backdrop} role="dialog" aria-modal="true">
          <form className={styles.modal} onSubmit={handleConfirmReturn}>
            <div className={styles.modalHeader}>
              <h3 className={styles.modalTitle}>Process Return — {returnTarget.loanNo}</h3>
              <button
                type="button"
                className={styles.modalCloseBtn}
                onClick={() => setReturnTarget(null)}
              >
                <X size={16} />
              </button>
            </div>
            <div className={styles.modalBody}>
              <div className={styles.mobileMetric}>
                <div className={styles.cellPrimary}>
                  {books.find((b) => b.id === returnTarget.bookId)?.title}
                </div>
                <div className={styles.cellSub}>
                  Copy {returnTarget.accessionNo} · Due {formatShortDate(returnTarget.dueDate)}
                </div>
              </div>

              <div className="row g-2">
                <div className="col-6">
                  <label className={styles.fieldLabel}>Return Date</label>
                  <input
                    type="date"
                    className={styles.input}
                    value={returnDate}
                    onChange={(e) => setReturnDate(e.target.value)}
                  />
                </div>
                <div className="col-6">
                  <label className={styles.fieldLabel}>Copy Condition</label>
                  <select
                    className={styles.select}
                    value={returnCondition}
                    onChange={(e) => setReturnCondition(e.target.value as BookCondition)}
                  >
                    <option value="Good">Good (Shelf Ready)</option>
                    <option value="Fair">Fair (Minor Wear)</option>
                    <option value="Repair">Needs Binding / Repair</option>
                    <option value="Damaged">Damaged</option>
                  </select>
                </div>
              </div>

              <div>
                <label className={styles.fieldLabel}>Damage / Repair Charge (₹)</label>
                <input
                  type="number"
                    step="0.01"
                  min={0}
                  className={styles.input}
                  value={damageFee}
                  onChange={(e) => setDamageFee(e.target.value)}
                />
              </div>

              <div>
                <label className={styles.fieldLabel}>Return Notes</label>
                <input
                  className={styles.input}
                  value={returnRemarks}
                  onChange={(e) => setReturnRemarks(e.target.value)}
                  placeholder="Optional inspection remarks..."
                />
              </div>

              <div className={styles.summaryBar}>
                <span>
                  Working Overdue: <strong>{returnLateStats.workingDays}d</strong> (
                  {returnLateStats.chargeableDays}d chargeable
                  {returnLateStats.excludedHolidays > 0
                    ? ` · ${returnLateStats.excludedHolidays} Sunday/holiday excl.`
                    : ''}
                  )
                </span>
                <span className={styles.divider}>|</span>
                <span>
                  Late Fine: <span className={styles.summaryAmber}>{formatINR(returnLateStats.lateFine)}</span>
                </span>
                <span className={styles.divider}>|</span>
                <span>
                  Total Fine:{' '}
                  <span className={styles.summaryCrimson}>
                    {formatINR(returnLateStats.lateFine + (Number(damageFee) || 0))}
                  </span>
                </span>
              </div>
            </div>
            <div className={styles.modalFooter}>
              <span className={styles.cellSub}>
                Any fine &gt; ₹0 is billed to Fines Desk
              </span>
              <div className="d-flex gap-2">
                <button
                  type="button"
                  className={`${styles.btn} ${styles.btnOutline}`}
                  onClick={() => setReturnTarget(null)}
                >
                  Cancel
                </button>
                <button type="submit" className={`${styles.btn} ${styles.btnPrimary}`}>
                  Complete Return
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Loan Receipt Slip Modal */}
      {slipLoan && (
        <div className={styles.backdrop} role="dialog" aria-modal="true">
          <div className={styles.modal}>
            <div className={styles.modalHeader}>
              <h3 className={styles.modalTitle}>Circulation Slip — {slipLoan.loanNo}</h3>
              <button
                type="button"
                className={styles.modalCloseBtn}
                onClick={() => setSlipLoan(null)}
              >
                <X size={16} />
              </button>
            </div>
            <div className={styles.modalBody}>
              <div className={styles.cardBox}>
                <div className={styles.cardBoxBody}>
                  <div className={styles.cellPrimary} style={{ marginBottom: 6 }}>
                    {[settings.libraryName, settings.branchCode].filter(Boolean).join(' · ')}
                  </div>
                  <div className={styles.kvRow}>
                    <span className={styles.kvKey}>Loan No.</span>
                    <span className={styles.kvVal}>{slipLoan.loanNo}</span>
                  </div>
                  <div className={styles.kvRow}>
                    <span className={styles.kvKey}>Book</span>
                    <span className={styles.kvVal}>
                      {books.find((b) => b.id === slipLoan.bookId)?.title}
                    </span>
                  </div>
                  <div className={styles.kvRow}>
                    <span className={styles.kvKey}>Accession Copy</span>
                    <span className={styles.kvVal}>{slipLoan.accessionNo}</span>
                  </div>
                  <div className={styles.kvRow}>
                    <span className={styles.kvKey}>Member</span>
                    <span className={styles.kvVal}>
                      {members.find((m) => m.id === slipLoan.memberId)?.name} (
                      {members.find((m) => m.id === slipLoan.memberId)?.cardNo})
                    </span>
                  </div>
                  <div className={styles.kvRow}>
                    <span className={styles.kvKey}>Issue Date</span>
                    <span className={styles.kvVal}>{formatShortDate(slipLoan.issueDate)}</span>
                  </div>
                  <div className={styles.kvRow}>
                    <span className={styles.kvKey}>Due Date</span>
                    <span className={styles.kvVal}>{formatShortDate(slipLoan.dueDate)}</span>
                  </div>
                </div>
              </div>
            </div>
            <div className={styles.modalFooter}>
              <span />
              <div className="d-flex gap-2">
                <button
                  type="button"
                  className={`${styles.btn} ${styles.btnOutline}`}
                  onClick={() => setSlipLoan(null)}
                >
                  Close
                </button>
                <button
                  type="button"
                  className={`${styles.btn} ${styles.btnPrimary}`}
                  onClick={(e) => {
                    onNotify(`Printing slip ${slipLoan.loanNo}`);
                    printLibraryDocument(e.currentTarget);
                  }}
                >
                  <Printer size={14} />
                  <span>Print Slip</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Overdue Reminder Notice Modal */}
      {reminderLoan && (() => {
        const calc = countChargeableOverdueDays(reminderLoan.dueDate, TODAY_ISO, settings);
        const fineAmtNumber = calc.chargeableDays * settings.dailyFineRate;
        const fineAmt = formatINR(fineAmtNumber);
        const msg = `Dear ${reminderLoan.member?.name ?? 'Borrower'}, your borrowed book "${reminderLoan.book?.title}" (${reminderLoan.accessionNo}) was due on ${formatShortDate(reminderLoan.dueDate)} (${calc.workingOverdueDays} working day(s) overdue). Accrued fine: ${fineAmt}. Please return it to ${settings.libraryName}.`;
        const phoneDigits = (reminderLoan.member?.phone || '').replace(/\D/g, '');
        const waHref =
          phoneDigits.length >= 10
            ? `https://wa.me/${phoneDigits}?text=${encodeURIComponent(msg)}`
            : null;
        const mailHref =
          reminderLoan.member?.email && reminderLoan.member.email.includes('@')
            ? `mailto:${encodeURIComponent(reminderLoan.member.email)}?subject=${encodeURIComponent(`Overdue Library Reminder (${reminderLoan.loanNo})`)}&body=${encodeURIComponent(msg)}`
            : null;
        return (
          <div className={styles.backdrop} role="dialog" aria-modal="true">
            <div className={styles.modal}>
              <div className={styles.modalHeader}>
                <h3 className={styles.modalTitle}>Overdue Notice — {reminderLoan.loanNo}</h3>
                <button
                  type="button"
                  className={styles.modalCloseBtn}
                  onClick={() => setReminderLoan(null)}
                >
                  <X size={16} />
                </button>
              </div>
              <div className={styles.modalBody}>
                <div className={styles.mobileMetric}>
                  <div className={styles.cellPrimary}>{reminderLoan.member?.name}</div>
                  <div className={styles.cellSub}>
                    {reminderLoan.member?.email} · {reminderLoan.member?.phone}
                  </div>
                </div>
                <div
                  style={{
                    border: '1px solid #fecdd3',
                    borderRadius: 8,
                    padding: 12,
                    backgroundColor: '#fff1f2',
                    fontSize: 12.5,
                    lineHeight: 1.55,
                    color: '#881337',
                  }}
                >
                  Dear {reminderLoan.member?.name},<br />
                  Your borrowed title <strong>{reminderLoan.book?.title}</strong> (Copy{' '}
                  {reminderLoan.accessionNo}) was due on{' '}
                  <strong>{formatShortDate(reminderLoan.dueDate)}</strong> and is currently{' '}
                  <strong>{calc.workingOverdueDays} working day(s) overdue</strong>
                  {calc.excludedHolidayDays > 0
                    ? ` (${calc.excludedHolidayDays} Sunday/holiday day(s) excluded)`
                    : ''}
                  . Accrued late fee: <strong>{fineAmt}</strong>. Please return the book at the
                  Circulation Desk.
                </div>
              </div>
              <div className={styles.modalFooter}>
                <span className={styles.cellSub}>Copying text does not send a reminder; delivery requires a configured provider</span>
                <div className="d-flex flex-wrap gap-2">
                  <button
                    type="button"
                    className={`${styles.btn} ${styles.btnTintViolet}`}
                    onClick={async () => {
                      try{if(!navigator.clipboard?.writeText)throw new Error('Clipboard unavailable.');await navigator.clipboard.writeText(msg);onNotify('Copied WhatsApp/SMS reminder message to clipboard');}
                      catch(error:any){onNotify(error.message || 'Unable to copy reminder.');}
                    }}
                  >
                    <Copy size={14} />
                    <span>Copy Text</span>
                  </button>
                  {waHref && (
                    <a
                      href={waHref}
                      target="_blank"
                      rel="noreferrer"
                      className={`${styles.btn} ${styles.btnSuccess}`}
                    >
                      <MessageSquare size={14} />
                      <span>WhatsApp</span>
                    </a>
                  )}
                  {mailHref && (
                    <a href={mailHref} className={`${styles.btn} ${styles.btnTintBlue}`}>
                      <Mail size={14} />
                      <span>Email</span>
                    </a>
                  )}
                  {onDispatchOverdueAlerts && (
                    <button
                      type="button"
                      className={`${styles.btn} ${styles.btnAmber}`}
                      disabled={dispatchingAlerts}
                      onClick={() => {
                        void handleDispatchBulkAlerts(reminderLoan.id).then(() =>
                          setReminderLoan(null)
                        ).catch(()=>{});
                      }}
                    >
                      <Send size={14} />
                      <span>{dispatchingAlerts ? 'Sending...' : 'Dispatch Alert'}</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Book Bank / Bulk Class-Set Issue Modal */}
      {bulkModalOpen && onBulkIssueBooks && (
        <div className={styles.backdrop} role="dialog" aria-modal="true">
          <form className={`${styles.modal} ${styles.modalWide}`} onSubmit={handleSubmitBulkIssue}>
            <div className={styles.modalHeader}>
              <h3 className={styles.modalTitle}>Book Bank / Bulk Class-Set Issue</h3>
              <button
                type="button"
                className={styles.modalCloseBtn}
                onClick={() => setBulkModalOpen(false)}
              >
                <X size={16} />
              </button>
            </div>
            <div className={styles.modalBody}>
              <div className="row g-2">
                <div className="col-12 col-md-5">
                  <label className={styles.fieldLabel}>Class / Batch Label</label>
                  <input
                    className={styles.input}
                    value={bulkBatchLabel}
                    onChange={(e) => setBulkBatchLabel(e.target.value)}
                    placeholder="e.g. Class X-A Science Book Bank"
                  />
                </div>
                <div className="col-6 col-md-3">
                  <label className={styles.fieldLabel}>Issue Date</label>
                  <input
                    type="date"
                    className={styles.input}
                    value={bulkIssueDate}
                    onChange={(e) => setBulkIssueDate(e.target.value)}
                  />
                </div>
                <div className="col-6 col-md-4">
                  <label className={styles.fieldLabel}>Term / Return Due Date</label>
                  <input
                    type="date"
                    className={styles.input}
                    value={bulkDueDate}
                    onChange={(e) => setBulkDueDate(e.target.value)}
                  />
                </div>
              </div>

              <div className="d-flex flex-wrap align-items-center justify-content-between gap-2">
                <label className={styles.fieldLabel} style={{ marginBottom: 0 }}>
                  Assignment Style
                </label>
                <div className={styles.segmented}>
                  <button
                    type="button"
                    className={`${styles.tabBtn} ${bulkAssignMode === 'custodian' ? styles.tabBtnActive : ''}`}
                    onClick={() => setBulkAssignMode('custodian')}
                  >
                    1 Custodian (Teacher / CR)
                  </button>
                  <button
                    type="button"
                    className={`${styles.tabBtn} ${bulkAssignMode === 'per_student' ? styles.tabBtnActive : ''}`}
                    onClick={() => setBulkAssignMode('per_student')}
                  >
                    Per Student Copy
                  </button>
                </div>
              </div>

              {bulkAssignMode === 'custodian' && (
                <div className={styles.mobileMetric}>
                  <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-2">
                    <strong style={{ fontSize: 12.5 }}>Custodian Details</strong>
                    {isOpenAccess && (
                      <div className={styles.segmented}>
                        <button
                          type="button"
                          className={`${styles.tabBtn} ${bulkCustodianMode === 'quick' ? styles.tabBtnActive : ''}`}
                          onClick={() => setBulkCustodianMode('quick')}
                        >
                          Quick Teacher / CR
                        </button>
                        <button
                          type="button"
                          className={`${styles.tabBtn} ${bulkCustodianMode === 'member' ? styles.tabBtnActive : ''}`}
                          onClick={() => setBulkCustodianMode('member')}
                        >
                          Registered Member
                        </button>
                      </div>
                    )}
                  </div>
                  {isOpenAccess && bulkCustodianMode === 'quick' ? (
                    <div className="row g-2">
                      <div className="col-12 col-md-4">
                        <input
                          className={styles.input}
                          value={bulkCustodianName}
                          onChange={(e) => setBulkCustodianName(e.target.value)}
                          placeholder="Teacher / CR Name *"
                        />
                      </div>
                      <div className="col-6 col-md-4">
                        <input
                          className={styles.input}
                          value={bulkCustodianCode}
                          onChange={(e) => setBulkCustodianCode(e.target.value)}
                          placeholder="Staff / Roll Code"
                        />
                      </div>
                      <div className="col-6 col-md-4">
                        <input
                          className={styles.input}
                          value={bulkCustodianDept}
                          onChange={(e) => setBulkCustodianDept(e.target.value)}
                          placeholder="Class / Section"
                        />
                      </div>
                    </div>
                  ) : (
                    <select
                      className={styles.select}
                      value={bulkCustodianMemberId}
                      onChange={(e) => setBulkCustodianMemberId(Number(e.target.value))}
                    >
                      <option value={0}>Select custodian member...</option>
                      {members.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.cardNo} · {m.name} ({m.type})
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              )}

              <div>
                <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-1">
                  <label className={styles.fieldLabel} style={{ marginBottom: 0 }}>
                    Select Available Book Copies ({selectedBulkAccessions.length}/60 selected)
                  </label>
                  <button
                    type="button"
                    className={`${styles.btn} ${styles.btnOutline} ${styles.btnSm}`}
                    onClick={() => setSelectedBulkAccessions([])}
                  >
                    Clear Selection
                  </button>
                </div>
                <input
                  className={styles.input}
                  value={bulkCopySearch}
                  onChange={(e) => setBulkCopySearch(e.target.value)}
                  placeholder="Filter by book title, subject, or accession no..."
                  style={{ marginBottom: 8 }}
                />
                <div
                  style={{
                    maxHeight: 240,
                    overflowY: 'auto',
                    border: '1px solid #e2e8f0',
                    borderRadius: 8,
                    padding: 8,
                    backgroundColor: '#f8fafc',
                  }}
                >
                  {allAvailableBulkCopies.slice(0, 60).map((item) => {
                    const checked = selectedBulkAccessions.includes(item.accessionNo);
                    const studentRow = perStudentAssigns[item.accessionNo] ?? {
                      memberId: 0,
                      borrowerName: '',
                      borrowerCode: '',
                    };
                    return (
                      <div
                        key={item.accessionNo}
                        style={{
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 6,
                          padding: '6px 8px',
                          borderBottom: '1px solid #e2e8f0',
                          backgroundColor: checked ? '#eef2ff' : '#ffffff',
                        }}
                      >
                        <label
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: 8,
                            cursor: 'pointer',
                            fontSize: 12.5,
                          }}
                        >
                          <span className="d-flex align-items-center gap-2">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={(e) => {
                                if (e.target.checked) {
                                  if (selectedBulkAccessions.length >= 60) return;
                                  setSelectedBulkAccessions((prev) => [...prev, item.accessionNo]);
                                } else {
                                  setSelectedBulkAccessions((prev) =>
                                    prev.filter((a) => a !== item.accessionNo)
                                  );
                                }
                              }}
                            />
                            <strong>{item.accessionNo}</strong> · {item.book.title}
                          </span>
                          <span className={styles.cellSub}>{item.rackLocation}</span>
                        </label>

                        {checked && bulkAssignMode === 'per_student' && (
                          <div className="row g-2 ps-4">
                            {isOpenAccess ? (
                              <>
                                <div className="col-6">
                                  <input
                                    className={styles.input}
                                    value={studentRow.borrowerName}
                                    onChange={(e) =>
                                      setPerStudentAssigns((prev) => ({
                                        ...prev,
                                        [item.accessionNo]: {
                                          ...studentRow,
                                          borrowerName: e.target.value,
                                        },
                                      }))
                                    }
                                    placeholder="Student Name *"
                                  />
                                </div>
                                <div className="col-6">
                                  <input
                                    className={styles.input}
                                    value={studentRow.borrowerCode}
                                    onChange={(e) =>
                                      setPerStudentAssigns((prev) => ({
                                        ...prev,
                                        [item.accessionNo]: {
                                          ...studentRow,
                                          borrowerCode: e.target.value,
                                        },
                                      }))
                                    }
                                    placeholder="Roll / Admission No."
                                  />
                                </div>
                              </>
                            ) : (
                              <div className="col-12">
                                <select
                                  className={styles.select}
                                  value={studentRow.memberId || 0}
                                  onChange={(e) =>
                                    setPerStudentAssigns((prev) => ({
                                      ...prev,
                                      [item.accessionNo]: {
                                        ...studentRow,
                                        memberId: Number(e.target.value),
                                      },
                                    }))
                                  }
                                >
                                  <option value={0}>Select student member...</option>
                                  {members.map((m) => (
                                    <option key={m.id} value={m.id}>
                                      {m.cardNo} · {m.name}
                                    </option>
                                  ))}
                                </select>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                  {allAvailableBulkCopies.length === 0 && (
                    <div className={styles.emptyState}>No available copies match your filter.</div>
                  )}
                </div>
              </div>

              {bulkErr && <div className={styles.errorText}>{bulkErr}</div>}
            </div>
            <div className={styles.modalFooter}>
              <span className={styles.cellSub}>
                Due {formatShortDate(shiftOffHolidaysISO(bulkDueDate, settings))}
              </span>
              <div className="d-flex gap-2">
                <button
                  type="button"
                  className={`${styles.btn} ${styles.btnOutline}`}
                  onClick={() => setBulkModalOpen(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className={`${styles.btn} ${styles.btnPrimary}`}
                  disabled={bulkSubmitting}
                >
                  <Layers size={14} />
                  <span>
                    {bulkSubmitting
                      ? 'Issuing Batch...'
                      : `Issue ${selectedBulkAccessions.length} Book(s)`}
                  </span>
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {scanCamTarget && (
        <CameraScannerModal
          title={scanCamTarget === 'card' ? 'Scan Member Library Card' : 'Scan Book Barcode / Accession'}
          onDetected={(code) => {
            if (scanCamTarget === 'card') {
              setScanCardInput(code);
            } else {
              setScanBookInput(code);
            }
            setScanCamTarget(null);
            onNotify(`Scanned: ${code}`);
          }}
          onClose={() => setScanCamTarget(null)}
        />
      )}
    </div>
  );
}
