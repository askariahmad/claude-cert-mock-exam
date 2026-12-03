export interface DomainRadarDatum {
  id: string;
  name: string;
  correct: number;
  total: number;
  pct: number;
}

interface DomainRadarChartProps {
  domains: readonly DomainRadarDatum[];
  size?: 'compact' | 'large';
  onClick?: () => void;
  ariaLabel?: string;
}

export function DomainRadarChart({
  domains,
  size = 'compact',
  onClick,
  ariaLabel,
}: DomainRadarChartProps) {
  const isLarge = size === 'large';
  const vw = isLarge ? 420 : 320;
  const vh = isLarge ? 320 : 250;
  const cx = vw / 2;
  const cy = isLarge ? 152 : 124;
  const maxR = isLarge ? 108 : 88;
  const n = domains.length;

  const pointAt = (idx: number, pctVal: number) => {
    const angle = -Math.PI / 2 + (idx * 2 * Math.PI) / n;
    const r = (Math.max(0, Math.min(100, pctVal)) / 100) * maxR;
    return { x: cx + r * Math.cos(angle), y: cy + r * Math.sin(angle) };
  };

  const ringPoints = (pctVal: number) =>
    domains
      .map((_, i) => {
        const p = pointAt(i, pctVal);
        return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
      })
      .join(' ');

  const colorFor = (d: DomainRadarDatum) =>
    d.total === 0
      ? 'var(--ink-muted)'
      : d.pct >= 80
        ? 'var(--pass)'
        : d.pct >= 72
          ? 'var(--warn)'
          : 'var(--fail)';

  const svg = (
    <svg
      role="img"
      aria-label={ariaLabel ?? `Domain skill radar chart across ${n} domains with 72% passing threshold`}
      viewBox={`0 0 ${vw} ${vh}`}
      style={{
        width: '100%',
        maxWidth: isLarge ? '580px' : '340px',
        height: 'auto',
        display: 'block',
        margin: '4px auto 0',
      }}
    >
      {[25, 50, 100].map((ring) => (
        <polygon
          key={ring}
          points={ringPoints(ring)}
          fill="none"
          stroke="var(--border-subtle)"
          strokeWidth="1"
        />
      ))}
      <polygon
        points={ringPoints(72)}
        fill="none"
        stroke="var(--warn)"
        strokeWidth="1.4"
        strokeDasharray="4 3"
      />
      {domains.map((d, i) => {
        const outer = pointAt(i, 100);
        const labelPt = pointAt(i, isLarge ? 122 : 120);
        const spokeColor = d.total > 0 ? colorFor(d) : 'var(--border-subtle)';
        return (
          <g key={d.id}>
            <line
              x1={cx}
              y1={cy}
              x2={outer.x}
              y2={outer.y}
              stroke={spokeColor}
              strokeOpacity={d.total > 0 ? 0.45 : 1}
              strokeWidth={d.total > 0 ? 1.5 : 1}
            />
            <text
              x={labelPt.x}
              y={labelPt.y + 4}
              textAnchor="middle"
              fontSize={isLarge ? '12' : '11'}
              fontWeight="600"
              fill={d.total > 0 ? colorFor(d) : 'var(--ink-secondary)'}
            >
              {isLarge && d.total > 0 ? `${d.id} (${d.pct}%)` : d.id}
            </text>
          </g>
        );
      })}
      <polygon
        points={domains
          .map((d, i) => {
            const p = pointAt(i, d.pct);
            return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
          })
          .join(' ')}
        fill="color-mix(in oklab, var(--accent) 22%, transparent)"
        stroke="var(--accent)"
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
      {domains.map((d, i) => {
        const p = pointAt(i, d.pct);
        return (
          <circle
            key={d.id}
            cx={p.x}
            cy={p.y}
            r={isLarge ? '5' : '4'}
            fill={colorFor(d)}
            stroke="var(--bg-surface)"
            strokeWidth="1.4"
          >
            <title>{`${d.id} ${d.name}: ${d.total > 0 ? `${d.pct}% (${d.correct}/${d.total})` : 'Not attempted'}`}</title>
          </circle>
        );
      })}
    </svg>
  );

  return (
    <div style={{ display: 'grid', gap: '8px', justifyItems: 'center' }}>
      {onClick ? (
        <button
          type="button"
          onClick={onClick}
          aria-label="Open full domain analytics"
          style={{
            background: 'transparent',
            border: 'none',
            padding: 0,
            cursor: 'pointer',
            width: '100%',
            display: 'block',
          }}
        >
          {svg}
        </button>
      ) : (
        svg
      )}
      <div className="chip-row" style={{ justifyContent: 'center' }}>
        <span className="badge badge-pass">Strong (&ge;80%)</span>
        <span className="badge badge-warn">Near Cut (72–79%)</span>
        <span className="badge badge-fail">Needs Review (&lt;72%)</span>
      </div>
    </div>
  );
}
