import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { Header, Card, Btn, Field, NumInput, TextInput, Sheet, Empty, IconBtn, Choice, toast, confirmDialog } from '../components/ui.jsx';
import { Icon } from '../components/icons.jsx';
import { useLive, today, fmtDur, fmtDate, fmtMax, useNow, beep, unlockAudio, useWakeLock } from '../lib/util.js';
import { all, get, put, del, uid, getKV } from '../lib/db.js';
import { activeSession } from '../lib/data.js';
import { KINDS, GROUPS, lastSetsFor, describeSets, sessionMetric, exerciseHistory } from '../lib/calc.js';
import { go, replace, back } from '../lib/router.js';

/* ================= Kraft-Tab ================= */
export function KraftTab() {
  const workouts = useLive(() => all('workouts'), []);
  const exercises = useLive(() => all('exercises'), []);
  const sessions = useLive(() => all('sessions'), []);
  if (!workouts || !exercises || !sessions) return null;
  const exName = (id) => exercises.find((e) => e.id === id)?.name || '?';
  const active = sessions.find((s) => !s.end);
  const history = sessions.filter((s) => s.end).sort((a, b) => b.start - a.start).slice(0, 12);

  return (
    <div class="stack">
      {active && (
        <button class="banner" onClick={() => go('/session/' + active.id)}>
          <Icon name="play" fill />
          <span class="grow" style={{ textAlign: 'left' }}>
            {active.name} fortsetzen
          </span>
          <Icon name="next" />
        </button>
      )}
      <div class="section-title" style={{ marginTop: '4px' }}>Meine Trainings</div>
      {workouts
        .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
        .map((w) => (
          <Card>
            <div class="hstack">
              <div class="grow tappable" onClick={() => go('/workout/' + w.id)}>
                <div class="row-title">{w.name}</div>
                <div class="row-sub ellipsis">{w.items.map((i) => exName(i.exerciseId) + (i.weight > 0 ? ` ${String(i.weight).replace('.', ',')} kg` : '')).join(' · ') || 'Keine Übungen'}</div>
              </div>
              <button class="icon-btn acc" aria-label={w.name + ' starten'} onClick={() => startWorkout(w)} disabled={!w.items.length}>
                <Icon name="play" fill size={18} />
              </button>
            </div>
          </Card>
        ))}
      <div class="grid2">
        <Btn kind="secondary" icon="plus" small onClick={() => go('/workout/new')}>
          Neues Training
        </Btn>
        <Btn kind="secondary" icon="play" small onClick={() => startWorkout(null)}>
          Freies Training
        </Btn>
      </div>
      <Btn kind="outline" icon="list" small onClick={() => go('/exercise')}>
        Übungen verwalten ({exercises.filter((e) => !e.archived).length})
      </Btn>

      <div class="section-title">Verlauf</div>
      {history.length ? (
        <div class="list">
          {history.map((s) => (
            <div class="row tappable" onClick={() => go('/history/' + s.id)}>
              <div class="grow">
                <div class="row-title">{s.name}</div>
                <div class="row-sub">
                  {fmtDate(s.date)} ·{' '}
                  {s.daily
                    ? `${s.entries[0].sets.reduce((a, x) => a + (x.r || x.t || 0), 0)} in ${s.entries[0].sets.length} Sätzen`
                    : `${s.entries.length} ${s.entries.length === 1 ? 'Übung' : 'Übungen'} · ${fmtDur((s.end - s.start) / 1000)}`}
                </div>
              </div>
              {s.prs && s.prs.length > 0 && <span class="pr-badge">★ {s.prs.length}</span>}
            </div>
          ))}
        </div>
      ) : (
        <Empty icon="train" text="Starte dein erstes Training – deine Werte erscheinen dann hier und unter Fortschritt." />
      )}
    </div>
  );
}

function makeSets(ex, target, last) {
  const n = target?.sets || last?.sets.length || 3;
  const useTargetW = ex?.kind === 'weight' && target?.weight > 0 && (!last || (target.weightAt || 0) > (last.start || 0));
  const sets = [];
  for (let i = 0; i < n; i++) {
    const p = last?.sets[i] || last?.sets[last.sets.length - 1];
    sets.push({
      pw: useTargetW ? target.weight : p?.w ?? (ex?.kind === 'weight' && target?.weight > 0 ? target.weight : null),
      pr: p?.r ?? (ex?.kind !== 'time' ? target?.reps ?? null : null),
      pt: p?.t ?? (ex?.kind === 'time' ? target?.reps ?? null : null),
      prev: p ? { w: p.w ?? null, r: p.r ?? null, t: p.t ?? null } : null,
      done: false
    });
  }
  return sets;
}

export async function startWorkout(w) {
  unlockAudio();
  const act = await activeSession();
  if (act) {
    const ok = await confirmDialog(`„${act.name}" läuft noch. Verwerfen und neu starten?`, { ok: 'Verwerfen', danger: true });
    if (!ok) return go('/session/' + act.id);
    await del('sessions', act.id);
  }
  const [exercises, sessions] = await Promise.all([all('exercises'), all('sessions')]);
  const entries = (w?.items || []).map((it) => {
    const ex = exercises.find((e) => e.id === it.exerciseId);
    const last = lastSetsFor(it.exerciseId, sessions);
    return { exerciseId: it.exerciseId, target: { sets: it.sets, reps: it.reps, weight: it.weight }, sets: makeSets(ex, it, last) };
  });
  const s = { id: uid(), date: today(), workoutId: w?.id || null, name: w?.name || 'Freies Training', start: Date.now(), end: null, entries };
  await put('sessions', s);
  go('/session/' + s.id);
}

/* ================= Übungsauswahl ================= */
function ExercisePicker({ exercises, onPick, onClose }) {
  const [q, setQ] = useState('');
  const [creating, setCreating] = useState(false);
  const [nw, setNw] = useState({ name: '', kind: 'weight', group: 'Sonstiges' });
  const list = exercises
    .filter((e) => !e.archived && e.name.toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => a.name.localeCompare(b.name));
  const create = async () => {
    if (!nw.name.trim()) return toast('Bitte einen Namen eingeben');
    const ex = { id: uid(), ...nw, name: nw.name.trim(), notes: '', createdAt: Date.now() };
    await put('exercises', ex);
    onPick(ex);
  };
  return (
    <Sheet open title="Übung hinzufügen" onClose={onClose} full>
      {creating ? (
        <div class="stack">
          <Field label="Name">
            <TextInput value={nw.name} onInput={(v) => setNw({ ...nw, name: v })} autofocus placeholder="z. B. Hip Thrust" />
          </Field>
          <Field label="Art">
            <Choice options={Object.entries(KINDS).map(([k, v]) => ({ value: k, label: v.label, sub: v.short }))} value={nw.kind} onChange={(v) => setNw({ ...nw, kind: v })} />
          </Field>
          <Field label="Muskelgruppe">
            <select class="input" value={nw.group} onChange={(e) => setNw({ ...nw, group: e.currentTarget.value })}>
              {GROUPS.map((g) => (
                <option>{g}</option>
              ))}
            </select>
          </Field>
          <Btn block onClick={create}>
            Anlegen & hinzufügen
          </Btn>
          <Btn block kind="ghost" onClick={() => setCreating(false)}>
            Zurück zur Liste
          </Btn>
        </div>
      ) : (
        <div class="stack">
          <TextInput value={q} onInput={setQ} placeholder="Übung suchen" type="search" />
          <Btn kind="secondary" small icon="plus" onClick={() => setCreating(true)}>
            Neue Übung anlegen
          </Btn>
          <div>
            {list.map((e) => (
              <div class="row tappable" onClick={() => onPick(e)}>
                <div class="grow">
                  <div class="row-title">{e.name}</div>
                  <div class="row-sub">
                    {e.group} · {KINDS[e.kind].label}
                  </div>
                </div>
                <Icon name="plus" class="muted" />
              </div>
            ))}
          </div>
        </div>
      )}
    </Sheet>
  );
}

/* ================= Laufende Session ================= */
function RestBar({ end, onChange, onDone }) {
  const now = useNow(250, true);
  const left = Math.max(0, Math.ceil((end - now) / 1000));
  const fired = useRef(false);
  useEffect(() => {
    fired.current = false;
  }, [end]);
  useEffect(() => {
    if (left <= 3 && left > 0 && !fired.current) {
      // kurze Vorwarnung
    }
    if (left === 0 && !fired.current) {
      fired.current = true;
      beep(880, 0.18);
      setTimeout(() => beep(880, 0.18), 260);
      setTimeout(() => beep(1320, 0.3), 520);
      setTimeout(onDone, 600);
    }
  }, [left]);
  return (
    <div class="rest-bar" role="timer">
      <Icon name="timer" class="accent" />
      <div>
        <div class="tiny muted">Pause</div>
        <div class="rest-time">{fmtDur(left)}</div>
      </div>
      <div class="grow" />
      <Btn small kind="secondary" onClick={() => onChange(end - 15000)}>
        −15
      </Btn>
      <Btn small kind="secondary" onClick={() => onChange(end + 15000)}>
        +15
      </Btn>
      <Btn small onClick={onDone}>
        Weiter
      </Btn>
    </div>
  );
}

function SetRow({ ex, set, idx, onChange, onToggle, onRemove }) {
  const isBw = ex.kind !== 'weight';
  const val = (k, pk) => (set[k] !== undefined && set[k] !== null ? set[k] : NaN);
  const pv = set.prev;
  const prev = !pv
    ? '–'
    : ex.kind === 'weight'
      ? `${fmtMax(pv.w)}×${pv.r ?? '–'}`
      : ex.kind === 'time'
        ? `${pv.t}s`
        : `${pv.r}`;
  return (
    <div class={'set-grid set-row' + (isBw ? ' bw' : '') + (set.done ? ' done' : '')}>
      <button class="set-no" onClick={onRemove} aria-label={`Satz ${idx + 1} entfernen`}>
        {idx + 1}
      </button>
      <div class="set-prev">{prev}</div>
      {ex.kind === 'weight' && <NumInput value={val('w')} onChange={(v) => onChange({ w: Number.isNaN(v) ? null : v })} placeholder={set.pw !== null && set.pw !== undefined ? String(set.pw).replace('.', ',') : 'kg'} />}
      {ex.kind !== 'time' ? (
        <NumInput value={val('r')} onChange={(v) => onChange({ r: Number.isNaN(v) ? null : Math.round(v) })} placeholder={set.pr ? String(set.pr) : 'Wdh.'} decimals={false} />
      ) : (
        <NumInput value={val('t')} onChange={(v) => onChange({ t: Number.isNaN(v) ? null : Math.round(v) })} placeholder={set.pt ? String(set.pt) : 'Sek.'} decimals={false} />
      )}
      <button class={'check-btn' + (set.done ? ' on' : '')} onClick={onToggle} aria-label={set.done ? 'Satz offen' : 'Satz erledigt'}>
        <Icon name="check" stroke={3} />
      </button>
    </div>
  );
}

export function SessionScreen({ id }) {
  const loaded = useLive(() => get('sessions', id), [id]);
  const exercises = useLive(() => all('exercises'), []);
  const allSessions = useLive(() => all('sessions'), []);
  const profile = useLive(() => getKV('profile', null), []);
  const [s, setS] = useState(null);
  const [picker, setPicker] = useState(false);
  const [summary, setSummary] = useState(null);
  const now = useNow(1000, !!s && !s.end);
  const sRef = useRef(null);
  sRef.current = s;
  useWakeLock(!!s && !s.end);

  useEffect(() => {
    if (loaded && !s) setS(loaded);
  }, [loaded]);

  if (loaded === undefined || !exercises || !allSessions) return null;
  if (!loaded && !s)
    return (
      <div class="page no-tabs">
        <Header title="Training" backTo="/train" />
        <Empty text="Dieses Training gibt es nicht mehr." />
      </div>
    );
  if (!s) return null;

  const update = (ns) => {
    setS(ns);
    put('sessions', ns);
  };
  const exOf = (eid) => exercises.find((e) => e.id === eid);
  const restSecs = profile?.restSecs || 90;

  const setField = (ei, si, patch) => {
    const entries = s.entries.map((en, i) => (i !== ei ? en : { ...en, sets: en.sets.map((st, j) => (j !== si ? st : { ...st, ...patch })) }));
    update({ ...s, entries });
  };
  const toggle = (ei, si) => {
    unlockAudio();
    const ex = exOf(s.entries[ei].exerciseId);
    const st = s.entries[ei].sets[si];
    let patch;
    if (!st.done) {
      patch = { done: true };
      if (ex.kind === 'weight' && (st.w === undefined || st.w === null)) {
        if (st.pw === undefined || st.pw === null) {
          toast('Bitte Gewicht eintragen (0 für ohne Zusatzgewicht)');
          return;
        }
        patch.w = st.pw;
      }
      if (ex.kind !== 'time' && (st.r === undefined || st.r === null)) patch.r = st.pr ?? 0;
      if (ex.kind === 'time' && (st.t === undefined || st.t === null)) patch.t = st.pt ?? 0;
      if ((ex.kind !== 'time' && !(patch.r ?? st.r)) || (ex.kind === 'time' && !(patch.t ?? st.t))) {
        toast(ex.kind === 'time' ? 'Bitte Sekunden eintragen' : 'Bitte Wiederholungen eintragen');
        return;
      }
    } else patch = { done: false };
    const entries = s.entries.map((en, i) => (i !== ei ? en : { ...en, sets: en.sets.map((x, j) => (j !== si ? x : { ...x, ...patch })) }));
    update({ ...s, entries, restEnd: patch.done ? Date.now() + restSecs * 1000 : s.restEnd });
  };
  const addSet = (ei) => {
    const en = s.entries[ei];
    const last = en.sets[en.sets.length - 1];
    const ns = last ? { pw: last.w ?? last.pw, pr: last.r ?? last.pr, pt: last.t ?? last.pt, done: false } : { done: false };
    const entries = s.entries.map((x, i) => (i !== ei ? x : { ...x, sets: [...x.sets, ns] }));
    update({ ...s, entries });
  };
  const removeSet = async (ei, si) => {
    if (!(await confirmDialog(`Satz ${si + 1} entfernen?`, { ok: 'Entfernen', danger: true }))) return;
    const entries = s.entries.map((x, i) => (i !== ei ? x : { ...x, sets: x.sets.filter((_, j) => j !== si) }));
    update({ ...s, entries });
  };
  const removeEntry = async (ei) => {
    if (!(await confirmDialog(`${exOf(s.entries[ei].exerciseId)?.name} aus diesem Training entfernen?`, { ok: 'Entfernen', danger: true }))) return;
    update({ ...s, entries: s.entries.filter((_, i) => i !== ei) });
  };
  const moveEntry = (ei, dir) => {
    const e = [...s.entries];
    const j = ei + dir;
    if (j < 0 || j >= e.length) return;
    [e[ei], e[j]] = [e[j], e[ei]];
    update({ ...s, entries: e });
  };
  const addExercise = (ex) => {
    const last = lastSetsFor(ex.id, allSessions, s.id);
    update({ ...s, entries: [...s.entries, { exerciseId: ex.id, target: null, sets: makeSets(ex, null, last) }] });
    setPicker(false);
  };

  const finish = async () => {
    const doneCount = s.entries.reduce((a, e) => a + e.sets.filter((x) => x.done).length, 0);
    if (!doneCount) return toast('Hake mindestens einen Satz ab');
    const open = s.entries.reduce((a, e) => a + e.sets.filter((x) => !x.done).length, 0);
    if (open && !(await confirmDialog(`${open} Sätze sind nicht abgehakt und werden verworfen. Training beenden?`, { ok: 'Beenden' }))) return;
    const prev = allSessions.filter((x) => x.end && x.id !== s.id);
    const prs = [];
    let volume = 0;
    const entries = s.entries
      .map((en) => ({ ...en, sets: en.sets.filter((x) => x.done) }))
      .filter((en) => en.sets.length);
    for (const en of entries) {
      const ex = exOf(en.exerciseId);
      if (!ex) continue;
      const m = sessionMetric(ex, en.sets);
      if (ex.kind === 'weight') volume += m.vol;
      const hist = exerciseHistory(ex, prev);
      const best = hist.length ? Math.max(...hist.map((h) => h.value)) : 0;
      if (hist.length && m.value > best + 1e-6) prs.push({ exerciseId: ex.id, name: ex.name, value: m.value, before: best, kind: ex.kind });
    }
    const done = { ...s, entries, end: Date.now(), restEnd: null, prs, volume };
    await put('sessions', done);
    setS(done);
    setSummary(done);
  };

  const discard = async () => {
    if (!(await confirmDialog('Training verwerfen? Alle Eingaben gehen verloren.', { ok: 'Verwerfen', danger: true }))) return;
    await del('sessions', s.id);
    replace('/train');
  };

  const saveAsWorkout = async () => {
    const w = { id: uid(), name: 'Training ' + fmtDate(s.date, { noRelative: true }), order: Date.now(), items: s.entries.map((e) => ({ exerciseId: e.exerciseId, sets: e.sets.length, reps: e.sets[0]?.r || e.sets[0]?.t || 10, weight: e.sets[0]?.w ?? undefined, weightAt: Date.now() })) };
    await put('workouts', w);
    toast('Als Training gespeichert');
    replace('/workout/' + w.id);
  };

  if (summary) {
    const secs = (summary.end - summary.start) / 1000;
    return (
      <div class="page no-tabs">
        <div class="stack" style={{ paddingTop: '30px', textAlign: 'center', alignItems: 'center' }}>
          <div class="icon-btn acc" style={{ width: '72px', height: '72px', borderRadius: '36px' }}>
            <Icon name="check" size={36} stroke={3} />
          </div>
          <h1>Stark gemacht!</h1>
          <p class="muted">{summary.name}</p>
          <div class="grid3" style={{ width: '100%' }}>
            <div class="stat">
              <div class="stat-label">Dauer</div>
              <div class="stat-value">{fmtDur(secs)}</div>
            </div>
            <div class="stat">
              <div class="stat-label">Sätze</div>
              <div class="stat-value">{summary.entries.reduce((a, e) => a + e.sets.length, 0)}</div>
            </div>
            <div class="stat">
              <div class="stat-label">Volumen</div>
              <div class="stat-value">
                {summary.volume >= 1000 ? fmtMax(summary.volume / 1000, 1) : fmtMax(summary.volume, 0)}
                <span class="stat-unit">{summary.volume >= 1000 ? ' t' : ' kg'}</span>
              </div>
            </div>
          </div>
          {summary.prs.length > 0 && (
            <Card title="Neue Rekorde" class="" >
              {summary.prs.map((p) => (
                <div class="row" style={{ textAlign: 'left' }}>
                  <span class="pr-badge">★ PR</span>
                  <div class="grow">
                    <div class="row-title">{p.name}</div>
                    <div class="row-sub">
                      {p.kind === 'weight' ? `gesch. Max ${fmtMax(p.value)} kg (vorher ${fmtMax(p.before)})` : p.kind === 'time' ? `${p.value}s (vorher ${p.before}s)` : `${p.value} Wdh. (vorher ${p.before})`}
                    </div>
                  </div>
                </div>
              ))}
            </Card>
          )}
          <Btn block onClick={() => replace('/train')} class="mt">
            Fertig
          </Btn>
          {!summary.workoutId && (
            <Btn block kind="secondary" onClick={saveAsWorkout}>
              Als Training speichern
            </Btn>
          )}
        </div>
      </div>
    );
  }

  const elapsed = (now - s.start) / 1000;
  return (
    <div class="page no-tabs" style={{ paddingBottom: '120px' }}>
      <Header
        title={s.name}
        sub={<span class="tnum">⏱ {fmtDur(elapsed)}</span>}
        backTo="/train"
        right={
          <Btn small onClick={finish}>
            Beenden
          </Btn>
        }
      />
      <div class="stack">
        {s.entries.map((en, ei) => {
          const ex = exOf(en.exerciseId);
          if (!ex) return null;
          const last = lastSetsFor(ex.id, allSessions, s.id);
          return (
            <Card>
              <div class="hstack" style={{ marginBottom: '8px', alignItems: 'flex-start' }}>
                <div class="grow">
                  <div class="row-title">{ex.name}</div>
                  <div class="row-sub">{last ? `Letztes Mal (${fmtDate(last.date)}): ${describeSets(ex.kind, last.sets)}` : 'Erstes Mal – viel Erfolg!'}</div>
                </div>
                <IconBtn name="up" label="Nach oben" size={18} onClick={() => moveEntry(ei, -1)} />
                <IconBtn name="trash" label="Übung entfernen" size={18} onClick={() => removeEntry(ei)} />
              </div>
              <div class={'set-grid set-head' + (ex.kind !== 'weight' ? ' bw' : '')}>
                <span class="center-text">Satz</span>
                <span>Vorher</span>
                {ex.kind === 'weight' && <span class="center-text">kg</span>}
                <span class="center-text">{ex.kind === 'time' ? 'Sek.' : 'Wdh.'}</span>
                <span />
              </div>
              {en.sets.map((st, si) => (
                <SetRow ex={ex} set={st} idx={si} onChange={(p) => setField(ei, si, p)} onToggle={() => toggle(ei, si)} onRemove={() => removeSet(ei, si)} />
              ))}
              <Btn kind="ghost" small icon="plus" onClick={() => addSet(ei)}>
                Satz
              </Btn>
            </Card>
          );
        })}
        <Btn kind="secondary" icon="plus" onClick={() => setPicker(true)}>
          Übung hinzufügen
        </Btn>
        <Btn kind="ghost" onClick={discard}>
          Training verwerfen
        </Btn>
      </div>
      {s.restEnd && s.restEnd > now - 1000 && <RestBar end={s.restEnd} onChange={(e) => update({ ...sRef.current, restEnd: e })} onDone={() => sRef.current && update({ ...sRef.current, restEnd: null })} />}
      {picker && <ExercisePicker exercises={exercises} onPick={addExercise} onClose={() => setPicker(false)} />}
    </div>
  );
}

/* ================= Vergangene Session ================= */
export function SessionDetail({ id }) {
  const s = useLive(() => get('sessions', id), [id]);
  const exercises = useLive(() => all('exercises'), []);
  if (s === undefined || !exercises) return null;
  if (!s)
    return (
      <div class="page no-tabs">
        <Header title="Training" backTo="/train" />
        <Empty text="Nicht gefunden." />
      </div>
    );
  const remove = async () => {
    if (!(await confirmDialog('Dieses Training löschen?', { ok: 'Löschen', danger: true }))) return;
    await del('sessions', s.id);
    back('/train');
  };
  return (
    <div class="page no-tabs">
      <Header title={s.name} sub={s.daily ? fmtDate(s.date) : `${fmtDate(s.date)} · ${fmtDur((s.end - s.start) / 1000)}`} backTo="/train" right={<IconBtn name="trash" label="Löschen" onClick={remove} />} />
      <div class="stack">
        {s.entries.map((en) => {
          const ex = exercises.find((e) => e.id === en.exerciseId);
          const pr = (s.prs || []).find((p) => p.exerciseId === en.exerciseId);
          return (
            <Card>
              <div class="hstack between">
                <div class="row-title">{ex?.name || 'Gelöschte Übung'}</div>
                {pr && <span class="pr-badge">★ PR</span>}
              </div>
              <div class="mt small">
                {en.sets.map((st, i) => (
                  <div class="hstack between" style={{ padding: '4px 0', borderBottom: '1px solid var(--border)' }}>
                    <span class="muted">Satz {i + 1}</span>
                    <b class="tnum">{ex?.kind === 'weight' ? `${fmtMax(st.w)} kg × ${st.r}` : ex?.kind === 'time' ? `${st.t} s` : `${st.r} Wdh.`}</b>
                  </div>
                ))}
              </div>
            </Card>
          );
        })}
      </div>
    </div>
  );
}

/* ================= Übungen ================= */
export function ExerciseList() {
  const exercises = useLive(() => all('exercises'), []);
  const [showArch, setShowArch] = useState(false);
  if (!exercises) return null;
  const list = exercises.filter((e) => showArch || !e.archived);
  const groups = GROUPS.map((g) => [g, list.filter((e) => e.group === g).sort((a, b) => a.name.localeCompare(b.name))]).filter(([, l]) => l.length);
  return (
    <div class="page no-tabs">
      <Header title="Übungen" backTo="/train" right={<button class="icon-btn acc" aria-label="Neue Übung" onClick={() => go('/exercise/new')}><Icon name="plus" /></button>} />
      {groups.map(([g, l]) => (
        <>
          <div class="section-title">{g}</div>
          <div class="list">
            {l.map((e) => (
              <div class="row tappable" onClick={() => go('/exercise/' + e.id)}>
                <div class="grow">
                  <div class="row-title">
                    {e.name} {e.archived && <span class="tiny dim">(archiviert)</span>}
                  </div>
                  <div class="row-sub">{KINDS[e.kind].label}</div>
                </div>
                <Icon name="next" class="muted" />
              </div>
            ))}
          </div>
        </>
      ))}
      {exercises.some((e) => e.archived) && (
        <Btn kind="ghost" small class="mt" onClick={() => setShowArch(!showArch)}>
          {showArch ? 'Archivierte ausblenden' : 'Archivierte anzeigen'}
        </Btn>
      )}
    </div>
  );
}

export function ExerciseEditor({ id }) {
  const isNew = id === 'new';
  const existing = useLive(() => (isNew ? Promise.resolve(null) : get('exercises', id)), [id]);
  const sessions = useLive(() => all('sessions'), []);
  const [e, setE] = useState(null);
  useEffect(() => {
    if (existing === undefined || e) return;
    setE(existing || { name: '', kind: 'weight', group: 'Brust', notes: '' });
  }, [existing]);
  if (!e || !sessions) return null;
  const hist = existing ? exerciseHistory(existing, sessions) : [];
  const save = async () => {
    if (!e.name.trim()) return toast('Bitte einen Namen eingeben');
    await put('exercises', { ...e, name: e.name.trim(), id: e.id || uid(), createdAt: e.createdAt || Date.now() });
    back('/exercise');
  };
  const remove = async () => {
    if (hist.length) {
      if (!(await confirmDialog('Diese Übung hat schon Einträge. Archivieren? Der Verlauf bleibt erhalten.', { ok: 'Archivieren' }))) return;
      await put('exercises', { ...e, archived: true });
    } else {
      if (!(await confirmDialog('Übung löschen?', { ok: 'Löschen', danger: true }))) return;
      await del('exercises', e.id);
    }
    back('/exercise');
  };
  return (
    <div class="page no-tabs">
      <Header title={isNew ? 'Neue Übung' : 'Übung bearbeiten'} backTo="/exercise" right={!isNew && <IconBtn name="trash" label="Löschen" onClick={remove} />} />
      <div class="stack">
        <Field label="Name">
          <TextInput value={e.name} onInput={(v) => setE({ ...e, name: v })} autofocus={isNew} placeholder="z. B. Bankdrücken" />
        </Field>
        <Field label="Art" hint={hist.length ? 'Die Art lässt sich nicht mehr ändern, weil schon Sätze gespeichert sind.' : ''}>
          <Choice options={Object.entries(KINDS).map(([k, v]) => ({ value: k, label: v.label, sub: v.short }))} value={e.kind} onChange={(v) => !hist.length && setE({ ...e, kind: v })} />
        </Field>
        <Field label="Muskelgruppe">
          <select class="input" value={e.group} onChange={(ev) => setE({ ...e, group: ev.currentTarget.value })}>
            {GROUPS.map((g) => (
              <option>{g}</option>
            ))}
          </select>
        </Field>
        <Field label="Notizen (optional)">
          <textarea class="input" value={e.notes} onInput={(ev) => setE({ ...e, notes: ev.currentTarget.value })} placeholder="z. B. Sitzhöhe 4, enger Griff" />
        </Field>
        {e.archived && (
          <Btn kind="secondary" onClick={() => setE({ ...e, archived: false })}>
            Wiederherstellen
          </Btn>
        )}
        <Btn block onClick={save}>
          Speichern
        </Btn>
        {hist.length > 0 && (
          <Btn block kind="outline" icon="chart" onClick={() => go('/progress?tab=kraft&ex=' + e.id)}>
            Fortschritt ansehen
          </Btn>
        )}
      </div>
    </div>
  );
}

/* ================= Trainingsvorlage ================= */
export function WorkoutEditor({ id }) {
  const isNew = id === 'new';
  const existing = useLive(() => (isNew ? Promise.resolve(null) : get('workouts', id)), [id]);
  const exercises = useLive(() => all('exercises'), []);
  const [w, setW] = useState(null);
  const [picker, setPicker] = useState(false);
  useEffect(() => {
    if (existing === undefined || w) return;
    setW(existing || { name: '', items: [], order: Date.now() });
  }, [existing]);
  if (!w || !exercises) return null;
  const exOf = (eid) => exercises.find((e) => e.id === eid);
  const setItem = (i, patch) => setW({ ...w, items: w.items.map((it, j) => (j === i ? { ...it, ...patch } : it)) });
  const move = (i, d) => {
    const it = [...w.items];
    const j = i + d;
    if (j < 0 || j >= it.length) return;
    [it[i], it[j]] = [it[j], it[i]];
    setW({ ...w, items: it });
  };
  const save = async (start) => {
    if (!w.name.trim()) return toast('Bitte einen Namen eingeben');
    const out = { ...w, name: w.name.trim(), id: w.id || uid(), items: w.items.map((it) => ({ ...it, sets: Math.max(1, Math.min(10, Math.round(it.sets) || 3)) })) };
    await put('workouts', out);
    if (start) startWorkout(out);
    else back('/train');
  };
  const remove = async () => {
    if (!(await confirmDialog('Training löschen? Der Verlauf bleibt erhalten.', { ok: 'Löschen', danger: true }))) return;
    await del('workouts', w.id);
    back('/train');
  };
  return (
    <div class="page no-tabs">
      <Header title={isNew ? 'Neues Training' : 'Training bearbeiten'} backTo="/train" right={!isNew && <IconBtn name="trash" label="Löschen" onClick={remove} />} />
      <div class="stack">
        <Field label="Name">
          <TextInput value={w.name} onInput={(v) => setW({ ...w, name: v })} placeholder="z. B. Push-Tag" autofocus={isNew} />
        </Field>
        <div class="section-title" style={{ margin: '8px 0 0' }}>Übungen</div>
        {w.items.map((it, i) => {
          const ex = exOf(it.exerciseId);
          return (
            <Card>
              <div class="hstack">
                <div class="grow row-title">{ex?.name || 'Gelöschte Übung'}</div>
                <IconBtn name="up" label="Nach oben" size={18} onClick={() => move(i, -1)} />
                <IconBtn name="down" label="Nach unten" size={18} onClick={() => move(i, 1)} />
                <IconBtn name="trash" label="Entfernen" size={18} onClick={() => setW({ ...w, items: w.items.filter((_, j) => j !== i) })} />
              </div>
              <div class={(ex?.kind === 'weight' ? 'grid3' : 'grid2') + ' mt'}>
                <Field label="Sätze">
                  <NumInput value={it.sets} onChange={(v) => setItem(i, { sets: Number.isNaN(v) ? NaN : Math.round(v) })} decimals={false} />
                </Field>
                <Field label={ex?.kind === 'time' ? 'Ziel (Sek.)' : 'Wdh.'}>
                  <NumInput value={it.reps} onChange={(v) => setItem(i, { reps: Math.round(v) || null })} decimals={false} />
                </Field>
                {ex?.kind === 'weight' && (
                  <Field label="Gewicht">
                    <NumInput value={it.weight} onChange={(v) => setItem(i, { weight: Number.isNaN(v) ? undefined : v, weightAt: Date.now() })} suffix="kg" />
                  </Field>
                )}
              </div>
            </Card>
          );
        })}
        <Btn kind="secondary" icon="plus" onClick={() => setPicker(true)}>
          Übung hinzufügen
        </Btn>
        <Btn block onClick={() => save(false)} class="mt">
          Speichern
        </Btn>
        <Btn block kind="outline" icon="play" onClick={() => save(true)} disabled={!w.items.length}>
          Speichern & starten
        </Btn>
      </div>
      {picker && (
        <ExercisePicker
          exercises={exercises}
          onPick={(ex) => {
            setW({ ...w, items: [...w.items, { exerciseId: ex.id, sets: 3, reps: ex.kind === 'time' ? 30 : 10 }] });
            setPicker(false);
          }}
          onClose={() => setPicker(false)}
        />
      )}
    </div>
  );
}
