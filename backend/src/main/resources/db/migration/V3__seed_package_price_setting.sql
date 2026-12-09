-- Seed default point package price setting used by AdminSettingsPage
INSERT INTO system_settings (key, value, description) VALUES
    ('points.default_package_price', '200000', 'Giá gói mặc định 100 điểm (VNĐ)')
ON CONFLICT (key) DO NOTHING;
