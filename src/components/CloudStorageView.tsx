import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Archive,
  ArrowLeft,
  Check,
  ChevronRight,
  Copy,
  Download,
  Edit3,
  ExternalLink,
  Eye,
  File as FileIcon,
  FileCode2,
  FilePlus2,
  FileText,
  Film,
  Flame,
  Folder,
  FolderInput,
  FolderPlus,
  Globe,
  HardDrive,
  Image as ImageIcon,
  KeyRound,
  LayoutGrid,
  Link2,
  List,
  Lock,
  Menu,
  Music,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Send,
  ShieldAlert,
  Star,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  CloudFileCategory,
  CloudFileItem,
  CloudFileVisibility,
  CloudFolderItem,
  CloudQuotaInfo,
  ExpirationOption,
  UserRank,
} from '../types';
import { api } from '../utils/api';
import { buildCloudShareUrl } from '../utils/routes';

interface CloudStorageViewProps {
  authToken?: string | null;
  currentUser?: { username: string; rank?: UserRank } | null;
  onBack: () => void;
  onOpenLogin: (mode?: 'login' | 'register') => void;
  onOpenShareLink: (fileId: string) => void;
  onOpenPaste: (pasteId: string) => void;
  showToast: (message: string, type?: 'success' | 'error') => void;
}

type SidebarSection = 'all' | 'recent' | 'starred' | 'shared' | 'trash';
type SortMode = 'newest' | 'largest' | 'name' | 'downloads';
type ViewLayout = 'list' | 'grid';

interface UploadQueueItem {
  localId: string;
  name: string;
  sizeBytes: number;
  loadedBytes: number;
  status: 'queued' | 'uploading' | 'done' | 'error' | 'cancelled';
  error?: string;
  abortController?: AbortController;
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb < 10 ? kb.toFixed(1) : Math.round(kb)} KB`;
  const mb = kb / 1024;
  if (mb < 1024) return `${mb.toFixed(mb < 10 ? 2 : 1)} MB`;
  const gb = mb / 1024;
  return `${gb.toFixed(2)} GB`;
}

function formatShortDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function getCategoryIcon(category: CloudFileCategory, className = 'h-4 w-4') {
  switch (category) {
    case 'image':
      return <ImageIcon className={`${className} text-[#38bdf8]`} />;
    case 'video':
      return <Film className={`${className} text-[#a78bfa]`} />;
    case 'audio':
      return <Music className={`${className} text-[#c084fc]`} />;
    case 'code':
      return <FileCode2 className={`${className} text-[#34d399]`} />;
    case 'document':
      return <FileText className={`${className} text-[#60a5fa]`} />;
    case 'archive':
      return <Archive className={`${className} text-[#fbbf24]`} />;
    default:
      return <FileIcon className={`${className} text-[#9ca3af]`} />;
  }
}

export const CloudStorageView: React.FC<CloudStorageViewProps> = ({
  authToken,
  currentUser,
  onBack,
  onOpenLogin,
  onOpenShareLink,
  onOpenPaste,
  showToast,
}) => {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [files, setFiles] = useState<CloudFileItem[]>([]);
  const [folders, setFolders] = useState<CloudFolderItem[]>([]);
  const [quota, setQuota] = useState<CloudQuotaInfo | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [section, setSection] = useState<SidebarSection>('all');
  const [currentFolderId, setCurrentFolderId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | CloudFileCategory>('all');
  const [sortMode, setSortMode] = useState<SortMode>('newest');
  const [viewLayout, setViewLayout] = useState<ViewLayout>('list');

  const [selectedFileIds, setSelectedFileIds] = useState<Set<string>>(new Set());
  const [selectedFolderIds, setSelectedFolderIds] = useState<Set<string>>(new Set());

  const [isDraggingOver, setIsDraggingOver] = useState(false);
  const dragDepthRef = useRef(0);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Upload queue & default upload policy
  const [uploadQueue, setUploadQueue] = useState<UploadQueueItem[]>([]);
  const [uploadDrawerOpen, setUploadDrawerOpen] = useState(false);
  const [uploadVisibility, setUploadVisibility] = useState<CloudFileVisibility>('private');
  const [uploadExpiration, setUploadExpiration] = useState<ExpirationOption>('never');
  const [uploadPassword, setUploadPassword] = useState('');
  const [showUploadSettingsModal, setShowUploadSettingsModal] = useState(false);

  // Create folder / text file / move modals
  const [newFolderOpen, setNewFolderOpen] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [newFolderColor, setNewFolderColor] = useState('#38bdf8');
  const [isCreatingFolder, setIsCreatingFolder] = useState(false);

  const [newTextOpen, setNewTextOpen] = useState(false);
  const [newTextName, setNewTextName] = useState('notes.txt');
  const [newTextContent, setNewTextContent] = useState('');
  const [newTextVis, setNewTextVis] = useState<CloudFileVisibility>('private');
  const [newTextExp, setNewTextExp] = useState<ExpirationOption>('never');
  const [newTextPassword, setNewTextPassword] = useState('');
  const [isCreatingText, setIsCreatingText] = useState(false);

  const [moveModalOpen, setMoveModalOpen] = useState(false);
  const [moveTargetFolderId, setMoveTargetFolderId] = useState<string | null>(null);

  // File inspector / preview drawer
  const [inspectedFile, setInspectedFile] = useState<CloudFileItem | null>(null);
  const [inspectorDlToken, setInspectorDlToken] = useState<string | undefined>(undefined);
  const [inspectorText, setInspectorText] = useState<string>('');
  const [inspectorTextOriginal, setInspectorTextOriginal] = useState<string>('');
  const [inspectorTextTruncated, setInspectorTextTruncated] = useState(false);
  const [inspectorLoadingText, setInspectorLoadingText] = useState(false);
  const [inspectorTab, setInspectorTab] = useState<'preview' | 'share' | 'details'>('preview');

  // Inspector editable metadata fields
  const [editName, setEditName] = useState('');
  const [editVisibility, setEditVisibility] = useState<CloudFileVisibility>('private');
  const [editExpiration, setEditExpiration] = useState<ExpirationOption>('never');
  const [editPasswordDraft, setEditPasswordDraft] = useState('');
  const [editTagsInput, setEditTagsInput] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [isSavingInspector, setIsSavingInspector] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const loadDrive = useCallback(async () => {
    if (!currentUser) return;
    setIsLoading(true);
    setLoadError(null);
    try {
      const data = await api.getCloudDrive(authToken);
      setFiles(data.files);
      setFolders(data.folders);
      setQuota(data.quota);
      setInspectedFile((prev) =>
        prev ? data.files.find((f) => f.id === prev.id) ?? null : null
      );
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Unable to load Cloud Storage.');
    } finally {
      setIsLoading(false);
    }
  }, [currentUser, authToken]);

  useEffect(() => {
    if (currentUser) {
      void loadDrive();
    } else {
      setFiles([]);
      setFolders([]);
      setQuota(null);
    }
  }, [currentUser, loadDrive]);

  useEffect(() => {
    if (!drawerOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDrawerOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [drawerOpen]);

  const handleCopyText = (text: string, key: string, msg = 'Copied to clipboard') => {
    void navigator.clipboard.writeText(text).then(() => {
      setCopiedKey(key);
      showToast(msg);
      window.setTimeout(() => setCopiedKey((c) => (c === key ? null : c)), 1800);
    });
  };

  // Start chunked uploads sequentially or in small concurrency
  const enqueueFilesForUpload = useCallback(
    async (fileList: File[]) => {
      if (!currentUser) {
        onOpenLogin('login');
        return;
      }
      if (fileList.length === 0) return;

      const entries: { file: File; localId: string; controller: AbortController }[] = fileList.map(
        (file) => ({
          file,
          localId: `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
          controller: new AbortController(),
        })
      );

      setUploadDrawerOpen(true);
      setUploadQueue((prev) => [
        ...entries.map((e) => ({
          localId: e.localId,
          name: e.file.name,
          sizeBytes: e.file.size,
          loadedBytes: 0,
          status: 'queued' as const,
          abortController: e.controller,
        })),
        ...prev,
      ]);

      const destFolder = section === 'all' ? currentFolderId : null;
      let successCount = 0;

      for (const item of entries) {
        if (item.controller.signal.aborted) continue;
        setUploadQueue((prev) =>
          prev.map((q) => (q.localId === item.localId ? { ...q, status: 'uploading' } : q))
        );
        try {
          const res = await api.uploadCloudFile(item.file, {
            folderId: destFolder,
            visibility: uploadVisibility,
            expirationOption: uploadExpiration,
            password: uploadPassword.trim() || undefined,
            token: authToken,
            signal: item.controller.signal,
            onProgress: (loadedBytes) => {
              setUploadQueue((prev) =>
                prev.map((q) => (q.localId === item.localId ? { ...q, loadedBytes } : q))
              );
            },
          });
          successCount += 1;
          setFiles((prev) => [res.file, ...prev.filter((f) => f.id !== res.file.id)]);
          setQuota(res.quota);
          setUploadQueue((prev) =>
            prev.map((q) =>
              q.localId === item.localId
                ? { ...q, status: 'done', loadedBytes: item.file.size }
                : q
            )
          );
        } catch (err) {
          const aborted =
            item.controller.signal.aborted ||
            (err instanceof DOMException && err.name === 'AbortError');
          const msg = err instanceof Error ? err.message : 'Upload failed';
          setUploadQueue((prev) =>
            prev.map((q) =>
              q.localId === item.localId
                ? {
                    ...q,
                    status: aborted ? 'cancelled' : 'error',
                    error: aborted ? 'Cancelled' : msg,
                  }
                : q
            )
          );
          if (!aborted) {
            showToast(`${item.file.name}: ${msg}`, 'error');
          }
        }
      }

      if (successCount > 0) {
        showToast(
          successCount === 1
            ? 'File uploaded to Cloud Storage'
            : `${successCount} files uploaded`
        );
      }
    },
    [
      currentUser,
      onOpenLogin,
      section,
      currentFolderId,
      uploadVisibility,
      uploadExpiration,
      uploadPassword,
      authToken,
      showToast,
    ]
  );

  // Paste image / file from clipboard
  useEffect(() => {
    if (!currentUser) return;
    const onPaste = (e: ClipboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        return;
      }
      const items = e.clipboardData?.files;
      if (items && items.length > 0) {
        e.preventDefault();
        void enqueueFilesForUpload(Array.from(items));
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [currentUser, enqueueFilesForUpload]);

  const breadcrumbs = useMemo(() => {
    const chain: CloudFolderItem[] = [];
    let cursor = currentFolderId;
    const seen = new Set<string>();
    while (cursor && !seen.has(cursor)) {
      seen.add(cursor);
      const fld = folders.find((f) => f.id === cursor);
      if (!fld) break;
      chain.unshift(fld);
      cursor = fld.parentId;
    }
    return chain;
  }, [folders, currentFolderId]);

  const folderMap = useMemo(() => {
    const m = new Map<string, CloudFolderItem>();
    for (const f of folders) m.set(f.id, f);
    return m;
  }, [folders]);

  const { visibleFolders, visibleFiles } = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const matchText = (name: string, tags?: string[], notes?: string) => {
      if (!q) return true;
      if (name.toLowerCase().includes(q)) return true;
      if (notes && notes.toLowerCase().includes(q)) return true;
      if (tags && tags.some((t) => t.toLowerCase().includes(q))) return true;
      return false;
    };

    let filteredFolders: CloudFolderItem[] = [];
    if (section === 'trash') {
      filteredFolders = folders.filter((fld) => Boolean(fld.trashed) && matchText(fld.name));
    } else if (section === 'starred') {
      filteredFolders = folders.filter(
        (fld) => !fld.trashed && Boolean(fld.starred) && matchText(fld.name)
      );
    } else if (section === 'all' && !q && categoryFilter === 'all') {
      filteredFolders = folders.filter(
        (fld) => !fld.trashed && (fld.parentId ?? null) === currentFolderId
      );
    } else if (section === 'all' && q) {
      filteredFolders = folders.filter((fld) => !fld.trashed && matchText(fld.name));
    }

    let filteredFiles = files.filter((f) => {
      if (section === 'trash') {
        if (!f.trashed) return false;
      } else {
        if (f.trashed) return false;
        if (section === 'starred' && !f.starred) return false;
        if (section === 'shared' && f.visibility === 'private') return false;
        if (section === 'all' && !q && categoryFilter === 'all') {
          if ((f.folderId ?? null) !== currentFolderId) return false;
        }
      }
      if (categoryFilter !== 'all' && f.category !== categoryFilter) return false;
      return matchText(f.name, f.tags, f.notes);
    });

    filteredFiles = [...filteredFiles].sort((a, b) => {
      if (sortMode === 'largest') return b.sizeBytes - a.sizeBytes;
      if (sortMode === 'name') return a.name.localeCompare(b.name);
      if (sortMode === 'downloads') return (b.downloads || 0) - (a.downloads || 0);
      return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
    });

    return { visibleFolders: filteredFolders, visibleFiles: filteredFiles };
  }, [folders, files, section, currentFolderId, searchQuery, categoryFilter, sortMode]);

  const openInspector = async (file: CloudFileItem) => {
    setInspectedFile(file);
    setInspectorTab('preview');
    setEditName(file.name);
    setEditVisibility(file.visibility);
    setEditExpiration(file.expirationOption);
    setEditPasswordDraft('');
    setEditTagsInput((file.tags || []).join(', '));
    setEditNotes(file.notes || '');
    setInspectorText('');
    setInspectorTextOriginal('');
    setInspectorTextTruncated(false);

    try {
      const detail = await api.getCloudFile(file.id, authToken);
      setInspectedFile(detail.file);
      setInspectorDlToken(detail.dlToken);
      if (detail.file.isTextEditable) {
        setInspectorLoadingText(true);
        try {
          const textRes = await api.getCloudFileText(file.id, detail.dlToken, authToken);
          setInspectorText(textRes.content);
          setInspectorTextOriginal(textRes.content);
          setInspectorTextTruncated(textRes.truncated);
        } finally {
          setInspectorLoadingText(false);
        }
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to open file preview', 'error');
    }
  };

  const handleSaveInspectorMetadata = async () => {
    if (!inspectedFile) return;
    setIsSavingInspector(true);
    try {
      const tags = editTagsInput
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean);
      const payload: Parameters<typeof api.updateCloudFile>[1] = {
        name: editName.trim() || inspectedFile.name,
        visibility: editVisibility,
        expirationOption: editExpiration,
        tags,
        notes: editNotes,
      };
      if (editPasswordDraft.trim()) {
        payload.password = editPasswordDraft.trim();
      }
      if (
        inspectedFile.isTextEditable &&
        !inspectorTextTruncated &&
        inspectorText !== inspectorTextOriginal
      ) {
        payload.content = inspectorText;
      }
      const res = await api.updateCloudFile(inspectedFile.id, payload, authToken);
      setFiles((prev) => prev.map((f) => (f.id === res.file.id ? res.file : f)));
      setInspectedFile(res.file);
      setQuota(res.quota);
      setInspectorTextOriginal(inspectorText);
      setEditPasswordDraft('');
      showToast('File updated');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update file', 'error');
    } finally {
      setIsSavingInspector(false);
    }
  };

  const handleClearFilePassword = async () => {
    if (!inspectedFile) return;
    setIsSavingInspector(true);
    try {
      const res = await api.updateCloudFile(inspectedFile.id, { password: '' }, authToken);
      setFiles((prev) => prev.map((f) => (f.id === res.file.id ? res.file : f)));
      setInspectedFile(res.file);
      setQuota(res.quota);
      showToast('Password protection removed');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not remove password', 'error');
    } finally {
      setIsSavingInspector(false);
    }
  };

  const handleToggleStarFile = async (file: CloudFileItem) => {
    try {
      const res = await api.updateCloudFile(file.id, { starred: !file.starred }, authToken);
      setFiles((prev) => prev.map((f) => (f.id === res.file.id ? res.file : f)));
      if (inspectedFile?.id === file.id) setInspectedFile(res.file);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update star', 'error');
    }
  };

  const handleCreateFolder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFolderName.trim()) return;
    setIsCreatingFolder(true);
    try {
      const res = await api.createCloudFolder(
        {
          name: newFolderName.trim(),
          parentId: section === 'all' ? currentFolderId : null,
          color: newFolderColor,
        },
        authToken
      );
      setFolders((prev) => [...prev, res.folder]);
      setQuota(res.quota);
      setNewFolderOpen(false);
      setNewFolderName('');
      showToast(`Folder "${res.folder.name}" created`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not create folder', 'error');
    } finally {
      setIsCreatingFolder(false);
    }
  };

  const handleCreateTextFile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTextName.trim()) return;
    setIsCreatingText(true);
    try {
      const res = await api.createCloudTextFile(
        {
          name: newTextName.trim(),
          content: newTextContent,
          folderId: section === 'all' ? currentFolderId : null,
          visibility: newTextVis,
          expirationOption: newTextExp,
          password: newTextPassword.trim() || undefined,
        },
        authToken
      );
      setFiles((prev) => [res.file, ...prev]);
      setQuota(res.quota);
      setNewTextOpen(false);
      setNewTextName('notes.txt');
      setNewTextContent('');
      setNewTextPassword('');
      showToast(`Created "${res.file.name}"`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not create text file', 'error');
    } finally {
      setIsCreatingText(false);
    }
  };

  const handleTrashOrDeleteFile = async (file: CloudFileItem, permanent: boolean) => {
    try {
      const res = await api.deleteCloudFile(file.id, permanent, authToken);
      if (permanent) {
        setFiles((prev) => prev.filter((f) => f.id !== file.id));
        if (inspectedFile?.id === file.id) setInspectedFile(null);
      } else {
        setFiles((prev) =>
          prev.map((f) =>
            f.id === file.id ? { ...f, trashed: true, trashedAt: new Date().toISOString() } : f
          )
        );
      }
      setQuota(res.quota);
      showToast(permanent ? 'File permanently deleted' : 'Moved to Trash');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Action failed', 'error');
    }
  };

  const handleRestoreFile = async (file: CloudFileItem) => {
    try {
      const res = await api.updateCloudFile(file.id, { trashed: false }, authToken);
      setFiles((prev) => prev.map((f) => (f.id === res.file.id ? res.file : f)));
      setQuota(res.quota);
      showToast(`Restored "${file.name}"`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not restore file', 'error');
    }
  };

  const handleDuplicateFile = async (file: CloudFileItem) => {
    try {
      const res = await api.duplicateCloudFile(file.id, authToken);
      setFiles((prev) => [res.file, ...prev]);
      setQuota(res.quota);
      showToast(`Duplicated "${file.name}"`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Duplicate failed', 'error');
    }
  };

  const handleSendToPaste = async (file: CloudFileItem) => {
    try {
      const res = await api.cloudFileToPaste(
        file.id,
        { visibility: file.visibility === 'public' ? 'public' : 'unlisted' },
        authToken
      );
      showToast('Published to Pastes');
      onOpenPaste(res.paste.id);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not export as paste', 'error');
    }
  };

  const handleEmptyTrash = async () => {
    try {
      const res = await api.emptyCloudTrash(authToken);
      setFiles((prev) => prev.filter((f) => !f.trashed));
      setFolders((prev) => prev.filter((fld) => !fld.trashed));
      setQuota(res.quota);
      setSelectedFileIds(new Set());
      setSelectedFolderIds(new Set());
      showToast(
        res.removedFiles > 0
          ? `Trash emptied (${formatBytes(res.reclaimedBytes)} freed)`
          : 'Trash is already empty'
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to empty trash', 'error');
    }
  };

  const handleBulkAction = async (
    action: Parameters<typeof api.bulkCloudAction>[0]['action'],
    targetFolderId?: string | null
  ) => {
    const fileIds = Array.from(selectedFileIds);
    const folderIds = Array.from(selectedFolderIds);
    if (fileIds.length === 0 && folderIds.length === 0) return;
    try {
      const res = await api.bulkCloudAction(
        { fileIds, folderIds, action, targetFolderId },
        authToken
      );
      setSelectedFileIds(new Set());
      setSelectedFolderIds(new Set());
      setMoveModalOpen(false);
      setQuota(res.quota);
      await loadDrive();
      showToast(`Updated ${res.affectedCount} item${res.affectedCount === 1 ? '' : 's'}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Bulk action failed', 'error');
    }
  };

  // Signed-out standalone screen
  if (!currentUser) {
    return (
      <div className="min-h-dvh bg-[#050506] flex flex-col">
        <header className="sticky top-0 z-30 h-14 border-b border-[#19191c] bg-[#070709]/95 backdrop-blur">
          <div className="mx-auto max-w-6xl h-full px-4 sm:px-6 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={onBack}
                className="min-h-[38px] rounded border border-[#242428] bg-[#101012] hover:bg-[#19191c] px-3 text-xs font-medium text-[#d4d4d8] hover:text-white cursor-pointer inline-flex items-center gap-1.5 transition-colors"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Back</span>
              </button>
              <span className="text-[#333338]" aria-hidden="true">|</span>
              <div className="flex items-center gap-2 text-sm font-semibold text-white">
                <HardDrive className="h-4 w-4 text-[#00aaff]" />
                <span>WDNC Cloud</span>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onOpenLogin('login')}
                className="min-h-[36px] rounded border border-[#2c2c30] bg-[#111114] hover:bg-[#1a1a1f] px-3.5 text-xs font-medium text-white cursor-pointer"
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => onOpenLogin('register')}
                className="min-h-[36px] rounded bg-[#00aaff] hover:bg-[#0284c7] px-3.5 text-xs font-semibold text-black cursor-pointer"
              >
                Create Free Account
              </button>
            </div>
          </div>
        </header>

        <div className="flex-1 flex items-center justify-center px-4 py-10 sm:px-6">
          <div className="w-full max-w-4xl rounded-lg border border-[#1f1f23] bg-[#0a0a0c] p-6 sm:p-10">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-6">
              <div className="space-y-3 max-w-xl">
                <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#00aaff]">
                  <HardDrive className="h-4 w-4" />
                  <span>WDNC Cloud Drive · 100 MB Free Per Account</span>
                </div>
                <h1 className="text-2xl font-bold tracking-tight text-white">
                  Private Cloud Storage &amp; Encrypted File Vault
                </h1>
                <p className="text-xs sm:text-sm text-[#a3a3a3] leading-relaxed">
                  Every free WDNC account includes <strong className="text-white tabular-nums">100 MB</strong> of
                  persistent cloud storage with nested folders, chunked uploads, SHA-256 checksums,
                  password-protected share links, burn-after-download timers, and live code editing.
                </p>
                <div className="pt-2 flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => onOpenLogin('register')}
                    className="min-h-[40px] rounded bg-[#00aaff] hover:bg-[#0284c7] px-5 text-xs font-semibold text-black cursor-pointer transition-colors"
                  >
                    Create Free Account (100 MB)
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenLogin('login')}
                    className="min-h-[40px] rounded border border-[#333333] bg-[#141414] hover:bg-[#1f1f1f] px-5 text-xs font-medium text-white cursor-pointer transition-colors"
                  >
                    Sign In
                  </button>
                </div>
              </div>
              <div className="rounded border border-[#1f1f1f] bg-[#111113] p-4 sm:w-64 shrink-0 space-y-2.5 text-xs">
                <div className="flex items-center justify-between text-[#888888]">
                  <span>Free Quota</span>
                  <span className="font-semibold text-white tabular-nums">100 MB</span>
                </div>
                <div className="flex items-center justify-between text-[#888888]">
                  <span>VIP / Criminal</span>
                  <span className="text-[#c084fc] tabular-nums">500 MB / 1 GB</span>
                </div>
                <div className="flex items-center justify-between text-[#888888]">
                  <span>Rich / Elite</span>
                  <span className="text-[#fbbf24] tabular-nums">2.5 GB / 5 GB</span>
                </div>
                <div className="h-1.5 rounded-full bg-[#1e1e1e] overflow-hidden">
                  <div className="h-full w-1/3 bg-[#00aaff]" />
                </div>
                <p className="text-[11px] text-[#777777] leading-snug">
                  Supports images, video, audio, PDFs, archives, and live text/code previews.
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const usedPct = quota && quota.quotaBytes > 0
    ? Math.min(100, (quota.usedBytes / quota.quotaBytes) * 100)
    : 0;
  const isNearQuota = usedPct >= 85;
  const totalSelected = selectedFileIds.size + selectedFolderIds.size;

  const pctFor = (bytes: number) =>
    quota && quota.quotaBytes > 0 ? Math.min(100, (bytes / quota.quotaBytes) * 100) : 0;

  return (
    <div
      className="relative min-h-dvh bg-[#050506] text-[#d4d4d8]"
      onDragEnter={(e) => {
        if (!e.dataTransfer.types.includes('Files')) return;
        e.preventDefault();
        dragDepthRef.current += 1;
        setIsDraggingOver(true);
      }}
      onDragOver={(e) => {
        if (!e.dataTransfer.types.includes('Files')) return;
        e.preventDefault();
      }}
      onDragLeave={(e) => {
        if (!e.dataTransfer.types.includes('Files')) return;
        e.preventDefault();
        dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
        if (dragDepthRef.current === 0) setIsDraggingOver(false);
      }}
      onDrop={(e) => {
        if (!e.dataTransfer.files?.length) return;
        e.preventDefault();
        dragDepthRef.current = 0;
        setIsDraggingOver(false);
        void enqueueFilesForUpload(Array.from(e.dataTransfer.files));
      }}
    >
      {/* Hidden multi-file picker */}
      <input
        ref={fileInputRef}
        type="file"
        multiple
        className="hidden"
        onChange={(e) => {
          const picked = e.target.files ? Array.from(e.target.files) : [];
          e.target.value = '';
          if (picked.length > 0) void enqueueFilesForUpload(picked);
        }}
      />

      {/* Full-viewport Dropzone Overlay */}
      {isDraggingOver && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-6 pointer-events-none">
          <div className="rounded-lg border-2 border-dashed border-[#00aaff] bg-[#0c0c0c] px-10 py-12 text-center max-w-md">
            <Upload className="h-10 w-10 text-[#00aaff] mx-auto mb-3" />
            <p className="text-base font-semibold text-white">Drop files to upload</p>
            <p className="mt-1 text-xs text-[#999999]">
              Uploading to{' '}
              <span className="text-white font-medium">
                {currentFolderId ? folderMap.get(currentFolderId)?.name || 'Folder' : 'Cloud Root'}
              </span>{' '}
              ({uploadVisibility})
            </p>
          </div>
        </div>
      )}

      {/* Standalone Cloud App Bar (No WDNC site header/footer) */}
      <header className="sticky top-0 z-30 h-14 border-b border-[#19191d] bg-[#070709]/95 backdrop-blur">
        <div className="mx-auto max-w-6xl h-full px-3 sm:px-6 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={onBack}
              className="min-h-[38px] rounded border border-[#242428] bg-[#101012] hover:bg-[#19191d] px-2.5 sm:px-3 text-xs font-medium text-[#d4d4d8] hover:text-white cursor-pointer inline-flex items-center gap-1.5 shrink-0 transition-colors"
              title="Back to main site"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Back</span>
            </button>

            <button
              type="button"
              onClick={() => setDrawerOpen((v) => !v)}
              aria-label="Open Cloud navigation menu"
              aria-expanded={drawerOpen}
              className="h-[38px] w-[38px] rounded border border-[#242428] bg-[#101012] hover:bg-[#19191d] flex items-center justify-center text-[#d4d4d8] hover:text-white cursor-pointer shrink-0 transition-colors"
              title="Drive Menu"
            >
              <Menu className="h-4 w-4" />
            </button>

            <div className="flex items-center gap-2 min-w-0 pl-1">
              <HardDrive className="h-4 w-4 text-[#00aaff] shrink-0" />
              <span className="text-sm font-semibold text-white truncate">WDNC Cloud</span>
              {quota && (
                <span className="hidden md:inline text-xs text-[#71717a] tabular-nums whitespace-nowrap">
                  · {formatBytes(quota.usedBytes)} / {formatBytes(quota.quotaBytes)}
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowUploadSettingsModal(true)}
              className="hidden sm:inline-flex min-h-[36px] rounded border border-[#242428] bg-[#0e0e11] hover:bg-[#17171c] px-2.5 text-xs text-[#a1a1aa] hover:text-white cursor-pointer items-center gap-1.5 whitespace-nowrap"
              title="Upload privacy, password, and expiration defaults"
            >
              <Lock className="h-3.5 w-3.5 text-[#00aaff]" />
              <span className="capitalize">{uploadVisibility}</span>
              {uploadPassword ? <span>· Locked</span> : null}
            </button>

            <button
              type="button"
              onClick={() => setNewFolderOpen(true)}
              className="hidden md:inline-flex min-h-[36px] rounded border border-[#242428] bg-[#0e0e11] hover:bg-[#17171c] px-3 text-xs font-medium text-white cursor-pointer items-center gap-1.5 whitespace-nowrap"
            >
              <FolderPlus className="h-3.5 w-3.5" />
              <span>New Folder</span>
            </button>

            <button
              type="button"
              onClick={() => setNewTextOpen(true)}
              className="hidden md:inline-flex min-h-[36px] rounded border border-[#242428] bg-[#0e0e11] hover:bg-[#17171c] px-3 text-xs font-medium text-white cursor-pointer items-center gap-1.5 whitespace-nowrap"
            >
              <FilePlus2 className="h-3.5 w-3.5" />
              <span>New Text</span>
            </button>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="min-h-[36px] rounded bg-[#00aaff] hover:bg-[#0284c7] px-3 sm:px-3.5 text-xs font-semibold text-black cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Upload className="h-3.5 w-3.5" />
              <span>Upload</span>
            </button>
          </div>
        </div>
      </header>

      {/* Hamburger Slide-Over Drawer */}
      {drawerOpen && (
        <div
          className="fixed inset-0 z-50 flex"
          role="dialog"
          aria-modal="true"
          aria-label="Cloud Drive navigation"
        >
          <div
            className="fixed inset-0 bg-black/75 backdrop-blur-[1px]"
            onClick={() => setDrawerOpen(false)}
          />
          <aside className="relative z-10 w-[290px] max-w-[85vw] h-full border-r border-[#1c1c20] bg-[#08080a] flex flex-col shadow-2xl overflow-y-auto">
            <div className="h-14 px-4 border-b border-[#19191d] flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2">
                <HardDrive className="h-4 w-4 text-[#00aaff]" />
                <span className="text-sm font-semibold text-white">Drive Menu</span>
              </div>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label="Close drive menu"
                className="h-8 w-8 rounded flex items-center justify-center text-[#888888] hover:text-white hover:bg-[#161619] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-3 space-y-5 flex-1">
              {/* Quick Create Buttons (helpful on mobile/tablet where top bar hides them) */}
              <div className="grid grid-cols-2 gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setDrawerOpen(false);
                    setNewFolderOpen(true);
                  }}
                  className="min-h-[38px] rounded border border-[#242428] bg-[#101014] hover:bg-[#18181d] px-2.5 font-medium text-white cursor-pointer inline-flex items-center justify-center gap-1.5"
                >
                  <FolderPlus className="h-3.5 w-3.5 text-[#00aaff]" />
                  <span>New Folder</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDrawerOpen(false);
                    setNewTextOpen(true);
                  }}
                  className="min-h-[38px] rounded border border-[#242428] bg-[#101014] hover:bg-[#18181d] px-2.5 font-medium text-white cursor-pointer inline-flex items-center justify-center gap-1.5"
                >
                  <FilePlus2 className="h-3.5 w-3.5 text-[#34d399]" />
                  <span>New Text</span>
                </button>
              </div>

              {/* Navigation Sections */}
              <div className="space-y-0.5 text-xs">
                <p className="px-2 pb-1 text-[11px] font-medium text-[#71717a]">Views</p>
                {(
                  [
                    { id: 'all', label: 'My Drive', icon: HardDrive },
                    { id: 'recent', label: 'Recent', icon: RefreshCw },
                    { id: 'starred', label: 'Starred', icon: Star },
                    { id: 'shared', label: 'Shared Links', icon: Globe },
                    { id: 'trash', label: 'Trash', icon: Trash2 },
                  ] as const
                ).map((item) => {
                  const Icon = item.icon;
                  const active = section === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setSection(item.id);
                        setSelectedFileIds(new Set());
                        setSelectedFolderIds(new Set());
                        if (item.id !== 'all') setCurrentFolderId(null);
                        setDrawerOpen(false);
                      }}
                      className={`w-full min-h-[38px] rounded px-2.5 flex items-center justify-between cursor-pointer transition-colors ${
                        active
                          ? 'bg-[#16161b] text-white font-semibold'
                          : 'text-[#999999] hover:text-white hover:bg-[#121216]'
                      }`}
                    >
                      <span className="flex items-center gap-2.5">
                        <Icon className={`h-3.5 w-3.5 ${active ? 'text-[#00aaff]' : ''}`} />
                        <span>{item.label}</span>
                      </span>
                      {item.id === 'trash' && quota && quota.trashedBytes > 0 && (
                        <span className="text-[11px] text-[#777777] tabular-nums">
                          {formatBytes(quota.trashedBytes)}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Root Folders Quick Jump */}
              {folders.some((f) => !f.trashed && f.parentId === null) && (
                <div className="space-y-0.5 text-xs">
                  <p className="px-2 pb-1 text-[11px] font-medium text-[#71717a]">Folders</p>
                  <div className="max-h-40 overflow-y-auto space-y-0.5">
                    {folders
                      .filter((f) => !f.trashed && f.parentId === null)
                      .slice(0, 12)
                      .map((fld) => (
                        <button
                          key={fld.id}
                          type="button"
                          onClick={() => {
                            setSection('all');
                            setCurrentFolderId(fld.id);
                            setDrawerOpen(false);
                          }}
                          className={`w-full min-h-[34px] rounded px-2.5 flex items-center gap-2 cursor-pointer transition-colors ${
                            section === 'all' && currentFolderId === fld.id
                              ? 'bg-[#16161b] text-white font-medium'
                              : 'text-[#999999] hover:text-white hover:bg-[#121216]'
                          }`}
                        >
                          <Folder
                            className="h-3.5 w-3.5 shrink-0"
                            style={{ color: fld.color || '#38bdf8' }}
                          />
                          <span className="truncate">{fld.name}</span>
                        </button>
                      ))}
                  </div>
                </div>
              )}

              {/* Upload Defaults Trigger */}
              <button
                type="button"
                onClick={() => {
                  setDrawerOpen(false);
                  setShowUploadSettingsModal(true);
                }}
                className="w-full min-h-[38px] rounded border border-[#1e1e23] bg-[#0e0e12] hover:bg-[#15151a] px-3 flex items-center justify-between text-xs text-[#cccccc] cursor-pointer"
              >
                <span className="flex items-center gap-2">
                  <Lock className="h-3.5 w-3.5 text-[#00aaff]" />
                  <span>Upload Defaults</span>
                </span>
                <span className="text-[11px] text-[#888888] capitalize">
                  {uploadVisibility}
                </span>
              </button>

              {/* Storage Quota Breakdown */}
              {quota && (
                <div className="rounded border border-[#1c1c21] bg-[#0c0c0f] p-3.5 space-y-3">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-white">Storage Quota</span>
                    <span
                      className={`text-[11px] font-medium tabular-nums ${
                        isNearQuota ? 'text-[#f59e0b]' : 'text-[#00aaff]'
                      }`}
                    >
                      {usedPct.toFixed(1)}%
                    </span>
                  </div>

                  <div className="h-2 w-full rounded-full bg-[#19191d] overflow-hidden flex">
                    <div style={{ width: `${pctFor(quota.breakdown.images)}%` }} className="bg-[#38bdf8]" />
                    <div style={{ width: `${pctFor(quota.breakdown.media)}%` }} className="bg-[#a78bfa]" />
                    <div style={{ width: `${pctFor(quota.breakdown.documents)}%` }} className="bg-[#34d399]" />
                    <div style={{ width: `${pctFor(quota.breakdown.archives)}%` }} className="bg-[#fbbf24]" />
                    <div style={{ width: `${pctFor(quota.breakdown.other)}%` }} className="bg-[#71717a]" />
                    <div style={{ width: `${pctFor(quota.breakdown.trash)}%` }} className="bg-[#525252]" />
                  </div>

                  <div className="text-[11px] text-[#999999] flex items-center justify-between tabular-nums">
                    <span>{formatBytes(quota.usedBytes)} used</span>
                    <span>{formatBytes(quota.quotaBytes)} total</span>
                  </div>

                  <div className="pt-2 border-t border-[#18181c] space-y-1.5 text-[11px]">
                    <div className="flex items-center justify-between">
                      <span className="flex items-center gap-1.5 text-[#999999]">
                        <span className="h-2 w-2 rounded-full bg-[#38bdf8]" /> Images
                      </span>
                      <span className="text-[#cccccc] tabular-nums">{formatBytes(quota.breakdown.images)}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="flex items-center gap-1.5 text-[#999999]">
                        <span className="h-2 w-2 rounded-full bg-[#a78bfa]" /> Audio &amp; Video
                      </span>
                      <span className="text-[#cccccc] tabular-nums">{formatBytes(quota.breakdown.media)}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="flex items-center gap-1.5 text-[#999999]">
                        <span className="h-2 w-2 rounded-full bg-[#34d399]" /> Docs &amp; Code
                      </span>
                      <span className="text-[#cccccc] tabular-nums">{formatBytes(quota.breakdown.documents)}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="flex items-center gap-1.5 text-[#999999]">
                        <span className="h-2 w-2 rounded-full bg-[#fbbf24]" /> Archives
                      </span>
                      <span className="text-[#cccccc] tabular-nums">{formatBytes(quota.breakdown.archives)}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="flex items-center gap-1.5 text-[#999999]">
                        <span className="h-2 w-2 rounded-full bg-[#71717a]" /> Other
                      </span>
                      <span className="text-[#cccccc] tabular-nums">{formatBytes(quota.breakdown.other)}</span>
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="p-3 border-t border-[#19191d] shrink-0 space-y-2">
              <div className="flex items-center justify-between text-[11px] text-[#71717a] px-1">
                <span>Signed in as</span>
                <span className="text-white font-medium">{currentUser.username}</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setDrawerOpen(false);
                  onBack();
                }}
                className="w-full min-h-[38px] rounded border border-[#242428] bg-[#111115] hover:bg-[#19191f] px-3 text-xs font-medium text-[#d4d4d8] hover:text-white cursor-pointer inline-flex items-center justify-center gap-2"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Back to WDNC Site</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Standalone Workspace (clean single-column without fixed sidebar or site chrome) */}
      <div className="mx-auto max-w-6xl px-4 py-5 sm:px-6 space-y-3">
        <section className="space-y-3 min-w-0">
          {/* Breadcrumbs + View / Filter Toolbar */}
          <div className="rounded border border-[#1c1c20] bg-[#0a0a0c] p-3 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1 text-xs min-w-0">
                <button
                  type="button"
                  onClick={() => {
                    setSection('all');
                    setCurrentFolderId(null);
                  }}
                  className={`px-1.5 py-0.5 rounded hover:bg-[#171717] cursor-pointer ${
                    section === 'all' && !currentFolderId
                      ? 'text-white font-semibold'
                      : 'text-[#888888]'
                  }`}
                >
                  {section === 'all'
                    ? 'My Drive'
                    : section === 'recent'
                      ? 'Recent Files'
                      : section === 'starred'
                        ? 'Starred'
                        : section === 'shared'
                          ? 'Shared Links'
                          : 'Trash'}
                </button>
                {section === 'all' &&
                  breadcrumbs.map((crumb) => (
                    <React.Fragment key={crumb.id}>
                      <ChevronRight className="h-3.5 w-3.5 text-[#555555]" />
                      <button
                        type="button"
                        onClick={() => setCurrentFolderId(crumb.id)}
                        className={`px-1.5 py-0.5 rounded hover:bg-[#171717] cursor-pointer truncate max-w-[160px] ${
                          currentFolderId === crumb.id
                            ? 'text-white font-semibold'
                            : 'text-[#888888]'
                        }`}
                      >
                        {crumb.name}
                      </button>
                    </React.Fragment>
                  ))}
              </div>

              <div className="flex items-center gap-1.5">
                {section === 'trash' && (visibleFiles.length > 0 || visibleFolders.length > 0) && (
                  <button
                    type="button"
                    onClick={() => void handleEmptyTrash()}
                    className="min-h-[30px] rounded border border-[#5c1a1a] bg-[#1a0a0a] hover:bg-[#2a0f0f] px-2.5 text-[11px] font-medium text-[#fca5a5] cursor-pointer whitespace-nowrap"
                  >
                    Empty Trash
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => void loadDrive()}
                  className="h-8 w-8 rounded border border-[#242424] bg-[#111111] hover:bg-[#1a1a1a] flex items-center justify-center text-[#999999] hover:text-white cursor-pointer"
                  title="Refresh"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`} />
                </button>

                <div className="inline-flex rounded border border-[#242424] bg-[#111111] p-0.5">
                  <button
                    type="button"
                    onClick={() => setViewLayout('list')}
                    className={`h-7 w-7 rounded flex items-center justify-center cursor-pointer ${
                      viewLayout === 'list' ? 'bg-[#222222] text-white' : 'text-[#777777]'
                    }`}
                    title="List view"
                  >
                    <List className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewLayout('grid')}
                    className={`h-7 w-7 rounded flex items-center justify-center cursor-pointer ${
                      viewLayout === 'grid' ? 'bg-[#222222] text-white' : 'text-[#777777]'
                    }`}
                    title="Grid view"
                  >
                    <LayoutGrid className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <div className="relative flex-1">
                <Search className="h-3.5 w-3.5 text-[#666666] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search files, tags, or notes..."
                  className="w-full h-9 rounded border border-[#242424] bg-[#111111] pl-8 pr-3 text-xs text-white placeholder-[#666666] focus:border-[#00aaff] focus:outline-none"
                />
              </div>

              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value as 'all' | CloudFileCategory)}
                className="h-9 rounded border border-[#242424] bg-[#111111] px-2.5 text-xs text-[#cccccc] focus:border-[#00aaff] focus:outline-none"
              >
                <option value="all">All Types</option>
                <option value="image">Images</option>
                <option value="code">Code</option>
                <option value="document">Documents</option>
                <option value="video">Video</option>
                <option value="audio">Audio</option>
                <option value="archive">Archives</option>
                <option value="other">Other</option>
              </select>

              <select
                value={sortMode}
                onChange={(e) => setSortMode(e.target.value as SortMode)}
                className="h-9 rounded border border-[#242424] bg-[#111111] px-2.5 text-xs text-[#cccccc] focus:border-[#00aaff] focus:outline-none"
              >
                <option value="newest">Newest Updated</option>
                <option value="largest">Largest First</option>
                <option value="name">Name (A–Z)</option>
                <option value="downloads">Most Downloaded</option>
              </select>
            </div>
          </div>

          {/* Bulk Action Bar */}
          {totalSelected > 0 && (
            <div className="rounded border border-[#00aaff]/40 bg-[#08151d] px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-medium text-white tabular-nums">
                {totalSelected} selected
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                {section !== 'trash' ? (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setMoveTargetFolderId(currentFolderId);
                        setMoveModalOpen(true);
                      }}
                      className="rounded border border-[#2d3748] bg-[#111111] hover:bg-[#1a1a1a] px-2.5 py-1 text-[11px] text-white cursor-pointer inline-flex items-center gap-1"
                    >
                      <FolderInput className="h-3 w-3" /> Move
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleBulkAction('star')}
                      className="rounded border border-[#2d3748] bg-[#111111] hover:bg-[#1a1a1a] px-2.5 py-1 text-[11px] text-white cursor-pointer"
                    >
                      Star
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleBulkAction('visibility-private')}
                      className="rounded border border-[#2d3748] bg-[#111111] hover:bg-[#1a1a1a] px-2.5 py-1 text-[11px] text-white cursor-pointer"
                    >
                      Make Private
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleBulkAction('trash')}
                      className="rounded border border-[#5c1a1a] bg-[#1a0a0a] hover:bg-[#2a0f0f] px-2.5 py-1 text-[11px] text-[#fca5a5] cursor-pointer"
                    >
                      Move to Trash
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => void handleBulkAction('restore')}
                      className="rounded border border-[#22c55e]/40 bg-[#0d1f12] hover:bg-[#132d1a] px-2.5 py-1 text-[11px] text-[#86efac] cursor-pointer"
                    >
                      Restore
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleBulkAction('delete-permanent')}
                      className="rounded border border-[#5c1a1a] bg-[#1a0a0a] hover:bg-[#2a0f0f] px-2.5 py-1 text-[11px] text-[#fca5a5] cursor-pointer"
                    >
                      Delete Forever
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setSelectedFileIds(new Set());
                    setSelectedFolderIds(new Set());
                  }}
                  className="px-2 py-1 text-[11px] text-[#999999] hover:text-white cursor-pointer"
                >
                  Clear
                </button>
              </div>
            </div>
          )}

          {loadError && (
            <div className="rounded border border-[#5c1a1a] bg-[#1a0a0a] px-3.5 py-2.5 text-xs text-[#fca5a5]">
              {loadError}
            </div>
          )}

          {/* Empty State / Drop Cue */}
          {!isLoading && visibleFolders.length === 0 && visibleFiles.length === 0 ? (
            <div className="rounded border border-dashed border-[#242424] bg-[#0a0a0a] px-6 py-14 text-center">
              <HardDrive className="h-8 w-8 text-[#555555] mx-auto mb-3" />
              <p className="text-sm font-medium text-white">
                {section === 'trash'
                  ? 'Trash is empty'
                  : searchQuery
                    ? 'No matching files or folders'
                    : 'This folder is empty'}
              </p>
              <p className="mt-1 text-xs text-[#777777] max-w-md mx-auto">
                {section === 'trash'
                  ? 'Deleted files stay here until you permanently remove them or empty Trash.'
                  : 'Drag & drop files anywhere here, paste an image from your clipboard, or create a text/code file directly.'}
              </p>
              {section !== 'trash' && (
                <div className="mt-4 flex flex-wrap justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="rounded bg-[#00aaff] hover:bg-[#0284c7] px-4 py-2 text-xs font-semibold text-black cursor-pointer"
                  >
                    Upload Files
                  </button>
                  <button
                    type="button"
                    onClick={() => setNewTextOpen(true)}
                    className="rounded border border-[#2a2a2a] bg-[#141414] hover:bg-[#1e1e1e] px-4 py-2 text-xs font-medium text-white cursor-pointer"
                  >
                    New Text File
                  </button>
                </div>
              )}
            </div>
          ) : viewLayout === 'list' ? (
            <div className="rounded border border-[#1c1c1c] bg-[#0a0a0a] overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-[#1c1c1c] text-[#777777] text-[11px] uppercase tracking-wider">
                    <th className="w-9 px-3 py-2.5">
                      <input
                        type="checkbox"
                        aria-label="Select all"
                        checked={
                          visibleFiles.length + visibleFolders.length > 0 &&
                          selectedFileIds.size === visibleFiles.length &&
                          selectedFolderIds.size === visibleFolders.length
                        }
                        onChange={(e) => {
                          if (e.target.checked) {
                            setSelectedFileIds(new Set(visibleFiles.map((f) => f.id)));
                            setSelectedFolderIds(new Set(visibleFolders.map((f) => f.id)));
                          } else {
                            setSelectedFileIds(new Set());
                            setSelectedFolderIds(new Set());
                          }
                        }}
                        className="accent-[#00aaff] cursor-pointer"
                      />
                    </th>
                    <th className="px-3 py-2.5 font-medium">Name</th>
                    <th className="px-3 py-2.5 font-medium whitespace-nowrap">Size</th>
                    <th className="px-3 py-2.5 font-medium whitespace-nowrap hidden sm:table-cell">Access</th>
                    <th className="px-3 py-2.5 font-medium whitespace-nowrap hidden md:table-cell">Updated</th>
                    <th className="px-3 py-2.5 font-medium text-right whitespace-nowrap">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#151515]">
                  {visibleFolders.map((folder) => {
                    const checked = selectedFolderIds.has(folder.id);
                    return (
                      <tr key={folder.id} className="hover:bg-[#121212] transition-colors">
                        <td className="px-3 py-2.5">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) => {
                              setSelectedFolderIds((prev) => {
                                const next = new Set(prev);
                                if (e.target.checked) next.add(folder.id);
                                else next.delete(folder.id);
                                return next;
                              });
                            }}
                            className="accent-[#00aaff] cursor-pointer"
                          />
                        </td>
                        <td className="px-3 py-2.5">
                          <button
                            type="button"
                            onClick={() => {
                              if (!folder.trashed) {
                                setSection('all');
                                setCurrentFolderId(folder.id);
                              }
                            }}
                            className="flex items-center gap-2 text-left text-white hover:text-[#00aaff] font-medium cursor-pointer"
                          >
                            <Folder
                              className="h-4 w-4 shrink-0"
                              style={{ color: folder.color || '#38bdf8' }}
                            />
                            <span className="truncate max-w-[240px] sm:max-w-xs">{folder.name}</span>
                          </button>
                        </td>
                        <td className="px-3 py-2.5 text-[#777777] whitespace-nowrap">Folder</td>
                        <td className="px-3 py-2.5 text-[#777777] hidden sm:table-cell">Private</td>
                        <td className="px-3 py-2.5 text-[#777777] whitespace-nowrap hidden md:table-cell tabular-nums">
                          {formatShortDate(folder.updatedAt)}
                        </td>
                        <td className="px-3 py-2.5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            {folder.trashed ? (
                              <button
                                type="button"
                                onClick={async () => {
                                  const res = await api.updateCloudFolder(
                                    folder.id,
                                    { trashed: false },
                                    authToken
                                  );
                                  setFolders((prev) =>
                                    prev.map((x) => (x.id === res.folder.id ? res.folder : x))
                                  );
                                  showToast('Folder restored');
                                }}
                                className="h-7 px-2 rounded text-[11px] text-[#86efac] hover:bg-[#191919] cursor-pointer"
                              >
                                Restore
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={async () => {
                                  await api.deleteCloudFolder(folder.id, false, authToken);
                                  await loadDrive();
                                  showToast('Folder moved to Trash');
                                }}
                                className="h-7 w-7 rounded flex items-center justify-center text-[#777777] hover:text-[#fca5a5] hover:bg-[#191919] cursor-pointer"
                                title="Move folder to Trash"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}

                  {visibleFiles.map((file) => {
                    const checked = selectedFileIds.has(file.id);
                    return (
                      <tr key={file.id} className="hover:bg-[#121212] transition-colors">
                        <td className="px-3 py-2.5">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) => {
                              setSelectedFileIds((prev) => {
                                const next = new Set(prev);
                                if (e.target.checked) next.add(file.id);
                                else next.delete(file.id);
                                return next;
                              });
                            }}
                            className="accent-[#00aaff] cursor-pointer"
                          />
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="flex items-center gap-2 min-w-0">
                            {getCategoryIcon(file.category)}
                            <button
                              type="button"
                              onClick={() => void openInspector(file)}
                              className="text-left font-medium text-white hover:text-[#00aaff] truncate max-w-[200px] sm:max-w-[300px] cursor-pointer"
                            >
                              {file.name}
                            </button>
                            {file.hasPassword && (
                              <span title="Password protected">
                                <KeyRound className="h-3 w-3 text-[#fbbf24] shrink-0" />
                              </span>
                            )}
                            {file.burnAfterDownload && (
                              <span title="Burns after download">
                                <Flame className="h-3 w-3 text-[#f97316] shrink-0" />
                              </span>
                            )}
                            {file.quarantined && (
                              <span title="Quarantined by AutoMod">
                                <ShieldAlert className="h-3.5 w-3.5 text-[#ef4444] shrink-0" />
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-3 py-2.5 text-[#999999] whitespace-nowrap tabular-nums">
                          {formatBytes(file.sizeBytes)}
                        </td>
                        <td className="px-3 py-2.5 text-[#888888] whitespace-nowrap hidden sm:table-cell">
                          <span className="capitalize">{file.visibility}</span>
                          {file.downloads > 0 && (
                            <span className="text-[#666666] tabular-nums"> · {file.downloads} dl</span>
                          )}
                        </td>
                        <td className="px-3 py-2.5 text-[#777777] whitespace-nowrap hidden md:table-cell tabular-nums">
                          {formatShortDate(file.updatedAt)}
                        </td>
                        <td className="px-3 py-2.5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-0.5">
                            <button
                              type="button"
                              onClick={() => void handleToggleStarFile(file)}
                              className={`h-7 w-7 rounded flex items-center justify-center cursor-pointer hover:bg-[#1a1a1a] ${
                                file.starred ? 'text-[#fbbf24]' : 'text-[#666666] hover:text-white'
                              }`}
                              title={file.starred ? 'Unstar' : 'Star'}
                            >
                              <Star className={`h-3.5 w-3.5 ${file.starred ? 'fill-current' : ''}`} />
                            </button>

                            <button
                              type="button"
                              onClick={() => void openInspector(file)}
                              className="h-7 w-7 rounded flex items-center justify-center text-[#888888] hover:text-white hover:bg-[#1a1a1a] cursor-pointer"
                              title="Preview & Inspect"
                            >
                              <Eye className="h-3.5 w-3.5" />
                            </button>

                            {!file.trashed && (
                              <button
                                type="button"
                                onClick={() =>
                                  handleCopyText(
                                    buildCloudShareUrl(file.id),
                                    `share:${file.id}`,
                                    file.visibility === 'private'
                                      ? 'Share URL copied (currently Private — switch visibility to share externally)'
                                      : 'Share link copied'
                                  )
                                }
                                className="h-7 w-7 rounded flex items-center justify-center text-[#888888] hover:text-[#00aaff] hover:bg-[#1a1a1a] cursor-pointer"
                                title="Copy Share URL"
                              >
                                {copiedKey === `share:${file.id}` ? (
                                  <Check className="h-3.5 w-3.5 text-[#22c55e]" />
                                ) : (
                                  <Link2 className="h-3.5 w-3.5" />
                                )}
                              </button>
                            )}

                            <a
                              href={api.buildCloudDownloadUrl(file.id, 'attachment', file.dlToken)}
                              className="h-7 w-7 rounded flex items-center justify-center text-[#888888] hover:text-white hover:bg-[#1a1a1a]"
                              title="Download"
                            >
                              <Download className="h-3.5 w-3.5" />
                            </a>

                            {file.trashed ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() => void handleRestoreFile(file)}
                                  className="h-7 w-7 rounded flex items-center justify-center text-[#86efac] hover:bg-[#1a1a1a] cursor-pointer"
                                  title="Restore"
                                >
                                  <RotateCcw className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void handleTrashOrDeleteFile(file, true)}
                                  className="h-7 w-7 rounded flex items-center justify-center text-[#fca5a5] hover:bg-[#1a1a1a] cursor-pointer"
                                  title="Delete Forever"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </>
                            ) : (
                              <button
                                type="button"
                                onClick={() => void handleTrashOrDeleteFile(file, false)}
                                className="h-7 w-7 rounded flex items-center justify-center text-[#666666] hover:text-[#fca5a5] hover:bg-[#1a1a1a] cursor-pointer"
                                title="Move to Trash"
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
          ) : (
            /* Grid View */
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
              {visibleFolders.map((folder) => (
                <div
                  key={folder.id}
                  onClick={() => {
                    if (!folder.trashed) {
                      setSection('all');
                      setCurrentFolderId(folder.id);
                    }
                  }}
                  className="rounded border border-[#1e1e1e] bg-[#0a0a0a] hover:border-[#333333] p-3.5 flex items-center justify-between gap-2 cursor-pointer transition-colors"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Folder className="h-5 w-5 shrink-0" style={{ color: folder.color || '#38bdf8' }} />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-white truncate">{folder.name}</p>
                      <p className="text-[11px] text-[#777777]">{formatShortDate(folder.updatedAt)}</p>
                    </div>
                  </div>
                </div>
              ))}

              {visibleFiles.map((file) => (
                <div
                  key={file.id}
                  className="rounded border border-[#1e1e1e] bg-[#0a0a0a] hover:border-[#333333] p-3.5 flex flex-col justify-between gap-3 transition-colors"
                >
                  <div className="flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => void openInspector(file)}
                      className="flex items-start gap-2.5 text-left min-w-0 cursor-pointer"
                    >
                      <div className="mt-0.5 shrink-0">{getCategoryIcon(file.category, 'h-5 w-5')}</div>
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-white truncate hover:text-[#00aaff]">
                          {file.name}
                        </p>
                        <p className="text-[11px] text-[#777777] tabular-nums mt-0.5">
                          {formatBytes(file.sizeBytes)} · <span className="capitalize">{file.visibility}</span>
                        </p>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleToggleStarFile(file)}
                      className={`shrink-0 cursor-pointer ${
                        file.starred ? 'text-[#fbbf24]' : 'text-[#555555] hover:text-white'
                      }`}
                    >
                      <Star className={`h-3.5 w-3.5 ${file.starred ? 'fill-current' : ''}`} />
                    </button>
                  </div>

                  <div className="pt-2 border-t border-[#151515] flex items-center justify-between text-[11px] text-[#888888]">
                    <span className="tabular-nums">{formatShortDate(file.updatedAt)}</span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void openInspector(file)}
                        className="hover:text-white cursor-pointer"
                      >
                        Inspect
                      </button>
                      <a
                        href={api.buildCloudDownloadUrl(file.id, 'attachment', file.dlToken)}
                        className="hover:text-white"
                      >
                        Download
                      </a>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Floating Upload Queue Drawer */}
      {uploadDrawerOpen && uploadQueue.length > 0 && (
        <div className="fixed bottom-16 md:bottom-4 right-4 z-40 w-[calc(100vw-2rem)] sm:w-96 rounded border border-[#2b2b2b] bg-[#0e0e0e] shadow-2xl overflow-hidden">
          <div className="flex items-center justify-between border-b border-[#1c1c1c] px-3.5 py-2 text-xs">
            <span className="font-semibold text-white">
              Uploads ({uploadQueue.filter((q) => q.status === 'done').length}/{uploadQueue.length})
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  setUploadQueue((prev) =>
                    prev.filter((q) => q.status === 'queued' || q.status === 'uploading')
                  )
                }
                className="text-[11px] text-[#888888] hover:text-white cursor-pointer"
              >
                Clear done
              </button>
              <button
                type="button"
                onClick={() => setUploadDrawerOpen(false)}
                className="text-[#888888] hover:text-white cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
          <div className="max-h-64 overflow-y-auto divide-y divide-[#171717]">
            {uploadQueue.map((item) => {
              const pct =
                item.sizeBytes > 0
                  ? Math.min(100, Math.round((item.loadedBytes / item.sizeBytes) * 100))
                  : item.status === 'done'
                    ? 100
                    : 0;
              return (
                <div key={item.localId} className="px-3.5 py-2.5 text-xs space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate font-medium text-white">{item.name}</span>
                    <div className="flex items-center gap-1.5 shrink-0 tabular-nums text-[11px]">
                      {item.status === 'uploading' && (
                        <>
                          <span className="text-[#00aaff]">{pct}%</span>
                          <button
                            type="button"
                            onClick={() => item.abortController?.abort()}
                            className="text-[#fca5a5] hover:underline cursor-pointer"
                          >
                            Cancel
                          </button>
                        </>
                      )}
                      {item.status === 'done' && <span className="text-[#4ade80]">Done</span>}
                      {item.status === 'error' && (
                        <span className="text-[#ef4444]">Failed</span>
                      )}
                      {item.status === 'cancelled' && (
                        <span className="text-[#888888]">Cancelled</span>
                      )}
                      {item.status === 'queued' && (
                        <span className="text-[#888888]">Queued</span>
                      )}
                    </div>
                  </div>
                  <div className="h-1 w-full rounded bg-[#1b1b1b] overflow-hidden">
                    <div
                      style={{ width: `${pct}%` }}
                      className={`h-full transition-all ${
                        item.status === 'error'
                          ? 'bg-[#ef4444]'
                          : item.status === 'done'
                            ? 'bg-[#22c55e]'
                            : 'bg-[#00aaff]'
                      }`}
                    />
                  </div>
                  {item.error && <p className="text-[11px] text-[#fca5a5]">{item.error}</p>}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* New Folder Modal */}
      {newFolderOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <form
            onSubmit={(e) => void handleCreateFolder(e)}
            className="w-full max-w-sm rounded border border-[#2b2b2b] bg-[#0d0d0d] p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-white">Create Folder</h2>
              <button
                type="button"
                onClick={() => setNewFolderOpen(false)}
                className="text-[#777777] hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-3 text-xs">
              <div>
                <label className="block text-[#999999] mb-1">Folder name</label>
                <input
                  type="text"
                  required
                  maxLength={80}
                  value={newFolderName}
                  onChange={(e) => setNewFolderName(e.target.value)}
                  placeholder="e.g. Backups, Screenshots, Releases"
                  className="w-full h-9 rounded border border-[#282828] bg-[#141414] px-3 text-white focus:border-[#00aaff] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-[#999999] mb-1">Accent color</label>
                <div className="flex items-center gap-2">
                  {['#38bdf8', '#34d399', '#a78bfa', '#fbbf24', '#fb7185'].map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setNewFolderColor(c)}
                      className={`h-6 w-6 rounded-full cursor-pointer border-2 ${
                        newFolderColor === c ? 'border-white' : 'border-transparent'
                      }`}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setNewFolderOpen(false)}
                className="min-h-[34px] rounded border border-[#2a2a2a] px-3 text-xs text-[#cccccc] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isCreatingFolder}
                className="min-h-[34px] rounded bg-[#00aaff] hover:bg-[#0284c7] px-4 text-xs font-semibold text-black cursor-pointer disabled:opacity-60"
              >
                {isCreatingFolder ? 'Creating...' : 'Create'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Create Text File Modal */}
      {newTextOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <form
            onSubmit={(e) => void handleCreateTextFile(e)}
            className="w-full max-w-2xl rounded border border-[#2b2b2b] bg-[#0d0d0d] p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-white">Create Text / Code File</h2>
              <button
                type="button"
                onClick={() => setNewTextOpen(false)}
                className="text-[#777777] hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div>
                <label className="block text-[#999999] mb-1">Filename</label>
                <input
                  type="text"
                  required
                  value={newTextName}
                  onChange={(e) => setNewTextName(e.target.value)}
                  placeholder="config.json"
                  className="w-full h-9 rounded border border-[#282828] bg-[#141414] px-3 text-white focus:border-[#00aaff] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-[#999999] mb-1">Visibility</label>
                <select
                  value={newTextVis}
                  onChange={(e) => setNewTextVis(e.target.value as CloudFileVisibility)}
                  className="w-full h-9 rounded border border-[#282828] bg-[#141414] px-2.5 text-white"
                >
                  <option value="private">Private</option>
                  <option value="unlisted">Unlisted (link)</option>
                  <option value="public">Public</option>
                </select>
              </div>
              <div>
                <label className="block text-[#999999] mb-1">Expiration</label>
                <select
                  value={newTextExp}
                  onChange={(e) => setNewTextExp(e.target.value as ExpirationOption)}
                  className="w-full h-9 rounded border border-[#282828] bg-[#141414] px-2.5 text-white"
                >
                  <option value="never">Never</option>
                  <option value="1h">1 Hour</option>
                  <option value="1d">1 Day</option>
                  <option value="7d">7 Days</option>
                  <option value="30d">30 Days</option>
                  <option value="burn">Burn after download</option>
                </select>
              </div>
            </div>
            <div className="text-xs">
              <label className="block text-[#999999] mb-1">Content</label>
              <textarea
                rows={10}
                value={newTextContent}
                onChange={(e) => setNewTextContent(e.target.value)}
                placeholder="Write text, JSON, scripts, or notes..."
                className="w-full rounded border border-[#282828] bg-[#141414] p-3 font-mono text-xs text-white focus:border-[#00aaff] focus:outline-none"
              />
            </div>
            <div className="text-xs">
              <label className="block text-[#999999] mb-1">Optional password</label>
              <input
                type="password"
                value={newTextPassword}
                onChange={(e) => setNewTextPassword(e.target.value)}
                placeholder="Leave blank for no password"
                className="w-full h-9 rounded border border-[#282828] bg-[#141414] px-3 text-white focus:border-[#00aaff] focus:outline-none"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setNewTextOpen(false)}
                className="min-h-[34px] rounded border border-[#2a2a2a] px-3 text-xs text-[#cccccc] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isCreatingText}
                className="min-h-[34px] rounded bg-[#00aaff] hover:bg-[#0284c7] px-4 text-xs font-semibold text-black cursor-pointer disabled:opacity-60"
              >
                {isCreatingText ? 'Saving...' : 'Save File'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Default Upload Options Modal */}
      {showUploadSettingsModal && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded border border-[#2b2b2b] bg-[#0d0d0d] p-5 space-y-4 text-xs">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-white">Default Upload Policy</h2>
              <button
                type="button"
                onClick={() => setShowUploadSettingsModal(false)}
                className="text-[#777777] hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div>
              <label className="block text-[#999999] mb-1">Visibility</label>
              <select
                value={uploadVisibility}
                onChange={(e) => setUploadVisibility(e.target.value as CloudFileVisibility)}
                className="w-full h-9 rounded border border-[#282828] bg-[#141414] px-2.5 text-white"
              >
                <option value="private">Private (only you)</option>
                <option value="unlisted">Unlisted (anyone with link)</option>
                <option value="public">Public (anyone with link)</option>
              </select>
            </div>
            <div>
              <label className="block text-[#999999] mb-1">Expiration</label>
              <select
                value={uploadExpiration}
                onChange={(e) => setUploadExpiration(e.target.value as ExpirationOption)}
                className="w-full h-9 rounded border border-[#282828] bg-[#141414] px-2.5 text-white"
              >
                <option value="never">Never</option>
                <option value="1h">1 Hour</option>
                <option value="1d">1 Day</option>
                <option value="7d">7 Days</option>
                <option value="30d">30 Days</option>
                <option value="burn">Burn after first non-owner download</option>
              </select>
            </div>
            <div>
              <label className="block text-[#999999] mb-1">Auto-lock password (optional)</label>
              <input
                type="password"
                value={uploadPassword}
                onChange={(e) => setUploadPassword(e.target.value)}
                placeholder="Leave blank for none"
                className="w-full h-9 rounded border border-[#282828] bg-[#141414] px-3 text-white focus:border-[#00aaff] focus:outline-none"
              />
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setShowUploadSettingsModal(false)}
                className="min-h-[34px] rounded bg-[#00aaff] hover:bg-[#0284c7] px-4 text-xs font-semibold text-black cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Move Selected Modal */}
      {moveModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded border border-[#2b2b2b] bg-[#0d0d0d] p-5 space-y-4 text-xs">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-white">Move {totalSelected} item(s)</h2>
              <button
                type="button"
                onClick={() => setMoveModalOpen(false)}
                className="text-[#777777] hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <select
              value={moveTargetFolderId || ''}
              onChange={(e) => setMoveTargetFolderId(e.target.value || null)}
              className="w-full h-9 rounded border border-[#282828] bg-[#141414] px-2.5 text-white"
            >
              <option value="">My Drive (Root)</option>
              {folders
                .filter((f) => !f.trashed && !selectedFolderIds.has(f.id))
                .map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
            </select>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setMoveModalOpen(false)}
                className="min-h-[34px] rounded border border-[#2a2a2a] px-3 text-[#cccccc] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleBulkAction('move', moveTargetFolderId)}
                className="min-h-[34px] rounded bg-[#00aaff] hover:bg-[#0284c7] px-4 font-semibold text-black cursor-pointer"
              >
                Move Here
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Rich File Inspector & Preview Modal */}
      {inspectedFile && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5">
          <div className="w-full max-w-4xl max-h-[90dvh] flex flex-col rounded border border-[#2b2b2b] bg-[#0b0b0b] overflow-hidden shadow-2xl">
            {/* Modal Header */}
            <div className="flex items-center justify-between gap-3 border-b border-[#1c1c1c] px-4 py-3">
              <div className="flex items-center gap-2 min-w-0">
                {getCategoryIcon(inspectedFile.category, 'h-5 w-5 shrink-0')}
                <div className="min-w-0">
                  <h2 className="text-sm font-semibold text-white truncate">
                    {inspectedFile.name}
                  </h2>
                  <p className="text-[11px] text-[#888888] tabular-nums">
                    {formatBytes(inspectedFile.sizeBytes)} · {inspectedFile.mimeType} ·{' '}
                    <span className="capitalize">{inspectedFile.visibility}</span>
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => onOpenShareLink(inspectedFile.id)}
                  className="hidden sm:inline-flex items-center gap-1 rounded border border-[#2a2a2a] bg-[#141414] hover:bg-[#1e1e1e] px-2.5 py-1.5 text-[11px] text-[#cccccc] cursor-pointer"
                >
                  <ExternalLink className="h-3 w-3" /> Share Page
                </button>
                <a
                  href={api.buildCloudDownloadUrl(
                    inspectedFile.id,
                    'attachment',
                    inspectorDlToken ?? inspectedFile.dlToken
                  )}
                  className="inline-flex items-center gap-1 rounded bg-[#00aaff] hover:bg-[#0284c7] px-3 py-1.5 text-[11px] font-semibold text-black"
                >
                  <Download className="h-3 w-3" /> Download
                </a>
                <button
                  type="button"
                  onClick={() => setInspectedFile(null)}
                  className="h-8 w-8 rounded flex items-center justify-center text-[#888888] hover:text-white cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Tabs */}
            <div className="flex items-center gap-1 border-b border-[#1c1c1c] px-4 text-xs">
              {(
                [
                  { id: 'preview', label: 'Preview & Editor' },
                  { id: 'share', label: 'Share & Security' },
                  { id: 'details', label: 'Details & Actions' },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setInspectorTab(t.id)}
                  className={`py-2.5 px-3 border-b-2 cursor-pointer transition-colors ${
                    inspectorTab === t.id
                      ? 'border-[#00aaff] text-white font-semibold'
                      : 'border-transparent text-[#888888] hover:text-white'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-5 text-xs space-y-4">
              {inspectorTab === 'preview' && (
                <div className="space-y-3">
                  {inspectedFile.category === 'image' && inspectedFile.isPreviewable && (
                    <div className="rounded border border-[#1c1c1c] bg-black p-3 flex justify-center">
                      <img
                        src={api.buildCloudDownloadUrl(
                          inspectedFile.id,
                          'inline',
                          inspectorDlToken ?? inspectedFile.dlToken
                        )}
                        alt={inspectedFile.name}
                        className="max-h-[55dvh] object-contain rounded"
                      />
                    </div>
                  )}

                  {inspectedFile.category === 'video' && inspectedFile.isPreviewable && (
                    <video
                      controls
                      src={api.buildCloudDownloadUrl(
                        inspectedFile.id,
                        'inline',
                        inspectorDlToken ?? inspectedFile.dlToken
                      )}
                      className="w-full max-h-[55dvh] rounded border border-[#1c1c1c] bg-black"
                    />
                  )}

                  {inspectedFile.category === 'audio' && inspectedFile.isPreviewable && (
                    <div className="rounded border border-[#1c1c1c] bg-[#111111] p-6">
                      <audio
                        controls
                        src={api.buildCloudDownloadUrl(
                          inspectedFile.id,
                          'inline',
                          inspectorDlToken ?? inspectedFile.dlToken
                        )}
                        className="w-full"
                      />
                    </div>
                  )}

                  {inspectedFile.mimeType === 'application/pdf' && (
                    <iframe
                      title={inspectedFile.name}
                      sandbox=""
                      src={api.buildCloudDownloadUrl(
                        inspectedFile.id,
                        'inline',
                        inspectorDlToken ?? inspectedFile.dlToken
                      )}
                      className="w-full h-[55dvh] rounded border border-[#1c1c1c] bg-white"
                    />
                  )}

                  {inspectedFile.isTextEditable && (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] text-[#888888] flex items-center gap-1.5">
                          <Edit3 className="h-3.5 w-3.5 text-[#00aaff]" />
                          <span>
                            {inspectorTextTruncated
                              ? 'Showing first 300 KB (read-only preview)'
                              : 'Live text/code editor'}
                          </span>
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => void handleSendToPaste(inspectedFile)}
                            className="rounded border border-[#2a2a2a] bg-[#141414] hover:bg-[#1e1e1e] px-2.5 py-1 text-[11px] text-white cursor-pointer inline-flex items-center gap-1"
                          >
                            <Send className="h-3 w-3 text-[#00aaff]" /> Send to Paste
                          </button>
                          {!inspectorTextTruncated &&
                            inspectorText !== inspectorTextOriginal && (
                              <button
                                type="button"
                                disabled={isSavingInspector}
                                onClick={() => void handleSaveInspectorMetadata()}
                                className="rounded bg-[#00aaff] hover:bg-[#0284c7] px-3 py-1 text-[11px] font-semibold text-black cursor-pointer inline-flex items-center gap-1"
                              >
                                <Save className="h-3 w-3" /> Save Text Changes
                              </button>
                            )}
                        </div>
                      </div>
                      {inspectorLoadingText ? (
                        <div className="rounded border border-[#1c1c1c] bg-[#111111] p-6 text-center text-[#888888]">
                          Loading file content...
                        </div>
                      ) : (
                        <textarea
                          rows={14}
                          readOnly={inspectorTextTruncated}
                          value={inspectorText}
                          onChange={(e) => setInspectorText(e.target.value)}
                          className="w-full rounded border border-[#242424] bg-[#060606] p-3 font-mono text-xs text-[#e5e5e5] focus:border-[#00aaff] focus:outline-none"
                        />
                      )}
                    </div>
                  )}

                  {!inspectedFile.isPreviewable && (
                    <div className="rounded border border-[#1c1c1c] bg-[#111111] p-8 text-center space-y-2">
                      {getCategoryIcon(inspectedFile.category, 'h-8 w-8 mx-auto')}
                      <p className="text-white font-medium">Binary file preview unavailable</p>
                      <p className="text-[#888888]">
                        Use Download above to retrieve the verified file ({formatBytes(inspectedFile.sizeBytes)}).
                      </p>
                    </div>
                  )}
                </div>
              )}

              {inspectorTab === 'share' && (
                <div className="space-y-4">
                  <div className="rounded border border-[#1c1c1c] bg-[#111111] p-3.5 space-y-2">
                    <label className="block text-[11px] uppercase tracking-wider text-[#888888]">
                      Public / Unlisted Share Link
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        readOnly
                        value={buildCloudShareUrl(inspectedFile.id)}
                        className="flex-1 h-9 rounded border border-[#262626] bg-[#090909] px-3 font-mono text-[11px] text-[#cccccc]"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          handleCopyText(
                            buildCloudShareUrl(inspectedFile.id),
                            'inspector-share',
                            'Share URL copied'
                          )
                        }
                        className="h-9 rounded border border-[#2d2d2d] bg-[#161616] hover:bg-[#202020] px-3 text-white cursor-pointer inline-flex items-center gap-1.5"
                      >
                        <Copy className="h-3.5 w-3.5" /> Copy
                      </button>
                    </div>
                    {inspectedFile.visibility === 'private' && (
                      <p className="text-[11px] text-[#fbbf24]">
                        Currently set to Private — only you and staff can open this link until you switch visibility below.
                      </p>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[#999999] mb-1">Visibility</label>
                      <select
                        value={editVisibility}
                        onChange={(e) => setEditVisibility(e.target.value as CloudFileVisibility)}
                        className="w-full h-9 rounded border border-[#262626] bg-[#141414] px-2.5 text-white"
                      >
                        <option value="private">Private</option>
                        <option value="unlisted">Unlisted (Shareable Link)</option>
                        <option value="public">Public</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-[#999999] mb-1">Auto-Expiration</label>
                      <select
                        value={editExpiration}
                        onChange={(e) => setEditExpiration(e.target.value as ExpirationOption)}
                        className="w-full h-9 rounded border border-[#262626] bg-[#141414] px-2.5 text-white"
                      >
                        <option value="never">Never expires</option>
                        <option value="1h">1 Hour</option>
                        <option value="1d">1 Day</option>
                        <option value="7d">7 Days</option>
                        <option value="30d">30 Days</option>
                        <option value="burn">Burn after first external download</option>
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[#999999] mb-1">
                        {inspectedFile.hasPassword ? 'Update Password (locked)' : 'Set Password'}
                      </label>
                      <div className="flex gap-2">
                        <input
                          type="password"
                          value={editPasswordDraft}
                          onChange={(e) => setEditPasswordDraft(e.target.value)}
                          placeholder={
                            inspectedFile.hasPassword ? 'Enter new password to change' : 'Optional password'
                          }
                          className="flex-1 h-9 rounded border border-[#262626] bg-[#141414] px-3 text-white"
                        />
                        {inspectedFile.hasPassword && (
                          <button
                            type="button"
                            onClick={() => void handleClearFilePassword()}
                            className="h-9 rounded border border-[#5c1a1a] bg-[#1a0a0a] px-2.5 text-[11px] text-[#fca5a5] cursor-pointer"
                          >
                            Remove Lock
                          </button>
                        )}
                      </div>
                    </div>

                    <div>
                      <label className="block text-[#999999] mb-1">Tags (comma separated)</label>
                      <input
                        type="text"
                        value={editTagsInput}
                        onChange={(e) => setEditTagsInput(e.target.value)}
                        placeholder="backup, build, release"
                        className="w-full h-9 rounded border border-[#262626] bg-[#141414] px-3 text-white"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[#999999] mb-1">File Notes</label>
                    <textarea
                      rows={3}
                      value={editNotes}
                      onChange={(e) => setEditNotes(e.target.value)}
                      placeholder="Optional description shown on share page..."
                      className="w-full rounded border border-[#262626] bg-[#141414] p-2.5 text-white"
                    />
                  </div>

                  <div className="flex justify-end">
                    <button
                      type="button"
                      disabled={isSavingInspector}
                      onClick={() => void handleSaveInspectorMetadata()}
                      className="min-h-[36px] rounded bg-[#00aaff] hover:bg-[#0284c7] px-4 font-semibold text-black cursor-pointer disabled:opacity-60"
                    >
                      {isSavingInspector ? 'Saving...' : 'Save Share & Security Settings'}
                    </button>
                  </div>
                </div>
              )}

              {inspectorTab === 'details' && (
                <div className="space-y-4">
                  <div>
                    <label className="block text-[#999999] mb-1">Rename File</label>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        className="flex-1 h-9 rounded border border-[#262626] bg-[#141414] px-3 text-white"
                      />
                      <button
                        type="button"
                        disabled={isSavingInspector}
                        onClick={() => void handleSaveInspectorMetadata()}
                        className="h-9 rounded border border-[#2d2d2d] bg-[#161616] hover:bg-[#222222] px-3 text-white cursor-pointer"
                      >
                        Rename
                      </button>
                    </div>
                  </div>

                  <div className="rounded border border-[#1c1c1c] bg-[#111111] divide-y divide-[#1a1a1a]">
                    <div className="px-3.5 py-2 flex justify-between gap-3">
                      <span className="text-[#888888]">SHA-256 Checksum</span>
                      <button
                        type="button"
                        onClick={() =>
                          handleCopyText(inspectedFile.sha256, 'sha256', 'SHA-256 copied')
                        }
                        className="font-mono text-[11px] text-[#00aaff] hover:underline truncate max-w-md cursor-pointer"
                      >
                        {inspectedFile.sha256}
                      </button>
                    </div>
                    <div className="px-3.5 py-2 flex justify-between gap-3 tabular-nums">
                      <span className="text-[#888888]">Downloads / Inline Views</span>
                      <span className="text-white">
                        {inspectedFile.downloads} downloads · {inspectedFile.views} views
                      </span>
                    </div>
                    <div className="px-3.5 py-2 flex justify-between gap-3 tabular-nums">
                      <span className="text-[#888888]">Uploaded / Updated</span>
                      <span className="text-white">
                        {formatShortDate(inspectedFile.createdAt)} · {formatShortDate(inspectedFile.updatedAt)}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => void handleDuplicateFile(inspectedFile)}
                      className="min-h-[34px] rounded border border-[#2a2a2a] bg-[#141414] hover:bg-[#1e1e1e] px-3 text-white cursor-pointer inline-flex items-center gap-1.5"
                    >
                      <Copy className="h-3.5 w-3.5" /> Duplicate File
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void handleTrashOrDeleteFile(inspectedFile, Boolean(inspectedFile.trashed))
                      }
                      className="min-h-[34px] rounded border border-[#5c1a1a] bg-[#1a0a0a] hover:bg-[#2a0f0f] px-3 text-[#fca5a5] cursor-pointer inline-flex items-center gap-1.5"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      {inspectedFile.trashed ? 'Delete Permanently' : 'Move to Trash'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
