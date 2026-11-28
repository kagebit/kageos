import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
// Fonts: OFL, bundled from @fontsource and served from this origin (no CDN).
import '@fontsource/geist/400.css';
import '@fontsource/geist/500.css';
import '@fontsource/geist/600.css';
import '@fontsource/geist-mono/400.css';
import './styles/tokens.css';
import './styles/app.css';
import './styles/apps.css';
import { Desktop } from './components/Desktop';
import { initVfs } from './vfs/store';
import { useWm } from './wm/store';

// The file system comes first (IndexedDB, or memory with a warning), then the desktop.
await initVfs();

// Until the boot screen exists (v1.0), the desktop opens with Files and Terminal, as in the chosen mockup.
const { dispatch } = useWm.getState();
dispatch({ type: 'launch', app: 'files', title: 'Files' });
dispatch({ type: 'launch', app: 'terminal', title: 'Terminal' });

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Desktop />
  </StrictMode>,
);
