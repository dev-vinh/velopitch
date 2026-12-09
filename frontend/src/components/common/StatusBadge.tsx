import type {
  ApprovalStatus,
  BlogStatus,
  MatchStatus,
  PaymentRequestStatus,
  PitchType,
  SlotStatus,
  WithdrawalStatus,
} from '../../types/domain';
import { formatPitchType } from '../../lib/format';

const MATCH_STATUS_META: Record<MatchStatus, { label: string; className: string }> = {
  OPEN: { label: 'Đang tìm đối', className: 'bg-emerald-100 text-emerald-800' },
  MATCHED: { label: 'Chờ cọc', className: 'bg-amber-100 text-amber-800' },
  CONFIRMED: { label: 'Đã chốt kèo', className: 'bg-blue-100 text-blue-800' },
  COMPLETED: { label: 'Đã đá xong', className: 'bg-slate-200 text-slate-700' },
  NO_SHOW: { label: 'Có đội vắng mặt', className: 'bg-red-100 text-red-800' },
  CANCELLED: { label: 'Đã hủy', className: 'bg-slate-300 text-slate-800' },
  EXPIRED: { label: 'Hết hạn', className: 'bg-slate-100 text-slate-500' },
};

export function MatchStatusBadge({ status }: { status: MatchStatus }) {
  const meta = MATCH_STATUS_META[status];
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold whitespace-nowrap ${meta.className}`}
    >
      {meta.label}
    </span>
  );
}

export function OwnerPostedBadge() {
  return (
    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-indigo-100 text-indigo-800 whitespace-nowrap">
      Chủ sân đăng
    </span>
  );
}

export function PitchTypeBadge({ type }: { type: PitchType }) {
  return (
    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-slate-100 text-slate-800 border border-slate-200 whitespace-nowrap">
      {formatPitchType(type)}
    </span>
  );
}

const SLOT_STATUS_META: Record<SlotStatus, { label: string; className: string }> = {
  OPEN: { label: 'Trống', className: 'bg-emerald-100 text-emerald-800' },
  HELD: { label: 'Giữ chỗ', className: 'bg-amber-100 text-amber-800' },
  CONFIRMED: { label: 'Đã xác nhận', className: 'bg-blue-100 text-blue-800' },
  CLOSED: { label: 'Đóng', className: 'bg-slate-200 text-slate-600' },
};

export function SlotStatusBadge({ status }: { status: SlotStatus }) {
  const meta = SLOT_STATUS_META[status];
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold whitespace-nowrap ${meta.className}`}
    >
      {meta.label}
    </span>
  );
}

export function ApprovalStatusBadge({ status }: { status: ApprovalStatus }) {
  const map: Record<ApprovalStatus, { label: string; className: string }> = {
    PENDING: { label: 'Chờ duyệt', className: 'bg-amber-100 text-amber-800' },
    APPROVED: { label: 'Đã duyệt', className: 'bg-emerald-100 text-emerald-800' },
    REJECTED: { label: 'Từ chối', className: 'bg-red-100 text-red-800' },
  };
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold ${map[status].className}`}>
      {map[status].label}
    </span>
  );
}

export function WithdrawalStatusBadge({ status }: { status: WithdrawalStatus }) {
  const map: Record<WithdrawalStatus, { label: string; className: string }> = {
    REQUESTED: { label: 'Chờ chuyển', className: 'bg-amber-100 text-amber-800' },
    PAID: { label: 'Đã chuyển', className: 'bg-emerald-100 text-emerald-800' },
    REJECTED: { label: 'Từ chối', className: 'bg-red-100 text-red-800' },
  };
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold ${map[status].className}`}>
      {map[status].label}
    </span>
  );
}

export function PaymentStatusBadge({ status }: { status: PaymentRequestStatus }) {
  const map: Record<PaymentRequestStatus, { label: string; className: string }> = {
    PENDING: { label: 'Đang chờ', className: 'bg-amber-100 text-amber-800' },
    PAID: { label: 'Đã đối soát', className: 'bg-emerald-100 text-emerald-800' },
    EXPIRED: { label: 'Hết hạn', className: 'bg-slate-100 text-slate-600' },
    FAILED: { label: 'Từ chối / Lỗi', className: 'bg-slate-200 text-slate-700' },
    SUSPICIOUS: { label: 'Nghi vấn', className: 'bg-red-100 text-red-800' },
  };
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold ${map[status].className}`}>
      {map[status].label}
    </span>
  );
}

export function BlogStatusBadge({ status }: { status: BlogStatus }) {
  return status === 'PUBLISHED' ? (
    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800">
      Đang hiển thị
    </span>
  ) : (
    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-slate-200 text-slate-600">
      Đã gỡ
    </span>
  );
}
