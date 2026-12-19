import React, { useState, useEffect, useRef, useMemo } from 'react';
import { Paste } from '../types';
import { getLanguageInfo } from '../utils/syntax';
import { formatByteSize, formatRelativeTime } from '../utils/storage';
import { Search, X, CornerDownLeft, Star, FileCode, Terminal } from 'lucide-react';

interface PasteSearchModalProps {
  isOpen: boolean;
  onClose: () => void;
  pastes: Paste[];
  onSelectPaste: (paste: Paste) => void;
}

export const PasteSearchModal: React.FC<PasteSearchModalProps> = ({
  isOpen,
  onClose,
  pastes,
  onSelectPaste,
}) => {
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      setQuery('');
      setSelectedIndex(0);
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  }, [isOpen]);

  const filtered = useMemo(() => {
    if (!query.trim()) {
      return pastes.slice(0, 8);
    }
    const q = query.toLowerCase().trim();
    return pastes
      .filter(
        (p) =>
          p.title.toLowerCase().includes(q) ||
          p.content.toLowerCase().includes(q) ||
          p.language.toLowerCase().includes(q) ||
          (p.author && p.author.toLowerCase().includes(q))
      )
      .slice(0, 10);
  }, [pastes, query]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((prev) => (prev + 1) % Math.max(1, filtered.length));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((prev) => (prev - 1 + filtered.length) % Math.max(1, filtered.length));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (filtered[selectedIndex]) {
        onSelectPaste(filtered[selectedIndex]);
        onClose();
      }
    } else if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    }
  };

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/80 p-3 pt-14 sm:pt-20 backdrop-blur-sm font-mono"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl overflow-hidden rounded border border-[#27272a] bg-[#0c0c0e] shadow-2xl"
      >
        {/* Terminal Header Prompt */}
        <div className="flex items-center border-b border-[#222226] bg-[#101012] px-3.5 py-2.5">
          <div className="flex items-center gap-1.5 text-xs text-[#00ff66]">
            <Terminal className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">grep:</span>
          </div>
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelectedIndex(0);
            }}
            onKeyDown={handleKeyDown}
            placeholder="search archive for keywords, files, authors..."
            className="ml-2 flex-1 bg-transparent text-xs text-[#f4f4f5] placeholder:text-[#52525b] focus:outline-none"
          />
          {query ? (
            <button
              onClick={() => setQuery('')}
              className="text-[#71717a] hover:text-[#f4f4f5]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          ) : (
            <kbd className="font-mono text-[10px] text-[#71717a] border border-[#27272a] px-1 py-0.5 rounded">
              ESC
            </kbd>
          )}
        </div>

        {/* Results */}
        <div className="max-h-[380px] overflow-y-auto p-1.5 divide-y divide-[#18181b]">
          {filtered.length === 0 ? (
            <div className="py-10 text-center text-xs text-[#71717a]">
              [ NO MATCHES FOR &ldquo;{query}&rdquo; ]
            </div>
          ) : (
            <div>
              {filtered.map((paste, idx) => {
                const lang = getLanguageInfo(paste.language);
                const isSelected = idx === selectedIndex;

                return (
                  <div
                    key={paste.id}
                    onClick={() => {
                      onSelectPaste(paste);
                      onClose();
                    }}
                    onMouseEnter={() => setSelectedIndex(idx)}
                    className={`flex cursor-pointer items-center justify-between rounded px-3 py-2 transition-colors ${
                      isSelected
                        ? 'bg-[#18181b] text-[#00ff66]'
                        : 'text-[#d4d4d8] hover:bg-[#121214]'
                    }`}
                  >
                    <div className="min-w-0 flex-1 pr-3">
                      <div className="flex items-center gap-2">
                        <span className="text-[11px] text-[#00ff66]">[{paste.id}]</span>
                        <span className="truncate text-xs font-semibold">
                          {paste.title}
                        </span>
                        {paste.isStarred && (
                          <Star className="h-3 w-3 fill-current text-[#00ff66] shrink-0" />
                        )}
                      </div>

                      <div className="mt-0.5 flex items-center gap-2 text-[10px] text-[#71717a]">
                        <span>{lang.name}</span>
                        <span>·</span>
                        <span className="tabular-nums">{paste.lineCount}L</span>
                        <span>·</span>
                        <span className="tabular-nums">{formatByteSize(paste.sizeBytes)}</span>
                        <span>·</span>
                        <span>{formatRelativeTime(paste.createdAt)}</span>
                      </div>
                    </div>

                    {isSelected && (
                      <div className="flex items-center text-[#00ff66]">
                        <CornerDownLeft className="h-3.5 w-3.5" />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer shortcuts */}
        <div className="flex items-center justify-between border-t border-[#222226] bg-[#101012] px-3 py-1.5 text-[10px] text-[#52525b]">
          <div className="flex items-center gap-3">
            <span>[↑↓: select]</span>
            <span>[↵: open]</span>
            <span>[esc: exit]</span>
          </div>
          <span>total: {pastes.length}</span>
        </div>
      </div>
    </div>
  );
};
