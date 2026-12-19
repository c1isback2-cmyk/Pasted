import React, { useState } from 'react';
import { exportPastesJSON, importPastesJSON } from '../utils/storage';
import { X, Download, Upload, Check, AlertCircle, Terminal } from 'lucide-react';

interface BackupModalProps {
  isOpen: boolean;
  onClose: () => void;
  onDataChanged: () => void;
}

export const BackupModal: React.FC<BackupModalProps> = ({
  isOpen,
  onClose,
  onDataChanged,
}) => {
  const [importText, setImportText] = useState('');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [isError, setIsError] = useState(false);

  if (!isOpen) return null;

  const handleExport = () => {
    const jsonStr = exportPastesJSON();
    const blob = new Blob([jsonStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `bin0-dump-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setStatusMessage('Local archive exported to JSON');
    setIsError(false);
  };

  const handleImport = () => {
    if (!importText.trim()) return;
    try {
      const count = importPastesJSON(importText);
      setStatusMessage(`Restored ${count} pastes into archive!`);
      setIsError(false);
      setImportText('');
      onDataChanged();
      setTimeout(() => {
        onClose();
        setStatusMessage(null);
      }, 1500);
    } catch {
      setStatusMessage('Corrupt or invalid JSON structure.');
      setIsError(true);
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      const text = event.target?.result as string;
      setImportText(text);
    };
    reader.readAsText(file);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm font-mono text-xs"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg rounded border border-[#27272a] bg-[#0c0c0e] p-4 shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-[#222226] pb-2.5">
          <div className="flex items-center gap-1.5 text-[#00ff66] font-bold">
            <Terminal className="h-3.5 w-3.5" />
            <span>[ ARCHIVE BACKUP & IMPORT ]</span>
          </div>
          <button
            onClick={onClose}
            className="text-[#71717a] hover:text-[#f4f4f5]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-3.5 space-y-3.5">
          {/* Export */}
          <div className="rounded border border-[#222226] bg-[#101012] p-3">
            <div className="text-xs font-bold text-[#f4f4f5]">
              [ EXPORT DUMP DATABASE ]
            </div>
            <p className="mt-1 text-xs text-[#71717a]">
              Serialize all local pastes and preferences into a standalone JSON payload.
            </p>
            <button
              onClick={handleExport}
              className="mt-2.5 flex items-center gap-1.5 rounded border border-[#00ff66] bg-[#00ff66]/10 px-3 py-1.5 text-xs text-[#00ff66] hover:bg-[#00ff66] hover:text-black transition-colors"
            >
              <Download className="h-3.5 w-3.5" />
              <span>[ Download JSON Archive ]</span>
            </button>
          </div>

          {/* Import */}
          <div>
            <div className="flex items-center justify-between">
              <span className="font-bold text-[#f4f4f5]">[ IMPORT DUMPS ]</span>
              <label className="cursor-pointer text-[#00ff66] hover:underline">
                [ upload .json file ]
                <input
                  type="file"
                  accept=".json,application/json"
                  onChange={handleFileUpload}
                  className="hidden"
                />
              </label>
            </div>
            <textarea
              value={importText}
              onChange={(e) => setImportText(e.target.value)}
              placeholder="paste raw JSON dump here..."
              rows={4}
              className="mt-1.5 w-full rounded border border-[#27272a] bg-[#101012] p-2 font-mono text-xs text-[#f4f4f5] placeholder:text-[#52525b] focus:border-[#00ff66] focus:outline-none"
            />
            <button
              onClick={handleImport}
              disabled={!importText.trim()}
              className="mt-2 flex items-center gap-1.5 rounded border border-[#00ff66] bg-[#00ff66] px-3 py-1 font-bold text-black hover:bg-[#00ff66]/90 disabled:opacity-40 transition-colors"
            >
              <Upload className="h-3.5 w-3.5" />
              <span>[ Ingest Dump ]</span>
            </button>
          </div>

          {statusMessage && (
            <div
              className={`flex items-center gap-2 rounded border p-2 text-xs ${
                isError
                  ? 'border-red-500/40 bg-red-950/20 text-red-400'
                  : 'border-[#00ff66]/40 bg-[#00ff66]/10 text-[#00ff66]'
              }`}
            >
              {isError ? (
                <AlertCircle className="h-4 w-4 shrink-0" />
              ) : (
                <Check className="h-4 w-4 shrink-0" />
              )}
              <span>{statusMessage}</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
