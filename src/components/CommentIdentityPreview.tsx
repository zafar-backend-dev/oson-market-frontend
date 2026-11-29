import { Avatar } from 'antd';
import { API_BASE_URL } from '../constants';
import type { Language } from '../types/auth';
import { commentInitials, commentName } from './commentIdentity';

export function CommentIdentityPreview({ language, name, avatarUrl, detail }: {
  language: Language;
  name?: string | null;
  avatarUrl?: string | null;
  detail?: string;
}) {
  const label = commentName(name, language);
  const image = avatarUrl?.startsWith('/api/catalog/') ? API_BASE_URL.replace(/\/+$/, '') + avatarUrl
    : avatarUrl?.startsWith('blob:') ? avatarUrl : undefined;
  return (
    <div className="flex min-w-0 items-center gap-2">
      <Avatar src={image} className="!shrink-0 !bg-green-100 !text-green-800">{commentInitials(label)}</Avatar>
      <div className="min-w-0 [overflow-wrap:anywhere]">
        <strong>{label}</strong>
        {detail && <p className="text-xs text-slate-500">{detail}</p>}
      </div>
    </div>
  );
}
