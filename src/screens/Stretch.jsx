import { useEffect, useRef, useState } from 'preact/hooks';
import { Header, Card, Btn, Field, NumInput, TextInput, Sheet, Empty, IconBtn, toast, confirmDialog } from '../components/ui.jsx';
import { Icon } from '../components/icons.jsx';
import { Figure } from '../components/Figure.jsx';
import { useLive, today, fmtDur, useWakeLock, beep, speak, unlockAudio } from '../lib/util.js';
import { all, get, put, del, uid, getKV, setKV } from '../lib/db.js';
import { STRETCHES, STRETCH_BY_ID, PRESET_ROUTINES, PREP_SECS, SWITCH_SECS, buildSteps, routineDuration } from '../data/stretches.js';
import { go, replace, back } from '../lib/router.js';

const mins = (secs) => `${Math.round(secs / 60)} Min.`;

export function DehnenTab() {
  const routines = useLive(() => all('routines'), []);
  const logs = useLive(() => all('stretchlogs'), []);
  if (!routines || !logs) return null;
  const list = [...PRESET_ROUTINES, ...routines.sort((a, b) => a.createdAt - b.createdAt)];
  const recent = logs.sort((a, b) => b.ts - a.ts).slice(0, 5);
  return (
    <div class="stack">
      <div class="section-title" style={{ marginTop: '4px' }}>Routinen</div>
      {list.map((r) => (
        <Card>
          <div class="hstack">
            <div class="grow tappable" onClick={() => go('/stretch/routine/' + r.id)}>
              <div class="row-title">
                {r.name} {r.preset && <span class="tiny dim">· Vorlage</span>}
              </div>
              <div class="row-sub">
                {r.items.length} Übungen · ca. {mins(routineDuration(r))}
              </div>
            </div>
            <button class="icon-btn acc" aria-label={r.name + ' starten'} onClick={() => { unlockAudio(); go('/stretch/play/' + r.id); }}>
              <Icon name="play" fill size={18} />
            </button>
          </div>
        </Card>
      ))}
      <Btn kind="secondary" small icon="plus" onClick={() => go('/stretch/routine/new')}>
        Eigene Routine
      </Btn>
      <div class="section-title">Übungen</div>
      <div class="stretch-grid">
        {STRETCHES.map((s) => (
          <button class="stretch-tile" onClick={() => go('/stretch/info/' + s.id)}>
            <div class="fig-box">
              <Figure stretch={s} showFocus={false} />
            </div>
            <b>{s.name}</b>
            <span class="tiny muted">{s.area}</span>
          </button>
        ))}
      </div>
      {recent.length > 0 && (
        <>
          <div class="section-title">Zuletzt</div>
          <div class="list">
            {recent.map((l) => (
              <div class="row">
                <Icon name="stretch" class="accent" />
                <div class="grow">
                  <div class="row-title">{l.name}</div>
                  <div class="row-sub">
                    {new Date(l.ts).toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'short' })} · {fmtDur(l.secs)}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

export function StretchDetail({ id }) {
  const s = STRETCH_BY_ID[id];
  if (!s)
    return (
      <div class="page no-tabs">
        <Header title="Dehnen" backTo="/train?tab=dehnen" />
        <Empty text="Nicht gefunden." />
      </div>
    );
  return (
    <div class="page no-tabs">
      <Header title={s.name} sub={s.area} backTo="/train?tab=dehnen" />
      <div class="stack">
        <div class="card" style={{ padding: '6px' }}>
          <div style={{ aspectRatio: '1', maxHeight: '46vh', margin: '0 auto' }}>
            <Figure stretch={s} />
          </div>
        </div>
        <Card title="So geht's">
          <ol style={{ margin: 0, paddingLeft: '20px' }} class="stack">
            {s.cues.map((c) => (
              <li>{c}</li>
            ))}
          </ol>
          <p class="small muted mt">
            {s.bilateral ? 'Beide Seiten nacheinander, je ' : 'Halten für '}
            {s.secs} Sekunden. Langsam atmen, nicht wippen. Dehnen soll ziehen, aber nicht schmerzen.
          </p>
        </Card>
        <Btn block icon="play" onClick={() => { unlockAudio(); go(`/stretch/play/${s.id}?single=1`); }}>
          Jetzt dehnen ({s.bilateral ? `2× ${s.secs}` : s.secs} s)
        </Btn>
      </div>
    </div>
  );
}

/* ================= Player ================= */
export function StretchPlayer({ id, single }) {
  const custom = useLive(() => (single ? Promise.resolve(null) : get('routines', id)), [id]);
  const profile = useLive(() => getKV('profile', null), []);
  if (custom === undefined || profile === undefined) return null;
  let routine = null;
  if (single) {
    const s = STRETCH_BY_ID[id];
    if (s) routine = { id: 'single', name: s.name, items: [{ stretchId: s.id, secs: s.secs }] };
  } else routine = PRESET_ROUTINES.find((r) => r.id === id) || custom;
  if (!routine)
    return (
      <div class="page no-tabs">
        <Header title="Dehnen" backTo="/train?tab=dehnen" />
        <Empty text="Routine nicht gefunden." />
      </div>
    );
  return <Player routine={routine} profile={profile} />;
}

function Player({ routine, profile }) {
  const steps = useRef(buildSteps(routine)).current;
  const [idx, setIdx] = useState(0);
  const [phase, setPhase] = useState('prep'); // prep | hold | done
  const [end, setEnd] = useState(Date.now() + PREP_SECS * 1000);
  const [paused, setPaused] = useState(null); // verbleibende ms wenn pausiert
  const [voice, setVoice] = useState(profile?.voice !== false);
  const [now, setNow] = useState(Date.now());
  const heldMap = useRef({});
  const held = { get current() { return Object.values(heldMap.current).reduce((a, b) => a + b, 0); } };
  const lastBeep = useRef(null);
  const saved = useRef(false);
  useWakeLock(phase !== 'done');

  const say = (t) => voice && speak(t);
  const step = steps[idx];
  const next = steps[idx + 1];

  const announcePrep = (i) => {
    const st = steps[i];
    const prev = steps[i - 1];
    if (prev && prev.stretch.id === st.stretch.id) say('Seite wechseln');
    else say(`${i === 0 ? '' : 'Als Nächstes: '}${st.stretch.name}${st.side ? (st.side === 'rechts' ? ', rechte Seite' : ', linke Seite') : ''}`);
  };

  useEffect(() => {
    announcePrep(0);
  }, []);

  useEffect(() => {
    if (paused !== null || phase === 'done') return;
    const t = setInterval(() => setNow(Date.now()), 200);
    return () => clearInterval(t);
  }, [paused, phase]);

  const left = paused !== null ? paused : Math.max(0, end - now);
  const leftS = Math.ceil(left / 1000);

  // Countdown-Töne & Phasenwechsel
  useEffect(() => {
    if (paused !== null || phase === 'done') return;
    if (leftS <= 3 && leftS > 0 && lastBeep.current !== `${idx}-${phase}-${leftS}`) {
      lastBeep.current = `${idx}-${phase}-${leftS}`;
      beep(660, 0.1, 0.18);
    }
    if (left <= 0) advance();
  }, [leftS, left <= 0]);

  const finish = async () => {
    setPhase('done');
    if (!saved.current && held.current >= 20) {
      saved.current = true;
      await put('stretchlogs', { id: uid(), date: today(), ts: Date.now(), name: routine.name, routineId: routine.id, secs: Math.round(held.current), count: steps.length });
    }
    say('Geschafft. Gut gemacht!');
    beep(1046, 0.35);
  };

  const advance = () => {
    if (phase === 'prep') {
      setPhase('hold');
      setEnd(Date.now() + step.secs * 1000);
      beep(990, 0.2);
      return;
    }
    // hold beendet
    heldMap.current[idx] = step.secs;
    if (idx + 1 >= steps.length) return finish();
    setIdx(idx + 1);
    setPhase('prep');
    setEnd(Date.now() + SWITCH_SECS * 1000);
    announcePrep(idx + 1);
  };

  const skip = () => {
    if (phase === 'hold') heldMap.current[idx] = Math.max(heldMap.current[idx] || 0, step.secs - leftS);
    if (idx + 1 >= steps.length) return finish();
    setIdx(idx + 1);
    setPhase('prep');
    setPaused(null);
    setEnd(Date.now() + SWITCH_SECS * 1000);
    announcePrep(idx + 1);
  };
  const prev = () => {
    const i = Math.max(0, idx - 1);
    setIdx(i);
    setPhase('prep');
    setPaused(null);
    setEnd(Date.now() + SWITCH_SECS * 1000);
    announcePrep(i);
  };
  const togglePause = () => {
    unlockAudio();
    if (paused !== null) {
      setEnd(Date.now() + paused);
      setNow(Date.now());
      setPaused(null);
    } else setPaused(Math.max(0, end - Date.now()));
  };
  const quit = async () => {
    if (phase === 'done' || (await confirmDialog('Dehnen beenden?', { ok: 'Beenden' }))) {
      if (phase !== 'done' && !saved.current && held.current >= 20) {
        saved.current = true;
        await put('stretchlogs', { id: uid(), date: today(), ts: Date.now(), name: routine.name, routineId: routine.id, secs: Math.round(held.current), count: idx });
      }
      try {
        window.speechSynthesis && window.speechSynthesis.cancel();
      } catch (e) {}
      back('/train?tab=dehnen');
    }
  };
  const toggleVoice = async () => {
    const v = !voice;
    setVoice(v);
    const p = await getKV('profile', null);
    if (p) await setKV('profile', { ...p, voice: v });
  };

  if (phase === 'done') {
    return (
      <div class="player" style={{ justifyContent: 'center', alignItems: 'center', textAlign: 'center', gap: '14px' }}>
        <div class="icon-btn acc" style={{ width: '72px', height: '72px', borderRadius: '36px' }}>
          <Icon name="check" size={36} stroke={3} />
        </div>
        <h1>Geschafft!</h1>
        <p class="muted">
          {routine.name} · {fmtDur(held.current)} gedehnt
        </p>
        <Btn onClick={() => replace('/train?tab=dehnen')} class="mt">
          Fertig
        </Btn>
      </div>
    );
  }

  const totalPhase = phase === 'prep' ? (idx === 0 ? PREP_SECS : SWITCH_SECS) : step.secs;
  const pct = 1 - left / (totalPhase * 1000);

  return (
    <div class="player">
      <div class="hstack">
        <IconBtn name="close" label="Beenden" onClick={quit} />
        <div class="grow center-text small muted tnum">
          {idx + 1} / {steps.length}
        </div>
        <IconBtn name={voice ? 'sound' : 'mute'} label={voice ? 'Ansage aus' : 'Ansage an'} onClick={toggleVoice} />
      </div>
      <div class="bar" style={{ height: '4px', marginTop: '6px' }}>
        <div class="bar-fill" style={{ width: ((idx + (phase === 'hold' ? pct : 0)) / steps.length) * 100 + '%' }} />
      </div>
      <div class="center-text" style={{ marginTop: '14px' }}>
        <h1 style={{ fontSize: '24px' }}>{step.stretch.name}</h1>
        <div class="hstack" style={{ justifyContent: 'center', marginTop: '6px', gap: '8px' }}>
          {step.side && <span class="side-tag">{step.side === 'rechts' ? 'Rechte Seite' : 'Linke Seite'}</span>}
          <span class="small muted">{step.stretch.area}</span>
        </div>
      </div>
      <div class="player-fig">
        {phase === 'prep' && (
          <div class="prep">
            <span class="chip">{steps[idx - 1] && steps[idx - 1].stretch.id === step.stretch.id ? 'Seite wechseln' : 'Bereit machen'}</span>
          </div>
        )}
        <div class="fig-box" style={{ opacity: phase === 'prep' ? 0.55 : 1, transition: 'opacity .3s' }}>
          <Figure stretch={step.stretch} mirror={step.side === 'links'} paused={paused !== null || phase === 'prep'} />
        </div>
      </div>
      <div class="center-text">
        <div class="player-time" style={{ color: phase === 'prep' ? 'var(--text-2)' : 'var(--text)' }}>{fmtDur(leftS)}</div>
        <p class="small muted" style={{ minHeight: '40px', marginTop: '8px', padding: '0 10px' }}>
          {phase === 'prep' ? step.stretch.cues[0] : step.stretch.cues[Math.min(step.stretch.cues.length - 1, Math.floor((1 - left / (step.secs * 1000)) * step.stretch.cues.length))]}
        </p>
        {next && <div class="tiny dim">Danach: {next.stretch.id === step.stretch.id ? 'andere Seite' : next.stretch.name}</div>}
      </div>
      <div class="player-ctrls">
        <IconBtn name="prev" label="Zurück" onClick={prev} />
        <button class="icon-btn main" aria-label={paused !== null ? 'Weiter' : 'Pause'} onClick={togglePause}>
          <Icon name={paused !== null ? 'play' : 'pause'} fill={paused !== null} size={30} stroke={3} />
        </button>
        <IconBtn name="skip" label="Überspringen" onClick={skip} />
      </div>
    </div>
  );
}

/* ================= Routine bearbeiten ================= */
export function RoutineEditor({ id }) {
  const isNew = id === 'new';
  const preset = PRESET_ROUTINES.find((r) => r.id === id);
  const existing = useLive(() => (isNew || preset ? Promise.resolve(null) : get('routines', id)), [id]);
  const [r, setR] = useState(null);
  const [picker, setPicker] = useState(false);
  useEffect(() => {
    if (existing === undefined || r) return;
    if (preset) setR({ ...preset, items: preset.items.map((i) => ({ ...i })) });
    else setR(existing || { name: '', items: [] });
  }, [existing]);
  if (!r) return null;
  const setItem = (i, patch) => setR({ ...r, items: r.items.map((it, j) => (j === i ? { ...it, ...patch } : it)) });
  const move = (i, d) => {
    const it = [...r.items];
    const j = i + d;
    if (j < 0 || j >= it.length) return;
    [it[i], it[j]] = [it[j], it[i]];
    setR({ ...r, items: it });
  };
  const save = async (start) => {
    if (!r.name.trim()) return toast('Bitte einen Namen eingeben');
    if (!r.items.length) return toast('Füge mindestens eine Übung hinzu');
    const items = r.items.map((it) => ({ ...it, secs: Math.max(5, Math.min(300, Math.round(it.secs) || 30)) }));
    const out = { id: preset || isNew ? uid() : r.id, name: r.name.trim(), items, createdAt: r.createdAt || Date.now() };
    if (preset && out.name === preset.name) out.name = preset.name + ' (eigene)';
    await put('routines', out);
    if (start) replace('/stretch/play/' + out.id);
    else back('/train?tab=dehnen');
  };
  const remove = async () => {
    if (!(await confirmDialog('Routine löschen?', { ok: 'Löschen', danger: true }))) return;
    await del('routines', r.id);
    back('/train?tab=dehnen');
  };
  return (
    <div class="page no-tabs">
      <Header title={preset ? 'Vorlage' : isNew ? 'Neue Routine' : 'Routine bearbeiten'} backTo="/train?tab=dehnen" right={!preset && !isNew && <IconBtn name="trash" label="Löschen" onClick={remove} />} />
      <div class="stack">
        {preset && <p class="small muted">Vorlagen lassen sich nicht überschreiben. Änderungen werden als eigene Routine gespeichert.</p>}
        <Field label="Name">
          <TextInput value={r.name} onInput={(v) => setR({ ...r, name: v })} placeholder="z. B. Abendroutine" />
        </Field>
        <div class="small muted">Dauer ca. {mins(routineDuration(r))}</div>
        {r.items.map((it, i) => {
          const s = STRETCH_BY_ID[it.stretchId];
          return (
            <Card>
              <div class="hstack">
                <div style={{ width: '54px', height: '54px', flexShrink: 0 }}>
                  <Figure stretch={s} animate={false} showFocus={false} />
                </div>
                <div class="grow">
                  <div class="row-title">{s.name}</div>
                  <div class="row-sub">{s.bilateral ? 'beide Seiten' : s.area}</div>
                </div>
                <div style={{ width: '82px' }}>
                  <NumInput value={it.secs} onChange={(v) => setItem(i, { secs: Number.isNaN(v) ? NaN : Math.round(v) })} suffix="s" decimals={false} />
                </div>
              </div>
              <div class="hstack" style={{ justifyContent: 'flex-end', marginTop: '4px' }}>
                <IconBtn name="up" label="Nach oben" size={18} onClick={() => move(i, -1)} />
                <IconBtn name="down" label="Nach unten" size={18} onClick={() => move(i, 1)} />
                <IconBtn name="trash" label="Entfernen" size={18} onClick={() => setR({ ...r, items: r.items.filter((_, j) => j !== i) })} />
              </div>
            </Card>
          );
        })}
        <Btn kind="secondary" icon="plus" onClick={() => setPicker(true)}>
          Übung hinzufügen
        </Btn>
        <Btn block onClick={() => save(false)} class="mt">
          {preset ? 'Als eigene Routine speichern' : 'Speichern'}
        </Btn>
        <Btn block kind="outline" icon="play" onClick={() => save(true)}>
          Speichern & starten
        </Btn>
      </div>
      {picker && (
        <Sheet open title="Dehnübung hinzufügen" onClose={() => setPicker(false)} full>
          <div class="stretch-grid">
            {STRETCHES.map((s) => (
              <button
                class="stretch-tile"
                onClick={() => {
                  setR({ ...r, items: [...r.items, { stretchId: s.id, secs: s.secs }] });
                  setPicker(false);
                }}
              >
                <div class="fig-box">
                  <Figure stretch={s} animate={false} showFocus={false} />
                </div>
                <b>{s.name}</b>
              </button>
            ))}
          </div>
        </Sheet>
      )}
    </div>
  );
}
