/**
 * Placeholder shown while the local database opens. The caption stays as text because
 * DbGuard's notice refers to a page that is stuck on 「加载中」.
 */
export default function PageSkeleton({ hero = true }: { hero?: boolean }) {
  return (
    <div className="space-y-5 py-2" aria-busy data-testid="loading">
      <div className="space-y-2">
        <div className="skeleton h-3 w-10" />
        <div className="skeleton h-8 w-40" />
      </div>
      {hero && <div className="skeleton h-72 rounded-[2rem]" />}
      <div className="skeleton h-40 rounded-3xl" />
      <div className="skeleton h-24 rounded-3xl" />
      <p className="text-center text-xs text-ink-400">加载中…</p>
    </div>
  );
}
