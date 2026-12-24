import { useRef } from 'react';
import { motion, useAnimate, useMotionValue, useReducedMotion, useSpring, useTransform, type MotionValue } from 'motion/react';
import { APPS, type AppInfo } from '../apps';
import { DOCK } from '../motion/springs';
import { useWm } from '../wm/store';

const BASE = 48;
const PEAK = 72;
const REACH = 150; // px from the pointer where neighbours stop growing

function DockApp({ app, mouseX, still }: { app: AppInfo; mouseX: MotionValue<number>; still: boolean }) {
  const ref = useRef<HTMLButtonElement>(null);
  const [scope, animate] = useAnimate();
  const open = useWm((s) => s.state.order.some((id) => s.state.windows[id].app === app.id));
  const dispatch = useWm((s) => s.dispatch);
  // Distance from the pointer to this icon's centre drives its size; the spring smooths it.
  const distance = useTransform(mouseX, (x) => {
    const b = ref.current?.getBoundingClientRect();
    return b ? x - (b.left + b.width / 2) : Infinity;
  });
  const target = useTransform(distance, [-REACH, 0, REACH], [BASE, PEAK, BASE], { clamp: true });
  const size = useSpring(target, DOCK);
  const glyph = useTransform(size, (s) => s * 0.5);

  const launch = () => {
    if (!open && !still) animate(scope.current, { y: [0, -16, 0] }, { duration: 0.5, ease: 'easeOut' }); // one bounce when it opens
    dispatch({ type: 'launch', app: app.id, title: app.title });
  };

  return (
    <motion.span ref={scope} style={{ display: 'inline-block' }}>
      <motion.button
        ref={ref}
        className={`dock-app${app.id === 'guard' ? ' guard' : ''}`}
        style={still ? { width: BASE, height: BASE } : { width: size, height: size }}
        onClick={launch}
        aria-label={open ? `${app.title} (open)` : app.title}
      >
        <motion.svg className="ico" aria-hidden="true" style={still ? undefined : { width: glyph, height: glyph }}>
          <use href={`#${app.icon}`} />
        </motion.svg>
        <span className={`dot${open ? ' on' : ''}`} aria-hidden="true" />
        <span className="tip" aria-hidden="true">{app.title}</span>
      </motion.button>
    </motion.span>
  );
}

export function Dock() {
  const mouseX = useMotionValue(Infinity);
  const still = useReducedMotion() ?? false; // reduced motion: no magnification, no bounce
  return (
    <nav className="dock" aria-label="Dock" onMouseMove={(e) => mouseX.set(e.clientX)} onMouseLeave={() => mouseX.set(Infinity)}>
      <span className="dock-bg" aria-hidden="true" />
      {APPS.map((app) => (
        <span key={app.id} style={{ display: 'contents' }}>
          <DockApp app={app} mouseX={mouseX} still={still} />
          {app.after === 'sep' && <span className="dock-sep" aria-hidden="true" />}
        </span>
      ))}
    </nav>
  );
}
