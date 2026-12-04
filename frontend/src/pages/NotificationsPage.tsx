import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { api } from '../api/endpoints';
import type { AppNotification } from '../api/types';
import { Loading } from '../components/ui';
import { formatDate } from '../lib/format';

const linkFor = (n: AppNotification) => {
  const base = `/groups/${n.groupId}`;
  switch (n.type) {
    case 'chat_from_santa': return `${base}/chat/santa`;
    case 'chat_from_recipient': return `${base}/chat/recipient`;
    case 'draw_done':
    case 'exchange_soon':
    case 'thanks_received': return `${base}/recipient`;
    case 'revealed': return `${base}/reveal`;
    case 'delivery_requested':
    case 'shipment_sent':
    case 'shipment_delivered':
    case 'shipment_cancelled': return `${base}/delivery`;
    case 'shipment_delivered_giver': return `${base}/recipient`;
    default: return base;
  }
};

export function NotificationsPage() {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({ queryKey: ['notifications'], queryFn: api.notifications.list });
  const readAll = useMutation({
    mutationFn: api.notifications.readAll,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['notifications'] }),
  });

  if (isLoading) return <Loading />;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <h1 className="page-title">{t('notifications.title')}</h1>
        {!!data?.unread && <button className="btn-ghost min-h-9 px-3 text-sm" onClick={() => readAll.mutate()}>{t('notifications.readAll')}</button>}
      </div>
      {data?.items.length === 0 && <p className="py-10 text-center text-ice">{t('notifications.empty')}</p>}
      {data?.items.map((n) => (
        <Link
          key={n.id}
          to={linkFor(n)}
          onClick={() => !n.read && api.notifications.read(n.id).then(() => qc.invalidateQueries({ queryKey: ['notifications'] }))}
          className={`relative block rounded-[22px] p-4 transition ${n.read ? 'bg-white/10 text-ice' : 'bg-frost text-ink shadow-[0_18px_40px_-18px_#02061a]'}`}
        >
          {!n.read && <span aria-hidden className="absolute top-4 right-4 size-2.5 rounded-full bg-lantern" />}
          <p className="pr-5 font-semibold">{t(`notifications.${n.type}`, n.data)}</p>
          <p className={`mt-1 text-xs ${n.read ? 'text-ice/70' : 'text-ink/45'}`}>{formatDate(n.createdAt)}</p>
        </Link>
      ))}
    </div>
  );
}
