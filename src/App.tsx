import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { AlertCircle, Check, Megaphone, X } from 'lucide-react';
import {
  ExpirationOption,
  NotificationItem,
  PageView,
  PasteItem,
  PasteVisibility,
  SiteAnnouncement,
  SiteLinks,
  SiteTheme,
  UpgradeRequestItem,
  UserProfile,
  UserRank,
} from './types';
import { api, AuthUser } from './utils/api';
import { Navbar } from './components/Navbar';
import { HomeView } from './components/HomeView';
import { UsersView } from './components/UsersView';
import { UpgradeView } from './components/UpgradeView';
import { PasteView } from './components/PasteView';
import { AddPasteView } from './components/AddPasteView';
import { TermsView } from './components/TermsView';
import { HallOfFameView } from './components/HallOfFameView';
import { SupportView } from './components/SupportView';
import { ProfileView } from './components/ProfileView';
import { AdminView } from './components/AdminView';
import { CloudStorageView } from './components/CloudStorageView';
import { CloudShareView } from './components/CloudShareView';
import { ShortenerView } from './components/ShortenerView';
import { ShortLinkGateView } from './components/ShortLinkGateView';
import { AuthModal } from './components/AuthModal';
import { ThemeBackdrop } from './components/ThemeBackdrop';
import { parseLocationRoute, writeRouteUrl } from './utils/routes';
import { tracker } from './utils/tracker';

const EMPTY_ANNOUNCEMENT: SiteAnnouncement = {
  message: '',
  linkText: '',
  linkUrl: '',
  enabled: false,
};

const DEFAULT_SITE_LINKS: SiteLinks = {
  telegramChannelLabel: 'WDNC Telegram Channel',
  telegramChannelUrl: 'https://t.me/wdnc_official',
  telegramChatLabel: 'WDNC Telegram Chat',
  telegramChatUrl: 'https://t.me/wdnc_chat',
  supportTelegramUrl: 'https://t.me/mont_hh',
};

const DEFAULT_SITE_THEME: SiteTheme = {
  theme: 'christmas',
};

function isSafeInternalOrHttpUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export default function App() {
  const [pastes, setPastes] = useState<PasteItem[]>([]);
  const [bookmarkedPastes, setBookmarkedPastes] = useState<PasteItem[]>([]);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [myUpgradeRequests, setMyUpgradeRequests] = useState<UpgradeRequestItem[]>([]);
  const [hasAdminAccount, setHasAdminAccount] = useState(true);
  const [announcement, setAnnouncement] = useState<SiteAnnouncement>(EMPTY_ANNOUNCEMENT);
  const [siteLinks, setSiteLinks] = useState<SiteLinks>(DEFAULT_SITE_LINKS);
  const [siteTheme, setSiteTheme] = useState<SiteTheme>(DEFAULT_SITE_THEME);
  const [dismissedBannerKey, setDismissedBannerKey] = useState<string | null>(null);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [supportBadgeCount, setSupportBadgeCount] = useState(0);
  const [adminBadgeCount, setAdminBadgeCount] = useState(0);
  const [activeTag, setActiveTag] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // HttpOnly cookie keeps users signed in across refreshes; token stays in memory as fallback
  const [authToken, setAuthToken] = useState<string | null>(null);
  const authTokenRef = useRef<string | null>(null);
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);
  const [reportedPasteIds, setReportedPasteIds] = useState<string[]>([]);
  const [directPaste, setDirectPaste] = useState<PasteItem | null>(null);
  const [directPasteError, setDirectPasteError] = useState<string | null>(null);
  const [unlockedPaste, setUnlockedPaste] = useState<PasteItem | null>(null);
  const [burnedPasteIds, setBurnedPasteIds] = useState<string[]>([]);

  const initialParsed = useMemo(() => parseLocationRoute(), []);
  const [currentPage, setCurrentPage] = useState<PageView>(initialParsed.route.page);
  const [selectedPasteId, setSelectedPasteId] = useState<string | null>(
    initialParsed.route.pasteId
  );
  const [selectedUsername, setSelectedUsername] = useState<string | null>(
    initialParsed.route.username
  );
  const [selectedFileId, setSelectedFileId] = useState<string | null>(
    initialParsed.route.fileId ?? null
  );
  const [selectedShortCode, setSelectedShortCode] = useState<string | null>(
    initialParsed.route.shortCode ?? null
  );
  const [previousPage, setPreviousPage] = useState<PageView>('home');
  const [forkingPaste, setForkingPaste] = useState<PasteItem | null>(null);
  const [editingPaste, setEditingPaste] = useState<PasteItem | null>(null);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(
    null
  );

  const selectedPaste = useMemo(() => {
    if (!selectedPasteId) return null;
    if (unlockedPaste && unlockedPaste.id === selectedPasteId) {
      return unlockedPaste;
    }
    if (directPaste && directPaste.id === selectedPasteId) {
      return directPaste;
    }
    return pastes.find((p) => p.id === selectedPasteId) ?? null;
  }, [pastes, selectedPasteId, directPaste, unlockedPaste]);

  const showToast = useCallback((message: string, type: 'success' | 'error' = 'success') => {
    setToast({ message, type });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 3000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const refreshData = useCallback(
    async (ensureUser?: UserProfile, tokenOverride?: string | null) => {
      const effectiveToken = tokenOverride !== undefined ? tokenOverride : authToken;
      try {
        setLoadError(null);
        const [pastesRes, usersRes, adminStatusRes, announcementRes, linksRes, themeRes] =
          await Promise.all([
            api.getPastes(effectiveToken),
            api.getUsers(effectiveToken),
            api.getAdminStatus().catch(() => ({ hasAdmin: true })),
            api.getAnnouncement().catch(() => ({ announcement: EMPTY_ANNOUNCEMENT })),
            api.getSiteLinks().catch(() => ({ links: DEFAULT_SITE_LINKS })),
            api.getSiteTheme().catch(() => ({ siteTheme: DEFAULT_SITE_THEME })),
          ]);
        setPastes(pastesRes.pastes);
        setHasAdminAccount(adminStatusRes.hasAdmin);
        setAnnouncement(announcementRes.announcement);
        setSiteLinks(linksRes.links);
        setSiteTheme(themeRes.siteTheme);
        setUsers(() => {
          const next = [...usersRes.users];
          if (
            ensureUser &&
            !next.some((u) => u.username.toLowerCase() === ensureUser.username.toLowerCase())
          ) {
            next.push(ensureUser);
          }
          return next;
        });
      } catch (err) {
        setLoadError(err instanceof Error ? err.message : 'Unable to reach server.');
      } finally {
        setIsLoading(false);
      }
    },
    [authToken]
  );

  const refreshMyRequests = useCallback(
    async (tokenOverride?: string | null) => {
      const effectiveToken = tokenOverride !== undefined ? tokenOverride : authToken;
      try {
        const res = await api.getMyUpgradeRequests(effectiveToken);
        setMyUpgradeRequests(res.requests);
      } catch {
        setMyUpgradeRequests([]);
      }
    },
    [authToken]
  );

  const refreshNotifications = useCallback(
    async (tokenOverride?: string | null) => {
      const effectiveToken = tokenOverride !== undefined ? tokenOverride : authToken;
      try {
        const res = await api.getNotifications(effectiveToken);
        setNotifications(res.notifications);
        setUnreadCount(res.unreadCount);
      } catch {
        setNotifications([]);
        setUnreadCount(0);
      }
    },
    [authToken]
  );

  const refreshTicketCounts = useCallback(
    async (tokenOverride?: string | null) => {
      const effectiveToken = tokenOverride !== undefined ? tokenOverride : authToken;
      try {
        const res = await api.getTicketCounts(effectiveToken);
        setSupportBadgeCount(res.answeredTicketsCount);
        setAdminBadgeCount(res.openTicketsCount);
      } catch {
        setSupportBadgeCount(0);
        setAdminBadgeCount(0);
      }
    },
    [authToken]
  );

  const refreshBookmarks = useCallback(
    async (tokenOverride?: string | null) => {
      const effectiveToken = tokenOverride !== undefined ? tokenOverride : authToken;
      try {
        const res = await api.getBookmarks(effectiveToken);
        setBookmarkedPastes(res.pastes);
      } catch {
        setBookmarkedPastes([]);
      }
    },
    [authToken]
  );

  // Restore signed-in session from HttpOnly cookie on initial load
  useEffect(() => {
    let cancelled = false;
    const bootstrap = async () => {
      let restoredUser: AuthUser | null = null;
      try {
        const me = await api.getMe();
        if (!cancelled) {
          restoredUser = me.user;
          setCurrentUser(me.user);
        }
      } catch {
        // Not signed in
      }
      if (!cancelled) {
        await refreshData(restoredUser ?? undefined);
        if (restoredUser) {
          await Promise.all([
            refreshMyRequests(),
            refreshNotifications(),
            refreshTicketCounts(),
            refreshBookmarks(),
          ]);
        }
      }
    };
    void bootstrap();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Start lightweight activity tracker for clicks, movements, pageviews, scroll, focus, and errors
  useEffect(() => {
    authTokenRef.current = authToken;
    tracker.setAuthToken(authToken);
  }, [authToken]);

  useEffect(() => {
    tracker.start(() => authTokenRef.current);
    return () => tracker.stop();
  }, []);

  // Track SPA route transitions cleanly
  useEffect(() => {
    tracker.trackPageView(window.location.pathname || '/');
  }, [currentPage, selectedPasteId, selectedUsername, selectedFileId, selectedShortCode]);

  // Load unlisted/private paste directly when navigating straight to /paste/:id
  useEffect(() => {
    if (currentPage !== 'paste_detail' || !selectedPasteId) {
      setDirectPaste(null);
      setDirectPasteError(null);
      return;
    }
    if (pastes.some((p) => p.id === selectedPasteId)) {
      setDirectPasteError(null);
      return;
    }
    if (isLoading) return;
    let cancelled = false;
    api
      .getPaste(selectedPasteId, authToken)
      .then(({ paste }) => {
        if (!cancelled) {
          setDirectPaste(paste);
          setDirectPasteError(null);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setDirectPaste(null);
          setDirectPasteError(
            err instanceof Error ? err.message : 'Paste not found.'
          );
        }
      });
    return () => {
      cancelled = true;
    };
  }, [currentPage, selectedPasteId, pastes, isLoading, authToken]);

  // Normalize legacy query URLs or aliases to canonical pretty paths
  useEffect(() => {
    if (initialParsed.shouldNormalize) {
      writeRouteUrl(
        initialParsed.route.page,
        initialParsed.route.pasteId,
        initialParsed.route.username,
        true,
        initialParsed.route.fileId ?? null,
        initialParsed.route.shortCode ?? null
      );
    }
  }, [initialParsed]);

  // Browser Back / Forward sync
  useEffect(() => {
    const handlePopState = () => {
      const { route, shouldNormalize } = parseLocationRoute();
      setCurrentPage(route.page);
      setSelectedPasteId(route.pasteId);
      setSelectedUsername(route.username);
      setSelectedFileId(route.fileId ?? null);
      setSelectedShortCode(route.shortCode ?? null);
      setUnlockedPaste(null);
      if (route.page !== 'add_paste') {
        setForkingPaste(null);
        setEditingPaste(null);
      }
      if (shouldNormalize) {
        writeRouteUrl(
          route.page,
          route.pasteId,
          route.username,
          true,
          route.fileId ?? null,
          route.shortCode ?? null
        );
      }
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const openAuthModal = (mode: 'login' | 'register' = 'login') => {
    setAuthMode(mode);
    setIsAuthModalOpen(true);
  };

  const handleAuthSubmit = async (
    mode: 'login' | 'register',
    username: string,
    password: string
  ) => {
    const res =
      mode === 'register'
        ? await api.register(username, password)
        : await api.login(username, password);
    setAuthToken(res.token);
    setCurrentUser(res.user);
    setUsers((prev) => {
      const exists = prev.some(
        (u) => u.username.toLowerCase() === res.user.username.toLowerCase()
      );
      return exists
        ? prev.map((u) =>
            u.username.toLowerCase() === res.user.username.toLowerCase() ? res.user : u
          )
        : [...prev, res.user];
    });
    await Promise.all([
      refreshData(res.user, res.token),
      refreshMyRequests(res.token),
      refreshNotifications(res.token),
      refreshTicketCounts(res.token),
      refreshBookmarks(res.token),
    ]);
    showToast(
      mode === 'register'
        ? `Account created: ${res.user.username}`
        : `Signed in as ${res.user.username}`
    );
  };

  const handleLogout = async () => {
    const token = authToken;
    setAuthToken(null);
    setCurrentUser(null);
    setBookmarkedPastes([]);
    setMyUpgradeRequests([]);
    setNotifications([]);
    setUnreadCount(0);
    setSupportBadgeCount(0);
    setAdminBadgeCount(0);
    setUnlockedPaste(null);
    setEditingPaste(null);
    try {
      await api.logout(token);
    } catch {
      // ignore network errors on logout
    }
    await refreshData(undefined, null);
    showToast('Signed out');
  };

  const handleSelectPaste = (paste: PasteItem) => {
    setSelectedPasteId(paste.id);
    setSelectedUsername(null);
    setForkingPaste(null);
    setEditingPaste(null);
    setUnlockedPaste(null);
    setDirectPaste(null);
    setDirectPasteError(null);
    setCurrentPage('paste_detail');
    writeRouteUrl('paste_detail', paste.id, null);
    window.scrollTo({ top: 0, behavior: 'smooth' });

    api
      .incrementView(paste.id, authToken)
      .then(({ views, burnedNow }) => {
        setPastes((prev) => prev.map((p) => (p.id === paste.id ? { ...p, views } : p)));
        if (burnedNow) {
          setBurnedPasteIds((prev) => (prev.includes(paste.id) ? prev : [...prev, paste.id]));
        }
      })
      .catch(() => {});
  };

  const handleSelectUser = (username: string) => {
    if (!username || username === 'Anonymous') return;
    if (currentPage !== 'profile') {
      setPreviousPage(currentPage);
    }
    setSelectedUsername(username);
    setCurrentPage('profile');
    writeRouteUrl('profile', null, username);
    window.scrollTo({ top: 0, behavior: 'smooth' });
    if (currentUser && currentUser.username.toLowerCase() === username.toLowerCase()) {
      void refreshBookmarks();
    }
  };

  const handleSaveBio = async (bio: string) => {
    if (!currentUser) {
      openAuthModal('login');
      return;
    }
    try {
      const { user } = await api.updateBio(bio, authToken);
      setCurrentUser(user);
      setUsers((prev) => prev.map((u) => (u.id === user.id ? user : u)));
      showToast('Bio saved');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save bio', 'error');
      throw err;
    }
  };

  const handleSaveAvatar = async (avatarUrl: string) => {
    if (!currentUser) {
      openAuthModal('login');
      return;
    }
    try {
      const { user } = await api.updateAvatar(avatarUrl, authToken);
      setCurrentUser(user);
      setUsers((prev) => prev.map((u) => (u.id === user.id ? user : u)));
      showToast(avatarUrl ? 'Profile picture updated' : 'Profile picture removed');
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Failed to update profile picture',
        'error'
      );
      throw err;
    }
  };

  const handleSaveColor = async (color: string) => {
    if (!currentUser) {
      openAuthModal('login');
      return;
    }
    try {
      const { user } = await api.updateCustomColor(color, authToken);
      setCurrentUser(user);
      setUsers((prev) => prev.map((u) => (u.id === user.id ? user : u)));
      await refreshData(user);
      showToast(color ? 'Username color saved' : 'Username color reset');
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Failed to update username color',
        'error'
      );
      throw err;
    }
  };

  const handleSavePrivacy = async (isPrivate: boolean) => {
    if (!currentUser) {
      openAuthModal('login');
      return;
    }
    try {
      const { user } = await api.updatePrivacy(isPrivate, authToken);
      setCurrentUser(user);
      setUsers((prev) => prev.map((u) => (u.id === user.id ? user : u)));
      await refreshData(user);
      showToast(isPrivate ? 'Profile set to private' : 'Profile set to public');
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Failed to update profile privacy',
        'error'
      );
      throw err;
    }
  };

  const handleChangeUsername = async (newUsername: string) => {
    if (!currentUser) {
      openAuthModal('login');
      return;
    }
    try {
      const { user } = await api.changeUsername(newUsername, authToken);
      setCurrentUser(user);
      setSelectedUsername(user.username);
      if (currentPage === 'profile') {
        writeRouteUrl('profile', null, user.username, true);
      }
      await refreshData(user);
      showToast(`Username updated to ${user.username}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not change username', 'error');
      throw err;
    }
  };

  const handleChangePassword = async (currentPassword: string, newPassword: string) => {
    if (!currentUser) {
      openAuthModal('login');
      return;
    }
    try {
      await api.changePassword(currentPassword, newPassword, authToken);
      showToast('Password updated');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not change password', 'error');
      throw err;
    }
  };

  const handleCreatePaste = async (payload: {
    title: string;
    content: string;
    mimeType: string;
    isPinned: boolean;
    pinColor?: 'orange' | 'blue' | 'purple' | 'gold' | 'red';
    visibility: PasteVisibility;
    expirationOption: ExpirationOption;
    password?: string;
    tags?: string[];
  }) => {
    const { paste } = await api.createPaste(payload, authToken);
    setPastes((prev) => [paste, ...prev]);
    setDirectPaste(paste);
    setUnlockedPaste(paste);
    setSelectedPasteId(paste.id);
    setSelectedUsername(null);
    setForkingPaste(null);
    setEditingPaste(null);
    setCurrentPage('paste_detail');
    writeRouteUrl('paste_detail', paste.id, null);
    void refreshData();
    showToast('Paste saved');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleUpdatePaste = async (
    pasteId: string,
    payload: {
      title: string;
      content: string;
      mimeType: string;
      isPinned: boolean;
      pinColor?: 'orange' | 'blue' | 'purple' | 'gold' | 'red';
      visibility: PasteVisibility;
      expirationOption: ExpirationOption;
      password?: string;
      tags?: string[];
    }
  ) => {
    const { paste } = await api.updatePaste(pasteId, payload, authToken);
    setPastes((prev) => prev.map((p) => (p.id === paste.id ? paste : p)));
    setDirectPaste(paste);
    setUnlockedPaste(paste);
    setSelectedPasteId(paste.id);
    setEditingPaste(null);
    setForkingPaste(null);
    setCurrentPage('paste_detail');
    writeRouteUrl('paste_detail', paste.id, null);
    void refreshData();
    showToast('Paste updated');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleUnlockPaste = async (pasteId: string, password: string) => {
    const { paste, burnedNow } = await api.unlockPaste(pasteId, password, authToken);
    setUnlockedPaste(paste);
    setDirectPaste(paste);
    if (burnedNow) {
      setBurnedPasteIds((prev) => (prev.includes(pasteId) ? prev : [...prev, pasteId]));
    }
  };

  const handleDeletePaste = async (pasteId: string) => {
    if (!currentUser) {
      openAuthModal('login');
      return;
    }
    try {
      await api.deletePaste(pasteId, authToken);
      setPastes((prev) => prev.filter((p) => p.id !== pasteId));
      setDirectPaste(null);
      setUnlockedPaste(null);
      setSelectedPasteId(null);
      setCurrentPage('home');
      writeRouteUrl('home', null, null);
      void refreshData();
      if (currentUser) {
        void refreshBookmarks();
      }
      showToast('Paste deleted');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not delete paste', 'error');
    }
  };

  const handleBumpPaste = async (pasteId: string) => {
    if (!currentUser) {
      openAuthModal('login');
      return;
    }
    try {
      const { paste } = await api.bumpPaste(pasteId, authToken);
      setPastes((prev) => prev.map((p) => (p.id === paste.id ? paste : p)));
      setDirectPaste((prev) => (prev?.id === paste.id ? paste : prev));
      setUnlockedPaste((prev) => (prev?.id === paste.id ? paste : prev));
      showToast('Paste bumped to top');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not bump paste', 'error');
    }
  };

  const handleTransferPaste = async (pasteId: string, targetUsername: string) => {
    if (!currentUser) {
      openAuthModal('login');
      return;
    }
    try {
      const { paste } = await api.transferPaste(pasteId, targetUsername, authToken);
      setPastes((prev) => prev.map((p) => (p.id === paste.id ? paste : p)));
      setDirectPaste((prev) => (prev?.id === paste.id ? paste : prev));
      setUnlockedPaste((prev) => (prev?.id === paste.id ? paste : prev));
      void refreshData(currentUser);
      showToast(`Paste transferred to ${paste.author}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not transfer paste', 'error');
      throw err;
    }
  };

  const handleToggleUpvote = async (pasteId: string) => {
    if (!currentUser) {
      openAuthModal('login');
      return;
    }
    try {
      const { upvotesCount, hasUpvoted } = await api.toggleUpvote(pasteId, authToken);
      const apply = (p: PasteItem): PasteItem =>
        p.id === pasteId ? { ...p, upvotesCount, hasUpvoted } : p;
      setPastes((prev) => prev.map(apply));
      setDirectPaste((prev) => (prev ? apply(prev) : prev));
      setUnlockedPaste((prev) => (prev ? apply(prev) : prev));
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not update upvote', 'error');
    }
  };

  const handleToggleBookmark = async (pasteId: string) => {
    if (!currentUser) {
      openAuthModal('login');
      return;
    }
    try {
      const { hasBookmarked } = await api.toggleBookmark(pasteId, authToken);
      const apply = (p: PasteItem): PasteItem =>
        p.id === pasteId ? { ...p, hasBookmarked } : p;
      setPastes((prev) => prev.map(apply));
      setDirectPaste((prev) => (prev ? apply(prev) : prev));
      setUnlockedPaste((prev) => (prev ? apply(prev) : prev));
      await refreshBookmarks();
      showToast(hasBookmarked ? 'Paste saved to profile' : 'Removed from saved');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not update bookmark', 'error');
    }
  };

  const handleToggleFollow = async (targetUsername: string) => {
    if (!currentUser) {
      openAuthModal('login');
      return;
    }
    try {
      const res = await api.toggleFollow(targetUsername, authToken);
      setCurrentUser((prev) => (prev ? { ...prev, following: res.following } : prev));
      setUsers((prev) =>
        prev.map((u) => {
          if (u.username.toLowerCase() === targetUsername.toLowerCase()) {
            return {
              ...u,
              isFollowing: res.isFollowing,
              followersCount: res.followersCount,
            };
          }
          if (u.username.toLowerCase() === currentUser.username.toLowerCase()) {
            return {
              ...u,
              followingCount: res.following.length,
            };
          }
          return u;
        })
      );
      showToast(res.isFollowing ? `Following ${targetUsername}` : `Unfollowed ${targetUsername}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not update follow', 'error');
    }
  };

  const handleAddComment = async (pasteId: string, text: string, replyToId?: string) => {
    if (!currentUser) {
      openAuthModal('login');
      return;
    }
    try {
      const { paste } = await api.addComment(pasteId, text, authToken, replyToId);
      setPastes((prev) => prev.map((p) => (p.id === paste.id ? paste : p)));
      setDirectPaste((prev) => (prev?.id === paste.id ? paste : prev));
      setUnlockedPaste((prev) => (prev?.id === paste.id ? paste : prev));
      void api.getUsers(authToken).then((r) => setUsers(r.users)).catch(() => {});
      showToast(replyToId ? 'Reply posted' : 'Comment posted');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to post comment', 'error');
    }
  };

  const handleEditComment = async (pasteId: string, commentId: string, text: string) => {
    if (!currentUser) {
      openAuthModal('login');
      return;
    }
    try {
      const { paste } = await api.editComment(pasteId, commentId, text, authToken);
      setPastes((prev) => prev.map((p) => (p.id === paste.id ? paste : p)));
      setDirectPaste((prev) => (prev?.id === paste.id ? paste : prev));
      setUnlockedPaste((prev) => (prev?.id === paste.id ? paste : prev));
      showToast('Comment updated');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update comment', 'error');
      throw err;
    }
  };

  const handleDeleteComment = async (pasteId: string, commentId: string) => {
    if (!currentUser) {
      openAuthModal('login');
      return;
    }
    try {
      const { paste } = await api.deleteComment(pasteId, commentId, authToken);
      setPastes((prev) => prev.map((p) => (p.id === paste.id ? paste : p)));
      setDirectPaste((prev) => (prev?.id === paste.id ? paste : prev));
      setUnlockedPaste((prev) => (prev?.id === paste.id ? paste : prev));
      void api.getUsers(authToken).then((r) => setUsers(r.users)).catch(() => {});
      showToast('Comment deleted');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to delete comment', 'error');
    }
  };

  const handleReportPaste = async (pasteId: string, reason: string, details: string) => {
    try {
      await api.reportPaste(pasteId, { reason, details }, authToken);
      setReportedPasteIds((prev) => (prev.includes(pasteId) ? prev : [...prev, pasteId]));
      showToast('Report saved for review');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to submit report', 'error');
    }
  };

  const handleNavigate = (page: PageView) => {
    setCurrentPage(page);
    if (page !== 'paste_detail') {
      setSelectedPasteId(null);
      setDirectPaste(null);
      setUnlockedPaste(null);
    }
    if (page !== 'profile') {
      setSelectedUsername(null);
    }
    if (page !== 'storage_share') {
      setSelectedFileId(null);
    }
    if (page !== 'short_gate') {
      setSelectedShortCode(null);
    }
    setForkingPaste(null);
    setEditingPaste(null);
    writeRouteUrl(page, null, null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
    if (page === 'home' || page === 'users' || page === 'hall_of_autism' || page === 'admin') {
      void refreshData(currentUser ?? undefined);
    }
    if (page === 'upgrade' && currentUser) {
      void refreshMyRequests();
    }
    if ((page === 'support' || page === 'admin') && currentUser) {
      void refreshTicketCounts();
    }
  };

  const handleForkPaste = (paste: PasteItem) => {
    setForkingPaste(paste);
    setEditingPaste(null);
    setSelectedPasteId(null);
    setSelectedUsername(null);
    setCurrentPage('add_paste');
    writeRouteUrl('add_paste', null, null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleEditPaste = (paste: PasteItem) => {
    setEditingPaste(paste);
    setForkingPaste(null);
    setCurrentPage('add_paste');
    writeRouteUrl('add_paste', null, null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleRequestTier = async (tier: string, note: string) => {
    if (!currentUser) {
      openAuthModal('login');
      return;
    }
    try {
      const { request } = await api.requestUpgrade(tier, note, authToken);
      setMyUpgradeRequests((prev) => [request, ...prev]);
      showToast(`Upgrade request sent for ${tier}`);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Could not submit upgrade request',
        'error'
      );
      throw err;
    }
  };

  const handleAdminClaimed = async () => {
    const me = await api.getMe(authToken);
    setCurrentUser(me.user);
    setHasAdminAccount(true);
    await refreshData(me.user);
  };

  const handleOpenNotification = (item: NotificationItem) => {
    if (!item.read) {
      setNotifications((prev) =>
        prev.map((n) => (n.id === item.id ? { ...n, read: true } : n))
      );
      setUnreadCount((c) => Math.max(0, c - 1));
      void api.markNotificationsRead(item.id, authToken).catch(() => {});
    }
    const target = item.linkUrl || '/';
    if (target.startsWith('/') && !target.startsWith('//')) {
      window.history.pushState({}, '', target);
      const { route } = parseLocationRoute();
      setCurrentPage(route.page);
      setSelectedPasteId(route.pasteId);
      setSelectedUsername(route.username);
      setSelectedFileId(route.fileId ?? null);
      setSelectedShortCode(route.shortCode ?? null);
      setUnlockedPaste(null);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      if (route.page === 'upgrade') {
        void refreshMyRequests();
      }
      if (route.page === 'support' || route.page === 'admin') {
        void refreshTicketCounts();
      }
    }
  };

  const handleMarkAllNotificationsRead = () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    setUnreadCount(0);
    void api.markNotificationsRead(undefined, authToken).catch(() => {});
  };

  const handleSelectTag = (tag: string) => {
    setActiveTag(tag);
    setSelectedPasteId(null);
    setDirectPaste(null);
    setUnlockedPaste(null);
    setCurrentPage('home');
    writeRouteUrl('home', null, null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const navbarUser = currentUser
    ? {
        username: currentUser.username,
        rank: currentUser.rank !== 'Member' ? (currentUser.rank as UserRank) : undefined,
        avatarUrl: currentUser.avatarUrl,
        customColor: currentUser.customColor,
      }
    : null;

  const isStaff =
    currentUser?.rank === 'Admin' ||
    currentUser?.rank === 'Manager' ||
    currentUser?.rank === 'Mod';

  const pageKey = `${currentPage}:${selectedPasteId ?? ''}:${selectedUsername ?? ''}:${selectedFileId ?? ''}:${selectedShortCode ?? ''}:${forkingPaste?.id ?? ''}:${editingPaste?.id ?? ''}`;
  const isStandaloneCloud =
    currentPage === 'storage' || currentPage === 'storage_share' || currentPage === 'links';

  return (
    <MotionConfig reducedMotion="user">
      <div className="relative min-h-dvh overflow-x-clip bg-black text-[#d1d5db] font-sans antialiased selection:bg-[#333333] selection:text-white">
        {!isStandaloneCloud && <ThemeBackdrop theme={siteTheme.theme} />}
        {/* Top Navigation (hidden inside standalone Cloud Drive) */}
        {!isStandaloneCloud && (
          <Navbar
            currentPage={currentPage}
            onNavigate={handleNavigate}
            currentUser={navbarUser}
            onOpenLogin={openAuthModal}
            onLogout={() => void handleLogout()}
            onViewProfile={handleSelectUser}
            showAdminLink={Boolean(isStaff || !hasAdminAccount)}
            notifications={notifications}
            unreadCount={unreadCount}
            onOpenNotification={handleOpenNotification}
            onMarkAllRead={handleMarkAllNotificationsRead}
            onRefreshNotifications={() => {
              void refreshNotifications();
              void refreshTicketCounts();
            }}
            supportBadgeCount={supportBadgeCount}
            adminBadgeCount={adminBadgeCount}
          />
        )}

        {/* Admin-controlled Site Announcement Banner */}
        {!isStandaloneCloud && (() => {
          const bannerKey = `${announcement.message}|${announcement.updatedAt ?? ''}`;
          const shouldShow =
            announcement.enabled &&
            announcement.message.trim().length > 0 &&
            dismissedBannerKey !== bannerKey;
          if (!shouldShow) return null;
          const safeUrl =
            announcement.linkUrl && isSafeInternalOrHttpUrl(announcement.linkUrl)
              ? announcement.linkUrl.trim()
              : '';
          const isInternal = safeUrl.startsWith('/') && !safeUrl.startsWith('//');
          return (
            <div
              role="region"
              aria-label="Site announcement"
              className="border-b border-[#222222] bg-[#0e0e0e]"
            >
              <div className="mx-auto max-w-5xl px-4 py-2 sm:px-6 flex items-center justify-between gap-3 text-xs text-[#e5e5e5]">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 min-w-0">
                  <Megaphone className="h-3.5 w-3.5 text-[#00aaff] shrink-0" />
                  <span className="break-words">{announcement.message}</span>
                  {announcement.linkText && safeUrl && (
                    <a
                      href={safeUrl}
                      target={isInternal ? undefined : '_blank'}
                      rel={isInternal ? undefined : 'noopener noreferrer'}
                      onClick={(e) => {
                        if (!isInternal) return;
                        e.preventDefault();
                        window.history.pushState({}, '', safeUrl);
                        const { route } = parseLocationRoute();
                        setCurrentPage(route.page);
                        setSelectedPasteId(route.pasteId);
                        setSelectedUsername(route.username);
                        setSelectedFileId(route.fileId ?? null);
                        setSelectedShortCode(route.shortCode ?? null);
                        setUnlockedPaste(null);
                      }}
                      className="text-[#00aaff] hover:underline whitespace-nowrap"
                    >
                      {announcement.linkText}
                    </a>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setDismissedBannerKey(bannerKey)}
                  aria-label="Dismiss announcement"
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded text-[#777777] hover:text-white cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          );
        })()}

        {/* Main Pages with snappy transitions */}
        <main
          className={
            isStandaloneCloud
              ? 'relative z-10 w-full min-h-dvh bg-[#050506]'
              : 'relative z-10 w-full pb-safe-nav'
          }
        >
          {loadError && !isLoading && (
            <div className="mx-auto max-w-5xl px-4 pt-4 sm:px-6">
              <div className="flex items-center justify-between gap-3 rounded border border-[#5c1a1a] bg-[#1a0a0a] px-3.5 py-2.5 text-xs text-[#fca5a5]">
                <span>{loadError}</span>
                <button
                  type="button"
                  onClick={() => void refreshData()}
                  className="shrink-0 underline hover:text-white cursor-pointer"
                >
                  Retry
                </button>
              </div>
            </div>
          )}

          <AnimatePresence mode="wait">
            <motion.div
              key={pageKey}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            >
              {currentPage === 'home' && (
                <HomeView
                  pastes={pastes}
                  siteLinks={siteLinks}
                  siteTheme={siteTheme.theme}
                  currentUser={
                    currentUser
                      ? {
                          username: currentUser.username,
                          following: currentUser.following,
                        }
                      : null
                  }
                  activeTag={activeTag}
                  onSelectTag={handleSelectTag}
                  onClearTag={() => setActiveTag(null)}
                  onSelectPaste={handleSelectPaste}
                  onSelectUser={handleSelectUser}
                />
              )}

              {currentPage === 'paste_detail' && isLoading && (
                <div className="mx-auto max-w-md px-4 py-16 text-center text-xs text-[#888888]">
                  Loading paste...
                </div>
              )}

              {currentPage === 'paste_detail' && !isLoading && selectedPaste && (
                <PasteView
                  paste={selectedPaste}
                  users={users}
                  currentUser={navbarUser}
                  hasReported={reportedPasteIds.includes(selectedPaste.id)}
                  burnedAfterView={burnedPasteIds.includes(selectedPaste.id)}
                  onBack={() => handleNavigate('home')}
                  onOpenLogin={openAuthModal}
                  onEditPaste={handleEditPaste}
                  onUnlockPaste={handleUnlockPaste}
                  onBumpPaste={handleBumpPaste}
                  onTransferPaste={handleTransferPaste}
                  onToggleUpvote={handleToggleUpvote}
                  onToggleBookmark={handleToggleBookmark}
                  onForkPaste={handleForkPaste}
                  onDeletePaste={(id) => void handleDeletePaste(id)}
                  onAddComment={(id, text, replyToId) =>
                    void handleAddComment(id, text, replyToId)
                  }
                  onEditComment={handleEditComment}
                  onDeleteComment={(id, cid) => void handleDeleteComment(id, cid)}
                  onReportPaste={(id, reason, details) =>
                    void handleReportPaste(id, reason, details)
                  }
                  onSelectUser={handleSelectUser}
                  onSelectTag={handleSelectTag}
                />
              )}

              {currentPage === 'paste_detail' && !isLoading && !selectedPaste && (
                <div className="mx-auto max-w-md px-4 py-16 text-center">
                  <p className="text-sm font-semibold text-white mb-2">
                    {directPasteError === 'This paste is private.'
                      ? 'Private paste'
                      : 'Paste not found'}
                  </p>
                  <p className="text-xs text-[#888888] mb-5">
                    {directPasteError ||
                      'This paste may have expired, been deleted, or the link is invalid.'}
                  </p>
                  <button
                    type="button"
                    onClick={() => handleNavigate('home')}
                    className="min-h-[40px] rounded border border-[#3a3a3a] bg-[#222222] hover:bg-[#2c2c2c] px-4 text-xs font-medium text-white cursor-pointer"
                  >
                    Back to Home
                  </button>
                </div>
              )}

              {currentPage === 'add_paste' && (
                <AddPasteView
                  onCreatePaste={handleCreatePaste}
                  onUpdatePaste={handleUpdatePaste}
                  currentUser={navbarUser}
                  users={users}
                  onNavigateHome={() => handleNavigate('home')}
                  initialPaste={forkingPaste}
                  editingPaste={editingPaste}
                />
              )}

              {currentPage === 'users' && (
                <UsersView
                  users={users}
                  currentUser={navbarUser}
                  onSelectUser={handleSelectUser}
                />
              )}

              {currentPage === 'profile' && selectedUsername && (
                <ProfileView
                  username={selectedUsername}
                  pastes={pastes}
                  bookmarkedPastes={
                    currentUser &&
                    currentUser.username.toLowerCase() === selectedUsername.toLowerCase()
                      ? bookmarkedPastes
                      : []
                  }
                  users={users}
                  currentUser={
                    currentUser
                      ? {
                          username: currentUser.username,
                          rank:
                            currentUser.rank !== 'Member'
                              ? (currentUser.rank as UserRank)
                              : undefined,
                          avatarUrl: currentUser.avatarUrl,
                          customColor: currentUser.customColor,
                          isPrivate: currentUser.isPrivate,
                          usernameChangesUsed: currentUser.usernameChangesUsed,
                          lastUsernameChangeAt: currentUser.lastUsernameChangeAt,
                        }
                      : null
                  }
                  onSaveBio={handleSaveBio}
                  onSaveAvatar={handleSaveAvatar}
                  onSaveColor={handleSaveColor}
                  onSavePrivacy={handleSavePrivacy}
                  onChangeUsername={handleChangeUsername}
                  onChangePassword={handleChangePassword}
                  onToggleFollow={handleToggleFollow}
                  onOpenLogin={openAuthModal}
                  onSelectUser={handleSelectUser}
                  onSelectPaste={handleSelectPaste}
                  onBack={() => {
                    if (previousPage === 'paste_detail' && selectedPasteId) {
                      setCurrentPage('paste_detail');
                      writeRouteUrl('paste_detail', selectedPasteId, null);
                    } else if (previousPage === 'storage_share' && selectedFileId) {
                      setCurrentPage('storage_share');
                      writeRouteUrl('storage_share', null, null, false, selectedFileId);
                    } else {
                      handleNavigate(previousPage === 'profile' ? 'users' : previousPage);
                    }
                  }}
                  onViewAllUsers={() => handleNavigate('users')}
                  onCreatePaste={() => handleNavigate('add_paste')}
                  onOpenCloudStorage={() => handleNavigate('storage')}
                />
              )}

              {currentPage === 'storage' && (
                <CloudStorageView
                  authToken={authToken}
                  currentUser={
                    currentUser
                      ? {
                          username: currentUser.username,
                          rank:
                            currentUser.rank !== 'Member'
                              ? (currentUser.rank as UserRank)
                              : undefined,
                        }
                      : null
                  }
                  onBack={() => handleNavigate('home')}
                  onOpenLogin={openAuthModal}
                  onOpenShareLink={(fileId) => {
                    setSelectedFileId(fileId);
                    setCurrentPage('storage_share');
                    writeRouteUrl('storage_share', null, null, false, fileId);
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  onOpenPaste={(pasteId) => {
                    setSelectedPasteId(pasteId);
                    setDirectPaste(null);
                    setUnlockedPaste(null);
                    setCurrentPage('paste_detail');
                    writeRouteUrl('paste_detail', pasteId, null);
                    void refreshData();
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  showToast={showToast}
                />
              )}

              {currentPage === 'storage_share' && selectedFileId && (
                <CloudShareView
                  fileId={selectedFileId}
                  authToken={authToken}
                  onBack={() => handleNavigate('home')}
                  onOpenStorage={() => handleNavigate('storage')}
                  onSelectUser={handleSelectUser}
                  showToast={showToast}
                />
              )}

              {currentPage === 'links' && (
                <ShortenerView
                  authToken={authToken}
                  currentUser={navbarUser}
                  onBack={() => handleNavigate('home')}
                  onOpenLogin={openAuthModal}
                  onNavigateUpgrade={() => handleNavigate('upgrade')}
                  showToast={showToast}
                />
              )}

              {currentPage === 'short_gate' && selectedShortCode && (
                <ShortLinkGateView
                  code={selectedShortCode}
                  onBackHome={() => handleNavigate('home')}
                  onOpenShortener={() => handleNavigate('links')}
                  showToast={showToast}
                />
              )}

              {currentPage === 'upgrade' && (
                <UpgradeView
                  currentRank={currentUser?.rank}
                  siteLinks={siteLinks}
                  myRequests={myUpgradeRequests}
                  onRequestTier={handleRequestTier}
                  onOpenLogin={openAuthModal}
                />
              )}

              {currentPage === 'admin' && (
                <AdminView
                  currentUser={navbarUser}
                  authToken={authToken}
                  hasAdminAccount={hasAdminAccount}
                  announcement={announcement}
                  onAnnouncementUpdated={(updated) => {
                    setAnnouncement(updated);
                    setDismissedBannerKey(null);
                  }}
                  siteLinks={siteLinks}
                  onSiteLinksUpdated={(updated) => setSiteLinks(updated)}
                  siteTheme={siteTheme}
                  onSiteThemeUpdated={(updated) => setSiteTheme(updated)}
                  onAdminClaimed={handleAdminClaimed}
                  onOpenLogin={openAuthModal}
                  onOpenPaste={(pasteId) => {
                    setSelectedPasteId(pasteId);
                    setCurrentPage('paste_detail');
                    writeRouteUrl('paste_detail', pasteId, null);
                  }}
                  onSelectUser={handleSelectUser}
                  onDataChanged={() => refreshData(currentUser ?? undefined)}
                  onTicketActivity={() => void refreshTicketCounts()}
                  showToast={showToast}
                />
              )}

              {currentPage === 'hall_of_autism' && (
                <HallOfFameView
                  users={users}
                  pastes={pastes}
                  onSelectUser={handleSelectUser}
                />
              )}

              {currentPage === 'support' && (
                <SupportView
                  currentUser={navbarUser}
                  authToken={authToken}
                  users={users}
                  siteLinks={siteLinks}
                  onOpenLogin={openAuthModal}
                  onSelectUser={handleSelectUser}
                  onTicketActivity={() => void refreshTicketCounts()}
                  showToast={showToast}
                />
              )}

              {currentPage === 'terms' && <TermsView />}
            </motion.div>
          </AnimatePresence>
        </main>

        {/* Real Login & Register Modal */}
        <AuthModal
          isOpen={isAuthModalOpen}
          onClose={() => setIsAuthModalOpen(false)}
          onAuthSubmit={handleAuthSubmit}
          initialMode={authMode}
        />

        {/* Subtle Toast Notification */}
        <AnimatePresence>
          {toast && (
            <motion.div
              role="status"
              aria-live="polite"
              initial={{ opacity: 0, y: 16, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 12, scale: 0.96 }}
              transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
              className="fixed bottom-[68px] md:bottom-5 left-1/2 z-50 -translate-x-1/2 max-w-[calc(100vw-2rem)] flex items-center gap-2 rounded border border-[#333333] bg-[#141414]/95 px-4 py-2.5 text-xs font-medium text-white shadow-2xl backdrop-blur pointer-events-none"
            >
              {toast.type === 'error' ? (
                <AlertCircle className="h-3.5 w-3.5 text-[#ef4444] shrink-0" />
              ) : (
                <Check className="h-3.5 w-3.5 text-[#22c55e] shrink-0" />
              )}
              <span>{toast.message}</span>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </MotionConfig>
  );
}
