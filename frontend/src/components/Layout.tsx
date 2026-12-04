import { useQuery } from '@tanstack/react-query';
import { Bell, Home, Plus, Ticket, User } from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, NavLink, Outlet, useMatch } from 'react-router-dom';
import { api } from '../api/endpoints';
import { useAuth } from '../lib/auth';
import { Aurora } from './festive/Aurora';
import { Snowfall } from './festive/Snowfall';
import { WinterScene } from './festive/WinterScene';
import { Avatar, NorthStar } from './ui';

export function Layout() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { data: notif } = useQuery({ queryKey: ['notifications'], queryFn: api.notifications.list });
  const home = useMatch('/');
  const group = useMatch('/groups/:id');
  const wide = Boolean(home || (group && group.params.id !== 'new'));
  const width = wide ? 'max-w-5xl' : 'max-w-xl';
  const unread = notif?.unread ?? 0;

  return (
    <div className="relative flex min-h-dvh flex-col">
      <Aurora />
      <Snowfall />
      <header className="relative z-20">
        <div className="mx-auto flex w-full max-w-5xl items-center gap-2 px-5 pt-6 md:pt-8">
          <Link to="/" className="flex items-center gap-2.5 text-white">
            <LogoStar />
            <span className="font-display text-[1.2rem] leading-none font-bold whitespace-nowrap sm:text-[1.35rem]">{t('app.title')}</span>
          </Link>
          <nav className="ml-6 hidden items-center gap-1 md:flex" aria-label={t('nav.groups')}>
            <NavLink to="/" end className={({ isActive }) => `nav-pill ${isActive ? 'active' : ''}`}>
              {t('nav.groups')}
            </NavLink>
            <NavLink to="/notifications" className={({ isActive }) => `nav-pill ${isActive ? 'active' : ''}`}>
              {t('nav.notifications')}
              {unread > 0 && <Badge n={unread} />}
            </NavLink>
          </nav>
          <div className="ml-auto flex items-center gap-3">
            <Link to="/groups/new" className="btn-primary hidden min-h-10 px-4 text-sm whitespace-nowrap md:inline-flex">
              <Plus size={17} aria-hidden />
              {t('groups.create')}
            </Link>
            <NavLink to="/profile" aria-label={t('nav.profile')} className="hidden rounded-full ring-1 ring-sky/40 transition hover:ring-sky md:block">
              {user && <Avatar user={user} size={40} />}
            </NavLink>
          </div>
        </div>
      </header>
      <main className={`relative z-10 mx-auto w-full flex-1 ${width} px-5 pt-6 pb-10`}>
        <Outlet />
      </main>
      <WinterScene className="-mt-6 mb-[calc(5.25rem+env(safe-area-inset-bottom))] md:mb-0" />
      <BottomNav unread={unread} />
    </div>
  );
}

function BottomNav({ unread }: { unread: number }) {
  const { t } = useTranslation();
  const { user } = useAuth();
  return (
    <nav
      aria-label={t('nav.groups')}
      className="fixed inset-x-0 bottom-0 z-30 px-3 pb-[max(env(safe-area-inset-bottom),10px)] md:hidden"
    >
      <div className="glass mx-auto grid max-w-md grid-cols-5 items-end rounded-[26px] px-1 pt-1.5 pb-1.5">
        <Tab to="/" end icon={<Home size={21} />} label={t('nav.groups')} />
        <Tab to="/notifications" icon={<Bell size={21} />} label={t('nav.inbox')} badge={unread} />
        <Link
          to="/groups/new"
          aria-label={t('groups.create')}
          className="mx-auto -mt-7 grid size-[58px] place-items-center rounded-full text-[#04112a] shadow-[0_10px_30px_-8px_#46e6c0] ring-4 ring-night transition active:scale-95"
          style={{ background: 'linear-gradient(135deg, #46e6c0, #5ccfff 55%, #9d7dff)' }}
        >
          <Plus size={28} strokeWidth={2.6} aria-hidden />
        </Link>
        <Tab to="/?join=1" icon={<Ticket size={21} />} label={t('groups.joinByCode')} />
        <Tab
          to="/profile"
          icon={user ? <Avatar user={user} size={24} /> : <User size={21} />}
          label={t('nav.profile')}
        />
      </div>
    </nav>
  );
}

function Tab({ to, icon, label, badge, end }: { to: string; icon: ReactNode; label: string; badge?: number; end?: boolean }) {
  return (
    <NavLink
      to={to}
      end={end}
      className={({ isActive }) =>
        `relative flex flex-col items-center gap-1 rounded-2xl py-1.5 text-[10.5px] font-semibold transition ${
          isActive && !to.includes('?') ? 'text-white' : 'text-ice/70'
        }`
      }
    >
      {({ isActive }) => (
        <>
          <span className={`relative grid h-7 place-items-center ${isActive && !to.includes('?') ? 'text-candle drop-shadow-[0_0_8px_#46e6c0]' : ''}`}>
            {icon}
            {!!badge && (
              <span className="absolute -top-1 -right-2.5">
                <Badge n={badge} />
              </span>
            )}
          </span>
          <span className="max-w-full truncate px-0.5">{label}</span>
        </>
      )}
    </NavLink>
  );
}

function Badge({ n }: { n: number }) {
  return (
    <span className="grid h-[18px] min-w-[18px] place-items-center rounded-full bg-lantern px-1 text-[10.5px] leading-none font-bold text-white ring-2 ring-night">
      {n > 99 ? '99+' : n}
    </span>
  );
}

export function LogoStar({ size = 30 }: { size?: number }) {
  return <NorthStar size={size} />;
}
