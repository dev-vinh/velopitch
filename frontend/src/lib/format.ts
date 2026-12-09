import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc';
import timezone from 'dayjs/plugin/timezone';

dayjs.extend(utc);
dayjs.extend(timezone);

const VN_TZ = 'Asia/Ho_Chi_Minh';

export function formatVnd(amount: number): string {
  return `${amount.toLocaleString('vi-VN')}đ`;
}

export function formatDateVn(iso: string): string {
  return dayjs(iso).tz(VN_TZ).format('DD/MM/YYYY');
}

export function formatTimeVn(iso: string): string {
  return dayjs(iso).tz(VN_TZ).format('HH:mm');
}
