import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Edit3,
  ExternalLink,
  Link2,
  Lock,
  Pause,
  Play,
  Plus,
  Search,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import {
  ShortLinkExpirationOption,
  ShortLinkItem,
  ShortLinkQuotaInfo,
  UserRank,
} from '../types';
import { api } from '../utils/api';
import { buildShortLinkUrl } from '../utils/routes';

interface ShortenerViewProps {
  authToken: string | null;
  currentUser: { username: string; rank?: UserRank } | null;
  onOpenLogin: (mode?: 'login' | 'register') => void;
  onNavigateUpgrade: () => void;
  showToast: (message: string, type?: 'success' | 'error') => void;
}

type StatusFilter = 'all' | 'active' | 'inactive';

function formatRelativeReset(resetsAtIso: string): string {
  const diffMs = Math.max(0, new Date(resetsAtIso).getTime() - Date.now());
  const totalMins = Math.floor(diffMs / 60000);
  const hrs = Math.floor(totalMins / 60);
  const mins = totalMins % 60;
  if (hrs <= 0) return `${mins}m`;
  return `${hrs}h ${mins}m`;
}

function formatShortDate(iso?: string): string {
  if (!iso) return 'Never';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function getHostnameLabel(targetUrl: string): string {
  try {
    return new URL(targetUrl).hostname.replace(/^www\./i, '');
  } catch {
    return targetUrl;
  }
}

export const ShortenerView: React.FC<ShortenerViewProps> = ({
  authToken,
  currentUser,
  onOpenLogin,
  onNavigateUpgrade,
  showToast,
}) => {
  const [links, setLinks] = useState<ShortLinkItem[]>([]);
  const [quota, setQuota] = useState<ShortLinkQuotaInfo | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Create form state
  const [targetUrl, setTargetUrl] = useState('');
  const [customAlias, setCustomAlias] = useState('');
  const [title, setTitle] = useState('');
  const [expirationOption, setExpirationOption] = useState<ShortLinkExpirationOption>('never');
  const [maxClicks, setMaxClicks] = useState('');
  const [password, setPassword] = useState('');
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const [latestCreated, setLatestCreated] = useState<ShortLinkItem | null>(null);

  // Filter / copy / edit state
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [editingLink, setEditingLink] = useState<ShortLinkItem | null>(null);
  const [editTargetUrl, setEditTargetUrl] = useState('');
  const [editTitle, setEditTitle] = useState('');
  const [editExpiration, setEditExpiration] = useState<ShortLinkExpirationOption>('never');
  const [editMaxClicks, setEditMaxClicks] = useState('');
  const [editPassword, setEditPassword] = useState('');
  const [clearEditPassword, setClearEditPassword] = useState(false);
  const [isSavingEdit, setIsSavingEdit] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [busyLinkId, setBusyLinkId] = useState<string | null>(null);

  const loadLinks = useCallback(async () => {
    if (!currentUser) {
      setLinks([]);
      setQuota(null);
      setLoadError(null);
      return;
    }
    setIsLoading(true);
    setLoadError(null);
    try {
      const res = await api.getShortLinks(authToken);
      setLinks(res.links);
      setQuota(res.quota);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Unable to load short links.');
    } finally {
      setIsLoading(false);
    }
  }, [authToken, currentUser]);

  useEffect(() => {
    void loadLinks();
  }, [loadLinks]);

  const handleCopyShortUrl = async (link: ShortLinkItem) => {
    const shortUrl = buildShortLinkUrl(link.code);
    try {
      await navigator.clipboard.writeText(shortUrl);
      setCopiedId(link.id);
      showToast('Short link copied');
      window.setTimeout(() => {
        setCopiedId((prev) => (prev === link.id ? null : prev));
      }, 1800);
    } catch {
      showToast('Could not copy to clipboard', 'error');
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) {
      onOpenLogin('login');
      return;
    }
    if (!targetUrl.trim()) {
      showToast('Enter a destination URL', 'error');
      return;
    }
    setIsCreating(true);
    try {
      const parsedMax =
        maxClicks.trim() !== '' ? Math.max(1, Math.round(Number(maxClicks))) : null;
      const res = await api.createShortLink(
        {
          targetUrl: targetUrl.trim(),
          customAlias: customAlias.trim() || undefined,
          title: title.trim() || undefined,
          expirationOption,
          maxClicks: Number.isFinite(parsedMax as number) ? parsedMax : null,
          password: password || undefined,
        },
        authToken
      );
      setLinks((prev) => [res.link, ...prev]);
      setQuota(res.quota);
      setLatestCreated(res.link);
      setTargetUrl('');
      setCustomAlias('');
      setTitle('');
      setMaxClicks('');
      setPassword('');
      setExpirationOption('never');
      showToast('Short link created');
      try {
        await navigator.clipboard.writeText(buildShortLinkUrl(res.link.code));
      } catch {
        // clipboard permission optional
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not shorten URL', 'error');
    } finally {
      setIsCreating(false);
    }
  };

  const handleToggleActive = async (link: ShortLinkItem) => {
    setBusyLinkId(link.id);
    try {
      const res = await api.updateShortLink(
        link.id,
        { isActive: !link.isActive },
        authToken
      );
      setLinks((prev) => prev.map((item) => (item.id === link.id ? res.link : item)));
      setQuota(res.quota);
      showToast(res.link.isActive ? 'Short link enabled' : 'Short link paused');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not update link', 'error');
    } finally {
      setBusyLinkId(null);
    }
  };

  const handleOpenEdit = (link: ShortLinkItem) => {
    setEditingLink(link);
    setEditTargetUrl(link.targetUrl);
    setEditTitle(link.title);
    setEditExpiration(link.expirationOption);
    setEditMaxClicks(link.maxClicks !== null ? String(link.maxClicks) : '');
    setEditPassword('');
    setClearEditPassword(false);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingLink) return;
    setIsSavingEdit(true);
    try {
      const parsedMax =
        editMaxClicks.trim() !== '' ? Math.max(1, Math.round(Number(editMaxClicks))) : null;
      const payload: {
        targetUrl: string;
        title: string;
        expirationOption: ShortLinkExpirationOption;
        maxClicks: number | null;
        password?: string;
      } = {
        targetUrl: editTargetUrl.trim(),
        title: editTitle.trim(),
        expirationOption: editExpiration,
        maxClicks: Number.isFinite(parsedMax as number) ? parsedMax : null,
      };
      if (clearEditPassword) {
        payload.password = '';
      } else if (editPassword.length > 0) {
        payload.password = editPassword;
      }
      const res = await api.updateShortLink(editingLink.id, payload, authToken);
      setLinks((prev) => prev.map((l) => (l.id === editingLink.id ? res.link : l)));
      setQuota(res.quota);
      setEditingLink(null);
      showToast('Short link updated');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not update link', 'error');
    } finally {
      setIsSavingEdit(false);
    }
  };

  const handleDelete = async (linkId: string) => {
    setBusyLinkId(linkId);
    try {
      const res = await api.deleteShortLink(linkId, authToken);
      setLinks((prev) => prev.filter((l) => l.id !== linkId));
      setQuota(res.quota);
      setConfirmDeleteId(null);
      if (latestCreated?.id === linkId) {
        setLatestCreated(null);
      }
      showToast('Short link deleted');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not delete link', 'error');
    } finally {
      setBusyLinkId(null);
    }
  };

  const filteredLinks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return links.filter((link) => {
      const isUnavailable = !link.isActive || Boolean(link.isExpired) || Boolean(link.isMaxClicksReached);
      if (statusFilter === 'active' && isUnavailable) return false;
      if (statusFilter === 'inactive' && !isUnavailable) return false;
      if (!q) return true;
      return (
        link.code.toLowerCase().includes(q) ||
        link.targetUrl.toLowerCase().includes(q) ||
        link.title.toLowerCase().includes(q)
      );
    });
  }, [links, searchQuery, statusFilter]);

  const isLimitReached = Boolean(
    quota && quota.dailyLimit !== null && quota.usedToday >= quota.dailyLimit
  );

  const usagePct =
    quota && quota.dailyLimit && quota.dailyLimit > 0
      ? Math.min(100, Math.round((quota.usedToday / quota.dailyLimit) * 100))
      : 0;

  // Signed-out preview state
  if (!currentUser) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6">
        <div className="border border-[#222222] bg-[#0c0c0c] p-6 sm:p-8">
          <div className="flex flex-col gap-6 sm:flex-row sm:items-start sm:justify-between">
            <div className="max-w-xl">
              <h1 className="text-2xl font-semibold tracking-tight text-white [text-wrap:balance] mb-2">
                WDNC Link Shortener
              </h1>
              <p className="text-sm text-[#a3a3a3] leading-relaxed mb-5">
                Shorten long URLs into clean <span className="font-mono text-white">/s/code</span>{' '}
                redirects with click analytics, custom aliases, expiration timers, and optional
                password locks. Free accounts include <strong className="text-white">5 short links per day</strong>.
              </p>
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => onOpenLogin('register')}
                  className="min-h-[42px] bg-[#00aaff] hover:bg-[#0096e0] px-5 text-sm font-semibold text-black transition-colors cursor-pointer whitespace-nowrap"
                >
                  Create Free Account
                </button>
                <button
                  type="button"
                  onClick={() => onOpenLogin('login')}
                  className="min-h-[42px] border border-[#333333] bg-[#141414] hover:bg-[#1c1c1c] px-5 text-sm font-medium text-white transition-colors cursor-pointer whitespace-nowrap"
                >
                  Sign In
                </button>
              </div>
            </div>

            <div className="border border-[#1f1f1f] bg-[#080808] p-4 sm:min-w-[230px] text-xs">
              <div className="text-[#888888] font-medium mb-2.5">Daily Allowances</div>
              <div className="space-y-1.5 divide-y divide-[#151515] tabular-nums">
                <div className="flex items-center justify-between pt-1 first:pt-0">
                  <span className="text-[#d4d4d4]">Free Member</span>
                  <span className="font-mono text-white font-semibold">5 / day</span>
                </div>
                <div className="flex items-center justify-between pt-1.5">
                  <span className="text-[#9B318E] font-medium">VIP</span>
                  <span className="font-mono text-[#cccccc]">25 / day</span>
                </div>
                <div className="flex items-center justify-between pt-1.5">
                  <span className="text-[#c026d3] font-medium">Criminal</span>
                  <span className="font-mono text-[#cccccc]">50 / day</span>
                </div>
                <div className="flex items-center justify-between pt-1.5">
                  <span className="text-[#FFD700] font-medium">Rich</span>
                  <span className="font-mono text-[#cccccc]">100 / day</span>
                </div>
                <div className="flex items-center justify-between pt-1.5">
                  <span className="text-[#FF7518] font-medium">Elite</span>
                  <span className="font-mono text-[#cccccc]">250 / day</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-6 sm:px-6 sm:py-8">
      {/* Top Header + Daily Allowance Bar */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between border-b border-[#1c1c1c] pb-5 mb-6">
        <div>
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-white [text-wrap:balance]">
            Link Shortener
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-[#8e8e93]">
            Create tracked <span className="font-mono text-[#d4d4d8]">/s/</span> redirects with custom aliases, click caps, and expiration windows.
          </p>
        </div>

        {quota && (
          <div className="min-w-[240px] border border-[#222222] bg-[#0c0c0c] px-4 py-3">
            <div className="flex items-center justify-between gap-4 text-xs mb-1.5">
              <span className="text-[#999999]">Daily allowance</span>
              <span className="font-mono font-semibold text-white tabular-nums">
                {quota.dailyLimit === null
                  ? `${quota.usedToday} created today · Unlimited`
                  : `${quota.usedToday} / ${quota.dailyLimit} used today`}
              </span>
            </div>
            {quota.dailyLimit !== null && (
              <>
                <div className="h-1.5 w-full bg-[#1a1a1a] overflow-hidden">
                  <div
                    className={`h-full transition-all duration-300 ${
                      isLimitReached
                        ? 'bg-[#ef4444]'
                        : usagePct >= 80
                          ? 'bg-[#eab308]'
                          : 'bg-[#00aaff]'
                    }`}
                    style={{ width: `${usagePct}%` }}
                  />
                </div>
                <div className="mt-1.5 flex items-center justify-between text-[11px] text-[#777777] tabular-nums">
                  <span>
                    {quota.remainingToday === 0
                      ? 'Limit reached'
                      : `${quota.remainingToday} remaining`}
                  </span>
                  <span>Resets in {formatRelativeReset(quota.resetsAt)}</span>
                </div>
              </>
            )}
          </div>
        )}
      </div>

      {/* Metrics Strip */}
      {quota && (
        <div className="grid grid-cols-3 border border-[#222222] bg-[#0c0c0c] divide-x divide-[#1c1c1c] mb-6">
          <div className="px-4 py-3">
            <div className="text-[11px] text-[#888888]">Remaining today</div>
            <div className="mt-0.5 text-lg font-semibold text-white font-mono tabular-nums">
              {quota.remainingToday === null ? '∞' : quota.remainingToday}
            </div>
          </div>
          <div className="px-4 py-3">
            <div className="text-[11px] text-[#888888]">Active links</div>
            <div className="mt-0.5 text-lg font-semibold text-white font-mono tabular-nums">
              {quota.activeLinksCount}
              <span className="text-xs font-normal text-[#666666]"> / {quota.totalLinks}</span>
            </div>
          </div>
          <div className="px-4 py-3">
            <div className="text-[11px] text-[#888888]">Total redirects</div>
            <div className="mt-0.5 text-lg font-semibold text-[#00aaff] font-mono tabular-nums">
              {quota.totalClicks.toLocaleString()}
            </div>
          </div>
        </div>
      )}

      {/* Create Short Link Form */}
      <form
        onSubmit={(e) => void handleCreate(e)}
        className="border border-[#222222] bg-[#0c0c0c] p-4 sm:p-5 mb-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <span className="text-sm font-medium text-white">Shorten a destination URL</span>
          <button
            type="button"
            onClick={() => setShowAdvanced((prev) => !prev)}
            className="min-h-[32px] inline-flex items-center gap-1.5 text-xs text-[#999999] hover:text-white cursor-pointer"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span>{showAdvanced ? 'Hide options' : 'Expiration, password & max clicks'}</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
          <div className="sm:col-span-6">
            <label htmlFor="short-target-url" className="sr-only">
              Destination URL
            </label>
            <input
              id="short-target-url"
              type="text"
              value={targetUrl}
              onChange={(e) => setTargetUrl(e.target.value)}
              placeholder="https://example.com/your/long/url"
              disabled={isCreating}
              className="w-full min-h-[42px] border border-[#2a2a2a] bg-[#121212] px-3 text-sm text-white placeholder:text-[#666666] focus:border-[#00aaff] focus:outline-none"
            />
          </div>

          <div className="sm:col-span-4 flex items-center border border-[#2a2a2a] bg-[#121212] focus-within:border-[#00aaff]">
            <span className="pl-3 pr-1 text-xs font-mono text-[#666666] select-none shrink-0">
              /s/
            </span>
            <label htmlFor="short-custom-alias" className="sr-only">
              Custom alias (optional)
            </label>
            <input
              id="short-custom-alias"
              type="text"
              value={customAlias}
              onChange={(e) => setCustomAlias(e.target.value)}
              placeholder="custom-alias (optional)"
              maxLength={32}
              disabled={isCreating}
              className="w-full min-h-[40px] bg-transparent pr-3 text-sm font-mono text-white placeholder:font-sans placeholder:text-[#666666] focus:outline-none"
            />
          </div>

          <div className="sm:col-span-2">
            <button
              type="submit"
              disabled={isCreating || isLimitReached}
              className="w-full min-h-[42px] inline-flex items-center justify-center gap-1.5 bg-[#00aaff] hover:bg-[#0096e0] disabled:opacity-45 disabled:cursor-not-allowed px-4 text-sm font-semibold text-black transition-colors cursor-pointer whitespace-nowrap"
            >
              <Plus className="h-4 w-4" />
              <span>{isCreating ? 'Saving...' : 'Shorten'}</span>
            </button>
          </div>
        </div>

        {showAdvanced && (
          <div className="mt-3 pt-3 border-t border-[#181818] grid grid-cols-1 sm:grid-cols-4 gap-2.5 text-xs">
            <div>
              <label htmlFor="short-title" className="block text-[11px] text-[#888888] mb-1">
                Label (optional)
              </label>
              <input
                id="short-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                maxLength={80}
                placeholder="Campaign or note"
                className="w-full min-h-[38px] border border-[#2a2a2a] bg-[#121212] px-2.5 text-xs text-white placeholder:text-[#666666] focus:border-[#00aaff] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="short-exp" className="block text-[11px] text-[#888888] mb-1">
                Expiration
              </label>
              <select
                id="short-exp"
                value={expirationOption}
                onChange={(e) => setExpirationOption(e.target.value as ShortLinkExpirationOption)}
                className="w-full min-h-[38px] border border-[#2a2a2a] bg-[#121212] px-2.5 text-xs text-white focus:border-[#00aaff] focus:outline-none"
              >
                <option value="never">Never expires</option>
                <option value="1h">1 hour</option>
                <option value="1d">24 hours</option>
                <option value="7d">7 days</option>
                <option value="30d">30 days</option>
              </select>
            </div>

            <div>
              <label htmlFor="short-max-clicks" className="block text-[11px] text-[#888888] mb-1">
                Max clicks (optional)
              </label>
              <input
                id="short-max-clicks"
                type="number"
                min={1}
                max={1000000}
                value={maxClicks}
                onChange={(e) => setMaxClicks(e.target.value)}
                placeholder="Unlimited"
                className="w-full min-h-[38px] border border-[#2a2a2a] bg-[#121212] px-2.5 text-xs text-white font-mono placeholder:font-sans placeholder:text-[#666666] focus:border-[#00aaff] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="short-password" className="block text-[11px] text-[#888888] mb-1">
                Password lock (optional)
              </label>
              <input
                id="short-password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                maxLength={128}
                placeholder="Optional passcode"
                className="w-full min-h-[38px] border border-[#2a2a2a] bg-[#121212] px-2.5 text-xs text-white placeholder:text-[#666666] focus:border-[#00aaff] focus:outline-none"
              />
            </div>
          </div>
        )}

        {isLimitReached && quota && (
          <div className="mt-3 pt-3 border-t border-[#1e1e1e] flex flex-wrap items-center justify-between gap-3 text-xs">
            <span className="text-[#fca5a5]">
              Daily limit reached ({quota.usedToday}/{quota.dailyLimit} links created today). Resets in {formatRelativeReset(quota.resetsAt)}.
            </span>
            <button
              type="button"
              onClick={onNavigateUpgrade}
              className="min-h-[34px] border border-[#333333] bg-[#181818] hover:bg-[#222222] px-3 text-xs font-medium text-white cursor-pointer whitespace-nowrap"
            >
              Upgrade Tier for Higher Daily Limits
            </button>
          </div>
        )}
      </form>

      {/* Instant Newly Created Link Strip */}
      {latestCreated && (
        <div className="border border-[#00aaff]/40 bg-[#0b141a] px-4 py-3 mb-6 flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-[11px] text-[#7dd3fc] font-medium">Ready to share</div>
            <div className="font-mono text-sm text-white truncate">
              {buildShortLinkUrl(latestCreated.code)}
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void handleCopyShortUrl(latestCreated)}
              className="min-h-[36px] inline-flex items-center gap-1.5 border border-[#00aaff]/50 bg-[#00aaff]/15 hover:bg-[#00aaff]/25 px-3 text-xs font-medium text-white cursor-pointer whitespace-nowrap"
            >
              {copiedId === latestCreated.id ? (
                <Check className="h-3.5 w-3.5 text-[#22c55e]" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
              <span>{copiedId === latestCreated.id ? 'Copied' : 'Copy URL'}</span>
            </button>
            <a
              href={buildShortLinkUrl(latestCreated.code)}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[36px] inline-flex items-center gap-1.5 border border-[#2b2b2b] bg-[#141414] hover:bg-[#1e1e1e] px-3 text-xs font-medium text-[#e5e5e5] whitespace-nowrap"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              <span>Test Redirect</span>
            </a>
          </div>
        </div>
      )}

      {/* Search & Status Filter Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
        <div className="relative flex-1 max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#666666]" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter by alias, title, or URL..."
            className="w-full min-h-[38px] border border-[#222222] bg-[#0c0c0c] pl-8 pr-3 text-xs text-white placeholder:text-[#666666] focus:border-[#444444] focus:outline-none"
          />
        </div>

        <div className="inline-flex items-center border border-[#222222] bg-[#0c0c0c] p-0.5 self-start sm:self-auto">
          {(['all', 'active', 'inactive'] as StatusFilter[]).map((key) => {
            const active = statusFilter === key;
            const label = key === 'all' ? 'All' : key === 'active' ? 'Active' : 'Paused / Expired';
            return (
              <button
                key={key}
                type="button"
                onClick={() => setStatusFilter(key)}
                className={`min-h-[32px] px-3 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  active ? 'bg-[#1f1f1f] text-white' : 'text-[#888888] hover:text-white'
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Links List */}
      {loadError && (
        <div className="border border-[#5c1a1a] bg-[#1a0a0a] px-4 py-3 text-xs text-[#fca5a5] mb-4 flex items-center justify-between gap-3">
          <span>{loadError}</span>
          <button
            type="button"
            onClick={() => void loadLinks()}
            className="underline hover:text-white cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

      {isLoading ? (
        <div className="border border-[#222222] bg-[#0c0c0c] divide-y divide-[#181818]">
          {[0, 1, 2].map((idx) => (
            <div key={idx} className="px-4 py-4 animate-pulse">
              <div className="h-4 w-48 bg-[#181818] mb-2" />
              <div className="h-3 w-80 bg-[#141414]" />
            </div>
          ))}
        </div>
      ) : filteredLinks.length === 0 ? (
        <div className="border border-[#222222] bg-[#0c0c0c] px-6 py-12 text-center">
          <Link2 className="mx-auto h-6 w-6 text-[#555555] mb-2.5" />
          <p className="text-sm font-medium text-white mb-1">
            {links.length === 0 ? 'No short links yet' : 'No matching links'}
          </p>
          <p className="text-xs text-[#777777]">
            {links.length === 0
              ? 'Paste any long URL above to create your first tracked redirect.'
              : 'Try adjusting your search filter or status selection.'}
          </p>
        </div>
      ) : (
        <div className="border border-[#222222] bg-[#0c0c0c] divide-y divide-[#181818]">
          {filteredLinks.map((link) => {
            const shortUrl = buildShortLinkUrl(link.code);
            const statusText = link.isExpired
              ? 'Expired'
              : link.isMaxClicksReached
                ? 'Max clicks reached'
                : !link.isActive
                  ? 'Paused'
                  : 'Active';
            const statusColor =
              statusText === 'Active'
                ? 'text-[#22c55e]'
                : statusText === 'Paused'
                  ? 'text-[#eab308]'
                  : 'text-[#ef4444]';
            const isBusy = busyLinkId === link.id;

            return (
              <div
                key={link.id}
                className="px-4 py-3.5 hover:bg-[#101012] transition-colors flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    <a
                      href={shortUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-mono text-sm font-semibold text-[#00aaff] hover:underline truncate"
                    >
                      /s/{link.code}
                    </a>
                    {link.title && (
                      <>
                        <span className="text-[#444444]" aria-hidden="true">·</span>
                        <span className="text-xs font-medium text-white truncate max-w-[240px]">
                          {link.title}
                        </span>
                      </>
                    )}
                    {link.hasPassword && (
                      <>
                        <span className="text-[#444444]" aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1 text-[11px] text-[#eab308]">
                          <Lock className="h-3 w-3" />
                          <span>Password</span>
                        </span>
                      </>
                    )}
                  </div>

                  <div className="mt-1 text-xs text-[#9ca3af] truncate max-w-2xl" title={link.targetUrl}>
                    → {link.targetUrl}
                  </div>

                  {/* Clean unboxed metadata with typographic separators */}
                  <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-[#777777] tabular-nums">
                    <span className={`font-medium ${statusColor}`}>{statusText}</span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {link.clicks.toLocaleString()}
                      {link.maxClicks !== null ? ` / ${link.maxClicks.toLocaleString()}` : ''}{' '}
                      {link.clicks === 1 ? 'click' : 'clicks'}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{getHostnameLabel(link.targetUrl)}</span>
                    <span aria-hidden="true">·</span>
                    <span>Created {formatShortDate(link.createdAt)}</span>
                    {link.expiresAt && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>
                          {link.isExpired ? 'Expired' : 'Expires'} {formatShortDate(link.expiresAt)}
                        </span>
                      </>
                    )}
                  </div>
                </div>

                {/* Action buttons */}
                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => void handleCopyShortUrl(link)}
                    className="min-h-[36px] inline-flex items-center gap-1.5 border border-[#2a2a2a] bg-[#141414] hover:bg-[#1e1e1e] px-2.5 text-xs text-[#e5e5e5] cursor-pointer whitespace-nowrap"
                  >
                    {copiedId === link.id ? (
                      <Check className="h-3.5 w-3.5 text-[#22c55e]" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    <span>{copiedId === link.id ? 'Copied' : 'Copy'}</span>
                  </button>

                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void handleToggleActive(link)}
                    title={link.isActive ? 'Pause redirect' : 'Resume redirect'}
                    aria-label={link.isActive ? 'Pause redirect' : 'Resume redirect'}
                    className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center border border-[#2a2a2a] bg-[#141414] hover:bg-[#1e1e1e] text-[#cccccc] hover:text-white cursor-pointer disabled:opacity-50"
                  >
                    {link.isActive ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                  </button>

                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => handleOpenEdit(link)}
                    title="Edit link"
                    aria-label="Edit link"
                    className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center border border-[#2a2a2a] bg-[#141414] hover:bg-[#1e1e1e] text-[#cccccc] hover:text-white cursor-pointer disabled:opacity-50"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                  </button>

                  {confirmDeleteId === link.id ? (
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleDelete(link.id)}
                        className="min-h-[36px] border border-[#ef4444]/50 bg-[#ef4444]/20 hover:bg-[#ef4444]/30 px-2.5 text-xs font-medium text-[#fca5a5] cursor-pointer whitespace-nowrap"
                      >
                        Confirm
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="min-h-[36px] border border-[#2a2a2a] bg-[#141414] px-2 text-xs text-[#888888] hover:text-white cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => setConfirmDeleteId(link.id)}
                      title="Delete link"
                      aria-label="Delete link"
                      className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center border border-[#2a2a2a] bg-[#141414] hover:bg-[#2a1212] text-[#888888] hover:text-[#fca5a5] cursor-pointer disabled:opacity-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Edit Modal */}
      {editingLink && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 p-0 sm:p-4 backdrop-blur-sm"
          onClick={() => setEditingLink(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-md border border-[#2b2b2b] bg-[#0e0e0e] p-5 text-xs text-[#cccccc] shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-[#222222] pb-3 mb-4">
              <h2 className="text-sm font-semibold text-white font-mono">
                Edit /s/{editingLink.code}
              </h2>
              <button
                type="button"
                onClick={() => setEditingLink(null)}
                aria-label="Close edit dialog"
                className="flex h-8 w-8 items-center justify-center text-[#888888] hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={(e) => void handleSaveEdit(e)} className="space-y-3">
              <div>
                <label htmlFor="edit-target-url" className="block text-[11px] text-[#888888] mb-1">
                  Destination URL
                </label>
                <input
                  id="edit-target-url"
                  type="text"
                  value={editTargetUrl}
                  onChange={(e) => setEditTargetUrl(e.target.value)}
                  className="w-full min-h-[38px] border border-[#2e2e2e] bg-[#141414] px-3 text-xs text-white focus:border-[#00aaff] focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="edit-title" className="block text-[11px] text-[#888888] mb-1">
                  Label
                </label>
                <input
                  id="edit-title"
                  type="text"
                  maxLength={80}
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  placeholder="Optional title"
                  className="w-full min-h-[38px] border border-[#2e2e2e] bg-[#141414] px-3 text-xs text-white focus:border-[#00aaff] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label htmlFor="edit-exp" className="block text-[11px] text-[#888888] mb-1">
                    Expiration
                  </label>
                  <select
                    id="edit-exp"
                    value={editExpiration}
                    onChange={(e) =>
                      setEditExpiration(e.target.value as ShortLinkExpirationOption)
                    }
                    className="w-full min-h-[38px] border border-[#2e2e2e] bg-[#141414] px-2.5 text-xs text-white focus:border-[#00aaff] focus:outline-none"
                  >
                    <option value="never">Never expires</option>
                    <option value="1h">Reset to 1 hour</option>
                    <option value="1d">Reset to 24 hours</option>
                    <option value="7d">Reset to 7 days</option>
                    <option value="30d">Reset to 30 days</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="edit-max-clicks" className="block text-[11px] text-[#888888] mb-1">
                    Max clicks
                  </label>
                  <input
                    id="edit-max-clicks"
                    type="number"
                    min={1}
                    max={1000000}
                    value={editMaxClicks}
                    onChange={(e) => setEditMaxClicks(e.target.value)}
                    placeholder="Unlimited"
                    className="w-full min-h-[38px] border border-[#2e2e2e] bg-[#141414] px-2.5 text-xs text-white font-mono focus:border-[#00aaff] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="edit-password" className="block text-[11px] text-[#888888] mb-1">
                  {editingLink.hasPassword
                    ? 'Replace password (leave blank to keep current)'
                    : 'Set password (optional)'}
                </label>
                <input
                  id="edit-password"
                  type="password"
                  value={editPassword}
                  disabled={clearEditPassword}
                  onChange={(e) => setEditPassword(e.target.value)}
                  maxLength={128}
                  placeholder={editingLink.hasPassword ? '••••••••' : 'Optional passcode'}
                  className="w-full min-h-[38px] border border-[#2e2e2e] bg-[#141414] px-3 text-xs text-white disabled:opacity-45 focus:border-[#00aaff] focus:outline-none"
                />
                {editingLink.hasPassword && (
                  <label className="mt-2 inline-flex items-center gap-2 text-[11px] text-[#999999] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={clearEditPassword}
                      onChange={(e) => setClearEditPassword(e.target.checked)}
                    />
                    <span>Remove password protection</span>
                  </label>
                )}
              </div>

              <div className="flex items-center gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingLink(null)}
                  className="flex-1 min-h-[40px] border border-[#2b2b2b] bg-[#141414] text-[#aaaaaa] hover:text-white cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingEdit}
                  className="flex-1 min-h-[40px] bg-[#00aaff] hover:bg-[#0096e0] disabled:opacity-50 font-semibold text-black cursor-pointer"
                >
                  {isSavingEdit ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
