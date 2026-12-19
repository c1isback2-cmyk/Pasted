import React, { useState, useMemo } from 'react';
import { Paste } from '../types';
import { SUPPORTED_LANGUAGES, getLanguageInfo } from '../utils/syntax';
import { formatByteSize, formatRelativeTime } from '../utils/storage';
import {
  Search,
  Star,
  Copy,
  Check,
  Trash2,
  Lock,
  Flame,
  X,
  Plus,
  Terminal,
} from 'lucide-react';

interface PasteExplorerProps {
  pastes: Paste[];
  onSelectPaste: (paste: Paste) => void;
  onToggleStar: (id: string) => void;
  onDeletePaste: (id: string) => void;
  onCreateNew: () => void;
  initialFilter?: 'all' | 'favorites' | 'mine';
}

export const PasteExplorer: React.FC<PasteExplorerProps> = ({
  pastes,
  onSelectPaste,
  onToggleStar,
  onDeletePaste,
  onCreateNew,
  initialFilter = 'all',
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedLanguage, setSelectedLanguage] = useState<string>('all');
  const [activeTab, setActiveTab] = useState<'all' | 'favorites' | 'mine'>(initialFilter);
  const [sortBy, setSortBy] = useState<'newest' | 'oldest' | 'views' | 'size'>('newest');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const filteredPastes = useMemo(() => {
    let result = [...pastes];

    if (activeTab === 'favorites') {
      result = result.filter((p) => p.isStarred);
    } else if (activeTab === 'mine') {
      result = result.filter((p) => p.isUserCreated);
    }

    if (selectedLanguage !== 'all') {
      result = result.filter((p) => p.language === selectedLanguage);
    }

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      result = result.filter(
        (p) =>
          p.title.toLowerCase().includes(q) ||
          p.content.toLowerCase().includes(q) ||
          p.language.toLowerCase().includes(q) ||
          (p.author && p.author.toLowerCase().includes(q))
      );
    }

    result.sort((a, b) => {
      switch (sortBy) {
        case 'newest':
          return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
        case 'oldest':
          return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
        case 'views':
          return (b.views || 0) - (a.views || 0);
        case 'size':
          return (b.sizeBytes || 0) - (a.sizeBytes || 0);
        default:
          return 0;
      }
    });

    return result;
  }, [pastes, activeTab, selectedLanguage, searchQuery, sortBy]);

  const handleCopyCode = async (e: React.MouseEvent, paste: Paste) => {
    e.stopPropagation();
    try {
      await navigator.clipboard.writeText(paste.content);
      setCopiedId(paste.id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // ignore
    }
  };

  const handleDelete = (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    if (window.confirm('Delete paste from local archive?')) {
      onDeletePaste(id);
    }
  };

  const handleStarClick = (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    onToggleStar(id);
  };

  return (
    <div className="mx-auto max-w-6xl px-3 py-5 sm:px-6 font-mono">
      {/* Top Banner / Prompt */}
      <div className="mb-4">
        <div className="flex items-center justify-between text-xs text-[#71717a] mb-2">
          <div className="flex items-center gap-2 text-[#00ff66]">
            <Terminal className="h-3.5 w-3.5" />
            <span>[ ARCHIVE DIRECTORY // INDEX OF PASTES ]</span>
          </div>
          <span className="tabular-nums">COUNT: {filteredPastes.length}</span>
        </div>

        {/* Search input with terminal grep prompt */}
        <div className="relative">
          <div className="absolute left-3 top-2.5 flex items-center gap-1.5 text-xs text-[#00ff66] select-none">
            <Search className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">&gt;</span>
          </div>
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="search archive (title, keywords, syntax, author)..."
            className="w-full rounded border border-[#27272a] bg-[#101012] py-2 pl-9 sm:pl-12 pr-10 font-mono text-xs text-[#f4f4f5] placeholder:text-[#52525b] focus:border-[#00ff66] focus:outline-none transition-colors"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery('')}
              className="absolute right-3 top-2 text-[#71717a] hover:text-[#f4f4f5]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {/* Tab Filters and Selectors */}
        <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between text-xs">
          {/* Tabs */}
          <div className="flex items-center gap-1">
            <button
              onClick={() => setActiveTab('all')}
              className={`px-2.5 py-1 rounded border text-xs transition-colors ${
                activeTab === 'all'
                  ? 'border-[#00ff66] bg-[#00ff66]/10 text-[#00ff66] font-bold'
                  : 'border-[#27272a] bg-[#141416] text-[#71717a] hover:text-[#f4f4f5]'
              }`}
            >
              [ all ({pastes.length}) ]
            </button>
            <button
              onClick={() => setActiveTab('favorites')}
              className={`px-2.5 py-1 rounded border text-xs transition-colors ${
                activeTab === 'favorites'
                  ? 'border-[#00ff66] bg-[#00ff66]/10 text-[#00ff66] font-bold'
                  : 'border-[#27272a] bg-[#141416] text-[#71717a] hover:text-[#f4f4f5]'
              }`}
            >
              [ starred ({pastes.filter((p) => p.isStarred).length}) ]
            </button>
            <button
              onClick={() => setActiveTab('mine')}
              className={`px-2.5 py-1 rounded border text-xs transition-colors ${
                activeTab === 'mine'
                  ? 'border-[#00ff66] bg-[#00ff66]/10 text-[#00ff66] font-bold'
                  : 'border-[#27272a] bg-[#141416] text-[#71717a] hover:text-[#f4f4f5]'
              }`}
            >
              [ my dumps ({pastes.filter((p) => p.isUserCreated).length}) ]
            </button>
          </div>

          {/* Selectors */}
          <div className="flex items-center gap-2">
            <select
              value={selectedLanguage}
              onChange={(e) => setSelectedLanguage(e.target.value)}
              className="rounded border border-[#27272a] bg-[#101012] px-2 py-1 text-xs text-[#d4d4d8] focus:border-[#00ff66] focus:outline-none"
            >
              <option value="all">All Syntax</option>
              {SUPPORTED_LANGUAGES.map((lang) => (
                <option key={lang.id} value={lang.id}>
                  {lang.name}
                </option>
              ))}
            </select>

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as any)}
              className="rounded border border-[#27272a] bg-[#101012] px-2 py-1 text-xs text-[#d4d4d8] focus:border-[#00ff66] focus:outline-none"
            >
              <option value="newest">Sort: Newest</option>
              <option value="oldest">Sort: Oldest</option>
              <option value="views">Sort: Views</option>
              <option value="size">Sort: Size</option>
            </select>
          </div>
        </div>
      </div>

      {/* Main Archive Table (Doxbin / Underground Pastebin Style) */}
      {filteredPastes.length === 0 ? (
        <div className="flex min-h-[250px] flex-col items-center justify-center rounded border border-[#27272a] bg-[#0c0c0e] p-8 text-center">
          <p className="text-xs text-[#71717a]">[ NO ARCHIVES MATCHING FILTER ]</p>
          <button
            onClick={onCreateNew}
            className="mt-4 flex items-center gap-1.5 rounded border border-[#00ff66] bg-[#00ff66]/10 px-3 py-1.5 text-xs text-[#00ff66] hover:bg-[#00ff66] hover:text-black transition-colors"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>[ Create New Paste ]</span>
          </button>
        </div>
      ) : (
        <div className="overflow-hidden rounded border border-[#27272a] bg-[#0c0c0e]">
          {/* Desktop Table View */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#222226] bg-[#101012] text-[11px] text-[#71717a] uppercase">
                <tr>
                  <th className="py-2 pl-3 pr-2 w-8"></th>
                  <th className="py-2 px-2">ID</th>
                  <th className="py-2 px-3">Title / Subject</th>
                  <th className="py-2 px-3">Syntax</th>
                  <th className="py-2 px-3 text-right">Lines</th>
                  <th className="py-2 px-3 text-right">Size</th>
                  <th className="py-2 px-3 text-right">Views</th>
                  <th className="py-2 px-3">Date</th>
                  <th className="py-2 pr-3 pl-2 text-right">Act</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1b1b1e]">
                {filteredPastes.map((paste) => {
                  const lang = getLanguageInfo(paste.language);
                  return (
                    <tr
                      key={paste.id}
                      onClick={() => onSelectPaste(paste)}
                      className="group cursor-pointer hover:bg-[#141416] transition-colors"
                    >
                      {/* Star */}
                      <td className="py-2 pl-3 pr-1">
                        <button
                          onClick={(e) => handleStarClick(e, paste.id)}
                          className={`transition-colors ${
                            paste.isStarred ? 'text-[#00ff66]' : 'text-[#3f3f46] hover:text-[#71717a]'
                          }`}
                        >
                          <Star className={`h-3.5 w-3.5 ${paste.isStarred ? 'fill-current' : ''}`} />
                        </button>
                      </td>

                      {/* ID */}
                      <td className="py-2 px-2 font-mono text-[11px] text-[#00ff66]">
                        {paste.id}
                      </td>

                      {/* Title */}
                      <td className="py-2 px-3 font-medium text-[#f4f4f5] group-hover:text-[#00ff66] transition-colors max-w-xs truncate">
                        <div className="flex items-center gap-1.5 truncate">
                          <span className="truncate">{paste.title}</span>
                          {paste.passwordProtected && (
                            <Lock className="h-3 w-3 shrink-0 text-[#71717a]" />
                          )}
                          {paste.burnAfterReading && (
                            <Flame className="h-3 w-3 shrink-0 text-red-400" />
                          )}
                        </div>
                      </td>

                      {/* Syntax */}
                      <td className="py-2 px-3 text-[#a1a1aa]">
                        {lang.name}
                      </td>

                      {/* Lines */}
                      <td className="py-2 px-3 text-right tabular-nums text-[#71717a]">
                        {paste.lineCount}
                      </td>

                      {/* Size */}
                      <td className="py-2 px-3 text-right tabular-nums text-[#71717a]">
                        {formatByteSize(paste.sizeBytes)}
                      </td>

                      {/* Views */}
                      <td className="py-2 px-3 text-right tabular-nums text-[#71717a]">
                        {paste.views}
                      </td>

                      {/* Date */}
                      <td className="py-2 px-3 text-[#71717a] whitespace-nowrap">
                        {formatRelativeTime(paste.createdAt)}
                      </td>

                      {/* Actions */}
                      <td className="py-2 pr-3 pl-2 text-right">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            onClick={(e) => handleCopyCode(e, paste)}
                            className="rounded p-1 text-[#52525b] hover:text-[#00ff66]"
                            title="Copy code"
                          >
                            {copiedId === paste.id ? (
                              <Check className="h-3.5 w-3.5 text-[#00ff66]" />
                            ) : (
                              <Copy className="h-3.5 w-3.5" />
                            )}
                          </button>
                          {paste.isUserCreated && (
                            <button
                              onClick={(e) => handleDelete(e, paste.id)}
                              className="rounded p-1 text-[#52525b] hover:text-red-400"
                              title="Delete"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile Card / Row View */}
          <div className="md:hidden divide-y divide-[#1b1b1e]">
            {filteredPastes.map((paste) => {
              const lang = getLanguageInfo(paste.language);
              return (
                <div
                  key={paste.id}
                  onClick={() => onSelectPaste(paste)}
                  className="p-3 active:bg-[#141416] transition-colors cursor-pointer"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 text-[11px] text-[#00ff66]">
                        <span>[{paste.id}]</span>
                        <span className="text-[#71717a]">·</span>
                        <span>{lang.name}</span>
                      </div>
                      <h4 className="mt-1 truncate text-xs font-semibold text-[#f4f4f5]">
                        {paste.title}
                      </h4>
                      <div className="mt-1 flex items-center gap-2 text-[10px] text-[#71717a]">
                        <span>{paste.lineCount}L</span>
                        <span>·</span>
                        <span>{formatByteSize(paste.sizeBytes)}</span>
                        <span>·</span>
                        <span>{paste.views} views</span>
                        <span>·</span>
                        <span>{formatRelativeTime(paste.createdAt)}</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        onClick={(e) => handleStarClick(e, paste.id)}
                        className={`p-1.5 ${
                          paste.isStarred ? 'text-[#00ff66]' : 'text-[#52525b]'
                        }`}
                      >
                        <Star className={`h-4 w-4 ${paste.isStarred ? 'fill-current' : ''}`} />
                      </button>
                      <button
                        onClick={(e) => handleCopyCode(e, paste)}
                        className="p-1.5 text-[#52525b] active:text-[#00ff66]"
                      >
                        {copiedId === paste.id ? (
                          <Check className="h-4 w-4 text-[#00ff66]" />
                        ) : (
                          <Copy className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
