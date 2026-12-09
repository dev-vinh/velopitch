import { useEffect } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  Copy,
  Lock,
  ShieldCheck,
  Wallet,
} from 'lucide-react';
import {
  fetchDepositQrApi,
  fetchMatchByCodeApi,
  fetchWalletApi,
  payDepositApi,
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
import { CountdownTimer } from '../components/common/CountdownTimer';

/** Crisp deterministic VietQR SVG placeholder representing PayOS VietQR */
function VietQrGraphic({ code }: { code: string }) {
  return (
    <div className="w-52 h-52 rounded-xl border-2 border-slate-200 bg-white p-3 flex flex-col items-center justify-between shadow-inner">
      <div className="w-full flex items-center justify-between text-[10px] font-bold">
        <span className="text-emerald-700 tracking-wide">VietQR</span>
        <span className="text-slate-400 font-mono">{code}</span>
      </div>
      <svg viewBox="0 0 120 120" className="w-36 h-36 text-slate-900" aria-label={`Mã VietQR cho kèo ${code}`}>
        {/* Corner Finder Patterns */}
        <rect x="6" y="6" width="30" height="30" rx="3" fill="none" stroke="currentColor" strokeWidth="5" />
        <rect x="14" y="14" width="14" height="14" rx="1.5" fill="currentColor" />
        <rect x="84" y="6" width="30" height="30" rx="3" fill="none" stroke="currentColor" strokeWidth="5" />
        <rect x="92" y="14" width="14" height="14" rx="1.5" fill="currentColor" />
        <rect x="6" y="84" width="30" height="30" rx="3" fill="none" stroke="currentColor" strokeWidth="5" />
        <rect x="14" y="92" width="14" height="14" rx="1.5" fill="currentColor" />
        {/* Data Modules */}
        <rect x="44" y="8" width="6" height="6" fill="currentColor" />
        <rect x="56" y="8" width="12" height="6" fill="currentColor" />
        <rect x="44" y="20" width="12" height="6" fill="currentColor" />
        <rect x="64" y="20" width="10" height="6" fill="currentColor" />
        <rect x="44" y="32" width="6" height="10" fill="currentColor" />
        <rect x="56" y="32" width="18" height="6" fill="currentColor" />
        <rect x="8" y="46" width="12" height="6" fill="currentColor" />
        <rect x="26" y="46" width="10" height="12" fill="currentColor" />
        <rect x="44" y="46" width="32" height="28" rx="4" fill="#ECFDF5" stroke="#059669" strokeWidth="2.5" />
        <text x="60" y="64" textAnchor="middle" fontSize="11" fontWeight="800" fill="#059669">
          VP
        </text>
        <rect x="84" y="46" width="10" height="12" fill="currentColor" />
        <rect x="100" y="46" width="14" height="6" fill="currentColor" />
        <rect x="8" y="60" width="10" height="14" fill="currentColor" />
        <rect x="24" y="66" width="14" height="8" fill="currentColor" />
        <rect x="84" y="66" width="18" height="8" fill="currentColor" />
        <rect x="106" y="60" width="8" height="14" fill="currentColor" />
        <rect x="44" y="82" width="14" height="8" fill="currentColor" />
        <rect x="64" y="82" width="12" height="14" fill="currentColor" />
        <rect x="84" y="84" width="12" height="10" fill="currentColor" />
        <rect x="102" y="84" width="12" height="12" fill="currentColor" />
        <rect x="44" y="96" width="10" height="16" fill="currentColor" />
        <rect x="60" y="102" width="16" height="10" fill="currentColor" />
        <rect x="84" y="100" width="14" height="12" fill="currentColor" />
        <rect x="104" y="102" width="10" height="10" fill="currentColor" />
      </svg>
      <span className="text-[11px] font-bold text-emerald-700">PayOS · VeloPitch Escrow</span>
    </div>
  );
}

export default function DepositPage() {
  const { code = '' } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user, isDemoMode } = useAuth();
  const { showToast } = useToast();

  // Poll every 5 seconds as fallback alongside live SSE stream
  const { data: match, isLoading } = useQuery({
    queryKey: ['match', code],
    queryFn: () => fetchMatchByCodeApi(code),
    refetchInterval: 5000,
  });

  // Fetch dynamic PayOS VietQR payload from backend when authenticated (non-demo)
  const { data: qrInfo } = useQuery({
    queryKey: ['deposit-qr', code],
    queryFn: () => fetchDepositQrApi(code),
    enabled: Boolean(match && match.status === 'MATCHED' && user && !isDemoMode),
    retry: false,
  });

  // Realtime SSE stream for instant opponent deposit / match confirmation updates
  useEffect(() => {
    if (!code || isDemoMode) return;
    const token = localStorage.getItem('accessToken');
    if (!token || token.startsWith('demo-')) return;

    const es = new EventSource(`/api/v1/matches/${encodeURIComponent(code)}/stream?token=${encodeURIComponent(token)}`);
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
  }, [code, isDemoMode, queryClient, showToast]);

  const { data: wallet } = useQuery({
    queryKey: ['wallet'],
    queryFn: fetchWalletApi,
  });

  const payMutation = useMutation({
    mutationFn: (method: 'WALLET' | 'QR') => payDepositApi(code, method, user?.id),
    onSuccess: (updated) => {
      queryClient.invalidateQueries({ queryKey: ['match', code] });
      queryClient.invalidateQueries({ queryKey: ['wallet'] });
      queryClient.invalidateQueries({ queryKey: ['my-matches'] });
      if (updated.status === 'CONFIRMED') {
        showToast('Cả hai đội đã cọc đủ! Kèo đã được chốt thành công.');
        navigate(`/keo/${updated.code}`);
      } else {
        showToast('Đã ghi nhận tiền cọc của đội bạn! Đang chờ đối thủ hoàn tất.');
      }
    },
    onError: (err: Error) => showToast(err.message || 'Thanh toán cọc thất bại.', 'error'),
  });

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

  const isTeamA = !user || match.teamA?.ownerUserId === user.id;
  const myDeposit = isTeamA ? match.depositA : match.depositB;
  const opponentDeposit = isTeamA ? match.depositB : match.depositA;
  const opponentName = isTeamA ? match.teamB?.name ?? 'Đối thủ' : match.teamA?.name ?? 'Đối thủ';

  const myPaid = myDeposit?.status === 'PAID' || match.status === 'CONFIRMED';
  const opponentPaid = opponentDeposit?.status === 'PAID' || match.status === 'CONFIRMED';
  const transferNote = qrInfo?.transferNote ?? myDeposit?.transferNote ?? `KEO ${match.code} ${isTeamA ? 'A' : 'B'}`;

  const walletBalance = wallet?.balance ?? 0;
  // Business rule Section 7: Hide "Trả bằng ví" button when walletBalance < depositAmount
  const showWalletPayButton = !myPaid && canPayWithWallet(walletBalance, match.depositEach);

  async function handleCopyNote() {
    try {
      await navigator.clipboard.writeText(transferNote);
      showToast(`Đã sao chép nội dung "${transferNote}"`);
    } catch {
      showToast('Không thể tự động sao chép, vui lòng bôi đen và copy thủ công.', 'warning');
    }
  }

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
      {match.status === 'MATCHED' && match.payDeadlineAt && (
        <section className="bg-amber-50 border border-amber-300 rounded-xl p-4 flex items-start gap-3">
          <Clock className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <CountdownTimer
                targetAt={match.payDeadlineAt}
                serverTime={match.serverTime}
                prefix="Còn lại"
                suffix="để hoàn tất cọc"
                variant="warning"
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

      {match.status === 'CONFIRMED' && (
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

        {/* VietQR Code */}
        <div className="flex flex-col items-center gap-2 py-1">
          <VietQrGraphic code={match.code} />
          <p className="text-xs text-slate-500">Mở ứng dụng ngân hàng bất kỳ để quét mã VietQR</p>
        </div>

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

        {!myPaid && isDemoMode && (
          <button
            type="button"
            disabled={payMutation.isPending}
            onClick={() => payMutation.mutate('QR')}
            className="w-full rounded-lg border border-dashed border-emerald-400 bg-emerald-50/70 hover:bg-emerald-50 text-emerald-800 py-2 text-xs font-bold transition-colors"
          >
            {payMutation.isPending ? 'Đang xác nhận...' : '⚡ Mô phỏng đã chuyển VietQR thành công (Demo)'}
          </button>
        )}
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

        {showWalletPayButton ? (
          <button
            type="button"
            disabled={payMutation.isPending}
            onClick={() => payMutation.mutate('WALLET')}
            className="w-full rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white py-2.5 text-sm font-bold transition-colors"
          >
            {payMutation.isPending
              ? 'Đang trừ ví...'
              : `Trả ${formatVnd(match.depositEach)} bằng ví`}
          </button>
        ) : myPaid ? (
          <div className="flex items-center gap-2 text-xs font-semibold text-emerald-700 bg-emerald-50 rounded-lg p-2.5">
            <ShieldCheck className="w-4 h-4 shrink-0" />
            <span>Đội của bạn đã hoàn tất tiền cọc cho trận đấu này.</span>
          </div>
        ) : (
          <p className="text-xs text-slate-500">
            Số dư ví hiện tại ({formatVnd(walletBalance)}) nhỏ hơn số tiền cọc ({formatVnd(match.depositEach)}). Vui lòng quét mã VietQR ở trên.
          </p>
        )}
      </section>

      {/* Footer Hint */}
      <p className="text-center text-xs text-slate-500 px-3 pb-2 leading-relaxed">
        Đã chuyển khoản? Hệ thống tự xác nhận trong tối đa 60 giây, vui lòng không chuyển lại.
      </p>
    </div>
  );
}
