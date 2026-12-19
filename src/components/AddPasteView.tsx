import React, { useState, useEffect } from 'react';
import { motion } from 'motion/react';
import { PasteItem, UserRank } from '../types';

interface AddPasteViewProps {
  onCreatePaste: (payload: {
    title: string;
    content: string;
    mimeType: string;
    isPinned: boolean;
    pinColor?: 'orange' | 'blue' | 'purple' | 'gold' | 'red';
  }) => Promise<void>;
  currentUser?: { username: string; rank?: UserRank } | null;
  onNavigateHome: () => void;
  initialPaste?: PasteItem | null;
}

const MIME_OPTIONS = [
  { value: 'text/plain (text/plain)', label: 'Plain Text' },
  { value: 'text/x-python', label: 'Python' },
  { value: 'application/javascript', label: 'JavaScript' },
  { value: 'text/x-shellscript', label: 'Bash / Shell' },
  { value: 'application/json', label: 'JSON' },
  { value: 'text/html', label: 'HTML' },
];

export const AddPasteView: React.FC<AddPasteViewProps> = ({
  onCreatePaste,
  currentUser,
  onNavigateHome,
  initialPaste,
}) => {
  const [title, setTitle] = useState(initialPaste ? `Fork: ${initialPaste.title}` : '');
  const [content, setContent] = useState(initialPaste ? initialPaste.content : '');
  const [mimeType, setMimeType] = useState(initialPaste?.mimeType || 'text/plain (text/plain)');
  const [isPinned, setIsPinned] = useState(false);
  const [pinColor, setPinColor] = useState<'orange' | 'blue' | 'purple' | 'gold' | 'red'>('orange');
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    setTitle(initialPaste ? `Fork: ${initialPaste.title}` : '');
    setContent(initialPaste ? initialPaste.content : '');
    setMimeType(initialPaste?.mimeType || 'text/plain (text/plain)');
    setError(null);
  }, [initialPaste]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!content.trim()) {
      setError('Paste content cannot be empty.');
      return;
    }

    setError(null);
    setIsSubmitting(true);
    try {
      await onCreatePaste({
        title: title.trim() || 'Untitled Paste',
        content,
        mimeType,
        isPinned: Boolean(currentUser?.rank && isPinned),
        pinColor: currentUser?.rank && isPinned ? pinColor : undefined,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save paste.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl px-4 py-6 sm:py-8 sm:px-6 text-[#cccccc]">
      <h1 className="text-xl font-bold text-white mb-5 sm:mb-6">
        {initialPaste ? 'Fork Paste' : 'Add Paste'}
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
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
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
            className="w-full min-h-[240px] sm:min-h-[360px] rounded border border-[#333333] bg-[#141414] p-3 font-mono text-base sm:text-xs text-white placeholder:text-[#666666] focus:border-[#555555] focus:outline-none leading-relaxed resize-y"
          />
          {error && (
            <p className="mt-1.5 text-xs text-[#ef4444]" role="alert">
              {error}
            </p>
          )}
        </div>

        {/* Pin Option if user has rank */}
        {currentUser?.rank && (
          <div className="rounded border border-[#2b2b2b] bg-[#111111] p-3.5 text-xs flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-3 sm:gap-4">
            <label className="flex items-center gap-2.5 cursor-pointer text-white font-medium min-h-[36px]">
              <input
                type="checkbox"
                checked={isPinned}
                onChange={(e) => setIsPinned(e.target.checked)}
                className="h-4 w-4 accent-[#00aaff]"
              />
              <span>Pin paste to top (VIP / Staff perk)</span>
            </label>

            {isPinned && (
              <div className="flex items-center gap-2">
                <span className="text-[#888888] shrink-0">Highlight tint:</span>
                <select
                  value={pinColor}
                  onChange={(e) => setPinColor(e.target.value as 'orange' | 'blue' | 'purple' | 'gold' | 'red')}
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
            {isSubmitting ? 'Saving...' : initialPaste ? 'Publish Fork' : 'Submit Paste'}
          </motion.button>
        </div>
      </form>
    </div>
  );
};
