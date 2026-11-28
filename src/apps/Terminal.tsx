import { useEffect, useRef, useState, type KeyboardEvent, type MouseEvent } from 'react';
import { appInfo } from '../apps';
import { copyText, insertText, readText, selectAll, selectedText } from '../clipboard';
import { SEP, useContextMenu } from '../components/ContextMenu';
import { complete, run, type Open } from '../shell/commands';
import { readSys } from '../sys';
import { HOME } from '../vfs/core';
import { useFilesNav, useVfs } from '../vfs/store';
import { useWm } from '../wm/store';
import { useEditor } from './Notes';

/** shell-dojo's address: a build-time setting until there is a domain (private repo link for now). */
const DOJO_DEFAULT = 'https://github.com/kagebit/shell-dojo';
const https = (v: unknown) => { try { return new URL(String(v)).protocol === 'https:'; } catch { return false; } };
export const DOJO_URL: string = https(import.meta.env.VITE_SHELL_DOJO_URL) ? import.meta.env.VITE_SHELL_DOJO_URL : DOJO_DEFAULT; // https only
const MAX_LINES = 1000; // the screen keeps the last lines only
const MAX_HISTORY = 500;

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
    { text: 'kagesh: type help for the commands, Tab completes, ↑ ↓ walk the history, | pipes (cat file | grep text).', kind: 'out' },
    { text: 'Copy and paste: select and Ctrl+Shift+C, Ctrl+Shift+V or Ctrl+V; right-click for the menu.', kind: 'out' },
    ...(warning ? [{ text: warning, kind: 'err' as const }] : []),
  ]);
  const inputRef = useRef<HTMLInputElement>(null);
  const screenRef = useRef<HTMLDivElement>(null);

  useEffect(() => { const el = screenRef.current; if (el) el.scrollTop = el.scrollHeight; }, [lines]);

  const handleOpen = (o: Open) => {
    if (o.kind === 'app') { dispatch({ type: 'launch', app: o.app, title: appInfo(o.app).title }); return; }
    const n = useVfs.getState().fs.stat(o.path);
    if (n?.kind === 'file') { useEditor.getState().open(o.path); dispatch({ type: 'launch', app: 'notes', title: 'Notes' }); return; } // files are read in Notes
    useFilesNav.getState().go(o.path);
    dispatch({ type: 'launch', app: 'files', title: 'Files' });
  };

  const say = (text: string, kind: Line['kind'] = 'out') => setLines((ls) => [...ls, { text, kind }].slice(-MAX_LINES));
  const copy = async (text = selectedText()) => {
    if (!text) { say('Nothing selected: select text with the mouse first.', 'err'); return; }
    if (!(await copyText(text))) say('The browser did not allow the clipboard: use Ctrl+C on the selection.', 'err');
  };
  const paste = async () => {
    const text = await readText();
    if (text === null) { say('The browser did not allow reading the clipboard: press Ctrl+V in the prompt.', 'err'); return; }
    insertText(inputRef.current, text);
  };
  const menu = (e: MouseEvent) => {
    e.preventDefault();
    const sel = selectedText();
    useContextMenu.getState().show(e.clientX, e.clientY, [
      { label: 'Copy', hint: 'Ctrl+Shift+C', action: () => void copy(sel), disabled: !sel },
      { label: 'Paste', hint: 'Ctrl+Shift+V', action: () => void paste() },
      { label: 'Select all', action: () => selectAll(screenRef.current) },
      SEP,
      { label: 'Clear', hint: 'Ctrl+L', action: () => setLines([]) },
      { label: 'Commands (help)', action: () => { setInput('help'); setTimeout(() => inputRef.current?.focus()); } },
      { label: 'Open shell-dojo ↗', action: () => openTab(DOJO_URL) },
    ]);
  };

  const submit = () => {
    const line = input;
    const ctx = { fs: useVfs.getState().fs, cwd, history: [...history, line].filter(Boolean), dojoUrl: DOJO_URL, storage, sys: readSys() };
    const r = useVfs.getState().mutate(() => run(line, ctx));
    const echo: Line = { text: `${prompt(cwd)} ${line}`, kind: 'cmd' };
    const shown = r.out.slice(-MAX_LINES); // a huge output only keeps what the screen keeps
    setLines((ls) => (r.clear ? [] : [...ls, echo, ...shown.map((text) => ({ text, kind: r.err ? 'err' as const : 'out' as const }))].slice(-MAX_LINES)));
    if (r.cwd) setCwd(r.cwd);
    if (line.trim()) setHistory((h) => [...h, line].slice(-MAX_HISTORY));
    setHist(null);
    setInput('');
    if (r.open) handleOpen(r.open);
    if (r.url) openTab(r.url);
    if (r.close) dispatch({ type: 'close', id: r.close });
    if (r.copy !== undefined) void copyText(r.copy).then((done) => { if (!done) say('The browser did not allow the clipboard.', 'err'); });
  };

  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    const key = e.key.toLowerCase();
    if (e.ctrlKey && e.shiftKey && key === 'c') { e.preventDefault(); void copy(); }
    else if (e.ctrlKey && e.shiftKey && key === 'v') { e.preventDefault(); void paste(); }
    else if (e.ctrlKey && !e.shiftKey && key === 'c' && !selectedText()) {
      // Ctrl+C with nothing selected: what a terminal does, drop the line (with a selection the browser copies it).
      e.preventDefault(); say(`${prompt(cwd)} ${input}^C`, 'cmd'); setInput(''); setHist(null);
    }
    else if (e.key === 'Enter') { e.preventDefault(); submit(); }
    else if (e.key === 'Tab') {
      e.preventDefault();
      const r = complete(input, { fs: useVfs.getState().fs, cwd, history, dojoUrl: DOJO_URL, storage, sys: readSys() });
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
    else if (e.key === 'Escape') { e.currentTarget.blur(); screenRef.current?.focus(); } // Tab completes here, so Escape is the way out
  };

  return (
    // A click puts the caret in the prompt, unless it ended a text selection (that would undo it).
    <div className="terminal" onClick={() => { if (!window.getSelection()?.toString()) inputRef.current?.focus(); }} onContextMenu={menu}>
      <div className="term-bar">
        <span className="term-where">{prompt(cwd).slice(0, -1)}</span>
        <button className="term-dojo" onClick={(e) => { e.stopPropagation(); openTab(DOJO_URL); }}>Open shell-dojo ↗</button>
      </div>
      <div className="term-screen" ref={screenRef} tabIndex={-1} role="log" aria-label="Terminal output" aria-live="polite">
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
