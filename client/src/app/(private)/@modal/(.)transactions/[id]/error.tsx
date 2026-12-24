'use client';

import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';

export default function ModalError({
  error,
  reset,
}: {
  error: Error;
  reset: () => void;
}) {
  const router = useRouter();
  return (
    <Modal open onClose={() => router.back()} title="Không tải được giao dịch" size="sm">
      <div className="space-y-4">
        <p className="text-sm text-ink-muted">
          {error.message || 'Đã xảy ra lỗi khi tải chi tiết giao dịch.'}
        </p>
        <div className="flex justify-end gap-2">
          <Button variant="secondary" size="sm" onClick={() => router.back()}>
            Đóng
          </Button>
          <Button size="sm" onClick={reset}>
            Thử lại
          </Button>
        </div>
      </div>
    </Modal>
  );
}
