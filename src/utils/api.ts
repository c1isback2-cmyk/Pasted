import { PasteComment, PasteItem, UserProfile } from '../types';

export interface AuthUser {
  id: number;
  username: string;
  rank: UserProfile['rank'];
  bio: string;
  avatarUrl?: string;
  pastesCount: number;
  commentsCount: number;
  joinedDate: string;
}

async function request<T>(
  url: string,
  options: RequestInit = {},
  token?: string | null
): Promise<T> {
  const headers: Record<string, string> = {
    ...(options.headers as Record<string, string>),
  };
  if (options.body && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(url, { cache: 'no-store', ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const message =
      typeof data?.error === 'string' ? data.error : `Request failed (${res.status})`;
    throw new Error(message);
  }
  return data as T;
}

export const api = {
  getHealth: () => request<{ ok: boolean; storage: 'kv' | 'tmp' | 'file' }>('/api/health'),

  getPastes: () => request<{ pastes: PasteItem[] }>('/api/pastes'),

  createPaste: (
    payload: {
      title: string;
      content: string;
      mimeType: string;
      isPinned: boolean;
      pinColor?: 'orange' | 'blue' | 'purple' | 'gold' | 'red';
    },
    token?: string | null
  ) =>
    request<{ paste: PasteItem }>(
      '/api/pastes',
      { method: 'POST', body: JSON.stringify(payload) },
      token
    ),

  incrementView: (pasteId: string) =>
    request<{ views: number }>(`/api/pastes/${encodeURIComponent(pasteId)}/view`, {
      method: 'POST',
    }),

  deletePaste: (pasteId: string, token: string) =>
    request<{ ok: boolean }>(
      `/api/pastes/${encodeURIComponent(pasteId)}`,
      { method: 'DELETE' },
      token
    ),

  addComment: (pasteId: string, text: string, token: string) =>
    request<{ comment: PasteComment; paste: PasteItem }>(
      `/api/pastes/${encodeURIComponent(pasteId)}/comments`,
      { method: 'POST', body: JSON.stringify({ text }) },
      token
    ),

  deleteComment: (pasteId: string, commentId: string, token: string) =>
    request<{ paste: PasteItem }>(
      `/api/pastes/${encodeURIComponent(pasteId)}/comments/${encodeURIComponent(commentId)}`,
      { method: 'DELETE' },
      token
    ),

  reportPaste: (
    pasteId: string,
    payload: { reason: string; details: string },
    token?: string | null
  ) =>
    request<{ ok: boolean; reportId: string }>(
      `/api/pastes/${encodeURIComponent(pasteId)}/report`,
      { method: 'POST', body: JSON.stringify(payload) },
      token
    ),

  getUsers: () => request<{ users: UserProfile[] }>('/api/users'),

  register: (username: string, password: string) =>
    request<{ token: string; user: AuthUser }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    }),

  login: (username: string, password: string) =>
    request<{ token: string; user: AuthUser }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    }),

  logout: (token: string) =>
    request<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }, token),

  updateBio: (bio: string, token: string) =>
    request<{ user: AuthUser }>(
      '/api/users/me/bio',
      { method: 'PATCH', body: JSON.stringify({ bio }) },
      token
    ),

  updateAvatar: (avatarUrl: string, token: string) =>
    request<{ user: AuthUser }>(
      '/api/users/me/avatar',
      { method: 'PATCH', body: JSON.stringify({ avatarUrl }) },
      token
    ),

  upgradeTier: (tier: string, token: string) =>
    request<{ user: AuthUser }>(
      '/api/users/me/upgrade',
      { method: 'POST', body: JSON.stringify({ tier }) },
      token
    ),
};
