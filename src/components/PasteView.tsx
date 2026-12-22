import React, { useState, useMemo } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { PasteItem, UserProfile, UserRank } from '../types';
import { renderUserBadge } from '../utils/ranks';
import {
  renderHighlightedLine,
  renderTextWithMentions,
  resolveHighlightLang,
} from '../utils/highlight';
import { renderSafeMarkdown } from '../utils/markdown';
import { UserAvatar } from './UserAvatar';
import { buildPasteUrl } from '../utils/routes';
import {
  Menu,
  Copy,
  Download,
  GitFork,
  ArrowLeft,
  Check,
  Flag,
  Trash2,
  X,
  Pencil,
  Lock,
  Flame,
  ListOrdered,
  Share2,
  ExternalLink,
  ArrowUpToLine,
  CornerUpLeft,
  ArrowRightLeft,
  ArrowBigUp,
  Eye,
  Code2,
  Bookmark,
  MessageSquare,
} from 'lucide-react';

const EASE_OUT = [0.16, 1, 0.3, 1] as const;

const REPORT_REASONS = [
  'Spam or flooding',
  'Malware or malicious link',
  'Impersonation or fraud',
  'Copyright / DMCA removal',
  'Other rule violation',
];

interface PasteViewProps {
  paste: PasteItem;
  users?: UserProfile[];
  currentUser?: { username: string; rank?: UserRank } | null;
  hasReported?: boolean;
  burnedAfterView?: boolean;
  onBack: () => void;
  onOpenLogin: (mode?: 'login' | 'register') => void;
  onEditPaste?: (paste: PasteItem) => void;
  onUnlockPaste?: (pasteId: string, password: string) => Promise<void>;
  onToggleUpvote?: (pasteId: string) => Promise<void>;
  onToggleBookmark?: (pasteId: string) => Promise<void>;
  onBumpPaste?: (pasteId: string) => Promise<void>;
  onTransferPaste?: (pasteId: string, targetUsername: string) => Promise<void>;
  onForkPaste?: (paste: PasteItem) => void;
  onDeletePaste?: (pasteId: string) => void;
  onAddComment?: (pasteId: string, text: string, replyToId?: string) => void;
  onEditComment?: (pasteId: string, commentId: string, text: string) => Promise<void>;
  onDeleteComment?: (pasteId: string, commentId: string) => void;
  onReportPaste?: (pasteId: string, reason: string, details: string) => void;
  onSelectUser: (username: string) => void;
  onSelectTag?: (tag: string) => void;
}

async function copyTextSafely(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(textarea);
      return ok;
    } catch {
      return false;
    }
  }
}

function formatExpirationLabel(paste: PasteItem): string | null {
  if (paste.burnAfterReading) return 'Burn after reading';
  if (!paste.expiresAt) return null;
  const diffMs = new Date(paste.expiresAt).getTime() - Date.now();
  if (diffMs <= 0) return 'Expired';
  const hours = Math.floor(diffMs / (1000 * 60 * 60));
  if (hours < 1) {
    const mins = Math.max(1, Math.floor(diffMs / (1000 * 60)));
    return `In ${mins}m`;
  }
  if (hours < 48) return `In ${hours}h`;
  return `In ${Math.ceil(hours / 24)}d`;
}

function formatPinRemaining(paste: PasteItem): string | null {
  if (!paste.isPinned) return null;
  if (!paste.pinnedUntil) return 'Indefinite';
  const diffMs = new Date(paste.pinnedUntil).getTime() - Date.now();
  if (diffMs <= 0) return 'Expiring';
  const hours = Math.floor(diffMs / (1000 * 60 * 60));
  if (hours < 1) {
    const mins = Math.max(1, Math.floor(diffMs / (1000 * 60)));
    return `Expires in ${mins}m`;
  }
  return `Expires in ${hours}h`;
}

export const PasteView: React.FC<PasteViewProps> = ({
  paste,
  users = [],
  currentUser,
  hasReported = false,
  burnedAfterView = false,
  onBack,
  onOpenLogin,
  onEditPaste,
  onUnlockPaste,
  onToggleUpvote,
  onToggleBookmark,
  onBumpPaste,
  onTransferPaste,
  onForkPaste,
  onDeletePaste,
  onAddComment,
  onEditComment,
  onDeleteComment,
  onReportPaste,
  onSelectUser,
  onSelectTag,
}) => {
  const [copied, setCopied] = useState(false);
  const [copiedShare, setCopiedShare] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [isRawMode, setIsRawMode] = useState(false);
  const [rawWrap, setRawWrap] = useState(true);
  const [showLineNumbers, setShowLineNumbers] = useState(true);
  const [mdViewMode, setMdViewMode] = useState<'rendered' | 'source'>('rendered');
  const [isUpvoting, setIsUpvoting] = useState(false);
  const [isBookmarking, setIsBookmarking] = useState(false);
  const [commentText, setCommentText] = useState('');
  const [replyTo, setReplyTo] = useState<{ id: string; author: string; snippet: string } | null>(
    null
  );
  const [editingCommentId, setEditingCommentId] = useState<string | null>(null);
  const [editCommentDraft, setEditCommentDraft] = useState('');
  const [isSavingCommentEdit, setIsSavingCommentEdit] = useState(false);
  const [isBumping, setIsBumping] = useState(false);
  const [isTransferOpen, setIsTransferOpen] = useState(false);
  const [transferTarget, setTransferTarget] = useState('');
  const [transferError, setTransferError] = useState<string | null>(null);
  const [isTransferring, setIsTransferring] = useState(false);
  const [isReportOpen, setIsReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState(REPORT_REASONS[0]);
  const [reportDetails, setReportDetails] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [unlockPassword, setUnlockPassword] = useState('');
  const [unlockError, setUnlockError] = useState<string | null>(null);
  const [isUnlocking, setIsUnlocking] = useState(false);

  const userAvatarMap = useMemo(() => {
    const map = new Map<string, { avatarUrl?: string; rank?: UserRank; customColor?: string }>();
    for (const u of users) {
      map.set(u.username.toLowerCase(), {
        avatarUrl: u.avatarUrl,
        rank: u.rank !== 'Member' ? u.rank : undefined,
        customColor: u.customColor,
      });
    }
    return map;
  }, [users]);

  const knownUsernames = useMemo(() => {
    const map = new Map<string, string>();
    for (const u of users) {
      map.set(u.username.toLowerCase(), u.username);
    }
    return map;
  }, [users]);

  const isMarkdownPaste = paste.mimeType === 'text/markdown';
  const highlightLang = resolveHighlightLang(paste.mimeType);
  const contentLines = useMemo(() => paste.content.split('\n'), [paste.content]);

  const asciiBanner = `__        ______  _   _  ____ 
\\ \\      / /  _ \\| \\ | |/ ___|
 \\ \\ /\\ / /| | | |  \\| | |    
  \\ V  V / | |_| | |\\  | |___ 
   \\_/\\_/  |____/|_| \\_|\\____|`;

  const isStaff =
    currentUser?.rank === 'Admin' ||
    currentUser?.rank === 'Manager' ||
    currentUser?.rank === 'Mod';

  const isOwner = Boolean(
    currentUser &&
      paste.author !== 'Anonymous' &&
      currentUser.username.toLowerCase() === paste.author.toLowerCase()
  );

  const canManagePaste = Boolean(currentUser && (isStaff || isOwner));
  const canEditPaste = Boolean(onEditPaste && canManagePaste);
  const canDeletePaste = Boolean(onDeletePaste && canManagePaste);
  const canBumpRank = Boolean(
    currentUser &&
      (currentUser.rank === 'Rich' ||
        currentUser.rank === 'Elite' ||
        currentUser.rank === 'Council' ||
        isStaff)
  );
  const canBumpPaste = Boolean(
    onBumpPaste && canManagePaste && canBumpRank && (paste.visibility || 'public') === 'public'
  );
  const bumpCooldownMs =
    currentUser?.rank === 'Rich'
      ? 7 * 24 * 60 * 60 * 1000
      : currentUser?.rank === 'Elite' || currentUser?.rank === 'Council'
        ? 24 * 60 * 60 * 1000
        : 0;
  const bumpCooldownLabel = (() => {
    if (!paste.lastBumpedAt || bumpCooldownMs === 0) return null;
    const remaining = bumpCooldownMs - (Date.now() - new Date(paste.lastBumpedAt).getTime());
    if (remaining <= 0) return null;
    const hours = Math.max(1, Math.ceil(remaining / (60 * 60 * 1000)));
    return hours >= 24 ? `${Math.ceil(hours / 24)}d` : `${hours}h`;
  })();
  const canTransferPaste = Boolean(
    onTransferPaste &&
      canManagePaste &&
      currentUser &&
      (currentUser.rank === 'Elite' || currentUser.rank === 'Council' || isStaff)
  );
  const isLocked = Boolean(paste.isLocked);
  const expirationLabel = formatExpirationLabel(paste);
  const pinRemainingLabel = formatPinRemaining(paste);

  const comments = paste.comments ?? [];

  const handleCopyRaw = async () => {
    if (isLocked) return;
    const ok = await copyTextSafely(paste.content);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleCopyShareLink = async () => {
    const ok = await copyTextSafely(buildPasteUrl(paste.id));
    if (ok) {
      setCopiedShare(true);
      setTimeout(() => setCopiedShare(false), 2000);
    }
  };

  const rawTextHref = `/paste/${encodeURIComponent(paste.id)}/raw`;

  const handleDownload = () => {
    if (isLocked) return;
    const filename = `${paste.title.replace(/[^a-z0-9_-]/gi, '_') || 'dump'}.txt`;
    const blob = new Blob([paste.content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleCommentSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!commentText.trim() || !onAddComment) return;
    onAddComment(paste.id, commentText, replyTo?.id);
    setCommentText('');
    setReplyTo(null);
  };

  const handleSaveCommentEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCommentId || !editCommentDraft.trim() || !onEditComment) return;
    setIsSavingCommentEdit(true);
    try {
      await onEditComment(paste.id, editingCommentId, editCommentDraft.trim());
      setEditingCommentId(null);
      setEditCommentDraft('');
    } finally {
      setIsSavingCommentEdit(false);
    }
  };

  const handleUpvoteClick = async () => {
    if (!onToggleUpvote || isUpvoting) return;
    setIsUpvoting(true);
    try {
      await onToggleUpvote(paste.id);
    } finally {
      setIsUpvoting(false);
    }
  };

  const handleBookmarkClick = async () => {
    if (!onToggleBookmark || isBookmarking) return;
    setIsBookmarking(true);
    try {
      await onToggleBookmark(paste.id);
    } finally {
      setIsBookmarking(false);
    }
  };

  const handleBumpClick = async () => {
    if (!onBumpPaste || isBumping || bumpCooldownLabel) return;
    setIsBumping(true);
    try {
      await onBumpPaste(paste.id);
    } finally {
      setIsBumping(false);
    }
  };

  const handleTransferSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = transferTarget.trim();
    if (!onTransferPaste || !cleaned || isTransferring) return;
    setTransferError(null);
    setIsTransferring(true);
    try {
      await onTransferPaste(paste.id, cleaned);
      setTransferTarget('');
      setIsTransferOpen(false);
    } catch (err) {
      setTransferError(err instanceof Error ? err.message : 'Transfer failed.');
    } finally {
      setIsTransferring(false);
    }
  };

  const handleReportSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!onReportPaste) return;
    onReportPaste(paste.id, reportReason, reportDetails);
    setReportDetails('');
    setIsReportOpen(false);
  };

  const handleUnlockSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onUnlockPaste || !unlockPassword) return;
    setUnlockError(null);
    setIsUnlocking(true);
    try {
      await onUnlockPaste(paste.id, unlockPassword);
      setUnlockPassword('');
    } catch (err) {
      setUnlockError(err instanceof Error ? err.message : 'Incorrect password.');
    } finally {
      setIsUnlocking(false);
    }
  };

  const renderCopyIcon = () => (
    <AnimatePresence mode="wait" initial={false}>
      {copied ? (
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
  );

  return (
    <>
      <AnimatePresence mode="wait" initial={false}>
        {isRawMode && !isLocked ? (
          <motion.div
            key="raw-mode"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.16, ease: EASE_OUT }}
            className="min-h-[calc(100dvh-48px)] md:min-h-[calc(100dvh-56px)] bg-black text-white p-3 sm:p-4 font-mono text-xs"
          >
            <div className="sticky top-12 md:top-14 z-20 mb-4 flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between border border-[#2b2b2b] bg-[#111111]/95 px-3 py-2.5 backdrop-blur rounded">
              <div className="min-w-0">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-[#888888] shrink-0">Raw:</span>
                  <span className="font-semibold text-white truncate">{paste.title}</span>
                </div>
                <div className="text-[11px] text-[#777777] tabular-nums mt-0.5">
                  {paste.content.length} chars · {paste.content.split('\n').length} lines
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.96 }}
                  transition={{ duration: 0.1 }}
                  onClick={() => setRawWrap((w) => !w)}
                  className="min-h-[40px] sm:min-h-[32px] rounded border border-[#333333] bg-[#1a1a1a] hover:bg-[#242424] px-3 text-xs text-[#cccccc] cursor-pointer font-sans whitespace-nowrap"
                >
                  {rawWrap ? 'Wrap: On' : 'Wrap: Off'}
                </motion.button>
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.96 }}
                  transition={{ duration: 0.1 }}
                  onClick={handleCopyRaw}
                  className="min-h-[40px] sm:min-h-[32px] rounded border border-[#3a3a3a] bg-[#222222] hover:bg-[#2c2c2c] px-3 text-xs text-white cursor-pointer font-sans font-medium flex items-center gap-1.5 whitespace-nowrap"
                >
                  {renderCopyIcon()}
                  <span>{copied ? 'Copied' : 'Copy All'}</span>
                </motion.button>
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.96 }}
                  transition={{ duration: 0.1 }}
                  onClick={() => setIsRawMode(false)}
                  className="min-h-[40px] sm:min-h-[32px] rounded border border-[#444444] bg-[#333333] hover:bg-[#3d3d3d] px-3 text-xs text-white cursor-pointer font-sans font-medium whitespace-nowrap"
                >
                  Exit Raw
                </motion.button>
              </div>
            </div>

            <pre
              className={`leading-relaxed select-all selection:bg-[#333333] selection:text-white font-mono text-xs sm:text-[13px] bg-black p-2 overflow-x-auto ${
                rawWrap ? 'whitespace-pre-wrap break-words' : 'whitespace-pre'
              }`}
            >
              {paste.content}
            </pre>
          </motion.div>
        ) : (
          <motion.div
            key="standard-mode"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.16, ease: EASE_OUT }}
            className="min-h-[calc(100dvh-48px)] md:min-h-[calc(100dvh-56px)] bg-black text-white flex flex-col md:flex-row"
          >
            {/* Left: Toolbar + Text Content */}
            <div className="flex-1 min-w-0 flex flex-col">
              <div className="flex items-center justify-between gap-2 border-b border-[#1f1f1f] bg-[#0a0a0a] px-3 py-2 sm:px-6 min-w-0">
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.96 }}
                  transition={{ duration: 0.1 }}
                  onClick={onBack}
                  className="min-h-[44px] sm:min-h-[34px] inline-flex items-center gap-1.5 rounded px-2 text-xs text-[#aaaaaa] hover:text-white hover:bg-[#161616] cursor-pointer whitespace-nowrap shrink-0"
                >
                  <ArrowLeft className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
                  <span>Back</span>
                </motion.button>

                <div className="flex items-center gap-1.5 min-w-0">
                  {canEditPaste && (
                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.96 }}
                      transition={{ duration: 0.1 }}
                      onClick={() => onEditPaste?.(paste)}
                      className="hidden sm:inline-flex min-h-[34px] border border-[#333333] bg-[#141414] hover:bg-[#202020] active:bg-[#262626] px-3 rounded text-xs text-[#e5e5e5] cursor-pointer font-sans items-center gap-1.5 whitespace-nowrap"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      <span>Edit</span>
                    </motion.button>
                  )}
                  {!isLocked && (
                    <>
                      {isMarkdownPaste && (
                        <motion.button
                          type="button"
                          whileTap={{ scale: 0.96 }}
                          transition={{ duration: 0.1 }}
                          onClick={() =>
                            setMdViewMode((m) => (m === 'rendered' ? 'source' : 'rendered'))
                          }
                          title={mdViewMode === 'rendered' ? 'View Markdown source' : 'View rendered Markdown'}
                          className={`hidden sm:inline-flex min-h-[34px] border px-2.5 rounded text-xs cursor-pointer font-sans items-center gap-1.5 whitespace-nowrap transition-colors ${
                            mdViewMode === 'rendered'
                              ? 'border-[#444444] bg-[#202020] text-white'
                              : 'border-[#333333] bg-[#141414] text-[#999999] hover:text-white'
                          }`}
                        >
                          {mdViewMode === 'rendered' ? (
                            <Code2 className="h-3.5 w-3.5" />
                          ) : (
                            <Eye className="h-3.5 w-3.5" />
                          )}
                          <span>{mdViewMode === 'rendered' ? 'Source' : 'Preview'}</span>
                        </motion.button>
                      )}
                      {(!isMarkdownPaste || mdViewMode === 'source') && (
                        <motion.button
                          type="button"
                          whileTap={{ scale: 0.96 }}
                          transition={{ duration: 0.1 }}
                          onClick={() => setShowLineNumbers((v) => !v)}
                          aria-pressed={showLineNumbers}
                          title={showLineNumbers ? 'Hide line numbers' : 'Show line numbers'}
                          className={`hidden sm:inline-flex min-h-[34px] border px-2.5 rounded text-xs cursor-pointer font-sans items-center gap-1.5 whitespace-nowrap transition-colors ${
                            showLineNumbers
                              ? 'border-[#444444] bg-[#202020] text-white'
                              : 'border-[#333333] bg-[#141414] text-[#999999] hover:text-white'
                          }`}
                        >
                          <ListOrdered className="h-3.5 w-3.5" />
                          <span>Lines</span>
                        </motion.button>
                      )}
                      {onToggleUpvote && (
                        <motion.button
                          type="button"
                          disabled={isUpvoting}
                          whileTap={{ scale: 0.96 }}
                          transition={{ duration: 0.1 }}
                          onClick={() => void handleUpvoteClick()}
                          aria-pressed={Boolean(paste.hasUpvoted)}
                          title={paste.hasUpvoted ? 'Remove upvote' : 'Upvote paste'}
                          className={`min-h-[40px] sm:min-h-[34px] border px-2.5 rounded text-xs cursor-pointer font-sans inline-flex items-center gap-1 whitespace-nowrap tabular-nums transition-colors ${
                            paste.hasUpvoted
                              ? 'border-[#00aaff]/60 bg-[#0b2535] text-[#38bdf8]'
                              : 'border-[#333333] bg-[#141414] text-[#cccccc] hover:text-white'
                          }`}
                        >
                          <ArrowBigUp
                            className={`h-4 w-4 ${paste.hasUpvoted ? 'fill-current' : ''}`}
                          />
                          <span>{paste.upvotesCount || 0}</span>
                        </motion.button>
                      )}
                      {onToggleBookmark && (
                        <motion.button
                          type="button"
                          disabled={isBookmarking}
                          whileTap={{ scale: 0.96 }}
                          transition={{ duration: 0.1 }}
                          onClick={() => void handleBookmarkClick()}
                          aria-pressed={Boolean(paste.hasBookmarked)}
                          title={paste.hasBookmarked ? 'Remove bookmark' : 'Bookmark paste'}
                          className={`min-h-[40px] sm:min-h-[34px] border px-2.5 rounded text-xs cursor-pointer font-sans inline-flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                            paste.hasBookmarked
                              ? 'border-[#fbbf24]/60 bg-[#261b05] text-[#fbbf24]'
                              : 'border-[#333333] bg-[#141414] text-[#cccccc] hover:text-white'
                          }`}
                        >
                          <Bookmark
                            className={`h-3.5 w-3.5 ${paste.hasBookmarked ? 'fill-current' : ''}`}
                          />
                          <span className="hidden sm:inline">
                            {paste.hasBookmarked ? 'Saved' : 'Save'}
                          </span>
                        </motion.button>
                      )}
                      <motion.button
                        type="button"
                        whileTap={{ scale: 0.96 }}
                        transition={{ duration: 0.1 }}
                        onClick={() => setIsRawMode(true)}
                        className="hidden sm:inline-flex items-center min-h-[34px] border border-[#333333] bg-[#141414] hover:bg-[#202020] active:bg-[#262626] px-3 rounded text-xs text-[#e5e5e5] cursor-pointer font-sans whitespace-nowrap"
                        title="Switch to unformatted raw mode"
                      >
                        View Raw
                      </motion.button>
                      <motion.button
                        type="button"
                        whileTap={{ scale: 0.96 }}
                        transition={{ duration: 0.1 }}
                        onClick={handleCopyRaw}
                        className="min-h-[40px] min-w-[40px] sm:min-w-0 sm:min-h-[34px] border border-[#333333] bg-[#141414] hover:bg-[#202020] active:bg-[#262626] px-2.5 sm:px-3 rounded text-xs text-[#e5e5e5] cursor-pointer font-sans inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
                        title="Copy text"
                        aria-label="Copy text"
                      >
                        {renderCopyIcon()}
                        <span className="hidden sm:inline">{copied ? 'Copied' : 'Copy'}</span>
                      </motion.button>
                    </>
                  )}
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.96 }}
                    transition={{ duration: 0.1 }}
                    onClick={() => void handleCopyShareLink()}
                    className="hidden sm:inline-flex min-h-[34px] border border-[#333333] bg-[#141414] hover:bg-[#202020] active:bg-[#262626] px-3 rounded text-xs text-[#e5e5e5] cursor-pointer font-sans items-center gap-1.5 whitespace-nowrap"
                    title="Copy share link"
                  >
                    {copiedShare ? (
                      <Check className="h-3.5 w-3.5 text-green-400" />
                    ) : (
                      <Share2 className="h-3.5 w-3.5" />
                    )}
                    <span>{copiedShare ? 'Link Copied' : 'Share'}</span>
                  </motion.button>
                  <div className="relative">
                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.94 }}
                      transition={{ duration: 0.1 }}
                      onClick={() => setMenuOpen(!menuOpen)}
                      aria-label="More paste options"
                      className="flex h-10 w-10 sm:h-[34px] sm:w-[34px] items-center justify-center border border-[#333333] bg-[#141414] hover:bg-[#202020] active:bg-[#262626] rounded text-[#aaaaaa] hover:text-white cursor-pointer"
                      title="Options"
                    >
                      <Menu className="h-4 w-4" />
                    </motion.button>

                    <AnimatePresence>
                      {menuOpen && (
                        <motion.div
                          initial={{ opacity: 0, scale: 0.96, y: -4 }}
                          animate={{ opacity: 1, scale: 1, y: 0 }}
                          exit={{ opacity: 0, scale: 0.96, y: -4 }}
                          transition={{ duration: 0.14, ease: EASE_OUT }}
                          style={{ transformOrigin: 'top right' }}
                          className="absolute right-0 mt-1.5 w-48 rounded border border-[#2b2b2b] bg-[#121212] py-1 shadow-2xl text-xs z-50 text-[#cccccc]"
                          onClick={() => setMenuOpen(false)}
                        >
                          <button
                            type="button"
                            onClick={onBack}
                            className="w-full min-h-[42px] sm:min-h-[34px] px-3 py-1.5 text-left hover:bg-[#1f1f1f] active:bg-[#262626] flex items-center gap-2 cursor-pointer"
                          >
                            <ArrowLeft className="h-3.5 w-3.5" />
                            <span>Back to Home</span>
                          </button>
                          {canEditPaste && (
                            <button
                              type="button"
                              onClick={() => onEditPaste?.(paste)}
                              className="w-full min-h-[42px] sm:min-h-[34px] px-3 py-1.5 text-left hover:bg-[#1f1f1f] active:bg-[#262626] flex items-center gap-2 cursor-pointer"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                              <span>Edit Paste</span>
                            </button>
                          )}
                          {!isLocked && (
                            <>
                              {isMarkdownPaste && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setMdViewMode((m) => (m === 'rendered' ? 'source' : 'rendered'))
                                  }
                                  className="sm:hidden w-full min-h-[42px] px-3 py-1.5 text-left hover:bg-[#1f1f1f] active:bg-[#262626] flex items-center gap-2 cursor-pointer"
                                >
                                  {mdViewMode === 'rendered' ? (
                                    <Code2 className="h-3.5 w-3.5" />
                                  ) : (
                                    <Eye className="h-3.5 w-3.5" />
                                  )}
                                  <span>
                                    {mdViewMode === 'rendered'
                                      ? 'View Markdown Source'
                                      : 'View Markdown Preview'}
                                  </span>
                                </button>
                              )}
                              {(!isMarkdownPaste || mdViewMode === 'source') && (
                                <button
                                  type="button"
                                  onClick={() => setShowLineNumbers((v) => !v)}
                                  className="sm:hidden w-full min-h-[42px] px-3 py-1.5 text-left hover:bg-[#1f1f1f] active:bg-[#262626] flex items-center gap-2 cursor-pointer"
                                >
                                  <ListOrdered className="h-3.5 w-3.5" />
                                  <span>
                                    {showLineNumbers ? 'Hide Line Numbers' : 'Show Line Numbers'}
                                  </span>
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => setIsRawMode(true)}
                                className="w-full min-h-[42px] sm:min-h-[34px] px-3 py-1.5 text-left hover:bg-[#1f1f1f] active:bg-[#262626] flex items-center gap-2 cursor-pointer"
                              >
                                <Copy className="h-3.5 w-3.5" />
                                <span>View Raw</span>
                              </button>
                              <button
                                type="button"
                                onClick={handleCopyRaw}
                                className="w-full min-h-[42px] sm:min-h-[34px] px-3 py-1.5 text-left hover:bg-[#1f1f1f] active:bg-[#262626] flex items-center gap-2 cursor-pointer"
                              >
                                {copied ? (
                                  <Check className="h-3.5 w-3.5 text-green-400" />
                                ) : (
                                  <Copy className="h-3.5 w-3.5" />
                                )}
                                <span>{copied ? 'Copied Text' : 'Copy Text'}</span>
                              </button>
                              <a
                                href={rawTextHref}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="w-full min-h-[42px] sm:min-h-[34px] px-3 py-1.5 text-left hover:bg-[#1f1f1f] active:bg-[#262626] flex items-center gap-2 cursor-pointer"
                              >
                                <ExternalLink className="h-3.5 w-3.5" />
                                <span>Open Raw URL</span>
                              </a>
                              <button
                                type="button"
                                onClick={handleDownload}
                                className="w-full min-h-[42px] sm:min-h-[34px] px-3 py-1.5 text-left hover:bg-[#1f1f1f] active:bg-[#262626] flex items-center gap-2 cursor-pointer"
                              >
                                <Download className="h-3.5 w-3.5" />
                                <span>Download .txt</span>
                              </button>
                              {onForkPaste && (
                                <button
                                  type="button"
                                  onClick={() => onForkPaste(paste)}
                                  className="w-full min-h-[42px] sm:min-h-[34px] px-3 py-1.5 text-left hover:bg-[#1f1f1f] active:bg-[#262626] flex items-center gap-2 cursor-pointer"
                                >
                                  <GitFork className="h-3.5 w-3.5" />
                                  <span>Fork Paste</span>
                                </button>
                              )}
                            </>
                          )}
                          <button
                            type="button"
                            onClick={() => void handleCopyShareLink()}
                            className="w-full min-h-[42px] sm:min-h-[34px] px-3 py-1.5 text-left hover:bg-[#1f1f1f] active:bg-[#262626] flex items-center gap-2 cursor-pointer"
                          >
                            {copiedShare ? (
                              <Check className="h-3.5 w-3.5 text-green-400" />
                            ) : (
                              <Share2 className="h-3.5 w-3.5" />
                            )}
                            <span>{copiedShare ? 'Link Copied' : 'Copy Share Link'}</span>
                          </button>
                          {onToggleBookmark && (
                            <button
                              type="button"
                              disabled={isBookmarking}
                              onClick={() => void handleBookmarkClick()}
                              className="w-full min-h-[42px] sm:min-h-[34px] px-3 py-1.5 text-left hover:bg-[#1f1f1f] active:bg-[#262626] flex items-center gap-2 cursor-pointer"
                            >
                              <Bookmark
                                className={`h-3.5 w-3.5 ${
                                  paste.hasBookmarked ? 'fill-current text-[#fbbf24]' : ''
                                }`}
                              />
                              <span>
                                {paste.hasBookmarked ? 'Remove Bookmark' : 'Bookmark Paste'}
                              </span>
                            </button>
                          )}
                          {onReportPaste && (
                            <button
                              type="button"
                              onClick={() => setIsReportOpen(true)}
                              className="w-full min-h-[42px] sm:min-h-[34px] px-3 py-1.5 text-left hover:bg-[#1f1f1f] active:bg-[#262626] flex items-center gap-2 text-[#f97316] cursor-pointer"
                            >
                              <Flag className="h-3.5 w-3.5" />
                              <span>{hasReported ? 'Reported' : 'Report Paste'}</span>
                            </button>
                          )}
                          {canDeletePaste && (
                            <button
                              type="button"
                              onClick={() => setConfirmDelete(true)}
                              className="w-full min-h-[42px] sm:min-h-[34px] px-3 py-1.5 text-left hover:bg-[#1f1f1f] active:bg-[#262626] flex items-center gap-2 text-[#ef4444] cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              <span>Delete Paste</span>
                            </button>
                          )}
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                </div>
              </div>

              {burnedAfterView && (
                <div className="mx-4 mt-4 sm:mx-6 flex items-center gap-2 rounded border border-[#5c2b12] bg-[#1a0d06] px-3.5 py-2.5 text-xs text-[#fdba74]">
                  <Flame className="h-4 w-4 shrink-0" />
                  <span>
                    Burn after reading: this paste has been permanently removed after this view.
                  </span>
                </div>
              )}

              {/* Content or Password Lock Prompt */}
              {isLocked ? (
                <div className="flex-1 flex items-center justify-center p-6 min-h-[360px]">
                  <form
                    onSubmit={(e) => void handleUnlockSubmit(e)}
                    className="w-full max-w-sm rounded border border-[#2b2b2b] bg-[#0c0c0c] p-6 text-center space-y-4"
                  >
                    <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full border border-[#333333] bg-[#141414] text-[#cccccc]">
                      <Lock className="h-5 w-5" />
                    </div>
                    <div>
                      <h1 className="text-base font-bold text-white break-words">
                        {paste.title}
                      </h1>
                      <p className="mt-1 text-xs text-[#888888]">
                        This paste is password protected. Enter the password to view it.
                      </p>
                    </div>
                    <input
                      type="password"
                      value={unlockPassword}
                      onChange={(e) => {
                        setUnlockPassword(e.target.value);
                        if (unlockError) setUnlockError(null);
                      }}
                      placeholder="Enter paste password..."
                      aria-label="Paste password"
                      autoFocus
                      className="w-full min-h-[42px] sm:min-h-[38px] rounded border border-[#333333] bg-[#141414] px-3 text-base sm:text-xs text-white placeholder:text-[#666666] focus:border-[#555555] focus:outline-none"
                    />
                    {unlockError && (
                      <p className="text-xs text-[#ef4444]" role="alert">
                        {unlockError}
                      </p>
                    )}
                    <motion.button
                      type="submit"
                      disabled={isUnlocking || !unlockPassword}
                      whileTap={{ scale: 0.97 }}
                      className="w-full min-h-[42px] sm:min-h-[38px] rounded border border-[#3a3a3a] bg-[#222222] hover:bg-[#2c2c2c] disabled:opacity-50 disabled:cursor-not-allowed text-xs font-semibold text-white cursor-pointer"
                    >
                      {isUnlocking ? 'Unlocking...' : 'Unlock Paste'}
                    </motion.button>
                  </form>
                </div>
              ) : (
                <div className="flex-1 p-3 sm:p-5 overflow-x-auto min-h-[300px] md:min-h-[500px]">
                  <div className="md:hidden mb-3 px-1 pb-2.5 border-b border-[#191919] space-y-1.5">
                    <h1 className="text-base font-bold text-white break-words">
                      {paste.title}
                    </h1>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#888888] tabular-nums">
                      <span className="truncate">
                        {paste.author !== 'Anonymous' ? (
                          <button
                            type="button"
                            onClick={() => onSelectUser(paste.author)}
                            className="hover:underline cursor-pointer"
                          >
                            {renderUserBadge(
                              paste.author,
                              userAvatarMap.get(paste.author.toLowerCase())?.rank ?? paste.authorRank,
                              userAvatarMap.get(paste.author.toLowerCase())?.customColor ??
                                paste.authorColor
                            )}
                          </button>
                        ) : (
                          paste.author
                        )}
                        <span className="mx-1.5">·</span>
                        {paste.views} views
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          document
                            .getElementById('paste-comments-section')
                            ?.scrollIntoView({ behavior: 'smooth' });
                        }}
                        className="inline-flex items-center gap-1 text-[#00aaff] hover:underline cursor-pointer shrink-0"
                      >
                        <MessageSquare className="h-3 w-3" />
                        <span>{paste.commentsCount} comments</span>
                      </button>
                    </div>
                  </div>
                  {isMarkdownPaste && mdViewMode === 'rendered' ? (
                    <div className="max-w-3xl px-1">
                      {renderSafeMarkdown(paste.content, knownUsernames, onSelectUser, {
                        keyPrefix: `paste-${paste.id}`,
                      })}
                    </div>
                  ) : (
                    <div className="font-mono text-xs sm:text-[13px] leading-5 text-[#f4f4f5] selection:bg-[#333333] selection:text-white">
                    {showLineNumbers ? (
                      <div className="table w-full border-collapse">
                        {contentLines.map((line, i) => (
                          <div key={i} className="table-row hover:bg-[#0d0d0d]">
                            <span
                              aria-hidden="true"
                              className="table-cell select-none pr-4 pl-1 text-right text-[#555555] tabular-nums w-10 align-top"
                            >
                              {i + 1}
                            </span>
                            <span
                              className={`table-cell align-top ${
                                highlightLang === 'plain'
                                  ? 'whitespace-pre-wrap break-words'
                                  : 'whitespace-pre'
                              }`}
                            >
                              {renderHighlightedLine(
                                line,
                                highlightLang,
                                knownUsernames,
                                onSelectUser,
                                i
                              )}
                            </span>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <pre
                        className={`px-1 ${
                          highlightLang === 'plain'
                            ? 'whitespace-pre-wrap break-words'
                            : 'whitespace-pre'
                        }`}
                      >
                        {contentLines.map((line, i) => (
                          <React.Fragment key={i}>
                            {renderHighlightedLine(
                              line,
                              highlightLang,
                              knownUsernames,
                              onSelectUser,
                              i
                            )}
                            {i < contentLines.length - 1 ? '\n' : null}
                          </React.Fragment>
                        ))}
                      </pre>
                    )}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Right: Metadata Sidebar */}
            <aside className="w-full md:w-80 shrink-0 border-t md:border-t-0 md:border-l border-[#1f1f1f] bg-black p-4 pb-safe text-xs font-sans">
              <pre className="hidden md:block text-[10px] leading-[13px] font-mono text-white select-none mb-6 overflow-x-hidden text-center">
                {asciiBanner}
              </pre>

              {/* Metadata Details */}
              <div className="space-y-2 text-xs text-[#cccccc] mb-5">
                <div className="flex justify-between gap-3">
                  <span className="font-bold text-white shrink-0">Title:</span>
                  <span className="text-right text-[#aaaaaa] truncate min-w-0">
                    {paste.title}
                  </span>
                </div>
                <div className="flex justify-between gap-3">
                  <span className="font-bold text-white shrink-0">Created:</span>
                  <span className="text-right text-[#aaaaaa] tabular-nums">{paste.addedDate}</span>
                </div>
                {paste.editedDate && (
                  <div className="flex justify-between gap-3">
                    <span className="font-bold text-white shrink-0">Edited:</span>
                    <span className="text-right text-[#aaaaaa] tabular-nums">
                      {paste.editedDate}
                    </span>
                  </div>
                )}
                {paste.lastBumpedAt && (
                  <div className="flex justify-between gap-3">
                    <span className="font-bold text-white shrink-0">Bumped:</span>
                    <span className="text-right text-[#aaaaaa] tabular-nums">
                      {new Date(paste.lastBumpedAt).toLocaleDateString('en-US', {
                        month: 'short',
                        day: 'numeric',
                        year: 'numeric',
                      })}
                    </span>
                  </div>
                )}
                <div className="flex justify-between gap-3">
                  <span className="font-bold text-white shrink-0">Author:</span>
                  <span className="text-right min-w-0 truncate">
                    {paste.author !== 'Anonymous' ? (
                      <button
                        type="button"
                        onClick={() => onSelectUser(paste.author)}
                        className="cursor-pointer hover:underline"
                      >
                        {renderUserBadge(
                          paste.author,
                          userAvatarMap.get(paste.author.toLowerCase())?.rank ?? paste.authorRank,
                          userAvatarMap.get(paste.author.toLowerCase())?.customColor ??
                            paste.authorColor
                        )}
                      </button>
                    ) : (
                      <span className="text-[#aaaaaa]">{paste.author}</span>
                    )}
                  </span>
                </div>
                {paste.visibility && paste.visibility !== 'public' && (
                  <div className="flex justify-between gap-3">
                    <span className="font-bold text-white shrink-0">Visibility:</span>
                    <span className="text-right text-[#aaaaaa] capitalize">
                      {paste.visibility}
                    </span>
                  </div>
                )}
                {paste.quarantined && (
                  <div className="flex justify-between gap-3">
                    <span className="font-bold text-white shrink-0">Status:</span>
                    <span className="text-right text-amber-400">
                      Quarantined by AutoMod
                    </span>
                  </div>
                )}
                {pinRemainingLabel && (
                  <div className="flex justify-between gap-3">
                    <span className="font-bold text-white shrink-0">Pinned:</span>
                    <span className="text-right text-[#aaaaaa] tabular-nums">
                      {pinRemainingLabel}
                    </span>
                  </div>
                )}
                {expirationLabel && (
                  <div className="flex justify-between gap-3">
                    <span className="font-bold text-white shrink-0">Expires:</span>
                    <span className="text-right text-[#aaaaaa] tabular-nums">
                      {expirationLabel}
                    </span>
                  </div>
                )}
                {paste.hasPassword && (
                  <div className="flex justify-between gap-3">
                    <span className="font-bold text-white shrink-0">Access:</span>
                    <span className="text-right text-[#aaaaaa]">Password protected</span>
                  </div>
                )}
                <div className="flex justify-between gap-3">
                  <span className="font-bold text-white shrink-0">Views:</span>
                  <span className="text-right text-[#aaaaaa] tabular-nums">{paste.views}</span>
                </div>
                <div className="flex justify-between gap-3">
                  <span className="font-bold text-white shrink-0">Upvotes:</span>
                  <span className="text-right text-[#aaaaaa] tabular-nums">
                    {paste.upvotesCount || 0}
                  </span>
                </div>
                <div className="flex justify-between gap-3">
                  <span className="font-bold text-white shrink-0">Comments:</span>
                  <span className="text-right text-[#aaaaaa] tabular-nums">
                    {paste.commentsCount}
                  </span>
                </div>
                {paste.tags && paste.tags.length > 0 && (
                  <div className="pt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
                    {paste.tags.map((tag) => (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => onSelectTag?.(tag)}
                        className="text-[11px] text-[#00aaff] hover:underline cursor-pointer"
                      >
                        #{tag}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Action Buttons in Sidebar */}
              <div className="space-y-2 mb-5">
                {canEditPaste && (
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.98 }}
                    transition={{ duration: 0.1 }}
                    onClick={() => onEditPaste?.(paste)}
                    className="w-full min-h-[44px] sm:min-h-[36px] py-2 px-3 border border-[#3a3a3a] bg-[#222222] hover:bg-[#2c2c2c] text-center text-xs text-white font-medium transition-colors cursor-pointer rounded flex items-center justify-center gap-1.5"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    <span>Edit Paste</span>
                  </motion.button>
                )}
                {canBumpPaste && (
                  <motion.button
                    type="button"
                    disabled={isBumping || Boolean(bumpCooldownLabel)}
                    whileTap={{ scale: 0.98 }}
                    transition={{ duration: 0.1 }}
                    onClick={() => void handleBumpClick()}
                    className="w-full min-h-[40px] sm:min-h-[34px] py-1.5 px-3 border border-[#333333] bg-[#161616] hover:bg-[#202020] disabled:opacity-50 disabled:cursor-not-allowed text-center text-xs text-[#e5e5e5] font-medium transition-colors cursor-pointer rounded flex items-center justify-center gap-1.5"
                  >
                    <ArrowUpToLine className="h-3.5 w-3.5" />
                    <span>
                      {isBumping
                        ? 'Bumping...'
                        : bumpCooldownLabel
                          ? `Bump available in ${bumpCooldownLabel}`
                          : 'Bump to Top'}
                    </span>
                  </motion.button>
                )}
                {canTransferPaste && (
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.98 }}
                    transition={{ duration: 0.1 }}
                    onClick={() => {
                      setIsTransferOpen((v) => !v);
                      setTransferError(null);
                    }}
                    className="w-full min-h-[40px] sm:min-h-[34px] py-1.5 px-3 border border-[#333333] bg-[#161616] hover:bg-[#202020] text-center text-xs text-[#e5e5e5] font-medium transition-colors cursor-pointer rounded flex items-center justify-center gap-1.5"
                  >
                    <ArrowRightLeft className="h-3.5 w-3.5" />
                    <span>Transfer Ownership</span>
                  </motion.button>
                )}
                {canTransferPaste && isTransferOpen && (
                  <form
                    onSubmit={(e) => void handleTransferSubmit(e)}
                    className="rounded border border-[#2b2b2b] bg-[#101010] p-3 space-y-2"
                  >
                    <label
                      htmlFor="transfer-target"
                      className="block text-[11px] font-medium text-[#aaaaaa]"
                    >
                      New owner username
                    </label>
                    <input
                      id="transfer-target"
                      type="text"
                      value={transferTarget}
                      maxLength={32}
                      onChange={(e) => {
                        setTransferTarget(e.target.value);
                        if (transferError) setTransferError(null);
                      }}
                      placeholder="Enter username..."
                      className="w-full min-h-[36px] sm:min-h-[30px] rounded border border-[#333333] bg-[#161616] px-2.5 text-base sm:text-xs text-white placeholder:text-[#666666] focus:border-[#555555] focus:outline-none"
                    />
                    {transferError && (
                      <p className="text-[11px] text-[#ef4444]" role="alert">
                        {transferError}
                      </p>
                    )}
                    <div className="flex items-center gap-2">
                      <button
                        type="submit"
                        disabled={isTransferring || !transferTarget.trim()}
                        className="flex-1 min-h-[34px] sm:min-h-[28px] rounded border border-[#3a3a3a] bg-[#222222] hover:bg-[#2c2c2c] disabled:opacity-50 text-xs font-medium text-white cursor-pointer"
                      >
                        {isTransferring ? 'Transferring...' : 'Transfer'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setIsTransferOpen(false);
                          setTransferTarget('');
                          setTransferError(null);
                        }}
                        className="flex-1 min-h-[34px] sm:min-h-[28px] rounded border border-[#2b2b2b] bg-[#141414] text-xs text-[#aaaaaa] hover:text-white cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  </form>
                )}
                {!isLocked && (
                  <>
                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.98 }}
                      transition={{ duration: 0.1 }}
                      onClick={() => setIsRawMode(true)}
                      className="w-full min-h-[44px] sm:min-h-[36px] py-2 px-3 border border-[#3a3a3a] bg-[#2a2a2a] hover:bg-[#333333] active:bg-[#3d3d3d] text-center text-xs text-white font-medium transition-colors cursor-pointer rounded"
                    >
                      View Raw
                    </motion.button>
                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.98 }}
                      transition={{ duration: 0.1 }}
                      onClick={handleCopyRaw}
                      className="w-full min-h-[44px] sm:min-h-[36px] py-2 px-3 border border-[#333333] bg-[#222222] hover:bg-[#2c2c2c] active:bg-[#363636] text-center text-xs text-[#d1d5db] font-medium transition-colors cursor-pointer rounded"
                    >
                      {copied
                        ? 'copied to clipboard!'
                        : paste.mimeType || 'plain text (text/plain)'}
                    </motion.button>
                    <a
                      href={rawTextHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full min-h-[40px] sm:min-h-[32px] py-1.5 px-3 border border-[#242424] bg-[#0e0e0e] hover:bg-[#181818] text-center text-xs text-[#aaaaaa] hover:text-white transition-colors rounded flex items-center justify-center gap-1.5"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      <span>Direct Raw URL</span>
                    </a>
                  </>
                )}
                {onReportPaste && (
                  <button
                    type="button"
                    disabled={hasReported}
                    onClick={() => setIsReportOpen(true)}
                    className="w-full min-h-[40px] sm:min-h-[32px] py-1.5 px-3 border border-[#242424] bg-[#0e0e0e] hover:bg-[#181818] text-center text-xs text-[#999999] hover:text-[#f97316] disabled:text-[#22c55e] disabled:cursor-default transition-colors cursor-pointer rounded flex items-center justify-center gap-1.5"
                  >
                    <Flag className="h-3.5 w-3.5" />
                    <span>{hasReported ? 'Report submitted' : 'Report paste'}</span>
                  </button>
                )}
              </div>

              {/* Inline Delete Confirmation */}
              {confirmDelete && canDeletePaste && (
                <div className="mb-5 rounded border border-[#5c1a1a] bg-[#1a0a0a] p-3 text-xs space-y-2.5">
                  <p className="text-[#fca5a5]">Delete this paste permanently?</p>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onDeletePaste?.(paste.id)}
                      className="flex-1 min-h-[36px] rounded bg-[#dc2626] hover:bg-[#b91c1c] text-white font-semibold cursor-pointer"
                    >
                      Delete
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(false)}
                      className="flex-1 min-h-[36px] rounded border border-[#333333] bg-[#161616] text-[#cccccc] hover:text-white cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}

              {/* Comment Composer / Login Notice */}
              {!isLocked && (
                <>
                  <div id="paste-comments-section" className="border-t border-[#1f1f1f] pt-4 mb-4">
                    {currentUser && onAddComment ? (
                      <form onSubmit={handleCommentSubmit} className="space-y-2">
                        <label
                          htmlFor="paste-comment"
                          className="block text-[11px] font-medium text-[#888888]"
                        >
                          Add a comment as {currentUser.username}
                        </label>
                        {replyTo && (
                          <div className="flex items-start justify-between gap-2 border-l-2 border-[#00aaff] bg-[#121212] px-2.5 py-1.5 text-[11px]">
                            <div className="min-w-0">
                              <div className="text-[#aaaaaa]">
                                Replying to <span className="text-white">{replyTo.author}</span>
                              </div>
                              <p className="text-[#777777] truncate">{replyTo.snippet}</p>
                            </div>
                            <button
                              type="button"
                              onClick={() => setReplyTo(null)}
                              aria-label="Cancel reply"
                              className="text-[#666666] hover:text-white cursor-pointer shrink-0"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        )}
                        <textarea
                          id="paste-comment"
                          value={commentText}
                          onChange={(e) => setCommentText(e.target.value)}
                          rows={3}
                          maxLength={500}
                          placeholder={
                            replyTo ? `Reply to ${replyTo.author}...` : 'Write a comment...'
                          }
                          className="w-full rounded border border-[#333333] bg-[#121212] px-2.5 py-2 text-base sm:text-xs text-white placeholder:text-[#666666] focus:border-[#555555] focus:outline-none resize-none"
                        />
                        <motion.button
                          type="submit"
                          whileTap={{ scale: 0.97 }}
                          disabled={!commentText.trim()}
                          className="w-full min-h-[40px] sm:min-h-[32px] rounded border border-[#3a3a3a] bg-[#222222] hover:bg-[#2c2c2c] disabled:opacity-40 disabled:cursor-not-allowed text-xs font-semibold text-white cursor-pointer"
                        >
                          {replyTo ? 'Post Reply' : 'Post Comment'}
                        </motion.button>
                      </form>
                    ) : (
                      <p className="text-center text-xs text-[#888888]">
                        You must{' '}
                        <button
                          type="button"
                          onClick={() => onOpenLogin('register')}
                          className="text-[#00aaff] hover:underline cursor-pointer"
                        >
                          register
                        </button>{' '}
                        or{' '}
                        <button
                          type="button"
                          onClick={() => onOpenLogin('login')}
                          className="text-[#00aaff] hover:underline cursor-pointer"
                        >
                          login
                        </button>{' '}
                        to add a comment.
                      </p>
                    )}
                  </div>

                  {/* Comments List with User Avatars */}
                  <div className="border-t border-[#1f1f1f] pt-4 space-y-3">
                    {comments.length === 0 ? (
                      <p className="text-center text-xs text-[#666666]">
                        {paste.commentsCount > 0
                          ? `${paste.commentsCount} archived comment${paste.commentsCount === 1 ? '' : 's'}`
                          : 'no comments found'}
                      </p>
                    ) : (
                      comments.map((c) => {
                        const lookup = userAvatarMap.get(c.author.toLowerCase());
                        const isCommentOwner = Boolean(
                          currentUser &&
                            currentUser.username.toLowerCase() === c.author.toLowerCase()
                        );
                        const canEditComment = Boolean(
                          onEditComment && currentUser && (isStaff || isCommentOwner)
                        );
                        const canDeleteComment = Boolean(
                          onDeleteComment && currentUser && (isStaff || isCommentOwner)
                        );
                        const isEditingThis = editingCommentId === c.id;
                        return (
                          <div
                            key={c.id}
                            className="rounded border border-[#1f1f1f] bg-[#0c0c0c] p-2.5 text-xs"
                          >
                            <div className="flex items-center justify-between gap-2 mb-1.5">
                              <button
                                type="button"
                                onClick={() => onSelectUser(c.author)}
                                className="inline-flex items-center gap-2 cursor-pointer hover:underline min-w-0 truncate"
                              >
                                <UserAvatar
                                  username={c.author}
                                  rank={lookup?.rank ?? c.rank}
                                  avatarUrl={lookup?.avatarUrl}
                                  size="xs"
                                />
                                <span className="truncate">
                                  {renderUserBadge(
                                    c.author,
                                    lookup?.rank ?? c.rank,
                                    lookup?.customColor ?? c.color
                                  )}
                                </span>
                              </button>
                                <div className="flex items-center gap-0.5 shrink-0">
                                  <span className="text-[10px] text-[#666666] tabular-nums mr-1">
                                    {c.createdAt}
                                    {c.editedAt ? ' (edited)' : ''}
                                  </span>
                                  {currentUser && onAddComment && !isEditingThis && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setReplyTo({
                                          id: c.id,
                                          author: c.author,
                                          snippet: c.text.replace(/\s+/g, ' ').slice(0, 120),
                                        });
                                        document.getElementById('paste-comment')?.focus();
                                      }}
                                      aria-label="Reply to comment"
                                      title="Reply"
                                      className="min-h-[34px] min-w-[34px] sm:min-h-[24px] sm:min-w-[24px] inline-flex items-center justify-center rounded text-[#666666] hover:text-white hover:bg-[#1a1a1a] cursor-pointer"
                                    >
                                      <CornerUpLeft className="h-3.5 w-3.5 sm:h-3 sm:w-3" />
                                    </button>
                                  )}
                                  {canEditComment && !isEditingThis && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setEditingCommentId(c.id);
                                        setEditCommentDraft(c.text);
                                      }}
                                      aria-label="Edit comment"
                                      title="Edit"
                                      className="min-h-[34px] min-w-[34px] sm:min-h-[24px] sm:min-w-[24px] inline-flex items-center justify-center rounded text-[#666666] hover:text-white hover:bg-[#1a1a1a] cursor-pointer"
                                    >
                                      <Pencil className="h-3.5 w-3.5 sm:h-3 sm:w-3" />
                                    </button>
                                  )}
                                  {canDeleteComment && (
                                    <button
                                      type="button"
                                      onClick={() => onDeleteComment?.(paste.id, c.id)}
                                      aria-label="Delete comment"
                                      title="Delete"
                                      className="min-h-[34px] min-w-[34px] sm:min-h-[24px] sm:min-w-[24px] inline-flex items-center justify-center rounded text-[#666666] hover:text-[#ef4444] hover:bg-[#1a1a1a] cursor-pointer"
                                    >
                                      <Trash2 className="h-3.5 w-3.5 sm:h-3 sm:w-3" />
                                    </button>
                                  )}
                                </div>
                            </div>

                            {c.replyToAuthor && c.replyToSnippet && (
                              <div className="mb-1.5 border-l-2 border-[#333333] pl-2 text-[11px] text-[#777777] truncate">
                                <span className="text-[#999999]">{c.replyToAuthor}:</span>{' '}
                                {c.replyToSnippet}
                              </div>
                            )}

                            {isEditingThis ? (
                              <form
                                onSubmit={(e) => void handleSaveCommentEdit(e)}
                                className="space-y-1.5"
                              >
                                <textarea
                                  value={editCommentDraft}
                                  onChange={(e) => setEditCommentDraft(e.target.value)}
                                  rows={3}
                                  maxLength={500}
                                  autoFocus
                                  className="w-full rounded border border-[#333333] bg-[#141414] px-2 py-1.5 text-base sm:text-xs text-white focus:border-[#555555] focus:outline-none resize-none"
                                />
                                <div className="flex items-center gap-2">
                                  <button
                                    type="submit"
                                    disabled={isSavingCommentEdit || !editCommentDraft.trim()}
                                    className="min-h-[32px] sm:min-h-[26px] rounded border border-[#3a3a3a] bg-[#222222] hover:bg-[#2c2c2c] disabled:opacity-50 px-2.5 text-[11px] font-medium text-white cursor-pointer"
                                  >
                                    {isSavingCommentEdit ? 'Saving...' : 'Save'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingCommentId(null);
                                      setEditCommentDraft('');
                                    }}
                                    className="min-h-[32px] sm:min-h-[26px] px-2 text-[11px] text-[#888888] hover:text-white cursor-pointer"
                                  >
                                    Cancel
                                  </button>
                                </div>
                              </form>
                            ) : (
                              <p className="text-[#cccccc] whitespace-pre-wrap break-words leading-relaxed">
                                {renderTextWithMentions(
                                  c.text,
                                  knownUsernames,
                                  onSelectUser,
                                  `c-${c.id}`
                                )}
                              </p>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>
                </>
              )}
            </aside>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Report Paste Modal */}
      <AnimatePresence>
        {isReportOpen && onReportPaste && (
          <motion.div
            role="dialog"
            aria-modal="true"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 p-0 sm:p-4 backdrop-blur-sm"
            onClick={() => setIsReportOpen(false)}
          >
            <motion.div
              initial={{ opacity: 0, y: 20, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 16, scale: 0.98 }}
              transition={{ duration: 0.18, ease: EASE_OUT }}
              onClick={(e) => e.stopPropagation()}
              className="w-full sm:max-w-sm max-h-[90dvh] overflow-y-auto rounded-t-2xl sm:rounded border border-[#2b2b2b] bg-[#101010] p-5 pb-safe shadow-2xl text-xs text-[#cccccc]"
            >
              <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-[#333333] sm:hidden" aria-hidden="true" />
              <div className="flex items-center justify-between border-b border-[#222222] pb-3 mb-4">
                <h3 className="text-sm font-bold text-white">Report Paste</h3>
                <button
                  type="button"
                  onClick={() => setIsReportOpen(false)}
                  aria-label="Close report modal"
                  className="flex h-10 w-10 -mr-2 items-center justify-center rounded text-[#888888] hover:text-white cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <form onSubmit={handleReportSubmit} className="space-y-3.5">
                <div>
                  <label htmlFor="report-reason" className="block text-[11px] text-[#888888] mb-1">
                    Reason
                  </label>
                  <select
                    id="report-reason"
                    value={reportReason}
                    onChange={(e) => setReportReason(e.target.value)}
                    className="w-full min-h-[42px] sm:min-h-[36px] rounded border border-[#333333] bg-[#161616] px-3 py-2 text-base sm:text-xs text-white"
                  >
                    {REPORT_REASONS.map((reason) => (
                      <option key={reason} value={reason}>
                        {reason}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="report-details" className="block text-[11px] text-[#888888] mb-1">
                    Additional details (optional)
                  </label>
                  <textarea
                    id="report-details"
                    value={reportDetails}
                    onChange={(e) => setReportDetails(e.target.value)}
                    rows={3}
                    maxLength={300}
                    placeholder="Add context for moderators..."
                    className="w-full rounded border border-[#333333] bg-[#161616] px-3 py-2 text-base sm:text-xs text-white placeholder:text-[#666666] focus:border-[#555555] focus:outline-none resize-none"
                  />
                </div>

                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setIsReportOpen(false)}
                    className="flex-1 min-h-[42px] sm:min-h-[36px] rounded border border-[#2b2b2b] bg-[#141414] text-[#aaaaaa] hover:text-white cursor-pointer"
                  >
                    Cancel
                  </button>
                  <motion.button
                    type="submit"
                    whileTap={{ scale: 0.97 }}
                    className="flex-1 min-h-[42px] sm:min-h-[36px] rounded border border-[#5c2b12] bg-[#7c2d12] hover:bg-[#9a3412] text-white font-semibold cursor-pointer"
                  >
                    Submit Report
                  </motion.button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
};
