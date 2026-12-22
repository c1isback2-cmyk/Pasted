import React, { useState, useMemo } from 'react';
import { motion } from 'motion/react';
import { ArrowBigUp, ChevronDown, Flame, Lock, Search, TrendingUp, Users, X } from 'lucide-react';
import { PasteItem, SiteLinks, SiteThemeId } from '../types';
import { DemonLogo } from './DemonLogo';
import { renderUserBadge } from '../utils/ranks';

const EASE_OUT = [0.16, 1, 0.3, 1] as const;
const PAGE_SIZE = 10;
const DAY_MS = 24 * 60 * 60 * 1000;

type SearchScope = 'title' | 'content' | 'author' | 'all';
type SortOption = 'newest' | 'upvotes' | 'views' | 'comments';
type FeedMode = 'all' | 'trending' | 'following';

const SEARCH_SCOPES: { id: SearchScope; label: string; placeholder: string }[] = [
  { id: 'title', label: 'Title', placeholder: 'Search paste titles...' },
  { id: 'content', label: 'Content', placeholder: 'Search inside paste content...' },
  { id: 'author', label: 'Author', placeholder: 'Search by author username...' },
  { id: 'all', label: 'All', placeholder: 'Search title, content, or author...' },
];

interface HomeViewProps {
  pastes: PasteItem[];
  siteLinks?: SiteLinks;
  siteTheme?: SiteThemeId;
  currentUser?: { username: string; following?: string[] } | null;
  activeTag?: string | null;
  onSelectTag?: (tag: string) => void;
  onClearTag?: () => void;
  onSelectPaste: (paste: PasteItem) => void;
  onSelectUser: (username: string) => void;
}

const DEFAULT_LINKS: SiteLinks = {
  telegramChannelLabel: 'WDNC Telegram Channel',
  telegramChannelUrl: 'https://t.me/wdnc_official',
  telegramChatLabel: 'WDNC Telegram Chat',
  telegramChatUrl: 'https://t.me/wdnc_chat',
  supportTelegramUrl: 'https://t.me/mont_hh',
};

export const HomeView: React.FC<HomeViewProps> = ({
  pastes,
  siteLinks = DEFAULT_LINKS,
  siteTheme = 'christmas',
  currentUser = null,
  activeTag = null,
  onSelectTag,
  onClearTag,
  onSelectPaste,
  onSelectUser,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [searchScope, setSearchScope] = useState<SearchScope>('title');
  const [sortBy, setSortBy] = useState<SortOption>('newest');
  const [feedMode, setFeedMode] = useState<FeedMode>('all');
  const [currentPage, setCurrentPage] = useState(1);

  const effectiveFeedMode: FeedMode =
    feedMode === 'following' && !currentUser ? 'all' : feedMode;

  const activeScopeMeta =
    SEARCH_SCOPES.find((s) => s.id === searchScope) ?? SEARCH_SCOPES[0];

  const publicPastes = useMemo(
    () => pastes.filter((p) => (p.visibility || 'public') === 'public'),
    [pastes]
  );

  const followingSet = useMemo(
    () => new Set((currentUser?.following || []).map((u) => u.toLowerCase())),
    [currentUser?.following]
  );

  const trendingPastes24h = useMemo(() => {
    const cutoff = Date.now() - DAY_MS;
    const score = (p: PasteItem) =>
      (p.upvotesCount || 0) * 5 + p.views + p.commentsCount * 3;
    return publicPastes
      .filter((p) => new Date(p.createdAt).getTime() >= cutoff)
      .sort((a, b) => score(b) - score(a) || new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }, [publicPastes]);

  const popularTags = useMemo(() => {
    const counts = new Map<string, { tag: string; count: number }>();
    for (const p of publicPastes) {
      if (!p.tags) continue;
      for (const raw of p.tags) {
        const key = raw.toLowerCase();
        const existing = counts.get(key);
        if (existing) {
          existing.count += 1;
        } else {
          counts.set(key, { tag: raw, count: 1 });
        }
      }
    }
    return [...counts.values()]
      .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag))
      .slice(0, 10);
  }, [publicPastes]);

  const filteredPastes = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    const tagFilter = activeTag ? activeTag.toLowerCase() : null;
    const cutoff24h = Date.now() - DAY_MS;
    const list = publicPastes.filter((p) => {
      if (effectiveFeedMode === 'trending') {
        if (new Date(p.createdAt).getTime() < cutoff24h) return false;
      } else if (effectiveFeedMode === 'following') {
        if (p.author === 'Anonymous' || !followingSet.has(p.author.toLowerCase())) {
          return false;
        }
      }
      if (tagFilter && !(p.tags || []).some((t) => t.toLowerCase() === tagFilter)) {
        return false;
      }
      if (!q) return true;
      switch (searchScope) {
        case 'title':
          return p.title.toLowerCase().includes(q);
        case 'content':
          return !p.isLocked && p.content.toLowerCase().includes(q);
        case 'author':
          return p.author.toLowerCase().includes(q);
        case 'all':
          return (
            p.title.toLowerCase().includes(q) ||
            (!p.isLocked && p.content.toLowerCase().includes(q)) ||
            p.author.toLowerCase().includes(q) ||
            (p.tags || []).some((t) => t.toLowerCase().includes(q))
          );
      }
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'upvotes') {
        const diff = (b.upvotesCount || 0) - (a.upvotesCount || 0);
        if (diff !== 0) return diff;
      }
      if (sortBy === 'views' && b.views !== a.views) {
        return b.views - a.views;
      }
      if (sortBy === 'comments' && b.commentsCount !== a.commentsCount) {
        return b.commentsCount - a.commentsCount;
      }
      if (effectiveFeedMode === 'trending' && sortBy === 'newest') {
        const aScore = (a.upvotesCount || 0) * 5 + a.views + a.commentsCount * 3;
        const bScore = (b.upvotesCount || 0) * 5 + b.views + b.commentsCount * 3;
        if (bScore !== aScore) return bScore - aScore;
      }
      const aTime = Math.max(
        new Date(a.createdAt).getTime(),
        a.lastBumpedAt ? new Date(a.lastBumpedAt).getTime() : 0
      );
      const bTime = Math.max(
        new Date(b.createdAt).getTime(),
        b.lastBumpedAt ? new Date(b.lastBumpedAt).getTime() : 0
      );
      return bTime - aTime;
    });
  }, [publicPastes, searchQuery, searchScope, sortBy, activeTag, effectiveFeedMode, followingSet]);

  const pinnedPastes = useMemo(
    () => filteredPastes.filter((p) => p.isPinned),
    [filteredPastes]
  );

  const regularPastes = useMemo(
    () => filteredPastes.filter((p) => !p.isPinned),
    [filteredPastes]
  );

  const totalPages = Math.max(1, Math.ceil(regularPastes.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);

  const pagedRegularPastes = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return regularPastes.slice(start, start + PAGE_SIZE);
  }, [regularPastes, safePage]);

  const pageNumbers = useMemo(() => {
    const pages: number[] = [];
    const maxButtons = 5;
    let start = Math.max(1, safePage - 2);
    const end = Math.min(totalPages, start + maxButtons - 1);
    start = Math.max(1, end - maxButtons + 1);
    for (let i = start; i <= end; i++) {
      pages.push(i);
    }
    return pages;
  }, [safePage, totalPages]);

  const getPinnedRowStyle = (color?: string) => {
    switch (color) {
      case 'orange':
        return 'bg-[#431407]/85 hover:bg-[#431407] active:bg-[#521a09]';
      case 'blue':
        return 'bg-[#1e3a5f]/85 hover:bg-[#1e3a5f] active:bg-[#244672]';
      case 'purple':
        return 'bg-[#3b0764]/75 hover:bg-[#3b0764] active:bg-[#470a78]';
      case 'gold':
        return 'bg-[#422006]/80 hover:bg-[#422006] active:bg-[#522908]';
      case 'red':
        return 'bg-[#450a0a]/85 hover:bg-[#450a0a] active:bg-[#560d0d]';
      default:
        return 'bg-[#121212] hover:bg-[#181818] active:bg-[#1f1f1f]';
    }
  };

  const formatViewCount = (count: number) => {
    if (count >= 1000) {
      return `${(count / 1000).toFixed(1)}K`;
    }
    return count.toString();
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setCurrentPage(1);
  };

  return (
    <div className="mx-auto max-w-5xl px-4 py-6 sm:px-6 text-[#cccccc]">
      {/* Logo & Search Header */}
      <div className="flex flex-col items-center justify-center text-center">
        <motion.div
          initial={{ opacity: 0, scale: 0.94, y: 6 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={{ duration: 0.24, ease: EASE_OUT }}
        >
          <DemonLogo
            theme={siteTheme}
            className="w-24 h-24 sm:w-36 sm:h-36 mx-auto mb-2 drop-shadow-[0_0_15px_rgba(255,255,255,0.15)]"
          />
        </motion.div>

        {/* Community Links */}
        <div className="space-y-1">
          <a
            href={siteLinks.telegramChannelUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="text-[#00aaff] hover:underline text-sm font-semibold inline-flex items-center min-h-[36px] px-2"
          >
            {siteLinks.telegramChannelLabel}
          </a>
          <div />
          <a
            href={siteLinks.telegramChatUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="text-[#00aaff] hover:underline text-sm font-semibold inline-flex items-center min-h-[36px] px-2"
          >
            {siteLinks.telegramChatLabel}
          </a>
        </div>

        {/* Search For A Paste */}
        <form onSubmit={handleSearchSubmit} className="mt-5 w-full max-w-xl">
          {/* Unified Search Input */}
          <div className="flex items-center rounded-md border border-[#2a2a2a] bg-[#111111] transition-colors focus-within:border-[#4d4d4d]">
            <Search
              className="ml-3 h-4 w-4 shrink-0 text-[#666666]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setCurrentPage(1);
              }}
              placeholder={activeScopeMeta.placeholder}
              aria-label={activeScopeMeta.placeholder}
              className="flex-1 min-w-0 min-h-[44px] sm:min-h-[40px] bg-transparent px-2.5 py-2 text-base sm:text-xs text-white placeholder:text-[#666666] focus:outline-none [&::-webkit-search-cancel-button]:hidden"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setCurrentPage(1);
                }}
                aria-label="Clear search"
                className="flex h-9 w-9 sm:h-7 sm:w-7 shrink-0 items-center justify-center rounded text-[#777777] hover:text-white transition-colors cursor-pointer mr-1"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
            <motion.button
              type="submit"
              whileTap={{ scale: 0.96 }}
              transition={{ duration: 0.12 }}
              className="min-h-[44px] sm:min-h-[40px] border-l border-[#2a2a2a] bg-[#1a1a1a] hover:bg-[#242424] active:bg-[#2c2c2c] rounded-r-[5px] px-4 text-sm sm:text-xs text-white cursor-pointer font-medium whitespace-nowrap shrink-0 transition-colors focus-visible:outline focus-visible:outline-1 focus-visible:outline-[#00aaff]"
            >
              Search
            </motion.button>
          </div>

          {/* Segmented Scope Tabs & Sort */}
          <div className="mt-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div
              role="group"
              aria-label="Filter search by field"
              className="grid grid-cols-4 sm:inline-flex items-center rounded-md border border-[#222222] bg-[#0d0d0d] p-0.5 w-full sm:w-auto"
            >
              {SEARCH_SCOPES.map((scope) => {
                const isActive = searchScope === scope.id;
                return (
                  <button
                    key={scope.id}
                    type="button"
                    aria-pressed={isActive}
                    onClick={() => {
                      setSearchScope(scope.id);
                      setCurrentPage(1);
                    }}
                    className={`relative min-h-[40px] sm:min-h-[28px] px-2 sm:px-2.5 rounded-[4px] text-xs font-medium whitespace-nowrap cursor-pointer transition-colors focus-visible:outline focus-visible:outline-1 focus-visible:outline-[#00aaff] ${
                      isActive ? 'text-white' : 'text-[#777777] hover:text-[#cccccc]'
                    }`}
                  >
                    {isActive && (
                      <motion.span
                        layoutId="pasteSearchScope"
                        transition={{ duration: 0.16, ease: EASE_OUT }}
                        className="absolute inset-0 rounded-[4px] bg-[#222222] border border-[#333333]"
                        aria-hidden="true"
                      />
                    )}
                    <span className="relative z-10">{scope.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="relative inline-flex items-center w-full sm:w-auto">
              <select
                value={sortBy}
                onChange={(e) => {
                  setSortBy(e.target.value as SortOption);
                  setCurrentPage(1);
                }}
                aria-label="Sort pastes"
                className="appearance-none w-full sm:w-auto min-h-[42px] sm:min-h-[30px] rounded-md border border-[#222222] bg-[#0d0d0d] hover:border-[#333333] pl-3 sm:pl-2.5 pr-8 sm:pr-7 text-base sm:text-xs text-[#cccccc] cursor-pointer focus:border-[#4d4d4d] focus:outline-none transition-colors"
              >
                <option value="newest" className="bg-[#141414] text-[#cccccc]">
                  Newest
                </option>
                <option value="upvotes" className="bg-[#141414] text-[#cccccc]">
                  Most upvoted
                </option>
                <option value="views" className="bg-[#141414] text-[#cccccc]">
                  Most viewed
                </option>
                <option value="comments" className="bg-[#141414] text-[#cccccc]">
                  Most commented
                </option>
              </select>
              <ChevronDown
                className="pointer-events-none absolute right-2.5 sm:right-2 h-4 w-4 sm:h-3.5 sm:w-3.5 text-[#777777]"
                aria-hidden="true"
              />
            </div>
          </div>

          {/* Subtitle count */}
          <p className="mt-3 text-[11px] text-[#777777] tabular-nums">
            Showing {filteredPastes.length} of {publicPastes.length} pastes
            {activeTag && (
              <>
                <span aria-hidden="true"> · </span>
                <span className="text-[#00aaff]">#{activeTag}</span>
                {onClearTag && (
                  <>
                    <span aria-hidden="true"> </span>
                    <button
                      type="button"
                      onClick={() => {
                        onClearTag();
                        setCurrentPage(1);
                      }}
                      className="text-[#999999] hover:text-white underline cursor-pointer"
                    >
                      (clear)
                    </button>
                  </>
                )}
              </>
            )}
            {searchQuery.trim() && (
              <>
                <span aria-hidden="true"> · </span>
                <span>
                  {searchScope === 'all'
                    ? 'matching all fields'
                    : `in ${searchScope}`}
                </span>
                <span aria-hidden="true"> · </span>
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setCurrentPage(1);
                  }}
                  className="text-[#00aaff] hover:underline cursor-pointer"
                >
                  Clear
                </button>
              </>
            )}
          </p>

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="mt-2.5 flex flex-wrap items-center justify-center gap-1 text-xs tabular-nums">
              <motion.button
                type="button"
                whileTap={{ scale: 0.94 }}
                transition={{ duration: 0.1 }}
                disabled={safePage === 1}
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                aria-label="Previous page"
                className="min-h-[44px] min-w-[44px] sm:min-h-[28px] sm:min-w-[28px] border border-[#2e2e2e] bg-[#141414] px-2 text-[#888888] hover:text-white active:bg-[#222222] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              >
                &lt;
              </motion.button>
              {pageNumbers.map((page) => (
                <motion.button
                  key={page}
                  type="button"
                  whileTap={{ scale: 0.94 }}
                  transition={{ duration: 0.1 }}
                  onClick={() => setCurrentPage(page)}
                  aria-current={safePage === page ? 'page' : undefined}
                  className={`min-h-[44px] min-w-[44px] sm:min-h-[28px] sm:min-w-[28px] border px-2.5 cursor-pointer transition-colors ${
                    safePage === page
                      ? 'border-[#444444] bg-[#262626] text-white font-medium'
                      : 'border-[#2e2e2e] bg-[#141414] text-[#888888] hover:text-white active:bg-[#222222]'
                  }`}
                >
                  {page}
                </motion.button>
              ))}
              <motion.button
                type="button"
                whileTap={{ scale: 0.94 }}
                transition={{ duration: 0.1 }}
                disabled={safePage === totalPages}
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                aria-label="Next page"
                className="min-h-[44px] min-w-[44px] sm:min-h-[28px] sm:min-w-[28px] border border-[#2e2e2e] bg-[#141414] px-2 text-[#888888] hover:text-white active:bg-[#222222] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              >
                &gt;
              </motion.button>
            </div>
          )}
        </form>
      </div>

      {/* Feed Tabs + Popular Tags */}
      <div className="mt-6 flex flex-col items-center gap-3">
        <div
          role="group"
          aria-label="Feed view"
          className="flex sm:inline-flex w-full sm:w-auto max-w-xl items-center rounded-md border border-[#222222] bg-[#0d0d0d] p-0.5 text-xs"
        >
          <button
            type="button"
            aria-pressed={effectiveFeedMode === 'all'}
            onClick={() => {
              setFeedMode('all');
              setCurrentPage(1);
            }}
            className={`flex-1 sm:flex-none justify-center inline-flex items-center min-h-[40px] sm:min-h-[28px] px-2.5 sm:px-3 rounded-[4px] font-medium whitespace-nowrap cursor-pointer transition-colors ${
              effectiveFeedMode === 'all'
                ? 'bg-[#222222] border border-[#333333] text-white'
                : 'text-[#888888] hover:text-white'
            }`}
          >
            All Pastes
          </button>
          <button
            type="button"
            aria-pressed={effectiveFeedMode === 'trending'}
            onClick={() => {
              setFeedMode('trending');
              setCurrentPage(1);
            }}
            className={`flex-1 sm:flex-none justify-center min-h-[40px] sm:min-h-[28px] px-2.5 sm:px-3 rounded-[4px] font-medium inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors ${
              effectiveFeedMode === 'trending'
                ? 'bg-[#222222] border border-[#333333] text-white'
                : 'text-[#888888] hover:text-white'
            }`}
          >
            <TrendingUp className="h-3.5 w-3.5 text-[#f97316] shrink-0" />
            <span>Trending 24h</span>
            <span className="text-[10px] text-[#777777] tabular-nums">
              {trendingPastes24h.length}
            </span>
          </button>
          {currentUser && (
            <button
              type="button"
              aria-pressed={effectiveFeedMode === 'following'}
              onClick={() => {
                setFeedMode('following');
                setCurrentPage(1);
              }}
              className={`flex-1 sm:flex-none justify-center min-h-[40px] sm:min-h-[28px] px-2.5 sm:px-3 rounded-[4px] font-medium inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors ${
                effectiveFeedMode === 'following'
                  ? 'bg-[#222222] border border-[#333333] text-white'
                  : 'text-[#888888] hover:text-white'
              }`}
            >
              <Users className="h-3.5 w-3.5 text-[#00aaff] shrink-0" />
              <span>Following</span>
            </button>
          )}
        </div>

        {popularTags.length > 0 && (
          <div className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-xs">
            <span className="text-[11px] font-medium text-[#666666]">Popular:</span>
            {popularTags.map(({ tag, count }) => {
              const isActive = Boolean(activeTag && activeTag.toLowerCase() === tag.toLowerCase());
              return (
                <button
                  key={tag}
                  type="button"
                  aria-pressed={isActive}
                  onClick={() => {
                    if (isActive) {
                      onClearTag?.();
                    } else {
                      onSelectTag?.(tag);
                    }
                    setCurrentPage(1);
                  }}
                  className={`inline-flex items-center gap-1 min-h-[36px] sm:min-h-[24px] px-2 sm:px-1 transition-colors cursor-pointer tabular-nums ${
                    isActive
                      ? 'text-[#00aaff] font-semibold underline underline-offset-4'
                      : 'text-[#aaaaaa] hover:text-[#00aaff]'
                  }`}
                >
                  <span>#{tag}</span>
                  <span className="text-[10px] text-[#666666]">{count}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Trending Last 24h Highlight Strip */}
      {effectiveFeedMode === 'all' &&
        !searchQuery.trim() &&
        !activeTag &&
        safePage === 1 &&
        trendingPastes24h.length > 0 && (
          <div className="mt-7">
            <div className="mb-2 flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-white tracking-wide inline-flex items-center gap-1.5">
                <TrendingUp className="h-4 w-4 text-[#f97316]" />
                <span>Trending Last 24h</span>
              </h2>
              {trendingPastes24h.length > 3 && (
                <button
                  type="button"
                  onClick={() => {
                    setFeedMode('trending');
                    setCurrentPage(1);
                  }}
                  className="text-xs text-[#00aaff] hover:underline cursor-pointer"
                >
                  View all ({trendingPastes24h.length})
                </button>
              )}
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
              {trendingPastes24h.slice(0, 3).map((tp) => (
                <button
                  key={tp.id}
                  type="button"
                  onClick={() => onSelectPaste(tp)}
                  className="text-left border border-[#222222] bg-[#0c0c0c] hover:bg-[#151515] px-3.5 py-2.5 transition-colors cursor-pointer space-y-1"
                >
                  <div className="text-xs font-semibold text-white truncate">
                    {tp.title}
                  </div>
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-[#888888] tabular-nums">
                    <span className="truncate max-w-[110px]">
                      {tp.author !== 'Anonymous'
                        ? renderUserBadge(tp.author, tp.authorRank, tp.authorColor)
                        : tp.author}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{formatViewCount(tp.views)} views</span>
                    {(tp.upvotesCount || 0) > 0 && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-0.5 text-[#00aaff]">
                          <ArrowBigUp className="h-3.5 w-3.5" />
                          {tp.upvotesCount}
                        </span>
                      </>
                    )}
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}

      {/* Pinned Pastes Section */}
      {pinnedPastes.length > 0 && (
        <div className="mt-8">
          <h2 className="text-base font-bold text-white mb-2 tracking-wide">
            Pinned Pastes
          </h2>

          {/* Mobile Stacked Card List */}
          <div className="md:hidden overflow-hidden border border-[#222222] divide-y divide-[#1e1e1e] bg-[#0c0c0c]">
            {pinnedPastes.map((paste, index) => (
              <motion.div
                key={paste.id}
                role="button"
                tabIndex={0}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                whileTap={{ scale: 0.99 }}
                transition={{
                  duration: 0.18,
                  delay: Math.min(index * 0.025, 0.18),
                  ease: EASE_OUT,
                }}
                onClick={() => onSelectPaste(paste)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelectPaste(paste);
                  }
                }}
                className={`w-full text-left px-3.5 py-3 min-h-[60px] transition-colors cursor-pointer ${getPinnedRowStyle(
                  paste.pinColor
                )}`}
              >
                <div className="text-sm font-semibold text-white truncate">
                  {paste.title}
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#aaaaaa] tabular-nums">
                  {paste.author !== 'Anonymous' ? (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectUser(paste.author);
                      }}
                      className="cursor-pointer hover:underline"
                    >
                      {renderUserBadge(paste.author, paste.authorRank, paste.authorColor)}
                    </button>
                  ) : (
                    <span>{paste.author}</span>
                  )}
                  <span aria-hidden="true">·</span>
                  <span>{formatViewCount(paste.views)} views</span>
                  <span aria-hidden="true">·</span>
                  <span>{paste.commentsCount} comments</span>
                  <span aria-hidden="true">·</span>
                  <span className="text-[#999999]">{paste.addedDate}</span>
                </div>
                {paste.tags && paste.tags.length > 0 && (
                  <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1">
                    {paste.tags.slice(0, 3).map((tag) => (
                      <button
                        key={tag}
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectTag?.(tag);
                          setCurrentPage(1);
                        }}
                        className="text-[11px] text-[#00aaff] hover:underline cursor-pointer"
                      >
                        #{tag}
                      </button>
                    ))}
                  </div>
                )}
              </motion.div>
            ))}
          </div>

          {/* Desktop Table View */}
          <div className="hidden md:block overflow-hidden border border-[#222222] bg-[#0c0c0c]">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#121212] border-b border-[#222222] text-[#999999] font-medium text-[11px]">
                <tr>
                  <th className="py-2.5 px-3">Title</th>
                  <th className="py-2.5 px-3 text-center w-24">Comments</th>
                  <th className="py-2.5 px-3 text-center w-24">Views</th>
                  <th className="py-2.5 px-3 w-44">Author</th>
                  <th className="py-2.5 px-3 text-right w-32">Added</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1e1e1e]">
                {pinnedPastes.map((paste, index) => (
                  <motion.tr
                    key={paste.id}
                    initial={{ opacity: 0, y: 5 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{
                      duration: 0.18,
                      delay: Math.min(index * 0.025, 0.18),
                      ease: EASE_OUT,
                    }}
                    onClick={() => onSelectPaste(paste)}
                    className={`cursor-pointer transition-colors ${getPinnedRowStyle(
                      paste.pinColor
                    )}`}
                  >
                    <td className="py-2.5 px-3 font-semibold text-white hover:underline truncate max-w-xs">
                      <span className="inline-flex items-center gap-1.5 max-w-full align-middle">
                        <span className="truncate">{paste.title}</span>
                        {paste.tags && paste.tags.length > 0 && (
                          <span className="hidden lg:inline-flex items-center gap-1.5 ml-1 text-[11px] font-normal text-[#bbbbbb] shrink-0">
                            {paste.tags.slice(0, 2).map((tag) => (
                              <button
                                key={tag}
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onSelectTag?.(tag);
                                  setCurrentPage(1);
                                }}
                                className="hover:text-[#00aaff] cursor-pointer"
                              >
                                #{tag}
                              </button>
                            ))}
                          </span>
                        )}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-center text-[#aaaaaa] tabular-nums">
                      {paste.commentsCount}
                    </td>
                    <td className="py-2.5 px-3 text-center text-[#aaaaaa] tabular-nums">
                      {formatViewCount(paste.views)}
                    </td>
                    <td className="py-2.5 px-3 text-xs">
                      {paste.author !== 'Anonymous' ? (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onSelectUser(paste.author);
                          }}
                          className="cursor-pointer hover:underline text-left"
                        >
                          {renderUserBadge(paste.author, paste.authorRank, paste.authorColor)}
                        </button>
                      ) : (
                        <span className="text-[#aaaaaa]">{paste.author}</span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-right text-[#888888] whitespace-nowrap tabular-nums">
                      {paste.addedDate}
                    </td>
                  </motion.tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Regular Pastes Section */}
      <div className="mt-6">
        {regularPastes.length === 0 ? (
          pinnedPastes.length === 0 && (
            <div className="border border-[#222222] bg-[#0c0c0c] px-4 py-10 text-center text-xs text-[#777777]">
              {searchQuery.trim()
                ? 'No pastes match your search.'
                : effectiveFeedMode === 'following'
                  ? followingSet.size === 0
                    ? 'You are not following any authors yet. Open a user profile and click Follow.'
                    : 'No public pastes from the authors you follow yet.'
                  : effectiveFeedMode === 'trending'
                    ? 'No public pastes created in the last 24 hours yet.'
                    : 'No pastes published yet. Click Add Paste to publish the first one.'}
            </div>
          )
        ) : (
          <>
            {/* Mobile Stacked Card List */}
            <div className="md:hidden overflow-hidden border border-[#222222] divide-y divide-[#181818] bg-[#0c0c0c]">
              {pagedRegularPastes.map((paste, index) => (
                <motion.div
                  key={paste.id}
                  role="button"
                  tabIndex={0}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  whileTap={{ scale: 0.99 }}
                  transition={{
                    duration: 0.18,
                    delay: Math.min(index * 0.025, 0.18),
                    ease: EASE_OUT,
                  }}
                  onClick={() => onSelectPaste(paste)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onSelectPaste(paste);
                    }
                  }}
                  className="w-full text-left px-3.5 py-3 min-h-[60px] hover:bg-[#161616] active:bg-[#1e1e1e] transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-1.5 text-sm font-medium text-white truncate">
                    {paste.hasPassword && (
                      <Lock className="h-3.5 w-3.5 shrink-0 text-[#888888]" aria-label="Password protected" />
                    )}
                    {paste.burnAfterReading && (
                      <Flame className="h-3.5 w-3.5 shrink-0 text-[#f97316]" aria-label="Burn after reading" />
                    )}
                    <span className="truncate">{paste.title}</span>
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#888888] tabular-nums">
                    {paste.author !== 'Anonymous' ? (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectUser(paste.author);
                        }}
                        className="cursor-pointer hover:underline"
                      >
                        {renderUserBadge(paste.author, paste.authorRank, paste.authorColor)}
                      </button>
                    ) : (
                      <span>{paste.author}</span>
                    )}
                    <span aria-hidden="true">·</span>
                    <span>{formatViewCount(paste.views)} views</span>
                    {(paste.upvotesCount || 0) > 0 && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-0.5 text-[#00aaff]">
                          <ArrowBigUp className="h-3.5 w-3.5" />
                          {paste.upvotesCount}
                        </span>
                      </>
                    )}
                    <span aria-hidden="true">·</span>
                    <span>{paste.commentsCount} comments</span>
                    <span aria-hidden="true">·</span>
                    <span>{paste.addedDate}</span>
                    {paste.lastBumpedAt && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-[#eab308]">Bumped</span>
                      </>
                    )}
                  </div>
                  {paste.tags && paste.tags.length > 0 && (
                    <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1">
                      {paste.tags.slice(0, 3).map((tag) => (
                        <button
                          key={tag}
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onSelectTag?.(tag);
                            setCurrentPage(1);
                          }}
                          className="text-[11px] text-[#00aaff] hover:underline cursor-pointer"
                        >
                          #{tag}
                        </button>
                      ))}
                    </div>
                  )}
                </motion.div>
              ))}
            </div>

            {/* Desktop Table View */}
            <div className="hidden md:block overflow-hidden border border-[#222222] bg-[#0c0c0c]">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#121212] border-b border-[#222222] text-[#999999] font-medium text-[11px]">
                  <tr>
                    <th className="py-2.5 px-3">Title</th>
                    <th className="py-2.5 px-3 text-center w-24">Comments</th>
                    <th className="py-2.5 px-3 text-center w-24">Views</th>
                    <th className="py-2.5 px-3 w-44">Author</th>
                    <th className="py-2.5 px-3 text-right w-32">Added</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#181818]">
                  {pagedRegularPastes.map((paste, index) => (
                    <motion.tr
                      key={paste.id}
                      initial={{ opacity: 0, y: 5 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{
                        duration: 0.18,
                        delay: Math.min(index * 0.025, 0.18),
                        ease: EASE_OUT,
                      }}
                      onClick={() => onSelectPaste(paste)}
                      className="cursor-pointer hover:bg-[#161616] transition-colors"
                    >
                      <td className="py-2.5 px-3 font-medium text-white hover:underline truncate max-w-xs">
                        <span className="inline-flex items-center gap-1.5 max-w-full align-middle">
                          {paste.hasPassword && (
                            <Lock className="h-3 w-3 shrink-0 text-[#888888]" aria-label="Password protected" />
                          )}
                          {paste.burnAfterReading && (
                            <Flame className="h-3 w-3 shrink-0 text-[#f97316]" aria-label="Burn after reading" />
                          )}
                          <span className="truncate">{paste.title}</span>
                          {paste.lastBumpedAt && (
                            <span className="text-[10px] font-normal text-[#eab308] shrink-0">
                              Bumped
                            </span>
                          )}
                          {paste.tags && paste.tags.length > 0 && (
                            <span className="hidden lg:inline-flex items-center gap-1.5 ml-1 text-[11px] font-normal text-[#777777] shrink-0">
                              {paste.tags.slice(0, 2).map((tag) => (
                                <button
                                  key={tag}
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onSelectTag?.(tag);
                                    setCurrentPage(1);
                                  }}
                                  className="hover:text-[#00aaff] cursor-pointer"
                                >
                                  #{tag}
                                </button>
                              ))}
                            </span>
                          )}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-center text-[#888888] tabular-nums">
                        {paste.commentsCount}
                      </td>
                      <td className="py-2.5 px-3 text-center text-[#888888] tabular-nums">
                        <span className="inline-flex items-center justify-center gap-1.5">
                          <span>{formatViewCount(paste.views)}</span>
                          {(paste.upvotesCount || 0) > 0 && (
                            <span
                              className="inline-flex items-center text-[11px] text-[#00aaff]"
                              title={`${paste.upvotesCount} upvotes`}
                            >
                              <ArrowBigUp className="h-3.5 w-3.5" />
                              {paste.upvotesCount}
                            </span>
                          )}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-xs">
                        {paste.author !== 'Anonymous' ? (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onSelectUser(paste.author);
                            }}
                            className="cursor-pointer hover:underline text-left"
                          >
                            {renderUserBadge(paste.author, paste.authorRank, paste.authorColor)}
                          </button>
                        ) : (
                          <span className="text-[#888888]">{paste.author}</span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-right text-[#888888] whitespace-nowrap tabular-nums">
                        {paste.addedDate}
                      </td>
                    </motion.tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
