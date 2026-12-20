import crypto from 'node:crypto';
import fsp from 'node:fs/promises';
import path from 'node:path';
import type { IncomingMessage, ServerResponse } from 'node:http';

type UserRank =
  | 'Admin'
  | 'Manager'
  | 'Mod'
  | 'Council'
  | 'Rich'
  | 'Elite'
  | 'VIP'
  | 'Criminal'
  | 'Member';

type PasteVisibility = 'public' | 'unlisted' | 'private';
type ExpirationOption = 'never' | '1h' | '1d' | '7d' | '30d' | 'burn';

interface StoredUser {
  id: number;
  username: string;
  usernameLower: string;
  rank: UserRank;
  bio: string;
  avatarUrl?: string;
  customColor?: string;
  isPrivate?: boolean;
  isBanned?: boolean;
  banReason?: string;
  bannedAt?: string;
  bannedBy?: string;
  usernameChangesUsed?: number;
  lastUsernameChangeAt?: string;
  joinedDate: string;
  createdAt: string;
  passwordSalt: string;
  passwordHash: string;
}

interface StoredComment {
  id: string;
  author: string;
  rank?: UserRank;
  color?: string;
  createdAt: string;
  createdAtIso: string;
  editedAt?: string;
  text: string;
  replyToId?: string;
  replyToAuthor?: string;
  replyToSnippet?: string;
}

interface StoredPaste {
  id: string;
  title: string;
  content: string;
  commentsCount: number;
  views: number;
  author: string;
  authorRank?: UserRank;
  authorColor?: string;
  addedDate: string;
  createdAt: string;
  updatedAt?: string;
  editedDate?: string;
  lastBumpedAt?: string;
  isPinned: boolean;
  pinColor?: 'orange' | 'blue' | 'purple' | 'gold' | 'red';
  pinnedUntil?: string | null;
  mimeType: string;
  visibility?: PasteVisibility;
  expiresAt?: string | null;
  expirationOption?: ExpirationOption;
  burnAfterReading?: boolean;
  burned?: boolean;
  passwordSalt?: string;
  passwordHash?: string;
  tags?: string[];
  upvotes?: string[];
  comments: StoredComment[];
}

interface StoredReport {
  id: string;
  pasteId: string;
  reason: string;
  details: string;
  reporter: string;
  createdAt: string;
}

interface StoredUpgradeRequest {
  id: string;
  username: string;
  usernameLower: string;
  currentRank: UserRank;
  requestedTier: UserRank;
  note: string;
  status: 'pending' | 'approved' | 'rejected';
  createdAt: string;
  reviewedBy?: string;
  reviewedAt?: string;
}

interface StoredSession {
  tokenHash: string;
  usernameLower: string;
  createdAt: number;
}

interface StoredAnnouncement {
  message: string;
  linkText?: string;
  linkUrl?: string;
  enabled: boolean;
  updatedAt?: string;
  updatedBy?: string;
}

interface StoredNotification {
  id: string;
  recipientLower: string;
  type: 'mention' | 'comment' | 'upgrade' | 'ticket';
  title: string;
  message: string;
  linkUrl: string;
  read: boolean;
  createdAt: string;
}

type TicketStatus = 'open' | 'answered' | 'closed';
type TicketCategory = 'account' | 'upgrade' | 'paste' | 'bug' | 'report' | 'other';
type TicketPriority = 'low' | 'normal' | 'high';

interface StoredTicketMessage {
  id: string;
  author: string;
  authorLower: string;
  isStaff: boolean;
  text: string;
  createdAt: string;
}

interface StoredTicket {
  id: string;
  number: number;
  author: string;
  authorLower: string;
  subject: string;
  category: TicketCategory;
  priority: TicketPriority;
  status: TicketStatus;
  createdAt: string;
  updatedAt: string;
  closedBy?: string;
  closedAt?: string;
  messages: StoredTicketMessage[];
}

interface StoredAuditLog {
  id: string;
  actor: string;
  actorRank: UserRank;
  action: string;
  target: string;
  details?: string;
  createdAt: string;
}

interface StoredSiteLinks {
  telegramChannelLabel: string;
  telegramChannelUrl: string;
  telegramChatLabel: string;
  telegramChatUrl: string;
  supportTelegramUrl: string;
  updatedAt?: string;
  updatedBy?: string;
}

interface DatabaseSchema {
  version: number;
  nextUserId: number;
  nextTicketNumber: number;
  users: StoredUser[];
  pastes: StoredPaste[];
  reports: StoredReport[];
  upgradeRequests: StoredUpgradeRequest[];
  sessions: StoredSession[];
  announcement: StoredAnnouncement;
  siteLinks: StoredSiteLinks;
  notifications: StoredNotification[];
  auditLogs: StoredAuditLog[];
  tickets: StoredTicket[];
}

type ApiRequest = IncomingMessage & {
  body?: unknown;
  originalUrl?: string;
};

type ApiResponse = ServerResponse & {
  status?: (code: number) => ApiResponse;
  json?: (data: unknown) => void;
};

const ALLOWED_MIME_TYPES = new Set([
  'text/plain',
  'text/plain (text/plain)',
  'text/x-python',
  'application/javascript',
  'text/x-shellscript',
  'application/json',
  'text/html',
  'text/markdown',
]);

const ALLOWED_VISIBILITIES = new Set<PasteVisibility>(['public', 'unlisted', 'private']);
const ALLOWED_EXPIRATIONS = new Set<ExpirationOption>(['never', '1h', '1d', '7d', '30d', 'burn']);
const ALLOWED_PIN_COLORS = new Set(['orange', 'blue', 'purple', 'gold', 'red']);
const ALLOWED_UPGRADE_TIERS = new Set<UserRank>(['VIP', 'Criminal', 'Rich', 'Elite']);
const ALL_RANKS = new Set<UserRank>([
  'Admin',
  'Manager',
  'Mod',
  'Council',
  'Rich',
  'Elite',
  'VIP',
  'Criminal',
  'Member',
]);
const ALLOWED_REPORT_REASONS = new Set([
  'Spam or flooding',
  'Malware or malicious link',
  'Impersonation or fraud',
  'Copyright / DMCA removal',
  'Other rule violation',
]);

const USERNAME_RE = /^[a-zA-Z0-9_-]{3,24}$/;
const AVATAR_DATA_URL_RE = /^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+$/;
const MAX_AVATAR_LENGTH = 280000;
const STAFF_RANKS = new Set<UserRank>(['Admin', 'Manager', 'Mod']);
const ADMIN_MANAGER_RANKS = new Set<UserRank>(['Admin', 'Manager']);
const SESSION_COOKIE_NAME = 'wdnc_session';
const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 30;
const KV_KEY = 'wdnc_db_v1';

const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;
const CUSTOM_COLOR_RANKS = new Set<UserRank>([
  'Rich',
  'Elite',
  'Council',
  'Mod',
  'Manager',
  'Admin',
]);
const BUMP_COOLDOWN_MS: Partial<Record<UserRank, number>> = {
  Rich: 7 * 24 * 60 * 60 * 1000,
  Elite: 24 * 60 * 60 * 1000,
  Council: 24 * 60 * 60 * 1000,
  Mod: 0,
  Manager: 0,
  Admin: 0,
};
const PIN_RANKS = new Set<UserRank>(['Elite', 'Council', 'Mod', 'Manager', 'Admin']);
const PRIVATE_PROFILE_RANKS = new Set<UserRank>(['Elite', 'Council', 'Mod', 'Manager', 'Admin']);
const TRANSFER_RANKS = new Set<UserRank>(['Elite', 'Council', 'Mod', 'Manager', 'Admin']);
const MARKDOWN_RANKS = new Set<UserRank>(['Elite', 'Council', 'Mod', 'Manager', 'Admin']);
const ELITE_PIN_DURATION_MS = 100 * 60 * 60 * 1000;

function isSafeHttpsUrl(raw: string): boolean {
  if (!raw || raw.length > 200) return false;
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function createDefaultSiteLinks(): StoredSiteLinks {
  return {
    telegramChannelLabel: 'WDNC Telegram Channel',
    telegramChannelUrl: 'https://t.me/wdnc_official',
    telegramChatLabel: 'WDNC Telegram Chat',
    telegramChatUrl: 'https://t.me/wdnc_chat',
    supportTelegramUrl: 'https://t.me/mont_hh',
  };
}

function createEmptyAnnouncement(): StoredAnnouncement {
  return { message: '', linkText: '', linkUrl: '', enabled: false };
}

const ALLOWED_TICKET_STATUSES = new Set<TicketStatus>(['open', 'answered', 'closed']);
const ALLOWED_TICKET_CATEGORIES = new Set<TicketCategory>([
  'account',
  'upgrade',
  'paste',
  'bug',
  'report',
  'other',
]);
const ALLOWED_TICKET_PRIORITIES = new Set<TicketPriority>(['low', 'normal', 'high']);
const MAX_TICKETS = 500;
const MAX_TICKET_MESSAGES = 100;

function createEmptyDb(): DatabaseSchema {
  return {
    version: 1,
    nextUserId: 1,
    nextTicketNumber: 1,
    users: [],
    pastes: [],
    reports: [],
    upgradeRequests: [],
    sessions: [],
    announcement: createEmptyAnnouncement(),
    siteLinks: createDefaultSiteLinks(),
    notifications: [],
    auditLogs: [],
    tickets: [],
  };
}

const MAX_TAGS = 5;
const TAG_RE = /^[a-z0-9][a-z0-9-]{0,19}$/;
const MENTION_RE = /@([a-zA-Z0-9_-]{3,24})/g;
const MAX_NOTIFICATIONS_GLOBAL = 500;
const MAX_NOTIFICATIONS_PER_USER = 60;
const MAX_AUDIT_LOGS = 200;

function normalizeTags(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of raw) {
    if (typeof item !== 'string') continue;
    const cleaned = item
      .trim()
      .toLowerCase()
      .replace(/^#+/, '')
      .replace(/[^a-z0-9-]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 20);
    if (!cleaned || !TAG_RE.test(cleaned) || seen.has(cleaned)) continue;
    seen.add(cleaned);
    out.push(cleaned);
    if (out.length >= MAX_TAGS) break;
  }
  return out;
}

function extractMentionedUsers(text: string): StoredUser[] {
  if (!text) return [];
  const found = new Set<string>();
  const users: StoredUser[] = [];
  MENTION_RE.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = MENTION_RE.exec(text)) !== null) {
    const lower = match[1].toLowerCase();
    if (found.has(lower)) continue;
    found.add(lower);
    const target = dbCache.users.find((u) => u.usernameLower === lower && !u.isBanned);
    if (target) {
      users.push(target);
    }
    if (users.length >= 10) break;
  }
  return users;
}

function addNotification(
  recipientLower: string,
  type: StoredNotification['type'],
  title: string,
  message: string,
  linkUrl: string
): void {
  const safeLink = isSafeAnnouncementUrl(linkUrl) ? linkUrl : '/';
  const entry: StoredNotification = {
    id: crypto.randomBytes(6).toString('hex'),
    recipientLower,
    type,
    title: title.slice(0, 80),
    message: message.slice(0, 200),
    linkUrl: safeLink,
    read: false,
    createdAt: new Date().toISOString(),
  };
  dbCache.notifications.unshift(entry);

  // Cap per user & globally to keep DB compact
  let userCount = 0;
  dbCache.notifications = dbCache.notifications.filter((n) => {
    if (n.recipientLower === recipientLower) {
      userCount += 1;
      return userCount <= MAX_NOTIFICATIONS_PER_USER;
    }
    return true;
  });
  if (dbCache.notifications.length > MAX_NOTIFICATIONS_GLOBAL) {
    dbCache.notifications = dbCache.notifications.slice(0, MAX_NOTIFICATIONS_GLOBAL);
  }
}

function addAuditLog(
  actor: StoredUser,
  action: string,
  target: string,
  details?: string
): void {
  dbCache.auditLogs.unshift({
    id: crypto.randomBytes(6).toString('hex'),
    actor: actor.username,
    actorRank: actor.rank,
    action: action.slice(0, 80),
    target: target.slice(0, 120),
    details: details ? details.slice(0, 200) : undefined,
    createdAt: new Date().toISOString(),
  });
  if (dbCache.auditLogs.length > MAX_AUDIT_LOGS) {
    dbCache.auditLogs = dbCache.auditLogs.slice(0, MAX_AUDIT_LOGS);
  }
}

// Lightweight in-memory sliding-window rate limiter
const rateLimitBuckets = new Map<string, number[]>();

function getClientIp(req: ApiRequest): string {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.trim()) {
    return fwd.split(',')[0].trim();
  }
  const realIp = req.headers['x-real-ip'];
  if (typeof realIp === 'string' && realIp.trim()) {
    return realIp.trim();
  }
  return req.socket?.remoteAddress || 'unknown';
}

function checkRateLimit(
  res: ApiResponse,
  bucket: string,
  key: string,
  maxRequests: number,
  windowMs: number
): boolean {
  const now = Date.now();
  const fullKey = `${bucket}:${key}`;
  const existing = rateLimitBuckets.get(fullKey) || [];
  const active = existing.filter((ts) => now - ts < windowMs);
  if (active.length >= maxRequests) {
    const oldest = active[0] ?? now;
    const retryAfterSec = Math.max(1, Math.ceil((windowMs - (now - oldest)) / 1000));
    res.setHeader('Retry-After', String(retryAfterSec));
    sendJson(res, 429, {
      error: `Too many requests. Please wait ${retryAfterSec}s and try again.`,
    });
    rateLimitBuckets.set(fullKey, active);
    return false;
  }
  active.push(now);
  rateLimitBuckets.set(fullKey, active);
  if (rateLimitBuckets.size > 2000) {
    for (const [k, list] of rateLimitBuckets) {
      const pruned = list.filter((ts) => now - ts < windowMs);
      if (pruned.length === 0) rateLimitBuckets.delete(k);
    }
  }
  return true;
}

function isSafeAnnouncementUrl(raw: string): boolean {
  if (!raw) return true;
  if (raw.startsWith('/') && !raw.startsWith('//')) return true;
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function getUsernameChangeRule(rank: UserRank): { limit: number | null; cooldownDays: number } {
  switch (rank) {
    case 'Admin':
    case 'Manager':
    case 'Mod':
    case 'Elite':
      return { limit: null, cooldownDays: 0 };
    case 'Rich':
      return { limit: 3, cooldownDays: 0 };
    case 'Criminal':
      return { limit: 2, cooldownDays: 0 };
    case 'VIP':
      return { limit: 1, cooldownDays: 0 };
    default:
      return { limit: null, cooldownDays: 30 };
  }
}

function getKvConfig(): { url: string; token: string } | null {
  let rawUrl = (
    process.env.UPSTASH_REDIS_REST_URL ||
    process.env.KV_REST_API_URL ||
    ''
  ).trim();
  let token = (
    process.env.UPSTASH_REDIS_REST_TOKEN ||
    process.env.KV_REST_API_TOKEN ||
    ''
  ).trim();

  if (!rawUrl || !token) {
    for (const key of Object.keys(process.env)) {
      if (key.endsWith('_REST_API_URL') || key.endsWith('_REDIS_REST_URL')) {
        const tokenKey = key.replace(/_URL$/, '_TOKEN');
        const candidateUrl = (process.env[key] || '').trim();
        const candidateToken = (process.env[tokenKey] || '').trim();
        if (candidateUrl && candidateToken) {
          rawUrl = candidateUrl;
          token = candidateToken;
          break;
        }
      }
    }
  }

  if (!rawUrl || !token) return null;

  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return null;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '169.254.169.254' ||
      host.startsWith('10.') ||
      host.startsWith('192.168.')
    ) {
      return null;
    }
    return { url: parsed.origin + parsed.pathname.replace(/\/+$/, ''), token };
  } catch {
    return null;
  }
}

function getFilePaths(): { dataDir: string; dbPath: string; tmpPath: string } {
  const isVercel = Boolean(process.env.VERCEL);
  const dataDir = isVercel
    ? path.resolve('/tmp', 'wdnc-data')
    : path.resolve(process.cwd(), 'data');
  const dbPath = path.resolve(dataDir, 'db.json');
  const tmpPath = path.resolve(dataDir, 'db.json.tmp');

  if (!dbPath.startsWith(dataDir + path.sep) || !tmpPath.startsWith(dataDir + path.sep)) {
    throw new Error('Invalid database path configuration');
  }
  return { dataDir, dbPath, tmpPath };
}

function normalizeDb(parsed: Partial<DatabaseSchema> | null | undefined): DatabaseSchema {
  if (!parsed || typeof parsed !== 'object') {
    return createEmptyDb();
  }
  return {
    version: 1,
    nextUserId:
      typeof parsed.nextUserId === 'number' && parsed.nextUserId > 0
        ? parsed.nextUserId
        : 1,
    users: Array.isArray(parsed.users) ? parsed.users : [],
    pastes: Array.isArray(parsed.pastes) ? parsed.pastes : [],
    reports: Array.isArray(parsed.reports) ? parsed.reports : [],
    upgradeRequests: Array.isArray(parsed.upgradeRequests) ? parsed.upgradeRequests : [],
    sessions: Array.isArray(parsed.sessions) ? parsed.sessions : [],
    announcement:
      parsed.announcement && typeof parsed.announcement === 'object'
        ? {
            message:
              typeof parsed.announcement.message === 'string'
                ? parsed.announcement.message
                : '',
            linkText:
              typeof parsed.announcement.linkText === 'string'
                ? parsed.announcement.linkText
                : '',
            linkUrl:
              typeof parsed.announcement.linkUrl === 'string' &&
              isSafeAnnouncementUrl(parsed.announcement.linkUrl)
                ? parsed.announcement.linkUrl
                : '',
            enabled: Boolean(parsed.announcement.enabled),
            updatedAt: parsed.announcement.updatedAt,
            updatedBy: parsed.announcement.updatedBy,
          }
        : createEmptyAnnouncement(),
    siteLinks: (() => {
      const defaults = createDefaultSiteLinks();
      const raw = parsed.siteLinks;
      if (!raw || typeof raw !== 'object') return defaults;
      return {
        telegramChannelLabel:
          typeof raw.telegramChannelLabel === 'string' && raw.telegramChannelLabel.trim()
            ? raw.telegramChannelLabel.trim().slice(0, 60)
            : defaults.telegramChannelLabel,
        telegramChannelUrl:
          typeof raw.telegramChannelUrl === 'string' &&
          isSafeHttpsUrl(raw.telegramChannelUrl.trim())
            ? raw.telegramChannelUrl.trim()
            : defaults.telegramChannelUrl,
        telegramChatLabel:
          typeof raw.telegramChatLabel === 'string' && raw.telegramChatLabel.trim()
            ? raw.telegramChatLabel.trim().slice(0, 60)
            : defaults.telegramChatLabel,
        telegramChatUrl:
          typeof raw.telegramChatUrl === 'string' && isSafeHttpsUrl(raw.telegramChatUrl.trim())
            ? raw.telegramChatUrl.trim()
            : defaults.telegramChatUrl,
        supportTelegramUrl:
          typeof raw.supportTelegramUrl === 'string' &&
          isSafeHttpsUrl(raw.supportTelegramUrl.trim())
            ? raw.supportTelegramUrl.trim()
            : defaults.supportTelegramUrl,
        updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : undefined,
        updatedBy: typeof raw.updatedBy === 'string' ? raw.updatedBy : undefined,
      };
    })(),
    notifications: Array.isArray(parsed.notifications) ? parsed.notifications : [],
    auditLogs: Array.isArray(parsed.auditLogs) ? parsed.auditLogs : [],
    tickets: Array.isArray(parsed.tickets) ? parsed.tickets : [],
    nextTicketNumber:
      typeof parsed.nextTicketNumber === 'number' && parsed.nextTicketNumber >= 1
        ? parsed.nextTicketNumber
        : (Array.isArray(parsed.tickets) ? parsed.tickets.length : 0) + 1,
  };
}

function formatDisplayDate(date = new Date()): string {
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function hashPassword(password: string, salt?: string): { salt: string; hash: string } {
  const actualSalt = salt || crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, actualSalt, 64).toString('hex');
  return { salt: actualSalt, hash };
}

function verifyPassword(password: string, salt: string, expectedHash: string): boolean {
  const { hash } = hashPassword(password, salt);
  const a = Buffer.from(hash, 'hex');
  const b = Buffer.from(expectedHash, 'hex');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function isNonEmptyString(value: unknown, maxLen: number): value is string {
  return typeof value === 'string' && value.trim().length > 0 && value.length <= maxLen;
}

function getEnvAdminUsername(): string {
  return (process.env.ADMIN_USERNAME || '').trim().toLowerCase();
}

function resolveExpiration(
  option: ExpirationOption
): { expirationOption: ExpirationOption; expiresAt: string | null; burnAfterReading: boolean } {
  const now = Date.now();
  switch (option) {
    case '1h':
      return {
        expirationOption: '1h',
        expiresAt: new Date(now + 1000 * 60 * 60).toISOString(),
        burnAfterReading: false,
      };
    case '1d':
      return {
        expirationOption: '1d',
        expiresAt: new Date(now + 1000 * 60 * 60 * 24).toISOString(),
        burnAfterReading: false,
      };
    case '7d':
      return {
        expirationOption: '7d',
        expiresAt: new Date(now + 1000 * 60 * 60 * 24 * 7).toISOString(),
        burnAfterReading: false,
      };
    case '30d':
      return {
        expirationOption: '30d',
        expiresAt: new Date(now + 1000 * 60 * 60 * 24 * 30).toISOString(),
        burnAfterReading: false,
      };
    case 'burn':
      return {
        expirationOption: 'burn',
        expiresAt: null,
        burnAfterReading: true,
      };
    case 'never':
    default:
      return {
        expirationOption: 'never',
        expiresAt: null,
        burnAfterReading: false,
      };
  }
}

function isPasteExpired(paste: StoredPaste, nowMs = Date.now()): boolean {
  if (paste.burned) return true;
  if (!paste.expiresAt) return false;
  const ts = new Date(paste.expiresAt).getTime();
  return Number.isFinite(ts) && ts <= nowMs;
}

function isStaff(user: StoredUser | null): boolean {
  return Boolean(user && STAFF_RANKS.has(user.rank));
}

function isOwnerOrStaff(paste: StoredPaste, user: StoredUser | null): boolean {
  if (!user) return false;
  if (STAFF_RANKS.has(user.rank)) return true;
  return paste.author !== 'Anonymous' && paste.author.toLowerCase() === user.usernameLower;
}

function syncUserRankAcrossContent(usernameLower: string, newRank: UserRank): void {
  const rankBadge = newRank !== 'Member' ? newRank : undefined;
  for (const paste of dbCache.pastes) {
    if (paste.author.toLowerCase() === usernameLower) {
      paste.authorRank = rankBadge;
    }
    for (const comment of paste.comments) {
      if (comment.author.toLowerCase() === usernameLower) {
        comment.rank = rankBadge;
      }
    }
  }
  for (const req of dbCache.upgradeRequests) {
    if (req.usernameLower === usernameLower && req.status === 'pending') {
      req.currentRank = newRank;
    }
  }
}

function syncUserColorAcrossContent(usernameLower: string, color?: string): void {
  const normalized = color && HEX_COLOR_RE.test(color) ? color : undefined;
  for (const paste of dbCache.pastes) {
    if (paste.author.toLowerCase() === usernameLower) {
      paste.authorColor = normalized;
    }
    for (const comment of paste.comments) {
      if (comment.author.toLowerCase() === usernameLower) {
        comment.color = normalized;
      }
    }
  }
}

// Persistent in-process state + serialized write queue
let dbCache: DatabaseSchema = createEmptyDb();
let dbLoaded = false;
let writeQueue: Promise<void> = Promise.resolve();

function getStorageMode(): 'kv' | 'tmp' | 'file' {
  if (getKvConfig()) return 'kv';
  if (process.env.VERCEL) return 'tmp';
  return 'file';
}

async function loadDb(forceRemote = false): Promise<DatabaseSchema> {
  const kv = getKvConfig();
  if (kv) {
    if (!dbLoaded || forceRemote) {
      const res = await fetch(kv.url, {
        method: 'POST',
        cache: 'no-store',
        headers: {
          Authorization: `Bearer ${kv.token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(['GET', KV_KEY]),
      });
      if (!res.ok) {
        throw new Error(`KV read failed (${res.status})`);
      }
      const json = (await res.json()) as { result?: string | null; error?: string };
      if (json.error) {
        throw new Error(`KV error: ${json.error}`);
      }
      if (typeof json.result === 'string' && json.result) {
        dbCache = normalizeDb(JSON.parse(json.result));
      } else {
        dbCache = createEmptyDb();
      }
      dbLoaded = true;
    }
    return dbCache;
  }

  if (dbLoaded && !process.env.VERCEL) {
    return dbCache;
  }

  const { dataDir, dbPath } = getFilePaths();
  try {
    await fsp.mkdir(dataDir, { recursive: true });
    const raw = await fsp.readFile(dbPath, 'utf8');
    dbCache = normalizeDb(JSON.parse(raw));
    dbLoaded = true;
  } catch (err: unknown) {
    const code = (err as NodeJS.ErrnoException)?.code;
    if (code === 'ENOENT') {
      dbCache = createEmptyDb();
      dbLoaded = true;
      await saveDb().catch(() => {});
    } else if (process.env.VERCEL) {
      if (!dbLoaded) {
        dbCache = createEmptyDb();
        dbLoaded = true;
      }
    } else {
      throw err;
    }
  }
  return dbCache;
}

function saveDb(): Promise<void> {
  const snapshot = JSON.stringify(dbCache, null, 2);
  const kv = getKvConfig();

  const runWrite = async () => {
    if (kv) {
      const res = await fetch(kv.url, {
        method: 'POST',
        cache: 'no-store',
        headers: {
          Authorization: `Bearer ${kv.token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(['SET', KV_KEY, snapshot]),
      });
      if (!res.ok) {
        throw new Error(`KV write failed (${res.status})`);
      }
      const json = (await res.json()) as { error?: string };
      if (json.error) {
        throw new Error(`KV error: ${json.error}`);
      }
      return;
    }

    const { dataDir, dbPath, tmpPath } = getFilePaths();
    await fsp.mkdir(dataDir, { recursive: true });
    await fsp.writeFile(tmpPath, snapshot, 'utf8');
    await fsp.rename(tmpPath, dbPath);
  };

  const next = writeQueue.catch(() => {}).then(runWrite);
  writeQueue = next.catch(() => {});
  return next;
}

function pruneExpiredPastes(): boolean {
  const now = Date.now();
  let changed = false;
  const expiredIds = new Set<string>();
  dbCache.pastes = dbCache.pastes.filter((p) => {
    if (isPasteExpired(p, now)) {
      expiredIds.add(p.id);
      return false;
    }
    if (p.isPinned && p.pinnedUntil) {
      const pinExp = new Date(p.pinnedUntil).getTime();
      if (Number.isFinite(pinExp) && pinExp <= now) {
        p.isPinned = false;
        p.pinColor = undefined;
        p.pinnedUntil = null;
        changed = true;
      }
    }
    return true;
  });
  if (expiredIds.size > 0) {
    dbCache.reports = dbCache.reports.filter((r) => !expiredIds.has(r.pasteId));
    return true;
  }
  return changed;
}

function sendJson(res: ApiResponse, statusCode: number, payload: unknown): void {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0');
  res.end(JSON.stringify(payload));
}

function sendPlainText(res: ApiResponse, statusCode: number, text: string): void {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0');
  res.end(text);
}

function parseCookies(header: string | undefined): Record<string, string> {
  const result: Record<string, string> = {};
  if (!header) return result;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) {
      result[key] = decodeURIComponent(val);
    }
  }
  return result;
}

function isSecureRequest(req: ApiRequest): boolean {
  const proto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim().toLowerCase();
  if (proto === 'https') return true;
  if (process.env.VERCEL || process.env.NODE_ENV === 'production') return true;
  return false;
}

function appendSetCookie(res: ApiResponse, cookie: string): void {
  const existing = res.getHeader('Set-Cookie');
  if (!existing) {
    res.setHeader('Set-Cookie', cookie);
  } else if (Array.isArray(existing)) {
    res.setHeader('Set-Cookie', [...existing, cookie]);
  } else {
    res.setHeader('Set-Cookie', [String(existing), cookie]);
  }
}

function setSessionCookie(res: ApiResponse, req: ApiRequest, token: string): void {
  const encoded = encodeURIComponent(token);
  const attrs = isSecureRequest(req)
    ? `Path=/; HttpOnly; Secure; SameSite=None; Partitioned; Max-Age=${SESSION_MAX_AGE_SECONDS}`
    : `Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_MAX_AGE_SECONDS}`;
  appendSetCookie(res, `${SESSION_COOKIE_NAME}=${encoded}; ${attrs}`);
}

function clearSessionCookie(res: ApiResponse, req: ApiRequest): void {
  const attrs = isSecureRequest(req)
    ? 'Path=/; HttpOnly; Secure; SameSite=None; Partitioned; Max-Age=0'
    : 'Path=/; HttpOnly; SameSite=Lax; Max-Age=0';
  appendSetCookie(res, `${SESSION_COOKIE_NAME}=; ${attrs}`);
}

function getSessionFromRequest(
  req: ApiRequest
): { token: string; source: 'bearer' | 'cookie' } | null {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    if (token && token.length >= 16) {
      return { token, source: 'bearer' };
    }
  }
  const cookies = parseCookies(req.headers.cookie);
  const cookieToken = cookies[SESSION_COOKIE_NAME];
  if (cookieToken && cookieToken.length >= 16) {
    return { token: cookieToken, source: 'cookie' };
  }
  return null;
}

function isCsrfSafeForCookie(req: ApiRequest): boolean {
  const method = (req.method || 'GET').toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') return true;
  if (String(req.headers['x-requested-with'] || '').toLowerCase() === 'wdnc') {
    return true;
  }
  const origin = req.headers.origin;
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
  if (origin && host) {
    try {
      const originHost = new URL(String(origin)).host;
      return originHost.toLowerCase() === host.toLowerCase();
    } catch {
      return false;
    }
  }
  return false;
}

function getAuthenticatedUser(
  req: ApiRequest,
  requireCsrfCheck = false
): StoredUser | null {
  const sessionInfo = getSessionFromRequest(req);
  if (!sessionInfo) return null;
  if (requireCsrfCheck && sessionInfo.source === 'cookie' && !isCsrfSafeForCookie(req)) {
    return null;
  }
  const tokenHash = hashToken(sessionInfo.token);
  const session = dbCache.sessions.find((s) => s.tokenHash === tokenHash);
  if (!session) return null;
  const maxAgeMs = 1000 * SESSION_MAX_AGE_SECONDS;
  if (Date.now() - session.createdAt > maxAgeMs) {
    dbCache.sessions = dbCache.sessions.filter((s) => s.tokenHash !== tokenHash);
    void saveDb().catch(() => {});
    return null;
  }
  return dbCache.users.find((u) => u.usernameLower === session.usernameLower && !u.isBanned) ?? null;
}

function createSessionToken(usernameLower: string): string {
  const rawToken = crypto.randomBytes(32).toString('hex');
  dbCache.sessions.push({
    tokenHash: hashToken(rawToken),
    usernameLower,
    createdAt: Date.now(),
  });
  const userSessions = dbCache.sessions.filter((s) => s.usernameLower === usernameLower);
  if (userSessions.length > 10) {
    const keep = new Set(userSessions.slice(-10).map((s) => s.tokenHash));
    dbCache.sessions = dbCache.sessions.filter(
      (s) => s.usernameLower !== usernameLower || keep.has(s.tokenHash)
    );
  }
  return rawToken;
}

async function readJsonBody(req: ApiRequest): Promise<Record<string, unknown>> {
  if (req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) {
    return req.body as Record<string, unknown>;
  }
  if (typeof req.body === 'string') {
    const trimmed = req.body.trim();
    return trimmed ? (JSON.parse(trimmed) as Record<string, unknown>) : {};
  }
  if (Buffer.isBuffer(req.body)) {
    const trimmed = req.body.toString('utf8').trim();
    return trimmed ? (JSON.parse(trimmed) as Record<string, unknown>) : {};
  }

  const chunks: Buffer[] = [];
  let total = 0;
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    total += buf.length;
    if (total > 512 * 1024) {
      const err = new Error('Payload too large') as Error & { status?: number };
      err.status = 413;
      throw err;
    }
    chunks.push(buf);
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  if (!raw) return {};
  return JSON.parse(raw) as Record<string, unknown>;
}

function toPublicUser(user: StoredUser, viewer?: StoredUser | null, adminOverride = false) {
  const isPrivate = Boolean(user.isPrivate);
  const canSeePrivate =
    adminOverride ||
    !isPrivate ||
    Boolean(viewer && (viewer.usernameLower === user.usernameLower || STAFF_RANKS.has(viewer.rank)));

  let pastesCount = 0;
  let commentsCount = 0;
  if (canSeePrivate) {
    for (const paste of dbCache.pastes) {
      if (
        paste.author.toLowerCase() === user.usernameLower &&
        (paste.visibility || 'public') === 'public'
      ) {
        pastesCount += 1;
      }
      for (const c of paste.comments) {
        if (c.author.toLowerCase() === user.usernameLower) {
          commentsCount += 1;
        }
      }
    }
  }
  return {
    id: user.id,
    username: user.username,
    rank: user.rank,
    bio: canSeePrivate ? user.bio : '',
    avatarUrl: user.avatarUrl || '',
    customColor: user.customColor && HEX_COLOR_RE.test(user.customColor) ? user.customColor : undefined,
    isPrivate,
    pastesCount,
    commentsCount,
    joinedDate: user.joinedDate,
    isBanned: Boolean(user.isBanned),
    ...(user.isBanned
      ? {
          banReason: user.banReason || '',
          bannedAt: user.bannedAt,
        }
      : {}),
    usernameChangesUsed: user.usernameChangesUsed || 0,
    lastUsernameChangeAt: user.lastUsernameChangeAt,
  };
}

function toAdminUser(user: StoredUser) {
  return {
    ...toPublicUser(user, null, true),
    banReason: user.banReason || '',
    bannedAt: user.bannedAt,
    bannedBy: user.bannedBy,
  };
}

function toPublicPaste(
  paste: StoredPaste,
  viewer: StoredUser | null,
  unlockedOverride = false
) {
  const hasPassword = Boolean(paste.passwordHash && paste.passwordSalt);
  const canBypass = unlockedOverride || isOwnerOrStaff(paste, viewer);
  const isLocked = hasPassword && !canBypass;
  return {
    id: paste.id,
    title: paste.title,
    content: isLocked ? '' : paste.content,
    commentsCount: paste.commentsCount,
    views: paste.views,
    upvotesCount: Array.isArray(paste.upvotes) ? paste.upvotes.length : 0,
    hasUpvoted: Boolean(
      viewer && Array.isArray(paste.upvotes) && paste.upvotes.includes(viewer.usernameLower)
    ),
    author: paste.author,
    authorRank: paste.authorRank,
    authorColor:
      paste.authorColor && HEX_COLOR_RE.test(paste.authorColor) ? paste.authorColor : undefined,
    addedDate: paste.addedDate,
    createdAt: paste.createdAt,
    updatedAt: paste.updatedAt,
    editedDate: paste.editedDate,
    lastBumpedAt: paste.lastBumpedAt,
    isPinned: paste.isPinned,
    pinColor: paste.pinColor,
    pinnedUntil: paste.isPinned ? paste.pinnedUntil ?? null : null,
    mimeType: paste.mimeType,
    visibility: paste.visibility || 'public',
    expiresAt: paste.expiresAt ?? null,
    expirationOption: paste.expirationOption || 'never',
    burnAfterReading: Boolean(paste.burnAfterReading),
    hasPassword,
    isLocked,
    passwordProtected: hasPassword,
    tags: Array.isArray(paste.tags) ? paste.tags : [],
    comments: isLocked ? [] : paste.comments,
  };
}

function toPublicNotification(n: StoredNotification) {
  return {
    id: n.id,
    type: n.type,
    title: n.title,
    message: n.message,
    linkUrl: n.linkUrl,
    read: Boolean(n.read),
    createdAt: n.createdAt,
  };
}

function toPublicTicket(t: StoredTicket) {
  const userMap = new Map<string, StoredUser>();
  for (const u of dbCache.users) {
    userMap.set(u.usernameLower, u);
  }
  const owner = userMap.get(t.authorLower);
  return {
    id: t.id,
    number: t.number,
    author: t.author,
    authorRank: owner && owner.rank !== 'Member' ? owner.rank : undefined,
    authorColor:
      owner?.customColor && HEX_COLOR_RE.test(owner.customColor) ? owner.customColor : undefined,
    subject: t.subject,
    category: t.category,
    priority: t.priority,
    status: t.status,
    createdAt: t.createdAt,
    updatedAt: t.updatedAt,
    closedBy: t.closedBy,
    closedAt: t.closedAt,
    messages: (t.messages || []).map((m) => {
      const msgUser = userMap.get(m.authorLower);
      return {
        id: m.id,
        author: m.author,
        authorRank: msgUser && msgUser.rank !== 'Member' ? msgUser.rank : undefined,
        authorColor:
          msgUser?.customColor && HEX_COLOR_RE.test(msgUser.customColor)
            ? msgUser.customColor
            : undefined,
        isStaff: Boolean(m.isStaff),
        text: m.text,
        createdAt: m.createdAt,
      };
    }),
  };
}

function notifyStaff(title: string, message: string, linkUrl: string, excludeLower?: string): void {
  for (const u of dbCache.users) {
    if (!STAFF_RANKS.has(u.rank) || u.isBanned) continue;
    if (excludeLower && u.usernameLower === excludeLower) continue;
    addNotification(u.usernameLower, 'ticket', title, message, linkUrl);
  }
}

function sortTicketsForQueue(list: StoredTicket[]): StoredTicket[] {
  const rankStatus = (s: TicketStatus) => (s === 'open' ? 0 : s === 'answered' ? 1 : 2);
  return [...list].sort((a, b) => {
    const sr = rankStatus(a.status) - rankStatus(b.status);
    if (sr !== 0) return sr;
    return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
  });
}

function toPublicUpgradeRequest(r: StoredUpgradeRequest) {
  return {
    id: r.id,
    username: r.username,
    currentRank: r.currentRank,
    requestedTier: r.requestedTier,
    note: r.note,
    status: r.status,
    createdAt: r.createdAt,
    reviewedBy: r.reviewedBy,
    reviewedAt: r.reviewedAt,
  };
}

function resolveApiPath(req: ApiRequest): string {
  const rawUrl = req.originalUrl || req.url || '/api';
  const parsed = new URL(rawUrl, 'http://localhost');
  const forwarded = parsed.searchParams.get('__wdnc_path');
  let pathname = parsed.pathname;

  if (forwarded !== null) {
    const clean = forwarded.replace(/^\/+/, '');
    pathname = `/api/${clean}`;
  }

  if (pathname.length > 4 && pathname.endsWith('/')) {
    pathname = pathname.slice(0, -1);
  }
  if (!pathname.startsWith('/api')) {
    pathname = pathname === '/' ? '/api' : `/api${pathname}`;
  }
  return pathname;
}

export async function handleApiRequest(req: ApiRequest, res: ApiResponse): Promise<void> {
  const method = (req.method || 'GET').toUpperCase();
  const pathname = resolveApiPath(req);

  try {
    await loadDb(getStorageMode() === 'kv');
    if (pruneExpiredPastes()) {
      await saveDb().catch(() => {});
    }
  } catch (err) {
    console.error('WDNC storage load error:', err);
    sendJson(res, 503, { error: 'Storage is temporarily unavailable. Please try again.' });
    return;
  }

  try {
    // Health
    if (method === 'GET' && pathname === '/api/health') {
      sendJson(res, 200, { ok: true, storage: getStorageMode() });
      return;
    }

    // Auth
    if (method === 'GET' && pathname === '/api/auth/me') {
      const user = getAuthenticatedUser(req, false);
      if (!user) {
        sendJson(res, 401, { error: 'Not authenticated' });
        return;
      }
      sendJson(res, 200, { user: toPublicUser(user) });
      return;
    }

    if (method === 'POST' && pathname === '/api/auth/register') {
      if (!checkRateLimit(res, 'register', getClientIp(req), 5, 10 * 60 * 1000)) {
        return;
      }
      const body = await readJsonBody(req);
      const { username, password } = body;
      if (typeof username !== 'string' || !USERNAME_RE.test(username.trim())) {
        sendJson(res, 400, {
          error: 'Username must be 3-24 characters (letters, numbers, _ or -).',
        });
        return;
      }
      if (typeof password !== 'string' || password.length < 6 || password.length > 128) {
        sendJson(res, 400, { error: 'Password must be 6-128 characters.' });
        return;
      }
      const cleanUsername = username.trim();
      const usernameLower = cleanUsername.toLowerCase();
      if (usernameLower === 'anonymous') {
        sendJson(res, 400, { error: 'That username is reserved.' });
        return;
      }
      if (dbCache.users.some((u) => u.usernameLower === usernameLower)) {
        sendJson(res, 409, { error: 'Username is already taken.' });
        return;
      }

      const envAdmin = getEnvAdminUsername();
      const isInitialAdmin =
        dbCache.users.length === 0 || (Boolean(envAdmin) && usernameLower === envAdmin);

      const { salt, hash } = hashPassword(password);
      const now = new Date();
      const newUser: StoredUser = {
        id: dbCache.nextUserId++,
        username: cleanUsername,
        usernameLower,
        rank: isInitialAdmin ? 'Admin' : 'Member',
        bio: '',
        joinedDate: formatDisplayDate(now),
        createdAt: now.toISOString(),
        passwordSalt: salt,
        passwordHash: hash,
      };
      dbCache.users.push(newUser);
      const token = createSessionToken(usernameLower);
      await saveDb();
      setSessionCookie(res, req, token);
      sendJson(res, 201, { token, user: toPublicUser(newUser) });
      return;
    }

    if (method === 'POST' && pathname === '/api/auth/login') {
      if (!checkRateLimit(res, 'login', getClientIp(req), 10, 60 * 1000)) {
        return;
      }
      const body = await readJsonBody(req);
      const { username, password } = body;
      if (typeof username !== 'string' || typeof password !== 'string') {
        sendJson(res, 400, { error: 'Username and password are required.' });
        return;
      }
      const usernameLower = username.trim().toLowerCase();
      const user = dbCache.users.find((u) => u.usernameLower === usernameLower);
      if (!user || !verifyPassword(password, user.passwordSalt, user.passwordHash)) {
        sendJson(res, 401, { error: 'Invalid username or password.' });
        return;
      }
      if (user.isBanned) {
        sendJson(res, 403, {
          error: user.banReason
            ? `Your account has been banned: ${user.banReason}`
            : 'Your account has been banned.',
        });
        return;
      }
      const envAdmin = getEnvAdminUsername();
      if (envAdmin && user.usernameLower === envAdmin && user.rank !== 'Admin') {
        user.rank = 'Admin';
        syncUserRankAcrossContent(user.usernameLower, 'Admin');
      }
      const token = createSessionToken(usernameLower);
      await saveDb();
      setSessionCookie(res, req, token);
      sendJson(res, 200, { token, user: toPublicUser(user) });
      return;
    }

    if (method === 'POST' && pathname === '/api/auth/logout') {
      const sessionInfo = getSessionFromRequest(req);
      if (sessionInfo && (sessionInfo.source !== 'cookie' || isCsrfSafeForCookie(req))) {
        const tokenHash = hashToken(sessionInfo.token);
        dbCache.sessions = dbCache.sessions.filter((s) => s.tokenHash !== tokenHash);
        await saveDb();
      }
      clearSessionCookie(res, req);
      sendJson(res, 200, { ok: true });
      return;
    }

    // Users
    if (method === 'GET' && pathname === '/api/users') {
      const viewer = getAuthenticatedUser(req, false);
      sendJson(res, 200, { users: dbCache.users.map((u) => toPublicUser(u, viewer)) });
      return;
    }

    if (method === 'PATCH' && pathname === '/api/users/me/bio') {
      const user = getAuthenticatedUser(req, true);
      if (!user) {
        sendJson(res, 401, { error: 'Sign in required' });
        return;
      }
      const { bio } = await readJsonBody(req);
      if (typeof bio !== 'string' || bio.length > 240) {
        sendJson(res, 400, { error: 'Bio must be 240 characters or fewer.' });
        return;
      }
      user.bio = bio.trim();
      await saveDb();
      sendJson(res, 200, { user: toPublicUser(user) });
      return;
    }

    if (method === 'PATCH' && pathname === '/api/users/me/avatar') {
      const user = getAuthenticatedUser(req, true);
      if (!user) {
        sendJson(res, 401, { error: 'Sign in required' });
        return;
      }
      const { avatarUrl } = await readJsonBody(req);
      if (typeof avatarUrl !== 'string') {
        sendJson(res, 400, { error: 'Invalid profile picture data.' });
        return;
      }
      const trimmed = avatarUrl.trim();
      if (trimmed.length > 0) {
        if (trimmed.length > MAX_AVATAR_LENGTH) {
          sendJson(res, 400, { error: 'Profile picture is too large (max ~200 KB).' });
          return;
        }
        if (!AVATAR_DATA_URL_RE.test(trimmed)) {
          sendJson(res, 400, {
            error: 'Only PNG, JPEG, WebP, or GIF image uploads are allowed.',
          });
          return;
        }
      }
      user.avatarUrl = trimmed;
      await saveDb();
      sendJson(res, 200, { user: toPublicUser(user) });
      return;
    }

    if (method === 'PATCH' && pathname === '/api/users/me/color') {
      const user = getAuthenticatedUser(req, true);
      if (!user) {
        sendJson(res, 401, { error: 'Sign in required' });
        return;
      }
      if (!CUSTOM_COLOR_RANKS.has(user.rank)) {
        sendJson(res, 403, { error: 'Custom username colors require Rich, Elite, or Staff rank.' });
        return;
      }
      const { color } = await readJsonBody(req);
      if (typeof color !== 'string') {
        sendJson(res, 400, { error: 'Invalid color value.' });
        return;
      }
      const trimmed = color.trim();
      if (trimmed && !HEX_COLOR_RE.test(trimmed)) {
        sendJson(res, 400, { error: 'Color must be a 6-digit hex code like #a78bfa.' });
        return;
      }
      user.customColor = trimmed ? trimmed.toLowerCase() : undefined;
      syncUserColorAcrossContent(user.usernameLower, user.customColor);
      await saveDb();
      sendJson(res, 200, { user: toPublicUser(user, user) });
      return;
    }

    if (method === 'PATCH' && pathname === '/api/users/me/privacy') {
      const user = getAuthenticatedUser(req, true);
      if (!user) {
        sendJson(res, 401, { error: 'Sign in required' });
        return;
      }
      if (!PRIVATE_PROFILE_RANKS.has(user.rank)) {
        sendJson(res, 403, { error: 'Private profile requires Elite, Council, or Staff rank.' });
        return;
      }
      const { isPrivate } = await readJsonBody(req);
      if (typeof isPrivate !== 'boolean') {
        sendJson(res, 400, { error: 'Invalid privacy setting.' });
        return;
      }
      user.isPrivate = isPrivate;
      await saveDb();
      sendJson(res, 200, { user: toPublicUser(user, user) });
      return;
    }

    if (method === 'PATCH' && pathname === '/api/users/me/password') {
      const user = getAuthenticatedUser(req, true);
      if (!user) {
        sendJson(res, 401, { error: 'Sign in required' });
        return;
      }
      const { currentPassword, newPassword } = await readJsonBody(req);
      if (typeof currentPassword !== 'string' || typeof newPassword !== 'string') {
        sendJson(res, 400, { error: 'Current and new passwords are required.' });
        return;
      }
      if (!verifyPassword(currentPassword, user.passwordSalt, user.passwordHash)) {
        sendJson(res, 403, { error: 'Current password is incorrect.' });
        return;
      }
      if (newPassword.length < 6 || newPassword.length > 128) {
        sendJson(res, 400, { error: 'New password must be 6-128 characters.' });
        return;
      }
      if (currentPassword === newPassword) {
        sendJson(res, 400, { error: 'New password must be different from your current password.' });
        return;
      }
      const { salt, hash } = hashPassword(newPassword);
      user.passwordSalt = salt;
      user.passwordHash = hash;

      // Keep the caller's current session active and revoke all other sessions
      const sessionInfo = getSessionFromRequest(req);
      const currentHash = sessionInfo ? hashToken(sessionInfo.token) : '';
      dbCache.sessions = dbCache.sessions.filter(
        (s) => s.usernameLower !== user.usernameLower || s.tokenHash === currentHash
      );
      await saveDb();
      sendJson(res, 200, { ok: true });
      return;
    }

    if (method === 'PATCH' && pathname === '/api/users/me/username') {
      const user = getAuthenticatedUser(req, true);
      if (!user) {
        sendJson(res, 401, { error: 'Sign in required' });
        return;
      }
      const { username } = await readJsonBody(req);
      if (typeof username !== 'string' || !USERNAME_RE.test(username.trim())) {
        sendJson(res, 400, {
          error: 'Username must be 3-24 characters (letters, numbers, _ or -).',
        });
        return;
      }
      const nextUsername = username.trim();
      const nextLower = nextUsername.toLowerCase();
      if (nextLower === 'anonymous') {
        sendJson(res, 400, { error: 'That username is reserved.' });
        return;
      }
      if (nextUsername === user.username) {
        sendJson(res, 400, { error: 'Enter a different username.' });
        return;
      }
      const taken = dbCache.users.some(
        (u) => u.id !== user.id && u.usernameLower === nextLower
      );
      if (taken) {
        sendJson(res, 409, { error: 'Username is already taken.' });
        return;
      }

      const rule = getUsernameChangeRule(user.rank);
      const used = user.usernameChangesUsed || 0;
      if (rule.limit !== null && used >= rule.limit) {
        sendJson(res, 403, {
          error: `Your ${user.rank} rank allows ${rule.limit} username ${rule.limit === 1 ? 'change' : 'changes'}. Upgrade for more.`,
        });
        return;
      }
      if (rule.cooldownDays > 0 && user.lastUsernameChangeAt) {
        const elapsedMs = Date.now() - new Date(user.lastUsernameChangeAt).getTime();
        const waitMs = rule.cooldownDays * 24 * 60 * 60 * 1000;
        if (elapsedMs < waitMs) {
          const daysLeft = Math.ceil((waitMs - elapsedMs) / (24 * 60 * 60 * 1000));
          sendJson(res, 429, {
            error: `You can change your username again in ${daysLeft} ${daysLeft === 1 ? 'day' : 'days'}.`,
          });
          return;
        }
      }

      const oldLower = user.usernameLower;
      user.username = nextUsername;
      user.usernameLower = nextLower;
      user.usernameChangesUsed = used + 1;
      user.lastUsernameChangeAt = new Date().toISOString();

      for (const s of dbCache.sessions) {
        if (s.usernameLower === oldLower) s.usernameLower = nextLower;
      }
      for (const p of dbCache.pastes) {
        if (p.author !== 'Anonymous' && p.author.toLowerCase() === oldLower) {
          p.author = nextUsername;
        }
        for (const c of p.comments) {
          if (c.author.toLowerCase() === oldLower) {
            c.author = nextUsername;
          }
        }
        if (Array.isArray(p.upvotes) && p.upvotes.includes(oldLower)) {
          p.upvotes = Array.from(
            new Set(p.upvotes.map((u) => (u === oldLower ? nextLower : u)))
          );
        }
      }
      for (const r of dbCache.reports) {
        if (r.reporter !== 'Anonymous' && r.reporter.toLowerCase() === oldLower) {
          r.reporter = nextUsername;
        }
      }
      for (const reqItem of dbCache.upgradeRequests) {
        if (reqItem.usernameLower === oldLower) {
          reqItem.username = nextUsername;
          reqItem.usernameLower = nextLower;
        }
      }
      for (const notif of dbCache.notifications) {
        if (notif.recipientLower === oldLower) {
          notif.recipientLower = nextLower;
        }
      }
      for (const ticket of dbCache.tickets) {
        if (ticket.authorLower === oldLower) {
          ticket.author = nextUsername;
          ticket.authorLower = nextLower;
        }
        if (ticket.closedBy && ticket.closedBy.toLowerCase() === oldLower) {
          ticket.closedBy = nextUsername;
        }
        for (const msg of ticket.messages) {
          if (msg.authorLower === oldLower) {
            msg.author = nextUsername;
            msg.authorLower = nextLower;
          }
        }
      }

      await saveDb();
      sendJson(res, 200, { user: toPublicUser(user) });
      return;
    }

    // Notifications (authenticated user)
    if (method === 'GET' && pathname === '/api/notifications') {
      const user = getAuthenticatedUser(req, false);
      if (!user) {
        sendJson(res, 401, { error: 'Sign in required' });
        return;
      }
      const mine = dbCache.notifications
        .filter((n) => n.recipientLower === user.usernameLower)
        .slice(0, MAX_NOTIFICATIONS_PER_USER)
        .map(toPublicNotification);
      const unreadCount = mine.filter((n) => !n.read).length;
      sendJson(res, 200, { notifications: mine, unreadCount });
      return;
    }

    if (method === 'POST' && pathname === '/api/notifications/read') {
      const user = getAuthenticatedUser(req, true);
      if (!user) {
        sendJson(res, 401, { error: 'Sign in required' });
        return;
      }
      const body = await readJsonBody(req);
      const targetId = typeof body.id === 'string' ? body.id : '';
      let changed = false;
      for (const n of dbCache.notifications) {
        if (n.recipientLower !== user.usernameLower) continue;
        if (!targetId || n.id === targetId) {
          if (!n.read) {
            n.read = true;
            changed = true;
          }
        }
      }
      if (changed) {
        await saveDb();
      }
      const unreadCount = dbCache.notifications.filter(
        (n) => n.recipientLower === user.usernameLower && !n.read
      ).length;
      sendJson(res, 200, { ok: true, unreadCount });
      return;
    }

    // Site Announcement Banner
    if (method === 'GET' && pathname === '/api/announcement') {
      sendJson(res, 200, { announcement: dbCache.announcement });
      return;
    }

    if (method === 'PUT' && pathname === '/api/admin/announcement') {
      const actor = getAuthenticatedUser(req, true);
      if (!actor || !ADMIN_MANAGER_RANKS.has(actor.rank)) {
        sendJson(res, 403, { error: 'Admin or Manager access required.' });
        return;
      }
      const body = await readJsonBody(req);
      const message = typeof body.message === 'string' ? body.message.trim() : '';
      const linkText = typeof body.linkText === 'string' ? body.linkText.trim() : '';
      const linkUrl = typeof body.linkUrl === 'string' ? body.linkUrl.trim() : '';
      const enabled = Boolean(body.enabled) && message.length > 0;

      if (message.length > 240) {
        sendJson(res, 400, { error: 'Announcement message must be 240 characters or fewer.' });
        return;
      }
      if (linkText.length > 40) {
        sendJson(res, 400, { error: 'Link text must be 40 characters or fewer.' });
        return;
      }
      if (linkUrl && !isSafeAnnouncementUrl(linkUrl)) {
        sendJson(res, 400, { error: 'Link URL must start with https://, http://, or /.' });
        return;
      }

      dbCache.announcement = {
        message,
        linkText,
        linkUrl,
        enabled,
        updatedAt: new Date().toISOString(),
        updatedBy: actor.username,
      };
      addAuditLog(
        actor,
        enabled ? 'Published banner' : 'Hid banner',
        'announcement',
        message || undefined
      );
      await saveDb();
      sendJson(res, 200, { announcement: dbCache.announcement });
      return;
    }

    // Editable Site Telegram Links
    if (method === 'GET' && pathname === '/api/links') {
      sendJson(res, 200, { links: dbCache.siteLinks });
      return;
    }

    if (method === 'PUT' && pathname === '/api/admin/links') {
      const actor = getAuthenticatedUser(req, true);
      if (!actor || !ADMIN_MANAGER_RANKS.has(actor.rank)) {
        sendJson(res, 403, { error: 'Admin or Manager access required.' });
        return;
      }
      const body = await readJsonBody(req);
      const defaults = createDefaultSiteLinks();
      const channelLabel =
        typeof body.telegramChannelLabel === 'string' && body.telegramChannelLabel.trim()
          ? body.telegramChannelLabel.trim()
          : defaults.telegramChannelLabel;
      const channelUrl =
        typeof body.telegramChannelUrl === 'string' ? body.telegramChannelUrl.trim() : '';
      const chatLabel =
        typeof body.telegramChatLabel === 'string' && body.telegramChatLabel.trim()
          ? body.telegramChatLabel.trim()
          : defaults.telegramChatLabel;
      const chatUrl = typeof body.telegramChatUrl === 'string' ? body.telegramChatUrl.trim() : '';
      const supportUrl =
        typeof body.supportTelegramUrl === 'string' ? body.supportTelegramUrl.trim() : '';

      if (channelLabel.length > 60 || chatLabel.length > 60) {
        sendJson(res, 400, { error: 'Link labels must be 60 characters or fewer.' });
        return;
      }
      if (!isSafeHttpsUrl(channelUrl) || !isSafeHttpsUrl(chatUrl) || !isSafeHttpsUrl(supportUrl)) {
        sendJson(res, 400, {
          error: 'All Telegram links must be valid https:// URLs (max 200 characters).',
        });
        return;
      }

      dbCache.siteLinks = {
        telegramChannelLabel: channelLabel,
        telegramChannelUrl: channelUrl,
        telegramChatLabel: chatLabel,
        telegramChatUrl: chatUrl,
        supportTelegramUrl: supportUrl,
        updatedAt: new Date().toISOString(),
        updatedBy: actor.username,
      };
      addAuditLog(actor, 'Updated site links', 'site-links', channelUrl);
      await saveDb();
      sendJson(res, 200, { links: dbCache.siteLinks });
      return;
    }

    // Old self-serve upgrade endpoint locked down
    if (method === 'POST' && pathname === '/api/users/me/upgrade') {
      sendJson(res, 403, {
        error: 'Upgrades require admin approval. Please submit an upgrade request instead.',
      });
      return;
    }

    // Upgrade requests (user-facing)
    if (method === 'GET' && pathname === '/api/upgrades/requests/me') {
      const user = getAuthenticatedUser(req, false);
      if (!user) {
        sendJson(res, 401, { error: 'Sign in required' });
        return;
      }
      const mine = dbCache.upgradeRequests
        .filter((r) => r.usernameLower === user.usernameLower)
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
        .map(toPublicUpgradeRequest);
      sendJson(res, 200, { requests: mine });
      return;
    }

    if (method === 'POST' && pathname === '/api/upgrades/request') {
      const user = getAuthenticatedUser(req, true);
      if (!user) {
        sendJson(res, 401, { error: 'Sign in required to request an upgrade.' });
        return;
      }
      const { tier, note } = await readJsonBody(req);
      if (typeof tier !== 'string' || !ALLOWED_UPGRADE_TIERS.has(tier as UserRank)) {
        sendJson(res, 400, { error: 'Invalid upgrade tier.' });
        return;
      }
      if (STAFF_RANKS.has(user.rank)) {
        sendJson(res, 400, { error: 'Staff accounts already include full privileges.' });
        return;
      }
      if (user.rank === tier) {
        sendJson(res, 400, { error: `You already have the ${tier} rank.` });
        return;
      }
      if (note !== undefined && (typeof note !== 'string' || note.length > 240)) {
        sendJson(res, 400, { error: 'Note must be 240 characters or fewer.' });
        return;
      }
      const existingPending = dbCache.upgradeRequests.find(
        (r) =>
          r.usernameLower === user.usernameLower &&
          r.status === 'pending' &&
          r.requestedTier === tier
      );
      if (existingPending) {
        sendJson(res, 409, {
          error: `You already have a pending request for ${tier}.`,
        });
        return;
      }
      const newReq: StoredUpgradeRequest = {
        id: crypto.randomBytes(6).toString('hex'),
        username: user.username,
        usernameLower: user.usernameLower,
        currentRank: user.rank,
        requestedTier: tier as UserRank,
        note: typeof note === 'string' ? note.trim() : '',
        status: 'pending',
        createdAt: new Date().toISOString(),
      };
      dbCache.upgradeRequests.unshift(newReq);
      await saveDb();
      sendJson(res, 201, { request: toPublicUpgradeRequest(newReq) });
      return;
    }

    // Admin status & first-run claim
    if (method === 'GET' && pathname === '/api/admin/status') {
      const hasAdmin = dbCache.users.some((u) => u.rank === 'Admin');
      sendJson(res, 200, { hasAdmin });
      return;
    }

    if (method === 'POST' && pathname === '/api/admin/claim') {
      const user = getAuthenticatedUser(req, true);
      if (!user) {
        sendJson(res, 401, { error: 'Sign in required' });
        return;
      }
      if (dbCache.users.some((u) => u.rank === 'Admin')) {
        sendJson(res, 403, { error: 'An admin account has already been configured.' });
        return;
      }
      user.rank = 'Admin';
      syncUserRankAcrossContent(user.usernameLower, 'Admin');
      await saveDb();
      sendJson(res, 200, { user: toPublicUser(user) });
      return;
    }

    // Staff / Admin overview
    if (method === 'GET' && pathname === '/api/admin/overview') {
      const user = getAuthenticatedUser(req, false);
      if (!user || !isStaff(user)) {
        sendJson(res, 403, { error: 'Staff access required.' });
        return;
      }
      const canManageUpgrades = ADMIN_MANAGER_RANKS.has(user.rank);
      const adminPastes = [...dbCache.pastes]
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
        .map((p) => {
          const pub = toPublicPaste(p, user, true);
          return { ...pub, content: '', comments: [] };
        });
      sendJson(res, 200, {
        reports: dbCache.reports,
        upgradeRequests: canManageUpgrades
          ? dbCache.upgradeRequests.map(toPublicUpgradeRequest)
          : [],
        users: dbCache.users.map(toAdminUser),
        pastes: adminPastes,
        tickets: sortTicketsForQueue(dbCache.tickets).map(toPublicTicket),
        auditLogs: dbCache.auditLogs,
        canManageUpgrades,
        canManageRoles: canManageUpgrades,
      });
      return;
    }

    const adminPasteMatch = pathname.match(/^\/api\/admin\/pastes\/([^/]+)$/);
    if (method === 'PATCH' && adminPasteMatch) {
      const actor = getAuthenticatedUser(req, true);
      if (!actor || !isStaff(actor)) {
        sendJson(res, 403, { error: 'Staff access required.' });
        return;
      }
      const pasteId = decodeURIComponent(adminPasteMatch[1]);
      const paste = dbCache.pastes.find((p) => p.id === pasteId);
      if (!paste) {
        sendJson(res, 404, { error: 'Paste not found.' });
        return;
      }
      const body = await readJsonBody(req);
      const changes: string[] = [];

      if (
        typeof body.visibility === 'string' &&
        ALLOWED_VISIBILITIES.has(body.visibility as PasteVisibility)
      ) {
        const nextVis = body.visibility as PasteVisibility;
        if ((paste.visibility || 'public') !== nextVis) {
          paste.visibility = nextVis;
          changes.push(`visibility=${nextVis}`);
        }
      }
      if (typeof body.isPinned === 'boolean') {
        const nextPin = (paste.visibility || 'public') === 'public' && body.isPinned;
        if (paste.isPinned !== nextPin) {
          paste.isPinned = nextPin;
          paste.pinnedUntil = nextPin ? null : null;
          changes.push(nextPin ? 'pinned' : 'unpinned');
        }
      }
      if (paste.isPinned) {
        if (
          typeof body.pinColor === 'string' &&
          ALLOWED_PIN_COLORS.has(body.pinColor)
        ) {
          paste.pinColor = body.pinColor as StoredPaste['pinColor'];
          changes.push(`color=${body.pinColor}`);
        } else if (!paste.pinColor) {
          paste.pinColor = 'orange';
        }
      } else {
        paste.pinColor = undefined;
        paste.pinnedUntil = null;
      }

      if (changes.length > 0) {
        addAuditLog(
          actor,
          'Updated paste',
          `/paste/${paste.id}`,
          `${paste.title} (${changes.join(', ')})`
        );
      }
      await saveDb();
      sendJson(res, 200, { paste: toPublicPaste(paste, actor, true) });
      return;
    }

    const upgradeReviewMatch = pathname.match(/^\/api\/admin\/upgrades\/([^/]+)\/review$/);
    if (method === 'POST' && upgradeReviewMatch) {
      const user = getAuthenticatedUser(req, true);
      if (!user || !ADMIN_MANAGER_RANKS.has(user.rank)) {
        sendJson(res, 403, { error: 'Admin or Manager access required.' });
        return;
      }
      const reqId = decodeURIComponent(upgradeReviewMatch[1]);
      const targetReq = dbCache.upgradeRequests.find((r) => r.id === reqId);
      if (!targetReq) {
        sendJson(res, 404, { error: 'Upgrade request not found.' });
        return;
      }
      if (targetReq.status !== 'pending') {
        sendJson(res, 400, { error: 'This request has already been reviewed.' });
        return;
      }
      const { action } = await readJsonBody(req);
      if (action !== 'approve' && action !== 'reject') {
        sendJson(res, 400, { error: 'Action must be approve or reject.' });
        return;
      }
      targetReq.status = action === 'approve' ? 'approved' : 'rejected';
      targetReq.reviewedBy = user.username;
      targetReq.reviewedAt = new Date().toISOString();

      if (action === 'approve') {
        const targetUser = dbCache.users.find(
          (u) => u.usernameLower === targetReq.usernameLower
        );
        if (targetUser && !STAFF_RANKS.has(targetUser.rank)) {
          targetUser.rank = targetReq.requestedTier;
          syncUserRankAcrossContent(targetUser.usernameLower, targetUser.rank);
        }
      }
      addNotification(
        targetReq.usernameLower,
        'upgrade',
        action === 'approve' ? 'Upgrade Approved' : 'Upgrade Rejected',
        action === 'approve'
          ? `Your request for ${targetReq.requestedTier} was approved by ${user.username}.`
          : `Your request for ${targetReq.requestedTier} was declined by ${user.username}.`,
        '/upgrade'
      );
      addAuditLog(
        user,
        action === 'approve' ? 'Approved upgrade' : 'Rejected upgrade',
        targetReq.username,
        `Tier: ${targetReq.requestedTier}`
      );
      await saveDb();
      sendJson(res, 200, { request: toPublicUpgradeRequest(targetReq) });
      return;
    }

    const adminUserRankMatch = pathname.match(/^\/api\/admin\/users\/(\d+)\/rank$/);
    if (method === 'PATCH' && adminUserRankMatch) {
      const actor = getAuthenticatedUser(req, true);
      if (!actor || !ADMIN_MANAGER_RANKS.has(actor.rank)) {
        sendJson(res, 403, { error: 'Admin or Manager access required.' });
        return;
      }
      const targetId = Number(adminUserRankMatch[1]);
      const targetUser = dbCache.users.find((u) => u.id === targetId);
      if (!targetUser) {
        sendJson(res, 404, { error: 'User not found.' });
        return;
      }
      const { rank } = await readJsonBody(req);
      if (typeof rank !== 'string' || !ALL_RANKS.has(rank as UserRank)) {
        sendJson(res, 400, { error: 'Invalid rank.' });
        return;
      }
      if (
        actor.rank === 'Manager' &&
        (rank === 'Admin' || targetUser.rank === 'Admin')
      ) {
        sendJson(res, 403, { error: 'Only Admins can change Admin rank.' });
        return;
      }
      if (targetUser.rank === 'Admin' && rank !== 'Admin') {
        const adminCount = dbCache.users.filter((u) => u.rank === 'Admin').length;
        if (adminCount <= 1) {
          sendJson(res, 400, { error: 'Cannot demote the last Admin account.' });
          return;
        }
      }
      const prevRank = targetUser.rank;
      targetUser.rank = rank as UserRank;
      syncUserRankAcrossContent(targetUser.usernameLower, targetUser.rank);
      if (prevRank !== targetUser.rank) {
        addAuditLog(
          actor,
          'Changed rank',
          targetUser.username,
          `${prevRank} → ${targetUser.rank}`
        );
      }
      await saveDb();
      sendJson(res, 200, { user: toAdminUser(targetUser) });
      return;
    }

    const adminUserBanMatch = pathname.match(/^\/api\/admin\/users\/(\d+)\/(ban|unban)$/);
    if (method === 'POST' && adminUserBanMatch) {
      const actor = getAuthenticatedUser(req, true);
      if (!actor || !isStaff(actor)) {
        sendJson(res, 403, { error: 'Staff access required.' });
        return;
      }
      const targetId = Number(adminUserBanMatch[1]);
      const action = adminUserBanMatch[2] as 'ban' | 'unban';
      const targetUser = dbCache.users.find((u) => u.id === targetId);
      if (!targetUser) {
        sendJson(res, 404, { error: 'User not found.' });
        return;
      }
      if (targetUser.id === actor.id) {
        sendJson(res, 400, { error: 'You cannot ban your own account.' });
        return;
      }
      if (actor.rank === 'Mod' && STAFF_RANKS.has(targetUser.rank)) {
        sendJson(res, 403, { error: 'Moderators cannot ban staff accounts.' });
        return;
      }
      if (
        actor.rank === 'Manager' &&
        (targetUser.rank === 'Admin' || targetUser.rank === 'Manager')
      ) {
        sendJson(res, 403, { error: 'Managers cannot ban Admins or other Managers.' });
        return;
      }
      if (targetUser.rank === 'Admin' && action === 'ban') {
        const activeAdmins = dbCache.users.filter((u) => u.rank === 'Admin' && !u.isBanned).length;
        if (activeAdmins <= 1) {
          sendJson(res, 400, { error: 'Cannot ban the last active Admin account.' });
          return;
        }
      }

      if (action === 'ban') {
        const body = await readJsonBody(req);
        const rawReason = typeof body.reason === 'string' ? body.reason.trim() : '';
        if (rawReason.length > 200) {
          sendJson(res, 400, { error: 'Ban reason must be 200 characters or fewer.' });
          return;
        }
        targetUser.isBanned = true;
        targetUser.banReason = rawReason;
        targetUser.bannedAt = new Date().toISOString();
        targetUser.bannedBy = actor.username;
        // Immediately revoke all active sessions for the banned user
        dbCache.sessions = dbCache.sessions.filter(
          (s) => s.usernameLower !== targetUser.usernameLower
        );
      } else {
        targetUser.isBanned = false;
        targetUser.banReason = undefined;
        targetUser.bannedAt = undefined;
        targetUser.bannedBy = undefined;
      }

      addAuditLog(
        actor,
        action === 'ban' ? 'Banned user' : 'Unbanned user',
        targetUser.username,
        action === 'ban' ? targetUser.banReason || undefined : undefined
      );
      await saveDb();
      sendJson(res, 200, { user: toAdminUser(targetUser) });
      return;
    }

    const adminResetPwMatch = pathname.match(/^\/api\/admin\/users\/(\d+)\/reset-password$/);
    if (method === 'POST' && adminResetPwMatch) {
      const actor = getAuthenticatedUser(req, true);
      if (!actor || !ADMIN_MANAGER_RANKS.has(actor.rank)) {
        sendJson(res, 403, { error: 'Admin or Manager access required.' });
        return;
      }
      const targetId = Number(adminResetPwMatch[1]);
      const targetUser = dbCache.users.find((u) => u.id === targetId);
      if (!targetUser) {
        sendJson(res, 404, { error: 'User not found.' });
        return;
      }
      if (targetUser.id === actor.id) {
        sendJson(res, 400, { error: 'Use Account Settings to change your own password.' });
        return;
      }
      if (
        actor.rank === 'Manager' &&
        (targetUser.rank === 'Admin' || targetUser.rank === 'Manager')
      ) {
        sendJson(res, 403, { error: 'Managers cannot reset passwords for Admin or Manager accounts.' });
        return;
      }
      const body = await readJsonBody(req);
      const newPassword = typeof body.newPassword === 'string' ? body.newPassword : '';
      if (newPassword.length < 8 || newPassword.length > 128) {
        sendJson(res, 400, { error: 'Temporary password must be between 8 and 128 characters.' });
        return;
      }
      const nextHash = hashPassword(newPassword);
      targetUser.passwordSalt = nextHash.salt;
      targetUser.passwordHash = nextHash.hash;
      // Sign out all existing sessions for the reset account
      dbCache.sessions = dbCache.sessions.filter(
        (s) => s.usernameLower !== targetUser.usernameLower
      );
      addAuditLog(actor, 'Reset password', targetUser.username);
      await saveDb();
      sendJson(res, 200, { ok: true, username: targetUser.username });
      return;
    }

    const userMatch = pathname.match(/^\/api\/users\/([^/]+)$/);
    if (method === 'GET' && userMatch) {
      const viewer = getAuthenticatedUser(req, false);
      const target = decodeURIComponent(userMatch[1]).trim().toLowerCase();
      const user = dbCache.users.find((u) => u.usernameLower === target);
      if (!user) {
        sendJson(res, 404, { error: 'User not found' });
        return;
      }
      sendJson(res, 200, { user: toPublicUser(user, viewer) });
      return;
    }

    // Pastes
    if (method === 'GET' && pathname === '/api/pastes') {
      const viewer = getAuthenticatedUser(req, false);
      const visible = dbCache.pastes.filter((p) => {
        const vis = p.visibility || 'public';
        if (vis === 'public') return true;
        return isOwnerOrStaff(p, viewer);
      });
      const sorted = [...visible]
        .sort((a, b) => {
          const aTime = Math.max(
            new Date(a.createdAt).getTime(),
            a.lastBumpedAt ? new Date(a.lastBumpedAt).getTime() : 0
          );
          const bTime = Math.max(
            new Date(b.createdAt).getTime(),
            b.lastBumpedAt ? new Date(b.lastBumpedAt).getTime() : 0
          );
          return bTime - aTime;
        })
        .map((p) => toPublicPaste(p, viewer));
      sendJson(res, 200, { pastes: sorted });
      return;
    }

    if (method === 'POST' && pathname === '/api/pastes') {
      const preAuthUser = getAuthenticatedUser(req, false);
      if (
        !checkRateLimit(
          res,
          'paste_create',
          preAuthUser ? `u:${preAuthUser.id}` : getClientIp(req),
          15,
          60 * 1000
        )
      ) {
        return;
      }
      const body = await readJsonBody(req);
      const {
        title,
        content,
        mimeType,
        isPinned,
        pinColor,
        visibility,
        expirationOption,
        password,
        tags,
      } = body;
      if (!isNonEmptyString(content, 200000)) {
        sendJson(res, 400, { error: 'Paste content is required (max 200,000 chars).' });
        return;
      }
      if (title !== undefined && (typeof title !== 'string' || title.length > 120)) {
        sendJson(res, 400, { error: 'Title must be 120 characters or fewer.' });
        return;
      }
      if (password !== undefined && (typeof password !== 'string' || password.length > 128)) {
        sendJson(res, 400, { error: 'Paste password must be 128 characters or fewer.' });
        return;
      }

      const user = getAuthenticatedUser(req, true);
      const resolvedVisibility: PasteVisibility =
        typeof visibility === 'string' && ALLOWED_VISIBILITIES.has(visibility as PasteVisibility)
          ? (visibility as PasteVisibility)
          : 'public';

      if (resolvedVisibility === 'private' && !user) {
        sendJson(res, 401, { error: 'Sign in required to create private pastes.' });
        return;
      }

      const expKey: ExpirationOption =
        typeof expirationOption === 'string' &&
        ALLOWED_EXPIRATIONS.has(expirationOption as ExpirationOption)
          ? (expirationOption as ExpirationOption)
          : 'never';
      const exp = resolveExpiration(expKey);

      const canPin = Boolean(user && PIN_RANKS.has(user.rank));
      const resolvedMime =
        typeof mimeType === 'string' && ALLOWED_MIME_TYPES.has(mimeType)
          ? mimeType
          : 'text/plain (text/plain)';
      if (resolvedMime === 'text/markdown' && (!user || !MARKDOWN_RANKS.has(user.rank))) {
        sendJson(res, 403, { error: 'Markdown pastes require Elite, Council, or Staff rank.' });
        return;
      }
      const resolvedPin = Boolean(canPin && resolvedVisibility === 'public' && isPinned === true);
      const resolvedPinColor =
        resolvedPin && typeof pinColor === 'string' && ALLOWED_PIN_COLORS.has(pinColor)
          ? (pinColor as StoredPaste['pinColor'])
          : undefined;
      const resolvedPinnedUntil =
        resolvedPin && user && !STAFF_RANKS.has(user.rank)
          ? new Date(Date.now() + ELITE_PIN_DURATION_MS).toISOString()
          : null;

      const cleanPwd = typeof password === 'string' ? password : '';
      const pwdHash = cleanPwd.length > 0 ? hashPassword(cleanPwd) : null;

      const now = new Date();
      const newPaste: StoredPaste = {
        id: crypto.randomBytes(4).toString('hex'),
        title: typeof title === 'string' && title.trim() ? title.trim() : 'Untitled Paste',
        content,
        commentsCount: 0,
        comments: [],
        views: 1,
        author: user ? user.username : 'Anonymous',
        authorRank: user && user.rank !== 'Member' ? user.rank : undefined,
        authorColor:
          user?.customColor && HEX_COLOR_RE.test(user.customColor) ? user.customColor : undefined,
        addedDate: formatDisplayDate(now),
        createdAt: now.toISOString(),
        isPinned: resolvedPin,
        pinColor: resolvedPinColor,
        pinnedUntil: resolvedPinnedUntil,
        mimeType: resolvedMime,
        visibility: resolvedVisibility,
        expiresAt: exp.expiresAt,
        expirationOption: exp.expirationOption,
        burnAfterReading: exp.burnAfterReading,
        passwordSalt: pwdHash?.salt,
        passwordHash: pwdHash?.hash,
        tags: normalizeTags(tags),
      };
      dbCache.pastes.unshift(newPaste);

      // Notify mentioned users in public/unlisted non-password-protected pastes
      if (user && resolvedVisibility !== 'private' && !pwdHash) {
        const mentioned = extractMentionedUsers(content);
        for (const target of mentioned) {
          if (target.usernameLower === user.usernameLower) continue;
          addNotification(
            target.usernameLower,
            'mention',
            'Mentioned in a paste',
            `${user.username} mentioned you in "${newPaste.title}".`,
            `/paste/${newPaste.id}`
          );
        }
      }

      await saveDb();
      sendJson(res, 201, { paste: toPublicPaste(newPaste, user, true) });
      return;
    }

    const rawMatch = pathname.match(/^\/api\/pastes\/([^/]+)\/raw$/);
    if (method === 'GET' && rawMatch) {
      const viewer = getAuthenticatedUser(req, false);
      const pasteId = decodeURIComponent(rawMatch[1]);
      const paste = dbCache.pastes.find((p) => p.id === pasteId);
      if (!paste) {
        sendPlainText(res, 404, 'Paste not found.');
        return;
      }
      if ((paste.visibility || 'public') === 'private' && !isOwnerOrStaff(paste, viewer)) {
        sendPlainText(res, 403, 'This paste is private.');
        return;
      }
      const hasPassword = Boolean(paste.passwordHash && paste.passwordSalt);
      if (hasPassword && !isOwnerOrStaff(paste, viewer)) {
        sendPlainText(res, 403, 'This paste is password protected. Open it in WDNC to unlock.');
        return;
      }
      const content = paste.content;
      if (paste.burnAfterReading && !isOwnerOrStaff(paste, viewer)) {
        paste.burned = true;
        await saveDb();
      }
      sendPlainText(res, 200, content);
      return;
    }

    const viewMatch = pathname.match(/^\/api\/pastes\/([^/]+)\/view$/);
    if (method === 'POST' && viewMatch) {
      const viewer = getAuthenticatedUser(req, false);
      const pasteId = decodeURIComponent(viewMatch[1]);
      const paste = dbCache.pastes.find((p) => p.id === pasteId);
      if (!paste) {
        sendJson(res, 404, { error: 'Paste not found' });
        return;
      }
      if ((paste.visibility || 'public') === 'private' && !isOwnerOrStaff(paste, viewer)) {
        sendJson(res, 403, { error: 'This paste is private.' });
        return;
      }
      paste.views += 1;
      let burnedNow = false;
      const hasPassword = Boolean(paste.passwordHash && paste.passwordSalt);
      if (paste.burnAfterReading && !hasPassword && !isOwnerOrStaff(paste, viewer)) {
        paste.burned = true;
        burnedNow = true;
      }
      await saveDb();
      sendJson(res, 200, { views: paste.views, burnedNow });
      return;
    }

    const unlockMatch = pathname.match(/^\/api\/pastes\/([^/]+)\/unlock$/);
    if (method === 'POST' && unlockMatch) {
      const viewer = getAuthenticatedUser(req, false);
      const pasteId = decodeURIComponent(unlockMatch[1]);
      const paste = dbCache.pastes.find((p) => p.id === pasteId);
      if (!paste) {
        sendJson(res, 404, { error: 'Paste not found' });
        return;
      }
      if ((paste.visibility || 'public') === 'private' && !isOwnerOrStaff(paste, viewer)) {
        sendJson(res, 403, { error: 'This paste is private.' });
        return;
      }
      const isBypass = isOwnerOrStaff(paste, viewer);
      if (paste.passwordHash && paste.passwordSalt && !isBypass) {
        const { password } = await readJsonBody(req);
        if (
          typeof password !== 'string' ||
          !verifyPassword(password, paste.passwordSalt, paste.passwordHash)
        ) {
          sendJson(res, 403, { error: 'Incorrect password.' });
          return;
        }
      }
      const publicPaste = toPublicPaste(paste, viewer, true);
      let burnedNow = false;
      if (paste.burnAfterReading && !isBypass) {
        paste.burned = true;
        burnedNow = true;
        await saveDb();
      }
      sendJson(res, 200, { paste: publicPaste, burnedNow });
      return;
    }

    const reportMatch = pathname.match(/^\/api\/pastes\/([^/]+)\/report$/);
    if (method === 'POST' && reportMatch) {
      const preAuthUser = getAuthenticatedUser(req, false);
      if (
        !checkRateLimit(
          res,
          'report',
          preAuthUser ? `u:${preAuthUser.id}` : getClientIp(req),
          10,
          60 * 1000
        )
      ) {
        return;
      }
      const pasteId = decodeURIComponent(reportMatch[1]);
      const paste = dbCache.pastes.find((p) => p.id === pasteId);
      if (!paste) {
        sendJson(res, 404, { error: 'Paste not found' });
        return;
      }
      const { reason, details } = await readJsonBody(req);
      if (typeof reason !== 'string' || !ALLOWED_REPORT_REASONS.has(reason)) {
        sendJson(res, 400, { error: 'Please select a valid reason.' });
        return;
      }
      if (details !== undefined && (typeof details !== 'string' || details.length > 300)) {
        sendJson(res, 400, { error: 'Details must be 300 characters or fewer.' });
        return;
      }
      const user = getAuthenticatedUser(req, true);
      const report: StoredReport = {
        id: crypto.randomBytes(6).toString('hex'),
        pasteId: paste.id,
        reason,
        details: typeof details === 'string' ? details.trim() : '',
        reporter: user ? user.username : 'Anonymous',
        createdAt: new Date().toISOString(),
      };
      dbCache.reports.unshift(report);
      await saveDb();
      sendJson(res, 201, { ok: true, reportId: report.id });
      return;
    }

    const upvoteMatch = pathname.match(/^\/api\/pastes\/([^/]+)\/upvote$/);
    if (method === 'POST' && upvoteMatch) {
      const user = getAuthenticatedUser(req, true);
      if (!user) {
        sendJson(res, 401, { error: 'Sign in required to upvote pastes.' });
        return;
      }
      if (!checkRateLimit(res, 'upvote', `u:${user.id}`, 30, 60 * 1000)) {
        return;
      }
      const pasteId = decodeURIComponent(upvoteMatch[1]);
      const paste = dbCache.pastes.find((p) => p.id === pasteId);
      if (!paste) {
        sendJson(res, 404, { error: 'Paste not found.' });
        return;
      }
      if ((paste.visibility || 'public') === 'private' && !isOwnerOrStaff(paste, user)) {
        sendJson(res, 403, { error: 'This paste is private.' });
        return;
      }
      if (!Array.isArray(paste.upvotes)) {
        paste.upvotes = [];
      }
      const existingIdx = paste.upvotes.indexOf(user.usernameLower);
      let hasUpvoted = false;
      if (existingIdx >= 0) {
        paste.upvotes.splice(existingIdx, 1);
      } else {
        paste.upvotes.push(user.usernameLower);
        hasUpvoted = true;
      }
      await saveDb();
      sendJson(res, 200, {
        pasteId: paste.id,
        upvotesCount: paste.upvotes.length,
        hasUpvoted,
      });
      return;
    }

    const bumpMatch = pathname.match(/^\/api\/pastes\/([^/]+)\/bump$/);
    if (method === 'POST' && bumpMatch) {
      const user = getAuthenticatedUser(req, true);
      if (!user) {
        sendJson(res, 401, { error: 'Sign in required to bump pastes.' });
        return;
      }
      const cooldownMs = BUMP_COOLDOWN_MS[user.rank];
      if (cooldownMs === undefined) {
        sendJson(res, 403, { error: 'Bumping pastes requires Rich, Elite, or Staff rank.' });
        return;
      }
      const pasteId = decodeURIComponent(bumpMatch[1]);
      const paste = dbCache.pastes.find((p) => p.id === pasteId);
      if (!paste) {
        sendJson(res, 404, { error: 'Paste not found' });
        return;
      }
      if (!isOwnerOrStaff(paste, user)) {
        sendJson(res, 403, { error: 'You can only bump your own pastes.' });
        return;
      }
      if ((paste.visibility || 'public') !== 'public') {
        sendJson(res, 400, { error: 'Only public pastes can be bumped to the top.' });
        return;
      }
      if (cooldownMs > 0 && paste.lastBumpedAt) {
        const elapsed = Date.now() - new Date(paste.lastBumpedAt).getTime();
        if (elapsed < cooldownMs) {
          const remainingHours = Math.max(1, Math.ceil((cooldownMs - elapsed) / (60 * 60 * 1000)));
          const label =
            remainingHours >= 24
              ? `${Math.ceil(remainingHours / 24)} day(s)`
              : `${remainingHours} hour(s)`;
          sendJson(res, 429, { error: `This paste can be bumped again in ${label}.` });
          return;
        }
      }
      paste.lastBumpedAt = new Date().toISOString();
      const isOwner = paste.author !== 'Anonymous' && paste.author.toLowerCase() === user.usernameLower;
      if (!isOwner && STAFF_RANKS.has(user.rank)) {
        addAuditLog(user, 'Bumped paste', `/paste/${paste.id}`, paste.title);
      }
      await saveDb();
      sendJson(res, 200, { paste: toPublicPaste(paste, user, true) });
      return;
    }

    const transferMatch = pathname.match(/^\/api\/pastes\/([^/]+)\/transfer$/);
    if (method === 'POST' && transferMatch) {
      const user = getAuthenticatedUser(req, true);
      if (!user) {
        sendJson(res, 401, { error: 'Sign in required to transfer pastes.' });
        return;
      }
      if (!TRANSFER_RANKS.has(user.rank)) {
        sendJson(res, 403, { error: 'Transferring pastes requires Elite, Council, or Staff rank.' });
        return;
      }
      const pasteId = decodeURIComponent(transferMatch[1]);
      const paste = dbCache.pastes.find((p) => p.id === pasteId);
      if (!paste) {
        sendJson(res, 404, { error: 'Paste not found' });
        return;
      }
      if (!isOwnerOrStaff(paste, user)) {
        sendJson(res, 403, { error: 'You do not have permission to transfer this paste.' });
        return;
      }
      const { targetUsername } = await readJsonBody(req);
      if (typeof targetUsername !== 'string' || !targetUsername.trim()) {
        sendJson(res, 400, { error: 'Target username is required.' });
        return;
      }
      const cleaned = targetUsername.trim().replace(/^@/, '').toLowerCase();
      const targetUser = dbCache.users.find((u) => u.usernameLower === cleaned);
      if (!targetUser) {
        sendJson(res, 404, { error: `No account found named "${targetUsername.trim()}".` });
        return;
      }
      if (targetUser.isBanned) {
        sendJson(res, 400, { error: 'Cannot transfer a paste to a banned account.' });
        return;
      }
      if (paste.author.toLowerCase() === targetUser.usernameLower) {
        sendJson(res, 400, { error: 'This paste already belongs to that user.' });
        return;
      }
      const previousAuthor = paste.author;
      paste.author = targetUser.username;
      paste.authorRank = targetUser.rank !== 'Member' ? targetUser.rank : undefined;
      paste.authorColor =
        targetUser.customColor && HEX_COLOR_RE.test(targetUser.customColor)
          ? targetUser.customColor
          : undefined;
      paste.updatedAt = new Date().toISOString();

      if (targetUser.usernameLower !== user.usernameLower) {
        addNotification(
          targetUser.usernameLower,
          'comment',
          'Paste transferred to you',
          `${user.username} transferred "${paste.title}" to your account.`,
          `/paste/${paste.id}`
        );
      }
      if (STAFF_RANKS.has(user.rank) && previousAuthor.toLowerCase() !== user.usernameLower) {
        addAuditLog(
          user,
          'Transferred paste',
          `/paste/${paste.id}`,
          `${previousAuthor} → ${targetUser.username}`
        );
      }
      await saveDb();
      sendJson(res, 200, { paste: toPublicPaste(paste, user, true) });
      return;
    }

    const commentsMatch = pathname.match(/^\/api\/pastes\/([^/]+)\/comments$/);
    if (method === 'POST' && commentsMatch) {
      const user = getAuthenticatedUser(req, true);
      if (!user) {
        sendJson(res, 401, { error: 'Sign in required to comment.' });
        return;
      }
      if (!checkRateLimit(res, 'comment', `u:${user.id}`, 15, 60 * 1000)) {
        return;
      }
      const pasteId = decodeURIComponent(commentsMatch[1]);
      const paste = dbCache.pastes.find((p) => p.id === pasteId);
      if (!paste) {
        sendJson(res, 404, { error: 'Paste not found' });
        return;
      }
      if ((paste.visibility || 'public') === 'private' && !isOwnerOrStaff(paste, user)) {
        sendJson(res, 403, { error: 'This paste is private.' });
        return;
      }
      const { text, replyToId } = await readJsonBody(req);
      if (!isNonEmptyString(text, 500)) {
        sendJson(res, 400, { error: 'Comment must be 1-500 characters.' });
        return;
      }
      const targetComment =
        typeof replyToId === 'string' && replyToId.trim()
          ? paste.comments.find((c) => c.id === replyToId.trim())
          : undefined;

      const now = new Date();
      const newComment: StoredComment = {
        id: crypto.randomBytes(6).toString('hex'),
        author: user.username,
        rank: user.rank !== 'Member' ? user.rank : undefined,
        color: user.customColor && HEX_COLOR_RE.test(user.customColor) ? user.customColor : undefined,
        createdAt: formatDisplayDate(now),
        createdAtIso: now.toISOString(),
        text: text.trim(),
        ...(targetComment
          ? {
              replyToId: targetComment.id,
              replyToAuthor: targetComment.author,
              replyToSnippet: targetComment.text.replace(/\s+/g, ' ').slice(0, 120),
            }
          : {}),
      };
      paste.comments.push(newComment);
      paste.commentsCount = paste.comments.length;

      // Notify replied-to user, paste author, and any @mentioned users
      const alreadyNotified = new Set<string>([user.usernameLower]);
      if (targetComment) {
        const replyLower = targetComment.author.toLowerCase();
        if (replyLower !== user.usernameLower) {
          const replyExists = dbCache.users.some(
            (u) => u.usernameLower === replyLower && !u.isBanned
          );
          if (replyExists) {
            addNotification(
              replyLower,
              'comment',
              'New reply',
              `${user.username} replied to your comment on "${paste.title}".`,
              `/paste/${paste.id}`
            );
            alreadyNotified.add(replyLower);
          }
        }
      }
      const authorLower = paste.author !== 'Anonymous' ? paste.author.toLowerCase() : '';
      if (authorLower && !alreadyNotified.has(authorLower)) {
        const authorExists = dbCache.users.some(
          (u) => u.usernameLower === authorLower && !u.isBanned
        );
        if (authorExists) {
          addNotification(
            authorLower,
            'comment',
            'New comment',
            `${user.username} commented on "${paste.title}".`,
            `/paste/${paste.id}`
          );
          alreadyNotified.add(authorLower);
        }
      }
      for (const target of extractMentionedUsers(newComment.text)) {
        if (alreadyNotified.has(target.usernameLower)) continue;
        addNotification(
          target.usernameLower,
          'mention',
          'Mentioned in a comment',
          `${user.username} mentioned you on "${paste.title}".`,
          `/paste/${paste.id}`
        );
        alreadyNotified.add(target.usernameLower);
      }

      await saveDb();
      sendJson(res, 201, { comment: newComment, paste: toPublicPaste(paste, user, true) });
      return;
    }

    const commentItemMatch = pathname.match(/^\/api\/pastes\/([^/]+)\/comments\/([^/]+)$/);
    if (method === 'PATCH' && commentItemMatch) {
      const user = getAuthenticatedUser(req, true);
      if (!user) {
        sendJson(res, 401, { error: 'Sign in required' });
        return;
      }
      const pasteId = decodeURIComponent(commentItemMatch[1]);
      const commentId = decodeURIComponent(commentItemMatch[2]);
      const paste = dbCache.pastes.find((p) => p.id === pasteId);
      if (!paste) {
        sendJson(res, 404, { error: 'Paste not found' });
        return;
      }
      const comment = paste.comments.find((c) => c.id === commentId);
      if (!comment) {
        sendJson(res, 404, { error: 'Comment not found' });
        return;
      }
      const isOwner = comment.author.toLowerCase() === user.usernameLower;
      if (!isOwner && !STAFF_RANKS.has(user.rank)) {
        sendJson(res, 403, { error: 'You do not have permission to edit this comment.' });
        return;
      }
      const { text } = await readJsonBody(req);
      if (!isNonEmptyString(text, 500)) {
        sendJson(res, 400, { error: 'Comment must be 1-500 characters.' });
        return;
      }
      comment.text = text.trim();
      comment.editedAt = new Date().toISOString();
      if (!isOwner && STAFF_RANKS.has(user.rank)) {
        addAuditLog(
          user,
          'Edited comment',
          `/paste/${paste.id}`,
          `By ${comment.author}`
        );
      }
      await saveDb();
      sendJson(res, 200, { comment, paste: toPublicPaste(paste, user, true) });
      return;
    }

    if (method === 'DELETE' && commentItemMatch) {
      const user = getAuthenticatedUser(req, true);
      if (!user) {
        sendJson(res, 401, { error: 'Sign in required' });
        return;
      }
      const pasteId = decodeURIComponent(commentItemMatch[1]);
      const commentId = decodeURIComponent(commentItemMatch[2]);
      const paste = dbCache.pastes.find((p) => p.id === pasteId);
      if (!paste) {
        sendJson(res, 404, { error: 'Paste not found' });
        return;
      }
      const idx = paste.comments.findIndex((c) => c.id === commentId);
      if (idx === -1) {
        sendJson(res, 404, { error: 'Comment not found' });
        return;
      }
      const comment = paste.comments[idx];
      const isOwner = comment.author.toLowerCase() === user.usernameLower;
      if (!isOwner && !STAFF_RANKS.has(user.rank)) {
        sendJson(res, 403, { error: 'You do not have permission to delete this comment.' });
        return;
      }
      paste.comments.splice(idx, 1);
      paste.commentsCount = paste.comments.length;
      if (!isOwner && STAFF_RANKS.has(user.rank)) {
        addAuditLog(
          user,
          'Deleted comment',
          `/paste/${paste.id}`,
          `By ${comment.author}`
        );
      }
      await saveDb();
      sendJson(res, 200, { paste: toPublicPaste(paste, user, true) });
      return;
    }

    const pasteMatch = pathname.match(/^\/api\/pastes\/([^/]+)$/);
    if (pasteMatch) {
      const pasteId = decodeURIComponent(pasteMatch[1]);
      if (method === 'GET') {
        const viewer = getAuthenticatedUser(req, false);
        const paste = dbCache.pastes.find((p) => p.id === pasteId);
        if (!paste) {
          sendJson(res, 404, { error: 'Paste not found' });
          return;
        }
        if ((paste.visibility || 'public') === 'private' && !isOwnerOrStaff(paste, viewer)) {
          sendJson(res, 403, { error: 'This paste is private.' });
          return;
        }
        sendJson(res, 200, { paste: toPublicPaste(paste, viewer) });
        return;
      }
      if (method === 'PATCH') {
        const user = getAuthenticatedUser(req, true);
        if (!user) {
          sendJson(res, 401, { error: 'Sign in required' });
          return;
        }
        const paste = dbCache.pastes.find((p) => p.id === pasteId);
        if (!paste) {
          sendJson(res, 404, { error: 'Paste not found' });
          return;
        }
        if (!isOwnerOrStaff(paste, user)) {
          sendJson(res, 403, { error: 'You do not have permission to edit this paste.' });
          return;
        }

        const body = await readJsonBody(req);
        const {
          title,
          content,
          mimeType,
          visibility,
          expirationOption,
          isPinned,
          pinColor,
          password,
          tags,
        } = body;

        if (content !== undefined) {
          if (!isNonEmptyString(content, 200000)) {
            sendJson(res, 400, { error: 'Paste content is required (max 200,000 chars).' });
            return;
          }
          paste.content = content;
        }
        if (title !== undefined) {
          if (typeof title !== 'string' || title.length > 120) {
            sendJson(res, 400, { error: 'Title must be 120 characters or fewer.' });
            return;
          }
          paste.title = title.trim() || 'Untitled Paste';
        }
        if (tags !== undefined) {
          paste.tags = normalizeTags(tags);
        }
        if (typeof mimeType === 'string' && ALLOWED_MIME_TYPES.has(mimeType)) {
          if (
            mimeType === 'text/markdown' &&
            paste.mimeType !== 'text/markdown' &&
            !MARKDOWN_RANKS.has(user.rank)
          ) {
            sendJson(res, 403, { error: 'Markdown pastes require Elite, Council, or Staff rank.' });
            return;
          }
          paste.mimeType = mimeType;
        }
        if (
          typeof visibility === 'string' &&
          ALLOWED_VISIBILITIES.has(visibility as PasteVisibility)
        ) {
          paste.visibility = visibility as PasteVisibility;
        }
        if (
          typeof expirationOption === 'string' &&
          ALLOWED_EXPIRATIONS.has(expirationOption as ExpirationOption)
        ) {
          const exp = resolveExpiration(expirationOption as ExpirationOption);
          paste.expirationOption = exp.expirationOption;
          paste.expiresAt = exp.expiresAt;
          paste.burnAfterReading = exp.burnAfterReading;
          paste.burned = false;
        }
        if (password !== undefined) {
          if (typeof password !== 'string' || password.length > 128) {
            sendJson(res, 400, { error: 'Paste password must be 128 characters or fewer.' });
            return;
          }
          if (password === '') {
            paste.passwordSalt = undefined;
            paste.passwordHash = undefined;
          } else {
            const nextPwd = hashPassword(password);
            paste.passwordSalt = nextPwd.salt;
            paste.passwordHash = nextPwd.hash;
          }
        }
        const canPin = PIN_RANKS.has(user.rank);
        if (canPin && typeof isPinned === 'boolean') {
          const wasPinned = paste.isPinned;
          paste.isPinned = (paste.visibility || 'public') === 'public' && isPinned;
          paste.pinColor =
            paste.isPinned &&
            typeof pinColor === 'string' &&
            ALLOWED_PIN_COLORS.has(pinColor)
              ? (pinColor as StoredPaste['pinColor'])
              : paste.isPinned
                ? paste.pinColor
                : undefined;
          if (!paste.isPinned) {
            paste.pinnedUntil = null;
          } else if (!wasPinned) {
            paste.pinnedUntil = STAFF_RANKS.has(user.rank)
              ? null
              : new Date(Date.now() + ELITE_PIN_DURATION_MS).toISOString();
          }
        } else if ((paste.visibility || 'public') !== 'public') {
          paste.isPinned = false;
          paste.pinColor = undefined;
          paste.pinnedUntil = null;
        }

        const now = new Date();
        paste.updatedAt = now.toISOString();
        paste.editedDate = formatDisplayDate(now);
        await saveDb();
        sendJson(res, 200, { paste: toPublicPaste(paste, user, true) });
        return;
      }
      if (method === 'DELETE') {
        const user = getAuthenticatedUser(req, true);
        if (!user) {
          sendJson(res, 401, { error: 'Sign in required' });
          return;
        }
        const idx = dbCache.pastes.findIndex((p) => p.id === pasteId);
        if (idx === -1) {
          sendJson(res, 404, { error: 'Paste not found' });
          return;
        }
        const paste = dbCache.pastes[idx];
        if (!isOwnerOrStaff(paste, user)) {
          sendJson(res, 403, { error: 'You do not have permission to delete this paste.' });
          return;
        }
        const isOwner =
          paste.author !== 'Anonymous' && paste.author.toLowerCase() === user.usernameLower;
        dbCache.pastes.splice(idx, 1);
        dbCache.reports = dbCache.reports.filter((r) => r.pasteId !== paste.id);
        if (!isOwner && STAFF_RANKS.has(user.rank)) {
          addAuditLog(
            user,
            'Deleted paste',
            `/paste/${paste.id}`,
            `${paste.title} (by ${paste.author})`
          );
        }
        await saveDb();
        sendJson(res, 200, { ok: true });
        return;
      }
    }

    // Reports list & dismiss (staff only)
    if (method === 'GET' && pathname === '/api/reports') {
      const user = getAuthenticatedUser(req, false);
      if (!user || !STAFF_RANKS.has(user.rank)) {
        sendJson(res, 403, { error: 'Forbidden' });
        return;
      }
      sendJson(res, 200, { reports: dbCache.reports });
      return;
    }

    const reportDeleteMatch = pathname.match(/^\/api\/reports\/([^/]+)$/);
    if (method === 'DELETE' && reportDeleteMatch) {
      const user = getAuthenticatedUser(req, true);
      if (!user || !STAFF_RANKS.has(user.rank)) {
        sendJson(res, 403, { error: 'Staff access required.' });
        return;
      }
      const reportId = decodeURIComponent(reportDeleteMatch[1]);
      const removed = dbCache.reports.find((r) => r.id === reportId);
      const before = dbCache.reports.length;
      dbCache.reports = dbCache.reports.filter((r) => r.id !== reportId);
      if (dbCache.reports.length === before) {
        sendJson(res, 404, { error: 'Report not found.' });
        return;
      }
      if (removed) {
        addAuditLog(
          user,
          'Dismissed report',
          `/paste/${removed.pasteId}`,
          removed.reason
        );
      }
      await saveDb();
      sendJson(res, 200, { ok: true });
      return;
    }

    // Support Tickets
    if (method === 'GET' && pathname === '/api/tickets/counts') {
      const user = getAuthenticatedUser(req, false);
      if (!user) {
        sendJson(res, 401, { error: 'Sign in required' });
        return;
      }
      const answeredTicketsCount = dbCache.tickets.filter(
        (t) => t.authorLower === user.usernameLower && t.status === 'answered'
      ).length;
      const openTicketsCount = STAFF_RANKS.has(user.rank)
        ? dbCache.tickets.filter((t) => t.status === 'open').length
        : 0;
      sendJson(res, 200, { answeredTicketsCount, openTicketsCount });
      return;
    }

    if (method === 'GET' && pathname === '/api/tickets') {
      const user = getAuthenticatedUser(req, false);
      if (!user) {
        sendJson(res, 401, { error: 'Sign in required' });
        return;
      }
      const mine = sortTicketsForQueue(
        dbCache.tickets.filter((t) => t.authorLower === user.usernameLower)
      ).map(toPublicTicket);
      sendJson(res, 200, { tickets: mine });
      return;
    }

    if (method === 'POST' && pathname === '/api/tickets') {
      const user = getAuthenticatedUser(req, true);
      if (!user) {
        sendJson(res, 401, { error: 'Sign in required to open a support ticket.' });
        return;
      }
      if (!checkRateLimit(res, 'ticket-create', `u:${user.id}`, 5, 15 * 60 * 1000)) {
        return;
      }
      const body = await readJsonBody(req);
      const subject = typeof body.subject === 'string' ? body.subject.trim() : '';
      const rawCategory = typeof body.category === 'string' ? body.category.trim() : 'other';
      const rawPriority = typeof body.priority === 'string' ? body.priority.trim() : 'normal';
      const message = typeof body.message === 'string' ? body.message.trim() : '';

      if (subject.length < 3 || subject.length > 120) {
        sendJson(res, 400, { error: 'Subject must be between 3 and 120 characters.' });
        return;
      }
      if (message.length < 5 || message.length > 2000) {
        sendJson(res, 400, { error: 'Message must be between 5 and 2000 characters.' });
        return;
      }
      const category: TicketCategory = ALLOWED_TICKET_CATEGORIES.has(rawCategory as TicketCategory)
        ? (rawCategory as TicketCategory)
        : 'other';
      const priority: TicketPriority = ALLOWED_TICKET_PRIORITIES.has(rawPriority as TicketPriority)
        ? (rawPriority as TicketPriority)
        : 'normal';

      const now = new Date().toISOString();
      const ticketNumber = dbCache.nextTicketNumber || dbCache.tickets.length + 1;
      dbCache.nextTicketNumber = ticketNumber + 1;

      const ticket: StoredTicket = {
        id: `t-${crypto.randomBytes(4).toString('hex')}`,
        number: ticketNumber,
        author: user.username,
        authorLower: user.usernameLower,
        subject,
        category,
        priority,
        status: 'open',
        createdAt: now,
        updatedAt: now,
        messages: [
          {
            id: crypto.randomBytes(5).toString('hex'),
            author: user.username,
            authorLower: user.usernameLower,
            isStaff: STAFF_RANKS.has(user.rank),
            text: message,
            createdAt: now,
          },
        ],
      };

      dbCache.tickets.unshift(ticket);
      if (dbCache.tickets.length > MAX_TICKETS) {
        // Prefer pruning oldest closed tickets first
        const closedIdx = dbCache.tickets.map((t, i) => ({ t, i })).reverse().find((x) => x.t.status === 'closed');
        if (closedIdx) {
          dbCache.tickets.splice(closedIdx.i, 1);
        } else {
          dbCache.tickets.pop();
        }
      }

      notifyStaff(
        `New ticket #${ticket.number}`,
        `${user.username}: ${subject}`,
        '/admin',
        user.usernameLower
      );
      await saveDb();
      sendJson(res, 201, { ticket: toPublicTicket(ticket) });
      return;
    }

    const ticketMsgMatch = pathname.match(/^\/api\/tickets\/([^/]+)\/messages$/);
    if (method === 'POST' && ticketMsgMatch) {
      const user = getAuthenticatedUser(req, true);
      if (!user) {
        sendJson(res, 401, { error: 'Sign in required' });
        return;
      }
      if (!checkRateLimit(res, 'ticket-reply', `u:${user.id}`, 15, 5 * 60 * 1000)) {
        return;
      }
      const ticketId = decodeURIComponent(ticketMsgMatch[1]);
      const ticket = dbCache.tickets.find((t) => t.id === ticketId);
      if (!ticket) {
        sendJson(res, 404, { error: 'Ticket not found.' });
        return;
      }
      const userIsStaff = STAFF_RANKS.has(user.rank);
      const userIsOwner = ticket.authorLower === user.usernameLower;
      if (!userIsOwner && !userIsStaff) {
        sendJson(res, 403, { error: 'You do not have access to this ticket.' });
        return;
      }
      if (ticket.status === 'closed') {
        sendJson(res, 400, { error: 'This ticket is closed. Reopen it to send a reply.' });
        return;
      }
      if (ticket.messages.length >= MAX_TICKET_MESSAGES) {
        sendJson(res, 400, { error: 'Ticket reply limit reached. Please open a new ticket.' });
        return;
      }
      const body = await readJsonBody(req);
      const text = typeof body.text === 'string' ? body.text.trim() : '';
      if (text.length < 1 || text.length > 2000) {
        sendJson(res, 400, { error: 'Reply must be between 1 and 2000 characters.' });
        return;
      }

      const now = new Date().toISOString();
      ticket.messages.push({
        id: crypto.randomBytes(5).toString('hex'),
        author: user.username,
        authorLower: user.usernameLower,
        isStaff: userIsStaff && !userIsOwner,
        text,
        createdAt: now,
      });
      ticket.updatedAt = now;
      ticket.status = userIsStaff && !userIsOwner ? 'answered' : 'open';

      if (userIsStaff && !userIsOwner) {
        addNotification(
          ticket.authorLower,
          'ticket',
          `Reply on ticket #${ticket.number}`,
          `${user.username} replied to "${ticket.subject}".`,
          '/support'
        );
      } else {
        notifyStaff(
          `Ticket #${ticket.number} updated`,
          `${user.username} replied to "${ticket.subject}".`,
          '/admin',
          user.usernameLower
        );
      }

      await saveDb();
      sendJson(res, 200, { ticket: toPublicTicket(ticket) });
      return;
    }

    const ticketItemMatch = pathname.match(/^\/api\/tickets\/([^/]+)$/);
    if (ticketItemMatch) {
      const ticketId = decodeURIComponent(ticketItemMatch[1]);

      if (method === 'GET') {
        const user = getAuthenticatedUser(req, false);
        if (!user) {
          sendJson(res, 401, { error: 'Sign in required' });
          return;
        }
        const ticket = dbCache.tickets.find((t) => t.id === ticketId);
        if (!ticket) {
          sendJson(res, 404, { error: 'Ticket not found.' });
          return;
        }
        if (ticket.authorLower !== user.usernameLower && !STAFF_RANKS.has(user.rank)) {
          sendJson(res, 403, { error: 'You do not have access to this ticket.' });
          return;
        }
        sendJson(res, 200, { ticket: toPublicTicket(ticket) });
        return;
      }

      if (method === 'PATCH') {
        const user = getAuthenticatedUser(req, true);
        if (!user) {
          sendJson(res, 401, { error: 'Sign in required' });
          return;
        }
        const ticket = dbCache.tickets.find((t) => t.id === ticketId);
        if (!ticket) {
          sendJson(res, 404, { error: 'Ticket not found.' });
          return;
        }
        const userIsStaff = STAFF_RANKS.has(user.rank);
        const userIsOwner = ticket.authorLower === user.usernameLower;
        if (!userIsOwner && !userIsStaff) {
          sendJson(res, 403, { error: 'You do not have access to this ticket.' });
          return;
        }

        const body = await readJsonBody(req);
        const prevStatus = ticket.status;
        const changes: string[] = [];

        if (typeof body.status === 'string') {
          const nextStatus = body.status.trim() as TicketStatus;
          if (!ALLOWED_TICKET_STATUSES.has(nextStatus)) {
            sendJson(res, 400, { error: 'Invalid ticket status.' });
            return;
          }
          if (!userIsStaff && nextStatus === 'answered') {
            sendJson(res, 403, { error: 'Only staff can mark a ticket as answered.' });
            return;
          }
          if (nextStatus !== ticket.status) {
            ticket.status = nextStatus;
            if (nextStatus === 'closed') {
              ticket.closedBy = user.username;
              ticket.closedAt = new Date().toISOString();
            } else {
              ticket.closedBy = undefined;
              ticket.closedAt = undefined;
            }
            changes.push(`status: ${nextStatus}`);
          }
        }

        if (typeof body.priority === 'string') {
          if (!userIsStaff) {
            sendJson(res, 403, { error: 'Only staff can change ticket priority.' });
            return;
          }
          const nextPriority = body.priority.trim() as TicketPriority;
          if (!ALLOWED_TICKET_PRIORITIES.has(nextPriority)) {
            sendJson(res, 400, { error: 'Invalid ticket priority.' });
            return;
          }
          if (nextPriority !== ticket.priority) {
            ticket.priority = nextPriority;
            changes.push(`priority: ${nextPriority}`);
          }
        }

        if (typeof body.category === 'string') {
          if (!userIsStaff) {
            sendJson(res, 403, { error: 'Only staff can change ticket category.' });
            return;
          }
          const nextCategory = body.category.trim() as TicketCategory;
          if (!ALLOWED_TICKET_CATEGORIES.has(nextCategory)) {
            sendJson(res, 400, { error: 'Invalid ticket category.' });
            return;
          }
          if (nextCategory !== ticket.category) {
            ticket.category = nextCategory;
            changes.push(`category: ${nextCategory}`);
          }
        }

        if (changes.length > 0) {
          ticket.updatedAt = new Date().toISOString();
          if (userIsStaff && !userIsOwner) {
            addAuditLog(user, 'Updated ticket', `#${ticket.number}`, changes.join(', '));
            if (prevStatus !== ticket.status && (ticket.status === 'closed' || ticket.status === 'open')) {
              addNotification(
                ticket.authorLower,
                'ticket',
                `Ticket #${ticket.number} ${ticket.status === 'closed' ? 'closed' : 'reopened'}`,
                `${user.username} ${ticket.status === 'closed' ? 'closed' : 'reopened'} "${ticket.subject}".`,
                '/support'
              );
            }
          }
          await saveDb();
        }
        sendJson(res, 200, { ticket: toPublicTicket(ticket) });
        return;
      }

      if (method === 'DELETE') {
        const user = getAuthenticatedUser(req, true);
        if (!user || !STAFF_RANKS.has(user.rank)) {
          sendJson(res, 403, { error: 'Staff access required.' });
          return;
        }
        const removed = dbCache.tickets.find((t) => t.id === ticketId);
        if (!removed) {
          sendJson(res, 404, { error: 'Ticket not found.' });
          return;
        }
        dbCache.tickets = dbCache.tickets.filter((t) => t.id !== ticketId);
        addAuditLog(user, 'Deleted ticket', `#${removed.number}`, removed.subject);
        await saveDb();
        sendJson(res, 200, { ok: true });
        return;
      }
    }

    sendJson(res, 404, { error: 'API route not found' });
  } catch (err: unknown) {
    const status = (err as { status?: number })?.status;
    if (err instanceof SyntaxError || status === 400) {
      sendJson(res, 400, { error: 'Invalid JSON request body' });
      return;
    }
    if (status === 413) {
      sendJson(res, 413, { error: 'Request payload too large' });
      return;
    }
    console.error('WDNC API error:', err);
    sendJson(res, 500, { error: 'Server error' });
  }
}

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  await handleApiRequest(req, res);
}
