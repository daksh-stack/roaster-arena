import { useState } from 'react';
/**
 * Avatar: OAuth avatar_url when present and http/https (lazy, no-referrer,
 * falls back on error), else original SVG initial on a manga panel colour
 * picked deterministically from the handle.
 */
const COLORS = ['#ff2e88', '#00b8d4', '#ffd23f', '#7c4dff', '#2ee66b', '#ff7a1a'];

export default function Avatar({
  handle,
  avatarUrl,
  size = 56,
}: {
  handle: string;
  avatarUrl?: string | null;
  size?: number;
}) {
  const [failed, setFailed] = useState(false);
  let safe = false;
  if (avatarUrl) {
    try {
      const parsed = new URL(avatarUrl);
      safe = parsed.protocol === 'http:' || parsed.protocol === 'https:';
    } catch {
      safe = false;
    }
  }
  if (avatarUrl && safe && !failed) {
    return (
      <img
        className="avatar avatar-img"
        src={avatarUrl}
        alt={`Avatar for @${handle}`}
        width={size}
        height={size}
        loading="lazy"
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
      />
    );
  }
  const color = COLORS[[...handle].reduce((sum, ch) => sum + ch.charCodeAt(0), 0) % COLORS.length];
  const initial = (handle.replace(/^@/, '')[0] ?? '?').toUpperCase();
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      role="img"
      aria-label={`Avatar for @${handle}`}
      className="avatar"
    >
      <rect x="3" y="3" width="58" height="58" rx="12" fill={color} stroke="#14102e" strokeWidth="4" />
      <path d="M6 52 L30 6 L40 6 L16 52 Z" fill="#ffffff" opacity="0.28" />
      <text
        x="32"
        y="43"
        textAnchor="middle"
        fontFamily="'Bangers','Arial Black',sans-serif"
        fontSize="32"
        fill="#14102e"
      >
        {initial}
      </text>
    </svg>
  );
}
