import { useRef, useState, useMemo, useEffect } from 'preact/hooks';
import { dayDiff, fmtShort, fmtDate } from '../lib/util.js';

function useWidth() {
  const r = useRef();
  const [w, setW] = useState(340);
  useEffect(() => {
    if (!r.current) return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(200, e.contentRect.width)));
    ro.observe(r.current);
    return () => ro.disconnect();
  }, []);
  return [r, w];
}

function niceTicks(min, max, count = 4) {
  const span = max - min || 1;
  const raw = span / count;
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => span / s <= count + 1) || mag * 10;
  const start = Math.ceil(min / step) * step;
  const ticks = [];
  for (let v = start; v <= max + 1e-9; v += step) ticks.push(Math.round(v * 1000) / 1000);
  return ticks;
}

/**
 * Liniendiagramm über Datumsachse.
 * series: [{ key, label, color, kind: 'line'|'dots', points: [{x:'YYYY-MM-DD', y}] }]
 */
export function LineChart({ series, goal, goalLabel = 'Ziel', height = 210, yFmt = (v) => v.toLocaleString('de-DE'), unit = '', tipExtra }) {
  const [ref, width] = useWidth();
  const [hover, setHover] = useState(null);
  const padL = 40;
  const padR = 10;
  const padT = 14;
  const padB = 24;

  const data = useMemo(() => {
    const allPts = series.flatMap((s) => s.points);
    if (!allPts.length) return null;
    const dates = [...new Set(allPts.map((p) => p.x))].sort();
    const x0 = dates[0];
    const xN = dates[dates.length - 1];
    const spanDays = Math.max(1, dayDiff(x0, xN));
    let ys = allPts.map((p) => p.y);
    if (goal !== undefined && goal !== null) ys = ys.concat(goal);
    let ymin = Math.min(...ys);
    let ymax = Math.max(...ys);
    const pad = Math.max((ymax - ymin) * 0.12, Math.abs(ymax) * 0.01, 0.5);
    ymin -= pad;
    ymax += pad;
    return { dates, x0, spanDays, ymin, ymax };
  }, [series, goal]);

  if (!data) return <div class="empty small">Noch keine Daten</div>;
  const { dates, x0, spanDays, ymin, ymax } = data;
  const iw = width - padL - padR;
  const ih = height - padT - padB;
  const sx = (d) => padL + (dates.length === 1 ? iw / 2 : (dayDiff(x0, d) / spanDays) * iw);
  const sy = (v) => padT + (1 - (v - ymin) / (ymax - ymin)) * ih;
  const ticks = niceTicks(ymin, ymax, 4);

  // x-Beschriftungen: ca. 4
  const xl = [];
  const nX = Math.min(4, dates.length);
  for (let i = 0; i < nX; i++) {
    const idx = nX === 1 ? 0 : Math.round((i * (dates.length - 1)) / (nX - 1));
    xl.push(dates[idx]);
  }

  const onMove = (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = (e.touches ? e.touches[0].clientX : e.clientX) - rect.left;
    let best = null;
    let bd = Infinity;
    for (const d of dates) {
      const dd = Math.abs(sx(d) - px);
      if (dd < bd) {
        bd = dd;
        best = d;
      }
    }
    setHover(best);
  };

  const hoverVals = hover
    ? series.map((s) => ({ s, p: s.points.find((p) => p.x === hover) })).filter((v) => v.p)
    : [];

  return (
    <div class="chart" ref={ref}>
      <svg
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        onPointerMove={onMove}
        onPointerDown={onMove}
        onPointerLeave={() => setHover(null)}
        role="img"
        aria-label={series.map((s) => s.label).join(', ')}
      >
        {ticks.map((t) => (
          <g>
            <line class="grid" x1={padL} x2={width - padR} y1={sy(t)} y2={sy(t)} />
            <text class="axis-t" x={padL - 6} y={sy(t) + 4} text-anchor="end">
              {yFmt(t)}
            </text>
          </g>
        ))}
        {xl.map((d, i) => (
          <text class="axis-t" x={sx(d)} y={height - 6} text-anchor={i === 0 && xl.length > 1 ? 'start' : i === xl.length - 1 && xl.length > 1 ? 'end' : 'middle'}>
            {fmtShort(d)}
          </text>
        ))}
        {goal !== undefined && goal !== null && (
          <g>
            <line x1={padL} x2={width - padR} y1={sy(goal)} y2={sy(goal)} stroke="var(--accent)" stroke-width="1.5" stroke-dasharray="5 5" opacity=".8" />
            <text x={width - padR} y={sy(goal) - 5} text-anchor="end" fill="var(--accent)" font-size="11" font-weight="700">
              {goalLabel}
            </text>
          </g>
        )}
        {series.map((s) =>
          s.kind === 'dots' ? (
            <g>
              {s.points.map((p) => (
                <circle cx={sx(p.x)} cy={sy(p.y)} r={s.points.length > 60 ? 2.5 : 4} fill={s.color} opacity={s.opacity ?? 0.55} />
              ))}
            </g>
          ) : (
            <g>
              <path
                d={s.points.map((p, i) => `${i ? 'L' : 'M'}${sx(p.x).toFixed(1)},${sy(p.y).toFixed(1)}`).join('')}
                fill="none"
                stroke={s.color}
                stroke-width="2.5"
                stroke-linejoin="round"
                stroke-linecap="round"
              />
              {s.points.length <= 40 &&
                s.points.map((p) => <circle cx={sx(p.x)} cy={sy(p.y)} r="4" fill={s.color} stroke="var(--surface)" stroke-width="2" />)}
            </g>
          )
        )}
        {hover && (
          <g>
            <line x1={sx(hover)} x2={sx(hover)} y1={padT} y2={padT + ih} stroke="var(--text-3)" stroke-width="1" />
            {hoverVals.map(({ s, p }) => (
              <circle cx={sx(p.x)} cy={sy(p.y)} r="5.5" fill={s.color} stroke="var(--surface)" stroke-width="2" />
            ))}
          </g>
        )}
      </svg>
      {hover && hoverVals.length > 0 && (
        <div class="chart-tip" style={{ left: Math.min(Math.max(sx(hover), 70), width - 70) + 'px' }}>
          <div class="muted">{fmtDate(hover)}</div>
          {hoverVals.map(({ s, p }) => (
            <div>
              <span class="dot" style={{ background: s.color, marginRight: '6px' }} />
              {s.label}: <b>{yFmt(p.y)}{unit}</b>
            </div>
          ))}
          {tipExtra && tipExtra(hover)}
        </div>
      )}
      {series.length > 1 && (
        <div class="legend">
          {series.map((s) => (
            <span>
              {s.kind === 'dots' ? <span class="dot" style={{ background: s.color, opacity: 0.7 }} /> : <span class="lg-line" style={{ background: s.color }} />}
              {s.label}
            </span>
          ))}
          {goal !== undefined && goal !== null && (
            <span>
              <span class="lg-dash" style={{ borderColor: 'var(--accent)' }} />
              {goalLabel}
            </span>
          )}
        </div>
      )}
    </div>
  );
}

/** Balkendiagramm. bars: [{ label, value, tip }] */
export function BarChart({ bars, height = 170, color = 'var(--s1)', yFmt = (v) => v.toLocaleString('de-DE'), unit = '', target }) {
  const [ref, width] = useWidth();
  const [hover, setHover] = useState(null);
  const padL = 34;
  const padR = 6;
  const padT = 12;
  const padB = 22;
  const iw = width - padL - padR;
  const ih = height - padT - padB;
  const maxV = Math.max(1, ...bars.map((b) => b.value), target || 0) * 1.1;
  const ticks = niceTicks(0, maxV, 3);
  const bw = iw / bars.length;
  const gap = Math.min(8, bw * 0.3);
  const sy = (v) => padT + (1 - v / maxV) * ih;
  const every = bars.length > 8 ? Math.ceil(bars.length / 6) : 1;
  return (
    <div class="chart" ref={ref}>
      <svg height={height} viewBox={`0 0 ${width} ${height}`} onPointerLeave={() => setHover(null)} role="img">
        {ticks.map((t) => (
          <g>
            <line class="grid" x1={padL} x2={width - padR} y1={sy(t)} y2={sy(t)} />
            <text class="axis-t" x={padL - 6} y={sy(t) + 4} text-anchor="end">
              {yFmt(t)}
            </text>
          </g>
        ))}
        {target ? <line x1={padL} x2={width - padR} y1={sy(target)} y2={sy(target)} stroke="var(--accent)" stroke-dasharray="5 5" stroke-width="1.5" /> : null}
        {bars.map((b, i) => {
          const x = padL + i * bw + gap / 2;
          const w = Math.max(2, bw - gap);
          const y = sy(b.value);
          const h = padT + ih - y;
          const r = Math.min(4, w / 2, h);
          return (
            <g onPointerEnter={() => setHover(i)} onPointerDown={() => setHover(i)}>
              <rect x={padL + i * bw} y={padT} width={bw} height={ih} fill="transparent" />
              {b.value > 0 && (
                <path
                  d={`M${x},${padT + ih} V${y + r} Q${x},${y} ${x + r},${y} H${x + w - r} Q${x + w},${y} ${x + w},${y + r} V${padT + ih} Z`}
                  fill={color}
                  opacity={hover === null || hover === i ? 1 : 0.55}
                />
              )}
              {i % every === 0 && (
                <text class="axis-t" x={x + w / 2} y={height - 6} text-anchor="middle">
                  {b.label}
                </text>
              )}
            </g>
          );
        })}
      </svg>
      {hover !== null && bars[hover] && (
        <div class="chart-tip" style={{ left: Math.min(Math.max(padL + hover * bw + bw / 2, 60), width - 60) + 'px' }}>
          <div class="muted">{bars[hover].tip || bars[hover].label}</div>
          <b>
            {yFmt(bars[hover].value)}
            {unit}
          </b>
        </div>
      )}
    </div>
  );
}
