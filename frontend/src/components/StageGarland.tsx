import { useTranslation } from 'react-i18next';
import type { GroupStatus } from '../api/types';
import { useFx } from '../lib/effects';
import { STAGES, splitDuration, stageOf, useNow } from '../lib/stages';

type G = { status: GroupStatus; drawAt: string; exchangeAt: string };

export function StageGarland({ g }: { g: G }) {
  const { t } = useTranslation();
  const fx = useFx();
  const now = useNow(1000);
  const info = stageOf(g, now);

  return (
    <section aria-label={t('stages.title')} className="rounded-[22px] border border-white/10 bg-white/[.04] px-4 pt-3 pb-4 backdrop-blur-sm sm:px-6">
      <ol className="relative grid grid-cols-5">
        <svg aria-hidden viewBox="0 0 500 30" preserveAspectRatio="none" className="pointer-events-none absolute inset-x-[10%] top-1 h-6 w-[80%]">
          <path d="M0 6 Q62.5 26 125 6 T250 6 T375 6 T500 6" fill="none" stroke="#5ccfff" strokeOpacity={0.5} strokeWidth={1.2} vectorEffect="non-scaling-stroke" />
        </svg>
        {STAGES.map((s, i) => {
          const done = i < info.current || (info.current === 4 && i === 4);
          const current = i === info.current && info.current !== 4;
          return (
            <li key={s} className="relative flex flex-col items-center gap-2 text-center" aria-current={current ? 'step' : undefined}>
              <span
                className={`relative mt-3 block rounded-b-full rounded-t-[45%] transition-all ${current ? 'h-6 w-[18px]' : 'h-[18px] w-[13px]'} ${
                  done || current ? 'bg-[#b4fff0]' : 'bg-white/15'
                } ${current && fx ? 'animate-twinkle' : ''}`}
                style={{
                  color: '#46e6c0',
                  boxShadow: done ? '0 0 10px #46e6c099' : current ? '0 0 18px #46e6c0' : 'none',
                }}
              >
                <span aria-hidden className="absolute -top-1.5 left-1/2 h-1.5 w-2 -translate-x-1/2 rounded-sm bg-[#3aa8d8]" />
              </span>
              <span
                className={`text-[11px] leading-tight font-semibold sm:block sm:text-xs ${current ? 'text-candle-light' : 'hidden'} ${
                  current ? '' : done ? 'sm:text-white/80' : 'sm:text-white/40'
                }`}
              >
                {t(`stages.${s}`)}
              </span>
            </li>
          );
        })}
      </ol>
      <Countdown target={info.target} label={t(`stages.${info.targetKey}`)} now={now} />
    </section>
  );
}

function Countdown({ target, label, now }: { target: Date | null; label: string; now: number }) {
  const { t } = useTranslation();
  if (!target) {
    return <p className="mt-3 text-center font-display text-xl font-semibold text-candle-light">{label}</p>;
  }
  const d = splitDuration(target.getTime() - now);
  const parts: [number, string][] = [
    [d.d, t('units.d')],
    [d.h, t('units.h')],
    [d.m, t('units.m')],
    [d.s, t('units.s')],
  ];
  return (
    <div className="mt-3 flex flex-wrap items-baseline justify-center gap-x-3 gap-y-1 text-center">
      <span className="text-sm text-ice">{label}</span>
      <span className="flex items-baseline gap-2.5 text-[1.45rem] leading-none font-bold text-white tabular-nums" role="timer" aria-live="off">
        {parts.map(([v, u], i) => (
          <span key={i}>
            {i > 0 ? String(v).padStart(2, '0') : v}
            <span className="ml-0.5 text-xs font-semibold text-ice">{u}</span>
          </span>
        ))}
      </span>
    </div>
  );
}

export function StageDots({ g }: { g: G }) {
  const { t } = useTranslation();
  const now = useNow(30000);
  const info = stageOf(g, now);
  const d = info.target ? splitDuration(info.target.getTime() - now) : null;
  const short = d ? (d.d > 0 ? `${d.d} ${t('units.d')} ${d.h} ${t('units.h')}` : `${d.h} ${t('units.h')} ${d.m} ${t('units.m')}`) : null;

  return (
    <div className="flex items-center gap-3">
      <span className="flex items-center gap-1.5" aria-hidden>
        {STAGES.map((s, i) => {
          const on = i <= info.current;
          return (
            <span
              key={s}
              className={`rounded-full ${i === info.current ? 'size-2.5' : 'size-1.5'} ${on ? 'bg-[#46e6c0]' : 'bg-ink/15'}`}
              style={i === info.current ? { boxShadow: '0 0 6px #46e6c0' } : undefined}
            />
          );
        })}
      </span>
      <span className="text-xs font-semibold text-ink/60">
        {t(`stages.${STAGES[info.current]}`)}
        {short && (
          <>
            {', '}
            <span className="text-[#5ccfff]">{t(`stages.${info.targetKey}`).toLowerCase()} {short}</span>
          </>
        )}
      </span>
    </div>
  );
}
