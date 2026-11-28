import { useEffect, useState } from 'react';
import { AnimatePresence } from 'motion/react';
import { keyToAction, workArea, type Rect, type snapTarget } from '../wm/reducer';
import { useWm } from '../wm/store';
import { Dock } from './Dock';
import { Icon, IconSprite } from './Icons';
import { MenuBar, newNote } from './MenuBar';
import { ContextMenu, SEP, useContextMenu } from './ContextMenu';
import { WindowView } from './Window';

type Snap = ReturnType<typeof snapTarget>;

function ghostRect(snap: Snap, vp: { w: number; h: number }): Rect | null {
  if (!snap) return null;
  const wa = workArea(vp);
  if (snap === 'max') return wa;
  return { ...wa, x: snap === 'left' ? 0 : wa.w / 2, w: wa.w / 2 };
}

function Wallpaper() {
  return (
    <div className="wall" aria-hidden="true">
      <span className="moon" />
      <svg className="hills" viewBox="0 0 1440 560" preserveAspectRatio="none">
        <path d="M0 260C180 190 330 170 520 220C700 268 820 190 1010 170C1180 152 1320 210 1440 240V560H0Z" fill="var(--hill-1)" />
        <path d="M0 360C220 300 420 250 640 300C820 342 980 290 1160 300C1300 308 1380 330 1440 340V560H0Z" fill="var(--hill-2)" />
        <path d="M0 450C260 420 520 400 760 430C1000 460 1220 420 1440 430V560H0Z" fill="var(--hill-3)" />
      </svg>
      <Icon name="kage" className="tiny-kage" />
    </div>
  );
}

export function Desktop() {
  const { state, dispatch } = useWm();
  const [snap, setSnap] = useState<Snap>(null);

  useEffect(() => {
    const onResize = () => dispatch({ type: 'viewport', w: window.innerWidth, h: window.innerHeight });
    const onKey = (e: KeyboardEvent) => {
      const a = keyToAction(useWm.getState().state, { key: e.key, ctrl: e.ctrlKey, meta: e.metaKey, alt: e.altKey, shift: e.shiftKey });
      if (a) { e.preventDefault(); dispatch(a); }
    };
    window.addEventListener('resize', onResize);
    window.addEventListener('keydown', onKey);
    return () => { window.removeEventListener('resize', onResize); window.removeEventListener('keydown', onKey); };
  }, [dispatch]);

  const ghost = ghostRect(snap, state.vp);
  const launch = (app: string, title: string) => dispatch({ type: 'launch', app, title });
  // Right-click on the wallpaper: the desktop's own menu. Inside a window each app decides.
  const desktopMenu = (e: React.MouseEvent) => {
    const t = e.target as HTMLElement;
    if (t.closest('.win-frame, .menubar, .dock, .ctx-layer')) return;
    e.preventDefault();
    useContextMenu.getState().show(e.clientX, e.clientY, [
      { label: 'New Terminal', action: () => dispatch({ type: 'open', app: 'terminal', title: 'Terminal' }) },
      { label: 'New note', action: () => newNote() },
      { label: 'Files', action: () => launch('files', 'Files') },
      SEP,
      { label: 'Activity Monitor', action: () => launch('monitor', 'Activity Monitor') },
      { label: 'Settings', action: () => launch('settings', 'Settings') },
      { label: 'About kageOS', action: () => launch('about', 'About') },
    ]);
  };
  return (
    <div className="desktop" onContextMenu={desktopMenu}>
      <IconSprite />
      <Wallpaper />
      <MenuBar />
      <main aria-label="Desktop">
        <AnimatePresence>
          {/* A stable DOM order (creation): raising a window only changes its z-index, so focus inside stays put. */}
          {Object.values(state.windows).map((w) => (
            <WindowView key={w.id} win={w} z={10 + state.order.indexOf(w.id)} focused={state.focused === w.id} onSnapPreview={setSnap} />
          ))}
        </AnimatePresence>
      </main>
      {ghost && <div className="snap-ghost" style={{ left: ghost.x, top: ghost.y, width: ghost.w, height: ghost.h }} />}
      <Dock />
      <ContextMenu />
    </div>
  );
}
