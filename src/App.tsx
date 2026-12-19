import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { AlertCircle, Check } from 'lucide-react';
import { PageView, PasteItem, UserProfile, UserRank } from './types';
import { api, AuthUser } from './utils/api';
import { Navbar } from './components/Navbar';
import { HomeView } from './components/HomeView';
import { UsersView } from './components/UsersView';
import { UpgradeView } from './components/UpgradeView';
import { PasteView } from './components/PasteView';
import { AddPasteView } from './components/AddPasteView';
import { TermsView } from './components/TermsView';
import { HallOfFameView } from './components/HallOfFameView';
import { ProfileView } from './components/ProfileView';
import { AuthModal } from './components/AuthModal';

const VALID_PAGES: PageView[] = [
  'home',
  'add_paste',
  'users',
  'upgrade',
  'hall_of_autism',
  'terms',
];

function readRawUrlState(): {
  page: PageView;
  pasteId: string | null;
  username: string | null;
} {
  const params = new URLSearchParams(window.location.search);
  const id = params.get('id');
  const userParam = params.get('user');
  const pageParam = params.get('page') as PageView | null;

  if (id) {
    return { page: 'paste_detail', pasteId: id, username: null };
  }
  if (userParam) {
    return { page: 'profile', pasteId: null, username: userParam };
  }
  if (pageParam && VALID_PAGES.includes(pageParam)) {
    return { page: pageParam, pasteId: null, username: null };
  }
  return { page: 'home', pasteId: null, username: null };
}

function writeLocationUrl(page: PageView, pasteId: string | null, username: string | null) {
  const url = new URL(window.location.href);
  url.searchParams.delete('id');
  url.searchParams.delete('user');
  url.searchParams.delete('page');

  if (page === 'paste_detail' && pasteId) {
    url.searchParams.set('id', pasteId);
  } else if (page === 'profile' && username) {
    url.searchParams.set('user', username);
  } else if (page !== 'home') {
    url.searchParams.set('page', page);
  }

  if (url.toString() !== window.location.href) {
    window.history.pushState({}, '', url);
  }
}

export default function App() {
  const [pastes, setPastes] = useState<PasteItem[]>([]);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Session token lives strictly in React memory (never localStorage/sessionStorage)
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);
  const [reportedPasteIds, setReportedPasteIds] = useState<string[]>([]);

  const initialRoute = useMemo(() => readRawUrlState(), []);
  const [currentPage, setCurrentPage] = useState<PageView>(initialRoute.page);
  const [selectedPasteId, setSelectedPasteId] = useState<string | null>(initialRoute.pasteId);
  const [selectedUsername, setSelectedUsername] = useState<string | null>(initialRoute.username);
  const [previousPage, setPreviousPage] = useState<PageView>('home');
  const [forkingPaste, setForkingPaste] = useState<PasteItem | null>(null);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

  const selectedPaste = useMemo(
    () => (selectedPasteId ? pastes.find((p) => p.id === selectedPasteId) ?? null : null),
    [pastes, selectedPasteId]
  );

  const showToast = useCallback((message: string, type: 'success' | 'error' = 'success') => {
    setToast({ message, type });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 3000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const refreshData = useCallback(async (ensureUser?: UserProfile) => {
    try {
      setLoadError(null);
      const [pastesRes, usersRes] = await Promise.all([
        api.getPastes(),
        api.getUsers(),
      ]);
      setPastes(pastesRes.pastes);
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
  }, []);

  useEffect(() => {
    void refreshData();
  }, [refreshData]);

  // Browser Back / Forward sync
  useEffect(() => {
    const handlePopState = () => {
      const next = readRawUrlState();
      setCurrentPage(next.page);
      setSelectedPasteId(next.pasteId);
      setSelectedUsername(next.username);
      if (next.page !== 'add_paste') {
        setForkingPaste(null);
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
    await refreshData(res.user);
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
    if (token) {
      try {
        await api.logout(token);
      } catch {
        // ignore network errors on logout
      }
    }
    showToast('Signed out');
  };

  const handleSelectPaste = (paste: PasteItem) => {
    setSelectedPasteId(paste.id);
    setSelectedUsername(null);
    setForkingPaste(null);
    setCurrentPage('paste_detail');
    writeLocationUrl('paste_detail', paste.id, null);
    window.scrollTo({ top: 0, behavior: 'smooth' });

    // Increment view count on the server
    api
      .incrementView(paste.id)
      .then(({ views }) => {
        setPastes((prev) =>
          prev.map((p) => (p.id === paste.id ? { ...p, views } : p))
        );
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
    writeLocationUrl('profile', null, username);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSaveBio = async (bio: string) => {
    if (!authToken) {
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
    if (!authToken) {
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

  const handleCreatePaste = async (payload: {
    title: string;
    content: string;
    mimeType: string;
    isPinned: boolean;
    pinColor?: 'orange' | 'blue' | 'purple' | 'gold' | 'red';
  }) => {
    const { paste } = await api.createPaste(payload, authToken);
    setPastes((prev) => [paste, ...prev]);
    setSelectedPasteId(paste.id);
    setSelectedUsername(null);
    setForkingPaste(null);
    setCurrentPage('paste_detail');
    writeLocationUrl('paste_detail', paste.id, null);
    void refreshData();
    showToast('Paste saved');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDeletePaste = async (pasteId: string) => {
    if (!authToken) {
      openAuthModal('login');
      return;
    }
    try {
      await api.deletePaste(pasteId, authToken);
      setPastes((prev) => prev.filter((p) => p.id !== pasteId));
      setSelectedPasteId(null);
      setCurrentPage('home');
      writeLocationUrl('home', null, null);
      void refreshData();
      showToast('Paste deleted');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not delete paste', 'error');
    }
  };

  const handleAddComment = async (pasteId: string, text: string) => {
    if (!authToken) {
      openAuthModal('login');
      return;
    }
    try {
      const { paste } = await api.addComment(pasteId, text, authToken);
      setPastes((prev) => prev.map((p) => (p.id === paste.id ? paste : p)));
      void api.getUsers().then((r) => setUsers(r.users)).catch(() => {});
      showToast('Comment posted');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to post comment', 'error');
    }
  };

  const handleDeleteComment = async (pasteId: string, commentId: string) => {
    if (!authToken) {
      openAuthModal('login');
      return;
    }
    try {
      const { paste } = await api.deleteComment(pasteId, commentId, authToken);
      setPastes((prev) => prev.map((p) => (p.id === paste.id ? paste : p)));
      void api.getUsers().then((r) => setUsers(r.users)).catch(() => {});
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
    }
    if (page !== 'profile') {
      setSelectedUsername(null);
    }
    setForkingPaste(null);
    writeLocationUrl(page, null, null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
    if (page === 'home' || page === 'users' || page === 'hall_of_autism') {
      void refreshData(currentUser ?? undefined);
    }
  };

  const handleForkPaste = (paste: PasteItem) => {
    setForkingPaste(paste);
    setSelectedPasteId(null);
    setSelectedUsername(null);
    setCurrentPage('add_paste');
    writeLocationUrl('add_paste', null, null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSelectTier = async (tier: string) => {
    if (!authToken) {
      openAuthModal('login');
      return;
    }
    try {
      const { user } = await api.upgradeTier(tier, authToken);
      setCurrentUser(user);
      await refreshData();
      showToast(`Account upgraded to [${user.rank}]`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not upgrade account', 'error');
    }
  };

  const navbarUser = currentUser
    ? {
        username: currentUser.username,
        rank: currentUser.rank !== 'Member' ? (currentUser.rank as UserRank) : undefined,
        avatarUrl: currentUser.avatarUrl,
      }
    : null;

  const pageKey = `${currentPage}:${selectedPasteId ?? ''}:${selectedUsername ?? ''}:${forkingPaste?.id ?? ''}`;

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-dvh overflow-x-clip bg-black text-[#d1d5db] font-sans antialiased selection:bg-[#333333] selection:text-white">
        {/* Top Navigation */}
        <Navbar
          currentPage={currentPage}
          onNavigate={handleNavigate}
          currentUser={navbarUser}
          onOpenLogin={openAuthModal}
          onLogout={() => void handleLogout()}
          onViewProfile={handleSelectUser}
        />

        {/* Main Pages with snappy transitions */}
        <main className="w-full pb-safe">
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
                  currentUser={navbarUser}
                  hasReported={reportedPasteIds.includes(selectedPaste.id)}
                  onBack={() => handleNavigate('home')}
                  onOpenLogin={openAuthModal}
                  onForkPaste={handleForkPaste}
                  onDeletePaste={(id) => void handleDeletePaste(id)}
                  onAddComment={(id, text) => void handleAddComment(id, text)}
                  onDeleteComment={(id, cid) => void handleDeleteComment(id, cid)}
                  onReportPaste={(id, reason, details) => void handleReportPaste(id, reason, details)}
                  onSelectUser={handleSelectUser}
                />
              )}

              {currentPage === 'paste_detail' && !isLoading && !selectedPaste && (
                <div className="mx-auto max-w-md px-4 py-16 text-center">
                  <p className="text-sm font-semibold text-white mb-2">Paste not found</p>
                  <p className="text-xs text-[#888888] mb-5">
                    This paste may have been deleted or the link is invalid.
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
                  currentUser={navbarUser}
                  onNavigateHome={() => handleNavigate('home')}
                  initialPaste={forkingPaste}
                />
              )}

              {currentPage === 'users' && (
                <UsersView users={users} onSelectUser={handleSelectUser} />
              )}

              {currentPage === 'profile' && selectedUsername && (
                <ProfileView
                  username={selectedUsername}
                  pastes={pastes}
                  users={users}
                  currentUser={navbarUser}
                  onSaveBio={handleSaveBio}
                  onSaveAvatar={handleSaveAvatar}
                  onSelectPaste={handleSelectPaste}
                  onBack={() => {
                    if (previousPage === 'paste_detail' && selectedPasteId) {
                      setCurrentPage('paste_detail');
                      writeLocationUrl('paste_detail', selectedPasteId, null);
                    } else {
                      handleNavigate(previousPage === 'profile' ? 'users' : previousPage);
                    }
                  }}
                  onViewAllUsers={() => handleNavigate('users')}
                  onCreatePaste={() => handleNavigate('add_paste')}
                />
              )}

              {currentPage === 'upgrade' && (
                <UpgradeView
                  currentRank={currentUser?.rank}
                  onSelectTier={(tier) => void handleSelectTier(tier)}
                />
              )}

              {currentPage === 'hall_of_autism' && (
                <HallOfFameView
                  users={users}
                  pastes={pastes}
                  onSelectUser={handleSelectUser}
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
              className="fixed bottom-5 left-1/2 z-50 -translate-x-1/2 flex items-center gap-2 rounded border border-[#333333] bg-[#141414]/95 px-4 py-2.5 text-xs font-medium text-white shadow-2xl backdrop-blur pointer-events-none whitespace-nowrap"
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
