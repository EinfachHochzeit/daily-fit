import { useState } from 'preact/hooks';
import { Header, Card, Btn, Bar, Sheet, Field, NumInput, Choice, Empty, TextInput, confirmDialog, toast } from '../components/ui.jsx';
import { Icon } from '../components/icons.jsx';
import { useLive, parseDur, fmtDur } from '../lib/util.js';
import { loadContext } from '../lib/data.js';
import { put, del, uid, getKV, setKV } from '../lib/db.js';
import { goalProgress, GOAL_TYPES, ROUTINE_WHAT, KINDS } from '../lib/calc.js';

function GoalEditor({ goal, ctx, onClose }) {
  const [g, setG] = useState(goal);
  const [timeTxt, setTimeTxt] = useState(goal.secs && goal.type === 'run_time' ? fmtDur(goal.secs) : '');
  const set = (k) => (v) => setG({ ...g, [k]: v });
  const ex = ctx.exercises.find((e) => e.id === g.exerciseId);
  const isNew = !goal.id;

  const save = async () => {
    const out = { ...g };
    if (out.type === 'run_time') out.secs = parseDur(timeTxt);
    const ok =
      (out.type === 'weight' && out.target > 30) ||
      (out.type === 'strength' && ex && (ex.kind === 'weight' ? out.weight > 0 && out.reps > 0 : ex.kind === 'time' ? out.secs > 0 : out.reps > 0)) ||
      (out.type === 'run_time' && out.km > 0 && out.secs > 0) ||
      (out.type === 'run_weekly' && out.km > 0) ||
      (out.type === 'routine' && out.perWeek > 0 && out.what) ||
      (out.type === 'daily_reps' && out.exerciseId && out.total > 0 && out.step > 0);
    if (!ok) {
      toast('Bitte alle Felder ausfüllen');
      return;
    }
    if (!out.id) out.id = uid();
    if (!out.createdAt) out.createdAt = Date.now();
    await put('goals', out);
    if (out.type === 'weight') {
      const p = await getKV('profile');
      if (p) await setKV('profile', { ...p, goalWeight: out.target });
    }
    onClose();
  };

  return (
    <Sheet open title={isNew ? 'Neues Ziel' : 'Ziel bearbeiten'} onClose={onClose}>
      <div class="stack">
        {isNew && (
          <Field label="Art">
            <select class="input" value={g.type} onChange={(e) => setG({ type: e.currentTarget.value })}>
              {Object.entries(GOAL_TYPES)
                .filter(([k]) => k !== 'weight' || !ctx.goals.some((x) => x.type === 'weight'))
                .map(([k, v]) => (
                  <option value={k}>{v}</option>
                ))}
            </select>
          </Field>
        )}
        {g.type === 'weight' && (
          <div class="grid2">
            <Field label="Startgewicht">
              <NumInput value={g.start} onChange={set('start')} suffix="kg" />
            </Field>
            <Field label="Zielgewicht">
              <NumInput value={g.target} onChange={set('target')} suffix="kg" />
            </Field>
          </div>
        )}
        {g.type === 'strength' && (
          <>
            <Field label="Übung">
              <select class="input" value={g.exerciseId || ''} onChange={(e) => set('exerciseId')(e.currentTarget.value)}>
                <option value="">Übung wählen …</option>
                {ctx.exercises
                  .filter((e) => !e.archived)
                  .sort((a, b) => a.name.localeCompare(b.name))
                  .map((e) => (
                    <option value={e.id}>{e.name}</option>
                  ))}
              </select>
            </Field>
            {ex && ex.kind === 'weight' && (
              <div class="grid2">
                <Field label="Gewicht">
                  <NumInput value={g.weight} onChange={set('weight')} suffix="kg" placeholder="100" />
                </Field>
                <Field label="Wiederholungen">
                  <NumInput value={g.reps} onChange={set('reps')} decimals={false} placeholder="1" />
                </Field>
              </div>
            )}
            {ex && ex.kind === 'bodyweight' && (
              <Field label="Wiederholungen am Stück">
                <NumInput value={g.reps} onChange={set('reps')} decimals={false} placeholder="30" />
              </Field>
            )}
            {ex && ex.kind === 'time' && (
              <Field label="Sekunden">
                <NumInput value={g.secs} onChange={set('secs')} decimals={false} suffix="s" placeholder="120" />
              </Field>
            )}
            {ex && <p class="tiny dim">{KINDS[ex.kind].label}</p>}
          </>
        )}
        {g.type === 'daily_reps' && (
          <>
            <Field label="Übung">
              <select class="input" value={g.exerciseId || ''} onChange={(e) => set('exerciseId')(e.currentTarget.value)}>
                <option value="">Übung wählen …</option>
                {ctx.exercises
                  .filter((e) => !e.archived && e.kind !== 'weight')
                  .sort((a, b) => a.name.localeCompare(b.name))
                  .map((e) => (
                    <option value={e.id}>{e.name}</option>
                  ))}
              </select>
            </Field>
            <div class="grid2">
              <Field label={ex && ex.kind === 'time' ? 'Sekunden pro Tag' : 'Wdh. pro Tag'}>
                <NumInput value={g.total} onChange={set('total')} decimals={false} placeholder="100" />
              </Field>
              <Field label="Pro Satz (Knopf)">
                <NumInput value={g.step} onChange={set('step')} decimals={false} placeholder="10" />
              </Field>
            </div>
            <p class="tiny dim">Auf der Startseite erscheint ein Zähler. Tippe nach jedem Satz auf „+“, verteilt über den Tag.</p>
          </>
        )}
        {g.type === 'run_time' && (
          <div class="grid2">
            <Field label="Distanz">
              <NumInput value={g.km} onChange={set('km')} suffix="km" placeholder="10" />
            </Field>
            <Field label="Zielzeit" hint="mm:ss oder h:mm:ss">
              <TextInput value={timeTxt} onInput={setTimeTxt} placeholder="50:00" inputMode="numeric" />
            </Field>
          </div>
        )}
        {g.type === 'run_weekly' && (
          <Field label="Kilometer pro Woche">
            <NumInput value={g.km} onChange={set('km')} suffix="km" placeholder="20" />
          </Field>
        )}
        {g.type === 'routine' && (
          <>
            <Field label="Was?">
              <Choice options={Object.entries(ROUTINE_WHAT).map(([k, v]) => ({ value: k, label: v }))} value={g.what} onChange={set('what')} />
            </Field>
            <Field label="Wie oft pro Woche?">
              <NumInput value={g.perWeek} onChange={set('perWeek')} decimals={false} placeholder="3" />
            </Field>
          </>
        )}
        <Btn block onClick={save}>
          Speichern
        </Btn>
        {!isNew && g.type !== 'weight' && (
          <Btn
            block
            kind="danger"
            onClick={async () => {
              if (await confirmDialog('Ziel löschen?', { ok: 'Löschen', danger: true })) {
                await del('goals', g.id);
                onClose();
              }
            }}
          >
            Ziel löschen
          </Btn>
        )}
      </div>
    </Sheet>
  );
}

export function Goals() {
  const ctx = useLive(loadContext, []);
  const [edit, setEdit] = useState(null);
  if (!ctx) return null;
  const goals = [...ctx.goals].sort((a, b) => (a.type === 'weight' ? -1 : b.type === 'weight' ? 1 : a.createdAt - b.createdAt));
  return (
    <div class="page no-tabs">
      <Header title="Ziele" backTo="/more" right={<button class="icon-btn acc" aria-label="Ziel hinzufügen" onClick={() => setEdit({ type: 'strength' })}><Icon name="plus" /></button>} />
      {goals.length ? (
        <div class="stack">
          {goals.map((g) => {
            const pr = goalProgress(g, ctx);
            return (
              <Card class="tappable" onClick={() => setEdit(g)}>
                <div class="hstack between small muted" style={{ marginBottom: '4px' }}>
                  <span>{GOAL_TYPES[g.type]}</span>
                  <span class="tnum">{Math.round(pr.pct * 100)} %</span>
                </div>
                <div class="row-title" style={{ marginBottom: '8px' }}>{pr.text}</div>
                <Bar value={pr.pct} max={1} color={pr.pct >= 1 ? 'var(--good)' : undefined} height={10} />
                {pr.sub && <div class="small muted" style={{ marginTop: '6px' }}>{pr.pct >= 1 ? '✓ Erreicht · ' : ''}{pr.sub}</div>}
              </Card>
            );
          })}
        </div>
      ) : (
        <Empty icon="target" title="Noch keine Ziele" text="Lege Ziele für Gewicht, Kraft, Laufen oder deine Routine an." />
      )}
      <Btn block kind="secondary" icon="plus" class="mt" onClick={() => setEdit({ type: 'strength' })}>
        Ziel hinzufügen
      </Btn>
      {edit && <GoalEditor goal={edit} ctx={ctx} onClose={() => setEdit(null)} />}
    </div>
  );
}
