import { Download, QrCode, X } from 'lucide-react';
import QRCode from 'qrcode';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';

const QR_COLORS = { dark: '#050a1c', light: '#ffffff' };

export function InviteQrButton({ link, code, groupName }: { link: string; code: string; groupName: string }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="btn-secondary" onClick={() => setOpen(true)} aria-haspopup="dialog">
        <QrCode size={16} aria-hidden />
        {t('qr.button')}
      </button>
      {open && <InviteQrDialog link={link} code={code} groupName={groupName} onClose={() => setOpen(false)} />}
    </>
  );
}

function InviteQrDialog({ link, code, groupName, onClose }: { link: string; code: string; groupName: string; onClose: () => void }) {
  const { t } = useTranslation();
  const [svg, setSvg] = useState('');
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    let alive = true;
    QRCode.toString(link, { type: 'svg', margin: 1, errorCorrectionLevel: 'M', color: QR_COLORS }).then((s) => alive && setSvg(s));
    return () => {
      alive = false;
    };
  }, [link]);

  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);

  const download = async () => {
    const url = await QRCode.toDataURL(link, { width: 1024, margin: 2, errorCorrectionLevel: 'M', color: QR_COLORS });
    const a = document.createElement('a');
    a.href = url;
    a.download = `santa-invite-${code}.png`;
    a.click();
  };

  return createPortal(
    <div className="fixed inset-0 z-50 grid place-items-center bg-night/80 p-4 backdrop-blur-sm" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="qr-title"
        className="tag w-full max-w-sm text-center"
        style={{ animation: 'pop-in .35s ease-out' }}
        onClick={(e) => e.stopPropagation()}
      >
        <button ref={closeRef} onClick={onClose} aria-label={t('common.close')} className="absolute top-3 right-3 grid size-9 place-items-center rounded-full text-ink/60 transition hover:bg-white/10 hover:text-white">
          <X size={18} />
        </button>
        <h2 id="qr-title" className="font-display text-xl font-bold text-white">
          {groupName}
        </h2>
        <p className="mt-1 text-sm text-ink/65">{t('qr.hint')}</p>
        <div className="mx-auto mt-5 w-full max-w-[260px] rounded-[22px] bg-white p-3 shadow-[0_0_0_4px_rgb(92_207_255_/_0.25),0_0_60px_-10px_#46e6c0]">
          {svg ? (
            <div className="aspect-square [&>svg]:size-full" role="img" aria-label={t('qr.alt', { code })} dangerouslySetInnerHTML={{ __html: svg }} />
          ) : (
            <div className="aspect-square animate-pulse rounded-xl bg-night/10" />
          )}
        </div>
        <p className="mt-4 font-sans text-[1.6rem] font-extrabold tracking-[.22em] text-white tabular-nums">{code}</p>
        <p className="mt-1 text-xs break-all text-ink/50">{link}</p>
        <button className="btn-primary mt-5 w-full" onClick={download}>
          <Download size={17} aria-hidden />
          {t('qr.download')}
        </button>
      </div>
    </div>,
    document.body,
  );
}
