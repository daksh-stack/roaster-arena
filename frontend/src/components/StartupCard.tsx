import { useState } from 'react';
import type { Startup } from '../types';
import HpBar from './HpBar';

export const ROAST_LABELS: Record<Startup['roast_level'], string> = {
  mild: '🌶 Mild',
  medium: '🌶🌶 Medium',
  extra_spicy: '🌶🌶🌶 Extra spicy',
};

export function ScreenshotPlaceholder({ seed }: { seed: string }) {
  // CSS/SVG placeholder panel — shown when there is no screenshot_url,
  // or the founder-provided image fails to load.
  const hues = ['#ff2e88', '#00e5ff', '#ffd23f', '#7c4dff'];
  const color = hues[[...seed].reduce((sum, ch) => sum + ch.charCodeAt(0), 0) % hues.length];
  return (
    <div className="shot" aria-hidden="true">
      <svg viewBox="0 0 320 150" preserveAspectRatio="none" focusable="false">
        <rect width="320" height="150" fill="#1d1747" />
        {Array.from({ length: 9 }, (_, i) => (
          <line key={i} x1={i * 40} y1="150" x2={i * 40 + 90} y2="0" stroke={color} strokeWidth="2" opacity="0.35" />
        ))}
        <rect x="18" y="16" width="150" height="20" fill={color} />
        <rect x="18" y="48" width="230" height="10" fill="#fff7e6" opacity="0.85" />
        <rect x="18" y="66" width="190" height="10" fill="#fff7e6" opacity="0.55" />
        <rect x="18" y="94" width="96" height="30" fill="#ffd23f" stroke="#14102e" strokeWidth="4" />
        <circle cx="272" cy="104" r="26" fill="none" stroke="#00e5ff" strokeWidth="5" />
      </svg>
      <span className="shot-tag">No screenshot provided</span>
    </div>
  );
}

/** Founder-provided screenshot_url rendered as an image (Step 4).
 *  URL is validated http/https server-side; re-checked here before use.
 *  referrerPolicy + lazy loading limit tracking/weight; onError falls
 *  back to the placeholder panel. Risk note: loading a user-supplied URL
 *  reveals viewer IP to that host — same as any external image. */
export function Screenshot({ startup }: { startup: Startup }) {
  const [failed, setFailed] = useState(false);
  const url = startup.screenshot_url;
  let safe = false;
  if (url) {
    try {
      const parsed = new URL(url);
      safe = parsed.protocol === 'http:' || parsed.protocol === 'https:';
    } catch {
      safe = false;
    }
  }
  if (!url || !safe || failed) return <Screenshot startup={startup} />;
  return (
    <div className="shot">
      <img
        className="shot-img"
        src={url}
        alt={`Screenshot of ${startup.name} (founder-provided)`}
        loading="lazy"
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
      />
    </div>
  );
}

export default function StartupCard({
  startup,
  preview = false,
}: {
  startup: Startup;
  /** Preview cards (Submit flow) render no links — the startup does not exist yet. */
  preview?: boolean;
}) {
  return (
    <article className="card">
      <Screenshot startup={startup} />
      <div className="card-body">
        <div className="card-top">
          <h3 className="card-name">
            {preview ? startup.name : <a href={`#/startup/${startup.id}`}>{startup.name}</a>}
          </h3>
          <span className={`badge badge-${startup.roast_level}`}>{ROAST_LABELS[startup.roast_level]}</span>
        </div>
        <p className="card-pitch">{startup.pitch}</p>
        <HpBar hp={startup.hp} />
        <p className="card-meta">
          <span>⚔️ {startup.attack_count} {startup.attack_count === 1 ? 'attack' : 'attacks'}</span>
          <span aria-hidden="true">·</span>
          <span>
            by{' '}
            {preview ? (
              `@${startup.challenger_handle}`
            ) : (
              <a href={`#/profile/${startup.challenger_handle}`}>@{startup.challenger_handle}</a>
            )}
          </span>
          {startup.attack_count < 3 && <span className="needs-tag">Needs attacks</span>}
        </p>
        {preview ? (
          <span className="card-cta card-cta-preview">Enter the arena → (preview)</span>
        ) : (
          <a className="card-cta" href={`#/startup/${startup.id}`}>
            Enter the arena →
          </a>
        )}
      </div>
    </article>
  );
}
