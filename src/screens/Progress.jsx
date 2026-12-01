import { useEffect, useMemo, useState } from 'preact/hooks';
import { Header, Card, Btn, Stat, Empty, Seg, IconBtn } from '../components/ui.jsx';
import { Icon } from '../components/icons.jsx';
import { LineChart, BarChart } from '../components/charts.jsx';
import { useLive, today, addDays, fmt, fmtMax, fmtDur, fmtDate, fmtShort, useObjectUrl, weekStart, dayDiff } from '../lib/util.js';
import { all } from '../lib/db.js';
import { loadContext } from '../lib/data.js';
import { forecast, exerciseHistory, e1rm, KINDS, pacePerKm, riegel, checkinStreak, countActivities } from '../lib/calc.js';
import { go, replace } from '../lib/router.js';

const TABS = [
  ['gewicht', 'Gewicht'],
  ['kraft', 'Kraft'],
  ['laufen', 'Laufen'],
  ['fotos', 'Fotos'],
  ['routine', 'Routine']
];

export function Progress({ tab }) {
  const ctx = useLive(loadContext, []);
  const exParam = new URLSearchParams(location.hash.split('?')[1] || '').get('ex');
  return (
    <div class="page">
      <Header big title="Fortschritt" />
      <div class="chips fit" style={{ marginBottom: '12px' }}>
        {TABS.map(([k, l]) => (
          <button class={'chip' + (tab === k ? ' on' : '')} onClick={() => replace('/progress?tab=' + k)}>
            {l}
          </button>
        ))}
      </div>
      {ctx && tab === 'gewicht' && <WeightTab ctx={ctx} />}
      {ctx && tab === 'kraft' && <StrengthTab ctx={ctx} initial={exParam} />}
      {ctx && tab === 'laufen' && <RunTab ctx={ctx} />}
      {ctx && tab === 'fotos' && <PhotoTab />}
      {ctx && tab === 'routine' && <RoutineTab ctx={ctx} />}
    </div>
  );
}

/* ================= Gewicht ================= */
function WeightTab({ ctx }) {
  const [range, setRange] = useState(90);
  const { trend, profile } = ctx;
  const goalW = ctx.goals.find((g) => g.type === 'weight')?.target ?? profile?.goalWeight;
  if (!trend.length) return <Empty icon="scale" title="Noch keine Gewichtsdaten" text="Mach jeden Morgen deinen Check-in – hier siehst du dann deinen Trend." />;
  const from = range ? addDays(today(), -range) : '0000';
  const pts = trend.filter((p) => p.date >= from);
  const last = trend[trend.length - 1];
  const at = (days) => {
    const d = addDays(last.date, -days);
    const p = [...trend].reverse().find((x) => x.date <= d);
    return p ? last.trend - p.trend : null;
  };
  const fc = forecast(trend, goalW);
  const d7 = at(7);
  const d30 = at(30);
  const showGoal = goalW && Math.abs(goalW - last.trend) < 15;
  return (
    <div class="stack">
      <Card>
        <div class="hstack between" style={{ marginBottom: '10px' }}>
          <div>
            <div class="small muted">Trendgewicht</div>
            <div class="big-num">
              {fmt(last.trend, 1)} <span class="stat-unit">kg</span>
            </div>
          </div>
          <Seg
            class="small"
            options={[
              { value: 30, label: '1M' },
              { value: 90, label: '3M' },
              { value: 365, label: '1J' },
              { value: 0, label: 'Alle' }
            ]}
            value={range}
            onChange={setRange}
          />
        </div>
        <LineChart
          series={[
            { key: 'w', label: 'Gewicht', color: 'var(--text-3)', kind: 'dots', opacity: 0.9, points: pts.map((p) => ({ x: p.date, y: p.weight })) },
            { key: 't', label: 'Trend', color: 'var(--s1)', kind: 'line', points: pts.map((p) => ({ x: p.date, y: Math.round(p.trend * 10) / 10 })) }
          ]}
          goal={showGoal ? goalW : undefined}
          goalLabel={`Ziel ${fmt(goalW, 1)} kg`}
          yFmt={(v) => fmtMax(v, 1)}
          unit=" kg"
        />
        <p class="tiny dim mt">Der Trend glättet tägliche Schwankungen durch Wasser und Essen – er zeigt, wohin es wirklich geht.</p>
      </Card>
      <div class="grid2">
        <Stat label="7 Tage" value={d7 === null ? '–' : (d7 > 0 ? '+' : '') + fmt(d7, 1)} unit="kg" />
        <Stat label="30 Tage" value={d30 === null ? '–' : (d30 > 0 ? '+' : '') + fmt(d30, 1)} unit="kg" />
        <Stat label="Tempo" value={fc ? (fc.perWeek > 0 ? '+' : '') + fmt(fc.perWeek, 2) : '–'} unit="kg/Woche" />
        <Stat
          label="Prognose Ziel"
          value={!goalW ? '–' : fc?.reached ? 'Erreicht' : fc?.date ? fmtDate(fc.date, { noWeekday: true, noRelative: true }) : '–'}
          sub={fc?.days ? `in ca. ${Math.round(fc.days / 7)} Wochen` : fc && !fc.reached ? 'aktueller Trend geht nicht Richtung Ziel' : trend.length < 5 ? 'ab 5 Einträgen' : ''}
        />
      </div>
      <div class="section-title">Einträge</div>
      <div class="list">
        {[...trend]
          .reverse()
          .slice(0, 30)
          .map((p) => (
            <div class="row tappable" onClick={() => go('/checkin?d=' + p.date)}>
              <div class="grow">{fmtDate(p.date)}</div>
              <span class="small muted tnum">Trend {fmt(p.trend, 1)}</span>
              <b class="tnum" style={{ minWidth: '64px', textAlign: 'right' }}>
                {fmt(p.weight, 1)} kg
              </b>
            </div>
          ))}
      </div>
    </div>
  );
}

/* ================= Kraft ================= */
function StrengthTab({ ctx, initial }) {
  const withHist = useMemo(
    () =>
      ctx.exercises
        .map((e) => ({ e, h: exerciseHistory(e, ctx.sessions) }))
        .filter((x) => x.h.length)
        .sort((a, b) => b.h.length - a.h.length),
    [ctx]
  );
  const [sel, setSel] = useState(initial && withHist.some((x) => x.e.id === initial) ? initial : withHist[0]?.e.id);
  if (!withHist.length) return <Empty icon="train" title="Noch keine Trainingsdaten" text="Sobald du Sätze abhakst, siehst du hier deinen Kraftverlauf und deine Rekorde." />;
  const cur = withHist.find((x) => x.e.id === sel) || withHist[0];
  const { e, h } = cur;
  const unit = e.kind === 'weight' ? ' kg' : e.kind === 'time' ? ' s' : ' Wdh.';
  const best = Math.max(...h.map((x) => x.value));
  const maxW = e.kind === 'weight' ? Math.max(...h.map((x) => x.maxW)) : null;
  const bestVol = e.kind === 'weight' ? Math.max(...h.map((x) => x.vol)) : null;
  const first = h[0].value;
  const strengthGoal = ctx.goals.find((g) => g.type === 'strength' && g.exerciseId === e.id);
  const goalVal = strengthGoal ? (e.kind === 'weight' ? e1rm(strengthGoal.weight, strengthGoal.reps || 1) : e.kind === 'time' ? strengthGoal.secs : strengthGoal.reps) : undefined;
  // pro Tag bester Wert
  const byDay = {};
  for (const x of h) byDay[x.date] = Math.max(byDay[x.date] || 0, x.value);
  return (
    <div class="stack">
      <select class="input" value={e.id} onChange={(ev) => setSel(ev.currentTarget.value)}>
        {withHist.map((x) => (
          <option value={x.e.id}>{x.e.name}</option>
        ))}
      </select>
      <Card title={e.kind === 'weight' ? 'Geschätztes Maximalgewicht (1 Wdh.)' : e.kind === 'time' ? 'Längster Satz' : 'Meiste Wiederholungen'}>
        <LineChart
          series={[{ key: 'v', label: e.name, color: 'var(--s2)', kind: 'line', points: Object.entries(byDay).map(([x, y]) => ({ x, y: Math.round(y * 10) / 10 })) }]}
          goal={goalVal}
          goalLabel="Ziel"
          yFmt={(v) => fmtMax(v, 1)}
          unit={unit}
        />
        {e.kind === 'weight' && <p class="tiny dim mt">Aus Gewicht und Wiederholungen geschätzt (Epley-Formel) – so lassen sich Sätze mit unterschiedlichen Wiederholungen vergleichen.</p>}
      </Card>
      <div class="grid2">
        <Stat label={e.kind === 'weight' ? 'Bestes gesch. Max' : 'Bestwert'} value={fmtMax(best, 1)} unit={unit.trim()} />
        <Stat label="Seit Start" value={(best - first >= 0 ? '+' : '') + fmtMax(best - first, 1)} unit={unit.trim()} sub={`${h.length} Einheiten`} />
        {maxW !== null && <Stat label="Schwerstes Gewicht" value={fmtMax(maxW, 1)} unit="kg" />}
        {bestVol !== null && <Stat label="Bestes Volumen" value={fmtMax(bestVol, 0)} unit="kg" sub="Gewicht × Wdh. pro Einheit" />}
      </div>
      <div class="section-title">Letzte Einheiten</div>
      <div class="list">
        {[...h]
          .reverse()
          .slice(0, 10)
          .map((x) => (
            <div class="row tappable" onClick={() => go('/history/' + x.sessionId)}>
              <div class="grow">
                <div class="row-title">{fmtDate(x.date)}</div>
                <div class="row-sub">{x.sets.map((s) => (e.kind === 'weight' ? `${fmtMax(s.w)}×${s.r}` : e.kind === 'time' ? `${s.t}s` : s.r)).join(' · ')}</div>
              </div>
              <b class="tnum">
                {fmtMax(x.value, 1)}
                {unit}
              </b>
            </div>
          ))}
      </div>
      <div class="section-title">Alle Rekorde</div>
      <div class="list">
        {withHist.map(({ e: ex, h: hh }) => {
          const b = Math.max(...hh.map((x) => x.value));
          const u = ex.kind === 'weight' ? ' kg' : ex.kind === 'time' ? ' s' : ' Wdh.';
          return (
            <div class="row tappable" onClick={() => setSel(ex.id)}>
              <div class="grow">
                <div class="row-title">{ex.name}</div>
                <div class="row-sub">{ex.kind === 'weight' ? `schwerster Satz ${fmtMax(Math.max(...hh.map((x) => x.maxW)))} kg` : KINDS[ex.kind].label}</div>
              </div>
              <b class="tnum">
                {fmtMax(b, 1)}
                {u}
              </b>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* ================= Laufen ================= */
function RunTab({ ctx }) {
  const runs = ctx.runs;
  if (!runs.length) return <Empty icon="run" title="Noch keine Läufe" text="Trag Läufe ein oder importiere GPX-Dateien – hier siehst du dann Wochenkilometer und Pace." />;
  const weekly = ctx.goals.find((g) => g.type === 'run_weekly');
  const ws = weekStart(today());
  const weeks = [];
  for (let i = 11; i >= 0; i--) {
    const from = addDays(ws, -7 * i);
    const to = addDays(from, 6);
    const km = runs.filter((r) => r.date >= from && r.date <= to).reduce((a, r) => a + r.km, 0);
    weeks.push({ label: fmtShort(from), value: Math.round(km * 10) / 10, tip: `Woche ab ${fmtDate(from, { noRelative: true })}` });
  }
  const timed = runs.filter((r) => r.secs && r.km > 0).sort((a, b) => (a.date < b.date ? -1 : 1));
  const paceRuns = timed.filter((r) => r.km >= 2);
  const longest = Math.max(...runs.map((r) => r.km));
  const fastest = paceRuns.length ? Math.min(...paceRuns.map(pacePerKm)) : null;
  const yearKm = runs.filter((r) => r.date >= today().slice(0, 4) + '-01-01').reduce((a, r) => a + r.km, 0);
  const pred = (d) => {
    const c = timed.filter((r) => r.km >= d * 0.5);
    if (!c.length) return null;
    return Math.min(...c.map((r) => riegel(r.secs, r.km, d)));
  };
  const p5 = pred(5);
  const p10 = pred(10);
  // Pace-Verlauf: pro Tag schnellster Lauf ≥ 2 km
  const byDay = {};
  for (const r of paceRuns) {
    const p = pacePerKm(r);
    byDay[r.date] = byDay[r.date] ? Math.min(byDay[r.date], p) : p;
  }
  return (
    <div class="stack">
      <Card title="Kilometer pro Woche">
        <BarChart bars={weeks} color="var(--s3)" unit=" km" target={weekly?.km} yFmt={(v) => fmtMax(v, 1)} />
        {weekly && <div class="legend"><span><span class="lg-dash" style={{ borderColor: 'var(--accent)' }} />Wochenziel {fmtMax(weekly.km)} km</span></div>}
      </Card>
      {Object.keys(byDay).length > 1 && (
        <Card title="Pace (Läufe ab 2 km)">
          <LineChart series={[{ key: 'p', label: 'Pace', color: 'var(--s3)', kind: 'line', points: Object.entries(byDay).map(([x, y]) => ({ x, y: Math.round(y) })) }]} yFmt={(v) => fmtDur(v)} unit=" /km" />
          <p class="tiny dim mt">Weiter unten = schneller.</p>
        </Card>
      )}
      <div class="grid2">
        <Stat label="Längster Lauf" value={fmtMax(longest, 2)} unit="km" />
        <Stat label="Schnellste Pace" value={fastest ? fmtDur(fastest) : '–'} unit="/km" sub="Läufe ab 2 km" />
        <Stat label="5 km Prognose" value={p5 ? fmtDur(p5) : '–'} sub="aus deinen Läufen geschätzt" />
        <Stat label="10 km Prognose" value={p10 ? fmtDur(p10) : '–'} sub="aus deinen Läufen geschätzt" />
        <Stat label={`Jahr ${today().slice(0, 4)}`} value={fmtMax(yearKm, 1)} unit="km" />
        <Stat label="Läufe gesamt" value={runs.length} />
      </div>
    </div>
  );
}

/* ================= Fotos ================= */
function PhotoImg({ blob, alt }) {
  const url = useObjectUrl(blob);
  return url ? <img src={url} alt={alt} /> : null;
}

function PhotoTab() {
  const photos = useLive(() => all('photos'), []);
  const [a, setA] = useState(null);
  const [b, setB] = useState(null);
  const [mode, setMode] = useState('compare');
  const [playIdx, setPlayIdx] = useState(0);
  const [playing, setPlaying] = useState(false);
  const sorted = useMemo(() => (photos ? [...photos].sort((x, y) => (x.date < y.date ? -1 : 1)) : []), [photos]);
  useEffect(() => {
    if (sorted.length && !a) {
      setA(sorted[0].date);
      setB(sorted[sorted.length - 1].date);
    }
  }, [sorted]);
  useEffect(() => {
    if (!playing) return;
    const t = setInterval(() => setPlayIdx((i) => (i + 1) % sorted.length), 350);
    return () => clearInterval(t);
  }, [playing, sorted.length]);
  if (!photos) return null;
  if (!sorted.length) return <Empty icon="camera" title="Noch keine Fotos" text="Mach beim Morgen-Check-in ein Foto – hier kannst du dann vergleichen und einen Zeitraffer abspielen." />;
  const pa = sorted.find((p) => p.date === a);
  const pb = sorted.find((p) => p.date === b);
  const pick = (d) => {
    // Tippen wählt abwechselnd "vorher" und "nachher"
    if (d < (b || d)) setA(d);
    else setB(d);
  };
  const cur = sorted[Math.min(playIdx, sorted.length - 1)];
  return (
    <div class="stack">
      <Seg
        options={[
          { value: 'compare', label: 'Vergleich' },
          { value: 'timelapse', label: 'Zeitraffer' }
        ]}
        value={mode}
        onChange={(v) => {
          setMode(v);
          setPlaying(v === 'timelapse');
          setPlayIdx(0);
        }}
      />
      {mode === 'compare' ? (
        <>
          <div class="compare">
            <figure>
              {pa && <PhotoImg blob={pa.blob} alt="Vorher" />}
              <figcaption>{pa ? fmtDate(pa.date, { noRelative: true, noWeekday: true }) : '–'}</figcaption>
            </figure>
            <figure>
              {pb && <PhotoImg blob={pb.blob} alt="Nachher" />}
              <figcaption>{pb ? fmtDate(pb.date, { noRelative: true, noWeekday: true }) : '–'}</figcaption>
            </figure>
          </div>
          {pa && pb && <p class="small muted center-text">{dayDiff(pa.date, pb.date)} Tage dazwischen · Tippe unten ein Foto an, um es zu vergleichen</p>}
        </>
      ) : (
        <>
          <div class="timelapse">
            {cur && <PhotoImg blob={cur.blob} alt="" />}
            {cur && <div class="cap">{fmtDate(cur.date, { noRelative: true, noWeekday: true })}</div>}
          </div>
          <div class="hstack" style={{ justifyContent: 'center' }}>
            <button class="icon-btn acc" aria-label={playing ? 'Pause' : 'Abspielen'} onClick={() => setPlaying(!playing)}>
              <Icon name={playing ? 'pause' : 'play'} fill={!playing} />
            </button>
            <span class="small muted tnum">
              {playIdx + 1} / {sorted.length}
            </span>
          </div>
        </>
      )}
      <div class="thumb-grid">
        {[...sorted].reverse().map((p) => (
          <button class={p.date === a || p.date === b ? 'sel' : ''} onClick={() => (mode === 'compare' ? pick(p.date) : (setPlaying(false), setPlayIdx(sorted.indexOf(p))))}>
            <PhotoImg blob={p.thumb || p.blob} alt="" />
            <span>{fmtShort(p.date)}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

/* ================= Routine ================= */
function RoutineTab({ ctx }) {
  const ws = weekStart(today());
  const to = addDays(ws, 6);
  const c = (w) => countActivities(w, ws, to, ctx);
  const weeks = [];
  for (let i = 11; i >= 0; i--) {
    const from = addDays(ws, -7 * i);
    weeks.push({ label: fmtShort(from), value: countActivities('any', from, addDays(from, 6), ctx), tip: `Woche ab ${fmtDate(from, { noRelative: true })}` });
  }
  const streak = checkinStreak(ctx.checkins);
  // längste Check-in-Serie
  const dates = [...new Set(ctx.checkins.map((x) => x.date))].sort();
  let longest = 0;
  let run = 0;
  for (let i = 0; i < dates.length; i++) {
    run = i && dayDiff(dates[i - 1], dates[i]) === 1 ? run + 1 : 1;
    longest = Math.max(longest, run);
  }
  // Wochen in Folge mit mind. einem Training
  let weekStreak = 0;
  for (let i = 0; i < 104; i++) {
    const from = addDays(ws, -7 * i);
    const n = countActivities('any', from, addDays(from, 6), ctx);
    if (n > 0) weekStreak++;
    else if (i > 0) break;
  }
  const routineGoals = ctx.goals.filter((g) => g.type === 'routine');
  return (
    <div class="stack">
      <Card title="Diese Woche">
        <div class="grid2">
          <Stat label="Krafttrainings" value={c('workout')} />
          <Stat label="Dehneinheiten" value={c('stretch')} />
          <Stat label="Läufe" value={c('run')} />
          <Stat label="Aktive Tage" value={c('any')} unit="/ 7" />
        </div>
        {routineGoals.length > 0 && <p class="tiny dim mt">Deine Routine-Ziele findest du auf der Startseite.</p>}
      </Card>
      <Card title="Aktive Tage pro Woche">
        <BarChart bars={weeks} color="var(--s1)" unit=" Tage" yFmt={(v) => fmtMax(v, 0)} />
      </Card>
      <div class="grid2">
        <Stat label="Check-in-Serie" value={streak} unit="Tage" sub={`Rekord ${longest} Tage`} />
        <Stat label="Aktive Wochen in Folge" value={weekStreak} />
      </div>
    </div>
  );
}
