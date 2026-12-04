import { Gift, Shuffle, Users, Wallet } from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '../api/endpoints';
import { Avatar, Chip, ErrorText, GiftBox, Loading } from '../components/ui';
import { flySanta } from '../lib/effects';
import { formatDate, formatMoney } from '../lib/format';

export function JoinPage() {
  const { t } = useTranslation();
  const { code = '' } = useParams();
  const nav = useNavigate();
  const qc = useQueryClient();
  const { data, isLoading, error } = useQuery({ queryKey: ['invite', code], queryFn: () => api.invites.preview(code) });
  const join = useMutation({
    mutationFn: () => api.invites.join(code),
    onSuccess: ({ groupId }) => {
      qc.invalidateQueries({ queryKey: ['groups'] });
      flySanta();
      nav(`/groups/${groupId}/wishlist`);
    },
  });

  if (isLoading) return <Loading />;
  if (error || !data) return <ErrorText error={error} />;

  return (
    <div className="flex flex-col items-center gap-6 pt-4 text-center">
      <div className="animate-float">
        <GiftBox size={110} />
      </div>
      <div>
        <p className="text-ice">{t('join.title')}</p>
        <h1 className="mt-1 font-display text-[2.6rem] leading-[1.05] font-semibold text-white">{data.name}</h1>
      </div>
      <section className="tag w-full space-y-4">
        <div className="flex items-center justify-center gap-2 text-sm font-semibold text-ink/70">
          <Avatar user={data.organizer} size={32} /> {t('join.invitedBy', { name: data.organizer.name })}
        </div>
        <div className="flex flex-wrap justify-center gap-2">
          <Chip icon={<Wallet size={15} />}>{formatMoney(data.budget, data.currency)}</Chip>
          <Chip icon={<Users size={15} />}>{t('groups.members', { count: data.membersCount })}</Chip>
          <Chip icon={<Shuffle size={15} />}>{formatDate(data.drawAt)}</Chip>
          <Chip icon={<Gift size={15} />}>{formatDate(data.exchangeAt)}</Chip>
        </div>
        <ErrorText error={join.error} />
        {data.alreadyMember ? (
          <Link to={`/groups/${data.groupId}`} className="btn-primary w-full">{t('join.open')}</Link>
        ) : data.status !== 'OPEN' ? (
          <p className="text-ink/60">{t('join.closed')}</p>
        ) : (
          <button className="btn-primary w-full text-base" onClick={() => join.mutate()} disabled={join.isPending}>{t('join.join')}</button>
        )}
      </section>
    </div>
  );
}
