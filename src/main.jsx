import { render } from 'preact';
import './styles.css';
import 'leaflet/dist/leaflet.css';
import { App } from './App.jsx';
import { seedIfNeeded } from './lib/data.js';
import { unlockAudio } from './lib/util.js';

(async () => {
  try {
    await seedIfNeeded();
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
