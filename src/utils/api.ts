import {
  ActivityAdminResponse,
  AdminBotsResponse,
  AdminCloudSummary,
  AdminOverviewStats,
  AdminUserDetails,
  AuditLogItem,
  BotSettings,
  CloudFileItem,
  CloudFileVisibility,
  CloudFolderItem,
  CloudQuotaInfo,
  ExpirationOption,
  NotificationItem,
  PasteComment,
  PasteItem,
  PasteVisibility,
  ReportItem,
  ShortLinkExpirationOption,
  ShortLinkItem,
  ShortLinkQuotaInfo,
  ShortLinkResolveResult,
  SiteAnnouncement,
  SiteLinks,
  SiteSettings,
  SiteTheme,
  SiteThemeId,
  SupportTicketItem,
  TicketCategory,
  TicketPriority,
  TicketStatus,
  UpgradeRequestItem,
  UserProfile,
  UserRank,
} from '../types';

export interface AuthUser {
  id: number;
  username: string;
  rank: UserProfile['rank'];
  bio: string;
  avatarUrl?: string;
  customColor?: string;
  isPrivate?: boolean;
  pastesCount: number;
  commentsCount: number;
  joinedDate: string;
  followersCount?: number;
  followingCount?: number;
  following?: string[];
  usernameChangesUsed?: number;
  lastUsernameChangeAt?: string;
}

export interface PasteMutationPayload {
  title?: string;
  content?: string;
  mimeType?: string;
  isPinned?: boolean;
  pinColor?: 'orange' | 'blue' | 'purple' | 'gold' | 'red';
  visibility?: PasteVisibility;
  expirationOption?: ExpirationOption;
  password?: string;
  tags?: string[];
}

async function request<T>(
  url: string,
  options: RequestInit = {},
  token?: string | null
): Promise<T> {
  const headers: Record<string, string> = {
    'X-Requested-With': 'wdnc',
    ...(options.headers as Record<string, string>),
  };
  if (options.body && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(url, {
    cache: 'no-store',
    credentials: 'same-origin',
    ...options,
    headers,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const message =
      typeof data?.error === 'string' ? data.error : `Request failed (${res.status})`;
    const err = new Error(message) as Error & {
      status?: number;
      isBanned?: boolean;
      banReason?: string;
    };
    err.status = res.status;
    if (data?.isBanned) {
      err.isBanned = true;
      err.banReason = typeof data.banReason === 'string' ? data.banReason : '';
    }
    throw err;
  }
  return data as T;
}

export const api = {
  getHealth: () => request<{ ok: boolean; storage: 'kv' | 'tmp' | 'file' }>('/api/health'),

  getMe: (token?: string | null) =>
    request<{ user: AuthUser }>('/api/auth/me', {}, token),

  getPastes: (token?: string | null) =>
    request<{ pastes: PasteItem[] }>('/api/pastes', {}, token),

  getPaste: (pasteId: string, token?: string | null) =>
    request<{ paste: PasteItem }>(`/api/pastes/${encodeURIComponent(pasteId)}`, {}, token),

  createPaste: (
    payload: {
      title: string;
      content: string;
      mimeType: string;
      isPinned: boolean;
      pinColor?: 'orange' | 'blue' | 'purple' | 'gold' | 'red';
      visibility?: PasteVisibility;
      expirationOption?: ExpirationOption;
      password?: string;
      tags?: string[];
    },
    token?: string | null
  ) =>
    request<{ paste: PasteItem }>(
      '/api/pastes',
      { method: 'POST', body: JSON.stringify(payload) },
      token
    ),

  updatePaste: (pasteId: string, payload: PasteMutationPayload, token?: string | null) =>
    request<{ paste: PasteItem }>(
      `/api/pastes/${encodeURIComponent(pasteId)}`,
      { method: 'PATCH', body: JSON.stringify(payload) },
      token
    ),

  unlockPaste: (pasteId: string, password: string, token?: string | null) =>
    request<{ paste: PasteItem; burnedNow?: boolean }>(
      `/api/pastes/${encodeURIComponent(pasteId)}/unlock`,
      { method: 'POST', body: JSON.stringify({ password }) },
      token
    ),

  incrementView: (pasteId: string, token?: string | null) =>
    request<{ views: number; burnedNow?: boolean }>(
      `/api/pastes/${encodeURIComponent(pasteId)}/view`,
      { method: 'POST' },
      token
    ),

  deletePaste: (pasteId: string, token?: string | null) =>
    request<{ ok: boolean }>(
      `/api/pastes/${encodeURIComponent(pasteId)}`,
      { method: 'DELETE' },
      token
    ),

  bumpPaste: (pasteId: string, token?: string | null) =>
    request<{ paste: PasteItem }>(
      `/api/pastes/${encodeURIComponent(pasteId)}/bump`,
      { method: 'POST' },
      token
    ),

  toggleUpvote: (pasteId: string, token?: string | null) =>
    request<{ pasteId: string; upvotesCount: number; hasUpvoted: boolean }>(
      `/api/pastes/${encodeURIComponent(pasteId)}/upvote`,
      { method: 'POST' },
      token
    ),

  toggleBookmark: (pasteId: string, token?: string | null) =>
    request<{ pasteId: string; hasBookmarked: boolean }>(
      `/api/pastes/${encodeURIComponent(pasteId)}/bookmark`,
      { method: 'POST' },
      token
    ),

  getBookmarks: (token?: string | null) =>
    request<{ pastes: PasteItem[] }>('/api/bookmarks', {}, token),

  transferPaste: (pasteId: string, targetUsername: string, token?: string | null) =>
    request<{ paste: PasteItem }>(
      `/api/pastes/${encodeURIComponent(pasteId)}/transfer`,
      { method: 'POST', body: JSON.stringify({ targetUsername }) },
      token
    ),

  addComment: (
    pasteId: string,
    text: string,
    token?: string | null,
    replyToId?: string
  ) =>
    request<{ comment: PasteComment; paste: PasteItem }>(
      `/api/pastes/${encodeURIComponent(pasteId)}/comments`,
      {
        method: 'POST',
        body: JSON.stringify(replyToId ? { text, replyToId } : { text }),
      },
      token
    ),

  editComment: (
    pasteId: string,
    commentId: string,
    text: string,
    token?: string | null
  ) =>
    request<{ paste: PasteItem }>(
      `/api/pastes/${encodeURIComponent(pasteId)}/comments/${encodeURIComponent(commentId)}`,
      { method: 'PATCH', body: JSON.stringify({ text }) },
      token
    ),

  deleteComment: (pasteId: string, commentId: string, token?: string | null) =>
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

  getUsers: (token?: string | null) =>
    request<{ users: UserProfile[] }>('/api/users', {}, token),

  toggleFollow: (username: string, token?: string | null) =>
    request<{
      username: string;
      isFollowing: boolean;
      followersCount: number;
      following: string[];
    }>(`/api/users/${encodeURIComponent(username)}/follow`, { method: 'POST' }, token),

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

  logout: (token?: string | null) =>
    request<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }, token),

  updateBio: (bio: string, token?: string | null) =>
    request<{ user: AuthUser }>(
      '/api/users/me/bio',
      { method: 'PATCH', body: JSON.stringify({ bio }) },
      token
    ),

  updateAvatar: (avatarUrl: string, token?: string | null) =>
    request<{ user: AuthUser }>(
      '/api/users/me/avatar',
      { method: 'PATCH', body: JSON.stringify({ avatarUrl }) },
      token
    ),

  changePassword: (
    currentPassword: string,
    newPassword: string,
    token?: string | null
  ) =>
    request<{ ok: boolean }>(
      '/api/users/me/password',
      { method: 'PATCH', body: JSON.stringify({ currentPassword, newPassword }) },
      token
    ),

  changeUsername: (username: string, token?: string | null) =>
    request<{ user: AuthUser }>(
      '/api/users/me/username',
      { method: 'PATCH', body: JSON.stringify({ username }) },
      token
    ),

  updateCustomColor: (color: string, token?: string | null) =>
    request<{ user: AuthUser }>(
      '/api/users/me/color',
      { method: 'PATCH', body: JSON.stringify({ color }) },
      token
    ),

  updatePrivacy: (isPrivate: boolean, token?: string | null) =>
    request<{ user: AuthUser }>(
      '/api/users/me/privacy',
      { method: 'PATCH', body: JSON.stringify({ isPrivate }) },
      token
    ),

  getAnnouncement: () =>
    request<{ announcement: SiteAnnouncement }>('/api/announcement'),

  updateAnnouncement: (
    payload: {
      message: string;
      linkText?: string;
      linkUrl?: string;
      enabled: boolean;
    },
    token?: string | null
  ) =>
    request<{ announcement: SiteAnnouncement }>(
      '/api/admin/announcement',
      { method: 'PUT', body: JSON.stringify(payload) },
      token
    ),

  getSiteLinks: () => request<{ links: SiteLinks }>('/api/links'),

  updateSiteLinks: (
    payload: {
      telegramChannelLabel: string;
      telegramChannelUrl: string;
      telegramChatLabel: string;
      telegramChatUrl: string;
      supportTelegramUrl: string;
    },
    token?: string | null
  ) =>
    request<{ links: SiteLinks }>(
      '/api/admin/links',
      { method: 'PUT', body: JSON.stringify(payload) },
      token
    ),

  getSiteTheme: () => request<{ siteTheme: SiteTheme }>('/api/theme'),

  updateSiteTheme: (theme: SiteThemeId, token?: string | null) =>
    request<{ siteTheme: SiteTheme }>(
      '/api/admin/theme',
      { method: 'PUT', body: JSON.stringify({ theme }) },
      token
    ),

  getMyUpgradeRequests: (token?: string | null) =>
    request<{ requests: UpgradeRequestItem[] }>('/api/upgrades/requests/me', {}, token),

  requestUpgrade: (tier: string, note: string, token?: string | null) =>
    request<{ request: UpgradeRequestItem }>(
      '/api/upgrades/request',
      { method: 'POST', body: JSON.stringify({ tier, note }) },
      token
    ),

  getAdminStatus: () => request<{ hasAdmin: boolean }>('/api/admin/status'),

  claimAdmin: (token?: string | null) =>
    request<{ user: AuthUser }>('/api/admin/claim', { method: 'POST' }, token),

  getNotifications: (token?: string | null) =>
    request<{ notifications: NotificationItem[]; unreadCount: number }>(
      '/api/notifications',
      {},
      token
    ),

  markNotificationsRead: (id?: string, token?: string | null) =>
    request<{ ok: boolean; unreadCount: number }>(
      '/api/notifications/read',
      { method: 'POST', body: JSON.stringify(id ? { id } : {}) },
      token
    ),

  getAdminOverview: (token?: string | null) =>
    request<{
      reports: ReportItem[];
      upgradeRequests: UpgradeRequestItem[];
      users: UserProfile[];
      pastes: PasteItem[];
      tickets: SupportTicketItem[];
      auditLogs: AuditLogItem[];
      siteSettings: SiteSettings;
      stats: AdminOverviewStats;
      canManageUpgrades: boolean;
      canManageRoles: boolean;
      isFullAdmin: boolean;
    }>('/api/admin/overview', {}, token),

  getAdminPaste: (pasteId: string, token?: string | null) =>
    request<{ paste: PasteItem }>(
      `/api/admin/pastes/${encodeURIComponent(pasteId)}`,
      {},
      token
    ),

  adminUpdatePaste: (
    pasteId: string,
    payload: {
      title?: string;
      author?: string;
      isPinned?: boolean;
      pinColor?: 'orange' | 'blue' | 'purple' | 'gold' | 'red';
      visibility?: PasteVisibility;
      clearPassword?: boolean;
      clearComments?: boolean;
      tags?: string[];
    },
    token?: string | null
  ) =>
    request<{ paste: PasteItem }>(
      `/api/admin/pastes/${encodeURIComponent(pasteId)}`,
      { method: 'PATCH', body: JSON.stringify(payload) },
      token
    ),

  adminBulkPastes: (
    payload: {
      pasteIds: string[];
      action:
        | 'delete'
        | 'pin'
        | 'unpin'
        | 'visibility-public'
        | 'visibility-unlisted'
        | 'visibility-private';
    },
    token?: string | null
  ) =>
    request<{ ok: boolean; affectedCount: number }>(
      '/api/admin/pastes/bulk',
      { method: 'POST', body: JSON.stringify(payload) },
      token
    ),

  reviewUpgradeRequest: (
    requestId: string,
    action: 'approve' | 'reject',
    token?: string | null
  ) =>
    request<{ request: UpgradeRequestItem }>(
      `/api/admin/upgrades/${encodeURIComponent(requestId)}/review`,
      { method: 'POST', body: JSON.stringify({ action }) },
      token
    ),

  getAdminUserDetails: (userId: number, token?: string | null) =>
    request<AdminUserDetails>(`/api/admin/users/${userId}/details`, {}, token),

  setUserRank: (userId: number, rank: UserRank, token?: string | null) =>
    request<{ user: UserProfile }>(
      `/api/admin/users/${userId}/rank`,
      { method: 'PATCH', body: JSON.stringify({ rank }) },
      token
    ),

  adminRenameUser: (userId: number, username: string, token?: string | null) =>
    request<{ user: UserProfile }>(
      `/api/admin/users/${userId}/username`,
      { method: 'PATCH', body: JSON.stringify({ username }) },
      token
    ),

  banUser: (userId: number, reason: string, token?: string | null) =>
    request<{ user: UserProfile }>(
      `/api/admin/users/${userId}/ban`,
      { method: 'POST', body: JSON.stringify({ reason }) },
      token
    ),

  unbanUser: (userId: number, token?: string | null) =>
    request<{ user: UserProfile }>(
      `/api/admin/users/${userId}/unban`,
      { method: 'POST' },
      token
    ),

  revokeUserSessions: (userId: number, token?: string | null) =>
    request<{ ok: boolean; revokedCount: number }>(
      `/api/admin/users/${userId}/revoke-sessions`,
      { method: 'POST' },
      token
    ),

  clearUserProfile: (userId: number, token?: string | null) =>
    request<{ user: UserProfile }>(
      `/api/admin/users/${userId}/clear-profile`,
      { method: 'POST' },
      token
    ),

  deleteUserAccount: (
    userId: number,
    deletePastes: boolean,
    token?: string | null
  ) =>
    request<{ ok: boolean; deletedUsername: string }>(
      `/api/admin/users/${userId}`,
      { method: 'DELETE', body: JSON.stringify({ deletePastes }) },
      token
    ),

  adminBulkUsers: (
    payload: {
      userIds: number[];
      action: 'ban' | 'unban' | 'revoke-sessions';
      reason?: string;
    },
    token?: string | null
  ) =>
    request<{ ok: boolean; affectedCount: number; skippedCount: number }>(
      '/api/admin/users/bulk',
      { method: 'POST', body: JSON.stringify(payload) },
      token
    ),

  resetUserPassword: (userId: number, newPassword: string, token?: string | null) =>
    request<{ ok: boolean; username: string }>(
      `/api/admin/users/${userId}/reset-password`,
      { method: 'POST', body: JSON.stringify({ newPassword }) },
      token
    ),

  updateSiteSettings: (
    payload: Partial<SiteSettings>,
    token?: string | null
  ) =>
    request<{ siteSettings: SiteSettings }>(
      '/api/admin/settings',
      { method: 'PUT', body: JSON.stringify(payload) },
      token
    ),

  sendAdminBroadcast: (
    payload: {
      title: string;
      message: string;
      linkUrl?: string;
      targetGroup: 'all' | 'staff' | UserRank;
    },
    token?: string | null
  ) =>
    request<{ ok: boolean; recipientCount: number }>(
      '/api/admin/broadcast',
      { method: 'POST', body: JSON.stringify(payload) },
      token
    ),

  clearAuditLogs: (token?: string | null) =>
    request<{ ok: boolean }>('/api/admin/audit-logs', { method: 'DELETE' }, token),

  getAdminActivity: (token?: string | null, limit = 500) =>
    request<ActivityAdminResponse>(
      `/api/admin/activity?limit=${Math.max(50, Math.min(1000, limit))}`,
      {},
      token
    ),

  clearAdminActivity: (token?: string | null) =>
    request<{ ok: boolean }>('/api/admin/activity', { method: 'DELETE' }, token),

  getAdminBots: (token?: string | null) =>
    request<AdminBotsResponse>('/api/admin/bots', {}, token),

  updateAdminBots: (payload: Partial<BotSettings>, token?: string | null) =>
    request<AdminBotsResponse>(
      '/api/admin/bots',
      { method: 'PUT', body: JSON.stringify(payload) },
      token
    ),

  runAutoModScan: (token?: string | null) =>
    request<{
      ok: boolean;
      scanned: number;
      flagged: number;
      reportsChecked?: number;
      reportsFlagged?: number;
      aiChecked?: number;
      aiFailed?: number;
      avgLatencyMs?: number;
      autoDismissed?: number;
      autoQuarantined?: number;
    }>('/api/admin/bots/run-automod', { method: 'POST' }, token),

  runAiScanAllReports: (token?: string | null) =>
    request<{
      ok: boolean;
      checked: number;
      flagged: number;
      spamReports: number;
      failed: number;
      avgLatencyMs: number;
      autoDismissed?: number;
      autoQuarantined?: number;
      errorSample?: string;
    }>('/api/admin/bots/ai-scan-reports', { method: 'POST' }, token),

  runAiCheckOnReport: (reportId: string, token?: string | null) =>
    request<{
      ok: boolean;
      report: ReportItem;
      autoAction?: 'dismissed_spam' | 'quarantined_paste' | null;
    }>(
      `/api/admin/reports/${encodeURIComponent(reportId)}/ai-check`,
      { method: 'POST' },
      token
    ),

  publishDigestPaste: (token?: string | null) =>
    request<{ ok: boolean; pasteId: string; title: string }>(
      '/api/admin/bots/publish-digest',
      { method: 'POST' },
      token
    ),

  exportAdminBackup: (token?: string | null) =>
    request<Record<string, unknown>>('/api/admin/export', {}, token),

  dismissReport: (reportId: string, token?: string | null) =>
    request<{ ok: boolean }>(
      `/api/reports/${encodeURIComponent(reportId)}`,
      { method: 'DELETE' },
      token
    ),

  resolveReport: (
    reportId: string,
    payload: { outcome: 'action_taken' | 'no_action'; note?: string },
    token?: string | null
  ) =>
    request<{ ok: boolean; notified: boolean }>(
      `/api/admin/reports/${encodeURIComponent(reportId)}/resolve`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      token
    ),

  dismissAllReports: (token?: string | null) =>
    request<{ ok: boolean; dismissedCount: number }>(
      '/api/admin/reports/dismiss-all',
      { method: 'POST' },
      token
    ),

  getTicketCounts: (token?: string | null) =>
    request<{ answeredTicketsCount: number; openTicketsCount: number }>(
      '/api/tickets/counts',
      {},
      token
    ),

  getMyTickets: (token?: string | null) =>
    request<{ tickets: SupportTicketItem[] }>('/api/tickets', {}, token),

  getTicket: (ticketId: string, token?: string | null) =>
    request<{ ticket: SupportTicketItem }>(
      `/api/tickets/${encodeURIComponent(ticketId)}`,
      {},
      token
    ),

  createTicket: (
    payload: {
      subject: string;
      category: TicketCategory;
      priority?: TicketPriority;
      message: string;
    },
    token?: string | null
  ) =>
    request<{ ticket: SupportTicketItem }>(
      '/api/tickets',
      { method: 'POST', body: JSON.stringify(payload) },
      token
    ),

  replyToTicket: (ticketId: string, text: string, token?: string | null) =>
    request<{ ticket: SupportTicketItem }>(
      `/api/tickets/${encodeURIComponent(ticketId)}/messages`,
      { method: 'POST', body: JSON.stringify({ text }) },
      token
    ),

  updateTicket: (
    ticketId: string,
    payload: {
      status?: TicketStatus;
      priority?: TicketPriority;
      category?: TicketCategory;
    },
    token?: string | null
  ) =>
    request<{ ticket: SupportTicketItem }>(
      `/api/tickets/${encodeURIComponent(ticketId)}`,
      { method: 'PATCH', body: JSON.stringify(payload) },
      token
    ),

  deleteTicket: (ticketId: string, token?: string | null) =>
    request<{ ok: boolean }>(
      `/api/tickets/${encodeURIComponent(ticketId)}`,
      { method: 'DELETE' },
      token
    ),

  submitBanAppeal: (payload: { username: string; password: string; message: string }) =>
    request<{ ticket: SupportTicketItem }>('/api/tickets/ban-appeal', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  checkBanAppealStatus: (payload: { username: string; password: string }) =>
    request<{ tickets: SupportTicketItem[] }>('/api/tickets/ban-appeal/status', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  // Cloud Storage
  getCloudDrive: (token?: string | null) =>
    request<{
      files: CloudFileItem[];
      folders: CloudFolderItem[];
      quota: CloudQuotaInfo;
    }>('/api/storage', {}, token),

  createCloudFolder: (
    payload: { name: string; parentId?: string | null; color?: string },
    token?: string | null
  ) =>
    request<{ folder: CloudFolderItem; quota: CloudQuotaInfo }>(
      '/api/storage/folders',
      { method: 'POST', body: JSON.stringify(payload) },
      token
    ),

  updateCloudFolder: (
    folderId: string,
    payload: {
      name?: string;
      parentId?: string | null;
      color?: string;
      starred?: boolean;
      trashed?: boolean;
    },
    token?: string | null
  ) =>
    request<{ folder: CloudFolderItem; quota: CloudQuotaInfo }>(
      `/api/storage/folders/${encodeURIComponent(folderId)}`,
      { method: 'PATCH', body: JSON.stringify(payload) },
      token
    ),

  deleteCloudFolder: (folderId: string, permanent = false, token?: string | null) =>
    request<{ ok: boolean; quota: CloudQuotaInfo }>(
      `/api/storage/folders/${encodeURIComponent(folderId)}${permanent ? '?permanent=true' : ''}`,
      { method: 'DELETE' },
      token
    ),

  createCloudTextFile: (
    payload: {
      name: string;
      content: string;
      mimeType?: string;
      folderId?: string | null;
      visibility?: CloudFileVisibility;
      expirationOption?: ExpirationOption;
      password?: string;
      tags?: string[];
      notes?: string;
    },
    token?: string | null
  ) =>
    request<{ file: CloudFileItem; quota: CloudQuotaInfo }>(
      '/api/storage/files/create-text',
      { method: 'POST', body: JSON.stringify(payload) },
      token
    ),

  uploadCloudFile: async (
    file: File,
    options: {
      folderId?: string | null;
      visibility?: CloudFileVisibility;
      expirationOption?: ExpirationOption;
      password?: string;
      tags?: string[];
      notes?: string;
      token?: string | null;
      signal?: AbortSignal;
      onProgress?: (loadedBytes: number, totalBytes: number) => void;
    } = {}
  ): Promise<{ file: CloudFileItem; quota: CloudQuotaInfo }> => {
    const {
      folderId = null,
      visibility = 'private',
      expirationOption = 'never',
      password,
      tags,
      notes,
      token,
      signal,
      onProgress,
    } = options;

    const initRes = await request<{
      uploadId: string;
      chunkSize: number;
      totalChunks: number;
    }>(
      '/api/storage/uploads/init',
      {
        method: 'POST',
        body: JSON.stringify({
          name: file.name,
          sizeBytes: file.size,
          mimeType: file.type || 'application/octet-stream',
          folderId,
          visibility,
          expirationOption,
          ...(password ? { password } : {}),
          ...(tags ? { tags } : {}),
          ...(notes ? { notes } : {}),
        }),
        signal,
      },
      token
    );

    const { uploadId, chunkSize, totalChunks } = initRes;
    try {
      for (let i = 0; i < totalChunks; i++) {
        if (signal?.aborted) {
          throw new DOMException('Upload cancelled', 'AbortError');
        }
        const start = i * chunkSize;
        const end = Math.min(file.size, start + chunkSize);
        const slice = file.slice(start, end);
        const buf = await slice.arrayBuffer();

        const chunkHeaders: Record<string, string> = {
          'Content-Type': 'application/octet-stream',
          'X-Requested-With': 'wdnc',
        };
        if (token) {
          chunkHeaders.Authorization = `Bearer ${token}`;
        }

        const chunkRes = await fetch(
          `/api/storage/uploads/${encodeURIComponent(uploadId)}/chunk/${i}`,
          {
            method: 'PUT',
            credentials: 'same-origin',
            headers: chunkHeaders,
            body: buf,
            signal,
          }
        );
        if (!chunkRes.ok) {
          const errJson = await chunkRes.json().catch(() => ({}));
          throw new Error(
            typeof errJson?.error === 'string'
              ? errJson.error
              : `Chunk ${i + 1}/${totalChunks} failed (${chunkRes.status})`
          );
        }
        onProgress?.(end, file.size);
      }

      if (totalChunks === 0) {
        onProgress?.(0, 0);
      }

      return await request<{ file: CloudFileItem; quota: CloudQuotaInfo }>(
        `/api/storage/uploads/${encodeURIComponent(uploadId)}/complete`,
        { method: 'POST', signal },
        token
      );
    } catch (err) {
      void request(`/api/storage/uploads/${encodeURIComponent(uploadId)}`, { method: 'DELETE' }, token).catch(
        () => {}
      );
      throw err;
    }
  },

  getCloudFile: (fileId: string, token?: string | null) =>
    request<{ file: CloudFileItem; dlToken?: string }>(
      `/api/storage/files/${encodeURIComponent(fileId)}`,
      {},
      token
    ),

  unlockCloudFile: (fileId: string, password: string, token?: string | null) =>
    request<{ file: CloudFileItem; dlToken: string }>(
      `/api/storage/files/${encodeURIComponent(fileId)}/unlock`,
      { method: 'POST', body: JSON.stringify({ password }) },
      token
    ),

  getCloudFileText: (fileId: string, dlToken?: string | null, token?: string | null) =>
    request<{ content: string; truncated: boolean }>(
      `/api/storage/files/${encodeURIComponent(fileId)}/text${
        dlToken ? `?dlToken=${encodeURIComponent(dlToken)}` : ''
      }`,
      {},
      token
    ),

  updateCloudFile: (
    fileId: string,
    payload: {
      name?: string;
      folderId?: string | null;
      visibility?: CloudFileVisibility;
      expirationOption?: ExpirationOption;
      password?: string;
      starred?: boolean;
      trashed?: boolean;
      tags?: string[];
      notes?: string;
      content?: string;
    },
    token?: string | null
  ) =>
    request<{ file: CloudFileItem; quota: CloudQuotaInfo }>(
      `/api/storage/files/${encodeURIComponent(fileId)}`,
      { method: 'PATCH', body: JSON.stringify(payload) },
      token
    ),

  duplicateCloudFile: (fileId: string, token?: string | null) =>
    request<{ file: CloudFileItem; quota: CloudQuotaInfo }>(
      `/api/storage/files/${encodeURIComponent(fileId)}/duplicate`,
      { method: 'POST' },
      token
    ),

  cloudFileToPaste: (
    fileId: string,
    payload: { visibility?: PasteVisibility } = {},
    token?: string | null
  ) =>
    request<{ paste: PasteItem }>(
      `/api/storage/files/${encodeURIComponent(fileId)}/to-paste`,
      { method: 'POST', body: JSON.stringify(payload) },
      token
    ),

  deleteCloudFile: (fileId: string, permanent = false, token?: string | null) =>
    request<{ ok: boolean; quota: CloudQuotaInfo }>(
      `/api/storage/files/${encodeURIComponent(fileId)}${permanent ? '?permanent=true' : ''}`,
      { method: 'DELETE' },
      token
    ),

  bulkCloudAction: (
    payload: {
      fileIds?: string[];
      folderIds?: string[];
      action:
        | 'move'
        | 'trash'
        | 'restore'
        | 'delete-permanent'
        | 'star'
        | 'unstar'
        | 'visibility-private'
        | 'visibility-unlisted'
        | 'visibility-public';
      targetFolderId?: string | null;
    },
    token?: string | null
  ) =>
    request<{ ok: boolean; affectedCount: number; quota: CloudQuotaInfo }>(
      '/api/storage/bulk',
      { method: 'POST', body: JSON.stringify(payload) },
      token
    ),

  emptyCloudTrash: (token?: string | null) =>
    request<{ ok: boolean; removedFiles: number; reclaimedBytes: number; quota: CloudQuotaInfo }>(
      '/api/storage/empty-trash',
      { method: 'POST' },
      token
    ),

  buildCloudDownloadUrl: (
    fileId: string,
    mode: 'inline' | 'attachment' = 'attachment',
    dlToken?: string | null
  ): string => {
    const params = new URLSearchParams();
    params.set('mode', mode);
    if (dlToken) params.set('dlToken', dlToken);
    return `/api/storage/files/${encodeURIComponent(fileId)}/download?${params.toString()}`;
  },

  // Admin Cloud Storage management
  getAdminCloudStorage: (token?: string | null) =>
    request<AdminCloudSummary>('/api/admin/storage', {}, token),

  setUserStorageQuota: (
    userId: number,
    quotaMb: number | null,
    token?: string | null
  ) =>
    request<{ ok: boolean; quotaBytes: number; customQuotaMb: number | null }>(
      `/api/admin/users/${userId}/storage-quota`,
      { method: 'PATCH', body: JSON.stringify({ quotaMb }) },
      token
    ),

  adminCloudFileAction: (
    fileId: string,
    action: 'quarantine' | 'unquarantine' | 'delete',
    token?: string | null
  ) =>
    request<{ ok: boolean }>(
      `/api/admin/storage/files/${encodeURIComponent(fileId)}`,
      { method: 'POST', body: JSON.stringify({ action }) },
      token
    ),

  // Link Shortener API
  getShortLinks: (token?: string | null) =>
    request<{ links: ShortLinkItem[]; quota: ShortLinkQuotaInfo }>('/api/shortener', {}, token),

  createShortLink: (
    payload: {
      targetUrl: string;
      customAlias?: string;
      title?: string;
      expirationOption?: ShortLinkExpirationOption;
      maxClicks?: number | null;
      password?: string;
    },
    token?: string | null
  ) =>
    request<{ link: ShortLinkItem; quota: ShortLinkQuotaInfo }>(
      '/api/shortener',
      { method: 'POST', body: JSON.stringify(payload) },
      token
    ),

  updateShortLink: (
    linkId: string,
    payload: {
      targetUrl?: string;
      title?: string;
      isActive?: boolean;
      expirationOption?: ShortLinkExpirationOption;
      maxClicks?: number | null;
      password?: string;
    },
    token?: string | null
  ) =>
    request<{ link: ShortLinkItem; quota: ShortLinkQuotaInfo }>(
      `/api/shortener/${encodeURIComponent(linkId)}`,
      { method: 'PATCH', body: JSON.stringify(payload) },
      token
    ),

  deleteShortLink: (linkId: string, token?: string | null) =>
    request<{ ok: boolean; quota: ShortLinkQuotaInfo }>(
      `/api/shortener/${encodeURIComponent(linkId)}`,
      { method: 'DELETE' },
      token
    ),

  resolveShortLink: (code: string) =>
    request<ShortLinkResolveResult>(`/api/shortener/resolve/${encodeURIComponent(code)}`),

  unlockShortLink: (code: string, password: string) =>
    request<{ targetUrl: string; clicks: number }>(
      `/api/shortener/${encodeURIComponent(code)}/unlock`,
      { method: 'POST', body: JSON.stringify({ password }) }
    ),
};
