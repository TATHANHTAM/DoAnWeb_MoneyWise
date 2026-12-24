export default function ModalLoading() {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm"
      role="status"
      aria-label="Đang mở xem nhanh giao dịch"
    >
      <div className="w-full max-w-lg overflow-hidden rounded-2xl border border-surface-border bg-surface-card p-6 shadow-2xl space-y-4">
        <div className="skeleton-shimmer h-28 w-full rounded-2xl" />
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="skeleton-shimmer h-16 rounded-xl" />
          <div className="skeleton-shimmer h-16 rounded-xl" />
        </div>
        <div className="skeleton-shimmer h-10 w-full rounded-xl" />
      </div>
    </div>
  );
}
