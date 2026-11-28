import { useEffect, useRef, useState } from 'react';

// Music made in the page with the Web Audio API: no files, no streaming, no network.
const MOODS = {
  night: { label: 'Night pad', notes: [146.83, 220, 277.18, 329.63] }, // D minor-ish, slow
  dawn: { label: 'Dawn pad', notes: [130.81, 196, 246.94, 329.63] },
  rain: { label: 'Rain', notes: [] as number[] },
} as const;
type Mood = keyof typeof MOODS;

function start(ctx: AudioContext, mood: Mood, out: GainNode): () => void {
  const stops: (() => void)[] = [];
  if (mood === 'rain') {
    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 900;
    src.connect(lp).connect(out); src.start();
    stops.push(() => src.stop());
  } else {
    for (const [i, f] of MOODS[mood].notes.entries()) {
      const o = ctx.createOscillator(); o.type = i % 2 ? 'triangle' : 'sine'; o.frequency.value = f;
      const g = ctx.createGain(); g.gain.value = 0.12;
      const lfo = ctx.createOscillator(); lfo.frequency.value = 0.07 + i * 0.03; // each voice breathes at its own pace
      const depth = ctx.createGain(); depth.gain.value = 0.08;
      lfo.connect(depth).connect(g.gain);
      o.connect(g).connect(out); o.start(); lfo.start();
      stops.push(() => { o.stop(); lfo.stop(); });
    }
  }
  return () => stops.forEach((s) => s());
}

export function Music() {
  const [mood, setMood] = useState<Mood>('night');
  const [playing, setPlaying] = useState(false);
  const [volume, setVolume] = useState(0.4);
  const audio = useRef<{ ctx: AudioContext; out: GainNode; stop: () => void } | null>(null);

  const [error, setError] = useState('');
  const stop = () => {
    const a = audio.current;
    audio.current = null;
    setPlaying(false);
    if (!a) return;
    a.out.gain.setTargetAtTime(0, a.ctx.currentTime, 0.05); // fade out instead of a click
    setTimeout(() => { a.stop(); a.ctx.close().catch(() => {}); }, 250);
  };
  const play = (m = mood) => {
    stop();
    try {
      const ctx = new AudioContext();
      const out = ctx.createGain(); out.gain.value = 0; out.connect(ctx.destination);
      out.gain.setTargetAtTime(volume, ctx.currentTime, 0.1);
      audio.current = { ctx, out, stop: start(ctx, m, out) };
      setPlaying(true); setError('');
    } catch { setError('This browser does not allow sound here.'); }
  };
  useEffect(() => () => stop(), []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const a = audio.current; if (a) a.out.gain.setTargetAtTime(volume, a.ctx.currentTime, 0.05); }, [volume]);

  return (
    <div className="music">
      <p className="mon-note">Generated live in this tab with Web Audio: nothing is downloaded.</p>
      {error && <p className="mon-note" role="status">{error}</p>}
      <div className="set-row" role="group" aria-label="Mood">
        {(Object.keys(MOODS) as Mood[]).map((m) => (
          <button key={m} aria-pressed={mood === m} className={mood === m ? 'on' : ''} onClick={() => { setMood(m); if (playing) play(m); }}>{MOODS[m].label}</button>
        ))}
      </div>
      <div className="set-row">
        <button className="music-play" onClick={() => (playing ? stop() : play())}>{playing ? 'Pause' : 'Play'}</button>
        <label className="music-vol">Volume <input type="range" min={0} max={1} step={0.05} value={volume} onChange={(e) => setVolume(Number(e.target.value))} /></label>
      </div>
    </div>
  );
}
