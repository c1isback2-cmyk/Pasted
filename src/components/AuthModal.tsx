import React, { useState, useEffect } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { X } from 'lucide-react';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAuthSubmit: (
    mode: 'login' | 'register',
    username: string,
    password: string
  ) => Promise<void>;
  initialMode?: 'login' | 'register';
}

export const AuthModal: React.FC<AuthModalProps> = ({
  isOpen,
  onClose,
  onAuthSubmit,
  initialMode = 'login',
}) => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [isRegisterMode, setIsRegisterMode] = useState(initialMode === 'register');
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setIsRegisterMode(initialMode === 'register');
      setError(null);
      setIsSubmitting(false);
    }
  }, [isOpen, initialMode]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanUser = username.trim();
    if (!cleanUser) {
      setError('Username is required.');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }

    setError(null);
    setIsSubmitting(true);
    try {
      await onAuthSubmit(isRegisterMode ? 'register' : 'login', cleanUser, password);
      setPassword('');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          role="dialog"
          aria-modal="true"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 p-0 sm:p-4 backdrop-blur-sm"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, y: 24, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.98 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-sm max-h-[90dvh] overflow-y-auto rounded-t-xl sm:rounded border border-[#2b2b2b] bg-[#101010] p-5 pb-safe shadow-2xl text-xs text-[#cccccc]"
          >
            <div className="flex items-center justify-between border-b border-[#222222] pb-3 mb-4">
              <h3 className="text-base sm:text-sm font-bold text-white">
                {isRegisterMode ? 'Register Account' : 'Login to WDNC'}
              </h3>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close modal"
                className="flex h-10 w-10 -mr-2 items-center justify-center rounded text-[#888888] hover:text-white active:bg-[#1f1f1f] cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Mode Switcher with sliding pill */}
            <div className="mb-4 grid grid-cols-2 gap-1 rounded border border-[#222222] bg-[#0a0a0a] p-1">
              <button
                type="button"
                onClick={() => {
                  setIsRegisterMode(false);
                  setError(null);
                }}
                className={`relative min-h-[38px] rounded text-xs font-medium transition-colors cursor-pointer ${
                  !isRegisterMode ? 'text-white' : 'text-[#888888] hover:text-white'
                }`}
              >
                {!isRegisterMode && (
                  <motion.span
                    layoutId="auth-mode-bg"
                    transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                    className="absolute inset-0 rounded bg-[#222222]"
                  />
                )}
                <span className="relative z-10">Login</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsRegisterMode(true);
                  setError(null);
                }}
                className={`relative min-h-[38px] rounded text-xs font-medium transition-colors cursor-pointer ${
                  isRegisterMode ? 'text-white' : 'text-[#888888] hover:text-white'
                }`}
              >
                {isRegisterMode && (
                  <motion.span
                    layoutId="auth-mode-bg"
                    transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                    className="absolute inset-0 rounded bg-[#222222]"
                  />
                )}
                <span className="relative z-10">Register</span>
              </button>
            </div>

            <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3.5">
              <div>
                <label className="block text-xs sm:text-[11px] text-[#888888] mb-1">
                  Username
                </label>
                <input
                  type="text"
                  value={username}
                  onChange={(e) => {
                    setUsername(e.target.value);
                    if (error) setError(null);
                  }}
                  placeholder="3-24 chars (letters, numbers, _, -)"
                  autoComplete="username"
                  required
                  minLength={3}
                  maxLength={24}
                  className="w-full min-h-[44px] sm:min-h-[38px] rounded border border-[#333333] bg-[#161616] px-3 py-2 text-base sm:text-xs text-white focus:outline-none focus:border-[#555555] transition-colors"
                />
              </div>

              <div>
                <label className="block text-xs sm:text-[11px] text-[#888888] mb-1">
                  Password
                </label>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (error) setError(null);
                  }}
                  placeholder={isRegisterMode ? 'At least 6 characters' : 'Password...'}
                  autoComplete={isRegisterMode ? 'new-password' : 'current-password'}
                  required
                  minLength={6}
                  maxLength={128}
                  className="w-full min-h-[44px] sm:min-h-[38px] rounded border border-[#333333] bg-[#161616] px-3 py-2 text-base sm:text-xs text-white focus:outline-none focus:border-[#555555] transition-colors"
                />
              </div>

              {error && (
                <p className="text-xs text-[#ef4444]" role="alert">
                  {error}
                </p>
              )}

              <motion.button
                whileTap={{ scale: 0.98 }}
                type="submit"
                disabled={isSubmitting}
                className="w-full min-h-[44px] sm:min-h-[40px] rounded border border-[#3a3a3a] bg-[#222222] hover:bg-[#2a2a2a] active:bg-[#333333] disabled:opacity-50 disabled:cursor-not-allowed py-2 text-sm sm:text-xs font-bold text-white transition-colors cursor-pointer"
              >
                {isSubmitting
                  ? isRegisterMode
                    ? 'Creating account...'
                    : 'Signing in...'
                  : isRegisterMode
                  ? 'Register'
                  : 'Login'}
              </motion.button>
            </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
