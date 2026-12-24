import React, { useCallback, useEffect, useState } from 'react';
import {
  ExternalLink,
  HardDrive,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { AdminCloudSummary, UserRank } from '../types';
import { api } from '../utils/api';
import { renderUserBadge } from '../utils/ranks';
import { formatBytes } from './CloudStorageView';

interface AdminCloudPanelProps {
  authToken?: string | null;
  canManageQuotas: boolean;
  onSelectUser: (username: string) => void;
  showToast: (message: string, type?: 'success' | 'error') => void;
}

export const AdminCloudPanel: React.FC<AdminCloudPanelProps> = ({
  authToken,
  canManageQuotas,
  onSelectUser,
  showToast,
}) => {
  const [summary, setSummary] = useState<AdminCloudSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [quotaDrafts, setQuotaDrafts] = useState<Record<number, string>>({});
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const loadSummary = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api.getAdminCloudStorage(authToken);
      setSummary(data);
      const nextDrafts: Record<number, string> = {};
      for (const u of data.userUsage) {
        nextDrafts[u.userId] =
          u.customQuotaMb !== null && u.customQuotaMb !== undefined
            ? String(u.customQuotaMb)
            : '';
      }
      setQuotaDrafts(nextDrafts);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Unable to load Cloud Storage overview',
        'error'
      );
    } finally {
      setLoading(false);
    }
  }, [authToken, showToast]);

  useEffect(() => {
    void loadSummary();
  }, [loadSummary]);

  const handleSaveQuota = async (userId: number, reset = false) => {
    const raw = (quotaDrafts[userId] || '').trim();
    const quotaMb = reset || raw === '' ? null : Number(raw);
    if (quotaMb !== null && (!Number.isFinite(quotaMb) || quotaMb < 1 || quotaMb > 102400)) {
      showToast('Custom quota must be between 1 and 102,400 MB.', 'error');
      return;
    }
    setBusyKey(`quota:${userId}`);
    try {
      await api.setUserStorageQuota(userId, quotaMb, authToken);
      showToast(quotaMb === null ? 'Reset quota to rank default' : `Set custom quota to ${quotaMb} MB`);
      await loadSummary();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update quota', 'error');
    } finally {
      setBusyKey(null);
    }
  };

  const handleFileAction = async (
    fileId: string,
    action: 'quarantine' | 'unquarantine' | 'delete'
  ) => {
    setBusyKey(`file:${fileId}`);
    try {
      await api.adminCloudFileAction(fileId, action, authToken);
      showToast(
        action === 'delete'
          ? 'Cloud file deleted'
          : action === 'quarantine'
            ? 'Cloud file quarantined'
            : 'Quarantine lifted'
      );
      await loadSummary();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Action failed', 'error');
    } finally {
      setBusyKey(null);
    }
  };

  if (loading && !summary) {
    return (
      <div className="border border-[#202020] bg-[#0a0a0a] p-8 text-center text-xs text-[#777777]">
        Loading Cloud Storage telemetry...
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        <div className="border border-[#202020] bg-[#0a0a0a] p-3.5">
          <p className="text-[11px] text-[#888888]">Total Cloud Files</p>
          <p className="mt-1 text-lg font-bold text-white tabular-nums">
            {summary?.totalFiles ?? 0}
          </p>
        </div>
        <div className="border border-[#202020] bg-[#0a0a0a] p-3.5">
          <p className="text-[11px] text-[#888888]">Total Folders</p>
          <p className="mt-1 text-lg font-bold text-white tabular-nums">
            {summary?.totalFolders ?? 0}
          </p>
        </div>
        <div className="border border-[#202020] bg-[#0a0a0a] p-3.5">
          <p className="text-[11px] text-[#888888]">Disk Footprint</p>
          <p className="mt-1 text-lg font-bold text-[#00aaff] tabular-nums">
            {formatBytes(summary?.totalBytes ?? 0)}
          </p>
        </div>
        <div className="border border-[#202020] bg-[#0a0a0a] p-3.5">
          <p className="text-[11px] text-[#888888]">Public Files</p>
          <p className="mt-1 text-lg font-bold text-white tabular-nums">
            {summary?.publicFiles ?? 0}
          </p>
        </div>
        <div className="border border-[#202020] bg-[#0a0a0a] p-3.5">
          <p className="text-[11px] text-[#888888]">Quarantined</p>
          <p className="mt-1 text-lg font-bold text-[#f87171] tabular-nums">
            {summary?.quarantinedFiles ?? 0}
          </p>
        </div>
      </div>

      {/* Per-User Storage Quotas */}
      <div className="border border-[#202020] bg-[#0a0a0a] overflow-hidden">
        <div className="px-4 py-3 border-b border-[#1c1c1c] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-white">
            <HardDrive className="w-4 h-4 text-[#00aaff]" />
            <span>Account Storage Quotas (Free Member = 100 MB)</span>
          </div>
          <button
            type="button"
            onClick={() => void loadSummary()}
            className="h-7 px-2.5 rounded border border-[#2a2a2a] bg-[#141414] hover:bg-[#1e1e1e] text-[11px] text-[#cccccc] cursor-pointer inline-flex items-center gap-1"
          >
            <RefreshCw className={`w-3 h-3 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-[#1b1b1b] text-[#777777] text-[11px]">
                <th className="px-4 py-2.5 font-medium">User</th>
                <th className="px-4 py-2.5 font-medium">Files</th>
                <th className="px-4 py-2.5 font-medium">Usage / Limit</th>
                {canManageQuotas && (
                  <th className="px-4 py-2.5 font-medium text-right">Custom Quota (MB)</th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#151515]">
              {(summary?.userUsage || []).map((u) => {
                const pct =
                  u.quotaBytes > 0 ? Math.min(100, (u.usedBytes / u.quotaBytes) * 100) : 0;
                return (
                  <tr key={u.userId} className="hover:bg-[#111111]">
                    <td className="px-4 py-2.5 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => onSelectUser(u.username)}
                        className="hover:underline cursor-pointer"
                      >
                        {renderUserBadge(u.username, u.rank as UserRank)}
                      </button>
                    </td>
                    <td className="px-4 py-2.5 tabular-nums text-[#999999]">
                      {u.fileCount}
                    </td>
                    <td className="px-4 py-2.5 min-w-[200px]">
                      <div className="flex items-center justify-between text-[11px] tabular-nums mb-1">
                        <span className="text-white">{formatBytes(u.usedBytes)}</span>
                        <span className="text-[#888888]">
                          / {formatBytes(u.quotaBytes)}
                          {u.customQuotaMb ? ' (custom)' : ''}
                        </span>
                      </div>
                      <div className="h-1.5 w-full rounded bg-[#1b1b1b] overflow-hidden">
                        <div
                          style={{ width: `${pct}%` }}
                          className={`h-full ${pct >= 85 ? 'bg-[#f59e0b]' : 'bg-[#00aaff]'}`}
                        />
                      </div>
                    </td>
                    {canManageQuotas && (
                      <td className="px-4 py-2.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <input
                            type="number"
                            min={1}
                            max={102400}
                            placeholder="Default"
                            value={quotaDrafts[u.userId] ?? ''}
                            onChange={(e) =>
                              setQuotaDrafts((prev) => ({ ...prev, [u.userId]: e.target.value }))
                            }
                            className="w-24 h-7 rounded border border-[#2a2a2a] bg-[#141414] px-2 text-xs text-white tabular-nums"
                          />
                          <button
                            type="button"
                            disabled={busyKey === `quota:${u.userId}`}
                            onClick={() => void handleSaveQuota(u.userId, false)}
                            className="h-7 px-2.5 rounded border border-[#2e2e2e] bg-[#181818] hover:bg-[#242424] text-[11px] text-white cursor-pointer"
                          >
                            Save
                          </button>
                          {u.customQuotaMb && (
                            <button
                              type="button"
                              disabled={busyKey === `quota:${u.userId}`}
                              onClick={() => void handleSaveQuota(u.userId, true)}
                              className="h-7 px-2 rounded text-[11px] text-[#888888] hover:text-white cursor-pointer"
                            >
                              Reset
                            </button>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Recent Cloud Files Moderation */}
      <div className="border border-[#202020] bg-[#0a0a0a] overflow-hidden">
        <div className="px-4 py-3 border-b border-[#1c1c1c] text-xs font-semibold text-white">
          Recent Cloud Files ({summary?.recentFiles.length ?? 0})
        </div>
        {(summary?.recentFiles.length ?? 0) === 0 ? (
          <p className="px-4 py-8 text-center text-xs text-[#777777]">
            No cloud files uploaded yet.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-[#1b1b1b] text-[#777777] text-[11px]">
                  <th className="px-4 py-2.5 font-medium">File</th>
                  <th className="px-4 py-2.5 font-medium">Owner</th>
                  <th className="px-4 py-2.5 font-medium">Size</th>
                  <th className="px-4 py-2.5 font-medium">Visibility</th>
                  <th className="px-4 py-2.5 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#151515]">
                {(summary?.recentFiles || []).map((f) => (
                  <tr key={f.id} className="hover:bg-[#111111]">
                    <td className="px-4 py-2.5">
                      <div className="flex items-center gap-2">
                        <span className="text-white font-medium truncate max-w-[240px]">
                          {f.name}
                        </span>
                        {f.quarantined && (
                          <span className="text-[10px] text-[#f87171]">Quarantined</span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-2.5">
                      <button
                        type="button"
                        onClick={() => onSelectUser(f.owner)}
                        className="hover:underline cursor-pointer"
                      >
                        {renderUserBadge(f.owner, f.ownerRank)}
                      </button>
                    </td>
                    <td className="px-4 py-2.5 tabular-nums text-[#999999]">
                      {formatBytes(f.sizeBytes)}
                    </td>
                    <td className="px-4 py-2.5 capitalize text-[#888888]">{f.visibility}</td>
                    <td className="px-4 py-2.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <a
                          href={`/drive/${encodeURIComponent(f.id)}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="h-7 px-2 rounded border border-[#282828] bg-[#141414] hover:bg-[#1f1f1f] text-[11px] text-[#cccccc] inline-flex items-center gap-1"
                        >
                          <ExternalLink className="w-3 h-3" /> Open
                        </a>
                        {f.quarantined ? (
                          <button
                            type="button"
                            disabled={busyKey === `file:${f.id}`}
                            onClick={() => void handleFileAction(f.id, 'unquarantine')}
                            className="h-7 px-2 rounded border border-[#22c55e]/30 bg-[#0d1f12] text-[11px] text-[#86efac] cursor-pointer inline-flex items-center gap-1"
                          >
                            <ShieldCheck className="w-3 h-3" /> Unquarantine
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={busyKey === `file:${f.id}`}
                            onClick={() => void handleFileAction(f.id, 'quarantine')}
                            className="h-7 px-2 rounded border border-[#7c2d12] bg-[#1c0c04] text-[11px] text-[#fdba74] cursor-pointer inline-flex items-center gap-1"
                          >
                            <ShieldAlert className="w-3 h-3" /> Quarantine
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={busyKey === `file:${f.id}`}
                          onClick={() => void handleFileAction(f.id, 'delete')}
                          className="h-7 w-7 rounded flex items-center justify-center text-[#fca5a5] hover:bg-[#2a0f0f] cursor-pointer"
                          title="Delete cloud file"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
