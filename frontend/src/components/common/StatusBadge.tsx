import {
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
  [MatchStatus.OPEN]: { label: 'Đang tìm đối', className: 'bg-emerald-100 text-emerald-800' },
  [MatchStatus.MATCHED]: { label: 'Chờ cọc', className: 'bg-amber-100 text-amber-800' },
  [MatchStatus.CONFIRMED]: { label: 'Đã chốt kèo', className: 'bg-blue-100 text-blue-800' },
  [MatchStatus.COMPLETED]: { label: 'Đã đá xong', className: 'bg-slate-200 text-slate-700' },
  [MatchStatus.NO_SHOW]: { label: 'Có đội vắng mặt', className: 'bg-red-100 text-red-800' },
  [MatchStatus.CANCELLED]: { label: 'Đã hủy', className: 'bg-slate-300 text-slate-800' },
  [MatchStatus.EXPIRED]: { label: 'Hết hạn', className: 'bg-slate-100 text-slate-500' },
};

export function MatchStatusBadge({ status }: Readonly<{ status: MatchStatus }>) {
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

export function PitchTypeBadge({ type }: Readonly<{ type: PitchType }>) {
  return (
    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-slate-100 text-slate-800 border border-slate-200 whitespace-nowrap">
      {formatPitchType(type)}
    </span>
  );
}

const SLOT_STATUS_META: Record<SlotStatus, { label: string; className: string }> = {
  [SlotStatus.OPEN]: { label: 'Trống', className: 'bg-emerald-100 text-emerald-800' },
  [SlotStatus.HELD]: { label: 'Giữ chỗ', className: 'bg-amber-100 text-amber-800' },
  [SlotStatus.CONFIRMED]: { label: 'Đã xác nhận', className: 'bg-blue-100 text-blue-800' },
  [SlotStatus.CLOSED]: { label: 'Đóng', className: 'bg-slate-200 text-slate-600' },
};

export function SlotStatusBadge({ status }: Readonly<{ status: SlotStatus }>) {
  const meta = SLOT_STATUS_META[status];
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold whitespace-nowrap ${meta.className}`}
    >
      {meta.label}
    </span>
  );
}

const APPROVAL_STATUS_META: Record<ApprovalStatus, { label: string; className: string }> = {
  [ApprovalStatus.PENDING]: { label: 'Chờ duyệt', className: 'bg-amber-100 text-amber-800' },
  [ApprovalStatus.APPROVED]: { label: 'Đã duyệt', className: 'bg-emerald-100 text-emerald-800' },
  [ApprovalStatus.REJECTED]: { label: 'Từ chối', className: 'bg-red-100 text-red-800' },
};

export function ApprovalStatusBadge({ status }: Readonly<{ status: ApprovalStatus }>) {
  const meta = APPROVAL_STATUS_META[status];
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold ${meta.className}`}>
      {meta.label}
    </span>
  );
}

const WITHDRAWAL_STATUS_META: Record<WithdrawalStatus, { label: string; className: string }> = {
  [WithdrawalStatus.REQUESTED]: { label: 'Chờ chuyển', className: 'bg-amber-100 text-amber-800' },
  [WithdrawalStatus.PAID]: { label: 'Đã chuyển', className: 'bg-emerald-100 text-emerald-800' },
  [WithdrawalStatus.REJECTED]: { label: 'Từ chối', className: 'bg-red-100 text-red-800' },
};

export function WithdrawalStatusBadge({ status }: Readonly<{ status: WithdrawalStatus }>) {
  const meta = WITHDRAWAL_STATUS_META[status];
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold ${meta.className}`}>
      {meta.label}
    </span>
  );
}

const PAYMENT_STATUS_META: Record<PaymentRequestStatus, { label: string; className: string }> = {
  [PaymentRequestStatus.PENDING]: { label: 'Đang chờ', className: 'bg-amber-100 text-amber-800' },
  [PaymentRequestStatus.PAID]: { label: 'Đã đối soát', className: 'bg-emerald-100 text-emerald-800' },
  [PaymentRequestStatus.EXPIRED]: { label: 'Hết hạn', className: 'bg-slate-100 text-slate-600' },
  [PaymentRequestStatus.FAILED]: { label: 'Từ chối / Lỗi', className: 'bg-slate-200 text-slate-700' },
  [PaymentRequestStatus.SUSPICIOUS]: { label: 'Nghi vấn', className: 'bg-red-100 text-red-800' },
};

export function PaymentStatusBadge({ status }: Readonly<{ status: PaymentRequestStatus }>) {
  const meta = PAYMENT_STATUS_META[status];
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold ${meta.className}`}>
      {meta.label}
    </span>
  );
}

const BLOG_STATUS_META: Record<BlogStatus, { label: string; className: string }> = {
  [BlogStatus.PUBLISHED]: { label: 'Đang hiển thị', className: 'bg-emerald-100 text-emerald-800' },
  [BlogStatus.UNPUBLISHED]: { label: 'Đã gỡ', className: 'bg-slate-200 text-slate-600' },
};

export function BlogStatusBadge({ status }: Readonly<{ status: BlogStatus }>) {
  const meta = BLOG_STATUS_META[status];
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold ${meta.className}`}>
      {meta.label}
    </span>
  );
}
