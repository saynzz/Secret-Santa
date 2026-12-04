import { Gift, Mail, SendHorizontal, VenetianMask } from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Navigate, useParams } from 'react-router-dom';
import { api } from '../api/endpoints';
import type { ChatSide } from '../api/types';
import { BackLink, ErrorText, Loading } from '../components/ui';

export function ChatPage() {
  const { t } = useTranslation();
  const { id = '', side } = useParams();
  const qc = useQueryClient();
  const [text, setText] = useState('');
  const bottom = useRef<HTMLDivElement>(null);
  const valid = side === 'recipient' || side === 'santa';
  const s = side as ChatSide;

  const { data, isLoading, error } = useQuery({
    queryKey: ['chat', id, s],
    queryFn: () => api.chat.list(id, s),
    enabled: valid,
  });
  const { data: recipient } = useQuery({
    queryKey: ['recipient', id],
    queryFn: () => api.gifts.recipient(id),
    enabled: s === 'recipient',
  });
  const send = useMutation({
    mutationFn: () => api.chat.send(id, s, text),
    onSuccess: () => {
      setText('');
      qc.invalidateQueries({ queryKey: ['chat', id, s] });
    },
  });

  useEffect(() => {
    bottom.current?.scrollIntoView({ behavior: 'smooth' });
    if (data?.messages.some((m) => !m.mine && !m.read)) {
      api.chat.markRead(id, s).then(() => qc.invalidateQueries({ queryKey: ['group', id] }));
    }
  }, [data, id, s, qc]);

  if (!valid) return <Navigate to={`/groups/${id}`} replace />;
  if (isLoading) return <Loading />;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (text.trim()) send.mutate();
  };
  const isSanta = s === 'santa';

  return (
    <div className="flex h-[calc(100dvh-11rem)] min-h-[420px] flex-col">
      <BackLink to={`/groups/${id}`} />
      <div className="mb-3 flex items-center gap-3">
        <div className="grid size-12 shrink-0 place-items-center rounded-full border border-candle/50 text-candle" aria-hidden>
          {isSanta ? <VenetianMask size={22} /> : <Gift size={22} />}
        </div>
        <div className="min-w-0">
          <h1 className="truncate font-display text-[1.6rem] leading-tight font-semibold text-white">
            {isSanta ? t('chat.santa') : (recipient?.receiver?.name ?? (recipient?.pickupCode ? t('office.chatTitle', { code: recipient.pickupCode }) : t('chat.recipient')))}
          </h1>
          <p className="text-sm text-ice">{isSanta ? t('chat.hintSanta') : t('chat.hintRecipient')}</p>
        </div>
      </div>
      <ErrorText error={error} />

      <div className="postcard flex-1 space-y-3 overflow-y-auto rounded-[22px] p-4">
        {data?.messages.length === 0 && (
          <div className="flex h-full flex-col items-center justify-center gap-2 text-center text-ink/50">
            <Mail aria-hidden size={34} strokeWidth={1.4} className="text-[#5ccfff]" />
            <p className="max-w-[26ch]">{isSanta ? t('chat.emptySanta') : t('chat.emptyRecipient')}</p>
          </div>
        )}
        {data?.messages.map((m) => (
          <div key={m.id} className={`flex ${m.mine ? 'justify-end' : 'justify-start'}`}>
            <div
              className={`max-w-[80%] rounded-[18px] px-4 py-2.5 whitespace-pre-wrap ${
                m.mine ? 'rounded-br-md bg-gradient-to-br from-[#1f6f8f] to-[#3b3a9a] text-white shadow-[0_8px_18px_-12px_#02061a]' : 'rounded-bl-md border-l-[3px] border-lantern/70 bg-white/[.08] text-ink ring-1 ring-white/10'
              }`}
              style={{ animation: 'pop-in .3s ease-out' }}
            >
              {!m.mine && isSanta && (
                <div className="mb-0.5 flex items-center gap-1 text-xs font-bold text-lantern">
                  <VenetianMask size={13} aria-hidden /> {t('chat.santa')}
                </div>
              )}
              {m.text}
              <div className={`mt-0.5 text-right text-[11px] ${m.mine ? 'text-white/70' : 'text-ink/40'}`}>
                {new Date(m.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
              </div>
            </div>
          </div>
        ))}
        <div ref={bottom} />
      </div>

      <form onSubmit={submit} className="mt-3 flex gap-2">
        <input
          className="input"
          placeholder={t('chat.placeholder')}
          aria-label={t('chat.placeholder')}
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={2000}
        />
        <button className="btn-primary shrink-0" disabled={send.isPending || !text.trim()} aria-label={t('chat.send')}>
          <SendHorizontal size={20} aria-hidden />
        </button>
      </form>
      <ErrorText error={send.error} />
    </div>
  );
}
