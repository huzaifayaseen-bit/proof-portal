export function Loading({ label = "Loading page" }: { label?: string }) {
  return (
    <div role="status" className="my-5 space-y-4 motion-safe:animate-pulse">
      <span className="sr-only">{label}</span>
      <div className="rounded-lg h-8 w-2/5 bg-line" />
      <div className="rounded-2xl h-56 bg-line" />
      <div className="rounded-lg h-4 w-3/5 bg-line" />
    </div>
  );
}
