import { useEffect, useState } from 'react';
import { appInfo } from '../apps';
import { useVfs } from '../vfs/store';
import { useWm } from '../wm/store';
import { Icon } from './Icons';

function useClock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 15_000);
    return () => clearInterval(t);
  }, []);
  return now;
}

export function MenuBar() {
  const focused = useWm((s) => (s.state.focused ? s.state.windows[s.state.focused] : null));
  const now = useClock();
  const storage = useVfs((s) => s.storage);
  const warning = useVfs((s) => s.warning);
  const date = now.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
  const time = now.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  return (
    <header className="menubar">
      <div className="mb-left">
        <Icon name="kage" className="mb-kage" />
        <strong className="mb-brand">kageOS</strong>
        <span className="mb-app">{focused ? appInfo(focused.app).title : 'Desktop'}</span>
        {/* The menus arrive with the apps; for now they are labels. */}
        {['File', 'Edit', 'View', 'Window', 'Help'].map((m) => <span key={m} className="mb-item">{m}</span>)}
      </div>
      <div className="mb-right">
        {storage === 'memory' && <span className="mb-warn" title={warning} role="status">Not saved: memory only</span>}
        <span className="mb-item">EN</span>
        <Icon name="i-theme" className="ico mb-ico" />
        <time className="clock" dateTime={now.toISOString()}><span className="date">{date}</span>{time}</time>
      </div>
    </header>
  );
}
