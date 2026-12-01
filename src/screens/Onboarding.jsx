import { useState } from 'preact/hooks';
import { Btn, Choice, Field, NumInput, Seg } from '../components/ui.jsx';
import { ACTIVITY, RATES, computeTargets } from '../lib/calc.js';
import { put, setKV } from '../lib/db.js';
import { fmt, today } from '../lib/util.js';
import { go } from '../lib/router.js';

export function Onboarding() {
  const [step, setStep] = useState(0);
  const [p, setP] = useState({ sex: 'm', birthYear: NaN, height: NaN, weight: NaN, activity: 1.375, goalWeight: NaN, rate: 0.5 });
  const set = (k) => (v) => setP({ ...p, [k]: v });
  const valid1 = p.birthYear > 1920 && p.birthYear < 2015 && p.height > 120 && p.height < 230 && p.weight > 35 && p.weight < 300;
  const losing = p.goalWeight && p.goalWeight < p.weight - 0.3;
  const t = valid1 ? computeTargets({ ...p, goalWeight: p.goalWeight || p.weight }) : null;

  const finish = async () => {
    const profile = {
      sex: p.sex,
      birthYear: p.birthYear,
      height: p.height,
      weight: p.weight,
      activity: p.activity,
      goalWeight: p.goalWeight || p.weight,
      rate: p.rate,
      startDate: today(),
      restSecs: 90,
      voice: true,
      createdAt: Date.now()
    };
    await put('checkins', { date: today(), weight: p.weight });
    await put('goals', { id: 'goal-weight', type: 'weight', start: p.weight, target: profile.goalWeight, createdAt: Date.now() });
    await setKV('profile', profile);
    go('/');
  };

  const steps = 4;
  const Dots = () => (
    <div class="ob-dots">
      {Array.from({ length: steps }).map((_, i) => (
        <i class={i === step - 1 ? 'on' : ''} />
      ))}
    </div>
  );

  if (step === 0)
    return (
      <div class="page no-tabs">
        <div class="ob-step" style={{ justifyContent: 'center', alignItems: 'center', textAlign: 'center', gap: '16px' }}>
          <img src="icon-192.png" class="logo" alt="" />
          <h1 style={{ fontSize: '32px' }}>Daily Fit</h1>
          <p class="muted" style={{ maxWidth: '300px' }}>
            Ernährung, Training, Dehnen und Laufen an einem Ort. Deine Daten bleiben auf diesem iPhone.
          </p>
          <Btn onClick={() => setStep(1)} class="mt2">
            Los geht's
          </Btn>
          <button class="small muted mt" onClick={() => go('/backup')}>
            Backup wiederherstellen
          </button>
        </div>
      </div>
    );

  return (
    <div class="page no-tabs">
      <div class="ob-step">
        <Dots />
        {step === 1 && (
          <div class="stack">
            <h1>Über dich</h1>
            <p class="muted">Damit berechne ich deinen Kalorienbedarf.</p>
            <Field label="Geschlecht">
              <Seg
                options={[
                  { value: 'm', label: 'Männlich' },
                  { value: 'f', label: 'Weiblich' }
                ]}
                value={p.sex}
                onChange={set('sex')}
              />
            </Field>
            <Field label="Geburtsjahr">
              <NumInput value={p.birthYear} onChange={set('birthYear')} placeholder="z. B. 1997" decimals={false} />
            </Field>
            <div class="grid2">
              <Field label="Größe">
                <NumInput value={p.height} onChange={set('height')} suffix="cm" placeholder="180" />
              </Field>
              <Field label="Gewicht heute">
                <NumInput value={p.weight} onChange={set('weight')} suffix="kg" placeholder="80,0" />
              </Field>
            </div>
          </div>
        )}
        {step === 2 && (
          <div class="stack">
            <h1>Wie aktiv bist du?</h1>
            <p class="muted">Ohne das Training, das du in der App erfasst, gerechnet über die ganze Woche.</p>
            <Choice options={ACTIVITY.map((a) => ({ value: a.v, label: a.label, sub: a.sub }))} value={p.activity} onChange={set('activity')} />
          </div>
        )}
        {step === 3 && (
          <div class="stack">
            <h1>Dein Zielgewicht</h1>
            <Field label="Zielgewicht" hint="Leer lassen, wenn du dein Gewicht halten willst.">
              <NumInput value={p.goalWeight} onChange={set('goalWeight')} suffix="kg" placeholder={fmt(p.weight, 1)} />
            </Field>
            {losing && (
              <Field label="Tempo">
                <Choice options={RATES.map((r) => ({ value: r.v, label: r.label, sub: r.sub }))} value={p.rate} onChange={set('rate')} />
              </Field>
            )}
          </div>
        )}
        {step === 4 && t && (
          <div class="stack">
            <h1>Dein Tagesziel</h1>
            <p class="muted">
              Berechnet aus Grundumsatz ({fmt(t.bmr)} kcal) und Aktivität ({fmt(t.tdee)} kcal Gesamtbedarf).
              {t.mode === 'abnehmen' && ' Mit Defizit fürs Abnehmen.'}
              {t.mode === 'zunehmen' && ' Mit leichtem Überschuss.'}
            </p>
            <div class="card center-text">
              <div class="big-num accent">{fmt(t.kcal)}</div>
              <div class="muted">kcal pro Tag</div>
              <div class="grid3 mt">
                <div class="stat">
                  <div class="stat-label">Protein</div>
                  <div class="stat-value">{t.protein} g</div>
                </div>
                <div class="stat">
                  <div class="stat-label">Kohlenh.</div>
                  <div class="stat-value">{t.carbs} g</div>
                </div>
                <div class="stat">
                  <div class="stat-label">Fett</div>
                  <div class="stat-value">{t.fat} g</div>
                </div>
              </div>
            </div>
            {t.floored && <p class="small muted">Das Ziel wurde auf ein sicheres Minimum angehoben.</p>}
            <p class="small dim">Richtwerte, die du später unter Mehr → Profil & Ziele anpassen kannst. Weitere Ziele (Kraft, Laufen, Routine) legst du unter Mehr → Ziele an.</p>
          </div>
        )}
        <div style={{ flex: 1 }} />
        <div class="hstack mt2">
          <Btn kind="ghost" onClick={() => setStep(step - 1)}>
            Zurück
          </Btn>
          <div class="grow" />
          {step < 4 ? (
            <Btn onClick={() => setStep(step + 1)} disabled={step === 1 && !valid1}>
              Weiter
            </Btn>
          ) : (
            <Btn onClick={finish}>Fertig</Btn>
          )}
        </div>
      </div>
    </div>
  );
}
