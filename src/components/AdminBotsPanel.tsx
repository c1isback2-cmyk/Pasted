import React, { useCallback, useEffect, useState } from 'react';
import {
  Bot,
  FileText,
  Play,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  UserPlus,
} from 'lucide-react';
import { AdminBotsResponse, BotSettings } from '../types';
import { api } from '../utils/api';

interface AdminBotsPanelProps {
  authToken?: string | null;
  onOpenPaste: (pasteId: string) => void;
  onDataChanged: () => Promise<void>;
  showToast: (message: string, type?: 'success' | 'error') => void;
}

const DEFAULT_BOT_SETTINGS: BotSettings = {
  welcomeBotEnabled: true,
  welcomeTitle: 'Welcome to WDNC',
  welcomeMessage:
    'Thanks for joining! Create your first paste, explore trending posts, or customize your profile.',
  welcomeLinkUrl: '/add',
  autoModEnabled: true,
  autoModSecrets: true,
  autoModSpam: true,
  autoModCheckReports: true,
  autoModAiEnabled: true,
  autoModAutoDismissSpam: true,
  autoModAutoQuarantineCritical: true,
  digestBotEnabled: true,
  digestPinPost: false,
};

function formatShortTime(iso?: string): string {
  if (!iso) return 'Never';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export const AdminBotsPanel: React.FC<AdminBotsPanelProps> = ({
  authToken,
  onOpenPaste,
  onDataChanged,
  showToast,
}) => {
  const [settings, setSettings] = useState<BotSettings>(DEFAULT_BOT_SETTINGS);
  const [logs, setLogs] = useState<AdminBotsResponse['logs']>([]);
  const [stats, setStats] = useState<AdminBotsResponse['stats']>({
    welcomesSent: 0,
    flagsCreated: 0,
    digestsPublished: 0,
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [publishing, setPublishing] = useState(false);

  const loadBots = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.getAdminBots(authToken);
      setSettings(res.settings);
      setLogs(res.logs);
      setStats(res.stats);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load site bots', 'error');
    } finally {
      setLoading(false);
    }
  }, [authToken, showToast]);

  useEffect(() => {
    void loadBots();
  }, [loadBots]);

  const handleSave = async (next: Partial<BotSettings>) => {
    setSaving(true);
    try {
      const res = await api.updateAdminBots(next, authToken);
      setSettings(res.settings);
      setLogs(res.logs);
      setStats(res.stats);
      showToast('Bot settings saved', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save bot settings', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleRunScan = async () => {
    setScanning(true);
    try {
      const res = await api.runAutoModScan(authToken);
      const autoParts: string[] = [];
      if (res.autoDismissed) autoParts.push(`${res.autoDismissed} auto-dismissed`);
      if (res.autoQuarantined) autoParts.push(`${res.autoQuarantined} auto-quarantined`);
      const autoSummary = autoParts.length > 0 ? ` · ${autoParts.join(', ')}` : '';
      const reportSummary =
        typeof res.reportsChecked === 'number'
          ? ` · ${res.reportsChecked} report${res.reportsChecked === 1 ? '' : 's'} checked (${res.reportsFlagged || 0} flagged${res.aiChecked ? `, avg ${res.avgLatencyMs || 0}ms` : ''})${autoSummary}`
          : '';
      showToast(
        `AutoMod scanned ${res.scanned} paste${res.scanned === 1 ? '' : 's'} (${res.flagged} flagged)${reportSummary}`,
        'success'
      );
      await Promise.all([loadBots(), onDataChanged()]);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'AutoMod scan failed', 'error');
    } finally {
      setScanning(false);
    }
  };

  const handlePublishDigest = async () => {
    setPublishing(true);
    try {
      const res = await api.publishDigestPaste(authToken);
      showToast(`Published "${res.title}"`, 'success');
      await Promise.all([loadBots(), onDataChanged()]);
      onOpenPaste(res.pasteId);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to publish digest', 'error');
    } finally {
      setPublishing(false);
    }
  };

  if (loading) {
    return (
      <div className="border border-[#202020] bg-[#0a0a0a] p-8 text-center text-xs text-[#777777]">
        Loading site bots...
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Header + Stats */}
      <div className="border border-[#202020] bg-[#0a0a0a] p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <Bot className="w-4 h-4 text-[#00aaff] shrink-0" />
          <div>
            <h2 className="text-sm font-semibold text-white">Automated Site Bots</h2>
            <p className="text-[11px] text-[#777777]">
              Transparent helper bots labeled as <span className="font-mono text-[#aaaaaa]">WDNC-Bot</span> and <span className="font-mono text-[#aaaaaa]">AutoMod</span> — zero scraping or fake traffic.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void loadBots()}
          className="min-h-[40px] sm:min-h-[34px] px-3 text-xs bg-[#111111] hover:bg-[#1a1a1a] text-white border border-[#262626] inline-flex items-center gap-1.5 cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Refresh</span>
        </button>
      </div>

      {/* KPI Counters */}
      <div className="grid grid-cols-3 border border-[#202020] bg-[#0a0a0a] divide-x divide-[#1b1b1b]">
        <div className="px-4 py-3 text-center">
          <div className="text-[10px] uppercase tracking-wider text-[#666666]">Welcomes Sent</div>
          <div className="mt-0.5 text-lg font-mono font-semibold text-[#00aaff] tabular-nums">
            {stats.welcomesSent}
          </div>
        </div>
        <div className="px-4 py-3 text-center">
          <div className="text-[10px] uppercase tracking-wider text-[#666666]">AutoMod Flags</div>
          <div className="mt-0.5 text-lg font-mono font-semibold text-amber-400 tabular-nums">
            {stats.flagsCreated}
          </div>
        </div>
        <div className="px-4 py-3 text-center">
          <div className="text-[10px] uppercase tracking-wider text-[#666666]">Digests Posted</div>
          <div className="mt-0.5 text-lg font-mono font-semibold text-emerald-400 tabular-nums">
            {stats.digestsPublished}
          </div>
        </div>
      </div>

      {/* Three Bot Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* 1. Welcome Bot */}
        <section className="border border-[#202020] bg-[#0a0a0a] p-4 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2">
                <UserPlus className="w-4 h-4 text-[#00aaff]" />
                <div>
                  <h3 className="text-xs font-semibold text-white">Welcome Bot</h3>
                  <p className="text-[11px] text-[#777777]">Greets new accounts via bell notification</p>
                </div>
              </div>
              <button
                type="button"
                disabled={saving}
                aria-pressed={settings.welcomeBotEnabled}
                onClick={() => void handleSave({ welcomeBotEnabled: !settings.welcomeBotEnabled })}
                className={`min-h-[30px] px-2.5 text-[11px] border cursor-pointer shrink-0 ${
                  settings.welcomeBotEnabled
                    ? 'border-emerald-500/40 bg-[#0b1612] text-emerald-400'
                    : 'border-[#2a2a2a] bg-[#111111] text-[#888888]'
                }`}
              >
                {settings.welcomeBotEnabled ? 'On' : 'Off'}
              </button>
            </div>

            <div className="space-y-2.5">
              <div>
                <label className="block text-[10px] uppercase tracking-wider text-[#666666] mb-1">
                  Title
                </label>
                <input
                  type="text"
                  maxLength={80}
                  value={settings.welcomeTitle}
                  onChange={(e) =>
                    setSettings((s) => ({ ...s, welcomeTitle: e.target.value }))
                  }
                  className="w-full min-h-[38px] sm:min-h-[34px] px-2.5 bg-[#111111] border border-[#262626] text-xs text-white focus:outline-none focus:border-[#00aaff]"
                />
              </div>
              <div>
                <label className="block text-[10px] uppercase tracking-wider text-[#666666] mb-1">
                  Message
                </label>
                <textarea
                  rows={3}
                  maxLength={220}
                  value={settings.welcomeMessage}
                  onChange={(e) =>
                    setSettings((s) => ({ ...s, welcomeMessage: e.target.value }))
                  }
                  className="w-full px-2.5 py-2 bg-[#111111] border border-[#262626] text-xs text-white focus:outline-none focus:border-[#00aaff] resize-none"
                />
              </div>
              <div>
                <label className="block text-[10px] uppercase tracking-wider text-[#666666] mb-1">
                  Link Path
                </label>
                <input
                  type="text"
                  value={settings.welcomeLinkUrl}
                  onChange={(e) =>
                    setSettings((s) => ({ ...s, welcomeLinkUrl: e.target.value }))
                  }
                  className="w-full min-h-[38px] sm:min-h-[34px] px-2.5 bg-[#111111] border border-[#262626] font-mono text-xs text-white focus:outline-none focus:border-[#00aaff]"
                />
              </div>
            </div>
          </div>

          <button
            type="button"
            disabled={saving}
            onClick={() =>
              void handleSave({
                welcomeTitle: settings.welcomeTitle,
                welcomeMessage: settings.welcomeMessage,
                welcomeLinkUrl: settings.welcomeLinkUrl,
              })
            }
            className="w-full min-h-[40px] sm:min-h-[34px] bg-[#161616] hover:bg-[#222222] border border-[#2e2e2e] text-xs font-medium text-white cursor-pointer disabled:opacity-50"
          >
            {saving ? 'Saving...' : 'Save Welcome Message'}
          </button>
        </section>

        {/* 2. AutoMod Bot */}
        <section className="border border-[#202020] bg-[#0a0a0a] p-4 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-amber-400" />
                <div>
                  <h3 className="text-xs font-semibold text-white">AutoMod Bot</h3>
                  <p className="text-[11px] text-[#777777]">Auto-flags secrets & spam into Reports</p>
                </div>
              </div>
              <button
                type="button"
                disabled={saving}
                aria-pressed={settings.autoModEnabled}
                onClick={() => void handleSave({ autoModEnabled: !settings.autoModEnabled })}
                className={`min-h-[30px] px-2.5 text-[11px] border cursor-pointer shrink-0 ${
                  settings.autoModEnabled
                    ? 'border-emerald-500/40 bg-[#0b1612] text-emerald-400'
                    : 'border-[#2a2a2a] bg-[#111111] text-[#888888]'
                }`}
              >
                {settings.autoModEnabled ? 'On' : 'Off'}
              </button>
            </div>

            <div className="space-y-2.5 text-xs">
              <label className="flex items-center justify-between gap-3 border border-[#1a1a1a] bg-[#0e0e0e] px-3 py-2.5 cursor-pointer">
                <span className="text-[#cccccc]">Detect leaked API keys & tokens</span>
                <input
                  type="checkbox"
                  checked={settings.autoModSecrets}
                  onChange={(e) => void handleSave({ autoModSecrets: e.target.checked })}
                  className="accent-[#00aaff]"
                />
              </label>
              <label className="flex items-center justify-between gap-3 border border-[#1a1a1a] bg-[#0e0e0e] px-3 py-2.5 cursor-pointer">
                <span className="text-[#cccccc]">Detect spam floods & link blasts</span>
                <input
                  type="checkbox"
                  checked={settings.autoModSpam}
                  onChange={(e) => void handleSave({ autoModSpam: e.target.checked })}
                  className="accent-[#00aaff]"
                />
              </label>
              <label className="flex items-center justify-between gap-3 border border-[#1a1a1a] bg-[#0e0e0e] px-3 py-2.5 cursor-pointer">
                <span className="text-[#cccccc]">Auto-check incoming reports (spam & secrets)</span>
                <input
                  type="checkbox"
                  checked={settings.autoModCheckReports}
                  onChange={(e) => void handleSave({ autoModCheckReports: e.target.checked })}
                  className="accent-[#00aaff]"
                />
              </label>
              <label className="flex items-center justify-between gap-3 border border-[#1a1a1a] bg-[#0e0e0e] px-3 py-2.5 cursor-pointer">
                <span className="text-[#cccccc]">Smart report analysis (built-in, no API key)</span>
                <input
                  type="checkbox"
                  checked={settings.autoModAiEnabled}
                  onChange={(e) => void handleSave({ autoModAiEnabled: e.target.checked })}
                  className="accent-[#00aaff]"
                />
              </label>
              <label className="flex items-center justify-between gap-3 border border-[#1a1a1a] bg-[#0e0e0e] px-3 py-2.5 cursor-pointer">
                <span className="text-[#cccccc]">Auto-dismiss obvious spam & duplicate reports</span>
                <input
                  type="checkbox"
                  checked={settings.autoModAutoDismissSpam}
                  onChange={(e) => void handleSave({ autoModAutoDismissSpam: e.target.checked })}
                  className="accent-[#00aaff]"
                />
              </label>
              <label className="flex items-center justify-between gap-3 border border-[#1a1a1a] bg-[#0e0e0e] px-3 py-2.5 cursor-pointer">
                <span className="text-[#cccccc]">Auto-quarantine critical violations (locks private)</span>
                <input
                  type="checkbox"
                  checked={settings.autoModAutoQuarantineCritical}
                  onChange={(e) =>
                    void handleSave({ autoModAutoQuarantineCritical: e.target.checked })
                  }
                  className="accent-[#00aaff]"
                />
              </label>
              <p className="text-[11px] text-[#666666] leading-relaxed">
                Runs 100% automatically and locally on every new paste, incoming report, and open queue item with zero API key needed. Automatically notifies reporters when an action or dismissal is taken.
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={scanning}
            onClick={() => void handleRunScan()}
            className="w-full min-h-[40px] sm:min-h-[34px] bg-[#161616] hover:bg-[#222222] border border-[#2e2e2e] text-xs font-medium text-white inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <Play className="w-3.5 h-3.5 text-amber-400" />
            <span>{scanning ? 'Scanning...' : 'Run Scan Now'}</span>
          </button>
        </section>

        {/* 3. Daily Digest Bot */}
        <section className="border border-[#202020] bg-[#0a0a0a] p-4 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-emerald-400" />
                <div>
                  <h3 className="text-xs font-semibold text-white">Daily Digest Bot</h3>
                  <p className="text-[11px] text-[#777777]">Publishes real trending & tag recap</p>
                </div>
              </div>
              <button
                type="button"
                disabled={saving}
                aria-pressed={settings.digestBotEnabled}
                onClick={() => void handleSave({ digestBotEnabled: !settings.digestBotEnabled })}
                className={`min-h-[30px] px-2.5 text-[11px] border cursor-pointer shrink-0 ${
                  settings.digestBotEnabled
                    ? 'border-emerald-500/40 bg-[#0b1612] text-emerald-400'
                    : 'border-[#2a2a2a] bg-[#111111] text-[#888888]'
                }`}
              >
                {settings.digestBotEnabled ? 'On' : 'Off'}
              </button>
            </div>

            <div className="space-y-2.5 text-xs">
              <label className="flex items-center justify-between gap-3 border border-[#1a1a1a] bg-[#0e0e0e] px-3 py-2.5 cursor-pointer">
                <span className="text-[#cccccc]">Pin published digest paste</span>
                <input
                  type="checkbox"
                  checked={settings.digestPinPost}
                  onChange={(e) => void handleSave({ digestPinPost: e.target.checked })}
                  className="accent-[#00aaff]"
                />
              </label>
              <div className="border border-[#1a1a1a] bg-[#0e0e0e] px-3 py-2.5 text-[11px] text-[#888888] flex items-center justify-between gap-2">
                <span>Last published</span>
                <span className="font-mono text-[#cccccc]">
                  {formatShortTime(settings.digestLastRunAt)}
                </span>
              </div>
              <p className="text-[11px] text-[#666666] leading-relaxed">
                Generates a Markdown recap clearly signed by <span className="font-mono text-[#999999]">WDNC-Bot</span> with live pastes, views, upvotes, and top tags.
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={publishing}
            onClick={() => void handlePublishDigest()}
            className="w-full min-h-[40px] sm:min-h-[34px] bg-[#00aaff] hover:bg-[#19b3ff] text-xs font-semibold text-black inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <FileText className="w-3.5 h-3.5" />
            <span>{publishing ? 'Publishing...' : 'Publish Digest Now'}</span>
          </button>
        </section>
      </div>

      {/* Bot Activity Log */}
      <section className="border border-[#202020] bg-[#0a0a0a] overflow-hidden">
        <div className="px-4 py-2.5 border-b border-[#1a1a1a] bg-[#0f0f0f] flex items-center justify-between">
          <h3 className="text-xs font-semibold text-white">Bot Activity Log</h3>
          <span className="text-[11px] font-mono text-[#666666] tabular-nums">
            {logs.length} events
          </span>
        </div>
        {logs.length === 0 ? (
          <div className="px-4 py-10 text-center text-xs text-[#666666]">
            No bot actions recorded yet. Run an AutoMod scan or publish a Daily Digest to see it here!
          </div>
        ) : (
          <div className="divide-y divide-[#161616] max-h-[320px] overflow-y-auto">
            {logs.map((entry) => (
              <div
                key={entry.id}
                className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs hover:bg-[#101010]"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className={`font-mono text-[10px] font-semibold shrink-0 ${
                      entry.bot === 'AutoMod'
                        ? 'text-amber-400'
                        : entry.bot === 'DigestBot'
                          ? 'text-emerald-400'
                          : 'text-[#00aaff]'
                    }`}
                  >
                    {entry.bot}
                  </span>
                  <span className="text-white truncate">{entry.action}</span>
                  <span className="text-[#666666] font-mono text-[11px] truncate">
                    {entry.target}
                  </span>
                </div>
                <span className="text-[11px] font-mono text-[#666666] whitespace-nowrap tabular-nums">
                  {formatShortTime(entry.createdAt)}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
