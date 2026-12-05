import { useEffect, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { appInfo } from '../apps';
import { frameMeter, type Reading } from '../fps';
import { readSys } from '../sys';
import { MAX_NODES, MAX_TOTAL } from '../vfs/core';
import { useVfs } from '../vfs/store';
import { useWm } from '../wm/store';

const POINTS = 60; // one a second: the last minute
const mb = (b: number) => `${(b / 1024 / 1024).toFixed(1)} MB`;
const kb = (c: number) => (c < 1024 * 1024 ? `${(c / 1024).toFixed(1)} KB` : mb(c));
const up = (ms: number) => { const s = Math.floor(ms / 1000); return `${Math.floor(s / 3600)}h ${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}m ${String(s % 60).padStart(2, '0')}s`; };

function Spark({ values, max, label }: { values: number[]; max: number; label: string }) {
  const pts = values.map((v, i) => `${(i / (POINTS - 1)) * 100},${30 - (Math.min(v, max) / max) * 28}`).join(' ');
  return <svg className="spark" viewBox="0 0 100 30" preserveAspectRatio="none" role="img" aria-label={label}><polyline points={pts} /></svg>;
}

function Bar({ value, max }: { value: number; max: number }) {
  return <span className="bar" aria-hidden="true"><span style={{ width: `${Math.min(100, (value / max) * 100)}%` }} /></span>;
}

/** Activity Monitor: what this page uses, measured live. Browsers do not report CPU load; frame rate and
 *  frame time are the honest stand-in for "is the machine keeping up". */
export function Monitor() {
  const fs = useVfs((s) => s.fs);
  useVfs((s) => s.version);
  const storageMode = useVfs((s) => s.storage);
  const dispatch = useWm((s) => s.dispatch);
  const windows = useWm(useShallow((s) => s.state.order.map((id) => s.state.windows[id]).filter(Boolean)));
  const [fps, setFps] = useState<number[]>([]);
  const [now, setNow] = useState<Reading | null>(null);
  const [heap, setHeap] = useState<number[]>([]);
  const [sys, setSys] = useState(readSys);
  const [quota, setQuota] = useState<{ usage?: number; quota?: number } | null>(null);

  useEffect(() => {
    let raf = 0;
    const meter = frameMeter();
    const tick = (t: number) => { meter.frame(t); raf = requestAnimationFrame(tick); };
    raf = requestAnimationFrame(tick);
    const visibility = () => meter.reset(); // a hidden tab draws nothing: start again, not a 0 fps reading
    document.addEventListener('visibilitychange', visibility);
    const every = setInterval(() => {
      if (document.hidden) return;
      const s = readSys();
      setSys(s);
      const r = meter.read(performance.now());
      setNow(r);
      if (r) setFps((v) => [...v, r.fps].slice(-POINTS));
      if (s.heap) setHeap((v) => [...v, s.heap!.used / 1024 / 1024].slice(-POINTS));
    }, 1000);
    navigator.storage?.estimate?.().then(setQuota).catch(() => setQuota(null));
    return () => { cancelAnimationFrame(raf); clearInterval(every); document.removeEventListener('visibilitychange', visibility); };
  }, []);

  return (
    <div className="monitor">
      <div className="mon-cards">
        <section className="mon-card" aria-label="Frame rate">
          <h3>Frame rate</h3>
          <p className="mon-big">{now ? now.fps : '—'} <small>fps</small></p>
          <Spark values={fps} max={Math.max(60, ...fps)} label={`Frames per second over the last minute, now ${now ? now.fps : 'not measured yet'}`} />
          <p className="mon-note">{!now ? 'Measuring…' : now.slow ? `${now.slow} stutters (> 50 ms) in the last second` : 'No stutters in the last second'}</p>
          <p className="mon-note">Average of the last second, from the frames this page really drew.</p>
        </section>
        <section className="mon-card" aria-label="Memory">
          <h3>Memory (JS heap)</h3>
          {sys.heap ? (
            <>
              <p className="mon-big">{mb(sys.heap.used)}</p>
              <Spark values={heap} max={Math.max(...heap, 1) * 1.2} label={`JavaScript memory over the last minute, now ${mb(sys.heap.used)}`} />
              <p className="mon-note">of {mb(sys.heap.limit)} this tab may use</p>
            </>
          ) : <p className="mon-note">This browser does not report it (only Chromium does).</p>}
          {sys.deviceMemoryGB && <p className="mon-note">Device: about {sys.deviceMemoryGB} GB</p>}
        </section>
        <section className="mon-card" aria-label="Disk">
          <h3>kageOS disk</h3>
          <p className="mon-big">{kb(fs.size())}</p>
          <Bar value={fs.size()} max={MAX_TOTAL} />
          <p className="mon-note">of {kb(MAX_TOTAL)} · {fs.count()} of {MAX_NODES} entries · {storageMode === 'indexeddb' ? 'IndexedDB' : 'memory only'}</p>
          {quota?.usage !== undefined && quota.quota ? <p className="mon-note">This site in the browser: {mb(quota.usage)} of {mb(quota.quota)}</p> : null}
        </section>
        <section className="mon-card" aria-label="System">
          <h3>System</h3>
          <p className="mon-big">{up(sys.uptimeMs)}</p>
          <p className="mon-note">page open · {sys.cores ?? '?'} CPU threads · {windows.length} windows</p>
        </section>
      </div>
      <table className="mon-table">
        <caption>Windows (kageOS processes)</caption>
        <thead><tr><th scope="col">PID</th><th scope="col">App</th><th scope="col">State</th><th scope="col">Size</th><th scope="col"><span className="sr">Actions</span></th></tr></thead>
        <tbody>
          {windows.map((w) => (
            <tr key={w.id}>
              <td>{w.id.split('-').pop()}</td>
              <td>{appInfo(w.app).title}</td>
              <td>{w.state}</td>
              <td>{Math.round(w.w)}×{Math.round(w.h)}</td>
              <td><button onClick={() => dispatch({ type: 'focus', id: w.id })}>Show</button> <button onClick={() => dispatch({ type: 'close', id: w.id })} aria-label={`Quit ${appInfo(w.app).title} ${w.id.split('-').pop()}`}>Quit</button></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
