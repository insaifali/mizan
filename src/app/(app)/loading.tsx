import { Skeleton } from "@/components/ui/skeleton";

export default function AppLoading() {
  return (
    <div role="status" aria-label="Loading page" className="space-y-3 pt-5 sm:px-1 lg:px-2">
      <h1 className="sr-only">Loading page</h1>
      <div className="space-y-2 pb-2">
        <Skeleton className="h-9 w-44" />
        <Skeleton className="h-4 w-60 max-w-full" />
      </div>
      <div className="grid gap-3 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <Skeleton className="h-48 rounded-card" />
        <Skeleton className="h-48 rounded-card" />
      </div>
      <Skeleton className="h-56 rounded-card" />
    </div>
  );
}
