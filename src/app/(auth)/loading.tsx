import { Skeleton } from "@/components/ui/skeleton";

export default function AuthLoading() {
  return (
    <div
      role="status"
      aria-label="Loading account form"
      className="panel grid w-full max-w-sm gap-4 p-6"
    >
      <Skeleton className="h-8 w-40" />
      <Skeleton className="h-11" />
      <Skeleton className="h-11" />
      <Skeleton className="h-11 w-32" />
    </div>
  );
}
