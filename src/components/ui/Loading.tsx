export function Loading({
  label = "Loading page",
  rows = false,
}: {
  label?: string;
  rows?: boolean;
}) {
  return (
    <div
      role="status"
      className="ui-card my-4 grid gap-3 motion-safe:animate-pulse"
    >
      <span className="sr-only">{label}</span>
      {rows ? (
        Array.from({ length: 3 }, (_, index) => (
          <div key={index} className="flex items-center gap-3 rounded-(--card-radius) bg-surface p-3">
            <div className="size-10 shrink-0 rounded-(--radius) bg-line" />
            <div className="h-3 w-2/5 rounded-full bg-line" />
          </div>
        ))
      ) : (
        <>
          <div className="rounded-full h-6 w-2/5 bg-line" />
          <div className="rounded-(--card-radius) h-40 border border-line bg-surface" />
          <div className="rounded-full h-3 w-3/5 bg-line" />
        </>
      )}
    </div>
  );
}
export { Loading as Skeleton };
