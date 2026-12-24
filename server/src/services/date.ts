const VIETNAM_TZ = 'Asia/Ho_Chi_Minh';

export const MAX_TRANSACTION_YEARS_BACK = 5;
export const MAX_BUDGET_MONTHS_OFFSET = 12;

export function getVietnamToday(): string {
  // en-CA formats reliably as YYYY-MM-DD
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: VIETNAM_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

export function getVietnamCurrentMonth(): string {
  return getVietnamToday().slice(0, 7);
}

export function isValidMonthString(value: string): boolean {
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(value);
}

export function isValidDateString(value: string): boolean {
  if (!/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(value)) {
    return false;
  }
  const [y, m, d] = value.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

export function isFutureVietnamDate(dateStr: string): boolean {
  return dateStr > getVietnamToday();
}

export function isOlderThanFiveYearsVietnamDate(dateStr: string): boolean {
  const today = getVietnamToday();
  const [ty, tm, td] = today.split('-').map(Number);
  const minYear = ty - MAX_TRANSACTION_YEARS_BACK;
  const minDate = `${minYear}-${String(tm).padStart(2, '0')}-${String(td).padStart(2, '0')}`;
  return dateStr < minDate;
}

function monthToIndex(monthStr: string): number {
  const [y, m] = monthStr.split('-').map(Number);
  return y * 12 + (m - 1);
}

export function isWithinBudgetMonthRange(
  monthStr: string,
  currentMonth: string = getVietnamCurrentMonth()
): boolean {
  if (!isValidMonthString(monthStr)) return false;
  return Math.abs(monthToIndex(monthStr) - monthToIndex(currentMonth)) <= MAX_BUDGET_MONTHS_OFFSET;
}
