export default function AdminLoading() {
  return (
    <div className="space-y-5" role="status" aria-label="Đang tải danh sách người dùng">
      <div className="skeleton-shimmer h-20 w-full rounded-2xl" />
      <div className="space-y-2.5">
        <div className="skeleton-shimmer h-14 w-full rounded-2xl" />
        <div className="skeleton-shimmer h-14 w-full rounded-2xl" />
        <div className="skeleton-shimmer h-14 w-full rounded-2xl" />
      </div>
    </div>
  );
}
