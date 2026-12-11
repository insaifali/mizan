import { Skeleton } from "@/components/ui/skeleton";

export default function DashboardLoading() {
  return (
    <div role="status" aria-label="Loading dashboard" className="space-y-3 pt-5 sm:px-1 lg:px-2">
      <h1 className="sr-only">Dashboard</h1>
      <div className="space-y-2 pb-2">
        <Skeleton className="h-4 w-40" />
        <Skeleton className="h-10 w-52" />
        <Skeleton className="h-4 w-60" />
      </div>
      <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(278px,0.52fr)]">
        <Skeleton className="h-80 rounded-card" />
        <Skeleton className="h-80 rounded-card" />
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, index) => (
          <Skeleton className="h-28 rounded-card" key={index} />
        ))}
      </div>
      <Skeleton className="h-56 rounded-card" />
    </div>
  );
}
