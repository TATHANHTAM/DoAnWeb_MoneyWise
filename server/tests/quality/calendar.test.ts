import { expect, it } from 'vitest';
import { vi } from 'vitest';
import { getVietnamToday, isFutureVietnamDate, isOlderThanFiveYearsVietnamDate } from '../../src/services/date';

it('Vietnam year and five-year boundaries switch at 17:00 UTC', async () => {
  vi.useFakeTimers();
  try {
    vi.setSystemTime(new Date('2026-12-31T16:59:59Z'));
    expect(getVietnamToday()).toBe('2026-12-31');
    expect(isFutureVietnamDate('2027-01-01')).toBe(true);
    vi.setSystemTime(new Date('2026-12-31T17:00:00Z'));
    expect(getVietnamToday()).toBe('2027-01-01');
    expect(isFutureVietnamDate('2027-01-01')).toBe(false);
    expect(isOlderThanFiveYearsVietnamDate('2022-01-01')).toBe(false);
    expect(isOlderThanFiveYearsVietnamDate('2021-12-31')).toBe(true);
  } finally {
    vi.useRealTimers();
  }
});
