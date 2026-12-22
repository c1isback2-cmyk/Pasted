import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { motion } from 'motion/react';
import {
  ArrowLeft,
  Ban,
  CheckCircle2,
  LifeBuoy,
  MessageSquare,
  Plus,
  RotateCcw,
  Send,
  X,
} from 'lucide-react';
import {
  SiteLinks,
  SupportTicketItem,
  TicketCategory,
  TicketPriority,
  TicketStatus,
  UserProfile,
  UserRank,
} from '../types';
import { api } from '../utils/api';
import { renderUserBadge } from '../utils/ranks';
import { UserAvatar } from './UserAvatar';

const EASE_OUT = [0.16, 1, 0.3, 1] as const;

const CATEGORY_OPTIONS: { value: TicketCategory; label: string }[] = [
  { value: 'account', label: 'Account Issue' },
  { value: 'upgrade', label: 'Upgrade / Payment' },
  { value: 'paste', label: 'Paste Issue' },
  { value: 'bug', label: 'Bug Report' },
  { value: 'report', label: 'Abuse / Report' },
  { value: 'other', label: 'Other' },
];

const PRIORITY_OPTIONS: { value: TicketPriority; label: string }[] = [
  { value: 'low', label: 'Low' },
  { value: 'normal', label: 'Normal' },
  { value: 'high', label: 'High' },
];

const STATUS_FILTERS: { id: 'all' | TicketStatus; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'open', label: 'Open' },
  { id: 'answered', label: 'Answered' },
  { id: 'closed', label: 'Closed' },
];

function formatCategoryLabel(cat: TicketCategory): string {
  if (cat === 'appeal') return 'Ban Appeal';
  return CATEGORY_OPTIONS.find((c) => c.value === cat)?.label ?? cat;
}

function getStatusClass(status: TicketStatus): string {
  switch (status) {
    case 'open':
      return 'text-[#22c55e]';
    case 'answered':
      return 'text-[#00aaff]';
    case 'closed':
      return 'text-[#777777]';
  }
}

function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

interface SupportViewProps {
  currentUser?: { username: string; rank?: UserRank; avatarUrl?: string; customColor?: string } | null;
  authToken?: string | null;
  users?: UserProfile[];
  siteLinks?: SiteLinks;
  onOpenLogin: (mode?: 'login' | 'register') => void;
  onSelectUser: (username: string) => void;
  onTicketActivity?: () => void;
  showToast: (message: string, type?: 'success' | 'error') => void;
}

export const SupportView: React.FC<SupportViewProps> = ({
  currentUser,
  authToken,
  users = [],
  siteLinks,
  onOpenLogin,
  onSelectUser,
  onTicketActivity,
  showToast,
}) => {
  const [tickets, setTickets] = useState<SupportTicketItem[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<'all' | TicketStatus>('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [isCreating, setIsCreating] = useState(false);

  // Create form state
  const [subject, setSubject] = useState('');
  const [category, setCategory] = useState<TicketCategory>('account');
  const [priority, setPriority] = useState<TicketPriority>('normal');
  const [message, setMessage] = useState('');
  const [createError, setCreateError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Reply state
  const [replyText, setReplyText] = useState('');
  const [isReplying, setIsReplying] = useState(false);
  const [isUpdatingStatus, setIsUpdatingStatus] = useState(false);

  // Banned user appeal form (when signed out)
  const [showAppealForm, setShowAppealForm] = useState(false);
  const [appealUsername, setAppealUsername] = useState('');
  const [appealPassword, setAppealPassword] = useState('');
  const [appealMessage, setAppealMessage] = useState('');
  const [appealError, setAppealError] = useState<string | null>(null);
  const [appealNotice, setAppealNotice] = useState<string | null>(null);
  const [isSubmittingAppeal, setIsSubmittingAppeal] = useState(false);
  const [isCheckingAppeal, setIsCheckingAppeal] = useState(false);
  const [appealTickets, setAppealTickets] = useState<SupportTicketItem[]>([]);

  const userAvatarMap = useMemo(() => {
    const map = new Map<string, string | undefined>();
    for (const u of users) {
      map.set(u.username.toLowerCase(), u.avatarUrl);
    }
    return map;
  }, [users]);

  const loadTickets = useCallback(async () => {
    if (!currentUser) {
      setTickets([]);
      return;
    }
    setIsLoading(true);
    setError(null);
    try {
      const res = await api.getMyTickets(authToken);
      setTickets(res.tickets);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load support tickets.');
    } finally {
      setIsLoading(false);
    }
  }, [currentUser, authToken]);

  useEffect(() => {
    void loadTickets();
  }, [loadTickets]);

  const filteredTickets = useMemo(() => {
    if (statusFilter === 'all') return tickets;
    return tickets.filter((t) => t.status === statusFilter);
  }, [tickets, statusFilter]);

  const selectedTicket = useMemo(
    () => tickets.find((t) => t.id === selectedId) ?? null,
    [tickets, selectedId]
  );

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (subject.trim().length < 3) {
      setCreateError('Subject must be at least 3 characters.');
      return;
    }
    if (message.trim().length < 5) {
      setCreateError('Message must be at least 5 characters.');
      return;
    }
    setCreateError(null);
    setIsSubmitting(true);
    try {
      const { ticket } = await api.createTicket(
        {
          subject: subject.trim(),
          category,
          priority,
          message: message.trim(),
        },
        authToken
      );
      setTickets((prev) => [ticket, ...prev]);
      setSelectedId(ticket.id);
      setIsCreating(false);
      setSubject('');
      setCategory('account');
      setPriority('normal');
      setMessage('');
      onTicketActivity?.();
      showToast(`Ticket #${ticket.number} opened`);
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : 'Could not open ticket.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleReplySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTicket || !replyText.trim() || isReplying) return;
    setIsReplying(true);
    try {
      const { ticket } = await api.replyToTicket(
        selectedTicket.id,
        replyText.trim(),
        authToken
      );
      setTickets((prev) => prev.map((t) => (t.id === ticket.id ? ticket : t)));
      setReplyText('');
      onTicketActivity?.();
      showToast('Reply sent');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not send reply', 'error');
    } finally {
      setIsReplying(false);
    }
  };

  const handleToggleStatus = async () => {
    if (!selectedTicket || isUpdatingStatus) return;
    const nextStatus: TicketStatus = selectedTicket.status === 'closed' ? 'open' : 'closed';
    setIsUpdatingStatus(true);
    try {
      const { ticket } = await api.updateTicket(
        selectedTicket.id,
        { status: nextStatus },
        authToken
      );
      setTickets((prev) => prev.map((t) => (t.id === ticket.id ? ticket : t)));
      onTicketActivity?.();
      showToast(nextStatus === 'closed' ? 'Ticket closed' : 'Ticket reopened');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not update ticket', 'error');
    } finally {
      setIsUpdatingStatus(false);
    }
  };

  const handleSubmitBanAppeal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!appealUsername.trim() || !appealPassword) {
      setAppealError('Enter your banned account username and password.');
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
        username: appealUsername.trim(),
        password: appealPassword,
        message: appealMessage.trim(),
      });
      setAppealTickets((prev) => [ticket, ...prev.filter((t) => t.id !== ticket.id)]);
      setAppealMessage('');
      setAppealNotice(`Ban appeal #${ticket.number} submitted.`);
      showToast(`Ban appeal #${ticket.number} submitted`);
    } catch (err) {
      setAppealError(err instanceof Error ? err.message : 'Could not submit ban appeal.');
    } finally {
      setIsSubmittingAppeal(false);
    }
  };

  const handleCheckBanAppealStatus = async () => {
    if (!appealUsername.trim() || !appealPassword) {
      setAppealError('Enter your username and password to check appeal status.');
      return;
    }
    setAppealError(null);
    setAppealNotice(null);
    setIsCheckingAppeal(true);
    try {
      const res = await api.checkBanAppealStatus({
        username: appealUsername.trim(),
        password: appealPassword,
      });
      setAppealTickets(res.tickets);
      if (res.tickets.length === 0) {
        setAppealNotice('No ban appeal tickets found for this account yet.');
      }
    } catch (err) {
      setAppealError(err instanceof Error ? err.message : 'Could not check appeal status.');
    } finally {
      setIsCheckingAppeal(false);
    }
  };

  if (!currentUser) {
    return (
      <div className="mx-auto max-w-md px-4 py-16 text-center text-[#cccccc]">
        <div className="rounded border border-[#222222] bg-[#0c0c0c] p-6 space-y-4">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full border border-[#333333] bg-[#141414] text-white">
            <LifeBuoy className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-white">Support Tickets</h1>
            <p className="mt-1.5 text-xs text-[#888888] leading-relaxed">
              Sign in or create an account to open a support ticket, report issues, and track
              replies from staff.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => onOpenLogin('login')}
              className="min-h-[42px] sm:min-h-[36px] rounded border border-[#3a3a3a] bg-[#222222] hover:bg-[#2c2c2c] text-xs font-semibold text-white cursor-pointer"
            >
              Login
            </button>
            <button
              type="button"
              onClick={() => onOpenLogin('register')}
              className="min-h-[42px] sm:min-h-[36px] rounded border border-[#2b2b2b] bg-[#141414] hover:bg-[#1e1e1e] text-xs font-medium text-[#cccccc] hover:text-white cursor-pointer"
            >
              Register
            </button>
          </div>
          {siteLinks?.supportTelegramUrl && (
            <p className="pt-1 text-[11px] text-[#777777]">
              Need payment help?{' '}
              <a
                href={siteLinks.supportTelegramUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-[#00aaff] hover:underline"
              >
                Message Telegram support
              </a>
            </p>
          )}

          <div className="border-t border-[#1e1e1e] pt-3 text-left">
            <button
              type="button"
              onClick={() => {
                setShowAppealForm((v) => !v);
                setAppealError(null);
              }}
              className="w-full min-h-[44px] sm:min-h-[36px] inline-flex items-center justify-center gap-1.5 rounded border border-[#4a1c1c] bg-[#190b0b] hover:bg-[#241010] px-3 text-xs font-medium text-[#fca5a5] cursor-pointer"
            >
              <Ban className="h-3.5 w-3.5" />
              <span>{showAppealForm ? 'Hide Ban Appeal' : 'Banned? Submit or Check Ban Appeal'}</span>
            </button>

            {showAppealForm && (
              <div className="mt-3 space-y-2.5 text-xs">
                <form onSubmit={(e) => void handleSubmitBanAppeal(e)} className="space-y-2.5">
                  <input
                    type="text"
                    value={appealUsername}
                    onChange={(e) => setAppealUsername(e.target.value)}
                    placeholder="Banned username"
                    autoComplete="username"
                    className="w-full min-h-[38px] sm:min-h-[34px] rounded border border-[#333333] bg-[#141414] px-3 text-base sm:text-xs text-white placeholder:text-[#666666] focus:border-[#555555] focus:outline-none"
                  />
                  <input
                    type="password"
                    value={appealPassword}
                    onChange={(e) => setAppealPassword(e.target.value)}
                    placeholder="Account password"
                    autoComplete="current-password"
                    className="w-full min-h-[38px] sm:min-h-[34px] rounded border border-[#333333] bg-[#141414] px-3 text-base sm:text-xs text-white placeholder:text-[#666666] focus:border-[#555555] focus:outline-none"
                  />
                  <textarea
                    value={appealMessage}
                    onChange={(e) => {
                      setAppealMessage(e.target.value);
                      if (appealError) setAppealError(null);
                    }}
                    rows={3}
                    maxLength={2000}
                    placeholder="Explain why your ban should be lifted..."
                    className="w-full rounded border border-[#333333] bg-[#141414] p-2.5 text-base sm:text-xs text-white placeholder:text-[#666666] focus:border-[#555555] focus:outline-none resize-y"
                  />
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
                      className="flex-1 min-h-[44px] sm:min-h-[32px] rounded border border-[#3a3a3a] bg-[#222222] hover:bg-[#2c2c2c] disabled:opacity-50 px-3 text-xs font-semibold text-white cursor-pointer"
                    >
                      {isSubmittingAppeal ? 'Submitting...' : 'Submit Appeal'}
                    </button>
                    <button
                      type="button"
                      disabled={isCheckingAppeal}
                      onClick={() => void handleCheckBanAppealStatus()}
                      className="min-h-[44px] sm:min-h-[32px] rounded border border-[#2b2b2b] bg-[#141414] hover:bg-[#1f1f1f] disabled:opacity-50 px-3 text-xs text-[#cccccc] hover:text-white cursor-pointer"
                    >
                      {isCheckingAppeal ? 'Checking...' : 'Check Status'}
                    </button>
                  </div>
                </form>

                {appealTickets.length > 0 && (
                  <div className="space-y-2 border-t border-[#1e1e1e] pt-2.5 max-h-48 overflow-y-auto">
                    {appealTickets.map((t) => (
                      <div
                        key={t.id}
                        className="rounded border border-[#242424] bg-[#121212] p-2.5 space-y-1.5 text-[11px]"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-[#888888]">Appeal #{t.number}</span>
                          <span className={`capitalize font-semibold ${getStatusClass(t.status)}`}>
                            {t.status}
                          </span>
                        </div>
                        {t.messages.map((m) => (
                          <div
                            key={m.id}
                            className={`rounded border px-2 py-1.5 ${
                              m.isStaff
                                ? 'border-[#1f3b4d] bg-[#0a1319] text-[#dbeafe]'
                                : 'border-[#202020] bg-[#0e0e0e] text-[#cccccc]'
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
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-6 sm:py-8 sm:px-6 text-[#cccccc]">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-white">Support</h1>
          <p className="mt-1 text-xs text-[#888888]">
            Open a private ticket with staff for account help, upgrades, bugs, or reports.
          </p>
        </div>

        <motion.button
          type="button"
          whileTap={{ scale: 0.97 }}
          onClick={() => {
            setIsCreating((v) => !v);
            setCreateError(null);
            if (!isCreating) setSelectedId(null);
          }}
          className="min-h-[44px] sm:min-h-[34px] rounded border border-[#3a3a3a] bg-[#222222] hover:bg-[#2c2c2c] px-3.5 text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer"
        >
          {isCreating ? (
            <>
              <X className="h-3.5 w-3.5" />
              <span>Cancel</span>
            </>
          ) : (
            <>
              <Plus className="h-3.5 w-3.5" />
              <span>New Ticket</span>
            </>
          )}
        </motion.button>
      </div>

      {error && (
        <div className="mb-4 rounded border border-[#5c1a1a] bg-[#1a0a0a] px-3.5 py-2.5 text-xs text-[#fca5a5]">
          {error}
        </div>
      )}

      {/* New Ticket Form */}
      {isCreating && (
        <form
          onSubmit={(e) => void handleCreateSubmit(e)}
          className="mb-6 border border-[#222222] bg-[#0c0c0c] p-4 sm:p-5 space-y-4 text-xs"
        >
          <div className="border-b border-[#1c1c1c] pb-3">
            <h2 className="text-sm font-semibold text-white">Open a Support Ticket</h2>
            <p className="mt-0.5 text-[11px] text-[#777777]">
              Only you and WDNC staff can view this conversation.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-[1fr_180px_140px] gap-3">
            <div>
              <label htmlFor="ticket-subject" className="block text-[11px] text-[#aaaaaa] mb-1.5">
                Subject
              </label>
              <input
                id="ticket-subject"
                type="text"
                value={subject}
                maxLength={120}
                onChange={(e) => {
                  setSubject(e.target.value);
                  if (createError) setCreateError(null);
                }}
                placeholder="Brief summary of the issue..."
                className="w-full min-h-[42px] sm:min-h-[36px] rounded border border-[#333333] bg-[#141414] px-3 text-base sm:text-xs text-white placeholder:text-[#666666] focus:border-[#555555] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="ticket-category" className="block text-[11px] text-[#aaaaaa] mb-1.5">
                Category
              </label>
              <select
                id="ticket-category"
                value={category}
                onChange={(e) => setCategory(e.target.value as TicketCategory)}
                className="w-full min-h-[42px] sm:min-h-[36px] rounded border border-[#333333] bg-[#141414] px-2.5 text-base sm:text-xs text-white focus:border-[#555555] focus:outline-none"
              >
                {CATEGORY_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value} className="bg-[#141414]">
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="ticket-priority" className="block text-[11px] text-[#aaaaaa] mb-1.5">
                Priority
              </label>
              <select
                id="ticket-priority"
                value={priority}
                onChange={(e) => setPriority(e.target.value as TicketPriority)}
                className="w-full min-h-[42px] sm:min-h-[36px] rounded border border-[#333333] bg-[#141414] px-2.5 text-base sm:text-xs text-white focus:border-[#555555] focus:outline-none"
              >
                {PRIORITY_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value} className="bg-[#141414]">
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="ticket-message" className="block text-[11px] text-[#aaaaaa] mb-1.5">
              Message
            </label>
            <textarea
              id="ticket-message"
              value={message}
              maxLength={2000}
              rows={5}
              onChange={(e) => {
                setMessage(e.target.value);
                if (createError) setCreateError(null);
              }}
              placeholder="Include any helpful details, paste links, or payment references..."
              className="w-full rounded border border-[#333333] bg-[#141414] p-3 text-base sm:text-xs text-white placeholder:text-[#666666] focus:border-[#555555] focus:outline-none resize-y leading-relaxed"
            />
            <div className="mt-1 flex items-center justify-between text-[11px]">
              {createError ? (
                <span className="text-[#ef4444]" role="alert">
                  {createError}
                </span>
              ) : (
                <span className="text-[#666666]">Staff will reply here and notify you.</span>
              )}
              <span className="text-[#666666] tabular-nums">{message.length}/2000</span>
            </div>
          </div>

          <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setIsCreating(false)}
              className="min-h-[44px] sm:min-h-[34px] rounded border border-[#2b2b2b] bg-[#141414] px-4 text-xs text-[#aaaaaa] hover:text-white cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="min-h-[44px] sm:min-h-[34px] rounded border border-[#3a3a3a] bg-[#222222] hover:bg-[#2c2c2c] disabled:opacity-50 px-5 text-xs font-semibold text-white cursor-pointer"
            >
              {isSubmitting ? 'Submitting...' : 'Submit Ticket'}
            </button>
          </div>
        </form>
      )}

      {/* Status Filters */}
      <div className="mb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div
          role="group"
          aria-label="Filter tickets by status"
          className="grid grid-cols-4 sm:inline-flex items-center rounded-md border border-[#222222] bg-[#0d0d0d] p-0.5 w-full sm:w-auto"
        >
          {STATUS_FILTERS.map((f) => {
            const isActive = statusFilter === f.id;
            return (
              <button
                key={f.id}
                type="button"
                aria-pressed={isActive}
                onClick={() => setStatusFilter(f.id)}
                className={`relative min-h-[40px] sm:min-h-[28px] px-2 sm:px-3 rounded-[4px] text-xs font-medium cursor-pointer transition-colors ${
                  isActive ? 'text-white' : 'text-[#888888] hover:text-white'
                }`}
              >
                {isActive && (
                  <motion.span
                    layoutId="supportFilter"
                    transition={{ duration: 0.16, ease: EASE_OUT }}
                    className="absolute inset-0 rounded-[4px] bg-[#222222] border border-[#333333]"
                    aria-hidden="true"
                  />
                )}
                <span className="relative z-10">{f.label}</span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => void loadTickets()}
          disabled={isLoading}
          className="min-h-[40px] sm:min-h-[28px] self-end sm:self-auto rounded border border-[#2b2b2b] bg-[#141414] hover:bg-[#202020] px-3 text-xs text-[#aaaaaa] hover:text-white cursor-pointer disabled:opacity-50"
        >
          {isLoading ? 'Refreshing...' : 'Refresh'}
        </button>
      </div>

      {/* Master-detail Ticket Workspace */}
      <div className="grid grid-cols-1 md:grid-cols-[320px_1fr] gap-4 items-start">
        {/* Ticket List */}
        <div
          className={`border border-[#222222] bg-[#0c0c0c] divide-y divide-[#1a1a1a] ${
            selectedTicket ? 'hidden md:block' : 'block'
          }`}
        >
          {filteredTickets.length === 0 ? (
            <div className="px-4 py-10 text-center text-xs text-[#777777] space-y-2">
              <MessageSquare className="h-5 w-5 mx-auto text-[#444444]" />
              <p>
                {tickets.length === 0
                  ? 'No tickets yet. Open one if you need help.'
                  : 'No tickets match this filter.'}
              </p>
            </div>
          ) : (
            filteredTickets.map((t) => {
              const isSelected = selectedTicket?.id === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    setSelectedId(t.id);
                    setIsCreating(false);
                    setReplyText('');
                  }}
                  className={`w-full text-left p-3.5 transition-colors cursor-pointer ${
                    isSelected ? 'bg-[#171717]' : 'hover:bg-[#131313]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-[11px] tabular-nums">
                    <span className="font-mono text-[#777777]">#{t.number}</span>
                    <span className={`capitalize font-medium ${getStatusClass(t.status)}`}>
                      {t.status}
                    </span>
                  </div>
                  <div className="mt-1 text-xs font-semibold text-white truncate">
                    {t.subject}
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-[#777777] tabular-nums">
                    <span>{formatCategoryLabel(t.category)}</span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {t.messages.length} msg{t.messages.length === 1 ? '' : 's'}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{formatDateTime(t.updatedAt)}</span>
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* Active Ticket Thread */}
        <div
          className={`border border-[#222222] bg-[#0c0c0c] ${
            selectedTicket ? 'block' : 'hidden md:block'
          }`}
        >
          {!selectedTicket ? (
            <div className="px-6 py-16 text-center text-xs text-[#777777]">
              Select a ticket to read replies or open a new ticket.
            </div>
          ) : (
            <div className="divide-y divide-[#1e1e1e]">
              {/* Thread Header */}
              <div className="p-4 space-y-2.5">
                <button
                  type="button"
                  onClick={() => setSelectedId(null)}
                  className="md:hidden min-h-[44px] px-2 -ml-2 inline-flex items-center gap-1.5 text-xs text-[#999999] hover:text-white cursor-pointer"
                >
                  <ArrowLeft className="h-4 w-4" />
                  <span>All Tickets</span>
                </button>

                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] tabular-nums">
                      <span className="font-mono text-[#777777]">
                        Ticket #{selectedTicket.number}
                      </span>
                      <span aria-hidden="true" className="text-[#444444]">
                        ·
                      </span>
                      <span
                        className={`capitalize font-semibold ${getStatusClass(
                          selectedTicket.status
                        )}`}
                      >
                        {selectedTicket.status}
                      </span>
                      <span aria-hidden="true" className="text-[#444444]">
                        ·
                      </span>
                      <span className="text-[#888888]">
                        {formatCategoryLabel(selectedTicket.category)}
                      </span>
                      {selectedTicket.priority === 'high' && (
                        <>
                          <span aria-hidden="true" className="text-[#444444]">
                            ·
                          </span>
                          <span className="text-[#f97316] font-medium">High priority</span>
                        </>
                      )}
                    </div>
                    <h2 className="text-base font-bold text-white break-words">
                      {selectedTicket.subject}
                    </h2>
                  </div>

                  <button
                    type="button"
                    disabled={isUpdatingStatus}
                    onClick={() => void handleToggleStatus()}
                    className="min-h-[44px] sm:min-h-[30px] rounded border border-[#333333] bg-[#141414] hover:bg-[#202020] disabled:opacity-50 px-3 text-xs text-[#cccccc] hover:text-white inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
                  >
                    {selectedTicket.status === 'closed' ? (
                      <>
                        <RotateCcw className="h-3.5 w-3.5" />
                        <span>Reopen</span>
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>Close Ticket</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* Messages */}
              <div className="p-4 space-y-3 md:max-h-[520px] md:overflow-y-auto">
                {selectedTicket.messages.map((m) => (
                  <div
                    key={m.id}
                    className={`rounded border p-3 text-xs ${
                      m.isStaff
                        ? 'border-[#1f3b4d] bg-[#0a1319]'
                        : 'border-[#1f1f1f] bg-[#101010]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <button
                        type="button"
                        onClick={() => onSelectUser(m.author)}
                        className="inline-flex items-center gap-2 hover:underline cursor-pointer min-w-0 truncate"
                      >
                        <UserAvatar
                          username={m.author}
                          rank={m.authorRank}
                          avatarUrl={userAvatarMap.get(m.author.toLowerCase())}
                          size="xs"
                        />
                        <span className="truncate">
                          {renderUserBadge(m.author, m.authorRank, m.authorColor)}
                        </span>
                        {m.isStaff && (
                          <span className="text-[10px] font-semibold text-[#00aaff] shrink-0">
                            Staff
                          </span>
                        )}
                      </button>
                      <span className="text-[10px] text-[#666666] tabular-nums shrink-0">
                        {formatDateTime(m.createdAt)}
                      </span>
                    </div>
                    <p className="text-[#dddddd] whitespace-pre-wrap break-words leading-relaxed">
                      {m.text}
                    </p>
                  </div>
                ))}
              </div>

              {/* Reply Composer */}
              <div className="p-4">
                {selectedTicket.status === 'closed' ? (
                  <p className="text-xs text-[#777777] text-center py-2">
                    This ticket is closed
                    {selectedTicket.closedBy ? ` by ${selectedTicket.closedBy}` : ''}. Reopen
                    it above to send a reply.
                  </p>
                ) : (
                  <form onSubmit={(e) => void handleReplySubmit(e)} className="space-y-2.5">
                    <textarea
                      value={replyText}
                      onChange={(e) => setReplyText(e.target.value)}
                      rows={3}
                      maxLength={2000}
                      placeholder="Write a reply..."
                      aria-label="Reply message"
                      className="w-full rounded border border-[#333333] bg-[#141414] p-2.5 text-base sm:text-xs text-white placeholder:text-[#666666] focus:border-[#555555] focus:outline-none resize-y"
                    />
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] text-[#666666] tabular-nums">
                        {replyText.length}/2000
                      </span>
                      <button
                        type="submit"
                        disabled={isReplying || !replyText.trim()}
                        className="min-h-[44px] sm:min-h-[32px] rounded border border-[#3a3a3a] bg-[#222222] hover:bg-[#2c2c2c] disabled:opacity-40 px-4 text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Send className="h-3.5 w-3.5" />
                        <span>{isReplying ? 'Sending...' : 'Send Reply'}</span>
                      </button>
                    </div>
                  </form>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
