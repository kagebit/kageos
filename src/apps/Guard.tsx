import { useEffect, useState } from 'react';
import { HOME } from '../vfs/core';
import { useVfs } from '../vfs/store';
import { useWm } from '../wm/store';
import { useEditor } from './Notes';

interface Check { label: string; ok: boolean | null; detail: string }

/** Reads this page's own protections; nothing here is simulated. */
function checks(storage: string, persisted: boolean | null): Check[] {
  const csp = document.querySelector('meta[http-equiv="Content-Security-Policy"]')?.getAttribute('content') ?? '';
  const foreign = [...document.scripts].filter((s) => s.src && new URL(s.src).origin !== location.origin).length;
  return [
    { label: 'Secure connection', ok: window.isSecureContext, detail: window.isSecureContext ? 'https or this computer' : 'plain http: copy and paste may not work' },
    { label: 'Network blocked', ok: csp ? /connect-src 'none'/.test(csp) : null, detail: csp ? "Content-Security-Policy: connect-src 'none'" : 'only in the production build (npm run build)' },
    { label: 'No cookies', ok: document.cookie === '', detail: document.cookie === '' ? 'this page sets none' : 'cookies found' },
    { label: 'Only own scripts', ok: foreign === 0, detail: foreign === 0 ? 'every script comes from this site' : `${foreign} scripts from other sites` },
    { label: 'Files kept', ok: storage === 'indexeddb', detail: storage === 'indexeddb' ? `IndexedDB${persisted ? ', protected from clean-up' : ''}` : 'memory only: gone when the page closes' },
  ];
}

export function Guard() {
  const storage = useVfs((s) => s.storage);
  const [persisted, setPersisted] = useState<boolean | null>(null);
  useEffect(() => { navigator.storage?.persisted?.().then(setPersisted).catch(() => {}); }, []);
  const list = checks(storage, persisted);
  return (
    <div className="guard">
      <p className="mon-note">Kage watches this page. On a server, kage (kagectl) watches the ports your Docker containers open.</p>
      <ul className="guard-list">
        {list.map((c) => (
          <li key={c.label}><span className={`dotk ${c.ok === null ? 'na' : c.ok ? 'ok' : 'bad'}`} aria-hidden="true" /><strong>{c.label}</strong><span>{c.ok === null ? 'n/a' : c.ok ? 'yes' : 'no'} · {c.detail}</span></li>
        ))}
      </ul>
      <ProjectNote file="kage.md" />
    </div>
  );
}

/** A project's note from ~/projects, with a way to open it in Notes. */
export function ProjectNote({ file }: { file: string }) {
  const fs = useVfs((s) => s.fs);
  useVfs((s) => s.version);
  const dispatch = useWm((s) => s.dispatch);
  const path = `${HOME}/projects/${file}`;
  const text = fs.stat(path)?.kind === 'file' ? fs.read(path) : null;
  return (
    <div className="project">
      {text ? <pre>{text}</pre> : <p className="mon-note">{path} is not on the disk any more.</p>}
      {text && <button onClick={() => { useEditor.getState().open(path); dispatch({ type: 'launch', app: 'notes', title: 'Notes' }); }}>Open the note</button>}
    </div>
  );
}

export function City() {
  return (
    <div className="guard">
      <p className="mon-note">Compose City turns a docker-compose file into a small city: one building per service, roads for networks, doors for ports. It lives on its own site; here is its note.</p>
      <pre className="city-art" aria-hidden="true">{`   _|_      __      _||_
  |o o|    |..|    |o  o|
  |o o| ~~ |..| ~~ |o  o|
__|___|____|__|____|____|__`}</pre>
      <ProjectNote file="compose-city.md" />
    </div>
  );
}
