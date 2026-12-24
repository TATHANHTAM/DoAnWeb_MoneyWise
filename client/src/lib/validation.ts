import { z } from 'zod';
import { getRefId, getVietnamCurrentMonth, getVietnamToday } from '@/lib/format';
import type { Budget, Category } from '@/types';

export const HIGH_VALUE_THRESHOLD = 10_000_000;
export const MIN_BUDGET_LIMIT = 10_000;
export const BUDGET_STEP = 1_000;
export const MAX_TRANSACTION_YEARS_BACK = 5;
export const MAX_BUDGET_MONTHS_OFFSET = 12;

export function isValidVnCalendarDate(dateStr: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false;
  const [y, m, d] = dateStr.split('-').map(Number);
  if (m < 1 || m > 12 || d < 1 || d > 31) return false;
  const probe = new Date(Date.UTC(y, m - 1, d));
  return (
    probe.getUTCFullYear() === y &&
    probe.getUTCMonth() === m - 1 &&
    probe.getUTCDate() === d
  );
}

export function isWithinAllowedTransactionDate(
  dateStr: string,
  today: string = getVietnamToday()
): { valid: boolean; reason?: string } {
  if (!isValidVnCalendarDate(dateStr)) {
    return { valid: false, reason: 'Ngày không tồn tại trên lịch (ví dụ 30/02)' };
  }
  if (dateStr > today) {
    return { valid: false, reason: 'Ngày giao dịch không được ở tương lai' };
  }
  const [ty, tm, td] = today.split('-').map(Number);
  const minYear = ty - MAX_TRANSACTION_YEARS_BACK;
  const minDate = `${minYear}-${String(tm).padStart(2, '0')}-${String(td).padStart(2, '0')}`;
  if (dateStr < minDate) {
    return {
      valid: false,
      reason: `Ngày giao dịch không được cũ hơn ${MAX_TRANSACTION_YEARS_BACK} năm`,
    };
  }
  return { valid: true };
}

function monthToIndex(monthStr: string): number {
  const [y, m] = monthStr.split('-').map(Number);
  return y * 12 + (m - 1);
}

export function isWithinBudgetMonthRange(
  monthStr: string,
  currentMonth: string = getVietnamCurrentMonth()
): boolean {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(monthStr)) return false;
  const diff = Math.abs(monthToIndex(monthStr) - monthToIndex(currentMonth));
  return diff <= MAX_BUDGET_MONTHS_OFFSET;
}

export function isValidBudgetStep(amount: number): boolean {
  return (
    Number.isSafeInteger(amount) &&
    amount >= MIN_BUDGET_LIMIT &&
    amount % BUDGET_STEP === 0
  );
}

export function evaluatePasswordStrength(password: string): {
  score: 0 | 1 | 2 | 3 | 4;
  label: string;
  meetsPolicy: boolean;
  reason?: string;
} {
  if (!password) {
    return { score: 0, label: 'Chưa nhập', meetsPolicy: false, reason: 'Vui lòng nhập mật khẩu' };
  }
  const hasLeadingOrTrailingSpace = password !== password.trim();
  const hasLetter = /[a-zA-Z]/.test(password);
  const hasDigit = /\d/.test(password);
  const hasMixedCase = /[a-z]/.test(password) && /[A-Z]/.test(password);
  const hasSpecial = /[^a-zA-Z0-9\s]/.test(password);

  let raw = 0;
  if (password.length >= 6) raw += 1;
  if (hasLetter && hasDigit) raw += 1;
  if (password.length >= 10 || hasMixedCase) raw += 1;
  if (hasSpecial && password.length >= 8) raw += 1;

  const score = Math.min(4, Math.max(0, raw)) as 0 | 1 | 2 | 3 | 4;

  let reason: string | undefined;
  if (hasLeadingOrTrailingSpace) {
    reason = 'Mật khẩu không được chứa khoảng trắng ở đầu hoặc cuối';
  } else if (password.length < 6) {
    reason = 'Mật khẩu cần ít nhất 6 ký tự';
  } else if (!hasLetter || !hasDigit) {
    reason = 'Mật khẩu cần có ít nhất 1 chữ cái và 1 chữ số';
  }

  const labels: Record<0 | 1 | 2 | 3 | 4, string> = {
    0: 'Rất yếu',
    1: 'Yếu',
    2: 'Trung bình',
    3: 'Khá mạnh',
    4: 'Rất mạnh',
  };

  return {
    score,
    label: labels[score],
    meetsPolicy: !reason,
    reason,
  };
}

export function buildTransactionSchema(
  categories: Category[],
  today: string = getVietnamToday()
) {
  return z
    .object({
      type: z.enum(['INCOME', 'EXPENSE']),
      walletId: z.string().min(1, 'Vui lòng chọn ví'),
      categoryId: z.string().min(1, 'Vui lòng chọn danh mục'),
      amount: z
        .string()
        .min(1, 'Vui lòng nhập số tiền')
        .refine((v) => /^\d+$/.test(v.trim()), 'Số tiền phải là số nguyên dương (VND)')
        .refine((v) => {
          const n = Number(v.trim());
          return Number.isSafeInteger(n) && n > 0;
        }, 'Số tiền phải lớn hơn 0 và trong giới hạn an toàn'),
      date: z
        .string()
        .regex(/^\d{4}-\d{2}-\d{2}$/, 'Ngày không đúng định dạng YYYY-MM-DD')
        .superRefine((d, ctx) => {
          const check = isWithinAllowedTransactionDate(d, today);
          if (!check.valid) {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              message: check.reason ?? 'Ngày giao dịch không hợp lệ',
            });
          }
        }),
      note: z.string().max(200, 'Ghi chú tối đa 200 ký tự').optional(),
    })
    .superRefine((data, ctx) => {
      // Cross-field rule 1: category type must match transaction type
      const cat = categories.find((c) => c._id === data.categoryId);
      if (cat && cat.type !== data.type) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['categoryId'],
          message: 'Danh mục phải khớp với loại giao dịch đã chọn',
        });
      }
      // Cross-field rule 2: high-value transactions require an explanatory note
      const amt = /^\d+$/.test(data.amount.trim()) ? Number(data.amount.trim()) : 0;
      if (amt >= HIGH_VALUE_THRESHOLD && (data.note?.trim().length ?? 0) < 5) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['note'],
          message: 'Giao dịch từ 10.000.000 đ trở lên cần ghi chú rõ mục đích (tối thiểu 5 ký tự)',
        });
      }
    });
}

export function buildBudgetSchema(
  expenseCategories: Category[],
  existingBudgets: Budget[],
  editingId?: string,
  currentMonth: string = getVietnamCurrentMonth()
) {
  return z
    .object({
      categoryId: z.string().min(1, 'Vui lòng chọn danh mục chi tiêu'),
      month: z
        .string()
        .regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Tháng phải có định dạng YYYY-MM')
        .refine(
          (m) => isWithinBudgetMonthRange(m, currentMonth),
          `Tháng áp dụng chỉ cho phép trong khoảng ±${MAX_BUDGET_MONTHS_OFFSET} tháng so với hiện tại`
        ),
      limit: z
        .string()
        .min(1, 'Vui lòng nhập hạn mức')
        .refine((v) => /^\d+$/.test(v.trim()), 'Hạn mức phải là số nguyên dương (VND)')
        .refine(
          (v) => isValidBudgetStep(Number(v.trim())),
          'Hạn mức tối thiểu 10.000 đ và là bội số của 1.000 đ'
        ),
    })
    .superRefine((data, ctx) => {
      // Cross-field rule 1: only EXPENSE categories can have budgets
      const cat = expenseCategories.find((c) => c._id === data.categoryId);
      if (!cat) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['categoryId'],
          message: 'Chỉ hỗ trợ đặt hạn mức cho danh mục chi tiêu',
        });
      }
      // Cross-field rule 2: unique (categoryId, month)
      const duplicate = existingBudgets.find(
        (b) =>
          b._id !== editingId &&
          getRefId(b.categoryId) === data.categoryId &&
          b.month === data.month
      );
      if (duplicate) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['categoryId'],
          message: 'Danh mục này đã có hạn mức trong tháng đã chọn',
        });
      }
    });
}

export const registerSchema = z
  .object({
    name: z.string().trim().min(2, 'Họ tên cần ít nhất 2 ký tự').max(80, 'Họ tên tối đa 80 ký tự'),
    email: z.string().trim().email('Email không hợp lệ'),
    password: z
      .string()
      .max(128, 'Mật khẩu quá dài')
      .superRefine((pw, ctx) => {
        const result = evaluatePasswordStrength(pw);
        if (!result.meetsPolicy) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: result.reason ?? 'Mật khẩu chưa đạt yêu cầu bảo mật',
          });
        }
      }),
    confirmPassword: z.string().min(1, 'Vui lòng xác nhận mật khẩu'),
  })
  .refine((data) => data.password === data.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Mật khẩu xác nhận không khớp',
  });
