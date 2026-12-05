import { StrictMode, useState } from 'react';
import { createRoot } from 'react-dom/client';
// Fonts: OFL, bundled from @fontsource and served from this origin (no CDN).
import '@fontsource/geist/400.css';
import '@fontsource/geist/500.css';
import '@fontsource/geist/600.css';
import '@fontsource/geist-mono/400.css';
import './styles/tokens.css';
import './styles/app.css';
import './styles/apps.css';
import './styles/pages.css';
import './styles/boot.css';
import './styles/search.css';
import './styles/overview.css';
import { bootOnFirstVisit } from './boot/store';
import { Desktop } from './components/Desktop';
import { Gate, isSmallOrTouchOnly } from './components/Gate';
import { pickLang } from './i18n';
import { LegalView, findLegal } from './legal/LegalView';
import { initVfs } from './vfs/store';
import { startLayoutPersistence, useWm } from './wm/store';

const root = createRoot(document.getElementById('root')!);
const legal = findLegal(location.pathname);

function App() {
  const lang = new URLSearchParams(location.search).get('lang') === 'es' ? 'es' : pickLang();
  const [entered, setEntered] = useState(() => !isSmallOrTouchOnly());
  return entered ? <Desktop /> : <Gate lang={lang} onEnter={() => { bootOnFirstVisit(); setEntered(true); }} />;
}

if (legal) {
  root.render(<StrictMode><LegalView {...legal} /></StrictMode>);
} else {
  // The file system first (IndexedDB, or memory with a warning), then the last window layout.
  await initVfs();
  if (!startLayoutPersistence()) {
    // First visit: the desktop opens with Files and Terminal, as in the chosen mockup.
    const { dispatch } = useWm.getState();
    dispatch({ type: 'launch', app: 'files', title: 'Files' });
    dispatch({ type: 'launch', app: 'terminal', title: 'Terminal' });
  }
  if (!isSmallOrTouchOnly()) bootOnFirstVisit(); // a phone sees it after "Enter anyway"
  root.render(<StrictMode><App /></StrictMode>);
}
