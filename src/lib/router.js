import { useEffect, useState } from 'preact/hooks';

export function parseHash(h) {
  const raw = (h || '').replace(/^#/, '') || '/';
  const [path, qs] = raw.split('?');
  const parts = path.split('/').filter(Boolean);
  return { path: '/' + parts.join('/'), parts, q: new URLSearchParams(qs || '') };
}

export function useRoute() {
  const [h, setH] = useState(location.hash);
  useEffect(() => {
    const f = () => setH(location.hash);
    window.addEventListener('hashchange', f);
    return () => window.removeEventListener('hashchange', f);
  }, []);
  return parseHash(h);
}

export const go = (p) => {
  location.hash = p.startsWith('#') ? p : '#' + p;
};
export const replace = (p) => {
  const h = p.startsWith('#') ? p : '#' + p;
  history.replaceState(null, '', h);
  window.dispatchEvent(new HashChangeEvent('hashchange'));
};
export const back = (fallback = '/') => {
  if (history.length > 1 && navFlag) history.back();
  else replace(fallback);
};
// merken, dass innerhalb der App navigiert wurde (sonst führt "Zurück" aus der App heraus)
let navFlag = false;
try {
  navFlag = sessionStorage.getItem('df-nav') === '1';
} catch (e) {}
window.addEventListener('hashchange', () => {
  navFlag = true;
  try {
    sessionStorage.setItem('df-nav', '1');
  } catch (e) {}
});
