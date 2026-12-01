import { useEffect, useRef, useState } from 'preact/hooks';
import { Header, Card, Btn, Field, NumInput, Seg, Choice, Empty, toast, confirmDialog } from '../components/ui.jsx';
import { Icon } from '../components/icons.jsx';
import { useLive, today, fmt, fmtDate, toDateStr, blobToDataUrl, dataUrlToBlob } from '../lib/util.js';
import { getKV, setKV, put, STORES, db, clearAll, notify } from '../lib/db.js';
import { loadContext } from '../lib/data.js';
import { ACTIVITY, RATES, computeTargets } from '../lib/calc.js';
import { go, replace } from '../lib/router.js';

const Item = ({ icon, title, sub, onClick, danger }) => (
  <div class="row tappable" onClick={onClick}>
    <Icon name={icon} class={danger ? 'danger-text' : 'accent'} />
    <div class="grow">
      <div class={'row-title' + (danger ? ' danger-text' : '')}>{title}</div>
      {sub && <div class="row-sub">{sub}</div>}
    </div>
    <Icon name="next" class="muted" />
  </div>
);

export function More() {
  const lastBackup = useLive(() => getKV('lastBackup', null), []);
  const reset = async () => {
    if (!(await confirmDialog('Wirklich ALLE Daten löschen? Das kann nicht rückgängig gemacht werden. Mach vorher ein Backup.', { ok: 'Alles löschen', danger: true }))) return;
    if (!(await confirmDialog('Letzte Bestätigung: Alle Check-ins, Fotos, Mahlzeiten und Trainings werden gelöscht.', { ok: 'Endgültig löschen', danger: true }))) return;
    await clearAll();
    location.hash = '#/';
    location.reload();
  };
  return (
    <div class="page">
      <Header big title="Mehr" />
      <div class="list">
        <Item icon="target" title="Ziele" sub="Gewicht, Kraft, Laufen, Routine" onClick={() => go('/goals')} />
        <Item icon="flame" title="Profil & Kalorienziele" sub="Körperdaten, Tagesziele, Pausentimer" onClick={() => go('/profile')} />
        <Item icon="download" title="Backup & Wiederherstellung" sub={lastBackup ? 'Letztes Backup: ' + fmtDate(toDateStr(new Date(lastBackup))) : 'Noch kein Backup'} onClick={() => go('/backup')} />
        <Item icon="info" title="Über Daily Fit" sub="Datenquellen, Hinweise" onClick={() => go('/about')} />
      </div>
      <div class="section-title">Gefahrenzone</div>
      <div class="list">
        <Item icon="trash" title="Alle Daten löschen" danger onClick={reset} />
      </div>
    </div>
  );
}

export function ProfileSettings() {
  const ctx = useLive(loadContext, []);
  const [p, setP] = useState(null);
  const [manual, setManual] = useState(false);
  const [ov, setOv] = useState({});
  useEffect(() => {
    if (!ctx || p) return;
    setP(ctx.profile);
    setManual(!!ctx.profile?.targetsOverride);
    setOv(ctx.profile?.targetsOverride || {});
  }, [ctx]);
  if (!ctx || !p) return null;
  const set = (k) => (v) => setP({ ...p, [k]: v });
  const auto = computeTargets(p, ctx.curW);
  const save = async () => {
    if (!(p.height > 120 && p.birthYear > 1920)) return toast('Bitte Größe und Geburtsjahr prüfen');
    const out = { ...p, restSecs: Math.max(15, Math.min(600, Math.round(p.restSecs) || 90)) };
    if (manual) {
      if (!(ov.kcal > 800)) return toast('Bitte ein Kalorienziel eintragen');
      out.targetsOverride = { kcal: ov.kcal, protein: ov.protein || auto.protein, carbs: ov.carbs || auto.carbs, fat: ov.fat || auto.fat };
    } else delete out.targetsOverride;
    await setKV('profile', out);
    // Zielgewicht auch im Gewichtsziel aktualisieren
    const wg = ctx.goals.find((g) => g.type === 'weight');
    if (wg && out.goalWeight && wg.target !== out.goalWeight) {
      await put('goals', { ...wg, target: out.goalWeight });
    }
    toast('Gespeichert');
    replace('/more');
  };
  return (
    <div class="page no-tabs">
      <Header title="Profil & Kalorienziele" backTo="/more" />
      <div class="stack">
        <Field label="Geschlecht">
          <Seg options={[{ value: 'm', label: 'Männlich' }, { value: 'f', label: 'Weiblich' }]} value={p.sex} onChange={set('sex')} />
        </Field>
        <div class="grid2">
          <Field label="Geburtsjahr">
            <NumInput value={p.birthYear} onChange={set('birthYear')} decimals={false} />
          </Field>
          <Field label="Größe">
            <NumInput value={p.height} onChange={set('height')} suffix="cm" />
          </Field>
        </div>
        <Field label="Zielgewicht">
          <NumInput value={p.goalWeight} onChange={set('goalWeight')} suffix="kg" />
        </Field>
        <Field label="Aktivität (ohne erfasstes Training)">
          <select class="input" value={p.activity} onChange={(e) => set('activity')(Number(e.currentTarget.value))}>
            {ACTIVITY.map((a) => (
              <option value={a.v}>
                {a.label} – {a.sub}
              </option>
            ))}
          </select>
        </Field>
        {p.goalWeight < (ctx.curW || p.weight) && (
          <Field label="Abnehm-Tempo">
            <Seg options={RATES.map((r) => ({ value: r.v, label: r.label.replace(' / Woche', '') }))} value={p.rate} onChange={set('rate')} />
          </Field>
        )}

        <div class="section-title" style={{ margin: '10px 0 0' }}>Tagesziele</div>
        <Card>
          <div class="small muted">Berechnet aus deinem aktuellen Trendgewicht ({fmt(ctx.curW, 1)} kg):</div>
          <div class="grid2 mt">
            <div class="stat">
              <div class="stat-label">Kalorien</div>
              <div class="stat-value">{fmt(auto.kcal)}</div>
            </div>
            <div class="stat">
              <div class="stat-label">Protein / KH / Fett</div>
              <div class="stat-value" style={{ fontSize: '16px' }}>
                {auto.protein} / {auto.carbs} / {auto.fat} g
              </div>
            </div>
          </div>
          <div class="tiny dim mt">Grundumsatz {fmt(auto.bmr)} kcal · Gesamtbedarf {fmt(auto.tdee)} kcal. Passt sich automatisch an, wenn sich dein Gewicht ändert.</div>
        </Card>
        <Choice
          options={[
            { value: false, label: 'Automatisch berechnen', sub: 'Empfohlen' },
            { value: true, label: 'Eigene Werte festlegen', sub: 'z. B. Vorgaben vom Coach' }
          ]}
          value={manual}
          onChange={setManual}
        />
        {manual && (
          <div class="grid2">
            <Field label="Kalorien">
              <NumInput value={ov.kcal} onChange={(v) => setOv({ ...ov, kcal: v })} suffix="kcal" />
            </Field>
            <Field label="Protein">
              <NumInput value={ov.protein} onChange={(v) => setOv({ ...ov, protein: v })} suffix="g" />
            </Field>
            <Field label="Kohlenhydrate">
              <NumInput value={ov.carbs} onChange={(v) => setOv({ ...ov, carbs: v })} suffix="g" />
            </Field>
            <Field label="Fett">
              <NumInput value={ov.fat} onChange={(v) => setOv({ ...ov, fat: v })} suffix="g" />
            </Field>
          </div>
        )}

        <div class="section-title" style={{ margin: '10px 0 0' }}>Training</div>
        <Field label="Standard-Pause zwischen Sätzen">
          <NumInput value={p.restSecs} onChange={set('restSecs')} suffix="Sek." decimals={false} />
        </Field>
        <Field label="Sprachansage beim Dehnen">
          <Seg options={[{ value: true, label: 'An' }, { value: false, label: 'Aus' }]} value={p.voice !== false} onChange={set('voice')} />
        </Field>
        <Btn block onClick={save} class="mt">
          Speichern
        </Btn>
      </div>
    </div>
  );
}

/* ================= Backup ================= */
async function exportAll() {
  const d = await db();
  const out = { app: 'dailyfit', version: 1, exportedAt: new Date().toISOString(), stores: {} };
  for (const s of STORES) {
    if (s === 'kv') {
      const keys = await d.getAllKeys('kv');
      const vals = await d.getAll('kv');
      out.stores.kv = keys.map((k, i) => [k, vals[i]]);
    } else if (s === 'photos') {
      const ps = await d.getAll('photos');
      out.stores.photos = [];
      for (const p of ps) out.stores.photos.push({ ...p, blob: p.blob ? await blobToDataUrl(p.blob) : null, thumb: p.thumb ? await blobToDataUrl(p.thumb) : null });
    } else out.stores[s] = await d.getAll(s);
  }
  return out;
}

async function importAll(data) {
  if (!data || data.app !== 'dailyfit' || !data.stores) throw new Error('Das ist keine Daily-Fit-Backup-Datei.');
  // 1. Alles vorbereiten und prüfen, bevor irgendetwas gelöscht wird
  const prepared = {};
  for (const s of STORES) {
    const rows = data.stores[s] || [];
    if (!Array.isArray(rows)) throw new Error('Backup-Datei ist beschädigt (' + s + ').');
    if (s === 'kv') {
      prepared.kv = rows.filter((r) => Array.isArray(r) && r.length === 2);
    } else if (s === 'photos') {
      prepared.photos = [];
      for (const p of rows) {
        if (!p || !p.date) continue;
        try {
          prepared.photos.push({ ...p, blob: p.blob ? await dataUrlToBlob(p.blob) : null, thumb: p.thumb ? await dataUrlToBlob(p.thumb) : null });
        } catch (e) {
          throw new Error('Ein Foto im Backup ist beschädigt. Import abgebrochen, deine Daten sind unverändert.');
        }
      }
    } else {
      const key = s === 'checkins' ? 'date' : 'id';
      prepared[s] = rows.filter((r) => r && r[key] !== undefined && r[key] !== null);
    }
  }
  if (!prepared.kv.some(([k]) => k === 'profile')) throw new Error('Im Backup fehlt das Profil – Import abgebrochen.');
  // 2. In EINER Transaktion ersetzen: schlägt etwas fehl, bleibt alles wie vorher
  const d = await db();
  const tx = d.transaction(STORES, 'readwrite');
  try {
    for (const s of STORES) {
      const st = tx.objectStore(s);
      st.clear();
      if (s === 'kv') for (const [k, v] of prepared.kv) st.put(v, k);
      else for (const r of prepared[s]) st.put(r);
    }
    await tx.done;
  } catch (e) {
    try {
      tx.abort();
    } catch (x) {}
    throw new Error('Import fehlgeschlagen, deine bisherigen Daten sind unverändert.');
  }
  notify('*');
}

export function Backup() {
  const [busy, setBusy] = useState('');
  const fileRef = useRef();
  const lastBackup = useLive(() => getKV('lastBackup', null), []);
  const profile = useLive(() => getKV('profile', null), []);

  const [file, setFile] = useState(null);

  const prepare = async () => {
    setBusy('Backup wird erstellt …');
    try {
      const data = await exportAll();
      const blob = new Blob([JSON.stringify(data)], { type: 'application/json' });
      const name = `dailyfit-backup-${today()}.json`;
      setFile(new File([blob], name, { type: 'application/json' }));
    } catch (e) {
      toast('Backup fehlgeschlagen: ' + e.message);
    }
    setBusy('');
  };

  // Teilen direkt aus dem Tippen heraus (iOS verlangt eine Nutzeraktion)
  const saveFile = async () => {
    if (!file) return;
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: 'Daily Fit Backup' });
        await setKV('lastBackup', Date.now());
        setFile(null);
        toast('Backup gespeichert');
      } catch (e) {
        if (e.name !== 'AbortError') toast('Teilen nicht möglich: ' + e.message);
      }
      return;
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(file);
    a.download = file.name;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      URL.revokeObjectURL(a.href);
      a.remove();
    }, 1000);
    await setKV('lastBackup', Date.now());
    setFile(null);
    toast('Backup heruntergeladen');
  };

  const onFile = async (e) => {
    const f = e.currentTarget.files[0];
    e.currentTarget.value = '';
    if (!f) return;
    if (!(await confirmDialog('Backup wiederherstellen? Alle aktuellen Daten auf diesem Gerät werden dabei ersetzt.', { ok: 'Wiederherstellen', danger: true }))) return;
    setBusy('Backup wird eingespielt …');
    try {
      const data = JSON.parse(await f.text());
      await importAll(data);
      toast('Backup wiederhergestellt');
      setTimeout(() => {
        location.hash = '#/';
        location.reload();
      }, 600);
    } catch (err) {
      toast(err.message || 'Datei konnte nicht gelesen werden');
      setBusy('');
    }
  };

  return (
    <div class="page no-tabs">
      <Header title="Backup" backTo={profile ? '/more' : '/'} />
      <div class="stack">
        <Card>
          <p class="small">
            Alle Daten (inkl. Fotos) liegen nur auf diesem iPhone. Sichere sie regelmäßig als Datei, z. B. in iCloud Drive über „In Dateien sichern". Damit kannst du sie auch auf ein neues iPhone übertragen.
          </p>
          <p class="small muted mt">{lastBackup ? 'Letztes Backup: ' + new Date(lastBackup).toLocaleString('de-DE') : 'Noch kein Backup erstellt.'}</p>
        </Card>
        {!file ? (
          <Btn block icon="download" onClick={prepare} disabled={!!busy}>
            Backup erstellen
          </Btn>
        ) : (
          <Btn block icon="download" onClick={saveFile}>
            Backup sichern ({(file.size / 1024 / 1024).toFixed(1)} MB)
          </Btn>
        )}
        {file && <p class="tiny dim center-text">Tippe auf „Backup sichern" und wähle „In Dateien sichern", z. B. in iCloud Drive.</p>}
        <Btn block kind="secondary" icon="upload" onClick={() => fileRef.current.click()} disabled={!!busy}>
          Backup wiederherstellen
        </Btn>
        <input ref={fileRef} type="file" accept="application/json,.json" style={{ display: 'none' }} onChange={onFile} />
        {busy && <p class="muted center-text small">{busy}</p>}
      </div>
    </div>
  );
}

export function About() {
  return (
    <div class="page no-tabs">
      <Header title="Über Daily Fit" backTo="/more" />
      <div class="stack">
        <Card title="Deine Daten">
          <p class="small">Daily Fit speichert alles lokal auf deinem Gerät. Es gibt keinen Server und kein Konto. Nur Barcode-Abfragen gehen an Open Food Facts, Kartenkacheln kommen von OpenStreetMap.</p>
        </Card>
        <Card title="Datenquellen">
          <p class="small">
            Produktdaten: <a href="https://world.openfoodfacts.org" target="_blank" rel="noopener">Open Food Facts</a>, freie Datenbank unter der Open Database License (ODbL). Fehlt ein Produkt, kannst du es dort selbst ergänzen.
          </p>
          <p class="small mt">Karten: © OpenStreetMap-Mitwirkende.</p>
          <p class="small mt">Kalorienbedarf: Mifflin-St-Jeor-Formel. Maximalkraft: Epley-Formel. Laufprognosen: Riegel-Formel. Alles Schätzwerte.</p>
        </Card>
        <Card title="Hinweis">
          <p class="small muted">Die App ersetzt keine ärztliche oder ernährungsfachliche Beratung. Hör beim Dehnen und Trainieren auf deinen Körper.</p>
        </Card>
        <p class="tiny dim center-text">Version 1.0</p>
      </div>
    </div>
  );
}
