import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeft,
  Ban,
  Bookmark,
  Camera,
  Check,
  Copy,
  HardDrive,
  Lock,
  Search,
  Settings,
  Trash2,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import { PasteItem, UserProfile, UserRank } from '../types';
import { getRankColor, isValidHexColor, renderUserBadge } from '../utils/ranks';
import { buildProfileUrl } from '../utils/routes';
import { renderSafeMarkdown } from '../utils/markdown';
import { UserAvatar } from './UserAvatar';

const EASE_OUT = [0.16, 1, 0.3, 1] as const;
const MAX_AVATAR_DATA_URL_LENGTH = 280000;
const ALLOWED_UPLOAD_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
]);

async function processAvatarFile(file: File): Promise<string> {
  if (!ALLOWED_UPLOAD_TYPES.has(file.type)) {
    throw new Error('Please pick a PNG, JPEG, WebP, or GIF image.');
  }

  // Preserve animation for small GIFs
  if (file.type === 'image/gif') {
    if (file.size > 200 * 1024) {
      throw new Error('GIF must be under 200 KB.');
    }
    return await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const result = typeof reader.result === 'string' ? reader.result : '';
        if (!result || result.length > MAX_AVATAR_DATA_URL_LENGTH) {
          reject(new Error('GIF is too large to save.'));
          return;
        }
        resolve(result);
      };
      reader.onerror = () => reject(new Error('Could not read image file.'));
      reader.readAsDataURL(file);
    });
  }

  // Resize & center-crop static images to a crisp 160x160 square
  if (file.size > 5 * 1024 * 1024) {
    throw new Error('Image must be under 5 MB.');
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not load image.'));
      el.src = objectUrl;
    });

    const size = 160;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas is unavailable in this browser.');

    const srcSize = Math.min(img.naturalWidth, img.naturalHeight);
    const sx = (img.naturalWidth - srcSize) / 2;
    const sy = (img.naturalHeight - srcSize) / 2;
    ctx.drawImage(img, sx, sy, srcSize, srcSize, 0, 0, size, size);

    let dataUrl = canvas.toDataURL('image/webp', 0.82);
    if (!dataUrl.startsWith('data:image/webp')) {
      dataUrl = canvas.toDataURL('image/jpeg', 0.82);
    }
    if (dataUrl.length > MAX_AVATAR_DATA_URL_LENGTH) {
      dataUrl = canvas.toDataURL('image/jpeg', 0.65);
    }
    if (dataUrl.length > MAX_AVATAR_DATA_URL_LENGTH) {
      throw new Error('Image could not be compressed enough to save.');
    }
    return dataUrl;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

interface ProfileViewProps {
  username: string;
  pastes: PasteItem[];
  bookmarkedPastes?: PasteItem[];
  users: UserProfile[];
  currentUser?: {
    username: string;
    rank?: UserRank;
    avatarUrl?: string;
    customColor?: string;
    isPrivate?: boolean;
    usernameChangesUsed?: number;
    lastUsernameChangeAt?: string;
  } | null;
  onSaveBio: (bio: string) => Promise<void>;
  onSaveAvatar: (avatarUrl: string) => Promise<void>;
  onSaveColor: (color: string) => Promise<void>;
  onSavePrivacy: (isPrivate: boolean) => Promise<void>;
  onChangeUsername: (newUsername: string) => Promise<void>;
  onChangePassword: (currentPassword: string, newPassword: string) => Promise<void>;
  onToggleFollow?: (username: string) => Promise<void>;
  onOpenLogin?: (mode?: 'login' | 'register') => void;
  onSelectUser?: (username: string) => void;
  onSelectPaste: (paste: PasteItem) => void;
  onBack: () => void;
  onViewAllUsers: () => void;
  onCreatePaste: () => void;
  onOpenCloudStorage?: () => void;
}

const CUSTOM_COLOR_RANKS = new Set<UserRank>([
  'Rich',
  'Elite',
  'Council',
  'Mod',
  'Manager',
  'Admin',
]);
const PRIVATE_PROFILE_RANKS = new Set<UserRank>([
  'Elite',
  'Council',
  'Mod',
  'Manager',
  'Admin',
]);
const COLOR_PRESETS = [
  '#a78bfa',
  '#38bdf8',
  '#34d399',
  '#fbbf24',
  '#fb7185',
  '#f472b6',
  '#22d3ee',
  '#f97316',
];

function getUsernameRuleHint(
  rank: UserRank,
  changesUsed: number,
  lastChangeAt?: string
): string {
  if (rank === 'Admin' || rank === 'Manager' || rank === 'Mod' || rank === 'Elite') {
    return 'Unlimited username changes with your rank.';
  }
  const rankLimit = rank === 'Rich' ? 3 : rank === 'Criminal' ? 2 : rank === 'VIP' ? 1 : 0;
  if (rankLimit > 0) {
    const left = Math.max(0, rankLimit - changesUsed);
    return `${rank} perk: ${left} of ${rankLimit} change${rankLimit === 1 ? '' : 's'} remaining.`;
  }
  if (lastChangeAt) {
    const nextAllowed = new Date(lastChangeAt).getTime() + 30 * 24 * 60 * 60 * 1000;
    const daysLeft = Math.ceil((nextAllowed - Date.now()) / (24 * 60 * 60 * 1000));
    if (daysLeft > 0) {
      return `Cooldown active: next change in ${daysLeft} day${daysLeft === 1 ? '' : 's'}.`;
    }
  }
  return 'Members can change username once every 30 days.';
}

function formatViewCount(count: number): string {
  if (count >= 1000) {
    return `${(count / 1000).toFixed(1)}K`;
  }
  return count.toLocaleString();
}

export const ProfileView: React.FC<ProfileViewProps> = ({
  username,
  pastes,
  bookmarkedPastes = [],
  users,
  currentUser,
  onSaveBio,
  onSaveAvatar,
  onSaveColor,
  onSavePrivacy,
  onChangeUsername,
  onChangePassword,
  onToggleFollow,
  onOpenLogin,
  onSelectUser,
  onSelectPaste,
  onBack,
  onViewAllUsers,
  onCreatePaste,
  onOpenCloudStorage,
}) => {
  const [activeTab, setActiveTab] = useState<'pastes' | 'saved' | 'about'>('pastes');
  const [visibilityFilter, setVisibilityFilter] = useState<'all' | 'public' | 'unlisted' | 'private'>('all');
  const [isTogglingFollow, setIsTogglingFollow] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [copiedLink, setCopiedLink] = useState(false);
  const [isEditingBio, setIsEditingBio] = useState(false);
  const [bioDraft, setBioDraft] = useState('');
  const [isSavingBio, setIsSavingBio] = useState(false);
  const [isUpdatingAvatar, setIsUpdatingAvatar] = useState(false);
  const [avatarError, setAvatarError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [showSettings, setShowSettings] = useState(false);
  const [newUsername, setNewUsername] = useState('');
  const [usernameError, setUsernameError] = useState<string | null>(null);
  const [isSavingUsername, setIsSavingUsername] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [isSavingPassword, setIsSavingPassword] = useState(false);
  const [colorDraft, setColorDraft] = useState(currentUser?.customColor || '#a78bfa');
  const [colorError, setColorError] = useState<string | null>(null);
  const [isSavingColor, setIsSavingColor] = useState(false);
  const [isSavingPrivacy, setIsSavingPrivacy] = useState(false);

  const isOwnProfile = Boolean(
    currentUser && currentUser.username.toLowerCase() === username.toLowerCase()
  );
  const isViewerStaff =
    currentUser?.rank === 'Admin' ||
    currentUser?.rank === 'Manager' ||
    currentUser?.rank === 'Mod';

  useEffect(() => {
    setActiveTab('pastes');
    setVisibilityFilter('all');
    setSearchQuery('');
  }, [username]);

  const userPastes = useMemo(() => {
    const target = username.toLowerCase();
    return pastes
      .filter((p) => p.author.toLowerCase() === target)
      .sort(
        (a, b) =>
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
  }, [pastes, username]);

  const matchedUser = useMemo(
    () => users.find((u) => u.username.toLowerCase() === username.toLowerCase()) ?? null,
    [users, username]
  );

  const profile = useMemo(() => {
    if (!matchedUser && userPastes.length === 0) return null;
    const rankFromPaste = userPastes.find((p) => p.authorRank)?.authorRank;
    const resolvedRank: UserRank =
      matchedUser?.rank ||
      (isOwnProfile && currentUser?.rank ? currentUser.rank : undefined) ||
      rankFromPaste ||
      'Member';

    return {
      id: matchedUser?.id ?? null,
      username: matchedUser?.username || userPastes[0]?.author || username,
      rank: resolvedRank,
      commentsCount: matchedUser?.commentsCount ?? 0,
      joinedDate:
        matchedUser?.joinedDate ||
        userPastes[userPastes.length - 1]?.addedDate ||
        'Unknown',
      bio: matchedUser?.bio || '',
      avatarUrl:
        matchedUser?.avatarUrl ??
        (isOwnProfile ? currentUser?.avatarUrl : '') ??
        '',
      customColor:
        matchedUser?.customColor ??
        (isOwnProfile ? currentUser?.customColor : undefined),
      isPrivate: Boolean(
        matchedUser?.isPrivate ?? (isOwnProfile ? currentUser?.isPrivate : false)
      ),
      isBanned: Boolean(matchedUser?.isBanned),
      banReason: matchedUser?.isBanned ? matchedUser.banReason || '' : '',
      bannedAt: matchedUser?.isBanned ? matchedUser.bannedAt : undefined,
      followersCount: matchedUser?.followersCount ?? 0,
      followingCount: matchedUser?.followingCount ?? 0,
      isFollowing: Boolean(matchedUser?.isFollowing),
    };
  }, [matchedUser, userPastes, isOwnProfile, currentUser, username]);

  const visibilityCounts = useMemo(() => {
    let pub = 0;
    let unlisted = 0;
    let priv = 0;
    for (const p of userPastes) {
      const vis = p.visibility || 'public';
      if (vis === 'unlisted') unlisted += 1;
      else if (vis === 'private') priv += 1;
      else pub += 1;
    }
    return { all: userPastes.length, public: pub, unlisted, private: priv };
  }, [userPastes]);

  const filteredPastes = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return userPastes.filter((p) => {
      if (isOwnProfile && visibilityFilter !== 'all') {
        const vis = p.visibility || 'public';
        if (vis !== visibilityFilter) return false;
      }
      if (!q) return true;
      return p.title.toLowerCase().includes(q) || p.content.toLowerCase().includes(q);
    });
  }, [userPastes, searchQuery, isOwnProfile, visibilityFilter]);

  const filteredBookmarks = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    if (!q) return bookmarkedPastes;
    return bookmarkedPastes.filter(
      (p) =>
        p.title.toLowerCase().includes(q) ||
        p.author.toLowerCase().includes(q) ||
        p.content.toLowerCase().includes(q)
    );
  }, [bookmarkedPastes, searchQuery]);

  const totalViews = useMemo(
    () => userPastes.reduce((sum, p) => sum + (p.views || 0), 0),
    [userPastes]
  );

  const pinnedCount = useMemo(
    () => userPastes.filter((p) => p.isPinned).length,
    [userPastes]
  );

  const knownUsernames = useMemo(() => {
    const map = new Map<string, string>();
    for (const u of users) {
      map.set(u.username.toLowerCase(), u.username);
    }
    return map;
  }, [users]);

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

  if (!profile) {
    return (
      <div className="mx-auto max-w-md px-4 py-16 text-center text-[#cccccc]">
        <p className="text-sm font-semibold text-white mb-2">User not found</p>
        <p className="text-xs text-[#888888] mb-5">
          No account named &ldquo;{username}&rdquo; exists yet.
        </p>
        <button
          type="button"
          onClick={onViewAllUsers}
          className="min-h-[40px] rounded border border-[#3a3a3a] bg-[#222222] hover:bg-[#2c2c2c] px-4 text-xs font-medium text-white cursor-pointer"
        >
          Browse Users
        </button>
      </div>
    );
  }

  const rankColor = getRankColor(profile.rank);

  const handleCopyProfileLink = async () => {
    try {
      await navigator.clipboard.writeText(buildProfileUrl(profile.username));
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      // ignore
    }
  };

  const handleFollowClick = async () => {
    if (!currentUser) {
      onOpenLogin?.('login');
      return;
    }
    if (!onToggleFollow || isTogglingFollow) return;
    setIsTogglingFollow(true);
    try {
      await onToggleFollow(profile.username);
    } finally {
      setIsTogglingFollow(false);
    }
  };

  const handleStartEditBio = () => {
    setBioDraft(profile.bio);
    setIsEditingBio(true);
  };

  const handleSaveBio = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSavingBio(true);
    try {
      await onSaveBio(bioDraft.trim());
      setIsEditingBio(false);
    } catch {
      // error toast shown by parent
    } finally {
      setIsSavingBio(false);
    }
  };

  const handleAvatarFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setAvatarError(null);
    setIsUpdatingAvatar(true);
    try {
      const dataUrl = await processAvatarFile(file);
      await onSaveAvatar(dataUrl);
    } catch (err) {
      setAvatarError(err instanceof Error ? err.message : 'Failed to update avatar.');
    } finally {
      setIsUpdatingAvatar(false);
    }
  };

  const handleRemoveAvatar = async () => {
    setAvatarError(null);
    setIsUpdatingAvatar(true);
    try {
      await onSaveAvatar('');
    } catch (err) {
      setAvatarError(err instanceof Error ? err.message : 'Failed to remove avatar.');
    } finally {
      setIsUpdatingAvatar(false);
    }
  };

  const handleUsernameSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setUsernameError(null);
    const trimmed = newUsername.trim();
    if (!trimmed) {
      setUsernameError('Enter a new username.');
      return;
    }
    if (trimmed === profile.username) {
      setUsernameError('That is already your username.');
      return;
    }
    setIsSavingUsername(true);
    try {
      await onChangeUsername(trimmed);
      setNewUsername('');
    } catch (err) {
      setUsernameError(err instanceof Error ? err.message : 'Could not change username.');
    } finally {
      setIsSavingUsername(false);
    }
  };

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordError(null);
    if (!currentPassword || !newPassword) {
      setPasswordError('Fill in both password fields.');
      return;
    }
    if (newPassword.length < 6) {
      setPasswordError('New password must be at least 6 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError('New passwords do not match.');
      return;
    }
    setIsSavingPassword(true);
    try {
      await onChangePassword(currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err) {
      setPasswordError(err instanceof Error ? err.message : 'Could not change password.');
    } finally {
      setIsSavingPassword(false);
    }
  };

  const canUseCustomColor = isOwnProfile && CUSTOM_COLOR_RANKS.has(profile.rank);
  const canUsePrivateProfile = isOwnProfile && PRIVATE_PROFILE_RANKS.has(profile.rank);
  const canUseMarkdownBio = PRIVATE_PROFILE_RANKS.has(profile.rank);
  const isProfileBannedHidden = Boolean(profile.isBanned && !isViewerStaff);
  const isProfileHidden = Boolean(
    isProfileBannedHidden || (profile.isPrivate && !isOwnProfile && !isViewerStaff)
  );
  const formattedBannedDate = profile.bannedAt
    ? new Date(profile.bannedAt).toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      })
    : null;

  const handleTogglePrivacy = async () => {
    setIsSavingPrivacy(true);
    try {
      await onSavePrivacy(!profile.isPrivate);
    } finally {
      setIsSavingPrivacy(false);
    }
  };

  const handleSaveCustomColor = async (nextColor: string) => {
    setColorError(null);
    const trimmed = nextColor.trim();
    if (trimmed && !isValidHexColor(trimmed)) {
      setColorError('Enter a 6-digit hex color like #a78bfa.');
      return;
    }
    setIsSavingColor(true);
    try {
      await onSaveColor(trimmed);
      if (trimmed) setColorDraft(trimmed.toLowerCase());
    } catch (err) {
      setColorError(err instanceof Error ? err.message : 'Could not update color.');
    } finally {
      setIsSavingColor(false);
    }
  };

  const usernameRuleHint = getUsernameRuleHint(
    profile.rank,
    currentUser?.usernameChangesUsed ?? matchedUser?.usernameChangesUsed ?? 0,
    currentUser?.lastUsernameChangeAt ?? matchedUser?.lastUsernameChangeAt
  );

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

        <div className="flex items-center gap-2">
          {isOwnProfile && onOpenCloudStorage && (
            <motion.button
              type="button"
              whileTap={{ scale: 0.96 }}
              transition={{ duration: 0.12 }}
              onClick={onOpenCloudStorage}
              className="min-h-[40px] sm:min-h-[34px] inline-flex items-center gap-1.5 rounded border border-[#2b2b2b] bg-[#141414] hover:bg-[#1e1e1e] px-3 text-xs text-[#00aaff] cursor-pointer whitespace-nowrap"
            >
              <HardDrive className="h-3.5 w-3.5" />
              <span>Cloud Drive</span>
            </motion.button>
          )}
          {!isOwnProfile && !profile.isBanned && onToggleFollow && (
            <motion.button
              type="button"
              disabled={isTogglingFollow}
              whileTap={{ scale: 0.96 }}
              transition={{ duration: 0.12 }}
              onClick={() => void handleFollowClick()}
              aria-pressed={profile.isFollowing}
              className={`min-h-[40px] sm:min-h-[34px] inline-flex items-center gap-1.5 rounded border px-3 text-xs font-medium cursor-pointer whitespace-nowrap disabled:opacity-50 transition-colors ${
                profile.isFollowing
                  ? 'border-[#00aaff]/60 bg-[#0b2535] text-[#38bdf8]'
                  : 'border-[#3a3a3a] bg-[#222222] hover:bg-[#2c2c2c] text-white'
              }`}
            >
              {profile.isFollowing ? (
                <>
                  <UserCheck className="h-3.5 w-3.5" />
                  <span>Following</span>
                </>
              ) : (
                <>
                  <UserPlus className="h-3.5 w-3.5" />
                  <span>Follow</span>
                </>
              )}
            </motion.button>
          )}
          <motion.button
            type="button"
            whileTap={{ scale: 0.96 }}
            transition={{ duration: 0.12 }}
            onClick={() => void handleCopyProfileLink()}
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
      </div>

      {/* Profile Header */}
      <motion.section
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.22, ease: EASE_OUT }}
        className="border border-[#222222] bg-[#0c0c0c] p-4 sm:p-6"
      >
        <div className="flex flex-col sm:flex-row sm:items-start gap-4">
          {/* Avatar + Change Controls */}
          <div className="flex flex-row sm:flex-col items-center sm:items-start gap-3 shrink-0">
            <motion.div
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.2, delay: 0.04, ease: EASE_OUT }}
              className="relative group"
            >
              <UserAvatar
                username={profile.username}
                rank={profile.rank}
                avatarUrl={profile.avatarUrl}
                size="lg"
              />
              {isOwnProfile && (
                <>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif"
                    onChange={(e) => void handleAvatarFileChange(e)}
                    className="sr-only"
                    aria-label="Upload profile picture"
                  />
                  <button
                    type="button"
                    disabled={isUpdatingAvatar}
                    onClick={() => fileInputRef.current?.click()}
                    title="Change profile picture"
                    aria-label="Change profile picture"
                    className="absolute inset-0 flex items-center justify-center rounded bg-black/60 opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity text-white cursor-pointer disabled:cursor-wait"
                  >
                    <Camera className="h-5 w-5" />
                  </button>
                </>
              )}
            </motion.div>

            {isOwnProfile && (
              <div className="flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-2">
                <button
                  type="button"
                  disabled={isUpdatingAvatar}
                  onClick={() => fileInputRef.current?.click()}
                  className="min-h-[44px] sm:min-h-[26px] rounded border border-[#2e2e2e] bg-[#141414] hover:bg-[#1f1f1f] px-3 sm:px-2.5 text-xs sm:text-[11px] text-[#dddddd] cursor-pointer whitespace-nowrap disabled:opacity-50"
                >
                  {isUpdatingAvatar ? 'Saving...' : 'Change photo'}
                </button>
                {profile.avatarUrl && (
                  <button
                    type="button"
                    disabled={isUpdatingAvatar}
                    onClick={() => void handleRemoveAvatar()}
                    aria-label="Remove profile picture"
                    className="min-h-[44px] sm:min-h-[26px] inline-flex items-center justify-center gap-1 px-2 text-xs sm:text-[11px] text-[#888888] hover:text-[#ef4444] cursor-pointer whitespace-nowrap disabled:opacity-50"
                  >
                    <Trash2 className="h-3 w-3" />
                    <span>Remove</span>
                  </button>
                )}
              </div>
            )}
          </div>

          <div className="min-w-0 flex-1">
            {avatarError && (
              <p className="mb-2 text-xs text-[#ef4444]" role="alert">
                {avatarError}
              </p>
            )}
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight break-words">
              {renderUserBadge(profile.username, profile.rank, profile.customColor)}
            </h1>

            {/* Unboxed Metadata */}
            <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#888888] tabular-nums">
              {profile.id !== null && (
                <>
                  <span className="font-mono">ID {profile.id}</span>
                  <span aria-hidden="true">·</span>
                </>
              )}
              <span>Joined {profile.joinedDate}</span>
              {!isProfileHidden && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>
                    {profile.followersCount}{' '}
                    {profile.followersCount === 1 ? 'follower' : 'followers'}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{profile.followingCount} following</span>
                </>
              )}
              {profile.isBanned && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-semibold text-[#ef4444]">Banned</span>
                </>
              )}
              {profile.isPrivate && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1 text-[#aaaaaa]">
                    <Lock className="h-3 w-3" />
                    Private
                  </span>
                </>
              )}
              {isOwnProfile && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-[#cccccc]">Your profile</span>
                </>
              )}
            </div>

            {/* Bio / Editable Bio */}
            {!isProfileHidden && (
            <div className="mt-4">
              <AnimatePresence mode="wait" initial={false}>
                {isEditingBio ? (
                  <motion.form
                    key="bio-edit"
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    transition={{ duration: 0.14, ease: EASE_OUT }}
                    onSubmit={(e) => void handleSaveBio(e)}
                    className="space-y-2.5 max-w-xl"
                  >
                    <textarea
                      value={bioDraft}
                      onChange={(e) => setBioDraft(e.target.value)}
                      maxLength={240}
                      rows={3}
                      placeholder={
                        canUseMarkdownBio
                          ? 'Write a short bio (Markdown supported: **bold**, *italic*, [links](https://...))...'
                          : 'Write a short bio...'
                      }
                      className="w-full rounded border border-[#333333] bg-[#141414] px-3 py-2 text-base sm:text-xs text-white placeholder:text-[#666666] focus:border-[#555555] focus:outline-none resize-none"
                    />
                    {canUseMarkdownBio && (
                      <p className="text-[11px] text-[#666666]">
                        Safe Markdown enabled: **bold**, *italic*, `code`, [link](https://...), @mentions.
                      </p>
                    )}
                    <div className="flex items-center gap-2">
                      <motion.button
                        type="submit"
                        disabled={isSavingBio}
                        whileTap={{ scale: 0.96 }}
                        transition={{ duration: 0.1 }}
                        className="min-h-[40px] sm:min-h-[32px] rounded border border-[#3a3a3a] bg-[#222222] hover:bg-[#2c2c2c] disabled:opacity-50 px-4 text-xs font-semibold text-white cursor-pointer"
                      >
                        {isSavingBio ? 'Saving...' : 'Save Bio'}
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
                    {profile.bio ? (
                      canUseMarkdownBio ? (
                        <div className="max-w-2xl">
                          {renderSafeMarkdown(
                            profile.bio,
                            knownUsernames,
                            onSelectUser ?? (() => {}),
                            {
                              compact: true,
                              keyPrefix: `bio-${profile.username}`,
                            }
                          )}
                        </div>
                      ) : (
                        <p className="text-sm sm:text-xs leading-relaxed text-[#bbbbbb] max-w-2xl whitespace-pre-wrap break-words">
                          {profile.bio}
                        </p>
                      )
                    ) : (
                      <p className="text-sm sm:text-xs leading-relaxed text-[#777777] max-w-2xl">
                        No bio added yet.
                      </p>
                    )}
                    {isOwnProfile && (
                      <button
                        type="button"
                        onClick={handleStartEditBio}
                        className="self-start min-h-[44px] sm:min-h-[28px] px-1 -mx-1 text-xs text-[#00aaff] hover:underline cursor-pointer whitespace-nowrap shrink-0 inline-flex items-center"
                      >
                        Edit bio
                      </button>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
            )}
          </div>
        </div>

        {/* Tabular Stats Strip */}
        {!isProfileHidden && (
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
        )}

        {/* Own-profile Account Settings Toggle */}
        {isOwnProfile && (
          <div className="mt-5 border-t border-[#1e1e1e] pt-4">
            <button
              type="button"
              onClick={() => setShowSettings((prev) => !prev)}
              aria-expanded={showSettings}
              className="min-h-[44px] sm:min-h-[30px] inline-flex items-center gap-1.5 text-xs font-medium text-[#aaaaaa] hover:text-white cursor-pointer"
            >
              <Settings className="h-3.5 w-3.5" />
              <span>{showSettings ? 'Hide Account Settings' : 'Account Settings'}</span>
            </button>

            <AnimatePresence initial={false}>
              {showSettings && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={{ duration: 0.18, ease: EASE_OUT }}
                  className="overflow-hidden"
                >
                  <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-6 pt-1">
                    {/* Change Username */}
                    <form
                      onSubmit={(e) => void handleUsernameSubmit(e)}
                      className="space-y-2.5"
                    >
                      <div>
                        <h2 className="text-xs font-semibold text-white">Change Username</h2>
                        <p className="mt-0.5 text-[11px] text-[#777777]">{usernameRuleHint}</p>
                      </div>
                      <input
                        type="text"
                        value={newUsername}
                        onChange={(e) => {
                          setNewUsername(e.target.value);
                          setUsernameError(null);
                        }}
                        placeholder="New username"
                        maxLength={24}
                        autoComplete="username"
                        className="w-full min-h-[40px] sm:min-h-[34px] rounded border border-[#333333] bg-[#141414] px-3 text-base sm:text-xs text-white placeholder:text-[#666666] focus:border-[#555555] focus:outline-none"
                      />
                      {usernameError && (
                        <p className="text-[11px] text-[#ef4444]" role="alert">
                          {usernameError}
                        </p>
                      )}
                      <button
                        type="submit"
                        disabled={isSavingUsername}
                        className="min-h-[44px] sm:min-h-[32px] rounded border border-[#3a3a3a] bg-[#222222] hover:bg-[#2c2c2c] disabled:opacity-50 px-4 text-xs font-medium text-white cursor-pointer"
                      >
                        {isSavingUsername ? 'Updating...' : 'Update Username'}
                      </button>
                    </form>

                    {/* Change Password */}
                    <form
                      onSubmit={(e) => void handlePasswordSubmit(e)}
                      className="space-y-2.5"
                    >
                      <div>
                        <h2 className="text-xs font-semibold text-white">Change Password</h2>
                        <p className="mt-0.5 text-[11px] text-[#777777]">
                          Signs out other devices while keeping this session active.
                        </p>
                      </div>
                      <input
                        type="password"
                        value={currentPassword}
                        onChange={(e) => {
                          setCurrentPassword(e.target.value);
                          setPasswordError(null);
                        }}
                        placeholder="Current password"
                        autoComplete="current-password"
                        className="w-full min-h-[40px] sm:min-h-[34px] rounded border border-[#333333] bg-[#141414] px-3 text-base sm:text-xs text-white placeholder:text-[#666666] focus:border-[#555555] focus:outline-none"
                      />
                      <input
                        type="password"
                        value={newPassword}
                        onChange={(e) => {
                          setNewPassword(e.target.value);
                          setPasswordError(null);
                        }}
                        placeholder="New password (min 6 characters)"
                        autoComplete="new-password"
                        className="w-full min-h-[40px] sm:min-h-[34px] rounded border border-[#333333] bg-[#141414] px-3 text-base sm:text-xs text-white placeholder:text-[#666666] focus:border-[#555555] focus:outline-none"
                      />
                      <input
                        type="password"
                        value={confirmPassword}
                        onChange={(e) => {
                          setConfirmPassword(e.target.value);
                          setPasswordError(null);
                        }}
                        placeholder="Confirm new password"
                        autoComplete="new-password"
                        className="w-full min-h-[40px] sm:min-h-[34px] rounded border border-[#333333] bg-[#141414] px-3 text-base sm:text-xs text-white placeholder:text-[#666666] focus:border-[#555555] focus:outline-none"
                      />
                      {passwordError && (
                        <p className="text-[11px] text-[#ef4444]" role="alert">
                          {passwordError}
                        </p>
                      )}
                      <button
                        type="submit"
                        disabled={isSavingPassword}
                        className="min-h-[44px] sm:min-h-[32px] rounded border border-[#3a3a3a] bg-[#222222] hover:bg-[#2c2c2c] disabled:opacity-50 px-4 text-xs font-medium text-white cursor-pointer"
                      >
                        {isSavingPassword ? 'Saving...' : 'Update Password'}
                      </button>
                    </form>

                    {/* Custom Username Color */}
                    <div className="md:col-span-2 border-t border-[#1e1e1e] pt-4 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <h2 className="text-xs font-semibold text-white">Username Color</h2>
                          <p className="mt-0.5 text-[11px] text-[#777777]">
                            {canUseCustomColor
                              ? 'Pick a custom hex color for your name across pastes and comments.'
                              : 'Available with Rich, Elite, or Staff rank.'}
                          </p>
                        </div>
                        {canUseCustomColor && (
                          <div className="text-xs">
                            Preview:{' '}
                            {renderUserBadge(
                              profile.username,
                              profile.rank,
                              isValidHexColor(colorDraft) ? colorDraft : profile.customColor
                            )}
                          </div>
                        )}
                      </div>

                      {canUseCustomColor && (
                        <div className="space-y-2.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <input
                              type="color"
                              value={isValidHexColor(colorDraft) ? colorDraft : '#a78bfa'}
                              onChange={(e) => {
                                setColorDraft(e.target.value);
                                setColorError(null);
                              }}
                              aria-label="Pick username color"
                              className="h-9 w-11 rounded border border-[#333333] bg-[#141414] p-0.5 cursor-pointer"
                            />
                            <input
                              type="text"
                              value={colorDraft}
                              onChange={(e) => {
                                setColorDraft(e.target.value);
                                setColorError(null);
                              }}
                              placeholder="#a78bfa"
                              maxLength={7}
                              aria-label="Hex color code"
                              className="w-28 min-h-[36px] sm:min-h-[32px] rounded border border-[#333333] bg-[#141414] px-2.5 font-mono text-base sm:text-xs text-white focus:border-[#555555] focus:outline-none"
                            />
                            <div className="flex flex-wrap items-center gap-2 sm:gap-1.5">
                              {COLOR_PRESETS.map((hex) => (
                                <button
                                  key={hex}
                                  type="button"
                                  onClick={() => {
                                    setColorDraft(hex);
                                    setColorError(null);
                                  }}
                                  title={hex}
                                  aria-label={`Select color ${hex}`}
                                  className={`h-10 w-10 sm:h-6 sm:w-6 rounded-sm border cursor-pointer ${
                                    colorDraft.toLowerCase() === hex
                                      ? 'border-white scale-105'
                                      : 'border-[#333333]'
                                  }`}
                                  style={{ backgroundColor: hex }}
                                />
                              ))}
                            </div>
                          </div>
                          {colorError && (
                            <p className="text-[11px] text-[#ef4444]" role="alert">
                              {colorError}
                            </p>
                          )}
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              disabled={isSavingColor}
                              onClick={() => void handleSaveCustomColor(colorDraft)}
                              className="min-h-[44px] sm:min-h-[32px] rounded border border-[#3a3a3a] bg-[#222222] hover:bg-[#2c2c2c] disabled:opacity-50 px-4 text-xs font-medium text-white cursor-pointer"
                            >
                              {isSavingColor ? 'Saving...' : 'Save Color'}
                            </button>
                            {profile.customColor && (
                              <button
                                type="button"
                                disabled={isSavingColor}
                                onClick={() => void handleSaveCustomColor('')}
                                className="min-h-[44px] sm:min-h-[32px] px-3 text-xs text-[#888888] hover:text-white cursor-pointer disabled:opacity-50"
                              >
                                Reset to rank default
                              </button>
                            )}
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Private Profile Toggle */}
                    <div className="md:col-span-2 border-t border-[#1e1e1e] pt-4 flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <h2 className="text-xs font-semibold text-white">Profile Privacy</h2>
                        <p className="mt-0.5 text-[11px] text-[#777777]">
                          {canUsePrivateProfile
                            ? 'Hide your bio, stats, and paste list from other users.'
                            : 'Available with Elite, Council, or Staff rank.'}
                        </p>
                      </div>
                      {canUsePrivateProfile && (
                        <button
                          type="button"
                          disabled={isSavingPrivacy}
                          onClick={() => void handleTogglePrivacy()}
                          aria-pressed={Boolean(profile.isPrivate)}
                          className={`min-h-[44px] sm:min-h-[32px] rounded border px-3.5 text-xs font-medium cursor-pointer disabled:opacity-50 inline-flex items-center gap-1.5 transition-colors ${
                            profile.isPrivate
                              ? 'border-[#555555] bg-[#222222] text-white'
                              : 'border-[#333333] bg-[#141414] text-[#cccccc] hover:text-white'
                          }`}
                        >
                          <Lock className="h-3.5 w-3.5" />
                          <span>
                            {isSavingPrivacy
                              ? 'Saving...'
                              : profile.isPrivate
                                ? 'Private: On'
                                : 'Private: Off'}
                          </span>
                        </button>
                      )}
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        )}
      </motion.section>

      {profile.isBanned && (
        <div
          role="alert"
          className="mt-6 border border-[#5c1a1a] bg-[#1a0a0a] px-5 py-6 text-center space-y-2.5"
        >
          <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full border border-[#7f1d1d] bg-[#2a0d0d] text-[#fca5a5]">
            <Ban className="h-4 w-4" />
          </div>
          <p className="text-sm font-semibold text-white">
            {profile.username} has been banned
          </p>
          <p className="mx-auto max-w-md text-xs text-[#fca5a5] leading-relaxed break-words">
            <span className="text-[#d4a3a3]">Reason: </span>
            {profile.banReason ? profile.banReason : 'No reason provided.'}
          </p>
          {formattedBannedDate && (
            <p className="text-[11px] text-[#999999] tabular-nums">
              Banned on {formattedBannedDate}
            </p>
          )}
          {isProfileBannedHidden && (
            <div className="pt-2">
              <button
                type="button"
                onClick={onViewAllUsers}
                className="min-h-[38px] sm:min-h-[32px] rounded border border-[#3a3a3a] bg-[#222222] hover:bg-[#2c2c2c] px-4 text-xs font-medium text-white cursor-pointer"
              >
                Browse Users
              </button>
            </div>
          )}
        </div>
      )}

      {isProfileHidden ? (
        !profile.isBanned && (
          <div className="mt-6 border border-[#222222] bg-[#0c0c0c] px-4 py-12 text-center space-y-2">
            <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full border border-[#2b2b2b] bg-[#141414] text-[#888888]">
              <Lock className="h-4 w-4" />
            </div>
            <p className="text-sm font-semibold text-white">This profile is private</p>
            <p className="text-xs text-[#777777]">
              {profile.username} has chosen to hide their bio, activity stats, and paste list.
            </p>
          </div>
        )
      ) : (
      <>
      {/* Tabs + Optional Filter */}
      <div className="mt-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex sm:inline-flex w-full sm:w-auto rounded border border-[#222222] bg-[#0c0c0c] p-1">
          <button
            type="button"
            onClick={() => setActiveTab('pastes')}
            className={`relative flex-1 sm:flex-none justify-center inline-flex items-center min-h-[44px] sm:min-h-[32px] px-2 sm:px-4 rounded text-xs font-medium transition-colors cursor-pointer whitespace-nowrap tabular-nums ${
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
          {isOwnProfile && (
            <button
              type="button"
              onClick={() => setActiveTab('saved')}
              className={`relative flex-1 sm:flex-none justify-center min-h-[44px] sm:min-h-[32px] px-2 sm:px-4 rounded text-xs font-medium transition-colors cursor-pointer whitespace-nowrap tabular-nums inline-flex items-center gap-1.5 ${
                activeTab === 'saved'
                  ? 'text-white'
                  : 'text-[#888888] hover:text-white'
              }`}
            >
              {activeTab === 'saved' && (
                <motion.span
                  layoutId="profile-tab-indicator"
                  transition={{ duration: 0.18, ease: EASE_OUT }}
                  className="absolute inset-0 rounded bg-[#222222]"
                />
              )}
              <Bookmark className="relative z-10 h-3.5 w-3.5 shrink-0" />
              <span className="relative z-10">Saved ({bookmarkedPastes.length})</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setActiveTab('about')}
            className={`relative flex-1 sm:flex-none justify-center inline-flex items-center min-h-[44px] sm:min-h-[32px] px-2 sm:px-4 rounded text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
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

        {(activeTab === 'pastes' && userPastes.length > 0) ||
        (activeTab === 'saved' && bookmarkedPastes.length > 0) ? (
          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#666666]" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                activeTab === 'saved'
                  ? 'Search saved pastes...'
                  : `Search ${profile.username}'s pastes...`
              }
              className="w-full min-h-[44px] sm:min-h-[36px] rounded border border-[#333333] bg-[#141414] pl-9 pr-3 py-1.5 text-base sm:text-xs text-white placeholder:text-[#666666] focus:border-[#555555] focus:outline-none"
            />
          </div>
        ) : null}
      </div>

      {/* Own-profile visibility filter for Pastes */}
      {isOwnProfile && activeTab === 'pastes' && userPastes.length > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'all', label: 'All', count: visibilityCounts.all },
              { id: 'public', label: 'Public', count: visibilityCounts.public },
              { id: 'unlisted', label: 'Unlisted', count: visibilityCounts.unlisted },
              { id: 'private', label: 'Private', count: visibilityCounts.private },
            ] as const
          ).map((item) => {
            const active = visibilityFilter === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-pressed={active}
                onClick={() => setVisibilityFilter(item.id)}
                className={`min-h-[38px] sm:min-h-[26px] rounded border px-3 sm:px-2.5 text-xs sm:text-[11px] font-medium tabular-nums cursor-pointer transition-colors ${
                  active
                    ? 'border-[#444444] bg-[#222222] text-white'
                    : 'border-[#222222] bg-[#0c0c0c] text-[#888888] hover:text-white'
                }`}
              >
                {item.label} ({item.count})
              </button>
            );
          })}
        </div>
      )}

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
                    : isOwnProfile && visibilityFilter !== 'all'
                      ? `You have no ${visibilityFilter} pastes yet.`
                      : `${profile.username} hasn't published any pastes yet.`}
                </p>
                {isOwnProfile && !searchQuery && visibilityFilter === 'all' && (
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
                        {paste.visibility && paste.visibility !== 'public' && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="capitalize text-[#aaaaaa]">{paste.visibility}</span>
                          </>
                        )}
                        {paste.hasPassword && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-[#aaaaaa]">Locked</span>
                          </>
                        )}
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
                            <span>{paste.title}</span>
                            {paste.visibility && paste.visibility !== 'public' && (
                              <span className="ml-2 text-[11px] font-normal text-[#888888] capitalize">
                                · {paste.visibility}
                              </span>
                            )}
                            {paste.hasPassword && (
                              <span className="ml-2 text-[11px] font-normal text-[#888888]">
                                · Locked
                              </span>
                            )}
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
        ) : activeTab === 'saved' && isOwnProfile ? (
          <motion.div
            key="tab-saved"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.16, ease: EASE_OUT }}
            className="mt-4"
          >
            {filteredBookmarks.length === 0 ? (
              <div className="border border-[#222222] bg-[#0c0c0c] px-4 py-10 text-center space-y-2">
                <Bookmark className="h-5 w-5 mx-auto text-[#444444]" />
                <p className="text-xs text-[#888888]">
                  {searchQuery
                    ? `No saved pastes match "${searchQuery}".`
                    : 'No saved pastes yet. Click Save on any paste to bookmark it here.'}
                </p>
              </div>
            ) : (
              <>
                <div className="md:hidden overflow-hidden border border-[#222222] divide-y divide-[#181818] bg-[#0c0c0c]">
                  {filteredBookmarks.map((paste) => (
                    <button
                      key={paste.id}
                      type="button"
                      onClick={() => onSelectPaste(paste)}
                      className="w-full text-left px-3.5 py-3 min-h-[60px] hover:bg-[#161616] active:bg-[#1e1e1e] transition-colors cursor-pointer"
                    >
                      <div className="text-sm font-medium text-white truncate">
                        {paste.title}
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#888888] tabular-nums">
                        <span>by {paste.author}</span>
                        <span aria-hidden="true">·</span>
                        <span>{formatViewCount(paste.views)} views</span>
                        <span aria-hidden="true">·</span>
                        <span>{paste.addedDate}</span>
                      </div>
                    </button>
                  ))}
                </div>

                <div className="hidden md:block overflow-hidden border border-[#222222] bg-[#0c0c0c]">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#121212] border-b border-[#222222] text-[#999999] font-medium text-[11px]">
                      <tr>
                        <th className="py-2.5 px-3">Title</th>
                        <th className="py-2.5 px-3 w-40">Author</th>
                        <th className="py-2.5 px-3 text-center w-24">Views</th>
                        <th className="py-2.5 px-3 text-right w-36">Added</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#181818]">
                      {filteredBookmarks.map((paste) => (
                        <tr
                          key={paste.id}
                          onClick={() => onSelectPaste(paste)}
                          className="cursor-pointer hover:bg-[#161616] transition-colors"
                        >
                          <td className="py-2.5 px-3 font-medium text-white hover:underline truncate max-w-md">
                            {paste.title}
                          </td>
                          <td
                            className="py-2.5 px-3"
                            onClick={(e) => {
                              if (paste.author !== 'Anonymous' && onSelectUser) {
                                e.stopPropagation();
                                onSelectUser(paste.author);
                              }
                            }}
                          >
                            {renderUserBadge(
                              paste.author,
                              paste.authorRank,
                              paste.authorColor
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-center text-[#aaaaaa] tabular-nums">
                            {formatViewCount(paste.views)}
                          </td>
                          <td className="py-2.5 px-3 text-right text-[#888888] whitespace-nowrap tabular-nums">
                            {paste.addedDate}
                          </td>
                        </tr>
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
            {profile.id !== null && (
              <div className="flex justify-between gap-4 px-4 py-3">
                <span className="text-[#888888]">User ID</span>
                <span className="text-[#cccccc] font-mono tabular-nums">{profile.id}</span>
              </div>
            )}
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
      </>
      )}
    </div>
  );
};
