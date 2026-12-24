import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  ArrowUpCircle,
  Ban,
  Bot,
  Check,
  CheckSquare,
  Copy,
  CornerDownLeft,
  Download,
  Eraser,
  Eye,
  FileText,
  Flag,
  HardDrive,
  History,
  KeyRound,
  LayoutDashboard,
  LifeBuoy,
  Lock,
  LogOut,
  Megaphone,
  Pin,
  Radio,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  Shield,
  SlidersHorizontal,
  Sparkles,
  Square,
  Trash2,
  UserCog,
  Users,
  X,
} from 'lucide-react';
import {
  AdminOverviewStats,
  AdminUserDetails,
  AuditLogItem,
  PasteItem,
  PasteVisibility,
  ReportItem,
  SiteAnnouncement,
  SiteLinks,
  SiteSettings,
  SiteTheme,
  SiteThemeId,
  SupportTicketItem,
  TicketPriority,
  TicketStatus,
  UpgradeRequestItem,
  UserProfile,
  UserRank,
} from '../types';
import { api } from '../utils/api';
import { renderUserBadge } from '../utils/ranks';
import { UserAvatar } from './UserAvatar';
import { DemonLogo } from './DemonLogo';
import { AdminActivityPanel } from './AdminActivityPanel';
import { AdminBotsPanel } from './AdminBotsPanel';
import { AdminCloudPanel } from './AdminCloudPanel';

const RANK_OPTIONS: UserRank[] = [
  'Member',
  'VIP',
  'Criminal',
  'Rich',
  'Elite',
  'Council',
  'Mod',
  'Manager',
  'Admin',
];

const STAFF_SET = new Set<UserRank>(['Admin', 'Manager', 'Mod']);

const DEFAULT_SITE_SETTINGS: SiteSettings = {
  allowRegistrations: true,
  allowAnonymousPastes: true,
  readOnlyMode: false,
  maxPasteLength: 200000,
  blockedKeywords: [],
};

const DEFAULT_STATS: AdminOverviewStats = {
  totalUsers: 0,
  bannedUsers: 0,
  staffUsers: 0,
  activeSessionsCount: 0,
  newUsers24h: 0,
  totalPastes: 0,
  publicPastes: 0,
  unlistedPastes: 0,
  privatePastes: 0,
  pinnedPastes: 0,
  lockedPastes: 0,
  newPastes24h: 0,
  totalViews: 0,
  totalUpvotes: 0,
  totalComments: 0,
  openReportsCount: 0,
  pendingUpgradesCount: 0,
  openTicketsCount: 0,
  openAppealsCount: 0,
  totalCloudFiles: 0,
  totalCloudBytes: 0,
};

interface AdminViewProps {
  currentUser?: { username: string; rank?: UserRank } | null;
  authToken?: string | null;
  hasAdminAccount: boolean;
  announcement: SiteAnnouncement;
  onAnnouncementUpdated: (announcement: SiteAnnouncement) => void;
  siteLinks: SiteLinks;
  onSiteLinksUpdated: (links: SiteLinks) => void;
  siteTheme: SiteTheme;
  onSiteThemeUpdated: (siteTheme: SiteTheme) => void;
  onAdminClaimed: () => Promise<void>;
  onOpenLogin: (mode?: 'login' | 'register') => void;
  onOpenPaste: (pasteId: string) => void;
  onSelectUser: (username: string) => void;
  onDataChanged: () => Promise<void>;
  onTicketActivity?: () => void;
  showToast: (message: string, type?: 'success' | 'error') => void;
}

type AdminSection =
  | 'overview'
  | 'tickets'
  | 'reports'
  | 'requests'
  | 'pastes'
  | 'storage'
  | 'users'
  | 'broadcast'
  | 'themes'
  | 'activity'
  | 'bots'
  | 'moderation'
  | 'log';

type UserFilter = 'all' | 'active' | 'banned' | 'staff';
type PasteFilter = 'all' | 'pinned' | 'unlisted' | 'private' | 'locked';
type TicketFilter = 'all' | TicketStatus | 'appeal';
type LogCategoryFilter = 'all' | 'users' | 'pastes' | 'tickets' | 'settings';
type GlobalSearchTab =
  | 'all'
  | 'users'
  | 'pastes'
  | 'tickets'
  | 'reports'
  | 'requests'
  | 'logs'
  | 'pages';

interface GlobalSearchResultItem {
  key: string;
  group: Exclude<GlobalSearchTab, 'all'>;
  title: string;
  subtitle: string;
  actionLabel: string;
  badge?: string;
  badgeTone?: 'danger' | 'warn' | 'accent' | 'muted';
  icon: React.ReactNode;
  score: number;
  onSelect: () => void;
}

const PIN_COLORS: { value: 'orange' | 'blue' | 'purple' | 'gold' | 'red'; label: string }[] = [
  { value: 'orange', label: 'Orange' },
  { value: 'blue', label: 'Blue' },
  { value: 'purple', label: 'Purple' },
  { value: 'gold', label: 'Gold' },
  { value: 'red', label: 'Red' },
];

const SECTION_META: Record<AdminSection, { label: string; subtitle: string }> = {
  overview: {
    label: 'Overview',
    subtitle: 'Moderation queues, platform counters, safeguards, and recent staff activity',
  },
  tickets: {
    label: 'Support Tickets',
    subtitle: 'Respond to user inquiries, account requests, and ban appeals',
  },
  reports: {
    label: 'Paste Reports',
    subtitle: 'Review community flags and remove violating content',
  },
  requests: {
    label: 'Upgrade Requests',
    subtitle: 'Approve or decline rank upgrade submissions',
  },
  pastes: {
    label: 'Pastes',
    subtitle: 'Inspect, edit, pin, lock-clear, or bulk-moderate pastes',
  },
  storage: {
    label: 'Cloud Storage',
    subtitle: 'Monitor disk footprint, set custom user storage quotas, and moderate cloud files',
  },
  users: {
    label: 'Users',
    subtitle: 'Inspect accounts, adjust ranks, revoke sessions, and manage bans',
  },
  broadcast: {
    label: 'Broadcast & Banner',
    subtitle: 'Send targeted notifications, update the site banner, and edit Telegram links',
  },
  themes: {
    label: 'Site Theme',
    subtitle: 'Switch the live logo accessory and smooth background atmosphere while keeping WDNC black',
  },
  activity: {
    label: 'Live Activity',
    subtitle: 'Real-time visitor clicks, pointer movement trails, scroll depth, sessions, and heatmaps',
  },
  bots: {
    label: 'Site Bots',
    subtitle: 'Configure transparent helper bots for member welcomes, AutoMod scanning, and daily digests',
  },
  moderation: {
    label: 'Security & Backup',
    subtitle: 'Configure registration rules, read-only mode, keyword filters, and backups',
  },
  log: {
    label: 'Audit Log',
    subtitle: 'Chronological ledger of staff actions with CSV export',
  },
};

const SITE_THEME_OPTIONS: {
  id: SiteThemeId;
  name: string;
  description: string;
  swatch: string;
}[] = [
  {
    id: 'normal',
    name: 'Normal',
    description: 'Classic logo · No effects',
    swatch: '#71717a',
  },
  {
    id: 'christmas',
    name: 'Christmas',
    description: 'Santa hat · Drifting snow',
    swatch: '#dc2626',
  },
  {
    id: 'new_years',
    name: "New Year's",
    description: 'Top hat · Gold confetti & sparkles',
    swatch: '#eab308',
  },
  {
    id: 'halloween',
    name: 'Halloween',
    description: 'Witch hat · Embers & bats',
    swatch: '#f97316',
  },
  {
    id: 'easter',
    name: 'Easter',
    description: 'Bunny ears · Pastel petals',
    swatch: '#c4b5fd',
  },
  {
    id: 'valentines',
    name: "Valentine's",
    description: 'Heart accent · Floating hearts',
    swatch: '#f43f5e',
  },
  {
    id: 'autumn',
    name: 'Autumn',
    description: 'Knit beanie · Falling leaves',
    swatch: '#d97706',
  },
];

function isSafeBannerLink(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return true;
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function generateTempPassword(length = 16): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789!@#$%&*';
  const bytes = new Uint32Array(length);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < length; i += 1) {
      bytes[i] = Math.floor(Math.random() * chars.length);
    }
  }
  let out = '';
  for (let i = 0; i < length; i += 1) {
    out += chars[bytes[i] % chars.length];
  }
  return out;
}

function formatShortDate(iso: string | undefined): string {
  if (!iso) return '—';
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function escapeCsvCell(raw: string): string {
  const str = String(raw ?? '');
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${safe.replace(/"/g, '""')}"`;
}

export const AdminView: React.FC<AdminViewProps> = ({
  currentUser,
  authToken,
  hasAdminAccount,
  announcement,
  onAnnouncementUpdated,
  siteLinks,
  onSiteLinksUpdated,
  siteTheme,
  onSiteThemeUpdated,
  onAdminClaimed,
  onOpenLogin,
  onOpenPaste,
  onSelectUser,
  onDataChanged,
  onTicketActivity,
  showToast,
}) => {
  const [section, setSection] = useState<AdminSection>('overview');
  const [reports, setReports] = useState<ReportItem[]>([]);
  const [upgradeRequests, setUpgradeRequests] = useState<UpgradeRequestItem[]>([]);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [pastes, setPastes] = useState<PasteItem[]>([]);
  const [tickets, setTickets] = useState<SupportTicketItem[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>([]);
  const [siteSettings, setSiteSettings] = useState<SiteSettings>(DEFAULT_SITE_SETTINGS);
  const [stats, setStats] = useState<AdminOverviewStats>(DEFAULT_STATS);
  const [canManageUpgrades, setCanManageUpgrades] = useState(false);
  const [canManageRoles, setCanManageRoles] = useState(false);
  const [isFullAdmin, setIsFullAdmin] = useState(false);
  const [loading, setLoading] = useState(true);
  const [claiming, setClaiming] = useState(false);

  // Filters & search
  const [userSearch, setUserSearch] = useState('');
  const [userFilter, setUserFilter] = useState<UserFilter>('all');
  const [pasteSearch, setPasteSearch] = useState('');
  const [pasteFilter, setPasteFilter] = useState<PasteFilter>('all');
  const [reportSearch, setReportSearch] = useState('');
  const [reportResolutionNote, setReportResolutionNote] = useState('');
  const [aiScanningReports, setAiScanningReports] = useState(false);
  const [requestFilter, setRequestFilter] = useState<'pending' | 'all'>('pending');
  const [ticketSearch, setTicketSearch] = useState('');
  const [ticketFilter, setTicketFilter] = useState<TicketFilter>('open');
  const [logSearch, setLogSearch] = useState('');
  const [logCategory, setLogCategory] = useState<LogCategoryFilter>('all');

  // All-in-one admin command search
  const [globalSearchOpen, setGlobalSearchOpen] = useState(false);
  const [globalSearchQuery, setGlobalSearchQuery] = useState('');
  const [globalSearchTab, setGlobalSearchTab] = useState<GlobalSearchTab>('all');
  const [globalSearchIndex, setGlobalSearchIndex] = useState(0);
  const globalSearchInputRef = useRef<HTMLInputElement | null>(null);
  const globalSearchListRef = useRef<HTMLDivElement | null>(null);

  // Bulk selections
  const [selectedPasteIds, setSelectedPasteIds] = useState<string[]>([]);
  const [bulkPasteBusy, setBulkPasteBusy] = useState(false);
  const [confirmBulkDeletePastes, setConfirmBulkDeletePastes] = useState(false);

  const [selectedUserIds, setSelectedUserIds] = useState<number[]>([]);
  const [bulkUserReason, setBulkUserReason] = useState('');
  const [bulkUserBusy, setBulkUserBusy] = useState(false);

  // Tickets master-detail state
  const [selectedTicketId, setSelectedTicketId] = useState<string | null>(null);
  const [mobileTicketThreadOpen, setMobileTicketThreadOpen] = useState(false);
  const [ticketReplyText, setTicketReplyText] = useState('');
  const [ticketBusyId, setTicketBusyId] = useState<string | null>(null);
  const [confirmDeleteTicketId, setConfirmDeleteTicketId] = useState<string | null>(null);

  // Reports confirm state
  const [confirmDismissAllReports, setConfirmDismissAllReports] = useState(false);

  // Ban modal state
  const [banTarget, setBanTarget] = useState<UserProfile | null>(null);
  const [banReason, setBanReason] = useState('');
  const [banSubmitting, setBanSubmitting] = useState(false);

  // Password reset modal state
  const [resetTarget, setResetTarget] = useState<UserProfile | null>(null);
  const [resetPasswordInput, setResetPasswordInput] = useState('');
  const [resetSubmitting, setResetSubmitting] = useState(false);
  const [resetCompletedCreds, setResetCompletedCreds] = useState<{
    username: string;
    password: string;
  } | null>(null);

  // User Inspector modal state
  const [inspectUserId, setInspectUserId] = useState<number | null>(null);
  const [inspectUserLoading, setInspectUserLoading] = useState(false);
  const [inspectUserDetails, setInspectUserDetails] = useState<AdminUserDetails | null>(null);
  const [inspectUserTab, setInspectUserTab] = useState<'pastes' | 'tickets' | 'logs'>('pastes');
  const [renameInput, setRenameInput] = useState('');
  const [userActionBusy, setUserActionBusy] = useState(false);
  const [deleteUserConfirmName, setDeleteUserConfirmName] = useState('');
  const [deleteUserWithPastes, setDeleteUserWithPastes] = useState(false);

  // Paste Inspector modal state
  const [inspectPasteId, setInspectPasteId] = useState<string | null>(null);
  const [inspectPasteLoading, setInspectPasteLoading] = useState(false);
  const [inspectPasteData, setInspectPasteData] = useState<PasteItem | null>(null);
  const [editPasteTitle, setEditPasteTitle] = useState('');
  const [editPasteAuthor, setEditPasteAuthor] = useState('');
  const [editPasteTags, setEditPasteTags] = useState('');
  const [editPasteVisibility, setEditPasteVisibility] = useState<PasteVisibility>('public');
  const [editPastePinned, setEditPastePinned] = useState(false);
  const [editPastePinColor, setEditPastePinColor] = useState<
    'orange' | 'blue' | 'purple' | 'gold' | 'red'
  >('orange');
  const [pasteInspectorBusy, setPasteInspectorBusy] = useState(false);

  // Broadcast, Announcement & Site Links forms
  const [broadcastTarget, setBroadcastTarget] = useState<'all' | 'staff' | UserRank>('all');
  const [broadcastTitle, setBroadcastTitle] = useState('');
  const [broadcastMessage, setBroadcastMessage] = useState('');
  const [broadcastLinkUrl, setBroadcastLinkUrl] = useState('/');
  const [broadcastBusy, setBroadcastBusy] = useState(false);

  const [bannerMessage, setBannerMessage] = useState(announcement.message);
  const [bannerLinkText, setBannerLinkText] = useState(announcement.linkText || '');
  const [bannerLinkUrl, setBannerLinkUrl] = useState(announcement.linkUrl || '');
  const [bannerEnabled, setBannerEnabled] = useState(announcement.enabled);
  const [savingBanner, setSavingBanner] = useState(false);

  const [channelLabelInput, setChannelLabelInput] = useState(siteLinks.telegramChannelLabel);
  const [channelUrlInput, setChannelUrlInput] = useState(siteLinks.telegramChannelUrl);
  const [chatLabelInput, setChatLabelInput] = useState(siteLinks.telegramChatLabel);
  const [chatUrlInput, setChatUrlInput] = useState(siteLinks.telegramChatUrl);
  const [supportUrlInput, setSupportUrlInput] = useState(siteLinks.supportTelegramUrl);
  const [savingThemeId, setSavingThemeId] = useState<SiteThemeId | null>(null);
  const [savingLinks, setSavingLinks] = useState(false);

  // Site Security & Moderation Settings form
  const [settingsForm, setSettingsForm] = useState<SiteSettings>(DEFAULT_SITE_SETTINGS);
  const [newKeywordInput, setNewKeywordInput] = useState('');
  const [savingSettings, setSavingSettings] = useState(false);
  const [exportingBackup, setExportingBackup] = useState(false);
  const [confirmClearLogs, setConfirmClearLogs] = useState(false);
  const [busyId, setBusyId] = useState<string | number | null>(null);

  useEffect(() => {
    setBannerMessage(announcement.message);
    setBannerLinkText(announcement.linkText || '');
    setBannerLinkUrl(announcement.linkUrl || '');
    setBannerEnabled(announcement.enabled);
  }, [announcement]);

  useEffect(() => {
    setChannelLabelInput(siteLinks.telegramChannelLabel);
    setChannelUrlInput(siteLinks.telegramChannelUrl);
    setChatLabelInput(siteLinks.telegramChatLabel);
    setChatUrlInput(siteLinks.telegramChatUrl);
    setSupportUrlInput(siteLinks.supportTelegramUrl);
  }, [siteLinks]);

  const isStaff = Boolean(currentUser?.rank && STAFF_SET.has(currentUser.rank));

  const loadOverview = useCallback(async () => {
    if (!currentUser || !isStaff) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const res = await api.getAdminOverview(authToken);
      setReports(res.reports);
      setUpgradeRequests(res.upgradeRequests);
      setUsers(res.users);
      setPastes(res.pastes);
      setTickets(res.tickets || []);
      setAuditLogs(res.auditLogs || []);
      setSiteSettings(res.siteSettings || DEFAULT_SITE_SETTINGS);
      setSettingsForm(res.siteSettings || DEFAULT_SITE_SETTINGS);
      setStats(res.stats || DEFAULT_STATS);
      setCanManageUpgrades(res.canManageUpgrades);
      setCanManageRoles(res.canManageRoles);
      setIsFullAdmin(Boolean(res.isFullAdmin || currentUser.rank === 'Admin'));
      if (!selectedTicketId && res.tickets && res.tickets.length > 0) {
        setSelectedTicketId(res.tickets[0].id);
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load admin overview', 'error');
    } finally {
      setLoading(false);
    }
  }, [authToken, currentUser, isStaff, selectedTicketId, showToast]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const pasteById = useMemo(() => {
    const map = new Map<string, PasteItem>();
    for (const p of pastes) map.set(p.id, p);
    return map;
  }, [pastes]);

  const filteredTickets = useMemo(() => {
    const q = ticketSearch.trim().toLowerCase();
    return tickets.filter((t) => {
      if (ticketFilter === 'appeal') {
        if (t.category !== 'appeal') return false;
      } else if (ticketFilter !== 'all' && t.status !== ticketFilter) {
        return false;
      }
      if (!q) return true;
      return (
        String(t.number).includes(q) ||
        t.subject.toLowerCase().includes(q) ||
        t.author.toLowerCase().includes(q) ||
        t.category.toLowerCase().includes(q)
      );
    });
  }, [tickets, ticketFilter, ticketSearch]);

  const activeTicket = useMemo(() => {
    if (filteredTickets.length === 0) return null;
    return filteredTickets.find((t) => t.id === selectedTicketId) || filteredTickets[0];
  }, [filteredTickets, selectedTicketId]);

  const filteredReports = useMemo(() => {
    const q = reportSearch.trim().toLowerCase();
    const list = !q
      ? [...reports]
      : reports.filter((r) => {
          const p = pasteById.get(r.pasteId);
          return (
            r.pasteId.toLowerCase().includes(q) ||
            r.reason.toLowerCase().includes(q) ||
            r.reporter.toLowerCase().includes(q) ||
            (p?.title || '').toLowerCase().includes(q) ||
            (p?.author || '').toLowerCase().includes(q) ||
            (r.autoModCheck?.summary || '').toLowerCase().includes(q)
          );
        });
    return list.sort((a, b) => {
      const rank = (item: ReportItem) => {
        const am = item.autoModCheck;
        if (!am) return 0;
        if (am.verdict === 'flagged') return 3 + (am.aiSeverity || 0) / 10;
        if (am.verdict === 'spam_report') return 1.5;
        return 0;
      };
      const diff = rank(b) - rank(a);
      if (Math.abs(diff) > 0.01) return diff;
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });
  }, [reports, reportSearch, pasteById]);

  const filteredRequests = useMemo(() => {
    return upgradeRequests.filter((r) =>
      requestFilter === 'pending' ? r.status === 'pending' : true
    );
  }, [upgradeRequests, requestFilter]);

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    return users.filter((u) => {
      if (userFilter === 'active' && u.isBanned) return false;
      if (userFilter === 'banned' && !u.isBanned) return false;
      if (userFilter === 'staff' && !STAFF_SET.has(u.rank)) return false;
      if (!q) return true;
      return u.username.toLowerCase().includes(q) || String(u.id).includes(q);
    });
  }, [users, userSearch, userFilter]);

  const filteredPastes = useMemo(() => {
    const q = pasteSearch.trim().toLowerCase();
    return pastes.filter((p) => {
      if (pasteFilter === 'pinned' && !p.isPinned) return false;
      if (pasteFilter === 'unlisted' && (p.visibility || 'public') !== 'unlisted') return false;
      if (pasteFilter === 'private' && (p.visibility || 'public') !== 'private') return false;
      if (pasteFilter === 'locked' && !p.hasPassword && !p.passwordProtected) return false;
      if (!q) return true;
      return (
        p.title.toLowerCase().includes(q) ||
        p.author.toLowerCase().includes(q) ||
        p.id.toLowerCase().includes(q) ||
        (p.tags || []).some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [pastes, pasteSearch, pasteFilter]);

  const filteredLogs = useMemo(() => {
    const q = logSearch.trim().toLowerCase();
    return auditLogs.filter((entry) => {
      const actionLow = entry.action.toLowerCase();
      if (logCategory === 'users') {
        if (
          !actionLow.includes('user') &&
          !actionLow.includes('rank') &&
          !actionLow.includes('ban') &&
          !actionLow.includes('password') &&
          !actionLow.includes('session') &&
          !actionLow.includes('profile') &&
          !actionLow.includes('upgrade')
        ) {
          return false;
        }
      } else if (logCategory === 'pastes') {
        if (!actionLow.includes('paste') && !actionLow.includes('comment') && !actionLow.includes('report')) {
          return false;
        }
      } else if (logCategory === 'tickets') {
        if (!actionLow.includes('ticket')) return false;
      } else if (logCategory === 'settings') {
        if (
          !actionLow.includes('setting') &&
          !actionLow.includes('banner') &&
          !actionLow.includes('link') &&
          !actionLow.includes('broadcast') &&
          !actionLow.includes('backup') &&
          !actionLow.includes('audit')
        ) {
          return false;
        }
      }
      if (!q) return true;
      return (
        entry.actor.toLowerCase().includes(q) ||
        entry.action.toLowerCase().includes(q) ||
        entry.target.toLowerCase().includes(q) ||
        (entry.details || '').toLowerCase().includes(q)
      );
    });
  }, [auditLogs, logSearch, logCategory]);

  const rankDistribution = useMemo(() => {
    const counts = new Map<UserRank, number>();
    for (const r of RANK_OPTIONS) counts.set(r, 0);
    for (const u of users) {
      counts.set(u.rank, (counts.get(u.rank) || 0) + 1);
    }
    return RANK_OPTIONS.filter((r) => (counts.get(r) || 0) > 0).map((rank) => ({
      rank,
      count: counts.get(rank) || 0,
      pct: users.length > 0 ? Math.round(((counts.get(rank) || 0) / users.length) * 100) : 0,
    }));
  }, [users]);

  const handleQuickSettingToggle = async (
    key: 'allowRegistrations' | 'allowAnonymousPastes' | 'readOnlyMode'
  ) => {
    if (!canManageRoles || savingSettings) return;
    const nextValue = !siteSettings[key];
    setSavingSettings(true);
    try {
      const res = await api.updateSiteSettings({ [key]: nextValue }, authToken);
      setSiteSettings(res.siteSettings);
      setSettingsForm(res.siteSettings);
      showToast('Site safeguard updated', 'success');
      await loadOverview();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update setting', 'error');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleClaimAdmin = async () => {
    if (!currentUser) {
      onOpenLogin('register');
      return;
    }
    setClaiming(true);
    try {
      await api.claimAdmin(authToken);
      showToast('Admin privileges activated for your account', 'success');
      await onAdminClaimed();
      await loadOverview();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not claim admin', 'error');
    } finally {
      setClaiming(false);
    }
  };

  // Ticket handlers
  const handleTicketReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTicket || !ticketReplyText.trim()) return;
    setTicketBusyId(activeTicket.id);
    try {
      const res = await api.replyToTicket(activeTicket.id, ticketReplyText.trim(), authToken);
      setTickets((prev) => prev.map((t) => (t.id === res.ticket.id ? res.ticket : t)));
      setTicketReplyText('');
      showToast(`Reply posted to #${res.ticket.number}`, 'success');
      onTicketActivity?.();
      await loadOverview();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to send reply', 'error');
    } finally {
      setTicketBusyId(null);
    }
  };

  const handleTicketMeta = async (
    ticketId: string,
    payload: { status?: TicketStatus; priority?: TicketPriority }
  ) => {
    setTicketBusyId(ticketId);
    try {
      const res = await api.updateTicket(ticketId, payload, authToken);
      setTickets((prev) => prev.map((t) => (t.id === res.ticket.id ? res.ticket : t)));
      showToast(`Ticket #${res.ticket.number} updated`, 'success');
      onTicketActivity?.();
      await loadOverview();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update ticket', 'error');
    } finally {
      setTicketBusyId(null);
    }
  };

  const handleDeleteTicket = async (ticketId: string) => {
    setTicketBusyId(ticketId);
    try {
      await api.deleteTicket(ticketId, authToken);
      setTickets((prev) => prev.filter((t) => t.id !== ticketId));
      if (selectedTicketId === ticketId) {
        setSelectedTicketId(null);
        setMobileTicketThreadOpen(false);
      }
      setConfirmDeleteTicketId(null);
      showToast('Ticket deleted', 'success');
      onTicketActivity?.();
      await loadOverview();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to delete ticket', 'error');
    } finally {
      setTicketBusyId(null);
    }
  };

  // Report handlers
  const handleResolveReport = async (
    reportId: string,
    outcome: 'action_taken' | 'no_action'
  ) => {
    setBusyId(reportId);
    try {
      const note = reportResolutionNote.trim();
      const res = await api.resolveReport(reportId, { outcome, note: note || undefined }, authToken);
      setReports((prev) => prev.filter((r) => r.id !== reportId));
      setReportResolutionNote('');
      const base =
        outcome === 'action_taken'
          ? 'Report accepted (action taken)'
          : 'Report closed (no action taken)';
      showToast(res.notified ? `${base} — reporter notified` : base, 'success');
      await loadOverview();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to resolve report', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleDismissAllReports = async () => {
    setBusyId('dismiss-all-reports');
    try {
      const res = await api.dismissAllReports(authToken);
      setReports([]);
      setConfirmDismissAllReports(false);
      showToast(`Dismissed ${res.dismissedCount} report(s)`, 'success');
      await loadOverview();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to dismiss all reports', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleAiCheckReport = async (reportId: string) => {
    setBusyId(`ai-${reportId}`);
    try {
      const res = await api.runAiCheckOnReport(reportId, authToken);
      if (res.autoAction === 'dismissed_spam') {
        showToast('AutoMod auto-dismissed spam report & notified reporter', 'success');
        await loadOverview();
        return;
      }
      if (res.autoAction === 'quarantined_paste') {
        showToast('AutoMod auto-quarantined critical paste & notified reporter', 'success');
        await Promise.all([loadOverview(), onDataChanged()]);
        return;
      }
      setReports((prev) => prev.map((r) => (r.id === reportId ? res.report : r)));
      const am = res.report.autoModCheck;
      showToast(
        am?.aiPowered
          ? `Smart AutoMod checked in ${am.aiLatencyMs ?? 0}ms — ${am.aiSeverityLabel || am.verdict}`
          : 'AutoMod check updated',
        'success'
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Smart AutoMod check failed', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleAiScanAllReports = async () => {
    setAiScanningReports(true);
    try {
      const res = await api.runAiScanAllReports(authToken);
      await Promise.all([loadOverview(), onDataChanged()]);
      const autoParts: string[] = [];
      if (res.autoDismissed) autoParts.push(`${res.autoDismissed} auto-dismissed`);
      if (res.autoQuarantined) autoParts.push(`${res.autoQuarantined} auto-quarantined`);
      const autoDetail = autoParts.length > 0 ? ` · ${autoParts.join(', ')}` : '';
      const detail = `${res.checked} checked (${res.flagged} flagged, ${res.spamReports} spam)${autoDetail} · ${res.avgLatencyMs}ms avg`;
      showToast(`Smart scan complete — ${detail}`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Smart batch scan failed', 'error');
    } finally {
      setAiScanningReports(false);
    }
  };

  const handleDeleteReportedPaste = async (pasteId: string, reportId: string) => {
    setBusyId(reportId);
    try {
      await api.deletePaste(pasteId, authToken);
      setReports((prev) => prev.filter((r) => r.pasteId !== pasteId));
      showToast('Paste deleted — reporters notified of action taken', 'success');
      await onDataChanged();
      await loadOverview();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to delete paste', 'error');
    } finally {
      setBusyId(null);
    }
  };

  // Upgrade handlers
  const handleReviewUpgrade = async (requestId: string, action: 'approve' | 'reject') => {
    setBusyId(requestId);
    try {
      await api.reviewUpgradeRequest(requestId, action, authToken);
      showToast(
        action === 'approve' ? 'Upgrade approved and rank updated' : 'Upgrade request rejected',
        'success'
      );
      await onDataChanged();
      await loadOverview();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Review failed', 'error');
    } finally {
      setBusyId(null);
    }
  };

  // Paste inspector & bulk paste handlers
  const openPasteInspector = async (pasteId: string) => {
    setInspectPasteId(pasteId);
    setInspectPasteLoading(true);
    setInspectPasteData(null);
    try {
      const res = await api.getAdminPaste(pasteId, authToken);
      const p = res.paste;
      setInspectPasteData(p);
      setEditPasteTitle(p.title);
      setEditPasteAuthor(p.author);
      setEditPasteTags((p.tags || []).join(', '));
      setEditPasteVisibility(p.visibility || 'public');
      setEditPastePinned(Boolean(p.isPinned));
      setEditPastePinColor(p.pinColor || 'orange');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not inspect paste', 'error');
      setInspectPasteId(null);
    } finally {
      setInspectPasteLoading(false);
    }
  };

  const handleSavePasteInspector = async (extraPayload?: {
    clearPassword?: boolean;
    clearComments?: boolean;
  }) => {
    if (!inspectPasteData) return;
    setPasteInspectorBusy(true);
    try {
      const parsedTags = editPasteTags
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean);
      const res = await api.adminUpdatePaste(
        inspectPasteData.id,
        {
          title: editPasteTitle.trim() || 'Untitled Paste',
          author: editPasteAuthor.trim() || 'Anonymous',
          tags: parsedTags,
          visibility: editPasteVisibility,
          isPinned: editPasteVisibility === 'public' ? editPastePinned : false,
          pinColor: editPastePinColor,
          ...extraPayload,
        },
        authToken
      );
      setInspectPasteData(res.paste);
      setEditPasteTitle(res.paste.title);
      setEditPasteAuthor(res.paste.author);
      setEditPasteTags((res.paste.tags || []).join(', '));
      setEditPasteVisibility(res.paste.visibility || 'public');
      setEditPastePinned(Boolean(res.paste.isPinned));
      showToast('Paste moderation changes saved', 'success');
      await onDataChanged();
      await loadOverview();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update paste', 'error');
    } finally {
      setPasteInspectorBusy(false);
    }
  };

  const handleAdminPasteUpdate = async (
    pasteId: string,
    payload: {
      isPinned?: boolean;
      pinColor?: 'orange' | 'blue' | 'purple' | 'gold' | 'red';
      visibility?: PasteVisibility;
    }
  ) => {
    setBusyId(pasteId);
    try {
      await api.adminUpdatePaste(pasteId, payload, authToken);
      showToast('Paste updated', 'success');
      await onDataChanged();
      await loadOverview();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update paste', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleAdminDeletePaste = async (pasteId: string) => {
    setBusyId(pasteId);
    try {
      await api.deletePaste(pasteId, authToken);
      setSelectedPasteIds((prev) => prev.filter((id) => id !== pasteId));
      if (inspectPasteId === pasteId) setInspectPasteId(null);
      showToast('Paste deleted', 'success');
      await onDataChanged();
      await loadOverview();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to delete paste', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleBulkPastes = async (
    action:
      | 'delete'
      | 'pin'
      | 'unpin'
      | 'visibility-public'
      | 'visibility-unlisted'
      | 'visibility-private'
  ) => {
    if (selectedPasteIds.length === 0) return;
    setBulkPasteBusy(true);
    try {
      const res = await api.adminBulkPastes({ pasteIds: selectedPasteIds, action }, authToken);
      setSelectedPasteIds([]);
      setConfirmBulkDeletePastes(false);
      showToast(`Applied bulk action to ${res.affectedCount} paste(s)`, 'success');
      await onDataChanged();
      await loadOverview();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Bulk paste action failed', 'error');
    } finally {
      setBulkPasteBusy(false);
    }
  };

  // User inspector & moderation handlers
  const openUserInspector = async (userId: number) => {
    setInspectUserId(userId);
    setInspectUserLoading(true);
    setInspectUserDetails(null);
    setInspectUserTab('pastes');
    setDeleteUserConfirmName('');
    setDeleteUserWithPastes(false);
    try {
      const details = await api.getAdminUserDetails(userId, authToken);
      setInspectUserDetails(details);
      setRenameInput(details.user.username);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not inspect user', 'error');
      setInspectUserId(null);
    } finally {
      setInspectUserLoading(false);
    }
  };

  const refreshInspectedUser = async (userId: number) => {
    try {
      const details = await api.getAdminUserDetails(userId, authToken);
      setInspectUserDetails(details);
      setRenameInput(details.user.username);
    } catch {
      // Ignore if account was deleted
    }
  };

  const handleRankChange = async (userId: number, rank: UserRank) => {
    setBusyId(userId);
    try {
      await api.setUserRank(userId, rank, authToken);
      showToast(`Updated rank to ${rank}`, 'success');
      await onDataChanged();
      await loadOverview();
      if (inspectUserId === userId) await refreshInspectedUser(userId);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not update rank', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleAdminRenameUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inspectUserDetails || !renameInput.trim()) return;
    setUserActionBusy(true);
    try {
      const res = await api.adminRenameUser(
        inspectUserDetails.user.id,
        renameInput.trim(),
        authToken
      );
      showToast(`Renamed user to ${res.user.username}`, 'success');
      await onDataChanged();
      await loadOverview();
      await refreshInspectedUser(inspectUserDetails.user.id);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not rename user', 'error');
    } finally {
      setUserActionBusy(false);
    }
  };

  const handleRevokeUserSessions = async (userId: number) => {
    setUserActionBusy(true);
    try {
      const res = await api.revokeUserSessions(userId, authToken);
      showToast(`Revoked ${res.revokedCount} active session(s)`, 'success');
      await loadOverview();
      if (inspectUserId === userId) await refreshInspectedUser(userId);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not revoke sessions', 'error');
    } finally {
      setUserActionBusy(false);
    }
  };

  const handleClearUserProfile = async (userId: number) => {
    setUserActionBusy(true);
    try {
      await api.clearUserProfile(userId, authToken);
      showToast('Cleared user bio, avatar, and custom color', 'success');
      await onDataChanged();
      await loadOverview();
      if (inspectUserId === userId) await refreshInspectedUser(userId);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not clear profile', 'error');
    } finally {
      setUserActionBusy(false);
    }
  };

  const handleDeleteUserAccount = async () => {
    if (!inspectUserDetails) return;
    if (deleteUserConfirmName.trim() !== inspectUserDetails.user.username) {
      showToast('Type the exact username to confirm deletion', 'error');
      return;
    }
    setUserActionBusy(true);
    try {
      const res = await api.deleteUserAccount(
        inspectUserDetails.user.id,
        deleteUserWithPastes,
        authToken
      );
      setInspectUserId(null);
      setInspectUserDetails(null);
      setSelectedUserIds((prev) => prev.filter((id) => id !== inspectUserDetails.user.id));
      showToast(`Account "${res.deletedUsername}" permanently deleted`, 'success');
      await onDataChanged();
      await loadOverview();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not delete account', 'error');
    } finally {
      setUserActionBusy(false);
    }
  };

  const handleBanSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!banTarget) return;
    setBanSubmitting(true);
    try {
      await api.banUser(banTarget.id, banReason.trim(), authToken);
      showToast(`${banTarget.username} has been banned`, 'success');
      const targetId = banTarget.id;
      setBanTarget(null);
      setBanReason('');
      await onDataChanged();
      await loadOverview();
      if (inspectUserId === targetId) await refreshInspectedUser(targetId);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not ban user', 'error');
    } finally {
      setBanSubmitting(false);
    }
  };

  const handleUnban = async (user: UserProfile) => {
    setBusyId(user.id);
    try {
      await api.unbanUser(user.id, authToken);
      showToast(`${user.username} has been unbanned`, 'success');
      await onDataChanged();
      await loadOverview();
      if (inspectUserId === user.id) await refreshInspectedUser(user.id);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not unban user', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleBulkUsers = async (action: 'ban' | 'unban' | 'revoke-sessions') => {
    if (selectedUserIds.length === 0) return;
    setBulkUserBusy(true);
    try {
      const res = await api.adminBulkUsers(
        {
          userIds: selectedUserIds,
          action,
          reason: action === 'ban' ? bulkUserReason.trim() : undefined,
        },
        authToken
      );
      setSelectedUserIds([]);
      if (action === 'ban') setBulkUserReason('');
      showToast(
        `Applied to ${res.affectedCount} user(s)${res.skippedCount > 0 ? ` (${res.skippedCount} skipped)` : ''}`,
        'success'
      );
      await onDataChanged();
      await loadOverview();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Bulk user action failed', 'error');
    } finally {
      setBulkUserBusy(false);
    }
  };

  const handleOpenResetPassword = (user: UserProfile) => {
    setResetTarget(user);
    setResetPasswordInput(generateTempPassword(16));
    setResetCompletedCreds(null);
  };

  const handleResetPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetTarget) return;
    if (resetPasswordInput.length < 8 || resetPasswordInput.length > 128) {
      showToast('Temporary password must be 8-128 characters', 'error');
      return;
    }
    setResetSubmitting(true);
    try {
      await api.resetUserPassword(resetTarget.id, resetPasswordInput, authToken);
      setResetCompletedCreds({
        username: resetTarget.username,
        password: resetPasswordInput,
      });
      showToast(`Password reset for ${resetTarget.username}`, 'success');
      await loadOverview();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not reset password', 'error');
    } finally {
      setResetSubmitting(false);
    }
  };

  const handleCopyCreds = async () => {
    if (!resetCompletedCreds) return;
    try {
      await navigator.clipboard.writeText(
        `Username: ${resetCompletedCreds.username}\nTemporary Password: ${resetCompletedCreds.password}`
      );
      showToast('Credentials copied to clipboard', 'success');
    } catch {
      showToast('Could not copy automatically', 'error');
    }
  };

  // Broadcast, Banner & Site Links handlers
  const handleSendBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!broadcastTitle.trim() || !broadcastMessage.trim()) {
      showToast('Title and message are required', 'error');
      return;
    }
    if (broadcastLinkUrl.trim() && !isSafeBannerLink(broadcastLinkUrl)) {
      showToast('Broadcast link URL must start with https://, http://, or /', 'error');
      return;
    }
    setBroadcastBusy(true);
    try {
      const res = await api.sendAdminBroadcast(
        {
          title: broadcastTitle.trim(),
          message: broadcastMessage.trim(),
          linkUrl: broadcastLinkUrl.trim() || '/',
          targetGroup: broadcastTarget,
        },
        authToken
      );
      setBroadcastTitle('');
      setBroadcastMessage('');
      setBroadcastLinkUrl('/');
      showToast(
        `Broadcast delivered to ${res.recipientCount} active user${res.recipientCount === 1 ? '' : 's'}`,
        'success'
      );
      await loadOverview();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Broadcast failed', 'error');
    } finally {
      setBroadcastBusy(false);
    }
  };

  const handleSaveBanner = async (e: React.FormEvent) => {
    e.preventDefault();
    if (bannerLinkUrl.trim() && !isSafeBannerLink(bannerLinkUrl)) {
      showToast('Banner link URL must start with https://, http://, or /', 'error');
      return;
    }
    setSavingBanner(true);
    try {
      const res = await api.updateAnnouncement(
        {
          message: bannerMessage.trim(),
          linkText: bannerLinkText.trim(),
          linkUrl: bannerLinkUrl.trim(),
          enabled: bannerEnabled && Boolean(bannerMessage.trim()),
        },
        authToken
      );
      onAnnouncementUpdated(res.announcement);
      showToast(
        res.announcement.enabled ? 'Announcement banner published' : 'Announcement banner hidden',
        'success'
      );
      await loadOverview();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save announcement', 'error');
    } finally {
      setSavingBanner(false);
    }
  };

  const handleSaveSiteLinks = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingLinks(true);
    try {
      const res = await api.updateSiteLinks(
        {
          telegramChannelLabel: channelLabelInput.trim(),
          telegramChannelUrl: channelUrlInput.trim(),
          telegramChatLabel: chatLabelInput.trim(),
          telegramChatUrl: chatUrlInput.trim(),
          supportTelegramUrl: supportUrlInput.trim(),
        },
        authToken
      );
      onSiteLinksUpdated(res.links);
      showToast('Telegram links updated across homepage and Upgrade', 'success');
      await loadOverview();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update Telegram links', 'error');
    } finally {
      setSavingLinks(false);
    }
  };

  const handleSelectSiteTheme = async (themeId: SiteThemeId) => {
    if (savingThemeId) return;
    if (siteTheme.theme === themeId) return;
    setSavingThemeId(themeId);
    try {
      const res = await api.updateSiteTheme(themeId, authToken);
      onSiteThemeUpdated(res.siteTheme);
      const label =
        SITE_THEME_OPTIONS.find((opt) => opt.id === themeId)?.name ?? themeId;
      showToast(`Site theme switched to ${label}`, 'success');
      await loadOverview();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to switch site theme', 'error');
    } finally {
      setSavingThemeId(null);
    }
  };

  // Security settings & Backup handlers
  const handleAddKeyword = () => {
    const cleaned = newKeywordInput.trim().slice(0, 60);
    if (cleaned.length < 2) {
      showToast('Keyword must be at least 2 characters', 'error');
      return;
    }
    if (
      settingsForm.blockedKeywords.some((k) => k.toLowerCase() === cleaned.toLowerCase())
    ) {
      setNewKeywordInput('');
      return;
    }
    if (settingsForm.blockedKeywords.length >= 50) {
      showToast('Maximum 50 blocked keywords supported', 'error');
      return;
    }
    setSettingsForm((prev) => ({
      ...prev,
      blockedKeywords: [...prev.blockedKeywords, cleaned],
    }));
    setNewKeywordInput('');
  };

  const handleSaveSiteSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    try {
      const res = await api.updateSiteSettings(settingsForm, authToken);
      setSiteSettings(res.siteSettings);
      setSettingsForm(res.siteSettings);
      showToast('Security & moderation settings saved', 'success');
      await loadOverview();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save settings', 'error');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleDownloadBackup = async () => {
    setExportingBackup(true);
    try {
      const data = await api.exportAdminBackup(authToken);
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `wdnc-backup-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      showToast('Database backup downloaded', 'success');
      await loadOverview();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to export backup', 'error');
    } finally {
      setExportingBackup(false);
    }
  };

  // Audit Log handlers
  const handleExportAuditCsv = () => {
    const header = ['Timestamp', 'Actor', 'Rank', 'Action', 'Target', 'Details'];
    const rows = filteredLogs.map((entry) => [
      escapeCsvCell(entry.createdAt),
      escapeCsvCell(entry.actor),
      escapeCsvCell(entry.actorRank),
      escapeCsvCell(entry.action),
      escapeCsvCell(entry.target),
      escapeCsvCell(entry.details || ''),
    ]);
    const csv = [header.map(escapeCsvCell).join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `wdnc-audit-log-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast(`Exported ${filteredLogs.length} audit row(s) to CSV`, 'success');
  };

  const handleClearAuditLogs = async () => {
    setBusyId('clear-logs');
    try {
      await api.clearAuditLogs(authToken);
      setConfirmClearLogs(false);
      showToast('Audit log cleared', 'success');
      await loadOverview();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to clear audit log', 'error');
    } finally {
      setBusyId(null);
    }
  };

  if (!hasAdminAccount) {
    return (
      <div className="max-w-xl mx-auto mt-8 border border-[#202020] bg-[#0a0a0a] p-6">
        <div className="flex items-center gap-2.5 text-white mb-3">
          <Shield className="w-5 h-5 text-red-400" />
          <h1 className="text-lg font-semibold">Initial Admin Setup</h1>
        </div>
        <p className="text-sm text-[#aaaaaa] leading-relaxed mb-5">
          No administrator account exists yet. Sign in or create an account to claim the initial{' '}
          <span className="text-red-400 font-medium">Admin</span> rank for this WDNC workspace.
        </p>
        <button
          type="button"
          onClick={handleClaimAdmin}
          disabled={claiming}
          className="h-10 px-5 text-sm font-medium bg-[#141414] hover:bg-[#1f1f1f] text-white border border-[#2d2d2d] disabled:opacity-50 transition-colors cursor-pointer"
        >
          {claiming
            ? 'Activating...'
            : currentUser
              ? `Claim Admin as ${currentUser.username}`
              : 'Create Account & Claim Admin'}
        </button>
      </div>
    );
  }

  if (!currentUser || !isStaff) {
    return (
      <div className="max-w-xl mx-auto mt-8 border border-[#202020] bg-[#0a0a0a] p-6 text-center">
        <Shield className="w-7 h-7 text-[#666666] mx-auto mb-3" />
        <h1 className="text-base font-semibold text-white mb-2">Staff Access Required</h1>
        <p className="text-xs text-[#999999] mb-5">
          Sign in with an Admin, Manager, or Mod account to open the moderation console.
        </p>
        {!currentUser && (
          <button
            type="button"
            onClick={() => onOpenLogin('login')}
            className="h-10 px-5 text-xs font-medium bg-[#141414] hover:bg-[#1e1e1e] text-white border border-[#2c2c2c] transition-colors cursor-pointer"
          >
            Login
          </button>
        )}
      </div>
    );
  }

  const openTicketsCount = tickets.filter((t) => t.status === 'open').length;
  const openAppealsCount = tickets.filter((t) => t.status === 'open' && t.category === 'appeal').length;
  const pendingUpgradesCount = upgradeRequests.filter((r) => r.status === 'pending').length;

  const navGroups: {
    group: string;
    items: {
      id: AdminSection;
      label: string;
      icon: React.ReactNode;
      count?: number;
      highlight?: boolean;
      hidden?: boolean;
    }[];
  }[] = [
    {
      group: 'Workspace',
      items: [
        {
          id: 'overview',
          label: 'Overview',
          icon: <LayoutDashboard className="w-4 h-4" />,
        },
      ],
    },
    {
      group: 'Moderation Queues',
      items: [
        {
          id: 'tickets',
          label: 'Support Tickets',
          icon: <LifeBuoy className="w-4 h-4" />,
          count: openTicketsCount,
          highlight: openTicketsCount > 0,
        },
        {
          id: 'reports',
          label: 'Paste Reports',
          icon: <Flag className="w-4 h-4" />,
          count: reports.length,
          highlight: reports.length > 0,
        },
        {
          id: 'requests',
          label: 'Upgrade Requests',
          icon: <Shield className="w-4 h-4" />,
          count: pendingUpgradesCount,
          highlight: pendingUpgradesCount > 0,
          hidden: !canManageUpgrades,
        },
      ],
    },
    {
      group: 'Directory',
      items: [
        {
          id: 'pastes',
          label: 'Pastes',
          icon: <FileText className="w-4 h-4" />,
          count: pastes.length,
        },
        {
          id: 'storage',
          label: 'Cloud Storage',
          icon: <HardDrive className="w-4 h-4" />,
          count: stats.totalCloudFiles,
        },
        {
          id: 'users',
          label: 'Users',
          icon: <Users className="w-4 h-4" />,
          count: users.length,
        },
      ],
    },
    {
      group: 'Platform & Logs',
      items: [
        {
          id: 'broadcast',
          label: 'Broadcast & Banner',
          icon: <Megaphone className="w-4 h-4" />,
          hidden: !canManageRoles,
        },
        {
          id: 'themes',
          label: 'Site Theme',
          icon: <Sparkles className="w-4 h-4" />,
          hidden: !canManageRoles,
        },
        {
          id: 'activity',
          label: 'Live Activity',
          icon: <Activity className="w-4 h-4" />,
          hidden: !canManageRoles,
        },
        {
          id: 'bots',
          label: 'Site Bots',
          icon: <Bot className="w-4 h-4" />,
          hidden: !canManageRoles,
        },
        {
          id: 'moderation',
          label: 'Security & Backup',
          icon: <SlidersHorizontal className="w-4 h-4" />,
          hidden: !canManageRoles,
        },
        {
          id: 'log',
          label: 'Audit Log',
          icon: <History className="w-4 h-4" />,
          count: auditLogs.length,
        },
      ],
    },
  ];

  const flatNavItems = navGroups.flatMap((g) => g.items.filter((i) => !i.hidden));
  const currentMeta = SECTION_META[section];

  const closeGlobalSearch = useCallback(() => {
    setGlobalSearchOpen(false);
    setGlobalSearchIndex(0);
  }, []);

  const openGlobalSearch = useCallback(() => {
    setGlobalSearchOpen(true);
    setGlobalSearchIndex(0);
    window.setTimeout(() => globalSearchInputRef.current?.focus(), 20);
  }, []);

  // Keyboard shortcuts: Ctrl/Cmd+K or "/" opens all-in-one search
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (globalSearchOpen) {
          closeGlobalSearch();
        } else {
          openGlobalSearch();
        }
        return;
      }
      if (globalSearchOpen && e.key === 'Escape') {
        e.preventDefault();
        closeGlobalSearch();
        return;
      }
      if (!globalSearchOpen && e.key === '/') {
        const tag = (e.target as HTMLElement | null)?.tagName;
        const isEditable =
          tag === 'INPUT' ||
          tag === 'TEXTAREA' ||
          tag === 'SELECT' ||
          Boolean((e.target as HTMLElement | null)?.isContentEditable);
        if (!isEditable && !e.ctrlKey && !e.metaKey && !e.altKey) {
          e.preventDefault();
          openGlobalSearch();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [globalSearchOpen, openGlobalSearch, closeGlobalSearch]);

  const globalSearchData = useMemo(() => {
    const q = globalSearchQuery.trim().toLowerCase();
    const rawQ = globalSearchQuery.trim();
    const cleanId = q.startsWith('#') ? q.slice(1) : q;

    const usersItems: GlobalSearchResultItem[] = [];
    const pastesItems: GlobalSearchResultItem[] = [];
    const ticketsItems: GlobalSearchResultItem[] = [];
    const reportsItems: GlobalSearchResultItem[] = [];
    const requestsItems: GlobalSearchResultItem[] = [];
    const logsItems: GlobalSearchResultItem[] = [];
    const pagesItems: GlobalSearchResultItem[] = [];

    const matchScore = (primary: string, secondary: string): number => {
      if (!q) return 1;
      const p = primary.toLowerCase();
      const s = secondary.toLowerCase();
      if (p === q || p === cleanId) return 100;
      if (p.startsWith(q)) return 80;
      if (p.includes(q)) return 60;
      if (s.includes(q)) return 30;
      return 0;
    };

    // Users
    for (const u of users) {
      const secondary = `#${u.id} ${u.rank} ${u.isBanned ? 'banned' : 'active'} ${u.bio || ''}`;
      const score = matchScore(u.username, secondary);
      if (score > 0 || (q && String(u.id) === cleanId)) {
        usersItems.push({
          key: `user-${u.id}`,
          group: 'users',
          title: u.username,
          subtitle: `#${u.id} · ${u.rank} · ${u.pastesCount} pastes${u.banReason ? ` · ${u.banReason}` : ''}`,
          actionLabel: 'Inspect',
          badge: u.isBanned ? 'Banned' : u.rank !== 'Member' ? u.rank : undefined,
          badgeTone: u.isBanned ? 'danger' : 'muted',
          icon: <Users className="w-3.5 h-3.5" />,
          score: String(u.id) === cleanId ? 95 : score,
          onSelect: () => {
            closeGlobalSearch();
            void openUserInspector(u.id);
          },
        });
      }
    }

    // Pastes
    for (const p of pastes) {
      const tagsText = (p.tags || []).join(' ');
      const secondary = `${p.id} ${p.author} ${p.visibility || 'public'} ${p.mimeType || ''} ${tagsText} ${p.isPinned ? 'pinned' : ''} ${p.content || ''}`;
      const score = matchScore(p.title, secondary);
      if (score > 0) {
        pastesItems.push({
          key: `paste-${p.id}`,
          group: 'pastes',
          title: p.title || '(Untitled paste)',
          subtitle: `by ${p.author} · ${p.visibility || 'public'} · ${p.views} views${tagsText ? ` · #${p.tags?.slice(0, 2).join(' #')}` : ''}`,
          actionLabel: 'Inspect',
          badge: p.isPinned ? 'Pinned' : p.visibility && p.visibility !== 'public' ? p.visibility : undefined,
          badgeTone: p.isPinned ? 'accent' : 'muted',
          icon: <FileText className="w-3.5 h-3.5" />,
          score,
          onSelect: () => {
            closeGlobalSearch();
            void openPasteInspector(p.id);
          },
        });
      }
    }

    // Tickets & Ban Appeals
    for (const t of tickets) {
      const messagesText = t.messages.map((m) => m.text).join(' ');
      const secondary = `#${t.number} ${t.id} ${t.author} ${t.category} ${t.status} ${t.priority} ${messagesText}`;
      const isNumMatch = cleanId.length > 0 && String(t.number) === cleanId;
      const score = isNumMatch ? 100 : matchScore(t.subject, secondary);
      if (score > 0) {
        ticketsItems.push({
          key: `ticket-${t.id}`,
          group: 'tickets',
          title: `#${t.number} ${t.subject}`,
          subtitle: `${t.author} · ${t.category === 'appeal' ? 'Ban appeal' : t.category} · ${t.status} · ${t.messages.length} msgs`,
          actionLabel: 'Open',
          badge:
            t.category === 'appeal'
              ? 'Appeal'
              : t.status === 'open'
                ? 'Open'
                : undefined,
          badgeTone: t.category === 'appeal' ? 'danger' : t.status === 'open' ? 'warn' : 'muted',
          icon: <LifeBuoy className="w-3.5 h-3.5" />,
          score,
          onSelect: () => {
            closeGlobalSearch();
            setSection('tickets');
            setTicketFilter('all');
            setTicketSearch('');
            setSelectedTicketId(t.id);
          },
        });
      }
    }

    // Reports
    for (const r of reports) {
      const secondary = `${r.pasteId} ${r.reporter} ${r.details || ''}`;
      const score = matchScore(r.reason, secondary);
      if (score > 0) {
        reportsItems.push({
          key: `report-${r.id}`,
          group: 'reports',
          title: r.reason,
          subtitle: `Paste ${r.pasteId} · reported by ${r.reporter}${r.details ? ` · ${r.details.slice(0, 60)}` : ''}`,
          actionLabel: 'Review',
          badge: 'Flag',
          badgeTone: 'danger',
          icon: <Flag className="w-3.5 h-3.5" />,
          score,
          onSelect: () => {
            closeGlobalSearch();
            setSection('reports');
          },
        });
      }
    }

    // Upgrade requests
    for (const req of upgradeRequests) {
      const secondary = `${req.currentRank} ${req.requestedTier} ${req.status} ${req.note || ''}`;
      const score = matchScore(req.username, secondary);
      if (score > 0) {
        requestsItems.push({
          key: `req-${req.id}`,
          group: 'requests',
          title: `${req.username} → ${req.requestedTier}`,
          subtitle: `From ${req.currentRank} · ${req.status}${req.note ? ` · ${req.note.slice(0, 50)}` : ''}`,
          actionLabel: 'View',
          badge: req.status === 'pending' ? 'Pending' : req.status,
          badgeTone: req.status === 'pending' ? 'warn' : 'muted',
          icon: <ArrowUpCircle className="w-3.5 h-3.5" />,
          score,
          onSelect: () => {
            closeGlobalSearch();
            setSection('requests');
            setRequestFilter('all');
          },
        });
      }
    }

    // Audit Logs
    if (q) {
      for (const l of auditLogs) {
        const secondary = `${l.actor} ${l.actorRank} ${l.target} ${l.details || ''}`;
        const score = matchScore(l.action, secondary);
        if (score > 0) {
          logsItems.push({
            key: `log-${l.id}`,
            group: 'logs',
            title: l.action,
            subtitle: `${l.actor} (${l.actorRank}) · ${l.target} · ${formatShortDate(l.createdAt)}`,
            actionLabel: 'Filter',
            icon: <History className="w-3.5 h-3.5" />,
            score,
            onSelect: () => {
              closeGlobalSearch();
              setSection('log');
              setLogCategory('all');
              setLogSearch(rawQ);
            },
          });
        }
      }
    }

    // Pages & Theme quick actions
    for (const nav of flatNavItems) {
      const meta = SECTION_META[nav.id];
      const score = matchScore(nav.label, meta.subtitle);
      if (score > 0) {
        pagesItems.push({
          key: `page-${nav.id}`,
          group: 'pages',
          title: nav.label,
          subtitle: meta.subtitle,
          actionLabel: section === nav.id ? 'Current' : 'Go',
          icon: nav.icon,
          score: score - 5,
          onSelect: () => {
            closeGlobalSearch();
            setSection(nav.id);
          },
        });
      }
    }

    if (canManageRoles && q) {
      for (const opt of SITE_THEME_OPTIONS) {
        const score = matchScore(`${opt.name} theme`, `${opt.description} seasonal theme`);
        if (score > 0) {
          pagesItems.push({
            key: `theme-${opt.id}`,
            group: 'pages',
            title: `Theme: ${opt.name}`,
            subtitle: opt.description,
            actionLabel: siteTheme.theme === opt.id ? 'Active' : 'Apply',
            badge: siteTheme.theme === opt.id ? 'Active' : undefined,
            badgeTone: 'accent',
            icon: <Sparkles className="w-3.5 h-3.5" />,
            score: score + 5,
            onSelect: () => {
              closeGlobalSearch();
              if (siteTheme.theme === opt.id) {
                setSection('themes');
              } else {
                void handleSelectSiteTheme(opt.id);
              }
            },
          });
        }
      }
    }

    usersItems.sort((a, b) => b.score - a.score);
    pastesItems.sort((a, b) => b.score - a.score);
    ticketsItems.sort((a, b) => b.score - a.score);
    reportsItems.sort((a, b) => b.score - a.score);
    requestsItems.sort((a, b) => b.score - a.score);
    logsItems.sort((a, b) => b.score - a.score);
    pagesItems.sort((a, b) => b.score - a.score);

    const byGroup: Record<Exclude<GlobalSearchTab, 'all'>, GlobalSearchResultItem[]> = {
      users: usersItems,
      pastes: pastesItems,
      tickets: ticketsItems,
      reports: reportsItems,
      requests: requestsItems,
      logs: logsItems,
      pages: pagesItems,
    };

    const counts: Record<GlobalSearchTab, number> = {
      all:
        usersItems.length +
        pastesItems.length +
        ticketsItems.length +
        reportsItems.length +
        requestsItems.length +
        logsItems.length +
        pagesItems.length,
      users: usersItems.length,
      pastes: pastesItems.length,
      tickets: ticketsItems.length,
      reports: reportsItems.length,
      requests: requestsItems.length,
      logs: logsItems.length,
      pages: pagesItems.length,
    };

    const visibleList =
      globalSearchTab === 'all'
        ? q
          ? [
              ...usersItems.slice(0, 6),
              ...pastesItems.slice(0, 6),
              ...ticketsItems.slice(0, 6),
              ...reportsItems.slice(0, 5),
              ...requestsItems.slice(0, 5),
              ...logsItems.slice(0, 5),
              ...pagesItems.slice(0, 5),
            ]
          : [
              ...pagesItems,
              ...ticketsItems.filter((i) => i.badge === 'Open' || i.badge === 'Appeal').slice(0, 4),
              ...reportsItems.slice(0, 3),
              ...requestsItems.filter((i) => i.badge === 'Pending').slice(0, 3),
            ]
        : byGroup[globalSearchTab].slice(0, 40);

    return { byGroup, counts, visibleList, hasQuery: Boolean(q) };
  }, [
    globalSearchQuery,
    globalSearchTab,
    users,
    pastes,
    tickets,
    reports,
    upgradeRequests,
    auditLogs,
    flatNavItems,
    canManageRoles,
    section,
    siteTheme.theme,
    closeGlobalSearch,
  ]);

  const clampedGlobalSearchIndex = Math.min(
    globalSearchIndex,
    Math.max(0, globalSearchData.visibleList.length - 1)
  );

  // Keep keyboard-selected result scrolled into view
  useEffect(() => {
    if (!globalSearchOpen) return;
    const container = globalSearchListRef.current;
    if (!container) return;
    const el = container.querySelector<HTMLElement>(
      `[data-search-idx="${clampedGlobalSearchIndex}"]`
    );
    el?.scrollIntoView({ block: 'nearest' });
  }, [clampedGlobalSearchIndex, globalSearchOpen]);

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-6 py-5">
      <div className="grid grid-cols-1 lg:grid-cols-[232px_minmax(0,1fr)] gap-5 items-start">
        {/* Desktop Sidebar */}
        <aside className="hidden lg:block border border-[#202020] bg-[#0a0a0a] sticky top-4">
          <div className="px-4 py-3.5 border-b border-[#1c1c1c]">
            <div className="flex items-center gap-2 text-xs font-semibold text-white">
              <Shield className="w-4 h-4 text-[#00aaff]" />
              <span>Admin Console</span>
            </div>
            <p className="mt-1 text-[11px] text-[#888888] truncate">
              {currentUser.username} · {currentUser.rank}
            </p>
            {siteSettings.readOnlyMode && (
              <p className="mt-2 text-[11px] font-medium text-amber-400">
                Read-only safeguard active
              </p>
            )}
          </div>

          <nav className="py-2 divide-y divide-[#171717]" aria-label="Admin sections">
            {navGroups.map((grp) => {
              const visible = grp.items.filter((i) => !i.hidden);
              if (visible.length === 0) return null;
              return (
                <div key={grp.group} className="py-2">
                  <div className="px-4 pb-1.5 text-[10px] font-medium uppercase tracking-wider text-[#666666]">
                    {grp.group}
                  </div>
                  <div className="space-y-0.5">
                    {visible.map((item) => {
                      const active = section === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => setSection(item.id)}
                          className={`w-full flex items-center justify-between px-4 py-2 text-xs transition-colors cursor-pointer focus:outline-none focus-visible:ring-1 focus-visible:ring-[#00aaff] ${
                            active
                              ? 'border-l-2 border-[#00aaff] bg-[#121212] text-white font-medium'
                              : 'border-l-2 border-transparent text-[#999999] hover:text-white hover:bg-[#0f0f0f]'
                          }`}
                        >
                          <span className="flex items-center gap-2.5 min-w-0">
                            <span className={active ? 'text-[#00aaff]' : 'text-[#666666]'}>
                              {item.icon}
                            </span>
                            <span className="truncate">{item.label}</span>
                          </span>
                          {item.count !== undefined && (
                            <span
                              className={`text-[11px] font-mono tabular-nums ${
                                item.highlight
                                  ? 'text-amber-400 font-semibold'
                                  : active
                                    ? 'text-[#bbbbbb]'
                                    : 'text-[#666666]'
                              }`}
                            >
                              {item.count}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </nav>
        </aside>

        {/* Main Workspace */}
        <div className="min-w-0 space-y-4">
          {/* Mobile Horizontal Nav */}
          <div className="lg:hidden flex items-center gap-1 overflow-x-auto border-b border-[#202020]">
            {flatNavItems.map((item) => {
              const active = section === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSection(item.id)}
                  className={`shrink-0 min-h-[44px] px-3.5 text-xs font-medium inline-flex items-center gap-1.5 border-b-2 transition-colors cursor-pointer ${
                    active
                      ? 'border-[#00aaff] text-white bg-[#101010]'
                      : 'border-transparent text-[#888888] hover:text-white'
                  }`}
                >
                  {item.icon}
                  <span>{item.label}</span>
                  {item.count !== undefined && (
                    <span className="text-[11px] font-mono tabular-nums text-[#777777]">
                      ({item.count})
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Contextual Breadcrumb Header + All-in-One Search */}
          <div className="border border-[#202020] bg-[#0a0a0a] px-4 py-3 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-xs text-[#777777]">
                  <button
                    type="button"
                    onClick={() => setSection('overview')}
                    className="hover:text-white transition-colors cursor-pointer"
                  >
                    Admin
                  </button>
                  <span>/</span>
                  <span className="text-white font-semibold">{currentMeta.label}</span>
                </div>
                <p className="mt-0.5 text-[11px] text-[#888888]">{currentMeta.subtitle}</p>
              </div>

              <div className="flex items-center gap-2">
                {isFullAdmin && (
                  <button
                    type="button"
                    onClick={handleDownloadBackup}
                    disabled={exportingBackup}
                    aria-label={exportingBackup ? 'Exporting JSON backup' : 'Download JSON backup'}
                    className="min-h-[42px] sm:min-h-[36px] px-3 text-xs font-medium bg-[#121212] hover:bg-[#1a1a1a] text-[#cccccc] hover:text-white border border-[#272727] inline-flex items-center gap-1.5 disabled:opacity-50 transition-colors cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">
                      {exportingBackup ? 'Exporting...' : 'JSON Backup'}
                    </span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void loadOverview()}
                  disabled={loading}
                  className="min-h-[42px] sm:min-h-[36px] px-3.5 text-xs font-medium bg-[#121212] hover:bg-[#1a1a1a] text-white border border-[#272727] inline-flex items-center gap-1.5 disabled:opacity-50 transition-colors cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                  <span>Refresh</span>
                </button>
              </div>
            </div>

            {/* All-in-One Search Trigger Bar */}
            <button
              type="button"
              onClick={openGlobalSearch}
              aria-label="Open all-in-one admin search"
              className="w-full min-h-[44px] sm:min-h-[38px] px-3 bg-[#111111] hover:bg-[#151515] border border-[#262626] hover:border-[#3a3a3a] flex items-center justify-between gap-3 text-left transition-colors cursor-pointer focus-visible:outline focus-visible:outline-1 focus-visible:outline-[#00aaff]"
            >
              <span className="flex items-center gap-2.5 min-w-0 text-xs text-[#777777]">
                <Search className="w-3.5 h-3.5 text-[#888888] shrink-0" />
                <span className="truncate">
                  {globalSearchQuery.trim()
                    ? `Search: "${globalSearchQuery.trim()}"`
                    : 'Search users, pastes, tickets, reports, logs, themes, or pages...'}
                </span>
              </span>
              <span className="hidden sm:inline-flex items-center gap-1 shrink-0 text-[10px] font-mono text-[#777777] border border-[#2a2a2a] bg-[#0a0a0a] px-1.5 py-0.5">
                Ctrl K
              </span>
            </button>
          </div>

          {loading ? (
            <div className="border border-[#202020] bg-[#0a0a0a] p-8 text-center text-xs text-[#777777]">
              Loading console data...
            </div>
          ) : (
            <>
              {/* OVERVIEW */}
              {section === 'overview' && (
                <div className="space-y-5">
                  {/* KPI Strip */}
                  <div className="grid grid-cols-2 lg:grid-cols-4 border border-[#202020] bg-[#0a0a0a] divide-y lg:divide-y-0 lg:divide-x divide-[#1c1c1c]">
                    <div className="p-4">
                      <div className="text-[11px] uppercase tracking-wider text-[#777777]">
                        Total Users
                      </div>
                      <div className="mt-1.5 text-2xl font-semibold text-white tabular-nums">
                        {stats.totalUsers}
                      </div>
                      <div className="mt-1.5 text-[11px] text-[#888888] tabular-nums">
                        {stats.newUsers24h} new 24h · {stats.activeSessionsCount} sessions ·{' '}
                        {stats.bannedUsers} banned
                      </div>
                    </div>

                    <div className="p-4">
                      <div className="text-[11px] uppercase tracking-wider text-[#777777]">
                        Total Pastes
                      </div>
                      <div className="mt-1.5 text-2xl font-semibold text-white tabular-nums">
                        {stats.totalPastes}
                      </div>
                      <div className="mt-1.5 text-[11px] text-[#888888] tabular-nums">
                        {stats.newPastes24h} new 24h · {stats.pinnedPastes} pinned ·{' '}
                        {stats.lockedPastes} locked
                      </div>
                    </div>

                    <div className="p-4">
                      <div className="text-[11px] uppercase tracking-wider text-[#777777]">
                        Total Views
                      </div>
                      <div className="mt-1.5 text-2xl font-semibold text-white tabular-nums">
                        {stats.totalViews.toLocaleString()}
                      </div>
                      <div className="mt-1.5 text-[11px] text-[#888888] tabular-nums">
                        {stats.totalUpvotes} upvotes · {stats.totalComments} comments
                      </div>
                    </div>

                    <div className="p-4">
                      <div className="text-[11px] uppercase tracking-wider text-[#777777]">
                        Open Moderation Queue
                      </div>
                      <div className="mt-1.5 text-2xl font-semibold text-white tabular-nums">
                        {stats.openTicketsCount + stats.openReportsCount + stats.pendingUpgradesCount}
                      </div>
                      <div className="mt-1.5 text-[11px] text-[#888888] tabular-nums">
                        {stats.openTicketsCount} tickets · {stats.openReportsCount} reports ·{' '}
                        {stats.pendingUpgradesCount} upgrades
                      </div>
                    </div>
                  </div>

                  {/* Two-Column Operations Grid */}
                  <div className="grid grid-cols-1 xl:grid-cols-[1.2fr_1fr] gap-5 items-start">
                    {/* Priority Queues & Rank Distribution */}
                    <div className="border border-[#202020] bg-[#0a0a0a] divide-y divide-[#1a1a1a]">
                      <div className="px-4 py-3 flex items-center justify-between">
                        <h2 className="text-xs font-semibold uppercase tracking-wider text-[#cccccc]">
                          Action Required
                        </h2>
                        <span className="text-[11px] text-[#777777] tabular-nums">
                          {stats.publicPastes} public · {stats.unlistedPastes} unlisted ·{' '}
                          {stats.privatePastes} private
                        </span>
                      </div>

                      <div className="divide-y divide-[#161616]">
                        <button
                          type="button"
                          onClick={() => {
                            setTicketFilter('appeal');
                            setSection('tickets');
                          }}
                          className="w-full px-4 py-3 flex items-center justify-between hover:bg-[#111111] transition-colors text-left cursor-pointer"
                        >
                          <div>
                            <div className="text-xs font-medium text-white">Open Ban Appeals</div>
                            <div className="text-[11px] text-[#888888]">
                              Appeals submitted by banned accounts awaiting review
                            </div>
                          </div>
                          <span
                            className={`text-sm font-mono tabular-nums font-semibold ${
                              openAppealsCount > 0 ? 'text-amber-400' : 'text-[#666666]'
                            }`}
                          >
                            {openAppealsCount}
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setTicketFilter('open');
                            setSection('tickets');
                          }}
                          className="w-full px-4 py-3 flex items-center justify-between hover:bg-[#111111] transition-colors text-left cursor-pointer"
                        >
                          <div>
                            <div className="text-xs font-medium text-white">
                              Open Support Tickets
                            </div>
                            <div className="text-[11px] text-[#888888]">
                              Unanswered threads requiring a staff response
                            </div>
                          </div>
                          <span
                            className={`text-sm font-mono tabular-nums font-semibold ${
                              openTicketsCount > 0 ? 'text-[#00aaff]' : 'text-[#666666]'
                            }`}
                          >
                            {openTicketsCount}
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() => setSection('reports')}
                          className="w-full px-4 py-3 flex items-center justify-between hover:bg-[#111111] transition-colors text-left cursor-pointer"
                        >
                          <div>
                            <div className="text-xs font-medium text-white">Paste Reports</div>
                            <div className="text-[11px] text-[#888888]">
                              Flagged pastes queued for moderation review
                            </div>
                          </div>
                          <span
                            className={`text-sm font-mono tabular-nums font-semibold ${
                              reports.length > 0 ? 'text-red-400' : 'text-[#666666]'
                            }`}
                          >
                            {reports.length}
                          </span>
                        </button>

                        {canManageUpgrades && (
                          <button
                            type="button"
                            onClick={() => {
                              setRequestFilter('pending');
                              setSection('requests');
                            }}
                            className="w-full px-4 py-3 flex items-center justify-between hover:bg-[#111111] transition-colors text-left cursor-pointer"
                          >
                            <div>
                              <div className="text-xs font-medium text-white">
                                Pending Upgrade Requests
                              </div>
                              <div className="text-[11px] text-[#888888]">
                                Tier upgrades waiting for Admin/Manager decision
                              </div>
                            </div>
                            <span
                              className={`text-sm font-mono tabular-nums font-semibold ${
                                pendingUpgradesCount > 0 ? 'text-emerald-400' : 'text-[#666666]'
                              }`}
                            >
                              {pendingUpgradesCount}
                            </span>
                          </button>
                        )}
                      </div>

                      <div className="p-4">
                        <div className="flex items-center justify-between mb-3">
                          <h3 className="text-xs font-semibold uppercase tracking-wider text-[#cccccc]">
                            Rank Distribution
                          </h3>
                          <span className="text-[11px] text-[#777777] tabular-nums">
                            {stats.staffUsers} staff
                          </span>
                        </div>
                        {rankDistribution.length === 0 ? (
                          <p className="text-xs text-[#666666]">No accounts recorded yet.</p>
                        ) : (
                          <div className="space-y-2">
                            {rankDistribution.map((row) => (
                              <div key={row.rank} className="space-y-1">
                                <div className="flex items-center justify-between text-[11px]">
                                  <span className="text-[#cccccc] font-medium">{row.rank}</span>
                                  <span className="text-[#888888] font-mono tabular-nums">
                                    {row.count} ({row.pct}%)
                                  </span>
                                </div>
                                <div className="h-1.5 w-full bg-[#151515] overflow-hidden">
                                  <div
                                    className="h-full bg-[#00aaff]"
                                    style={{ width: `${Math.max(4, row.pct)}%` }}
                                  />
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Quick Safeguards & Recent Activity */}
                    <div className="border border-[#202020] bg-[#0a0a0a] divide-y divide-[#1a1a1a]">
                      {canManageRoles && (
                        <div>
                          <div className="px-4 py-3 flex items-center justify-between border-b border-[#161616]">
                            <h2 className="text-xs font-semibold uppercase tracking-wider text-[#cccccc]">
                              Quick Safeguards
                            </h2>
                            <button
                              type="button"
                              onClick={() => setSection('moderation')}
                              className="text-[11px] text-[#00aaff] hover:underline cursor-pointer"
                            >
                              All Rules
                            </button>
                          </div>

                          <div className="divide-y divide-[#161616]">
                            <label className="px-4 py-2.5 flex items-center justify-between gap-3 cursor-pointer hover:bg-[#101010]">
                              <div>
                                <div className="text-xs font-medium text-white">
                                  Read-Only Mode
                                </div>
                                <div className="text-[11px] text-[#777777]">
                                  Block non-staff paste creation, edits, and comments
                                </div>
                              </div>
                              <input
                                type="checkbox"
                                checked={siteSettings.readOnlyMode}
                                disabled={savingSettings}
                                onChange={() => void handleQuickSettingToggle('readOnlyMode')}
                                className="h-4 w-4 accent-amber-500 cursor-pointer"
                              />
                            </label>

                            <label className="px-4 py-2.5 flex items-center justify-between gap-3 cursor-pointer hover:bg-[#101010]">
                              <div>
                                <div className="text-xs font-medium text-white">
                                  New Account Registrations
                                </div>
                                <div className="text-[11px] text-[#777777]">
                                  Allow visitors to create new accounts
                                </div>
                              </div>
                              <input
                                type="checkbox"
                                checked={siteSettings.allowRegistrations}
                                disabled={savingSettings}
                                onChange={() => void handleQuickSettingToggle('allowRegistrations')}
                                className="h-4 w-4 accent-[#00aaff] cursor-pointer"
                              />
                            </label>

                            <label className="px-4 py-2.5 flex items-center justify-between gap-3 cursor-pointer hover:bg-[#101010]">
                              <div>
                                <div className="text-xs font-medium text-white">
                                  Anonymous Pastes
                                </div>
                                <div className="text-[11px] text-[#777777]">
                                  Allow signed-out guests to publish pastes
                                </div>
                              </div>
                              <input
                                type="checkbox"
                                checked={siteSettings.allowAnonymousPastes}
                                disabled={savingSettings}
                                onChange={() =>
                                  void handleQuickSettingToggle('allowAnonymousPastes')
                                }
                                className="h-4 w-4 accent-[#00aaff] cursor-pointer"
                              />
                            </label>
                          </div>
                        </div>
                      )}

                      <div>
                        <div className="px-4 py-3 flex items-center justify-between border-b border-[#161616]">
                          <h2 className="text-xs font-semibold uppercase tracking-wider text-[#cccccc]">
                            Recent Staff Activity
                          </h2>
                          <button
                            type="button"
                            onClick={() => setSection('log')}
                            className="text-[11px] text-[#00aaff] hover:underline cursor-pointer"
                          >
                            Full Log
                          </button>
                        </div>

                        {auditLogs.length === 0 ? (
                          <div className="p-6 text-center text-xs text-[#666666]">
                            No moderation events recorded yet.
                          </div>
                        ) : (
                          <div className="divide-y divide-[#151515]">
                            {auditLogs.slice(0, 6).map((entry) => (
                              <div
                                key={entry.id}
                                className="px-4 py-2.5 flex items-start justify-between gap-3 text-xs"
                              >
                                <div className="min-w-0">
                                  <div className="text-[#dddddd] truncate">
                                    <span className="font-medium text-white">{entry.actor}</span>{' '}
                                    <span className="text-[#888888]">· {entry.action}</span>{' '}
                                    <span className="text-[#00aaff]">{entry.target}</span>
                                  </div>
                                  {entry.details && (
                                    <div className="text-[11px] text-[#777777] truncate mt-0.5">
                                      {entry.details}
                                    </div>
                                  )}
                                </div>
                                <span className="text-[11px] text-[#666666] whitespace-nowrap font-mono tabular-nums shrink-0">
                                  {formatShortDate(entry.createdAt)}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* SUPPORT TICKETS */}
              {section === 'tickets' && (
                <div className="space-y-3">
                  <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-2.5 border border-[#202020] bg-[#0a0a0a] p-3">
                    <div className="relative flex-1 min-w-0 sm:min-w-[200px]">
                      <Search className="w-3.5 h-3.5 text-[#666666] absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={ticketSearch}
                        onChange={(e) => setTicketSearch(e.target.value)}
                        placeholder="Search by #number, subject, or author..."
                        className="w-full min-h-[44px] sm:min-h-[36px] pl-8 pr-3 bg-[#111111] border border-[#242424] text-base sm:text-xs text-white placeholder-[#666666] focus:outline-none focus:border-[#00aaff]"
                      />
                    </div>
                    <div className="flex flex-wrap items-center gap-1">
                      {(['open', 'answered', 'appeal', 'closed', 'all'] as TicketFilter[]).map(
                        (f) => (
                          <button
                            key={f}
                            type="button"
                            onClick={() => {
                              setTicketFilter(f);
                              setMobileTicketThreadOpen(false);
                            }}
                            className={`min-h-[40px] sm:min-h-[36px] px-3 text-xs font-medium capitalize border transition-colors cursor-pointer ${
                              ticketFilter === f
                                ? 'bg-[#171717] text-white border-[#333333]'
                                : 'bg-transparent text-[#888888] border-[#202020] hover:text-white'
                            }`}
                          >
                            {f === 'appeal' ? 'Ban Appeals' : f}
                          </button>
                        )
                      )}
                    </div>
                  </div>

                  {filteredTickets.length === 0 ? (
                    <div className="border border-[#202020] bg-[#0a0a0a] p-10 text-center text-xs text-[#777777]">
                      No support tickets match the current filter.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 lg:grid-cols-[320px_minmax(0,1fr)] border border-[#202020] bg-[#0a0a0a] divide-y lg:divide-y-0 lg:divide-x divide-[#1c1c1c]">
                      {/* Ticket List */}
                      <div
                        className={`divide-y divide-[#161616] lg:max-h-[600px] lg:overflow-y-auto ${
                          mobileTicketThreadOpen && activeTicket ? 'hidden lg:block' : 'block'
                        }`}
                      >
                        {filteredTickets.map((t) => {
                          const isSelected = activeTicket?.id === t.id;
                          return (
                            <button
                              key={t.id}
                              type="button"
                              onClick={() => {
                                setSelectedTicketId(t.id);
                                setMobileTicketThreadOpen(true);
                                setConfirmDeleteTicketId(null);
                              }}
                              className={`w-full text-left px-3.5 py-3 min-h-[64px] transition-colors cursor-pointer ${
                                isSelected ? 'bg-[#131313]' : 'hover:bg-[#0f0f0f]'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2 text-[11px]">
                                <span className="font-mono tabular-nums text-[#777777]">
                                  #{t.number} ·{' '}
                                  <span
                                    className={
                                      t.status === 'open'
                                        ? 'text-[#00aaff] font-medium'
                                        : t.status === 'answered'
                                          ? 'text-emerald-400 font-medium'
                                          : 'text-[#666666]'
                                    }
                                  >
                                    {t.status}
                                  </span>
                                </span>
                                <span className="text-[#666666] capitalize">
                                  {t.category === 'appeal' ? (
                                    <span className="text-amber-400 font-medium">Ban Appeal</span>
                                  ) : (
                                    t.category
                                  )}
                                </span>
                              </div>
                              <div className="mt-1 text-xs font-medium text-white truncate">
                                {t.subject}
                              </div>
                              <div className="mt-1 flex items-center justify-between text-[11px] text-[#888888]">
                                <span className="truncate">{t.author}</span>
                                <span className="font-mono tabular-nums text-[#666666] shrink-0">
                                  {t.priority} · {formatShortDate(t.updatedAt)}
                                </span>
                              </div>
                            </button>
                          );
                        })}
                      </div>

                      {/* Ticket Thread */}
                      {activeTicket && (
                        <div
                          className={`${
                            mobileTicketThreadOpen ? 'flex' : 'hidden lg:flex'
                          } flex-col min-w-0`}
                        >
                          <div className="px-4 py-3.5 border-b border-[#1c1c1c] flex flex-wrap items-start justify-between gap-3">
                            <div className="min-w-0 w-full sm:w-auto">
                              <button
                                type="button"
                                onClick={() => setMobileTicketThreadOpen(false)}
                                className="lg:hidden min-h-[44px] px-2 -ml-2 mb-1 inline-flex items-center gap-1.5 text-xs text-[#999999] hover:text-white cursor-pointer"
                              >
                                <ArrowLeft className="w-4 h-4" />
                                <span>All Tickets</span>
                              </button>
                              <div className="flex flex-wrap items-center gap-2 text-xs">
                                <span className="font-mono tabular-nums text-[#777777]">
                                  #{activeTicket.number}
                                </span>
                                <span className="text-[#555555]">·</span>
                                <span
                                  className={
                                    activeTicket.category === 'appeal'
                                      ? 'text-amber-400 font-semibold'
                                      : 'text-[#aaaaaa] capitalize'
                                  }
                                >
                                  {activeTicket.category === 'appeal'
                                    ? 'Ban Appeal'
                                    : activeTicket.category}
                                </span>
                                <span className="text-[#555555]">·</span>
                                <button
                                  type="button"
                                  onClick={() => onSelectUser(activeTicket.author)}
                                  className="font-medium hover:underline cursor-pointer"
                                  style={
                                    activeTicket.authorColor
                                      ? { color: activeTicket.authorColor }
                                      : { color: '#ffffff' }
                                  }
                                >
                                  {activeTicket.author}
                                </button>
                                {activeTicket.authorRank &&
                                  activeTicket.authorRank !== 'Member' &&
                                  renderUserBadge(activeTicket.authorRank)}
                              </div>
                              <h3 className="mt-1 text-sm font-semibold text-white break-words">
                                {activeTicket.subject}
                              </h3>
                            </div>

                            <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                              {activeTicket.category === 'appeal' && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    const u = users.find(
                                      (usr) =>
                                        usr.username.toLowerCase() ===
                                        activeTicket.author.toLowerCase()
                                    );
                                    if (u) {
                                      void openUserInspector(u.id);
                                    } else {
                                      showToast('User account not found', 'error');
                                    }
                                  }}
                                  className="min-h-[42px] sm:min-h-[32px] px-3 text-xs sm:text-[11px] font-medium bg-[#141414] hover:bg-[#1e1e1e] text-amber-400 border border-[#2a2a2a] cursor-pointer"
                                >
                                  Inspect Banned User
                                </button>
                              )}

                              <select
                                aria-label="Ticket priority"
                                value={activeTicket.priority}
                                disabled={ticketBusyId === activeTicket.id}
                                onChange={(e) =>
                                  void handleTicketMeta(activeTicket.id, {
                                    priority: e.target.value as TicketPriority,
                                  })
                                }
                                className="min-h-[42px] sm:min-h-[32px] px-2.5 bg-[#111111] border border-[#262626] text-base sm:text-[11px] text-white focus:outline-none focus:border-[#00aaff]"
                              >
                                <option value="low">Priority: Low</option>
                                <option value="normal">Priority: Normal</option>
                                <option value="high">Priority: High</option>
                              </select>

                              <select
                                aria-label="Ticket status"
                                value={activeTicket.status}
                                disabled={ticketBusyId === activeTicket.id}
                                onChange={(e) =>
                                  void handleTicketMeta(activeTicket.id, {
                                    status: e.target.value as TicketStatus,
                                  })
                                }
                                className="min-h-[42px] sm:min-h-[32px] px-2.5 bg-[#111111] border border-[#262626] text-base sm:text-[11px] text-white focus:outline-none focus:border-[#00aaff]"
                              >
                                <option value="open">Status: Open</option>
                                <option value="answered">Status: Answered</option>
                                <option value="closed">Status: Closed</option>
                              </select>

                              {confirmDeleteTicketId === activeTicket.id ? (
                                <div className="flex items-center gap-1">
                                  <button
                                    type="button"
                                    disabled={ticketBusyId === activeTicket.id}
                                    onClick={() => void handleDeleteTicket(activeTicket.id)}
                                    className="min-h-[42px] sm:min-h-[32px] px-3 text-xs sm:text-[11px] font-medium bg-red-600/20 text-red-400 border border-red-600/40 cursor-pointer"
                                  >
                                    Confirm
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteTicketId(null)}
                                    className="min-h-[42px] sm:min-h-[32px] px-2.5 text-xs sm:text-[11px] text-[#999999] hover:text-white cursor-pointer"
                                  >
                                    Cancel
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteTicketId(activeTicket.id)}
                                  title="Delete ticket"
                                  aria-label="Delete ticket"
                                  className="h-[42px] w-[42px] sm:h-8 sm:w-8 inline-flex items-center justify-center bg-[#121212] hover:bg-red-950/40 text-[#888888] hover:text-red-400 border border-[#262626] cursor-pointer"
                                >
                                  <Trash2 className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                                </button>
                              )}
                            </div>
                          </div>

                          <div className="p-4 space-y-3 lg:max-h-[380px] lg:overflow-y-auto divide-y divide-[#151515]">
                            {activeTicket.messages.map((msg) => (
                              <div key={msg.id} className="pt-3 first:pt-0">
                                <div className="flex items-center justify-between gap-2 text-xs">
                                  <div className="flex items-center gap-1.5 min-w-0">
                                    <span
                                      className="font-semibold truncate"
                                      style={
                                        msg.authorColor
                                          ? { color: msg.authorColor }
                                          : { color: msg.isStaff ? '#00aaff' : '#ffffff' }
                                      }
                                    >
                                      {msg.author}
                                    </span>
                                    {msg.authorRank &&
                                      msg.authorRank !== 'Member' &&
                                      renderUserBadge(msg.authorRank)}
                                    {msg.isStaff && (
                                      <span className="text-[10px] font-medium text-[#00aaff] uppercase tracking-wider">
                                        Staff
                                      </span>
                                    )}
                                  </div>
                                  <span className="text-[11px] text-[#666666] font-mono tabular-nums shrink-0">
                                    {formatShortDate(msg.createdAt)}
                                  </span>
                                </div>
                                <p className="mt-1.5 text-xs text-[#cccccc] whitespace-pre-wrap break-words leading-relaxed">
                                  {msg.text}
                                </p>
                              </div>
                            ))}
                          </div>

                          <form
                            onSubmit={handleTicketReply}
                            className="p-4 border-t border-[#1c1c1c] space-y-2.5"
                          >
                            <textarea
                              rows={3}
                              value={ticketReplyText}
                              onChange={(e) => setTicketReplyText(e.target.value)}
                              maxLength={2000}
                              placeholder="Write an official staff reply (automatically sets ticket to Answered)..."
                              className="w-full p-2.5 bg-[#101010] border border-[#242424] text-base sm:text-xs text-white placeholder-[#666666] focus:outline-none focus:border-[#00aaff]"
                            />
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[11px] text-[#666666] tabular-nums">
                                {ticketReplyText.length}/2000
                              </span>
                              <button
                                type="submit"
                                disabled={
                                  ticketBusyId === activeTicket.id || !ticketReplyText.trim()
                                }
                                className="min-h-[44px] sm:min-h-[36px] px-4 text-xs font-medium bg-[#00aaff] hover:bg-[#19b3ff] text-black disabled:opacity-40 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                              >
                                <Send className="w-3.5 h-3.5" />
                                <span>Send Staff Reply</span>
                              </button>
                            </div>
                          </form>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* REPORTS */}
              {section === 'reports' && (
                <div className="space-y-3">
                  <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-2.5 border border-[#202020] bg-[#0a0a0a] p-3">
                    <div className="relative flex-1 min-w-0 sm:min-w-[220px]">
                      <Search className="w-3.5 h-3.5 text-[#666666] absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={reportSearch}
                        onChange={(e) => setReportSearch(e.target.value)}
                        placeholder="Search by paste ID, title, reason, or reporter..."
                        className="w-full min-h-[44px] sm:min-h-[36px] pl-8 pr-3 bg-[#111111] border border-[#242424] text-base sm:text-xs text-white placeholder-[#666666] focus:outline-none focus:border-[#00aaff]"
                      />
                    </div>
                    {reports.length > 0 && (
                      <div className="relative w-full sm:w-[240px]">
                        <input
                          type="text"
                          maxLength={120}
                          value={reportResolutionNote}
                          onChange={(e) => setReportResolutionNote(e.target.value)}
                          placeholder="Optional note sent to reporter..."
                          className="w-full min-h-[44px] sm:min-h-[36px] px-3 bg-[#111111] border border-[#242424] text-base sm:text-xs text-white placeholder-[#666666] focus:outline-none focus:border-[#00aaff]"
                        />
                      </div>
                    )}
                    {reports.length > 0 && (
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          disabled={aiScanningReports}
                          onClick={() => void handleAiScanAllReports()}
                          className="min-h-[42px] sm:min-h-[36px] px-3 text-xs font-medium bg-[#0b1520] hover:bg-[#102030] text-[#00aaff] border border-[#00aaff]/40 inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                        >
                          <Sparkles className={`w-3.5 h-3.5 ${aiScanningReports ? 'animate-pulse' : ''}`} />
                          <span>{aiScanningReports ? 'Scanning...' : 'Re-scan All'}</span>
                        </button>
                        {confirmDismissAllReports ? (
                          <>
                            <button
                              type="button"
                              disabled={busyId === 'dismiss-all-reports'}
                              onClick={() => void handleDismissAllReports()}
                              className="min-h-[42px] sm:min-h-[36px] px-3 text-xs font-medium bg-red-600/20 text-red-400 border border-red-600/40 cursor-pointer"
                            >
                              Confirm Dismiss All ({reports.length})
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDismissAllReports(false)}
                              className="min-h-[42px] sm:min-h-[36px] px-2.5 text-xs text-[#888888] hover:text-white cursor-pointer"
                            >
                              Cancel
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDismissAllReports(true)}
                            className="min-h-[42px] sm:min-h-[36px] px-3 text-xs font-medium bg-[#141414] hover:bg-[#1c1c1c] text-[#cccccc] border border-[#282828] cursor-pointer"
                          >
                            Dismiss All Reports
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  <p className="text-[11px] text-[#777777] px-1">
                    AutoMod runs automatically on every new paste, incoming report, and open queue item (no API key needed) — auto-dismissing obvious spam reports and auto-quarantining critical violations.
                  </p>

                  {filteredReports.length === 0 ? (
                    <div className="border border-[#202020] bg-[#0a0a0a] p-10 text-center text-xs text-[#777777]">
                      {reports.length === 0
                        ? 'No open paste reports. Queue is clear.'
                        : 'No reports match your search.'}
                    </div>
                  ) : (
                    <div className="border border-[#202020] bg-[#0a0a0a] divide-y divide-[#181818]">
                      {filteredReports.map((r) => {
                        const targetPaste = pasteById.get(r.pasteId);
                        const am = r.autoModCheck;
                        const accentBorder =
                          am?.verdict === 'flagged'
                            ? 'border-l-amber-400'
                            : am?.verdict === 'spam_report'
                              ? 'border-l-orange-400'
                              : am?.aiPowered
                                ? 'border-l-emerald-400'
                                : 'border-l-[#333333]';
                        return (
                          <div
                            key={r.id}
                            className="p-4 flex flex-col gap-3"
                          >
                            <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                              <div className="min-w-0 space-y-1.5 flex-1">
                                <div className="flex flex-wrap items-center gap-2 text-xs">
                                  <span className="font-semibold text-red-400">{r.reason}</span>
                                  <span className="text-[#555555]">·</span>
                                  <button
                                    type="button"
                                    onClick={() => onOpenPaste(r.pasteId)}
                                    className="text-[#00aaff] hover:underline font-medium cursor-pointer"
                                  >
                                    {targetPaste ? targetPaste.title : `/paste/${r.pasteId}`}
                                  </button>
                                  {targetPaste && (
                                    <span className="text-[#777777]">by {targetPaste.author}</span>
                                  )}
                                  {am && am.verdict !== 'skipped' && (
                                    <span
                                      className={`inline-flex items-center gap-1 px-1.5 py-0.5 border font-mono text-[10px] ${
                                        am.verdict === 'flagged'
                                          ? 'border-amber-500/40 bg-amber-950/30 text-amber-400'
                                          : am.verdict === 'spam_report'
                                            ? 'border-orange-500/40 bg-orange-950/30 text-orange-400'
                                            : 'border-emerald-500/30 bg-[#0b1612] text-emerald-400'
                                      }`}
                                    >
                                      {am.aiPowered ? (
                                        <Sparkles className="w-3 h-3" />
                                      ) : (
                                        <Bot className="w-3 h-3" />
                                      )}
                                      {am.verdict === 'flagged'
                                        ? am.aiPowered
                                          ? 'Smart AutoMod: Flagged'
                                          : 'AutoMod: Flagged'
                                        : am.verdict === 'spam_report'
                                          ? am.aiPowered
                                            ? 'Smart AutoMod: Spam Report'
                                            : 'AutoMod: Possible Spam'
                                          : am.aiPowered
                                            ? 'Smart AutoMod: Clean'
                                            : 'AutoMod: Clean'}
                                      {typeof am.aiLatencyMs === 'number' && (
                                        <span className="opacity-70">· {am.aiLatencyMs}ms</span>
                                      )}
                                    </span>
                                  )}
                                </div>
                                {r.details && (
                                  <p className="text-xs text-[#bbbbbb] break-words">{r.details}</p>
                                )}

                                {am?.aiPowered && (
                                  <div className={`border border-[#1c1c1c] border-l-2 ${accentBorder} bg-[#0e0e0e] px-3 py-2 space-y-1.5`}>
                                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                                      <span className="text-[#e4e4e7] font-medium">{am.summary}</span>
                                      {typeof am.aiConfidence === 'number' && (
                                        <span className="font-mono text-[#777777] tabular-nums">
                                          Confidence {am.aiConfidence}%
                                        </span>
                                      )}
                                    </div>
                                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-[10px] text-[#888888] tabular-nums">
                                      <span>
                                        Violation:{' '}
                                        <span className={(am.aiViolationProb || 0) >= 65 ? 'text-amber-400' : 'text-[#cccccc]'}>
                                          {am.aiViolationProb ?? 0}%
                                        </span>
                                      </span>
                                      <span>
                                        Spam report:{' '}
                                        <span className={(am.aiSpamReportProb || 0) >= 70 ? 'text-orange-400' : 'text-[#cccccc]'}>
                                          {am.aiSpamReportProb ?? 0}%
                                        </span>
                                      </span>
                                      <span>
                                        Matches reason:{' '}
                                        <span className="text-[#cccccc]">{am.aiMatchesReasonProb ?? 0}%</span>
                                      </span>
                                      {typeof am.aiSeverity === 'number' && (
                                        <span>
                                          Severity:{' '}
                                          <span className={am.aiSeverity >= 2.2 ? 'text-red-400' : 'text-[#cccccc]'}>
                                            {am.aiSeverity.toFixed(1)}/4
                                          </span>
                                        </span>
                                      )}
                                    </div>
                                    {am.evidence && am.evidence.length > 0 && (
                                      <div className="pt-0.5 text-[10px] font-mono text-[#9ca3af] break-words">
                                        Signals: {am.evidence.join(' · ')}
                                      </div>
                                    )}
                                  </div>
                                )}

                                {!am?.aiPowered && am && (am.verdict === 'flagged' || am.verdict === 'spam_report') && (
                                  <p className="text-[11px] font-mono text-amber-300/90 break-words">
                                    {am.summary}
                                  </p>
                                )}

                                <div className="text-[11px] text-[#777777] tabular-nums">
                                  Reported by <span className="text-[#cccccc]">{r.reporter}</span> ·{' '}
                                  {formatShortDate(r.createdAt)} · ID {r.pasteId}
                                </div>
                              </div>

                              <div className="flex flex-wrap items-center gap-2 shrink-0">
                                <button
                                  type="button"
                                  disabled={busyId === `ai-${r.id}`}
                                  onClick={() => void handleAiCheckReport(r.id)}
                                  className="min-h-[42px] sm:min-h-[32px] px-3 text-xs bg-[#0b1520] hover:bg-[#102030] text-[#00aaff] border border-[#00aaff]/35 inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                                >
                                  <Sparkles className={`w-3.5 h-3.5 ${busyId === `ai-${r.id}` ? 'animate-pulse' : ''}`} />
                                  <span>{busyId === `ai-${r.id}` ? 'Checking...' : am?.aiPowered ? 'Re-scan' : 'Smart Check'}</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void openPasteInspector(r.pasteId)}
                                  className="min-h-[42px] sm:min-h-[32px] px-3 text-xs bg-[#131313] hover:bg-[#1c1c1c] text-white border border-[#282828] inline-flex items-center gap-1.5 cursor-pointer"
                                >
                                  <Eye className="w-3.5 h-3.5" />
                                  <span>Inspect</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={busyId === r.id}
                                  onClick={() => void handleResolveReport(r.id, 'action_taken')}
                                  className="min-h-[42px] sm:min-h-[32px] px-3 text-xs bg-[#0b1612] hover:bg-[#10221b] text-emerald-400 border border-emerald-700/40 disabled:opacity-50 inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <Check className="w-3.5 h-3.5" />
                                  <span>Action Taken</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={busyId === r.id}
                                  onClick={() => void handleResolveReport(r.id, 'no_action')}
                                  className="min-h-[42px] sm:min-h-[32px] px-3 text-xs bg-[#131313] hover:bg-[#1c1c1c] text-[#cccccc] border border-[#282828] disabled:opacity-50 cursor-pointer"
                                >
                                  No Action
                                </button>
                                <button
                                  type="button"
                                  disabled={busyId === r.id}
                                  onClick={() => void handleDeleteReportedPaste(r.pasteId, r.id)}
                                  className="min-h-[42px] sm:min-h-[32px] px-3 text-xs bg-red-950/30 hover:bg-red-900/40 text-red-400 border border-red-800/40 disabled:opacity-50 inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                  <span>Delete Paste</span>
                                </button>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* UPGRADE REQUESTS */}
              {section === 'requests' && canManageUpgrades && (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 border border-[#202020] bg-[#0a0a0a] p-3">
                    <span className="text-xs text-[#999999] tabular-nums">
                      {pendingUpgradesCount} pending · {upgradeRequests.length} total
                    </span>
                    <div className="flex items-center gap-1">
                      {(['pending', 'all'] as const).map((f) => (
                        <button
                          key={f}
                          type="button"
                          onClick={() => setRequestFilter(f)}
                          className={`min-h-[40px] sm:min-h-[32px] px-3 text-xs capitalize border cursor-pointer ${
                            requestFilter === f
                              ? 'bg-[#171717] text-white border-[#333333]'
                              : 'text-[#888888] border-[#202020] hover:text-white'
                          }`}
                        >
                          {f}
                        </button>
                      ))}
                    </div>
                  </div>

                  {filteredRequests.length === 0 ? (
                    <div className="border border-[#202020] bg-[#0a0a0a] p-10 text-center text-xs text-[#777777]">
                      No upgrade requests in this view.
                    </div>
                  ) : (
                    <div className="border border-[#202020] bg-[#0a0a0a] divide-y divide-[#181818]">
                      {filteredRequests.map((reqItem) => (
                        <div
                          key={reqItem.id}
                          className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                        >
                          <div className="space-y-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-2 text-xs">
                              <button
                                type="button"
                                onClick={() => onSelectUser(reqItem.username)}
                                className="font-semibold text-white hover:underline cursor-pointer"
                              >
                                {reqItem.username}
                              </button>
                              <span className="text-[#777777]">
                                {reqItem.currentRank} →{' '}
                                <span className="text-[#00aaff] font-semibold">
                                  {reqItem.requestedTier}
                                </span>
                              </span>
                              <span className="text-[#555555]">·</span>
                              <span
                                className={
                                  reqItem.status === 'approved'
                                    ? 'text-emerald-400 font-medium'
                                    : reqItem.status === 'rejected'
                                      ? 'text-red-400 font-medium'
                                      : 'text-amber-400 font-medium'
                                }
                              >
                                {reqItem.status}
                              </span>
                            </div>
                            {reqItem.note && (
                              <p className="text-xs text-[#bbbbbb] break-words">{reqItem.note}</p>
                            )}
                            <div className="text-[11px] text-[#777777] tabular-nums">
                              Submitted {formatShortDate(reqItem.createdAt)}
                              {reqItem.reviewedBy &&
                                ` · Reviewed by ${reqItem.reviewedBy} (${formatShortDate(reqItem.reviewedAt)})`}
                            </div>
                          </div>

                          {reqItem.status === 'pending' && (
                            <div className="flex items-center gap-2 shrink-0">
                              <button
                                type="button"
                                disabled={busyId === reqItem.id}
                                onClick={() => void handleReviewUpgrade(reqItem.id, 'approve')}
                                className="flex-1 sm:flex-none min-h-[42px] sm:min-h-[32px] px-3 text-xs font-medium bg-emerald-950/40 hover:bg-emerald-900/50 text-emerald-400 border border-emerald-700/40 inline-flex items-center justify-center gap-1 disabled:opacity-50 cursor-pointer"
                              >
                                <Check className="w-3.5 h-3.5" />
                                <span>Approve</span>
                              </button>
                              <button
                                type="button"
                                disabled={busyId === reqItem.id}
                                onClick={() => void handleReviewUpgrade(reqItem.id, 'reject')}
                                className="flex-1 sm:flex-none min-h-[42px] sm:min-h-[32px] px-3 text-xs font-medium bg-red-950/30 hover:bg-red-900/40 text-red-400 border border-red-800/40 inline-flex items-center justify-center gap-1 disabled:opacity-50 cursor-pointer"
                              >
                                <X className="w-3.5 h-3.5" />
                                <span>Reject</span>
                              </button>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* PASTES MANAGEMENT + BULK ACTIONS */}
              {section === 'pastes' && (
                <div className="space-y-3">
                  <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-2.5 border border-[#202020] bg-[#0a0a0a] p-3">
                    <div className="relative flex-1 min-w-0 sm:min-w-[200px]">
                      <Search className="w-3.5 h-3.5 text-[#666666] absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={pasteSearch}
                        onChange={(e) => setPasteSearch(e.target.value)}
                        placeholder="Search by paste title, ID, author, or tag..."
                        className="w-full min-h-[44px] sm:min-h-[36px] pl-8 pr-3 bg-[#111111] border border-[#242424] text-base sm:text-xs text-white placeholder-[#666666] focus:outline-none focus:border-[#00aaff]"
                      />
                    </div>
                    <div className="flex flex-wrap items-center gap-1">
                      {(['all', 'pinned', 'unlisted', 'private', 'locked'] as PasteFilter[]).map(
                        (f) => (
                          <button
                            key={f}
                            type="button"
                            onClick={() => setPasteFilter(f)}
                            className={`min-h-[40px] sm:min-h-[36px] px-3 text-xs capitalize border cursor-pointer ${
                              pasteFilter === f
                                ? 'bg-[#171717] text-white border-[#333333]'
                                : 'text-[#888888] border-[#202020] hover:text-white'
                            }`}
                          >
                            {f}
                          </button>
                        )
                      )}
                    </div>
                  </div>

                  {selectedPasteIds.length > 0 && (
                    <div className="border border-[#00aaff]/40 bg-[#0b1318] px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-medium text-white tabular-nums">
                        {selectedPasteIds.length} paste(s) selected
                      </span>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          disabled={bulkPasteBusy}
                          onClick={() => void handleBulkPastes('pin')}
                          className="min-h-[40px] sm:min-h-[32px] px-2.5 text-xs sm:text-[11px] bg-[#141414] hover:bg-[#1e1e1e] text-white border border-[#2a2a2a] cursor-pointer"
                        >
                          Pin
                        </button>
                        <button
                          type="button"
                          disabled={bulkPasteBusy}
                          onClick={() => void handleBulkPastes('unpin')}
                          className="min-h-[40px] sm:min-h-[32px] px-2.5 text-xs sm:text-[11px] bg-[#141414] hover:bg-[#1e1e1e] text-white border border-[#2a2a2a] cursor-pointer"
                        >
                          Unpin
                        </button>
                        <button
                          type="button"
                          disabled={bulkPasteBusy}
                          onClick={() => void handleBulkPastes('visibility-public')}
                          className="min-h-[40px] sm:min-h-[32px] px-2.5 text-xs sm:text-[11px] bg-[#141414] hover:bg-[#1e1e1e] text-white border border-[#2a2a2a] cursor-pointer"
                        >
                          Public
                        </button>
                        <button
                          type="button"
                          disabled={bulkPasteBusy}
                          onClick={() => void handleBulkPastes('visibility-unlisted')}
                          className="min-h-[40px] sm:min-h-[32px] px-2.5 text-xs sm:text-[11px] bg-[#141414] hover:bg-[#1e1e1e] text-white border border-[#2a2a2a] cursor-pointer"
                        >
                          Unlisted
                        </button>
                        <button
                          type="button"
                          disabled={bulkPasteBusy}
                          onClick={() => void handleBulkPastes('visibility-private')}
                          className="min-h-[40px] sm:min-h-[32px] px-2.5 text-xs sm:text-[11px] bg-[#141414] hover:bg-[#1e1e1e] text-white border border-[#2a2a2a] cursor-pointer"
                        >
                          Private
                        </button>
                        {confirmBulkDeletePastes ? (
                          <>
                            <button
                              type="button"
                              disabled={bulkPasteBusy}
                              onClick={() => void handleBulkPastes('delete')}
                              className="min-h-[40px] sm:min-h-[32px] px-2.5 text-xs sm:text-[11px] font-medium bg-red-600/25 text-red-300 border border-red-600/50 cursor-pointer"
                            >
                              Confirm Delete ({selectedPasteIds.length})
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmBulkDeletePastes(false)}
                              className="min-h-[40px] sm:min-h-[32px] px-2 text-xs sm:text-[11px] text-[#999999] hover:text-white cursor-pointer"
                            >
                              Cancel
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmBulkDeletePastes(true)}
                            className="min-h-[40px] sm:min-h-[32px] px-2.5 text-xs sm:text-[11px] bg-red-950/30 hover:bg-red-900/40 text-red-400 border border-red-800/40 cursor-pointer"
                          >
                            Delete Selected
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedPasteIds([]);
                            setConfirmBulkDeletePastes(false);
                          }}
                          className="min-h-[40px] sm:min-h-[32px] px-2 text-xs sm:text-[11px] text-[#888888] hover:text-white cursor-pointer"
                        >
                          Clear
                        </button>
                      </div>
                    </div>
                  )}

                  {filteredPastes.length === 0 ? (
                    <div className="border border-[#202020] bg-[#0a0a0a] p-10 text-center text-xs text-[#777777]">
                      No pastes match this filter.
                    </div>
                  ) : (
                    <>
                      {/* Mobile Stacked Paste Cards */}
                      <div className="md:hidden border border-[#202020] bg-[#0a0a0a] divide-y divide-[#181818]">
                        <div className="px-3.5 py-2.5 flex items-center justify-between text-xs text-[#888888]">
                          <button
                            type="button"
                            onClick={() => {
                              const visibleIds = filteredPastes.map((p) => p.id);
                              const allSelected = visibleIds.every((id) =>
                                selectedPasteIds.includes(id)
                              );
                              setSelectedPasteIds(
                                allSelected
                                  ? selectedPasteIds.filter((id) => !visibleIds.includes(id))
                                  : Array.from(new Set([...selectedPasteIds, ...visibleIds]))
                              );
                            }}
                            className="min-h-[36px] inline-flex items-center gap-2 text-xs text-[#cccccc] hover:text-white cursor-pointer"
                          >
                            {filteredPastes.every((p) => selectedPasteIds.includes(p.id)) ? (
                              <CheckSquare className="w-4 h-4 text-[#00aaff]" />
                            ) : (
                              <Square className="w-4 h-4" />
                            )}
                            <span>Select all ({filteredPastes.length})</span>
                          </button>
                        </div>
                        {filteredPastes.map((p) => {
                          const checked = selectedPasteIds.includes(p.id);
                          const isLocked = Boolean(p.hasPassword || p.passwordProtected);
                          return (
                            <div key={p.id} className="p-3.5 space-y-2.5 text-xs">
                              <div className="flex items-start gap-2.5">
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={(e) => {
                                    setSelectedPasteIds((prev) =>
                                      e.target.checked
                                        ? [...prev, p.id]
                                        : prev.filter((id) => id !== p.id)
                                    );
                                  }}
                                  aria-label={`Select paste ${p.title}`}
                                  className="mt-1 h-5 w-5 accent-[#00aaff] cursor-pointer shrink-0"
                                />
                                <div className="min-w-0 flex-1">
                                  <div className="flex items-center gap-1.5 min-w-0">
                                    {p.isPinned && (
                                      <Pin className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                                    )}
                                    {isLocked && (
                                      <Lock className="w-3.5 h-3.5 text-[#888888] shrink-0" />
                                    )}
                                    <button
                                      type="button"
                                      onClick={() => onOpenPaste(p.id)}
                                      className="font-semibold text-sm text-white hover:text-[#00aaff] truncate cursor-pointer text-left"
                                    >
                                      {p.title}
                                    </button>
                                    {p.quarantined && (
                                      <span className="px-1.5 py-0.5 text-[10px] font-mono border border-amber-500/40 bg-amber-950/30 text-amber-400 shrink-0">
                                        Quarantined
                                      </span>
                                    )}
                                  </div>
                                  <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-[#888888] tabular-nums">
                                    {p.author === 'Anonymous' ? (
                                      <span>Anonymous</span>
                                    ) : (
                                      <button
                                        type="button"
                                        onClick={() => onSelectUser(p.author)}
                                        className="hover:underline cursor-pointer"
                                        style={
                                          p.authorColor
                                            ? { color: p.authorColor }
                                            : { color: '#dddddd' }
                                        }
                                      >
                                        {p.author}
                                      </button>
                                    )}
                                    <span aria-hidden="true">·</span>
                                    <span className="font-mono">{p.id}</span>
                                    <span aria-hidden="true">·</span>
                                    <span>
                                      {p.views}v · {p.upvotesCount || 0}↑ · {p.commentsCount}c
                                    </span>
                                  </div>
                                </div>
                              </div>

                              <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                                <select
                                  aria-label={`Visibility for ${p.title}`}
                                  value={p.visibility || 'public'}
                                  disabled={busyId === p.id}
                                  onChange={(e) =>
                                    void handleAdminPasteUpdate(p.id, {
                                      visibility: e.target.value as PasteVisibility,
                                      ...(e.target.value !== 'public' ? { isPinned: false } : {}),
                                    })
                                  }
                                  className="min-h-[42px] px-2.5 bg-[#111111] border border-[#262626] text-base text-white focus:outline-none focus:border-[#00aaff]"
                                >
                                  <option value="public">Public</option>
                                  <option value="unlisted">Unlisted</option>
                                  <option value="private">Private</option>
                                </select>
                                {(p.visibility || 'public') === 'public' && (
                                  <>
                                    <button
                                      type="button"
                                      disabled={busyId === p.id}
                                      onClick={() =>
                                        void handleAdminPasteUpdate(p.id, {
                                          isPinned: !p.isPinned,
                                        })
                                      }
                                      className={`min-h-[42px] px-3 text-xs border cursor-pointer ${
                                        p.isPinned
                                          ? 'bg-amber-950/30 text-amber-400 border-amber-700/40'
                                          : 'bg-[#121212] text-[#aaaaaa] border-[#262626] hover:text-white'
                                      }`}
                                    >
                                      {p.isPinned ? 'Unpin' : 'Pin'}
                                    </button>
                                    {p.isPinned && (
                                      <select
                                        aria-label={`Pin color for ${p.title}`}
                                        value={p.pinColor || 'orange'}
                                        disabled={busyId === p.id}
                                        onChange={(e) =>
                                          void handleAdminPasteUpdate(p.id, {
                                            pinColor: e.target.value as
                                              | 'orange'
                                              | 'blue'
                                              | 'purple'
                                              | 'gold'
                                              | 'red',
                                          })
                                        }
                                        className="min-h-[42px] px-2 bg-[#111111] border border-[#262626] text-base text-white"
                                      >
                                        {PIN_COLORS.map((c) => (
                                          <option key={c.value} value={c.value}>
                                            {c.label}
                                          </option>
                                        ))}
                                      </select>
                                    )}
                                  </>
                                )}
                                <button
                                  type="button"
                                  onClick={() => void openPasteInspector(p.id)}
                                  className="min-h-[42px] px-3 text-xs bg-[#141414] hover:bg-[#1e1e1e] text-white border border-[#282828] inline-flex items-center gap-1 cursor-pointer ml-auto"
                                >
                                  <Eye className="w-3.5 h-3.5" />
                                  <span>Inspect</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={busyId === p.id}
                                  onClick={() => void handleAdminDeletePaste(p.id)}
                                  title="Delete paste"
                                  aria-label={`Delete paste ${p.title}`}
                                  className="h-[42px] w-[42px] inline-flex items-center justify-center bg-[#121212] hover:bg-red-950/40 text-[#888888] hover:text-red-400 border border-[#262626] cursor-pointer"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      {/* Desktop Table */}
                      <div className="hidden md:block border border-[#202020] bg-[#0a0a0a] overflow-x-auto">
                        <table className="w-full text-left border-collapse min-w-[780px]">
                          <thead>
                            <tr className="border-b border-[#1f1f1f] text-[11px] uppercase tracking-wider text-[#777777]">
                              <th className="py-2.5 px-3 w-9">
                                <button
                                  type="button"
                                  aria-label="Select all visible pastes"
                                  onClick={() => {
                                    const visibleIds = filteredPastes.map((p) => p.id);
                                    const allSelected = visibleIds.every((id) =>
                                      selectedPasteIds.includes(id)
                                    );
                                    setSelectedPasteIds(
                                      allSelected
                                        ? selectedPasteIds.filter((id) => !visibleIds.includes(id))
                                        : Array.from(new Set([...selectedPasteIds, ...visibleIds]))
                                    );
                                  }}
                                  className="text-[#888888] hover:text-white cursor-pointer"
                                >
                                  {filteredPastes.every((p) => selectedPasteIds.includes(p.id)) ? (
                                    <CheckSquare className="w-4 h-4 text-[#00aaff]" />
                                  ) : (
                                    <Square className="w-4 h-4" />
                                  )}
                                </button>
                              </th>
                              <th className="py-2.5 px-3">Paste</th>
                              <th className="py-2.5 px-3">Author</th>
                              <th className="py-2.5 px-3">Visibility</th>
                              <th className="py-2.5 px-3 text-right">Stats</th>
                              <th className="py-2.5 px-3 text-right">Actions</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#161616] text-xs">
                            {filteredPastes.map((p) => {
                              const checked = selectedPasteIds.includes(p.id);
                              const isLocked = Boolean(p.hasPassword || p.passwordProtected);
                              return (
                                <tr key={p.id} className="hover:bg-[#0f0f0f]">
                                  <td className="py-2.5 px-3">
                                    <input
                                      type="checkbox"
                                      checked={checked}
                                      onChange={(e) => {
                                        setSelectedPasteIds((prev) =>
                                          e.target.checked
                                            ? [...prev, p.id]
                                            : prev.filter((id) => id !== p.id)
                                        );
                                      }}
                                      aria-label={`Select paste ${p.title}`}
                                      className="h-4 w-4 accent-[#00aaff] cursor-pointer"
                                    />
                                  </td>
                                  <td className="py-2.5 px-3 max-w-[280px]">
                                    <div className="flex items-center gap-1.5 min-w-0">
                                      {p.isPinned && (
                                        <Pin className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                                      )}
                                      {isLocked && (
                                        <Lock className="w-3.5 h-3.5 text-[#888888] shrink-0" />
                                      )}
                                      <button
                                        type="button"
                                        onClick={() => onOpenPaste(p.id)}
                                        className="font-medium text-white hover:text-[#00aaff] truncate cursor-pointer"
                                      >
                                        {p.title}
                                      </button>
                                      {p.quarantined && (
                                        <span className="px-1.5 py-0.5 text-[10px] font-mono border border-amber-500/40 bg-amber-950/30 text-amber-400 shrink-0">
                                          Quarantined
                                        </span>
                                      )}
                                    </div>
                                    <div className="text-[11px] text-[#777777] font-mono tabular-nums mt-0.5 truncate">
                                      {p.id} · {p.addedDate}
                                      {p.tags && p.tags.length > 0 && ` · #${p.tags.join(' #')}`}
                                    </div>
                                  </td>
                                  <td className="py-2.5 px-3">
                                    {p.author === 'Anonymous' ? (
                                      <span className="text-[#888888]">Anonymous</span>
                                    ) : (
                                      <button
                                        type="button"
                                        onClick={() => onSelectUser(p.author)}
                                        className="hover:underline cursor-pointer"
                                        style={
                                          p.authorColor
                                            ? { color: p.authorColor }
                                            : { color: '#dddddd' }
                                        }
                                      >
                                        {p.author}
                                      </button>
                                    )}
                                  </td>
                                  <td className="py-2.5 px-3">
                                    <select
                                      aria-label={`Visibility for ${p.title}`}
                                      value={p.visibility || 'public'}
                                      disabled={busyId === p.id}
                                      onChange={(e) =>
                                        void handleAdminPasteUpdate(p.id, {
                                          visibility: e.target.value as PasteVisibility,
                                          ...(e.target.value !== 'public' ? { isPinned: false } : {}),
                                        })
                                      }
                                      className="h-8 px-2 bg-[#111111] border border-[#262626] text-xs text-white focus:outline-none focus:border-[#00aaff]"
                                    >
                                      <option value="public">Public</option>
                                      <option value="unlisted">Unlisted</option>
                                      <option value="private">Private</option>
                                    </select>
                                  </td>
                                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[11px] text-[#888888]">
                                    {p.views}v · {p.upvotesCount || 0}↑ · {p.commentsCount}c
                                  </td>
                                  <td className="py-2.5 px-3">
                                    <div className="flex items-center justify-end gap-1.5">
                                      {(p.visibility || 'public') === 'public' && (
                                        <>
                                          <button
                                            type="button"
                                            disabled={busyId === p.id}
                                            onClick={() =>
                                              void handleAdminPasteUpdate(p.id, {
                                                isPinned: !p.isPinned,
                                              })
                                            }
                                            className={`h-8 px-2.5 text-[11px] border cursor-pointer ${
                                              p.isPinned
                                                ? 'bg-amber-950/30 text-amber-400 border-amber-700/40'
                                                : 'bg-[#121212] text-[#aaaaaa] border-[#262626] hover:text-white'
                                            }`}
                                          >
                                            {p.isPinned ? 'Unpin' : 'Pin'}
                                          </button>
                                          {p.isPinned && (
                                            <select
                                              aria-label={`Pin color for ${p.title}`}
                                              value={p.pinColor || 'orange'}
                                              disabled={busyId === p.id}
                                              onChange={(e) =>
                                                void handleAdminPasteUpdate(p.id, {
                                                  pinColor: e.target.value as
                                                    | 'orange'
                                                    | 'blue'
                                                    | 'purple'
                                                    | 'gold'
                                                    | 'red',
                                                })
                                              }
                                              className="h-8 px-1.5 bg-[#111111] border border-[#262626] text-[11px] text-white"
                                            >
                                              {PIN_COLORS.map((c) => (
                                                <option key={c.value} value={c.value}>
                                                  {c.label}
                                                </option>
                                              ))}
                                            </select>
                                          )}
                                        </>
                                      )}
                                      <button
                                        type="button"
                                        onClick={() => void openPasteInspector(p.id)}
                                        className="h-8 px-2.5 text-[11px] bg-[#141414] hover:bg-[#1e1e1e] text-white border border-[#282828] inline-flex items-center gap-1 cursor-pointer"
                                      >
                                        <Eye className="w-3 h-3" />
                                        <span>Inspect</span>
                                      </button>
                                      <button
                                        type="button"
                                        disabled={busyId === p.id}
                                        onClick={() => void handleAdminDeletePaste(p.id)}
                                        title="Delete paste"
                                        className="h-8 w-8 inline-flex items-center justify-center bg-[#121212] hover:bg-red-950/40 text-[#888888] hover:text-red-400 border border-[#262626] cursor-pointer"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                    </div>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </>
                  )}
                </div>
              )}

              {/* USERS MANAGEMENT + BULK + INSPECTOR */}
              {section === 'users' && (
                <div className="space-y-3">
                  <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-2.5 border border-[#202020] bg-[#0a0a0a] p-3">
                    <div className="relative flex-1 min-w-0 sm:min-w-[200px]">
                      <Search className="w-3.5 h-3.5 text-[#666666] absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={userSearch}
                        onChange={(e) => setUserSearch(e.target.value)}
                        placeholder="Search by username or #ID..."
                        className="w-full min-h-[44px] sm:min-h-[36px] pl-8 pr-3 bg-[#111111] border border-[#242424] text-base sm:text-xs text-white placeholder-[#666666] focus:outline-none focus:border-[#00aaff]"
                      />
                    </div>
                    <div className="flex flex-wrap items-center gap-1">
                      {(['all', 'active', 'banned', 'staff'] as UserFilter[]).map((f) => (
                        <button
                          key={f}
                          type="button"
                          onClick={() => setUserFilter(f)}
                          className={`min-h-[40px] sm:min-h-[36px] px-3 text-xs capitalize border cursor-pointer ${
                            userFilter === f
                              ? 'bg-[#171717] text-white border-[#333333]'
                              : 'text-[#888888] border-[#202020] hover:text-white'
                          }`}
                        >
                          {f}
                        </button>
                      ))}
                    </div>
                  </div>

                  {selectedUserIds.length > 0 && (
                    <div className="border border-[#00aaff]/40 bg-[#0b1318] px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-medium text-white tabular-nums">
                        {selectedUserIds.length} user(s) selected
                      </span>
                      <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                        <input
                          type="text"
                          value={bulkUserReason}
                          onChange={(e) => setBulkUserReason(e.target.value)}
                          placeholder="Optional bulk ban reason..."
                          maxLength={200}
                          className="min-h-[42px] sm:min-h-[32px] px-2.5 bg-[#101010] border border-[#282828] text-base sm:text-xs text-white placeholder-[#666666] w-full sm:w-48 focus:outline-none focus:border-[#00aaff]"
                        />
                        <button
                          type="button"
                          disabled={bulkUserBusy}
                          onClick={() => void handleBulkUsers('ban')}
                          className="min-h-[40px] sm:min-h-[32px] px-2.5 text-xs sm:text-[11px] bg-red-950/40 hover:bg-red-900/50 text-red-400 border border-red-800/40 cursor-pointer"
                        >
                          Ban Selected
                        </button>
                        <button
                          type="button"
                          disabled={bulkUserBusy}
                          onClick={() => void handleBulkUsers('unban')}
                          className="min-h-[40px] sm:min-h-[32px] px-2.5 text-xs sm:text-[11px] bg-emerald-950/40 hover:bg-emerald-900/50 text-emerald-400 border border-emerald-800/40 cursor-pointer"
                        >
                          Unban Selected
                        </button>
                        <button
                          type="button"
                          disabled={bulkUserBusy}
                          onClick={() => void handleBulkUsers('revoke-sessions')}
                          className="min-h-[40px] sm:min-h-[32px] px-2.5 text-xs sm:text-[11px] bg-[#141414] hover:bg-[#1e1e1e] text-white border border-[#2a2a2a] cursor-pointer"
                        >
                          Revoke Sessions
                        </button>
                        <button
                          type="button"
                          onClick={() => setSelectedUserIds([])}
                          className="min-h-[40px] sm:min-h-[32px] px-2 text-xs sm:text-[11px] text-[#888888] hover:text-white cursor-pointer"
                        >
                          Clear
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Mobile Stacked User Cards */}
                  <div className="md:hidden border border-[#202020] bg-[#0a0a0a] divide-y divide-[#181818]">
                    <div className="px-3.5 py-2.5 flex items-center justify-between text-xs text-[#888888]">
                      <button
                        type="button"
                        onClick={() => {
                          const selectableIds = filteredUsers
                            .filter((u) => u.username !== currentUser.username)
                            .map((u) => u.id);
                          const allSel =
                            selectableIds.length > 0 &&
                            selectableIds.every((id) => selectedUserIds.includes(id));
                          setSelectedUserIds(
                            allSel
                              ? selectedUserIds.filter((id) => !selectableIds.includes(id))
                              : Array.from(new Set([...selectedUserIds, ...selectableIds]))
                          );
                        }}
                        className="min-h-[36px] inline-flex items-center gap-2 text-xs text-[#cccccc] hover:text-white cursor-pointer"
                      >
                        {filteredUsers.some((u) => selectedUserIds.includes(u.id)) ? (
                          <CheckSquare className="w-4 h-4 text-[#00aaff]" />
                        ) : (
                          <Square className="w-4 h-4" />
                        )}
                        <span>Select all ({filteredUsers.length})</span>
                      </button>
                    </div>
                    {filteredUsers.map((u) => {
                      const isSelf = u.username === currentUser.username;
                      const targetIsProtected =
                        (currentUser.rank === 'Mod' && STAFF_SET.has(u.rank)) ||
                        (currentUser.rank === 'Manager' &&
                          (u.rank === 'Admin' || u.rank === 'Manager'));
                      const canModUser = !isSelf && !targetIsProtected;
                      return (
                        <div key={u.id} className="p-3.5 space-y-2.5 text-xs">
                          <div className="flex items-start gap-2.5">
                            <input
                              type="checkbox"
                              disabled={!canModUser}
                              checked={selectedUserIds.includes(u.id)}
                              onChange={(e) => {
                                setSelectedUserIds((prev) =>
                                  e.target.checked
                                    ? [...prev, u.id]
                                    : prev.filter((id) => id !== u.id)
                                );
                              }}
                              aria-label={`Select user ${u.username}`}
                              className="mt-1.5 h-5 w-5 accent-[#00aaff] disabled:opacity-30 cursor-pointer shrink-0"
                            />
                            <UserAvatar username={u.username} avatarUrl={u.avatarUrl} size="sm" />
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => onSelectUser(u.username)}
                                  className="font-semibold text-sm hover:underline truncate cursor-pointer"
                                  style={
                                    u.customColor ? { color: u.customColor } : { color: '#ffffff' }
                                  }
                                >
                                  {u.username}
                                </button>
                                {u.rank !== 'Member' && renderUserBadge(u.rank)}
                                {u.isBanned ? (
                                  <span className="text-[11px] font-medium text-red-400">
                                    · Banned
                                  </span>
                                ) : (
                                  <span className="text-[11px] text-emerald-400">· Active</span>
                                )}
                              </div>
                              <div className="mt-0.5 text-[11px] text-[#888888] font-mono tabular-nums">
                                #{u.id} · Joined {u.joinedDate} · {u.pastesCount}p · {u.commentsCount}c
                              </div>
                              {u.isBanned && u.banReason && (
                                <p className="mt-1 text-[11px] text-red-400/90 break-words">
                                  Reason: {u.banReason}
                                </p>
                              )}
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                            {canManageRoles &&
                            !(currentUser.rank === 'Manager' && u.rank === 'Admin') ? (
                              <select
                                aria-label={`Rank for ${u.username}`}
                                value={u.rank}
                                disabled={busyId === u.id}
                                onChange={(e) =>
                                  void handleRankChange(u.id, e.target.value as UserRank)
                                }
                                className="min-h-[42px] px-2.5 bg-[#111111] border border-[#262626] text-base text-white focus:outline-none focus:border-[#00aaff]"
                              >
                                {RANK_OPTIONS.filter(
                                  (r) => currentUser.rank === 'Admin' || r !== 'Admin'
                                ).map((r) => (
                                  <option key={r} value={r}>
                                    {r}
                                  </option>
                                ))}
                              </select>
                            ) : (
                              <span className="min-h-[42px] px-2 inline-flex items-center text-xs text-[#aaaaaa]">
                                Rank: {u.rank}
                              </span>
                            )}

                            <button
                              type="button"
                              onClick={() => void openUserInspector(u.id)}
                              className="min-h-[42px] px-3 text-xs bg-[#141414] hover:bg-[#1e1e1e] text-white border border-[#282828] inline-flex items-center gap-1 cursor-pointer ml-auto"
                            >
                              <UserCog className="w-3.5 h-3.5" />
                              <span>Inspect</span>
                            </button>

                            {canManageRoles && canModUser && (
                              <button
                                type="button"
                                onClick={() => handleOpenResetPassword(u)}
                                title="Reset password"
                                aria-label={`Reset password for ${u.username}`}
                                className="h-[42px] w-[42px] inline-flex items-center justify-center bg-[#121212] hover:bg-[#1b1b1b] text-[#aaaaaa] hover:text-white border border-[#262626] cursor-pointer"
                              >
                                <KeyRound className="w-4 h-4" />
                              </button>
                            )}

                            {canModUser &&
                              (u.isBanned ? (
                                <button
                                  type="button"
                                  disabled={busyId === u.id}
                                  onClick={() => void handleUnban(u)}
                                  className="min-h-[42px] px-3 text-xs bg-emerald-950/30 hover:bg-emerald-900/40 text-emerald-400 border border-emerald-700/40 cursor-pointer"
                                >
                                  Unban
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setBanTarget(u);
                                    setBanReason('');
                                  }}
                                  className="min-h-[42px] px-3 text-xs bg-red-950/30 hover:bg-red-900/40 text-red-400 border border-red-800/40 inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <Ban className="w-3.5 h-3.5" />
                                  <span>Ban</span>
                                </button>
                              ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Desktop Table */}
                  <div className="hidden md:block border border-[#202020] bg-[#0a0a0a] overflow-x-auto">
                    <table className="w-full text-left border-collapse min-w-[780px]">
                      <thead>
                        <tr className="border-b border-[#1f1f1f] text-[11px] uppercase tracking-wider text-[#777777]">
                          <th className="py-2.5 px-3 w-9">
                            <button
                              type="button"
                              aria-label="Select all visible users"
                              onClick={() => {
                                const selectableIds = filteredUsers
                                  .filter((u) => u.username !== currentUser.username)
                                  .map((u) => u.id);
                                const allSel =
                                  selectableIds.length > 0 &&
                                  selectableIds.every((id) => selectedUserIds.includes(id));
                                setSelectedUserIds(
                                  allSel
                                    ? selectedUserIds.filter((id) => !selectableIds.includes(id))
                                    : Array.from(new Set([...selectedUserIds, ...selectableIds]))
                                );
                              }}
                              className="text-[#888888] hover:text-white cursor-pointer"
                            >
                              {filteredUsers.some((u) => selectedUserIds.includes(u.id)) ? (
                                <CheckSquare className="w-4 h-4 text-[#00aaff]" />
                              ) : (
                                <Square className="w-4 h-4" />
                              )}
                            </button>
                          </th>
                          <th className="py-2.5 px-3">Account</th>
                          <th className="py-2.5 px-3">Rank</th>
                          <th className="py-2.5 px-3">Status</th>
                          <th className="py-2.5 px-3 text-right">Activity</th>
                          <th className="py-2.5 px-3 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#161616] text-xs">
                        {filteredUsers.map((u) => {
                          const isSelf = u.username === currentUser.username;
                          const targetIsProtected =
                            (currentUser.rank === 'Mod' && STAFF_SET.has(u.rank)) ||
                            (currentUser.rank === 'Manager' &&
                              (u.rank === 'Admin' || u.rank === 'Manager'));
                          const canModUser = !isSelf && !targetIsProtected;
                          return (
                            <tr key={u.id} className="hover:bg-[#0f0f0f]">
                              <td className="py-2.5 px-3">
                                <input
                                  type="checkbox"
                                  disabled={!canModUser}
                                  checked={selectedUserIds.includes(u.id)}
                                  onChange={(e) => {
                                    setSelectedUserIds((prev) =>
                                      e.target.checked
                                        ? [...prev, u.id]
                                        : prev.filter((id) => id !== u.id)
                                    );
                                  }}
                                  aria-label={`Select user ${u.username}`}
                                  className="h-4 w-4 accent-[#00aaff] disabled:opacity-30 cursor-pointer"
                                />
                              </td>
                              <td className="py-2.5 px-3">
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <UserAvatar
                                    username={u.username}
                                    avatarUrl={u.avatarUrl}
                                    size="sm"
                                  />
                                  <div className="min-w-0">
                                    <div className="flex items-center gap-1.5">
                                      <button
                                        type="button"
                                        onClick={() => onSelectUser(u.username)}
                                        className="font-medium hover:underline truncate cursor-pointer"
                                        style={
                                          u.customColor ? { color: u.customColor } : { color: '#ffffff' }
                                        }
                                      >
                                        {u.username}
                                      </button>
                                      {u.rank !== 'Member' && renderUserBadge(u.rank)}
                                    </div>
                                    <div className="text-[11px] text-[#777777] font-mono tabular-nums">
                                      #{u.id} · Joined {u.joinedDate}
                                    </div>
                                  </div>
                                </div>
                              </td>
                              <td className="py-2.5 px-3">
                                {canManageRoles &&
                                !(currentUser.rank === 'Manager' && u.rank === 'Admin') ? (
                                  <select
                                    aria-label={`Rank for ${u.username}`}
                                    value={u.rank}
                                    disabled={busyId === u.id}
                                    onChange={(e) =>
                                      void handleRankChange(u.id, e.target.value as UserRank)
                                    }
                                    className="h-8 px-2 bg-[#111111] border border-[#262626] text-xs text-white focus:outline-none focus:border-[#00aaff]"
                                  >
                                    {RANK_OPTIONS.filter(
                                      (r) => currentUser.rank === 'Admin' || r !== 'Admin'
                                    ).map((r) => (
                                      <option key={r} value={r}>
                                        {r}
                                      </option>
                                    ))}
                                  </select>
                                ) : (
                                  <span className="text-[#aaaaaa]">{u.rank}</span>
                                )}
                              </td>
                              <td className="py-2.5 px-3">
                                {u.isBanned ? (
                                  <span className="text-red-400 font-medium">
                                    Banned{u.banReason ? ` · ${u.banReason}` : ''}
                                  </span>
                                ) : (
                                  <span className="text-emerald-400">Active</span>
                                )}
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[11px] text-[#888888]">
                                {u.pastesCount}p · {u.commentsCount}c
                              </td>
                              <td className="py-2.5 px-3">
                                <div className="flex items-center justify-end gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => void openUserInspector(u.id)}
                                    className="h-8 px-2.5 text-[11px] bg-[#141414] hover:bg-[#1e1e1e] text-white border border-[#282828] inline-flex items-center gap-1 cursor-pointer"
                                  >
                                    <UserCog className="w-3.5 h-3.5" />
                                    <span>Inspect</span>
                                  </button>
                                  {canManageRoles && canModUser && (
                                    <button
                                      type="button"
                                      onClick={() => handleOpenResetPassword(u)}
                                      title="Reset password"
                                      className="h-8 w-8 inline-flex items-center justify-center bg-[#121212] hover:bg-[#1b1b1b] text-[#aaaaaa] hover:text-white border border-[#262626] cursor-pointer"
                                    >
                                      <KeyRound className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                  {canModUser &&
                                    (u.isBanned ? (
                                      <button
                                        type="button"
                                        disabled={busyId === u.id}
                                        onClick={() => void handleUnban(u)}
                                        className="h-8 px-2.5 text-[11px] bg-emerald-950/30 hover:bg-emerald-900/40 text-emerald-400 border border-emerald-700/40 cursor-pointer"
                                      >
                                        Unban
                                      </button>
                                    ) : (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setBanTarget(u);
                                          setBanReason('');
                                        }}
                                        className="h-8 px-2.5 text-[11px] bg-red-950/30 hover:bg-red-900/40 text-red-400 border border-red-800/40 inline-flex items-center gap-1 cursor-pointer"
                                      >
                                        <Ban className="w-3 h-3" />
                                        <span>Ban</span>
                                      </button>
                                    ))}
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* BROADCAST, BANNER & TELEGRAM LINKS */}
              {section === 'broadcast' && canManageRoles && (
                <div className="space-y-5">
                  {/* Mass Notification Broadcast */}
                  <form
                    onSubmit={handleSendBroadcast}
                    className="border border-[#202020] bg-[#0a0a0a] p-5 space-y-4"
                  >
                    <div className="flex items-center justify-between gap-2 border-b border-[#191919] pb-3">
                      <div className="flex items-center gap-2">
                        <Radio className="w-4 h-4 text-[#00aaff]" />
                        <h2 className="text-sm font-semibold text-white">
                          Send In-App Notification Broadcast
                        </h2>
                      </div>
                      <span className="text-[11px] text-[#777777]">
                        Delivers to notification bell for active accounts
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] text-[#999999] mb-1">
                          Target Audience
                        </label>
                        <select
                          value={broadcastTarget}
                          onChange={(e) =>
                            setBroadcastTarget(e.target.value as 'all' | 'staff' | UserRank)
                          }
                          className="w-full min-h-[44px] sm:min-h-[36px] px-3 bg-[#111111] border border-[#262626] text-base sm:text-xs text-white focus:outline-none focus:border-[#00aaff]"
                        >
                          <option value="all">All Active Users</option>
                          <option value="staff">Staff Only (Admin, Manager, Mod)</option>
                          {RANK_OPTIONS.map((r) => (
                            <option key={r} value={r}>
                              Rank: {r}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-[11px] text-[#999999] mb-1">
                          Optional Destination Link
                        </label>
                        <input
                          type="text"
                          value={broadcastLinkUrl}
                          onChange={(e) => setBroadcastLinkUrl(e.target.value)}
                          placeholder="/ or /upgrade or https://..."
                          className="w-full min-h-[44px] sm:min-h-[36px] px-3 bg-[#111111] border border-[#262626] text-base sm:text-xs text-white placeholder-[#555555] focus:outline-none focus:border-[#00aaff]"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] text-[#999999] mb-1">
                        Notification Title
                      </label>
                      <input
                        type="text"
                        required
                        maxLength={80}
                        value={broadcastTitle}
                        onChange={(e) => setBroadcastTitle(e.target.value)}
                        placeholder="e.g. Scheduled Maintenance Tonight"
                        className="w-full min-h-[44px] sm:min-h-[36px] px-3 bg-[#111111] border border-[#262626] text-base sm:text-xs text-white placeholder-[#555555] focus:outline-none focus:border-[#00aaff]"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] text-[#999999] mb-1">
                        Message ({broadcastMessage.length}/200)
                      </label>
                      <textarea
                        rows={2}
                        required
                        maxLength={200}
                        value={broadcastMessage}
                        onChange={(e) => setBroadcastMessage(e.target.value)}
                        placeholder="Short notification message delivered to matching users..."
                        className="w-full p-2.5 bg-[#111111] border border-[#262626] text-base sm:text-xs text-white placeholder-[#555555] focus:outline-none focus:border-[#00aaff]"
                      />
                    </div>

                    <div className="flex justify-end">
                      <button
                        type="submit"
                        disabled={broadcastBusy}
                        className="min-h-[44px] sm:min-h-[36px] px-4 text-xs font-medium bg-[#00aaff] hover:bg-[#19b3ff] text-black disabled:opacity-50 inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>{broadcastBusy ? 'Sending...' : 'Send Broadcast'}</span>
                      </button>
                    </div>
                  </form>

                  {/* Site Announcement Banner */}
                  <form
                    onSubmit={handleSaveBanner}
                    className="border border-[#202020] bg-[#0a0a0a] p-4 sm:p-5 space-y-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#191919] pb-3">
                      <div className="flex items-center gap-2">
                        <Megaphone className="w-4 h-4 text-[#00aaff]" />
                        <h2 className="text-sm font-semibold text-white">
                          Site Announcement Banner
                        </h2>
                      </div>
                      <label className="min-h-[36px] inline-flex items-center gap-2 text-xs text-[#cccccc] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={bannerEnabled}
                          onChange={(e) => setBannerEnabled(e.target.checked)}
                          className="h-4 w-4 accent-[#00aaff]"
                        />
                        <span>Banner visible</span>
                      </label>
                    </div>

                    <div>
                      <label className="block text-[11px] text-[#999999] mb-1">
                        Banner Message ({bannerMessage.length}/240)
                      </label>
                      <input
                        type="text"
                        maxLength={240}
                        value={bannerMessage}
                        onChange={(e) => setBannerMessage(e.target.value)}
                        placeholder="Announcement shown at the top of the site..."
                        className="w-full min-h-[44px] sm:min-h-[36px] px-3 bg-[#111111] border border-[#262626] text-base sm:text-xs text-white placeholder-[#555555] focus:outline-none focus:border-[#00aaff]"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] text-[#999999] mb-1">
                          Optional Link Label
                        </label>
                        <input
                          type="text"
                          maxLength={40}
                          value={bannerLinkText}
                          onChange={(e) => setBannerLinkText(e.target.value)}
                          placeholder="Read more"
                          className="w-full min-h-[44px] sm:min-h-[36px] px-3 bg-[#111111] border border-[#262626] text-base sm:text-xs text-white placeholder-[#555555] focus:outline-none focus:border-[#00aaff]"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-[#999999] mb-1">
                          Optional Link URL
                        </label>
                        <input
                          type="text"
                          value={bannerLinkUrl}
                          onChange={(e) => setBannerLinkUrl(e.target.value)}
                          placeholder="/upgrade or https://..."
                          className="w-full min-h-[44px] sm:min-h-[36px] px-3 bg-[#111111] border border-[#262626] text-base sm:text-xs text-white placeholder-[#555555] focus:outline-none focus:border-[#00aaff]"
                        />
                      </div>
                    </div>

                    <div className="flex justify-end">
                      <button
                        type="submit"
                        disabled={savingBanner}
                        className="min-h-[44px] sm:min-h-[36px] px-4 text-xs font-medium bg-[#161616] hover:bg-[#222222] text-white border border-[#2e2e2e] disabled:opacity-50 cursor-pointer"
                      >
                        {savingBanner ? 'Saving...' : 'Save Banner'}
                      </button>
                    </div>
                  </form>

                  {/* Community Telegram Links */}
                  <form
                    onSubmit={handleSaveSiteLinks}
                    className="border border-[#202020] bg-[#0a0a0a] p-4 sm:p-5 space-y-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#191919] pb-3">
                      <h2 className="text-sm font-semibold text-white">
                        Homepage & Upgrade Telegram Links
                      </h2>
                      <button
                        type="button"
                        onClick={() => {
                          setChannelLabelInput('WDNC Telegram Channel');
                          setChannelUrlInput('https://t.me/wdnc_official');
                          setChatLabelInput('WDNC Telegram Chat');
                          setChatUrlInput('https://t.me/wdnc_chat');
                          setSupportUrlInput('https://t.me/mont_hh');
                        }}
                        className="min-h-[36px] px-2 -mr-2 text-[11px] text-[#888888] hover:text-white inline-flex items-center gap-1 cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>Reset Defaults</span>
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] text-[#999999] mb-1">
                          Channel Label
                        </label>
                        <input
                          type="text"
                          required
                          maxLength={60}
                          value={channelLabelInput}
                          onChange={(e) => setChannelLabelInput(e.target.value)}
                          className="w-full min-h-[44px] sm:min-h-[36px] px-3 bg-[#111111] border border-[#262626] text-base sm:text-xs text-white focus:outline-none focus:border-[#00aaff]"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-[#999999] mb-1">
                          Channel HTTPS URL
                        </label>
                        <input
                          type="url"
                          required
                          value={channelUrlInput}
                          onChange={(e) => setChannelUrlInput(e.target.value)}
                          className="w-full min-h-[44px] sm:min-h-[36px] px-3 bg-[#111111] border border-[#262626] text-base sm:text-xs text-white focus:outline-none focus:border-[#00aaff]"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-[#999999] mb-1">Chat Label</label>
                        <input
                          type="text"
                          required
                          maxLength={60}
                          value={chatLabelInput}
                          onChange={(e) => setChatLabelInput(e.target.value)}
                          className="w-full min-h-[44px] sm:min-h-[36px] px-3 bg-[#111111] border border-[#262626] text-base sm:text-xs text-white focus:outline-none focus:border-[#00aaff]"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-[#999999] mb-1">
                          Chat HTTPS URL
                        </label>
                        <input
                          type="url"
                          required
                          value={chatUrlInput}
                          onChange={(e) => setChatUrlInput(e.target.value)}
                          className="w-full min-h-[44px] sm:min-h-[36px] px-3 bg-[#111111] border border-[#262626] text-base sm:text-xs text-white focus:outline-none focus:border-[#00aaff]"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] text-[#999999] mb-1">
                        Upgrade Support Telegram URL
                      </label>
                      <input
                        type="url"
                        required
                        value={supportUrlInput}
                        onChange={(e) => setSupportUrlInput(e.target.value)}
                        className="w-full min-h-[44px] sm:min-h-[36px] px-3 bg-[#111111] border border-[#262626] text-base sm:text-xs text-white focus:outline-none focus:border-[#00aaff]"
                      />
                    </div>

                    <div className="flex justify-end">
                      <button
                        type="submit"
                        disabled={savingLinks}
                        className="min-h-[44px] sm:min-h-[36px] px-4 text-xs font-medium bg-[#161616] hover:bg-[#222222] text-white border border-[#2e2e2e] disabled:opacity-50 cursor-pointer"
                      >
                        {savingLinks ? 'Saving...' : 'Save Telegram Links'}
                      </button>
                    </div>
                  </form>
                </div>
              )}

              {/* SEASONAL SITE THEME PICKER */}
              {section === 'themes' && canManageRoles && (
                <div className="space-y-5">
                  <div className="border border-[#202020] bg-[#0a0a0a] p-4 sm:p-5 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#191919] pb-3">
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-2">
                          <Sparkles className="w-4 h-4 text-[#00aaff]" />
                          <h2 className="text-sm font-semibold text-white">
                            Active Seasonal Theme
                          </h2>
                        </div>
                        <p className="text-[11px] text-[#777777]">
                          Updates the logo accessory and smooth background canvas for all visitors. Site colors remain monochrome black.
                        </p>
                      </div>
                      <div className="flex items-center gap-3">
                        {siteTheme.updatedBy && (
                          <span className="text-[11px] text-[#777777] hidden sm:inline">
                            Last set by {siteTheme.updatedBy} ·{' '}
                            {formatShortDate(siteTheme.updatedAt)}
                          </span>
                        )}
                        {siteTheme.theme !== 'normal' && (
                          <button
                            type="button"
                            disabled={savingThemeId !== null}
                            onClick={() => void handleSelectSiteTheme('normal')}
                            className="min-h-[36px] px-2.5 text-[11px] text-[#999999] hover:text-white border border-[#262626] bg-[#111111] hover:bg-[#191919] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                          >
                            <RotateCcw className="w-3 h-3" />
                            <span>Reset to Normal</span>
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
                      {SITE_THEME_OPTIONS.map((option) => {
                        const isActive = siteTheme.theme === option.id;
                        const isSaving = savingThemeId === option.id;
                        return (
                          <button
                            key={option.id}
                            type="button"
                            disabled={savingThemeId !== null}
                            aria-pressed={isActive}
                            onClick={() => void handleSelectSiteTheme(option.id)}
                            className={`group text-left border p-3.5 transition-colors cursor-pointer min-h-[44px] flex flex-col gap-3 focus-visible:outline focus-visible:outline-1 focus-visible:outline-[#00aaff] disabled:cursor-wait ${
                              isActive
                                ? 'border-[#00aaff] bg-[#0b1318]'
                                : 'border-[#202020] bg-[#080808] hover:border-[#383838] hover:bg-[#101010]'
                            }`}
                          >
                            <div className="relative flex items-center justify-center rounded border border-[#1a1a1a] bg-black py-4 overflow-hidden">
                              <DemonLogo
                                theme={option.id}
                                className="w-20 h-20 transition-transform duration-200 group-hover:scale-105"
                              />
                              <span
                                className="absolute left-2.5 top-2.5 h-2 w-2 rounded-full"
                                style={{ backgroundColor: option.swatch }}
                                aria-hidden="true"
                              />
                              {isActive && (
                                <span className="absolute right-2 top-2 flex h-5 w-5 items-center justify-center rounded-full bg-[#00aaff] text-black">
                                  <Check className="h-3 w-3 stroke-[2.5]" />
                                </span>
                              )}
                            </div>

                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <div className="text-xs font-semibold text-white">
                                  {option.name}
                                </div>
                                <div className="mt-0.5 text-[11px] text-[#777777]">
                                  {option.description}
                                </div>
                              </div>
                              <span
                                className={`text-[10px] font-medium shrink-0 mt-0.5 ${
                                  isActive
                                    ? 'text-[#00aaff]'
                                    : isSaving
                                      ? 'text-[#aaaaaa]'
                                      : 'text-[#555555] group-hover:text-[#999999]'
                                }`}
                              >
                                {isSaving ? 'Applying...' : isActive ? 'Active' : 'Apply'}
                              </span>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {/* LIVE ACTIVITY & HEATMAP */}
              {section === 'activity' && canManageRoles && (
                <AdminActivityPanel
                  authToken={authToken}
                  isFullAdmin={isFullAdmin}
                  onSelectUser={onSelectUser}
                  showToast={showToast}
                />
              )}

              {/* TRANSPARENT SITE BOTS */}
              {section === 'bots' && canManageRoles && (
                <AdminBotsPanel
                  authToken={authToken}
                  onOpenPaste={onOpenPaste}
                  onDataChanged={onDataChanged}
                  showToast={showToast}
                />
              )}

              {/* CLOUD STORAGE QUOTAS & MODERATION */}
              {section === 'storage' && (
                <AdminCloudPanel
                  authToken={authToken}
                  canManageQuotas={canManageRoles}
                  onSelectUser={onSelectUser}
                  showToast={showToast}
                />
              )}

              {/* SECURITY, RULES & BACKUP */}
              {section === 'moderation' && canManageRoles && (
                <div className="space-y-5">
                  <form
                    onSubmit={handleSaveSiteSettings}
                    className="border border-[#202020] bg-[#0a0a0a] divide-y divide-[#1a1a1a]"
                  >
                    <div className="px-5 py-3.5 flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <SlidersHorizontal className="w-4 h-4 text-[#00aaff]" />
                        <h2 className="text-sm font-semibold text-white">
                          Platform Safeguards & Limits
                        </h2>
                      </div>
                      {siteSettings.updatedBy && (
                        <span className="text-[11px] text-[#777777]">
                          Last updated by {siteSettings.updatedBy} ·{' '}
                          {formatShortDate(siteSettings.updatedAt)}
                        </span>
                      )}
                    </div>

                    <div className="divide-y divide-[#161616]">
                      <label className="px-5 py-3.5 flex items-center justify-between gap-4 cursor-pointer hover:bg-[#0e0e0e]">
                        <div>
                          <div className="text-xs font-medium text-white">
                            Allow New User Registrations
                          </div>
                          <div className="text-[11px] text-[#777777]">
                            When turned off, new account sign-ups are blocked while existing users
                            can still sign in.
                          </div>
                        </div>
                        <input
                          type="checkbox"
                          checked={settingsForm.allowRegistrations}
                          onChange={(e) =>
                            setSettingsForm((prev) => ({
                              ...prev,
                              allowRegistrations: e.target.checked,
                            }))
                          }
                          className="h-4 w-4 accent-[#00aaff]"
                        />
                      </label>

                      <label className="px-5 py-3.5 flex items-center justify-between gap-4 cursor-pointer hover:bg-[#0e0e0e]">
                        <div>
                          <div className="text-xs font-medium text-white">
                            Allow Anonymous Pastes
                          </div>
                          <div className="text-[11px] text-[#777777]">
                            Require sign-in before creating pastes when disabled.
                          </div>
                        </div>
                        <input
                          type="checkbox"
                          checked={settingsForm.allowAnonymousPastes}
                          onChange={(e) =>
                            setSettingsForm((prev) => ({
                              ...prev,
                              allowAnonymousPastes: e.target.checked,
                            }))
                          }
                          className="h-4 w-4 accent-[#00aaff]"
                        />
                      </label>

                      <label className="px-5 py-3.5 flex items-center justify-between gap-4 cursor-pointer hover:bg-[#0e0e0e]">
                        <div>
                          <div className="text-xs font-medium text-white">
                            Read-Only Maintenance Mode
                          </div>
                          <div className="text-[11px] text-[#777777]">
                            Stops all non-staff paste creation, paste editing, and comments across
                            WDNC.
                          </div>
                        </div>
                        <input
                          type="checkbox"
                          checked={settingsForm.readOnlyMode}
                          onChange={(e) =>
                            setSettingsForm((prev) => ({
                              ...prev,
                              readOnlyMode: e.target.checked,
                            }))
                          }
                          className="h-4 w-4 accent-amber-500"
                        />
                      </label>
                    </div>

                    <div className="p-5 space-y-4">
                      <div>
                        <label className="block text-xs font-medium text-white mb-1.5">
                          Maximum Paste Content Length (1,000 – 200,000 chars)
                        </label>
                        <div className="flex flex-wrap items-center gap-2">
                          <input
                            type="number"
                            min={1000}
                            max={200000}
                            step={1000}
                            value={settingsForm.maxPasteLength}
                            onChange={(e) =>
                              setSettingsForm((prev) => ({
                                ...prev,
                                maxPasteLength: Number(e.target.value) || 1000,
                              }))
                            }
                            className="min-h-[44px] sm:min-h-[36px] w-full sm:w-40 px-3 bg-[#111111] border border-[#262626] text-base sm:text-xs font-mono tabular-nums text-white focus:outline-none focus:border-[#00aaff]"
                          />
                          {[10000, 50000, 100000, 200000].map((preset) => (
                            <button
                              key={preset}
                              type="button"
                              onClick={() =>
                                setSettingsForm((prev) => ({ ...prev, maxPasteLength: preset }))
                              }
                              className={`min-h-[40px] sm:min-h-[36px] px-2.5 text-xs font-mono tabular-nums border cursor-pointer ${
                                settingsForm.maxPasteLength === preset
                                  ? 'bg-[#171717] text-white border-[#383838]'
                                  : 'bg-[#101010] text-[#888888] border-[#222222] hover:text-white'
                              }`}
                            >
                              {preset.toLocaleString()}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-white mb-1">
                          Blocked Keywords Filter ({settingsForm.blockedKeywords.length}/50)
                        </label>
                        <p className="text-[11px] text-[#777777] mb-2">
                          Non-staff pastes and comments containing any listed phrase
                          (case-insensitive) are automatically rejected.
                        </p>
                        <div className="flex flex-col sm:flex-row sm:items-center gap-2 mb-3">
                          <input
                            type="text"
                            maxLength={60}
                            value={newKeywordInput}
                            onChange={(e) => setNewKeywordInput(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                handleAddKeyword();
                              }
                            }}
                            placeholder="Add blocked word or domain..."
                            className="flex-1 min-h-[44px] sm:min-h-[36px] px-3 bg-[#111111] border border-[#262626] text-base sm:text-xs text-white placeholder-[#555555] focus:outline-none focus:border-[#00aaff]"
                          />
                          <button
                            type="button"
                            onClick={handleAddKeyword}
                            className="min-h-[44px] sm:min-h-[36px] px-3.5 text-xs font-medium bg-[#151515] hover:bg-[#1f1f1f] text-white border border-[#2c2c2c] cursor-pointer"
                          >
                            Add Keyword
                          </button>
                        </div>

                        {settingsForm.blockedKeywords.length > 0 && (
                          <div className="border border-[#1c1c1c] divide-y divide-[#161616]">
                            {settingsForm.blockedKeywords.map((kw) => (
                              <div
                                key={kw}
                                className="px-3 py-2 flex items-center justify-between text-xs"
                              >
                                <span className="font-mono text-[#cccccc] break-all">{kw}</span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setSettingsForm((prev) => ({
                                      ...prev,
                                      blockedKeywords: prev.blockedKeywords.filter((k) => k !== kw),
                                    }))
                                  }
                                  className="min-h-[36px] px-2 -mr-2 text-xs sm:text-[11px] text-[#777777] hover:text-red-400 cursor-pointer shrink-0"
                                >
                                  Remove
                                </button>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="px-5 py-3 flex justify-end">
                      <button
                        type="submit"
                        disabled={savingSettings}
                        className="min-h-[44px] sm:min-h-[36px] px-4 text-xs font-medium bg-[#00aaff] hover:bg-[#19b3ff] text-black disabled:opacity-50 cursor-pointer"
                      >
                        {savingSettings ? 'Saving...' : 'Save Security Settings'}
                      </button>
                    </div>
                  </form>

                  {isFullAdmin && (
                    <div className="border border-[#202020] bg-[#0a0a0a] p-5 flex flex-wrap items-center justify-between gap-4">
                      <div>
                        <h3 className="text-sm font-semibold text-white">
                          Full Database Backup Export
                        </h3>
                        <p className="text-xs text-[#888888] mt-1">
                          Download a sanitized JSON snapshot of users, pastes, reports, tickets,
                          settings, and audit logs (password hashes and session tokens are excluded).
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={exportingBackup}
                        onClick={handleDownloadBackup}
                        className="min-h-[44px] sm:min-h-[36px] px-4 text-xs font-medium bg-[#141414] hover:bg-[#1d1d1d] text-white border border-[#2c2c2c] inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>{exportingBackup ? 'Exporting...' : 'Download JSON Backup'}</span>
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* AUDIT LOG */}
              {section === 'log' && (
                <div className="space-y-3">
                  <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-2.5 border border-[#202020] bg-[#0a0a0a] p-3">
                    <div className="relative flex-1 min-w-0 sm:min-w-[200px]">
                      <Search className="w-3.5 h-3.5 text-[#666666] absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={logSearch}
                        onChange={(e) => setLogSearch(e.target.value)}
                        placeholder="Filter by staff actor, action, or target..."
                        className="w-full min-h-[44px] sm:min-h-[36px] pl-8 pr-3 bg-[#111111] border border-[#242424] text-base sm:text-xs text-white placeholder-[#666666] focus:outline-none focus:border-[#00aaff]"
                      />
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {(['all', 'users', 'pastes', 'tickets', 'settings'] as LogCategoryFilter[]).map(
                        (cat) => (
                          <button
                            key={cat}
                            type="button"
                            onClick={() => setLogCategory(cat)}
                            className={`min-h-[40px] sm:min-h-[36px] px-3 text-xs capitalize border cursor-pointer ${
                              logCategory === cat
                                ? 'bg-[#171717] text-white border-[#333333]'
                                : 'text-[#888888] border-[#202020] hover:text-white'
                            }`}
                          >
                            {cat}
                          </button>
                        )
                      )}

                      <button
                        type="button"
                        onClick={handleExportAuditCsv}
                        disabled={filteredLogs.length === 0}
                        className="min-h-[40px] sm:min-h-[36px] px-3 text-xs bg-[#121212] hover:bg-[#1a1a1a] text-white border border-[#272727] inline-flex items-center gap-1.5 disabled:opacity-40 cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Export CSV</span>
                      </button>

                      {isFullAdmin &&
                        (confirmClearLogs ? (
                          <>
                            <button
                              type="button"
                              disabled={busyId === 'clear-logs'}
                              onClick={() => void handleClearAuditLogs()}
                              className="min-h-[40px] sm:min-h-[36px] px-3 text-xs font-medium bg-red-600/20 text-red-400 border border-red-600/40 cursor-pointer"
                            >
                              Confirm Clear
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmClearLogs(false)}
                              className="min-h-[40px] sm:min-h-[36px] px-2 text-xs text-[#888888] hover:text-white cursor-pointer"
                            >
                              Cancel
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmClearLogs(true)}
                            className="min-h-[40px] sm:min-h-[36px] px-3 text-xs bg-red-950/30 hover:bg-red-900/40 text-red-400 border border-red-800/40 cursor-pointer"
                          >
                            Clear Log
                          </button>
                        ))}
                    </div>
                  </div>

                  {filteredLogs.length === 0 ? (
                    <div className="border border-[#202020] bg-[#0a0a0a] p-10 text-center text-xs text-[#777777]">
                      No audit events match your filter.
                    </div>
                  ) : (
                    <>
                      {/* Mobile Audit Event Cards */}
                      <div className="md:hidden border border-[#202020] bg-[#0a0a0a] divide-y divide-[#161616]">
                        {filteredLogs.map((entry) => (
                          <div key={entry.id} className="p-3.5 space-y-1 text-xs">
                            <div className="flex items-center justify-between gap-2">
                              <div className="min-w-0 truncate">
                                <span className="font-semibold text-white">{entry.actor}</span>{' '}
                                <span className="text-[11px] text-[#777777]">
                                  ({entry.actorRank})
                                </span>
                              </div>
                              <span className="text-[11px] text-[#777777] font-mono tabular-nums shrink-0">
                                {formatShortDate(entry.createdAt)}
                              </span>
                            </div>
                            <div className="text-[#dddddd] break-words">
                              <span>{entry.action}</span>{' '}
                              <span className="font-mono text-[11px] text-[#00aaff]">
                                {entry.target}
                              </span>
                            </div>
                            {entry.details && (
                              <p className="text-[11px] text-[#888888] break-words">
                                {entry.details}
                              </p>
                            )}
                          </div>
                        ))}
                      </div>

                      {/* Desktop Table */}
                      <div className="hidden md:block border border-[#202020] bg-[#0a0a0a] overflow-x-auto">
                        <table className="w-full text-left border-collapse min-w-[680px]">
                          <thead>
                            <tr className="border-b border-[#1f1f1f] text-[11px] uppercase tracking-wider text-[#777777]">
                              <th className="py-2.5 px-3">Time</th>
                              <th className="py-2.5 px-3">Staff Actor</th>
                              <th className="py-2.5 px-3">Action</th>
                              <th className="py-2.5 px-3">Target</th>
                              <th className="py-2.5 px-3">Details</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#151515] text-xs">
                            {filteredLogs.map((entry) => (
                              <tr key={entry.id} className="hover:bg-[#0f0f0f]">
                                <td className="py-2.5 px-3 font-mono tabular-nums text-[11px] text-[#777777] whitespace-nowrap">
                                  {formatShortDate(entry.createdAt)}
                                </td>
                                <td className="py-2.5 px-3">
                                  <span className="font-medium text-white">{entry.actor}</span>{' '}
                                  <span className="text-[11px] text-[#777777]">
                                    ({entry.actorRank})
                                  </span>
                                </td>
                                <td className="py-2.5 px-3 text-[#dddddd]">{entry.action}</td>
                                <td className="py-2.5 px-3 font-mono text-[11px] text-[#00aaff]">
                                  {entry.target}
                                </td>
                                <td className="py-2.5 px-3 text-[#999999] max-w-[260px] truncate">
                                  {entry.details || '—'}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* PASTE INSPECTOR MODAL */}
      {inspectPasteId && (
        <div
          className="fixed inset-0 z-50 bg-black/75 flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setInspectPasteId(null)}
        >
          <div
            className="w-full sm:max-w-3xl max-h-[92dvh] overflow-y-auto pb-safe rounded-t-2xl sm:rounded-none border border-[#282828] bg-[#0b0b0b]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-auto mt-3 h-1 w-10 rounded-full bg-[#333333] sm:hidden" aria-hidden="true" />
            <div className="px-5 py-3.5 border-b border-[#1f1f1f] flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-semibold text-white min-w-0">
                <FileText className="w-4 h-4 text-[#00aaff] shrink-0" />
                <span className="truncate">Paste Inspector · {inspectPasteId}</span>
              </div>
              <button
                type="button"
                onClick={() => setInspectPasteId(null)}
                aria-label="Close paste inspector"
                className="flex h-10 w-10 -mr-2 items-center justify-center text-[#777777] hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5 sm:w-4 sm:h-4" />
              </button>
            </div>

            {inspectPasteLoading ? (
              <div className="p-8 text-center text-xs text-[#777777]">Loading paste content...</div>
            ) : inspectPasteData ? (
              <div className="p-4 sm:p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#888888] border-b border-[#1a1a1a] pb-3 tabular-nums">
                  <span>
                    Created {inspectPasteData.addedDate} · {inspectPasteData.views} views ·{' '}
                    {inspectPasteData.upvotesCount || 0} upvotes · {inspectPasteData.commentsCount}{' '}
                    comments
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setInspectPasteId(null);
                      onOpenPaste(inspectPasteData.id);
                    }}
                    className="min-h-[36px] text-[#00aaff] hover:underline cursor-pointer"
                  >
                    Open Public Page →
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] text-[#999999] mb-1">Title</label>
                    <input
                      type="text"
                      maxLength={120}
                      value={editPasteTitle}
                      onChange={(e) => setEditPasteTitle(e.target.value)}
                      className="w-full min-h-[44px] sm:min-h-[36px] px-3 bg-[#111111] border border-[#262626] text-base sm:text-xs text-white focus:outline-none focus:border-[#00aaff]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-[#999999] mb-1">
                      Author Username (or Anonymous)
                    </label>
                    <input
                      type="text"
                      value={editPasteAuthor}
                      onChange={(e) => setEditPasteAuthor(e.target.value)}
                      className="w-full min-h-[44px] sm:min-h-[36px] px-3 bg-[#111111] border border-[#262626] text-base sm:text-xs text-white focus:outline-none focus:border-[#00aaff]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] text-[#999999] mb-1">Visibility</label>
                    <select
                      value={editPasteVisibility}
                      onChange={(e) => {
                        const vis = e.target.value as PasteVisibility;
                        setEditPasteVisibility(vis);
                        if (vis !== 'public') setEditPastePinned(false);
                      }}
                      className="w-full min-h-[44px] sm:min-h-[36px] px-2.5 bg-[#111111] border border-[#262626] text-base sm:text-xs text-white"
                    >
                      <option value="public">Public</option>
                      <option value="unlisted">Unlisted</option>
                      <option value="private">Private</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] text-[#999999] mb-1">Tags (comma-sep)</label>
                    <input
                      type="text"
                      value={editPasteTags}
                      onChange={(e) => setEditPasteTags(e.target.value)}
                      placeholder="tag1, tag2"
                      className="w-full min-h-[44px] sm:min-h-[36px] px-3 bg-[#111111] border border-[#262626] text-base sm:text-xs text-white focus:outline-none focus:border-[#00aaff]"
                    />
                  </div>
                  <div className="flex items-end gap-2">
                    <label className="min-h-[44px] sm:min-h-[36px] px-3 bg-[#111111] border border-[#262626] inline-flex items-center gap-2 text-xs text-white cursor-pointer">
                      <input
                        type="checkbox"
                        disabled={editPasteVisibility !== 'public'}
                        checked={editPastePinned}
                        onChange={(e) => setEditPastePinned(e.target.checked)}
                        className="accent-amber-400"
                      />
                      <span>Pinned</span>
                    </label>
                    {editPastePinned && (
                      <select
                        value={editPastePinColor}
                        onChange={(e) =>
                          setEditPastePinColor(
                            e.target.value as 'orange' | 'blue' | 'purple' | 'gold' | 'red'
                          )
                        }
                        className="min-h-[44px] sm:min-h-[36px] px-2 bg-[#111111] border border-[#262626] text-base sm:text-xs text-white"
                      >
                        {PIN_COLORS.map((c) => (
                          <option key={c.value} value={c.value}>
                            {c.label}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                </div>

                <div>
                  <div className="text-[11px] text-[#999999] mb-1">
                    Content Preview ({inspectPasteData.mimeType || 'text/plain'})
                  </div>
                  <pre className="max-h-56 overflow-auto p-3 bg-[#070707] border border-[#1f1f1f] text-xs font-mono text-[#cccccc] whitespace-pre-wrap break-words">
                    {inspectPasteData.content}
                  </pre>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#1a1a1a]">
                  <div className="flex flex-wrap items-center gap-2">
                    {(inspectPasteData.hasPassword || inspectPasteData.passwordProtected) && (
                      <button
                        type="button"
                        disabled={pasteInspectorBusy}
                        onClick={() => void handleSavePasteInspector({ clearPassword: true })}
                        className="min-h-[44px] sm:min-h-[36px] px-3 text-xs bg-[#141414] hover:bg-[#1e1e1e] text-amber-400 border border-[#2c2c2c] cursor-pointer"
                      >
                        Clear Password Lock
                      </button>
                    )}
                    {inspectPasteData.commentsCount > 0 && (
                      <button
                        type="button"
                        disabled={pasteInspectorBusy}
                        onClick={() => void handleSavePasteInspector({ clearComments: true })}
                        className="min-h-[44px] sm:min-h-[36px] px-3 text-xs bg-[#141414] hover:bg-[#1e1e1e] text-[#cccccc] border border-[#2c2c2c] cursor-pointer"
                      >
                        Clear All Comments ({inspectPasteData.commentsCount})
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={pasteInspectorBusy}
                      onClick={() => void handleAdminDeletePaste(inspectPasteData.id)}
                      className="min-h-[44px] sm:min-h-[36px] px-3 text-xs bg-red-950/30 hover:bg-red-900/40 text-red-400 border border-red-800/40 cursor-pointer"
                    >
                      Delete Paste
                    </button>
                  </div>

                  <button
                    type="button"
                    disabled={pasteInspectorBusy}
                    onClick={() => void handleSavePasteInspector()}
                    className="w-full sm:w-auto min-h-[44px] sm:min-h-[36px] px-4 text-xs font-medium bg-[#00aaff] hover:bg-[#19b3ff] text-black disabled:opacity-50 cursor-pointer"
                  >
                    {pasteInspectorBusy ? 'Saving...' : 'Save Paste Changes'}
                  </button>
                </div>
              </div>
            ) : null}
          </div>
        </div>
      )}

      {/* USER INSPECTOR MODAL */}
      {inspectUserId !== null && (
        <div
          className="fixed inset-0 z-50 bg-black/75 flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setInspectUserId(null)}
        >
          <div
            className="w-full sm:max-w-3xl max-h-[92dvh] overflow-y-auto pb-safe rounded-t-2xl sm:rounded-none border border-[#282828] bg-[#0b0b0b]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-auto mt-3 h-1 w-10 rounded-full bg-[#333333] sm:hidden" aria-hidden="true" />
            <div className="px-5 py-3.5 border-b border-[#1f1f1f] flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-semibold text-white">
                <UserCog className="w-4 h-4 text-[#00aaff]" />
                <span>User Account Inspector</span>
              </div>
              <button
                type="button"
                onClick={() => setInspectUserId(null)}
                aria-label="Close user inspector"
                className="flex h-10 w-10 -mr-2 items-center justify-center text-[#777777] hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5 sm:w-4 sm:h-4" />
              </button>
            </div>

            {inspectUserLoading ? (
              <div className="p-8 text-center text-xs text-[#777777]">
                Loading account details...
              </div>
            ) : inspectUserDetails ? (
              (() => {
                const target = inspectUserDetails.user;
                const isSelf = target.username === currentUser.username;
                const targetIsProtected =
                  (currentUser.rank === 'Mod' && STAFF_SET.has(target.rank)) ||
                  (currentUser.rank === 'Manager' &&
                    (target.rank === 'Admin' || target.rank === 'Manager'));
                const canMod = !isSelf && !targetIsProtected;
                return (
                  <div className="divide-y divide-[#1a1a1a]">
                    <div className="p-4 sm:p-5 flex flex-wrap items-start justify-between gap-4">
                      <div className="flex items-center gap-3">
                        <UserAvatar
                          username={target.username}
                          avatarUrl={target.avatarUrl}
                          size="lg"
                        />
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className="text-base font-semibold break-words"
                              style={
                                target.customColor
                                  ? { color: target.customColor }
                                  : { color: '#ffffff' }
                              }
                            >
                              {target.username}
                            </span>
                            {target.rank !== 'Member' && renderUserBadge(target.rank)}
                          </div>
                          <div className="mt-1 text-xs text-[#888888] font-mono tabular-nums">
                            #{target.id} · Joined {target.joinedDate} ·{' '}
                            {inspectUserDetails.activeSessionsCount} active session(s)
                          </div>
                          {target.isBanned && (
                            <div className="mt-1 text-xs text-red-400 break-words">
                              Banned {target.bannedBy ? `by ${target.bannedBy}` : ''}
                              {target.banReason ? ` · Reason: ${target.banReason}` : ''}
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setInspectUserId(null);
                            onSelectUser(target.username);
                          }}
                          className="min-h-[42px] sm:min-h-[32px] px-3 text-xs bg-[#141414] hover:bg-[#1d1d1d] text-white border border-[#282828] cursor-pointer"
                        >
                          Public Profile →
                        </button>
                      </div>
                    </div>

                    {/* Quick Moderation Actions */}
                    <div className="p-4 sm:p-5 space-y-4">
                      {canManageRoles &&
                        !(currentUser.rank === 'Manager' && target.rank === 'Admin') && (
                          <form
                            onSubmit={handleAdminRenameUser}
                            className="flex flex-col sm:flex-row sm:flex-wrap sm:items-end gap-2"
                          >
                            <div className="flex-1 min-w-0 sm:min-w-[200px]">
                              <label className="block text-[11px] text-[#999999] mb-1">
                                Force Rename Username
                              </label>
                              <input
                                type="text"
                                value={renameInput}
                                onChange={(e) => setRenameInput(e.target.value)}
                                maxLength={24}
                                className="w-full min-h-[44px] sm:min-h-[36px] px-3 bg-[#111111] border border-[#262626] text-base sm:text-xs text-white focus:outline-none focus:border-[#00aaff]"
                              />
                            </div>
                            <button
                              type="submit"
                              disabled={userActionBusy || renameInput.trim() === target.username}
                              className="min-h-[44px] sm:min-h-[36px] px-3.5 text-xs font-medium bg-[#151515] hover:bg-[#1f1f1f] text-white border border-[#2c2c2c] disabled:opacity-40 cursor-pointer"
                            >
                              Rename Account
                            </button>
                          </form>
                        )}

                      <div className="flex flex-wrap items-center gap-2">
                        {canMod && (
                          <>
                            <button
                              type="button"
                              disabled={userActionBusy}
                              onClick={() => void handleRevokeUserSessions(target.id)}
                              className="min-h-[42px] sm:min-h-[32px] px-3 text-xs bg-[#141414] hover:bg-[#1e1e1e] text-white border border-[#282828] inline-flex items-center gap-1.5 cursor-pointer"
                            >
                              <LogOut className="w-3.5 h-3.5" />
                              <span>
                                Revoke Sessions ({inspectUserDetails.activeSessionsCount})
                              </span>
                            </button>
                            <button
                              type="button"
                              disabled={userActionBusy}
                              onClick={() => void handleClearUserProfile(target.id)}
                              className="min-h-[42px] sm:min-h-[32px] px-3 text-xs bg-[#141414] hover:bg-[#1e1e1e] text-white border border-[#282828] inline-flex items-center gap-1.5 cursor-pointer"
                            >
                              <Eraser className="w-3.5 h-3.5" />
                              <span>Clear Bio/Avatar/Color</span>
                            </button>
                          </>
                        )}
                        {canManageRoles && canMod && (
                          <button
                            type="button"
                            onClick={() => handleOpenResetPassword(target)}
                            className="min-h-[42px] sm:min-h-[32px] px-3 text-xs bg-[#141414] hover:bg-[#1e1e1e] text-white border border-[#282828] inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <KeyRound className="w-3.5 h-3.5" />
                            <span>Reset Password</span>
                          </button>
                        )}
                        {canMod &&
                          (target.isBanned ? (
                            <button
                              type="button"
                              onClick={() => void handleUnban(target)}
                              className="min-h-[42px] sm:min-h-[32px] px-3 text-xs bg-emerald-950/30 hover:bg-emerald-900/40 text-emerald-400 border border-emerald-700/40 cursor-pointer"
                            >
                              Unban User
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setBanTarget(target);
                                setBanReason('');
                              }}
                              className="min-h-[42px] sm:min-h-[32px] px-3 text-xs bg-red-950/30 hover:bg-red-900/40 text-red-400 border border-red-800/40 inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Ban className="w-3.5 h-3.5" />
                              <span>Ban User</span>
                            </button>
                          ))}
                      </div>
                    </div>

                    {/* Account Activity Sub-tabs */}
                    <div>
                      <div className="px-4 sm:px-5 flex items-center gap-4 border-b border-[#191919] overflow-x-auto">
                        {(['pastes', 'tickets', 'logs'] as const).map((tabKey) => (
                          <button
                            key={tabKey}
                            type="button"
                            onClick={() => setInspectUserTab(tabKey)}
                            className={`min-h-[42px] sm:min-h-[36px] text-xs border-b-2 transition-colors cursor-pointer capitalize whitespace-nowrap ${
                              inspectUserTab === tabKey
                                ? 'border-[#00aaff] text-white font-medium'
                                : 'border-transparent text-[#888888] hover:text-white'
                            }`}
                          >
                            {tabKey === 'pastes'
                              ? `Pastes (${inspectUserDetails.pastes.length})`
                              : tabKey === 'tickets'
                                ? `Tickets (${inspectUserDetails.tickets.length})`
                                : `Audit Trail (${inspectUserDetails.recentLogs.length})`}
                          </button>
                        ))}
                      </div>

                      <div className="max-h-56 overflow-y-auto divide-y divide-[#151515]">
                        {inspectUserTab === 'pastes' &&
                          (inspectUserDetails.pastes.length === 0 ? (
                            <p className="p-5 text-center text-xs text-[#666666]">
                              No pastes authored by this user.
                            </p>
                          ) : (
                            inspectUserDetails.pastes.map((p) => (
                              <div
                                key={p.id}
                                className="px-5 py-2.5 flex items-center justify-between gap-3 text-xs"
                              >
                                <div className="min-w-0">
                                  <button
                                    type="button"
                                    onClick={() => void openPasteInspector(p.id)}
                                    className="font-medium text-white hover:text-[#00aaff] truncate cursor-pointer"
                                  >
                                    {p.title}
                                  </button>
                                  <div className="text-[11px] text-[#777777] font-mono tabular-nums">
                                    {p.id} · {p.visibility || 'public'} · {p.views}v
                                  </div>
                                </div>
                                <span className="text-[11px] text-[#666666] shrink-0">
                                  {p.addedDate}
                                </span>
                              </div>
                            ))
                          ))}

                        {inspectUserTab === 'tickets' &&
                          (inspectUserDetails.tickets.length === 0 ? (
                            <p className="p-5 text-center text-xs text-[#666666]">
                              No support tickets from this user.
                            </p>
                          ) : (
                            inspectUserDetails.tickets.map((t) => (
                              <button
                                key={t.id}
                                type="button"
                                onClick={() => {
                                  setInspectUserId(null);
                                  setTicketFilter('all');
                                  setSelectedTicketId(t.id);
                                  setMobileTicketThreadOpen(true);
                                  setSection('tickets');
                                }}
                                className="w-full min-h-[44px] px-5 py-2.5 flex items-center justify-between text-left hover:bg-[#111111] text-xs cursor-pointer"
                              >
                                <span className="text-white truncate">
                                  #{t.number} · {t.subject}
                                </span>
                                <span className="text-[11px] text-[#888888] capitalize shrink-0 ml-2">
                                  {t.status}
                                </span>
                              </button>
                            ))
                          ))}

                        {inspectUserTab === 'logs' &&
                          (inspectUserDetails.recentLogs.length === 0 ? (
                            <p className="p-5 text-center text-xs text-[#666666]">
                              No audit log entries involving this account.
                            </p>
                          ) : (
                            inspectUserDetails.recentLogs.map((l) => (
                              <div
                                key={l.id}
                                className="px-5 py-2.5 flex items-center justify-between gap-3 text-xs"
                              >
                                <div className="text-[#cccccc] truncate">
                                  <span className="text-white font-medium">{l.actor}</span> ·{' '}
                                  {l.action}{' '}
                                  {l.details ? (
                                    <span className="text-[#888888]">({l.details})</span>
                                  ) : null}
                                </div>
                                <span className="text-[11px] text-[#666666] font-mono tabular-nums shrink-0">
                                  {formatShortDate(l.createdAt)}
                                </span>
                              </div>
                            ))
                          ))}
                      </div>
                    </div>

                    {/* Permanent Account Deletion (Full Admin Only) */}
                    {isFullAdmin && !isSelf && (
                      <div className="p-4 sm:p-5 bg-[#11090a] space-y-3">
                        <div className="flex items-center gap-2 text-xs font-semibold text-red-400">
                          <AlertTriangle className="w-4 h-4" />
                          <span>Danger Zone: Permanently Delete Account</span>
                        </div>
                        <label className="inline-flex items-center gap-2 text-xs text-[#cccccc] cursor-pointer">
                          <input
                            type="checkbox"
                            checked={deleteUserWithPastes}
                            onChange={(e) => setDeleteUserWithPastes(e.target.checked)}
                            className="accent-red-500"
                          />
                          <span>
                            Also delete all {inspectUserDetails.pastes.length} paste(s) authored by{' '}
                            {target.username} (otherwise they become Anonymous)
                          </span>
                        </label>
                        <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2">
                          <input
                            type="text"
                            value={deleteUserConfirmName}
                            onChange={(e) => setDeleteUserConfirmName(e.target.value)}
                            placeholder={`Type "${target.username}" to confirm`}
                            className="flex-1 min-w-0 sm:min-w-[200px] min-h-[44px] sm:min-h-[36px] px-3 bg-[#0a0a0a] border border-red-900/50 text-base sm:text-xs text-white placeholder-[#666666] focus:outline-none focus:border-red-500"
                          />
                          <button
                            type="button"
                            disabled={
                              userActionBusy || deleteUserConfirmName.trim() !== target.username
                            }
                            onClick={() => void handleDeleteUserAccount()}
                            className="min-h-[44px] sm:min-h-[36px] px-4 text-xs font-medium bg-red-600/20 hover:bg-red-600/30 text-red-400 border border-red-600/50 disabled:opacity-40 cursor-pointer"
                          >
                            Delete Account
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })()
            ) : null}
          </div>
        </div>
      )}

      {/* BAN MODAL */}
      {banTarget && (
        <div
          className="fixed inset-0 z-50 bg-black/75 flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setBanTarget(null)}
        >
          <form
            onSubmit={handleBanSubmit}
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-md max-h-[92dvh] overflow-y-auto pb-safe rounded-t-2xl sm:rounded-none border border-[#282828] bg-[#0b0b0b] p-5 space-y-4"
          >
            <div className="mx-auto h-1 w-10 rounded-full bg-[#333333] sm:hidden" aria-hidden="true" />
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-white">
                Ban {banTarget.username}
              </h3>
              <button
                type="button"
                onClick={() => setBanTarget(null)}
                aria-label="Close ban modal"
                className="flex h-10 w-10 -mr-2 items-center justify-center text-[#777777] hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5 sm:w-4 sm:h-4" />
              </button>
            </div>
            <p className="text-xs text-[#999999]">
              Banning immediately terminates all active sessions and shows the ban reason on their
              profile and login screen.
            </p>
            <div>
              <label className="block text-[11px] text-[#999999] mb-1">
                Ban Reason (optional, shown on profile & login)
              </label>
              <input
                type="text"
                maxLength={200}
                value={banReason}
                onChange={(e) => setBanReason(e.target.value)}
                placeholder="e.g. Spam / Malicious content"
                className="w-full min-h-[44px] sm:min-h-[36px] px-3 bg-[#111111] border border-[#262626] text-base sm:text-xs text-white focus:outline-none focus:border-red-500"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setBanTarget(null)}
                className="min-h-[44px] sm:min-h-[36px] px-3 text-xs text-[#999999] hover:text-white cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={banSubmitting}
                className="min-h-[44px] sm:min-h-[36px] px-4 text-xs font-medium bg-red-600/20 hover:bg-red-600/30 text-red-400 border border-red-600/50 disabled:opacity-50 cursor-pointer"
              >
                {banSubmitting ? 'Banning...' : 'Confirm Ban'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* PASSWORD RESET MODAL */}
      {resetTarget && (
        <div
          className="fixed inset-0 z-50 bg-black/75 flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setResetTarget(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-md max-h-[92dvh] overflow-y-auto pb-safe rounded-t-2xl sm:rounded-none border border-[#282828] bg-[#0b0b0b] p-5 space-y-4"
          >
            <div className="mx-auto h-1 w-10 rounded-full bg-[#333333] sm:hidden" aria-hidden="true" />
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-white">
                Reset Password · {resetTarget.username}
              </h3>
              <button
                type="button"
                onClick={() => setResetTarget(null)}
                aria-label="Close password reset modal"
                className="flex h-10 w-10 -mr-2 items-center justify-center text-[#777777] hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5 sm:w-4 sm:h-4" />
              </button>
            </div>

            {resetCompletedCreds ? (
              <div className="space-y-3">
                <p className="text-xs text-emerald-400">
                  Password updated and all active sessions signed out. Share these credentials
                  securely with the user:
                </p>
                <div className="p-3 bg-[#101010] border border-[#242424] font-mono text-xs text-white space-y-1 break-all">
                  <div>Username: {resetCompletedCreds.username}</div>
                  <div>Temp Password: {resetCompletedCreds.password}</div>
                </div>
                <div className="flex flex-wrap justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => void handleCopyCreds()}
                    className="min-h-[44px] sm:min-h-[36px] px-3.5 text-xs bg-[#141414] hover:bg-[#1e1e1e] text-white border border-[#282828] inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copy Credentials</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setResetTarget(null)}
                    className="min-h-[44px] sm:min-h-[36px] px-4 text-xs font-medium bg-[#00aaff] text-black cursor-pointer"
                  >
                    Done
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleResetPasswordSubmit} className="space-y-4">
                <div>
                  <label className="block text-[11px] text-[#999999] mb-1">
                    Temporary Password (8-128 chars)
                  </label>
                  <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                    <input
                      type="text"
                      required
                      minLength={8}
                      maxLength={128}
                      value={resetPasswordInput}
                      onChange={(e) => setResetPasswordInput(e.target.value)}
                      className="flex-1 min-h-[44px] sm:min-h-[36px] px-3 bg-[#111111] border border-[#262626] font-mono text-base sm:text-xs text-white focus:outline-none focus:border-[#00aaff]"
                    />
                    <button
                      type="button"
                      onClick={() => setResetPasswordInput(generateTempPassword(16))}
                      className="min-h-[44px] sm:min-h-[36px] px-2.5 text-xs bg-[#141414] hover:bg-[#1e1e1e] text-[#cccccc] border border-[#262626] cursor-pointer"
                    >
                      Generate
                    </button>
                  </div>
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setResetTarget(null)}
                    className="min-h-[44px] sm:min-h-[36px] px-3 text-xs text-[#999999] hover:text-white cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={resetSubmitting}
                    className="min-h-[44px] sm:min-h-[36px] px-4 text-xs font-medium bg-[#00aaff] hover:bg-[#19b3ff] text-black disabled:opacity-50 cursor-pointer"
                  >
                    {resetSubmitting ? 'Resetting...' : 'Reset & Sign Out'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* ALL-IN-ONE ADMIN COMMAND SEARCH MODAL */}
      {globalSearchOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-[2px] flex items-start justify-center p-2.5 sm:p-6 sm:pt-[8vh]"
          role="dialog"
          aria-modal="true"
          aria-label="All-in-one admin search"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) closeGlobalSearch();
          }}
        >
          <div className="w-full max-w-2xl border border-[#2d2d2d] bg-[#0a0a0a] shadow-2xl overflow-hidden flex flex-col max-h-[88dvh] sm:max-h-[76vh]">
            {/* Search Input Bar */}
            <div className="flex items-center gap-2.5 px-3.5 sm:px-4 border-b border-[#202020] bg-[#0f0f0f]">
              <Search className="w-4 h-4 text-[#00aaff] shrink-0" />
              <input
                ref={globalSearchInputRef}
                type="text"
                autoFocus
                value={globalSearchQuery}
                onChange={(e) => {
                  setGlobalSearchQuery(e.target.value);
                  setGlobalSearchIndex(0);
                }}
                onKeyDown={(e) => {
                  const len = globalSearchData.visibleList.length;
                  if (e.key === 'ArrowDown') {
                    e.preventDefault();
                    if (len > 0) setGlobalSearchIndex((i) => (i + 1) % len);
                  } else if (e.key === 'ArrowUp') {
                    e.preventDefault();
                    if (len > 0) setGlobalSearchIndex((i) => (i - 1 + len) % len);
                  } else if (e.key === 'Enter') {
                    const target = globalSearchData.visibleList[clampedGlobalSearchIndex];
                    if (target) {
                      e.preventDefault();
                      target.onSelect();
                    }
                  }
                }}
                placeholder="Search users, #id, pastes, tickets, reports, logs, themes..."
                aria-label="Search everything in admin panel"
                className="flex-1 min-w-0 min-h-[50px] sm:min-h-[46px] bg-transparent text-base sm:text-sm text-white placeholder-[#666666] focus:outline-none"
              />
              {globalSearchQuery && (
                <button
                  type="button"
                  onClick={() => {
                    setGlobalSearchQuery('');
                    setGlobalSearchIndex(0);
                    globalSearchInputRef.current?.focus();
                  }}
                  aria-label="Clear search query"
                  className="flex h-8 w-8 items-center justify-center text-[#777777] hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
              <button
                type="button"
                onClick={closeGlobalSearch}
                className="min-h-[32px] px-2 text-[10px] font-mono text-[#888888] hover:text-white border border-[#2a2a2a] bg-[#0a0a0a] cursor-pointer"
              >
                ESC
              </button>
            </div>

            {/* Category Filter Tabs */}
            <div className="flex items-center gap-1 overflow-x-auto px-3 py-2 border-b border-[#1c1c1c] bg-[#0a0a0a]">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'users', label: 'Users' },
                  { id: 'pastes', label: 'Pastes' },
                  { id: 'tickets', label: 'Tickets' },
                  { id: 'reports', label: 'Reports' },
                  { id: 'requests', label: 'Upgrades' },
                  { id: 'logs', label: 'Logs' },
                  { id: 'pages', label: 'Pages' },
                ] as { id: GlobalSearchTab; label: string }[]
              ).map((tab) => {
                const active = globalSearchTab === tab.id;
                const count = globalSearchData.counts[tab.id];
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setGlobalSearchTab(tab.id);
                      setGlobalSearchIndex(0);
                      globalSearchInputRef.current?.focus();
                    }}
                    className={`shrink-0 min-h-[36px] sm:min-h-[28px] px-2.5 text-xs border transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                      active
                        ? 'border-[#00aaff] bg-[#0b1318] text-white font-medium'
                        : 'border-transparent text-[#888888] hover:text-white hover:bg-[#141414]'
                    }`}
                  >
                    <span>{tab.label}</span>
                    <span
                      className={`text-[10px] font-mono tabular-nums ${
                        active ? 'text-[#00aaff]' : 'text-[#555555]'
                      }`}
                    >
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Results List */}
            <div
              ref={globalSearchListRef}
              className="flex-1 overflow-y-auto divide-y divide-[#171717]"
            >
              {globalSearchData.visibleList.length === 0 ? (
                <div className="px-4 py-12 text-center space-y-1.5">
                  <p className="text-xs font-medium text-[#bbbbbb]">
                    {globalSearchData.hasQuery
                      ? `No results for "${globalSearchQuery.trim()}"`
                      : 'Nothing in this category yet'}
                  </p>
                  <p className="text-[11px] text-[#666666]">
                    {globalSearchTab !== 'all'
                      ? 'Try switching back to the All tab or broadening your search.'
                      : 'Search by username, #user id, paste title or content, #ticket number, report reason, or theme name.'}
                  </p>
                </div>
              ) : (
                (() => {
                  const groupLabels: Record<Exclude<GlobalSearchTab, 'all'>, string> = {
                    users: 'Users',
                    pastes: 'Pastes',
                    tickets: 'Support Tickets & Appeals',
                    reports: 'Paste Reports',
                    requests: 'Upgrade Requests',
                    logs: 'Audit Logs',
                    pages: globalSearchData.hasQuery ? 'Pages & Themes' : 'Quick Jump',
                  };
                  let lastGroup = '';
                  return globalSearchData.visibleList.map((item, idx) => {
                    const showHeader = globalSearchTab === 'all' && item.group !== lastGroup;
                    lastGroup = item.group;
                    const isSelected = idx === clampedGlobalSearchIndex;
                    return (
                      <React.Fragment key={item.key}>
                        {showHeader && (
                          <div className="px-4 py-1.5 bg-[#0e0e0e] text-[10px] font-medium uppercase tracking-wider text-[#666666]">
                            {groupLabels[item.group]}
                          </div>
                        )}
                        <button
                          type="button"
                          data-search-idx={idx}
                          onMouseEnter={() => setGlobalSearchIndex(idx)}
                          onClick={item.onSelect}
                          className={`w-full text-left px-4 py-3 sm:py-2.5 flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                            isSelected ? 'bg-[#141c21]' : 'hover:bg-[#111111]'
                          }`}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <span
                              className={`shrink-0 ${
                                isSelected ? 'text-[#00aaff]' : 'text-[#666666]'
                              }`}
                            >
                              {item.icon}
                            </span>
                            <div className="min-w-0">
                              <div className="flex items-center gap-2 min-w-0">
                                <span className="text-xs font-medium text-white truncate">
                                  {item.title}
                                </span>
                                {item.badge && (
                                  <span
                                    className={`text-[10px] font-medium shrink-0 ${
                                      item.badgeTone === 'danger'
                                        ? 'text-[#f87171]'
                                        : item.badgeTone === 'warn'
                                          ? 'text-amber-400'
                                          : item.badgeTone === 'accent'
                                            ? 'text-[#00aaff]'
                                            : 'text-[#888888]'
                                    }`}
                                  >
                                    {item.badge}
                                  </span>
                                )}
                              </div>
                              <p className="text-[11px] text-[#777777] truncate mt-0.5">
                                {item.subtitle}
                              </p>
                            </div>
                          </div>
                          <span
                            className={`shrink-0 text-[11px] inline-flex items-center gap-1 ${
                              isSelected ? 'text-[#00aaff]' : 'text-[#555555]'
                            }`}
                          >
                            <span>{item.actionLabel}</span>
                            {isSelected && <CornerDownLeft className="w-3 h-3" />}
                          </span>
                        </button>
                      </React.Fragment>
                    );
                  });
                })()
              )}
            </div>

            {/* Footer Hints */}
            <div className="hidden sm:flex items-center justify-between gap-3 px-4 py-2 border-t border-[#1c1c1c] bg-[#0e0e0e] text-[10px] text-[#666666]">
              <div className="flex items-center gap-3">
                <span>↑↓ navigate</span>
                <span>↵ open</span>
                <span>esc close</span>
              </div>
              <span className="font-mono tabular-nums">
                {globalSearchData.counts.all} match{globalSearchData.counts.all === 1 ? '' : 'es'}
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
