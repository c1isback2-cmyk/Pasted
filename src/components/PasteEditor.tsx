import React, { useState, useRef, useEffect } from 'react';
import {
  SUPPORTED_LANGUAGES,
  detectLanguage,
} from '../utils/syntax';
import {
  generateId,
  calculateExpirationDate,
} from '../utils/storage';
import { Paste, LanguageId, ExpirationOption, VisibilityOption } from '../types';
import {
  Lock,
  Sparkles,
  Upload,
  Copy,
  RotateCcw,
  Clock,
  Terminal,
  FileCode,
} from 'lucide-react';

interface PasteEditorProps {
  onPasteCreated: (paste: Paste) => void;
  initialPaste?: Paste | null;
}

export const PasteEditor: React.FC<PasteEditorProps> = ({
  onPasteCreated,
  initialPaste,
}) => {
  const [title, setTitle] = useState(initialPaste?.title ? `Fork: ${initialPaste.title}` : '');
  const [content, setContent] = useState(initialPaste?.content || '');
  const [language, setLanguage] = useState<LanguageId>(initialPaste?.language || 'typescript');
  const [autoDetect, setAutoDetect] = useState(!initialPaste);
  const [expiration, setExpiration] = useState<ExpirationOption>('never');
  const [visibility, setVisibility] = useState<VisibilityOption>('public');
  const [author, setAuthor] = useState('');
  const [password, setPassword] = useState('');
  const [isDragOver, setIsDragOver] = useState(false);

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const lineGutterRef = useRef<HTMLDivElement>(null);

  // Auto-detect language when content changes
  useEffect(() => {
    if (autoDetect && content.trim().length > 10) {
      const detected = detectLanguage(content);
      if (detected !== language) {
        setLanguage(detected);
      }
    }
  }, [content, autoDetect, language]);

  // Sync scroll of line gutter with textarea
  const handleScroll = () => {
    if (textareaRef.current && lineGutterRef.current) {
      lineGutterRef.current.scrollTop = textareaRef.current.scrollTop;
    }
  };

  // Keyboard shortcut: Tab indents 2 spaces; Cmd+Enter submits
  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
      e.preventDefault();
      handleSubmit();
      return;
    }

    if (e.key === 'Tab') {
      e.preventDefault();
      const target = e.currentTarget;
      const start = target.selectionStart;
      const end = target.selectionEnd;

      const newContent = content.substring(0, start) + '  ' + content.substring(end);
      setContent(newContent);

      setTimeout(() => {
        if (textareaRef.current) {
          textareaRef.current.selectionStart = textareaRef.current.selectionEnd = start + 2;
        }
      }, 0);
    }
  };

  const insertSymbol = (sym: string) => {
    if (!textareaRef.current) return;
    const start = textareaRef.current.selectionStart;
    const end = textareaRef.current.selectionEnd;
    const newContent = content.substring(0, start) + sym + content.substring(end);
    setContent(newContent);
    textareaRef.current.focus();
    setTimeout(() => {
      if (textareaRef.current) {
        textareaRef.current.selectionStart = textareaRef.current.selectionEnd = start + sym.length;
      }
    }, 0);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);

    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      const file = e.dataTransfer.files[0];
      const reader = new FileReader();
      reader.onload = (event) => {
        const text = event.target?.result as string;
        setContent(text);
        if (!title) {
          setTitle(file.name);
        }
        const detected = detectLanguage(text);
        setLanguage(detected);
      };
      reader.readAsText(file);
    }
  };

  const handlePasteClipboard = async () => {
    try {
      const text = await navigator.clipboard.readText();
      setContent(text);
    } catch {
      // ignore
    }
  };

  const loadTemplate = (lang: LanguageId) => {
    const info = SUPPORTED_LANGUAGES.find((l) => l.id === lang);
    if (info) {
      setContent(info.sampleCode);
      setLanguage(lang);
      if (!title) {
        setTitle(`${info.name} Snippet`);
      }
    }
  };

  const lines = content.split('\n');
  const lineCount = lines.length;
  const charCount = content.length;
  const sizeBytes = new Blob([content]).size;
  const sizeKb = (sizeBytes / 1024).toFixed(1);

  const handleSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!content.trim()) return;

    const expiresAt = calculateExpirationDate(expiration);
    const newPaste: Paste = {
      id: generateId(),
      title: title.trim() || `Dump-${new Date().toISOString().slice(0, 10)}`,
      content,
      language,
      createdAt: new Date().toISOString(),
      expiresAt,
      expirationOption: expiration,
      burnAfterReading: expiration === 'burn',
      views: 0,
      visibility,
      isStarred: false,
      author: author.trim() || 'Anonymous',
      isUserCreated: true,
      passwordProtected: Boolean(password.trim()),
      passwordHash: password.trim() ? btoa(password.trim()) : undefined,
      lineCount,
      charCount,
      sizeBytes,
      tags: [language],
    };

    onPasteCreated(newPaste);
  };

  return (
    <form onSubmit={handleSubmit} className="mx-auto max-w-5xl px-3 py-5 sm:px-6">
      {/* Terminal Title Header */}
      <div className="mb-4 flex flex-col gap-2.5">
        <div className="flex items-center gap-2 text-xs font-mono text-[#00ff66]">
          <span>user@bin0:~$</span>
          <span className="text-[#a1a1aa]">dump --new</span>
        </div>

        {/* Title Input */}
        <div className="relative">
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="paste title / subject..."
            className="w-full rounded border border-[#27272a] bg-[#101012] px-3.5 py-2 font-mono text-xs text-[#f4f4f5] placeholder:text-[#52525b] focus:border-[#00ff66] focus:outline-none transition-colors"
          />
        </div>

        {/* Config / Selectors Row */}
        <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center sm:gap-2.5 text-xs font-mono">
          {/* Syntax selector */}
          <div className="flex items-center gap-1">
            <select
              value={language}
              onChange={(e) => {
                setLanguage(e.target.value as LanguageId);
                setAutoDetect(false);
              }}
              className="w-full sm:w-40 rounded border border-[#27272a] bg-[#101012] px-2 py-1.5 font-mono text-xs text-[#d4d4d8] focus:border-[#00ff66] focus:outline-none"
            >
              {SUPPORTED_LANGUAGES.map((lang) => (
                <option key={lang.id} value={lang.id}>
                  {lang.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => {
                const detected = detectLanguage(content);
                setLanguage(detected);
                setAutoDetect(true);
              }}
              className={`hidden sm:inline-flex items-center gap-1 rounded border px-2 py-1 text-[11px] ${
                autoDetect
                  ? 'border-[#00ff66]/50 bg-[#00ff66]/10 text-[#00ff66]'
                  : 'border-[#27272a] bg-[#141416] text-[#71717a] hover:text-[#d4d4d8]'
              }`}
              title="Auto-detect syntax"
            >
              <Sparkles className="h-3 w-3" />
              <span>auto</span>
            </button>
          </div>

          {/* Expiration */}
          <div className="flex items-center gap-1">
            <select
              value={expiration}
              onChange={(e) => setExpiration(e.target.value as ExpirationOption)}
              className="w-full sm:w-36 rounded border border-[#27272a] bg-[#101012] px-2 py-1.5 font-mono text-xs text-[#d4d4d8] focus:border-[#00ff66] focus:outline-none"
            >
              <option value="never">Expire: Never</option>
              <option value="10m">Expire: 10 min</option>
              <option value="1h">Expire: 1 hour</option>
              <option value="1d">Expire: 1 day</option>
              <option value="1w">Expire: 1 week</option>
              <option value="burn">Burn after read</option>
            </select>
          </div>

          {/* Visibility */}
          <div>
            <select
              value={visibility}
              onChange={(e) => setVisibility(e.target.value as VisibilityOption)}
              className="w-full sm:w-32 rounded border border-[#27272a] bg-[#101012] px-2 py-1.5 font-mono text-xs text-[#d4d4d8] focus:border-[#00ff66] focus:outline-none"
            >
              <option value="public">Public</option>
              <option value="unlisted">Unlisted</option>
              <option value="private">Private</option>
            </select>
          </div>

          {/* Author */}
          <div className="col-span-2 sm:col-span-1">
            <input
              type="text"
              value={author}
              onChange={(e) => setAuthor(e.target.value)}
              placeholder="author (anon)"
              className="w-full sm:w-32 rounded border border-[#27272a] bg-[#101012] px-2 py-1.5 font-mono text-xs text-[#d4d4d8] placeholder:text-[#52525b] focus:border-[#00ff66] focus:outline-none"
            />
          </div>

          {/* Lock / Password */}
          <div className="col-span-2 sm:col-span-1">
            <div className="relative w-full sm:w-36">
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="password lock"
                className="w-full rounded border border-[#27272a] bg-[#101012] pl-6 pr-2 py-1.5 font-mono text-xs text-[#d4d4d8] placeholder:text-[#52525b] focus:border-[#00ff66] focus:outline-none"
              />
              <Lock className="absolute left-2 top-2 h-3 w-3 text-[#52525b]" />
            </div>
          </div>
        </div>
      </div>

      {/* Editor Box */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragOver(true);
        }}
        onDragLeave={() => setIsDragOver(false)}
        onDrop={handleDrop}
        className={`relative flex min-h-[380px] sm:min-h-[460px] rounded border font-mono text-xs transition-colors ${
          isDragOver
            ? 'border-[#00ff66] bg-[#00ff66]/5'
            : 'border-[#27272a] bg-[#0a0a0c]'
        }`}
      >
        {/* Line Gutter */}
        <div
          ref={lineGutterRef}
          aria-hidden="true"
          className="select-none overflow-hidden border-r border-[#222226] bg-[#0e0e11] px-2.5 py-3 text-right font-mono text-xs tabular-nums text-[#52525b]"
          style={{ width: '3.2rem' }}
        >
          {Array.from({ length: Math.max(lineCount, 20) }).map((_, i) => (
            <div key={i} className="leading-5">
              {i + 1}
            </div>
          ))}
        </div>

        {/* Textarea */}
        <div className="relative flex-1">
          <textarea
            ref={textareaRef}
            value={content}
            onChange={(e) => setContent(e.target.value)}
            onScroll={handleScroll}
            onKeyDown={handleKeyDown}
            placeholder="paste or write text here... drag & drop files or type."
            spellCheck={false}
            autoCapitalize="off"
            autoComplete="off"
            autoCorrect="off"
            className="h-full min-h-[380px] sm:min-h-[460px] w-full resize-y bg-transparent p-3 font-mono text-xs leading-5 text-[#f4f4f5] placeholder:text-[#3f3f46] focus:outline-none"
          />

          {isDragOver && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/60 backdrop-blur-[1px]">
              <div className="flex items-center gap-2 rounded border border-[#00ff66] bg-[#141416] px-4 py-2 font-mono text-xs text-[#00ff66]">
                <Upload className="h-4 w-4" />
                <span>Drop file to dump text</span>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Mobile Code Helper Accessory Bar */}
      <div className="mt-2 flex items-center gap-1 overflow-x-auto py-1 sm:hidden">
        {['{', '}', '(', ')', '[', ']', ';', ':', '=>', '"', "'", '=', '<', '>', '/', '$', '#'].map(
          (sym) => (
            <button
              key={sym}
              type="button"
              onClick={() => insertSymbol(sym)}
              className="flex h-8 min-w-[32px] items-center justify-center rounded border border-[#27272a] bg-[#141416] font-mono text-xs text-[#00ff66] active:bg-[#00ff66]/20"
            >
              {sym}
            </button>
          )
        )}
      </div>

      {/* Quick Snippets & Actions */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs font-mono text-[#71717a]">
        <div className="flex flex-wrap items-center gap-2">
          <span>templates:</span>
          {(['typescript', 'python', 'sql', 'bash', 'json', 'markdown'] as LanguageId[]).map(
            (langId) => (
              <button
                key={langId}
                type="button"
                onClick={() => loadTemplate(langId)}
                className="text-[#a1a1aa] hover:text-[#00ff66] transition-colors underline decoration-dotted"
              >
                [{langId}]
              </button>
            )
          )}
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={handlePasteClipboard}
            className="flex items-center gap-1 text-[#a1a1aa] hover:text-[#00ff66] transition-colors"
          >
            <Copy className="h-3 w-3" />
            <span>clipboard</span>
          </button>
          {content && (
            <button
              type="button"
              onClick={() => {
                if (window.confirm('Clear editor content?')) {
                  setContent('');
                  setTitle('');
                }
              }}
              className="flex items-center gap-1 text-[#a1a1aa] hover:text-red-400 transition-colors"
            >
              <RotateCcw className="h-3 w-3" />
              <span>clear</span>
            </button>
          )}
        </div>
      </div>

      {/* Tabular telemetry and Create Button */}
      <div className="mt-4 flex flex-col gap-3 border-t border-[#222226] pt-4 sm:flex-row sm:items-center sm:justify-between font-mono text-xs">
        <div className="flex flex-wrap items-center gap-2 tabular-nums text-[#71717a]">
          <span>{lineCount} lines</span>
          <span aria-hidden="true">·</span>
          <span>{charCount.toLocaleString()} chars</span>
          <span aria-hidden="true">·</span>
          <span>{sizeKb} KB</span>
          {expiration === 'burn' && (
            <>
              <span aria-hidden="true">·</span>
              <span className="text-[#00ff66] font-semibold">[ BURN ON READ ]</span>
            </>
          )}
        </div>

        <button
          type="submit"
          disabled={!content.trim()}
          className="flex h-9 w-full sm:w-auto items-center justify-center gap-2 rounded border border-[#00ff66] bg-[#00ff66] px-5 text-xs font-mono font-bold text-black transition-all hover:bg-[#00ff66]/90 disabled:opacity-40 disabled:cursor-not-allowed active:scale-[0.98]"
        >
          <Terminal className="h-3.5 w-3.5" />
          <span>[ Create Paste ]</span>
          <kbd className="hidden sm:inline text-[10px] opacity-75 font-mono ml-1">
            ⌘↵
          </kbd>
        </button>
      </div>
    </form>
  );
};
