// Zăpadă peste toată scena (și peste telefon), doar decor: nu prinde click-uri,
// se oprește la „reduce motion” și are întrerupător în panou.
import { useMemo } from 'react';

const EGG_COLORS = ['#f9c5d8', '#bfe3f5', '#ffe08a', '#cdebc5', '#e3cff5', '#ffd0a8'];

export default function Snow({ count, mode = 'snow' }) {
  const n = count || (mode === 'snow' ? 70 : 18);
  const flakes = useMemo(
    () => Array.from({ length: n }, (_, i) => {
      const size = mode === 'snow' ? 3 + Math.random() * 6 : 16 + Math.random() * 12;
      return {
        id: i,
        left: Math.random() * 100,
        size,
        duration: 9 + Math.random() * 12,
        delay: -Math.random() * 20,
        drift: (Math.random() - 0.5) * 120,
        opacity: mode === 'snow' ? 0.35 + Math.random() * 0.5 : 0.85 + Math.random() * 0.15,
        blur: mode === 'snow' && size > 7 ? 1 : 0,
        color: EGG_COLORS[i % EGG_COLORS.length],
        kind: mode === 'snow' ? 'flake' : ['egg', 'egg', 'egg', 'tulip', 'chick'][i % 5],
        spin: (Math.random() - 0.5) * 240,
      };
    }),
    [n, mode],
  );
  return (
    <div className="snow" aria-hidden="true">
      {flakes.map((f) => (
        <span
          key={f.id}
          className={`flake ${f.kind}`}
          style={{
            left: `${f.left}%`,
            width: f.kind === 'flake' || f.kind === 'egg' ? f.size : undefined,
            height: f.kind === 'flake' ? f.size : f.kind === 'egg' ? f.size * 1.3 : undefined,
            fontSize: f.kind === 'tulip' || f.kind === 'chick' ? f.size : undefined,
            opacity: f.opacity,
            filter: f.blur ? `blur(${f.blur}px)` : undefined,
            animationDuration: `${f.duration}s`,
            animationDelay: `${f.delay}s`,
            '--drift': `${f.drift}px`,
            '--c': f.color,
            '--spin': `${f.spin}deg`,
          }}
        >
          {f.kind === 'tulip' ? '🌷' : f.kind === 'chick' ? '🐣' : null}
        </span>
      ))}
    </div>
  );
}
