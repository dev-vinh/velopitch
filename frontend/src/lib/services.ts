import { api, shouldFallbackToMock } from './api';
import {
  appendAuditLog,
  createManualSlotHelper,
  createSlotMatchHelper,
  DEMO_USERS,
  getMockState,
} from './mockStore';
import { toVnDateKey } from './format';
import type {
  AppNotification,
  ApprovalStatus,
  AuditLogEntry,
  AuthResponse,
  BlogPost,
  Field,
  LedgerJournal,
  Match,
  MatchStatus,
  McpApiKey,
  OwnerPointsSummary,
  OwnerProfileApplication,
  OwnerReportSide,
  Pitch,
  PitchType,
  SettlementRecord,
  SheetConnection,
  Slot,
  SuspiciousPayment,
  SystemSettingsMap,
  Team,
  TeamLevel,
  UserRole,
  UserStatus,
  UserSummary,
  WalletSummary,
  WithdrawalRequest,
} from '../types/domain';

// ---------------------------------------------------------------------------
// 1. Auth & Account
// ---------------------------------------------------------------------------
export async function loginApi(email: string, password: string): Promise<AuthResponse> {
  try {
    const res = await api.post<AuthResponse>('/auth/login', { email, password });
    return res.data;
  } catch (err) {
    if (!shouldFallbackToMock(err)) throw err;
    const state = getMockState();
    const matched = state.users.find((u) => u.email.toLowerCase() === email.trim().toLowerCase());
    const user = matched ?? DEMO_USERS.PLAYER;
    return {
      accessToken: `demo-${user.role.toLowerCase()}-${Date.now()}`,
      user,
    };
  }
}

export async function registerApi(payload: {
  email: string;
  password: string;
  fullName: string;
  phone?: string;
  role: 'PLAYER' | 'OWNER';
  businessName?: string;
  address?: string;
}): Promise<AuthResponse> {
  try {
    const res = await api.post<AuthResponse>('/auth/register', payload);
    return res.data;
  } catch (err) {
    if (!shouldFallbackToMock(err)) throw err;
    const state = getMockState();
    const newUser: UserSummary = {
      id: `u-${Date.now()}`,
      email: payload.email.trim(),
      fullName: payload.fullName.trim(),
      phone: payload.phone?.trim(),
      role: payload.role,
      status: payload.role === 'OWNER' ? 'PENDING' : 'ACTIVE',
      consecutiveCancels: 0,
      ownerApprovalStatus: payload.role === 'OWNER' ? 'PENDING' : undefined,
      businessName: payload.businessName?.trim(),
      businessAddress: payload.address?.trim(),
      createdAt: new Date().toISOString(),
    };
    state.users.unshift(newUser);
    if (payload.role === 'OWNER') {
      state.ownerApplications.unshift({
        userId: newUser.id,
        fullName: newUser.fullName,
        email: newUser.email,
        phone: newUser.phone ?? '',
        businessName: payload.businessName?.trim() || 'Cụm sân mới',
        address: payload.address?.trim() || 'TP.HCM',
        approvalStatus: 'PENDING',
        createdAt: new Date().toISOString(),
      });
    }
    return {
      accessToken: `demo-${newUser.role.toLowerCase()}-${Date.now()}`,
      user: newUser,
    };
  }
}

export async function fetchMeApi(): Promise<UserSummary> {
  try {
    const res = await api.get<UserSummary>('/me');
    return res.data;
  } catch (err) {
    if (!shouldFallbackToMock(err)) throw err;
    const stored = localStorage.getItem('demoUser');
    if (stored) {
      return JSON.parse(stored) as UserSummary;
    }
    throw err;
  }
}

export async function logoutApi(): Promise<void> {
  try {
    await api.post('/auth/logout');
  } catch {
    // Ignore errors when backend is offline or demo session
  }
}

export async function updateProfileApi(payload: { fullName: string; phone?: string }): Promise<UserSummary> {
  try {
    const res = await api.patch<UserSummary>('/me', payload);
    return res.data;
  } catch (err) {
    if (!shouldFallbackToMock(err)) throw err;
    const stored = localStorage.getItem('demoUser');
    const base = stored ? (JSON.parse(stored) as UserSummary) : DEMO_USERS.PLAYER;
    return { ...base, fullName: payload.fullName.trim(), phone: payload.phone?.trim() };
  }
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

export async function fetchDepositQrApi(code: string): Promise<DepositQrInfo | null> {
  try {
    const res = await api.post<DepositQrInfo>(`/matches/${code}/deposits/qr`);
    return res.data;
  } catch (err) {
    if (!shouldFallbackToMock(err)) throw err;
    return null;
  }
}

export async function deactivateTeamApi(teamId: string): Promise<void> {
  try {
    await api.delete(`/teams/${teamId}`);
  } catch (err) {
    if (!shouldFallbackToMock(err)) throw err;
    const state = getMockState();
    const hasActive = state.matches.some(
      (m) =>
        ['OPEN', 'MATCHED', 'CONFIRMED'].includes(m.status) &&
        (m.teamA?.id === teamId || m.teamB?.id === teamId),
    );
    if (hasActive) {
      throw new Error('Không thể tắt đội bóng đang có kèo mở, chờ cọc hoặc đã chốt.');
    }
    state.teams = state.teams.filter((t) => t.id !== teamId);
  }
}

// ---------------------------------------------------------------------------
// 2. Fields & Slots
// ---------------------------------------------------------------------------
export async function fetchFieldsApi(params?: { district?: string; pitchType?: PitchType | ''; search?: string }): Promise<Field[]> {
  try {
    const res = await api.get<{ content: Partial<Field>[] }>('/fields', {
      params: {
        district: params?.district || undefined,
        pitchType: params?.pitchType || undefined,
        search: params?.search || undefined,
      },
    });
    const list = res.data.content;
    if (list && list.length > 0) {
      return list.map((f) => ({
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
      }));
    }
    // If real DB has 0 seeded fields yet and we're in demo preview, fall back nicely
    if (localStorage.getItem('accessToken')?.startsWith('demo-')) {
      throw new Error('use-demo');
    }
    return [];
  } catch (err) {
    if (err instanceof Error && err.message !== 'use-demo' && !shouldFallbackToMock(err)) {
      throw err;
    }
    const { fields } = getMockState();
    return fields.filter((f) => {
      if (params?.district && f.district !== params.district) return false;
      if (params?.pitchType && !f.pitches.some((p) => p.pitchType === params.pitchType)) return false;
      if (params?.search) {
        const q = params.search.toLowerCase();
        if (!f.name.toLowerCase().includes(q) && !f.address.toLowerCase().includes(q) && !f.district.toLowerCase().includes(q)) {
          return false;
        }
      }
      return f.isActive;
    });
  }
}

export async function fetchFieldByIdApi(id: string): Promise<Field | null> {
  try {
    const res = await api.get<Field>(`/fields/${id}`);
    return {
      ...res.data,
      images: res.data.images ?? [],
      pitches: res.data.pitches ?? [],
      openSlots7Days: res.data.openSlots7Days ?? 0,
    };
  } catch (err) {
    if (!shouldFallbackToMock(err)) throw err;
    return getMockState().fields.find((f) => f.id === id) ?? null;
  }
}

export async function fetchSlotsApi(params?: {
  fieldId?: string;
  date?: string; // YYYY-MM-DD
  pitchType?: PitchType | '';
  onlyOpen?: boolean;
}): Promise<Slot[]> {
  try {
    const res = await api.get<Slot[]>('/slots', { params });
    return res.data;
  } catch (err) {
    if (!shouldFallbackToMock(err)) throw err;
    return getMockState()
      .slots.filter((s) => {
        if (params?.fieldId && s.fieldId !== params.fieldId) return false;
        if (params?.date && toVnDateKey(s.startAt) !== params.date) return false;
        if (params?.pitchType && s.pitchType !== params.pitchType) return false;
        if (params?.onlyOpen && s.status !== 'OPEN') return false;
        return true;
      })
      .sort((a, b) => new Date(a.startAt).getTime() - new Date(b.startAt).getTime());
  }
}

// ---------------------------------------------------------------------------
// 3. Matches & Deposits
// ---------------------------------------------------------------------------
export interface MatchFilterParams {
  district?: string;
  pitchType?: PitchType | '';
  date?: string; // YYYY-MM-DD | 'TODAY' | 'TOMORROW' | 'WEEKEND'
  timeSlot?: '' | 'MORNING' | 'AFTERNOON' | 'EVENING';
  maxPrice?: number | '';
  split?: string;
  status?: MatchStatus | 'ALL';
  search?: string;
}

export async function fetchMatchesApi(params?: MatchFilterParams): Promise<Match[]> {
  try {
    const res = await api.get<Match[]>('/matches', { params });
    return res.data;
  } catch (err) {
    if (!shouldFallbackToMock(err)) throw err;
    const now = new Date();
    const todayKey = toVnDateKey(now.toISOString());
    const tomorrowKey = toVnDateKey(new Date(now.getTime() + 86400000).toISOString());

    return getMockState().matches.filter((m) => {
      if (params?.status && params.status !== 'ALL' && m.status !== params.status) return false;
      if (params?.district && m.district !== params.district) return false;
      if (params?.pitchType && m.pitchType !== params.pitchType) return false;
      if (params?.maxPrice && m.totalPrice > Number(params.maxPrice)) return false;
      if (params?.split && `${m.splitA}-${m.splitB}` !== params.split) return false;
      if (params?.date) {
        const key = toVnDateKey(m.startAt);
        if (params.date === 'TODAY' && key !== todayKey) return false;
        else if (params.date === 'TOMORROW' && key !== tomorrowKey) return false;
        else if (params.date === 'WEEKEND') {
          const day = new Date(m.startAt).getDay();
          if (day !== 0 && day !== 6) {
            // Allow matching any upcoming open match if today isn't near weekend? Actually check real weekday
            // Let's keep strict Saturday/Sunday check
            return false;
          }
        } else if (params.date !== 'TODAY' && params.date !== 'TOMORROW' && key !== params.date) {
          return false;
        }
      }
      if (params?.timeSlot) {
        const hr = new Date(m.startAt).getHours();
        if (params.timeSlot === 'MORNING' && hr >= 12) return false;
        if (params.timeSlot === 'AFTERNOON' && (hr < 12 || hr >= 18)) return false;
        if (params.timeSlot === 'EVENING' && hr < 18) return false;
      }
      if (params?.search) {
        const q = params.search.toLowerCase();
        if (
          !m.code.toLowerCase().includes(q) &&
          !m.fieldName.toLowerCase().includes(q) &&
          !m.district.toLowerCase().includes(q) &&
          !(m.teamA?.name.toLowerCase().includes(q) ?? false)
        ) {
          return false;
        }
      }
      return true;
    });
  }
}

export async function fetchMatchByCodeApi(code: string): Promise<Match | null> {
  try {
    const res = await api.get<Match>(`/matches/${code}`);
    return res.data;
  } catch (err) {
    if (!shouldFallbackToMock(err)) throw err;
    const found = getMockState().matches.find((m) => m.code.toUpperCase() === code.toUpperCase());
    return found ? { ...found, serverTime: new Date().toISOString() } : null;
  }
}

export async function fetchMyMatchesApi(userId?: string): Promise<Match[]> {
  try {
    const res = await api.get<Match[]>('/matches/me');
    return res.data;
  } catch (err) {
    if (!shouldFallbackToMock(err)) throw err;
    const uid = userId ?? DEMO_USERS.PLAYER.id;
    return getMockState().matches.filter(
      (m) =>
        m.createdByUserId === uid ||
        m.teamA?.ownerUserId === uid ||
        m.teamB?.ownerUserId === uid,
    );
  }
}

export async function createMatchApi(payload: {
  slotId: string;
  teamId?: string;
  splitA: number;
  splitB: number;
  note?: string;
  createdByType?: 'PLAYER' | 'OWNER';
  userId?: string;
}): Promise<Match> {
  try {
    const endpoint = payload.createdByType === 'OWNER' ? '/owner/matches' : '/matches';
    const res = await api.post<Match>(endpoint, payload);
    return res.data;
  } catch (err) {
    if (!shouldFallbackToMock(err)) throw err;
    const state = getMockState();
    const slot = state.slots.find((s) => s.id === payload.slotId);
    if (!slot) throw new Error('Không tìm thấy slot giờ đã chọn.');
    const team = payload.teamId ? state.teams.find((t) => t.id === payload.teamId) : null;
    return createSlotMatchHelper({
      slot,
      createdByUserId: payload.userId ?? DEMO_USERS.PLAYER.id,
      createdByType: payload.createdByType ?? 'PLAYER',
      team,
      splitA: payload.splitA,
      splitB: payload.splitB,
      note: payload.note,
    });
  }
}

export async function joinMatchApi(code: string, teamId: string, userId?: string): Promise<Match> {
  try {
    const res = await api.post<Match>(`/matches/${code}/accept`, { teamId });
    return res.data;
  } catch (err) {
    if (!shouldFallbackToMock(err)) throw err;
    const state = getMockState();
    const match = state.matches.find((m) => m.code.toUpperCase() === code.toUpperCase());
    if (!match) throw new Error('Không tìm thấy kèo.');
    const team = state.teams.find((t) => t.id === teamId) ?? state.teams[0];
    const uid = userId ?? DEMO_USERS.PLAYER.id;

    if (!match.teamA) {
      match.teamA = {
        id: team.id,
        name: team.name,
        level: team.level,
        district: team.district,
        ownerUserId: uid,
        captainName: team.captainName ?? 'Nguyễn Minh Hoàng',
        captainPhone: team.captainPhone ?? '0908 456 789',
      };
    } else {
      match.teamB = {
        id: team.id,
        name: team.name,
        level: team.level,
        district: team.district,
        ownerUserId: uid,
        captainName: team.captainName ?? 'Nguyễn Minh Hoàng',
        captainPhone: team.captainPhone ?? '0908 456 789',
      };
      match.status = 'MATCHED';
      const payWindow = Number(state.settings['match.pay_window_minutes'] || 15);
      match.payDeadlineAt = new Date(Date.now() + payWindow * 60 * 1000).toISOString();
      match.depositA = {
        id: `dep-a-${Date.now()}`,
        matchId: match.id,
        teamId: match.teamA.id,
        teamSide: 'A',
        teamName: match.teamA.name,
        userId: match.teamA.ownerUserId,
        amount: match.depositEach,
        status: 'WAITING',
        transferNote: `KEO ${match.code} A`,
      };
      match.depositB = {
        id: `dep-b-${Date.now()}`,
        matchId: match.id,
        teamId: match.teamB.id,
        teamSide: 'B',
        teamName: match.teamB.name,
        userId: uid,
        amount: match.depositEach,
        status: 'WAITING',
        transferNote: `KEO ${match.code} B`,
      };
      const slot = state.slots.find((s) => s.id === match.slotId);
      if (slot) slot.status = 'HELD';
    }
    return { ...match, serverTime: new Date().toISOString() };
  }
}

export async function payDepositApi(
  code: string,
  method: 'WALLET' | 'QR',
  userId?: string,
): Promise<Match> {
  try {
    const res = await api.post<Match>(`/matches/${code}/deposits/pay`, { method });
    return res.data;
  } catch (err) {
    if (!shouldFallbackToMock(err)) throw err;
    const state = getMockState();
    const match = state.matches.find((m) => m.code.toUpperCase() === code.toUpperCase());
    if (!match) throw new Error('Không tìm thấy kèo.');

    const uid = userId ?? DEMO_USERS.PLAYER.id;
    const isTeamA = match.teamA?.ownerUserId === uid;
    const myDep = isTeamA ? match.depositA : match.depositB;
    const oppDep = isTeamA ? match.depositB : match.depositA;

    if (method === 'WALLET') {
      if (state.wallet.balance < match.depositEach) {
        throw new Error('Số dư ví không đủ để thanh toán cọc.');
      }
      state.wallet.balance -= match.depositEach;
      state.wallet.transactions.unshift({
        id: `wtx-${Date.now()}`,
        kind: 'DEPOSIT_PAY',
        amount: -match.depositEach,
        description: `Thanh toán cọc 15% bằng ví VeloPitch`,
        matchCode: match.code,
        createdAt: new Date().toISOString(),
      });
    }

    if (myDep) {
      myDep.status = 'PAID';
      myDep.paidAt = new Date().toISOString();
      myDep.method = method;
    }

    state.ledgerJournals.unshift({
      id: `j-${Date.now()}`,
      kind: method === 'WALLET' ? 'DEPOSIT_PAID_WALLET' : 'DEPOSIT_RECEIVED_QR',
      matchCode: match.code,
      description: `Nhận tiền cọc 15% (${method}) cho kèo ${match.code}`,
      postedAt: new Date().toISOString(),
      lines: [
        {
          id: `l-${Date.now()}-1`,
          accountCode: method === 'WALLET' ? 'WALLET_USER_1111' : 'PLATFORM_CASH',
          accountType: method === 'WALLET' ? 'LIABILITY' : 'ASSET',
          debit: match.depositEach,
          credit: 0,
        },
        {
          id: `l-${Date.now()}-2`,
          accountCode: `ESCROW_MATCH_${match.code}`,
          accountType: 'LIABILITY',
          debit: 0,
          credit: match.depositEach,
        },
      ],
    });

    if (myDep?.status === 'PAID' && oppDep?.status === 'PAID') {
      match.status = 'CONFIRMED';
      const slot = state.slots.find((s) => s.id === match.slotId);
      if (slot) {
        slot.status = 'CONFIRMED';
        slot.matchLabel = `${match.teamA?.name} vs ${match.teamB?.name} · ${match.code}`;
      }
      state.notifications.unshift({
        id: `n-${Date.now()}`,
        type: 'MATCH_CONFIRMED',
        title: `Đã chốt kèo ${match.code}!`,
        body: `Hai đội đã cọc đủ. Số điện thoại đội trưởng đối thủ đã được mở khóa.`,
        link: `/keo/${match.code}`,
        readAt: null,
        createdAt: new Date().toISOString(),
      });
    }

    return { ...match, serverTime: new Date().toISOString() };
  }
}

export async function cancelMatchApi(code: string, reason: string): Promise<Match> {
  try {
    const res = await api.post<Match>(`/matches/${code}/cancel`, { reason });
    return res.data;
  } catch (err) {
    if (!shouldFallbackToMock(err)) throw err;
    const state = getMockState();
    const match = state.matches.find((m) => m.code.toUpperCase() === code.toUpperCase());
    if (!match) throw new Error('Không tìm thấy kèo.');

    const wasConfirmed = match.status === 'CONFIRMED';
    match.status = 'CANCELLED';
    match.cancelReason = reason;

    const slot = state.slots.find((s) => s.id === match.slotId);
    if (slot) {
      slot.status = 'OPEN';
      slot.matchCode = null;
      slot.matchLabel = null;
    }

    if (wasConfirmed) {
      state.wallet.balance += match.depositEach;
      state.wallet.transactions.unshift({
        id: `wtx-${Date.now()}`,
        kind: 'DEPOSIT_REFUND',
        amount: match.depositEach,
        description: `Hoàn 100% tiền cọc do hủy hợp lệ trước 4 giờ`,
        matchCode: match.code,
        createdAt: new Date().toISOString(),
      });
    }

    return { ...match, serverTime: new Date().toISOString() };
  }
}

// ---------------------------------------------------------------------------
// 4. Teams, Wallet, Notifications
// ---------------------------------------------------------------------------
export async function fetchTeamsApi(): Promise<Team[]> {
  try {
    const res = await api.get<Team[]>('/teams');
    return res.data;
  } catch (err) {
    if (!shouldFallbackToMock(err)) throw err;
    return [...getMockState().teams];
  }
}

export async function createTeamApi(payload: { name: string; district: string; level: TeamLevel }): Promise<Team> {
  try {
    const res = await api.post<Team>('/teams', payload);
    return res.data;
  } catch (err) {
    if (!shouldFallbackToMock(err)) throw err;
    const newTeam: Team = {
      id: `t-${Date.now()}`,
      ownerUserId: DEMO_USERS.PLAYER.id,
      name: payload.name.trim(),
      district: payload.district,
      level: payload.level,
      isActive: true,
      captainName: DEMO_USERS.PLAYER.fullName,
      captainPhone: DEMO_USERS.PLAYER.phone,
      members: [
        {
          id: `tm-${Date.now()}`,
          teamId: `t-${Date.now()}`,
          fullName: DEMO_USERS.PLAYER.fullName,
          phone: DEMO_USERS.PLAYER.phone,
          jerseyNo: 10,
        },
      ],
    };
    getMockState().teams.unshift(newTeam);
    return newTeam;
  }
}

export async function addTeamMemberApi(
  teamId: string,
  payload: { fullName: string; phone?: string; jerseyNo?: number },
): Promise<Team> {
  try {
    const res = await api.post<Team>(`/teams/${teamId}/members`, payload);
    return res.data;
  } catch (err) {
    if (!shouldFallbackToMock(err)) throw err;
    const team = getMockState().teams.find((t) => t.id === teamId);
    if (!team) throw new Error('Không tìm thấy đội bóng.');
    team.members.push({
      id: `tm-${Date.now()}`,
      teamId,
      fullName: payload.fullName.trim(),
      phone: payload.phone?.trim(),
      jerseyNo: payload.jerseyNo,
    });
    return { ...team };
  }
}

export async function fetchWalletApi(): Promise<WalletSummary> {
  try {
    const res = await api.get<WalletSummary>('/wallet');
    return res.data;
  } catch (err) {
    if (!shouldFallbackToMock(err)) throw err;
    return structuredClone(getMockState().wallet);
  }
}

export async function requestWithdrawalApi(payload: { amount: number; bankInfo: string }): Promise<WithdrawalRequest> {
  try {
    const res = await api.post<WithdrawalRequest>('/wallet/withdrawals', payload);
    return res.data;
  } catch (err) {
    if (!shouldFallbackToMock(err)) throw err;
    const state = getMockState();
    if (payload.amount > state.wallet.balance) {
      throw new Error('Số tiền rút vượt quá số dư ví khả dụng.');
    }
    state.wallet.balance -= payload.amount;
    const req: WithdrawalRequest = {
      id: `wd-${Date.now()}`,
      userId: DEMO_USERS.PLAYER.id,
      userName: DEMO_USERS.PLAYER.fullName,
      userEmail: DEMO_USERS.PLAYER.email,
      amount: payload.amount,
      bankInfo: payload.bankInfo,
      status: 'REQUESTED',
      createdAt: new Date().toISOString(),
    };
    state.wallet.withdrawals.unshift(req);
    state.allWithdrawals.unshift(req);
    state.wallet.transactions.unshift({
      id: `wtx-${Date.now()}`,
      kind: 'WITHDRAWAL',
      amount: -payload.amount,
      description: `Yêu cầu rút tiền về ${payload.bankInfo}`,
      createdAt: new Date().toISOString(),
    });
    return req;
  }
}

export async function fetchNotificationsApi(): Promise<AppNotification[]> {
  try {
    const res = await api.get<AppNotification[]>('/notifications');
    return res.data;
  } catch (err) {
    if (!shouldFallbackToMock(err)) throw err;
    return [...getMockState().notifications];
  }
}

export async function markAllNotificationsReadApi(): Promise<void> {
  try {
    await api.post('/notifications/read-all');
  } catch (err) {
    if (!shouldFallbackToMock(err)) throw err;
    const now = new Date().toISOString();
    getMockState().notifications.forEach((n) => {
      if (!n.readAt) n.readAt = now;
    });
  }
}

// ---------------------------------------------------------------------------
// 5. Owner Portal APIs
// ---------------------------------------------------------------------------
export async function fetchOwnerFieldsApi(): Promise<Field[]> {
  try {
    const res = await api.get<Field[]>('/owner/fields');
    return res.data;
  } catch (err) {
    if (!shouldFallbackToMock(err)) throw err;
    return getMockState().fields.filter((f) => f.ownerUserId === DEMO_USERS.OWNER.id);
  }
}

export async function createOwnerFieldApi(payload: {
  name: string;
  address: string;
  district: string;
  description?: string;
  phonePublic?: string;
}): Promise<Field> {
  try {
    const res = await api.post<Field>('/owner/fields', payload);
    return {
      ...res.data,
      images: res.data.images ?? [],
      pitches: res.data.pitches ?? [],
      openSlots7Days: 0,
    };
  } catch (err) {
    if (!shouldFallbackToMock(err)) throw err;
    const newField: Field = {
      id: `f-${Date.now()}`,
      ownerUserId: DEMO_USERS.OWNER.id,
      name: payload.name.trim(),
      address: payload.address.trim(),
      district: payload.district,
      description: payload.description?.trim(),
      phonePublic: payload.phonePublic?.trim(),
      images: ['https://images.unsplash.com/photo-1575361204480-aadea25e6e68?auto=format&fit=crop&w=1000&q=80'],
      isActive: true,
      pitches: [],
      openSlots7Days: 0,
    };
    getMockState().fields.unshift(newField);
    return newField;
  }
}

export async function addOwnerPitchApi(fieldId: string, payload: { name: string; pitchType: PitchType }): Promise<Pitch> {
  try {
    const res = await api.post<Pitch>(`/owner/fields/${fieldId}/pitches`, payload);
    return res.data;
  } catch (err) {
    if (!shouldFallbackToMock(err)) throw err;
    const field = getMockState().fields.find((f) => f.id === fieldId);
    if (!field) throw new Error('Không tìm thấy cụm sân.');
    const pitch: Pitch = {
      id: `p-${Date.now()}`,
      fieldId,
      name: payload.name.trim(),
      pitchType: payload.pitchType,
      isActive: true,
    };
    field.pitches.push(pitch);
    return pitch;
  }
}

export async function createOwnerSlotApi(payload: {
  fieldId: string;
  pitchId: string;
  startAt: string;
  endAt: string;
  price: number;
}): Promise<Slot> {
  try {
    const res = await api.post<Slot>('/owner/slots', payload);
    return res.data;
  } catch (err) {
    if (!shouldFallbackToMock(err)) throw err;
    return createManualSlotHelper(payload);
  }
}

export async function toggleOwnerSlotStatusApi(slotId: string, nextStatus: 'OPEN' | 'CLOSED'): Promise<Slot> {
  try {
    const res = await api.patch<Slot>(`/owner/slots/${slotId}`, { status: nextStatus });
    return res.data;
  } catch (err) {
    if (!shouldFallbackToMock(err)) throw err;
    const slot = getMockState().slots.find((s) => s.id === slotId);
    if (!slot) throw new Error('Không tìm thấy slot.');
    slot.status = nextStatus;
    return { ...slot };
  }
}

export async function fetchOwnerMatchesApi(): Promise<Match[]> {
  try {
    const res = await api.get<Match[]>('/owner/matches');
    return res.data;
  } catch (err) {
    if (!shouldFallbackToMock(err)) throw err;
    const ownerFieldIds = new Set(
      getMockState()
        .fields.filter((f) => f.ownerUserId === DEMO_USERS.OWNER.id)
        .map((f) => f.id),
    );
    return getMockState().matches.filter((m) => ownerFieldIds.has(m.fieldId));
  }
}

export async function reportOwnerNoShowApi(code: string, side: OwnerReportSide): Promise<Match> {
  try {
    const res = await api.post<Match>(`/owner/matches/${code}/no-show`, { side });
    return res.data;
  } catch (err) {
    if (!shouldFallbackToMock(err)) throw err;
    const state = getMockState();
    const match = state.matches.find((m) => m.code === code);
    if (!match) throw new Error('Không tìm thấy trận đấu.');
    match.status = 'NO_SHOW';
    match.ownerReport = side;
    match.ownerReportedAt = new Date().toISOString();
    appendAuditLog({
      actorEmail: DEMO_USERS.OWNER.email,
      action: 'OWNER_REPORT_NO_SHOW',
      entityType: 'MATCH',
      entityId: match.code,
      beforeState: { status: 'CONFIRMED' },
      afterState: { status: 'NO_SHOW', ownerReport: side },
    });
    return { ...match };
  }
}

export async function confirmMatchCompletedApi(code: string): Promise<Match> {
  try {
    const res = await api.post<Match>(`/owner/matches/${code}/complete`);
    return res.data;
  } catch (err) {
    if (!shouldFallbackToMock(err)) throw err;
    const state = getMockState();
    const match = state.matches.find((m) => m.code === code);
    if (!match) throw new Error('Không tìm thấy trận đấu.');
    match.status = 'COMPLETED';
    return { ...match };
  }
}

export async function fetchOwnerPointsApi(): Promise<OwnerPointsSummary> {
  try {
    const res = await api.get<OwnerPointsSummary>('/owner/points');
    return res.data;
  } catch (err) {
    if (!shouldFallbackToMock(err)) throw err;
    return structuredClone(getMockState().ownerPoints);
  }
}

export async function buyOwnerPointsApi(packageId: string): Promise<OwnerPointsSummary> {
  try {
    const res = await api.post<OwnerPointsSummary>('/owner/points/purchase', { packageId });
    return res.data;
  } catch (err) {
    if (!shouldFallbackToMock(err)) throw err;
    const state = getMockState();
    const pkg = state.ownerPoints.packages.find((p) => p.id === packageId) ?? state.ownerPoints.packages[0];
    state.ownerPoints.paidPoints += pkg.points;
    state.ownerPoints.availablePoints = state.ownerPoints.freePoints + state.ownerPoints.paidPoints;
    state.ownerPoints.transactions.unshift({
      id: `ptx-${Date.now()}`,
      type: 'PURCHASE',
      points: pkg.points,
      fromFree: 0,
      fromPaid: pkg.points,
      note: `Mua ${pkg.name} qua VietQR`,
      createdAt: new Date().toISOString(),
    });
    state.ledgerJournals.unshift({
      id: `j-${Date.now()}`,
      kind: 'POINTS_PURCHASE',
      matchCode: null,
      description: `Chủ sân mua ${pkg.name} (${pkg.price.toLocaleString('vi-VN')}đ)`,
      postedAt: new Date().toISOString(),
      lines: [
        { id: `l-${Date.now()}-1`, accountCode: 'PLATFORM_CASH', accountType: 'ASSET', debit: pkg.price, credit: 0 },
        { id: `l-${Date.now()}-2`, accountCode: 'REVENUE_POINTS', accountType: 'REVENUE', debit: 0, credit: pkg.price },
      ],
    });
    return structuredClone(state.ownerPoints);
  }
}

export async function fetchSheetConnectionApi(): Promise<SheetConnection> {
  try {
    const res = await api.get<SheetConnection>('/owner/sheet-sync');
    return res.data;
  } catch (err) {
    if (!shouldFallbackToMock(err)) throw err;
    return structuredClone(getMockState().sheetConnection);
  }
}

export async function updateSheetConnectionApi(payload: {
  spreadsheetUrl: string;
  tabName: string;
  status?: SheetConnection['status'];
}): Promise<SheetConnection> {
  try {
    const res = await api.put<SheetConnection>('/owner/sheet-sync', payload);
    return res.data;
  } catch (err) {
    if (!shouldFallbackToMock(err)) throw err;
    const conn = getMockState().sheetConnection;
    conn.spreadsheetUrl = payload.spreadsheetUrl;
    conn.tabName = payload.tabName;
    if (payload.status) conn.status = payload.status;
    return structuredClone(conn);
  }
}

export async function triggerSheetSyncApi(): Promise<SheetConnection> {
  try {
    const res = await api.post<SheetConnection>('/owner/sheet-sync/pull');
    return res.data;
  } catch (err) {
    if (!shouldFallbackToMock(err)) throw err;
    const conn = getMockState().sheetConnection;
    conn.lastPullAt = new Date().toISOString();
    conn.status = 'ACTIVE';
    conn.logs.unshift({
      id: `slog-${Date.now()}`,
      direction: 'PULL',
      rowsOk: 45,
      rowsError: 1,
      errors: [{ rowNumber: 14, column: 'GioKetThuc', message: 'Giờ kết thúc phải sau giờ bắt đầu.' }],
      at: new Date().toISOString(),
    });
    return structuredClone(conn);
  }
}

export async function fetchOwnerSettlementsApi(): Promise<SettlementRecord[]> {
  try {
    const res = await api.get<SettlementRecord[]>('/owner/settlements');
    return res.data;
  } catch (err) {
    if (!shouldFallbackToMock(err)) throw err;
    return structuredClone(getMockState().settlements);
  }
}

export async function fetchMcpKeysApi(): Promise<McpApiKey[]> {
  try {
    const res = await api.get<McpApiKey[]>('/owner/mcp/keys');
    return res.data;
  } catch (err) {
    if (!shouldFallbackToMock(err)) throw err;
    return structuredClone(getMockState().mcpKeys);
  }
}

export async function createMcpKeyApi(label: string): Promise<McpApiKey> {
  try {
    const res = await api.post<McpApiKey>('/owner/mcp/keys', { label });
    return res.data;
  } catch (err) {
    if (!shouldFallbackToMock(err)) throw err;
    const randomHex = Array.from({ length: 20 }, () => Math.floor(Math.random() * 16).toString(16)).join('');
    const plain = `vp_mcp_live_${randomHex}`;
    const key: McpApiKey = {
      id: `mcp-${Date.now()}`,
      label: label.trim() || 'Claude Connector',
      maskedKey: `vp_mcp_live_••••••••${randomHex.slice(-4)}`,
      plainKeyOnce: plain,
      lastUsedAt: null,
      revokedAt: null,
      createdAt: new Date().toISOString(),
    };
    getMockState().mcpKeys.unshift(key);
    return { ...key };
  }
}

export async function revokeMcpKeyApi(id: string): Promise<void> {
  try {
    await api.delete(`/owner/mcp/keys/${id}`);
  } catch (err) {
    if (!shouldFallbackToMock(err)) throw err;
    const key = getMockState().mcpKeys.find((k) => k.id === id);
    if (key) {
      key.revokedAt = new Date().toISOString();
      delete key.plainKeyOnce;
    }
  }
}

// ---------------------------------------------------------------------------
// 6. Admin APIs
// ---------------------------------------------------------------------------
export async function fetchAdminOwnersApi(status: ApprovalStatus): Promise<OwnerProfileApplication[]> {
  try {
    const res = await api.get<OwnerProfileApplication[]>('/admin/owners', { params: { status } });
    return res.data;
  } catch (err) {
    if (!shouldFallbackToMock(err)) throw err;
    return getMockState().ownerApplications.filter((o) => o.approvalStatus === status);
  }
}

export async function approveAdminOwnerApi(ownerUserId: string): Promise<void> {
  try {
    await api.post(`/admin/owners/${ownerUserId}/approve`);
  } catch (err) {
    if (!shouldFallbackToMock(err)) throw err;
    const state = getMockState();
    const app = state.ownerApplications.find((o) => o.userId === ownerUserId);
    if (app) {
      app.approvalStatus = 'APPROVED';
      app.approvedAt = new Date().toISOString();
    }
    const u = state.users.find((x) => x.id === ownerUserId);
    if (u) {
      u.status = 'ACTIVE';
      u.ownerApprovalStatus = 'APPROVED';
    }
    appendAuditLog({
      actorEmail: DEMO_USERS.ADMIN.email,
      action: 'APPROVE_OWNER',
      entityType: 'OWNER_PROFILE',
      entityId: ownerUserId,
      beforeState: { approvalStatus: 'PENDING' },
      afterState: { approvalStatus: 'APPROVED' },
    });
  }
}

export async function rejectAdminOwnerApi(ownerUserId: string, reason: string): Promise<void> {
  try {
    await api.post(`/admin/owners/${ownerUserId}/reject`, { reason });
  } catch (err) {
    if (!shouldFallbackToMock(err)) throw err;
    const state = getMockState();
    const app = state.ownerApplications.find((o) => o.userId === ownerUserId);
    if (app) {
      app.approvalStatus = 'REJECTED';
      app.rejectReason = reason;
    }
    appendAuditLog({
      actorEmail: DEMO_USERS.ADMIN.email,
      action: 'REJECT_OWNER',
      entityType: 'OWNER_PROFILE',
      entityId: ownerUserId,
      beforeState: { approvalStatus: 'PENDING' },
      afterState: { approvalStatus: 'REJECTED', rejectReason: reason },
    });
  }
}

export async function fetchSystemSettingsApi(): Promise<SystemSettingsMap> {
  try {
    const res = await api.get<SystemSettingsMap>('/admin/settings');
    return res.data;
  } catch (err) {
    if (!shouldFallbackToMock(err)) throw err;
    return { ...getMockState().settings };
  }
}

export async function updateSystemSettingsApi(next: SystemSettingsMap): Promise<SystemSettingsMap> {
  try {
    const res = await api.put<SystemSettingsMap>('/admin/settings', next);
    return res.data;
  } catch (err) {
    if (!shouldFallbackToMock(err)) throw err;
    const state = getMockState();
    const before = { ...state.settings };
    state.settings = { ...next };
    appendAuditLog({
      actorEmail: DEMO_USERS.ADMIN.email,
      action: 'UPDATE_SYSTEM_SETTINGS',
      entityType: 'SYSTEM_SETTING',
      entityId: 'BATCH',
      beforeState: before as unknown as Record<string, unknown>,
      afterState: next as unknown as Record<string, unknown>,
    });
    return { ...state.settings };
  }
}

export async function fetchSuspiciousPaymentsApi(): Promise<SuspiciousPayment[]> {
  try {
    const res = await api.get<SuspiciousPayment[]>('/admin/payments/suspicious');
    return res.data;
  } catch (err) {
    if (!shouldFallbackToMock(err)) throw err;
    return [...getMockState().suspiciousPayments];
  }
}

export async function resolveSuspiciousPaymentApi(id: string, resolution: 'PAID' | 'FAILED'): Promise<void> {
  try {
    await api.post(`/admin/payments/${id}/resolve`, { status: resolution });
  } catch (err) {
    if (!shouldFallbackToMock(err)) throw err;
    const item = getMockState().suspiciousPayments.find((p) => p.id === id);
    if (item) {
      const before = item.status;
      item.status = resolution;
      appendAuditLog({
        actorEmail: DEMO_USERS.ADMIN.email,
        action: 'RESOLVE_SUSPICIOUS_PAYMENT',
        entityType: 'PAYMENT_REQUEST',
        entityId: id,
        beforeState: { status: before },
        afterState: { status: resolution },
      });
    }
  }
}

export async function fetchLedgerJournalsApi(): Promise<LedgerJournal[]> {
  try {
    const res = await api.get<LedgerJournal[]>('/admin/ledger/journals');
    return res.data;
  } catch (err) {
    if (!shouldFallbackToMock(err)) throw err;
    return structuredClone(getMockState().ledgerJournals);
  }
}

export async function fetchAdminWithdrawalsApi(): Promise<WithdrawalRequest[]> {
  try {
    const res = await api.get<WithdrawalRequest[]>('/admin/withdrawals');
    return res.data;
  } catch (err) {
    if (!shouldFallbackToMock(err)) throw err;
    return [...getMockState().allWithdrawals];
  }
}

export async function handleAdminWithdrawalApi(
  id: string,
  action: 'PAID' | 'REJECTED',
  note: string,
): Promise<void> {
  try {
    await api.post(`/admin/withdrawals/${id}/${action === 'PAID' ? 'approve' : 'reject'}`, { note });
  } catch (err) {
    if (!shouldFallbackToMock(err)) throw err;
    const state = getMockState();
    const item = state.allWithdrawals.find((w) => w.id === id);
    if (item) {
      item.status = action;
      item.note = note;
      item.handledAt = new Date().toISOString();
      appendAuditLog({
        actorEmail: DEMO_USERS.ADMIN.email,
        action: action === 'PAID' ? 'PAY_WITHDRAWAL' : 'REJECT_WITHDRAWAL',
        entityType: 'WITHDRAWAL_REQUEST',
        entityId: id,
        beforeState: { status: 'REQUESTED' },
        afterState: { status: action, note },
      });
    }
  }
}

export async function fetchAdminUsersApi(params?: { role?: UserRole | ''; status?: UserStatus | '' }): Promise<UserSummary[]> {
  try {
    const res = await api.get<UserSummary[]>('/admin/users', { params });
    return res.data;
  } catch (err) {
    if (!shouldFallbackToMock(err)) throw err;
    return getMockState().users.filter((u) => {
      if (params?.role && u.role !== params.role) return false;
      if (params?.status && u.status !== params.status) return false;
      return true;
    });
  }
}

export async function toggleAdminUserLockApi(
  userId: string,
  lock: boolean,
  reason?: string,
): Promise<void> {
  try {
    await api.post(`/admin/users/${userId}/${lock ? 'lock' : 'unlock'}`, { reason });
  } catch (err) {
    if (!shouldFallbackToMock(err)) throw err;
    const user = getMockState().users.find((u) => u.id === userId);
    if (user) {
      const before = user.status;
      user.status = lock ? 'LOCKED' : 'ACTIVE';
      user.lockedReason = lock ? reason || 'Khóa bởi quản trị viên' : null;
      if (!lock) user.consecutiveCancels = 0;
      appendAuditLog({
        actorEmail: DEMO_USERS.ADMIN.email,
        action: lock ? 'LOCK_USER' : 'UNLOCK_USER',
        entityType: 'USER',
        entityId: userId,
        beforeState: { status: before },
        afterState: { status: user.status, lockedReason: user.lockedReason },
      });
    }
  }
}

export async function fetchBlogPostsApi(includeUnpublished = false): Promise<BlogPost[]> {
  try {
    const res = await api.get<BlogPost[]>(includeUnpublished ? '/admin/blog' : '/blog');
    return res.data;
  } catch (err) {
    if (!shouldFallbackToMock(err)) throw err;
    return getMockState().blogPosts.filter((b) => includeUnpublished || b.status === 'PUBLISHED');
  }
}

export async function fetchBlogBySlugApi(slug: string): Promise<BlogPost | null> {
  try {
    const res = await api.get<BlogPost>(`/blog/${slug}`);
    return res.data;
  } catch (err) {
    if (!shouldFallbackToMock(err)) throw err;
    return getMockState().blogPosts.find((b) => b.slug === slug) ?? null;
  }
}

export async function toggleBlogStatusApi(id: string, status: 'PUBLISHED' | 'UNPUBLISHED'): Promise<void> {
  try {
    await api.patch(`/admin/blog/${id}`, { status });
  } catch (err) {
    if (!shouldFallbackToMock(err)) throw err;
    const post = getMockState().blogPosts.find((b) => b.id === id);
    if (post) {
      const before = post.status;
      post.status = status;
      appendAuditLog({
        actorEmail: DEMO_USERS.ADMIN.email,
        action: status === 'PUBLISHED' ? 'PUBLISH_BLOG' : 'UNPUBLISH_BLOG',
        entityType: 'BLOG_POST',
        entityId: id,
        beforeState: { status: before },
        afterState: { status },
      });
    }
  }
}

export async function createBlogPostApi(payload: {
  title: string;
  slug: string;
  kind: BlogPost['kind'];
  excerpt: string;
  body: string;
}): Promise<BlogPost> {
  try {
    const res = await api.post<BlogPost>('/admin/blog', payload);
    return res.data;
  } catch (err) {
    if (!shouldFallbackToMock(err)) throw err;
    const post: BlogPost = {
      id: `b-${Date.now()}`,
      kind: payload.kind,
      slug: payload.slug.trim(),
      title: payload.title.trim(),
      metaDescription: payload.excerpt.trim(),
      excerpt: payload.excerpt.trim(),
      bodyParagraphs: payload.body.split('\n').filter((p) => p.trim().length > 0),
      author: 'Ban biên tập VeloPitch',
      readMinutes: 3,
      views: 1,
      status: 'PUBLISHED',
      publishedAt: new Date().toISOString(),
    };
    getMockState().blogPosts.unshift(post);
    appendAuditLog({
      actorEmail: DEMO_USERS.ADMIN.email,
      action: 'CREATE_BLOG',
      entityType: 'BLOG_POST',
      entityId: post.id,
      afterState: { slug: post.slug, title: post.title },
    });
    return post;
  }
}

export async function fetchAuditLogsApi(): Promise<AuditLogEntry[]> {
  try {
    const res = await api.get<AuditLogEntry[]>('/admin/audit-logs');
    return res.data;
  } catch (err) {
    if (!shouldFallbackToMock(err)) throw err;
    return [...getMockState().auditLogs];
  }
}
