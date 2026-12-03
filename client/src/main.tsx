import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import App from './App';
import { installUiSounds } from './sounds';
import './index.css';
import './theme-dark.css';
import './theme-pop.css';

// Hover and click sounds on every button and link (sounds.ts).
installUiSounds();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </StrictMode>,
);
