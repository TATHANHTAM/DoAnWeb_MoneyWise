export default function DashboardLoading() {
  return (
    <div className="space-y-6" role="status" aria-label="Đang tải tổng quan tài chính">
      <div className="skeleton-shimmer h-24 w-full rounded-2xl" />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <div className="skeleton-shimmer h-32 rounded-2xl" />
        <div className="skeleton-shimmer h-32 rounded-2xl" />
        <div className="skeleton-shimmer h-32 rounded-2xl sm:col-span-2 lg:col-span-1" />
      </div>
      <div className="grid gap-5 lg:grid-cols-12">
        <div className="skeleton-shimmer h-80 rounded-2xl lg:col-span-6" />
        <div className="skeleton-shimmer h-80 rounded-2xl lg:col-span-6" />
      </div>
      <div className="skeleton-shimmer h-56 w-full rounded-2xl" />
    </div>
  );
}
