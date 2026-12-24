'use server';

import { revalidatePath } from 'next/cache';
import { cookies } from 'next/headers';
import { isValidMonthString } from '@/lib/format';

export interface DefaultMonthActionState {
  ok: boolean;
  month?: string;
  message?: string;
}

export async function saveDefaultMonthAction(
  _prevState: DefaultMonthActionState,
  formData: FormData
): Promise<DefaultMonthActionState> {
  const rawMonth = String(formData.get('month') ?? '').trim();

  if (!isValidMonthString(rawMonth)) {
    return {
      ok: false,
      message: 'Tháng mặc định phải có định dạng YYYY-MM hợp lệ.',
    };
  }

  const cookieStore = await cookies();
  cookieStore.set('mw_default_month', rawMonth, {
    httpOnly: false,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 60 * 60 * 24 * 180,
  });

  revalidatePath('/dashboard');
  revalidatePath('/transactions');
  revalidatePath('/settings');

  return {
    ok: true,
    month: rawMonth,
    message: `Đã lưu tháng mặc định: ${rawMonth}`,
  };
}
