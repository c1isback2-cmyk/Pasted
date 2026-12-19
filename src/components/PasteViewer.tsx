import React, { useState, useMemo, useEffect } from 'react';
import { Paste } from '../types';
import {
  tokenizeLine,
  getLanguageInfo,
  CodeToken,
} from '../utils/syntax';
import {
  formatByteSize,
  formatRelativeTime,
  incrementPasteViews,
} from '../utils/storage';
import {
  Copy,
  Check,
  Download,
  GitFork,
  Star,
  Share2,
  WrapText,
  Search,
  Lock,
  ArrowLeft,
  Flame,
  Hash,
  X,
  FileCode,
  Terminal,
} from 'lucide-react';

interface PasteViewerProps {
  paste: Paste;
  onBack: () => void;
  onFork: (paste: Paste) => void;
  onToggleStar: (id: string) => void;
  onOpenShare: (paste: Paste) => void;
}

export const PasteViewer: React.FC<PasteViewerProps> = ({
  paste,
  onBack,
  onFork,
  onToggleStar,
  onOpenShare,
}) => {
  const [isCopied, setIsCopied] = useState(false);
  const [showLineNumbers, setShowLineNumbers] = useState(true);
  const [wordWrap, setWordWrap] = useState(false);
  const [isRawView, setIsRawView] = useState(false);
  const [fontSize, setFontSize] = useState<'sm' | 'base' | 'lg'>('base');
  const [highlightedLine, setHighlightedLine] = useState<number | null>(null);

  // In-paste search
  const [isSearching, setIsSearching] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchMatches, setSearchMatches] = useState<number[]>([]);
  const [currentMatchIndex, setCurrentMatchIndex] = useState(0);

  // Password unlock state
  const [isLocked, setIsLocked] = useState(Boolean(paste.passwordProtected));
  const [passwordInput, setPasswordInput] = useState('');
  const [passwordError, setPasswordError] = useState(false);

  useEffect(() => {
    if (!paste.passwordProtected) {
      incrementPasteViews(paste.id);
    }
  }, [paste.id, paste.passwordProtected]);

  useEffect(() => {
    const hash = window.location.hash;
    if (hash && hash.startsWith('#L')) {
      const lineNum = parseInt(hash.replace('#L', ''), 10);
      if (!isNaN(lineNum)) {
        setHighlightedLine(lineNum);
        setTimeout(() => {
          const el = document.getElementById(`line-${lineNum}`);
          if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }, 150);
      }
    }
  }, []);

  const langInfo = useMemo(() => getLanguageInfo(paste.language), [paste.language]);
  const rawLines = useMemo(() => paste.content.split('\n'), [paste.content]);

  const tokenizedLines = useMemo(() => {
    return rawLines.map((line: string) => tokenizeLine(line, paste.language));
  }, [rawLines, paste.language]);

  useEffect(() => {
    if (!searchQuery.trim()) {
      setSearchMatches([]);
      setCurrentMatchIndex(0);
      return;
    }

    const matches: number[] = [];
    const q = searchQuery.toLowerCase();
    rawLines.forEach((line: string, idx: number) => {
      if (line.toLowerCase().includes(q)) {
        matches.push(idx + 1);
      }
    });

    setSearchMatches(matches);
    setCurrentMatchIndex(0);
    if (matches.length > 0) {
      setHighlightedLine(matches[0]);
      const el = document.getElementById(`line-${matches[0]}`);
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [searchQuery, rawLines]);

  const handleNextMatch = () => {
    if (searchMatches.length === 0) return;
    const nextIdx = (currentMatchIndex + 1) % searchMatches.length;
    setCurrentMatchIndex(nextIdx);
    const lineNum = searchMatches[nextIdx];
    setHighlightedLine(lineNum);
    const el = document.getElementById(`line-${lineNum}`);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  const handlePrevMatch = () => {
    if (searchMatches.length === 0) return;
    const prevIdx = (currentMatchIndex - 1 + searchMatches.length) % searchMatches.length;
    setCurrentMatchIndex(prevIdx);
    const lineNum = searchMatches[prevIdx];
    setHighlightedLine(lineNum);
    const el = document.getElementById(`line-${lineNum}`);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  const handleCopyRaw = async () => {
    try {
      await navigator.clipboard.writeText(paste.content);
      setIsCopied(true);
      setTimeout(() => setIsCopied(false), 2000);
    } catch {
      // ignore
    }
  };

  const handleDownload = () => {
    const filename = `${paste.title.replace(/[^a-z0-9_-]/gi, '_') || 'dump'}${langInfo.extension}`;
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

  const handleLineClick = (lineNum: number) => {
    if (highlightedLine === lineNum) {
      setHighlightedLine(null);
      history.replaceState(null, '', window.location.pathname);
    } else {
      setHighlightedLine(lineNum);
      history.replaceState(null, '', `#L${lineNum}`);
    }
  };

  const handleUnlockPassword = (e: React.FormEvent) => {
    e.preventDefault();
    if (btoa(passwordInput.trim()) === paste.passwordHash) {
      setIsLocked(false);
      setPasswordError(false);
      incrementPasteViews(paste.id);
    } else {
      setPasswordError(true);
    }
  };

  const fontSizeClasses = {
    sm: 'text-[11px] leading-[18px]',
    base: 'text-xs leading-[20px]',
    lg: 'text-sm leading-[22px]',
  }[fontSize];

  if (isLocked) {
    return (
      <div className="mx-auto flex min-h-[400px] max-w-md flex-col items-center justify-center px-4 py-16 font-mono">
        <div className="w-full rounded border border-[#27272a] bg-[#101012] p-6 shadow-2xl">
          <div className="mb-4 flex items-center justify-center">
            <div className="flex h-12 w-12 items-center justify-center rounded border border-[#27272a] bg-[#141416] text-[#00ff66]">
              <Lock className="h-6 w-6" />
            </div>
          </div>
          <h2 className="text-center text-sm font-bold text-[#f4f4f5]">
            [ PROTECTED ARCHIVE DUMP ]
          </h2>
          <p className="mt-1 text-center text-xs text-[#71717a]">
            Access key required to read this paste.
          </p>

          <form onSubmit={handleUnlockPassword} className="mt-6 space-y-4">
            <input
              type="password"
              value={passwordInput}
              onChange={(e) => {
                setPasswordInput(e.target.value);
                setPasswordError(false);
              }}
              placeholder="keyphrase..."
              autoFocus
              className="w-full rounded border border-[#27272a] bg-[#141416] px-3 py-2 text-xs text-[#f4f4f5] focus:border-[#00ff66] focus:outline-none"
            />
            {passwordError && (
              <p className="text-xs text-red-400">Invalid keyphrase. Access denied.</p>
            )}
            <div className="flex gap-2">
              <button
                type="button"
                onClick={onBack}
                className="w-1/2 rounded border border-[#27272a] px-3 py-2 text-xs text-[#a1a1aa] hover:bg-[#18181b]"
              >
                [ Back ]
              </button>
              <button
                type="submit"
                className="w-1/2 rounded border border-[#00ff66] bg-[#00ff66] px-3 py-2 text-xs font-bold text-black hover:bg-[#00ff66]/90"
              >
                [ Unlock ]
              </button>
            </div>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-3 py-5 sm:px-6 font-mono">
      {/* Burn Notice Banner */}
      {paste.burnAfterReading && (
        <div className="mb-4 flex items-center justify-between rounded border border-red-500/40 bg-red-950/20 p-3 text-xs text-red-400">
          <div className="flex items-center gap-2">
            <Flame className="h-4 w-4" />
            <span>
              <strong>[ BURN ON READ ]:</strong> Self-destruct activated. This paste will vanish upon navigation.
            </span>
          </div>
          <span className="text-[10px] uppercase tracking-wider text-red-500">
            [ 1-TIME VIEW ]
          </span>
        </div>
      )}

      {/* Header Bar */}
      <div className="mb-4 flex flex-col gap-2.5">
        <div className="flex items-center justify-between gap-4">
          <button
            onClick={onBack}
            className="flex items-center gap-1.5 text-xs text-[#8e8e93] hover:text-[#00ff66] transition-colors"
          >
            <ArrowLeft className="h-3 w-3" />
            <span>[ back to archive ]</span>
          </button>

          {/* Action Buttons */}
          <div className="flex items-center gap-1 sm:gap-2">
            <button
              onClick={() => onToggleStar(paste.id)}
              className={`flex h-8 items-center gap-1 rounded border px-2 text-xs transition-colors ${
                paste.isStarred
                  ? 'border-[#00ff66] bg-[#00ff66]/10 text-[#00ff66]'
                  : 'border-[#27272a] bg-[#141416] text-[#a1a1aa] hover:border-[#3f3f46]'
              }`}
              title="Star dump"
            >
              <Star className={`h-3 w-3 ${paste.isStarred ? 'fill-current' : ''}`} />
              <span className="hidden sm:inline">
                {paste.isStarred ? 'starred' : 'star'}
              </span>
            </button>

            <button
              onClick={() => onFork(paste)}
              className="flex h-8 items-center gap-1 rounded border border-[#27272a] bg-[#141416] px-2 text-xs text-[#a1a1aa] hover:border-[#3f3f46] hover:text-[#f4f4f5] transition-colors"
              title="Fork paste"
            >
              <GitFork className="h-3 w-3" />
              <span className="hidden sm:inline">fork</span>
            </button>

            <button
              onClick={() => onOpenShare(paste)}
              className="flex h-8 items-center gap-1 rounded border border-[#27272a] bg-[#141416] px-2 text-xs text-[#a1a1aa] hover:border-[#3f3f46] hover:text-[#f4f4f5] transition-colors"
              title="Share paste & QR code"
            >
              <Share2 className="h-3 w-3" />
              <span className="hidden sm:inline">share</span>
            </button>

            <button
              onClick={handleDownload}
              className="flex h-8 items-center gap-1 rounded border border-[#27272a] bg-[#141416] px-2 text-xs text-[#a1a1aa] hover:border-[#3f3f46] hover:text-[#f4f4f5] transition-colors"
              title="Download dump file"
            >
              <Download className="h-3 w-3" />
              <span className="hidden sm:inline">download</span>
            </button>

            <button
              onClick={handleCopyRaw}
              className="flex h-8 items-center gap-1 rounded border border-[#00ff66] bg-[#00ff66] px-2.5 text-xs font-bold text-black hover:bg-[#00ff66]/90 transition-all active:scale-[0.98]"
              title="Copy raw text"
            >
              {isCopied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
              <span>{isCopied ? 'copied' : 'copy raw'}</span>
            </button>
          </div>
        </div>

        {/* Title */}
        <div className="flex items-center gap-2">
          <span className="text-[#00ff66] text-xs">&gt;</span>
          <h1 className="text-base sm:text-xl font-bold tracking-tight text-[#f4f4f5]">
            {paste.title}
          </h1>
        </div>

        {/* Unboxed Metadata (Zero-Pill Rule) */}
        <div className="flex flex-wrap items-center gap-2 text-xs text-[#71717a]">
          <span className="text-[#00ff66] font-semibold">{langInfo.name}</span>
          <span aria-hidden="true">·</span>
          <span>id: {paste.id}</span>
          <span aria-hidden="true">·</span>
          <span>by {paste.author || 'anon'}</span>
          <span aria-hidden="true">·</span>
          <span>{formatRelativeTime(paste.createdAt)}</span>
          <span aria-hidden="true">·</span>
          <span className="tabular-nums">{paste.lineCount} lines</span>
          <span aria-hidden="true">·</span>
          <span className="tabular-nums">{formatByteSize(paste.sizeBytes)}</span>
          <span aria-hidden="true">·</span>
          <span className="tabular-nums">{paste.views} views</span>
        </div>
      </div>

      {/* Code Viewer Container */}
      <div className="overflow-hidden rounded border border-[#27272a] bg-[#09090b]">
        {/* Terminal Header Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#222226] bg-[#101012] px-3 py-1.5 text-xs text-[#71717a]">
          <div className="flex items-center gap-2">
            <span className="text-[#00ff66] font-semibold">
              --- BEGIN DUMP [{paste.id}{langInfo.extension}] ---
            </span>

            {/* In-code search */}
            <button
              onClick={() => setIsSearching(!isSearching)}
              className={`flex items-center gap-1 rounded border px-1.5 py-0.5 text-[11px] transition-colors ${
                isSearching
                  ? 'border-[#00ff66] bg-[#00ff66]/10 text-[#00ff66]'
                  : 'border-[#27272a] text-[#8e8e93] hover:text-[#f4f4f5]'
              }`}
              title="Search within paste"
            >
              <Search className="h-3 w-3" />
              <span>find</span>
            </button>
          </div>

          <div className="flex items-center gap-2">
            {/* Font size */}
            <div className="flex items-center gap-0.5 border-r border-[#222226] pr-2">
              <button
                onClick={() => setFontSize('sm')}
                className={`px-1 text-[11px] ${fontSize === 'sm' ? 'text-[#00ff66] font-bold' : 'text-[#71717a]'}`}
              >
                A-
              </button>
              <button
                onClick={() => setFontSize('base')}
                className={`px-1 text-[11px] ${fontSize === 'base' ? 'text-[#00ff66] font-bold' : 'text-[#71717a]'}`}
              >
                A
              </button>
              <button
                onClick={() => setFontSize('lg')}
                className={`px-1 text-[11px] ${fontSize === 'lg' ? 'text-[#00ff66] font-bold' : 'text-[#71717a]'}`}
              >
                A+
              </button>
            </div>

            {/* Line numbers toggle */}
            <button
              onClick={() => setShowLineNumbers(!showLineNumbers)}
              className={`flex items-center gap-1 ${
                showLineNumbers ? 'text-[#00ff66]' : 'text-[#52525b]'
              }`}
            >
              <Hash className="h-3 w-3" />
              <span className="hidden sm:inline">lines</span>
            </button>

            {/* Word wrap toggle */}
            <button
              onClick={() => setWordWrap(!wordWrap)}
              className={`flex items-center gap-1 ${
                wordWrap ? 'text-[#00ff66]' : 'text-[#52525b]'
              }`}
            >
              <WrapText className="h-3 w-3" />
              <span className="hidden sm:inline">wrap</span>
            </button>

            {/* Raw view */}
            <button
              onClick={() => setIsRawView(!isRawView)}
              className={`flex items-center gap-1 ${
                isRawView ? 'text-[#00ff66] font-bold' : 'text-[#71717a]'
              }`}
            >
              <FileCode className="h-3 w-3" />
              <span>[raw]</span>
            </button>
          </div>
        </div>

        {/* Search Bar inside paste */}
        {isSearching && (
          <div className="flex items-center justify-between border-b border-[#222226] bg-[#141416] px-3 py-1.5 text-xs">
            <div className="flex items-center gap-2 flex-1 max-w-sm">
              <Search className="h-3 w-3 text-[#00ff66]" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="search within snippet..."
                autoFocus
                className="w-full bg-transparent text-xs text-[#f4f4f5] placeholder:text-[#52525b] focus:outline-none"
              />
            </div>

            <div className="flex items-center gap-2 text-xs">
              <span className="text-[11px] tabular-nums text-[#71717a]">
                {searchMatches.length > 0
                  ? `[${currentMatchIndex + 1}/${searchMatches.length}]`
                  : searchQuery
                  ? '[0 matches]'
                  : ''}
              </span>
              <button
                onClick={handlePrevMatch}
                disabled={searchMatches.length === 0}
                className="rounded border border-[#27272a] px-1.5 py-0.5 text-[10px] disabled:opacity-40"
              >
                prev
              </button>
              <button
                onClick={handleNextMatch}
                disabled={searchMatches.length === 0}
                className="rounded border border-[#27272a] px-1.5 py-0.5 text-[10px] disabled:opacity-40"
              >
                next
              </button>
              <button
                onClick={() => {
                  setIsSearching(false);
                  setSearchQuery('');
                }}
                className="text-[#71717a] hover:text-[#f4f4f5]"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          </div>
        )}

        {/* Code Content */}
        {isRawView ? (
          <pre className="overflow-x-auto p-4 font-mono text-xs text-[#f4f4f5] whitespace-pre bg-[#0a0a0c]">
            {paste.content}
          </pre>
        ) : (
          <div className="overflow-x-auto bg-[#0a0a0c]">
            <table className="w-full border-collapse font-mono">
              <tbody>
                {tokenizedLines.map((tokens: CodeToken[], index: number) => {
                  const lineNum = index + 1;
                  const isHighlighted = highlightedLine === lineNum;
                  const isSearchMatch = searchMatches.includes(lineNum);

                  return (
                    <tr
                      key={lineNum}
                      id={`line-${lineNum}`}
                      className={`group transition-colors ${
                        isHighlighted
                          ? 'bg-[#00ff66]/15 text-[#00ff66]'
                          : isSearchMatch
                          ? 'bg-[#18181b]'
                          : 'hover:bg-[#141416]/60'
                      }`}
                    >
                      {/* Line Number */}
                      {showLineNumbers && (
                        <td
                          onClick={() => handleLineClick(lineNum)}
                          className={`select-none border-r border-[#1f1f23] py-0.5 pl-2.5 pr-2.5 text-right text-[11px] tabular-nums cursor-pointer w-12 ${
                            isHighlighted
                              ? 'text-[#00ff66] font-bold'
                              : 'text-[#44444a] group-hover:text-[#888890]'
                          }`}
                          title={`line ${lineNum}`}
                        >
                          {lineNum}
                        </td>
                      )}

                      {/* Tokens */}
                      <td
                        className={`py-0.5 pl-3 pr-3 ${fontSizeClasses} ${
                          wordWrap ? 'whitespace-pre-wrap break-all' : 'whitespace-pre'
                        }`}
                      >
                        {tokens.map((token: CodeToken, tIdx: number) => (
                          <span key={tIdx} className={getTerminalTokenClass(token.type)}>
                            {token.value}
                          </span>
                        ))}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        <div className="border-t border-[#222226] bg-[#101012] px-3 py-1 text-[10px] text-[#52525b]">
          --- END DUMP [{rawLines.length} lines total] ---
        </div>
      </div>
    </div>
  );
};

function getTerminalTokenClass(type: CodeToken['type']): string {
  switch (type) {
    case 'keyword':
      return 'font-bold text-[#00ff66]';
    case 'string':
      return 'text-[#86efac]';
    case 'comment':
      return 'italic text-[#52525b]';
    case 'number':
      return 'tabular-nums text-[#e4e4e7] font-semibold';
    case 'type':
      return 'text-[#4ade80] font-medium';
    case 'function':
      return 'text-[#f4f4f5] underline decoration-[#00ff66]/40 underline-offset-2';
    case 'operator':
      return 'text-[#a1a1aa]';
    case 'punctuation':
      return 'text-[#71717a]';
    case 'text':
    default:
      return 'text-[#e4e4e7]';
  }
}
