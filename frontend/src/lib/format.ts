import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc';
import timezone from 'dayjs/plugin/timezone';
import { BlogKind, PitchType, TeamLevel, UserRole } from '../types/domain';

dayjs.extend(utc);
dayjs.extend(timezone);

export const VN_TZ = 'Asia/Ho_Chi_Minh';

export const HCMC_DISTRICTS = [
  'Quận 7',
  'Thủ Đức',
  'Phú Nhuận',
  'Tân Bình',
  'Bình Thạnh',
  'Gò Vấp',
  'Quận 10',
  'Tân Phú',
] as const;

export const SPLIT_OPTIONS = [
  { label: '5-5', splitA: 5, splitB: 5, description: 'Chia đều hai đội' },
  { label: '6-4', splitA: 6, splitB: 4, description: 'Đội tạo kèo trả 60%, đối thủ 40%' },
  { label: '4-6', splitA: 4, splitB: 6, description: 'Đội tạo kèo trả 40%, đối thủ 60%' },
  { label: '7-3', splitA: 7, splitB: 3, description: 'Đội tạo kèo trả 70%, đối thủ 30%' },
  { label: '3-7', splitA: 3, splitB: 7, description: 'Đội tạo kèo trả 30%, đối thủ 70%' },
  { label: '10-0', splitA: 10, splitB: 0, description: 'Đội tạo kèo bao toàn bộ sân' },
  { label: '0-10', splitA: 0, splitB: 10, description: 'Đối thủ thanh toán toàn bộ sân' },
] as const;

/** Format VND currency per convention: 1.000.000đ (dot thousands, no space before đ) */
export function formatVnd(amount: number): string {
  const rounded = Math.round(amount);
  const abs = Math.abs(rounded)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${rounded < 0 ? '-' : ''}${abs}đ`;
}

/** Format ISO date to dd/MM/yyyy in Asia/Ho_Chi_Minh */
export function formatDateVn(iso: string): string {
  return dayjs(iso).tz(VN_TZ).format('DD/MM/YYYY');
}

/** Format ISO time to HH:mm (24h) in Asia/Ho_Chi_Minh */
export function formatTimeVn(iso: string): string {
  return dayjs(iso).tz(VN_TZ).format('HH:mm');
}

/** Format time range: 19:00 – 20:00 */
export function formatTimeRangeVn(startIso: string, endIso: string): string {
  return `${formatTimeVn(startIso)} – ${formatTimeVn(endIso)}`;
}

/** Format full date and time: 12/12/2026 · 19:00 */
export function formatDateTimeVn(iso: string): string {
  return dayjs(iso).tz(VN_TZ).format('DD/MM/YYYY HH:mm');
}

/** Format YYYY-MM-DD key in VN timezone */
export function toVnDateKey(iso: string): string {
  return dayjs(iso).tz(VN_TZ).format('YYYY-MM-DD');
}

export function formatWeekdayVn(dateKey: string): string {
  const d = dayjs.tz(dateKey, VN_TZ);
  const days = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
  return days[d.day()] ?? '';
}

export function formatPitchType(type: PitchType): string {
  switch (type) {
    case PitchType.S5:
      return 'Sân 5';
    case PitchType.S7:
      return 'Sân 7';
    case PitchType.S11:
      return 'Sân 11';
    case PitchType.FUTSAL:
      return 'Futsal';
  }
}

export function formatTeamLevel(level: TeamLevel): string {
  switch (level) {
    case TeamLevel.VUI:
      return 'Đá vui';
    case TeamLevel.TRUNG_BINH:
      return 'Trung bình';
    case TeamLevel.KHA:
      return 'Khá';
    case TeamLevel.MANH:
      return 'Mạnh';
  }
}

export function formatUserRole(role: UserRole): string {
  switch (role) {
    case UserRole.PLAYER:
      return 'Người chơi';
    case UserRole.OWNER:
      return 'Chủ sân';
    case UserRole.ADMIN:
      return 'Quản trị viên';
  }
}

export function formatBlogKind(kind: BlogKind): string {
  switch (kind) {
    case BlogKind.FIELD:
      return 'Giới thiệu sân';
    case BlogKind.HOT_MATCHES:
      return 'Kèo hot cuối tuần';
    case BlogKind.PLATFORM:
      return 'Kinh nghiệm';
  }
}

export interface PriceBreakdown {
  totalPrice: number;
  depositEach: number;
  teamATotal: number;
  teamBTotal: number;
  teamAOnSite: number;
  teamBOnSite: number;
  splitLabel: string;
}

/** Compute exact deposit & on-site remainder per VeloPitch business rules */
export function calculatePriceBreakdown(
  totalPrice: number,
  splitA: number,
  splitB: number,
  depositPercent = 15,
): PriceBreakdown {
  const depositEach = Math.round((totalPrice * depositPercent) / 100);
  const teamATotal = Math.round((totalPrice * splitA) / 10);
  const teamBTotal = totalPrice - teamATotal;
  // On-site remainder = team share minus deposit (clamped at 0 for 0-10/10-0 edge cases where deposit is refunded/adjusted at settlement)
  const teamAOnSite = Math.max(0, teamATotal - depositEach);
  const teamBOnSite = Math.max(0, teamBTotal - depositEach);
  return {
    totalPrice,
    depositEach,
    teamATotal,
    teamBTotal,
    teamAOnSite,
    teamBOnSite,
    splitLabel: `${splitA}-${splitB}`,
  };
}

/** Business rule: Cancel button only shown when >= cancelCutoffHours (default 4h) before startAt */
export function canCancelMatch(
  startAtIso: string,
  nowMs = Date.now(),
  cancelCutoffHours = 4,
): boolean {
  const startMs = new Date(startAtIso).getTime();
  return startMs - nowMs >= cancelCutoffHours * 60 * 60 * 1000;
}

/** Business rule: Slot bookable only when > 4 hours before startAt */
export function isSlotBookable(
  startAtIso: string,
  nowMs = Date.now(),
  cutoffHours = 4,
): boolean {
  const startMs = new Date(startAtIso).getTime();
  return startMs - nowMs > cutoffHours * 60 * 60 * 1000;
}

/** Business rule: No-show report button ONLY enabled within [endAt, endAt + 20 minutes] */
export function getNoShowWindowState(
  endAtIso: string,
  nowMs = Date.now(),
  reportWindowMinutes = 20,
): { active: boolean; deadlineIso: string; remainingMs: number } {
  const endMs = new Date(endAtIso).getTime();
  const deadlineMs = endMs + reportWindowMinutes * 60 * 1000;
  const active = nowMs >= endMs && nowMs <= deadlineMs;
  return {
    active,
    deadlineIso: new Date(deadlineMs).toISOString(),
    remainingMs: Math.max(0, deadlineMs - nowMs),
  };
}

/** Business rule: Owner post match from empty slot requires available points >= perMatch (default 10) */
export function canOwnerCreateMatch(availablePoints: number, pointsPerMatch = 10): boolean {
  return availablePoints >= pointsPerMatch;
}

/** Business rule: Wallet pay button hidden when walletBalance < depositAmount */
export function canPayWithWallet(walletBalance: number, depositAmount: number): boolean {
  return walletBalance >= depositAmount;
}

/** Format remaining milliseconds to MM:SS or HH:MM:SS */
export function formatCountdown(remainingMs: number): string {
  const totalSeconds = Math.max(0, Math.floor(remainingMs / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  if (hours > 0) {
    return `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
  }
  return `${pad(minutes)}:${pad(seconds)}`;
}
