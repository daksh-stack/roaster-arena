import { useEffect, useState } from 'react';
import { errorMessage } from '../api';
import CatSensei from './CatSensei';

/**
 * Honest async states (Step 4): loading (with a "waking the arena" note
 * after 2.5s — Render free tier sleeps ~15 min idle, first request is
 * slow), error with retry, and empty. No fake/skeleton data anywhere.
 */
export function LoadingState({ label = 'Loading the arena…' }: { label?: string }) {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const t = window.setTimeout(() => setSlow(true), 2500);
    return () => window.clearTimeout(t);
  }, []);
  return (
    <div className="state-panel" role="status" aria-live="polite">
      <CatSensei size={72} />
      <p className="state-title">{slow ? '🥱 Waking the arena…' : label}</p>
      {slow && (
        <p className="feed-hint">
          The free-tier server sleeps when idle, so the first request can take a while.
          Hang tight — this is real loading, not a stuck page.
        </p>
      )}
    </div>
  );
}

export function ErrorState({
  error,
  onRetry,
  title = 'That did not load',
}: {
  error: unknown;
  onRetry: () => void;
  title?: string;
}) {
  return (
    <div className="state-panel state-error" role="alert">
      <p className="state-title">💥 {title}</p>
      <p className="feed-hint">{errorMessage(error)}</p>
      <button type="button" className="btn btn-primary" onClick={onRetry}>
        Retry
      </button>
    </div>
  );
}

export function EmptyState({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="state-panel">
      <CatSensei size={64} />
      <p className="state-title">{title}</p>
      {children && <div className="feed-hint">{children}</div>}
    </div>
  );
}
