import { useFx } from '../../lib/effects';

const W = 1600;
const H = 260;

function rand(seed: number) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function spruce(x: number, base: number, h: number, w: number) {
  const tiers = 4;
  const crown = h * 0.9;
  let d = '';
  for (let i = 0; i < tiers; i++) {
    const top = base - h + i * crown * 0.2;
    const bottom = top + crown * 0.4;
    const half = (w / 2) * (0.45 + 0.55 * (i / (tiers - 1)));
    d += `M${x} ${top} L${x + half} ${bottom} L${x - half} ${bottom} Z `;
  }
  const trunkTop = base - h + (tiers - 1) * crown * 0.2 + crown * 0.4 - 1;
  d += `M${x - w * 0.06} ${trunkTop} h${w * 0.12} V${base} h${-w * 0.12} Z`;
  return d;
}

const r1 = rand(7);
const FAR_TREES = Array.from({ length: 46 }, (_, i) => {
  const x = (i / 46) * W + r1() * 30;
  const h = 34 + r1() * 26;
  return spruce(x, 214 - r1() * 8, h, h * 0.55);
}).join(' ');

const r2 = rand(19);
const NEAR_TREES = Array.from({ length: 22 }, (_, i) => {
  const x = (i / 22) * W + r2() * 50;
  const h = 52 + r2() * 40;
  return { x, h, d: spruce(x, 236, h, h * 0.58) };
}).filter((t) => t.x < 420 || t.x > 1180);

type House = { x: number; w: number; h: number; roof: number; windows: [number, number][]; chimney?: boolean };
const HOUSES: House[] = [
  { x: 470, w: 70, h: 44, roof: 30, windows: [[14, 16], [42, 16]], chimney: true },
  { x: 560, w: 52, h: 36, roof: 24, windows: [[20, 12]] },
  { x: 640, w: 86, h: 52, roof: 34, windows: [[14, 14], [36, 14], [58, 14]], chimney: true },
  { x: 880, w: 64, h: 40, roof: 28, windows: [[12, 14], [38, 14]] },
  { x: 965, w: 92, h: 56, roof: 36, windows: [[16, 16], [40, 16], [64, 16]], chimney: true },
  { x: 1080, w: 56, h: 38, roof: 26, windows: [[20, 13]] },
];
const GROUND = 238;

export function WinterScene({ className = '' }: { className?: string }) {
  const fx = useFx();
  return (
    <div aria-hidden className={`pointer-events-none relative h-[150px] w-full overflow-hidden sm:h-[210px] lg:h-[250px] ${className}`}>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMax slice" className="absolute inset-0 size-full">
        <defs>
          <linearGradient id="ws-snow" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#eef3fc" />
            <stop offset="1" stopColor="#b9c7e6" />
          </linearGradient>
          <linearGradient id="ws-far" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#2a3c78" />
            <stop offset="1" stopColor="#1b2b5e" />
          </linearGradient>
          <radialGradient id="ws-window" r="50%">
            <stop offset="0" stopColor="#ffd98a" stopOpacity="0.55" />
            <stop offset="1" stopColor="#ffd98a" stopOpacity="0" />
          </radialGradient>
          <radialGradient id="ws-star" r="50%">
            <stop offset="0" stopColor="#fff3cf" />
            <stop offset="1" stopColor="#fff3cf" stopOpacity="0" />
          </radialGradient>
        </defs>

        <path
          d="M0 170 L90 128 L170 150 L280 96 L360 132 L450 112 L560 70 L650 118 L760 100 L860 60 L960 108 L1060 92 L1170 56 L1260 104 L1360 88 L1460 120 L1600 96 V260 H0 Z"
          fill="url(#ws-far)"
        />
        <path d="M545 78 L560 70 L578 82 L562 77 Z M845 68 L860 60 L878 72 L861 66 Z M1154 64 L1170 56 L1188 68 L1171 62 Z M268 102 L280 96 L294 106 L281 100 Z" fill="#dbe4f6" opacity="0.85" />

        <path d={FAR_TREES} fill="#14214a" />
        <path d="M0 214 Q200 200 400 210 T800 206 T1200 210 T1600 204 V260 H0 Z" fill="#1a2a5a" />

        {HOUSES.map((h, i) => {
          const top = GROUND - h.h;
          return (
            <g key={i}>
              {h.chimney && (
                <>
                  <rect x={h.x + h.w * 0.68} y={top - h.roof + 6} width={8} height={18} fill="#1a2550" />
                  <rect x={h.x + h.w * 0.68 - 1} y={top - h.roof + 4} width={10} height={4} rx={1.5} fill="#e9eef9" />
                  {fx &&
                    [0, 1, 2].map((k) => (
                      <circle
                        key={k}
                        cx={h.x + h.w * 0.68 + 4}
                        cy={top - h.roof}
                        r={4 + k}
                        fill="#c9d5ee"
                        opacity={0}
                        style={{ animation: `smoke 6s ease-out ${k * 2 + i * 0.7}s infinite`, transformBox: 'fill-box', transformOrigin: 'center' }}
                      />
                    ))}
                </>
              )}
              <rect x={h.x} y={top} width={h.w} height={h.h} fill="#1c2a5c" />
              <rect x={h.x} y={top} width={h.w} height={h.h} fill="#000" opacity={0.12} />
              <path d={`M${h.x - 8} ${top + 2} L${h.x + h.w / 2} ${top - h.roof} L${h.x + h.w + 8} ${top + 2} Z`} fill="#16214a" />
              <path
                d={`M${h.x - 10} ${top + 3} L${h.x + h.w / 2} ${top - h.roof - 2} L${h.x + h.w + 10} ${top + 3} L${h.x + h.w + 4} ${top + 6} Q${h.x + h.w * 0.75} ${top - h.roof * 0.35} ${h.x + h.w / 2} ${top - h.roof + 6} Q${h.x + h.w * 0.25} ${top - h.roof * 0.35} ${h.x - 4} ${top + 6} Z`}
                fill="#eef3fc"
              />
              {h.windows.map(([wx, wy], k) => (
                <g key={k}>
                  <circle cx={h.x + wx + 5} cy={top + wy + 6} r={16} fill="url(#ws-window)" />
                  <rect
                    x={h.x + wx}
                    y={top + wy}
                    width={10}
                    height={12}
                    rx={1}
                    fill="#ffcf7a"
                    style={fx && (i + k) % 3 === 0 ? { animation: `window-flicker ${5 + k}s ease-in-out ${i}s infinite` } : undefined}
                  />
                  <path d={`M${h.x + wx + 5} ${top + wy} v12 M${h.x + wx} ${top + wy + 6} h10`} stroke="#1c2a5c" strokeWidth={1.2} />
                </g>
              ))}
            </g>
          );
        })}

        <path d="M560 210 Q600 222 640 212" fill="none" stroke="#d9b26f" strokeOpacity={0.5} strokeWidth={0.8} />
        {[574, 590, 606, 622].map((x, i) => (
          <circle key={x} cx={x} cy={214 + (i === 1 || i === 2 ? 2.5 : 1)} r={1.8} fill="#ffe3a6" className={fx ? 'animate-twinkle' : ''} style={{ color: '#ffd68a', animationDelay: `${i * 0.4}s` }} />
        ))}

        {NEAR_TREES.map((t, i) => (
          <path key={i} d={t.d} fill="#0f1a3d" />
        ))}

        <g transform="translate(780 0)">
          <path d={spruce(0, 240, 150, 92)} fill="#0d3a2e" />
          <path d={spruce(0, 240, 150, 92)} fill="url(#ws-far)" opacity={0.25} />
          {[
            [-18, 140, '#ffe3a6'], [14, 132, '#f3b8a0'], [-28, 168, '#ffe3a6'], [24, 160, '#ffe3a6'], [0, 150, '#f3b8a0'],
            [-36, 196, '#ffe3a6'], [32, 190, '#f3b8a0'], [-10, 182, '#ffe3a6'], [12, 206, '#ffe3a6'], [-22, 214, '#f3b8a0'], [38, 218, '#ffe3a6'],
          ].map(([x, y, c], i) => (
            <circle key={i} cx={x as number} cy={y as number} r={2.6} fill={c as string} className={fx ? 'animate-twinkle' : ''} style={{ color: c as string, animationDelay: `${(i * 0.37) % 2.4}s` }} />
          ))}
          <circle cx={0} cy={90} r={14} fill="url(#ws-star)" />
          <path d="M0 80 L2.6 87.4 L10 90 L2.6 92.6 L0 100 L-2.6 92.6 L-10 90 L-2.6 87.4 Z" fill="#f3dfb2" />
        </g>

        <path d="M0 236 Q160 224 330 234 T680 232 T1000 236 T1320 230 T1600 234 V260 H0 Z" fill="url(#ws-snow)" />
        <path d="M0 246 Q240 238 520 246 T1080 244 T1600 242 V260 H0 Z" fill="#dfe7f7" />
      </svg>
    </div>
  );
}
