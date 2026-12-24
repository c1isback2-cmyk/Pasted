import React, { useState, useEffect, useRef } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Bell, CheckCheck, HardDrive, Home, LifeBuoy, LogIn, Menu, PlusSquare, User as UserIcon, Users, X } from 'lucide-react';
import { NotificationItem, PageView, UserRank } from '../types';
import { renderUserBadge } from '../utils/ranks';
import { UserAvatar } from './UserAvatar';

interface NavbarProps {
  currentPage: PageView;
  onNavigate: (page: PageView) => void;
  currentUser?: { username: string; rank?: UserRank; avatarUrl?: string; customColor?: string } | null;
  onOpenLogin: (mode?: 'login' | 'register') => void;
  onLogout: () => void;
  onViewProfile: (username: string) => void;
  showAdminLink?: boolean;
  notifications?: NotificationItem[];
  unreadCount?: number;
  onOpenNotification?: (item: NotificationItem) => void;
  onMarkAllRead?: () => void;
  onRefreshNotifications?: () => void;
  supportBadgeCount?: number;
  adminBadgeCount?: number;
}

function formatTimeAgo(iso: string): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return 'just now';
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h`;
  const days = Math.floor(hrs / 24);
  if (days < 30) return `${days}d`;
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

const NAV_ITEMS: { label: string; page: PageView }[] = [
  { label: 'Home', page: 'home' },
  { label: 'Add Paste', page: 'add_paste' },
  { label: 'Cloud', page: 'storage' },
  { label: 'Links', page: 'links' },
  { label: 'Users', page: 'users' },
  { label: 'Upgrade', page: 'upgrade' },
  { label: 'Hall of Autism', page: 'hall_of_autism' },
  { label: 'Support', page: 'support' },
  { label: 'Terms of Service', page: 'terms' },
];

export const Navbar: React.FC<NavbarProps> = ({
  currentPage,
  onNavigate,
  currentUser,
  onOpenLogin,
  onLogout,
  onViewProfile,
  showAdminLink = false,
  notifications = [],
  unreadCount = 0,
  onOpenNotification,
  onMarkAllRead,
  onRefreshNotifications,
  supportBadgeCount = 0,
  adminBadgeCount = 0,
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const notifRef = useRef<HTMLDivElement | null>(null);

  const visibleNavItems = showAdminLink
    ? [...NAV_ITEMS, { label: 'Admin', page: 'admin' as PageView }]
    : NAV_ITEMS;

  useEffect(() => {
    setMobileMenuOpen(false);
    setNotifOpen(false);
  }, [currentPage]);

  useEffect(() => {
    if (!notifOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setNotifOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [notifOpen]);

  const handleToggleNotif = () => {
    setNotifOpen((prev) => {
      const next = !prev;
      if (next) onRefreshNotifications?.();
      return next;
    });
  };

  const handleNavClick = (page: PageView) => {
    onNavigate(page);
    setMobileMenuOpen(false);
  };

  return (
    <>
    <header className="sticky top-0 z-40 bg-black/95 backdrop-blur-md text-[#d1d5db] border-b border-[#1c1c1c] pt-safe">
      <div className="mx-auto flex h-12 md:h-14 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 lg:gap-8">
        {/* Zone 1: Brand Wordmark */}
        <motion.button
          whileTap={{ scale: 0.96 }}
          onClick={() => handleNavClick('home')}
          className="text-lg font-bold tracking-tight text-white hover:opacity-90 cursor-pointer whitespace-nowrap shrink-0 min-h-[44px] flex items-center"
        >
          WDNC
        </motion.button>

        {/* Zone 2: Desktop Navigation Links with sliding underline */}
        <nav className="hidden md:flex items-center gap-3.5 lg:gap-5 text-[13px]">
          {visibleNavItems.map((item) => {
            const isActive = currentPage === item.page;
            const badgeCount =
              item.page === 'support'
                ? supportBadgeCount
                : item.page === 'admin'
                  ? adminBadgeCount
                  : 0;
            return (
              <button
                key={item.page}
                onClick={() => handleNavClick(item.page)}
                className={`relative py-1 cursor-pointer transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 ${
                  isActive ? 'text-white font-medium' : 'text-[#888888] hover:text-white'
                }`}
              >
                {item.page === 'terms' ? (
                  <>
                    <span className="xl:hidden">Terms</span>
                    <span className="hidden xl:inline">{item.label}</span>
                  </>
                ) : item.page === 'hall_of_autism' ? (
                  <>
                    <span className="xl:hidden">HoA</span>
                    <span className="hidden xl:inline">{item.label}</span>
                  </>
                ) : (
                  item.label
                )}
                {badgeCount > 0 && (
                  <span
                    aria-label={
                      item.page === 'support'
                        ? `${badgeCount} answered ticket${badgeCount === 1 ? '' : 's'}`
                        : `${badgeCount} open ticket${badgeCount === 1 ? '' : 's'}`
                    }
                    className={`min-w-[16px] h-[16px] px-1 rounded-full text-[10px] font-semibold leading-[16px] text-center tabular-nums ${
                      item.page === 'support'
                        ? 'bg-[#00aaff]/20 text-[#38bdf8] border border-[#00aaff]/40'
                        : 'bg-[#22c55e]/15 text-[#4ade80] border border-[#22c55e]/35'
                    }`}
                  >
                    {badgeCount > 99 ? '99+' : badgeCount}
                  </span>
                )}
                {isActive && (
                  <motion.span
                    layoutId="nav-active-underline"
                    transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                    className="absolute left-0 right-0 -bottom-[17px] h-[2px] bg-white"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Notification Bell + Desktop Auth / Mobile Compact Controls */}
        <div className="flex items-center gap-2 shrink-0">
          {currentUser && (
            <div ref={notifRef} className="relative">
              <button
                type="button"
                onClick={handleToggleNotif}
                aria-label={
                  unreadCount > 0
                    ? `Notifications (${unreadCount} unread)`
                    : 'Notifications'
                }
                aria-expanded={notifOpen}
                className="relative flex h-10 w-10 md:h-8 md:w-8 items-center justify-center rounded text-[#999999] hover:text-white hover:bg-[#141414] cursor-pointer transition-colors"
              >
                <Bell className="h-4 w-4" />
                {unreadCount > 0 && (
                  <span className="absolute top-1.5 right-1.5 md:top-0.5 md:right-0.5 min-w-[14px] h-[14px] px-1 rounded-full bg-[#dc2626] text-[9px] font-bold leading-[14px] text-white text-center tabular-nums">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </button>

              <AnimatePresence>
                {notifOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: -6, scale: 0.97 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -4, scale: 0.97 }}
                    transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
                    style={{ transformOrigin: 'top right' }}
                    className="fixed left-3 right-3 top-[54px] md:absolute md:left-auto md:right-0 md:top-full md:mt-2 md:w-80 rounded border border-[#2b2b2b] bg-[#101010] shadow-2xl z-50 overflow-hidden"
                  >
                    <div className="flex items-center justify-between border-b border-[#222222] px-3 py-2 text-xs">
                      <span className="font-semibold text-white">Notifications</span>
                      {unreadCount > 0 && onMarkAllRead && (
                        <button
                          type="button"
                          onClick={onMarkAllRead}
                          className="min-h-[36px] md:min-h-[26px] px-1.5 inline-flex items-center gap-1 text-[11px] text-[#00aaff] hover:underline cursor-pointer"
                        >
                          <CheckCheck className="h-3.5 w-3.5" />
                          <span>Mark all read</span>
                        </button>
                      )}
                    </div>

                    <div className="max-h-[65dvh] md:max-h-80 overflow-y-auto divide-y divide-[#1a1a1a]">
                      {notifications.length === 0 ? (
                        <p className="px-4 py-8 text-center text-xs text-[#777777]">
                          No notifications yet.
                        </p>
                      ) : (
                        notifications.map((item) => (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => {
                              onOpenNotification?.(item);
                              setNotifOpen(false);
                            }}
                            className={`w-full min-h-[48px] text-left px-3 py-2.5 hover:bg-[#191919] transition-colors cursor-pointer ${
                              item.read ? 'opacity-70' : 'bg-[#141414]'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <span className="text-xs font-medium text-white flex items-center gap-1.5 min-w-0">
                                {!item.read && (
                                  <span
                                    className="h-1.5 w-1.5 rounded-full bg-[#00aaff] shrink-0"
                                    aria-label="Unread"
                                  />
                                )}
                                <span className="truncate">{item.title}</span>
                              </span>
                              <span className="text-[10px] text-[#666666] whitespace-nowrap tabular-nums shrink-0">
                                {formatTimeAgo(item.createdAt)}
                              </span>
                            </div>
                            <p className="mt-1 text-[11px] text-[#aaaaaa] leading-snug break-words">
                              {item.message}
                            </p>
                          </button>
                        ))
                      )}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          )}

          {/* Desktop Auth */}
          <div className="hidden md:flex items-center gap-4 text-[13px]">
            {currentUser ? (
              <div className="flex items-center gap-3 whitespace-nowrap shrink-0">
                <button
                  type="button"
                  onClick={() => onViewProfile(currentUser.username)}
                  className="inline-flex items-center gap-2 text-xs cursor-pointer hover:opacity-90 transition-opacity"
                  title="View your profile"
                >
                  <UserAvatar
                    username={currentUser.username}
                    rank={currentUser.rank}
                    avatarUrl={currentUser.avatarUrl}
                    size="xs"
                  />
                  {renderUserBadge(currentUser.username, currentUser.rank, currentUser.customColor)}
                </button>
                <button
                  onClick={onLogout}
                  className="text-[#888888] hover:text-white cursor-pointer text-xs whitespace-nowrap shrink-0 transition-colors"
                >
                  Logout
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-4">
                <button
                  onClick={() => onOpenLogin('login')}
                  className="text-[#888888] hover:text-white cursor-pointer whitespace-nowrap shrink-0 transition-colors"
                >
                  Login
                </button>
                <motion.button
                  whileTap={{ scale: 0.96 }}
                  onClick={() => onOpenLogin('register')}
                  className="rounded border border-[#333333] bg-[#141414] hover:bg-[#222222] px-3 py-1.5 text-white cursor-pointer transition-colors whitespace-nowrap shrink-0"
                >
                  Register
                </motion.button>
              </div>
            )}
          </div>

          {/* Mobile Quick Add Paste + Hamburger */}
          <div className="flex md:hidden items-center gap-1.5">
            <motion.button
              whileTap={{ scale: 0.95 }}
              onClick={() => handleNavClick('add_paste')}
              className="min-h-[40px] rounded border border-[#333333] bg-[#141414] px-3 text-xs font-medium text-white active:bg-[#262626] whitespace-nowrap shrink-0"
            >
              + Paste
            </motion.button>
            <motion.button
              whileTap={{ scale: 0.92 }}
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={mobileMenuOpen}
              className="flex h-11 w-11 items-center justify-center rounded text-[#cccccc] hover:bg-[#141414] hover:text-white active:bg-[#222222]"
            >
              <AnimatePresence mode="wait" initial={false}>
                <motion.span
                  key={mobileMenuOpen ? 'close' : 'menu'}
                  initial={{ opacity: 0, rotate: -45, scale: 0.8 }}
                  animate={{ opacity: 1, rotate: 0, scale: 1 }}
                  exit={{ opacity: 0, rotate: 45, scale: 0.8 }}
                  transition={{ duration: 0.14 }}
                  className="flex items-center justify-center"
                >
                  {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
                </motion.span>
              </AnimatePresence>
            </motion.button>
          </div>
        </div>
      </div>

      {/* Animated Mobile Dropdown Navigation Drawer */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className="md:hidden max-h-[calc(100dvh-48px)] overflow-y-auto border-t border-[#1c1c1c] bg-black px-4 pb-6 pt-2 shadow-2xl"
          >
            <nav className="flex flex-col divide-y divide-[#141414]">
              {visibleNavItems.map((item, idx) => {
                const badgeCount =
                  item.page === 'support'
                    ? supportBadgeCount
                    : item.page === 'admin'
                      ? adminBadgeCount
                      : 0;
                return (
                  <motion.button
                    key={item.page}
                    initial={{ opacity: 0, x: -6 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ duration: 0.16, delay: idx * 0.025 }}
                    onClick={() => handleNavClick(item.page)}
                    className={`flex min-h-[44px] w-full items-center justify-between px-1 text-left text-sm transition-colors ${
                      currentPage === item.page
                        ? 'text-white font-semibold'
                        : 'text-[#999999] active:text-white'
                    }`}
                  >
                    <span className="inline-flex items-center gap-2">
                      <span>{item.label}</span>
                      {badgeCount > 0 && (
                        <span
                          className={`min-w-[18px] h-[18px] px-1.5 rounded-full text-[10px] font-semibold leading-[18px] text-center tabular-nums ${
                            item.page === 'support'
                              ? 'bg-[#00aaff]/20 text-[#38bdf8] border border-[#00aaff]/40'
                              : 'bg-[#22c55e]/15 text-[#4ade80] border border-[#22c55e]/35'
                          }`}
                        >
                          {badgeCount > 99 ? '99+' : badgeCount}
                        </span>
                      )}
                    </span>
                    {currentPage === item.page && (
                      <span className="text-xs text-[#666666]">Current</span>
                    )}
                  </motion.button>
                );
              })}
            </nav>

            <div className="mt-3 border-t border-[#1c1c1c] pt-3">
              {currentUser ? (
                <div className="flex items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      onViewProfile(currentUser.username);
                      setMobileMenuOpen(false);
                    }}
                    className="min-h-[44px] flex items-center gap-2 text-sm truncate min-w-0 cursor-pointer text-left"
                  >
                    <UserAvatar
                      username={currentUser.username}
                      rank={currentUser.rank}
                      avatarUrl={currentUser.avatarUrl}
                      size="sm"
                    />
                    {renderUserBadge(currentUser.username, currentUser.rank, currentUser.customColor)}
                  </button>
                  <button
                    onClick={() => {
                      onLogout();
                      setMobileMenuOpen(false);
                    }}
                    className="min-h-[44px] rounded border border-[#333333] bg-[#141414] px-4 text-xs font-medium text-white active:bg-[#262626] shrink-0"
                  >
                    Logout
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    onClick={() => {
                      setMobileMenuOpen(false);
                      onOpenLogin('login');
                    }}
                    className="min-h-[44px] rounded border border-[#333333] bg-[#141414] text-sm font-medium text-white active:bg-[#222222]"
                  >
                    Login
                  </button>
                  <button
                    onClick={() => {
                      setMobileMenuOpen(false);
                      onOpenLogin('register');
                    }}
                    className="min-h-[44px] rounded border border-[#444444] bg-[#242424] text-sm font-semibold text-white active:bg-[#303030]"
                  >
                    Register
                  </button>
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </header>

    {/* Mobile Bottom Thumb-Zone Navigation Bar */}
    <nav
      aria-label="Mobile quick navigation"
      className="md:hidden fixed bottom-0 inset-x-0 z-40 border-t border-[#1e1e1e] bg-black/95 backdrop-blur-md pb-[env(safe-area-inset-bottom)]"
    >
      <div className="grid grid-cols-5 h-[52px]">
        <button
          type="button"
          onClick={() => handleNavClick('home')}
          className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition-colors cursor-pointer ${
            currentPage === 'home' ? 'text-white' : 'text-[#777777] active:text-white'
          }`}
        >
          <Home className="h-4 w-4" />
          <span>Home</span>
        </button>

        <button
          type="button"
          onClick={() => handleNavClick('storage')}
          className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition-colors cursor-pointer ${
            currentPage === 'storage' || currentPage === 'storage_share'
              ? 'text-white'
              : 'text-[#777777] active:text-white'
          }`}
        >
          <HardDrive className="h-4 w-4" />
          <span>Cloud</span>
        </button>

        <button
          type="button"
          onClick={() => handleNavClick('add_paste')}
          className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition-colors cursor-pointer ${
            currentPage === 'add_paste' ? 'text-[#00aaff]' : 'text-[#cccccc] active:text-white'
          }`}
        >
          <PlusSquare className="h-4 w-4" />
          <span>Paste</span>
        </button>

        <button
          type="button"
          onClick={() => handleNavClick('support')}
          className={`relative flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition-colors cursor-pointer ${
            currentPage === 'support' ? 'text-white' : 'text-[#777777] active:text-white'
          }`}
        >
          <span className="relative">
            <LifeBuoy className="h-4 w-4" />
            {supportBadgeCount > 0 && (
              <span className="absolute -top-1 -right-2 min-w-[14px] h-[14px] px-1 rounded-full bg-[#00aaff] text-[9px] font-bold leading-[14px] text-black text-center tabular-nums">
                {supportBadgeCount > 9 ? '9+' : supportBadgeCount}
              </span>
            )}
          </span>
          <span>Support</span>
        </button>

        {currentUser ? (
          <button
            type="button"
            onClick={() => {
              setMobileMenuOpen(false);
              onViewProfile(currentUser.username);
            }}
            className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition-colors cursor-pointer ${
              currentPage === 'profile' ? 'text-white' : 'text-[#777777] active:text-white'
            }`}
          >
            <UserIcon className="h-4 w-4" />
            <span className="max-w-[56px] truncate">Profile</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => {
              setMobileMenuOpen(false);
              onOpenLogin('login');
            }}
            className="flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium text-[#777777] active:text-white transition-colors cursor-pointer"
          >
            <LogIn className="h-4 w-4" />
            <span>Login</span>
          </button>
        )}
      </div>
    </nav>
    </>
  );
};
