import { ActivityEventType } from '../types';

interface QueuedEvent {
  type: ActivityEventType;
  path: string;
  label?: string;
  target?: string;
  x?: number;
  y?: number;
  scrollPct?: number;
  durationMs?: number;
  ts: number;
}

const SESSION_KEY = 'wdnc_track_sid';
const FLUSH_INTERVAL_MS = 3500;
const MOVE_SAMPLE_MS = 450;
const MOVE_MIN_DELTA_PCT = 3;
const MAX_QUEUE_SIZE = 80;
const IDLE_TIMEOUT_MS = 45000;

function getOrCreateSessionId(): string {
  try {
    const existing = window.sessionStorage.getItem(SESSION_KEY);
    if (existing && /^[a-zA-Z0-9_-]{6,64}$/.test(existing)) {
      return existing;
    }
    const randomPart =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID().replace(/-/g, '').slice(0, 16)
        : Math.random().toString(36).slice(2, 14) + Date.now().toString(36).slice(-4);
    const sid = `s_${randomPart}`;
    window.sessionStorage.setItem(SESSION_KEY, sid);
    return sid;
  } catch {
    return `s_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  }
}

function getDeviceType(width: number): 'desktop' | 'tablet' | 'mobile' {
  if (width < 640) return 'mobile';
  if (width < 1024) return 'tablet';
  return 'desktop';
}

function getSafeElementInfo(el: EventTarget | null): { target: string; label?: string } {
  if (!(el instanceof Element)) return { target: 'window' };
  const interactive = el.closest('button, a, [role="button"], [role="tab"], input, select, textarea') || el;
  const tag = interactive.tagName.toLowerCase();

  // Never read values or text inside sensitive inputs or password fields
  if (tag === 'input') {
    const inputEl = interactive as HTMLInputElement;
    const type = (inputEl.type || 'text').toLowerCase();
    const aria = inputEl.getAttribute('aria-label') || inputEl.placeholder || '';
    const safeName = type === 'password' ? 'password field' : aria.slice(0, 60) || `${type} input`;
    return { target: `input:${type}`, label: safeName };
  }
  if (tag === 'textarea') {
    const aria = interactive.getAttribute('aria-label') || interactive.getAttribute('placeholder') || 'textarea';
    return { target: 'textarea', label: aria.slice(0, 60) };
  }
  if (tag === 'select') {
    const aria = interactive.getAttribute('aria-label') || 'dropdown';
    return { target: 'select', label: aria.slice(0, 60) };
  }

  const explicitLabel =
    interactive.getAttribute('aria-label') ||
    interactive.getAttribute('title') ||
    (interactive as HTMLElement).innerText ||
    interactive.textContent ||
    '';

  const cleaned = explicitLabel.replace(/\s+/g, ' ').trim().slice(0, 80);
  return { target: tag, label: cleaned || undefined };
}

class ActivityTracker {
  private sessionId = '';
  private queue: QueuedEvent[] = [];
  private authToken: string | null = null;
  private started = false;
  private flushTimer: number | null = null;
  private idleTimer: number | null = null;
  private isIdle = false;
  private currentPath = '/';
  private pageEnteredAt = 0;
  private scrollMilestones = new Set<number>();
  private lastMoveAt = 0;
  private lastMoveX = -100;
  private lastMoveY = -100;
  private cleanupFns: (() => void)[] = [];

  public start(getAuthToken: () => string | null): void {
    if (this.started || typeof window === 'undefined') return;
    this.started = true;
    this.sessionId = getOrCreateSessionId();
    this.authToken = getAuthToken();
    this.currentPath = window.location.pathname || '/';
    this.pageEnteredAt = Date.now();

    this.enqueue({
      type: 'pageview',
      path: this.currentPath,
      label: document.title || 'WDNC',
      ts: Date.now(),
    });

    const markActive = () => {
      if (this.isIdle) {
        this.isIdle = false;
        this.enqueue({
          type: 'focus',
          path: this.currentPath,
          label: 'active (returned from idle)',
          target: 'document',
          ts: Date.now(),
        });
      }
      if (this.idleTimer !== null) window.clearTimeout(this.idleTimer);
      this.idleTimer = window.setTimeout(() => {
        this.isIdle = true;
        this.enqueue({
          type: 'focus',
          path: this.currentPath,
          label: 'idle (45s inactive)',
          target: 'document',
          ts: Date.now(),
        });
      }, IDLE_TIMEOUT_MS);
    };

    const onClick = (e: MouseEvent) => {
      markActive();
      const vw = Math.max(1, window.innerWidth);
      const vh = Math.max(1, window.innerHeight);
      const x = Math.max(0, Math.min(100, (e.clientX / vw) * 100));
      const y = Math.max(0, Math.min(100, (e.clientY / vh) * 100));
      const info = getSafeElementInfo(e.target);
      this.enqueue({
        type: 'click',
        path: this.currentPath,
        target: info.target,
        label: info.label,
        x,
        y,
        ts: Date.now(),
      });
    };

    const onPointerMove = (e: PointerEvent) => {
      const now = Date.now();
      if (now - this.lastMoveAt < MOVE_SAMPLE_MS) return;
      const vw = Math.max(1, window.innerWidth);
      const vh = Math.max(1, window.innerHeight);
      const x = Math.max(0, Math.min(100, (e.clientX / vw) * 100));
      const y = Math.max(0, Math.min(100, (e.clientY / vh) * 100));
      if (
        Math.abs(x - this.lastMoveX) < MOVE_MIN_DELTA_PCT &&
        Math.abs(y - this.lastMoveY) < MOVE_MIN_DELTA_PCT
      ) {
        return;
      }
      this.lastMoveAt = now;
      this.lastMoveX = x;
      this.lastMoveY = y;
      markActive();
      this.enqueue({
        type: 'move',
        path: this.currentPath,
        x,
        y,
        target: 'pointer',
        ts: now,
      });
    };

    const onScroll = () => {
      const docHeight = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      if (docHeight <= 20) return;
      const pct = Math.max(0, Math.min(100, Math.round((window.scrollY / docHeight) * 100)));
      const milestones = [25, 50, 75, 100];
      for (const m of milestones) {
        if (pct >= m && !this.scrollMilestones.has(m)) {
          this.scrollMilestones.add(m);
          this.enqueue({
            type: 'scroll',
            path: this.currentPath,
            scrollPct: m,
            label: `Scrolled to ${m}%`,
            target: 'window',
            ts: Date.now(),
          });
        }
      }
    };

    const onCopy = (e: ClipboardEvent) => {
      const info = getSafeElementInfo(e.target);
      this.enqueue({
        type: 'copy',
        path: this.currentPath,
        target: info.target,
        label: `Copied from ${info.target}`,
        ts: Date.now(),
      });
    };

    const onVisibility = () => {
      this.enqueue({
        type: 'focus',
        path: this.currentPath,
        label: document.hidden ? 'tab hidden' : 'tab visible',
        target: 'document',
        ts: Date.now(),
      });
      if (document.hidden) {
        this.flush(true);
      }
    };

    const isBenignViteError = (msg: string, stackOrFile?: string) =>
      /WebSocket closed without opened|failed to connect to websocket|ResizeObserver loop/i.test(msg) ||
      Boolean(stackOrFile && /\/@vite\/client/.test(stackOrFile) && /websocket/i.test(msg));

    const onError = (e: ErrorEvent) => {
      const msg = (e.message || 'Client error').slice(0, 110);
      if (isBenignViteError(msg, e.filename)) return;
      this.enqueue({
        type: 'error',
        path: this.currentPath,
        label: msg,
        target: 'runtime',
        ts: Date.now(),
      });
    };

    const onRejection = (e: PromiseRejectionEvent) => {
      const reason =
        e.reason instanceof Error
          ? e.reason.message
          : typeof e.reason === 'string'
            ? e.reason
            : 'Unhandled promise rejection';
      const stack = e.reason instanceof Error ? e.reason.stack : undefined;
      if (isBenignViteError(reason, stack)) return;
      this.enqueue({
        type: 'error',
        path: this.currentPath,
        label: reason.slice(0, 110),
        target: 'promise',
        ts: Date.now(),
      });
    };

    const onPageHide = () => {
      this.flush(true);
    };

    document.addEventListener('click', onClick, { capture: true, passive: true });
    document.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('scroll', onScroll, { passive: true });
    document.addEventListener('copy', onCopy, { passive: true });
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('error', onError);
    window.addEventListener('unhandledrejection', onRejection);
    window.addEventListener('pagehide', onPageHide);

    this.flushTimer = window.setInterval(() => {
      this.authToken = getAuthToken();
      this.flush(false);
    }, FLUSH_INTERVAL_MS);

    markActive();

    this.cleanupFns = [
      () => document.removeEventListener('click', onClick, { capture: true }),
      () => document.removeEventListener('pointermove', onPointerMove),
      () => window.removeEventListener('scroll', onScroll),
      () => document.removeEventListener('copy', onCopy),
      () => document.removeEventListener('visibilitychange', onVisibility),
      () => window.removeEventListener('error', onError),
      () => window.removeEventListener('unhandledrejection', onRejection),
      () => window.removeEventListener('pagehide', onPageHide),
    ];
  }

  public setAuthToken(token: string | null): void {
    this.authToken = token;
  }

  public trackPageView(nextPath?: string): void {
    if (!this.started) return;
    const cleanPath = (nextPath || window.location.pathname || '/').split('?')[0] || '/';
    if (cleanPath === this.currentPath) return;
    const durationMs = Math.max(0, Date.now() - this.pageEnteredAt);
    this.currentPath = cleanPath;
    this.pageEnteredAt = Date.now();
    this.scrollMilestones.clear();
    this.enqueue({
      type: 'pageview',
      path: cleanPath,
      label: `Viewed ${cleanPath}`,
      durationMs,
      ts: Date.now(),
    });
  }

  public stop(): void {
    if (!this.started) return;
    this.flush(true);
    for (const fn of this.cleanupFns) fn();
    this.cleanupFns = [];
    if (this.flushTimer !== null) window.clearInterval(this.flushTimer);
    if (this.idleTimer !== null) window.clearTimeout(this.idleTimer);
    this.flushTimer = null;
    this.idleTimer = null;
    this.started = false;
  }

  private enqueue(ev: QueuedEvent): void {
    this.queue.push(ev);
    if (this.queue.length > MAX_QUEUE_SIZE) {
      this.queue = this.queue.slice(this.queue.length - MAX_QUEUE_SIZE);
    }
    if (ev.type === 'click' || ev.type === 'error' || ev.type === 'pageview') {
      if (this.queue.length >= 12) {
        this.flush(false);
      }
    }
  }

  private flush(keepalive: boolean): void {
    if (this.queue.length === 0) return;
    const batch = this.queue.splice(0, 50);
    const width = window.innerWidth;
    const height = window.innerHeight;
    const payload = JSON.stringify({
      sessionId: this.sessionId,
      viewport: `${width}x${height}`,
      device: getDeviceType(width),
      events: batch,
    });
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'X-Requested-With': 'wdnc',
    };
    if (this.authToken) {
      headers.Authorization = `Bearer ${this.authToken}`;
    }
    try {
      void fetch('/api/telemetry', {
        method: 'POST',
        headers,
        body: payload,
        credentials: 'same-origin',
        keepalive,
      }).catch(() => {});
    } catch {
      // ignore network errors
    }
  }
}

export const tracker = new ActivityTracker();
