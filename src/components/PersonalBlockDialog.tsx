import { useEffect, useRef, useState } from 'react';
import { Alert, App, Button, Input, Modal, Pagination, Spin } from 'antd';
import { Search, UserRoundCheck, UsersRound } from 'lucide-react';
import { catalogSocialApi, type PersonallyBlockedUser } from '../services/catalogSocialApi';
import type { Language } from '../types/auth';
import type { ProductComment } from '../types/catalog';
import { CommentIdentityPreview } from './CommentIdentityPreview';
import { PublicProfileOverlay } from './PublicProfileOverlay';
import { commentName, publicIdentity } from './commentIdentity';
import { formatOrderDateTime } from '../utils/orderStatus';
import { useCommentOverlayBack } from './useCommentOverlayBack';

export const personalBlockCopy = {
  uz: {
    block: 'Foydalanuvchini bloklash', list: 'Bloklangan foydalanuvchilar',
    confirm: 'Bu foydalanuvchining izohlari va javoblari sizga yashiriladi. Istalgan vaqtda blokdan chiqarishingiz mumkin.',
    unblock: 'Blokdan chiqarish', close: 'Yopish', cancel: 'Bekor qilish',
    empty: 'Bloklangan foydalanuvchilar yo‘q.', unnamed: 'Foydalanuvchi',
    error: 'Amal bajarilmadi. Qayta urinib ko‘ring.',
  },
  ru: {
    block: 'Заблокировать пользователя', list: 'Заблокированные пользователи',
    confirm: 'Комментарии и ответы этого пользователя будут скрыты для вас. Вы можете разблокировать его в любое время.',
    unblock: 'Разблокировать', close: 'Закрыть', cancel: 'Отмена',
    empty: 'Заблокированных пользователей нет.', unnamed: 'Пользователь',
    error: 'Не удалось выполнить действие. Попробуйте снова.',
  },
};

function BlockedIdentity({ user, language, accessToken, onOpen }: {
  user: PersonallyBlockedUser;
  language: Language;
  accessToken?: string | null;
  onOpen?: (avatar?: string) => void;
}) {
  const [avatar, setAvatar] = useState<string>();
  useEffect(() => {
    if (!user.hasAvatar || !accessToken) return;
    const controller = new AbortController();
    let url: string | undefined;
    void catalogSocialApi.blockedAvatar(user.id, language, accessToken, controller.signal).then((blob) => {
      if (!blob || controller.signal.aborted) return;
      url = URL.createObjectURL(blob);
      setAvatar(url);
    }).catch(() => {});
    return () => {
      controller.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [user.hasAvatar, user.id, language, accessToken]);
  const name = blockedName(user, language);
  const username = publicIdentity(user.username);
  const identity = <CommentIdentityPreview language={language} name={name} avatarUrl={avatar}
    detail={username ? '@' + username : undefined} />;
  return onOpen ? (
    <button type="button" onClick={() => onOpen(avatar)}
      className="w-full rounded-md text-left hover:text-green-800 focus-visible:outline-2 focus-visible:outline-green-700">
      {identity}
    </button>
  ) : identity;
}

function blockedName(user: PersonallyBlockedUser, language: Language) {
  return commentName([publicIdentity(user.firstName), publicIdentity(user.lastName)].filter(Boolean).join(' ')
    || user.username, language);
}

export function PersonalBlockDialog({ language, commentId, target, accessToken, embedded = false, getBlockedUsers, changeBlock, onClose }: {
  language: Language;
  commentId?: string;
  target?: ProductComment;
  accessToken?: string | null;
  embedded?: boolean;
  getBlockedUsers: () => Promise<PersonallyBlockedUser[]>;
  changeBlock: (id: string, action: 'block' | 'unblock') => Promise<void>;
  onClose: () => void;
}) {
  const copy = personalBlockCopy[language];
  const { message } = App.useApp();
  const extra = language === 'ru' ? {
    search: 'Поиск по имени', noMatch: 'Подходящие пользователи не найдены.',
    blocked: 'Пользователь заблокирован.', unblocked: 'Пользователь разблокирован.',
    unblockConfirm: 'Комментарии снова будут видны, и на них можно будет отвечать.',
    restriction: 'Вы не сможете отвечать на комментарии друг друга.',
  } : {
    search: 'Ism bo‘yicha qidirish', noMatch: 'Mos foydalanuvchi topilmadi.',
    blocked: 'Foydalanuvchi bloklandi.', unblocked: 'Foydalanuvchi blokdan chiqarildi.',
    unblockConfirm: 'Izohlar yana ko‘rinadi va ularga javob yozish mumkin bo‘ladi.',
    restriction: 'Siz bir-biringizning izohlaringizga javob yoza olmaysiz.',
  };
  const [users, setUsers] = useState<PersonallyBlockedUser[] | null>(null);
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [unblockTarget, setUnblockTarget] = useState<PersonallyBlockedUser | null>(null);
  const [profileTarget, setProfileTarget] = useState<{ user: PersonallyBlockedUser; avatar?: string } | null>(null);
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const pending = useRef(false);
  const visible = users?.filter((user) =>
    [blockedName(user, language), publicIdentity(user.username)].join(' ').toLocaleLowerCase()
      .includes(query.trim().toLocaleLowerCase())) ?? [];
  const currentPage = Math.min(page, Math.max(1, Math.ceil(visible.length / 6)));

  function dismiss() {
    if (pending.current) return;
    if (unblockTarget) setUnblockTarget(null);
    else onClose();
  }
  useCommentOverlayBack(!embedded || Boolean(unblockTarget), dismiss);

  useEffect(() => {
    if (commentId) return;
    let active = true;
    void getBlockedUsers().then(
      (result) => { if (active) setUsers(result); },
      () => { if (active) setError(true); },
    );
    return () => { active = false; };
  }, [commentId, getBlockedUsers]);

  async function change(id: string, action: 'block' | 'unblock') {
    if (pending.current) return;
    pending.current = true;
    setBusy(id);
    setError(false);
    try {
      await changeBlock(id, action);
      void message.success(action === 'block' ? extra.blocked : extra.unblocked);
      if (action === 'block') onClose();
      else {
        setUsers((current) => current?.filter((user) => user.id !== id) ?? null);
        setUnblockTarget(null);
      }
    } catch {
      setError(true);
    } finally {
      pending.current = false;
      setBusy(null);
    }
  }

  const content = (
      <div className={embedded && !unblockTarget ? "space-y-3" : "max-h-[58dvh] space-y-3 overflow-y-auto px-1 py-3"}>
        {commentId && <>
          <CommentIdentityPreview language={language} name={target?.authorUsername} avatarUrl={target?.authorAvatarUrl} />
          <p className="text-slate-700">{copy.confirm} {extra.restriction}</p>
        </>}
        {unblockTarget && <>
          <BlockedIdentity language={language} user={unblockTarget} accessToken={accessToken} />
          <p className="text-slate-700">{extra.unblockConfirm}</p>
        </>}
        {!commentId && !users && !error && <Spin />}
        {!commentId && users?.length === 0 && <div className="grid justify-items-center gap-2 py-6 text-slate-600"><UsersRound size={30} />{copy.empty}</div>}
        {!commentId && !unblockTarget && users && users.length > 0 && (<>
          <Input allowClear prefix={<Search size={17} aria-hidden />} aria-label={extra.search} placeholder={extra.search} value={query}
            onChange={(event) => { setQuery(event.target.value); setPage(1); }} />
          {!visible.length && <p className="text-sm text-slate-600">{extra.noMatch}</p>}
          <ul className="divide-y divide-slate-200">
            {visible.slice((currentPage - 1) * 6, currentPage * 6).map((user) => (
              <li key={user.id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 py-3">
                <div className="min-w-0 grow basis-36">
                  <BlockedIdentity language={language} user={user} accessToken={accessToken}
                    onOpen={(avatar) => setProfileTarget({ user, avatar })} />
                  <p className="ml-10 mt-1 text-xs text-slate-500">
                    {user.blockedAt ? <time dateTime={user.blockedAt}>{formatOrderDateTime(user.blockedAt, language)}</time>
                      : language === 'ru' ? 'Дата блокировки не записана' : 'Bloklangan sana qayd etilmagan'}
                  </p>
                </div>
                <Button icon={<UserRoundCheck size={16} />} onClick={() => setUnblockTarget(user)}>{copy.unblock}</Button>
              </li>
            ))}
          </ul>
          {visible.length > 6 && <Pagination size="small" current={currentPage} pageSize={6} total={visible.length}
            showSizeChanger={false} onChange={setPage} />}
        </>)}
        {error && <Alert showIcon type="error" title={copy.error} />}
      </div>
  );
  if (embedded && !unblockTarget) return (
    <>
      {content}
      {profileTarget && <PublicProfileOverlay language={language}
        name={blockedName(profileTarget.user, language)} username={profileTarget.user.username}
        avatarUrl={profileTarget.avatar} onClose={() => setProfileTarget(null)}
        block={{ at: profileTarget.user.blockedAt, onUnblock: () => {
          setUnblockTarget(profileTarget.user);
          setProfileTarget(null);
        } }} />}
    </>
  );

  return (
    <Modal
      open centered width={480} zIndex={1350} keyboard={false}
      title={commentId ? copy.block : unblockTarget ? copy.unblock : copy.list}
      onCancel={dismiss}
      onOk={() => {
        if (commentId) void change(commentId, 'block');
        else if (unblockTarget) void change(unblockTarget.id, 'unblock');
      }}
      okText={commentId ? copy.block : copy.unblock}
      okButtonProps={{ danger: Boolean(commentId) }}
      cancelText={commentId || unblockTarget ? copy.cancel : copy.close}
      confirmLoading={Boolean(busy)}
      footer={commentId || unblockTarget ? undefined : (
        <Button onClick={onClose} disabled={Boolean(busy)}>{copy.close}</Button>
      )}
    >
      {content}
    </Modal>
  );
}
