-- =============================================================================
-- VeloPitch - V2 Seed System Settings, System Ledger Accounts, Point Package & Admin
-- =============================================================================

INSERT INTO system_settings (key, value, description) VALUES
    ('deposit.percent',              '15',          'Phần trăm tiền cọc trên tổng tiền sân'),
    ('match.pay_window_minutes',     '15',          'Thời gian (phút) để hai đội cọc sau khi nhận kèo'),
    ('match.cancel_cutoff_hours',    '4',           'Số giờ tối thiểu trước giờ đá để được hủy hợp lệ'),
    ('match.noshow_report_minutes',  '20',          'Số phút sau giờ kết thúc để chủ sân báo đội vắng'),
    ('match.open_expire_hours_before','4',          'Kèo OPEN hết hạn trước giờ đá bao nhiêu giờ'),
    ('cancel.warn_at',               '2',           'Số lần hủy liên tiếp bị cảnh báo'),
    ('cancel.lock_at',               '3',           'Số lần hủy liên tiếp bị khóa tài khoản'),
    ('penalty.owner_share_percent',  '0',           'Tỷ lệ (%) cọc phạt chia cho chủ sân khi có 1 đội vắng (0 = 100% cho đội đến)'),
    ('points.free_monthly',          '100',         'Điểm miễn phí tặng mỗi chủ sân đầu tháng'),
    ('points.per_match',             '10',          'Số điểm trừ cho mỗi trận COMPLETED'),
    ('sheet.pull_interval_minutes',  '5',           'Chu kỳ đọc Google Sheet (phút)'),
    ('blog.hot_matches_cron',        '0 9 * * THU', 'Lịch cron sinh bài kèo hot cuối tuần')
ON CONFLICT (key) DO NOTHING;

-- System-level ledger accounts
INSERT INTO ledger_accounts (id, code, type) VALUES
    ('00000000-0000-0000-0000-000000000001', 'PLATFORM_CASH',  'ASSET'),
    ('00000000-0000-0000-0000-000000000002', 'REVENUE_POINTS', 'REVENUE')
ON CONFLICT (code) DO NOTHING;

-- Default point package: 100 points = 200,000 VND
INSERT INTO point_packages (id, name, points, price, is_active) VALUES
    ('10000000-0000-0000-0000-000000000001', 'Gói 100 điểm', 100, 200000, TRUE)
ON CONFLICT (id) DO NOTHING;

-- Dev admin account is seeded via DevAdminSeeder (@Profile("dev")) using PasswordEncoder.
