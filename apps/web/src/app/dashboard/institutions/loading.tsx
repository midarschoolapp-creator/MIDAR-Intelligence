import { Skeleton, SkeletonList } from '@/components/Skeleton';

export default function InstitutionsLoading() {
  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <section>
        <Skeleton className="h-7 w-32" />
        <Skeleton className="mt-2 h-4 w-3/4" />
      </section>
      <section className="rounded-2xl border border-black/5 bg-white p-4">
        <div className="grid gap-3 sm:grid-cols-4">
          <Skeleton className="h-9 w-full sm:col-span-2" />
          <Skeleton className="h-9 w-full" />
          <Skeleton className="h-9 w-full" />
        </div>
      </section>
      <section className="rounded-2xl border border-black/5 bg-white p-6">
        <SkeletonList rows={6} />
      </section>
    </div>
  );
}