import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowLeft, Check, Copy, Search } from 'lucide-react';
import { PasteItem, UserProfile, UserRank } from '../types';
import { INITIAL_USERS } from '../utils/initialData';
import { getRankColor, renderUserBadge } from '../utils/ranks';

const EASE_OUT = [0.16, 1, 0.3, 1] as const;

interface ProfileViewProps {
  username: string;
  pastes: PasteItem[];
  registeredUsers?: UserProfile[];
  currentUser?: { username: string; rank?: UserRank } | null;
  bios: Record<string, string>;
  onSaveBio: (username: string, bio: string) => void;
  onSelectPaste: (paste: PasteItem) => void;
  onBack: () => void;
  onViewAllUsers: () => void;
  onCreatePaste: () => void;
}

function getAllDirectoryUsers(): UserProfile[] {
  return Object.values(INITIAL_USERS).flat();
}

function formatViewCount(count: number): string {
  if (count >= 1000) {
    return `${(count / 1000).toFixed(1)}K`;
  }
  return count.toLocaleString();
}

function generateStableId(username: string): number {
  let hash = 0;
  const lower = username.toLowerCase();
  for (let i = 0; i < lower.length; i++) {
    hash = (hash * 31 + lower.charCodeAt(i)) % 900000;
  }
  return 100000 + Math.abs(hash);
}

const DEFAULT_BIOS: Record<string, string> = {
  jacked: 'Site administrator and archive maintainer.',
  Inspector: 'Site administrator overseeing moderation and removals.',
  support: 'Community support manager and pinned announcements.',
  ceo: 'Operations manager.',
  hell: 'Moderator handling spam cleanup and archive audits.',
  Sitri: 'Community moderator.',
  nenavidet: 'Council member and script contributor.',
  cherrys: 'Council member.',
  ca: 'Archive contributor.',
  twink: 'Long-time contributor.',
};

export const ProfileView: React.FC<ProfileViewProps> = ({
  username,
  pastes,
  registeredUsers = [],
  currentUser,
  bios,
  onSaveBio,
  onSelectPaste,
  onBack,
  onViewAllUsers,
  onCreatePaste,
}) => {
  const [activeTab, setActiveTab] = useState<'pastes' | 'about'>('pastes');
  const [searchQuery, setSearchQuery] = useState('');
  const [copiedLink, setCopiedLink] = useState(false);
  const [isEditingBio, setIsEditingBio] = useState(false);
  const [bioDraft, setBioDraft] = useState('');

  const isOwnProfile = Boolean(
    currentUser && currentUser.username.toLowerCase() === username.toLowerCase()
  );

  const userPastes = useMemo(() => {
    const target = username.toLowerCase();
    return pastes
      .filter((p) => p.author.toLowerCase() === target)
      .sort(
        (a, b) =>
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
  }, [pastes, username]);

  const liveCommentsCount = useMemo(() => {
    const target = username.toLowerCase();
    return pastes.reduce(
      (sum, p) =>
        sum + (p.comments ?? []).filter((c) => c.author.toLowerCase() === target).length,
      0
    );
  }, [pastes, username]);

  const profile = useMemo(() => {
    const directoryMatch = getAllDirectoryUsers().find(
      (u) => u.username.toLowerCase() === username.toLowerCase()
    );
    const registeredMatch = registeredUsers.find(
      (u) => u.username.toLowerCase() === username.toLowerCase()
    );

    const earliestPaste =
      userPastes.length > 0 ? userPastes[userPastes.length - 1] : null;
    const rankFromPaste = userPastes.find((p) => p.authorRank)?.authorRank;

    const resolvedRank: UserRank =
      (isOwnProfile && currentUser?.rank ? currentUser.rank : undefined) ||
      registeredMatch?.rank ||
      directoryMatch?.rank ||
      rankFromPaste ||
      'Member';

    const joinedDate =
      directoryMatch?.joinedDate ||
      registeredMatch?.joinedDate ||
      earliestPaste?.addedDate ||
      new Date().toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      });

    return {
      id: directoryMatch?.id ?? registeredMatch?.id ?? generateStableId(username),
      username: directoryMatch?.username || registeredMatch?.username || username,
      rank: resolvedRank,
      commentsCount: (directoryMatch?.commentsCount ?? 0) + liveCommentsCount,
      joinedDate,
      isDirectoryUser: Boolean(directoryMatch),
    };
  }, [username, userPastes, registeredUsers, isOwnProfile, currentUser, liveCommentsCount]);

  const filteredPastes = useMemo(() => {
    if (!searchQuery.trim()) return userPastes;
    const q = searchQuery.toLowerCase().trim();
    return userPastes.filter(
      (p) =>
        p.title.toLowerCase().includes(q) ||
        p.content.toLowerCase().includes(q)
    );
  }, [userPastes, searchQuery]);

  const totalViews = useMemo(
    () => userPastes.reduce((sum, p) => sum + (p.views || 0), 0),
    [userPastes]
  );

  const pinnedCount = useMemo(
    () => userPastes.filter((p) => p.isPinned).length,
    [userPastes]
  );

  const currentBio =
    bios[profile.username.toLowerCase()] ??
    DEFAULT_BIOS[profile.username] ??
    '';

  const rankColor = getRankColor(profile.rank);

  const getPinnedRowStyle = (color?: string) => {
    switch (color) {
      case 'orange':
        return 'bg-[#431407]/80 hover:bg-[#431407] active:bg-[#521a09]';
      case 'blue':
        return 'bg-[#1e3a5f]/80 hover:bg-[#1e3a5f] active:bg-[#244672]';
      case 'purple':
        return 'bg-[#3b0764]/70 hover:bg-[#3b0764] active:bg-[#470a78]';
      case 'gold':
        return 'bg-[#422006]/75 hover:bg-[#422006] active:bg-[#522908]';
      case 'red':
        return 'bg-[#450a0a]/80 hover:bg-[#450a0a] active:bg-[#560d0d]';
      default:
        return 'bg-[#0c0c0c] hover:bg-[#161616] active:bg-[#1e1e1e]';
    }
  };

  const handleCopyProfileLink = async () => {
    try {
      const url = new URL(window.location.href);
      url.searchParams.delete('id');
      url.searchParams.set('user', profile.username);
      await navigator.clipboard.writeText(url.toString());
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      // ignore
    }
  };

  const handleStartEditBio = () => {
    setBioDraft(currentBio);
    setIsEditingBio(true);
  };

  const handleSaveBio = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveBio(profile.username, bioDraft.trim());
    setIsEditingBio(false);
  };

  return (
    <div className="mx-auto max-w-5xl px-4 py-6 sm:py-8 sm:px-6 text-[#cccccc]">
      {/* Top Action Row */}
      <div className="mb-5 flex items-center justify-between gap-3">
        <motion.button
          type="button"
          whileTap={{ scale: 0.96 }}
          transition={{ duration: 0.12 }}
          onClick={onBack}
          className="min-h-[40px] sm:min-h-[34px] inline-flex items-center gap-1.5 rounded px-2 -ml-2 text-xs text-[#aaaaaa] hover:text-white hover:bg-[#141414] cursor-pointer whitespace-nowrap"
        >
          <ArrowLeft className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
          <span>Back</span>
        </motion.button>

        <motion.button
          type="button"
          whileTap={{ scale: 0.96 }}
          transition={{ duration: 0.12 }}
          onClick={handleCopyProfileLink}
          className="min-h-[40px] sm:min-h-[34px] inline-flex items-center gap-1.5 rounded border border-[#2b2b2b] bg-[#141414] hover:bg-[#1e1e1e] active:bg-[#262626] px-3 text-xs text-[#e5e5e5] cursor-pointer whitespace-nowrap"
        >
          <AnimatePresence mode="wait" initial={false}>
            {copiedLink ? (
              <motion.span
                key="check"
                initial={{ opacity: 0, scale: 0.6 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.6 }}
                transition={{ duration: 0.12 }}
                className="inline-flex"
              >
                <Check className="h-3.5 w-3.5 text-green-400" />
              </motion.span>
            ) : (
              <motion.span
                key="copy"
                initial={{ opacity: 0, scale: 0.6 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.6 }}
                transition={{ duration: 0.12 }}
                className="inline-flex"
              >
                <Copy className="h-3.5 w-3.5" />
              </motion.span>
            )}
          </AnimatePresence>
          <span>{copiedLink ? 'Link Copied' : 'Share Profile'}</span>
        </motion.button>
      </div>

      {/* Profile Header */}
      <motion.section
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.22, ease: EASE_OUT }}
        className="border border-[#222222] bg-[#0c0c0c] p-4 sm:p-6"
      >
        <div className="flex flex-col sm:flex-row sm:items-start gap-4">
          {/* Initial Monogram */}
          <motion.div
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.2, delay: 0.04, ease: EASE_OUT }}
            className="flex h-16 w-16 shrink-0 items-center justify-center rounded border bg-[#141414] font-mono text-2xl font-bold uppercase select-none"
            style={{
              borderColor: `${rankColor}66`,
              color: rankColor,
            }}
            aria-hidden="true"
          >
            {profile.username.slice(0, 1)}
          </motion.div>

          <div className="min-w-0 flex-1">
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight break-words">
              {renderUserBadge(profile.username, profile.rank)}
            </h1>

            {/* Unboxed Metadata */}
            <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#888888] tabular-nums">
              <span className="font-mono">ID {profile.id}</span>
              <span aria-hidden="true">·</span>
              <span>Joined {profile.joinedDate}</span>
              {isOwnProfile && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-[#cccccc]">Your profile</span>
                </>
              )}
            </div>

            {/* Bio / Editable Bio */}
            <div className="mt-4">
              <AnimatePresence mode="wait" initial={false}>
                {isEditingBio ? (
                  <motion.form
                    key="bio-edit"
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    transition={{ duration: 0.14, ease: EASE_OUT }}
                    onSubmit={handleSaveBio}
                    className="space-y-2.5 max-w-xl"
                  >
                    <textarea
                      value={bioDraft}
                      onChange={(e) => setBioDraft(e.target.value)}
                      maxLength={240}
                      rows={3}
                      placeholder="Write a short bio..."
                      className="w-full rounded border border-[#333333] bg-[#141414] px-3 py-2 text-base sm:text-xs text-white placeholder:text-[#666666] focus:border-[#555555] focus:outline-none resize-none"
                    />
                    <div className="flex items-center gap-2">
                      <motion.button
                        type="submit"
                        whileTap={{ scale: 0.96 }}
                        transition={{ duration: 0.1 }}
                        className="min-h-[40px] sm:min-h-[32px] rounded border border-[#3a3a3a] bg-[#222222] hover:bg-[#2c2c2c] px-4 text-xs font-semibold text-white cursor-pointer"
                      >
                        Save Bio
                      </motion.button>
                      <button
                        type="button"
                        onClick={() => setIsEditingBio(false)}
                        className="min-h-[40px] sm:min-h-[32px] px-3 text-xs text-[#888888] hover:text-white cursor-pointer"
                      >
                        Cancel
                      </button>
                      <span className="ml-auto text-[11px] text-[#666666] tabular-nums">
                        {bioDraft.length}/240
                      </span>
                    </div>
                  </motion.form>
                ) : (
                  <motion.div
                    key="bio-view"
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    transition={{ duration: 0.14, ease: EASE_OUT }}
                    className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2"
                  >
                    <p className="text-sm sm:text-xs leading-relaxed text-[#bbbbbb] max-w-2xl">
                      {currentBio || 'No bio added yet.'}
                    </p>
                    {isOwnProfile && (
                      <button
                        type="button"
                        onClick={handleStartEditBio}
                        className="self-start min-h-[36px] sm:min-h-[28px] text-xs text-[#00aaff] hover:underline cursor-pointer whitespace-nowrap shrink-0"
                      >
                        Edit bio
                      </button>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </div>

        {/* Tabular Stats Strip */}
        <div className="mt-6 grid grid-cols-2 sm:grid-cols-4 border-t border-[#1e1e1e] pt-4 gap-4 tabular-nums">
          <div>
            <div className="text-lg sm:text-xl font-bold text-white">
              {userPastes.length}
            </div>
            <div className="text-xs text-[#888888]">Pastes</div>
          </div>
          <div>
            <div className="text-lg sm:text-xl font-bold text-white">
              {formatViewCount(totalViews)}
            </div>
            <div className="text-xs text-[#888888]">Total views</div>
          </div>
          <div>
            <div className="text-lg sm:text-xl font-bold text-white">
              {profile.commentsCount}
            </div>
            <div className="text-xs text-[#888888]">Comments</div>
          </div>
          <div>
            <div className="text-lg sm:text-xl font-bold text-white">
              {pinnedCount}
            </div>
            <div className="text-xs text-[#888888]">Pinned</div>
          </div>
        </div>
      </motion.section>

      {/* Tabs + Optional Filter */}
      <div className="mt-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="inline-flex rounded border border-[#222222] bg-[#0c0c0c] p-1 self-start">
          <button
            type="button"
            onClick={() => setActiveTab('pastes')}
            className={`relative min-h-[40px] sm:min-h-[32px] px-4 rounded text-xs font-medium transition-colors cursor-pointer whitespace-nowrap tabular-nums ${
              activeTab === 'pastes'
                ? 'text-white'
                : 'text-[#888888] hover:text-white'
            }`}
          >
            {activeTab === 'pastes' && (
              <motion.span
                layoutId="profile-tab-indicator"
                transition={{ duration: 0.18, ease: EASE_OUT }}
                className="absolute inset-0 rounded bg-[#222222]"
              />
            )}
            <span className="relative z-10">Pastes ({userPastes.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('about')}
            className={`relative min-h-[40px] sm:min-h-[32px] px-4 rounded text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
              activeTab === 'about'
                ? 'text-white'
                : 'text-[#888888] hover:text-white'
            }`}
          >
            {activeTab === 'about' && (
              <motion.span
                layoutId="profile-tab-indicator"
                transition={{ duration: 0.18, ease: EASE_OUT }}
                className="absolute inset-0 rounded bg-[#222222]"
              />
            )}
            <span className="relative z-10">About</span>
          </button>
        </div>

        {activeTab === 'pastes' && userPastes.length > 0 && (
          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#666666]" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={`Search ${profile.username}'s pastes...`}
              className="w-full min-h-[44px] sm:min-h-[36px] rounded border border-[#333333] bg-[#141414] pl-9 pr-3 py-1.5 text-base sm:text-xs text-white placeholder:text-[#666666] focus:border-[#555555] focus:outline-none"
            />
          </div>
        )}
      </div>

      {/* Tab Content */}
      <AnimatePresence mode="wait" initial={false}>
        {activeTab === 'pastes' ? (
          <motion.div
            key="tab-pastes"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.16, ease: EASE_OUT }}
            className="mt-4"
          >
            {filteredPastes.length === 0 ? (
              <div className="border border-[#222222] bg-[#0c0c0c] px-4 py-10 text-center">
                <p className="text-xs text-[#888888]">
                  {searchQuery
                    ? `No pastes by ${profile.username} match "${searchQuery}".`
                    : `${profile.username} hasn't published any pastes yet.`}
                </p>
                {isOwnProfile && !searchQuery && (
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.96 }}
                    transition={{ duration: 0.1 }}
                    onClick={onCreatePaste}
                    className="mt-4 min-h-[44px] sm:min-h-[36px] rounded border border-[#3a3a3a] bg-[#222222] hover:bg-[#2c2c2c] px-4 text-xs font-medium text-white cursor-pointer"
                  >
                    Create your first paste
                  </motion.button>
                )}
              </div>
            ) : (
              <>
                {/* Mobile Stacked Cards */}
                <div className="md:hidden overflow-hidden border border-[#222222] divide-y divide-[#181818] bg-[#0c0c0c]">
                  {filteredPastes.map((paste, index) => (
                    <motion.button
                      key={paste.id}
                      type="button"
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      whileTap={{ scale: 0.99 }}
                      transition={{
                        duration: 0.18,
                        delay: Math.min(index * 0.025, 0.18),
                        ease: EASE_OUT,
                      }}
                      onClick={() => onSelectPaste(paste)}
                      className={`w-full text-left px-3.5 py-3 min-h-[60px] transition-colors cursor-pointer ${
                        paste.isPinned
                          ? getPinnedRowStyle(paste.pinColor)
                          : 'hover:bg-[#161616] active:bg-[#1e1e1e]'
                      }`}
                    >
                      <div className="text-sm font-medium text-white truncate">
                        {paste.title}
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#888888] tabular-nums">
                        <span>{formatViewCount(paste.views)} views</span>
                        <span aria-hidden="true">·</span>
                        <span>{paste.commentsCount} comments</span>
                        <span aria-hidden="true">·</span>
                        <span>{paste.addedDate}</span>
                        {paste.isPinned && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-[#cccccc]">Pinned</span>
                          </>
                        )}
                      </div>
                    </motion.button>
                  ))}
                </div>

                {/* Desktop Table */}
                <div className="hidden md:block overflow-hidden border border-[#222222] bg-[#0c0c0c]">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#121212] border-b border-[#222222] text-[#999999] font-medium text-[11px]">
                      <tr>
                        <th className="py-2.5 px-3">Title</th>
                        <th className="py-2.5 px-3 text-center w-24">Comments</th>
                        <th className="py-2.5 px-3 text-center w-24">Views</th>
                        <th className="py-2.5 px-3 text-right w-36">Added</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#181818]">
                      {filteredPastes.map((paste, index) => (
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
                          className={`cursor-pointer transition-colors ${
                            paste.isPinned
                              ? getPinnedRowStyle(paste.pinColor)
                              : 'hover:bg-[#161616]'
                          }`}
                        >
                          <td className="py-2.5 px-3 font-medium text-white hover:underline truncate max-w-md">
                            {paste.title}
                          </td>
                          <td className="py-2.5 px-3 text-center text-[#aaaaaa] tabular-nums">
                            {paste.commentsCount}
                          </td>
                          <td className="py-2.5 px-3 text-center text-[#aaaaaa] tabular-nums">
                            {formatViewCount(paste.views)}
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
          </motion.div>
        ) : (
          <motion.div
            key="tab-about"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.16, ease: EASE_OUT }}
            className="mt-4 border border-[#222222] bg-[#0c0c0c] divide-y divide-[#181818] text-xs"
          >
            <div className="flex justify-between gap-4 px-4 py-3">
              <span className="text-[#888888]">Username</span>
              <span className="text-white font-medium truncate">{profile.username}</span>
            </div>
            <div className="flex justify-between gap-4 px-4 py-3">
              <span className="text-[#888888]">User ID</span>
              <span className="text-[#cccccc] font-mono tabular-nums">{profile.id}</span>
            </div>
            <div className="flex justify-between gap-4 px-4 py-3">
              <span className="text-[#888888]">Role</span>
              <span className="font-semibold" style={{ color: rankColor }}>
                {profile.rank}
              </span>
            </div>
            <div className="flex justify-between gap-4 px-4 py-3">
              <span className="text-[#888888]">Joined</span>
              <span className="text-[#cccccc] tabular-nums">{profile.joinedDate}</span>
            </div>
            <div className="flex justify-between gap-4 px-4 py-3">
              <span className="text-[#888888]">Published pastes</span>
              <span className="text-[#cccccc] tabular-nums">{userPastes.length}</span>
            </div>
            <div className="px-4 py-3 flex justify-end">
              <button
                type="button"
                onClick={onViewAllUsers}
                className="min-h-[36px] text-xs text-[#00aaff] hover:underline cursor-pointer"
              >
                Browse all users
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
