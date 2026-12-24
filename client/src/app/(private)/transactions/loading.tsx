export default function TransactionsLoading() {
  return (
    <div className="space-y-5" role="status" aria-label="Đang tải sổ giao dịch">
      <div className="skeleton-shimmer h-24 w-full rounded-2xl" />
      <div className="skeleton-shimmer h-16 w-full rounded-2xl" />
      <div className="space-y-3">
        <div className="skeleton-shimmer h-14 w-full rounded-2xl" />
        <div className="skeleton-shimmer h-14 w-full rounded-2xl" />
        <div className="skeleton-shimmer h-14 w-full rounded-2xl" />
        <div className="skeleton-shimmer h-14 w-full rounded-2xl" />
      </div>
    </div>
  );
}
