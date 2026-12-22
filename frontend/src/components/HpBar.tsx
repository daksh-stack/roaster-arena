export default function HpBar({ hp, large = false }: { hp: number; large?: boolean }) {
  const clamped = Math.min(100, Math.max(0, hp));
  const tone = clamped > 70 ? 'hp-high' : clamped > 40 ? 'hp-mid' : 'hp-low';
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
