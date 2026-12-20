import React, { useState, useEffect } from 'react';
import { motion } from 'motion/react';
import { Lock, X } from 'lucide-react';
import { ExpirationOption, PasteItem, PasteVisibility, UserRank } from '../types';

interface AddPasteViewProps {
  onCreatePaste: (payload: {
    title: string;
    content: string;
    mimeType: string;
    isPinned: boolean;
    pinColor?: 'orange' | 'blue' | 'purple' | 'gold' | 'red';
    visibility: PasteVisibility;
    expirationOption: ExpirationOption;
    password?: string;
    tags?: string[];
  }) => Promise<void>;
  onUpdatePaste?: (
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
  ) => Promise<void>;
  currentUser?: { username: string; rank?: UserRank } | null;
  onNavigateHome: () => void;
  initialPaste?: PasteItem | null;
  editingPaste?: PasteItem | null;
}

const MIME_OPTIONS = [
  { value: 'text/plain (text/plain)', label: 'Plain Text' },
  { value: 'text/x-python', label: 'Python' },
  { value: 'application/javascript', label: 'JavaScript' },
  { value: 'text/x-shellscript', label: 'Bash / Shell' },
  { value: 'application/json', label: 'JSON' },
  { value: 'text/html', label: 'HTML' },
];

const EXPIRATION_OPTIONS: { value: ExpirationOption; label: string }[] = [
  { value: 'never', label: 'Never' },
  { value: '1h', label: '1 Hour' },
  { value: '1d', label: '1 Day' },
  { value: '7d', label: '7 Days' },
  { value: '30d', label: '30 Days' },
  { value: 'burn', label: 'Burn after reading' },
];

export const AddPasteView: React.FC<AddPasteViewProps> = ({
  onCreatePaste,
  onUpdatePaste,
  currentUser,
  onNavigateHome,
  initialPaste,
  editingPaste,
}) => {
  const isEditing = Boolean(editingPaste);
  const sourcePaste = editingPaste ?? initialPaste;

  const [title, setTitle] = useState(
    editingPaste ? editingPaste.title : initialPaste ? `Fork: ${initialPaste.title}` : ''
  );
  const [content, setContent] = useState(sourcePaste ? sourcePaste.content : '');
  const [mimeType, setMimeType] = useState(sourcePaste?.mimeType || 'text/plain (text/plain)');
  const [visibility, setVisibility] = useState<PasteVisibility>(
    editingPaste?.visibility || 'public'
  );
  const [expirationOption, setExpirationOption] = useState<ExpirationOption>(
    editingPaste?.expirationOption || 'never'
  );
  const [password, setPassword] = useState('');
  const [removePassword, setRemovePassword] = useState(false);
  const [isPinned, setIsPinned] = useState(Boolean(editingPaste?.isPinned));
  const [pinColor, setPinColor] = useState<'orange' | 'blue' | 'purple' | 'gold' | 'red'>(
    editingPaste?.pinColor || 'orange'
  );
  const [tags, setTags] = useState<string[]>(sourcePaste?.tags || []);
  const [tagInput, setTagInput] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    setTitle(
      editingPaste ? editingPaste.title : initialPaste ? `Fork: ${initialPaste.title}` : ''
    );
    setContent(editingPaste ? editingPaste.content : initialPaste ? initialPaste.content : '');
    setMimeType(
      editingPaste?.mimeType || initialPaste?.mimeType || 'text/plain (text/plain)'
    );
    setVisibility(editingPaste?.visibility || 'public');
    setExpirationOption(editingPaste?.expirationOption || 'never');
    setPassword('');
    setRemovePassword(false);
    setIsPinned(Boolean(editingPaste?.isPinned));
    setPinColor(editingPaste?.pinColor || 'orange');
    setTags(editingPaste?.tags || initialPaste?.tags || []);
    setTagInput('');
    setError(null);
  }, [initialPaste, editingPaste]);

  const addTag = (raw: string) => {
    const cleaned = raw
      .trim()
      .toLowerCase()
      .replace(/^#+/, '')
      .replace(/[^a-z0-9-]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 20);
    if (!cleaned) return;
    setTags((prev) => {
      if (prev.length >= 5 || prev.includes(cleaned)) return prev;
      return [...prev, cleaned];
    });
    setTagInput('');
  };

  const PIN_RANKS = new Set<UserRank>(['Elite', 'Council', 'Mod', 'Manager', 'Admin']);
  const canUseMarkdown = Boolean(currentUser?.rank && PIN_RANKS.has(currentUser.rank));
  const canPin = Boolean(
    currentUser?.rank && PIN_RANKS.has(currentUser.rank) && visibility === 'public'
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!content.trim()) {
      setError('Paste content cannot be empty.');
      return;
    }
    if (visibility === 'private' && !currentUser) {
      setError('Sign in required to create a private paste.');
      return;
    }

    setError(null);
    setIsSubmitting(true);
    try {
      let resolvedPassword: string | undefined;
      if (isEditing) {
        if (removePassword) {
          resolvedPassword = '';
        } else if (password.length > 0) {
          resolvedPassword = password;
        } else {
          resolvedPassword = undefined;
        }
      } else if (password.length > 0) {
        resolvedPassword = password;
      }

      // Flush any typed tag left in input
      const finalTags = [...tags];
      if (tagInput.trim() && finalTags.length < 5) {
        const cleaned = tagInput
          .trim()
          .toLowerCase()
          .replace(/^#+/, '')
          .replace(/[^a-z0-9-]+/g, '-')
          .replace(/^-+|-+$/g, '')
          .slice(0, 20);
        if (cleaned && !finalTags.includes(cleaned)) {
          finalTags.push(cleaned);
        }
      }

      const payload = {
        title: title.trim() || 'Untitled Paste',
        content,
        mimeType,
        visibility,
        expirationOption,
        isPinned: Boolean(canPin && isPinned),
        pinColor: canPin && isPinned ? pinColor : undefined,
        password: resolvedPassword,
        tags: finalTags,
      };

      if (editingPaste && onUpdatePaste) {
        await onUpdatePaste(editingPaste.id, payload);
      } else {
        await onCreatePaste(payload);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save paste.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl px-4 py-6 sm:py-8 sm:px-6 text-[#cccccc]">
      <h1 className="text-xl font-bold text-white mb-5 sm:mb-6">
        {isEditing ? 'Edit Paste' : initialPaste ? 'Fork Paste' : 'Add Paste'}
      </h1>

      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-[1fr_180px] gap-4">
          {/* Title */}
          <div>
            <label htmlFor="paste-title" className="block text-xs font-semibold text-[#aaaaaa] mb-1.5">
              Title
            </label>
            <input
              id="paste-title"
              type="text"
              value={title}
              maxLength={120}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Paste title..."
              className="w-full min-h-[44px] sm:min-h-[38px] rounded border border-[#333333] bg-[#141414] px-3 py-2 text-base sm:text-xs text-white placeholder:text-[#666666] focus:border-[#555555] focus:outline-none"
            />
          </div>

          {/* Format */}
          <div>
            <label htmlFor="paste-format" className="block text-xs font-semibold text-[#aaaaaa] mb-1.5">
              Format
            </label>
            <select
              id="paste-format"
              value={mimeType}
              onChange={(e) => setMimeType(e.target.value)}
              className="w-full min-h-[44px] sm:min-h-[38px] rounded border border-[#333333] bg-[#141414] px-3 py-2 text-base sm:text-xs text-white focus:border-[#555555] focus:outline-none"
            >
              {MIME_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value} className="bg-[#141414] text-white">
                  {opt.label}
                </option>
              ))}
              <option
                value="text/markdown"
                disabled={!canUseMarkdown && editingPaste?.mimeType !== 'text/markdown'}
                className="bg-[#141414] text-white"
              >
                {canUseMarkdown ? 'Markdown' : 'Markdown (Elite / Staff)'}
              </option>
            </select>
          </div>
        </div>

        {/* Content */}
        <div>
          <label htmlFor="paste-content" className="block text-xs font-semibold text-[#aaaaaa] mb-1.5">
            Paste Content
          </label>
          <textarea
            id="paste-content"
            value={content}
            maxLength={200000}
            onChange={(e) => {
              setContent(e.target.value);
              if (error) setError(null);
            }}
            placeholder="Paste text here..."
            className="w-full min-h-[240px] sm:min-h-[340px] rounded border border-[#333333] bg-[#141414] p-3 font-mono text-base sm:text-xs text-white placeholder:text-[#666666] focus:border-[#555555] focus:outline-none leading-relaxed resize-y"
          />
          {error && (
            <p className="mt-1.5 text-xs text-[#ef4444]" role="alert">
              {error}
            </p>
          )}
        </div>

        {/* Optional Tags */}
        <div className="space-y-1.5">
          <label htmlFor="paste-tags" className="block text-xs font-semibold text-[#aaaaaa]">
            Tags <span className="font-normal text-[#666666]">(optional, up to 5)</span>
          </label>
          <div className="flex flex-wrap items-center gap-2">
            {tags.map((tag) => (
              <span
                key={tag}
                className="inline-flex items-center gap-1 rounded border border-[#2e2e2e] bg-[#141414] px-2 py-1 text-[11px] text-[#cccccc]"
              >
                <span>#{tag}</span>
                <button
                  type="button"
                  onClick={() => setTags((prev) => prev.filter((t) => t !== tag))}
                  aria-label={`Remove tag ${tag}`}
                  className="text-[#777777] hover:text-white cursor-pointer"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            ))}
            {tags.length < 5 && (
              <div className="flex items-center gap-1.5 flex-1 min-w-[180px]">
                <input
                  id="paste-tags"
                  type="text"
                  value={tagInput}
                  maxLength={24}
                  onChange={(e) => setTagInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ',') {
                      e.preventDefault();
                      addTag(tagInput);
                    }
                  }}
                  placeholder="Add tag (e.g. notes, config, api)..."
                  className="flex-1 min-h-[38px] sm:min-h-[32px] rounded border border-[#333333] bg-[#141414] px-2.5 text-base sm:text-xs text-white placeholder:text-[#666666] focus:border-[#555555] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => addTag(tagInput)}
                  disabled={!tagInput.trim()}
                  className="min-h-[38px] sm:min-h-[32px] rounded border border-[#333333] bg-[#181818] hover:bg-[#222222] disabled:opacity-40 px-3 text-xs text-[#cccccc] cursor-pointer"
                >
                  Add
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Privacy, Expiration & Password Options */}
        <div className="rounded border border-[#222222] bg-[#0e0e0e] p-3.5 grid grid-cols-1 sm:grid-cols-3 gap-3.5 text-xs">
          <div>
            <label htmlFor="paste-visibility" className="block text-[11px] font-semibold text-[#999999] mb-1.5">
              Visibility
            </label>
            <select
              id="paste-visibility"
              value={visibility}
              onChange={(e) => setVisibility(e.target.value as PasteVisibility)}
              className="w-full min-h-[42px] sm:min-h-[34px] rounded border border-[#333333] bg-[#141414] px-2.5 text-base sm:text-xs text-white focus:border-[#555555] focus:outline-none"
            >
              <option value="public" className="bg-[#141414] text-white">
                Public
              </option>
              <option value="unlisted" className="bg-[#141414] text-white">
                Unlisted (link only)
              </option>
              <option value="private" disabled={!currentUser} className="bg-[#141414] text-white">
                Private {currentUser ? '(only you)' : '(sign in required)'}
              </option>
            </select>
          </div>

          <div>
            <label htmlFor="paste-expiration" className="block text-[11px] font-semibold text-[#999999] mb-1.5">
              Expiration
            </label>
            <select
              id="paste-expiration"
              value={expirationOption}
              onChange={(e) => setExpirationOption(e.target.value as ExpirationOption)}
              className="w-full min-h-[42px] sm:min-h-[34px] rounded border border-[#333333] bg-[#141414] px-2.5 text-base sm:text-xs text-white focus:border-[#555555] focus:outline-none"
            >
              {EXPIRATION_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value} className="bg-[#141414] text-white">
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="paste-password"
              className="flex items-center gap-1.5 text-[11px] font-semibold text-[#999999] mb-1.5"
            >
              <Lock className="h-3 w-3 text-[#777777]" aria-hidden="true" />
              <span>Password (optional)</span>
            </label>
            <input
              id="paste-password"
              type="password"
              autoComplete="new-password"
              value={password}
              maxLength={128}
              disabled={removePassword}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={
                isEditing && editingPaste?.hasPassword
                  ? 'Leave blank to keep current'
                  : 'Protect with password...'
              }
              className="w-full min-h-[42px] sm:min-h-[34px] rounded border border-[#333333] bg-[#141414] px-2.5 text-base sm:text-xs text-white placeholder:text-[#666666] focus:border-[#555555] focus:outline-none disabled:opacity-40"
            />
            {isEditing && editingPaste?.hasPassword && (
              <label className="mt-1.5 inline-flex items-center gap-1.5 text-[11px] text-[#888888] cursor-pointer">
                <input
                  type="checkbox"
                  checked={removePassword}
                  onChange={(e) => {
                    setRemovePassword(e.target.checked);
                    if (e.target.checked) setPassword('');
                  }}
                  className="h-3.5 w-3.5 accent-[#00aaff]"
                />
                <span>Remove existing password</span>
              </label>
            )}
          </div>
        </div>

        {/* Pin Option if user has rank & paste is public */}
        {canPin && (
          <div className="rounded border border-[#2b2b2b] bg-[#111111] p-3.5 text-xs flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-3 sm:gap-4">
            <label className="flex items-center gap-2.5 cursor-pointer text-white font-medium min-h-[36px]">
              <input
                type="checkbox"
                checked={isPinned}
                onChange={(e) => setIsPinned(e.target.checked)}
                className="h-4 w-4 accent-[#00aaff]"
              />
              <span>Pin paste to top (Elite 100h / Staff perk)</span>
            </label>

            {isPinned && (
              <div className="flex items-center gap-2">
                <span className="text-[#888888] shrink-0">Highlight tint:</span>
                <select
                  value={pinColor}
                  onChange={(e) =>
                    setPinColor(e.target.value as 'orange' | 'blue' | 'purple' | 'gold' | 'red')
                  }
                  className="flex-1 sm:flex-none min-h-[40px] sm:min-h-[32px] rounded border border-[#333333] bg-[#181818] px-2.5 py-1 text-base sm:text-xs text-white"
                >
                  <option value="orange">Elite Orange</option>
                  <option value="blue">Council Blue</option>
                  <option value="purple">Manager Purple</option>
                  <option value="gold">Rich Gold</option>
                  <option value="red">Admin Red</option>
                </select>
              </div>
            )}
          </div>
        )}

        {/* Action Buttons */}
        <div className="flex flex-col-reverse sm:flex-row sm:items-center gap-2.5 sm:gap-3 pt-2">
          <button
            type="button"
            onClick={onNavigateHome}
            className="w-full sm:w-auto min-h-[44px] sm:min-h-[38px] rounded border border-[#2b2b2b] sm:border-transparent px-4 text-sm sm:text-xs text-[#999999] hover:text-white active:bg-[#161616] cursor-pointer"
          >
            Cancel
          </button>
          <motion.button
            type="submit"
            disabled={isSubmitting}
            whileTap={{ scale: 0.97 }}
            transition={{ duration: 0.1 }}
            className="w-full sm:w-auto min-h-[44px] sm:min-h-[38px] rounded border border-[#3a3a3a] bg-[#222222] hover:bg-[#2c2c2c] active:bg-[#333333] disabled:opacity-50 disabled:cursor-not-allowed px-5 py-2 text-sm sm:text-xs font-bold text-white cursor-pointer transition-colors"
          >
            {isSubmitting
              ? 'Saving...'
              : isEditing
                ? 'Save Changes'
                : initialPaste
                  ? 'Publish Fork'
                  : 'Submit Paste'}
          </motion.button>
        </div>
      </form>
    </div>
  );
};
