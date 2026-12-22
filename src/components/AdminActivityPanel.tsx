import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Download,
  Eye,
  Monitor,
  MousePointerClick,
  Move,
  RefreshCw,
  Search,
  Smartphone,
  Tablet,
  Trash2,
  X,
} from 'lucide-react';
import { ActivityAdminResponse, ActivityEventType } from '../types';
import { api } from '../utils/api';

interface AdminActivityPanelProps {
  authToken?: string | null;
  isFullAdmin: boolean;
  onSelectUser: (username: string) => void;
  showToast: (message: string, type?: 'success' | 'error') => void;
}

type ActivitySubTab = 'feed' | 'heatmap' | 'sessions' | 'pages';
type HeatmapLayer = 'both' | 'clicks' | 'moves';

const EVENT_TYPE_META: Record<
  ActivityEventType,
  { label: string; color: string; short: string }
> = {
  pageview: { label: 'Page Views', color: 'text-[#00aaff]', short: 'VIEW' },
  click: { label: 'Clicks', color: 'text-emerald-400', short: 'CLICK' },
  move: { label: 'Pointer Moves', color: 'text-[#999999]', short: 'MOVE' },
  scroll: { label: 'Scrolls', color: 'text-amber-400', short: 'SCROLL' },
  copy: { label: 'Copies', color: 'text-purple-400', short: 'COPY' },
  focus: { label: 'Focus / Idle', color: 'text-[#777777]', short: 'FOCUS' },
  error: { label: 'JS Errors', color: 'text-red-400', short: 'ERROR' },
};

function formatTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

function formatDuration(ms: number): string {
  if (ms < 1000) return `${ms}ms`;
  const s = Math.round(ms / 1000);
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  return `${m}m ${s % 60}s`;
}

function formatRelative(iso: string): string {
  const diff = Math.max(0, Date.now() - new Date(iso).getTime());
  if (diff < 10_000) return 'just now';
  if (diff < 60_000) return `${Math.floor(diff / 1000)}s ago`;
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)}m ago`;
  return `${Math.floor(diff / 3_600_000)}h ago`;
}

function escapeCsvCell(raw: string): string {
  const str = String(raw ?? '');
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${safe.replace(/"/g, '""')}"`;
}

const EMPTY_DATA: ActivityAdminResponse = {
  events: [],
  sessions: [],
  pages: [],
  heatmapPoints: [],
  topTargets: [],
  stats: {
    totalEvents: 0,
    activeNow: 0,
    totalSessions: 0,
    totalPageViews: 0,
    totalClicks: 0,
    totalMoves: 0,
    totalCopies: 0,
    totalErrors: 0,
    avgScrollPct: 0,
  },
};

export const AdminActivityPanel: React.FC<AdminActivityPanelProps> = ({
  authToken,
  isFullAdmin,
  onSelectUser,
  showToast,
}) => {
  const [data, setData] = useState<ActivityAdminResponse>(EMPTY_DATA);
  const [loading, setLoading] = useState(true);
  const [autoLive, setAutoLive] = useState(true);
  const [subTab, setSubTab] = useState<ActivitySubTab>('feed');
  const [typeFilter, setTypeFilter] = useState<'all' | ActivityEventType>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [sessionFilter, setSessionFilter] = useState<string | null>(null);
  const [heatmapPath, setHeatmapPath] = useState<string>('all');
  const [heatmapLayer, setHeatmapLayer] = useState<HeatmapLayer>('both');
  const [clearing, setClearing] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const loadActivity = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      try {
        const res = await api.getAdminActivity(authToken, 600);
        setData(res);
      } catch (err) {
        if (!silent) {
          showToast(
            err instanceof Error ? err.message : 'Failed to load activity tracking data',
            'error'
          );
        }
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [authToken, showToast]
  );

  useEffect(() => {
    void loadActivity(false);
  }, [loadActivity]);

  useEffect(() => {
    if (!autoLive) return;
    const id = window.setInterval(() => {
      void loadActivity(true);
    }, 4000);
    return () => window.clearInterval(id);
  }, [autoLive, loadActivity]);

  const availablePaths = useMemo(() => {
    const set = new Set<string>();
    for (const p of data.pages) set.add(p.path);
    for (const pt of data.heatmapPoints) set.add(pt.path);
    return [...set].sort();
  }, [data.pages, data.heatmapPoints]);

  const filteredEvents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return data.events.filter((ev) => {
      if (sessionFilter && ev.sessionId !== sessionFilter) return false;
      if (typeFilter !== 'all' && ev.type !== typeFilter) return false;
      if (!q) return true;
      return (
        (ev.username || 'guest').toLowerCase().includes(q) ||
        ev.sessionId.toLowerCase().includes(q) ||
        ev.path.toLowerCase().includes(q) ||
        (ev.label || '').toLowerCase().includes(q) ||
        (ev.target || '').toLowerCase().includes(q) ||
        ev.type.toLowerCase().includes(q)
      );
    });
  }, [data.events, sessionFilter, typeFilter, searchQuery]);

  const filteredHeatmap = useMemo(() => {
    return data.heatmapPoints.filter((pt) => {
      if (heatmapPath !== 'all' && pt.path !== heatmapPath) return false;
      if (heatmapLayer === 'clicks' && pt.type !== 'click') return false;
      if (heatmapLayer === 'moves' && pt.type !== 'move') return false;
      return true;
    });
  }, [data.heatmapPoints, heatmapPath, heatmapLayer]);

  const filteredTopTargets = useMemo(() => {
    if (heatmapPath === 'all') return data.topTargets;
    return data.topTargets.filter((t) => t.path === heatmapPath);
  }, [data.topTargets, heatmapPath]);

  // Draw crisp click & pointer movement heatmap on canvas
  useEffect(() => {
    if (subTab !== 'heatmap') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = 960;
    const h = 540;
    canvas.width = w;
    canvas.height = h;

    ctx.fillStyle = '#050505';
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = '#141414';
    ctx.lineWidth = 1;
    for (let x = 1; x < 12; x++) {
      const px = (w / 12) * x;
      ctx.beginPath();
      ctx.moveTo(px, 0);
      ctx.lineTo(px, h);
      ctx.stroke();
    }
    for (let y = 1; y < 8; y++) {
      const py = (h / 8) * y;
      ctx.beginPath();
      ctx.moveTo(0, py);
      ctx.lineTo(w, py);
      ctx.stroke();
    }

    ctx.strokeStyle = '#222222';
    ctx.beginPath();
    ctx.moveTo(0, 38);
    ctx.lineTo(w, 38);
    ctx.stroke();

    const moves = filteredHeatmap.filter((p) => p.type === 'move');
    if (moves.length > 0) {
      ctx.save();
      ctx.strokeStyle = 'rgba(0, 170, 255, 0.14)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      for (let i = 0; i < moves.length; i++) {
        const px = (moves[i].x / 100) * w;
        const py = (moves[i].y / 100) * h;
        if (i === 0) {
          ctx.moveTo(px, py);
        } else {
          const prevX = (moves[i - 1].x / 100) * w;
          const prevY = (moves[i - 1].y / 100) * h;
          const dist = Math.hypot(px - prevX, py - prevY);
          if (dist < 260) {
            ctx.lineTo(px, py);
          } else {
            ctx.moveTo(px, py);
          }
        }
      }
      ctx.stroke();
      ctx.restore();

      for (const m of moves) {
        const px = (m.x / 100) * w;
        const py = (m.y / 100) * h;
        const grad = ctx.createRadialGradient(px, py, 0, px, py, 24);
        grad.addColorStop(0, 'rgba(0, 170, 255, 0.22)');
        grad.addColorStop(1, 'rgba(0, 170, 255, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(px, py, 24, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    const clicks = filteredHeatmap.filter((p) => p.type === 'click');
    for (const c of clicks) {
      const px = (c.x / 100) * w;
      const py = (c.y / 100) * h;
      const grad = ctx.createRadialGradient(px, py, 0, px, py, 22);
      grad.addColorStop(0, 'rgba(52, 211, 153, 0.55)');
      grad.addColorStop(0.45, 'rgba(245, 158, 11, 0.22)');
      grad.addColorStop(1, 'rgba(245, 158, 11, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(px, py, 22, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = 'rgba(255, 255, 255, 0.75)';
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.arc(px, py, 4.5, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = '#34d399';
      ctx.beginPath();
      ctx.arc(px, py, 2, 0, Math.PI * 2);
      ctx.fill();
    }
  }, [subTab, filteredHeatmap]);

  const handleClear = async () => {
    if (!isFullAdmin || clearing) return;
    setClearing(true);
    try {
      await api.clearAdminActivity(authToken);
      setData(EMPTY_DATA);
      setSessionFilter(null);
      showToast('Activity tracking data cleared', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to clear tracking data', 'error');
    } finally {
      setClearing(false);
    }
  };

  const handleExportCsv = () => {
    const header = [
      'Timestamp',
      'Session',
      'User',
      'Rank',
      'Type',
      'Path',
      'Target',
      'Label',
      'X%',
      'Y%',
      'Scroll%',
      'Viewport',
      'Device',
      'DurationMs',
    ].join(',');
    const rows = filteredEvents.map((ev) =>
      [
        ev.createdAt,
        ev.sessionId,
        ev.username || 'Guest',
        ev.userRank || '',
        ev.type,
        ev.path,
        ev.target || '',
        ev.label || '',
        ev.x ?? '',
        ev.y ?? '',
        ev.scrollPct ?? '',
        ev.viewport || '',
        ev.device || '',
        ev.durationMs ?? '',
      ]
        .map((c) => escapeCsvCell(String(c)))
        .join(',')
    );
    const blob = new Blob([[header, ...rows].join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `wdnc-activity-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(`Exported ${filteredEvents.length} events to CSV`, 'success');
  };

  const deviceIcon = (dev: 'desktop' | 'tablet' | 'mobile') => {
    if (dev === 'mobile') return <Smartphone className="w-3.5 h-3.5" />;
    if (dev === 'tablet') return <Tablet className="w-3.5 h-3.5" />;
    return <Monitor className="w-3.5 h-3.5" />;
  };

  return (
    <div className="space-y-4">
      {/* Top Controls Bar */}
      <div className="border border-[#202020] bg-[#0a0a0a] p-3.5 sm:p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <Activity className="w-4 h-4 text-[#00aaff] shrink-0" />
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-white">Live Visitor Tracking</h2>
            <p className="text-[11px] text-[#777777]">
              Tracks clicks, pointer movement paths, pageviews, scroll depth, copies, focus/idle, and client errors (never passwords or input text).
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setAutoLive((v) => !v)}
            className={`min-h-[40px] sm:min-h-[34px] px-3 text-xs border inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
              autoLive
                ? 'border-emerald-500/40 bg-[#0b1612] text-emerald-400'
                : 'border-[#262626] bg-[#111111] text-[#888888] hover:text-white'
            }`}
          >
            <span
              className={`h-2 w-2 rounded-full ${
                autoLive ? 'bg-emerald-400 animate-pulse' : 'bg-[#555555]'
              }`}
            />
            <span>{autoLive ? 'Live (4s)' : 'Paused'}</span>
          </button>

          <button
            type="button"
            onClick={() => void loadActivity(false)}
            disabled={loading}
            className="min-h-[40px] sm:min-h-[34px] px-3 text-xs bg-[#111111] hover:bg-[#1a1a1a] text-white border border-[#262626] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>

          <button
            type="button"
            onClick={handleExportCsv}
            disabled={filteredEvents.length === 0}
            className="min-h-[40px] sm:min-h-[34px] px-3 text-xs bg-[#111111] hover:bg-[#1a1a1a] text-[#cccccc] hover:text-white border border-[#262626] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
          >
            <Download className="w-3.5 h-3.5" />
            <span>CSV</span>
          </button>

          {isFullAdmin && (
            <button
              type="button"
              onClick={() => void handleClear()}
              disabled={clearing || data.stats.totalEvents === 0}
              className="min-h-[40px] sm:min-h-[34px] px-3 text-xs bg-[#180c0c] hover:bg-[#241010] text-red-400 border border-[#3d1c1c] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Clear</span>
            </button>
          )}
        </div>
      </div>

      {/* KPI Counters Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 border border-[#202020] bg-[#0a0a0a] divide-y sm:divide-y-0 divide-x divide-[#1b1b1b]">
        {[
          { label: 'Active Now', value: data.stats.activeNow, tone: 'text-emerald-400' },
          { label: 'Sessions', value: data.stats.totalSessions, tone: 'text-white' },
          { label: 'Page Views', value: data.stats.totalPageViews, tone: 'text-[#00aaff]' },
          { label: 'Clicks', value: data.stats.totalClicks, tone: 'text-emerald-400' },
          { label: 'Moves', value: data.stats.totalMoves, tone: 'text-[#cccccc]' },
          { label: 'Avg Scroll', value: `${data.stats.avgScrollPct}%`, tone: 'text-amber-400' },
          { label: 'Copies', value: data.stats.totalCopies, tone: 'text-purple-400' },
          {
            label: 'JS Errors',
            value: data.stats.totalErrors,
            tone: data.stats.totalErrors > 0 ? 'text-red-400' : 'text-[#777777]',
          },
        ].map((k) => (
          <div key={k.label} className="px-3 py-2.5 text-center sm:text-left">
            <div className="text-[10px] uppercase tracking-wider text-[#666666]">{k.label}</div>
            <div className={`mt-0.5 text-base font-mono font-semibold tabular-nums ${k.tone}`}>
              {k.value}
            </div>
          </div>
        ))}
      </div>

      {/* Sub-Tabs */}
      <div className="flex items-center gap-1 overflow-x-auto border-b border-[#202020]">
        {(
          [
            { id: 'feed', label: 'Live Feed', count: filteredEvents.length, icon: <Activity className="w-3.5 h-3.5" /> },
            { id: 'heatmap', label: 'Heatmap & Trails', count: filteredHeatmap.length, icon: <MousePointerClick className="w-3.5 h-3.5" /> },
            { id: 'sessions', label: 'Sessions', count: data.sessions.length, icon: <Eye className="w-3.5 h-3.5" /> },
            { id: 'pages', label: 'Top Pages', count: data.pages.length, icon: <Move className="w-3.5 h-3.5" /> },
          ] as { id: ActivitySubTab; label: string; count: number; icon: React.ReactNode }[]
        ).map((tab) => {
          const active = subTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubTab(tab.id)}
              className={`shrink-0 min-h-[42px] sm:min-h-[36px] px-3.5 text-xs font-medium inline-flex items-center gap-1.5 border-b-2 transition-colors cursor-pointer ${
                active
                  ? 'border-[#00aaff] text-white bg-[#101010]'
                  : 'border-transparent text-[#888888] hover:text-white'
              }`}
            >
              {tab.icon}
              <span>{tab.label}</span>
              <span className="text-[10px] font-mono text-[#666666] tabular-nums">
                {tab.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Active Session Filter Banner */}
      {sessionFilter && subTab === 'feed' && (
        <div className="flex items-center justify-between gap-2 border border-[#00aaff]/40 bg-[#0b1318] px-3.5 py-2 text-xs text-white">
          <span className="truncate">
            Replaying session <span className="font-mono text-[#00aaff]">{sessionFilter}</span>
          </span>
          <button
            type="button"
            onClick={() => setSessionFilter(null)}
            className="text-[11px] text-[#999999] hover:text-white inline-flex items-center gap-1 cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" />
            <span>Clear filter</span>
          </button>
        </div>
      )}

      {/* SUB-TAB: LIVE EVENT FEED */}
      {subTab === 'feed' && (
        <div className="border border-[#202020] bg-[#0a0a0a] overflow-hidden">
          <div className="p-3 border-b border-[#1a1a1a] flex flex-col sm:flex-row sm:items-center gap-2.5">
            <div className="relative flex-1 min-w-0">
              <Search className="w-3.5 h-3.5 text-[#666666] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter by user, route, button label, target, session..."
                className="w-full min-h-[42px] sm:min-h-[34px] pl-9 pr-3 bg-[#111111] border border-[#262626] text-base sm:text-xs text-white placeholder-[#555555] focus:outline-none focus:border-[#00aaff]"
              />
            </div>

            <div className="flex items-center gap-1 overflow-x-auto">
              {(
                ['all', 'click', 'pageview', 'move', 'scroll', 'copy', 'focus', 'error'] as const
              ).map((t) => {
                const active = typeFilter === t;
                return (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setTypeFilter(t)}
                    className={`shrink-0 min-h-[36px] sm:min-h-[30px] px-2.5 text-[11px] border cursor-pointer transition-colors ${
                      active
                        ? 'border-[#00aaff] bg-[#0b1318] text-white font-medium'
                        : 'border-[#222222] bg-[#111111] text-[#888888] hover:text-white'
                    }`}
                  >
                    {t === 'all' ? 'All' : EVENT_TYPE_META[t].label}
                  </button>
                );
              })}
            </div>
          </div>

          {filteredEvents.length === 0 ? (
            <div className="px-4 py-12 text-center text-xs text-[#666666]">
              No tracked events match your current filter yet. Interact with the site and refresh!
            </div>
          ) : (
            <div className="overflow-x-auto max-h-[540px] overflow-y-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#101010] border-b border-[#1c1c1c] text-[10px] uppercase tracking-wider text-[#777777] sticky top-0">
                  <tr>
                    <th className="py-2 px-3">Time</th>
                    <th className="py-2 px-3">Type</th>
                    <th className="py-2 px-3">Actor</th>
                    <th className="py-2 px-3">Page</th>
                    <th className="py-2 px-3">Detail / Element</th>
                    <th className="py-2 px-3 text-right">Coords / Meta</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#151515]">
                  {filteredEvents.slice(0, 250).map((ev) => {
                    const meta = EVENT_TYPE_META[ev.type];
                    return (
                      <tr key={ev.id} className="hover:bg-[#111111] transition-colors">
                        <td className="py-2 px-3 font-mono text-[11px] text-[#777777] whitespace-nowrap tabular-nums">
                          {formatTime(ev.createdAt)}
                        </td>
                        <td className="py-2 px-3 whitespace-nowrap">
                          <span className={`font-mono text-[10px] font-semibold ${meta.color}`}>
                            {meta.short}
                          </span>
                        </td>
                        <td className="py-2 px-3 whitespace-nowrap">
                          {ev.username ? (
                            <button
                              type="button"
                              onClick={() => onSelectUser(ev.username!)}
                              className="text-white hover:text-[#00aaff] hover:underline cursor-pointer font-medium"
                            >
                              {ev.username}
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setSessionFilter(ev.sessionId)}
                              className="font-mono text-[11px] text-[#777777] hover:text-white cursor-pointer"
                              title="Click to replay session"
                            >
                              {ev.sessionId.slice(0, 8)}
                            </button>
                          )}
                        </td>
                        <td className="py-2 px-3 font-mono text-[11px] text-[#bbbbbb] max-w-[160px] truncate">
                          {ev.path}
                        </td>
                        <td className="py-2 px-3 text-[#d4d4d8] max-w-[260px] truncate">
                          {ev.target && ev.type === 'click' && (
                            <span className="text-[#666666] font-mono mr-1.5">&lt;{ev.target}&gt;</span>
                          )}
                          {ev.label || (ev.type === 'move' ? 'Pointer moved' : '—')}
                        </td>
                        <td className="py-2 px-3 text-right font-mono text-[11px] text-[#777777] whitespace-nowrap tabular-nums">
                          {ev.x !== undefined && ev.y !== undefined
                            ? `${Math.round(ev.x)}%, ${Math.round(ev.y)}%`
                            : ev.scrollPct !== undefined
                              ? `${ev.scrollPct}% depth`
                              : ev.durationMs !== undefined && ev.durationMs > 0
                                ? formatDuration(ev.durationMs)
                                : ev.viewport || '—'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* SUB-TAB: HEATMAP & MOVEMENT TRAILS */}
      {subTab === 'heatmap' && (
        <div className="space-y-4">
          <div className="border border-[#202020] bg-[#0a0a0a] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={heatmapPath}
                  onChange={(e) => setHeatmapPath(e.target.value)}
                  aria-label="Filter heatmap by route"
                  className="min-h-[40px] sm:min-h-[32px] px-2.5 bg-[#111111] border border-[#262626] text-xs text-white focus:outline-none focus:border-[#00aaff]"
                >
                  <option value="all">All Pages ({data.heatmapPoints.length} pts)</option>
                  {availablePaths.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>

                <div className="inline-flex border border-[#242424] bg-[#0e0e0e]">
                  {(
                    [
                      { id: 'both', label: 'Clicks + Trails' },
                      { id: 'clicks', label: 'Clicks Only' },
                      { id: 'moves', label: 'Moves Only' },
                    ] as { id: HeatmapLayer; label: string }[]
                  ).map((layer) => (
                    <button
                      key={layer.id}
                      type="button"
                      onClick={() => setHeatmapLayer(layer.id)}
                      className={`min-h-[38px] sm:min-h-[30px] px-2.5 text-[11px] cursor-pointer transition-colors ${
                        heatmapLayer === layer.id
                          ? 'bg-[#1a262e] text-[#00aaff] font-medium'
                          : 'text-[#888888] hover:text-white'
                      }`}
                    >
                      {layer.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center gap-3 text-[11px] text-[#777777]">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" />
                  Clicks
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-[#00aaff]" />
                  Pointer movement
                </span>
              </div>
            </div>

            <div className="relative border border-[#222222] bg-[#050505] overflow-hidden">
              <canvas
                ref={canvasRef}
                className="w-full h-auto block aspect-[16/9]"
              />
              {filteredHeatmap.length === 0 && (
                <div className="absolute inset-0 flex items-center justify-center text-xs text-[#666666]">
                  No click or movement coordinates recorded for this filter yet.
                </div>
              )}
            </div>
          </div>

          <div className="border border-[#202020] bg-[#0a0a0a] p-4 space-y-3">
            <h3 className="text-xs font-semibold text-white">Top Clicked Elements</h3>
            {filteredTopTargets.length === 0 ? (
              <p className="text-xs text-[#666666]">No clicked elements logged yet.</p>
            ) : (
              <div className="space-y-2">
                {filteredTopTargets.map((item, idx) => {
                  const maxCount = filteredTopTargets[0]?.count || 1;
                  const pct = Math.max(4, Math.round((item.count / maxCount) * 100));
                  return (
                    <div key={`${item.path}-${item.label}-${idx}`} className="space-y-1">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <div className="min-w-0 truncate">
                          <span className="text-[#666666] font-mono mr-1.5">
                            &lt;{item.target}&gt;
                          </span>
                          <span className="text-white">{item.label}</span>
                          <span className="text-[11px] text-[#666666] font-mono ml-2">
                            {item.path}
                          </span>
                        </div>
                        <span className="font-mono text-emerald-400 tabular-nums shrink-0">
                          {item.count}
                        </span>
                      </div>
                      <div className="h-1 bg-[#161616] overflow-hidden">
                        <div
                          className="h-full bg-emerald-500/70"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* SUB-TAB: SESSIONS */}
      {subTab === 'sessions' && (
        <div className="border border-[#202020] bg-[#0a0a0a] overflow-hidden">
          {data.sessions.length === 0 ? (
            <div className="px-4 py-12 text-center text-xs text-[#666666]">
              No active or historical sessions recorded yet.
            </div>
          ) : (
            <div className="divide-y divide-[#171717]">
              {data.sessions.map((s) => (
                <div
                  key={s.sessionId}
                  className="px-4 py-3 flex flex-wrap items-center justify-between gap-3 hover:bg-[#101010] transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="text-[#777777] shrink-0">{deviceIcon(s.device)}</span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        {s.username ? (
                          <button
                            type="button"
                            onClick={() => onSelectUser(s.username!)}
                            className="text-xs font-semibold text-white hover:text-[#00aaff] hover:underline cursor-pointer"
                          >
                            {s.username}
                          </button>
                        ) : (
                          <span className="font-mono text-xs text-[#cccccc]">
                            Guest {s.sessionId.slice(0, 8)}
                          </span>
                        )}
                        {s.isActiveNow && (
                          <span className="text-[10px] text-emerald-400 font-medium inline-flex items-center gap-1">
                            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                            live
                          </span>
                        )}
                        <span className="font-mono text-[11px] text-[#777777]">
                          {s.viewport}
                        </span>
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] text-[#777777] tabular-nums">
                        <span className="font-mono text-[#aaaaaa]">{s.currentPath}</span>
                        <span>· {s.pageViews} views</span>
                        <span>· {s.clicks} clicks</span>
                        <span>· {s.moves} moves</span>
                        <span>· {s.maxScrollPct}% scroll</span>
                        {s.errors > 0 && (
                          <span className="text-red-400 inline-flex items-center gap-1">
                            <AlertTriangle className="w-3 h-3" />
                            {s.errors} err
                          </span>
                        )}
                        <span>· seen {formatRelative(s.lastSeenAt)}</span>
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setSessionFilter(s.sessionId);
                      setSubTab('feed');
                    }}
                    className="min-h-[38px] sm:min-h-[30px] px-3 text-[11px] border border-[#2a2a2a] bg-[#121212] hover:bg-[#1a1a1a] hover:border-[#00aaff] text-white cursor-pointer"
                  >
                    Replay Timeline
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* SUB-TAB: TOP PAGES */}
      {subTab === 'pages' && (
        <div className="border border-[#202020] bg-[#0a0a0a] overflow-x-auto">
          {data.pages.length === 0 ? (
            <div className="px-4 py-12 text-center text-xs text-[#666666]">
              No page analytics recorded yet.
            </div>
          ) : (
            <table className="w-full text-left text-xs">
              <thead className="bg-[#101010] border-b border-[#1c1c1c] text-[10px] uppercase tracking-wider text-[#777777]">
                <tr>
                  <th className="py-2.5 px-4">Route</th>
                  <th className="py-2.5 px-3 text-right">Views</th>
                  <th className="py-2.5 px-3 text-right">Sessions</th>
                  <th className="py-2.5 px-3 text-right">Clicks</th>
                  <th className="py-2.5 px-3 text-right">Moves</th>
                  <th className="py-2.5 px-3 text-right">Avg Scroll</th>
                  <th className="py-2.5 px-3 text-right">Errors</th>
                  <th className="py-2.5 px-4 text-right">Heatmap</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#151515] tabular-nums">
                {data.pages.map((p) => (
                  <tr key={p.path} className="hover:bg-[#111111]">
                    <td className="py-2.5 px-4 font-mono text-white">{p.path}</td>
                    <td className="py-2.5 px-3 text-right font-mono text-[#00aaff]">{p.views}</td>
                    <td className="py-2.5 px-3 text-right font-mono text-[#cccccc]">
                      {p.uniqueSessions}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-emerald-400">
                      {p.clicks}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-[#999999]">
                      {p.moves}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-amber-400">
                      {p.avgScrollPct}%
                    </td>
                    <td
                      className={`py-2.5 px-3 text-right font-mono ${
                        p.errors > 0 ? 'text-red-400' : 'text-[#555555]'
                      }`}
                    >
                      {p.errors}
                    </td>
                    <td className="py-2.5 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => {
                          setHeatmapPath(p.path);
                          setSubTab('heatmap');
                        }}
                        className="text-[11px] text-[#00aaff] hover:underline cursor-pointer"
                      >
                        View
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}
    </div>
  );
};
