import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { initDb } from './db/init';
import './index.css';

initDb().catch((err: unknown) => console.error("DB-Initialisierung fehlgeschlagen", err));

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
