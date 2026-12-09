import { describe, expect, it } from 'vitest';
import { AxiosError, AxiosHeaders } from 'axios';
import { shouldFallbackToMock } from '../api';
import {
  calculatePriceBreakdown,
  canCancelMatch,
  canOwnerCreateMatch,
  canPayWithWallet,
  formatCountdown,
  formatDateVn,
  formatTimeRangeVn,
  formatVnd,
  getNoShowWindowState,
  isSlotBookable,
} from '../format';

describe('VeloPitch Vietnamese formatters (convention.md Section 3.1)', () => {
  it('formats VND currency with dot separators and attached đ', () => {
    expect(formatVnd(1000000)).toBe('1.000.000đ');
    expect(formatVnd(150000)).toBe('150.000đ');
    expect(formatVnd(450000)).toBe('450.000đ');
    expect(formatVnd(0)).toBe('0đ');
  });

  it('formats date as dd/MM/yyyy and 24h time range in Asia/Ho_Chi_Minh', () => {
    const start = '2026-12-12T12:00:00.000Z'; // 19:00 VN
    const end = '2026-12-12T13:00:00.000Z'; // 20:00 VN
    expect(formatDateVn(start)).toBe('12/12/2026');
    expect(formatTimeRangeVn(start, end)).toBe('19:00 – 20:00');
  });

  it('calculates transparent price breakdown for 6-4 split with 15% deposit', () => {
    const b = calculatePriceBreakdown(1000000, 6, 4, 15);
    expect(b.depositEach).toBe(150000);
    expect(b.teamATotal).toBe(600000);
    expect(b.teamBTotal).toBe(400000);
    expect(b.teamAOnSite).toBe(450000);
    expect(b.teamBOnSite).toBe(250000);
    expect(b.splitLabel).toBe('6-4');
  });

  it('formats countdown timers cleanly', () => {
    expect(formatCountdown(14 * 60 * 1000 + 28 * 1000)).toBe('14:28');
    expect(formatCountdown(0)).toBe('00:00');
  });
});

describe('VeloPitch business button-lock rules (convention.md Section 7)', () => {
  it('allows match cancellation only when >= 4 hours remain before startAt', () => {
    const now = Date.parse('2026-12-12T10:00:00Z');
    const fourHoursLater = '2026-12-12T14:00:00Z';
    const threeHours59Later = '2026-12-12T13:59:00Z';
    expect(canCancelMatch(fourHoursLater, now)).toBe(true);
    expect(canCancelMatch(threeHours59Later, now)).toBe(false);
  });

  it('allows slot booking only when strictly > 4 hours before startAt', () => {
    const now = Date.parse('2026-12-12T10:00:00Z');
    expect(isSlotBookable('2026-12-12T14:01:00Z', now)).toBe(true);
    expect(isSlotBookable('2026-12-12T14:00:00Z', now)).toBe(false);
  });

  it('locks owner create-match button when available points < 10', () => {
    expect(canOwnerCreateMatch(10)).toBe(true);
    expect(canOwnerCreateMatch(90)).toBe(true);
    expect(canOwnerCreateMatch(9)).toBe(false);
    expect(canOwnerCreateMatch(0)).toBe(false);
  });

  it('hides wallet pay button when walletBalance < depositAmount', () => {
    expect(canPayWithWallet(300000, 150000)).toBe(true);
    expect(canPayWithWallet(150000, 150000)).toBe(true);
    expect(canPayWithWallet(149999, 150000)).toBe(false);
  });

  it('enables no-show report button ONLY within exact 20 minutes after endAt', () => {
    const endIso = '2026-12-12T13:00:00Z';
    const beforeEnd = Date.parse('2026-12-12T12:59:00Z');
    const fiveMinAfter = Date.parse('2026-12-12T13:05:00Z');
    const twentyMinAfter = Date.parse('2026-12-12T13:20:00Z');
    const twentyOneMinAfter = Date.parse('2026-12-12T13:21:00Z');

    expect(getNoShowWindowState(endIso, beforeEnd).active).toBe(false);
    expect(getNoShowWindowState(endIso, fiveMinAfter).active).toBe(true);
    expect(getNoShowWindowState(endIso, twentyMinAfter).active).toBe(true);
    expect(getNoShowWindowState(endIso, twentyOneMinAfter).active).toBe(false);
  });
});

describe('API fallback detection (Vite proxy offline vs real Spring Boot ApiError)', () => {
  it('falls back to mock on Vite proxy empty 500 error', () => {
    const err = new AxiosError('Proxy error', 'ERR_BAD_RESPONSE', undefined, undefined, {
      status: 500,
      statusText: 'Internal Server Error',
      headers: new AxiosHeaders(),
      config: { headers: new AxiosHeaders() },
      data: '',
    });
    expect(shouldFallbackToMock(err)).toBe(true);
  });

  it('does NOT swallow real Spring Boot ApiError 400 validation errors', () => {
    const err = new AxiosError('Validation failed', 'ERR_BAD_REQUEST', undefined, undefined, {
      status: 400,
      statusText: 'Bad Request',
      headers: new AxiosHeaders(),
      config: { headers: new AxiosHeaders() },
      data: { code: 'VALIDATION_ERROR', message: 'Email không hợp lệ' },
    });
    expect(shouldFallbackToMock(err)).toBe(false);
  });
});
