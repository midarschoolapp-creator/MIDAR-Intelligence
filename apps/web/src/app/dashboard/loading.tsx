import { Skeleton, SkeletonCard, SkeletonList } from '@/components/Skeleton';

export default function DashboardLoading() {
  return (
    <div className="mx-auto max-w-6xl space-y-8">
      <section className="midar-navy relative overflow-hidden rounded-3xl px-6 py-7 sm:px-8">
        <Skeleton className="h-4 w-40 bg-white/20" />
        <Skeleton className="mt-3 h-8 w-48 bg-white/20" />
        <Skeleton className="mt-2 h-4 w-3/4 bg-white/20" />
      </section>

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
        {Array.from({ length: 8 }).map((_, i) => (
          <SkeletonCard key={i} />
        ))}
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-black/5 bg-white p-6">
          <Skeleton className="h-5 w-28" />
          <Skeleton className="mt-4 h-3 w-full" />
          <Skeleton className="mt-2 h-3 w-5/6" />
          <SkeletonList rows={4} />
        </section>
        <section className="rounded-2xl border border-black/5 bg-white p-6">
          <Skeleton className="h-5 w-32" />
          <SkeletonList rows={4} />
        </section>
      </div>
    </div>
  );
}