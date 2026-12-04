import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Link, NavLink, Outlet } from 'react-router-dom';
import { api } from '../api/endpoints';
import { useAuth } from '../lib/auth';
import { Garland } from './festive/Garland';
import { SantaSleigh } from './festive/SantaSleigh';
import { Moon, Mountains } from './festive/Sky';
import { Snowfall } from './festive/Snowfall';
import { Avatar, NorthStar } from './ui';

export function Layout() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { data: notif } = useQuery({ queryKey: ['notifications'], queryFn: api.notifications.list });

  return (
    <div className="relative min-h-dvh">
      <Snowfall />
      <header className="relative overflow-hidden">
        <Garland className="absolute inset-x-0 top-0 z-[6]" />
        <SantaSleigh top={104} scale={0.5} />
        <div className="relative z-10 mx-auto flex max-w-xl items-center gap-3 px-5 pt-14">
          <Link to="/" className="mr-auto flex items-center gap-2.5 text-white">
            <LogoStar />
            <span className="font-display text-[1.45rem] leading-none font-semibold">{t('app.title')}</span>
          </Link>
          <NavLink
            to="/notifications"
            aria-label={t('nav.notifications')}
            className="relative grid size-11 place-items-center rounded-full border border-white/15 text-white/90 transition hover:border-candle/60 hover:text-candle-light"
          >
            <BellIcon />
            {!!notif?.unread && (
              <span className="absolute -top-0.5 -right-0.5 grid h-5 min-w-5 place-items-center rounded-full bg-candle px-1 text-[11px] font-bold text-ink ring-2 ring-night">
                {notif.unread}
              </span>
            )}
          </NavLink>
          <NavLink to="/profile" aria-label={t('nav.profile')} className="rounded-full ring-1 ring-candle/40 transition hover:ring-candle">
            {user && <Avatar user={user} size={40} />}
          </NavLink>
        </div>
        <div className="relative mx-auto h-14 max-w-xl">
          <Moon size={84} className="absolute top-2 right-10" />
        </div>
        <Mountains className="relative -mt-8 h-14" />
      </header>
      <main className="relative z-10 mx-auto max-w-xl px-5 pt-2 pb-16">
        <Outlet />
      </main>
    </div>
  );
}

export function LogoStar({ size = 30 }: { size?: number }) {
  return <NorthStar size={size} />;
}

function BellIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
      <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
    </svg>
  );
}
