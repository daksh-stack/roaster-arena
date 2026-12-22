import { useCallback, useEffect, useState } from 'react';
import type { AuditEntry, Report, Startup, User } from '../types';
import { api, ApiFailure, errorMessage } from '../api';
import { ErrorState, LoadingState } from './States';

/**
 * Admin moderation screen (Step 4, #/admin). Visible to admin role only;
 * everyone else gets an honest state — and the API independently returns
 * 403, so hiding this screen is UX, not the security boundary.
 * Every action here is audit-logged server-side.
 */
export default function AdminPage({
  currentUser,
  authLoading,
}: {
  currentUser: User | null;
  authLoading: boolean;
}) {
  const [reports, setReports] = useState<Report[]>([]);
  const [reportsCursor, setReportsCursor] = useState<string | null>(null);
  const [reportStatus, setReportStatus] = useState('open');
  const [startups, setStartups] = useState<Startup[]>([]);
  const [startupsCursor, setStartupsCursor] = useState<string | null>(null);
  const [audit, setAudit] = useState<AuditEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [waiveHandle, setWaiveHandle] = useState('');
  const [waiveBusy, setWaiveBusy] = useState(false);

  const isAdmin = currentUser?.role === 'admin';

  const load = useCallback(async () => {
    if (!isAdmin) return;
    setLoading(true);
    setError(null);
    try {
      const [r, s, a] = await Promise.all([
        api.adminReports(reportStatus),
        api.adminStartups(),
        api.adminAuditLog(),
      ]);
      setReports(r.data);
      setReportsCursor(r.next_cursor);
      setStartups(s.data);
      setStartupsCursor(s.next_cursor);
      setAudit(a.data);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [isAdmin, reportStatus]);

  useEffect(() => {
    void load();
  }, [load]);

  if (authLoading) return <LoadingState label="Checking your login…" />;
  if (!currentUser) {
    return (
      <section className="empty">
        <h1 className="section-title">🔒 Admins only</h1>
        <p>Login first — and even then, only admin accounts pass this gate.</p>
        <p><a className="btn btn-primary" href="#/login">Login</a></p>
      </section>
    );
  }
  if (!isAdmin) {
    return (
      <section className="empty">
        <h1 className="section-title">403 — not your arena corner</h1>
        <p>
          @{currentUser.handle} is not an admin. Moderation is admin-only; the API
          enforces this too, not just this screen.
        </p>
        <p><a className="btn btn-primary" href="#/">← Back to the Arena</a></p>
      </section>
    );
  }
  if (loading) return <LoadingState label="Loading the moderation queue…" />;
  if (error) {
    const forbidden = error instanceof ApiFailure && error.status === 403;
    return forbidden ? (
      <section className="empty">
        <h1 className="section-title">403 — admin access denied by the API</h1>
        <p>{errorMessage(error)}</p>
      </section>
    ) : (
      <ErrorState error={error} onRetry={() => void load()} title="Admin data did not load" />
    );
  }

  const act = async (id: string, fn: () => Promise<string>) => {
    setBusyId(id);
    setNotice(null);
    try {
      setNotice(await fn());
      await load();
    } catch (err) {
      setNotice(`⚠️ ${errorMessage(err)}`);
    } finally {
      setBusyId(null);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const waive = async (waived: boolean) => {
    const handle = waiveHandle.trim().replace(/^@/, '');
    if (!handle) return;
    setWaiveBusy(true);
    setNotice(null);
    try {
      const profile = await api.profile(handle);
      const user = await api.adminWaiveGiveToGet(profile.user.id, waived);
      setNotice(
        waived
          ? `✅ Give-to-get waived for @${user.handle}.`
          : `✅ Give-to-get waiver removed for @${user.handle}.`,
      );
      await load();
    } catch (err) {
      setNotice(`⚠️ ${errorMessage(err)}`);
    } finally {
      setWaiveBusy(false);
    }
  };

  return (
    <section aria-labelledby="admin-heading">
      <h1 id="admin-heading" className="section-title">🛡️ Admin moderation</h1>
      <p className="feed-hint">
        Reports queue, hide/unhide, Boss of the Day, give-to-get waivers.
        Every action is written to the audit log below.
      </p>
      {notice && (
        <div className="callout" role="status">{notice}</div>
      )}

      <h2 className="section-title">🚩 Reports</h2>
      <div className="tabs" role="group" aria-label="Report status filter">
        {['open', 'actioned', 'dismissed', 'all'].map((s) => (
          <button
            key={s}
            type="button"
            aria-pressed={reportStatus === s}
            className={`tab ${reportStatus === s ? 'tab-active' : ''}`}
            onClick={() => setReportStatus(s)}
          >
            {s}
          </button>
        ))}
      </div>
      {reports.length === 0 ? (
        <p className="empty">No {reportStatus} reports. The arena is behaving.</p>
      ) : (
        reports.map((r) => (
          <article key={r.id} className="attack admin-row">
            <header className="attack-head">
              <span className="attack-sensei">
                {r.target_type === 'startup' ? '🚀 Startup' : '⚔️ Attack'}:{' '}
                {r.target_type === 'startup' ? (
                  <a href={`#/startup/${r.target_id}`}>{r.target_label ?? r.target_id}</a>
                ) : (
                  <span>“{r.target_label ?? r.target_id}”</span>
                )}
                {r.target_hidden && <span className="badge badge-hidden">Hidden</span>}
                <span className="badge badge-medium">{r.status}</span>
              </span>
              <time dateTime={r.created_at}>
                {new Date(r.created_at).toLocaleString('en-IN')}
              </time>
            </header>
            <p>
              <strong>Reason:</strong> {r.reason}
            </p>
            <p className="card-meta">
              <span>
                Reported by{' '}
                {r.reporter_handle ? (
                  <a href={`#/profile/${r.reporter_handle}`}>@{r.reporter_handle}</a>
                ) : (
                  r.reporter_id
                )}
              </span>
            </p>
            <p className="admin-actions">
              {r.status === 'open' && (
                <>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    disabled={busyId === r.id}
                    onClick={() =>
                      void act(r.id, async () => {
                        await api.adminResolveReport(r.id, 'actioned');
                        return '✅ Report marked actioned.';
                      })
                    }
                  >
                    Mark actioned
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    disabled={busyId === r.id}
                    onClick={() =>
                      void act(r.id, async () => {
                        await api.adminResolveReport(r.id, 'dismissed');
                        return '✅ Report dismissed.';
                      })
                    }
                  >
                    Dismiss
                  </button>
                </>
              )}
              <button
                type="button"
                className="btn btn-primary"
                disabled={busyId === r.id}
                onClick={() =>
                  void act(r.id, async () => {
                    if (r.target_type === 'startup') {
                      await api.adminSetStartupHidden(r.target_id, !r.target_hidden);
                    } else {
                      await api.adminSetAttackHidden(r.target_id, !r.target_hidden);
                    }
                    return r.target_hidden
                      ? `✅ ${r.target_type} unhidden.`
                      : `✅ ${r.target_type} hidden from the public arena.`;
                  })
                }
              >
                {r.target_hidden ? `Unhide ${r.target_type}` : `Hide ${r.target_type}`}
              </button>
            </p>
          </article>
        ))
      )}
      {reportsCursor && (
        <p className="load-more">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() =>
              void (async () => {
                try {
                  const page = await api.adminReports(reportStatus, reportsCursor);
                  setReports((prev) => [...prev, ...page.data]);
                  setReportsCursor(page.next_cursor);
                } catch (err) {
                  setNotice(`⚠️ ${errorMessage(err)}`);
                }
              })()
            }
          >
            Load more reports
          </button>
        </p>
      )}

      <h2 className="section-title">👑 Startups — Boss & visibility</h2>
      {startups.length === 0 ? (
        <p className="empty">No startups yet.</p>
      ) : (
        startups.map((s) => (
          <article key={s.id} className="attack admin-row">
            <header className="attack-head">
              <span className="attack-sensei">
                <a href={`#/startup/${s.id}`}>{s.name}</a>{' '}
                <span className="card-meta">
                  by @{s.challenger_handle} · {s.hp} HP · {s.attack_count} attacks
                </span>
                {s.is_boss_of_day && <span className="badge badge-boss">👑 Boss</span>}
                {s.hidden && <span className="badge badge-hidden">Hidden</span>}
              </span>
            </header>
            <p className="admin-actions">
              <button
                type="button"
                className="btn btn-secondary"
                disabled={busyId === s.id || s.is_boss_of_day || !!s.hidden}
                title={s.hidden ? 'Unhide before making Boss' : undefined}
                onClick={() =>
                  void act(s.id, async () => {
                    await api.adminSetBoss(s.id);
                    return `👑 ${s.name} is Boss of the Day.`;
                  })
                }
              >
                {s.is_boss_of_day ? 'Current Boss' : 'Make Boss of the Day'}
              </button>
              <button
                type="button"
                className="btn btn-primary"
                disabled={busyId === s.id}
                onClick={() =>
                  void act(s.id, async () => {
                    await api.adminSetStartupHidden(s.id, !s.hidden);
                    return s.hidden ? `✅ ${s.name} unhidden.` : `✅ ${s.name} hidden.`;
                  })
                }
              >
                {s.hidden ? 'Unhide startup' : 'Hide startup'}
              </button>
            </p>
          </article>
        ))
      )}
      {startupsCursor && (
        <p className="load-more">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() =>
              void (async () => {
                try {
                  const page = await api.adminStartups(startupsCursor);
                  setStartups((prev) => [...prev, ...page.data]);
                  setStartupsCursor(page.next_cursor);
                } catch (err) {
                  setNotice(`⚠️ ${errorMessage(err)}`);
                }
              })()
            }
          >
            Load more startups
          </button>
        </p>
      )}

      <h2 className="section-title">🎟️ Give-to-get waiver</h2>
      <form
        className="form composer"
        onSubmit={(e) => {
          e.preventDefault();
          void waive(true);
        }}
      >
        <div className="form-field">
          <label htmlFor="waive-handle">User handle</label>
          <input
            id="waive-handle"
            type="text"
            placeholder="@early_sensei"
            value={waiveHandle}
            onChange={(e) => setWaiveHandle(e.target.value)}
          />
          <p className="field-hint">
            Waiving lets an early user submit a startup before posting 2 attacks.
          </p>
        </div>
        <p className="admin-actions">
          <button type="submit" className="btn btn-primary" disabled={waiveBusy || !waiveHandle.trim()}>
            {waiveBusy ? 'Working…' : 'Waive give-to-get'}
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            disabled={waiveBusy || !waiveHandle.trim()}
            onClick={() => void waive(false)}
          >
            Remove waiver
          </button>
        </p>
      </form>

      <h2 className="section-title">🧾 Audit log</h2>
      {audit.length === 0 ? (
        <p className="empty">No admin actions recorded yet.</p>
      ) : (
        <ul className="audit-list">
          {audit.map((entry) => (
            <li key={entry.id}>
              <time dateTime={entry.created_at}>
                {new Date(entry.created_at).toLocaleString('en-IN')}
              </time>{' '}
              — <strong>@{entry.admin_handle}</strong> {entry.action.replace(/_/g, ' ')}{' '}
              ({entry.target_type} {entry.target_id.slice(0, 8)}…)
              {Object.keys(entry.details).length > 0 &&
                ` ${JSON.stringify(entry.details)}`}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
