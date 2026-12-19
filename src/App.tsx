import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { Check } from 'lucide-react';
import { PageView, PasteComment, PasteItem, UserProfile, UserRank } from './types';
import { INITIAL_PASTES } from './utils/initialData';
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

const STORAGE_KEY = 'doxbin_pastes_db_v2';
const USER_KEY = 'doxbin_user_session';
const BIOS_KEY = 'wdnc_user_bios_v1';
const REGISTERED_USERS_KEY = 'wdnc_registered_users_v1';
const REPORTS_KEY = 'wdnc_reports_v1';

const VALID_PAGES: PageView[] = [
  'home',
  'add_paste',
  'users',
  'upgrade',
  'hall_of_autism',
  'terms',
];

export interface PasteReport {
  id: string;
  pasteId: string;
  reason: string;
  details: string;
  reporter: string;
  createdAt: string;
}

function readLocationState(allPastes: PasteItem[]): {
  page: PageView;
  pasteId: string | null;
  username: string | null;
} {
  const params = new URLSearchParams(window.location.search);
  const id = params.get('id');
  const userParam = params.get('user');
  const pageParam = params.get('page') as PageView | null;

  if (id && allPastes.some((p) => p.id === id)) {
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

function generateNumericId(username: string): number {
  let hash = 0;
  const lower = username.toLowerCase();
  for (let i = 0; i < lower.length; i++) {
    hash = (hash * 31 + lower.charCodeAt(i)) % 900000;
  }
  return 100000 + Math.abs(hash);
}

export default function App() {
  const [pastes, setPastes] = useState<PasteItem[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) return JSON.parse(saved);
    } catch {}
    return INITIAL_PASTES;
  });

  const [registeredUsers, setRegisteredUsers] = useState<UserProfile[]>(() => {
    try {
      const saved = localStorage.getItem(REGISTERED_USERS_KEY);
      if (saved) return JSON.parse(saved);
    } catch {}
    return [];
  });

  const [reports, setReports] = useState<PasteReport[]>(() => {
    try {
      const saved = localStorage.getItem(REPORTS_KEY);
      if (saved) return JSON.parse(saved);
    } catch {}
    return [];
  });

  const [bios, setBios] = useState<Record<string, string>>(() => {
    try {
      const saved = localStorage.getItem(BIOS_KEY);
      if (saved) return JSON.parse(saved);
    } catch {}
    return {};
  });

  const [currentUser, setCurrentUser] = useState<{ username: string; rank?: UserRank } | null>(() => {
    try {
      const saved = localStorage.getItem(USER_KEY);
      if (saved) return JSON.parse(saved);
    } catch {}
    return null;
  });

  const initialRoute = useMemo(() => readLocationState(pastes), []);
  const [currentPage, setCurrentPage] = useState<PageView>(initialRoute.page);
  const [selectedPasteId, setSelectedPasteId] = useState<string | null>(initialRoute.pasteId);
  const [selectedUsername, setSelectedUsername] = useState<string | null>(initialRoute.username);
  const [previousPage, setPreviousPage] = useState<PageView>('home');
  const [forkingPaste, setForkingPaste] = useState<PasteItem | null>(null);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [toast, setToast] = useState<string | null>(null);

  const selectedPaste = useMemo(
    () => (selectedPasteId ? pastes.find((p) => p.id === selectedPasteId) ?? null : null),
    [pastes, selectedPasteId]
  );

  const showToast = useCallback((message: string) => {
    setToast(message);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 2800);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const openAuthModal = (mode: 'login' | 'register' = 'login') => {
    setAuthMode(mode);
    setIsAuthModalOpen(true);
  };

  // Persist state to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(pastes));
    } catch {}
  }, [pastes]);

  useEffect(() => {
    try {
      localStorage.setItem(REGISTERED_USERS_KEY, JSON.stringify(registeredUsers));
    } catch {}
  }, [registeredUsers]);

  useEffect(() => {
    try {
      localStorage.setItem(REPORTS_KEY, JSON.stringify(reports));
    } catch {}
  }, [reports]);

  useEffect(() => {
    try {
      if (currentUser) {
        localStorage.setItem(USER_KEY, JSON.stringify(currentUser));
      } else {
        localStorage.removeItem(USER_KEY);
      }
    } catch {}
  }, [currentUser]);

  useEffect(() => {
    try {
      localStorage.setItem(BIOS_KEY, JSON.stringify(bios));
    } catch {}
  }, [bios]);

  // Browser Back / Forward sync
  useEffect(() => {
    const handlePopState = () => {
      const next = readLocationState(pastes);
      setCurrentPage(next.page);
      setSelectedPasteId(next.pasteId);
      setSelectedUsername(next.username);
      if (next.page !== 'add_paste') {
        setForkingPaste(null);
      }
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [pastes]);

  const upsertRegisteredUser = useCallback((username: string, rank?: UserRank) => {
    const clean = username.trim();
    if (!clean || clean.toLowerCase() === 'anonymous') return;
    const resolvedRank: UserRank = rank || 'Member';
    const joinedDate = new Date().toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });

    setRegisteredUsers((prev) => {
      const idx = prev.findIndex((u) => u.username.toLowerCase() === clean.toLowerCase());
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = { ...next[idx], rank: resolvedRank };
        return next;
      }
      return [
        ...prev,
        {
          id: generateNumericId(clean),
          username: clean,
          rank: resolvedRank,
          pastesCount: 0,
          commentsCount: 0,
          joinedDate,
        },
      ];
    });
  }, []);

  const handleLogin = (user: { username: string; rank?: UserRank }) => {
    setCurrentUser(user);
    upsertRegisteredUser(user.username, user.rank);
    showToast(`Signed in as ${user.username}`);
  };

  const handleLogout = () => {
    setCurrentUser(null);
    showToast('Signed out');
  };

  const handleSelectPaste = (paste: PasteItem) => {
    setPastes((prev) =>
      prev.map((p) => (p.id === paste.id ? { ...p, views: p.views + 1 } : p))
    );
    setSelectedPasteId(paste.id);
    setSelectedUsername(null);
    setForkingPaste(null);
    setCurrentPage('paste_detail');
    writeLocationUrl('paste_detail', paste.id, null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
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

  const handleSaveBio = (username: string, bio: string) => {
    setBios((prev) => ({
      ...prev,
      [username.toLowerCase()]: bio,
    }));
    showToast('Bio updated');
  };

  const handlePasteCreated = (newPaste: PasteItem) => {
    setPastes((prev) => [newPaste, ...prev]);
    setSelectedPasteId(newPaste.id);
    setSelectedUsername(null);
    setForkingPaste(null);
    setCurrentPage('paste_detail');
    writeLocationUrl('paste_detail', newPaste.id, null);
    showToast('Paste published');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDeletePaste = (pasteId: string) => {
    setPastes((prev) => prev.filter((p) => p.id !== pasteId));
    setSelectedPasteId(null);
    setCurrentPage('home');
    writeLocationUrl('home', null, null);
    showToast('Paste deleted');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleAddComment = (pasteId: string, text: string) => {
    if (!currentUser) {
      openAuthModal('login');
      return;
    }
    const clean = text.trim();
    if (!clean) return;

    const newComment: PasteComment = {
      id: `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      author: currentUser.username,
      rank: currentUser.rank,
      createdAt: new Date().toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      }),
      text: clean,
    };

    setPastes((prev) =>
      prev.map((p) => {
        if (p.id !== pasteId) return p;
        const comments = [...(p.comments ?? []), newComment];
        return {
          ...p,
          comments,
          commentsCount: p.commentsCount + 1,
        };
      })
    );
    showToast('Comment posted');
  };

  const handleDeleteComment = (pasteId: string, commentId: string) => {
    setPastes((prev) =>
      prev.map((p) => {
        if (p.id !== pasteId) return p;
        const comments = (p.comments ?? []).filter((c) => c.id !== commentId);
        return {
          ...p,
          comments,
          commentsCount: Math.max(0, p.commentsCount - 1),
        };
      })
    );
    showToast('Comment deleted');
  };

  const handleReportPaste = (pasteId: string, reason: string, details: string) => {
    const newReport: PasteReport = {
      id: `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      pasteId,
      reason,
      details: details.trim(),
      reporter: currentUser?.username || 'Anonymous',
      createdAt: new Date().toISOString(),
    };
    setReports((prev) => [newReport, ...prev]);
    showToast('Report submitted for review');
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
  };

  const handleForkPaste = (paste: PasteItem) => {
    setForkingPaste(paste);
    setSelectedPasteId(null);
    setSelectedUsername(null);
    setCurrentPage('add_paste');
    writeLocationUrl('add_paste', null, null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSelectTier = (tier: string) => {
    if (!currentUser) {
      openAuthModal('login');
      return;
    }
    const nextRank = tier as UserRank;
    setCurrentUser({ ...currentUser, rank: nextRank });
    upsertRegisteredUser(currentUser.username, nextRank);
    showToast(`Account upgraded to [${tier}]`);
  };

  const pageKey = `${currentPage}:${selectedPasteId ?? ''}:${selectedUsername ?? ''}:${forkingPaste?.id ?? ''}`;

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-dvh overflow-x-clip bg-black text-[#d1d5db] font-sans antialiased selection:bg-[#333333] selection:text-white">
        {/* Top Navigation */}
        <Navbar
          currentPage={currentPage}
          onNavigate={handleNavigate}
          currentUser={currentUser}
          onOpenLogin={openAuthModal}
          onLogout={handleLogout}
          onViewProfile={handleSelectUser}
        />

        {/* Main Pages with snappy transitions */}
        <main className="w-full pb-safe">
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

              {currentPage === 'paste_detail' && selectedPaste && (
                <PasteView
                  paste={selectedPaste}
                  currentUser={currentUser}
                  hasReported={reports.some((r) => r.pasteId === selectedPaste.id)}
                  onBack={() => handleNavigate('home')}
                  onOpenLogin={openAuthModal}
                  onForkPaste={handleForkPaste}
                  onDeletePaste={handleDeletePaste}
                  onAddComment={handleAddComment}
                  onDeleteComment={handleDeleteComment}
                  onReportPaste={handleReportPaste}
                  onSelectUser={handleSelectUser}
                />
              )}

              {currentPage === 'paste_detail' && !selectedPaste && (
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
                  onPasteCreated={handlePasteCreated}
                  currentUser={currentUser}
                  onNavigateHome={() => handleNavigate('home')}
                  initialPaste={forkingPaste}
                />
              )}

              {currentPage === 'users' && (
                <UsersView
                  pastes={pastes}
                  registeredUsers={registeredUsers}
                  onSelectUser={handleSelectUser}
                />
              )}

              {currentPage === 'profile' && selectedUsername && (
                <ProfileView
                  username={selectedUsername}
                  pastes={pastes}
                  registeredUsers={registeredUsers}
                  currentUser={currentUser}
                  bios={bios}
                  onSaveBio={handleSaveBio}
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
                  onSelectTier={handleSelectTier}
                />
              )}

              {currentPage === 'hall_of_autism' && (
                <HallOfFameView onSelectUser={handleSelectUser} />
              )}

              {currentPage === 'terms' && <TermsView />}
            </motion.div>
          </AnimatePresence>
        </main>

        {/* Login & Register Modal */}
        <AuthModal
          isOpen={isAuthModalOpen}
          onClose={() => setIsAuthModalOpen(false)}
          onLogin={handleLogin}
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
              <Check className="h-3.5 w-3.5 text-[#22c55e] shrink-0" />
              <span>{toast}</span>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </MotionConfig>
  );
}
