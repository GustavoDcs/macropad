import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { MacroPad } from './index';
import './style.css';
import './page.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <main>
      <h1>MacroPad</h1>
      <MacroPad />
    </main>
  </StrictMode>,
);
