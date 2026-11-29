import { useEffect, useState } from 'react';
import { Avatar, Button, Drawer, Modal } from 'antd';
import { CalendarClock, Maximize2, ShieldBan, UserRoundCheck, X } from 'lucide-react';
import type { Language } from '../types/auth';
import { formatOrderDateTime } from '../utils/orderStatus';
import { commentInitials, commentName, publicIdentity } from './commentIdentity';
import { useCommentOverlayBack } from './useCommentOverlayBack';

const mediaQuery = '(max-width: 639px)';

export function PublicProfileOverlay({ language, name, username, avatarUrl, block, onClose }: {
  language: Language;
  name?: string | null;
  username?: string | null;
  avatarUrl?: string | null;
  block?: { at?: string | null; onUnblock: () => void };
  onClose: () => void;
}) {
  const ru = language === 'ru';
  const title = ru ? 'Профиль' : 'Profil';
  const closeLabel = ru ? 'Закрыть' : 'Yopish';
  const photoLabel = ru ? 'Открыть фото полностью' : 'Rasmni to‘liq ekranda ochish';
  const displayName = commentName(name || username, language);
  const handle = publicIdentity(username);
  const [mobile, setMobile] = useState(() => window.matchMedia(mediaQuery).matches);
  const [photo, setPhoto] = useState(false);
  const [failedImage, setFailedImage] = useState<string | null>(null);
  const image = avatarUrl && avatarUrl !== failedImage ? avatarUrl : undefined;
  useCommentOverlayBack(true, () => photo ? setPhoto(false) : onClose());

  useEffect(() => {
    const media = window.matchMedia(mediaQuery);
    const sync = () => setMobile(media.matches);
    media.addEventListener('change', sync);
    return () => media.removeEventListener('change', sync);
  }, []);

  const avatar = <Avatar size={96} src={image} onError={() => {
    setFailedImage(image ?? null);
    return true;
  }} className="!bg-green-100 !text-3xl !font-semibold !text-green-800">{commentInitials(displayName)}</Avatar>;
  const content = (
    <div className="space-y-5 bg-white pb-[env(safe-area-inset-bottom)] text-slate-900">
      <div className="flex flex-col items-center gap-3 text-center">
        {image ? (
          <button type="button" aria-label={photoLabel} onClick={() => setPhoto(true)}
            className="relative rounded-full focus-visible:outline-2 focus-visible:outline-green-700">
            {avatar}
            <span className="absolute bottom-0 right-0 rounded-full bg-white p-1.5 text-green-800 shadow">
              <Maximize2 size={14} aria-hidden />
            </span>
          </button>
        ) : avatar}
        <div className="min-w-0 max-w-full [overflow-wrap:anywhere]">
          <h2 className="text-xl font-semibold">{displayName}</h2>
          {handle && <p className="text-sm text-slate-600">@{handle}</p>}
        </div>
      </div>
      {block && (
        <div className="space-y-3 rounded-xl bg-slate-50 p-4">
          <p className="flex items-center gap-2 text-sm font-semibold text-red-700">
            <ShieldBan size={17} aria-hidden />{ru ? 'Заблокирован' : 'Bloklangan'}
          </p>
          <p className="flex items-center gap-2 text-sm text-slate-600">
            <CalendarClock size={17} aria-hidden className="shrink-0" />
            {block.at ? <time dateTime={block.at}>{formatOrderDateTime(block.at, language)}</time>
              : ru ? 'Дата блокировки не записана' : 'Bloklangan sana qayd etilmagan'}
          </p>
          <Button block icon={<UserRoundCheck size={17} />} onClick={block.onUnblock}>
            {ru ? 'Разблокировать' : 'Blokdan chiqarish'}
          </Button>
        </div>
      )}
    </div>
  );

  return (
    <>
      {mobile ? (
        <Drawer open keyboard={false} onClose={onClose} title={title} placement="bottom"
          height="auto" zIndex={1360}>
          <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-slate-300" aria-hidden />
          {content}
        </Drawer>
      ) : (
        <Modal open centered keyboard={false} onCancel={onClose} footer={null} title={title} width={420} zIndex={1360}>
          {content}
        </Modal>
      )}
      {photo && image && (
        <Modal open keyboard={false} onCancel={() => setPhoto(false)} footer={null} closable={false}
          width="100vw" zIndex={1370} aria-label={photoLabel}
          styles={{ wrapper: { inset: 0, overflow: 'hidden' }, container: { padding: 0, borderRadius: 0 } }}
          style={{ top: 0, margin: 0, maxWidth: '100vw', paddingBottom: 0 }}>
          <div className="relative grid h-dvh w-screen place-items-center bg-black">
            <button type="button" autoFocus aria-label={closeLabel} onClick={() => setPhoto(false)}
              className="absolute right-4 top-[max(1rem,env(safe-area-inset-top))] rounded-full bg-slate-800 p-2 text-white">
              <X size={22} />
            </button>
            <img src={image} alt={displayName} className="max-h-dvh max-w-full object-contain" />
          </div>
        </Modal>
      )}
    </>
  );
}
