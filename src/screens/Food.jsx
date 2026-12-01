import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { Header, Card, Btn, Ring, Field, NumInput, TextInput, Seg, Sheet, Empty, IconBtn, toast, confirmDialog } from '../components/ui.jsx';
import { Icon } from '../components/icons.jsx';
import { MacroBars } from './Today.jsx';
import { useLive, useToday, today, addDays, fmt, fmtMax, fmtDate } from '../lib/util.js';
import { all, byDate, get, put, del, uid, byIndex } from '../lib/db.js';
import { loadContext, getFood, touchFood } from '../lib/data.js';
import { sumNutrients, nutrientsFor } from '../lib/calc.js';
import { BASIC_FOODS, MEALS, defaultMeal } from '../data/seed.js';
import { fetchBarcode, searchProducts } from '../lib/off.js';
import { NUTRI_COLORS, NOVA_INFO, nutrientLevels, LEVEL_TEXT, LEVEL_COLOR, novaOf, dayQuality } from '../lib/health.js';

const ALLERGENS_DE = { milk: 'Milch', gluten: 'Gluten', eggs: 'Ei', nuts: 'Schalenfrüchte', peanuts: 'Erdnüsse', soybeans: 'Soja', fish: 'Fisch', crustaceans: 'Krebstiere', molluscs: 'Weichtiere', celery: 'Sellerie', mustard: 'Senf', 'sesame-seeds': 'Sesam', 'sulphur-dioxide-and-sulphites': 'Sulfite', lupin: 'Lupinen' };

export function NutriBadge({ grade, size = 22 }) {
  if (!grade) return null;
  return (
    <span
      title={'Nutri-Score ' + grade.toUpperCase()}
      style={{ background: NUTRI_COLORS[grade], color: grade === 'c' ? '#2a2200' : '#fff', width: size + 'px', height: size + 'px', borderRadius: '6px', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800, fontSize: size * 0.6 + 'px', flexShrink: 0 }}
    >
      {grade.toUpperCase()}
    </span>
  );
}

function HealthCard({ food }) {
  const [showAdd, setShowAdd] = useState(false);
  const nova = novaOf(food);
  const levels = nutrientLevels(food);
  const adds = food.additives || [];
  const all = (food.allergens || []).map((a) => ALLERGENS_DE[a] || a);
  if (!food.nutriscore && !nova && !levels.length) return null;
  return (
    <Card title="Wie gesund?">
      {food.nutriscore && (
        <div style={{ marginBottom: '14px' }}>
          <div class="small muted" style={{ marginBottom: '6px' }}>Nutri-Score</div>
          <div class="hstack" style={{ gap: '4px' }}>
            {['a', 'b', 'c', 'd', 'e'].map((g) => (
              <span
                style={{
                  background: NUTRI_COLORS[g],
                  color: g === 'c' ? '#2a2200' : '#fff',
                  opacity: g === food.nutriscore ? 1 : 0.28,
                  flex: g === food.nutriscore ? 1.6 : 1,
                  height: g === food.nutriscore ? '40px' : '30px',
                  borderRadius: '8px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontWeight: 800,
                  fontSize: g === food.nutriscore ? '20px' : '14px'
                }}
              >
                {g.toUpperCase()}
              </span>
            ))}
          </div>
        </div>
      )}
      {nova && (
        <div class="hstack" style={{ marginBottom: '12px' }}>
          <span style={{ background: NOVA_INFO[nova].color, color: '#fff', fontWeight: 800, borderRadius: '8px', padding: '4px 10px', fontSize: '14px' }}>NOVA {nova}</span>
          <span class="small">
            {NOVA_INFO[nova].label}
            {food.source === 'basic' && <span class="dim"> · Richtwert</span>}
          </span>
        </div>
      )}
      {levels.length > 0 && (
        <div class="stack" style={{ gap: '6px' }}>
          {levels.map((l) => (
            <div class="hstack small">
              <span class="dot" style={{ background: LEVEL_COLOR[l.level] }} />
              <span class="grow">
                {l.name}: <b>{LEVEL_TEXT[l.level]}</b>
              </span>
              {typeof l.value === 'number' && <span class="muted tnum">{fmtMax(l.value, 1)} g</span>}
            </div>
          ))}
        </div>
      )}
      {adds.length > 0 && (
        <button class="small muted mt" style={{ textAlign: 'left', display: 'block' }} onClick={() => setShowAdd(!showAdd)}>
          {adds.length} {adds.length === 1 ? 'Zusatzstoff' : 'Zusatzstoffe'} {showAdd ? `: ${adds.join(', ')}` : '›'}
        </button>
      )}
      {all.length > 0 && <div class="small muted mt">Allergene: {all.join(', ')}</div>}
      <div class="tiny dim mt">{food.source === 'off' ? 'Bewertung: Open Food Facts.' : 'Ampel aus den Nährwerten berechnet.'} Ampel pro 100 g.</div>
    </Card>
  );
}
import { go, replace, back } from '../lib/router.js';

const MEAL_SHORT = { breakfast: 'Früh', lunch: 'Mittag', dinner: 'Abend', snack: 'Snack' };
const qs = (o) => '?' + new URLSearchParams(Object.entries(o).filter(([, v]) => v)).toString();

function FoodThumb({ food }) {
  if (food?.image) return <img class="food-thumb" src={food.image} alt="" loading="lazy" />;
  return (
    <div class="food-thumb">
      <Icon name="food" size={20} />
    </div>
  );
}

/* ================= Tagebuch ================= */
export function FoodDiary({ date }) {
  const t = useToday();
  const d = date || t;
  const dq = date && date !== t ? date : '';
  const ctx = useLive(loadContext, []);
  const logs = useLive(() => byDate('foodlog', d), [d]);
  const yLogs = useLive(() => byDate('foodlog', addDays(d, -1)), [d]);
  const foods = useLive(() => all('foods'), []);
  const [quick, setQuick] = useState(null);
  if (!ctx || !logs) return null;
  const { targets } = ctx;
  const sum = sumNutrients(logs);
  const remaining = targets.kcal - sum.kcal;

  const copyYesterday = async (meal) => {
    const src = (yLogs || []).filter((l) => l.meal === meal);
    for (const l of src) await put('foodlog', { ...l, id: uid(), date: d, ts: Date.now() });
    toast(`${src.length} Einträge übernommen`);
  };

  return (
    <div class="page">
      <Header
        big
        title="Ernährung"
        right={
          <div class="hstack" style={{ gap: '0' }}>
            <IconBtn name="back" label="Vorheriger Tag" onClick={() => replace('/food' + qs({ d: addDays(d, -1) }))} />
            <button class="small" style={{ minWidth: '74px', fontWeight: 650 }} onClick={() => replace('/food')}>
              {fmtDate(d, { noWeekday: true })}
            </button>
            <IconBtn name="next" label="Nächster Tag" onClick={() => replace('/food' + qs({ d: addDays(d, 1) }))} />
          </div>
        }
      />
      <div class="stack">
        <Card>
          <div class="hstack" style={{ gap: '18px' }}>
            <Ring value={sum.kcal} max={targets.kcal} size={104} stroke={10}>
              <div class="big-num" style={{ fontSize: '22px' }}>{fmt(Math.abs(remaining))}</div>
              <div class="tiny muted">{remaining >= 0 ? 'übrig' : 'drüber'}</div>
            </Ring>
            <div class="grow">
              <div class="small muted">Gegessen</div>
              <div class="big-num" style={{ fontSize: '26px' }}>
                {fmt(sum.kcal)} <span class="stat-unit">/ {fmt(targets.kcal)} kcal</span>
              </div>
            </div>
          </div>
          <div class="mt">
            <MacroBars sum={sum} targets={targets} />
          </div>
        </Card>

        <QualityCard logs={logs} foods={foods} />

        {MEALS.map((m) => {
          const items = logs.filter((l) => l.meal === m.id).sort((a, b) => a.ts - b.ts);
          const ms = sumNutrients(items);
          const yCount = (yLogs || []).filter((l) => l.meal === m.id).length;
          return (
            <Card
              title={m.label}
              action={
                <div class="hstack" style={{ gap: '6px' }}>
                  {items.length > 0 && <span class="small muted tnum">{fmt(ms.kcal)} kcal</span>}
                  <button class="icon-btn filled" style={{ width: '36px', height: '36px' }} aria-label={m.label + ' hinzufügen'} onClick={() => go('/food/add' + qs({ d: dq, meal: m.id }))}>
                    <Icon name="plus" size={20} />
                  </button>
                </div>
              }
            >
              {items.length ? (
                items.map((l) => (
                  <div class="row tappable" onClick={() => (l.foodId ? go(`/food/item/${encodeURIComponent(l.foodId)}` + qs({ d: dq, meal: l.meal, entry: l.id })) : setQuick(l))}>
                    <div class="grow">
                      <div class="row-title ellipsis">{l.name}</div>
                      <div class="row-sub">
                        {l.grams ? `${fmtMax(l.grams)} g` : 'Schnell-Eintrag'}
                        {l.brand ? ` · ${l.brand}` : ''} · P {fmt(l.protein)} · K {fmt(l.carbs)} · F {fmt(l.fat)}
                      </div>
                    </div>
                    <div class="tnum" style={{ fontWeight: 650 }}>{fmt(l.kcal)}</div>
                  </div>
                ))
              ) : yCount ? (
                <button class="small accent" onClick={() => copyYesterday(m.id)}>
                  <Icon name="copy" size={15} /> Wie gestern ({yCount} {yCount === 1 ? 'Eintrag' : 'Einträge'})
                </button>
              ) : (
                <p class="small dim">Noch nichts eingetragen</p>
              )}
            </Card>
          );
        })}
        <p class="tiny dim center-text">Produktdaten: Open Food Facts (ODbL). Basis-Lebensmittel sind Richtwerte.</p>
      </div>
      {quick && <QuickAdd date={d} meal={quick.meal || defaultMeal()} entry={quick.id ? quick : null} onClose={() => setQuick(null)} />}
    </div>
  );
}

/* ================= Tagesqualität ================= */
function QualityCard({ logs, foods }) {
  if (!foods) return null;
  const byId = Object.fromEntries([...BASIC_FOODS, ...foods].map((f) => [f.id, f]));
  const q = dayQuality(logs, byId);
  if (!q || (q.novaCoverage < 0.05 && q.nsCoverage < 0.05)) return null;
  const pct = (x) => Math.round(x * 100) + ' %';
  const row = (label, value, color, sub) => (
    <div>
      <div class="hstack between small" style={{ marginBottom: '5px' }}>
        <span>{label}</span>
        <b class="tnum">{pct(value)}</b>
      </div>
      <div class="bar" style={{ height: '8px' }}>
        <div class="bar-fill" style={{ width: value * 100 + '%', background: color }} />
      </div>
      {sub && <div class="tiny dim" style={{ marginTop: '3px' }}>{sub}</div>}
    </div>
  );
  return (
    <Card title="Qualität heute">
      <div class="stack" style={{ gap: '12px' }}>
        {q.novaCoverage >= 0.05 && row('Kalorien aus hochverarbeiteten Produkten', q.nova4, NOVA_INFO[4].color, q.novaCoverage < 0.95 ? `bewertet: ${pct(q.novaCoverage)} der Kalorien` : null)}
        {q.nsCoverage >= 0.05 && row('Kalorien mit Nutri-Score A/B', q.good, NUTRI_COLORS.a, null)}
        {q.nsCoverage >= 0.05 && row('Kalorien mit Nutri-Score D/E', q.bad, NUTRI_COLORS.e, q.nsCoverage < 0.95 ? `mit Nutri-Score: ${pct(q.nsCoverage)} der Kalorien` : null)}
      </div>
      <p class="tiny dim mt">Faustregel: möglichst wenig aus hochverarbeiteten Produkten (NOVA 4) und viel A/B.</p>
    </Card>
  );
}

/* ================= Schnell-Eintrag ================= */
function QuickAdd({ date, meal, entry, onClose }) {
  const [v, setV] = useState(entry || { name: '', kcal: NaN, protein: NaN, carbs: NaN, fat: NaN, meal });
  const set = (k) => (x) => setV({ ...v, [k]: x });
  const save = async () => {
    if (!(v.kcal >= 0)) return toast('Bitte Kalorien eintragen');
    await put('foodlog', {
      id: entry?.id || uid(),
      date,
      meal: v.meal,
      foodId: null,
      name: v.name || 'Schnell-Eintrag',
      grams: null,
      kcal: v.kcal,
      protein: v.protein || 0,
      carbs: v.carbs || 0,
      fat: v.fat || 0,
      ts: entry?.ts || Date.now()
    });
    onClose(true);
  };
  return (
    <Sheet open title={entry ? 'Eintrag bearbeiten' : 'Schnell-Eintrag'} onClose={() => onClose(false)}>
      <div class="stack">
        <Seg options={MEALS.map((m) => ({ value: m.id, label: MEAL_SHORT[m.id] }))} value={v.meal} onChange={set('meal')} />
        <Field label="Bezeichnung">
          <TextInput value={v.name} onInput={set('name')} placeholder="z. B. Pizza beim Italiener" />
        </Field>
        <Field label="Kalorien">
          <NumInput value={v.kcal} onChange={set('kcal')} suffix="kcal" autofocus={!entry} />
        </Field>
        <div class="grid3">
          <Field label="Protein">
            <NumInput value={v.protein} onChange={set('protein')} suffix="g" />
          </Field>
          <Field label="Kohlenh.">
            <NumInput value={v.carbs} onChange={set('carbs')} suffix="g" />
          </Field>
          <Field label="Fett">
            <NumInput value={v.fat} onChange={set('fat')} suffix="g" />
          </Field>
        </div>
        <Btn block onClick={save}>
          Speichern
        </Btn>
        {entry && (
          <Btn
            block
            kind="danger"
            onClick={async () => {
              await del('foodlog', entry.id);
              onClose(true);
            }}
          >
            Löschen
          </Btn>
        )}
      </div>
    </Sheet>
  );
}

/* ================= Hinzufügen / Suche ================= */
export function FoodAdd({ date, meal }) {
  const d = date || today();
  const [m, setM] = useState(meal || defaultMeal());
  const [q, setQ] = useState('');
  const [tab, setTab] = useState('recent');
  const [online, setOnline] = useState(null); // null | 'loading' | [] | {error}
  const [quick, setQuick] = useState(false);
  const foods = useLive(() => all('foods'), []);

  const allFoods = useMemo(() => {
    if (!foods) return [];
    const map = new Map(BASIC_FOODS.map((f) => [f.id, f]));
    for (const f of foods) map.set(f.id, f);
    return [...map.values()];
  }, [foods]);

  const norm = (s) => (s || '').toLowerCase();
  const local = q.trim()
    ? allFoods.filter((f) => norm(f.name + ' ' + (f.brand || '')).includes(norm(q.trim()))).sort((a, b) => (b.uses || 0) - (a.uses || 0))
    : tab === 'recent'
      ? allFoods.filter((f) => f.lastUsed).sort((a, b) => b.lastUsed - a.lastUsed).slice(0, 40)
      : tab === 'fav'
        ? allFoods.filter((f) => f.fav).sort((a, b) => a.name.localeCompare(b.name))
        : tab === 'mine'
          ? allFoods.filter((f) => f.source === 'manual').sort((a, b) => a.name.localeCompare(b.name))
          : allFoods.filter((f) => f.source === 'basic').sort((a, b) => a.name.localeCompare(b.name));

  useEffect(() => setOnline(null), [q]);

  const searchOnline = async () => {
    setOnline('loading');
    try {
      setOnline(await searchProducts(q.trim()));
    } catch (e) {
      setOnline({ error: true });
    }
  };

  const pick = async (f) => {
    if (f.source === 'off' && !(foods || []).some((x) => x.id === f.id)) await put('foods', f);
    go(`/food/item/${encodeURIComponent(f.id)}` + qs({ d, meal: m }));
  };

  const FoodRow = ({ f }) => (
    <div class="row tappable" onClick={() => pick(f)}>
      <FoodThumb food={f} />
      <div class="grow">
        <div class="row-title ellipsis">{f.name}</div>
        <div class="row-sub ellipsis">
          {f.brand ? f.brand + ' · ' : ''}
          {fmt(f.kcal)} kcal / 100 g
        </div>
      </div>
      <NutriBadge grade={f.nutriscore} />
      {f.fav && <Icon name="star" size={16} fill class="accent" />}
    </div>
  );

  return (
    <div class="page no-tabs">
      <Header title="Essen hinzufügen" sub={fmtDate(d)} backTo={'/food' + qs({ d: d === today() ? '' : d })} />
      <div class="stack">
        <Seg options={MEALS.map((x) => ({ value: x.id, label: MEAL_SHORT[x.id] }))} value={m} onChange={setM} />
        <div class="hstack">
          <div class="grow" style={{ position: 'relative' }}>
            <TextInput value={q} onInput={setQ} placeholder="Lebensmittel suchen" type="search" enterKeyHint="search" onKeyDown={(e) => e.key === 'Enter' && q.trim().length >= 2 && searchOnline()} />
          </div>
          <button class="icon-btn acc" style={{ width: '48px', height: '48px' }} aria-label="Barcode scannen" onClick={() => go('/food/scan' + qs({ d, meal: m }))}>
            <Icon name="barcode" />
          </button>
        </div>
        <div class="grid2">
          <Btn kind="secondary" small icon="camera" onClick={() => go('/food/edit/new' + qs({ d, meal: m }))}>
            Eigenes / Foto
          </Btn>
          <Btn kind="secondary" small icon="flame" onClick={() => setQuick(true)}>
            Nur Kalorien
          </Btn>
        </div>
        {!q.trim() && (
          <div class="chips">
            {[
              ['recent', 'Zuletzt'],
              ['fav', 'Favoriten'],
              ['mine', 'Eigene'],
              ['basic', 'Basis']
            ].map(([k, l]) => (
              <button class={'chip' + (tab === k ? ' on' : '')} onClick={() => setTab(k)}>
                {l}
              </button>
            ))}
          </div>
        )}
        <div class="list">
          {local.length ? (
            local.map((f) => <FoodRow f={f} />)
          ) : (
            <p class="small muted" style={{ padding: '14px 0' }}>
              {q.trim()
                ? 'Nichts Lokales gefunden.'
                : tab === 'recent'
                  ? 'Noch nichts gegessen – scanne einen Barcode oder suche ein Produkt.'
                  : tab === 'fav'
                    ? 'Markiere Lebensmittel mit dem Stern als Favorit.'
                    : 'Keine Einträge.'}
            </p>
          )}
        </div>
        {q.trim().length >= 2 && (
          <>
            {online === null && (
              <Btn kind="outline" icon="search" onClick={searchOnline}>
                In Open Food Facts suchen
              </Btn>
            )}
            {online === 'loading' && <p class="muted center-text small">Suche läuft …</p>}
            {online && online.error && <p class="danger-text small center-text">Suche fehlgeschlagen. Bist du online? Versuch es gleich noch einmal oder scanne den Barcode.</p>}
            {Array.isArray(online) && (
              <>
                <div class="section-title">Open Food Facts</div>
                <div class="list">
                  {online.length ? online.map((f) => <FoodRow f={f} />) : <p class="small muted" style={{ padding: '14px 0' }}>Keine Treffer. Lege das Produkt als eigenes Produkt an.</p>}
                </div>
              </>
            )}
          </>
        )}
      </div>
      {quick && <QuickAdd date={d} meal={m} onClose={(saved) => (saved ? back('/food') : setQuick(false))} />}
    </div>
  );
}

/* ================= Portion ================= */
export function FoodPortion({ id, date, meal, entryId }) {
  const d = date || today();
  const fid = decodeURIComponent(id);
  const food = useLive(() => getFood(fid), [fid]);
  const entry = useLive(() => (entryId ? get('foodlog', entryId) : Promise.resolve(null)), [entryId]);
  const [grams, setGrams] = useState(NaN);
  const [m, setM] = useState(meal || defaultMeal());
  const inited = useRef(false);

  useEffect(() => {
    if (inited.current || food === undefined || entry === undefined) return;
    inited.current = true;
    if (entry) {
      setGrams(entry.grams);
      setM(entry.meal);
    } else if (food) {
      setGrams(food.lastGrams || food.units?.[0]?.g || 100);
    }
  }, [food, entry]);

  useEffect(() => {
    // Ältere Open-Food-Facts-Produkte: Bewertungen einmalig nachladen
    if (!food || food.source !== 'off' || food.scoresFetched || !food.barcode || !navigator.onLine) return;
    fetchBarcode(food.barcode)
      .then((p) => p && put('foods', { ...food, nutriscore: p.nutriscore, nova: p.nova, additives: p.additives, allergens: p.allergens, levels: p.levels, satfat: food.satfat ?? p.satfat, salt: food.salt ?? p.salt, scoresFetched: true }))
      .catch(() => {});
  }, [food && food.id]);

  if (food === undefined || entry === undefined) return null;
  if (!food)
    return (
      <div class="page no-tabs">
        <Header title={entry ? entry.name : 'Nicht gefunden'} backTo="/food" />
        <Empty text={entry ? `Das Produkt wurde gelöscht. Der Eintrag (${fmt(entry.kcal)} kcal) kann nur noch entfernt werden.` : 'Dieses Lebensmittel gibt es nicht mehr.'}>
          {entry && (
            <Btn
              kind="danger"
              icon="trash"
              onClick={async () => {
                await del('foodlog', entry.id);
                replace('/food' + qs({ d: d === today() ? '' : d }));
              }}
            >
              Eintrag löschen
            </Btn>
          )}
        </Empty>
      </div>
    );

  const n = nutrientsFor(food, grams > 0 ? grams : 0);
  const units = [...(food.units || []), { label: '100 g', g: 100 }];

  const save = async () => {
    if (!(grams > 0)) return toast('Bitte eine Menge eingeben');
    const f = await touchFood({ ...food, lastGrams: grams });
    await put('foodlog', {
      id: entry?.id || uid(),
      date: d,
      meal: m,
      foodId: f.id,
      name: f.name,
      brand: f.brand || '',
      grams,
      ...n,
      nova: novaOf(f),
      nutriscore: f.nutriscore || null,
      ts: entry?.ts || Date.now()
    });
    toast(entry ? 'Gespeichert' : `${f.name} hinzugefügt`);
    // zurück zum Tagebuch
    replace('/food' + qs({ d: d === today() ? '' : d }));
  };

  const toggleFav = async () => {
    await put('foods', { ...food, fav: !food.fav });
  };

  return (
    <div class="page no-tabs">
      <Header
        title={food.name}
        sub={food.brand || (food.source === 'basic' ? 'Basis-Lebensmittel (Richtwerte)' : '')}
        backTo="/food"
        right={
          <>
            <button class="icon-btn" aria-label="Favorit" onClick={toggleFav}>
              <Icon name="star" fill={!!food.fav} class={food.fav ? 'accent' : ''} />
            </button>
            <button class="icon-btn" aria-label="Produkt bearbeiten" onClick={() => go(`/food/edit/${encodeURIComponent(food.id)}`)}>
              <Icon name="edit" />
            </button>
          </>
        }
      />
      <div class="stack">
        {food.image && <img src={food.image} alt="" style={{ maxHeight: '140px', objectFit: 'contain', borderRadius: '12px', background: '#fff', alignSelf: 'center', maxWidth: '100%' }} />}
        {food.incomplete && <p class="small danger-text">Für dieses Produkt fehlen Nährwerte. Tippe auf den Stift und ergänze sie von der Verpackung.</p>}
        <Seg options={MEALS.map((x) => ({ value: x.id, label: MEAL_SHORT[x.id] }))} value={m} onChange={setM} />
        <Field label="Menge">
          <NumInput value={grams} onChange={setGrams} suffix="g" autofocus />
        </Field>
        <div class="chips">
          {units.map((u) => (
            <button class={'chip' + (grams === u.g ? ' on' : '')} onClick={() => setGrams(u.g)}>
              {u.label}
              {u.label !== '100 g' && ` · ${fmtMax(u.g)} g`}
            </button>
          ))}
          {(food.units || []).slice(0, 1).map((u) => (
            <button class={'chip' + (grams === u.g * 2 ? ' on' : '')} onClick={() => setGrams(u.g * 2)}>
              2× {u.label.split(' (')[0]}
            </button>
          ))}
        </div>
        <Card>
          <div class="hstack between">
            <div>
              <div class="big-num accent">{fmt(n.kcal)}</div>
              <div class="small muted">kcal</div>
            </div>
            <div class="grid3" style={{ gap: '14px', textAlign: 'right' }}>
              <div>
                <div class="tiny muted">Protein</div>
                <b class="tnum">{fmt(n.protein, 1)} g</b>
              </div>
              <div>
                <div class="tiny muted">Kohlenh.</div>
                <b class="tnum">{fmt(n.carbs, 1)} g</b>
              </div>
              <div>
                <div class="tiny muted">Fett</div>
                <b class="tnum">{fmt(n.fat, 1)} g</b>
              </div>
            </div>
          </div>
          <div class="tiny dim mt">
            Pro 100 g: {fmt(food.kcal)} kcal · P {fmtMax(food.protein)} · K {fmtMax(food.carbs)} · F {fmtMax(food.fat)}
            {food.sugar !== null && food.sugar !== undefined ? ` · davon Zucker ${fmtMax(food.sugar)}` : ''}
          </div>
        </Card>
        <HealthCard food={food} />
        <Btn block onClick={save}>
          {entry ? 'Speichern' : 'Hinzufügen'}
        </Btn>
        {entry && (
          <Btn
            block
            kind="danger"
            icon="trash"
            onClick={async () => {
              await del('foodlog', entry.id);
              replace('/food' + qs({ d: d === today() ? '' : d }));
            }}
          >
            Eintrag löschen
          </Btn>
        )}
      </div>
    </div>
  );
}

/* ================= Eigenes Produkt / bearbeiten ================= */
const NUTRI_LABELS = { kcal: 'Kalorien', protein: 'Eiweiß', carbs: 'Kohlenhydrate', fat: 'Fett', sugar: 'Zucker' };

function resultInfo(r) {
  if (!r || r.found.length === 0) return { bad: true, text: 'Keine Nährwerte gefunden.' };
  const missing = ['kcal', 'fat', 'carbs', 'protein'].filter((k) => r[k] === undefined).map((k) => NUTRI_LABELS[k]);
  return {
    bad: missing.length > 0 || r.plausible === false,
    text:
      (missing.length ? `Nicht erkannt: ${missing.join(', ')}. ` : 'Alle Hauptwerte erkannt. ') +
      (r.plausible === false ? 'Die Werte passen nicht ganz zusammen – bitte mit der Packung vergleichen.' : 'Bitte kurz mit der Packung vergleichen.')
  };
}

/** Zuschneiden: Rahmen um die Nährwerttabelle ziehen */
function Cropper({ file, onDone, onCancel }) {
  const url = useMemo(() => URL.createObjectURL(file), [file]);
  useEffect(() => () => URL.revokeObjectURL(url), [url]);
  const box = useRef();
  const imgRef = useRef();
  const [rect, setRect] = useState(null); // in Anteilen 0..1
  const start = useRef(null);
  const pos = (e) => {
    const r = box.current.getBoundingClientRect();
    return [Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), Math.min(1, Math.max(0, (e.clientY - r.top) / r.height))];
  };
  const down = (e) => {
    e.preventDefault();
    box.current.setPointerCapture(e.pointerId);
    start.current = pos(e);
    setRect({ x: start.current[0], y: start.current[1], w: 0, h: 0 });
  };
  const move = (e) => {
    if (!start.current) return;
    const [x, y] = pos(e);
    const [sx, sy] = start.current;
    setRect({ x: Math.min(x, sx), y: Math.min(y, sy), w: Math.abs(x - sx), h: Math.abs(y - sy) });
  };
  const up = () => {
    start.current = null;
  };
  const run = async () => {
    const img = imgRef.current;
    if (!rect || rect.w < 0.05 || rect.h < 0.05) return onDone(file);
    const c = document.createElement('canvas');
    const sx = rect.x * img.naturalWidth;
    const sy = rect.y * img.naturalHeight;
    c.width = Math.round(rect.w * img.naturalWidth);
    c.height = Math.round(rect.h * img.naturalHeight);
    c.getContext('2d').drawImage(img, sx, sy, c.width, c.height, 0, 0, c.width, c.height);
    c.toBlob((b) => onDone(b), 'image/jpeg', 0.95);
  };
  return (
    <Sheet open title="Tabelle markieren" onClose={onCancel} full>
      <div class="stack">
        <p class="small muted">Zieh mit dem Finger einen Rahmen nur um die Nährwerttabelle – ohne Rand, Barcode oder Zutatenliste.</p>
        <div ref={box} style={{ position: 'relative', touchAction: 'none', userSelect: 'none', borderRadius: '12px', overflow: 'hidden' }} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
          <img ref={imgRef} src={url} alt="" style={{ width: '100%', display: 'block', pointerEvents: 'none' }} />
          {rect && (
            <div
              style={{
                position: 'absolute',
                left: rect.x * 100 + '%',
                top: rect.y * 100 + '%',
                width: rect.w * 100 + '%',
                height: rect.h * 100 + '%',
                border: '3px solid var(--accent)',
                boxShadow: '0 0 0 9999px rgba(0,0,0,.45)',
                borderRadius: '6px'
              }}
            />
          )}
        </div>
        <Btn block onClick={run}>
          {rect && rect.w > 0.05 ? 'Markierten Bereich auswerten' : 'Ganzes Foto auswerten'}
        </Btn>
      </div>
    </Sheet>
  );
}

function LabelScan({ onResult }) {
  const fileRef = useRef();
  const [mode, setMode] = useState(null); // null | 'text'
  const [txt, setTxt] = useState('');
  const [crop, setCrop] = useState(null);
  const [busy, setBusy] = useState(null);
  const [info, setInfo] = useState(null);
  const [parsed, setParsed] = useState(null);

  useEffect(() => {
    if (!txt.trim()) return setParsed(null);
    let alive = true;
    import('../lib/ocr.js').then(({ parseNutrition }) => alive && setParsed(parseNutrition(txt)));
    return () => {
      alive = false;
    };
  }, [txt]);

  const runOcr = async (blob) => {
    setCrop(null);
    setInfo(null);
    setBusy({ p: 0, msg: 'Wird vorbereitet …' });
    try {
      const { readLabel, parseNutrition } = await import('../lib/ocr.js');
      const text = await readLabel(blob, (p, msg) => setBusy({ p, msg }));
      const r = parseNutrition(text);
      onResult(r);
      setInfo(r.found.length ? resultInfo(r) : { bad: true, text: 'Auf dem Foto wurden keine Nährwerte erkannt. Probier „iPhone-Texterkennung“ – die ist meist deutlich genauer.' });
    } catch (err) {
      console.error(err);
      setInfo({ bad: true, text: 'Texterkennung fehlgeschlagen. Beim ersten Mal wird sie einmalig geladen (ca. 6 MB) – prüfe die Internetverbindung.' });
    }
    setBusy(null);
  };

  return (
    <Card>
      <div class="hstack">
        <Icon name="camera" class="accent" />
        <div class="grow">
          <div class="row-title">Nährwerte automatisch eintragen</div>
          <div class="row-sub">Nährwerttabelle der Packung erkennen lassen</div>
        </div>
      </div>
      {busy ? (
        <div class="mt">
          <div class="small muted" style={{ marginBottom: '6px' }}>{busy.msg}</div>
          <div class="bar" style={{ height: '8px' }}>
            <div class="bar-fill" style={{ width: Math.round(busy.p * 100) + '%' }} />
          </div>
        </div>
      ) : mode === 'text' ? (
        <div class="stack mt">
          <ol class="small muted" style={{ margin: 0, paddingLeft: '18px' }}>
            <li>Tippe ins Feld unten, dann noch einmal hinein.</li>
            <li>Wähle <b style={{ color: 'var(--text)' }}>„Text scannen“</b> (Symbol mit Rahmen und Zeilen).</li>
            <li>Halte die Kamera auf die Tabelle und tippe auf <b style={{ color: 'var(--text)' }}>„Einsetzen“</b>.</li>
          </ol>
          <p class="tiny dim">Alternativ: Foto in der Fotos-App öffnen, Finger auf den Text halten → „Kopieren“ → hier einfügen.</p>
          <textarea class="input" rows={5} value={txt} onInput={(e) => setTxt(e.currentTarget.value)} placeholder="Hier Text scannen oder einfügen …" style={{ fontSize: '15px' }} />
          {parsed && (
            <div class="small">
              {parsed.found.length ? (
                <div class="muted">
                  Erkannt:{' '}
                  {Object.entries(NUTRI_LABELS)
                    .filter(([k]) => parsed[k] !== undefined)
                    .map(([k, l]) => `${l} ${String(parsed[k]).replace('.', ',')}${k === 'kcal' ? ' kcal' : ' g'}`)
                    .join(' · ')}
                </div>
              ) : (
                <div class="danger-text">Noch keine Nährwerte im Text gefunden.</div>
              )}
            </div>
          )}
          <div class="hstack">
            <Btn
              class="grow"
              disabled={!parsed || !parsed.found.length}
              onClick={() => {
                onResult(parsed);
                setInfo(resultInfo(parsed));
                setMode(null);
                setTxt('');
              }}
            >
              Werte übernehmen
            </Btn>
            <Btn kind="ghost" onClick={() => setMode(null)}>
              Abbrechen
            </Btn>
          </div>
        </div>
      ) : (
        <div class="stack mt">
          <Btn block icon="scan" onClick={() => setMode('text')}>
            iPhone-Texterkennung (empfohlen)
          </Btn>
          <Btn block kind="secondary" icon="camera" onClick={() => fileRef.current.click()}>
            Foto in der App auswerten
          </Btn>
        </div>
      )}
      {info && <p class={'small mt ' + (info.bad ? 'danger-text' : 'good-text')}>{info.text}</p>}
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        capture="environment"
        style={{ display: 'none' }}
        onChange={(e) => {
          const f = e.currentTarget.files[0];
          e.currentTarget.value = '';
          if (f) setCrop(f);
        }}
      />
      {crop && <Cropper file={crop} onDone={runOcr} onCancel={() => setCrop(null)} />}
    </Card>
  );
}

export function FoodEditor({ id, barcode, date, meal }) {
  const isNew = !id || id === 'new';
  const fid = isNew ? null : decodeURIComponent(id);
  const existing = useLive(() => (fid ? getFood(fid) : Promise.resolve(null)), [fid]);
  const [f, setF] = useState(null);
  useEffect(() => {
    if (existing === undefined || f) return;
    setF(
      existing
        ? { ...existing, unitLabel: existing.units?.[0]?.label || '', unitG: existing.units?.[0]?.g ?? NaN }
        : { name: '', brand: '', barcode: barcode || '', kcal: NaN, protein: NaN, carbs: NaN, fat: NaN, sugar: NaN, satfat: NaN, salt: NaN, unitLabel: 'Portion', unitG: NaN }
    );
  }, [existing]);
  if (!f) return null;
  const set = (k) => (v) => setF({ ...f, [k]: v });

  const save = async () => {
    if (!(f.kcal >= 0)) return toast('Bitte Kalorien pro 100 g eingeben');
    if (!f.name.trim()) f.name = (f.brand && f.brand.trim()) || 'Produkt vom ' + fmtDate(today(), { noRelative: true, noWeekday: true });
    const units = f.unitG > 0 ? [{ label: f.unitLabel || 'Portion', g: f.unitG }] : [];
    const otherUnits = (existing?.units || []).slice(1);
    const out = {
      ...(existing || {}),
      id: existing?.id || 'own-' + uid(),
      name: f.name.trim(),
      brand: (f.brand || '').trim(),
      barcode: (f.barcode || '').trim() || undefined,
      kcal: f.kcal,
      protein: f.protein || 0,
      carbs: f.carbs || 0,
      fat: f.fat || 0,
      sugar: Number.isNaN(f.sugar) ? null : f.sugar,
      satfat: f.satfat === undefined || Number.isNaN(f.satfat) ? null : f.satfat,
      salt: f.salt === undefined || Number.isNaN(f.salt) ? null : f.salt,
      units: [...units, ...otherUnits],
      source: existing?.source === 'off' ? 'off' : existing?.source === 'basic' ? 'basic' : 'manual',
      incomplete: false
    };
    delete out.unitLabel;
    delete out.unitG;
    await put('foods', out);
    toast('Produkt gespeichert');
    if (date || meal || isNew) replace(`/food/item/${encodeURIComponent(out.id)}` + qs({ d: date && date !== today() ? date : '', meal }));
    else back('/food');
  };

  const remove = async () => {
    if (!(await confirmDialog('Produkt löschen? Bereits eingetragene Mahlzeiten bleiben erhalten.', { ok: 'Löschen', danger: true }))) return;
    await del('foods', existing.id);
    replace('/food/add');
  };

  return (
    <div class="page no-tabs">
      <Header title={isNew ? 'Eigenes Produkt' : 'Produkt bearbeiten'} backTo="/food" right={!isNew && existing && existing.source !== 'basic' && <IconBtn name="trash" label="Löschen" onClick={remove} />} />
      <div class="stack">
        {barcode && isNew && <p class="small muted">Barcode {barcode} ist nicht in Open Food Facts. Trage die Werte einmal ein – am schnellsten per Foto der Nährwerttabelle. Beim nächsten Scan kennt die App das Produkt.</p>}
        <LabelScan
          onResult={(r) =>
            setF((cur) => {
              const nx = { ...cur };
              for (const k of ['kcal', 'protein', 'carbs', 'fat', 'sugar', 'satfat', 'salt']) if (r[k] !== undefined) nx[k] = r[k];
              return nx;
            })
          }
        />
        <Field label="Name">
          <TextInput value={f.name} onInput={set('name')} placeholder="z. B. Proteinriegel Schoko" />
        </Field>
        <div class="grid2">
          <Field label="Marke (optional)">
            <TextInput value={f.brand} onInput={set('brand')} />
          </Field>
          <Field label="Barcode (optional)">
            <TextInput value={f.barcode} onInput={set('barcode')} inputMode="numeric" />
          </Field>
        </div>
        <div class="section-title" style={{ margin: '8px 0 0' }}>Nährwerte pro 100 g</div>
        <div class="grid2">
          <Field label="Kalorien">
            <NumInput value={f.kcal} onChange={set('kcal')} suffix="kcal" />
          </Field>
          <Field label="Protein">
            <NumInput value={f.protein} onChange={set('protein')} suffix="g" />
          </Field>
          <Field label="Kohlenhydrate">
            <NumInput value={f.carbs} onChange={set('carbs')} suffix="g" />
          </Field>
          <Field label="Fett">
            <NumInput value={f.fat} onChange={set('fat')} suffix="g" />
          </Field>
          <Field label="davon Zucker">
            <NumInput value={f.sugar} onChange={set('sugar')} suffix="g" />
          </Field>
          <Field label="gesättigte Fette">
            <NumInput value={f.satfat} onChange={set('satfat')} suffix="g" />
          </Field>
          <Field label="Salz">
            <NumInput value={f.salt} onChange={set('salt')} suffix="g" />
          </Field>
        </div>
        <div class="section-title" style={{ margin: '8px 0 0' }}>Portion (optional)</div>
        <div class="grid2">
          <Field label="Bezeichnung">
            <TextInput value={f.unitLabel} onInput={set('unitLabel')} placeholder="1 Riegel" />
          </Field>
          <Field label="Gewicht">
            <NumInput value={f.unitG} onChange={set('unitG')} suffix="g" />
          </Field>
        </div>
        <Btn block onClick={save} class="mt">
          Speichern
        </Btn>
      </div>
    </div>
  );
}

/* ================= Barcode-Scanner ================= */
export function FoodScan({ date, meal }) {
  const d = date || today();
  const videoRef = useRef();
  const [status, setStatus] = useState('start'); // start | scanning | lookup | error
  const [err, setErr] = useState('');
  const [manual, setManual] = useState('');
  const controls = useRef(null);
  const handled = useRef(false);

  const lookup = async (code) => {
    if (handled.current) return;
    handled.current = true;
    try {
      controls.current && controls.current.stop();
    } catch (e) {}
    setStatus('lookup');
    try {
      const localHits = await byIndex('foods', 'barcode', code);
      if (localHits.length) {
        replace(`/food/item/${encodeURIComponent(localHits[0].id)}` + qs({ d, meal }));
        return;
      }
      const p = await fetchBarcode(code);
      if (p) {
        const existing = await get('foods', p.id);
        await put('foods', existing ? { ...p, fav: existing.fav, uses: existing.uses, lastUsed: existing.lastUsed, lastGrams: existing.lastGrams } : p);
        if (p.incomplete) replace(`/food/edit/${encodeURIComponent(p.id)}` + qs({ d, meal }));
        else replace(`/food/item/${encodeURIComponent(p.id)}` + qs({ d, meal }));
      } else {
        replace('/food/edit/new' + qs({ barcode: code, d, meal }));
      }
    } catch (e) {
      handled.current = false;
      setStatus('error');
      setErr('Produkt konnte nicht geladen werden. Prüfe deine Internetverbindung und versuche es erneut.');
    }
  };

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setStatus('error');
        setErr('Die Kamera ist hier nicht verfügbar. Öffne die App über die https-Adresse, oder gib den Barcode unten ein.');
        return;
      }
      try {
        const [{ BrowserMultiFormatReader }, { BarcodeFormat, DecodeHintType }] = await Promise.all([import('@zxing/browser'), import('@zxing/library')]);
        if (cancelled) return;
        const hints = new Map();
        hints.set(DecodeHintType.POSSIBLE_FORMATS, [BarcodeFormat.EAN_13, BarcodeFormat.EAN_8, BarcodeFormat.UPC_A, BarcodeFormat.UPC_E]);
        hints.set(DecodeHintType.TRY_HARDER, true);
        const reader = new BrowserMultiFormatReader(hints, { delayBetweenScanAttempts: 120 });
        const v = videoRef.current;
        v.setAttribute('playsinline', 'true');
        v.muted = true;
        setStatus('scanning');
        controls.current = await reader.decodeFromConstraints(
          { video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false },
          v,
          (result) => {
            if (result && !cancelled) {
              try {
                navigator.vibrate && navigator.vibrate(60);
              } catch (e) {}
              lookup(result.getText());
            }
          }
        );
        if (cancelled) controls.current.stop();
      } catch (e) {
        if (cancelled) return;
        setStatus('error');
        setErr(
          e && e.name === 'NotAllowedError'
            ? 'Kein Kamerazugriff. Erlaube die Kamera in den iPhone-Einstellungen (Safari bzw. Daily Fit) oder gib den Barcode unten ein.'
            : 'Kamera konnte nicht gestartet werden. Gib den Barcode unten ein.'
        );
      }
    })();
    return () => {
      cancelled = true;
      try {
        controls.current && controls.current.stop();
      } catch (e) {}
    };
  }, []);

  return (
    <div class="page no-tabs">
      <Header title="Barcode scannen" backTo="/food/add" />
      <div class="stack">
        <div class="scanner">
          <video ref={videoRef} playsInline muted autoPlay />
          {status === 'scanning' && (
            <>
              <div class="scan-frame" />
              <div class="scan-line" />
            </>
          )}
          {status === 'lookup' && (
            <div class="ring-in" style={{ background: 'rgba(0,0,0,.6)' }}>
              <b>Produkt wird gesucht …</b>
            </div>
          )}
        </div>
        {status === 'scanning' && <p class="small muted center-text">Halte den Barcode in den Rahmen.</p>}
        {status === 'error' && (
          <>
            <p class="small danger-text">{err}</p>
            <Btn kind="secondary" icon="barcode" onClick={() => location.reload()}>
              Neu scannen
            </Btn>
          </>
        )}
        <div class="hstack">
          <div class="grow">
            <TextInput value={manual} onInput={setManual} placeholder="Barcode eintippen" inputMode="numeric" />
          </div>
          <Btn
            onClick={() => {
              const c = manual.replace(/\D/g, '');
              if (c.length >= 8) {
                handled.current = false;
                lookup(c);
              } else toast('Barcode hat mindestens 8 Ziffern');
            }}
          >
            Suchen
          </Btn>
        </div>
      </div>
    </div>
  );
}
