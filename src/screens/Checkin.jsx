import { useEffect, useRef, useState } from 'preact/hooks';
import { Header, Btn, Field, NumInput, toast, confirmDialog } from '../components/ui.jsx';
import { Icon } from '../components/icons.jsx';
import { get, put, del, all } from '../lib/db.js';
import { today, fmtDate, resizeImage, useObjectUrl, useLive, fmt } from '../lib/util.js';
import { back } from '../lib/router.js';

export function Checkin({ date }) {
  const d = date || today();
  const existing = useLive(() => get('checkins', d), [d]);
  const existingPhoto = useLive(() => get('photos', d), [d]);
  const lastPhoto = useLive(async () => {
    const ps = await all('photos');
    return ps.filter((p) => p.date < d).sort((a, b) => (a.date < b.date ? 1 : -1))[0] || null;
  }, [d]);
  const lastWeight = useLive(async () => {
    const cs = await all('checkins');
    return cs.filter((c) => c.date < d && c.weight).sort((a, b) => (a.date < b.date ? 1 : -1))[0]?.weight ?? null;
  }, [d]);
  const [weight, setWeight] = useState(NaN);
  const [photo, setPhoto] = useState(undefined); // undefined = unverändert, null = gelöscht
  const [busy, setBusy] = useState(false);
  const fileRef = useRef();
  const inited = useRef(false);

  useEffect(() => {
    if (inited.current || existing === undefined || lastWeight === undefined) return;
    inited.current = true;
    if (existing?.weight) setWeight(existing.weight);
  }, [existing, lastWeight]);

  const shownBlob = photo === undefined ? existingPhoto?.blob : photo?.blob;
  const url = useObjectUrl(shownBlob || null);
  const lastUrl = useObjectUrl(lastPhoto?.thumb || null);

  const onFile = async (e) => {
    const f = e.currentTarget.files[0];
    e.currentTarget.value = '';
    if (!f) return;
    setBusy(true);
    try {
      const blob = await resizeImage(f, 1080, 0.82);
      const thumb = await resizeImage(blob, 240, 0.7);
      setPhoto({ blob, thumb });
    } catch (err) {
      toast('Foto konnte nicht gelesen werden');
    }
    setBusy(false);
  };

  const save = async () => {
    if (!(weight > 20 && weight < 400)) {
      toast('Bitte ein gültiges Gewicht eingeben');
      return;
    }
    await put('checkins', { ...(existing || {}), date: d, weight: Math.round(weight * 10) / 10 });
    if (photo === null) await del('photos', d);
    else if (photo) await put('photos', { date: d, blob: photo.blob, thumb: photo.thumb, createdAt: Date.now() });
    toast('Check-in gespeichert');
    back('/');
  };

  const remove = async () => {
    if (!(await confirmDialog('Check-in für diesen Tag löschen (Gewicht und Foto)?', { ok: 'Löschen', danger: true }))) return;
    await del('checkins', d);
    await del('photos', d);
    back('/');
  };

  return (
    <div class="page no-tabs">
      <Header title="Check-in" sub={fmtDate(d)} backTo="/" right={existing && <button class="icon-btn" aria-label="Löschen" onClick={remove}><Icon name="trash" /></button>} />
      <div class="stack">
        <Field label="Gewicht (morgens, nüchtern)">
          <NumInput value={weight} onChange={setWeight} suffix="kg" placeholder={lastWeight ? fmt(lastWeight, 1) : '80,0'} autofocus={!existing} />
        </Field>
        {lastWeight && !existing && <div class="tiny dim" style={{ marginTop: '-6px' }}>Zuletzt: {fmt(lastWeight, 1)} kg</div>}

        <div class="field-label mt">Fortschrittsfoto</div>
        <button class="photo-drop" onClick={() => fileRef.current.click()} aria-label="Foto aufnehmen">
          {url ? (
            <img src={url} alt="Fortschrittsfoto" />
          ) : (
            <>
              <Icon name="camera" size={36} />
              <span>{busy ? 'Wird verarbeitet …' : 'Foto aufnehmen'}</span>
              <span class="tiny dim">Gleicher Ort, gleiches Licht, gleiche Pose</span>
            </>
          )}
        </button>
        <input ref={fileRef} type="file" accept="image/*" capture="user" style={{ display: 'none' }} onChange={onFile} />
        {url && (
          <div class="hstack">
            <Btn kind="secondary" small icon="camera" onClick={() => fileRef.current.click()}>
              Neu aufnehmen
            </Btn>
            <Btn kind="ghost" small icon="trash" onClick={() => setPhoto(null)}>
              Entfernen
            </Btn>
          </div>
        )}
        {!url && lastUrl && (
          <div class="hstack small muted">
            <img src={lastUrl} alt="" style={{ width: '42px', height: '56px', objectFit: 'cover', borderRadius: '8px' }} />
            <span>Letztes Foto ({fmtDate(lastPhoto.date)}) als Orientierung für die Pose</span>
          </div>
        )}
        <Btn block onClick={save} class="mt" disabled={busy}>
          Speichern
        </Btn>
      </div>
    </div>
  );
}
