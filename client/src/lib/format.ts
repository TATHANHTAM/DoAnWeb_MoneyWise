const VIETNAM_TZ = 'Asia/Ho_Chi_Minh';
const MAX_TRANSACTION_YEARS_BACK = 5;

export type SettingsTab = 'wallets' | 'categories' | 'budgets';
export type TypeFilter = 'ALL' | 'INCOME' | 'EXPENSE';

export function formatVnd(amount: number): string {
  return `${new Intl.NumberFormat('vi-VN').format(Math.round(amount))}\u00A0đ`;
}

export function getVietnamToday(): string {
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

function firstParam(raw: string | string[] | null | undefined): string | undefined {
  if (Array.isArray(raw)) return raw[0];
  return raw ?? undefined;
}

/**
 * Unified month resolution shared across SSR pages and client views:
 * valid URL YYYY-MM -> valid cookie default YYYY-MM -> current Vietnam month.
 */
export function resolveMonthParam(
  rawUrlMonth: string | string[] | null | undefined,
  cookieMonth?: string | null
): string {
  const urlVal = typeof rawUrlMonth === 'string' || Array.isArray(rawUrlMonth)
    ? firstParam(rawUrlMonth)?.trim()
    : undefined;
  // Reject repeated ?month=a&month=b params so URL state stays deterministic
  if (!Array.isArray(rawUrlMonth) && urlVal && isValidMonthString(urlVal)) {
    return urlVal;
  }
  const cookieVal = cookieMonth?.trim();
  if (cookieVal && isValidMonthString(cookieVal)) {
    return cookieVal;
  }
  return getVietnamCurrentMonth();
}

export function resolveSettingsTab(raw: string | string[] | null | undefined): SettingsTab {
  if (Array.isArray(raw)) return 'wallets';
  const val = firstParam(raw)?.trim();
  if (val === 'categories' || val === 'budgets' || val === 'wallets') {
    return val;
  }
  return 'wallets';
}

export function resolveTypeFilter(raw: string | string[] | null | undefined): TypeFilter {
  if (Array.isArray(raw)) return 'ALL';
  const val = firstParam(raw)?.trim();
  if (val === 'INCOME' || val === 'EXPENSE' || val === 'ALL') {
    return val;
  }
  return 'ALL';
}

const ALLOWED_RETURN_PREFIXES = ['/dashboard', '/transactions', '/settings'];

export function sanitizeReturnTo(
  raw: string | string[] | null | undefined,
  fallback: string
): string {
  if (Array.isArray(raw)) return fallback;
  const val = firstParam(raw)?.trim();
  if (!val || !val.startsWith('/') || val.startsWith('//') || val.includes('\\')) {
    return fallback;
  }
  const pathOnly = val.split('?')[0].split('#')[0];
  if (ALLOWED_RETURN_PREFIXES.includes(pathOnly)) {
    return val;
  }
  return fallback;
}

export function getDefaultTransactionDateForMonth(
  month: string,
  today: string = getVietnamToday()
): { date: string; notice?: string } {
  const currentMonth = today.slice(0, 7);
  if (!isValidMonthString(month) || month === currentMonth) {
    return { date: today };
  }
  if (month > currentMonth) {
    return {
      date: today,
      notice: `Tháng ${formatMonthLabel(month)} là tháng tương lai. Ngày ghi giao dịch tạm chọn là hôm nay (${formatDateVn(today)}) — bạn có thể chọn ngày hợp lệ khác.`,
    };
  }
  const [ty, tm, td] = today.split('-').map(Number);
  const minDate = `${ty - MAX_TRANSACTION_YEARS_BACK}-${String(tm).padStart(2, '0')}-${String(td).padStart(2, '0')}`;
  const [y, m] = month.split('-').map(Number);
  const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const candidate = `${month}-${String(lastDay).padStart(2, '0')}`;
  if (candidate < minDate) {
    return {
      date: today,
      notice: `Tháng ${formatMonthLabel(month)} vượt quá giới hạn lùi ${MAX_TRANSACTION_YEARS_BACK} năm. Đã chọn ngày hôm nay (${formatDateVn(today)}).`,
    };
  }
  return { date: candidate };
}

export function formatMonthLabel(month: string): string {
  if (!isValidMonthString(month)) return month;
  const [y, m] = month.split('-');
  return `Tháng ${Number(m)}/${y}`;
}

export function formatDateVn(dateStr: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return dateStr;
  const [y, m, d] = dateStr.split('-');
  return `${d}/${m}/${y}`;
}

export function getRefId(ref: { _id: string } | string | null | undefined): string {
  if (!ref) return '';
  return typeof ref === 'string' ? ref : ref._id;
}

export function getRefName(ref: { name: string } | string | null | undefined): string {
  if (!ref) return '—';
  return typeof ref === 'string' ? ref : ref.name;
}
