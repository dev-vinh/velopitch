import { Link } from 'react-router-dom';

export default function HomePage() {
  return (
    <section className="space-y-6">
      <div className="bg-white rounded-xl p-6 shadow-sm border border-slate-200">
        <h1 className="text-2xl font-bold text-slate-900">
          Hẹn kèo & Đặt sân bóng đá tại TP.HCM
        </h1>
        <p className="mt-2 text-slate-600">
          Chốt kèo nhanh, cọc 15% minh bạch qua VietQR, hoàn tiền tự động về ví nếu đối thủ hủy hoặc không đủ cọc.
        </p>
        <div className="mt-4 flex gap-3">
          <Link
            to="/san"
            className="bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 rounded-lg font-medium text-sm"
          >
            Xem danh sách sân
          </Link>
          <Link
            to="/dang-nhap"
            className="border border-slate-300 hover:bg-slate-100 px-4 py-2 rounded-lg font-medium text-sm"
          >
            Đăng ký / Đăng nhập
          </Link>
        </div>
      </div>
    </section>
  );
}
