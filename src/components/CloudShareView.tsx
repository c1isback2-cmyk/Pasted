import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Copy,
  Download,
  Flame,
  HardDrive,
  KeyRound,
  Lock,
  ShieldAlert,
} from 'lucide-react';
import { CloudFileItem } from '../types';
import { api } from '../utils/api';
import { renderUserBadge } from '../utils/ranks';
import { buildCloudShareUrl } from '../utils/routes';
import { formatBytes } from './CloudStorageView';

interface CloudShareViewProps {
  fileId: string;
  authToken?: string | null;
  onBack: () => void;
  onOpenStorage: () => void;
  onSelectUser: (username: string) => void;
  showToast: (message: string, type?: 'success' | 'error') => void;
}

export const CloudShareView: React.FC<CloudShareViewProps> = ({
  fileId,
  authToken,
  onBack,
  onOpenStorage,
  onSelectUser,
  showToast,
}) => {
  const [file, setFile] = useState<CloudFileItem | null>(null);
  const [dlToken, setDlToken] = useState<string | undefined>(undefined);
  const [textContent, setTextContent] = useState<string | null>(null);
  const [textTruncated, setTextTruncated] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [passwordInput, setPasswordInput] = useState('');
  const [unlockError, setUnlockError] = useState<string | null>(null);
  const [isUnlocking, setIsUnlocking] = useState(false);
  const [copiedSha, setCopiedSha] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  const loadTextPreview = async (targetFile: CloudFileItem, token?: string) => {
    if (!targetFile.isTextEditable || targetFile.isLocked) return;
    try {
      const res = await api.getCloudFileText(targetFile.id, token, authToken);
      setTextContent(res.content);
      setTextTruncated(res.truncated);
    } catch {
      // ignore text preview failure
    }
  };

  useEffect(() => {
    let cancelled = false;
    setIsLoading(true);
    setError(null);
    setFile(null);
    setDlToken(undefined);
    setTextContent(null);

    api
      .getCloudFile(fileId, authToken)
      .then((res) => {
        if (cancelled) return;
        setFile(res.file);
        setDlToken(res.dlToken);
        void loadTextPreview(res.file, res.dlToken);
      })
      .catch((err) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : 'Unable to load shared file.');
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fileId, authToken]);

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!passwordInput.trim()) return;
    setIsUnlocking(true);
    setUnlockError(null);
    try {
      const res = await api.unlockCloudFile(fileId, passwordInput, authToken);
      setFile(res.file);
      setDlToken(res.dlToken);
      setPasswordInput('');
      void loadTextPreview(res.file, res.dlToken);
      showToast('File unlocked');
    } catch (err) {
      setUnlockError(err instanceof Error ? err.message : 'Incorrect password');
    } finally {
      setIsUnlocking(false);
    }
  };

  if (isLoading) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center text-xs text-[#888888]">
        Loading shared file...
      </div>
    );
  }

  if (error || !file) {
    return (
      <div className="mx-auto max-w-md px-4 py-16 text-center space-y-4">
        <Lock className="h-8 w-8 text-[#666666] mx-auto" />
        <p className="text-sm font-semibold text-white">
          {error === 'This file is private.' ? 'Private File' : 'File Unavailable'}
        </p>
        <p className="text-xs text-[#888888]">
          {error || 'This file may have expired, burned after download, or been deleted.'}
        </p>
        <div className="flex justify-center gap-2">
          <button
            type="button"
            onClick={onBack}
            className="min-h-[38px] rounded border border-[#333333] bg-[#141414] hover:bg-[#1e1e1e] px-4 text-xs text-white cursor-pointer"
          >
            Back to Home
          </button>
          <button
            type="button"
            onClick={onOpenStorage}
            className="min-h-[38px] rounded bg-[#00aaff] hover:bg-[#0284c7] px-4 text-xs font-semibold text-black cursor-pointer"
          >
            Open Cloud Drive
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-dvh bg-[#050506] text-[#d4d4d8]">
      <header className="sticky top-0 z-30 h-14 border-b border-[#19191d] bg-[#070709]/95 backdrop-blur">
        <div className="mx-auto max-w-5xl h-full px-4 sm:px-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onBack}
              className="min-h-[38px] rounded border border-[#242428] bg-[#101012] hover:bg-[#19191d] px-3 text-xs font-medium text-[#d4d4d8] hover:text-white cursor-pointer inline-flex items-center gap-1.5"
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

          <button
            type="button"
            onClick={onOpenStorage}
            className="min-h-[36px] rounded border border-[#242428] bg-[#101012] hover:bg-[#19191d] px-3 text-xs font-medium text-[#00aaff] hover:text-white cursor-pointer inline-flex items-center gap-1.5"
          >
            <HardDrive className="h-3.5 w-3.5" />
            <span>My Cloud</span>
          </button>
        </div>
      </header>

      <div className="mx-auto max-w-4xl px-4 py-6 sm:px-6 space-y-5">

      {/* Main Share Card */}
      <div className="rounded border border-[#1f1f1f] bg-[#0a0a0a] p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="space-y-1 min-w-0">
            <h1 className="text-lg sm:text-xl font-bold text-white break-all">{file.name}</h1>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#888888] tabular-nums">
              <span>{formatBytes(file.sizeBytes)}</span>
              <span>·</span>
              <span>{file.mimeType}</span>
              <span>·</span>
              <span className="inline-flex items-center gap-1">
                by{' '}
                <button
                  type="button"
                  onClick={() => onSelectUser(file.owner)}
                  className="hover:underline cursor-pointer"
                >
                  {renderUserBadge(file.owner, file.ownerRank)}
                </button>
              </span>
              <span>·</span>
              <span>{file.downloads} downloads</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                void navigator.clipboard.writeText(buildCloudShareUrl(file.id));
                setCopiedLink(true);
                showToast('Share URL copied');
                window.setTimeout(() => setCopiedLink(false), 1800);
              }}
              className="min-h-[38px] rounded border border-[#2c2c2c] bg-[#141414] hover:bg-[#1e1e1e] px-3 text-xs text-white cursor-pointer inline-flex items-center gap-1.5"
            >
              {copiedLink ? <Check className="h-3.5 w-3.5 text-[#22c55e]" /> : <Copy className="h-3.5 w-3.5" />}
              <span>Copy Link</span>
            </button>

            {!file.isLocked && (
              <a
                href={api.buildCloudDownloadUrl(file.id, 'attachment', dlToken)}
                className="min-h-[38px] rounded bg-[#00aaff] hover:bg-[#0284c7] px-4 text-xs font-semibold text-black inline-flex items-center gap-1.5"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Download File</span>
              </a>
            )}
          </div>
        </div>

        {file.burnAfterDownload && (
          <div className="rounded border border-[#7c2d12] bg-[#1c0c04] px-3.5 py-2 text-xs text-[#fdba74] flex items-center gap-2">
            <Flame className="h-4 w-4 text-[#f97316] shrink-0" />
            <span>
              Self-destruct enabled: this file will be permanently burned after the first external download.
            </span>
          </div>
        )}

        {file.quarantined && (
          <div className="rounded border border-[#5c1a1a] bg-[#1a0a0a] px-3.5 py-2 text-xs text-[#fca5a5] flex items-center gap-2">
            <ShieldAlert className="h-4 w-4 text-[#ef4444] shrink-0" />
            <span>Quarantined by AutoMod: {file.quarantinedReason || 'Policy violation'}</span>
          </div>
        )}

        {file.notes && !file.isLocked && (
          <div className="rounded border border-[#1b1b1b] bg-[#111111] px-3.5 py-2.5 text-xs text-[#d4d4d4]">
            {file.notes}
          </div>
        )}

        {/* Locked State */}
        {file.isLocked ? (
          <form
            onSubmit={(e) => void handleUnlock(e)}
            className="rounded border border-[#282828] bg-[#111111] p-6 max-w-md mx-auto space-y-3 text-xs"
          >
            <div className="flex items-center gap-2 text-white font-semibold">
              <KeyRound className="h-4 w-4 text-[#fbbf24]" />
              <span>Password Protected File</span>
            </div>
            <p className="text-[#888888]">
              Enter the password to unlock preview and download access.
            </p>
            {unlockError && <p className="text-[#fca5a5]">{unlockError}</p>}
            <input
              type="password"
              required
              value={passwordInput}
              onChange={(e) => setPasswordInput(e.target.value)}
              placeholder="Enter password..."
              className="w-full h-9 rounded border border-[#2a2a2a] bg-[#0a0a0a] px-3 text-white focus:border-[#00aaff] focus:outline-none"
            />
            <button
              type="submit"
              disabled={isUnlocking}
              className="w-full min-h-[36px] rounded bg-[#00aaff] hover:bg-[#0284c7] font-semibold text-black cursor-pointer disabled:opacity-60"
            >
              {isUnlocking ? 'Unlocking...' : 'Unlock File'}
            </button>
          </form>
        ) : (
          <div className="space-y-4">
            {file.category === 'image' && file.isPreviewable && (
              <div className="rounded border border-[#1b1b1b] bg-black p-3 flex justify-center">
                <img
                  src={api.buildCloudDownloadUrl(file.id, 'inline', dlToken)}
                  alt={file.name}
                  className="max-h-[65dvh] object-contain rounded"
                />
              </div>
            )}

            {file.category === 'video' && file.isPreviewable && (
              <video
                controls
                src={api.buildCloudDownloadUrl(file.id, 'inline', dlToken)}
                className="w-full max-h-[65dvh] rounded border border-[#1b1b1b] bg-black"
              />
            )}

            {file.category === 'audio' && file.isPreviewable && (
              <div className="rounded border border-[#1b1b1b] bg-[#111111] p-5">
                <audio
                  controls
                  src={api.buildCloudDownloadUrl(file.id, 'inline', dlToken)}
                  className="w-full"
                />
              </div>
            )}

            {file.mimeType === 'application/pdf' && (
              <iframe
                title={file.name}
                sandbox=""
                src={api.buildCloudDownloadUrl(file.id, 'inline', dlToken)}
                className="w-full h-[65dvh] rounded border border-[#1b1b1b] bg-white"
              />
            )}

            {textContent !== null && (
              <div className="space-y-1.5">
                {textTruncated && (
                  <p className="text-[11px] text-[#888888]">
                    Preview truncated to 300 KB. Download the file for complete contents.
                  </p>
                )}
                <pre className="rounded border border-[#1e1e1e] bg-[#060606] p-4 font-mono text-xs text-[#e5e5e5] overflow-x-auto max-h-[65dvh]">
                  {textContent}
                </pre>
              </div>
            )}
          </div>
        )}

        {/* Verification Checksum */}
        <div className="pt-3 border-t border-[#181818] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#777777]">
          <div className="flex items-center gap-2 min-w-0">
            <span>SHA-256:</span>
            <code className="font-mono text-[#aaaaaa] truncate max-w-[260px] sm:max-w-lg">
              {file.sha256}
            </code>
            <button
              type="button"
              onClick={() => {
                void navigator.clipboard.writeText(file.sha256);
                setCopiedSha(true);
                showToast('SHA-256 copied');
                window.setTimeout(() => setCopiedSha(false), 1800);
              }}
              className="text-[#00aaff] hover:underline cursor-pointer shrink-0"
            >
              {copiedSha ? 'Copied' : 'Copy'}
            </button>
          </div>
          {file.tags && file.tags.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {file.tags.map((tag) => (
                <span key={tag} className="text-[#999999]">
                  #{tag}
                </span>
              ))}
            </div>
          )}
        </div>
      </div>
      </div>
    </div>
  );
};
