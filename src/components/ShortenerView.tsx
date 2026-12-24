import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Copy,
  Edit3,
  ExternalLink,
  Globe,
  Link2,
  Lock,
  Menu,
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
  onBack: () => void;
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
  onBack,
  onOpenLogin,
  onNavigateUpgrade,
  showToast,
}) => {
  const [drawerOpen, setDrawerOpen] = useState(false);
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

  return (
    <div className="min-h-dvh bg-[#050506] text-[#e5e5e7] flex flex-col font-sans select-none">
      {/* Header Bar */}
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-[#1c1c1e] bg-[#0c0c0e]/95 px-4 sm:px-6 backdrop-blur">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="flex h-9 w-9 items-center justify-center rounded border border-[#262629] bg-[#141416] text-[#a1a1aa] hover:text-white cursor-pointer"
            title="Back to WDNC"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <div className="flex items-center gap-2">
            <Link2 className="h-5 w-5 text-[#38bdf8]" />
            <span className="font-semibold text-white tracking-tight">WDNC Link Shortener</span>
          </div>
        </div>

        <div className="flex items-center gap-3">
          {currentUser ? (
            <div className="hidden sm:flex items-center gap-3 text-xs text-[#a1a1aa]">
              <span>{currentUser.username}</span>
              <span className="rounded bg-[#1c1c1e] px-2 py-0.5 font-mono text-[#38bdf8]">
                {currentUser.rank || 'Member'}
              </span>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onOpenLogin('login')}
                className="rounded border border-[#262629] bg-[#141416] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#1f1f23] cursor-pointer"
              >
                Sign In
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => setDrawerOpen((prev) => !prev)}
            aria-label="Toggle navigation menu"
            className="flex h-9 w-9 items-center justify-center rounded border border-[#262629] bg-[#141416] text-[#a1a1aa] hover:text-white cursor-pointer md:hidden"
          >
            <Menu className="h-4 w-4" />
          </button>
        </div>
      </header>

      {/* Mobile Drawer */}
      {drawerOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/70 md:hidden"
          onClick={() => setDrawerOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="absolute right-0 top-0 bottom-0 w-72 bg-[#0c0c0e] border-l border-[#1c1c1e] p-5 flex flex-col justify-between"
          >
            <div>
              <div className="flex items-center justify-between border-b border-[#1c1c1e] pb-3 mb-4">
                <span className="font-semibold text-white">Shortener Menu</span>
                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  className="p-1 text-[#a1a1aa] hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="space-y-2 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setDrawerOpen(false);
                    onBack();
                  }}
                  className="w-full text-left py-2 px-3 rounded hover:bg-[#18181b] text-[#d4d4d8]"
                >
                  Return to WDNC Main Site
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDrawerOpen(false);
                    onNavigateUpgrade();
                  }}
                  className="w-full text-left py-2 px-3 rounded hover:bg-[#18181b] text-[#38bdf8]"
                >
                  Upgrade Ranks & Limits
                </button>
              </div>
            </div>

            {currentUser && (
              <div className="border-t border-[#1c1c1e] pt-3 text-xs text-[#a1a1aa]">
                Signed in as <span className="text-white font-medium">{currentUser.username}</span>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Main Workspace */}
      <main className="flex-1 max-w-5xl w-full mx-auto p-4 sm:p-6 lg:p-8">
        {!currentUser ? (
          <div className="border border-[#1f1f23] bg-[#0c0c0e] p-8 text-center max-w-xl mx-auto my-12">
            <Globe className="mx-auto h-8 w-8 text-[#38bdf8] mb-3" />
            <h1 className="text-xl font-semibold text-white mb-2">Sign in required</h1>
            <p className="text-xs text-[#a1a1aa] leading-relaxed mb-6">
              Sign in to create tracked short links, view click analytics, and manage your daily quota. Free accounts include <strong className="text-white">5 short links per day</strong>.
            </p>
            <div className="flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => onOpenLogin('register')}
                className="bg-[#38bdf8] hover:bg-[#0ea5e9] px-4 py-2 text-xs font-semibold text-black cursor-pointer"
              >
                Create Free Account
              </button>
              <button
                type="button"
                onClick={() => onOpenLogin('login')}
                className="border border-[#262629] bg-[#141416] hover:bg-[#1f1f23] px-4 py-2 text-xs font-medium text-white cursor-pointer"
              >
                Sign In
              </button>
            </div>
          </div>
        ) : (
          <>
            {/* Daily Allowance Meter */}
            {quota && (
              <div className="border border-[#1f1f23] bg-[#0c0c0e] p-4 mb-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div>
                  <div className="text-xs text-[#a1a1aa]">Daily Link Allowance</div>
                  <div className="text-sm font-semibold text-white font-mono mt-0.5">
                    {quota.dailyLimit === null
                      ? `${quota.usedToday} created today · Unlimited`
                      : `${quota.usedToday} / ${quota.dailyLimit} links used today`}
                  </div>
                </div>

                {quota.dailyLimit !== null && (
                  <div className="sm:max-w-xs w-full">
                    <div className="h-1.5 w-full bg-[#18181b] overflow-hidden mb-1">
                      <div
                        className={`h-full transition-all duration-300 ${
                          isLimitReached
                            ? 'bg-[#ef4444]'
                            : usagePct >= 80
                              ? 'bg-[#eab308]'
                              : 'bg-[#38bdf8]'
                        }`}
                        style={{ width: `${usagePct}%` }}
                      />
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-[#71717a] tabular-nums">
                      <span>{quota.remainingToday === 0 ? 'Limit reached' : `${quota.remainingToday} left`}</span>
                      <span>Resets in {formatRelativeReset(quota.resetsAt)}</span>
                    </div>
                  </div>
                )}

                <button
                  type="button"
                  onClick={onNavigateUpgrade}
                  className="border border-[#262629] bg-[#141416] hover:bg-[#1f1f23] px-3 py-1.5 text-xs font-medium text-white cursor-pointer whitespace-nowrap self-start sm:self-auto"
                >
                  Upgrade Ranks
                </button>
              </div>
            )}

            {/* Create Short Link Form */}
            <form
              onSubmit={(e) => void handleCreate(e)}
              className="border border-[#1f1f23] bg-[#0c0c0e] p-4 sm:p-5 mb-6"
            >
              <div className="flex items-center justify-between gap-2 mb-3">
                <span className="text-sm font-medium text-white">Create Short Link</span>
                <button
                  type="button"
                  onClick={() => setShowAdvanced((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 text-xs text-[#a1a1aa] hover:text-white cursor-pointer"
                >
                  <SlidersHorizontal className="h-3.5 w-3.5" />
                  <span>{showAdvanced ? 'Hide options' : 'Advanced settings'}</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                <div className="sm:col-span-6">
                  <label htmlFor="sh-target-url" className="sr-only">
                    Destination URL
                  </label>
                  <input
                    id="sh-target-url"
                    type="text"
                    value={targetUrl}
                    onChange={(e) => setTargetUrl(e.target.value)}
                    placeholder="https://example.com/very/long/url"
                    disabled={isCreating}
                    className="w-full h-10 border border-[#27272a] bg-[#121215] px-3 text-xs text-white placeholder:text-[#52525b] focus:border-[#38bdf8] focus:outline-none"
                  />
                </div>

                <div className="sm:col-span-4 flex items-center border border-[#27272a] bg-[#121215]">
                  <span className="pl-3 pr-1 text-xs font-mono text-[#52525b] select-none">/s/</span>
                  <label htmlFor="sh-custom-alias" className="sr-only">
                    Custom alias
                  </label>
                  <input
                    id="sh-custom-alias"
                    type="text"
                    value={customAlias}
                    onChange={(e) => setCustomAlias(e.target.value)}
                    placeholder="custom-alias (optional)"
                    maxLength={32}
                    disabled={isCreating}
                    className="w-full h-10 bg-transparent pr-3 text-xs font-mono text-white placeholder:font-sans placeholder:text-[#52525b] focus:outline-none"
                  />
                </div>

                <div className="sm:col-span-2">
                  <button
                    type="submit"
                    disabled={isCreating || isLimitReached}
                    className="w-full h-10 inline-flex items-center justify-center gap-1.5 bg-[#38bdf8] hover:bg-[#0ea5e9] disabled:opacity-45 px-3 text-xs font-semibold text-black transition-colors cursor-pointer"
                  >
                    <Plus className="h-4 w-4" />
                    <span>{isCreating ? 'Saving...' : 'Shorten'}</span>
                  </button>
                </div>
              </div>

              {showAdvanced && (
                <div className="mt-3 pt-3 border-t border-[#18181b] grid grid-cols-1 sm:grid-cols-4 gap-2.5 text-xs">
                  <div>
                    <label htmlFor="sh-title" className="block text-[11px] text-[#a1a1aa] mb-1">
                      Label / Title
                    </label>
                    <input
                      id="sh-title"
                      type="text"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      maxLength={80}
                      placeholder="Campaign name"
                      className="w-full h-9 border border-[#27272a] bg-[#121215] px-2.5 text-xs text-white placeholder:text-[#52525b] focus:border-[#38bdf8] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label htmlFor="sh-exp" className="block text-[11px] text-[#a1a1aa] mb-1">
                      Expiration
                    </label>
                    <select
                      id="sh-exp"
                      value={expirationOption}
                      onChange={(e) => setExpirationOption(e.target.value as ShortLinkExpirationOption)}
                      className="w-full h-9 border border-[#27272a] bg-[#121215] px-2.5 text-xs text-white focus:border-[#38bdf8] focus:outline-none"
                    >
                      <option value="never">Never expires</option>
                      <option value="1h">1 hour</option>
                      <option value="1d">24 hours</option>
                      <option value="7d">7 days</option>
                      <option value="30d">30 days</option>
                    </select>
                  </div>

                  <div>
                    <label htmlFor="sh-max-clicks" className="block text-[11px] text-[#a1a1aa] mb-1">
                      Max Clicks
                    </label>
                    <input
                      id="sh-max-clicks"
                      type="number"
                      min={1}
                      max={1000000}
                      value={maxClicks}
                      onChange={(e) => setMaxClicks(e.target.value)}
                      placeholder="Unlimited"
                      className="w-full h-9 border border-[#27272a] bg-[#121215] px-2.5 text-xs text-white font-mono placeholder:font-sans placeholder:text-[#52525b] focus:border-[#38bdf8] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label htmlFor="sh-password" className="block text-[11px] text-[#a1a1aa] mb-1">
                      Password Lock
                    </label>
                    <input
                      id="sh-password"
                      type="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      maxLength={128}
                      placeholder="Optional passcode"
                      className="w-full h-9 border border-[#27272a] bg-[#121215] px-2.5 text-xs text-white placeholder:text-[#52525b] focus:border-[#38bdf8] focus:outline-none"
                    />
                  </div>
                </div>
              )}
            </form>

            {/* Latest Created Success Banner */}
            {latestCreated && (
              <div className="border border-[#38bdf8]/40 bg-[#081822] px-4 py-3 mb-6 flex items-center justify-between gap-3 text-xs">
                <div className="min-w-0">
                  <div className="text-[#38bdf8] font-medium">Link shortened successfully</div>
                  <div className="font-mono text-white truncate">{buildShortLinkUrl(latestCreated.code)}</div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => void handleCopyShortUrl(latestCreated)}
                    className="border border-[#38bdf8]/40 bg-[#38bdf8]/15 hover:bg-[#38bdf8]/25 px-3 py-1.5 font-medium text-white cursor-pointer"
                  >
                    {copiedId === latestCreated.id ? 'Copied' : 'Copy'}
                  </button>
                  <a
                    href={buildShortLinkUrl(latestCreated.code)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="border border-[#262629] bg-[#141416] hover:bg-[#1f1f23] px-3 py-1.5 text-[#d4d4d8] inline-flex items-center gap-1"
                  >
                    <span>Test</span>
                    <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
              </div>
            )}

            {/* Search & Filter Toolbar */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
              <div className="relative flex-1 max-w-sm">
                <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#52525b]" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Filter short links..."
                  className="w-full h-9 border border-[#1f1f23] bg-[#0c0c0e] pl-8 pr-3 text-xs text-white placeholder:text-[#52525b] focus:border-[#38bdf8] focus:outline-none"
                />
              </div>

              <div className="inline-flex items-center border border-[#1f1f23] bg-[#0c0c0e] p-0.5">
                {(['all', 'active', 'inactive'] as StatusFilter[]).map((key) => {
                  const active = statusFilter === key;
                  const label = key === 'all' ? 'All Links' : key === 'active' ? 'Active' : 'Paused / Expired';
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setStatusFilter(key)}
                      className={`h-8 px-3 text-xs font-medium transition-colors cursor-pointer ${
                        active ? 'bg-[#18181b] text-white' : 'text-[#a1a1aa] hover:text-white'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Links Table */}
            {loadError && (
              <div className="border border-[#7f1d1d] bg-[#2a0e0e] px-4 py-3 text-xs text-[#fca5a5] mb-4 flex items-center justify-between">
                <span>{loadError}</span>
                <button type="button" onClick={() => void loadLinks()} className="underline cursor-pointer">
                  Retry
                </button>
              </div>
            )}

            {isLoading ? (
              <div className="border border-[#1f1f23] bg-[#0c0c0e] divide-y divide-[#18181b]">
                {[0, 1, 2].map((i) => (
                  <div key={i} className="p-4 animate-pulse">
                    <div className="h-4 w-40 bg-[#18181b] mb-2" />
                    <div className="h-3 w-64 bg-[#141416]" />
                  </div>
                ))}
              </div>
            ) : filteredLinks.length === 0 ? (
              <div className="border border-[#1f1f23] bg-[#0c0c0e] p-12 text-center">
                <Link2 className="mx-auto h-6 w-6 text-[#52525b] mb-2" />
                <p className="text-sm font-medium text-white mb-1">
                  {links.length === 0 ? 'No short links created' : 'No matching links'}
                </p>
                <p className="text-xs text-[#71717a]">
                  {links.length === 0 ? 'Use the form above to shorten your first URL.' : 'Adjust your search query.'}
                </p>
              </div>
            ) : (
              <div className="border border-[#1f1f23] bg-[#0c0c0e] divide-y divide-[#18181b]">
                {filteredLinks.map((link) => {
                  const shortUrl = buildShortLinkUrl(link.code);
                  const isUnavailable = !link.isActive || Boolean(link.isExpired) || Boolean(link.isMaxClicksReached);
                  const statusLabel = link.isExpired
                    ? 'Expired'
                    : link.isMaxClicksReached
                      ? 'Max clicks'
                      : !link.isActive
                        ? 'Paused'
                        : 'Active';
                  const statusColor = statusLabel === 'Active' ? 'text-[#22c55e]' : 'text-[#ef4444]';
                  const isBusy = busyLinkId === link.id;

                  return (
                    <div
                      key={link.id}
                      className="p-4 hover:bg-[#101013] transition-colors flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <a
                            href={shortUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="font-mono text-sm font-semibold text-[#38bdf8] hover:underline truncate"
                          >
                            /s/{link.code}
                          </a>
                          {link.title && <span className="text-xs text-white font-medium">({link.title})</span>}
                          {link.hasPassword && (
                            <span className="inline-flex items-center gap-1 text-[11px] text-[#eab308]">
                              <Lock className="h-3 w-3" />
                              <span>Secured</span>
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-[#a1a1aa] truncate mt-1">→ {link.targetUrl}</div>

                        <div className="mt-2 flex flex-wrap items-center gap-x-2 text-[11px] text-[#71717a] tabular-nums">
                          <span className={statusColor}>{statusLabel}</span>
                          <span>·</span>
                          <span>
                            {link.clicks.toLocaleString()}
                            {link.maxClicks !== null ? ` / ${link.maxClicks.toLocaleString()}` : ''} clicks
                          </span>
                          <span>·</span>
                          <span>{getHostnameLabel(link.targetUrl)}</span>
                          <span>·</span>
                          <span>Created {formatShortDate(link.createdAt)}</span>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => void handleCopyShortUrl(link)}
                          className="h-9 px-3 border border-[#262629] bg-[#141416] hover:bg-[#1f1f23] text-xs text-[#e4e4e7] inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          {copiedId === link.id ? <Check className="h-3.5 w-3.5 text-[#22c55e]" /> : <Copy className="h-3.5 w-3.5" />}
                          <span>{copiedId === link.id ? 'Copied' : 'Copy'}</span>
                        </button>

                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleToggleActive(link)}
                          className="h-9 w-9 border border-[#262629] bg-[#141416] hover:bg-[#1f1f23] text-[#d4d4d8] inline-flex items-center justify-center cursor-pointer disabled:opacity-50"
                          title={link.isActive ? 'Pause' : 'Resume'}
                        >
                          {link.isActive ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                        </button>

                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleOpenEdit(link)}
                          className="h-9 w-9 border border-[#262629] bg-[#141416] hover:bg-[#1f1f23] text-[#d4d4d8] inline-flex items-center justify-center cursor-pointer disabled:opacity-50"
                          title="Edit"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>

                        {confirmDeleteId === link.id ? (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleDelete(link.id)}
                              className="h-9 px-2.5 border border-[#ef4444]/40 bg-[#ef4444]/20 text-xs text-[#fca5a5] cursor-pointer"
                            >
                              Confirm
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="h-9 px-2 border border-[#262629] bg-[#141416] text-xs text-[#a1a1aa]"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => setConfirmDeleteId(link.id)}
                            className="h-9 w-9 border border-[#262629] bg-[#141416] hover:bg-[#2a1212] text-[#a1a1aa] hover:text-[#fca5a5] inline-flex items-center justify-center cursor-pointer disabled:opacity-50"
                            title="Delete"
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
          </>
        )}
      </main>

      {/* Edit Modal */}
      {editingLink && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
          onClick={() => setEditingLink(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md border border-[#262629] bg-[#0c0c0e] p-5 text-xs text-[#d4d4d8] shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-[#1c1c1e] pb-3 mb-4">
              <span className="font-semibold text-white font-mono">Edit /s/{editingLink.code}</span>
              <button
                type="button"
                onClick={() => setEditingLink(null)}
                className="h-7 w-7 text-[#a1a1aa] hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={(e) => void handleSaveEdit(e)} className="space-y-3">
              <div>
                <label className="block text-[11px] text-[#a1a1aa] mb-1">Destination URL</label>
                <input
                  type="text"
                  value={editTargetUrl}
                  onChange={(e) => setEditTargetUrl(e.target.value)}
                  className="w-full h-9 border border-[#27272a] bg-[#121215] px-3 text-xs text-white focus:border-[#38bdf8] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-[11px] text-[#a1a1aa] mb-1">Label</label>
                <input
                  type="text"
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  maxLength={80}
                  className="w-full h-9 border border-[#27272a] bg-[#121215] px-3 text-xs text-white focus:border-[#38bdf8] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] text-[#a1a1aa] mb-1">Expiration</label>
                  <select
                    value={editExpiration}
                    onChange={(e) => setEditExpiration(e.target.value as ShortLinkExpirationOption)}
                    className="w-full h-9 border border-[#27272a] bg-[#121215] px-2.5 text-xs text-white focus:border-[#38bdf8] focus:outline-none"
                  >
                    <option value="never">Never expires</option>
                    <option value="1h">1 hour</option>
                    <option value="1d">24 hours</option>
                    <option value="7d">7 days</option>
                    <option value="30d">30 days</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] text-[#a1a1aa] mb-1">Max Clicks</label>
                  <input
                    type="number"
                    min={1}
                    max={1000000}
                    value={editMaxClicks}
                    onChange={(e) => setEditMaxClicks(e.target.value)}
                    placeholder="Unlimited"
                    className="w-full h-9 border border-[#27272a] bg-[#121215] px-2.5 text-xs text-white font-mono focus:border-[#38bdf8] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] text-[#a1a1aa] mb-1">
                  {editingLink.hasPassword ? 'Replace password' : 'Set password'}
                </label>
                <input
                  type="password"
                  value={editPassword}
                  disabled={clearEditPassword}
                  onChange={(e) => setEditPassword(e.target.value)}
                  maxLength={128}
                  placeholder="Optional passcode"
                  className="w-full h-9 border border-[#27272a] bg-[#121215] px-3 text-xs text-white disabled:opacity-45 focus:border-[#38bdf8] focus:outline-none"
                />
                {editingLink.hasPassword && (
                  <label className="mt-2 inline-flex items-center gap-2 text-[11px] text-[#a1a1aa] cursor-pointer">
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
                  className="flex-1 h-9 border border-[#262629] bg-[#141416] text-[#a1a1aa] hover:text-white cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingEdit}
                  className="flex-1 h-9 bg-[#38bdf8] hover:bg-[#0ea5e9] disabled:opacity-50 font-semibold text-black cursor-pointer"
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
