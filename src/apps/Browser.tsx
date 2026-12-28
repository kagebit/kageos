import { useState } from 'react';
import { HOME } from '../vfs/core';
import { useVfs } from '../vfs/store';
import { useWm } from '../wm/store';
import { DOJO_URL } from './Terminal';
import { useEditor } from './Notes';

const openTab = (url: string) => window.open(url, '_blank', 'noopener,noreferrer');

/** Turns what was typed into an address, or null. Only http and https; a bare name gets https://. */
export function toUrl(typed: string): string | null {
  const t = typed.trim();
  if (!t || /\s/.test(t)) return null;
  try {
    const u = new URL(/^[a-z][a-z0-9+.-]*:/i.test(t) ? t : `https://${t}`);
    return (u.protocol === 'https:' || u.protocol === 'http:') && u.hostname.includes('.') ? u.href : null;
  } catch { return null; }
}

/** Browser: kageOS itself makes no network requests (CSP connect-src 'none', no frames), so pages open in a
 *  real tab of your browser. The start page lists what lives on this disk. */
export function Browser() {
  const fs = useVfs((s) => s.fs);
  useVfs((s) => s.version);
  const dispatch = useWm((s) => s.dispatch);
  const [typed, setTyped] = useState('');
  const [msg, setMsg] = useState('');
  const [visited, setVisited] = useState<string[]>([]);
  const projects = fs.stat(`${HOME}/projects`)?.kind === 'dir' ? fs.list(`${HOME}/projects`).filter((e) => e.kind === 'file') : [];

  const go = (url: string) => { openTab(url); setVisited((v) => [url, ...v.filter((x) => x !== url)].slice(0, 8)); setMsg(`Opened ${url} in a new tab`); };
  const submit = () => { const u = toUrl(typed); if (u) { go(u); setTyped(''); } else setMsg('Type a web address, for example kagebit.dev or https://example.org'); };
  const note = (name: string) => { useEditor.getState().open(`${HOME}/projects/${name}`); dispatch({ type: 'launch', app: 'notes', title: 'Notes' }); };

  return (
    <div className="browser">
      <form className="br-bar" onSubmit={(e) => { e.preventDefault(); submit(); }}>
        <input value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="Type an address and press Enter" aria-label="Address" spellCheck={false} autoCapitalize="off" />
        <button type="submit">Open ↗</button>
      </form>
      <div className="br-page">
        <h2>Start</h2>
        <p className="br-note">kageOS makes no network requests: everything here runs in this tab. Web pages open in a new tab of your browser.</p>
        <h3>kagebit</h3>
        <ul className="br-tiles">
          {DOJO_URL && <li><button onClick={() => go(DOJO_URL)}><strong>shell-dojo ↗</strong><span>Learn Linux in a real terminal</span></button></li>}
          {projects.map((p) => (
            <li key={p.name}><button onClick={() => note(p.name)}><strong>{p.name.replace(/\.md$/, '')}</strong><span>{fs.read(`${HOME}/projects/${p.name}`).split('\n')[0]}</span></button></li>
          ))}
        </ul>
        {visited.length > 0 && (<>
          <h3>Opened in this session</h3>
          <ul className="br-list">{visited.map((v) => <li key={v}><button onClick={() => go(v)}>{v}</button></li>)}</ul>
        </>)}
        <p className="files-status" role="status">{msg}</p>
      </div>
    </div>
  );
}
