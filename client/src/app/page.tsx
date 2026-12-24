import {
  AlertTriangle,
  ArrowRight,
  FileSpreadsheet,
  PieChart,
  Radio,
  ShieldCheck,
  Wallet,
  WifiOff,
} from 'lucide-react';
import Link from 'next/link';
import { ThemeToggle } from '@/components/ThemeToggle';
import { Badge } from '@/components/ui/Badge';
import { buttonClasses } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';

export const dynamic = 'force-static';

const features = [
  {
    icon: Wallet,
    title: 'Quản lý nhiều ví & danh mục',
    description:
      'Tách biệt tiền mặt, tài khoản ngân hàng và từng nhóm thu/chi để luôn nắm đúng nguồn tiền.',
    iconBg: 'bg-blue-600',
    dot: 'bg-blue-500',
    stagger: 'stagger-1',
  },
  {
    icon: AlertTriangle,
    title: 'Cảnh báo ngân sách 80 / 100 / 110%',
    description:
      'Theo dõi tiến độ chi theo tháng và nhắc sớm ngay khi danh mục chạm hoặc vượt hạn mức.',
    iconBg: 'bg-amber-600',
    dot: 'bg-amber-500',
    stagger: 'stagger-2',
  },
  {
    icon: Radio,
    title: 'Cập nhật tức thì giữa nhiều tab',
    description:
      'Ghi giao dịch mới ở một tab, các tab khác của cùng tài khoản tự động cập nhật số liệu.',
    iconBg: 'bg-teal-600',
    dot: 'bg-teal-500',
    stagger: 'stagger-3',
  },
  {
    icon: FileSpreadsheet,
    title: 'Xuất báo cáo Excel (.xlsx)',
    description:
      'Tải bảng tính theo tháng với số tiền định dạng số chuẩn, sẵn sàng tổng hợp hoặc nộp báo cáo.',
    iconBg: 'bg-emerald-600',
    dot: 'bg-emerald-500',
    stagger: 'stagger-4',
  },
  {
    icon: PieChart,
    title: 'Biểu đồ phân bổ rõ ràng',
    description:
      'Nhìn nhanh tỷ trọng chi tiêu theo danh mục trong tháng cạnh số dư toàn kỳ và tiến độ hạn mức.',
    iconBg: 'bg-orange-600',
    dot: 'bg-orange-500',
    stagger: 'stagger-5',
  },
  {
    icon: WifiOff,
    title: 'Máy tính ngân sách khi mất mạng',
    description:
      'Vẫn tính nhanh số tiền còn lại khi ngoại tuyến mà không lưu trữ dữ liệu tài chính riêng tư trên thiết bị.',
    iconBg: 'bg-slate-700',
    dot: 'bg-sky-500',
    stagger: 'stagger-6',
  },
];

export default function HomePage() {
  return (
    <div className="min-h-screen overflow-x-hidden text-ink">
      {/* Top Navbar */}
      <header className="sticky top-0 z-20 border-b border-surface-border bg-surface-card/95 backdrop-blur-sm">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-2 px-3 sm:px-6 lg:px-8">
          <div className="flex shrink-0 items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-amber-400 via-orange-500 to-blue-600 text-white shadow-sm sm:h-9 sm:w-9">
              <Wallet className="h-4 w-4 sm:h-5 sm:w-5" aria-hidden="true" />
            </div>
            <span className="text-base font-extrabold tracking-tight text-ink sm:text-lg">
              MoneyWise
            </span>
          </div>
          <nav className="flex shrink-0 items-center gap-1.5 sm:gap-2.5" aria-label="Điều hướng giới thiệu">
            <ThemeToggle className="h-9 w-9" />
            <Link
              href="/login"
              className={buttonClasses({
                variant: 'ghost',
                size: 'sm',
                className: 'whitespace-nowrap px-2.5 text-xs sm:px-3 sm:text-sm',
              })}
            >
              Đăng nhập
            </Link>
            <Link
              href="/login?tab=register"
              className={buttonClasses({
                variant: 'primary',
                size: 'sm',
                className: 'whitespace-nowrap px-2.5 text-xs sm:px-3.5 sm:text-sm',
              })}
            >
              Bắt đầu miễn phí
            </Link>
          </nav>
        </div>
      </header>

      <main>
        {/* Hero */}
        <section className="relative overflow-hidden">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-20 left-1/4 h-72 w-72 animate-float-slow rounded-full bg-blue-400/15 blur-3xl dark:bg-blue-500/15"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-12 top-12 h-64 w-64 animate-float-slow rounded-full bg-amber-400/20 blur-3xl dark:bg-amber-500/12"
          />

          <div className="relative mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-16 lg:px-8 lg:py-20">
            <div className="grid items-center gap-10 lg:grid-cols-12">
              <div className="animate-fade-up space-y-6 lg:col-span-7">
                <h1 className="text-3xl font-extrabold leading-tight tracking-tight text-ink sm:text-4xl lg:text-5xl">
                  Hiểu rõ dòng tiền{' '}
                  <span className="text-brand-gradient">của bạn.</span>
                </h1>
                <p className="max-w-2xl text-base leading-relaxed text-ink-muted sm:text-lg">
                  Theo dõi thu chi hằng ngày bằng VND, quản lý nhiều ví riêng biệt và kiểm soát
                  ngân sách theo tháng với cảnh báo rõ ràng ngay khi gần vượt hạn mức.
                </p>
                <div className="flex flex-wrap gap-3">
                  <Link href="/login?tab=register" className={buttonClasses({ size: 'lg' })}>
                    Bắt đầu miễn phí
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                  <Link
                    href="/login"
                    className={buttonClasses({ variant: 'secondary', size: 'lg' })}
                  >
                    Đăng nhập
                  </Link>
                </div>
                <div className="flex flex-wrap items-center gap-2.5 pt-2 text-xs font-medium">
                  <Badge tone="income" className="gap-1.5 py-1">
                    <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                    Dữ liệu riêng tư từng tài khoản
                  </Badge>
                  <Badge tone="gold" className="gap-1.5 py-1">
                    Chính xác từng đồng VND
                  </Badge>
                </div>
              </div>

              {/* Preview Card */}
              <div className="animate-fade-up stagger-2 lg:col-span-5">
                <div className="relative rounded-3xl bg-[#0f2544] p-6 text-white shadow-2xl ring-1 ring-white/15">
                  <div className="relative">
                    <div className="mb-5 flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold uppercase tracking-wider text-sky-200">
                        Minh họa tổng quan
                      </span>
                      <span className="inline-flex items-center rounded-full border border-amber-300/45 bg-amber-400/20 px-2.5 py-0.5 text-xs font-semibold text-amber-200">
                        Cảnh báo 80%
                      </span>
                    </div>
                    <p className="text-sm text-sky-200">Số dư hiện tại</p>
                    <p className="mt-1 break-words font-mono text-3xl font-bold tabular-nums text-white sm:text-4xl">
                      1.420.000&nbsp;đ
                    </p>
                    <div className="mt-5 grid grid-cols-2 gap-3">
                      <div className="rounded-2xl border border-emerald-300/30 bg-emerald-400/15 p-3.5">
                        <p className="text-xs font-medium text-emerald-100">Thu tháng</p>
                        <p className="mt-1 break-words font-mono text-base font-bold tabular-nums text-white">
                          +500.000&nbsp;đ
                        </p>
                      </div>
                      <div className="rounded-2xl border border-orange-300/30 bg-orange-400/15 p-3.5">
                        <p className="text-xs font-medium text-orange-100">Chi tháng</p>
                        <p className="mt-1 break-words font-mono text-base font-bold tabular-nums text-white">
                          -80.000&nbsp;đ
                        </p>
                      </div>
                    </div>
                    <div className="mt-5 space-y-2 rounded-2xl border border-white/15 bg-white/10 p-3.5">
                      <div className="flex flex-wrap items-center justify-between gap-1 text-xs">
                        <span className="font-semibold text-white">Hạn mức Ăn uống</span>
                        <span className="font-mono font-semibold tabular-nums text-amber-200">
                          80.000 / 100.000&nbsp;đ (80%)
                        </span>
                      </div>
                      <div className="h-2.5 w-full overflow-hidden rounded-full bg-white/20">
                        <div className="h-full w-4/5 rounded-full bg-amber-400" />
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Feature grid */}
        <section className="border-t border-surface-border bg-surface-card/75 py-14">
          <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
            <div className="mb-10 max-w-2xl space-y-2">
              <Badge tone="primary">Tính năng chính</Badge>
              <h2 className="text-2xl font-bold tracking-tight text-ink sm:text-3xl">
                Đủ dùng mỗi ngày, rõ ràng mọi con số
              </h2>
              <p className="text-sm text-ink-muted sm:text-base">
                Ghi nhận nhanh chóng, đối chiếu hạn mức dễ dàng và xuất báo cáo khi cần.
              </p>
            </div>
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {features.map((item) => {
                const Icon = item.icon;
                return (
                  <Card
                    key={item.title}
                    className={`animate-fade-up flex flex-col gap-3 transition-shadow hover:shadow-card-hover ${item.stagger}`}
                  >
                    <div className="flex items-center justify-between">
                      <div
                        className={`flex h-11 w-11 items-center justify-center rounded-xl text-white shadow-sm ${item.iconBg}`}
                      >
                        <Icon className="h-5 w-5" aria-hidden="true" />
                      </div>
                      <span
                        aria-hidden="true"
                        className={`h-2.5 w-2.5 rounded-full ${item.dot} opacity-80`}
                      />
                    </div>
                    <h3 className="text-base font-bold text-ink">{item.title}</h3>
                    <p className="text-sm leading-relaxed text-ink-muted">{item.description}</p>
                  </Card>
                );
              })}
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-surface-border bg-surface-card/75 py-6">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-2 px-4 text-xs text-ink-muted sm:flex-row sm:px-6 lg:px-8">
          <p className="font-semibold text-ink">MoneyWise · Quản lý thu chi cá nhân</p>
          <p>Đồ án môn Lập trình Web INT1334</p>
        </div>
      </footer>
    </div>
  );
}
