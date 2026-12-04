import { useEffect, useState } from 'react';
import { SANTA_EVENT, useFx } from '../../lib/effects';

const FLIGHT_MS = 9000;

export function SantaSleigh({
  top = 52,
  scale = 1,
  firstDelay = 2500,
  every = 45000,
}: {
  top?: number;
  scale?: number;
  firstDelay?: number;
  every?: number;
}) {
  const fx = useFx();
  const [flight, setFlight] = useState(0);

  useEffect(() => {
    if (!fx) return;
    let hideTimer: number;
    const fly = () => {
      setFlight((n) => n + 1);
      window.clearTimeout(hideTimer);
      hideTimer = window.setTimeout(() => setFlight(0), FLIGHT_MS);
    };
    const first = window.setTimeout(fly, firstDelay);
    const loop = window.setInterval(() => !document.hidden && fly(), every);
    window.addEventListener(SANTA_EVENT, fly);
    return () => {
      window.clearTimeout(first);
      window.clearTimeout(hideTimer);
      window.clearInterval(loop);
      window.removeEventListener(SANTA_EVENT, fly);
    };
  }, [fx, firstDelay, every]);

  if (!fx || !flight) return null;
  return (
    <div
      key={flight}
      aria-hidden
      className="pointer-events-none absolute left-0 z-[5]"
      style={{ top, animation: `santa-fly ${FLIGHT_MS}ms linear forwards` }}
    >
      <div style={{ animation: 'santa-bob 1.6s ease-in-out infinite', scale: String(scale), transformOrigin: 'top left' }}>
        <SleighSvg />
      </div>
    </div>
  );
}

const INK = '#0a1029';

function Reindeer({ x, y, delay }: { x: number; y: number; delay: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <g style={{ animation: `reindeer-gallop .55s ease-in-out ${delay}s infinite`, transformBox: 'fill-box', transformOrigin: 'center' }}>
        <g stroke={INK} strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round" fill="none">
          <path d="M15 4 L25 9 L31 5" />
          <path d="M11 5 L19 12 L27 11" />
          <path d="M-15 3 L-26 8 L-37 6" />
          <path d="M-12 5 L-22 12 L-33 13" />
          <path d="M29 -21 Q27 -31 31 -38" />
          <path d="M28.5 -28 L23 -32" />
          <path d="M29.5 -33 L35 -37" />
          <path d="M32 -21 Q37 -28 43 -30" />
          <path d="M36 -25.5 L40 -21.5" />
        </g>
        <path
          d="M-24 0 C-24 -7 -14 -9 -2 -8.5 C8 -8 14 -9 19 -13 C22 -17 25 -21 29 -23 C33 -24.5 37 -22 40 -19 L44 -16.5 C45 -15.5 44.5 -14 43 -14 L36 -14.5 C32 -13 28 -9 24 -3 C21 2 16 6 6 7 C-6 8 -18 7 -22 4 C-23.5 3 -24 1.5 -24 0 Z"
          fill={INK}
        />
        <path d="M-24 -1 L-28 -4 L-25.5 1 Z" fill={INK} />
      </g>
    </g>
  );
}

export function SleighSvg() {
  return (
    <svg width={340} height={124} viewBox="-30 -50 340 124" className="overflow-visible">
      <defs>
        <filter id="santaRim" x="-10%" y="-20%" width="120%" height="140%">
          <feMorphology in="SourceAlpha" operator="dilate" radius="0.9" result="grown" />
          <feFlood floodColor="#f0d9a8" floodOpacity="0.7" />
          <feComposite in2="grown" operator="in" result="rim" />
          <feMerge>
            <feMergeNode in="rim" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>

      {[
        [-14, 30, 0],
        [-2, 20, 0.3],
        [-24, 40, 0.6],
        [-8, 44, 0.9],
        [-30, 24, 1.1],
      ].map(([x, y, d], i) => (
        <path
          key={i}
          d="M0 -4 L1 -1 L4 0 L1 1 L0 4 L-1 1 L-4 0 L-1 -1 Z"
          fill="#f0d9a8"
          transform={`translate(${x} ${y})`}
          style={{ animation: `spark 1.4s ease-out ${d}s infinite`, transformBox: 'fill-box', transformOrigin: 'center' }}
        />
      ))}

      <g filter="url(#santaRim)">
        <path d="M118 22 Q160 8 200 14 Q236 4 262 8" stroke={INK} strokeWidth={1.2} fill="none" />
        <Reindeer x={198} y={18} delay={0.25} />
        <Reindeer x={256} y={10} delay={0} />

        <path d="M20 22 C12 10 14 -4 28 -9 L31 -13 L27 -17 C30 -19 36 -19 39 -17 L35 -13 L38 -9 C52 -4 54 10 48 22 Z" fill={INK} />
        <path d="M52 24 C50 10 52 -2 60 -7 C66 -10 76 -10 82 -5 C88 0 92 10 92 24 Z" fill={INK} />
        <path d="M84 2 C92 6 102 12 114 18" stroke={INK} strokeWidth={5.5} strokeLinecap="round" fill="none" />
        <circle cx={73} cy={-14} r={7} fill={INK} />
        <path d="M70 -12 C74 -8 80 -6 84 2 C78 2 70 -2 67 -8 Z" fill={INK} />
        <path d="M65 -16 L81 -17 C81 -25 76 -31 68 -32 C62 -32.5 57 -30 54 -26.5 L57.5 -26 C61 -28.5 66 -27 65 -16 Z" fill={INK} />
        <rect x={63} y={-19.5} width={20} height={5} rx={2.5} fill={INK} />
        <circle cx={53.5} cy={-25} r={3.4} fill={INK} />

        <path
          d="M10 6 C8 22 14 34 32 36 L96 36 C108 36 114 30 116 20 C117 14 121 10 126 11 C131 12 131 18 127 20 C124 21 122 19 123 17 C119 18 119 24 118 28 C115 40 106 44 96 44 L30 44 C12 44 2 30 4 12 C4 6 8 4 10 6 Z"
          fill={INK}
        />
        <path d="M34 44 V52 M92 44 V52" stroke={INK} strokeWidth={2.4} />
        <path d="M14 52 H110 C122 52 128 46 126 38" stroke={INK} strokeWidth={2.6} fill="none" strokeLinecap="round" />
      </g>
    </svg>
  );
}
