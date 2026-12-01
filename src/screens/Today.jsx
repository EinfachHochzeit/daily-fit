import { Header, Card, Btn, Ring, Bar, Empty } from '../components/ui.jsx';
import { Icon } from '../components/icons.jsx';
import { unlockAudio, useLive, useToday, fmt, fmtMax, fmtDur, fmtDate, useObjectUrl, addDays } from '../lib/util.js';
import { get, byDate, memoryMode } from '../lib/db.js';
import { loadContext, activitiesForDate, activeSession, lastBackupAge, addDailySet, undoDailySet } from '../lib/data.js';
import { useState } from 'preact/hooks';
import { NumInput, Sheet, toast } from '../components/ui.jsx';
import { sumNutrients, goalProgress, checkinStreak, GOAL_TYPES, dailyTotal, dailyStreak } from '../lib/calc.js';
import { go } from '../lib/router.js';

export function MacroBars({ sum, targets }) {
  const M = [
    { k: 'protein', l: 'Protein', c: 'var(--s1)' },
    { k: 'carbs', l: 'Kohlenh.', c: 'var(--s2)' },
    { k: 'fat', l: 'Fett', c: 'var(--s3)' }
  ];
  return (
    <div class="macro-row">
      {M.map((m) => (
        <div>
          <div class="macro-lbl">
            <span class="hstack" style={{ gap: '5px' }}>
              <span class="dot" style={{ background: m.c }} />
              {m.l}
            </span>
          </div>
          <Bar value={sum[m.k]} max={targets[m.k]} color={m.c} />
          <div class="tiny muted mt" style={{ marginTop: '4px' }}>
            <b style={{ color: 'var(--text)' }}>{fmt(sum[m.k])}</b> / {targets[m.k]} g
          </div>
        </div>
      ))}
    </div>
  );
}

function DailyCounter({ goal, ex, sessions, d }) {
  const [custom, setCustom] = useState(false);
  const [val, setVal] = useState(NaN);
  const n = dailyTotal(goal.exerciseId, d, sessions);
  const streak = dailyStreak(goal, sessions);
  const done = n >= goal.total;
  const step = goal.step || 10;
  const unit = ex.kind === 'time' ? 's' : '';
  const add = async (amount) => {
    if (!(amount > 0)) return;
    const before = n;
    await addDailySet(goal, ex, amount);
    if (before < goal.total && before + amount >= goal.total) toast(`Tagesziel geschafft: ${goal.total} ${ex.name}! 💪`);
  };
  const setsToday = (sessions || []).find((s) => s.id === `daily-${goal.id}-${d}`)?.entries[0].sets.length || 0;
  return (
    <Card>
      <div class="hstack between" style={{ marginBottom: '8px' }}>
        <div>
          <div class="row-title">{ex.name}</div>
          <div class="small muted">
            Tageszähler · {setsToday} {setsToday === 1 ? 'Satz' : 'Sätze'}
            {streak > 1 ? ` · ${streak} Tage in Folge` : ''}
          </div>
        </div>
        <div class="big-num tnum" style={{ fontSize: '26px' }}>
          <span class={done ? 'good-text' : ''}>{n}{unit}</span>
          <span class="stat-unit"> / {goal.total}{unit}</span>
        </div>
      </div>
      <Bar value={n} max={goal.total} color={done ? 'var(--good)' : undefined} height={10} />
      <div class="hstack mt" style={{ gap: '8px' }}>
        <Btn class="grow" icon="plus" onClick={() => add(step)}>
          {step}{unit}
        </Btn>
        <Btn kind="secondary" onClick={() => setCustom(true)}>
          Andere Zahl
        </Btn>
        <button class="icon-btn filled" aria-label="Letzten Satz rückgängig" onClick={async () => (await undoDailySet(goal)) && toast('Letzter Satz entfernt')} disabled={!setsToday}>
          <Icon name="back" />
        </button>
      </div>
      {custom && (
        <Sheet open title={`${ex.name} eintragen`} onClose={() => setCustom(false)}>
          <div class="stack">
            <NumInput value={val} onChange={setVal} suffix={ex.kind === 'time' ? 'Sek.' : 'Wdh.'} decimals={false} autofocus />
            <Btn
              block
              onClick={async () => {
                await add(Math.round(val));
                setCustom(false);
                setVal(NaN);
              }}
            >
              Hinzufügen
            </Btn>
          </div>
        </Sheet>
      )}
    </Card>
  );
}

export function Today() {
  const d = useToday();
  const ctx = useLive(loadContext, []);
  const logs = useLive(() => byDate('foodlog', d), [d]);
  const acts = useLive(() => activitiesForDate(d), [d]);
  const checkin = useLive(() => get('checkins', d), [d]);
  const photo = useLive(() => get('photos', d), [d]);
  const active = useLive(activeSession, []);
  const backupAge = useLive(lastBackupAge, [d]);
  const thumb = useObjectUrl(photo?.thumb || photo?.blob);

  if (!ctx) return null;
  const { targets, trend, profile } = ctx;
  const sum = sumNutrients(logs);
  const remaining = targets ? targets.kcal - sum.kcal : 0;
  const streak = checkinStreak(ctx.checkins);
  const lastTrend = trend.length ? trend[trend.length - 1].trend : null;
  const weekAgo = trend.find((t) => t.date >= addDays(d, -7));
  const delta7 = lastTrend !== null && weekAgo && weekAgo.date <= addDays(d, -5) ? lastTrend - weekAgo.trend : null;
  const goals = (ctx.goals || []).filter((g) => g.type !== 'daily_reps').sort((a, b) => (a.type === 'weight' ? -1 : b.type === 'weight' ? 1 : a.createdAt - b.createdAt));
  const h = new Date().getHours();
  const greet = h < 11 ? 'Guten Morgen' : h < 18 ? 'Hallo' : 'Guten Abend';

  return (
    <div class="page">
      <Header big title={greet} sub={fmtDate(d, { noRelative: true })} right={streak > 1 && <span class="chip" title="Check-in-Serie"><Icon name="flame" size={16} /> {streak} Tage</span>} />
      <div class="stack">
        {import.meta.env.VITE_PREVIEW && (
          <div class="card small" style={{ borderColor: 'var(--accent)' }}>
            <b class="accent">Vorschau mit Beispieldaten.</b>{' '}
            <span class="muted">Kamera, Barcodescanner, Online-Suche, Karten und Backup-Download funktionieren erst in der installierten App. Eingaben werden hier nicht dauerhaft gespeichert.</span>
          </div>
        )}
        {memoryMode && !import.meta.env.VITE_PREVIEW && (
          <div class="card small" style={{ borderColor: 'var(--danger)' }}>
            <b class="danger-text">Speicher nicht verfügbar.</b> <span class="muted">Dein Browser blockiert die Datenspeicherung (z. B. privater Modus). Einträge gehen beim Schließen verloren.</span>
          </div>
        )}
        {active && (
          <button class="banner" onClick={() => go('/session/' + active.id)}>
            <Icon name="train" />
            <span class="grow" style={{ textAlign: 'left' }}>
              {active.name} läuft
            </span>
            <Icon name="next" />
          </button>
        )}

        {/* Check-in */}
        {!checkin ? (
          <Card class="tappable" onClick={() => go('/checkin')}>
            <div class="hstack">
              <div class="icon-btn acc" style={{ width: '48px', height: '48px', borderRadius: '14px' }}>
                <Icon name="scale" />
              </div>
              <div class="grow">
                <div class="row-title">Morgen-Check-in</div>
                <div class="row-sub">Gewicht eintragen und Foto machen</div>
              </div>
              <Icon name="next" class="muted" />
            </div>
          </Card>
        ) : (
          <Card class="tappable" onClick={() => go('/checkin')}>
            <div class="hstack">
              {thumb ? (
                <img src={thumb} alt="" style={{ width: '54px', height: '72px', objectFit: 'cover', borderRadius: '10px' }} />
              ) : (
                <div class="food-thumb" style={{ width: '54px', height: '72px' }}>
                  <Icon name="camera" />
                </div>
              )}
              <div class="grow">
                <div class="muted small">Gewicht heute</div>
                <div class="big-num" style={{ fontSize: '28px' }}>
                  {fmt(checkin.weight, 1)} <span class="stat-unit">kg</span>
                </div>
                <div class="small muted">
                  Trend {fmt(lastTrend, 1)} kg
                  {delta7 !== null && (
                    <span class={delta7 <= 0 ? 'good-text' : ''}>
                      {' '}
                      · {delta7 > 0 ? '+' : ''}
                      {fmt(delta7, 1)} kg / 7 T.
                    </span>
                  )}
                </div>
              </div>
              {!photo && <span class="chip">+ Foto</span>}
            </div>
          </Card>
        )}

        {/* Tageszähler */}
        {(ctx.goals || [])
          .filter((g) => g.type === 'daily_reps')
          .map((g) => {
            const ex = ctx.exercises.find((e) => e.id === g.exerciseId);
            return ex ? <DailyCounter goal={g} ex={ex} sessions={ctx.sessions} d={d} /> : null;
          })}

        {/* Ernährung */}
        {targets && (
          <Card title="Ernährung" action={<Btn small kind="secondary" icon="plus" onClick={(e) => { e.stopPropagation(); go('/food/add'); }}>Essen</Btn>} class="tappable" onClick={() => go('/food')}>
            <div class="hstack" style={{ gap: '18px' }}>
              <Ring value={sum.kcal} max={targets.kcal} size={116}>
                <div class="big-num" style={{ fontSize: '24px' }}>{fmt(Math.abs(remaining))}</div>
                <div class="tiny muted">{remaining >= 0 ? 'kcal übrig' : 'kcal drüber'}</div>
              </Ring>
              <div class="grow stack" style={{ gap: '6px' }}>
                <div class="small muted">
                  Gegessen <b style={{ color: 'var(--text)' }}>{fmt(sum.kcal)}</b> kcal
                </div>
                <div class="small muted">
                  Ziel <b style={{ color: 'var(--text)' }}>{fmt(targets.kcal)}</b> kcal
                </div>
              </div>
            </div>
            <div class="mt">
              <MacroBars sum={sum} targets={targets} />
            </div>
          </Card>
        )}

        {/* Aktivität */}
        <Card title="Aktivität heute">
          {acts && (acts.sessions.length || acts.runs.length || acts.stretch.length) ? (
            <div>
              {acts.sessions.map((s) => (
                <div class="row tappable" onClick={() => go('/history/' + s.id)}>
                  <Icon name="train" class="accent" />
                  <div class="grow">
                    <div class="row-title">{s.name}</div>
                    <div class="row-sub">
                      {s.daily
                        ? `${s.entries[0].sets.reduce((a, x) => a + (x.r || x.t || 0), 0)} in ${s.entries[0].sets.length} Sätzen`
                        : `${s.entries.length} ${s.entries.length === 1 ? 'Übung' : 'Übungen'} · ${fmtDur((s.end - s.start) / 1000)}`}
                    </div>
                  </div>
                </div>
              ))}
              {acts.runs.map((r) => (
                <div class="row tappable" onClick={() => go('/run/' + r.id)}>
                  <Icon name="run" class="accent" />
                  <div class="grow">
                    <div class="row-title">Lauf · {fmtMax(r.km, 2)} km</div>
                    <div class="row-sub">{fmtDur(r.secs)}</div>
                  </div>
                </div>
              ))}
              {acts.stretch.map((s) => (
                <div class="row">
                  <Icon name="stretch" class="accent" />
                  <div class="grow">
                    <div class="row-title">Dehnen · {s.name}</div>
                    <div class="row-sub">{fmtDur(s.secs)}</div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p class="muted small" style={{ marginBottom: '12px' }}>
              Heute noch nichts eingetragen.
            </p>
          )}
          <div class="grid3 mt">
            <Btn kind="secondary" small onClick={() => go('/train?tab=kraft')}>
              Training
            </Btn>
            <Btn kind="secondary" small onClick={() => { unlockAudio(); go('/stretch/play/preset-taeglich'); }}>
              Dehnen
            </Btn>
            <Btn kind="secondary" small onClick={() => go('/run/edit/new')}>
              Lauf
            </Btn>
          </div>
        </Card>

        {/* Ziele */}
        <Card title="Ziele" action={<button class="small accent" onClick={() => go('/goals')}>Bearbeiten</button>}>
          {goals.length ? (
            <div class="stack" style={{ gap: '14px' }}>
              {goals.map((g) => {
                const pr = goalProgress(g, ctx);
                return (
                  <div>
                    <div class="hstack between small" style={{ marginBottom: '6px' }}>
                      <span class="ellipsis" style={{ fontWeight: 650 }}>{pr.text}</span>
                      <span class="muted tnum">{Math.round(pr.pct * 100)} %</span>
                    </div>
                    <Bar value={pr.pct} max={1} color={pr.pct >= 1 ? 'var(--good)' : undefined} />
                    {pr.sub && <div class="tiny dim" style={{ marginTop: '4px' }}>{GOAL_TYPES[g.type]} · {pr.sub}</div>}
                  </div>
                );
              })}
            </div>
          ) : (
            <Empty icon="target" text="Lege Ziele für Kraft, Laufen und Routine an.">
              <Btn small onClick={() => go('/goals')}>Ziel anlegen</Btn>
            </Empty>
          )}
        </Card>

        {backupAge >= 7 && (
          <Card class="tappable" onClick={() => go('/backup')}>
            <div class="hstack">
              <Icon name="download" class="accent" />
              <div class="grow">
                <div class="row-title">Zeit für ein Backup</div>
                <div class="row-sub">Letztes Backup vor {backupAge} Tagen. Deine Daten liegen nur auf diesem iPhone.</div>
              </div>
            </div>
          </Card>
        )}
      </div>
    </div>
  );
}
