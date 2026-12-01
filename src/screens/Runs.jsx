import { useEffect, useRef, useState } from 'preact/hooks';
import { Header, Card, Btn, Field, NumInput, TextInput, Empty, IconBtn, Seg, Stat, toast, confirmDialog } from '../components/ui.jsx';
import { Icon } from '../components/icons.jsx';
import { useLive, today, fmtDur, fmtPace, fmtDate, fmtMax, parseDur, addDays } from '../lib/util.js';
import { all, get, put, del, uid } from '../lib/db.js';
import { parseGpx, pacePerKm, weekRange } from '../lib/calc.js';
import { go, replace, back } from '../lib/router.js';

const FEEL = [
  { value: 1, label: '😮‍💨' },
  { value: 2, label: '😐' },
  { value: 3, label: '🙂' },
  { value: 4, label: '💪' }
];

export function LaufenTab() {
  const runs = useLive(() => all('runs'), []);
  const fileRef = useRef();
  if (!runs) return null;
  const sorted = [...runs].sort((a, b) => (a.date === b.date ? (b.startTime || 0) - (a.startTime || 0) : a.date < b.date ? 1 : -1));
  const { from, to } = weekRange();
  const week = runs.filter((r) => r.date >= from && r.date <= to);
  const weekKm = week.reduce((a, r) => a + r.km, 0);
  const monthFrom = today().slice(0, 7) + '-01';
  const monthKm = runs.filter((r) => r.date >= monthFrom).reduce((a, r) => a + r.km, 0);

  const onFile = async (e) => {
    const f = e.currentTarget.files[0];
    e.currentTarget.value = '';
    if (!f) return;
    try {
      const txt = await f.text();
      const g = parseGpx(txt);
      const run = { id: uid(), date: g.date || today(), km: g.km, secs: g.secs, gain: g.gain, track: g.track, splits: g.splits, startTime: g.startTime, notes: g.name || '', source: 'gpx', createdAt: Date.now() };
      if (!run.secs) {
        await put('runs', run);
        toast('Strecke importiert – bitte Zeit ergänzen');
        go('/run/edit/' + run.id);
        return;
      }
      await put('runs', run);
      toast(`Lauf importiert: ${fmtMax(run.km, 2)} km`);
      go('/run/' + run.id);
    } catch (err) {
      toast(err.message || 'GPX-Datei konnte nicht gelesen werden');
    }
  };

  return (
    <div class="stack">
      <div class="grid2" style={{ marginTop: '4px' }}>
        <Stat label="Diese Woche" value={fmtMax(weekKm, 1)} unit="km" sub={`${week.length} Läufe`} />
        <Stat label="Dieser Monat" value={fmtMax(monthKm, 1)} unit="km" />
      </div>
      <div class="grid2">
        <Btn icon="plus" small onClick={() => go('/run/edit/new')}>
          Lauf eintragen
        </Btn>
        <Btn icon="upload" small kind="secondary" onClick={() => fileRef.current.click()}>
          GPX importieren
        </Btn>
      </div>
      <input ref={fileRef} type="file" accept=".gpx,application/gpx+xml,application/xml,text/xml" style={{ display: 'none' }} onChange={onFile} />
      <p class="tiny dim">
        GPX exportieren: In den meisten Lauf-Apps (z. B. Garmin, Runtastic, Komoot) beim Lauf auf „Teilen/Exportieren → GPX" tippen, in „Dateien" sichern und hier auswählen.
      </p>
      <div class="section-title">Läufe</div>
      {sorted.length ? (
        <div class="list">
          {sorted.map((r) => (
            <div class="row tappable" onClick={() => go('/run/' + r.id)}>
              <Icon name={r.track ? 'map' : 'run'} class="accent" />
              <div class="grow">
                <div class="row-title">{fmtMax(r.km, 2)} km</div>
                <div class="row-sub">
                  {fmtDate(r.date)} · {fmtDur(r.secs)} · {fmtPace(pacePerKm(r))}
                </div>
              </div>
              <Icon name="next" class="muted" />
            </div>
          ))}
        </div>
      ) : (
        <Empty icon="run" text="Trag deinen ersten Lauf ein oder importiere eine GPX-Datei aus deiner Lauf-App." />
      )}
    </div>
  );
}

export function RunEditor({ id }) {
  const isNew = !id || id === 'new';
  const existing = useLive(() => (isNew ? Promise.resolve(null) : get('runs', id)), [id]);
  const [r, setR] = useState(null);
  const [timeTxt, setTimeTxt] = useState('');
  useEffect(() => {
    if (existing === undefined || r) return;
    const base = existing || { date: today(), km: NaN, secs: null, notes: '', feel: 3 };
    setR(base);
    setTimeTxt(base.secs ? fmtDur(base.secs) : '');
  }, [existing]);
  if (!r) return null;
  const secs = parseDur(timeTxt);
  const pace = r.km > 0 && secs > 0 ? secs / r.km : null;
  const save = async () => {
    if (!(r.km > 0)) return toast('Bitte die Distanz eintragen');
    if (!(secs > 0)) return toast('Bitte die Zeit eintragen (z. B. 28:30)');
    const out = { ...r, id: r.id || uid(), secs, createdAt: r.createdAt || Date.now() };
    await put('runs', out);
    toast('Lauf gespeichert');
    if (isNew) replace('/run/' + out.id);
    else back('/train?tab=laufen');
  };
  return (
    <div class="page no-tabs">
      <Header title={isNew ? 'Lauf eintragen' : 'Lauf bearbeiten'} backTo="/train?tab=laufen" />
      <div class="stack">
        <Field label="Datum">
          <input class="input" type="date" value={r.date} max={today()} onInput={(e) => setR({ ...r, date: e.currentTarget.value || today() })} />
        </Field>
        <div class="grid2">
          <Field label="Distanz">
            <NumInput value={r.km} onChange={(v) => setR({ ...r, km: v })} suffix="km" placeholder="5,0" autofocus={isNew} />
          </Field>
          <Field label="Zeit" hint="mm:ss oder h:mm:ss">
            <TextInput value={timeTxt} onInput={setTimeTxt} placeholder="28:30" inputMode="numeric" />
          </Field>
        </div>
        <div class="small muted">Pace: <b style={{ color: 'var(--text)' }}>{fmtPace(pace)}</b></div>
        <Field label="Wie war's?">
          <Seg options={FEEL} value={r.feel} onChange={(v) => setR({ ...r, feel: v })} />
        </Field>
        <Field label="Notiz (optional)">
          <textarea class="input" value={r.notes} onInput={(e) => setR({ ...r, notes: e.currentTarget.value })} placeholder="z. B. Intervalle, Strecke am Fluss" />
        </Field>
        <Btn block onClick={save}>
          Speichern
        </Btn>
      </div>
    </div>
  );
}

function RunMap({ track }) {
  const ref = useRef();
  useEffect(() => {
    let map;
    let cancelled = false;
    (async () => {
      const L = (await import('leaflet')).default;
      if (cancelled || !ref.current) return;
      map = L.map(ref.current, { zoomControl: false, attributionControl: true });
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 18,
        attribution: '© OpenStreetMap-Mitwirkende'
      }).addTo(map);
      const line = L.polyline(track, { color: '#c5f04a', weight: 4, opacity: 0.95 }).addTo(map);
      L.circleMarker(track[0], { radius: 6, color: '#0d0f13', weight: 2, fillColor: '#00a888', fillOpacity: 1 }).addTo(map);
      L.circleMarker(track[track.length - 1], { radius: 6, color: '#0d0f13', weight: 2, fillColor: '#e76624', fillOpacity: 1 }).addTo(map);
      map.fitBounds(line.getBounds(), { padding: [20, 20] });
    })();
    return () => {
      cancelled = true;
      map && map.remove();
    };
  }, [track]);
  return <div class="map map-dark" ref={ref} />;
}

export function RunDetail({ id }) {
  const r = useLive(() => get('runs', id), [id]);
  if (r === undefined) return null;
  if (!r)
    return (
      <div class="page no-tabs">
        <Header title="Lauf" backTo="/train?tab=laufen" />
        <Empty text="Nicht gefunden." />
      </div>
    );
  const remove = async () => {
    if (!(await confirmDialog('Lauf löschen?', { ok: 'Löschen', danger: true }))) return;
    await del('runs', r.id);
    back('/train?tab=laufen');
  };
  const fastest = r.splits && r.splits.length ? Math.min(...r.splits.filter((s) => !s.partial).map((s) => s.secs)) : null;
  return (
    <div class="page no-tabs">
      <Header
        title={`${fmtMax(r.km, 2)} km Lauf`}
        sub={fmtDate(r.date)}
        backTo="/train?tab=laufen"
        right={
          <>
            <IconBtn name="edit" label="Bearbeiten" onClick={() => go('/run/edit/' + r.id)} />
            <IconBtn name="trash" label="Löschen" onClick={remove} />
          </>
        }
      />
      <div class="stack">
        {r.track && r.track.length > 1 && <RunMap track={r.track} />}
        <div class="grid3">
          <Stat label="Distanz" value={fmtMax(r.km, 2)} unit="km" />
          <Stat label="Zeit" value={fmtDur(r.secs)} />
          <Stat label="Pace" value={r.secs ? fmtDur(pacePerKm(r)) : '–'} unit="/km" />
        </div>
        {(r.gain > 0 || r.feel) && (
          <div class="grid2">
            {r.gain > 0 && <Stat label="Höhenmeter" value={fmtMax(r.gain, 0)} unit="m" />}
            {r.feel && <Stat label="Gefühl" value={FEEL.find((f) => f.value === r.feel)?.label} />}
          </div>
        )}
        {r.notes && <Card><p class="small">{r.notes}</p></Card>}
        {r.splits && r.splits.length > 0 && (
          <Card title="Kilometer-Splits">
            {r.splits.map((s) => (
              <div class="hstack between small" style={{ padding: '6px 0', borderBottom: '1px solid var(--border)' }}>
                <span class="muted">{s.partial ? `${fmtMax(s.km, 2)} km (Rest)` : `km ${s.km}`}</span>
                <b class={'tnum' + (s.secs === fastest ? ' accent' : '')}>{s.partial ? fmtDur(s.secs) : fmtPace(s.secs)}</b>
              </div>
            ))}
          </Card>
        )}
      </div>
    </div>
  );
}
