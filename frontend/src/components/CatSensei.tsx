/**
 * Original cat sensei mascot — drawn for Roast My Startup, not based on any
 * existing anime character. Inline SVG so Step 1 needs no image assets.
 */
export default function CatSensei({ size = 72 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 120 120"
      role="img"
      aria-label="Roast My Startup cat sensei mascot"
      className="cat-sensei"
    >
      {/* ears */}
      <path d="M28 42 L22 14 L50 30 Z" fill="#ffd23f" stroke="#14102e" strokeWidth="5" strokeLinejoin="round" />
      <path d="M92 42 L98 14 L70 30 Z" fill="#ffd23f" stroke="#14102e" strokeWidth="5" strokeLinejoin="round" />
      <path d="M31 36 L28 22 L43 30 Z" fill="#ff2e88" />
      <path d="M89 36 L92 22 L77 30 Z" fill="#ff2e88" />
      {/* head */}
      <ellipse cx="60" cy="66" rx="42" ry="38" fill="#fff7e6" stroke="#14102e" strokeWidth="5" />
      {/* headband */}
      <path d="M20 52 Q60 34 100 52 L100 40 Q60 22 20 40 Z" fill="#ff2e88" stroke="#14102e" strokeWidth="4" strokeLinejoin="round" />
      <circle cx="60" cy="40" r="7" fill="#00e5ff" stroke="#14102e" strokeWidth="3.5" />
      {/* headband tails */}
      <path d="M100 44 L114 58 L102 62 Z" fill="#ff2e88" stroke="#14102e" strokeWidth="3.5" strokeLinejoin="round" />
      {/* eyes: one wink, one determined */}
      <path d="M36 68 Q44 62 52 68" fill="none" stroke="#14102e" strokeWidth="4.5" strokeLinecap="round" />
      <circle cx="76" cy="66" r="5" fill="#14102e" />
      <circle cx="78" cy="64" r="1.8" fill="#ffffff" />
      {/* nose + mouth */}
      <path d="M56 78 L64 78 L60 83 Z" fill="#ff2e88" stroke="#14102e" strokeWidth="2.5" strokeLinejoin="round" />
      <path d="M60 83 Q60 89 52 89 M60 83 Q60 89 68 89" fill="none" stroke="#14102e" strokeWidth="3.5" strokeLinecap="round" />
      {/* whiskers */}
      <path d="M14 74 L34 76 M16 86 L34 82 M106 74 L86 76 M104 86 L86 82" stroke="#14102e" strokeWidth="3" strokeLinecap="round" />
      {/* cheek marks */}
      <circle cx="36" cy="82" r="5" fill="#ffb3d1" opacity="0.8" />
      <circle cx="84" cy="82" r="5" fill="#ffb3d1" opacity="0.8" />
    </svg>
  );
}
