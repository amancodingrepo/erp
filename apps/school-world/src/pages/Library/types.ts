export type LibraryModuleId =
  | 'dashboard'
  | 'catalog'
  | 'racks'
  | 'circulation'
  | 'rfid-hub'
  | 'footfall'
  | 'reservations'
  | 'members'
  | 'fines'
  | 'acquisitions'
  | 'requests'
  | 'serials'
  | 'digital'
  | 'binding'
  | 'audit'
  | 'reading-room'
  | 'reports'
  | 'settings'
  | 'walkthrough';

export interface LibraryRack {
  id: number;
  rackCode: string;
  rackName: string;
  wingFloor: string;
  subjectSection: string;
  notes?: string;
}

export interface LibraryShelf {
  id: number;
  rackId: number;
  shelfCode: string; // Matches book.rackShelf, e.g. 'R-A1 / Shelf 2'
  shelfLabel: string; // e.g. 'Shelf 2'
  levelNumber: number;
  capacity: number;
  subjectFocus: string;
}

export type BookCondition = 'Good' | 'Fair' | 'Repair' | 'Damaged' | 'Lost';
export type CopyStatus = 'Available' | 'Issued' | 'Reserved' | 'Repair' | 'Lost';

export interface BookCopy {
  accessionNo: string;
  barcode: string;
  rfidUid?: string;
  status: CopyStatus;
  condition: BookCondition;
  rackLocation: string;
  acquiredDate: string;
  notes?: string;
}

export interface Book {
  id: number;
  isbn: string;
  title: string;
  subtitle?: string;
  author: string;
  publisher: string;
  publishYear: number | null;
  edition: string;
  category: string;
  language: string;
  callNumber: string;
  rackShelf: string;
  pages: number | null;
  price: number | null;
  isReferenceOnly: boolean | null;
  copies: BookCopy[];
  addedDate: string;
  description?: string;
}

export type MemberType = 'Student' | 'Faculty' | 'Staff' | 'Researcher';
export type MemberStatus = 'Active' | 'Suspended' | 'Expired';

export interface Member {
  id: number;
  cardNo: string;
  rfidCardUid?: string;
  name: string;
  email: string;
  phone: string;
  department: string;
  type: MemberType;
  status: MemberStatus;
  joinedDate: string;
  expiryDate: string;
  address?: string;
}

export type CirculationStatus = 'Issued' | 'Overdue' | 'Returned' | 'Lost';

export interface CirculationRecord {
  id: number;
  loanNo: string;
  bookId: number;
  accessionNo: string;
  memberId: number;
  issueDate: string; // YYYY-MM-DD
  dueDate: string; // YYYY-MM-DD
  returnDate?: string; // YYYY-MM-DD
  renewalCount: number;
  status: CirculationStatus;
  issuedBy: string;
  remarks?: string;
}

export type ReservationStatus = 'Waiting' | 'Ready' | 'Fulfilled' | 'Cancelled' | 'Expired';

export interface Reservation {
  id: number;
  holdNo: string;
  bookId: number;
  memberId: number;
  requestedDate: string; // YYYY-MM-DD
  expiryDate: string; // YYYY-MM-DD
  status: ReservationStatus;
  priority: number;
  notified: boolean;
}

export type FineStatus = 'Unpaid' | 'Paid' | 'Waived';
export type FineReason = 'Late Return' | 'Damaged Book' | 'Lost Book' | 'Card Replacement' | 'Other';
export type PaymentMode = 'Cash' | 'UPI' | 'Card' | 'Payroll / Fee';

export interface FineRecord {
  id: number;
  fineNo: string;
  memberId: number;
  circulationId?: number;
  bookTitle?: string;
  reason: FineReason;
  amount: number;
  overdueDays?: number;
  createdDate: string;
  status: FineStatus;
  paidDate?: string;
  paymentMode?: PaymentMode;
  receiptNo?: string;
  paymentLinkId?: string;
  paymentLinkUrl?: string;
  gatewayPaymentId?: string;
  notes?: string;
}

export interface Vendor {
  id: number;
  code: string;
  name: string;
  contactPerson: string;
  phone: string;
  email: string;
  city: string;
  gstNo?: string;
  categories: string;
  rating: number;
}

export type PurchaseOrderStatus = 'Requested' | 'Approved' | 'Ordered' | 'Received' | 'Cancelled';

export interface PurchaseOrder {
  id: number;
  poNumber: string;
  vendorId: number;
  bookTitle: string;
  author: string;
  isbn: string;
  category: string;
  quantity: number;
  unitPrice: number;
  orderDate: string;
  expectedDate: string;
  receivedDate?: string;
  status: PurchaseOrderStatus;
  requestedBy: string;
}

export type SerialFrequency = 'Daily' | 'Weekly' | 'Bi-Weekly' | 'Monthly' | 'Quarterly';
export type SerialStatus = 'Active' | 'Expiring Soon' | 'Expired';

export interface SerialIssueLog {
  id: number;
  issueLabel: string;
  receivedDate: string;
  condition: 'Good' | 'Missing Supplement' | 'Damaged';
}

export interface SerialSubscription {
  id: number;
  issn: string;
  title: string;
  publisher: string;
  category: string;
  frequency: SerialFrequency;
  vendorName: string;
  annualCost: number;
  startDate: string;
  endDate: string;
  status: SerialStatus;
  issues: SerialIssueLog[];
}

export type DigitalFormat = 'PDF E-Book' | 'EPUB' | 'Research Paper' | 'Video Course' | 'Audiobook';

export interface DigitalResource {
  id: number;
  code: string;
  title: string;
  author: string;
  category: string;
  format: DigitalFormat;
  fileSize: string;
  licenseSeats: number;
  activeUsers: number;
  downloads: number;
  addedDate: string;
  accessUrl: string;
}

export type AuditItemStatus = 'Pending' | 'Verified' | 'Missing' | 'Damaged';

export interface StockAuditItem {
  accessionNo: string;
  bookTitle: string;
  rackLocation: string;
  expectedStatus: CopyStatus;
  auditStatus: AuditItemStatus;
  checkedAt?: string;
  note?: string;
}

export interface StockAuditSession {
  id: number;
  auditCode: string;
  title: string;
  section: string;
  startedDate: string;
  completedDate?: string;
  auditor: string;
  status: 'In Progress' | 'Completed';
  items: StockAuditItem[];
}

export type SeatZone = 'Silent Study' | 'Reference Hall' | 'Digital Cubicle';
export type SeatStatus = 'Available' | 'Occupied' | 'Reserved' | 'Maintenance';

export interface ReadingSeat {
  id: number;
  seatCode: string;
  zone: SeatZone;
  hasPower: boolean;
  status: SeatStatus;
  memberId?: number;
  checkInTime?: string;
}

export type MaintenanceIssueType =
  | 'Spine Binding'
  | 'Torn Pages'
  | 'Water Damage'
  | 'Cover Replacement'
  | 'Weeding Review';

export type MaintenanceStatus = 'In Queue' | 'At Bindery' | 'Completed' | 'Weeded';

export interface MaintenanceTicket {
  id: number;
  ticketNo: string;
  bookId: number;
  accessionNo: string;
  issueType: MaintenanceIssueType;
  vendorName: string;
  sentDate: string;
  expectedReturnDate: string;
  estimatedCost: number;
  status: MaintenanceStatus;
  notes?: string;
}

export type BookRequestType = 'Purchase Suggestion' | 'Inter-Library Loan';
export type BookRequestUrgency = 'Normal' | 'High' | 'Course Reserve';
export type BookRequestStatus =
  | 'Pending Review'
  | 'Approved for PO'
  | 'Borrowed via ILL'
  | 'Fulfilled'
  | 'Declined';

export interface BookRequestRecord {
  id: number;
  requestNo: string;
  title: string;
  author: string;
  isbn: string;
  category: string;
  requestType: BookRequestType;
  requestedByMemberId: number;
  partnerLibrary?: string;
  requestedDate: string;
  urgency: BookRequestUrgency;
  status: BookRequestStatus;
  estimatedPrice: number;
  linkedPoNumber?: string;
  notes?: string;
}

export interface MemberPolicyRule {
  maxBooks: number;
  loanDays: number;
  maxRenewals: number;
}

export type LibraryAccessMode = 'open_all' | 'membership_required';

export interface LibraryHoliday {
  date: string; // YYYY-MM-DD
  label: string;
}

export interface ActivityLogEntry {
  id: number;
  timestamp: string; // ISO string or readable timestamp
  actor: string;
  module: string;
  action: string;
  details: string;
}

export type FootfallPurpose =
  | 'Book Borrowing / Return'
  | 'Silent Reading'
  | 'Reference / Research'
  | 'Periodicals / Newspapers'
  | 'Digital E-Library';

export interface FootfallRecord {
  id: number;
  visitNo: string;
  memberId?: number;
  visitorCode: string;
  visitorName: string;
  visitorType: MemberType;
  department: string;
  purpose: FootfallPurpose;
  zone: string;
  date: string; // YYYY-MM-DD
  entryTime: string; // HH:MM
  exitTime?: string; // HH:MM
  status: 'Inside' | 'Exited';
}

export interface SmsAudienceRule {
  enabled: boolean;
  sendBeforeDueDays: number;
  sendOnDueDate: boolean;
  overdueRepeatDays: number[];
  templateBeforeDue: string;
  templateOverdue: string;
}

export interface AutoSmsConfig {
  masterEnabled: boolean;
  dailySendTime: string; // HH:MM (24-hr)
  channel: 'SMS' | 'WhatsApp' | 'SMS + WhatsApp';
  provider: 'ERP Webhook' | 'MSG91' | 'Fast2SMS' | 'Twilio' | 'WhatsApp Cloud';
  senderId: string;
  dltTemplateId?: string;
  whatsappTemplateName?: string;
  excludeSundaysAndHolidays: boolean;
  audiences: Record<MemberType, SmsAudienceRule>;
  lastRunAt?: string;
}

export interface SmsDispatchLog {
  id: number;
  sentAt: string;
  channel: string;
  audienceType: MemberType;
  memberName: string;
  phone: string;
  loanNo: string;
  triggerType: 'Before Due' | 'Due Today' | 'Overdue';
  message: string;
  status: 'Dispatched' | 'Previewed' | 'Skipped (Audience OFF)' | 'Webhook Failed';
}

export interface UpiPaymentConfig {
  enabled: boolean;
  paymentGatewayProvider?: 'Direct UPI VPA' | 'Razorpay Link';
  upiVpa: string;
  payeeName: string;
  paymentGatewayUrl?: string;
}

export type ErpDeskRole = 'super_admin' | 'school_admin' | 'librarian' | 'assistant' | 'student';

export interface RolePermissionSet {
  canWaiveFine: boolean;
  canDeleteBook: boolean;
  canEditSettings: boolean;
  canManageBackup: boolean;
  canTransferBooks: boolean;
  canApprovePO: boolean;
  canExportReports: boolean;
  canCollectFines: boolean;
}

export interface BranchTransferRecord {
  id: number;
  transferNo: string;
  date: string;
  fromSchoolId: string;
  fromSchoolName: string;
  toSchoolId: string;
  toSchoolName: string;
  accessionNo: string;
  bookTitle: string;
  isbn: string;
  actor: string;
  notes?: string;
}

export interface LibrarySettings {
  libraryName: string;
  branchCode: string;
  academicTerm: string;
  dailyFineRate: number;
  gracePeriodDays: number;
  holdExpiryDays: number;
  lostBookMultiplier: number;
  maxUnpaidFineLimit: number | null;
  blockExpiredMembers: boolean;
  logoDataUrl?: string;
  allowRenewalWithHold: boolean;
  policies: Record<MemberType, MemberPolicyRule>;
  accessMode: LibraryAccessMode;
  accessModeLocked: boolean;
  opacEnabled: boolean;
  excludeSundays: boolean;
  holidays: LibraryHoliday[];
  alertWebhookUrl?: string;
  autoSmsConfig?: AutoSmsConfig;
  upiConfig?: UpiPaymentConfig;
  rolePermissions?: Record<ErpDeskRole, RolePermissionSet>;
  activeDeskRole?: ErpDeskRole;
  branchTransfers?: BranchTransferRecord[];
}

export function formatINR(amount: number | null | undefined): string {
  if (amount == null || !Number.isFinite(amount)) return '—';
  return `₹${amount.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatShortDate(iso: string): string {
  if (!iso) return '—';
  const parts = iso.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return iso;
  const [y, m, d] = parts;
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${String(d).padStart(2, '0')} ${months[m - 1] || 'Jan'} ${y}`;
}

export function addDaysISO(iso: string, days: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + days);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}

export function diffDaysISO(laterISO: string, earlierISO: string): number {
  const [y1, m1, d1] = laterISO.split('-').map(Number);
  const [y2, m2, d2] = earlierISO.split('-').map(Number);
  const t1 = new Date(y1, m1 - 1, d1).getTime();
  const t2 = new Date(y2, m2 - 1, d2).getTime();
  return Math.round((t1 - t2) / (1000 * 60 * 60 * 24));
}

export let TODAY_ISO = new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());

export function setLibraryToday(iso:string){if(/^\d{4}-\d{2}-\d{2}$/.test(iso)) TODAY_ISO=iso;}

export interface RfidGateLogEntry {
  id: number;
  timestamp: string;
  tagUid: string;
  accessionNo?: string;
  bookTitle?: string;
  rackLocation?: string;
  copyStatus: string;
  verdict: 'AUTHORIZED' | 'ALARM' | 'UNKNOWN';
  gateName: string;
}



export interface SchoolTenant {
  id: string;
  schoolCode: string;
  schoolName: string;
  city?: string;
  externalSchoolRef?: string;
  createdAt: string;
}



export interface DbStatusSummary {
  storageMode: 'postgresql' | 'memory';
  schemaName: string;
  connected: boolean;
  rlsEnabled: boolean;
  publicTables: Array<{ tableName: string; columns: string[] }>;
}



// Use the authoritative calendar hydrated from the database, including after midnight reload.
export function getTodayISO(): string {return TODAY_ISO;}

export function isHolidayOrOffDayISO(
  iso: string,
  settings?: Pick<LibrarySettings, 'excludeSundays' | 'holidays'>
): boolean {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return false;
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  if (Number.isNaN(dt.getTime())) return false;
  const excludeSundays = settings?.excludeSundays ?? false;
  if (excludeSundays && dt.getDay() === 0) {
    return true;
  }
  const holidays = settings?.holidays ?? [];
  return holidays.some((h) => h.date === iso);
}

export function shiftOffHolidaysISO(
  iso: string,
  settings?: Pick<LibrarySettings, 'excludeSundays' | 'holidays'>
): string {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso;
  let candidate = iso;
  for (let i = 0; i < 3660; i += 1) {
    if (!isHolidayOrOffDayISO(candidate, settings)) {
      return candidate;
    }
    candidate = addDaysISO(candidate, 1);
  }
  return candidate;
}

export function countChargeableOverdueDays(
  dueDateISO: string,
  returnDateISO: string,
  settings?: Pick<LibrarySettings, 'excludeSundays' | 'holidays' | 'gracePeriodDays'>
): {
  calendarDays: number;
  workingOverdueDays: number;
  excludedHolidayDays: number;
  chargeableDays: number;
} {
  const calendarDays = Math.max(0, diffDaysISO(returnDateISO, dueDateISO));
  if (calendarDays === 0) {
    return { calendarDays: 0, workingOverdueDays: 0, excludedHolidayDays: 0, chargeableDays: 0 };
  }
  const dueWeekday=new Date(dueDateISO+'T12:00:00Z').getUTCDay();
  let excludedHolidayDays=0;
  if(settings?.excludeSundays){
    excludedHolidayDays=Math.floor(calendarDays/7);
    for(let i=1;i<=calendarDays%7;i++)if((dueWeekday+i)%7===0)excludedHolidayDays++;
  }
  for(const iso of new Set((settings?.holidays||[]).map(h=>h.date))){
    if(iso>dueDateISO&&iso<=returnDateISO&&(!settings?.excludeSundays||new Date(iso+'T12:00:00Z').getUTCDay()!==0))excludedHolidayDays++;
  }
  const workingOverdueDays=Math.max(0,calendarDays-excludedHolidayDays);
  const grace = Math.max(0, settings?.gracePeriodDays ?? 0);
  const chargeableDays = Math.max(0, workingOverdueDays - grace);
  return {
    calendarDays,
    workingOverdueDays,
    excludedHolidayDays,
    chargeableDays,
  };
}


export type AppUserRole = 'super_admin' | 'school_admin' | 'librarian' | 'student';

export interface SchoolTenant {
  id: string;
  schoolCode: string;
  schoolName: string;
  city?: string;
  externalSchoolRef?: string;
  createdAt: string;
}

export interface AuthUser {
  id: string;
  schoolId: string;
  schoolCode: string;
  schoolName: string;
  name: string;
  email: string;
  role: AppUserRole;
  memberId?: number;
}

export interface SchoolUserAccount {
  id: string;
  schoolId: string;
  name: string;
  email: string;
  role: AppUserRole;
  memberId?: number;
  createdAt: string;
}

