export function clampHp(hp: number): number {
  return Math.min(100, Math.max(0, hp));
}

export function hpTone(hp: number): 'hp-high' | 'hp-mid' | 'hp-low' {
  const clamped = clampHp(hp);
  return clamped > 70 ? 'hp-high' : clamped > 40 ? 'hp-mid' : 'hp-low';
}

export default function HpBar({ hp, large = false }: { hp: number; large?: boolean }) {
  const clamped = clampHp(hp);
  const tone = hpTone(hp);
  return (
    <div className={`hp ${large ? 'hp-large' : ''}`}>
      <div className="hp-label">
        <span>HP</span>
        <span aria-hidden="true">{clamped}/100</span>
      </div>
      <div
        className="hp-track"
        role="progressbar"
        aria-valuenow={clamped}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={`Startup HP: ${clamped} out of 100`}
      >
        <div className={`hp-fill ${tone}`} style={{ width: `${clamped}%` }} />
        <div className="hp-segments" aria-hidden="true" />
      </div>
    </div>
  );
}
