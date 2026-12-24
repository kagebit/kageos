import { useRef, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react';
import { useMoon } from '../moon';
import { Hills } from './Hills';

/** The wallpaper: the name behind the hills, the moon, and Kage on its crest. Their shadows follow --mx and --my. */
export function Wallpaper() {
  const { x, y } = useMoon();
  return (
    <div className="wall" aria-hidden="true" style={{ '--mx': x, '--my': y } as CSSProperties}>
      <span className="word">kageOS</span>
      <span className="moon" />
      <Hills />
      <svg className="tiny-kage" viewBox="54 6 512 512">
        <use href="#kage-bare" />
        <g className="eyes" fill="#FFFFFF"><ellipse cx="216" cy="232" rx="22" ry="33" /><ellipse cx="304" cy="232" rx="22" ry="33" /></g>
      </svg>
    </div>
  );
}

const STEPS: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

/** What you take hold of: over the painted moon, inside the closest [data-sky]. */
export function MoonGrip({ label, hint }: { label: string; hint: string }) {
  const { x, y, moved, to, keep } = useMoon();
  const held = useRef<{ dx: number; dy: number } | null>(null);
  const sky = (e: { currentTarget: HTMLElement }) => e.currentTarget.closest('[data-sky]')!.getBoundingClientRect();
  const down = (e: PointerEvent<HTMLElement>) => {
    if (e.button !== 0) return;
    const r = sky(e);
    e.currentTarget.setPointerCapture(e.pointerId);
    held.current = { dx: e.clientX - r.left - x * r.width, dy: e.clientY - r.top - y * r.height };
  };
  const move = (e: PointerEvent<HTMLElement>) => {
    if (!held.current) return;
    const r = sky(e);
    to({ x: (e.clientX - r.left - held.current.dx) / r.width, y: (e.clientY - r.top - held.current.dy) / r.height });
  };
  const up = () => { if (held.current) { held.current = null; keep(); } };
  const key = (e: KeyboardEvent) => {
    const s = STEPS[e.key];
    if (!s || e.altKey || e.ctrlKey || e.metaKey) return; // Alt and the arrows move windows
    e.preventDefault();
    const n = e.shiftKey ? 0.1 : 0.02;
    to({ x: x + s[0] * n, y: y + s[1] * n });
    keep();
  };
  const across = Math.round(x * 100);
  return (
    <div className="moon-grip" role="slider" tabIndex={0} aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={across} aria-valuetext={`${across} %, ${Math.round(y * 100)} %`}
      style={{ left: `${x * 100}%`, top: `${y * 100}%` }} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onKeyDown={key}>
      {!moved && <span className="moon-hint" aria-hidden="true">{hint}</span>}
    </div>
  );
}
