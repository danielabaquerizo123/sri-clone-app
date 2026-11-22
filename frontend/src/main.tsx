import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App.tsx';
import LegalPage, { type LegalPageKind } from './views/LegalPages';

const publicPages: Record<string, LegalPageKind> = {
  '/politica-de-privacidad': 'privacy',
  '/terminos-y-condiciones': 'terms',
};
const publicPage = publicPages[window.location.pathname.replace(/\/+$/, '')];

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {publicPage ? <LegalPage kind={publicPage} /> : <App />}
  </StrictMode>
);
