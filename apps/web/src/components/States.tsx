export function Spinner({ label = 'Loading…' }: { label?: string }) {
  return (
    <div role="status" aria-live="polite" className="flex items-center gap-2 text-neutral-400">
      <span className="h-4 w-4 animate-spin rounded-full border-2 border-neutral-600 border-t-brand" />
      <span>{label}</span>
    </div>
  );
}

export function EmptyState({ message }: { message: string }) {
  return <p className="rounded-lg bg-neutral-900 p-6 text-center text-neutral-400">{message}</p>;
}

export function ErrorState({ message }: { message: string }) {
  return (
    <div role="alert" className="rounded-lg border border-red-900 bg-red-950/40 p-4 text-red-300">
      {message}
    </div>
  );
}