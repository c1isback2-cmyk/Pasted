import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { motion } from 'motion/react';
import {
  Ban,
  Check,
  Copy,
  FileText,
  Flag,
  History,
  KeyRound,
  LifeBuoy,
  Megaphone,
  Pin,
  RotateCcw,
  Search,
  Send,
  Shield,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import {
  AuditLogItem,
  PasteItem,
  PasteVisibility,
  ReportItem,
  SiteAnnouncement,
  SiteLinks,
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

const EASE_OUT = [0.16, 1, 0.3, 1] as const;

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

interface AdminViewProps {
  currentUser?: { username: string; rank?: UserRank } | null;
  authToken?: string | null;
  hasAdminAccount: boolean;
  announcement: SiteAnnouncement;
  onAnnouncementUpdated: (announcement: SiteAnnouncement) => void;
  siteLinks: SiteLinks;
  onSiteLinksUpdated: (links: SiteLinks) => void;
  onAdminClaimed: () => Promise<void>;
  onOpenLogin: (mode?: 'login' | 'register') => void;
  onOpenPaste: (pasteId: string) => void;
  onSelectUser: (username: string) => void;
  onDataChanged: () => Promise<void>;
  onTicketActivity?: () => void;
  showToast: (message: string, type?: 'success' | 'error') => void;
}

type AdminTab = 'requests' | 'reports' | 'tickets' | 'pastes' | 'users' | 'log' | 'banner';
type UserFilter = 'all' | 'active' | 'banned' | 'staff';
type PasteFilter = 'all' | 'pinned' | 'unlisted' | 'private';
type TicketFilter = 'all' | TicketStatus;

const PIN_COLORS: { value: 'orange' | 'blue' | 'purple' | 'gold' | 'red'; label: string }[] = [
  { value: 'orange', label: 'Orange' },
  { value: 'blue', label: 'Blue' },
  { value: 'purple', label: 'Purple' },
  { value: 'gold', label: 'Gold' },
  { value: 'red', label: 'Red' },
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
  crypto.getRandomValues(bytes);
  let out = '';
  for (let i = 0; i < length; i++) {
    out += chars[bytes[i] % chars.length];
  }
  return out;
}

export const AdminView: React.FC<AdminViewProps> = ({
  currentUser,
  authToken,
  hasAdminAccount,
  announcement,
  onAnnouncementUpdated,
  siteLinks,
  onSiteLinksUpdated,
  onAdminClaimed,
  onOpenLogin,
  onOpenPaste,
  onSelectUser,
  onDataChanged,
  onTicketActivity,
  showToast,
}) => {
  const isStaff =
    currentUser?.rank === 'Admin' ||
    currentUser?.rank === 'Manager' ||
    currentUser?.rank === 'Mod';

  const [tab, setTab] = useState<AdminTab>('requests');
  const [reports, setReports] = useState<ReportItem[]>([]);
  const [requests, setRequests] = useState<UpgradeRequestItem[]>([]);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [adminPastes, setAdminPastes] = useState<PasteItem[]>([]);
  const [tickets, setTickets] = useState<SupportTicketItem[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>([]);
  const [canManageUpgrades, setCanManageUpgrades] = useState(false);
  const [canManageRoles, setCanManageRoles] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [isClaiming, setIsClaiming] = useState(false);

  const [userSearch, setUserSearch] = useState('');
  const [userFilter, setUserFilter] = useState<UserFilter>('all');
  const [pasteSearch, setPasteSearch] = useState('');
  const [pasteFilter, setPasteFilter] = useState<PasteFilter>('all');
  const [ticketSearch, setTicketSearch] = useState('');
  const [ticketFilter, setTicketFilter] = useState<TicketFilter>('all');
  const [selectedTicketId, setSelectedTicketId] = useState<string | null>(null);
  const [ticketReplyDraft, setTicketReplyDraft] = useState('');
  const [confirmDeleteTicketId, setConfirmDeleteTicketId] = useState<string | null>(null);

  const [bannerMessage, setBannerMessage] = useState(announcement.message);
  const [bannerLinkText, setBannerLinkText] = useState(announcement.linkText ?? '');
  const [bannerLinkUrl, setBannerLinkUrl] = useState(announcement.linkUrl ?? '');
  const [bannerEnabled, setBannerEnabled] = useState(announcement.enabled);
  const [isSavingBanner, setIsSavingBanner] = useState(false);

  const [channelLabel, setChannelLabel] = useState(siteLinks.telegramChannelLabel);
  const [channelUrl, setChannelUrl] = useState(siteLinks.telegramChannelUrl);
  const [chatLabel, setChatLabel] = useState(siteLinks.telegramChatLabel);
  const [chatUrl, setChatUrl] = useState(siteLinks.telegramChatUrl);
  const [supportUrl, setSupportUrl] = useState(siteLinks.supportTelegramUrl);
  const [isSavingLinks, setIsSavingLinks] = useState(false);

  const [banTarget, setBanTarget] = useState<UserProfile | null>(null);
  const [banReason, setBanReason] = useState('');
  const [isBanning, setIsBanning] = useState(false);

  const [resetTarget, setResetTarget] = useState<UserProfile | null>(null);
  const [resetPassword, setResetPassword] = useState('');
  const [resetError, setResetError] = useState<string | null>(null);
  const [isResettingPassword, setIsResettingPassword] = useState(false);
  const [copiedResetPassword, setCopiedResetPassword] = useState(false);

  useEffect(() => {
    setBannerMessage(announcement.message);
    setBannerLinkText(announcement.linkText ?? '');
    setBannerLinkUrl(announcement.linkUrl ?? '');
    setBannerEnabled(announcement.enabled);
  }, [announcement]);

  useEffect(() => {
    setChannelLabel(siteLinks.telegramChannelLabel);
    setChannelUrl(siteLinks.telegramChannelUrl);
    setChatLabel(siteLinks.telegramChatLabel);
    setChatUrl(siteLinks.telegramChatUrl);
    setSupportUrl(siteLinks.supportTelegramUrl);
  }, [siteLinks]);

  const loadOverview = useCallback(async () => {
    if (!isStaff) return;
    setIsLoading(true);
    setError(null);
    try {
      const data = await api.getAdminOverview(authToken);
      setReports(data.reports);
      setRequests(data.upgradeRequests);
      setUsers(data.users);
      setAdminPastes(data.pastes || []);
      setTickets(data.tickets || []);
      setAuditLogs(data.auditLogs || []);
      setCanManageUpgrades(data.canManageUpgrades);
      setCanManageRoles(data.canManageRoles);
      if (!data.canManageUpgrades && (tab === 'requests' || tab === 'banner')) {
        setTab('reports');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load admin data.');
    } finally {
      setIsLoading(false);
    }
  }, [isStaff, authToken, tab]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    return users.filter((u) => {
      if (userFilter === 'active' && u.isBanned) return false;
      if (userFilter === 'banned' && !u.isBanned) return false;
      if (userFilter === 'staff' && !STAFF_SET.has(u.rank)) return false;
      if (!q) return true;
      return (
        u.username.toLowerCase().includes(q) ||
        u.rank.toLowerCase().includes(q) ||
        String(u.id).includes(q)
      );
    });
  }, [users, userSearch, userFilter]);

  const filteredPastes = useMemo(() => {
    const q = pasteSearch.trim().toLowerCase();
    return adminPastes.filter((p) => {
      const vis = p.visibility || 'public';
      if (pasteFilter === 'pinned' && !p.isPinned) return false;
      if (pasteFilter === 'unlisted' && vis !== 'unlisted') return false;
      if (pasteFilter === 'private' && vis !== 'private') return false;
      if (!q) return true;
      return (
        p.title.toLowerCase().includes(q) ||
        p.author.toLowerCase().includes(q) ||
        p.id.toLowerCase().includes(q)
      );
    });
  }, [adminPastes, pasteSearch, pasteFilter]);

  const filteredTickets = useMemo(() => {
    const q = ticketSearch.trim().toLowerCase();
    return tickets.filter((t) => {
      if (ticketFilter !== 'all' && t.status !== ticketFilter) return false;
      if (!q) return true;
      return (
        t.subject.toLowerCase().includes(q) ||
        t.author.toLowerCase().includes(q) ||
        `#${t.number}`.includes(q) ||
        t.category.toLowerCase().includes(q)
      );
    });
  }, [tickets, ticketSearch, ticketFilter]);

  const activeTicket = useMemo(
    () => tickets.find((t) => t.id === selectedTicketId) ?? null,
    [tickets, selectedTicketId]
  );

  const userAvatarMap = useMemo(() => {
    const map = new Map<string, string | undefined>();
    for (const u of users) {
      map.set(u.username.toLowerCase(), u.avatarUrl);
    }
    return map;
  }, [users]);

  const canBanTarget = (u: UserProfile) => {
    if (!currentUser?.rank) return false;
    if (u.username.toLowerCase() === currentUser.username.toLowerCase()) return false;
    if (currentUser.rank === 'Mod' && STAFF_SET.has(u.rank)) return false;
    if (
      currentUser.rank === 'Manager' &&
      (u.rank === 'Admin' || u.rank === 'Manager')
    ) {
      return false;
    }
    return true;
  };

  const canResetPasswordTarget = (u: UserProfile) => {
    if (!canManageRoles || !currentUser?.rank) return false;
    if (u.username.toLowerCase() === currentUser.username.toLowerCase()) return false;
    if (
      currentUser.rank === 'Manager' &&
      (u.rank === 'Admin' || u.rank === 'Manager')
    ) {
      return false;
    }
    return true;
  };

  const handleClaimAdmin = async () => {
    setIsClaiming(true);
    try {
      await api.claimAdmin(authToken);
      await onAdminClaimed();
      showToast('Admin access claimed for this account');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not claim admin', 'error');
    } finally {
      setIsClaiming(false);
    }
  };

  const handleReview = async (reqId: string, action: 'approve' | 'reject') => {
    setBusyId(reqId);
    try {
      await api.reviewUpgradeRequest(reqId, action, authToken);
      await Promise.all([loadOverview(), onDataChanged()]);
      showToast(action === 'approve' ? 'Upgrade approved' : 'Upgrade rejected');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Action failed', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleDismissReport = async (reportId: string) => {
    setBusyId(reportId);
    try {
      await api.dismissReport(reportId, authToken);
      setReports((prev) => prev.filter((r) => r.id !== reportId));
      showToast('Report dismissed');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not dismiss report', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteReportedPaste = async (pasteId: string) => {
    setBusyId(pasteId);
    try {
      await api.deletePaste(pasteId, authToken);
      await Promise.all([loadOverview(), onDataChanged()]);
      showToast('Reported paste deleted');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not delete paste', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleRankChange = async (userId: number, rank: UserRank) => {
    const key = `user-${userId}`;
    setBusyId(key);
    try {
      const { user } = await api.setUserRank(userId, rank, authToken);
      setUsers((prev) => prev.map((u) => (u.id === user.id ? user : u)));
      await onDataChanged();
      showToast(`Updated ${user.username} to ${user.rank}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not change rank', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmBan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!banTarget) return;
    setIsBanning(true);
    try {
      const { user } = await api.banUser(banTarget.id, banReason.trim(), authToken);
      setUsers((prev) => prev.map((u) => (u.id === user.id ? user : u)));
      await onDataChanged();
      showToast(`Banned ${user.username}`);
      setBanTarget(null);
      setBanReason('');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not ban user', 'error');
    } finally {
      setIsBanning(false);
    }
  };

  const handleUnban = async (target: UserProfile) => {
    const key = `ban-${target.id}`;
    setBusyId(key);
    try {
      const { user } = await api.unbanUser(target.id, authToken);
      setUsers((prev) => prev.map((u) => (u.id === user.id ? user : u)));
      await onDataChanged();
      showToast(`Unbanned ${user.username}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not unban user', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleOpenResetPassword = (target: UserProfile) => {
    setResetTarget(target);
    setResetPassword(generateTempPassword());
    setResetError(null);
    setCopiedResetPassword(false);
  };

  const handleCopyTempPassword = async () => {
    if (!resetPassword) return;
    try {
      await navigator.clipboard.writeText(resetPassword);
      setCopiedResetPassword(true);
      showToast('Password copied');
      window.setTimeout(() => setCopiedResetPassword(false), 1800);
    } catch {
      showToast('Could not copy password', 'error');
    }
  };

  const handleConfirmResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetTarget) return;
    const trimmed = resetPassword.trim();
    if (trimmed.length < 8) {
      setResetError('Temporary password must be at least 8 characters.');
      return;
    }
    if (trimmed.length > 128) {
      setResetError('Temporary password must be 128 characters or fewer.');
      return;
    }
    setResetError(null);
    setIsResettingPassword(true);
    try {
      await api.resetUserPassword(resetTarget.id, trimmed, authToken);
      void loadOverview();
      showToast(`Password reset for ${resetTarget.username}`);
      setResetTarget(null);
      setResetPassword('');
      setCopiedResetPassword(false);
    } catch (err) {
      setResetError(err instanceof Error ? err.message : 'Could not reset password.');
    } finally {
      setIsResettingPassword(false);
    }
  };

  const handleSaveBanner = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedUrl = bannerLinkUrl.trim();
    if (!isSafeBannerLink(trimmedUrl)) {
      showToast('Link URL must start with /, https://, or http://', 'error');
      return;
    }
    setIsSavingBanner(true);
    try {
      const { announcement: updated } = await api.updateAnnouncement(
        {
          message: bannerMessage.trim(),
          linkText: bannerLinkText.trim(),
          linkUrl: trimmedUrl,
          enabled: bannerEnabled,
        },
        authToken
      );
      onAnnouncementUpdated(updated);
      void loadOverview();
      showToast(updated.enabled ? 'Announcement banner published' : 'Banner hidden');
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Could not save announcement',
        'error'
      );
    } finally {
      setIsSavingBanner(false);
    }
  };

  const handleSaveSiteLinks = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSavingLinks(true);
    try {
      const { links: updated } = await api.updateSiteLinks(
        {
          telegramChannelLabel: channelLabel.trim(),
          telegramChannelUrl: channelUrl.trim(),
          telegramChatLabel: chatLabel.trim(),
          telegramChatUrl: chatUrl.trim(),
          supportTelegramUrl: supportUrl.trim(),
        },
        authToken
      );
      onSiteLinksUpdated(updated);
      showToast('Site links updated');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not save site links', 'error');
    } finally {
      setIsSavingLinks(false);
    }
  };

  const handleAdminPasteUpdate = async (
    paste: PasteItem,
    changes: {
      isPinned?: boolean;
      pinColor?: 'orange' | 'blue' | 'purple' | 'gold' | 'red';
      visibility?: PasteVisibility;
    }
  ) => {
    setBusyId(`paste-${paste.id}`);
    try {
      const { paste: updated } = await api.adminUpdatePaste(paste.id, changes, authToken);
      setAdminPastes((prev) =>
        prev.map((p) => (p.id === updated.id ? { ...updated, content: '', comments: [] } : p))
      );
      await Promise.all([loadOverview(), onDataChanged()]);
      showToast('Paste updated');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not update paste', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleAdminDeletePaste = async (paste: PasteItem) => {
    setBusyId(`paste-del-${paste.id}`);
    try {
      await api.deletePaste(paste.id, authToken);
      setAdminPastes((prev) => prev.filter((p) => p.id !== paste.id));
      await Promise.all([loadOverview(), onDataChanged()]);
      showToast('Paste deleted');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not delete paste', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleTicketReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTicket || !ticketReplyDraft.trim()) return;
    setBusyId(`ticket-reply-${activeTicket.id}`);
    try {
      const { ticket: updated } = await api.replyToTicket(
        activeTicket.id,
        ticketReplyDraft.trim(),
        authToken
      );
      setTickets((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
      setTicketReplyDraft('');
      onTicketActivity?.();
      showToast(`Replied to ticket #${updated.number}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not send reply', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleTicketUpdate = async (
    ticketId: string,
    changes: { status?: TicketStatus; priority?: TicketPriority }
  ) => {
    setBusyId(`ticket-upd-${ticketId}`);
    try {
      const { ticket: updated } = await api.updateTicket(ticketId, changes, authToken);
      setTickets((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
      onTicketActivity?.();
      showToast(`Updated ticket #${updated.number}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not update ticket', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleTicketDelete = async (ticketId: string) => {
    setBusyId(`ticket-del-${ticketId}`);
    try {
      await api.deleteTicket(ticketId, authToken);
      setTickets((prev) => prev.filter((t) => t.id !== ticketId));
      if (selectedTicketId === ticketId) setSelectedTicketId(null);
      setConfirmDeleteTicketId(null);
      onTicketActivity?.();
      showToast('Ticket deleted');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not delete ticket', 'error');
    } finally {
      setBusyId(null);
    }
  };

  // First-run setup state when no Admin exists yet
  if (!hasAdminAccount) {
    return (
      <div className="mx-auto max-w-md px-4 py-16 text-center text-[#cccccc]">
        <div className="rounded border border-[#2b2b2b] bg-[#0c0c0c] p-6 space-y-4">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full border border-[#333333] bg-[#141414] text-white">
            <Shield className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-white">Admin Setup</h1>
            <p className="mt-1.5 text-xs text-[#888888] leading-relaxed">
              No admin account has been assigned yet. The first signed-in account can claim
              admin access once to review upgrades and manage reports.
            </p>
          </div>
          {currentUser ? (
            <motion.button
              type="button"
              disabled={isClaiming}
              whileTap={{ scale: 0.97 }}
              onClick={() => void handleClaimAdmin()}
              className="w-full min-h-[42px] rounded border border-[#3a3a3a] bg-[#222222] hover:bg-[#2c2c2c] disabled:opacity-50 text-xs font-semibold text-white cursor-pointer"
            >
              {isClaiming ? 'Claiming...' : `Claim Admin as ${currentUser.username}`}
            </motion.button>
          ) : (
            <button
              type="button"
              onClick={() => onOpenLogin('login')}
              className="w-full min-h-[42px] rounded border border-[#3a3a3a] bg-[#222222] hover:bg-[#2c2c2c] text-xs font-semibold text-white cursor-pointer"
            >
              Sign In to Claim Admin
            </button>
          )}
        </div>
      </div>
    );
  }

  if (!isStaff) {
    return (
      <div className="mx-auto max-w-md px-4 py-16 text-center text-[#cccccc]">
        <div className="rounded border border-[#222222] bg-[#0c0c0c] p-6 space-y-3">
          <Shield className="h-6 w-6 mx-auto text-[#666666]" />
          <h1 className="text-base font-bold text-white">Staff Access Only</h1>
          <p className="text-xs text-[#888888]">
            You need a Mod, Manager, or Admin account to open this panel.
          </p>
        </div>
      </div>
    );
  }

  const pendingCount = requests.filter((r) => r.status === 'pending').length;
  const openTicketsCount = tickets.filter((t) => t.status === 'open').length;

  return (
    <div className="mx-auto max-w-5xl px-4 py-6 sm:py-8 sm:px-6 text-[#cccccc]">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-white">Admin Panel</h1>
          <p className="mt-1 text-xs text-[#888888]">
            Review upgrade requests, handle paste reports, and moderate users.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadOverview()}
          disabled={isLoading}
          className="min-h-[38px] sm:min-h-[32px] rounded border border-[#333333] bg-[#141414] hover:bg-[#202020] px-3 text-xs text-[#cccccc] hover:text-white cursor-pointer disabled:opacity-50"
        >
          {isLoading ? 'Refreshing...' : 'Refresh'}
        </button>
      </div>

      {/* Tabs */}
      <div
        role="tablist"
        aria-label="Admin sections"
        className="mb-5 inline-flex items-center rounded-md border border-[#222222] bg-[#0d0d0d] p-0.5 max-w-full overflow-x-auto"
      >
        {canManageUpgrades && (
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'requests'}
            onClick={() => setTab('requests')}
            className={`relative min-h-[36px] sm:min-h-[30px] px-3 rounded-[4px] text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors ${
              tab === 'requests' ? 'text-white' : 'text-[#888888] hover:text-white'
            }`}
          >
            {tab === 'requests' && (
              <motion.span
                layoutId="adminTab"
                transition={{ duration: 0.16, ease: EASE_OUT }}
                className="absolute inset-0 rounded-[4px] bg-[#222222] border border-[#333333]"
                aria-hidden="true"
              />
            )}
            <Shield className="relative z-10 h-3.5 w-3.5" />
            <span className="relative z-10 tabular-nums">
              Upgrades ({pendingCount})
            </span>
          </button>
        )}

        <button
          type="button"
          role="tab"
          aria-selected={tab === 'reports'}
          onClick={() => setTab('reports')}
          className={`relative min-h-[36px] sm:min-h-[30px] px-3 rounded-[4px] text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors ${
            tab === 'reports' ? 'text-white' : 'text-[#888888] hover:text-white'
          }`}
        >
          {tab === 'reports' && (
            <motion.span
              layoutId="adminTab"
              transition={{ duration: 0.16, ease: EASE_OUT }}
              className="absolute inset-0 rounded-[4px] bg-[#222222] border border-[#333333]"
              aria-hidden="true"
            />
          )}
          <Flag className="relative z-10 h-3.5 w-3.5" />
          <span className="relative z-10 tabular-nums">Reports ({reports.length})</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={tab === 'tickets'}
          onClick={() => setTab('tickets')}
          className={`relative min-h-[36px] sm:min-h-[30px] px-3 rounded-[4px] text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors ${
            tab === 'tickets' ? 'text-white' : 'text-[#888888] hover:text-white'
          }`}
        >
          {tab === 'tickets' && (
            <motion.span
              layoutId="adminTab"
              transition={{ duration: 0.16, ease: EASE_OUT }}
              className="absolute inset-0 rounded-[4px] bg-[#222222] border border-[#333333]"
              aria-hidden="true"
            />
          )}
          <LifeBuoy className="relative z-10 h-3.5 w-3.5" />
          <span className="relative z-10 tabular-nums">Tickets ({openTicketsCount})</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={tab === 'pastes'}
          onClick={() => setTab('pastes')}
          className={`relative min-h-[36px] sm:min-h-[30px] px-3 rounded-[4px] text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors ${
            tab === 'pastes' ? 'text-white' : 'text-[#888888] hover:text-white'
          }`}
        >
          {tab === 'pastes' && (
            <motion.span
              layoutId="adminTab"
              transition={{ duration: 0.16, ease: EASE_OUT }}
              className="absolute inset-0 rounded-[4px] bg-[#222222] border border-[#333333]"
              aria-hidden="true"
            />
          )}
          <FileText className="relative z-10 h-3.5 w-3.5" />
          <span className="relative z-10 tabular-nums">Pastes ({adminPastes.length})</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={tab === 'users'}
          onClick={() => setTab('users')}
          className={`relative min-h-[36px] sm:min-h-[30px] px-3 rounded-[4px] text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors ${
            tab === 'users' ? 'text-white' : 'text-[#888888] hover:text-white'
          }`}
        >
          {tab === 'users' && (
            <motion.span
              layoutId="adminTab"
              transition={{ duration: 0.16, ease: EASE_OUT }}
              className="absolute inset-0 rounded-[4px] bg-[#222222] border border-[#333333]"
              aria-hidden="true"
            />
          )}
          <Users className="relative z-10 h-3.5 w-3.5" />
          <span className="relative z-10 tabular-nums">Users ({users.length})</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={tab === 'log'}
          onClick={() => setTab('log')}
          className={`relative min-h-[36px] sm:min-h-[30px] px-3 rounded-[4px] text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors ${
            tab === 'log' ? 'text-white' : 'text-[#888888] hover:text-white'
          }`}
        >
          {tab === 'log' && (
            <motion.span
              layoutId="adminTab"
              transition={{ duration: 0.16, ease: EASE_OUT }}
              className="absolute inset-0 rounded-[4px] bg-[#222222] border border-[#333333]"
              aria-hidden="true"
            />
          )}
          <History className="relative z-10 h-3.5 w-3.5" />
          <span className="relative z-10">Log</span>
        </button>

        {canManageUpgrades && (
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'banner'}
            onClick={() => setTab('banner')}
            className={`relative min-h-[36px] sm:min-h-[30px] px-3 rounded-[4px] text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors ${
              tab === 'banner' ? 'text-white' : 'text-[#888888] hover:text-white'
            }`}
          >
            {tab === 'banner' && (
              <motion.span
                layoutId="adminTab"
                transition={{ duration: 0.16, ease: EASE_OUT }}
                className="absolute inset-0 rounded-[4px] bg-[#222222] border border-[#333333]"
                aria-hidden="true"
              />
            )}
            <Megaphone className="relative z-10 h-3.5 w-3.5" />
            <span className="relative z-10">Banner</span>
          </button>
        )}
      </div>

      {error && (
        <div className="mb-4 rounded border border-[#5c1a1a] bg-[#1a0a0a] px-3.5 py-2.5 text-xs text-[#fca5a5]">
          {error}
        </div>
      )}

      {/* Upgrade Requests Tab */}
      {tab === 'requests' && canManageUpgrades && (
        <div className="overflow-hidden border border-[#222222] bg-[#0c0c0c] divide-y divide-[#1a1a1a]">
          {requests.length === 0 ? (
            <div className="px-4 py-10 text-center text-xs text-[#777777]">
              No upgrade requests yet.
            </div>
          ) : (
            requests.map((req) => (
              <div
                key={req.id}
                className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <button
                      type="button"
                      onClick={() => onSelectUser(req.username)}
                      className="font-semibold text-white hover:underline cursor-pointer"
                    >
                      {req.username}
                    </button>
                    <span className="text-[#666666]">·</span>
                    <span className="text-[#aaaaaa]">
                      {req.currentRank} → <strong className="text-white">{req.requestedTier}</strong>
                    </span>
                    <span className="text-[#666666]">·</span>
                    <span
                      className={
                        req.status === 'approved'
                          ? 'text-[#22c55e]'
                          : req.status === 'rejected'
                            ? 'text-[#ef4444]'
                            : 'text-[#eab308]'
                      }
                    >
                      {req.status}
                    </span>
                  </div>
                  {req.note && (
                    <p className="text-[#999999] break-words max-w-xl">{req.note}</p>
                  )}
                  <p className="text-[11px] text-[#666666] tabular-nums">
                    {new Date(req.createdAt).toLocaleDateString('en-US', {
                      month: 'short',
                      day: 'numeric',
                      year: 'numeric',
                    })}
                    {req.reviewedBy && ` · Reviewed by ${req.reviewedBy}`}
                  </p>
                </div>

                {req.status === 'pending' && (
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={busyId === req.id}
                      onClick={() => void handleReview(req.id, 'approve')}
                      className="min-h-[38px] sm:min-h-[32px] rounded border border-[#1f5c35] bg-[#0f2918] hover:bg-[#153b22] px-3 text-xs font-medium text-[#86efac] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <Check className="h-3.5 w-3.5" />
                      <span>Approve</span>
                    </button>
                    <button
                      type="button"
                      disabled={busyId === req.id}
                      onClick={() => void handleReview(req.id, 'reject')}
                      className="min-h-[38px] sm:min-h-[32px] rounded border border-[#5c1a1a] bg-[#210b0b] hover:bg-[#2f1010] px-3 text-xs font-medium text-[#fca5a5] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <X className="h-3.5 w-3.5" />
                      <span>Reject</span>
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {/* Reports Tab */}
      {tab === 'reports' && (
        <div className="overflow-hidden border border-[#222222] bg-[#0c0c0c] divide-y divide-[#1a1a1a]">
          {reports.length === 0 ? (
            <div className="px-4 py-10 text-center text-xs text-[#777777]">
              No open paste reports.
            </div>
          ) : (
            reports.map((rep) => (
              <div
                key={rep.id}
                className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <button
                      type="button"
                      onClick={() => onOpenPaste(rep.pasteId)}
                      className="font-mono text-[#00aaff] hover:underline cursor-pointer"
                    >
                      /paste/{rep.pasteId}
                    </button>
                    <span className="text-[#666666]">·</span>
                    <span className="text-white font-medium">{rep.reason}</span>
                    <span className="text-[#666666]">·</span>
                    <span className="text-[#888888]">by {rep.reporter}</span>
                  </div>
                  {rep.details && (
                    <p className="text-[#999999] break-words max-w-xl">{rep.details}</p>
                  )}
                  <p className="text-[11px] text-[#666666] tabular-nums">
                    {new Date(rep.createdAt).toLocaleDateString('en-US', {
                      month: 'short',
                      day: 'numeric',
                      year: 'numeric',
                    })}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={busyId === rep.id}
                    onClick={() => void handleDismissReport(rep.id)}
                    className="min-h-[38px] sm:min-h-[32px] rounded border border-[#333333] bg-[#141414] hover:bg-[#222222] px-3 text-xs text-[#cccccc] hover:text-white cursor-pointer disabled:opacity-50"
                  >
                    Dismiss
                  </button>
                  <button
                    type="button"
                    disabled={busyId === rep.pasteId}
                    onClick={() => void handleDeleteReportedPaste(rep.pasteId)}
                    className="min-h-[38px] sm:min-h-[32px] rounded border border-[#5c1a1a] bg-[#210b0b] hover:bg-[#2f1010] px-3 text-xs text-[#fca5a5] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Delete Paste</span>
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Support Tickets Tab */}
      {tab === 'tickets' && (
        <div className="space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#666666]" />
              <input
                type="search"
                value={ticketSearch}
                onChange={(e) => setTicketSearch(e.target.value)}
                placeholder="Search by #number, subject, user, or category..."
                className="w-full min-h-[40px] sm:min-h-[34px] rounded border border-[#2b2b2b] bg-[#0c0c0c] pl-9 pr-8 text-base sm:text-xs text-white placeholder:text-[#666666] focus:border-[#555555] focus:outline-none"
              />
              {ticketSearch && (
                <button
                  type="button"
                  onClick={() => setTicketSearch('')}
                  aria-label="Clear ticket search"
                  className="absolute right-2 top-1/2 -translate-y-1/2 flex h-6 w-6 items-center justify-center rounded text-[#777777] hover:text-white cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <div className="inline-flex rounded border border-[#222222] bg-[#0c0c0c] p-0.5 self-start overflow-x-auto max-w-full">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'open', label: 'Open' },
                  { id: 'answered', label: 'Answered' },
                  { id: 'closed', label: 'Closed' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setTicketFilter(opt.id)}
                  className={`min-h-[34px] sm:min-h-[28px] px-3 rounded-[3px] text-xs font-medium cursor-pointer transition-colors whitespace-nowrap ${
                    ticketFilter === opt.id
                      ? 'bg-[#222222] text-white'
                      : 'text-[#888888] hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-[320px_1fr] gap-3 items-start">
            <div className="border border-[#222222] bg-[#0c0c0c] divide-y divide-[#1a1a1a]">
              {filteredTickets.length === 0 ? (
                <div className="px-4 py-10 text-center text-xs text-[#777777]">
                  {tickets.length === 0
                    ? 'No support tickets yet.'
                    : 'No tickets match this filter.'}
                </div>
              ) : (
                filteredTickets.map((t) => {
                  const isSelected = activeTicket?.id === t.id;
                  const statusClass =
                    t.status === 'open'
                      ? 'text-[#22c55e]'
                      : t.status === 'answered'
                        ? 'text-[#00aaff]'
                        : 'text-[#777777]';
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => {
                        setSelectedTicketId(t.id);
                        setTicketReplyDraft('');
                        setConfirmDeleteTicketId(null);
                      }}
                      className={`w-full text-left p-3.5 transition-colors cursor-pointer ${
                        isSelected ? 'bg-[#171717]' : 'hover:bg-[#131313]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-[11px] tabular-nums">
                        <span className="font-mono text-[#777777]">#{t.number}</span>
                        <span className={`capitalize font-medium ${statusClass}`}>
                          {t.status}
                        </span>
                      </div>
                      <div className="mt-1 text-xs font-semibold text-white truncate">
                        {t.subject}
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-[#777777] tabular-nums">
                        <span>{t.author}</span>
                        <span aria-hidden="true">·</span>
                        <span className="capitalize">{t.category}</span>
                        {t.priority === 'high' && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-[#f97316]">High</span>
                          </>
                        )}
                      </div>
                    </button>
                  );
                })
              )}
            </div>

            <div className="border border-[#222222] bg-[#0c0c0c]">
              {!activeTicket ? (
                <div className="px-6 py-14 text-center text-xs text-[#777777]">
                  Select a ticket from the queue to view messages and reply.
                </div>
              ) : (
                <div className="divide-y divide-[#1e1e1e]">
                  <div className="p-4 space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] tabular-nums text-[#777777]">
                          <span className="font-mono">Ticket #{activeTicket.number}</span>
                          <span aria-hidden="true">·</span>
                          <button
                            type="button"
                            onClick={() => onSelectUser(activeTicket.author)}
                            className="text-white hover:underline cursor-pointer"
                          >
                            {activeTicket.author}
                          </button>
                          <span aria-hidden="true">·</span>
                          <span className="capitalize">{activeTicket.category}</span>
                        </div>
                        <h3 className="text-sm font-bold text-white break-words">
                          {activeTicket.subject}
                        </h3>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <select
                          value={activeTicket.status}
                          disabled={busyId === `ticket-upd-${activeTicket.id}`}
                          aria-label={`Status for ticket #${activeTicket.number}`}
                          onChange={(e) =>
                            void handleTicketUpdate(activeTicket.id, {
                              status: e.target.value as TicketStatus,
                            })
                          }
                          className="min-h-[34px] sm:min-h-[28px] rounded border border-[#333333] bg-[#141414] px-2 text-xs text-white cursor-pointer"
                        >
                          <option value="open" className="bg-[#141414]">Open</option>
                          <option value="answered" className="bg-[#141414]">Answered</option>
                          <option value="closed" className="bg-[#141414]">Closed</option>
                        </select>

                        <select
                          value={activeTicket.priority}
                          disabled={busyId === `ticket-upd-${activeTicket.id}`}
                          aria-label={`Priority for ticket #${activeTicket.number}`}
                          onChange={(e) =>
                            void handleTicketUpdate(activeTicket.id, {
                              priority: e.target.value as TicketPriority,
                            })
                          }
                          className="min-h-[34px] sm:min-h-[28px] rounded border border-[#333333] bg-[#141414] px-2 text-xs text-white cursor-pointer"
                        >
                          <option value="low" className="bg-[#141414]">Low</option>
                          <option value="normal" className="bg-[#141414]">Normal</option>
                          <option value="high" className="bg-[#141414]">High</option>
                        </select>

                        {confirmDeleteTicketId === activeTicket.id ? (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={busyId === `ticket-del-${activeTicket.id}`}
                              onClick={() => void handleTicketDelete(activeTicket.id)}
                              className="min-h-[34px] sm:min-h-[28px] rounded bg-[#dc2626] hover:bg-[#b91c1c] px-2.5 text-xs font-semibold text-white cursor-pointer disabled:opacity-50"
                            >
                              Delete
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteTicketId(null)}
                              className="min-h-[34px] sm:min-h-[28px] rounded border border-[#333333] bg-[#141414] px-2 text-xs text-[#aaaaaa] hover:text-white cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteTicketId(activeTicket.id)}
                            aria-label={`Delete ticket #${activeTicket.number}`}
                            className="min-h-[34px] sm:min-h-[28px] rounded border border-[#5c1a1a] bg-[#210b0b] hover:bg-[#2f1010] px-2 text-xs text-[#fca5a5] inline-flex items-center cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="p-4 space-y-3 max-h-[420px] overflow-y-auto">
                    {activeTicket.messages.map((m) => (
                      <div
                        key={m.id}
                        className={`rounded border p-3 text-xs ${
                          m.isStaff
                            ? 'border-[#1f3b4d] bg-[#0a1319]'
                            : 'border-[#1f1f1f] bg-[#101010]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 mb-1.5">
                          <button
                            type="button"
                            onClick={() => onSelectUser(m.author)}
                            className="inline-flex items-center gap-2 hover:underline cursor-pointer min-w-0 truncate"
                          >
                            <UserAvatar
                              username={m.author}
                              rank={m.authorRank}
                              avatarUrl={userAvatarMap.get(m.author.toLowerCase())}
                              size="xs"
                            />
                            <span className="truncate">
                              {renderUserBadge(m.author, m.authorRank, m.authorColor)}
                            </span>
                            {m.isStaff && (
                              <span className="text-[10px] font-semibold text-[#00aaff] shrink-0">
                                Staff
                              </span>
                            )}
                          </button>
                          <span className="text-[10px] text-[#666666] tabular-nums shrink-0">
                            {new Date(m.createdAt).toLocaleString('en-US', {
                              month: 'short',
                              day: 'numeric',
                              hour: 'numeric',
                              minute: '2-digit',
                            })}
                          </span>
                        </div>
                        <p className="text-[#dddddd] whitespace-pre-wrap break-words leading-relaxed">
                          {m.text}
                        </p>
                      </div>
                    ))}
                  </div>

                  <div className="p-4">
                    {activeTicket.status === 'closed' ? (
                      <p className="text-center text-xs text-[#777777] py-1">
                        Ticket is closed. Change status to Open above to reply.
                      </p>
                    ) : (
                      <form onSubmit={(e) => void handleTicketReply(e)} className="space-y-2">
                        <textarea
                          value={ticketReplyDraft}
                          onChange={(e) => setTicketReplyDraft(e.target.value)}
                          rows={3}
                          maxLength={2000}
                          placeholder={`Reply to ${activeTicket.author}...`}
                          className="w-full rounded border border-[#333333] bg-[#141414] p-2.5 text-base sm:text-xs text-white placeholder:text-[#666666] focus:border-[#555555] focus:outline-none resize-y"
                        />
                        <div className="flex items-center justify-end">
                          <button
                            type="submit"
                            disabled={
                              busyId === `ticket-reply-${activeTicket.id}` ||
                              !ticketReplyDraft.trim()
                            }
                            className="min-h-[36px] sm:min-h-[30px] rounded border border-[#3a3a3a] bg-[#222222] hover:bg-[#2c2c2c] disabled:opacity-40 px-4 text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <Send className="h-3.5 w-3.5" />
                            <span>
                              {busyId === `ticket-reply-${activeTicket.id}`
                                ? 'Sending...'
                                : 'Reply as Staff'}
                            </span>
                          </button>
                        </div>
                      </form>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Pastes Management Tab */}
      {tab === 'pastes' && (
        <div className="space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#666666]" />
              <input
                type="search"
                value={pasteSearch}
                onChange={(e) => setPasteSearch(e.target.value)}
                placeholder="Search by title, author, or ID..."
                className="w-full min-h-[40px] sm:min-h-[34px] rounded border border-[#2b2b2b] bg-[#0c0c0c] pl-9 pr-8 text-base sm:text-xs text-white placeholder:text-[#666666] focus:border-[#555555] focus:outline-none"
              />
              {pasteSearch && (
                <button
                  type="button"
                  onClick={() => setPasteSearch('')}
                  aria-label="Clear paste search"
                  className="absolute right-2 top-1/2 -translate-y-1/2 flex h-6 w-6 items-center justify-center rounded text-[#777777] hover:text-white cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <div className="inline-flex rounded border border-[#222222] bg-[#0c0c0c] p-0.5 self-start overflow-x-auto max-w-full">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'pinned', label: 'Pinned' },
                  { id: 'unlisted', label: 'Unlisted' },
                  { id: 'private', label: 'Private' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setPasteFilter(opt.id)}
                  className={`min-h-[34px] sm:min-h-[28px] px-3 rounded-[3px] text-xs font-medium cursor-pointer transition-colors whitespace-nowrap ${
                    pasteFilter === opt.id
                      ? 'bg-[#222222] text-white'
                      : 'text-[#888888] hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-hidden border border-[#222222] bg-[#0c0c0c] divide-y divide-[#1a1a1a]">
            {filteredPastes.length === 0 ? (
              <div className="px-4 py-10 text-center text-xs text-[#777777]">
                {adminPastes.length === 0
                  ? 'No pastes published yet.'
                  : 'No pastes match the current search or filter.'}
              </div>
            ) : (
              filteredPastes.map((p) => {
                const isBusy = busyId === `paste-${p.id}` || busyId === `paste-del-${p.id}`;
                const vis = p.visibility || 'public';
                return (
                  <div
                    key={p.id}
                    className="p-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <button
                          type="button"
                          onClick={() => onOpenPaste(p.id)}
                          className="font-semibold text-white hover:underline truncate max-w-sm cursor-pointer"
                        >
                          {p.title}
                        </button>
                        <span className="font-mono text-[11px] text-[#666666]">
                          /{p.id}
                        </span>
                        {p.isPinned && (
                          <span className="text-[11px] text-[#eab308]">· Pinned</span>
                        )}
                        {vis !== 'public' && (
                          <span className="text-[11px] text-[#999999] capitalize">
                            · {vis}
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-[#777777] tabular-nums">
                        by {p.author} · {p.views} views · {p.commentsCount} comments · {p.addedDate}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <select
                        value={vis}
                        disabled={isBusy}
                        aria-label={`Visibility for ${p.title}`}
                        onChange={(e) =>
                          void handleAdminPasteUpdate(p, {
                            visibility: e.target.value as PasteVisibility,
                          })
                        }
                        className="min-h-[36px] sm:min-h-[30px] rounded border border-[#333333] bg-[#141414] px-2 text-xs text-white cursor-pointer disabled:opacity-40"
                      >
                        <option value="public" className="bg-[#141414]">Public</option>
                        <option value="unlisted" className="bg-[#141414]">Unlisted</option>
                        <option value="private" className="bg-[#141414]">Private</option>
                      </select>

                      {vis === 'public' && (
                        <>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() =>
                              void handleAdminPasteUpdate(p, {
                                isPinned: !p.isPinned,
                                pinColor: p.pinColor || 'orange',
                              })
                            }
                            className={`min-h-[36px] sm:min-h-[30px] rounded border px-2.5 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-40 ${
                              p.isPinned
                                ? 'border-[#854d0e] bg-[#2a1c08] text-[#fde047]'
                                : 'border-[#333333] bg-[#141414] text-[#cccccc] hover:text-white'
                            }`}
                          >
                            <Pin className="h-3.5 w-3.5" />
                            <span>{p.isPinned ? 'Unpin' : 'Pin'}</span>
                          </button>

                          {p.isPinned && (
                            <select
                              value={p.pinColor || 'orange'}
                              disabled={isBusy}
                              aria-label={`Pin color for ${p.title}`}
                              onChange={(e) =>
                                void handleAdminPasteUpdate(p, {
                                  isPinned: true,
                                  pinColor: e.target.value as
                                    | 'orange'
                                    | 'blue'
                                    | 'purple'
                                    | 'gold'
                                    | 'red',
                                })
                              }
                              className="min-h-[36px] sm:min-h-[30px] rounded border border-[#333333] bg-[#141414] px-2 text-xs text-white cursor-pointer disabled:opacity-40"
                            >
                              {PIN_COLORS.map((c) => (
                                <option key={c.value} value={c.value} className="bg-[#141414]">
                                  {c.label}
                                </option>
                              ))}
                            </select>
                          )}
                        </>
                      )}

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleAdminDeletePaste(p)}
                        aria-label={`Delete ${p.title}`}
                        className="min-h-[36px] sm:min-h-[30px] rounded border border-[#5c1a1a] bg-[#210b0b] hover:bg-[#2f1010] px-2.5 text-xs text-[#fca5a5] inline-flex items-center gap-1 cursor-pointer disabled:opacity-40"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span className="hidden sm:inline">Delete</span>
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* Users / Ranks / Bans Tab */}
      {tab === 'users' && (
        <div className="space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#666666]" />
              <input
                type="search"
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                placeholder="Search by username, ID, or rank..."
                className="w-full min-h-[40px] sm:min-h-[34px] rounded border border-[#2b2b2b] bg-[#0c0c0c] pl-9 pr-8 text-base sm:text-xs text-white placeholder:text-[#666666] focus:border-[#555555] focus:outline-none"
              />
              {userSearch && (
                <button
                  type="button"
                  onClick={() => setUserSearch('')}
                  aria-label="Clear user search"
                  className="absolute right-2 top-1/2 -translate-y-1/2 flex h-6 w-6 items-center justify-center rounded text-[#777777] hover:text-white cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <div className="inline-flex rounded border border-[#222222] bg-[#0c0c0c] p-0.5 self-start overflow-x-auto max-w-full">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'active', label: 'Active' },
                  { id: 'banned', label: 'Banned' },
                  { id: 'staff', label: 'Staff' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setUserFilter(opt.id)}
                  className={`min-h-[34px] sm:min-h-[28px] px-3 rounded-[3px] text-xs font-medium cursor-pointer transition-colors whitespace-nowrap ${
                    userFilter === opt.id
                      ? 'bg-[#222222] text-white'
                      : 'text-[#888888] hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-hidden border border-[#222222] bg-[#0c0c0c] divide-y divide-[#1a1a1a]">
            {filteredUsers.length === 0 ? (
              <div className="px-4 py-10 text-center text-xs text-[#777777]">
                {users.length === 0
                  ? 'No registered users yet.'
                  : 'No users match the current search or filter.'}
              </div>
            ) : (
              filteredUsers.map((u) => {
                const disableRankEdit =
                  busyId === `user-${u.id}` ||
                  (currentUser?.rank === 'Manager' && u.rank === 'Admin');
                const allowBan = canBanTarget(u);
                return (
                  <div
                    key={u.id}
                    className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <button
                          type="button"
                          onClick={() => onSelectUser(u.username)}
                          className="inline-flex items-center gap-2.5 cursor-pointer hover:underline min-w-0"
                        >
                          <UserAvatar
                            username={u.username}
                            rank={u.rank}
                            avatarUrl={u.avatarUrl}
                            size="xs"
                          />
                          <span className="truncate">{renderUserBadge(u.username, u.rank, u.customColor)}</span>
                        </button>
                        <span className="font-mono text-[11px] text-[#666666] tabular-nums">
                          ID {u.id}
                        </span>
                        {u.isBanned && (
                          <span className="text-[11px] font-semibold text-[#ef4444]">
                            · Banned
                          </span>
                        )}
                      </div>
                      {u.isBanned && (u.banReason || u.bannedBy) && (
                        <p className="text-[11px] text-[#888888] break-words">
                          {u.banReason ? `Reason: ${u.banReason}` : 'No reason provided'}
                          {u.bannedBy ? ` · by ${u.bannedBy}` : ''}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {canManageRoles && (
                        <select
                          value={u.rank}
                          disabled={disableRankEdit}
                          onChange={(e) => void handleRankChange(u.id, e.target.value as UserRank)}
                          aria-label={`Change rank for ${u.username}`}
                          className="min-h-[38px] sm:min-h-[30px] rounded border border-[#333333] bg-[#141414] px-2.5 text-xs text-white cursor-pointer disabled:opacity-40"
                        >
                          {RANK_OPTIONS.map((r) => (
                            <option
                              key={r}
                              value={r}
                              disabled={currentUser?.rank === 'Manager' && r === 'Admin'}
                              className="bg-[#141414] text-white"
                            >
                              {r}
                            </option>
                          ))}
                        </select>
                      )}

                      {canResetPasswordTarget(u) && (
                        <button
                          type="button"
                          onClick={() => handleOpenResetPassword(u)}
                          title={`Reset password for ${u.username}`}
                          className="min-h-[38px] sm:min-h-[30px] rounded border border-[#333333] bg-[#141414] hover:bg-[#222222] px-2.5 text-xs font-medium text-[#cccccc] hover:text-white inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                        >
                          <KeyRound className="h-3.5 w-3.5" />
                          <span className="hidden sm:inline">Reset Password</span>
                        </button>
                      )}

                      {allowBan &&
                        (u.isBanned ? (
                          <button
                            type="button"
                            disabled={busyId === `ban-${u.id}`}
                            onClick={() => void handleUnban(u)}
                            className="min-h-[38px] sm:min-h-[30px] rounded border border-[#1f5c35] bg-[#0f2918] hover:bg-[#153b22] px-3 text-xs font-medium text-[#86efac] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                            <span>Unban</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setBanTarget(u);
                              setBanReason('');
                            }}
                            className="min-h-[38px] sm:min-h-[30px] rounded border border-[#5c1a1a] bg-[#210b0b] hover:bg-[#2f1010] px-3 text-xs font-medium text-[#fca5a5] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                          >
                            <Ban className="h-3.5 w-3.5" />
                            <span>Ban</span>
                          </button>
                        ))}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* Moderation Audit Log Tab */}
      {tab === 'log' && (
        <div className="overflow-hidden border border-[#222222] bg-[#0c0c0c] divide-y divide-[#1a1a1a]">
          {auditLogs.length === 0 ? (
            <div className="px-4 py-10 text-center text-xs text-[#777777]">
              No moderation actions recorded yet.
            </div>
          ) : (
            auditLogs.map((entry) => (
              <div
                key={entry.id}
                className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                    <span className="font-semibold text-white">{entry.actor}</span>
                    <span className="text-[#888888]">{entry.action.toLowerCase()}</span>
                    <span className="font-mono text-[#cccccc] break-all">{entry.target}</span>
                  </div>
                  {entry.details && (
                    <p className="text-[11px] text-[#777777] break-words">{entry.details}</p>
                  )}
                </div>
                <span className="text-[11px] text-[#666666] whitespace-nowrap tabular-nums shrink-0">
                  {new Date(entry.createdAt).toLocaleString('en-US', {
                    month: 'short',
                    day: 'numeric',
                    hour: 'numeric',
                    minute: '2-digit',
                  })}
                </span>
              </div>
            ))
          )}
        </div>
      )}

      {/* Site Announcement Banner & Editable Telegram Links Tab */}
      {tab === 'banner' && canManageUpgrades && (
        <div className="space-y-4">
          <form
            onSubmit={(e) => void handleSaveBanner(e)}
            className="border border-[#222222] bg-[#0c0c0c] p-4 sm:p-5 space-y-4 text-xs"
          >
            <div className="flex items-start justify-between gap-4 border-b border-[#1e1e1e] pb-4">
              <div>
                <h2 className="text-sm font-semibold text-white">Site Announcement Banner</h2>
                <p className="mt-1 text-[#888888]">
                  Shown under the navigation bar on all pages. Users can dismiss it until you
                  update the message.
                </p>
              </div>
              <label className="inline-flex items-center gap-2 shrink-0 cursor-pointer select-none min-h-[36px]">
                <input
                  type="checkbox"
                  checked={bannerEnabled}
                  onChange={(e) => setBannerEnabled(e.target.checked)}
                  className="h-4 w-4 accent-[#00aaff] cursor-pointer"
                />
                <span className="text-white font-medium">
                  {bannerEnabled ? 'Visible' : 'Hidden'}
                </span>
              </label>
            </div>

            <div>
              <label htmlFor="banner-message" className="block text-[#aaaaaa] mb-1.5">
                Message
              </label>
              <textarea
                id="banner-message"
                value={bannerMessage}
                onChange={(e) => setBannerMessage(e.target.value)}
                rows={2}
                maxLength={240}
                placeholder="Write a short site-wide notice..."
                className="w-full rounded border border-[#333333] bg-[#141414] px-3 py-2 text-base sm:text-xs text-white placeholder:text-[#666666] focus:border-[#555555] focus:outline-none resize-none"
              />
              <div className="mt-1 text-right text-[11px] text-[#666666] tabular-nums">
                {bannerMessage.length}/240
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="banner-link-text" className="block text-[#aaaaaa] mb-1.5">
                  Link text (optional)
                </label>
                <input
                  id="banner-link-text"
                  type="text"
                  value={bannerLinkText}
                  onChange={(e) => setBannerLinkText(e.target.value)}
                  maxLength={40}
                  placeholder="Learn more"
                  className="w-full min-h-[40px] sm:min-h-[34px] rounded border border-[#333333] bg-[#141414] px-3 text-base sm:text-xs text-white placeholder:text-[#666666] focus:border-[#555555] focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="banner-link-url" className="block text-[#aaaaaa] mb-1.5">
                  Link URL (optional)
                </label>
                <input
                  id="banner-link-url"
                  type="text"
                  value={bannerLinkUrl}
                  onChange={(e) => setBannerLinkUrl(e.target.value)}
                  maxLength={300}
                  placeholder="/upgrade or https://..."
                  className="w-full min-h-[40px] sm:min-h-[34px] rounded border border-[#333333] bg-[#141414] px-3 text-base sm:text-xs text-white placeholder:text-[#666666] focus:border-[#555555] focus:outline-none"
                />
              </div>
            </div>

            {bannerMessage.trim() && (
              <div className="space-y-1.5">
                <span className="block text-[11px] text-[#666666]">Preview</span>
                <div className="rounded border border-[#2b2b2b] bg-[#111111] px-3.5 py-2.5 text-xs text-[#e5e5e5] flex flex-wrap items-center gap-x-2 gap-y-1">
                  <Megaphone className="h-3.5 w-3.5 text-[#00aaff] shrink-0" />
                  <span className="break-words">{bannerMessage.trim()}</span>
                  {bannerLinkText.trim() &&
                    bannerLinkUrl.trim() &&
                    isSafeBannerLink(bannerLinkUrl) && (
                      <span className="text-[#00aaff] underline">{bannerLinkText.trim()}</span>
                    )}
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              {announcement.updatedBy ? (
                <span className="text-[11px] text-[#666666]">
                  Last updated by {announcement.updatedBy}
                </span>
              ) : (
                <span />
              )}
              <button
                type="submit"
                disabled={isSavingBanner}
                className="min-h-[40px] sm:min-h-[34px] rounded border border-[#3a3a3a] bg-[#222222] hover:bg-[#2c2c2c] disabled:opacity-50 px-4 text-xs font-semibold text-white cursor-pointer"
              >
                {isSavingBanner ? 'Saving...' : 'Save Banner'}
              </button>
            </div>
          </form>

          <form
            onSubmit={(e) => void handleSaveSiteLinks(e)}
            className="border border-[#222222] bg-[#0c0c0c] p-4 sm:p-5 space-y-4 text-xs"
          >
            <div className="border-b border-[#1e1e1e] pb-3">
              <h2 className="text-sm font-semibold text-white">Telegram &amp; Community Links</h2>
              <p className="mt-1 text-[#888888]">
                Shown on the homepage and Upgrade page. All URLs must start with https://.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="tg-channel-label" className="block text-[#aaaaaa] mb-1.5">
                  Channel label
                </label>
                <input
                  id="tg-channel-label"
                  type="text"
                  value={channelLabel}
                  onChange={(e) => setChannelLabel(e.target.value)}
                  maxLength={60}
                  className="w-full min-h-[40px] sm:min-h-[34px] rounded border border-[#333333] bg-[#141414] px-3 text-base sm:text-xs text-white focus:border-[#555555] focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="tg-channel-url" className="block text-[#aaaaaa] mb-1.5">
                  Channel URL
                </label>
                <input
                  id="tg-channel-url"
                  type="url"
                  value={channelUrl}
                  onChange={(e) => setChannelUrl(e.target.value)}
                  maxLength={200}
                  placeholder="https://t.me/..."
                  className="w-full min-h-[40px] sm:min-h-[34px] rounded border border-[#333333] bg-[#141414] px-3 text-base sm:text-xs text-white focus:border-[#555555] focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="tg-chat-label" className="block text-[#aaaaaa] mb-1.5">
                  Chat label
                </label>
                <input
                  id="tg-chat-label"
                  type="text"
                  value={chatLabel}
                  onChange={(e) => setChatLabel(e.target.value)}
                  maxLength={60}
                  className="w-full min-h-[40px] sm:min-h-[34px] rounded border border-[#333333] bg-[#141414] px-3 text-base sm:text-xs text-white focus:border-[#555555] focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="tg-chat-url" className="block text-[#aaaaaa] mb-1.5">
                  Chat URL
                </label>
                <input
                  id="tg-chat-url"
                  type="url"
                  value={chatUrl}
                  onChange={(e) => setChatUrl(e.target.value)}
                  maxLength={200}
                  placeholder="https://t.me/..."
                  className="w-full min-h-[40px] sm:min-h-[34px] rounded border border-[#333333] bg-[#141414] px-3 text-base sm:text-xs text-white focus:border-[#555555] focus:outline-none"
                />
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="tg-support-url" className="block text-[#aaaaaa] mb-1.5">
                  Upgrade support Telegram URL
                </label>
                <input
                  id="tg-support-url"
                  type="url"
                  value={supportUrl}
                  onChange={(e) => setSupportUrl(e.target.value)}
                  maxLength={200}
                  placeholder="https://t.me/..."
                  className="w-full min-h-[40px] sm:min-h-[34px] rounded border border-[#333333] bg-[#141414] px-3 text-base sm:text-xs text-white focus:border-[#555555] focus:outline-none"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              {siteLinks.updatedBy ? (
                <span className="text-[11px] text-[#666666]">
                  Last updated by {siteLinks.updatedBy}
                </span>
              ) : (
                <span />
              )}
              <button
                type="submit"
                disabled={isSavingLinks}
                className="min-h-[40px] sm:min-h-[34px] rounded border border-[#3a3a3a] bg-[#222222] hover:bg-[#2c2c2c] disabled:opacity-50 px-4 text-xs font-semibold text-white cursor-pointer"
              >
                {isSavingLinks ? 'Saving...' : 'Save Links'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Ban Confirmation Modal */}
      {banTarget && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 p-0 sm:p-4 backdrop-blur-sm"
          onClick={() => setBanTarget(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-sm rounded-t-xl sm:rounded border border-[#2b2b2b] bg-[#101010] p-5 shadow-2xl text-xs text-[#cccccc]"
          >
            <div className="flex items-center justify-between border-b border-[#222222] pb-3 mb-4">
              <h3 className="text-sm font-bold text-white">Ban {banTarget.username}</h3>
              <button
                type="button"
                onClick={() => setBanTarget(null)}
                aria-label="Close ban modal"
                className="flex h-8 w-8 items-center justify-center rounded text-[#888888] hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={(e) => void handleConfirmBan(e)} className="space-y-3.5">
              <p className="text-[#999999] leading-relaxed">
                This will immediately sign out {banTarget.username} and block them from
                logging back in until unbanned.
              </p>
              <div>
                <label
                  htmlFor="ban-reason"
                  className="block text-[11px] text-[#888888] mb-1"
                >
                  Reason (optional)
                </label>
                <textarea
                  id="ban-reason"
                  value={banReason}
                  onChange={(e) => setBanReason(e.target.value)}
                  rows={3}
                  maxLength={200}
                  placeholder="Spam, abuse, rule violation..."
                  className="w-full rounded border border-[#333333] bg-[#161616] px-3 py-2 text-base sm:text-xs text-white placeholder:text-[#666666] focus:border-[#555555] focus:outline-none resize-none"
                />
              </div>
              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setBanTarget(null)}
                  className="flex-1 min-h-[40px] sm:min-h-[34px] rounded border border-[#2b2b2b] bg-[#141414] text-[#aaaaaa] hover:text-white cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isBanning}
                  className="flex-1 min-h-[40px] sm:min-h-[34px] rounded bg-[#dc2626] hover:bg-[#b91c1c] disabled:opacity-50 text-white font-semibold cursor-pointer"
                >
                  {isBanning ? 'Banning...' : 'Confirm Ban'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* Reset Password Modal */}
      {resetTarget && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 p-0 sm:p-4 backdrop-blur-sm"
          onClick={() => setResetTarget(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-sm rounded-t-xl sm:rounded border border-[#2b2b2b] bg-[#101010] p-5 shadow-2xl text-xs text-[#cccccc]"
          >
            <div className="flex items-center justify-between border-b border-[#222222] pb-3 mb-4">
              <h3 className="text-sm font-bold text-white inline-flex items-center gap-2">
                <KeyRound className="h-4 w-4 text-[#00aaff]" />
                <span>Reset Password</span>
              </h3>
              <button
                type="button"
                onClick={() => setResetTarget(null)}
                aria-label="Close reset password modal"
                className="flex h-8 w-8 items-center justify-center rounded text-[#888888] hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={(e) => void handleConfirmResetPassword(e)} className="space-y-3.5">
              <p className="text-[#999999] leading-relaxed">
                Set a temporary password for{' '}
                <strong className="text-white">{resetTarget.username}</strong>. All of their
                active sessions will be signed out immediately.
              </p>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label htmlFor="reset-temp-password" className="text-[11px] text-[#888888]">
                    Temporary password
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setResetPassword(generateTempPassword());
                      setResetError(null);
                      setCopiedResetPassword(false);
                    }}
                    className="text-[11px] text-[#00aaff] hover:underline cursor-pointer"
                  >
                    Generate new
                  </button>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    id="reset-temp-password"
                    type="text"
                    value={resetPassword}
                    maxLength={128}
                    autoComplete="off"
                    onChange={(e) => {
                      setResetPassword(e.target.value);
                      if (resetError) setResetError(null);
                      setCopiedResetPassword(false);
                    }}
                    placeholder="At least 8 characters..."
                    className="flex-1 min-w-0 min-h-[40px] sm:min-h-[34px] rounded border border-[#333333] bg-[#161616] px-3 font-mono text-base sm:text-xs text-white placeholder:text-[#666666] focus:border-[#555555] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => void handleCopyTempPassword()}
                    disabled={!resetPassword}
                    aria-label="Copy temporary password"
                    className="min-h-[40px] sm:min-h-[34px] px-2.5 rounded border border-[#333333] bg-[#181818] hover:bg-[#242424] text-[#cccccc] hover:text-white inline-flex items-center gap-1 cursor-pointer disabled:opacity-40 shrink-0"
                  >
                    {copiedResetPassword ? (
                      <Check className="h-3.5 w-3.5 text-[#22c55e]" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    <span className="hidden sm:inline">
                      {copiedResetPassword ? 'Copied' : 'Copy'}
                    </span>
                  </button>
                </div>
                {resetError && (
                  <p role="alert" className="mt-1.5 text-[11px] text-[#ef4444]">
                    {resetError}
                  </p>
                )}
              </div>

              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setResetTarget(null)}
                  className="flex-1 min-h-[40px] sm:min-h-[34px] rounded border border-[#2b2b2b] bg-[#141414] text-[#aaaaaa] hover:text-white cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isResettingPassword}
                  className="flex-1 min-h-[40px] sm:min-h-[34px] rounded border border-[#3a3a3a] bg-[#222222] hover:bg-[#2c2c2c] disabled:opacity-50 text-white font-semibold cursor-pointer"
                >
                  {isResettingPassword ? 'Resetting...' : 'Reset Password'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
