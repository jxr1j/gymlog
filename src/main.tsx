import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { initDb } from './db/init';
import { unlockAudio } from './lib/alarm';
import './index.css';

initDb().catch((err: unknown) => console.error('DB-Initialisierung fehlgeschlagen', err));

// iOS only plays sounds after a user gesture: unlock the audio context on taps.
document.addEventListener('pointerdown', unlockAudio, { passive: true, capture: true });

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
