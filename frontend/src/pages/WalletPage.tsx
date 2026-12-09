import { FormEvent, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Banknote,
  ExternalLink,
  Wallet as WalletIcon,
} from 'lucide-react';
import { fetchWalletApi, requestWithdrawalApi } from '../lib/services';
import { extractApiErrorMessage } from '../lib/api';
import { formatDateTimeVn, formatVnd } from '../lib/format';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { PlayerSubNav } from '../components/common/PlayerSubNav';
import { WithdrawalStatusBadge } from '../components/common/StatusBadge';
import { Modal } from '../components/common/Modal';

export default function WalletPage() {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const { showToast } = useToast();

  const [withdrawOpen, setWithdrawOpen] = useState(false);
  const [amount, setAmount] = useState('');
  const [bankName, setBankName] = useState('Vietcombank');
  const [accountNumber, setAccountNumber] = useState('');
  const [accountHolder, setAccountHolder] = useState('');

  const { data: wallet, isLoading } = useQuery({
    queryKey: ['wallet'],
    queryFn: fetchWalletApi,
    enabled: Boolean(user),
  });

  const withdrawMutation = useMutation({
    mutationFn: () =>
      requestWithdrawalApi({
        amount: Number(amount),
        bankInfo: `${bankName} · ${accountNumber.trim()} · ${accountHolder.trim().toUpperCase()}`,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['wallet'] });
      setWithdrawOpen(false);
      setAmount('');
      setAccountNumber('');
      setAccountHolder('');
      showToast('Đã gửi yêu cầu rút tiền! Admin sẽ xử lý chuyển khoản trong 24 giờ.');
    },
    onError: (err: unknown) => showToast(extractApiErrorMessage(err, 'Yêu cầu rút tiền thất bại.'), 'error'),
  });

  if (!user) {
    return (
      <div className="max-w-lg mx-auto bg-white rounded-xl border border-slate-200 p-6 text-center space-y-4">
        <h1 className="text-xl font-extrabold text-slate-900">Ví VeloPitch</h1>
        <p className="text-sm text-slate-600">Đăng nhập để xem số dư ví, lịch sử hoàn cọc và rút tiền về ngân hàng.</p>
        <Link to="/dang-nhap" className="inline-flex px-4 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold">
          Đăng nhập
        </Link>
      </div>
    );
  }

  function handleWithdrawSubmit(e: FormEvent) {
    e.preventDefault();
    const num = Number(amount);
    if (!num || num < 50000) {
      showToast('Số tiền rút tối thiểu là 50.000đ.', 'warning');
      return;
    }
    withdrawMutation.mutate();
  }

  return (
    <div className="space-y-5">
      <PlayerSubNav />

      {/* Prominent Wallet Balance Card */}
      <section className="bg-emerald-600 rounded-xl p-5 sm:p-6 text-white shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <p className="text-xs font-semibold text-emerald-100 inline-flex items-center gap-1.5">
            <WalletIcon className="w-4 h-4" />
            Số dư khả dụng Ví VeloPitch
          </p>
          <p className="text-3xl sm:text-4xl font-extrabold tabular-nums">
            {isLoading ? '...' : formatVnd(wallet?.balance ?? 0)}
          </p>
          <p className="text-xs text-emerald-100/90">
            Dùng để thanh toán cọc 1 chạm hoặc rút về tài khoản ngân hàng bất kỳ lúc nào.
          </p>
        </div>

        <button
          type="button"
          disabled={!wallet || wallet.balance < 50000}
          onClick={() => setWithdrawOpen(true)}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-white hover:bg-emerald-50 disabled:opacity-60 text-emerald-800 px-4 py-2.5 text-sm font-bold shrink-0"
        >
          <Banknote className="w-4 h-4" />
          <span>Yêu cầu rút tiền</span>
        </button>
      </section>

      {/* Withdrawal Requests */}
      {wallet && wallet.withdrawals.length > 0 && (
        <section className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5 shadow-sm space-y-3">
          <h2 className="font-bold text-base text-slate-900">Yêu cầu rút tiền gần đây</h2>
          <div className="divide-y divide-slate-100">
            {wallet.withdrawals.map((w) => (
              <div key={w.id} className="py-3 flex flex-wrap items-center justify-between gap-2 text-sm">
                <div>
                  <p className="font-semibold text-slate-900">{w.bankInfo}</p>
                  <p className="text-xs text-slate-500 tabular-nums">
                    {formatDateTimeVn(w.createdAt)} {w.note ? `· ${w.note}` : ''}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <span className="font-bold text-slate-900 tabular-nums">{formatVnd(w.amount)}</span>
                  <WithdrawalStatusBadge status={w.status} />
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Transaction History with Match Link */}
      <section className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5 shadow-sm space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-bold text-base text-slate-900">Lịch sử giao dịch ví</h2>
          <span className="text-xs text-slate-500 tabular-nums">
            {wallet?.transactions.length ?? 0} giao dịch
          </span>
        </div>

        {isLoading ? (
          <div className="h-32 rounded-lg bg-slate-100 animate-pulse" />
        ) : !wallet || wallet.transactions.length === 0 ? (
          <p className="text-sm text-slate-500 py-6 text-center">Chưa có giao dịch nào.</p>
        ) : (
          <div className="divide-y divide-slate-100">
            {wallet.transactions.map((tx) => {
              const isCredit = tx.amount > 0;
              return (
                <div key={tx.id} className="py-3.5 flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <div
                      className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                        isCredit ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-700'
                      }`}
                    >
                      {isCredit ? (
                        <ArrowDownLeft className="w-4 h-4" />
                      ) : (
                        <ArrowUpRight className="w-4 h-4" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 leading-snug">
                        {tx.description}
                      </p>
                      <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                        <span className="tabular-nums">{formatDateTimeVn(tx.createdAt)}</span>
                        {tx.matchCode && (
                          <Link
                            to={`/keo/${tx.matchCode}`}
                            className="inline-flex items-center gap-1 font-mono font-bold text-emerald-700 hover:underline"
                          >
                            <span>#{tx.matchCode}</span>
                            <ExternalLink className="w-3 h-3" />
                          </Link>
                        )}
                      </div>
                    </div>
                  </div>
                  <span
                    className={`font-bold text-sm tabular-nums shrink-0 ${
                      isCredit ? 'text-emerald-700' : 'text-slate-900'
                    }`}
                  >
                    {isCredit ? '+' : ''}
                    {formatVnd(tx.amount)}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Withdrawal Request Modal */}
      <Modal
        open={withdrawOpen}
        onClose={() => setWithdrawOpen(false)}
        title="Yêu cầu rút tiền về ngân hàng"
        subtitle={`Số dư khả dụng: ${formatVnd(wallet?.balance ?? 0)}`}
      >
        <form onSubmit={handleWithdrawSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Số tiền muốn rút (VNĐ, tối thiểu 50.000đ)
            </label>
            <input
              type="number"
              required
              min={50000}
              max={wallet?.balance ?? 0}
              step={10000}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="150000"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Ngân hàng</label>
              <select
                value={bankName}
                onChange={(e) => setBankName(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              >
                <option value="Vietcombank">Vietcombank</option>
                <option value="Techcombank">Techcombank</option>
                <option value="MB Bank">MB Bank</option>
                <option value="ACB">ACB</option>
                <option value="BIDV">BIDV</option>
                <option value="VPBank">VPBank</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Số tài khoản</label>
              <input
                type="text"
                required
                value={accountNumber}
                onChange={(e) => setAccountNumber(e.target.value)}
                placeholder="0071001234567"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-mono"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Tên chủ tài khoản (không dấu)
            </label>
            <input
              type="text"
              required
              value={accountHolder}
              onChange={(e) => setAccountHolder(e.target.value)}
              placeholder="NGUYEN MINH HOANG"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm uppercase"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setWithdrawOpen(false)}
              className="px-4 py-2 rounded-lg border border-slate-200 text-sm font-semibold text-slate-700"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={withdrawMutation.isPending}
              className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold"
            >
              {withdrawMutation.isPending ? 'Đang gửi...' : 'Gửi yêu cầu rút tiền'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
