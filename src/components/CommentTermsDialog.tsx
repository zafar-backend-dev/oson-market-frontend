import { Alert, Checkbox, Modal, Spin } from 'antd';
import { useEffect, useRef, useState } from 'react';
import { API_BASE_URL } from '../constants';
import type { Language } from '../types/auth';
import { LegalMarkdown } from './LegalMarkdown';

type Revision = { id: string; version: string; contentUz: string; contentRu: string };

export function CommentTermsDialog({ language, onClose, onAccept }: {
  language: Language;
  onClose: () => void;
  onAccept: (revisionId: string) => Promise<Response>;
}) {
  const ru = language === 'ru';
  const [revision, setRevision] = useState<Revision>();
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [reload, setReload] = useState(0);
  const pending = useRef(false);
  const loadError = ru ? 'Не удалось загрузить правила.' : 'Qoidalarni yuklab bo‘lmadi.';

  useEffect(() => {
    const controller = new AbortController();
    setRevision(undefined);
    setAgreed(false);
    void fetch(API_BASE_URL + '/api/site/legal/terms', {
      signal: controller.signal, cache: 'no-store', headers: { 'Accept-Language': language },
    }).then(async (response) => {
      if (!response.ok || response.status === 204) throw new Error();
      const current: Revision = await response.json();
      if (!controller.signal.aborted) setRevision(current);
    }).catch(() => { if (!controller.signal.aborted) setError(loadError); });
    return () => controller.abort();
  }, [language, loadError, reload]);

  async function accept() {
    if (!revision || !agreed || pending.current) return;
    pending.current = true;
    setBusy(true);
    setError('');
    try {
      const response = await onAccept(revision.id);
      if (response.status === 409) {
        setError(ru ? 'Правила обновились. Ознакомьтесь с новой редакцией.' : 'Qoidalar yangilandi. Yangi tahririni o‘qing.');
        setReload((n) => n + 1);
      } else if (response.ok) {
        onClose();
      } else {
        throw new Error();
      }
    } catch {
      setError(ru ? 'Не удалось сохранить согласие.' : 'Rozilikni saqlab bo‘lmadi.');
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  return <Modal open centered width={640} title={ru ? 'Правила пользования' : 'Foydalanish qoidalari'}
    okText={ru ? 'Принять правила' : 'Qoidalarni qabul qilish'} cancelText={ru ? 'Отмена' : 'Bekor qilish'}
    onOk={() => void accept()} onCancel={() => { if (!pending.current) onClose(); }}
    okButtonProps={{ disabled: !revision || !agreed }} confirmLoading={busy}>
    {error && <Alert type="warning" title={error} />}
    {!revision && !error && <Spin />}
    {revision && <div className="space-y-3 py-3">
      <p className="text-sm text-slate-600">{ru ? 'Версия' : 'Tahrir'} {revision.version}</p>
      <div className="max-h-[45dvh] space-y-3 overflow-auto rounded-lg border border-slate-200 p-4">
        <LegalMarkdown text={ru ? revision.contentRu : revision.contentUz} />
      </div>
      <Checkbox checked={agreed} disabled={busy} onChange={(event) => setAgreed(event.target.checked)}>
        {ru ? 'Я прочитал(а) и принимаю правила пользования.' : 'Foydalanish qoidalarini o‘qidim va qabul qilaman.'}
      </Checkbox>
    </div>}
  </Modal>;
}
