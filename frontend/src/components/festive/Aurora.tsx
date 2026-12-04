import { useFx } from '../../lib/effects';

const RIBBONS = [
  { top: '-16%', left: '-10%', width: '70%', height: '44%', colors: '#46e6c0, #5ccfff 45%, transparent 75%', blur: 64, dur: 22, delay: 0, opacity: 0.42 },
  { top: '-12%', left: '30%', width: '75%', height: '40%', colors: '#9d7dff, #5ccfff 40%, transparent 72%', blur: 70, dur: 28, delay: -6, opacity: 0.38 },
  { top: '-2%', left: '-20%', width: '60%', height: '24%', colors: '#46e6c0, transparent 70%', blur: 54, dur: 18, delay: -3, opacity: 0.26 },
  { top: '2%', left: '55%', width: '50%', height: '30%', colors: '#ff6fae, #9d7dff 40%, transparent 70%', blur: 80, dur: 32, delay: -12, opacity: 0.22 },
];

export function Aurora({ className = '' }: { className?: string }) {
  const fx = useFx();
  return (
    <div aria-hidden className={`pointer-events-none fixed inset-x-0 top-0 z-0 h-[70vh] overflow-hidden ${className}`}>
      {RIBBONS.map((r, i) => (
        <div
          key={i}
          className="absolute rounded-[50%]"
          style={{
            top: r.top,
            left: r.left,
            width: r.width,
            height: r.height,
            background: `radial-gradient(ellipse at 50% 60%, ${r.colors})`,
            filter: `blur(${r.blur}px)`,
            opacity: r.opacity,
            mixBlendMode: 'screen',
            animation: fx ? `aurora-drift ${r.dur}s ease-in-out ${r.delay}s infinite, aurora-pulse ${r.dur / 2}s ease-in-out ${r.delay}s infinite` : undefined,
          }}
        />
      ))}
      <div className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-b from-transparent to-night/0" />
    </div>
  );
}
