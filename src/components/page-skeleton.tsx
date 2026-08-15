import { Skeleton } from "@/components/ui/skeleton";

/**
 * Shared loading-skeleton layout (research.md §5), reused from every
 * route's `loading.tsx` as the Next.js App Router Suspense fallback.
 */
export function PageSkeleton() {
  return (
    <div className="flex flex-col gap-4">
      <Skeleton className="h-7 w-48" />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }).map((_, i) => (
          <Skeleton key={i} className="h-32 w-full" />
        ))}
      </div>
    </div>
  );
}
