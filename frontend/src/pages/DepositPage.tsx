import { useEffect } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  Lock,
  ShieldCheck,
  Wallet,
} from 'lucide-react';
import { API_BASE_URL, extractApiErrorMessage, getAccessToken } from '../lib/api';
import {
  fetchDepositQrApi,
  fetchMatchByCodeApi,
  fetchWalletApi,
  payDepositWithWalletApi,
} from '../lib/services';
import {
  canPayWithWallet,
  formatDateVn,
  formatPitchType,
  formatTimeRangeVn,
  formatVnd,
} from '../lib/format';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { MatchStatusBadge } from '../components/common/StatusBadge';
import { CountdownTimer, CountdownVariant } from '../components/common/CountdownTimer';
import { VietQrCode } from '../components/common/VietQrCode';
import { DepositStatus, MatchStatus } from '../types/domain';

export default function DepositPage() {
  const { code = '' } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const { showToast } = useToast();

  // Poll every 5 seconds alongside live SSE stream
  const { data: match, isLoading } = useQuery({
    queryKey: ['match', code],
    queryFn: () => fetchMatchByCodeApi(code),
    refetchInterval: 5000,
  });

  // Fetch dynamic PayOS VietQR payload from backend
  const {
    data: qrInfo,
    isLoading: loadingQr,
    error: qrError,
  } = useQuery({
    queryKey: ['deposit-qr', code],
    queryFn: () => fetchDepositQrApi(code),
    enabled: Boolean(match?.status === MatchStatus.MATCHED && user),
    retry: false,
  });

  // Realtime SSE stream for instant opponent deposit / match confirmation updates
  useEffect(() => {
    if (!code || !user) return;
    const token = getAccessToken();
    if (!token) return;

    const es = new EventSource(
      `${API_BASE_URL}/matches/${encodeURIComponent(code)}/stream?token=${encodeURIComponent(token)}`,
    );
    const refresh = () => {
      queryClient.invalidateQueries({ queryKey: ['match', code] });
      queryClient.invalidateQueries({ queryKey: ['wallet'] });
    };
    es.addEventListener('deposit_paid', () => {
      refresh();
      showToast('Cập nhật realtime: Đối thủ vừa thanh toán tiền cọc!', 'info');
    });
    es.addEventListener('match_confirmed', () => {
      refresh();
      showToast('Chốt kèo thành công! Hai đội đã cọc đủ 15%.');
    });
    es.addEventListener('match_expired', () => {
      refresh();
      showToast('Kèo đã hết hạn 15 phút. Tiền cọc (nếu có) đã tự động hoàn về ví.', 'warning');
    });
    return () => es.close();
  }, [code, user, queryClient, showToast]);

  const { data: wallet } = useQuery({
    queryKey: ['wallet'],
    queryFn: fetchWalletApi,
    enabled: Boolean(user),
  });

  const payWalletMutation = useMutation({
    mutationFn: () => payDepositWithWalletApi(code),
    onSuccess: (updated) => {
      queryClient.invalidateQueries({ queryKey: ['match', code] });
      queryClient.invalidateQueries({ queryKey: ['wallet'] });
      queryClient.invalidateQueries({ queryKey: ['my-matches'] });
      if (updated.status === MatchStatus.CONFIRMED) {
        showToast('Cả hai đội đã cọc đủ! Kèo đã được chốt thành công.');
        navigate(`/keo/${updated.code}`);
      } else {
        showToast('Đã ghi nhận tiền cọc của đội bạn! Đang chờ đối thủ hoàn tất.');
      }
    },
    onError: (err: unknown) =>
      showToast(extractApiErrorMessage(err, 'Thanh toán cọc bằng ví thất bại.'), 'error'),
  });

  if (!user) {
    return (
      <div className="max-w-md mx-auto bg-white rounded-xl border border-slate-200 p-8 text-center space-y-3">
        <p className="font-bold text-slate-900">Vui lòng đăng nhập để thanh toán cọc</p>
        <p className="text-sm text-slate-600">Chỉ thành viên tham gia kèo mới có thể xem mã VietQR đặt cọc.</p>
        <Link
          to="/dang-nhap"
          className="inline-flex px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold"
        >
          Đi tới Đăng nhập
        </Link>
      </div>
    );
  }

  if (isLoading) {
    return <div className="max-w-md mx-auto h-96 rounded-xl bg-white border border-slate-200 animate-pulse" />;
  }

  if (!match) {
    return (
      <div className="max-w-md mx-auto bg-white rounded-xl border border-slate-200 p-8 text-center space-y-3">
        <p className="font-bold text-slate-900">Không tìm thấy kèo #{code}</p>
        <Link to="/keo" className="inline-flex px-4 py-2 rounded-lg bg-emerald-600 text-white text-sm font-semibold">
          Về danh sách kèo
        </Link>
      </div>
    );
  }

  const isTeamA = match.teamA?.ownerUserId === user.id;
  const myDeposit = isTeamA ? match.depositA : match.depositB;
  const opponentDeposit = isTeamA ? match.depositB : match.depositA;
  const opponentName = isTeamA ? match.teamB?.name ?? 'Đối thủ' : match.teamA?.name ?? 'Đối thủ';

  const myPaid = myDeposit?.status === DepositStatus.PAID || match.status === MatchStatus.CONFIRMED;
  const opponentPaid = opponentDeposit?.status === DepositStatus.PAID || match.status === MatchStatus.CONFIRMED;
  const transferNote = qrInfo?.transferNote ?? myDeposit?.transferNote ?? `KEO ${match.code} ${isTeamA ? 'A' : 'B'}`;

  const walletBalance = wallet?.balance ?? 0;
  // Business rule Section 7: Hide "Trả bằng ví" button when walletBalance < depositAmount
  const showWalletPayButton =
    !myPaid && match.status === MatchStatus.MATCHED && canPayWithWallet(walletBalance, match.depositEach);

  let walletActionContent;
  if (showWalletPayButton) {
    walletActionContent = (
      <button
        type="button"
        disabled={payWalletMutation.isPending}
        onClick={() => payWalletMutation.mutate()}
        className="w-full rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white py-2.5 text-sm font-bold transition-colors"
      >
        {payWalletMutation.isPending
          ? 'Đang trừ ví...'
          : `Trả ${formatVnd(match.depositEach)} bằng ví`}
      </button>
    );
  } else if (myPaid) {
    walletActionContent = (
      <div className="flex items-center gap-2 text-xs font-semibold text-emerald-700 bg-emerald-50 rounded-lg p-2.5">
        <ShieldCheck className="w-4 h-4 shrink-0" />
        <span>Đội của bạn đã hoàn tất tiền cọc cho trận đấu này.</span>
      </div>
    );
  } else {
    walletActionContent = (
      <p className="text-xs text-slate-500">
        Số dư ví hiện tại ({formatVnd(walletBalance)}) nhỏ hơn số tiền cọc ({formatVnd(match.depositEach)}). Vui lòng quét mã VietQR ở trên.
      </p>
    );
  }

  async function handleCopyNote() {
    try {
      await navigator.clipboard.writeText(transferNote);
      showToast(`Đã sao chép nội dung "${transferNote}"`);
    } catch {
      showToast('Không thể tự động sao chép, vui lòng bôi đen và copy thủ công.', 'warning');
    }
  }

  const qrPayload = loadingQr ? null : qrInfo?.qrPayload;

  return (
    <div className="max-w-md mx-auto space-y-4">
      {/* Contextual Payment Header */}
      <header className="bg-white rounded-xl border border-slate-200 px-4 py-3 flex items-center justify-between gap-2 shadow-sm">
        <div className="flex items-center gap-2.5">
          <Link
            to={`/keo/${match.code}`}
            aria-label="Quay lại chi tiết kèo"
            className="w-9 h-9 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 inline-flex items-center justify-center text-slate-700"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <div>
            <h1 className="font-bold text-sm sm:text-base text-slate-900 leading-tight">
              Thanh toán tiền cọc
            </h1>
            <p className="font-mono text-xs font-semibold text-slate-500 tabular-nums">
              Mã kèo: {match.code}
            </p>
          </div>
        </div>
        <MatchStatusBadge status={match.status} />
      </header>

      {/* Top 15-Minute Countdown Warning Banner (Amber) */}
      {match.status === MatchStatus.MATCHED && match.payDeadlineAt && (
        <section className="bg-amber-50 border border-amber-300 rounded-xl p-4 flex items-start gap-3">
          <Clock className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <CountdownTimer
                targetAt={match.payDeadlineAt}
                serverTime={qrInfo?.serverTime ?? match.serverTime}
                prefix="Còn lại"
                suffix="để hoàn tất cọc"
                variant={CountdownVariant.WARNING}
                showIcon={false}
                className="!bg-transparent !border-0 !p-0 !text-base !text-amber-900"
              />
            </div>
            <p className="text-xs text-amber-900/90 leading-relaxed">
              Quá 15 phút chưa đủ 2 đội cọc, tiền sẽ tự động hoàn về ví.
            </p>
          </div>
        </section>
      )}

      {match.status === MatchStatus.CONFIRMED && (
        <section className="bg-blue-50 border border-blue-200 rounded-xl p-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-blue-900">
            <CheckCircle2 className="w-5 h-5 text-blue-600 shrink-0" />
            <p className="text-sm font-bold">Hai đội đã cọc đủ – Kèo đã chốt!</p>
          </div>
          <Link
            to={`/keo/${match.code}`}
            className="text-xs font-bold text-blue-700 hover:underline shrink-0"
          >
            Xem SĐT đối thủ →
          </Link>
        </section>
      )}

      {/* Opponent Realtime Status Bar */}
      <section className="grid grid-cols-2 gap-2.5">
        <div
          className={`rounded-xl border p-3.5 ${
            myPaid
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-amber-50 border-amber-200 text-amber-900'
          }`}
        >
          <p className="text-[11px] font-semibold opacity-80">Đội của bạn</p>
          <p className="text-sm font-bold mt-0.5 flex items-center gap-1">
            <span>{myPaid ? 'Đã cọc' : 'Chưa cọc'}</span>
            {myPaid && <CheckCircle2 className="w-4 h-4 text-emerald-600" />}
          </p>
        </div>

        <div
          className={`rounded-xl border p-3.5 ${
            opponentPaid
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-amber-50 border-amber-200 text-amber-900'
          }`}
        >
          <p className="text-[11px] font-semibold opacity-80 truncate">
            Đối thủ ({opponentName})
          </p>
          <p className="text-sm font-bold mt-0.5 flex items-center gap-1">
            <span>{opponentPaid ? 'Đã cọc' : 'Chưa cọc'}</span>
            {opponentPaid && <CheckCircle2 className="w-4 h-4 text-emerald-600" />}
          </p>
        </div>
      </section>

      {/* Center VietQR Card */}
      <section className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5 shadow-sm space-y-4">
        <div className="border-b border-slate-100 pb-3">
          <p className="font-bold text-sm sm:text-base text-slate-900">
            {match.fieldName} · {match.pitchName} ({formatPitchType(match.pitchType)})
          </p>
          <p className="text-xs text-slate-600 mt-0.5 tabular-nums">
            {formatDateVn(match.startAt)} · {formatTimeRangeVn(match.startAt, match.endAt)} · Chia {match.splitA}-{match.splitB}
          </p>
        </div>

        {/* Real Dynamic PayOS VietQR Code */}
        {!myPaid && match.status === MatchStatus.MATCHED && (
          <div className="flex flex-col items-center gap-2.5 py-1">
            {qrError ? (
              <div className="w-full rounded-lg bg-red-50 border border-red-200 p-3 text-xs text-red-800 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                <span>{extractApiErrorMessage(qrError, 'Không tạo được mã VietQR từ cổng thanh toán.')}</span>
              </div>
            ) : (
              <>
                <VietQrCode
                  payload={qrPayload}
                  codeLabel={qrInfo?.gatewayOrderCode ?? match.code}
                />
                <p className="text-xs text-slate-500">Mở ứng dụng ngân hàng bất kỳ để quét mã VietQR</p>
                {qrInfo?.checkoutUrl?.startsWith('https://') && (
                  <a
                    href={qrInfo.checkoutUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700 hover:underline"
                  >
                    <span>Mở cổng thanh toán PayOS</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}
              </>
            )}
          </div>
        )}

        {/* Exact Amount Row */}
        <div className="bg-slate-50 border border-slate-200 rounded-lg px-3.5 py-3 flex items-center justify-between gap-2">
          <span className="text-xs sm:text-sm font-semibold text-slate-600">Số tiền cọc (15%)</span>
          <span className="text-xl font-extrabold text-emerald-600 tabular-nums">
            {formatVnd(match.depositEach)}
          </span>
        </div>

        {/* Transfer Note Row + Copy */}
        <div className="bg-slate-50 border border-slate-200 rounded-lg px-3.5 py-3 space-y-2">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-slate-600">Nội dung chuyển khoản</span>
            <span className="inline-flex items-center gap-1 font-bold text-red-600">
              <Lock className="w-3 h-3" /> Không sửa nội dung
            </span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-base font-bold text-slate-900 tabular-nums">
              {transferNote}
            </span>
            <button
              type="button"
              onClick={handleCopyNote}
              className="inline-flex items-center gap-1.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-200 px-3 py-1.5 text-xs font-bold text-slate-800 shrink-0"
            >
              <Copy className="w-3.5 h-3.5" />
              <span>Sao chép</span>
            </button>
          </div>
        </div>
      </section>

      {/* Secondary Wallet Payment Card */}
      <section className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5 shadow-sm space-y-3">
        <div className="flex items-center gap-2">
          <Wallet className="w-5 h-5 text-emerald-600" />
          <h2 className="font-bold text-sm sm:text-base text-slate-900">
            Thanh toán nhanh bằng Ví VeloPitch
          </h2>
        </div>

        <div className="flex items-center justify-between text-sm">
          <span className="text-slate-600">Số dư hiện có</span>
          <span className="font-bold text-slate-900 tabular-nums">{formatVnd(walletBalance)}</span>
        </div>

        {walletActionContent}
      </section>

      {/* Footer Hint */}
      <p className="text-center text-xs text-slate-500 px-3 pb-2 leading-relaxed">
        Đã chuyển khoản? Hệ thống tự xác nhận qua PayOS webhook trong tối đa 60 giây, vui lòng không chuyển lại.
      </p>
    </div>
  );
}
