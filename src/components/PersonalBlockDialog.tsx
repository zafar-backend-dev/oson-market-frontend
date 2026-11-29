import { useEffect, useRef, useState } from 'react';
import { Alert, Button, Modal, Spin } from 'antd';
import type { PersonallyBlockedUser } from '../services/catalogSocialApi';
import type { Language } from '../types/auth';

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

export function PersonalBlockDialog({ language, commentId, getBlockedUsers, changeBlock, onClose }: {
  language: Language;
  commentId?: string;
  getBlockedUsers: () => Promise<PersonallyBlockedUser[]>;
  changeBlock: (id: string, action: 'block' | 'unblock') => Promise<void>;
  onClose: () => void;
}) {
  const copy = personalBlockCopy[language];
  const [users, setUsers] = useState<PersonallyBlockedUser[] | null>(null);
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const pending = useRef(false);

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
      if (action === 'block') onClose();
      else setUsers((current) => current?.filter((user) => user.id !== id) ?? null);
    } catch {
      setError(true);
    } finally {
      pending.current = false;
      setBusy(null);
    }
  }

  return (
    <Modal
      open centered width={440}
      title={commentId ? copy.block : copy.list}
      onCancel={() => { if (!pending.current) onClose(); }}
      onOk={() => { if (commentId) void change(commentId, 'block'); }}
      okText={copy.block}
      cancelText={commentId ? copy.cancel : copy.close}
      confirmLoading={Boolean(busy)}
      footer={commentId ? undefined : (
        <Button onClick={onClose} disabled={Boolean(busy)}>{copy.close}</Button>
      )}
    >
      <div className="space-y-3 py-3">
        {commentId && <p>{copy.confirm}</p>}
        {!commentId && !users && !error && <Spin />}
        {!commentId && users?.length === 0 && <p>{copy.empty}</p>}
        {!commentId && users && users.length > 0 && (
          <ul className="max-h-[50vh] space-y-2 overflow-y-auto">
            {users.map((user) => (
              <li key={user.id} className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 p-2">
                <span className="min-w-0 break-words">{user.username || copy.unnamed}</span>
                <Button loading={busy === user.id} disabled={busy !== null && busy !== user.id}
                  onClick={() => void change(user.id, 'unblock')}>{copy.unblock}</Button>
              </li>
            ))}
          </ul>
        )}
        {error && <Alert showIcon type="error" title={copy.error} />}
      </div>
    </Modal>
  );
}
