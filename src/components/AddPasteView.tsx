import React, { useState, useEffect, useMemo, useRef } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeft,
  Bold,
  Check,
  ChevronDown,
  Clock,
  Code,
  Code2,
  Columns2,
  Eye,
  EyeOff,
  FileCode2,
  FileText,
  Flame,
  Globe,
  Hash,
  Heading2,
  Italic,
  Link2,
  List,
  Lock,
  PencilLine,
  Pin,
  Quote,
  Strikethrough,
  Trash2,
  Upload,
  WrapText,
  X,
} from 'lucide-react';
import { ExpirationOption, PasteItem, PasteVisibility, UserProfile, UserRank } from '../types';
import { renderSafeMarkdown } from '../utils/markdown';

const EASE_OUT = [0.16, 1, 0.3, 1] as const;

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
  users?: UserProfile[];
  onNavigateHome: () => void;
  initialPaste?: PasteItem | null;
  editingPaste?: PasteItem | null;
}

type PinColor = 'orange' | 'blue' | 'purple' | 'gold' | 'red';
type EditorViewMode = 'write' | 'split' | 'preview';

interface DropdownOption<T extends string> {
  value: T;
  label: string;
  description?: string;
  meta?: string;
  icon?: React.ReactNode;
  disabled?: boolean;
}

interface CustomDropdownProps<T extends string> {
  id?: string;
  ariaLabel: string;
  value: T;
  options: DropdownOption<T>[];
  onChange: (value: T) => void;
  placeholder?: string;
  align?: 'left' | 'right';
  compact?: boolean;
  fullWidth?: boolean;
  menuMinWidthClass?: string;
}

function CustomDropdown<T extends string>({
  id,
  ariaLabel,
  value,
  options,
  onChange,
  placeholder = 'Select...',
  align = 'left',
  compact = false,
  fullWidth = true,
  menuMinWidthClass = 'min-w-[200px]',
}: CustomDropdownProps<T>) {
  const [open, setOpen] = useState(false);
  const [highlighted, setHighlighted] = useState(0);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const selected = options.find((o) => o.value === value);

  useEffect(() => {
    if (!open) return;
    const idx = options.findIndex((o) => o.value === value && !o.disabled);
    setHighlighted(idx >= 0 ? idx : Math.max(0, options.findIndex((o) => !o.disabled)));

    const onMouseDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onMouseDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onMouseDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open, options, value]);

  const moveHighlight = (dir: 1 | -1) => {
    if (options.length === 0) return;
    let next = highlighted;
    for (let i = 0; i < options.length; i++) {
      next = (next + dir + options.length) % options.length;
      if (!options[next].disabled) {
        setHighlighted(next);
        break;
      }
    }
  };

  const handleTriggerKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!open) setOpen(true);
      else moveHighlight(1);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (!open) setOpen(true);
      else moveHighlight(-1);
    } else if ((e.key === 'Enter' || e.key === ' ') && open) {
      e.preventDefault();
      const opt = options[highlighted];
      if (opt && !opt.disabled) {
        onChange(opt.value);
        setOpen(false);
      }
    }
  };

  return (
    <div
      ref={containerRef}
      className={`relative ${fullWidth ? 'w-full' : 'inline-block'}`}
    >
      <button
        id={id}
        type="button"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        onKeyDown={handleTriggerKeyDown}
        className={`${fullWidth ? 'w-full' : ''} ${
          compact
            ? 'min-h-[38px] sm:min-h-[30px] px-2.5 gap-2'
            : 'min-h-[42px] sm:min-h-[36px] px-3 gap-2'
        } flex items-center justify-between rounded border bg-[#111111] text-xs text-white transition-colors cursor-pointer ${
          open
            ? 'border-[#00aaff]/60 bg-[#151515]'
            : 'border-[#2a2a2a] hover:border-[#3c3c3c] hover:bg-[#151515]'
        }`}
      >
        <span className="flex items-center gap-2 min-w-0 truncate">
          {selected?.icon && <span className="shrink-0 flex items-center">{selected.icon}</span>}
          <span className="truncate font-medium">
            {selected ? selected.label : placeholder}
          </span>
          {selected?.meta && (
            <span className="hidden sm:inline text-[10px] font-mono text-[#666666] shrink-0">
              {selected.meta}
            </span>
          )}
        </span>
        <ChevronDown
          className={`h-3.5 w-3.5 shrink-0 text-[#777777] transition-transform duration-150 ${
            open ? 'rotate-180 text-white' : ''
          }`}
        />
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            role="listbox"
            aria-label={ariaLabel}
            initial={{ opacity: 0, y: -4, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -4, scale: 0.98 }}
            transition={{ duration: 0.13, ease: EASE_OUT }}
            style={{ transformOrigin: align === 'right' ? 'top right' : 'top left' }}
            className={`absolute z-50 mt-1.5 w-full ${menuMinWidthClass} ${
              align === 'right' ? 'right-0' : 'left-0'
            } max-h-72 overflow-y-auto rounded border border-[#2c2c2c] bg-[#0f0f0f] p-1 shadow-2xl`}
          >
            {options.map((opt, idx) => {
              const isSelected = opt.value === value;
              const isHighlighted = idx === highlighted && !opt.disabled;
              return (
                <button
                  key={opt.value}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  disabled={opt.disabled}
                  onMouseEnter={() => {
                    if (!opt.disabled) setHighlighted(idx);
                  }}
                  onClick={() => {
                    if (opt.disabled) return;
                    onChange(opt.value);
                    setOpen(false);
                  }}
                  className={`w-full rounded-[3px] px-2.5 py-2 sm:py-1.5 text-left flex items-start justify-between gap-2.5 transition-colors ${
                    opt.disabled
                      ? 'opacity-40 cursor-not-allowed'
                      : 'cursor-pointer'
                  } ${
                    isSelected
                      ? 'bg-[#1e1e1e] text-white'
                      : isHighlighted
                        ? 'bg-[#171717] text-white'
                        : 'text-[#cccccc]'
                  }`}
                >
                  <div className="flex items-start gap-2 min-w-0">
                    {opt.icon && (
                      <span className="mt-0.5 shrink-0 flex items-center">{opt.icon}</span>
                    )}
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 text-xs font-medium">
                        <span className="truncate">{opt.label}</span>
                        {opt.meta && (
                          <span className="text-[10px] font-mono text-[#666666] shrink-0">
                            {opt.meta}
                          </span>
                        )}
                      </div>
                      {opt.description && (
                        <p className="text-[11px] text-[#777777] leading-snug mt-0.5">
                          {opt.description}
                        </p>
                      )}
                    </div>
                  </div>
                  {isSelected && (
                    <Check className="h-3.5 w-3.5 mt-0.5 shrink-0 text-[#00aaff]" />
                  )}
                </button>
              );
            })}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

interface CollapsibleSectionProps {
  title: string;
  summary?: string;
  summaryTone?: 'muted' | 'accent' | 'warm';
  defaultOpen?: boolean;
  children: React.ReactNode;
}

const CollapsibleSection: React.FC<CollapsibleSectionProps> = ({
  title,
  summary,
  summaryTone = 'muted',
  defaultOpen = true,
  children,
}) => {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <div>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="w-full min-h-[44px] sm:min-h-[40px] px-4 flex items-center justify-between gap-2 text-left hover:bg-[#0d0d0d] cursor-pointer transition-colors"
      >
        <span className="text-xs font-semibold text-white">{title}</span>
        <span className="flex items-center gap-2 min-w-0">
          {summary && (
            <span
              className={`text-[11px] truncate ${
                summaryTone === 'accent'
                  ? 'text-[#00aaff]'
                  : summaryTone === 'warm'
                    ? 'text-[#fdba74]'
                    : 'text-[#6e6e6e]'
              }`}
            >
              {summary}
            </span>
          )}
          <ChevronDown
            className={`h-3.5 w-3.5 text-[#666666] shrink-0 transition-transform duration-150 ${
              open ? 'rotate-180 text-[#aaaaaa]' : ''
            }`}
          />
        </span>
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.16, ease: EASE_OUT }}
            className="overflow-hidden"
          >
            <div className="px-4 pb-4 pt-1">{children}</div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

const MIME_LIST = [
  { value: 'text/plain (text/plain)', label: 'Plain Text', meta: '.txt', description: 'Unformatted text or notes' },
  { value: 'text/x-python', label: 'Python', meta: '.py', description: 'Python script highlighting' },
  { value: 'application/javascript', label: 'JavaScript', meta: '.js / .ts', description: 'JS / TypeScript code' },
  { value: 'text/x-shellscript', label: 'Bash / Shell', meta: '.sh', description: 'Shell commands & scripts' },
  { value: 'application/json', label: 'JSON', meta: '.json', description: 'Structured JSON data' },
  { value: 'text/html', label: 'HTML', meta: '.html', description: 'HTML markup source' },
];

const EXPIRATION_LIST: {
  value: ExpirationOption;
  label: string;
  description: string;
  isBurn?: boolean;
}[] = [
  { value: 'never', label: 'Never expires', description: 'Stays archived until deleted' },
  { value: '1h', label: '1 Hour', description: 'Removes automatically in 60 minutes' },
  { value: '1d', label: '1 Day', description: 'Removes automatically after 24 hours' },
  { value: '7d', label: '7 Days', description: 'Removes automatically after one week' },
  { value: '30d', label: '30 Days', description: 'Removes automatically after one month' },
  { value: 'burn', label: 'Burn after reading', description: 'Deleted right after 1 view', isBurn: true },
];

const PIN_COLOR_OPTIONS: { value: PinColor; label: string; swatch: string; bgPreview: string; description: string }[] = [
  { value: 'orange', label: 'Elite Orange', swatch: '#f97316', bgPreview: '#431407', description: 'Warm ember row tint' },
  { value: 'blue', label: 'Council Blue', swatch: '#38bdf8', bgPreview: '#1e3a5f', description: 'Deep slate blue tint' },
  { value: 'purple', label: 'Manager Purple', swatch: '#a855f7', bgPreview: '#3b0764', description: 'Dark violet row tint' },
  { value: 'gold', label: 'Rich Gold', swatch: '#eab308', bgPreview: '#422006', description: 'Muted bronze gold tint' },
  { value: 'red', label: 'Admin Red', swatch: '#ef4444', bgPreview: '#450a0a', description: 'Dark crimson row tint' },
];

const STARTER_TEMPLATES: {
  id: string;
  label: string;
  mimeType: string;
  title: string;
  content: string;
  markdownOnly?: boolean;
}[] = [
  {
    id: 'notes',
    label: 'Structured Notes',
    mimeType: 'text/plain (text/plain)',
    title: 'Notes',
    content: 'Summary\n-------\n\n\nKey Points\n----------\n- \n- \n\nNext Steps\n----------\n- ',
  },
  {
    id: 'json',
    label: 'JSON Config',
    mimeType: 'application/json',
    title: 'config.json',
    content: '{\n  "name": "example",\n  "enabled": true,\n  "options": {\n    "timeout": 5000\n  }\n}\n',
  },
  {
    id: 'python',
    label: 'Python Script',
    mimeType: 'text/x-python',
    title: 'script.py',
    content: 'def main():\n    print("Hello, world")\n\n\nif __name__ == "__main__":\n    main()\n',
  },
  {
    id: 'bash',
    label: 'Shell Script',
    mimeType: 'text/x-shellscript',
    title: 'setup.sh',
    content: '#!/usr/bin/env bash\nset -euo pipefail\n\necho "Running task..."\n',
  },
  {
    id: 'markdown',
    label: 'Markdown Document',
    mimeType: 'text/markdown',
    title: 'README.md',
    markdownOnly: true,
    content: '## Overview\n\nWrite a quick introduction here.\n\n### Details\n\n- **First item**\n- *Second item*\n\n```text\nExample snippet\n```\n',
  },
];

const SUGGESTED_TAGS = ['notes', 'code', 'config', 'guide', 'script', 'api', 'log'];

function detectMimeFromFilename(filename: string, canUseMarkdown: boolean): string | null {
  const lower = filename.toLowerCase();
  if (lower.endsWith('.py')) return 'text/x-python';
  if (
    lower.endsWith('.js') ||
    lower.endsWith('.mjs') ||
    lower.endsWith('.cjs') ||
    lower.endsWith('.jsx') ||
    lower.endsWith('.ts') ||
    lower.endsWith('.tsx')
  ) {
    return 'application/javascript';
  }
  if (lower.endsWith('.sh') || lower.endsWith('.bash') || lower.endsWith('.zsh')) {
    return 'text/x-shellscript';
  }
  if (lower.endsWith('.json')) return 'application/json';
  if (lower.endsWith('.html') || lower.endsWith('.htm')) return 'text/html';
  if (canUseMarkdown && (lower.endsWith('.md') || lower.endsWith('.markdown'))) {
    return 'text/markdown';
  }
  if (lower.endsWith('.txt') || lower.endsWith('.log') || lower.endsWith('.cfg') || lower.endsWith('.conf')) {
    return 'text/plain (text/plain)';
  }
  return null;
}

function formatByteSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const AddPasteView: React.FC<AddPasteViewProps> = ({
  onCreatePaste,
  onUpdatePaste,
  currentUser,
  users = [],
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
  const [showPassword, setShowPassword] = useState(false);
  const [removePassword, setRemovePassword] = useState(false);
  const [isPinned, setIsPinned] = useState(Boolean(editingPaste?.isPinned));
  const [pinColor, setPinColor] = useState<PinColor>(editingPaste?.pinColor || 'orange');
  const [tags, setTags] = useState<string[]>(sourcePaste?.tags || []);
  const [tagInput, setTagInput] = useState('');
  const [editorMode, setEditorMode] = useState<EditorViewMode>('write');
  const [softWrap, setSoftWrap] = useState(true);
  const [isDragActive, setIsDragActive] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [templateMenuOpen, setTemplateMenuOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const gutterRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const formRef = useRef<HTMLFormElement | null>(null);
  const templateMenuRef = useRef<HTMLDivElement | null>(null);
  const dragDepthRef = useRef(0);

  const PIN_RANKS = useMemo(
    () => new Set<UserRank>(['Elite', 'Council', 'Mod', 'Manager', 'Admin']),
    []
  );
  const canUseMarkdown = Boolean(currentUser?.rank && PIN_RANKS.has(currentUser.rank));
  const canPin = Boolean(
    currentUser?.rank && PIN_RANKS.has(currentUser.rank) && visibility === 'public'
  );
  const isStaffUser = Boolean(
    currentUser?.rank && ['Mod', 'Manager', 'Admin'].includes(currentUser.rank)
  );
  const isQuarantineLocked = Boolean(isEditing && editingPaste?.quarantined && !isStaffUser);

  const knownUsernames = useMemo(() => {
    const map = new Map<string, string>();
    for (const u of users) {
      map.set(u.username.toLowerCase(), u.username);
    }
    return map;
  }, [users]);

  const isMarkdownMode = mimeType === 'text/markdown';
  const effectiveEditorMode: EditorViewMode = isMarkdownMode ? editorMode : 'write';

  const formatOptions: DropdownOption<string>[] = useMemo(() => {
    const base: DropdownOption<string>[] = MIME_LIST.map((m) => ({
      value: m.value,
      label: m.label,
      meta: m.meta,
      description: m.description,
      icon:
        m.value === 'text/plain (text/plain)' ? (
          <FileText className="h-3.5 w-3.5 text-[#888888]" />
        ) : (
          <FileCode2 className="h-3.5 w-3.5 text-[#888888]" />
        ),
    }));
    const mdAllowed = canUseMarkdown || editingPaste?.mimeType === 'text/markdown';
    base.push({
      value: 'text/markdown',
      label: 'Markdown',
      meta: '.md',
      description: mdAllowed
        ? 'Safe Markdown with live preview'
        : 'Requires Elite, Council, or Staff',
      icon: mdAllowed ? (
        <Code2 className="h-3.5 w-3.5 text-[#00aaff]" />
      ) : (
        <Lock className="h-3.5 w-3.5 text-[#666666]" />
      ),
      disabled: !mdAllowed,
    });
    return base;
  }, [canUseMarkdown, editingPaste?.mimeType]);

  const visibilityOptions: DropdownOption<PasteVisibility>[] = useMemo(
    () => [
      {
        value: 'public',
        label: 'Public',
        description: isQuarantineLocked
          ? 'Locked while paste is quarantined'
          : 'Listed on homepage for everyone',
        icon: <Globe className="h-3.5 w-3.5 text-[#aaaaaa]" />,
        disabled: isQuarantineLocked,
      },
      {
        value: 'unlisted',
        label: 'Unlisted',
        description: isQuarantineLocked
          ? 'Locked while paste is quarantined'
          : 'Accessible only with the direct link',
        icon: <EyeOff className="h-3.5 w-3.5 text-[#aaaaaa]" />,
        disabled: isQuarantineLocked,
      },
      {
        value: 'private',
        label: 'Private',
        description: currentUser ? 'Visible only to your account' : 'Sign in required',
        icon: <Lock className="h-3.5 w-3.5 text-[#aaaaaa]" />,
        disabled: !currentUser,
      },
    ],
    [currentUser, isQuarantineLocked]
  );

  const expirationOptions: DropdownOption<ExpirationOption>[] = useMemo(
    () =>
      EXPIRATION_LIST.map((opt) => ({
        value: opt.value,
        label: opt.label,
        description: opt.description,
        icon: opt.isBurn ? (
          <Flame className="h-3.5 w-3.5 text-[#f97316]" />
        ) : (
          <Clock className="h-3.5 w-3.5 text-[#888888]" />
        ),
      })),
    []
  );

  const pinColorOptions: DropdownOption<PinColor>[] = useMemo(
    () =>
      PIN_COLOR_OPTIONS.map((opt) => ({
        value: opt.value,
        label: opt.label,
        description: opt.description,
        icon: (
          <span
            className="h-3.5 w-3.5 rounded-[3px] border flex items-center justify-center shrink-0"
            style={{ backgroundColor: opt.bgPreview, borderColor: opt.swatch }}
          >
            <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: opt.swatch }} />
          </span>
        ),
      })),
    []
  );

  const availableTemplates = useMemo(
    () => STARTER_TEMPLATES.filter((t) => !t.markdownOnly || canUseMarkdown),
    [canUseMarkdown]
  );

  const stats = useMemo(() => {
    const lineCount = content ? content.split('\n').length : 1;
    const chars = content.length;
    const bytes = new Blob([content]).size;
    return { lineCount, chars, bytes };
  }, [content]);

  const formatLabel = useMemo(() => {
    return formatOptions.find((o) => o.value === mimeType)?.label || 'Plain Text';
  }, [formatOptions, mimeType]);

  const expirationLabel = useMemo(() => {
    return EXPIRATION_LIST.find((o) => o.value === expirationOption)?.label || 'Never expires';
  }, [expirationOption]);

  const hasPasswordActive =
    password.length > 0 || Boolean(isEditing && editingPaste?.hasPassword && !removePassword);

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
    setShowPassword(false);
    setRemovePassword(false);
    setIsPinned(Boolean(editingPaste?.isPinned));
    setPinColor(editingPaste?.pinColor || 'orange');
    setTags(editingPaste?.tags || initialPaste?.tags || []);
    setTagInput('');
    setConfirmClear(false);
    setError(null);
  }, [initialPaste, editingPaste]);

  useEffect(() => {
    if (!confirmClear) return;
    const timer = window.setTimeout(() => setConfirmClear(false), 3000);
    return () => window.clearTimeout(timer);
  }, [confirmClear]);

  useEffect(() => {
    if (!templateMenuOpen) return;
    const onMouseDown = (e: MouseEvent) => {
      if (templateMenuRef.current && !templateMenuRef.current.contains(e.target as Node)) {
        setTemplateMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setTemplateMenuOpen(false);
    };
    document.addEventListener('mousedown', onMouseDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onMouseDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [templateMenuOpen]);

  const syncGutterScroll = () => {
    if (textareaRef.current && gutterRef.current) {
      gutterRef.current.scrollTop = textareaRef.current.scrollTop;
    }
  };

  const applyMarkdownFormat = (
    prefix: string,
    suffix = '',
    placeholder = 'text'
  ) => {
    const el = textareaRef.current;
    if (!el) {
      setContent((prev) => `${prev}${prefix}${placeholder}${suffix}`);
      return;
    }
    const start = el.selectionStart ?? content.length;
    const end = el.selectionEnd ?? content.length;
    const selected = content.slice(start, end);
    const inner = selected || placeholder;
    const nextValue =
      content.slice(0, start) + prefix + inner + suffix + content.slice(end);
    setContent(nextValue);
    if (error) setError(null);
    const cursorStart = start + prefix.length;
    const cursorEnd = cursorStart + inner.length;
    window.requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(cursorStart, cursorEnd);
    });
  };

  const handleTextareaKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
      e.preventDefault();
      formRef.current?.requestSubmit();
      return;
    }
    if (e.key === 'Tab') {
      e.preventDefault();
      const el = e.currentTarget;
      const start = el.selectionStart;
      const end = el.selectionEnd;
      const next = content.slice(0, start) + '  ' + content.slice(end);
      setContent(next);
      window.requestAnimationFrame(() => {
        el.setSelectionRange(start + 2, start + 2);
      });
    }
  };

  const loadFileIntoEditor = (file: File) => {
    if (file.size > 200_000) {
      setError('File is too large. Maximum paste size is 200 KB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      setContent(text.slice(0, 200000));
      setError(null);
      if (!title.trim()) {
        setTitle(file.name.slice(0, 120));
      }
      const detected = detectMimeFromFilename(file.name, canUseMarkdown);
      if (detected) {
        setMimeType(detected);
      }
    };
    reader.onerror = () => {
      setError('Could not read the selected file.');
    };
    reader.readAsText(file);
  };

  const handleApplyTemplate = (tpl: (typeof STARTER_TEMPLATES)[number]) => {
    setContent((prev) => (prev.trim() ? `${prev.replace(/\s*$/, '')}\n\n${tpl.content}` : tpl.content));
    setMimeType(tpl.mimeType);
    if (!title.trim()) {
      setTitle(tpl.title);
    }
    setTemplateMenuOpen(false);
    setError(null);
    window.requestAnimationFrame(() => textareaRef.current?.focus());
  };

  const handleDragEnter = (e: React.DragEvent) => {
    e.preventDefault();
    dragDepthRef.current += 1;
    setIsDragActive(true);
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (dragDepthRef.current === 0) {
      setIsDragActive(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    dragDepthRef.current = 0;
    setIsDragActive(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      loadFileIntoEditor(file);
    }
  };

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

  const handleClearContent = () => {
    if (!content) return;
    if (!confirmClear) {
      setConfirmClear(true);
      return;
    }
    setContent('');
    setConfirmClear(false);
    setError(null);
    textareaRef.current?.focus();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!content.trim()) {
      setError('Paste content cannot be empty.');
      textareaRef.current?.focus();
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

  const submitLabel = isSubmitting
    ? 'Saving...'
    : isEditing
      ? 'Save Changes'
      : initialPaste
        ? 'Publish Fork'
        : 'Publish Paste';

  const renderGutterLines = Math.min(stats.lineCount, 4000);

  return (
    <form
      ref={formRef}
      onSubmit={(e) => void handleSubmit(e)}
      className="min-h-[calc(100dvh-48px)] md:min-h-[calc(100dvh-56px)] bg-black text-[#d4d4d8] flex flex-col"
    >
      {/* Top Composer Bar */}
      <div className="border-b border-[#1f1f1f] bg-[#0a0a0a] px-4 sm:px-6">
        <div className="mx-auto max-w-7xl flex items-center justify-between gap-3 py-2.5">
          <div className="flex items-center gap-3 min-w-0">
            <motion.button
              type="button"
              whileTap={{ scale: 0.96 }}
              transition={{ duration: 0.1 }}
              onClick={onNavigateHome}
              className="min-h-[40px] sm:min-h-[34px] inline-flex items-center gap-1.5 rounded px-2 -ml-2 text-xs text-[#999999] hover:text-white hover:bg-[#161616] cursor-pointer whitespace-nowrap shrink-0 transition-colors"
            >
              <ArrowLeft className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
              <span className="hidden sm:inline">Back</span>
            </motion.button>

            <div className="flex items-baseline gap-2.5 min-w-0">
              <h1 className="text-sm sm:text-base font-bold text-white tracking-tight truncate">
                {isEditing ? 'Edit Paste' : initialPaste ? 'Fork Paste' : 'New Paste'}
              </h1>
              <span className="hidden md:inline text-[11px] text-[#666666] tabular-nums whitespace-nowrap">
                {stats.lineCount} {stats.lineCount === 1 ? 'line' : 'lines'} ·{' '}
                {formatByteSize(stats.bytes)}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span className="hidden lg:inline text-[11px] text-[#666666] mr-1">
              Ctrl + Enter to publish
            </span>
            <motion.button
              type="submit"
              disabled={isSubmitting}
              whileTap={{ scale: 0.97 }}
              transition={{ duration: 0.1 }}
              className="min-h-[40px] sm:min-h-[34px] rounded border border-[#00aaff]/50 bg-[#00aaff]/15 hover:bg-[#00aaff]/25 active:bg-[#00aaff]/30 disabled:opacity-50 disabled:cursor-not-allowed px-4 text-xs font-semibold text-white cursor-pointer whitespace-nowrap transition-colors"
            >
              {submitLabel}
            </motion.button>
          </div>
        </div>
      </div>

      {/* Main Two-Column Workbench */}
      <div className="mx-auto w-full max-w-7xl flex-1 flex flex-col lg:flex-row">
        {/* Left: Primary Writing Canvas */}
        <div
          className="relative flex-1 min-w-0 flex flex-col bg-[#050505]"
          onDragEnter={handleDragEnter}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
        >
          {/* Title Input Header */}
          <div className="border-b border-[#191919] px-4 sm:px-6 py-3 sm:py-3.5 bg-[#070707]">
            <label htmlFor="paste-title" className="sr-only">
              Paste title
            </label>
            <input
              id="paste-title"
              type="text"
              value={title}
              maxLength={120}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Untitled paste..."
              className="w-full bg-transparent text-base sm:text-lg font-semibold text-white placeholder:text-[#4e4e4e] focus:outline-none"
            />
          </div>

          {/* Unified Editor Toolbar with Custom Dropdowns */}
          <div className="border-b border-[#191919] bg-[#0a0a0a] px-3 sm:px-5 py-2 flex flex-wrap items-center justify-between gap-2">
            {/* Left Group: Format Dropdown + Templates Dropdown + Markdown Mode Switch */}
            <div className="flex flex-wrap items-center gap-2 min-w-0">
              <CustomDropdown
                id="paste-format"
                ariaLabel="Syntax format"
                value={mimeType}
                options={formatOptions}
                onChange={setMimeType}
                compact
                fullWidth={false}
                menuMinWidthClass="min-w-[230px]"
              />

              {/* Starter Templates Dropdown */}
              <div ref={templateMenuRef} className="relative">
                <button
                  type="button"
                  aria-haspopup="menu"
                  aria-expanded={templateMenuOpen}
                  onClick={() => setTemplateMenuOpen((o) => !o)}
                  className={`min-h-[38px] sm:min-h-[30px] inline-flex items-center gap-1.5 rounded border px-2.5 text-xs cursor-pointer transition-colors whitespace-nowrap ${
                    templateMenuOpen
                      ? 'border-[#00aaff]/60 bg-[#151515] text-white'
                      : 'border-[#242424] bg-[#101010] hover:bg-[#1a1a1a] text-[#aaaaaa] hover:text-white'
                  }`}
                >
                  <span>Templates</span>
                  <ChevronDown
                    className={`h-3.5 w-3.5 text-[#777777] transition-transform duration-150 ${
                      templateMenuOpen ? 'rotate-180 text-white' : ''
                    }`}
                  />
                </button>

                <AnimatePresence>
                  {templateMenuOpen && (
                    <motion.div
                      role="menu"
                      aria-label="Insert starter template"
                      initial={{ opacity: 0, y: -4, scale: 0.98 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: -4, scale: 0.98 }}
                      transition={{ duration: 0.13, ease: EASE_OUT }}
                      style={{ transformOrigin: 'top left' }}
                      className="absolute left-0 z-50 mt-1.5 min-w-[210px] rounded border border-[#2c2c2c] bg-[#0f0f0f] p-1 shadow-2xl"
                    >
                      <div className="px-2.5 py-1.5 text-[10px] font-medium text-[#666666]">
                        Insert starter template
                      </div>
                      {availableTemplates.map((tpl) => (
                        <button
                          key={tpl.id}
                          type="button"
                          role="menuitem"
                          onClick={() => handleApplyTemplate(tpl)}
                          className="w-full rounded-[3px] px-2.5 py-2 sm:py-1.5 text-left text-xs text-[#cccccc] hover:bg-[#1a1a1a] hover:text-white flex items-center justify-between gap-3 cursor-pointer transition-colors"
                        >
                          <span>{tpl.label}</span>
                          <span className="text-[10px] font-mono text-[#666666]">
                            {tpl.title.includes('.') ? tpl.title.slice(tpl.title.indexOf('.')) : '.txt'}
                          </span>
                        </button>
                      ))}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {isMarkdownMode && (
                <div
                  role="tablist"
                  aria-label="Markdown editor mode"
                  className="inline-flex rounded border border-[#242424] bg-[#0d0d0d] p-0.5 text-xs"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={effectiveEditorMode === 'write'}
                    onClick={() => setEditorMode('write')}
                    className={`min-h-[34px] sm:min-h-[26px] px-2.5 rounded-[3px] inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                      effectiveEditorMode === 'write'
                        ? 'bg-[#222222] text-white font-medium'
                        : 'text-[#888888] hover:text-white'
                    }`}
                  >
                    <PencilLine className="h-3 w-3" />
                    <span>Write</span>
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={effectiveEditorMode === 'split'}
                    onClick={() => setEditorMode('split')}
                    className={`hidden md:inline-flex min-h-[26px] px-2.5 rounded-[3px] items-center gap-1.5 cursor-pointer transition-colors ${
                      effectiveEditorMode === 'split'
                        ? 'bg-[#222222] text-white font-medium'
                        : 'text-[#888888] hover:text-white'
                    }`}
                  >
                    <Columns2 className="h-3 w-3" />
                    <span>Split</span>
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={effectiveEditorMode === 'preview'}
                    onClick={() => setEditorMode('preview')}
                    className={`min-h-[34px] sm:min-h-[26px] px-2.5 rounded-[3px] inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                      effectiveEditorMode === 'preview'
                        ? 'bg-[#222222] text-white font-medium'
                        : 'text-[#888888] hover:text-white'
                    }`}
                  >
                    <Eye className="h-3 w-3" />
                    <span>Preview</span>
                  </button>
                </div>
              )}
            </div>

            {/* Right Group: File Import, Wrap, Clear */}
            <div className="flex items-center gap-1.5 shrink-0">
              <input
                ref={fileInputRef}
                type="file"
                accept=".txt,.md,.markdown,.py,.js,.jsx,.ts,.tsx,.mjs,.cjs,.sh,.bash,.zsh,.json,.html,.htm,.log,.cfg,.conf,.ini,.yaml,.yml,.sql,.css"
                className="sr-only"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) loadFileIntoEditor(file);
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="min-h-[38px] sm:min-h-[30px] inline-flex items-center gap-1.5 rounded border border-[#242424] bg-[#101010] hover:bg-[#1a1a1a] hover:text-white px-2.5 text-xs text-[#aaaaaa] cursor-pointer transition-colors whitespace-nowrap"
                title="Load a local text or code file"
              >
                <Upload className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Upload</span>
              </button>

              <button
                type="button"
                onClick={() => setSoftWrap((w) => !w)}
                aria-pressed={softWrap}
                className={`min-h-[38px] sm:min-h-[30px] inline-flex items-center gap-1.5 rounded border px-2.5 text-xs cursor-pointer transition-colors whitespace-nowrap ${
                  softWrap
                    ? 'border-[#333333] bg-[#1a1a1a] text-white'
                    : 'border-[#242424] bg-[#101010] text-[#888888] hover:text-white'
                }`}
                title={softWrap ? 'Disable line wrapping' : 'Enable line wrapping'}
              >
                <WrapText className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Wrap</span>
              </button>

              {content.length > 0 && (
                <button
                  type="button"
                  onClick={handleClearContent}
                  className={`min-h-[38px] sm:min-h-[30px] inline-flex items-center gap-1.5 rounded border px-2.5 text-xs cursor-pointer transition-colors whitespace-nowrap ${
                    confirmClear
                      ? 'border-[#7f1d1d] bg-[#2a0d0d] text-[#fca5a5]'
                      : 'border-[#242424] bg-[#101010] text-[#888888] hover:text-[#ef4444]'
                  }`}
                  title="Clear editor content"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>{confirmClear ? 'Confirm' : 'Clear'}</span>
                </button>
              )}
            </div>
          </div>

          {/* Markdown Formatting Bar */}
          {isMarkdownMode && effectiveEditorMode !== 'preview' && (
            <div
              role="toolbar"
              aria-label="Markdown formatting"
              className="flex items-center gap-1 overflow-x-auto border-b border-[#191919] bg-[#080808] px-3 sm:px-5 py-1.5"
            >
              <button
                type="button"
                title="Bold"
                aria-label="Bold"
                onClick={() => applyMarkdownFormat('**', '**', 'bold text')}
                className="min-h-[38px] min-w-[38px] sm:min-h-[26px] sm:min-w-[26px] shrink-0 inline-flex items-center justify-center rounded text-[#aaaaaa] hover:bg-[#1b1b1b] hover:text-white cursor-pointer"
              >
                <Bold className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
              </button>
              <button
                type="button"
                title="Italic"
                aria-label="Italic"
                onClick={() => applyMarkdownFormat('*', '*', 'italic text')}
                className="min-h-[38px] min-w-[38px] sm:min-h-[26px] sm:min-w-[26px] shrink-0 inline-flex items-center justify-center rounded text-[#aaaaaa] hover:bg-[#1b1b1b] hover:text-white cursor-pointer"
              >
                <Italic className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
              </button>
              <button
                type="button"
                title="Strikethrough"
                aria-label="Strikethrough"
                onClick={() => applyMarkdownFormat('~~', '~~', 'strikethrough')}
                className="min-h-[38px] min-w-[38px] sm:min-h-[26px] sm:min-w-[26px] shrink-0 inline-flex items-center justify-center rounded text-[#aaaaaa] hover:bg-[#1b1b1b] hover:text-white cursor-pointer"
              >
                <Strikethrough className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
              </button>
              <span className="mx-1 h-4 w-px bg-[#222222] shrink-0" aria-hidden="true" />
              <button
                type="button"
                title="Heading"
                aria-label="Heading"
                onClick={() => applyMarkdownFormat('## ', '', 'Heading')}
                className="min-h-[38px] min-w-[38px] sm:min-h-[26px] sm:min-w-[26px] shrink-0 inline-flex items-center justify-center rounded text-[#aaaaaa] hover:bg-[#1b1b1b] hover:text-white cursor-pointer"
              >
                <Heading2 className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
              </button>
              <button
                type="button"
                title="Quote"
                aria-label="Quote"
                onClick={() => applyMarkdownFormat('> ', '', 'Quote')}
                className="min-h-[38px] min-w-[38px] sm:min-h-[26px] sm:min-w-[26px] shrink-0 inline-flex items-center justify-center rounded text-[#aaaaaa] hover:bg-[#1b1b1b] hover:text-white cursor-pointer"
              >
                <Quote className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
              </button>
              <button
                type="button"
                title="Bullet list"
                aria-label="Bullet list"
                onClick={() => applyMarkdownFormat('- ', '', 'List item')}
                className="min-h-[38px] min-w-[38px] sm:min-h-[26px] sm:min-w-[26px] shrink-0 inline-flex items-center justify-center rounded text-[#aaaaaa] hover:bg-[#1b1b1b] hover:text-white cursor-pointer"
              >
                <List className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
              </button>
              <span className="mx-1 h-4 w-px bg-[#222222] shrink-0" aria-hidden="true" />
              <button
                type="button"
                title="Inline code"
                aria-label="Inline code"
                onClick={() => applyMarkdownFormat('`', '`', 'code')}
                className="min-h-[38px] min-w-[38px] sm:min-h-[26px] sm:min-w-[26px] shrink-0 inline-flex items-center justify-center rounded text-[#aaaaaa] hover:bg-[#1b1b1b] hover:text-white cursor-pointer"
              >
                <Code className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
              </button>
              <button
                type="button"
                title="Code block"
                aria-label="Code block"
                onClick={() => applyMarkdownFormat('```\n', '\n```', 'code block')}
                className="min-h-[38px] min-w-[38px] sm:min-h-[26px] sm:min-w-[26px] shrink-0 inline-flex items-center justify-center rounded text-[#aaaaaa] hover:bg-[#1b1b1b] hover:text-white cursor-pointer"
              >
                <Code2 className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
              </button>
              <button
                type="button"
                title="Link"
                aria-label="Insert link"
                onClick={() => applyMarkdownFormat('[', '](https://example.com)', 'link text')}
                className="min-h-[38px] min-w-[38px] sm:min-h-[26px] sm:min-w-[26px] shrink-0 inline-flex items-center justify-center rounded text-[#aaaaaa] hover:bg-[#1b1b1b] hover:text-white cursor-pointer"
              >
                <Link2 className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
              </button>
            </div>
          )}

          {/* Drag-and-Drop Overlay */}
          {isDragActive && (
            <div className="pointer-events-none absolute inset-3 z-20 flex flex-col items-center justify-center gap-2 rounded border-2 border-dashed border-[#00aaff] bg-black/85 text-center backdrop-blur-[2px]">
              <Upload className="h-6 w-6 text-[#00aaff]" />
              <p className="text-sm font-semibold text-white">Drop file to load content</p>
              <p className="text-xs text-[#888888]">Syntax format will be detected automatically</p>
            </div>
          )}

          {/* Editor / Split / Preview Body */}
          <div
            className={`flex-1 flex min-h-[300px] sm:min-h-[440px] lg:min-h-[540px] ${
              effectiveEditorMode === 'split' ? 'flex-col md:flex-row' : 'flex-col'
            }`}
          >
            {effectiveEditorMode !== 'preview' && (
              <div
                className={`relative flex flex-1 min-w-0 bg-black ${
                  effectiveEditorMode === 'split' ? 'md:border-r md:border-[#191919]' : ''
                }`}
              >
                {!softWrap && (
                  <div
                    ref={gutterRef}
                    aria-hidden="true"
                    className="hidden sm:block w-12 shrink-0 overflow-hidden select-none border-r border-[#141414] bg-[#060606] py-3.5 pr-2.5 text-right font-mono text-xs leading-6 text-[#4d4d4d] tabular-nums"
                  >
                    {Array.from({ length: renderGutterLines }, (_, idx) => (
                      <div key={idx}>{idx + 1}</div>
                    ))}
                  </div>
                )}

                <label htmlFor="paste-content" className="sr-only">
                  Paste content
                </label>
                <textarea
                  ref={textareaRef}
                  id="paste-content"
                  value={content}
                  maxLength={200000}
                  onScroll={syncGutterScroll}
                  onKeyDown={handleTextareaKeyDown}
                  onChange={(e) => {
                    setContent(e.target.value);
                    if (error) setError(null);
                  }}
                  spellCheck={mimeType === 'text/plain (text/plain)' || isMarkdownMode}
                  placeholder={
                    isMarkdownMode
                      ? 'Write Markdown here... Use # headings, **bold**, `code`, [links](https://...), or @mentions.\n\nTip: Drop a .md file anywhere in this editor.'
                      : 'Paste text or code here, pick a starter template above, or drop a file to load it...'
                  }
                  className={`flex-1 w-full min-h-[300px] sm:min-h-[440px] lg:min-h-[540px] bg-transparent px-4 sm:px-5 py-3.5 font-mono text-base sm:text-[13px] leading-6 text-[#f4f4f5] placeholder:text-[#444444] focus:outline-none resize-y ${
                    softWrap ? 'whitespace-pre-wrap break-words' : 'whitespace-pre overflow-x-auto'
                  }`}
                />
              </div>
            )}

            {isMarkdownMode && effectiveEditorMode !== 'write' && (
              <div className="flex-1 min-w-0 overflow-auto bg-[#070707] px-5 py-4">
                {effectiveEditorMode === 'split' && (
                  <p className="mb-3 text-[11px] font-medium text-[#666666] border-b border-[#181818] pb-2">
                    Live Preview
                  </p>
                )}
                {content.trim() ? (
                  <div className="max-w-3xl">
                    {renderSafeMarkdown(content, knownUsernames, () => {}, {
                      keyPrefix: 'add-paste-preview',
                    })}
                  </div>
                ) : (
                  <p className="text-xs text-[#555555]">
                    Start writing Markdown to see a live preview here.
                  </p>
                )}
              </div>
            )}
          </div>

          {/* Inline Error Strip */}
          {error && (
            <div
              role="alert"
              className="border-t border-[#5c1a1a] bg-[#1a0909] px-4 sm:px-5 py-2.5 text-xs text-[#fca5a5]"
            >
              {error}
            </div>
          )}

          {/* Subtle Editor Status Bar */}
          <div className="border-t border-[#191919] bg-[#080808] px-4 sm:px-5 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#666666] tabular-nums">
            <div className="flex items-center gap-2">
              <span>{formatLabel}</span>
              <span aria-hidden="true">·</span>
              <span>
                {stats.lineCount} {stats.lineCount === 1 ? 'line' : 'lines'}
              </span>
              <span aria-hidden="true">·</span>
              <span>{stats.chars.toLocaleString()} / 200,000 chars</span>
            </div>
            <span className="hidden sm:inline">{formatByteSize(stats.bytes)} · Tab inserts 2 spaces</span>
          </div>
        </div>

        {/* Right: Settings & Publishing Inspector with Dropdowns and Collapsible Groups */}
        <aside className="w-full lg:w-80 shrink-0 border-t lg:border-t-0 lg:border-l border-[#1f1f1f] bg-[#060606] divide-y divide-[#181818] text-xs">
          {/* Core Publishing Dropdowns */}
          <div className="p-4 space-y-3.5">
            <div>
              <label
                htmlFor="paste-visibility"
                className="block text-[11px] font-medium text-[#888888] mb-1.5"
              >
                Visibility
              </label>
              <CustomDropdown
                id="paste-visibility"
                ariaLabel="Paste visibility"
                value={visibility}
                options={visibilityOptions}
                onChange={setVisibility}
                menuMinWidthClass="min-w-full"
              />
              {isQuarantineLocked && (
                <p className="mt-1.5 text-[11px] leading-snug text-amber-400">
                  Quarantined by AutoMod{editingPaste?.quarantinedReason ? ` (${editingPaste.quarantinedReason})` : ''}. Locked to private until staff reviews your appeal.
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="paste-expiration"
                className="block text-[11px] font-medium text-[#888888] mb-1.5"
              >
                Expiration
              </label>
              <CustomDropdown
                id="paste-expiration"
                ariaLabel="Paste expiration"
                value={expirationOption}
                options={expirationOptions}
                onChange={setExpirationOption}
                menuMinWidthClass="min-w-full"
              />
            </div>
          </div>

          {/* Collapsible Security / Password Section */}
          <CollapsibleSection
            title="Password Protection"
            summary={hasPasswordActive ? 'Protected' : 'None'}
            summaryTone={hasPasswordActive ? 'accent' : 'muted'}
            defaultOpen={hasPasswordActive}
          >
            <div className="space-y-2">
              <div className="relative flex items-center">
                <label htmlFor="paste-password" className="sr-only">
                  Paste password
                </label>
                <input
                  id="paste-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={password}
                  maxLength={128}
                  disabled={removePassword}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={
                    isEditing && editingPaste?.hasPassword
                      ? 'Leave blank to keep current'
                      : 'Set a password to lock paste...'
                  }
                  className="w-full min-h-[42px] sm:min-h-[34px] rounded border border-[#2a2a2a] bg-[#101010] pl-3 pr-10 text-base sm:text-xs text-white placeholder:text-[#555555] focus:border-[#00aaff]/60 focus:outline-none disabled:opacity-40"
                />
                <button
                  type="button"
                  disabled={removePassword}
                  onClick={() => setShowPassword((s) => !s)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-1 flex h-9 w-9 sm:h-7 sm:w-7 items-center justify-center rounded text-[#777777] hover:text-white cursor-pointer disabled:opacity-30"
                >
                  {showPassword ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                </button>
              </div>
              {isEditing && editingPaste?.hasPassword && (
                <label className="inline-flex items-center gap-2 text-[11px] text-[#888888] cursor-pointer">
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
              <p className="text-[11px] text-[#666666] leading-snug">
                Readers must enter this password before viewing or copying the paste.
              </p>
            </div>
          </CollapsibleSection>

          {/* Collapsible Tags Section */}
          <CollapsibleSection
            title="Tags"
            summary={`${tags.length} / 5`}
            summaryTone={tags.length > 0 ? 'accent' : 'muted'}
            defaultOpen={tags.length > 0}
          >
            <div className="space-y-2.5">
              {tags.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  {tags.map((tag) => (
                    <span
                      key={tag}
                      className="inline-flex items-center gap-1 rounded border border-[#2c2c2c] bg-[#121212] pl-2.5 pr-1 py-0.5 text-[11px] text-[#d4d4d8]"
                    >
                      <span>#{tag}</span>
                      <button
                        type="button"
                        onClick={() => setTags((prev) => prev.filter((t) => t !== tag))}
                        aria-label={`Remove tag ${tag}`}
                        className="min-h-[26px] min-w-[26px] sm:min-h-[18px] sm:min-w-[18px] inline-flex items-center justify-center rounded text-[#777777] hover:text-white cursor-pointer"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
                </div>
              )}

              {tags.length < 5 && (
                <div className="flex items-center gap-1.5">
                  <label htmlFor="paste-tags" className="sr-only">
                    Add a tag
                  </label>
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
                    placeholder="Add tag..."
                    className="flex-1 min-w-0 min-h-[40px] sm:min-h-[34px] rounded border border-[#2a2a2a] bg-[#101010] px-2.5 text-base sm:text-xs text-white placeholder:text-[#555555] focus:border-[#00aaff]/60 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => addTag(tagInput)}
                    disabled={!tagInput.trim()}
                    className="min-h-[40px] sm:min-h-[34px] rounded border border-[#2c2c2c] bg-[#161616] hover:bg-[#222222] disabled:opacity-40 px-3 text-xs text-white cursor-pointer shrink-0 transition-colors"
                  >
                    Add
                  </button>
                </div>
              )}

              {tags.length < 5 && (
                <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                  {SUGGESTED_TAGS.filter((s) => !tags.includes(s)).slice(0, 5).map((suggestion) => (
                    <button
                      key={suggestion}
                      type="button"
                      onClick={() => addTag(suggestion)}
                      className="inline-flex items-center gap-0.5 rounded border border-[#222222] bg-[#0c0c0c] hover:border-[#363636] hover:text-white px-2 py-1 text-[11px] text-[#777777] cursor-pointer transition-colors"
                    >
                      <Hash className="h-2.5 w-2.5" />
                      <span>{suggestion}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </CollapsibleSection>

          {/* Collapsible Pin Highlight Section (Elite / Council / Staff) */}
          {canPin && (
            <CollapsibleSection
              title="Pin to Top"
              summary={isPinned ? pinColor.charAt(0).toUpperCase() + pinColor.slice(1) : 'Off'}
              summaryTone={isPinned ? 'warm' : 'muted'}
              defaultOpen={isPinned}
            >
              <div className="space-y-3">
                <label className="flex items-center justify-between gap-3 cursor-pointer min-h-[36px]">
                  <span className="inline-flex items-center gap-2 text-xs text-[#dddddd]">
                    <Pin className="h-3.5 w-3.5 text-[#f97316]" />
                    <span>Enable pinned highlight</span>
                  </span>
                  <input
                    type="checkbox"
                    checked={isPinned}
                    onChange={(e) => setIsPinned(e.target.checked)}
                    className="h-4 w-4 accent-[#00aaff] cursor-pointer"
                  />
                </label>

                {isPinned && (
                  <div className="space-y-1.5">
                    <label
                      htmlFor="paste-pin-color"
                      className="block text-[11px] font-medium text-[#888888]"
                    >
                      Highlight tint
                    </label>
                    <CustomDropdown
                      id="paste-pin-color"
                      ariaLabel="Pin highlight tint"
                      value={pinColor}
                      options={pinColorOptions}
                      onChange={setPinColor}
                      menuMinWidthClass="min-w-full"
                    />
                    <p className="text-[11px] text-[#666666] pt-0.5">
                      Elite pins stay highlighted for up to 100 hours.
                    </p>
                  </div>
                )}
              </div>
            </CollapsibleSection>
          )}

          {/* Publish Summary & Actions */}
          <div className="p-4 space-y-2.5">
            <div className="text-[11px] text-[#777777] flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
              <span className="capitalize text-[#aaaaaa]">{visibility}</span>
              <span aria-hidden="true">·</span>
              <span>{expirationLabel}</span>
              <span aria-hidden="true">·</span>
              <span>{formatLabel}</span>
              {hasPasswordActive && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-[#00aaff]">Protected</span>
                </>
              )}
            </div>

            <motion.button
              type="submit"
              disabled={isSubmitting}
              whileTap={{ scale: 0.98 }}
              transition={{ duration: 0.1 }}
              className="w-full min-h-[44px] sm:min-h-[38px] rounded border border-[#00aaff]/50 bg-[#00aaff]/15 hover:bg-[#00aaff]/25 active:bg-[#00aaff]/30 disabled:opacity-50 disabled:cursor-not-allowed text-sm sm:text-xs font-semibold text-white cursor-pointer transition-colors"
            >
              {submitLabel}
            </motion.button>

            <button
              type="button"
              onClick={onNavigateHome}
              className="w-full min-h-[44px] sm:min-h-[34px] rounded border border-[#222222] bg-transparent hover:bg-[#121212] text-xs text-[#888888] hover:text-white cursor-pointer transition-colors"
            >
              Cancel
            </button>
          </div>
        </aside>
      </div>
    </form>
  );
};
