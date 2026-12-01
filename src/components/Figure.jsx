import { useEffect, useRef, useState } from 'preact/hooks';
import { FLOOR } from '../data/stretches.js';

const KEYS = ['head', 'neck', 'mid', 'hip', 'shL', 'elL', 'haL', 'shR', 'elR', 'haR', 'hpL', 'knL', 'ftL', 'hpR', 'knR', 'ftR'];

function expand(p) {
  const o = { ...p };
  o.shL = p.shL || p.sh;
  o.shR = p.shR || p.sh;
  o.elL = p.elL || p.el;
  o.elR = p.elR || p.el;
  o.haL = p.haL || p.ha;
  o.haR = p.haR || p.ha;
  o.hpL = p.hpL || p.hp || p.hip;
  o.hpR = p.hpR || p.hp || p.hip;
  o.knL = p.knL || p.kn;
  o.knR = p.knR || p.kn;
  o.ftL = p.ftL || p.ft;
  o.ftR = p.ftR || p.ft;
  if (!o.mid) o.mid = [(o.neck[0] + o.hip[0]) / 2, (o.neck[1] + o.hip[1]) / 2];
  return o;
}

const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

function interp(A, B, t) {
  const o = {};
  for (const k of KEYS) o[k] = lerp(A[k], B[k], t);
  return o;
}

const line = (a, b, far) => <line class={'bone' + (far ? ' far' : '')} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} />;
const path = (pts, far) => (
  <path class={'bone' + (far ? ' far' : '')} d={'M' + pts.map((p) => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' L')} />
);

function Limbs({ p, s, far, side }) {
  const sh = p['sh' + s];
  const el = p['el' + s];
  const ha = p['ha' + s];
  const hp = p['hp' + s];
  const kn = p['kn' + s];
  const ft = p['ft' + s];
  const toe = side === 'side' ? 9 : s === 'L' ? -7 : 7;
  const onFloor = ft[1] >= FLOOR - 10 && ft[1] - kn[1] > 25;
  return (
    <g>
      {path([p.neck, sh, el, ha], far)}
      {path([p.hip, hp, kn, ft], far)}
      {onFloor && line(ft, [ft[0] + toe, ft[1]], far)}
    </g>
  );
}

/** Animierte Strichfigur. phase 0..1 steuert die Dehnungstiefe; mirror spiegelt (andere Seite). */
export function Figure({ stretch, animate = true, mirror = false, paused = false, showFocus = true, fixedT }) {
  const [t, setT] = useState(0.5);
  const raf = useRef();
  const start = useRef(performance.now());
  const pausedAt = useRef(null);
  useEffect(() => {
    if (!animate) {
      setT(1);
      return;
    }
    const period = (stretch.tempo || 4) * 1000;
    const loop = (now) => {
      if (pausedAt.current === null) {
        const ph = ((now - start.current) % period) / period;
        setT((1 - Math.cos(ph * 2 * Math.PI)) / 2);
      }
      raf.current = requestAnimationFrame(loop);
    };
    raf.current = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf.current);
  }, [stretch.id, animate]);
  useEffect(() => {
    if (paused) pausedAt.current = performance.now();
    else if (pausedAt.current !== null) {
      start.current += performance.now() - pausedAt.current;
      pausedAt.current = null;
    }
  }, [paused]);

  const A = expand(stretch.A);
  const B = expand(stretch.B);
  const tt = fixedT !== undefined ? fixedT : t;
  const p = interp(A, B, tt);
  const f = stretch.focus ? lerp(stretch.focus.A, stretch.focus.B, tt).concat(stretch.focus.A[2] + (stretch.focus.B[2] - stretch.focus.A[2]) * tt) : null;
  const side = stretch.view;
  const spine = (
    <path class="bone" d={`M${p.neck[0]},${p.neck[1]} Q${2 * p.mid[0] - (p.neck[0] + p.hip[0]) / 2},${2 * p.mid[1] - (p.neck[1] + p.hip[1]) / 2} ${p.hip[0]},${p.hip[1]}`} />
  );
  const headR = 11;
  return (
    <svg class="figure" viewBox="0 0 200 200" role="img" aria-label={stretch.name}>
      <g transform={mirror ? 'translate(200,0) scale(-1,1)' : undefined}>
        <line class="floor" x1="14" x2="186" y1={FLOOR + 4} y2={FLOOR + 4} />
        {stretch.wall && <line class="wall" x1={stretch.wall + 3} x2={stretch.wall + 3} y1="20" y2={FLOOR + 4} />}
        {showFocus && f && <circle class="focus" cx={f[0]} cy={f[1]} r={f[2]} />}
        <Limbs p={p} s="L" far={side === 'side'} side={side} />
        {spine}
        {line(p.neck, [p.head[0] + (p.neck[0] - p.head[0]) * 0.3, p.head[1] + (p.neck[1] - p.head[1]) * 0.3])}
        <Limbs p={p} s="R" far={false} side={side} />
        <circle class="head" cx={p.head[0]} cy={p.head[1]} r={headR} />
      </g>
    </svg>
  );
}
