import Link from 'next/link';
import { Button } from '@/components/ui/Button';

export default function NotFound() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center px-4 text-center">
      <p className="font-mono text-6xl font-extrabold tracking-tight text-brand-gradient">404</p>
      <h1 className="mt-3 text-2xl font-bold text-ink">Không tìm thấy trang hoặc dữ liệu</h1>
      <p className="mt-2 max-w-md text-sm text-ink-muted">
        Đường dẫn không tồn tại hoặc dữ liệu không thuộc tài khoản của bạn.
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <Link href="/dashboard">
          <Button>Về Dashboard</Button>
        </Link>
        <Link href="/">
          <Button variant="secondary">Trang giới thiệu</Button>
        </Link>
      </div>
    </main>
  );
}
