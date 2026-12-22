'use client';

import { useEffect, useId, useMemo, useRef, useState } from 'react';
import type { ChartMetric, ChartPoint } from '@/lib/types';
import { formatKobo, formatCount, formatPoint } from '@/lib/format';

/** Series colors come from the --metric-* tokens so the chart follows the
 * active theme (values are distinct from the CSS token names for two
 * metrics: stored token names are volume/transacted/revenue/profit). */
const METRIC_TOKEN: Record<ChartMetric, string> = {
  value: 'var(--metric-volume)',
  volume: 'var(--metric-transacted)',
  revenue: 'var(--metric-revenue)',
  profit: 'var(--metric-profit)',
};

const METRIC_LABELS: Record<ChartMetric, string> = {
  value: 'Transacted value',
  volume: 'Paid orders',
  revenue: 'Platform revenue',
  profit: 'Platform profit',
};

function pointValue(point: ChartPoint, metric: ChartMetric): number {
  if (metric === 'volume') return Number(point.volume) || 0;
  const raw = metric === 'value' ? point.value : metric === 'revenue' ? point.revenue : point.profit;
  const n = Number(raw);
  return Number.isFinite(n) ? n : 0;
}

export { formatPoint };

/** Smooth SVG line chart (Catmull-Rom -> cubic Bezier), keyboard-accessible
 * points, and a visually-hidden data table. Measured container width keeps
 * text un-distorted (the legacy chart used preserveAspectRatio="none"). */
export function MetricChart({ points, metric }: { points: ChartPoint[]; metric: ChartMetric }) {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const gradientId = useId().replace(/[^a-zA-Z0-9]/g, '');
  const [width, setWidth] = useState(0);
  const [active, setActive] = useState<number | null>(null);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const observer = new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect.width;
      if (w) setWidth(Math.floor(w));
    });
    observer.observe(el);
    setWidth(el.clientWidth);
    return () => observer.disconnect();
  }, []);

  const model = useMemo(() => {
    if (width === 0 || points.length === 0) return null;
    const height = width < 520 ? 210 : 280;
    const pad = { top: 22, right: 14, bottom: 30, left: 14 };
    const innerW = Math.max(width - pad.left - pad.right, 10);
    const innerH = Math.max(height - pad.top - pad.bottom, 10);
    const values = points.map((p) => pointValue(p, metric));
    const max = Math.max(...values, 1);
    const coords = values.map((v, i) => ({
      x: pad.left + (points.length === 1 ? innerW / 2 : (i / (points.length - 1)) * innerW),
      y: pad.top + innerH - (v / max) * innerH,
    }));

    let path = '';
    if (coords.length === 1) {
      path = `M ${coords[0].x} ${coords[0].y}`;
    } else {
      path = `M ${coords[0].x} ${coords[0].y}`;
      for (let i = 0; i < coords.length - 1; i++) {
        const p0 = coords[Math.max(i - 1, 0)];
        const p1 = coords[i];
        const p2 = coords[i + 1];
        const p3 = coords[Math.min(i + 2, coords.length - 1)];
        const c1x = p1.x + (p2.x - p0.x) / 6;
        const c1y = p1.y + (p2.y - p0.y) / 6;
        const c2x = p2.x - (p3.x - p1.x) / 6;
        const c2y = p2.y - (p3.y - p1.y) / 6;
        path += ` C ${c1x.toFixed(1)} ${c1y.toFixed(1)}, ${c2x.toFixed(1)} ${c2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
      }
    }
    const area = `${path} L ${coords[coords.length - 1].x} ${pad.top + innerH} L ${coords[0].x} ${pad.top + innerH} Z`;
    const gridLines = [0.25, 0.5, 0.75, 1].map((f) => pad.top + innerH * (1 - f));
    return { height, pad, innerH, coords, path, area, gridLines, max };
  }, [width, points, metric]);

  const color = METRIC_TOKEN[metric];

  return (
    <div ref={wrapRef} className="svg-chart-wrapper" style={{ height: width > 0 && width < 520 ? 210 : 280 }}>
      {model && points.length > 0 ? (
        <>
          <svg
            width={width}
            height={model.height}
            role="img"
            aria-label={`${METRIC_LABELS[metric]} chart with ${points.length} data points. Latest value ${formatPoint(points[points.length - 1], metric)}.`}
            style={{ display: 'block', maxWidth: '100%' }}
          >
            <defs>
              <linearGradient id={`grad-${gradientId}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" style={{ stopColor: color }} stopOpacity={0.28} />
                <stop offset="100%" style={{ stopColor: color }} stopOpacity={0.02} />
              </linearGradient>
            </defs>
            {model.gridLines.map((y, i) => (
              <line key={i} x1={model.pad.left} x2={width - model.pad.right} y1={y} y2={y} style={{ stroke: 'var(--chart-grid)' }} strokeDasharray="3 4" />
            ))}
            <path d={model.area} fill={`url(#grad-${gradientId})`} stroke="none" />
            <path d={model.path} fill="none" style={{ stroke: color }} strokeWidth={2.5} strokeLinecap="round" />
            {model.coords.map((c, i) => {
              const labelEvery = width < 440 ? 2 : 1;
              return (
                <g key={i}>
                  {(i % labelEvery === 0 || i === model.coords.length - 1) && (
                    <text x={c.x} y={model.height - 8} textAnchor="middle" fontSize="11" style={{ fill: 'var(--text-subtle)' }}>
                      {points[i].label}
                    </text>
                  )}
                  <g
                    className="chart-point"
                    tabIndex={0}
                    role="button"
                    aria-label={`${points[i].label}: ${formatPoint(points[i], metric)}. ${formatCount(points[i].volume)} paid orders, platform revenue ${formatKobo(points[i].revenue)}.`}
                    onMouseEnter={() => setActive(i)}
                    onMouseLeave={() => setActive(null)}
                    onFocus={() => setActive(i)}
                    onBlur={() => setActive(null)}
                  >
                    <circle cx={c.x} cy={c.y} r="12" fill="transparent" />
                    <circle className="chart-point-ring" cx={c.x} cy={c.y} r={active === i ? 6 : 4} style={{ fill: 'var(--bg-card)', stroke: color }} strokeWidth={2} />
                  </g>
                </g>
              );
            })}
          </svg>
          {active !== null && model.coords[active] ? (
            <div
              className="chart-tooltip"
              style={{
                left: Math.min(Math.max(model.coords[active].x - 70, 4), Math.max(width - 170, 4)),
                top: Math.max(model.coords[active].y - 92, 0),
              }}
            >
              <strong>{points[active].label}</strong>
              <br />
              {METRIC_LABELS[metric]}: {formatPoint(points[active], metric)}
              <br />
              Paid orders: {formatCount(points[active].volume)}
              <br />
              Revenue: {formatKobo(points[active].revenue)}
            </div>
          ) : null}
          <table className="sr-only">
            <caption>{METRIC_LABELS[metric]} by period</caption>
            <thead>
              <tr>
                <th>Period</th>
                <th>{METRIC_LABELS[metric]}</th>
                <th>Paid orders</th>
              </tr>
            </thead>
            <tbody>
              {points.map((p, i) => (
                <tr key={i}>
                  <td>{p.label}</td>
                  <td>{formatPoint(p, metric)}</td>
                  <td>{formatCount(p.volume)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      ) : (
        <div className="skeleton" style={{ height: '100%' }} aria-hidden="true" />
      )}
    </div>
  );
}
