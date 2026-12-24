export default function SettingsLoading() {
  return (
    <div className="space-y-6" role="status" aria-label="Đang tải thiết lập tài chính">
      <div className="skeleton-shimmer h-20 w-full rounded-2xl" />
      <div className="skeleton-shimmer h-28 w-full rounded-2xl" />
      <div className="flex gap-2">
        <div className="skeleton-shimmer h-10 w-28 rounded-xl" />
        <div className="skeleton-shimmer h-10 w-28 rounded-xl" />
        <div className="skeleton-shimmer h-10 w-28 rounded-xl" />
      </div>
      <div className="skeleton-shimmer h-56 w-full rounded-2xl" />
    </div>
  );
}
