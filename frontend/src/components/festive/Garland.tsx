import { useEffect, useRef, useState } from 'react';
import { useFx } from '../../lib/effects';

const COLORS = ['#ffe3a6', '#ffd68a', '#fff0cc'];
const SWAG = 150;
const SAG = 16;

export function Garland({ className = '' }: { className?: string }) {
  const fx = useFx();
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);

  useEffect(() => {
    const el = ref.current!;
    const ro = new ResizeObserver(([e]) => setWidth(Math.round(e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const swags = Math.max(2, Math.round(width / SWAG));
  const step = width / swags;
  let wire = 'M0 4';
  const bulbs: { x: number; y: number; angle: number }[] = [];
  for (let i = 0; i < swags; i++) {
    const x0 = i * step;
    const x1 = x0 + step;
    const cx = x0 + step / 2;
    wire += ` Q${cx} ${4 + SAG * 2} ${x1} 4`;
    for (const t of [0.17, 0.39, 0.61, 0.83]) {
      const x = (1 - t) ** 2 * x0 + 2 * (1 - t) * t * cx + t ** 2 * x1;
      const y = (1 - t) ** 2 * 4 + 2 * (1 - t) * t * (4 + SAG * 2) + t ** 2 * 4;
      const dy = 2 * (1 - t) * (SAG * 2) - 2 * t * (SAG * 2);
      bulbs.push({ x, y, angle: (-Math.atan2(dy, step) * 180) / Math.PI / 2 });
    }
  }

  return (
    <div ref={ref} aria-hidden className={`pointer-events-none h-12 w-full ${className}`}>
      {width > 0 && (
        <svg width={width} height={48} className="overflow-visible">
          <path d={wire} fill="none" stroke="#d9b26f" strokeOpacity={0.45} strokeWidth={1} />
          {bulbs.map((b, i) => {
            const color = COLORS[i % COLORS.length];
            return (
              <g key={i} transform={`translate(${b.x} ${b.y}) rotate(${b.angle})`}>
                <line x1={0} y1={0} x2={0} y2={3} stroke="#d9b26f" strokeOpacity={0.6} strokeWidth={1} />
                <circle
                  cx={0}
                  cy={6}
                  r={2.6}
                  fill={color}
                  color="#ffd68a"
                  className={fx ? 'animate-twinkle' : ''}
                  style={{ animationDelay: `${((i * 7) % 11) * 0.27}s` }}
                />
              </g>
            );
          })}
        </svg>
      )}
    </div>
  );
}
