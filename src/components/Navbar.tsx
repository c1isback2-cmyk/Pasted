import React, { useState, useEffect } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Menu, X } from 'lucide-react';
import { PageView, UserRank } from '../types';
import { renderUserBadge } from '../utils/ranks';
import { UserAvatar } from './UserAvatar';

interface NavbarProps {
  currentPage: PageView;
  onNavigate: (page: PageView) => void;
  currentUser?: { username: string; rank?: UserRank; avatarUrl?: string } | null;
  onOpenLogin: (mode?: 'login' | 'register') => void;
  onLogout: () => void;
  onViewProfile: (username: string) => void;
  showAdminLink?: boolean;
}

const NAV_ITEMS: { label: string; page: PageView }[] = [
  { label: 'Home', page: 'home' },
  { label: 'Add Paste', page: 'add_paste' },
  { label: 'Users', page: 'users' },
  { label: 'Upgrade', page: 'upgrade' },
  { label: 'Hall of Autism', page: 'hall_of_autism' },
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
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const visibleNavItems = showAdminLink
    ? [...NAV_ITEMS, { label: 'Admin', page: 'admin' as PageView }]
    : NAV_ITEMS;

  useEffect(() => {
    setMobileMenuOpen(false);
  }, [currentPage]);

  const handleNavClick = (page: PageView) => {
    onNavigate(page);
    setMobileMenuOpen(false);
  };

  return (
    <header className="sticky top-0 z-40 bg-black/95 backdrop-blur-md text-[#d1d5db] border-b border-[#1c1c1c] pt-safe">
      <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:gap-8">
        {/* Zone 1: Brand Wordmark */}
        <motion.button
          whileTap={{ scale: 0.96 }}
          onClick={() => handleNavClick('home')}
          className="text-lg font-bold tracking-tight text-white hover:opacity-90 cursor-pointer whitespace-nowrap shrink-0 min-h-[44px] flex items-center"
        >
          WDNC
        </motion.button>

        {/* Zone 2: Desktop Navigation Links with sliding underline */}
        <nav className="hidden md:flex items-center gap-5 lg:gap-6 text-[13px]">
          {visibleNavItems.map((item) => {
            const isActive = currentPage === item.page;
            return (
              <button
                key={item.page}
                onClick={() => handleNavClick(item.page)}
                className={`relative py-1 cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                  isActive ? 'text-white font-medium' : 'text-[#888888] hover:text-white'
                }`}
              >
                {item.page === 'terms' ? (
                  <>
                    <span className="xl:hidden">Terms</span>
                    <span className="hidden xl:inline">{item.label}</span>
                  </>
                ) : (
                  item.label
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

        {/* Zone 3: Desktop Auth / Mobile Compact Controls */}
        <div className="flex items-center gap-2 shrink-0">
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
                  {renderUserBadge(currentUser.username, currentUser.rank)}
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
            className="md:hidden border-t border-[#1c1c1c] bg-black px-4 pb-4 pt-2 shadow-2xl"
          >
            <nav className="flex flex-col divide-y divide-[#141414]">
              {visibleNavItems.map((item, idx) => (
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
                  <span>{item.label}</span>
                  {currentPage === item.page && (
                    <span className="text-xs text-[#666666]">Current</span>
                  )}
                </motion.button>
              ))}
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
                    {renderUserBadge(currentUser.username, currentUser.rank)}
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
  );
};
