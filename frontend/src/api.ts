/**
 * Roast My Startup API client (Step 4). Talks to the real backend only —
 * there is no mock mode anymore (mock data deleted in Step 4).
 *
 * Base URL: VITE_API_BASE_URL baked at build time (see .env.example).
 * Auth: httpOnly session cookie (credentials: 'include'). CSRF token comes
 * from GET /auth/me and is kept in memory only (never localStorage),
 * sent as x-csrf-token on every mutation. Cross-site prod (Cloudflare
 * Pages + Render) cannot read the backend's csrf cookie from JS, which is
 * why the token travels in the /auth/me JSON (strict-CORS origin only).
 */
import type {
  Attack,
  AuditEntry,
  CreateAttackRequest,
  CreateReportRequest,
  CreateStartupRequest,
  CreateUpdateRequest,
  FeedResponse,
  FeedTab,
  MeResponse,
  Paginated,
  ProfileResponse,
  Report,
  Startup,
  StartupDetail,
  StartupUpdate,
  User,
  VoteKind,
  VoteResponse,
} from './types';

export const API_BASE: string = (
  import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:8080'
).replace(/\/$/, '');

/** Typed API failure carrying the contract error envelope. */
export class ApiFailure extends Error {
  status: number;
  code: string;
  fields?: Record<string, string>;
  /** True when the backend could not be reached at all (network/CORS/down). */
  unreachable: boolean;

  constructor(opts: {
    status: number;
    code: string;
    message: string;
    fields?: Record<string, string>;
    unreachable?: boolean;
  }) {
    super(opts.message);
    this.status = opts.status;
    this.code = opts.code;
    this.fields = opts.fields;
    this.unreachable = opts.unreachable ?? false;
  }
}

/** Human UI copy for an error — honest about unreachable vs rejected. */
export function errorMessage(err: unknown): string {
  if (err instanceof ApiFailure) {
    if (err.unreachable) {
      return 'The arena server is unreachable right now (it may be waking up from sleep on the free tier). Wait a few seconds and retry.';
    }
    return err.message;
  }
  return 'Something went wrong. Try again.';
}

let csrfToken: string | null = null;

async function rawRequest<T>(path: string, init: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      ...init,
      credentials: 'include',
      headers: {
        ...(init.body ? { 'Content-Type': 'application/json' } : {}),
        ...(csrfToken && init.method && init.method !== 'GET'
          ? { 'x-csrf-token': csrfToken }
          : {}),
        ...(init.headers ?? {}),
      },
    });
  } catch {
    throw new ApiFailure({
      status: 0,
      code: 'unreachable',
      message: 'Backend unreachable.',
      unreachable: true,
    });
  }
  if (res.status === 204) return undefined as T;
  let body: unknown = null;
  try {
    body = await res.json();
  } catch {
    /* non-JSON body handled below */
  }
  if (!res.ok) {
    const envelope = (body as { error?: { code?: string; message?: string; fields?: Record<string, string> } } | null)?.error;
    throw new ApiFailure({
      status: res.status,
      code: envelope?.code ?? 'internal',
      message: envelope?.message ?? `Request failed (${res.status}).`,
      fields: envelope?.fields,
    });
  }
  return body as T;
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const isMutation = !!init.method && init.method !== 'GET';
  if (isMutation && !csrfToken) {
    // First mutation after page load: learn the token (also confirms login).
    await api.me().catch(() => null);
  }
  try {
    return await rawRequest<T>(path, init);
  } catch (err) {
    // Stale CSRF (e.g. session rotated in another tab): refresh once, retry.
    if (
      isMutation &&
      err instanceof ApiFailure &&
      err.status === 403 &&
      /csrf/i.test(err.message)
    ) {
      const me = await api.me().catch(() => null);
      if (me) return rawRequest<T>(path, init);
    }
    throw err;
  }
}

const post = <T>(path: string, body?: unknown) =>
  request<T>(path, {
    method: 'POST',
    body: body === undefined ? undefined : JSON.stringify(body),
  });

export const api = {
  /** Current user + CSRF token; throws ApiFailure 401 when logged out. */
  async me(): Promise<MeResponse> {
    const me = await rawRequest<MeResponse>('/auth/me', { method: 'GET' });
    csrfToken = me.csrf_token;
    return me;
  },

  async logout(): Promise<void> {
    await post<void>('/auth/logout');
    csrfToken = null;
  },

  /** Full-page OAuth start URLs (backend redirects to provider). */
  oauthUrl(provider: 'google' | 'github'): string {
    return `${API_BASE}/auth/${provider}`;
  },

  feed(tab: FeedTab, cursor?: string | null): Promise<FeedResponse> {
    const params = new URLSearchParams({ tab, limit: '20' });
    if (cursor) params.set('cursor', cursor);
    return request<FeedResponse>(`/startups?${params.toString()}`);
  },

  startup(id: string): Promise<StartupDetail> {
    return request<StartupDetail>(`/startups/${encodeURIComponent(id)}`);
  },

  createStartup(body: CreateStartupRequest): Promise<Startup> {
    return post<Startup>('/startups', body);
  },

  createAttack(startupId: string, body: CreateAttackRequest): Promise<Attack> {
    return post<Attack>(`/startups/${encodeURIComponent(startupId)}/attacks`, body);
  },

  vote(attackId: string, kind: VoteKind, active: boolean): Promise<VoteResponse> {
    return post<VoteResponse>(`/attacks/${encodeURIComponent(attackId)}/vote`, {
      kind,
      active,
    });
  },

  createUpdate(startupId: string, body: CreateUpdateRequest): Promise<StartupUpdate> {
    return post<StartupUpdate>(`/startups/${encodeURIComponent(startupId)}/updates`, body);
  },

  createReport(body: CreateReportRequest): Promise<Report> {
    return post<Report>('/reports', body);
  },

  profile(handle: string): Promise<ProfileResponse> {
    return request<ProfileResponse>(`/users/${encodeURIComponent(handle)}`);
  },

  // ---- admin (403 for non-admins; UI hides the screen, API enforces) ----
  adminReports(status: string, cursor?: string | null): Promise<Paginated<Report>> {
    const params = new URLSearchParams({ status, limit: '20' });
    if (cursor) params.set('cursor', cursor);
    return request<Paginated<Report>>(`/admin/reports?${params.toString()}`);
  },

  adminResolveReport(id: string, status: 'actioned' | 'dismissed'): Promise<Report> {
    return post<Report>(`/admin/reports/${encodeURIComponent(id)}/resolve`, { status });
  },

  adminStartups(cursor?: string | null): Promise<Paginated<Startup>> {
    const params = new URLSearchParams({ status: 'all', limit: '20' });
    if (cursor) params.set('cursor', cursor);
    return request<Paginated<Startup>>(`/admin/startups?${params.toString()}`);
  },

  adminSetStartupHidden(id: string, hidden: boolean): Promise<Startup> {
    return post<Startup>(
      `/admin/startups/${encodeURIComponent(id)}/${hidden ? 'hide' : 'unhide'}`,
    );
  },

  adminSetAttackHidden(id: string, hidden: boolean): Promise<Attack> {
    return post<Attack>(`/admin/attacks/${encodeURIComponent(id)}/${hidden ? 'hide' : 'unhide'}`);
  },

  adminSetBoss(startupId: string): Promise<Startup> {
    return post<Startup>('/admin/boss-of-day', { startup_id: startupId });
  },

  adminWaiveGiveToGet(userId: string, waived: boolean): Promise<User> {
    return post<User>(`/admin/users/${encodeURIComponent(userId)}/waive-give-to-get`, {
      waived,
    });
  },

  adminAuditLog(cursor?: string | null): Promise<Paginated<AuditEntry>> {
    const params = new URLSearchParams({ limit: '20' });
    if (cursor) params.set('cursor', cursor);
    return request<Paginated<AuditEntry>>(`/admin/audit-log?${params.toString()}`);
  },
};

/** Give-to-get rule (contract): 2 attacks posted, or admin-waived. */
export const GIVE_TO_GET_REQUIRED = 2;
export function giveToGetMet(user: User): boolean {
  return user.give_to_get_waived || user.attack_count >= GIVE_TO_GET_REQUIRED;
}
