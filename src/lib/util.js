import { useEffect, useState, useRef } from 'preact/hooks';

/* ---------- Datum ---------- */
const pad = (n) => String(n).padStart(2, '0');
export const toDateStr = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const today = () => toDateStr(new Date());
export const parseDate = (s) => {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d, 12);
};
export const addDays = (s, n) => {
  const d = parseDate(s);
  d.setDate(d.getDate() + n);
  return toDateStr(d);
};
export const dayDiff = (a, b) => Math.round((parseDate(b) - parseDate(a)) / 86400000);
export const weekStart = (s) => {
  const d = parseDate(s);
  const wd = (d.getDay() + 6) % 7; // Mo = 0
  d.setDate(d.getDate() - wd);
  return toDateStr(d);
};
const WD = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
const MON = ['Jan.', 'Feb.', 'März', 'Apr.', 'Mai', 'Juni', 'Juli', 'Aug.', 'Sept.', 'Okt.', 'Nov.', 'Dez.'];
export const fmtDate = (s, opts = {}) => {
  const d = parseDate(s);
  const t = today();
  if (!opts.noRelative) {
    if (s === t) return 'Heute';
    if (s === addDays(t, -1)) return 'Gestern';
    if (s === addDays(t, 1)) return 'Morgen';
  }
  const base = `${d.getDate()}. ${MON[d.getMonth()]}`;
  const year = d.getFullYear() !== new Date().getFullYear() || opts.year ? ` ${d.getFullYear()}` : '';
  return opts.noWeekday ? base + year : `${WD[d.getDay()]}, ${base}${year}`;
};
export const fmtShort = (s) => {
  const d = parseDate(s);
  return `${d.getDate()}.${d.getMonth() + 1}.`;
};

/* ---------- Zahlen ---------- */
export const parseNum = (v) => {
  if (v === null || v === undefined) return NaN;
  if (typeof v === 'number') return v;
  const s = String(v).trim().replace(',', '.');
  if (s === '') return NaN;
  return Number(s);
};
export const fmt = (n, d = 0) =>
  n === null || n === undefined || Number.isNaN(n)
    ? '–'
    : Number(n).toLocaleString('de-DE', { minimumFractionDigits: d, maximumFractionDigits: d });
export const fmtMax = (n, d = 1) =>
  n === null || n === undefined || Number.isNaN(n)
    ? '–'
    : Number(n).toLocaleString('de-DE', { maximumFractionDigits: d });
export const fmtDur = (secs) => {
  if (secs === null || secs === undefined || Number.isNaN(secs)) return '–';
  secs = Math.round(secs);
  const h = Math.floor(secs / 3600);
  const m = Math.floor((secs % 3600) / 60);
  const s = secs % 60;
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
};
export const fmtPace = (secsPerKm) => (secsPerKm && isFinite(secsPerKm) ? `${fmtDur(secsPerKm)} /km` : '–');
/** "25:30" | "1:02:03" | "45" (Minuten) -> Sekunden */
export const parseDur = (str) => {
  if (!str) return NaN;
  const parts = String(str).trim().split(':').map((p) => parseNum(p));
  if (parts.some((p) => Number.isNaN(p))) return NaN;
  if (parts.length === 1) return parts[0] * 60;
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  return NaN;
};

export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/* ---------- Hooks ---------- */
export function useLive(fn, deps = []) {
  const [v, setV] = useState(undefined);
  useEffect(() => {
    let alive = true;
    const run = () =>
      fn()
        .then((r) => alive && setV(r === undefined ? null : r))
        .catch((e) => console.error(e));
    run();
    window.addEventListener('db-change', run);
    return () => {
      alive = false;
      window.removeEventListener('db-change', run);
    };
  }, deps);
  return v;
}

export function useNow(intervalMs = 1000, active = true) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!active) return;
    const t = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(t);
  }, [intervalMs, active]);
  return now;
}

export function useObjectUrl(blob) {
  const [url, setUrl] = useState(null);
  useEffect(() => {
    if (!blob) {
      setUrl(null);
      return;
    }
    const u = URL.createObjectURL(blob);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [blob]);
  return url;
}

export function usePrevious(v) {
  const r = useRef();
  useEffect(() => {
    r.current = v;
  });
  return r.current;
}

/** Heutiges Datum, das sich nach Mitternacht bzw. beim Zurückkehren in die App aktualisiert. */
export function useToday() {
  const [t, setT] = useState(today());
  useEffect(() => {
    const check = () => setT((old) => (old === today() ? old : today()));
    const iv = setInterval(check, 60000);
    document.addEventListener('visibilitychange', check);
    window.addEventListener('focus', check);
    window.addEventListener('pageshow', check);
    return () => {
      clearInterval(iv);
      document.removeEventListener('visibilitychange', check);
      window.removeEventListener('focus', check);
      window.removeEventListener('pageshow', check);
    };
  }, []);
  return t;
}

/* ---------- Wake Lock ---------- */
export function useWakeLock(active) {
  useEffect(() => {
    if (!active || !('wakeLock' in navigator)) return;
    let lock = null;
    let cancelled = false;
    const req = async () => {
      try {
        if (lock && !lock.released) return;
        const l = await navigator.wakeLock.request('screen');
        if (cancelled) l.release().catch(() => {});
        else lock = l;
      } catch (e) {
        /* nicht unterstützt */
      }
    };
    req();
    const onVis = () => {
      if (document.visibilityState === 'visible' && !cancelled) req();
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVis);
      try {
        lock && lock.release();
      } catch (e) {}
    };
  }, [active]);
}

/* ---------- Ton & Sprache ---------- */
let actx = null;
let speechUnlocked = false;
export function unlockAudio() {
  try {
    if (!speechUnlocked && 'speechSynthesis' in window) {
      speechUnlocked = true;
      const u = new SpeechSynthesisUtterance(' ');
      u.volume = 0;
      window.speechSynthesis.speak(u);
    }
  } catch (e) {}
  try {
    if (!actx) actx = new (window.AudioContext || window.webkitAudioContext)();
    if (actx.state === 'suspended') actx.resume();
  } catch (e) {}
}
export function beep(freq = 880, dur = 0.15, vol = 0.25) {
  try {
    unlockAudio();
    if (!actx) return;
    const o = actx.createOscillator();
    const g = actx.createGain();
    o.frequency.value = freq;
    o.type = 'sine';
    g.gain.setValueAtTime(vol, actx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, actx.currentTime + dur);
    o.connect(g).connect(actx.destination);
    o.start();
    o.stop(actx.currentTime + dur + 0.02);
  } catch (e) {}
  try {
    navigator.vibrate && navigator.vibrate(150);
  } catch (e) {}
}
export function speak(text) {
  try {
    if (!('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'de-DE';
    u.rate = 1.0;
    const v = window.speechSynthesis.getVoices().find((x) => x.lang && x.lang.startsWith('de'));
    if (v) u.voice = v;
    window.speechSynthesis.speak(u);
  } catch (e) {}
}

/* ---------- Bilder ---------- */
export async function resizeImage(file, maxSide = 1080, quality = 0.82) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((res, rej) => {
      const i = new Image();
      i.onload = () => res(i);
      i.onerror = rej;
      i.src = url;
    });
    const scale = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.round(img.naturalWidth * scale);
    const h = Math.round(img.naturalHeight * scale);
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    c.getContext('2d').drawImage(img, 0, 0, w, h);
    return await new Promise((res) => c.toBlob(res, 'image/jpeg', quality));
  } finally {
    URL.revokeObjectURL(url);
  }
}

export const blobToDataUrl = (blob) =>
  new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(r.result);
    r.onerror = rej;
    r.readAsDataURL(blob);
  });
export const dataUrlToBlob = async (u) => (await fetch(u)).blob();
