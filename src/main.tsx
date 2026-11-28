import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
// Fonts: OFL, bundled from @fontsource and served from this origin (no CDN).
import '@fontsource/geist/400.css';
import '@fontsource/geist/500.css';
import '@fontsource/geist/600.css';
import '@fontsource/geist-mono/400.css';
import './styles/tokens.css';
import './styles/app.css';
import { Desktop } from './components/Desktop';
import { useWm } from './wm/store';

// Until the boot screen exists (v1.0), the desktop opens with Terminal and Files, as in the chosen mockup.
const { dispatch } = useWm.getState();
dispatch({ type: 'launch', app: 'files', title: 'Files' });
dispatch({ type: 'launch', app: 'terminal', title: 'Terminal' });

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Desktop />
  </StrictMode>,
);
