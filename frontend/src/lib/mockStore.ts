import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc';
import timezone from 'dayjs/plugin/timezone';
import { calculatePriceBreakdown, VN_TZ } from './format';
import type {
  AppNotification,
  AuditLogEntry,
  BlogPost,
  Field,
  LedgerJournal,
  Match,
  McpApiKey,
  OwnerPointsSummary,
  OwnerProfileApplication,
  PitchType,
  SettlementRecord,
  SheetConnection,
  Slot,
  SuspiciousPayment,
  SystemSettingsMap,
  Team,
  UserSummary,
  WalletSummary,
  WithdrawalRequest,
} from '../types/domain';

dayjs.extend(utc);
dayjs.extend(timezone);

function vnIsoAt(dayOffset: number, hour: number, minute = 0): string {
  return dayjs()
    .tz(VN_TZ)
    .add(dayOffset, 'day')
    .hour(hour)
    .minute(minute)
    .second(0)
    .millisecond(0)
    .toISOString();
}

function minutesFromNow(mins: number): string {
  return new Date(Date.now() + mins * 60 * 1000).toISOString();
}

export const DEMO_USERS: Record<'PLAYER' | 'OWNER' | 'ADMIN', UserSummary> = {
  PLAYER: {
    id: '11111111-1111-1111-1111-111111111111',
    email: 'hoang.minh@velopitch.vn',
    fullName: 'Nguyễn Minh Hoàng',
    phone: '0908 456 789',
    role: 'PLAYER',
    status: 'ACTIVE',
    consecutiveCancels: 2, // Triggers amber warning on /tai-khoan per convention.md
    createdAt: vnIsoAt(-45, 10),
  },
  OWNER: {
    id: '22222222-2222-2222-2222-222222222222',
    email: 'chusan.phunhuan@velopitch.vn',
    fullName: 'Trần Quốc Bảo',
    phone: '0912 345 678',
    role: 'OWNER',
    status: 'ACTIVE',
    consecutiveCancels: 0,
    ownerApprovalStatus: 'APPROVED',
    businessName: 'Cụm sân Phú Nhuận Arena',
    businessAddress: '128 Hoàng Văn Thụ, Phường 9, Phú Nhuận, TP.HCM',
    createdAt: vnIsoAt(-90, 9),
  },
  ADMIN: {
    id: '33333333-3333-3333-3333-333333333333',
    email: 'admin@velopitch.vn',
    fullName: 'Admin Vận hành',
    phone: '028 3899 9999',
    role: 'ADMIN',
    status: 'ACTIVE',
    consecutiveCancels: 0,
    createdAt: vnIsoAt(-180, 8),
  },
};

const initialUsers: UserSummary[] = [
  DEMO_USERS.PLAYER,
  DEMO_USERS.OWNER,
  DEMO_USERS.ADMIN,
  {
    id: '44444444-4444-4444-4444-444444444444',
    email: 'fc.quan7@gmail.com',
    fullName: 'Lê Thanh Tuấn',
    phone: '0938 111 222',
    role: 'PLAYER',
    status: 'ACTIVE',
    consecutiveCancels: 0,
    createdAt: vnIsoAt(-30, 14),
  },
  {
    id: '55555555-5555-5555-5555-555555555555',
    email: 'huy.pham@gmail.com',
    fullName: 'Phạm Gia Huy',
    phone: '0977 888 999',
    role: 'PLAYER',
    status: 'LOCKED',
    lockedReason: 'Hủy kèo sát giờ đá lần thứ 3 liên tiếp',
    consecutiveCancels: 3,
    createdAt: vnIsoAt(-60, 16),
  },
  {
    id: '66666666-6666-6666-6666-666666666666',
    email: 'san.thuduc@gmail.com',
    fullName: 'Võ Văn Thành',
    phone: '0909 777 666',
    role: 'OWNER',
    status: 'PENDING',
    consecutiveCancels: 0,
    ownerApprovalStatus: 'PENDING',
    businessName: 'Sân bóng Hiệp Bình Chánh',
    businessAddress: '45 Đường số 10, Hiệp Bình Chánh, Thủ Đức, TP.HCM',
    createdAt: vnIsoAt(-1, 11),
  },
];

const initialTeams: Team[] = [
  {
    id: 't-1',
    ownerUserId: DEMO_USERS.PLAYER.id,
    name: 'FC Thủ Đức',
    district: 'Thủ Đức',
    level: 'KHA',
    isActive: true,
    captainName: 'Nguyễn Minh Hoàng',
    captainPhone: '0908 456 789',
    members: [
      { id: 'tm-1', teamId: 't-1', fullName: 'Nguyễn Minh Hoàng', phone: '0908 456 789', jerseyNo: 10 },
      { id: 'tm-2', teamId: 't-1', fullName: 'Đặng Văn Khoa', phone: '0903 221 445', jerseyNo: 7 },
      { id: 'tm-3', teamId: 't-1', fullName: 'Trương Quốc Đạt', phone: '0918 556 778', jerseyNo: 1 },
      { id: 'tm-4', teamId: 't-1', fullName: 'Bùi Tấn Tài', phone: '0932 990 123', jerseyNo: 9 },
    ],
  },
  {
    id: 't-2',
    ownerUserId: DEMO_USERS.PLAYER.id,
    name: 'Sài Gòn Phủi United',
    district: 'Phú Nhuận',
    level: 'TRUNG_BINH',
    isActive: true,
    captainName: 'Nguyễn Minh Hoàng',
    captainPhone: '0908 456 789',
    members: [
      { id: 'tm-5', teamId: 't-2', fullName: 'Nguyễn Minh Hoàng', phone: '0908 456 789', jerseyNo: 8 },
      { id: 'tm-6', teamId: 't-2', fullName: 'Lý Quang Hải', phone: '0984 312 654', jerseyNo: 19 },
    ],
  },
];

const initialFields: Field[] = [
  {
    id: 'f-phunhuan',
    ownerUserId: DEMO_USERS.OWNER.id,
    name: 'Cụm sân Phú Nhuận',
    address: '128 Hoàng Văn Thụ, Phường 9, Phú Nhuận, TP.HCM',
    district: 'Phú Nhuận',
    description:
      'Mặt cỏ nhân tạo FIFA Quality mới thay tháng 10/2026, dàn đèn LED chống chói chuẩn thi đấu, bãi giữ xe máy và ô tô rộng rãi, có căng-tin nước giải khát.',
    phonePublic: '0912 345 678',
    images: [
      'https://images.unsplash.com/photo-1575361204480-aadea25e6e68?auto=format&fit=crop&w=1000&q=80',
      'https://images.unsplash.com/photo-1529900748604-07564a03e7a6?auto=format&fit=crop&w=1000&q=80',
      'https://images.unsplash.com/photo-1551958219-acbc608c6377?auto=format&fit=crop&w=1000&q=80',
    ],
    isActive: true,
    openSlots7Days: 18,
    minPrice: 600000,
    maxPrice: 1000000,
    amenities: ['Đèn LED chống chói', 'Bãi giữ ô tô', 'Phòng thay đồ', 'Nước suối & trà đá'],
    pitches: [
      { id: 'p-pn-1', fieldId: 'f-phunhuan', name: 'Sân 1', pitchType: 'S5', isActive: true },
      { id: 'p-pn-2', fieldId: 'f-phunhuan', name: 'Sân 2', pitchType: 'S5', isActive: true },
      { id: 'p-pn-3', fieldId: 'f-phunhuan', name: 'Sân 3', pitchType: 'S7', isActive: true },
      { id: 'p-pn-4', fieldId: 'f-phunhuan', name: 'Sân 4', pitchType: 'S7', isActive: true },
    ],
  },
  {
    id: 'f-quan7',
    ownerUserId: '77777777-7777-7777-7777-777777777777',
    name: 'Sân bóng Nam Sài Gòn',
    address: '320 Nguyễn Văn Linh, Tân Thuận Tây, Quận 7, TP.HCM',
    district: 'Quận 7',
    description:
      'Khu tổ hợp 6 sân 7 người và 2 sân Futsal mái che thoáng mát, mặt cỏ mềm, thích hợp giao hữu văn phòng và giải phong trào cuối tuần.',
    phonePublic: '0909 823 411',
    images: [
      'https://images.unsplash.com/photo-1518604666860-9ed391f76460?auto=format&fit=crop&w=1000&q=80',
      'https://images.unsplash.com/photo-1431324155629-1a6deb1dec8d?auto=format&fit=crop&w=1000&q=80',
    ],
    isActive: true,
    openSlots7Days: 24,
    minPrice: 700000,
    maxPrice: 1200000,
    amenities: ['Sân Futsal mái che', 'Trọng tài theo yêu cầu', 'Căng-tin', 'Wifi miễn phí'],
    pitches: [
      { id: 'p-q7-1', fieldId: 'f-quan7', name: 'Sân A1', pitchType: 'S7', isActive: true },
      { id: 'p-q7-2', fieldId: 'f-quan7', name: 'Sân A2', pitchType: 'S7', isActive: true },
      { id: 'p-q7-3', fieldId: 'f-quan7', name: 'Sân Futsal 1', pitchType: 'FUTSAL', isActive: true },
    ],
  },
  {
    id: 'f-thuduc',
    ownerUserId: '88888888-8888-8888-8888-888888888888',
    name: 'Thủ Đức Sport Complex',
    address: '88 Võ Văn Ngân, Bình Thọ, Thủ Đức, TP.HCM',
    district: 'Thủ Đức',
    description:
      'Cụm sân lớn ngay trung tâm Thủ Đức gồm sân 5, sân 7 và sân 11 tiêu chuẩn. Đậu xe miễn phí, giá sinh viên và văn phòng cực tốt.',
    phonePublic: '0933 612 889',
    images: [
      'https://images.unsplash.com/photo-1459865264687-595d652de67e?auto=format&fit=crop&w=1000&q=80',
      'https://images.unsplash.com/photo-1574629810360-7efbbe195018?auto=format&fit=crop&w=1000&q=80',
    ],
    isActive: true,
    openSlots7Days: 15,
    minPrice: 550000,
    maxPrice: 1800000,
    amenities: ['Sân 11 người', 'Khán đài mái che', 'Cho thuê áo bib', 'Bãi xe rộng'],
    pitches: [
      { id: 'p-td-1', fieldId: 'f-thuduc', name: 'Sân 1', pitchType: 'S5', isActive: true },
      { id: 'p-td-2', fieldId: 'f-thuduc', name: 'Sân 5', pitchType: 'S7', isActive: true },
      { id: 'p-td-3', fieldId: 'f-thuduc', name: 'Sân Trung Tâm', pitchType: 'S11', isActive: true },
    ],
  },
  {
    id: 'f-tanbinh',
    ownerUserId: '99999999-9999-9999-9999-999999999999',
    name: 'Sân bóng Chảo Lửa Tân Bình',
    address: '30 Phan Thúc Duyện, Phường 4, Tân Bình, TP.HCM',
    district: 'Tân Bình',
    description:
      'Cụm sân lâu đời và sôi động nhất khu vực sân bay, cộng đồng phủi đông đảo, dễ bắt kèo mọi khung giờ tối.',
    phonePublic: '0918 774 552',
    images: [
      'https://images.unsplash.com/photo-1540747913346-19e32dc3e97e?auto=format&fit=crop&w=1000&q=80',
    ],
    isActive: true,
    openSlots7Days: 12,
    minPrice: 650000,
    maxPrice: 950000,
    amenities: ['Gần sân bay', 'Bãi xe có mái che', 'Tắm nước nóng'],
    pitches: [
      { id: 'p-tb-1', fieldId: 'f-tanbinh', name: 'Sân 2', pitchType: 'S5', isActive: true },
      { id: 'p-tb-2', fieldId: 'f-tanbinh', name: 'Sân 4', pitchType: 'S7', isActive: true },
    ],
  },
  {
    id: 'f-binhthanh',
    ownerUserId: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
    name: 'Sân bóng Thanh Đa Park',
    address: '15 Bình Quới, Phường 27, Bình Thạnh, TP.HCM',
    district: 'Bình Thạnh',
    description: 'Không gian ven sông mát mẻ, mặt cỏ cao su êm chân, phù hợp các đội đá giao hữu cuối tuần.',
    phonePublic: '0902 441 908',
    images: [
      'https://images.unsplash.com/photo-1556056504-5c7696c4c28d?auto=format&fit=crop&w=1000&q=80',
    ],
    isActive: true,
    openSlots7Days: 14,
    minPrice: 600000,
    maxPrice: 900000,
    amenities: ['Ven sông thoáng mát', 'Quán ăn sân bóng', 'Giữ xe miễn phí'],
    pitches: [
      { id: 'p-bt-1', fieldId: 'f-binhthanh', name: 'Sân 1', pitchType: 'S7', isActive: true },
      { id: 'p-bt-2', fieldId: 'f-binhthanh', name: 'Sân 2', pitchType: 'S5', isActive: true },
    ],
  },
];

function buildInitialSlots(): Slot[] {
  const slots: Slot[] = [];
  const hours = [17, 18, 19, 20, 21];

  // Generate 4 days of slots for Cụm sân Phú Nhuận (Owner's primary field) so grid is rich
  for (let dayOffset = 0; dayOffset <= 3; dayOffset++) {
    for (const pitch of initialFields[0].pitches) {
      for (const h of hours) {
        const isS7 = pitch.pitchType === 'S7';
        const price = isS7 ? (h >= 18 && h <= 20 ? 1000000 : 850000) : h >= 18 && h <= 20 ? 650000 : 550000;
        const id = `slot-pn-${dayOffset}-${pitch.id}-${h}`;
        let status: Slot['status'] = 'OPEN';
        let matchCode: string | null = null;
        let matchLabel: string | null = null;

        if (dayOffset === 1 && pitch.id === 'p-pn-3' && h === 19) {
          status = 'HELD';
          matchCode = 'K7M2QX9A';
          matchLabel = 'FC Thủ Đức vs Đội Quận 7 · Chờ cọc';
        } else if (dayOffset === 1 && pitch.id === 'p-pn-4' && h === 20) {
          status = 'CONFIRMED';
          matchCode = 'VP88CN2F';
          matchLabel = 'FC Thủ Đức vs FC Bình Thạnh · Đã chốt';
        } else if (dayOffset === 1 && pitch.id === 'p-pn-1' && h === 18) {
          status = 'OPEN';
          matchCode = 'PN55OPEN';
          matchLabel = 'Chủ sân đăng · Đang tìm đối';
        } else if (dayOffset === 1 && pitch.id === 'p-pn-2' && h === 21) {
          status = 'CLOSED';
        } else if (dayOffset === 0 && pitch.id === 'p-pn-1' && h === 17) {
          status = 'CLOSED';
        }

        slots.push({
          id,
          fieldId: initialFields[0].id,
          fieldName: initialFields[0].name,
          district: initialFields[0].district,
          pitchId: pitch.id,
          pitchName: pitch.name,
          pitchType: pitch.pitchType,
          startAt: vnIsoAt(dayOffset, h),
          endAt: vnIsoAt(dayOffset, h + 1),
          price,
          status,
          matchCode,
          matchLabel,
          source: h === 19 || h === 20 ? 'SHEET' : 'MANUAL',
          sheetRowRef: h === 19 || h === 20 ? `Sheet1!A${10 + dayOffset * 4}` : null,
        });
      }
    }
  }

  // Generate bookable slots for other fields across days 1..3
  for (const field of initialFields.slice(1)) {
    for (let dayOffset = 1; dayOffset <= 3; dayOffset++) {
      for (const pitch of field.pitches) {
        for (const h of [18, 19, 20]) {
          const price =
            pitch.pitchType === 'S11'
              ? 1800000
              : pitch.pitchType === 'S7'
                ? 900000
                : pitch.pitchType === 'FUTSAL'
                  ? 800000
                  : 600000;
          slots.push({
            id: `slot-${field.id}-${dayOffset}-${pitch.id}-${h}`,
            fieldId: field.id,
            fieldName: field.name,
            district: field.district,
            pitchId: pitch.id,
            pitchName: pitch.name,
            pitchType: pitch.pitchType,
            startAt: vnIsoAt(dayOffset, h),
            endAt: vnIsoAt(dayOffset, h + 1),
            price,
            status: 'OPEN',
            source: 'MANUAL',
          });
        }
      }
    }
  }

  return slots;
}

function buildInitialMatches(): Match[] {
  const nowIso = new Date().toISOString();
  const ended5MinsAgo = new Date(Date.now() - 5 * 60 * 1000).toISOString();
  const started65MinsAgo = new Date(Date.now() - 65 * 60 * 1000).toISOString();

  return [
    // 1. Focal MATCHED match (15-min QR countdown LIVE) -> /keo/K7M2QX9A & /keo/K7M2QX9A/coc
    {
      id: 'm-1',
      code: 'K7M2QX9A',
      slotId: 'slot-pn-1-p-pn-3-19',
      fieldId: 'f-phunhuan',
      fieldName: 'Cụm sân Phú Nhuận',
      fieldAddress: '128 Hoàng Văn Thụ, Phường 9, Phú Nhuận, TP.HCM',
      district: 'Phú Nhuận',
      pitchId: 'p-pn-3',
      pitchName: 'Sân 3',
      pitchType: 'S7',
      startAt: vnIsoAt(1, 19),
      endAt: vnIsoAt(1, 20),
      createdByUserId: DEMO_USERS.PLAYER.id,
      createdByType: 'PLAYER',
      teamA: {
        id: 't-1',
        name: 'FC Thủ Đức',
        level: 'KHA',
        district: 'Thủ Đức',
        ownerUserId: DEMO_USERS.PLAYER.id,
        captainName: 'Nguyễn Minh Hoàng',
        captainPhone: '0908 456 789',
      },
      teamB: {
        id: 't-opp-1',
        name: 'FC Quận 7',
        level: 'KHA',
        district: 'Quận 7',
        ownerUserId: '44444444-4444-4444-4444-444444444444',
        captainName: 'Lê Thanh Tuấn',
        captainPhone: '0938 111 222',
      },
      splitA: 6,
      splitB: 4,
      totalPrice: 1000000,
      depositEach: 150000,
      status: 'MATCHED',
      note: 'Đá vui vẻ, không bạo lực, mặc áo xanh đậm.',
      payDeadlineAt: minutesFromNow(14.5),
      openExpiresAt: vnIsoAt(1, 15),
      depositA: {
        id: 'dep-a-1',
        matchId: 'm-1',
        teamId: 't-1',
        teamSide: 'A',
        teamName: 'FC Thủ Đức',
        userId: DEMO_USERS.PLAYER.id,
        amount: 150000,
        status: 'WAITING',
        transferNote: 'KEO K7M2QX9A A',
      },
      depositB: {
        id: 'dep-b-1',
        matchId: 'm-1',
        teamId: 't-opp-1',
        teamSide: 'B',
        teamName: 'FC Quận 7',
        userId: '44444444-4444-4444-4444-444444444444',
        amount: 150000,
        status: 'PAID',
        paidAt: minutesFromNow(-2),
        method: 'QR',
        transferNote: 'KEO K7M2QX9A B',
      },
      serverTime: nowIso,
    },
    // 2. OPEN match created by player (for /keo list & Home)
    {
      id: 'm-2',
      code: 'TD7A9K2P',
      slotId: 'slot-f-thuduc-1-p-td-2-19',
      fieldId: 'f-thuduc',
      fieldName: 'Thủ Đức Sport Complex',
      fieldAddress: '88 Võ Văn Ngân, Bình Thọ, Thủ Đức, TP.HCM',
      district: 'Thủ Đức',
      pitchId: 'p-td-2',
      pitchName: 'Sân 5',
      pitchType: 'S7',
      startAt: vnIsoAt(1, 19),
      endAt: vnIsoAt(1, 20),
      createdByUserId: '44444444-4444-4444-4444-444444444444',
      createdByType: 'PLAYER',
      teamA: {
        id: 't-opp-2',
        name: 'FC Bách Khoa Thủ Đức',
        level: 'KHA',
        district: 'Thủ Đức',
        ownerUserId: '44444444-4444-4444-4444-444444444444',
        captainName: 'Trần Hoàng Nam',
        captainPhone: '0909 512 334',
      },
      teamB: null,
      splitA: 5,
      splitB: 5,
      totalPrice: 900000,
      depositEach: 135000,
      status: 'OPEN',
      note: 'Tìm đối trình độ trung bình - khá, giao hữu nhẹ nhàng sau giờ làm.',
      openExpiresAt: vnIsoAt(1, 15),
      serverTime: nowIso,
    },
    // 3. OPEN match created by OWNER ("Chủ sân đăng" indigo pill!)
    {
      id: 'm-3',
      code: 'PN55OPEN',
      slotId: 'slot-pn-1-p-pn-1-18',
      fieldId: 'f-phunhuan',
      fieldName: 'Cụm sân Phú Nhuận',
      fieldAddress: '128 Hoàng Văn Thụ, Phường 9, Phú Nhuận, TP.HCM',
      district: 'Phú Nhuận',
      pitchId: 'p-pn-1',
      pitchName: 'Sân 1',
      pitchType: 'S5',
      startAt: vnIsoAt(1, 18),
      endAt: vnIsoAt(1, 19),
      createdByUserId: DEMO_USERS.OWNER.id,
      createdByType: 'OWNER',
      teamA: {
        id: 't-opp-3',
        name: 'FC Văn Phòng Phú Nhuận',
        level: 'TRUNG_BINH',
        district: 'Phú Nhuận',
        ownerUserId: '44444444-4444-4444-4444-444444444444',
        captainName: 'Phạm Hữu Phúc',
        captainPhone: '0917 889 102',
      },
      teamB: null,
      splitA: 6,
      splitB: 4,
      totalPrice: 650000,
      depositEach: 97500,
      status: 'OPEN',
      note: 'Sân đẹp giờ vàng, chủ sân hỗ trợ nước suối miễn phí cho cả hai đội.',
      openExpiresAt: vnIsoAt(1, 14),
      serverTime: nowIso,
    },
    // 4. OPEN match in Quận 7 Futsal
    {
      id: 'm-4',
      code: 'Q7FT44M1',
      slotId: 'slot-f-quan7-2-p-q7-3-20',
      fieldId: 'f-quan7',
      fieldName: 'Sân bóng Nam Sài Gòn',
      fieldAddress: '320 Nguyễn Văn Linh, Tân Thuận Tây, Quận 7, TP.HCM',
      district: 'Quận 7',
      pitchId: 'p-q7-3',
      pitchName: 'Sân Futsal 1',
      pitchType: 'FUTSAL',
      startAt: vnIsoAt(2, 20),
      endAt: vnIsoAt(2, 21),
      createdByUserId: '44444444-4444-4444-4444-444444444444',
      createdByType: 'PLAYER',
      teamA: {
        id: 't-opp-4',
        name: 'Phú Mỹ Hưng Futsal',
        level: 'MANH',
        district: 'Quận 7',
        ownerUserId: '44444444-4444-4444-4444-444444444444',
        captainName: 'Ngô Minh Trí',
        captainPhone: '0906 234 567',
      },
      teamB: null,
      splitA: 5,
      splitB: 5,
      totalPrice: 800000,
      depositEach: 120000,
      status: 'OPEN',
      note: 'Sân mái che không lo mưa, cần đối đá tốc độ cao.',
      openExpiresAt: vnIsoAt(2, 16),
      serverTime: nowIso,
    },
    // 5. OPEN match in Tân Bình
    {
      id: 'm-5',
      code: 'TB7K88X2',
      slotId: 'slot-f-tanbinh-2-p-tb-2-19',
      fieldId: 'f-tanbinh',
      fieldName: 'Sân bóng Chảo Lửa Tân Bình',
      fieldAddress: '30 Phan Thúc Duyện, Phường 4, Tân Bình, TP.HCM',
      district: 'Tân Bình',
      pitchId: 'p-tb-2',
      pitchName: 'Sân 4',
      pitchType: 'S7',
      startAt: vnIsoAt(2, 19),
      endAt: vnIsoAt(2, 20),
      createdByUserId: DEMO_USERS.OWNER.id,
      createdByType: 'OWNER',
      teamA: {
        id: 't-opp-5',
        name: 'FC Tân Sơn Nhất',
        level: 'VUI',
        district: 'Tân Bình',
        ownerUserId: '44444444-4444-4444-4444-444444444444',
        captainName: 'Vũ Anh Tú',
        captainPhone: '0988 123 777',
      },
      teamB: null,
      splitA: 7,
      splitB: 3,
      totalPrice: 900000,
      depositEach: 135000,
      status: 'OPEN',
      note: 'Ưu tiên đội dân văn phòng đá dưỡng sinh vui vẻ.',
      openExpiresAt: vnIsoAt(2, 15),
      serverTime: nowIso,
    },
    // 6. OPEN match created by Current Player (visible in "Đang tìm đối" tab on /keo-cua-toi)
    {
      id: 'm-6',
      code: 'BT7P22W9',
      slotId: 'slot-f-binhthanh-3-p-bt-1-19',
      fieldId: 'f-binhthanh',
      fieldName: 'Sân bóng Thanh Đa Park',
      fieldAddress: '15 Bình Quới, Phường 27, Bình Thạnh, TP.HCM',
      district: 'Bình Thạnh',
      pitchId: 'p-bt-1',
      pitchName: 'Sân 1',
      pitchType: 'S7',
      startAt: vnIsoAt(3, 19),
      endAt: vnIsoAt(3, 20),
      createdByUserId: DEMO_USERS.PLAYER.id,
      createdByType: 'PLAYER',
      teamA: {
        id: 't-1',
        name: 'FC Thủ Đức',
        level: 'KHA',
        district: 'Thủ Đức',
        ownerUserId: DEMO_USERS.PLAYER.id,
        captainName: 'Nguyễn Minh Hoàng',
        captainPhone: '0908 456 789',
      },
      teamB: null,
      splitA: 5,
      splitB: 5,
      totalPrice: 900000,
      depositEach: 135000,
      status: 'OPEN',
      note: 'Đá cuối tuần giao hữu, áo trắng.',
      openExpiresAt: vnIsoAt(3, 15),
      serverTime: nowIso,
    },
    // 7. CONFIRMED match (> 4 hours ahead -> Cancel button ENABLED + Opponent phone visible)
    {
      id: 'm-7',
      code: 'VP88CN2F',
      slotId: 'slot-pn-1-p-pn-4-20',
      fieldId: 'f-phunhuan',
      fieldName: 'Cụm sân Phú Nhuận',
      fieldAddress: '128 Hoàng Văn Thụ, Phường 9, Phú Nhuận, TP.HCM',
      district: 'Phú Nhuận',
      pitchId: 'p-pn-4',
      pitchName: 'Sân 4',
      pitchType: 'S7',
      startAt: vnIsoAt(1, 20),
      endAt: vnIsoAt(1, 21),
      createdByUserId: DEMO_USERS.PLAYER.id,
      createdByType: 'PLAYER',
      teamA: {
        id: 't-1',
        name: 'FC Thủ Đức',
        level: 'KHA',
        district: 'Thủ Đức',
        ownerUserId: DEMO_USERS.PLAYER.id,
        captainName: 'Nguyễn Minh Hoàng',
        captainPhone: '0908 456 789',
      },
      teamB: {
        id: 't-opp-6',
        name: 'FC Bình Thạnh 99',
        level: 'KHA',
        district: 'Bình Thạnh',
        ownerUserId: '44444444-4444-4444-4444-444444444444',
        captainName: 'Đỗ Mạnh Hùng',
        captainPhone: '0934 789 456',
      },
      splitA: 5,
      splitB: 5,
      totalPrice: 1000000,
      depositEach: 150000,
      status: 'CONFIRMED',
      note: 'Hai đội đã cọc đủ, hẹn có mặt trước 15 phút khởi động.',
      openExpiresAt: vnIsoAt(1, 16),
      depositA: {
        id: 'dep-a-7',
        matchId: 'm-7',
        teamId: 't-1',
        teamSide: 'A',
        teamName: 'FC Thủ Đức',
        userId: DEMO_USERS.PLAYER.id,
        amount: 150000,
        status: 'PAID',
        paidAt: vnIsoAt(0, 9),
        method: 'WALLET',
        transferNote: 'KEO VP88CN2F A',
      },
      depositB: {
        id: 'dep-b-7',
        matchId: 'm-7',
        teamId: 't-opp-6',
        teamSide: 'B',
        teamName: 'FC Bình Thạnh 99',
        userId: '44444444-4444-4444-4444-444444444444',
        amount: 150000,
        status: 'PAID',
        paidAt: vnIsoAt(0, 9, 5),
        method: 'QR',
        transferNote: 'KEO VP88CN2F B',
      },
      serverTime: nowIso,
    },
    // 8. JUST ENDED CONFIRMED match (within 20-minute owner No-Show report window!)
    {
      id: 'm-8',
      code: 'NS20LIVE',
      slotId: 'slot-pn-0-p-pn-3-19',
      fieldId: 'f-phunhuan',
      fieldName: 'Cụm sân Phú Nhuận',
      fieldAddress: '128 Hoàng Văn Thụ, Phường 9, Phú Nhuận, TP.HCM',
      district: 'Phú Nhuận',
      pitchId: 'p-pn-3',
      pitchName: 'Sân 3',
      pitchType: 'S7',
      startAt: started65MinsAgo,
      endAt: ended5MinsAgo,
      createdByUserId: DEMO_USERS.PLAYER.id,
      createdByType: 'PLAYER',
      teamA: {
        id: 't-1',
        name: 'FC Thủ Đức',
        level: 'KHA',
        district: 'Thủ Đức',
        ownerUserId: DEMO_USERS.PLAYER.id,
        captainName: 'Nguyễn Minh Hoàng',
        captainPhone: '0908 456 789',
      },
      teamB: {
        id: 't-opp-1',
        name: 'Đội Quận 7',
        level: 'KHA',
        district: 'Quận 7',
        ownerUserId: '44444444-4444-4444-4444-444444444444',
        captainName: 'Lê Thanh Tuấn',
        captainPhone: '0938 111 222',
      },
      splitA: 5,
      splitB: 5,
      totalPrice: 1000000,
      depositEach: 150000,
      status: 'CONFIRMED',
      note: 'Trận vừa kết thúc – Chủ sân kiểm tra điểm danh trong vòng 20 phút.',
      openExpiresAt: started65MinsAgo,
      serverTime: nowIso,
    },
    // 9. COMPLETED historical match
    {
      id: 'm-9',
      code: 'VP11DONE',
      slotId: 'slot-hist-1',
      fieldId: 'f-phunhuan',
      fieldName: 'Cụm sân Phú Nhuận',
      fieldAddress: '128 Hoàng Văn Thụ, Phường 9, Phú Nhuận, TP.HCM',
      district: 'Phú Nhuận',
      pitchId: 'p-pn-3',
      pitchName: 'Sân 3',
      pitchType: 'S7',
      startAt: vnIsoAt(-3, 19),
      endAt: vnIsoAt(-3, 20),
      createdByUserId: DEMO_USERS.PLAYER.id,
      createdByType: 'PLAYER',
      teamA: {
        id: 't-1',
        name: 'FC Thủ Đức',
        level: 'KHA',
        district: 'Thủ Đức',
        ownerUserId: DEMO_USERS.PLAYER.id,
        captainName: 'Nguyễn Minh Hoàng',
        captainPhone: '0908 456 789',
      },
      teamB: {
        id: 't-opp-7',
        name: 'FC Gò Vấp Star',
        level: 'TRUNG_BINH',
        district: 'Gò Vấp',
        ownerUserId: '44444444-4444-4444-4444-444444444444',
        captainName: 'Huỳnh Quốc Việt',
        captainPhone: '0907 321 654',
      },
      splitA: 6,
      splitB: 4,
      totalPrice: 1000000,
      depositEach: 150000,
      status: 'COMPLETED',
      openExpiresAt: vnIsoAt(-3, 15),
      serverTime: nowIso,
    },
    // 10. NO_SHOW historical match
    {
      id: 'm-10',
      code: 'VP09NSHW',
      slotId: 'slot-hist-2',
      fieldId: 'f-phunhuan',
      fieldName: 'Cụm sân Phú Nhuận',
      fieldAddress: '128 Hoàng Văn Thụ, Phường 9, Phú Nhuận, TP.HCM',
      district: 'Phú Nhuận',
      pitchId: 'p-pn-2',
      pitchName: 'Sân 2',
      pitchType: 'S5',
      startAt: vnIsoAt(-5, 20),
      endAt: vnIsoAt(-5, 21),
      createdByUserId: DEMO_USERS.PLAYER.id,
      createdByType: 'PLAYER',
      teamA: {
        id: 't-1',
        name: 'FC Thủ Đức',
        level: 'KHA',
        district: 'Thủ Đức',
        ownerUserId: DEMO_USERS.PLAYER.id,
        captainName: 'Nguyễn Minh Hoàng',
        captainPhone: '0908 456 789',
      },
      teamB: {
        id: 't-opp-8',
        name: 'FC Tân Phú',
        level: 'VUI',
        district: 'Tân Phú',
        ownerUserId: '55555555-5555-5555-5555-555555555555',
        captainName: 'Phạm Gia Huy',
        captainPhone: '0977 888 999',
      },
      splitA: 5,
      splitB: 5,
      totalPrice: 650000,
      depositEach: 97500,
      status: 'NO_SHOW',
      ownerReport: 'B',
      ownerReportedAt: vnIsoAt(-5, 21, 8),
      openExpiresAt: vnIsoAt(-5, 16),
      serverTime: nowIso,
    },
  ];
}

const initialWithdrawals: WithdrawalRequest[] = [
  {
    id: 'wd-1',
    userId: DEMO_USERS.PLAYER.id,
    userName: DEMO_USERS.PLAYER.fullName,
    userEmail: DEMO_USERS.PLAYER.email,
    amount: 200000,
    bankInfo: 'Vietcombank · 0071001234567 · NGUYEN MINH HOANG',
    status: 'PAID',
    note: 'Đã chuyển khoản ngày 04/12/2026',
    handledAt: vnIsoAt(-4, 15, 30),
    createdAt: vnIsoAt(-5, 11, 20),
  },
  {
    id: 'wd-2',
    userId: '44444444-4444-4444-4444-444444444444',
    userName: 'Lê Thanh Tuấn',
    userEmail: 'fc.quan7@gmail.com',
    amount: 350000,
    bankInfo: 'Techcombank · 190366778899 · LE THANH TUAN',
    status: 'REQUESTED',
    createdAt: vnIsoAt(0, 8, 15),
  },
];

const initialWallet: WalletSummary = {
  balance: 300000,
  transactions: [
    {
      id: 'wtx-1',
      kind: 'PENALTY_COMPENSATION',
      amount: 195000,
      description: 'Hoàn cọc + bồi thường đối thủ vắng mặt (FC Tân Phú)',
      matchCode: 'VP09NSHW',
      createdAt: vnIsoAt(-5, 21, 10),
    },
    {
      id: 'wtx-2',
      kind: 'DEPOSIT_PAY',
      amount: -150000,
      description: 'Thanh toán cọc 15% bằng ví VeloPitch',
      matchCode: 'VP88CN2F',
      createdAt: vnIsoAt(0, 9, 0),
    },
    {
      id: 'wtx-3',
      kind: 'DEPOSIT_REFUND',
      amount: 150000,
      description: 'Hoàn cọc tự động do đối thủ hủy trước 4 giờ',
      matchCode: 'VP11DONE',
      createdAt: vnIsoAt(-4, 14, 0),
    },
    {
      id: 'wtx-4',
      kind: 'WITHDRAWAL',
      amount: -200000,
      description: 'Rút tiền về tài khoản Vietcombank ****4567',
      createdAt: vnIsoAt(-5, 11, 20),
    },
  ],
  withdrawals: [initialWithdrawals[0]],
};

const initialNotifications: AppNotification[] = [
  {
    id: 'n-1',
    type: 'DEPOSIT_REMINDER',
    title: 'Đối thủ FC Quận 7 đã thanh toán cọc!',
    body: 'Kèo K7M2QX9A tại Sân Phú Nhuận (Sân 3) cần bạn hoàn tất cọc 150.000đ trong vòng 15 phút.',
    link: '/keo/K7M2QX9A/coc',
    readAt: null,
    createdAt: minutesFromNow(-3),
  },
  {
    id: 'n-2',
    type: 'MATCH_CONFIRMED',
    title: 'Chốt kèo thành công mã VP88CN2F',
    body: 'Hai đội đã cọc đủ. SĐT đội trưởng FC Bình Thạnh 99 đã được mở khóa trong chi tiết kèo.',
    link: '/keo/VP88CN2F',
    readAt: null,
    createdAt: vnIsoAt(0, 9, 6),
  },
  {
    id: 'n-3',
    type: 'WALLET_CREDIT',
    title: 'Ví VeloPitch +195.000đ',
    body: 'Bạn đã được hoàn cọc và nhận tiền bồi thường từ kèo VP09NSHW do đội bạn vắng mặt.',
    link: '/vi',
    readAt: vnIsoAt(-5, 21, 15),
    createdAt: vnIsoAt(-5, 21, 10),
  },
];

const initialOwnerPoints: OwnerPointsSummary = {
  freePoints: 70,
  paidPoints: 20,
  reservedPoints: 10,
  availablePoints: 90,
  freeResetMonth: dayjs().tz(VN_TZ).format('MM/YYYY'),
  packages: [
    { id: 'pkg-100', name: 'Gói 100 điểm', points: 100, price: 200000, isActive: true },
    { id: 'pkg-300', name: 'Gói 300 điểm (Tiết kiệm)', points: 300, price: 550000, isActive: true },
  ],
  transactions: [
    {
      id: 'ptx-1',
      type: 'MONTHLY_GRANT',
      points: 100,
      fromFree: 100,
      fromPaid: 0,
      note: 'Cấp điểm miễn phí đầu tháng',
      createdAt: vnIsoAt(-8, 0, 1),
    },
    {
      id: 'ptx-2',
      type: 'CHARGE',
      points: -10,
      fromFree: -10,
      fromPaid: 0,
      matchCode: 'VP11DONE',
      note: 'Trừ điểm hoàn thành trận VP11DONE',
      createdAt: vnIsoAt(-3, 20, 25),
    },
    {
      id: 'ptx-3',
      type: 'CHARGE',
      points: -10,
      fromFree: -10,
      fromPaid: 0,
      matchCode: 'VP09NSHW',
      note: 'Trừ điểm trận có xử lý vắng mặt VP09NSHW',
      createdAt: vnIsoAt(-5, 21, 10),
    },
    {
      id: 'ptx-4',
      type: 'RESERVE',
      points: -10,
      fromFree: -10,
      fromPaid: 0,
      matchCode: 'PN55OPEN',
      note: 'Tạm giữ điểm khi đăng kèo từ slot trống PN55OPEN',
      createdAt: vnIsoAt(0, 8, 30),
    },
    {
      id: 'ptx-5',
      type: 'PURCHASE',
      points: 20,
      fromFree: 0,
      fromPaid: 20,
      note: 'Cộng điểm mua bổ sung qua VietQR',
      createdAt: vnIsoAt(-10, 14, 0),
    },
  ],
};

const initialSheetConnection: SheetConnection = {
  id: 'sheet-1',
  fieldId: 'f-phunhuan',
  fieldName: 'Cụm sân Phú Nhuận',
  spreadsheetUrl: 'https://docs.google.com/spreadsheets/d/1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms/edit',
  spreadsheetId: '1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms',
  tabName: 'LichSan_T12',
  availableTabs: ['LichSan_T12', 'LichSan_CuoiTuan', 'BangGia_2026'],
  googleEmail: 'chusan.phunhuan@gmail.com',
  status: 'ACTIVE',
  lastPullAt: minutesFromNow(-4),
  lastError: null,
  logs: [
    {
      id: 'slog-1',
      direction: 'PULL',
      rowsOk: 42,
      rowsError: 2,
      errors: [
        { rowNumber: 14, column: 'GioKetThuc', message: 'Giờ kết thúc phải sau giờ bắt đầu (19:00 – 18:00).' },
        { rowNumber: 22, column: 'TenSanCon', message: 'Tên sân con "Sân 9" chưa được khai báo trong Cụm sân Phú Nhuận.' },
      ],
      at: minutesFromNow(-4),
    },
    {
      id: 'slog-2',
      direction: 'PULL',
      rowsOk: 44,
      rowsError: 0,
      errors: [],
      at: minutesFromNow(-64),
    },
  ],
};

const initialSettlements: SettlementRecord[] = [
  {
    id: 'set-1',
    periodStart: dayjs().tz(VN_TZ).subtract(7, 'day').format('YYYY-MM-DD'),
    periodEnd: dayjs().tz(VN_TZ).format('YYYY-MM-DD'),
    periodType: 'WEEKLY',
    totalAmount: 900000,
    status: 'DRAFT',
    note: 'Kỳ đối soát tuần hiện tại – dự kiến chi trả thứ Hai tuần sau',
    items: [
      {
        id: 'si-1',
        matchCode: 'VP11DONE',
        pitchName: 'Sân 3 (Sân 7)',
        playedAt: vnIsoAt(-3, 19),
        teamsLabel: 'FC Thủ Đức vs FC Gò Vấp Star',
        amount: 300000,
        typeLabel: 'Tiền cọc 2 đội (30%)',
      },
      {
        id: 'si-2',
        matchCode: 'VP88CN2F',
        pitchName: 'Sân 4 (Sân 7)',
        playedAt: vnIsoAt(1, 20),
        teamsLabel: 'FC Thủ Đức vs FC Bình Thạnh 99',
        amount: 300000,
        typeLabel: 'Cọc đang giữ chỗ (Chờ đá)',
      },
      {
        id: 'si-3',
        matchCode: 'NS20LIVE',
        pitchName: 'Sân 3 (Sân 7)',
        playedAt: vnIsoAt(0, 11),
        teamsLabel: 'FC Thủ Đức vs Đội Quận 7',
        amount: 300000,
        typeLabel: 'Tiền cọc 2 đội (30%)',
      },
    ],
  },
  {
    id: 'set-2',
    periodStart: dayjs().tz(VN_TZ).subtract(14, 'day').format('YYYY-MM-DD'),
    periodEnd: dayjs().tz(VN_TZ).subtract(8, 'day').format('YYYY-MM-DD'),
    periodType: 'WEEKLY',
    totalAmount: 1450000,
    status: 'PAID',
    paidAt: vnIsoAt(-6, 16, 0),
    note: 'Đã chuyển khoản qua Vietcombank · Mã UNC VP20261202',
    items: [
      {
        id: 'si-4',
        matchCode: 'VP04PLAY',
        pitchName: 'Sân 3 (Sân 7)',
        playedAt: vnIsoAt(-10, 19),
        teamsLabel: 'FC Phú Nhuận vs FC Quận 3',
        amount: 300000,
        typeLabel: 'Tiền cọc 2 đội (30%)',
      },
      {
        id: 'si-5',
        matchCode: 'VP05PLAY',
        pitchName: 'Sân 1 (Sân 5)',
        playedAt: vnIsoAt(-9, 18),
        teamsLabel: 'FC Sài Gòn Xanh vs FC Bến Nghé',
        amount: 195000,
        typeLabel: 'Tiền cọc 2 đội (30%)',
      },
    ],
  },
];

const initialMcpKeys: McpApiKey[] = [
  {
    id: 'mcp-1',
    label: 'Claude Desktop – Cụm sân Phú Nhuận',
    maskedKey: 'vp_mcp_live_••••••••821a',
    lastUsedAt: minutesFromNow(-38),
    revokedAt: null,
    createdAt: vnIsoAt(-6, 10, 0),
  },
];

const initialOwnerApplications: OwnerProfileApplication[] = [
  {
    userId: '66666666-6666-6666-6666-666666666666',
    fullName: 'Võ Văn Thành',
    email: 'san.thuduc@gmail.com',
    phone: '0909 777 666',
    businessName: 'Sân bóng Hiệp Bình Chánh',
    address: '45 Đường số 10, Hiệp Bình Chánh, Thủ Đức, TP.HCM',
    taxCode: '0316789123',
    approvalStatus: 'PENDING',
    createdAt: vnIsoAt(-1, 11, 20),
  },
  {
    userId: '77777777-7777-7777-7777-777777777778',
    fullName: 'Nguyễn Hữu Nghĩa',
    email: 'govap.sport@gmail.com',
    phone: '0914 222 888',
    businessName: 'Cụm sân Gò Vấp Center',
    address: '210 Quang Trung, Phường 10, Gò Vấp, TP.HCM',
    taxCode: '0319001122',
    approvalStatus: 'PENDING',
    createdAt: vnIsoAt(-1, 15, 45),
  },
  {
    userId: '77777777-7777-7777-7777-777777777779',
    fullName: 'Trịnh Công Minh',
    email: 'q10.futsal@gmail.com',
    phone: '0939 555 444',
    businessName: 'Futsal Quận 10 Arena',
    address: '14 Thành Thái, Phường 14, Quận 10, TP.HCM',
    approvalStatus: 'PENDING',
    createdAt: vnIsoAt(0, 7, 30),
  },
  {
    userId: DEMO_USERS.OWNER.id,
    fullName: DEMO_USERS.OWNER.fullName,
    email: DEMO_USERS.OWNER.email,
    phone: DEMO_USERS.OWNER.phone ?? '',
    businessName: 'Cụm sân Phú Nhuận Arena',
    address: '128 Hoàng Văn Thụ, Phường 9, Phú Nhuận, TP.HCM',
    taxCode: '0314455667',
    approvalStatus: 'APPROVED',
    approvedAt: vnIsoAt(-88, 10),
    createdAt: vnIsoAt(-90, 9),
  },
];

const initialSettings: SystemSettingsMap = {
  'deposit.percent': '15',
  'match.pay_window_minutes': '15',
  'match.cancel_cutoff_hours': '4',
  'match.noshow_report_minutes': '20',
  'match.open_expire_hours_before': '4',
  'cancel.warn_at': '2',
  'cancel.lock_at': '3',
  'penalty.owner_share_percent': '0',
  'points.free_monthly': '100',
  'points.per_match': '10',
  'points.default_package_price': '200000',
  'sheet.pull_interval_minutes': '5',
  'blog.hot_matches_cron': '0 9 * * THU',
};

const initialSuspiciousPayments: SuspiciousPayment[] = [
  {
    id: 'sp-1',
    purpose: 'DEPOSIT',
    userName: 'Lê Thanh Tuấn',
    userEmail: 'fc.quan7@gmail.com',
    matchCode: 'K7M2QX9A',
    expectedAmount: 150000,
    receivedAmount: 140000,
    gateway: 'PAYOS',
    gatewayOrderCode: 'VP202612090018',
    transferNote: 'KEO K7M2QX9A B',
    status: 'SUSPICIOUS',
    reason: 'Số tiền chuyển khoản thiếu 10.000đ so với mức cọc yêu cầu.',
    createdAt: vnIsoAt(0, 10, 15),
  },
  {
    id: 'sp-2',
    purpose: 'BUY_POINTS',
    userName: 'Trần Quốc Bảo',
    userEmail: 'chusan.phunhuan@velopitch.vn',
    matchCode: null,
    expectedAmount: 200000,
    receivedAmount: 200000,
    gateway: 'PAYOS',
    gatewayOrderCode: 'VP202612080092',
    transferNote: 'MUA DIEM SAN PHU NHUAN',
    status: 'SUSPICIOUS',
    reason: 'Nội dung chuyển khoản bị sửa, không khớp mã đơn hàng tự động.',
    createdAt: vnIsoAt(-1, 17, 40),
  },
];

const initialLedgerJournals: LedgerJournal[] = [
  {
    id: 'j-1',
    kind: 'DEPOSIT_RECEIVED_QR',
    matchCode: 'K7M2QX9A',
    description: 'Nhận tiền cọc 15% từ FC Quận 7 qua VietQR PayOS',
    postedAt: minutesFromNow(-2),
    lines: [
      { id: 'l-1', accountCode: 'PLATFORM_CASH', accountType: 'ASSET', debit: 150000, credit: 0 },
      { id: 'l-2', accountCode: 'ESCROW_MATCH_K7M2QX9A', accountType: 'LIABILITY', debit: 0, credit: 150000 },
    ],
  },
  {
    id: 'j-2',
    kind: 'DEPOSIT_PAID_WALLET',
    matchCode: 'VP88CN2F',
    description: 'Khấu trừ ví người chơi Nguyễn Minh Hoàng cọc trận VP88CN2F',
    postedAt: vnIsoAt(0, 9, 0),
    lines: [
      { id: 'l-3', accountCode: 'WALLET_USER_1111', accountType: 'LIABILITY', debit: 150000, credit: 0 },
      { id: 'l-4', accountCode: 'ESCROW_MATCH_VP88CN2F', accountType: 'LIABILITY', debit: 0, credit: 150000 },
    ],
  },
  {
    id: 'j-3',
    kind: 'NO_SHOW_SETTLEMENT',
    matchCode: 'VP09NSHW',
    description: 'Phạt cọc đội B vắng mặt, bồi thường 100% cho đội A (owner_share = 0%)',
    postedAt: vnIsoAt(-5, 21, 10),
    lines: [
      { id: 'l-5', accountCode: 'ESCROW_MATCH_VP09NSHW', accountType: 'LIABILITY', debit: 195000, credit: 0 },
      { id: 'l-6', accountCode: 'WALLET_USER_1111', accountType: 'LIABILITY', debit: 0, credit: 195000 },
    ],
  },
  {
    id: 'j-4',
    kind: 'POINTS_PURCHASE',
    matchCode: null,
    description: 'Chủ sân Cụm sân Phú Nhuận mua gói 100 điểm qua VietQR',
    postedAt: vnIsoAt(-10, 14, 0),
    lines: [
      { id: 'l-7', accountCode: 'PLATFORM_CASH', accountType: 'ASSET', debit: 200000, credit: 0 },
      { id: 'l-8', accountCode: 'REVENUE_POINTS', accountType: 'REVENUE', debit: 0, credit: 200000 },
    ],
  },
];

const initialBlogPosts: BlogPost[] = [
  {
    id: 'b-1',
    kind: 'FIELD',
    slug: 'review-cum-san-phu-nhuan',
    title: 'Review cụm sân Phú Nhuận: Mặt cỏ mới, đèn LED chuẩn và giá giờ vàng',
    metaDescription: 'Đánh giá chi tiết cụm sân bóng đá Phú Nhuận với 4 sân 5 & 7, giá khung giờ 18h-21h và cách cọc 15% qua VeloPitch.',
    excerpt: 'Tổng hợp bảng giá khung giờ 18:00 – 21:00, bãi giữ xe và hướng dẫn đặt cọc 15% trực tiếp qua VeloPitch.',
    bodyParagraphs: [
      'Cụm sân Phú Nhuận tại 128 Hoàng Văn Thụ vừa hoàn tất thay mới toàn bộ mặt cỏ nhân tạo cao su hạt mịn, mang lại độ bám tốt ngay cả khi sân ướt sau cơn mưa chiều TP.HCM.',
      'Khu vực có 2 sân 5 người (giá từ 550.000đ – 650.000đ/giờ) và 2 sân 7 người (850.000đ – 1.000.000đ/giờ). Dàn đèn LED 4 góc cao áp chống chói giúp anh em quan sát bóng bổng cực rõ.',
      'Khi bắt kèo qua VeloPitch, mỗi đội chỉ cần cọc 15% qua VietQR trong 15 phút để khóa slot chắc chắn. Nếu đối thủ không đến hoặc hủy sát giờ, tiền cọc được xử lý tự động và minh bạch về ví.',
    ],
    author: 'Ban biên tập VeloPitch',
    readMinutes: 4,
    views: 2480,
    coverImage: 'https://images.unsplash.com/photo-1575361204480-aadea25e6e68?auto=format&fit=crop&w=1000&q=80',
    fieldId: 'f-phunhuan',
    status: 'PUBLISHED',
    publishedAt: vnIsoAt(-1, 9, 0),
  },
  {
    id: 'b-2',
    kind: 'HOT_MATCHES',
    slug: 'top-6-keo-san-7-cuoi-tuan',
    title: 'Top 6 kèo sân 7 cuối tuần tại Thủ Đức và Quận 7 đang thiếu đối',
    metaDescription: 'Danh sách kèo bóng đá sân 7 giờ đẹp tối Thứ Bảy và Chủ Nhật tại Thủ Đức, Quận 7, Phú Nhuận trên VeloPitch.',
    excerpt: 'Các khung giờ đẹp tối Thứ Bảy và Chủ Nhật với mức chia 5-5, 6-4 rõ ràng, chốt kèo nhanh trong 15 phút.',
    bodyParagraphs: [
      'Cuối tuần này khu vực Thủ Đức, Phú Nhuận và Quận 7 đang có nhiều khung giờ vàng 19:00 – 20:00 mở kèo với trình độ từ Đá vui đến Khá.',
      'Các đội tạo kèo đã chọn sẵn tỷ lệ chia 5-5 hoặc 6-4 minh bạch. Bạn chỉ cần chọn kèo phù hợp, bấm Nhận kèo và quét VietQR cọc 15% là chốt lịch ngay lập tức.',
    ],
    author: 'Minh Hoàng',
    readMinutes: 3,
    views: 1920,
    coverImage: 'https://images.unsplash.com/photo-1518604666860-9ed391f76460?auto=format&fit=crop&w=1000&q=80',
    fieldId: null,
    status: 'PUBLISHED',
    publishedAt: vnIsoAt(-2, 10, 30),
  },
  {
    id: 'b-3',
    kind: 'PLATFORM',
    slug: 'quy-dinh-coc-15-va-hoan-tien-tu-dong',
    title: 'Quy định cọc 15% và cách hoàn tiền tự động khi đối thủ hủy kèo',
    metaDescription: 'Hiểu rõ cơ chế cọc 15%, mốc hủy trước 4 giờ, cửa sổ cọc 15 phút và quy trình báo vắng 20 phút tại VeloPitch.',
    excerpt: 'Giải thích chi tiết mốc hủy trước 4 giờ, cửa sổ 15 phút giữ chỗ và cơ chế bảo vệ đội có mặt đúng giờ.',
    bodyParagraphs: [
      'Nỗi lo lớn nhất của dân đá bóng phủi là nhận kèo xong đối thủ "bùng" phút chót khiến anh em mất tiền sân oan. VeloPitch giải quyết dứt điểm bằng cơ chế cọc 15% hai chiều.',
      'Ngay khi hai đội ghép kèo, hệ thống mở cửa sổ 15 phút để hai bên chuyển cọc qua VietQR hoặc Ví VeloPitch. Nếu quá 15 phút một đội chưa cọc, tiền của đội đã cọc sẽ hoàn 100% về ví ngay lập tức.',
      'Sau khi đã chốt kèo (CONFIRMED), mỗi đội vẫn có thể hủy miễn phí trước giờ bóng lăn ít nhất 4 giờ. Trong vòng 20 phút sau khi hết trận, chủ sân có quyền báo vắng nếu có đội không ra sân.',
    ],
    author: 'Hỗ trợ VeloPitch',
    readMinutes: 5,
    views: 1340,
    fieldId: null,
    status: 'PUBLISHED',
    publishedAt: vnIsoAt(-4, 8, 0),
  },
  {
    id: 'b-4',
    kind: 'PLATFORM',
    slug: 'giai-giao-huu-tan-binh',
    title: 'Giải giao hữu Tân Bình mở rộng tháng 11/2026',
    metaDescription: 'Tổng kết giải giao hữu sân 7 khu vực Tân Bình.',
    excerpt: 'Thông tin tổng hợp lịch thi đấu và kết quả giải giao hữu phong trào Tân Bình.',
    bodyParagraphs: ['Giải giao hữu đã khép lại thành công với 16 đội bóng phong trào tham dự.'],
    author: 'Ban biên tập VeloPitch',
    readMinutes: 2,
    views: 845,
    fieldId: 'f-tanbinh',
    status: 'UNPUBLISHED',
    publishedAt: vnIsoAt(-18, 12, 0),
  },
];

const initialAuditLogs: AuditLogEntry[] = [
  {
    id: 'au-1',
    actorEmail: 'admin@velopitch.vn',
    action: 'APPROVE_OWNER',
    entityType: 'OWNER_PROFILE',
    entityId: DEMO_USERS.OWNER.id,
    beforeState: { approvalStatus: 'PENDING' },
    afterState: { approvalStatus: 'APPROVED' },
    ip: '113.161.72.14',
    at: vnIsoAt(-88, 10, 0),
  },
  {
    id: 'au-2',
    actorEmail: 'admin@velopitch.vn',
    action: 'UPDATE_SETTING',
    entityType: 'SYSTEM_SETTING',
    entityId: 'penalty.owner_share_percent',
    beforeState: { value: '20' },
    afterState: { value: '0' },
    ip: '113.161.72.14',
    at: vnIsoAt(-2, 16, 40),
  },
  {
    id: 'au-3',
    actorEmail: 'admin@velopitch.vn',
    action: 'LOCK_USER',
    entityType: 'USER',
    entityId: '55555555-5555-5555-5555-555555555555',
    beforeState: { status: 'ACTIVE', consecutiveCancels: 2 },
    afterState: { status: 'LOCKED', consecutiveCancels: 3, lockedReason: 'Hủy kèo sát giờ đá lần thứ 3 liên tiếp' },
    ip: '113.161.72.14',
    at: vnIsoAt(-5, 21, 12),
  },
];

export interface MockState {
  users: UserSummary[];
  teams: Team[];
  fields: Field[];
  slots: Slot[];
  matches: Match[];
  wallet: WalletSummary;
  allWithdrawals: WithdrawalRequest[];
  notifications: AppNotification[];
  ownerPoints: OwnerPointsSummary;
  sheetConnection: SheetConnection;
  settlements: SettlementRecord[];
  mcpKeys: McpApiKey[];
  ownerApplications: OwnerProfileApplication[];
  settings: SystemSettingsMap;
  suspiciousPayments: SuspiciousPayment[];
  ledgerJournals: LedgerJournal[];
  blogPosts: BlogPost[];
  auditLogs: AuditLogEntry[];
}

function createInitialState(): MockState {
  return {
    users: structuredClone(initialUsers),
    teams: structuredClone(initialTeams),
    fields: structuredClone(initialFields),
    slots: buildInitialSlots(),
    matches: buildInitialMatches(),
    wallet: structuredClone(initialWallet),
    allWithdrawals: structuredClone(initialWithdrawals),
    notifications: structuredClone(initialNotifications),
    ownerPoints: structuredClone(initialOwnerPoints),
    sheetConnection: structuredClone(initialSheetConnection),
    settlements: structuredClone(initialSettlements),
    mcpKeys: structuredClone(initialMcpKeys),
    ownerApplications: structuredClone(initialOwnerApplications),
    settings: structuredClone(initialSettings),
    suspiciousPayments: structuredClone(initialSuspiciousPayments),
    ledgerJournals: structuredClone(initialLedgerJournals),
    blogPosts: structuredClone(initialBlogPosts),
    auditLogs: structuredClone(initialAuditLogs),
  };
}

let state: MockState = createInitialState();

export function getMockState(): MockState {
  return state;
}

export function resetMockState(): void {
  state = createInitialState();
}

export function generateMatchCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = 'VP';
  for (let i = 0; i < 6; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

export function appendAuditLog(entry: Omit<AuditLogEntry, 'id' | 'at' | 'ip'>): void {
  state.auditLogs.unshift({
    ...entry,
    id: `au-${Date.now()}`,
    ip: '127.0.0.1',
    at: new Date().toISOString(),
  });
}

export function createSlotMatchHelper(params: {
  slot: Slot;
  createdByUserId: string;
  createdByType: 'PLAYER' | 'OWNER';
  team?: Team | null;
  splitA: number;
  splitB: number;
  note?: string;
}): Match {
  const depositPercent = Number(state.settings['deposit.percent'] || 15);
  const breakdown = calculatePriceBreakdown(params.slot.price, params.splitA, params.splitB, depositPercent);
  const code = generateMatchCode();
  const openExpiresAt = new Date(new Date(params.slot.startAt).getTime() - 4 * 60 * 60 * 1000).toISOString();
  const field = state.fields.find((f) => f.id === params.slot.fieldId);

  const match: Match = {
    id: `m-${Date.now()}`,
    code,
    slotId: params.slot.id,
    fieldId: params.slot.fieldId,
    fieldName: params.slot.fieldName,
    fieldAddress: field?.address ?? `${params.slot.district}, TP.HCM`,
    district: params.slot.district,
    pitchId: params.slot.pitchId,
    pitchName: params.slot.pitchName,
    pitchType: params.slot.pitchType,
    startAt: params.slot.startAt,
    endAt: params.slot.endAt,
    createdByUserId: params.createdByUserId,
    createdByType: params.createdByType,
    teamA: params.team
      ? {
          id: params.team.id,
          name: params.team.name,
          level: params.team.level,
          district: params.team.district,
          ownerUserId: params.team.ownerUserId,
          captainName: params.team.captainName ?? 'Đội trưởng',
          captainPhone: params.team.captainPhone ?? '0908 456 789',
        }
      : null,
    teamB: null,
    splitA: params.splitA,
    splitB: params.splitB,
    totalPrice: params.slot.price,
    depositEach: breakdown.depositEach,
    status: 'OPEN',
    note: params.note,
    openExpiresAt,
    serverTime: new Date().toISOString(),
  };

  state.matches.unshift(match);
  params.slot.matchId = match.id;
  params.slot.matchCode = match.code;
  params.slot.matchLabel =
    params.createdByType === 'OWNER'
      ? `Chủ sân đăng · ${code}`
      : `${params.team?.name ?? 'Đội A'} · Tìm đối`;

  if (params.createdByType === 'OWNER') {
    const perMatch = Number(state.settings['points.per_match'] || 10);
    const fromFree = Math.min(state.ownerPoints.freePoints, perMatch);
    const fromPaid = perMatch - fromFree;
    state.ownerPoints.freePoints -= fromFree;
    state.ownerPoints.paidPoints -= fromPaid;
    state.ownerPoints.reservedPoints += perMatch;
    state.ownerPoints.availablePoints = state.ownerPoints.freePoints + state.ownerPoints.paidPoints;
    state.ownerPoints.transactions.unshift({
      id: `ptx-${Date.now()}`,
      type: 'RESERVE',
      points: -perMatch,
      fromFree: -fromFree,
      fromPaid: -fromPaid,
      matchCode: code,
      note: `Tạm giữ điểm đăng kèo từ slot trống ${code}`,
      createdAt: new Date().toISOString(),
    });
  }

  return match;
}

export function createManualSlotHelper(params: {
  fieldId: string;
  pitchId: string;
  startAt: string;
  endAt: string;
  price: number;
}): Slot {
  const field = state.fields.find((f) => f.id === params.fieldId);
  const pitch = field?.pitches.find((p) => p.id === params.pitchId);
  const slot: Slot = {
    id: `slot-man-${Date.now()}`,
    fieldId: params.fieldId,
    fieldName: field?.name ?? 'Cụm sân',
    district: field?.district ?? 'Phú Nhuận',
    pitchId: params.pitchId,
    pitchName: pitch?.name ?? 'Sân 1',
    pitchType: (pitch?.pitchType ?? 'S7') as PitchType,
    startAt: params.startAt,
    endAt: params.endAt,
    price: params.price,
    status: 'OPEN',
    source: 'MANUAL',
  };
  state.slots.push(slot);
  return slot;
}
