import React, { useState, useEffect } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowLeft, Ban, X } from 'lucide-react';
import { SupportTicketItem } from '../types';
import { api } from '../utils/api';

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

  // Ban appeal state inside login modal
  const [showAppealPrompt, setShowAppealPrompt] = useState(false);
  const [isAppealMode, setIsAppealMode] = useState(false);
  const [appealMessage, setAppealMessage] = useState('');
  const [appealError, setAppealError] = useState<string | null>(null);
  const [appealNotice, setAppealNotice] = useState<string | null>(null);
  const [isSubmittingAppeal, setIsSubmittingAppeal] = useState(false);
  const [isCheckingAppeal, setIsCheckingAppeal] = useState(false);
  const [appealTickets, setAppealTickets] = useState<SupportTicketItem[]>([]);

  useEffect(() => {
    if (isOpen) {
      setIsRegisterMode(initialMode === 'register');
      setError(null);
      setIsSubmitting(false);
      setShowAppealPrompt(false);
      setIsAppealMode(false);
      setAppealMessage('');
      setAppealError(null);
      setAppealNotice(null);
      setAppealTickets([]);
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
    setShowAppealPrompt(false);
    setIsSubmitting(true);
    try {
      await onAuthSubmit(isRegisterMode ? 'register' : 'login', cleanUser, password);
      setPassword('');
      onClose();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Authentication failed.';
      const banned =
        Boolean((err as { isBanned?: boolean })?.isBanned) || /\bbanned\b/i.test(msg);
      setError(msg);
      setShowAppealPrompt(!isRegisterMode && banned);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSubmitAppeal = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanUser = username.trim();
    if (!cleanUser || !password) {
      setAppealError('Enter your username and password first.');
      return;
    }
    if (appealMessage.trim().length < 10) {
      setAppealError('Please explain why your ban should be lifted (at least 10 characters).');
      return;
    }
    setAppealError(null);
    setAppealNotice(null);
    setIsSubmittingAppeal(true);
    try {
      const { ticket } = await api.submitBanAppeal({
        username: cleanUser,
        password,
        message: appealMessage.trim(),
      });
      setAppealTickets((prev) => [ticket, ...prev.filter((t) => t.id !== ticket.id)]);
      setAppealMessage('');
      setAppealNotice(`Ban appeal #${ticket.number} submitted. Staff will review it soon.`);
    } catch (err) {
      setAppealError(err instanceof Error ? err.message : 'Could not submit ban appeal.');
    } finally {
      setIsSubmittingAppeal(false);
    }
  };

  const handleCheckAppealStatus = async () => {
    const cleanUser = username.trim();
    if (!cleanUser || !password) {
      setAppealError('Enter your username and password to check your appeal.');
      return;
    }
    setAppealError(null);
    setAppealNotice(null);
    setIsCheckingAppeal(true);
    try {
      const { tickets } = await api.checkBanAppealStatus({
        username: cleanUser,
        password,
      });
      setAppealTickets(tickets);
      if (tickets.length === 0) {
        setAppealNotice('No ban appeal tickets found for this account yet.');
      }
    } catch (err) {
      setAppealError(err instanceof Error ? err.message : 'Could not load appeal status.');
    } finally {
      setIsCheckingAppeal(false);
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
            className="w-full sm:max-w-sm max-h-[92dvh] overflow-y-auto rounded-t-2xl sm:rounded border border-[#2b2b2b] bg-[#101010] p-5 pb-safe shadow-2xl text-xs text-[#cccccc]"
          >
            <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-[#333333] sm:hidden" aria-hidden="true" />
            <div className="flex items-center justify-between border-b border-[#222222] pb-3 mb-4">
              <h3 className="text-base sm:text-sm font-bold text-white">
                {isAppealMode
                  ? 'Ban Appeal'
                  : isRegisterMode
                    ? 'Register Account'
                    : 'Login to WDNC'}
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

            {isAppealMode ? (
              <div className="space-y-3.5">
                <button
                  type="button"
                  onClick={() => {
                    setIsAppealMode(false);
                    setAppealError(null);
                    setAppealNotice(null);
                  }}
                  className="inline-flex min-h-[44px] sm:min-h-[30px] items-center gap-1.5 px-2 -ml-2 text-xs text-[#888888] hover:text-white cursor-pointer"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  <span>Back to login</span>
                </button>

                <div className="rounded border border-[#5c1a1a] bg-[#1a0a0a] p-2.5 text-[11px] text-[#fca5a5] flex items-start gap-2">
                  <Ban className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                  <span>
                    Verify your credentials below to submit a ban appeal or check staff replies.
                  </span>
                </div>

                <form onSubmit={(e) => void handleSubmitAppeal(e)} className="space-y-3">
                  <div>
                    <label className="block text-[11px] text-[#888888] mb-1">Username</label>
                    <input
                      type="text"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      required
                      className="w-full min-h-[40px] sm:min-h-[34px] rounded border border-[#333333] bg-[#161616] px-3 py-1.5 text-base sm:text-xs text-white focus:outline-none focus:border-[#555555]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-[#888888] mb-1">Password</label>
                    <input
                      type="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      required
                      className="w-full min-h-[40px] sm:min-h-[34px] rounded border border-[#333333] bg-[#161616] px-3 py-1.5 text-base sm:text-xs text-white focus:outline-none focus:border-[#555555]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-[#888888] mb-1">
                      Appeal Explanation
                    </label>
                    <textarea
                      value={appealMessage}
                      onChange={(e) => {
                        setAppealMessage(e.target.value);
                        if (appealError) setAppealError(null);
                      }}
                      rows={4}
                      maxLength={2000}
                      placeholder="Explain why you think this ban should be reviewed..."
                      className="w-full rounded border border-[#333333] bg-[#161616] p-2.5 text-base sm:text-xs text-white placeholder:text-[#666666] focus:outline-none focus:border-[#555555] resize-y"
                    />
                  </div>

                  {appealError && (
                    <p className="text-xs text-[#ef4444]" role="alert">
                      {appealError}
                    </p>
                  )}
                  {appealNotice && (
                    <p className="text-xs text-[#22c55e]" role="status">
                      {appealNotice}
                    </p>
                  )}

                  <div className="flex flex-col sm:flex-row gap-2">
                    <button
                      type="submit"
                      disabled={isSubmittingAppeal}
                      className="flex-1 min-h-[44px] sm:min-h-[34px] rounded border border-[#3a3a3a] bg-[#222222] hover:bg-[#2c2c2c] disabled:opacity-50 px-3 text-xs font-semibold text-white cursor-pointer"
                    >
                      {isSubmittingAppeal ? 'Submitting...' : 'Submit Appeal'}
                    </button>
                    <button
                      type="button"
                      disabled={isCheckingAppeal}
                      onClick={() => void handleCheckAppealStatus()}
                      className="min-h-[44px] sm:min-h-[34px] rounded border border-[#2b2b2b] bg-[#141414] hover:bg-[#1f1f1f] disabled:opacity-50 px-3 text-xs text-[#cccccc] hover:text-white cursor-pointer whitespace-nowrap"
                    >
                      {isCheckingAppeal ? 'Checking...' : 'Check Status'}
                    </button>
                  </div>
                </form>

                {appealTickets.length > 0 && (
                  <div className="space-y-2 border-t border-[#222222] pt-3 max-h-48 overflow-y-auto">
                    {appealTickets.map((t) => (
                      <div
                        key={t.id}
                        className="rounded border border-[#242424] bg-[#141414] p-2.5 space-y-1.5 text-[11px]"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-[#888888]">Appeal #{t.number}</span>
                          <span
                            className={`capitalize font-semibold ${
                              t.status === 'open'
                                ? 'text-[#22c55e]'
                                : t.status === 'answered'
                                  ? 'text-[#00aaff]'
                                  : 'text-[#888888]'
                            }`}
                          >
                            {t.status}
                          </span>
                        </div>
                        {t.messages.map((m) => (
                          <div
                            key={m.id}
                            className={`rounded border px-2 py-1.5 ${
                              m.isStaff
                                ? 'border-[#1f3b4d] bg-[#0a1319] text-[#dbeafe]'
                                : 'border-[#222222] bg-[#0e0e0e] text-[#cccccc]'
                            }`}
                          >
                            <span className="font-semibold text-white">
                              {m.author}
                              {m.isStaff ? ' (Staff)' : ''}:{' '}
                            </span>
                            <span className="whitespace-pre-wrap break-words">{m.text}</span>
                          </div>
                        ))}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <>
                {/* Mode Switcher with sliding pill */}
                <div className="mb-4 grid grid-cols-2 gap-1 rounded border border-[#222222] bg-[#0a0a0a] p-1">
                  <button
                    type="button"
                    onClick={() => {
                      setIsRegisterMode(false);
                      setError(null);
                      setShowAppealPrompt(false);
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
                      setShowAppealPrompt(false);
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
                        if (showAppealPrompt) setShowAppealPrompt(false);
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
                        if (showAppealPrompt) setShowAppealPrompt(false);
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
                    <div className="space-y-2">
                      <p className="text-xs text-[#ef4444]" role="alert">
                        {error}
                      </p>
                      {showAppealPrompt && (
                        <button
                          type="button"
                          onClick={() => {
                            setIsAppealMode(true);
                            setAppealError(null);
                            setAppealNotice(null);
                          }}
                          className="w-full min-h-[44px] sm:min-h-[36px] rounded border border-[#5c1a1a] bg-[#1f0b0b] hover:bg-[#2b1010] px-3 text-xs font-medium text-[#fca5a5] cursor-pointer"
                        >
                          Submit Ban Appeal / Check Appeal Status
                        </button>
                      )}
                    </div>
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
              </>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
