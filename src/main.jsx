import { render } from 'preact';
import './styles.css';
import 'leaflet/dist/leaflet.css';
import { App } from './App.jsx';
import { seedIfNeeded } from './lib/data.js';
import { unlockAudio } from './lib/util.js';
import { registerSW } from 'virtual:pwa-register';

registerSW({ immediate: true });

const safeGet = (k) => {
  try {
    return sessionStorage.getItem(k);
  } catch (e) {
    return '1'; // ohne Speicher lieber nicht neu laden
  }
};
const safeSet = (k) => {
  try {
    sessionStorage.setItem(k, '1');
  } catch (e) {}
};

// Nach einem Update fehlende Code-Teile: einmal neu laden
window.addEventListener('vite:preloadError', () => {
  if (!safeGet('df-reloaded')) {
    safeSet('df-reloaded');
    location.reload();
  }
});
window.addEventListener('unhandledrejection', (e) => {
  const m = String(e.reason && e.reason.message);
  if (/dynamically imported module|Importing a module script failed/i.test(m) && !safeGet('df-reloaded')) {
    safeSet('df-reloaded');
    location.reload();
  }
});

(async () => {
  try {
    await seedIfNeeded();
    const { migrate } = await import('./lib/data.js');
    await migrate();
    if (import.meta.env.VITE_PREVIEW) {
      const { getKV } = await import('./lib/db.js');
      if (!(await getKV('profile', null))) {
        const { seedDemo } = await import('./lib/demo.js');
        await seedDemo();
      }
    }
  } catch (e) {
    console.error('Seed fehlgeschlagen', e);
  }
  try {
    if (navigator.storage && navigator.storage.persist) await navigator.storage.persist();
  } catch (e) {}
  render(<App />, document.getElementById('app'));
})();

// Audio auf iOS erst nach einer Berührung freischalten
window.addEventListener('touchend', unlockAudio, { once: true });
window.addEventListener('click', unlockAudio, { once: true });
