import { useId, useState } from 'react';
import type { ReportTargetType, User } from '../types';
import { api, errorMessage } from '../api';

/**
 * Report flow (Step 4): reason picker + optional detail, real POST /reports.
 * Preset + detail are combined into the contract's free-text reason (3–500).
 * Arena rule everywhere: roast the product, not the person.
 */
const REASONS = [
  'Attacks the person, not the product',
  'Spam or self-promo links',
  'Harassment / hate speech',
  'Fake or misleading startup info',
  'Something else',
] as const;

export default function ReportButton({
  targetType,
  targetId,
  currentUser,
  label = '🚩 Report',
}: {
  targetType: ReportTargetType;
  targetId: string;
  currentUser: User | null;
  label?: string;
}) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<string>(REASONS[0]);
  const [detail, setDetail] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const formId = useId();

  if (done) {
    return (
      <span className="report-done" role="status">
        ✅ Reported — admins will review it.
      </span>
    );
  }

  if (!open) {
    return (
      <button type="button" className="vote vote-report" onClick={() => setOpen(true)}>
        {label}
      </button>
    );
  }

  if (!currentUser) {
    return (
      <span className="report-form" role="group" aria-label="Report">
        <span className="fine-note">Reporting needs an account (stops report spam).</span>{' '}
        <a className="btn btn-secondary" href="#/login">
          Login to report
        </a>{' '}
        <button type="button" className="btn btn-ghost-dark" onClick={() => setOpen(false)}>
          Cancel
        </button>
      </span>
    );
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const full = detail.trim() ? `${reason} — ${detail.trim()}` : reason;
    if (full.length > 500) {
      setError('Reason must be 500 characters or fewer. Shorten the detail.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await api.createReport({ target_type: targetType, target_id: targetId, reason: full });
      setDone(true);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="report-form" onSubmit={submit} aria-label={`Report this ${targetType}`}>
      <label htmlFor={`${formId}-reason`}>Why are you reporting this {targetType}?</label>
      <select
        id={`${formId}-reason`}
        value={reason}
        onChange={(e) => setReason(e.target.value)}
      >
        {REASONS.map((r) => (
          <option key={r} value={r}>
            {r}
          </option>
        ))}
      </select>
      <label htmlFor={`${formId}-detail`}>
        Detail <span className="field-optional">(optional)</span>
      </label>
      <textarea
        id={`${formId}-detail`}
        rows={2}
        maxLength={420}
        placeholder="What should the admin look at?"
        value={detail}
        onChange={(e) => setDetail(e.target.value)}
      />
      {error && (
        <p className="field-error" role="alert">
          {error}
        </p>
      )}
      <span className="report-actions">
        <button type="submit" className="btn btn-primary" disabled={busy}>
          {busy ? 'Sending…' : 'Send report'}
        </button>
        <button
          type="button"
          className="btn btn-ghost-dark"
          onClick={() => setOpen(false)}
          disabled={busy}
        >
          Cancel
        </button>
      </span>
    </form>
  );
}
