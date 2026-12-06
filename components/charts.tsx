import React, { useId, useMemo, useState } from 'react';

/** Tiny dependency-free SVG charts. All of them render only the data they are given. */

export const Sparkline: React.FC<{ data: number[]; height?: number; className?: string; fill?: boolean; showLast?: boolean }> = ({ data, height = 44, className = '', fill = true, showLast = true }) => {
  const id = useId().replace(/:/g, '');
  const W = 200;
  const { line, area, last } = useMemo(() => {
    if (data.length < 2) return { line: '', area: '', last: null as null | [number, number] };
    const min = Math.min(...data), max = Math.max(...data);
    const span = max - min || 1;
    const pts = data.map((v, i) => [ (i / (data.length - 1)) * W, height - 4 - ((v - min) / span) * (height - 10) ] as [number, number]);
    const d = pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');
    return { line: d, area: `${d} L${W},${height} L0,${height} Z`, last: pts[pts.length - 1] };
  }, [data, height]);
  if (data.length < 2) return <div className={`flex items-center text-[10px] text-zinc-600 font-semibold ${className}`} style={{ height }}>collecting data…</div>;
  return (
    <svg viewBox={`0 0 ${W} ${height}`} preserveAspectRatio="none" className={className} style={{ width: '100%', height }}>
      <defs>
        <linearGradient id={`sg${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" style={{ stopColor: 'var(--primary-color)', stopOpacity: 0.38 }} />
          <stop offset="1" style={{ stopColor: 'var(--primary-color)', stopOpacity: 0 }} />
        </linearGradient>
        <linearGradient id={`sl${id}`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" style={{ stopColor: 'var(--primary-color)' }} />
          <stop offset="1" style={{ stopColor: 'var(--accent-color)' }} />
        </linearGradient>
      </defs>
      {fill && <path d={area} fill={`url(#sg${id})`} />}
      <path d={line} fill="none" stroke={`url(#sl${id})`} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
      {showLast && last && <circle cx={last[0]} cy={last[1]} r="3.2" style={{ fill: 'var(--accent-color)' }} />}
    </svg>
  );
};

export const BarChart: React.FC<{ data: number[]; labels?: string[]; height?: number; unit?: string }> = ({ data, labels, height = 120, unit = '' }) => {
  const [hover, setHover] = useState<number | null>(null);
  if (!data.length) return <div className="flex items-center justify-center text-[11px] text-zinc-600 font-semibold" style={{ height }}>waiting for ledgers…</div>;
  const max = Math.max(...data, 1);
  return (
    <div className="relative" style={{ height }}>
      <div className="absolute inset-0 flex items-end gap-[3px]">
        {data.map((v, i) => (
          <div key={i} className="flex-1 min-w-0 h-full flex items-end" onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}>
            <div className="w-full rounded-t-[3px] transition-all duration-500" style={{ height: `${Math.max(3, (v / max) * 100)}%`, background: hover === i ? 'var(--accent-color)' : 'var(--primary-gradient)', opacity: hover == null || hover === i ? 1 : 0.55 }} />
          </div>
        ))}
      </div>
      {hover != null && (
        <div className="absolute -top-1 right-0 text-[11px] font-bold text-white bg-black/70 border border-white/10 rounded-lg px-2.5 py-1 num pointer-events-none">
          {labels?.[hover] ? `${labels[hover]} · ` : ''}{data[hover].toLocaleString()}{unit}
        </div>
      )}
    </div>
  );
};

export const Gauge: React.FC<{ value: number; max: number; label: string; sub?: string; size?: number }> = ({ value, max, label, sub, size = 120 }) => {
  const r = 46, c = 2 * Math.PI * r;
  const pct = Math.max(0, Math.min(1, value / (max || 1)));
  const id = useId().replace(/:/g, '');
  return (
    <div className="relative" style={{ width: size, height: size }}>
      <svg viewBox="0 0 120 120" className="-rotate-90" style={{ width: size, height: size }}>
        <defs><linearGradient id={`g${id}`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" style={{ stopColor: 'var(--primary-color)' }} /><stop offset="1" style={{ stopColor: 'var(--accent-color)' }} /></linearGradient></defs>
        <circle cx="60" cy="60" r={r} fill="none" stroke="rgba(255,255,255,.07)" strokeWidth="10" />
        <circle cx="60" cy="60" r={r} fill="none" stroke={`url(#g${id})`} strokeWidth="10" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - pct)} style={{ transition: 'stroke-dashoffset 1s cubic-bezier(.22,1,.36,1)', filter: 'drop-shadow(0 0 6px var(--primary-glow))' }} />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <div className="text-lg font-extrabold text-white num leading-none">{label}</div>
        {sub && <div className="text-[9.5px] font-bold uppercase tracking-[0.14em] text-zinc-500 mt-1">{sub}</div>}
      </div>
    </div>
  );
};

/** A metric tile: value, caption and an optional live sparkline. */
export const MetricTile: React.FC<{ label: string; value: React.ReactNode; hint?: React.ReactNode; series?: number[]; icon?: React.ReactNode; pending?: boolean }> = ({ label, value, hint, series, icon, pending }) => (
  <div className="surface p-5 relative overflow-hidden group">
    <div className="absolute -right-8 -top-8 w-28 h-28 rounded-full bg-primary/10 blur-2xl group-hover:bg-primary/20 transition-colors" />
    <div className="relative flex items-center justify-between mb-2.5">
      <span className="text-[10px] font-extrabold uppercase tracking-[0.2em] text-zinc-500">{label}</span>
      {icon && <span className="text-primary/80">{icon}</span>}
    </div>
    <div className={`relative text-2xl font-extrabold tracking-tight num truncate ${pending ? 'text-zinc-600' : 'text-white'}`}>{value}</div>
    {hint && <div className="relative text-[11px] text-zinc-500 mt-1 font-medium truncate">{hint}</div>}
    {series && <div className="relative mt-3 -mx-1"><Sparkline data={series} height={38} /></div>}
  </div>
);
