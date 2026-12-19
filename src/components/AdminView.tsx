import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { motion } from 'motion/react';
import {
  Ban,
  Check,
  Flag,
  Megaphone,
  RotateCcw,
  Search,
  Shield,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import {
  ReportItem,
  SiteAnnouncement,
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
  onAdminClaimed: () => Promise<void>;
  onOpenLogin: (mode?: 'login' | 'register') => void;
  onOpenPaste: (pasteId: string) => void;
  onSelectUser: (username: string) => void;
  onDataChanged: () => Promise<void>;
  showToast: (message: string, type?: 'success' | 'error') => void;
}

type AdminTab = 'requests' | 'reports' | 'users' | 'banner';
type UserFilter = 'all' | 'active' | 'banned' | 'staff';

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

export const AdminView: React.FC<AdminViewProps> = ({
  currentUser,
  authToken,
  hasAdminAccount,
  announcement,
  onAnnouncementUpdated,
  onAdminClaimed,
  onOpenLogin,
  onOpenPaste,
  onSelectUser,
  onDataChanged,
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
  const [canManageUpgrades, setCanManageUpgrades] = useState(false);
  const [canManageRoles, setCanManageRoles] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [isClaiming, setIsClaiming] = useState(false);

  const [userSearch, setUserSearch] = useState('');
  const [userFilter, setUserFilter] = useState<UserFilter>('all');

  const [bannerMessage, setBannerMessage] = useState(announcement.message);
  const [bannerLinkText, setBannerLinkText] = useState(announcement.linkText ?? '');
  const [bannerLinkUrl, setBannerLinkUrl] = useState(announcement.linkUrl ?? '');
  const [bannerEnabled, setBannerEnabled] = useState(announcement.enabled);
  const [isSavingBanner, setIsSavingBanner] = useState(false);

  const [banTarget, setBanTarget] = useState<UserProfile | null>(null);
  const [banReason, setBanReason] = useState('');
  const [isBanning, setIsBanning] = useState(false);

  useEffect(() => {
    setBannerMessage(announcement.message);
    setBannerLinkText(announcement.linkText ?? '');
    setBannerLinkUrl(announcement.linkUrl ?? '');
    setBannerEnabled(announcement.enabled);
  }, [announcement]);

  const loadOverview = useCallback(async () => {
    if (!isStaff) return;
    setIsLoading(true);
    setError(null);
    try {
      const data = await api.getAdminOverview(authToken);
      setReports(data.reports);
      setRequests(data.upgradeRequests);
      setUsers(data.users);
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
                          <span className="truncate">{renderUserBadge(u.username, u.rank)}</span>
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

      {/* Site Announcement Banner Tab */}
      {tab === 'banner' && canManageUpgrades && (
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
    </div>
  );
};
