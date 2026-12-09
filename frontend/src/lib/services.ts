import { api } from './api';
import {
  FilterAll,
  MatchCreatedByType,
  PaymentMethod,
  PaymentRequestStatus,
  SlotStatus,
  WithdrawalStatus,
  type AppNotification,
  type ApprovalStatus,
  type AuditLogEntry,
  type AuthResponse,
  type BlogKind,
  type BlogPost,
  type BlogStatus,
  type Field,
  type LedgerJournal,
  type Match,
  type MatchStatus,
  type McpApiKey,
  type OwnerPointsSummary,
  type OwnerProfileApplication,
  type OwnerReportSide,
  type Pitch,
  type PitchType,
  type SettlementRecord,
  type SheetConnection,
  type Slot,
  type SuspiciousPayment,
  type SystemSettingsMap,
  type Team,
  type TeamLevel,
  type TimeSlotFilter,
  type UserRole,
  type UserStatus,
  type UserSummary,
  type WalletSummary,
  type WithdrawalRequest,
} from '../types/domain';

// ---------------------------------------------------------------------------
// 1. Auth & Account
// ---------------------------------------------------------------------------
export async function loginApi(email: string, password: string): Promise<AuthResponse> {
  const res = await api.post<AuthResponse>('/auth/login', { email, password });
  return res.data;
}

export async function registerApi(payload: {
  email: string;
  password: string;
  fullName: string;
  phone?: string;
  role: UserRole.PLAYER | UserRole.OWNER;
  businessName?: string;
  address?: string;
}): Promise<AuthResponse> {
  const res = await api.post<AuthResponse>('/auth/register', payload);
  return res.data;
}

export async function fetchMeApi(): Promise<UserSummary> {
  const res = await api.get<UserSummary>('/me');
  return res.data;
}

export async function logoutApi(): Promise<void> {
  try {
    await api.post('/auth/logout');
  } catch {
    // Ignore logout network error when clearing client session
  }
}

export async function updateProfileApi(payload: { fullName: string; phone?: string }): Promise<UserSummary> {
  const res = await api.patch<UserSummary>('/me', payload);
  return res.data;
}

export interface DepositQrInfo {
  paymentRequestId: string;
  matchCode: string;
  teamSide: string;
  amount: number;
  transferNote: string;
  gatewayOrderCode: string;
  qrPayload: string;
  checkoutUrl: string;
  expiresAt: string;
  serverTime: string;
}

export interface PointPurchaseQr {
  paymentRequestId: string;
  packageName: string;
  points: number;
  amount: number;
  gatewayOrderCode: string;
  qrPayload: string;
  checkoutUrl: string;
  expiresAt: string;
}

export async function fetchDepositQrApi(code: string): Promise<DepositQrInfo> {
  const res = await api.post<DepositQrInfo>(`/matches/${encodeURIComponent(code)}/deposits/qr`);
  return res.data;
}

export async function deactivateTeamApi(teamId: string): Promise<void> {
  await api.delete(`/teams/${teamId}`);
}

// ---------------------------------------------------------------------------
// 2. Fields & Slots
// ---------------------------------------------------------------------------
function normalizeField(f: Partial<Field>): Field {
  return {
    id: f.id ?? '',
    ownerUserId: f.ownerUserId ?? '',
    name: f.name ?? '',
    address: f.address ?? '',
    district: f.district ?? '',
    description: f.description,
    phonePublic: f.phonePublic,
    images: f.images ?? [],
    isActive: f.isActive ?? true,
    pitches: f.pitches ?? [],
    openSlots7Days: f.openSlots7Days ?? 0,
    minPrice: f.minPrice,
    maxPrice: f.maxPrice,
    amenities: f.amenities,
  };
}

export async function fetchFieldsApi(params?: {
  district?: string;
  pitchType?: PitchType | '';
  search?: string;
}): Promise<Field[]> {
  const res = await api.get<{ content: Partial<Field>[] }>('/fields', {
    params: {
      district: params?.district || undefined,
      pitchType: params?.pitchType || undefined,
      search: params?.search || undefined,
      size: 100,
    },
  });
  return (res.data.content ?? []).map(normalizeField);
}

export async function fetchFieldByIdApi(id: string): Promise<Field | null> {
  const res = await api.get<Field>(`/fields/${id}`);
  return normalizeField(res.data);
}

export async function fetchSlotsApi(params?: {
  fieldId?: string;
  date?: string; // YYYY-MM-DD
  pitchType?: PitchType | '';
  onlyOpen?: boolean;
}): Promise<Slot[]> {
  const res = await api.get<Slot[]>('/slots', {
    params: {
      fieldId: params?.fieldId || undefined,
      date: params?.date || undefined,
      pitchType: params?.pitchType || undefined,
      onlyOpen: params?.onlyOpen,
    },
  });
  return res.data;
}

// ---------------------------------------------------------------------------
// 3. Matches & Deposits
// ---------------------------------------------------------------------------
export interface MatchFilterParams {
  district?: string;
  pitchType?: PitchType | '';
  date?: string; // YYYY-MM-DD | 'TODAY' | 'TOMORROW' | 'WEEKEND'
  timeSlot?: '' | TimeSlotFilter;
  maxPrice?: number | '';
  split?: string;
  status?: MatchStatus | FilterAll;
  search?: string;
}

export async function fetchMatchesApi(params?: MatchFilterParams): Promise<Match[]> {
  const res = await api.get<Match[]>('/matches', {
    params: {
      district: params?.district || undefined,
      pitchType: params?.pitchType || undefined,
      date: params?.date || undefined,
      timeSlot: params?.timeSlot || undefined,
      maxPrice: params?.maxPrice || undefined,
      split: params?.split || undefined,
      status: params?.status && params.status !== FilterAll.ALL ? params.status : undefined,
      search: params?.search || undefined,
    },
  });
  return res.data;
}

export async function fetchMatchByCodeApi(code: string): Promise<Match | null> {
  const res = await api.get<Match>(`/matches/${encodeURIComponent(code)}`);
  return res.data;
}

export async function fetchMyMatchesApi(): Promise<Match[]> {
  const res = await api.get<Match[]>('/matches/me');
  return res.data;
}

export async function createMatchApi(payload: {
  slotId: string;
  teamId?: string;
  splitA: number;
  splitB: number;
  note?: string;
  createdByType?: MatchCreatedByType;
}): Promise<Match> {
  const isOwner = payload.createdByType === MatchCreatedByType.OWNER;
  const endpoint = isOwner ? '/owner/matches' : '/matches';
  const body = isOwner
    ? {
        slotId: payload.slotId,
        splitA: payload.splitA,
        splitB: payload.splitB,
        note: payload.note,
      }
    : {
        slotId: payload.slotId,
        teamId: payload.teamId,
        splitA: payload.splitA,
        splitB: payload.splitB,
        note: payload.note,
      };
  const res = await api.post<Match>(endpoint, body);
  return res.data;
}

export async function joinMatchApi(code: string, teamId: string): Promise<Match> {
  const res = await api.post<Match>(`/matches/${encodeURIComponent(code)}/accept`, { teamId });
  return res.data;
}

export async function payDepositWithWalletApi(code: string): Promise<Match> {
  const res = await api.post<Match>(`/matches/${encodeURIComponent(code)}/deposits/pay`, {
    method: PaymentMethod.WALLET,
  });
  return res.data;
}

export async function cancelMatchApi(code: string, reason: string): Promise<Match> {
  const res = await api.post<Match>(`/matches/${encodeURIComponent(code)}/cancel`, { reason });
  return res.data;
}

// ---------------------------------------------------------------------------
// 4. Teams, Wallet, Notifications
// ---------------------------------------------------------------------------
export async function fetchTeamsApi(): Promise<Team[]> {
  const res = await api.get<Team[]>('/teams');
  return res.data;
}

export async function createTeamApi(payload: {
  name: string;
  district: string;
  level: TeamLevel;
}): Promise<Team> {
  const res = await api.post<Team>('/teams', payload);
  return res.data;
}

export async function addTeamMemberApi(
  teamId: string,
  payload: { fullName: string; phone?: string; jerseyNo?: number },
): Promise<Team> {
  const res = await api.post<Team>(`/teams/${teamId}/members`, payload);
  return res.data;
}

export async function fetchWalletApi(): Promise<WalletSummary> {
  const res = await api.get<WalletSummary>('/wallet');
  return res.data;
}

export async function requestWithdrawalApi(payload: {
  amount: number;
  bankInfo: string;
}): Promise<WithdrawalRequest> {
  const res = await api.post<WithdrawalRequest>('/wallet/withdrawals', payload);
  return res.data;
}

export async function fetchNotificationsApi(): Promise<AppNotification[]> {
  const res = await api.get<AppNotification[]>('/notifications');
  return res.data;
}

export async function markAllNotificationsReadApi(): Promise<void> {
  await api.post('/notifications/read-all');
}

// ---------------------------------------------------------------------------
// 5. Owner Portal APIs
// ---------------------------------------------------------------------------
export async function fetchOwnerFieldsApi(): Promise<Field[]> {
  const res = await api.get<Field[]>('/owner/fields');
  return res.data.map(normalizeField);
}

export async function createOwnerFieldApi(payload: {
  name: string;
  address: string;
  district: string;
  description?: string;
  phonePublic?: string;
}): Promise<Field> {
  const res = await api.post<Field>('/owner/fields', payload);
  return normalizeField(res.data);
}

export async function addOwnerPitchApi(
  fieldId: string,
  payload: { name: string; pitchType: PitchType },
): Promise<Pitch> {
  const res = await api.post<Pitch>(`/owner/fields/${fieldId}/pitches`, payload);
  return res.data;
}

export async function createOwnerSlotApi(payload: {
  fieldId: string;
  pitchId: string;
  startAt: string;
  endAt: string;
  price: number;
}): Promise<Slot> {
  const res = await api.post<Slot>('/owner/slots', payload);
  return res.data;
}

export async function toggleOwnerSlotStatusApi(
  slotId: string,
  nextStatus: SlotStatus.OPEN | SlotStatus.CLOSED,
): Promise<Slot> {
  const res = await api.patch<Slot>(`/owner/slots/${slotId}`, { status: nextStatus });
  return res.data;
}

export async function fetchOwnerMatchesApi(): Promise<Match[]> {
  const res = await api.get<Match[]>('/owner/matches');
  return res.data;
}

export async function reportOwnerNoShowApi(code: string, side: OwnerReportSide): Promise<Match> {
  const res = await api.post<Match>(`/owner/matches/${encodeURIComponent(code)}/no-show`, { side });
  return res.data;
}

export async function confirmMatchCompletedApi(code: string): Promise<Match> {
  const res = await api.post<Match>(`/owner/matches/${encodeURIComponent(code)}/complete`);
  return res.data;
}

export async function fetchOwnerPointsApi(): Promise<OwnerPointsSummary> {
  const res = await api.get<OwnerPointsSummary>('/owner/points');
  return res.data;
}

export async function buyOwnerPointsQrApi(packageId: string): Promise<PointPurchaseQr> {
  const res = await api.post<PointPurchaseQr>('/owner/points/purchase', { packageId });
  return res.data;
}

export async function fetchSheetConnectionApi(): Promise<SheetConnection> {
  const res = await api.get<SheetConnection>('/owner/sheet-sync');
  return res.data;
}

export async function fetchSheetOAuthUrlApi(fieldId?: string): Promise<string> {
  const res = await api.get<{ url: string }>('/owner/sheet/oauth-url', {
    params: { fieldId: fieldId || undefined },
  });
  return res.data.url;
}

export async function updateSheetConnectionApi(payload: {
  fieldId?: string;
  spreadsheetUrl: string;
  tabName: string;
}): Promise<SheetConnection> {
  const res = await api.put<SheetConnection>('/owner/sheet-sync', payload);
  return res.data;
}

export async function triggerSheetSyncApi(): Promise<SheetConnection> {
  const res = await api.post<SheetConnection>('/owner/sheet-sync/pull');
  return res.data;
}

export async function fetchOwnerSettlementsApi(): Promise<SettlementRecord[]> {
  const res = await api.get<SettlementRecord[]>('/owner/settlements');
  return res.data;
}

export async function fetchMcpKeysApi(): Promise<McpApiKey[]> {
  const res = await api.get<McpApiKey[]>('/owner/mcp/keys');
  return res.data;
}

export async function createMcpKeyApi(label: string): Promise<McpApiKey> {
  const res = await api.post<McpApiKey>('/owner/mcp/keys', { label });
  return res.data;
}

export async function revokeMcpKeyApi(id: string): Promise<void> {
  await api.delete(`/owner/mcp/keys/${id}`);
}

// ---------------------------------------------------------------------------
// 6. Admin APIs
// ---------------------------------------------------------------------------
export async function fetchAdminOwnersApi(
  status: ApprovalStatus,
): Promise<OwnerProfileApplication[]> {
  const res = await api.get<OwnerProfileApplication[]>('/admin/owners', { params: { status } });
  return res.data;
}

export async function approveAdminOwnerApi(ownerUserId: string): Promise<void> {
  await api.post(`/admin/owners/${ownerUserId}/approve`);
}

export async function rejectAdminOwnerApi(ownerUserId: string, reason: string): Promise<void> {
  await api.post(`/admin/owners/${ownerUserId}/reject`, { reason });
}

export async function fetchSystemSettingsApi(): Promise<SystemSettingsMap> {
  const res = await api.get<SystemSettingsMap>('/admin/settings');
  return res.data;
}

export async function updateSystemSettingsApi(
  next: SystemSettingsMap,
): Promise<SystemSettingsMap> {
  const res = await api.put<SystemSettingsMap>('/admin/settings', next);
  return res.data;
}

export async function fetchSuspiciousPaymentsApi(): Promise<SuspiciousPayment[]> {
  const res = await api.get<SuspiciousPayment[]>('/admin/payments/suspicious');
  return res.data;
}

export async function resolveSuspiciousPaymentApi(
  id: string,
  resolution: PaymentRequestStatus.PAID | PaymentRequestStatus.FAILED,
): Promise<void> {
  await api.post(`/admin/payments/${id}/resolve`, { status: resolution });
}

export async function fetchLedgerJournalsApi(): Promise<LedgerJournal[]> {
  const res = await api.get<LedgerJournal[]>('/admin/ledger/journals');
  return res.data;
}

export async function fetchAdminWithdrawalsApi(): Promise<WithdrawalRequest[]> {
  const res = await api.get<WithdrawalRequest[]>('/admin/withdrawals');
  return res.data;
}

export async function handleAdminWithdrawalApi(
  id: string,
  action: WithdrawalStatus.PAID | WithdrawalStatus.REJECTED,
  note: string,
): Promise<void> {
  const segment = action === WithdrawalStatus.PAID ? 'approve' : 'reject';
  await api.post(`/admin/withdrawals/${id}/${segment}`, { note });
}

export async function fetchAdminUsersApi(params?: {
  role?: UserRole | '';
  status?: UserStatus | '';
}): Promise<UserSummary[]> {
  const res = await api.get<UserSummary[]>('/admin/users', {
    params: {
      role: params?.role || undefined,
      status: params?.status || undefined,
    },
  });
  return res.data;
}

export async function toggleAdminUserLockApi(
  userId: string,
  lock: boolean,
  reason?: string,
): Promise<void> {
  await api.post(`/admin/users/${userId}/${lock ? 'lock' : 'unlock'}`, lock ? { reason } : {});
}

export async function fetchBlogPostsApi(includeUnpublished = false): Promise<BlogPost[]> {
  const res = await api.get<BlogPost[]>(includeUnpublished ? '/admin/blog' : '/blog');
  return res.data;
}

export async function fetchBlogBySlugApi(slug: string): Promise<BlogPost | null> {
  const res = await api.get<BlogPost>(`/blog/${encodeURIComponent(slug)}`);
  return res.data;
}

export async function toggleBlogStatusApi(id: string, status: BlogStatus): Promise<void> {
  await api.patch(`/admin/blog/${id}`, { status });
}

export async function createBlogPostApi(payload: {
  title: string;
  slug: string;
  kind: BlogKind;
  excerpt: string;
  body: string;
}): Promise<BlogPost> {
  const res = await api.post<BlogPost>('/admin/blog', payload);
  return res.data;
}

export async function fetchAuditLogsApi(): Promise<AuditLogEntry[]> {
  const res = await api.get<AuditLogEntry[]>('/admin/audit-logs');
  return res.data;
}
