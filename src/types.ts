export type UserRank = 'Admin' | 'Manager' | 'Mod' | 'Council' | 'Rich' | 'Elite' | 'VIP' | 'Criminal' | 'Member';

export type PasteVisibility = 'public' | 'unlisted' | 'private';
export type ExpirationOption = 'never' | '1h' | '1d' | '7d' | '30d' | 'burn';

export interface PasteAuthor {
  username: string;
  rank?: UserRank;
}

export interface PasteComment {
  id: string;
  author: string;
  rank?: UserRank;
  color?: string;
  createdAt: string;
  editedAt?: string;
  replyToId?: string;
  replyToAuthor?: string;
  replyToSnippet?: string;
  text: string;
}

export interface PasteItem {
  id: string;
  title: string;
  content: string;
  commentsCount: number;
  views: number;
  upvotesCount?: number;
  hasUpvoted?: boolean;
  hasBookmarked?: boolean;
  author: string;
  authorRank?: UserRank;
  authorColor?: string;
  addedDate: string; // e.g. "Sep 26, 2026"
  createdAt: string; // ISO
  updatedAt?: string; // ISO
  editedDate?: string;
  lastBumpedAt?: string; // ISO
  isPinned?: boolean;
  pinColor?: 'orange' | 'blue' | 'purple' | 'gold' | 'red';
  pinnedUntil?: string | null; // ISO (auto-unpin for 100h Elite pins)
  mimeType?: string;
  visibility?: PasteVisibility;
  quarantined?: boolean;
  quarantinedAt?: string;
  quarantinedReason?: string;
  expiresAt?: string | null;
  expirationOption?: ExpirationOption;
  burnAfterReading?: boolean;
  isLocked?: boolean;
  hasPassword?: boolean;
  passwordProtected?: boolean;
  password?: string;
  tags?: string[];
  comments?: PasteComment[];
}

export interface UserProfile {
  id: number;
  username: string;
  rank: UserRank;
  pastesCount: number;
  commentsCount: number;
  joinedDate: string;
  bio?: string;
  avatarUrl?: string;
  customColor?: string;
  isPrivate?: boolean;
  isBanned?: boolean;
  banReason?: string;
  bannedAt?: string;
  bannedBy?: string;
  followersCount?: number;
  followingCount?: number;
  isFollowing?: boolean;
  usernameChangesUsed?: number;
  lastUsernameChangeAt?: string;
}

export interface SiteAnnouncement {
  message: string;
  linkText?: string;
  linkUrl?: string;
  enabled: boolean;
  updatedAt?: string;
  updatedBy?: string;
}

export interface SiteLinks {
  telegramChannelLabel: string;
  telegramChannelUrl: string;
  telegramChatLabel: string;
  telegramChatUrl: string;
  supportTelegramUrl: string;
  updatedAt?: string;
  updatedBy?: string;
}

export type SiteThemeId =
  | 'normal'
  | 'christmas'
  | 'new_years'
  | 'halloween'
  | 'easter'
  | 'valentines'
  | 'autumn';

export interface SiteTheme {
  theme: SiteThemeId;
  updatedAt?: string;
  updatedBy?: string;
}

export interface BotSettings {
  welcomeBotEnabled: boolean;
  welcomeTitle: string;
  welcomeMessage: string;
  welcomeLinkUrl: string;
  autoModEnabled: boolean;
  autoModSecrets: boolean;
  autoModSpam: boolean;
  autoModCheckReports: boolean;
  autoModAiEnabled: boolean;
  autoModAutoDismissSpam: boolean;
  autoModAutoQuarantineCritical: boolean;
  digestBotEnabled: boolean;
  digestPinPost: boolean;
  digestLastRunAt?: string;
  updatedAt?: string;
  updatedBy?: string;
}

export interface BotLogItem {
  id: string;
  bot: 'WelcomeBot' | 'AutoMod' | 'DigestBot';
  action: string;
  target: string;
  createdAt: string;
}

export interface AdminBotsResponse {
  settings: BotSettings;
  logs: BotLogItem[];
  stats: {
    welcomesSent: number;
    flagsCreated: number;
    digestsPublished: number;
  };
}

export interface UpgradeRequestItem {
  id: string;
  username: string;
  currentRank: UserRank;
  requestedTier: UserRank;
  note: string;
  status: 'pending' | 'approved' | 'rejected';
  createdAt: string;
  reviewedBy?: string;
  reviewedAt?: string;
}

export interface ReportAutoModCheck {
  verdict: 'flagged' | 'spam_report' | 'clean' | 'skipped';
  pasteFlags: string[];
  reportFlags: string[];
  summary: string;
  checkedAt: string;
  aiPowered?: boolean;
  aiModel?: string;
  aiSeverity?: number;
  aiSeverityLabel?: string;
  aiViolationProb?: number;
  aiSpamReportProb?: number;
  aiMatchesReasonProb?: number;
  aiCategory?: string;
  aiRecommendedAction?:
    | 'action_taken_remove'
    | 'review_closely'
    | 'no_action'
    | 'dismiss_spam_report';
  aiConfidence?: number;
  aiLatencyMs?: number;
  aiError?: string;
  evidence?: string[];
}

export interface ReportItem {
  id: string;
  pasteId: string;
  reason: string;
  details: string;
  reporter: string;
  createdAt: string;
  autoModCheck?: ReportAutoModCheck;
}

export interface NotificationItem {
  id: string;
  type: 'mention' | 'comment' | 'upgrade' | 'ticket' | 'follow' | 'broadcast' | 'report';
  title: string;
  message: string;
  linkUrl: string;
  read: boolean;
  createdAt: string;
}

export type TicketStatus = 'open' | 'answered' | 'closed';
export type TicketCategory = 'account' | 'upgrade' | 'paste' | 'bug' | 'report' | 'appeal' | 'other';
export type TicketPriority = 'low' | 'normal' | 'high';

export interface TicketMessageItem {
  id: string;
  author: string;
  authorRank?: UserRank;
  authorColor?: string;
  isStaff: boolean;
  text: string;
  createdAt: string;
}

export interface SupportTicketItem {
  id: string;
  number: number;
  author: string;
  authorRank?: UserRank;
  authorColor?: string;
  subject: string;
  category: TicketCategory;
  priority: TicketPriority;
  status: TicketStatus;
  createdAt: string;
  updatedAt: string;
  closedBy?: string;
  closedAt?: string;
  messages: TicketMessageItem[];
}

export interface AuditLogItem {
  id: string;
  actor: string;
  actorRank: UserRank;
  action: string;
  target: string;
  details?: string;
  createdAt: string;
}

export interface SiteSettings {
  allowRegistrations: boolean;
  allowAnonymousPastes: boolean;
  readOnlyMode: boolean;
  maxPasteLength: number;
  blockedKeywords: string[];
  updatedAt?: string;
  updatedBy?: string;
}

export interface AdminOverviewStats {
  totalUsers: number;
  bannedUsers: number;
  staffUsers: number;
  activeSessionsCount: number;
  newUsers24h: number;
  totalPastes: number;
  publicPastes: number;
  unlistedPastes: number;
  privatePastes: number;
  pinnedPastes: number;
  lockedPastes: number;
  newPastes24h: number;
  totalViews: number;
  totalUpvotes: number;
  totalComments: number;
  openReportsCount: number;
  pendingUpgradesCount: number;
  openTicketsCount: number;
  openAppealsCount: number;
  totalCloudFiles?: number;
  totalCloudBytes?: number;
  totalShortLinks?: number;
  totalShortLinkClicks?: number;
}

export type ShortLinkExpirationOption = 'never' | '1h' | '1d' | '7d' | '30d';

export interface ShortLinkItem {
  id: string;
  code: string;
  targetUrl: string;
  title: string;
  owner: string;
  ownerRank?: UserRank;
  clicks: number;
  maxClicks: number | null;
  expirationOption: ShortLinkExpirationOption;
  expiresAt: string | null;
  hasPassword: boolean;
  isActive: boolean;
  isExpired?: boolean;
  isMaxClicksReached?: boolean;
  lastClickedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ShortLinkQuotaInfo {
  rank: UserRank;
  usedToday: number;
  dailyLimit: number | null;
  remainingToday: number | null;
  resetsAt: string;
  totalLinks: number;
  activeLinksCount: number;
  totalClicks: number;
}

export interface ShortLinkResolveResult {
  status: 'ok' | 'locked' | 'expired' | 'disabled' | 'max_clicks' | 'not_found';
  code: string;
  title?: string;
  owner?: string;
  ownerRank?: UserRank;
  hasPassword?: boolean;
  expiresAt?: string | null;
  clicks?: number;
  maxClicks?: number | null;
  targetUrl?: string;
}

export type CloudFileCategory =
  | 'image'
  | 'video'
  | 'audio'
  | 'document'
  | 'code'
  | 'archive'
  | 'other';

export type CloudFileVisibility = 'private' | 'unlisted' | 'public';

export interface CloudFolderItem {
  id: string;
  name: string;
  parentId: string | null;
  color?: string;
  starred?: boolean;
  trashed?: boolean;
  trashedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface CloudFileItem {
  id: string;
  name: string;
  mimeType: string;
  category: CloudFileCategory;
  sizeBytes: number;
  sha256: string;
  folderId: string | null;
  owner: string;
  ownerRank?: UserRank;
  visibility: CloudFileVisibility;
  hasPassword: boolean;
  isLocked?: boolean;
  expirationOption: ExpirationOption;
  expiresAt: string | null;
  burnAfterDownload: boolean;
  starred: boolean;
  trashed: boolean;
  trashedAt?: string;
  tags: string[];
  notes: string;
  downloads: number;
  views: number;
  quarantined?: boolean;
  quarantinedReason?: string;
  createdAt: string;
  updatedAt: string;
  lastAccessedAt?: string;
  isTextEditable: boolean;
  isPreviewable: boolean;
  dlToken?: string;
}

export interface CloudQuotaBreakdown {
  images: number;
  media: number;
  documents: number;
  archives: number;
  other: number;
  trash: number;
}

export interface CloudQuotaInfo {
  rank: UserRank;
  usedBytes: number;
  trashedBytes: number;
  quotaBytes: number;
  remainingBytes: number;
  fileCount: number;
  folderCount: number;
  customQuotaMb?: number | null;
  breakdown: CloudQuotaBreakdown;
}

export interface AdminCloudSummary {
  totalFiles: number;
  totalFolders: number;
  totalBytes: number;
  publicFiles: number;
  quarantinedFiles: number;
  userUsage: {
    userId: number;
    username: string;
    rank: UserRank;
    usedBytes: number;
    quotaBytes: number;
    fileCount: number;
    customQuotaMb?: number | null;
  }[];
  recentFiles: CloudFileItem[];
}

export interface AdminUserDetails {
  user: UserProfile;
  activeSessionsCount: number;
  pastes: PasteItem[];
  tickets: SupportTicketItem[];
  recentLogs: AuditLogItem[];
}

export type ActivityEventType =
  | 'pageview'
  | 'click'
  | 'move'
  | 'scroll'
  | 'copy'
  | 'focus'
  | 'error';

export interface ActivityEventItem {
  id: string;
  sessionId: string;
  username?: string;
  userRank?: UserRank;
  type: ActivityEventType;
  path: string;
  label?: string;
  target?: string;
  x?: number;
  y?: number;
  scrollPct?: number;
  viewport?: string;
  device?: 'desktop' | 'tablet' | 'mobile';
  durationMs?: number;
  createdAt: string;
}

export interface ActivitySessionSummary {
  sessionId: string;
  username?: string;
  userRank?: UserRank;
  device: 'desktop' | 'tablet' | 'mobile';
  viewport: string;
  currentPath: string;
  firstSeenAt: string;
  lastSeenAt: string;
  pageViews: number;
  clicks: number;
  moves: number;
  maxScrollPct: number;
  errors: number;
  eventCount: number;
  isActiveNow: boolean;
}

export interface ActivityPageSummary {
  path: string;
  views: number;
  uniqueSessions: number;
  clicks: number;
  moves: number;
  avgScrollPct: number;
  errors: number;
}

export interface ActivityHeatmapPoint {
  path: string;
  type: 'click' | 'move';
  x: number;
  y: number;
  label?: string;
  createdAt: string;
}

export interface ActivityTopTarget {
  label: string;
  target: string;
  count: number;
  path: string;
}

export interface ActivityStats {
  totalEvents: number;
  activeNow: number;
  totalSessions: number;
  totalPageViews: number;
  totalClicks: number;
  totalMoves: number;
  totalCopies: number;
  totalErrors: number;
  avgScrollPct: number;
}

export interface ActivityAdminResponse {
  events: ActivityEventItem[];
  sessions: ActivitySessionSummary[];
  pages: ActivityPageSummary[];
  heatmapPoints: ActivityHeatmapPoint[];
  topTargets: ActivityTopTarget[];
  stats: ActivityStats;
}

export type PageView =
  | 'home'
  | 'add_paste'
  | 'storage'
  | 'storage_share'
  | 'links'
  | 'short_gate'
  | 'users'
  | 'upgrade'
  | 'hall_of_autism'
  | 'support'
  | 'terms'
  | 'admin'
  | 'paste_detail'
  | 'profile';

export type LanguageId =
  | 'typescript'
  | 'javascript'
  | 'python'
  | 'json'
  | 'markdown'
  | 'html'
  | 'css'
  | 'sql'
  | 'bash'
  | 'rust'
  | 'go'
  | 'yaml'
  | 'text';

export type VisibilityOption = 'public' | 'unlisted' | 'private';
export type ViewMode = 'create' | 'view' | 'explore' | 'favorites';

export interface Paste {
  id: string;
  title: string;
  content: string;
  language: LanguageId;
  createdAt: string;
  expiresAt: string | null;
  expirationOption: ExpirationOption;
  burnAfterReading?: boolean;
  isBurned?: boolean;
  views: number;
  visibility: VisibilityOption;
  isStarred?: boolean;
  author: string;
  isUserCreated?: boolean;
  passwordProtected?: boolean;
  passwordHash?: string;
  lineCount: number;
  charCount: number;
  sizeBytes: number;
  tags: string[];
}
