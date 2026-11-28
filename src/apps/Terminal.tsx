import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { appInfo } from '../apps';
import { complete, run, type Open } from '../shell/commands';
import { HOME, resolvePath } from '../vfs/core';
import { useFilesNav, useVfs } from '../vfs/store';
import { useWm } from '../wm/store';

/** shell-dojo's address: a build-time setting until there is a domain (private repo link for now). */
export const DOJO_URL = import.meta.env.VITE_SHELL_DOJO_URL || 'https://github.com/kagebit/shell-dojo';

type Line = { text: string; kind: 'cmd' | 'out' | 'err' };
const prompt = (cwd: string) => `you@kageos:${cwd === HOME ? '~' : cwd.startsWith(HOME + '/') ? '~' + cwd.slice(HOME.length) : cwd}$`;
const openTab = (url: string) => window.open(url, '_blank', 'noopener,noreferrer');

export function Terminal() {
  const storage = useVfs((s) => s.storage);
  const warning = useVfs((s) => s.warning);
  const dispatch = useWm((s) => s.dispatch);
  const [cwd, setCwd] = useState(HOME);
  const [input, setInput] = useState('');
  const [history, setHistory] = useState<string[]>([]);
  const [hist, setHist] = useState<number | null>(null);
  const [lines, setLines] = useState<Line[]>(() => [
    { text: 'kagesh: type help for the commands, Tab completes, ↑ ↓ walk the history.', kind: 'out' },
    ...(warning ? [{ text: warning, kind: 'err' as const }] : []),
  ]);
  const inputRef = useRef<HTMLInputElement>(null);
  const screenRef = useRef<HTMLDivElement>(null);

  useEffect(() => { const el = screenRef.current; if (el) el.scrollTop = el.scrollHeight; }, [lines]);

  const handleOpen = (o: Open) => {
    if (o.kind === 'app') { dispatch({ type: 'launch', app: o.app, title: appInfo(o.app).title }); return; }
    const n = useVfs.getState().fs.stat(o.path);
    if (n?.kind === 'dir') useFilesNav.getState().go(o.path);
    else useFilesNav.getState().go(resolvePath(o.path, '..'), o.path.split('/').pop());
    dispatch({ type: 'launch', app: 'files', title: 'Files' });
  };

  const submit = () => {
    const line = input;
    const ctx = { fs: useVfs.getState().fs, cwd, history: [...history, line].filter(Boolean), dojoUrl: DOJO_URL, storage };
    const r = useVfs.getState().mutate(() => run(line, ctx));
    const echo: Line = { text: `${prompt(cwd)} ${line}`, kind: 'cmd' };
    setLines((ls) => (r.clear ? [] : [...ls, echo, ...r.out.map((text) => ({ text, kind: r.err ? 'err' as const : 'out' as const }))]));
    if (r.cwd) setCwd(r.cwd);
    if (line.trim()) setHistory((h) => [...h, line]);
    setHist(null);
    setInput('');
    if (r.open) handleOpen(r.open);
    if (r.url) openTab(r.url);
  };

  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') { e.preventDefault(); submit(); }
    else if (e.key === 'Tab') {
      e.preventDefault();
      const r = complete(input, { fs: useVfs.getState().fs, cwd, history, dojoUrl: DOJO_URL, storage });
      setInput(r.line);
      if (r.options.length) setLines((ls) => [...ls, { text: `${prompt(cwd)} ${input}`, kind: 'cmd' }, { text: r.options.join('  '), kind: 'out' }]);
    } else if (e.key === 'ArrowUp' && history.length) {
      e.preventDefault();
      const i = hist === null ? history.length - 1 : Math.max(0, hist - 1);
      setHist(i); setInput(history[i]);
    } else if (e.key === 'ArrowDown' && hist !== null) {
      e.preventDefault();
      const i = hist + 1;
      if (i >= history.length) { setHist(null); setInput(''); } else { setHist(i); setInput(history[i]); }
    } else if (e.key === 'l' && e.ctrlKey) { e.preventDefault(); setLines([]); }
  };

  return (
    <div className="terminal" onClick={() => inputRef.current?.focus()}>
      <div className="term-bar">
        <span className="term-where">{prompt(cwd).slice(0, -1)}</span>
        <button className="term-dojo" onClick={(e) => { e.stopPropagation(); openTab(DOJO_URL); }}>Open shell-dojo ↗</button>
      </div>
      <div className="term-screen" ref={screenRef} role="log" aria-label="Terminal output" aria-live="polite">
        {lines.map((l, i) => <div key={i} className={`term-line ${l.kind}`}>{l.text}</div>)}
        <div className="term-input">
          <span className="term-prompt" aria-hidden="true">{prompt(cwd)}</span>
          <input
            ref={inputRef}
            value={input}
            onChange={(e) => { setInput(e.target.value); setHist(null); }}
            onKeyDown={onKey}
            aria-label="Command"
            autoFocus
            spellCheck={false}
            autoComplete="off"
            autoCapitalize="off"
          />
        </div>
      </div>
    </div>
  );
}
