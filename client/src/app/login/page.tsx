'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { AlertCircle, Wallet } from 'lucide-react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { ThemeToggle } from '@/components/ThemeToggle';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ErrorSummary, type ErrorSummaryItem } from '@/components/ui/ErrorSummary';
import { Field, inputBaseClass } from '@/components/ui/Field';
import { ApiClientError, apiFetch } from '@/lib/api-client';
import { evaluatePasswordStrength, registerSchema } from '@/lib/validation';
import { useAppStore } from '@/store/useAppStore';
import type { User } from '@/types';

const loginSchema = z.object({
  email: z.string().trim().email('Email không hợp lệ'),
  password: z.string().min(1, 'Vui lòng nhập mật khẩu'),
});

type LoginValues = z.infer<typeof loginSchema>;
type RegisterValues = z.infer<typeof registerSchema>;

const strengthColors = [
  'bg-slate-200 dark:bg-slate-700',
  'bg-red-500',
  'bg-amber-500',
  'bg-sky-500',
  'bg-emerald-500',
];

const REASON_MESSAGES: Record<string, string> = {
  locked: 'Tài khoản của bạn đã bị khóa bởi quản trị viên. Vui lòng liên hệ hỗ trợ nếu cần mở lại.',
  revoked: 'Phiên đăng nhập đã bị thu hồi hoặc đăng xuất. Vui lòng đăng nhập lại.',
  expired: 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại để tiếp tục.',
};

function LoginFormContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const resetStore = useAppStore((s) => s.reset);
  const initialTab = searchParams.get('tab') === 'register' ? 'register' : 'login';
  const reason = searchParams.get('reason') ?? '';
  const reasonMessage = REASON_MESSAGES[reason] ?? null;

  const [tab, setTab] = useState<'login' | 'register'>(initialTab);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    setTab(searchParams.get('tab') === 'register' ? 'register' : 'login');
  }, [searchParams]);

  const loginForm = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });

  const registerForm = useForm<RegisterValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: { name: '', email: '', password: '', confirmPassword: '' },
  });

  const regPassword = registerForm.watch('password') ?? '';
  const pwStrength = evaluatePasswordStrength(regPassword);

  const switchTab = (next: 'login' | 'register') => {
    setTab(next);
    setFormError(null);
  };

  const handleLogin = async (values: LoginValues) => {
    setFormError(null);
    try {
      resetStore();
      await apiFetch<{ user: User }>('/auth/login', {
        method: 'POST',
        body: JSON.stringify(values),
      });
      router.replace('/dashboard');
      router.refresh();
    } catch (err) {
      if (err instanceof ApiClientError) {
        setFormError(err.message);
      } else {
        setFormError('Không thể đăng nhập, vui lòng thử lại');
      }
    }
  };

  const handleRegister = async (values: RegisterValues) => {
    setFormError(null);
    try {
      resetStore();
      await apiFetch<{ user: User }>('/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          name: values.name,
          email: values.email,
          password: values.password,
        }),
      });
      router.replace('/dashboard');
      router.refresh();
    } catch (err) {
      if (err instanceof ApiClientError) {
        setFormError(err.message);
      } else {
        setFormError('Không thể đăng ký, vui lòng thử lại');
      }
    }
  };

  const loginSummary: ErrorSummaryItem[] = Object.entries(loginForm.formState.errors)
    .filter(([, e]) => Boolean(e?.message))
    .map(([key, e]) => ({ fieldId: `login-${key}`, message: e!.message as string }));

  const registerSummary: ErrorSummaryItem[] = Object.entries(registerForm.formState.errors)
    .filter(([, e]) => Boolean(e?.message))
    .map(([key, e]) => ({ fieldId: `reg-${key}`, message: e!.message as string }));

  return (
    <Card className="relative w-full max-w-md animate-fade-up overflow-hidden p-0 shadow-card-hover stagger-1">
      <div className="h-1.5 w-full bg-brand-gradient" aria-hidden="true" />
      <div className="p-6">
        {reasonMessage && (
          <div
            role="alert"
            className="mb-5 flex items-start gap-2.5 rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-sm text-amber-950 dark:border-amber-700/70 dark:bg-amber-950/50 dark:text-amber-100"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-300" aria-hidden="true" />
            <span>{reasonMessage}</span>
          </div>
        )}

        <div
          role="tablist"
          aria-label="Tài khoản"
          className="mb-6 grid grid-cols-2 gap-1 rounded-xl bg-surface-muted p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'login'}
            onClick={() => switchTab('login')}
            className={`min-h-[42px] rounded-lg text-sm font-semibold transition-all cursor-pointer ${
              tab === 'login'
                ? 'bg-brand-gradient text-white shadow-sm'
                : 'text-ink-muted hover:text-ink'
            }`}
          >
            Đăng nhập
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'register'}
            onClick={() => switchTab('register')}
            className={`min-h-[42px] rounded-lg text-sm font-semibold transition-all cursor-pointer ${
              tab === 'register'
                ? 'bg-brand-gradient text-white shadow-sm'
                : 'text-ink-muted hover:text-ink'
            }`}
          >
            Đăng ký
          </button>
        </div>

        {tab === 'login' ? (
          <form onSubmit={loginForm.handleSubmit(handleLogin)} noValidate className="space-y-4">
            <ErrorSummary errors={loginSummary} formError={formError} />
            <Field
              id="login-email"
              label="Email"
              required
              error={loginForm.formState.errors.email?.message}
            >
              <input
                id="login-email"
                type="email"
                autoComplete="email"
                placeholder="ban@example.com"
                className={inputBaseClass}
                aria-invalid={Boolean(loginForm.formState.errors.email)}
                {...loginForm.register('email')}
              />
            </Field>
            <Field
              id="login-password"
              label="Mật khẩu"
              required
              error={loginForm.formState.errors.password?.message}
            >
              <input
                id="login-password"
                type="password"
                autoComplete="current-password"
                placeholder="Nhập mật khẩu"
                className={inputBaseClass}
                aria-invalid={Boolean(loginForm.formState.errors.password)}
                {...loginForm.register('password')}
              />
            </Field>
            <Button type="submit" className="w-full" loading={loginForm.formState.isSubmitting}>
              Đăng nhập
            </Button>
          </form>
        ) : (
          <form
            onSubmit={registerForm.handleSubmit(handleRegister)}
            noValidate
            className="space-y-4"
          >
            <ErrorSummary errors={registerSummary} formError={formError} />
            <Field
              id="reg-name"
              label="Họ và tên"
              required
              error={registerForm.formState.errors.name?.message}
            >
              <input
                id="reg-name"
                type="text"
                autoComplete="name"
                placeholder="Nguyễn Văn A"
                className={inputBaseClass}
                aria-invalid={Boolean(registerForm.formState.errors.name)}
                {...registerForm.register('name')}
              />
            </Field>
            <Field
              id="reg-email"
              label="Email"
              required
              error={registerForm.formState.errors.email?.message}
            >
              <input
                id="reg-email"
                type="email"
                autoComplete="email"
                placeholder="ban@example.com"
                className={inputBaseClass}
                aria-invalid={Boolean(registerForm.formState.errors.email)}
                {...registerForm.register('email')}
              />
            </Field>
            <Field
              id="reg-password"
              label="Mật khẩu"
              required
              hint="Tối thiểu 6 ký tự, gồm cả chữ và số"
              error={registerForm.formState.errors.password?.message}
            >
              <input
                id="reg-password"
                type="password"
                autoComplete="new-password"
                placeholder="Tạo mật khẩu"
                className={inputBaseClass}
                aria-invalid={Boolean(registerForm.formState.errors.password)}
                {...registerForm.register('password')}
              />
            </Field>

            {regPassword.length > 0 && (
              <div className="space-y-1.5" aria-live="polite">
                <div className="grid grid-cols-4 gap-1.5">
                  {[1, 2, 3, 4].map((step) => (
                    <div
                      key={step}
                      className={`h-1.5 rounded-full transition-colors duration-200 ${
                        pwStrength.score >= step
                          ? strengthColors[pwStrength.score]
                          : 'bg-slate-200 dark:bg-slate-700'
                      }`}
                    />
                  ))}
                </div>
                <p className="text-xs font-medium text-ink-muted">
                  Độ mạnh mật khẩu: <span className="font-semibold text-ink">{pwStrength.label}</span>
                </p>
              </div>
            )}

            <Field
              id="reg-confirmPassword"
              label="Xác nhận mật khẩu"
              required
              error={registerForm.formState.errors.confirmPassword?.message}
            >
              <input
                id="reg-confirmPassword"
                type="password"
                autoComplete="new-password"
                placeholder="Nhập lại mật khẩu"
                className={inputBaseClass}
                aria-invalid={Boolean(registerForm.formState.errors.confirmPassword)}
                {...registerForm.register('confirmPassword')}
              />
            </Field>
            <Button type="submit" className="w-full" loading={registerForm.formState.isSubmitting}>
              Tạo tài khoản
            </Button>
          </form>
        )}
      </div>
    </Card>
  );
}

export default function LoginPage() {
  return (
    <main className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden px-4 py-10">
      <div className="absolute right-4 top-4 z-10 sm:right-6 sm:top-6">
        <ThemeToggle />
      </div>

      <Link
        href="/"
        className="relative mb-6 flex animate-fade-up flex-col items-center gap-2 rounded-xl p-1 text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary"
      >
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-400 via-orange-500 to-blue-600 text-white shadow-glow">
          <Wallet className="h-6 w-6" aria-hidden="true" />
        </div>
        <span className="text-2xl font-extrabold tracking-tight text-brand-gradient">
          MoneyWise
        </span>
        <span className="text-xs font-medium text-ink-muted">
          Quản lý thu chi cá nhân
        </span>
      </Link>

      <Suspense
        fallback={
          <Card className="w-full max-w-md p-6 text-center text-sm text-ink-muted">
            Đang tải biểu mẫu...
          </Card>
        }
      >
        <LoginFormContent />
      </Suspense>

      <p className="relative mt-6 text-xs font-medium text-ink-muted">
        <Link href="/" className="hover:text-brand-primary hover:underline">
          ← Quay lại trang giới thiệu
        </Link>
      </p>
    </main>
  );
}
