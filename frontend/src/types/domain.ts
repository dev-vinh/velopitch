export enum UserRole {
  PLAYER = 'PLAYER',
  OWNER = 'OWNER',
  ADMIN = 'ADMIN',
}

export enum UserStatus {
  ACTIVE = 'ACTIVE',
  PENDING = 'PENDING',
  LOCKED = 'LOCKED',
}

export enum ApprovalStatus {
  PENDING = 'PENDING',
  APPROVED = 'APPROVED',
  REJECTED = 'REJECTED',
}

export enum TeamLevel {
  VUI = 'VUI',
  TRUNG_BINH = 'TRUNG_BINH',
  KHA = 'KHA',
  MANH = 'MANH',
}

export enum PitchType {
  S5 = 'S5',
  S7 = 'S7',
  S11 = 'S11',
  FUTSAL = 'FUTSAL',
}

export enum SlotStatus {
  OPEN = 'OPEN',
  HELD = 'HELD',
  CONFIRMED = 'CONFIRMED',
  CLOSED = 'CLOSED',
}

export enum SlotSource {
  SHEET = 'SHEET',
  MANUAL = 'MANUAL',
}

export enum MatchStatus {
  OPEN = 'OPEN',
  MATCHED = 'MATCHED',
  CONFIRMED = 'CONFIRMED',
  COMPLETED = 'COMPLETED',
  NO_SHOW = 'NO_SHOW',
  CANCELLED = 'CANCELLED',
  EXPIRED = 'EXPIRED',
}

export enum MatchCreatedByType {
  PLAYER = 'PLAYER',
  OWNER = 'OWNER',
}

export enum TeamSide {
  A = 'A',
  B = 'B',
}

export enum DepositStatus {
  WAITING = 'WAITING',
  PAID = 'PAID',
  REFUNDED = 'REFUNDED',
  FORFEITED = 'FORFEITED',
  APPLIED = 'APPLIED',
  EXPIRED = 'EXPIRED',
}

export enum PaymentMethod {
  QR = 'QR',
  WALLET = 'WALLET',
}

export enum PaymentPurpose {
  DEPOSIT = 'DEPOSIT',
  BUY_POINTS = 'BUY_POINTS',
}

export enum OwnerReportSide {
  A = 'A',
  B = 'B',
  BOTH = 'BOTH',
}

export enum WithdrawalStatus {
  REQUESTED = 'REQUESTED',
  PAID = 'PAID',
  REJECTED = 'REJECTED',
}

export enum PaymentRequestStatus {
  PENDING = 'PENDING',
  PAID = 'PAID',
  EXPIRED = 'EXPIRED',
  FAILED = 'FAILED',
  SUSPICIOUS = 'SUSPICIOUS',
}

export enum PointTxType {
  MONTHLY_GRANT = 'MONTHLY_GRANT',
  PURCHASE = 'PURCHASE',
  RESERVE = 'RESERVE',
  RELEASE = 'RELEASE',
  CHARGE = 'CHARGE',
  ADJUST = 'ADJUST',
}

export enum SheetConnectionStatus {
  ACTIVE = 'ACTIVE',
  ERROR = 'ERROR',
  REVOKED = 'REVOKED',
  DISCONNECTED = 'DISCONNECTED',
}

export enum SyncDirection {
  PULL = 'PULL',
  PUSH = 'PUSH',
}

export enum SettlementPeriodType {
  WEEKLY = 'WEEKLY',
  MONTHLY = 'MONTHLY',
}

export enum SettlementStatus {
  DRAFT = 'DRAFT',
  PAID = 'PAID',
}

export enum LedgerAccountType {
  ASSET = 'ASSET',
  LIABILITY = 'LIABILITY',
  REVENUE = 'REVENUE',
}

export enum BlogKind {
  PLATFORM = 'PLATFORM',
  FIELD = 'FIELD',
  HOT_MATCHES = 'HOT_MATCHES',
}

export enum BlogStatus {
  PUBLISHED = 'PUBLISHED',
  UNPUBLISHED = 'UNPUBLISHED',
}

export enum TimeSlotFilter {
  MORNING = 'MORNING',
  AFTERNOON = 'AFTERNOON',
  EVENING = 'EVENING',
}

export enum MatchDatePreset {
  TODAY = 'TODAY',
  TOMORROW = 'TOMORROW',
  WEEKEND = 'WEEKEND',
}

export enum FilterAll {
  ALL = 'ALL',
}

export enum WalletTransactionKind {
  DEPOSIT_PAY = 'DEPOSIT_PAY',
  DEPOSIT_REFUND = 'DEPOSIT_REFUND',
  PENALTY_COMPENSATION = 'PENALTY_COMPENSATION',
  WITHDRAWAL = 'WITHDRAWAL',
  WITHDRAWAL_REQUEST = 'WITHDRAWAL_REQUEST',
  WITHDRAWAL_REFUND = 'WITHDRAWAL_REFUND',
  SUSPICIOUS_MANUAL_CREDIT = 'SUSPICIOUS_MANUAL_CREDIT',
}

export interface UserSummary {
  id: string;
  email: string;
  fullName: string;
  phone?: string;
  role: UserRole;
  status: UserStatus;
  lockedReason?: string | null;
  consecutiveCancels: number;
  ownerApprovalStatus?: ApprovalStatus;
  businessName?: string;
  businessAddress?: string;
  createdAt?: string;
}

export interface AuthResponse {
  accessToken: string;
  user: UserSummary;
}

export interface TeamMember {
  id: string;
  teamId: string;
  fullName: string;
  phone?: string;
  jerseyNo?: number;
}

export interface Team {
  id: string;
  ownerUserId: string;
  name: string;
  district: string;
  level: TeamLevel;
  logoUrl?: string;
  isActive: boolean;
  captainPhone?: string;
  captainName?: string;
  members: TeamMember[];
}

export interface Pitch {
  id: string;
  fieldId: string;
  name: string;
  pitchType: PitchType;
  isActive: boolean;
}

export interface Field {
  id: string;
  ownerUserId: string;
  name: string;
  address: string;
  district: string;
  description?: string;
  phonePublic?: string;
  images: string[];
  isActive: boolean;
  pitches: Pitch[];
  openSlots7Days: number;
  minPrice?: number;
  maxPrice?: number;
  amenities?: string[];
}

export interface Slot {
  id: string;
  fieldId: string;
  fieldName: string;
  district: string;
  pitchId: string;
  pitchName: string;
  pitchType: PitchType;
  startAt: string;
  endAt: string;
  price: number;
  status: SlotStatus;
  matchId?: string | null;
  matchCode?: string | null;
  matchLabel?: string | null;
  source: SlotSource;
  sheetRowRef?: string | null;
}

export interface DepositInfo {
  id: string;
  matchId: string;
  teamId: string;
  teamSide: TeamSide;
  teamName: string;
  userId: string;
  amount: number;
  status: DepositStatus;
  paidAt?: string | null;
  method?: PaymentMethod | null;
  transferNote: string;
  qrPayload?: string;
}

export interface Match {
  id: string;
  code: string;
  slotId: string;
  fieldId: string;
  fieldName: string;
  fieldAddress: string;
  district: string;
  pitchId: string;
  pitchName: string;
  pitchType: PitchType;
  startAt: string;
  endAt: string;
  createdByUserId: string;
  createdByType: MatchCreatedByType;
  teamA?: {
    id: string;
    name: string;
    level: TeamLevel;
    district: string;
    ownerUserId: string;
    captainName: string;
    captainPhone: string;
  } | null;
  teamB?: {
    id: string;
    name: string;
    level: TeamLevel;
    district: string;
    ownerUserId: string;
    captainName: string;
    captainPhone: string;
  } | null;
  splitA: number;
  splitB: number;
  totalPrice: number;
  depositEach: number;
  status: MatchStatus;
  note?: string;
  payDeadlineAt?: string | null;
  openExpiresAt: string;
  cancelReason?: string | null;
  ownerReport?: OwnerReportSide | null;
  ownerReportedAt?: string | null;
  depositA?: DepositInfo | null;
  depositB?: DepositInfo | null;
  serverTime: string;
}

export interface WalletTransaction {
  id: string;
  kind: WalletTransactionKind | string;
  amount: number; // positive = credit, negative = debit
  description: string;
  matchCode?: string | null;
  createdAt: string;
}

export interface WithdrawalRequest {
  id: string;
  userId: string;
  userName: string;
  userEmail: string;
  amount: number;
  bankInfo: string;
  status: WithdrawalStatus;
  note?: string | null;
  handledAt?: string | null;
  createdAt: string;
}

export interface WalletSummary {
  balance: number;
  transactions: WalletTransaction[];
  withdrawals: WithdrawalRequest[];
}

export interface AppNotification {
  id: string;
  type: string;
  title: string;
  body: string;
  link?: string | null;
  readAt?: string | null;
  createdAt: string;
}

export interface OwnerPointsSummary {
  freePoints: number;
  paidPoints: number;
  reservedPoints: number;
  availablePoints: number;
  freeResetMonth: string;
  packages: {
    id: string;
    name: string;
    points: number;
    price: number;
    isActive: boolean;
  }[];
  transactions: {
    id: string;
    type: PointTxType;
    points: number;
    fromFree: number;
    fromPaid: number;
    matchCode?: string | null;
    note: string;
    createdAt: string;
  }[];
}

export interface SheetSyncRowError {
  rowNumber: number;
  column?: string;
  message: string;
}

export interface SheetConnection {
  id?: string | null;
  fieldId?: string | null;
  fieldName: string;
  spreadsheetUrl: string;
  spreadsheetId: string;
  tabName: string;
  availableTabs: string[];
  googleEmail: string;
  status: SheetConnectionStatus;
  lastPullAt?: string | null;
  lastError?: string | null;
  logs: {
    id: string;
    direction: SyncDirection;
    rowsOk: number;
    rowsError: number;
    errors: SheetSyncRowError[];
    at: string;
  }[];
}

export interface SettlementRecord {
  id: string;
  periodStart: string;
  periodEnd: string;
  periodType: SettlementPeriodType;
  totalAmount: number;
  status: SettlementStatus;
  paidAt?: string | null;
  note?: string;
  items: {
    id: string;
    matchCode: string;
    pitchName: string;
    playedAt: string;
    teamsLabel: string;
    amount: number;
    typeLabel: string;
  }[];
}

export interface McpApiKey {
  id: string;
  label: string;
  maskedKey: string;
  plainKeyOnce?: string;
  lastUsedAt?: string | null;
  revokedAt?: string | null;
  createdAt: string;
}

export interface OwnerProfileApplication {
  userId: string;
  fullName: string;
  email: string;
  phone: string;
  businessName: string;
  address: string;
  taxCode?: string | null;
  approvalStatus: ApprovalStatus;
  rejectReason?: string | null;
  approvedAt?: string | null;
  createdAt: string;
}

export interface SystemSettingsMap {
  'deposit.percent': string;
  'match.pay_window_minutes': string;
  'match.cancel_cutoff_hours': string;
  'match.noshow_report_minutes': string;
  'match.open_expire_hours_before': string;
  'cancel.warn_at': string;
  'cancel.lock_at': string;
  'penalty.owner_share_percent': string;
  'points.free_monthly': string;
  'points.per_match': string;
  'points.default_package_price': string;
  'sheet.pull_interval_minutes': string;
  'blog.hot_matches_cron': string;
}

export interface SuspiciousPayment {
  id: string;
  purpose: PaymentPurpose;
  userName: string;
  userEmail: string;
  matchCode?: string | null;
  expectedAmount: number;
  receivedAmount: number;
  gateway: string;
  gatewayOrderCode: string;
  transferNote: string;
  status: PaymentRequestStatus;
  reason: string;
  createdAt: string;
}

export interface LedgerJournal {
  id: string;
  kind: string;
  matchCode?: string | null;
  description: string;
  postedAt: string;
  lines: {
    id: string;
    accountCode: string;
    accountType: LedgerAccountType;
    debit: number;
    credit: number;
  }[];
}

export interface BlogPost {
  id: string;
  kind: BlogKind;
  slug: string;
  title: string;
  metaDescription: string;
  excerpt: string;
  bodyParagraphs: string[];
  author: string;
  readMinutes: number;
  views: number;
  coverImage?: string;
  fieldId?: string | null;
  status: BlogStatus;
  publishedAt: string;
}

export interface AuditLogEntry {
  id: string;
  actorEmail: string;
  action: string;
  entityType: string;
  entityId: string;
  beforeState?: Record<string, unknown> | null;
  afterState?: Record<string, unknown> | null;
  ip: string;
  at: string;
}
