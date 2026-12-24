export default function PrivateLoading() {
  return (
    <div className="space-y-5" role="status" aria-label="Đang tải dữ liệu MoneyWise">
      <div className="skeleton-shimmer h-20 w-full rounded-2xl" />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <div className="skeleton-shimmer h-32 rounded-2xl" />
        <div className="skeleton-shimmer h-32 rounded-2xl" />
        <div className="skeleton-shimmer h-32 rounded-2xl sm:col-span-2 lg:col-span-1" />
      </div>
      <div className="skeleton-shimmer h-64 w-full rounded-2xl" />
    </div>
  );
}
