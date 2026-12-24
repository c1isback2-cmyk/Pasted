import crypto from 'node:crypto';
import fs from 'node:fs';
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
  bookmarks?: string[];
  following?: string[];
  joinedDate: string;
  createdAt: string;
  passwordSalt: string;
  passwordHash: string;
  storageQuotaOverrideMb?: number | null;
}

type CloudFileCategory =
  | 'image'
  | 'video'
  | 'audio'
  | 'document'
  | 'code'
  | 'archive'
  | 'other';

type CloudFileVisibility = 'private' | 'unlisted' | 'public';

interface StoredCloudFolder {
  id: string;
  name: string;
  parentId: string | null;
  ownerLower: string;
  color?: string;
  starred?: boolean;
  trashed?: boolean;
  trashedAt?: string;
  createdAt: string;
  updatedAt: string;
}

interface StoredCloudFile {
  id: string;
  name: string;
  mimeType: string;
  category: CloudFileCategory;
  sizeBytes: number;
  sha256: string;
  storageKey: string;
  folderId: string | null;
  owner: string;
  ownerLower: string;
  ownerRank?: UserRank;
  visibility: CloudFileVisibility;
  passwordSalt?: string;
  passwordHash?: string;
  expirationOption: ExpirationOption;
  expiresAt: string | null;
  burnAfterDownload: boolean;
  burned?: boolean;
  starred: boolean;
  trashed: boolean;
  trashedAt?: string;
  tags: string[];
  notes: string;
  downloads: number;
  views: number;
  quarantined?: boolean;
  quarantinedAt?: string;
  quarantinedReason?: string;
  createdAt: string;
  updatedAt: string;
  lastAccessedAt?: string;
}

type ShortLinkExpirationOption = 'never' | '1h' | '1d' | '7d' | '30d';

interface StoredShortLink {
  id: string;
  code: string;
  codeLower: string;
  targetUrl: string;
  title: string;
  owner: string;
  ownerLower: string;
  ownerRank?: UserRank;
  clicks: number;
  maxClicks: number | null;
  expirationOption: ShortLinkExpirationOption;
  expiresAt: string | null;
  passwordSalt?: string;
  passwordHash?: string;
  isActive: boolean;
  lastClickedAt?: string;
  createdAt: string;
  updatedAt: string;
}

interface StoredShortLinkDailyUsage {
  date: string;
  count: number;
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
  quarantined?: boolean;
  quarantinedAt?: string;
  quarantinedReason?: string;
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

interface StoredReportAutoModCheck {
  verdict: 'flagged' | 'spam_report' | 'clean' | 'skipped';
  pasteFlags: string[];
  reportFlags: string[];
  summary: string;
  checkedAt: string;
  aiPowered?: boolean;
  aiModel?: string;
  aiSeverity?: number;
  aiSeverityLabel?: string;
  aiViolationProb?: number;
  aiSpamReportProb?: number;
  aiMatchesReasonProb?: number;
  aiCategory?: string;
  aiRecommendedAction?:
    | 'action_taken_remove'
    | 'review_closely'
    | 'no_action'
    | 'dismiss_spam_report';
  aiConfidence?: number;
  aiLatencyMs?: number;
  aiError?: string;
  evidence?: string[];
}

interface StoredReport {
  id: string;
  pasteId: string;
  reason: string;
  details: string;
  reporter: string;
  createdAt: string;
  autoModCheck?: StoredReportAutoModCheck;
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
  type: 'mention' | 'comment' | 'upgrade' | 'ticket' | 'follow' | 'broadcast' | 'report';
  title: string;
  message: string;
  linkUrl: string;
  read: boolean;
  createdAt: string;
}

type TicketStatus = 'open' | 'answered' | 'closed';
type TicketCategory = 'account' | 'upgrade' | 'paste' | 'bug' | 'report' | 'appeal' | 'other';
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

interface StoredSiteSettings {
  allowRegistrations: boolean;
  allowAnonymousPastes: boolean;
  readOnlyMode: boolean;
  maxPasteLength: number;
  blockedKeywords: string[];
  updatedAt?: string;
  updatedBy?: string;
}

interface StoredSiteTheme {
  theme:
    | 'normal'
    | 'christmas'
    | 'new_years'
    | 'halloween'
    | 'easter'
    | 'valentines'
    | 'autumn';
  updatedAt?: string;
  updatedBy?: string;
}

interface StoredBotSettings {
  welcomeBotEnabled: boolean;
  welcomeTitle: string;
  welcomeMessage: string;
  welcomeLinkUrl: string;
  autoModEnabled: boolean;
  autoModSecrets: boolean;
  autoModSpam: boolean;
  autoModCheckReports: boolean;
  autoModAiEnabled: boolean;
  autoModAutoDismissSpam: boolean;
  autoModAutoQuarantineCritical: boolean;
  digestBotEnabled: boolean;
  digestPinPost: boolean;
  digestLastRunAt?: string;
  updatedAt?: string;
  updatedBy?: string;
}

interface StoredBotLogItem {
  id: string;
  bot: 'WelcomeBot' | 'AutoMod' | 'DigestBot';
  action: string;
  target: string;
  createdAt: string;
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
  siteSettings: StoredSiteSettings;
  siteTheme: StoredSiteTheme;
  botSettings: StoredBotSettings;
  botLogs: StoredBotLogItem[];
  notifications: StoredNotification[];
  auditLogs: StoredAuditLog[];
  tickets: StoredTicket[];
  cloudFolders: StoredCloudFolder[];
  cloudFiles: StoredCloudFile[];
  shortLinks: StoredShortLink[];
  shortLinkDailyUsage: Record<string, StoredShortLinkDailyUsage>;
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

interface StoredActivityEvent {
  id: string;
  sessionId: string;
  username?: string;
  userRank?: UserRank;
  type: 'pageview' | 'click' | 'move' | 'scroll' | 'copy' | 'focus' | 'error';
  path: string;
  label?: string;
  target?: string;
  x?: number;
  y?: number;
  scrollPct?: number;
  viewport?: string;
  device?: 'desktop' | 'tablet' | 'mobile';
  durationMs?: number;
  createdAt: string;
}

const ALLOWED_ACTIVITY_TYPES = new Set([
  'pageview',
  'click',
  'move',
  'scroll',
  'copy',
  'focus',
  'error',
]);
const MAX_ACTIVITY_EVENTS = 1500;
const ACTIVITY_KV_KEY = 'wdnc_activity_v1';
let activityEvents: StoredActivityEvent[] = [];
let activitySaveTimer: ReturnType<typeof setTimeout> | null = null;

function sanitizeActivityPath(raw: string): string {
  const withoutOrigin = raw.replace(/^https?:\/\/[^/]+/i, '');
  const pathOnly = withoutOrigin.split('#')[0].split('?')[0] || '/';
  const normalized = pathOnly.startsWith('/') ? pathOnly : `/${pathOnly}`;
  return normalized.slice(0, 120);
}

function getActivityFilePath(): string {
  const { dataDir } = getFilePaths();
  return path.join(dataDir, 'activity.json');
}

function loadActivitySyncOnce(): void {
  try {
    const filePath = getActivityFilePath();
    if (fs.existsSync(filePath)) {
      const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
      if (Array.isArray(parsed)) {
        activityEvents = parsed.slice(-MAX_ACTIVITY_EVENTS);
      }
    }
  } catch {
    // ignore corrupt telemetry file
  }
}

let activityLoaded = false;

async function ensureActivityLoaded(): Promise<void> {
  if (activityLoaded) return;
  activityLoaded = true;
  const kv = getKvConfig();
  if (kv) {
    try {
      const res = await fetch(kv.url, {
        method: 'POST',
        cache: 'no-store',
        headers: {
          Authorization: `Bearer ${kv.token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(['GET', ACTIVITY_KV_KEY]),
      });
      if (res.ok) {
        const json = (await res.json()) as { result?: string | null };
        if (typeof json.result === 'string' && json.result) {
          const parsed = JSON.parse(json.result);
          if (Array.isArray(parsed)) {
            activityEvents = parsed.slice(-MAX_ACTIVITY_EVENTS);
          }
        }
      }
    } catch {
      // ignore KV telemetry read error
    }
    return;
  }
  loadActivitySyncOnce();
}

function scheduleActivitySave(immediate = false): void {
  const flush = () => {
    activitySaveTimer = null;
    const snapshot = JSON.stringify(activityEvents);
    const kv = getKvConfig();
    if (kv) {
      void fetch(kv.url, {
        method: 'POST',
        cache: 'no-store',
        headers: {
          Authorization: `Bearer ${kv.token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(['SET', ACTIVITY_KV_KEY, snapshot]),
      }).catch(() => {});
      return;
    }
    const { dataDir } = getFilePaths();
    const targetPath = getActivityFilePath();
    void fsp
      .mkdir(dataDir, { recursive: true })
      .then(() => fsp.writeFile(targetPath, snapshot, 'utf8'))
      .catch(() => {});
  };
  if (immediate) {
    if (activitySaveTimer) clearTimeout(activitySaveTimer);
    flush();
    return;
  }
  if (!activitySaveTimer) {
    activitySaveTimer = setTimeout(flush, 6000);
  }
}

loadActivitySyncOnce();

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
  'appeal',
  'other',
]);
const ALLOWED_TICKET_PRIORITIES = new Set<TicketPriority>(['low', 'normal', 'high']);
const MAX_TICKETS = 500;
const MAX_TICKET_MESSAGES = 100;

const DEFAULT_MAX_PASTE_LENGTH = 200000;
const MIN_PASTE_LENGTH_LIMIT = 1000;
const MAX_BLOCKED_KEYWORDS = 50;

function createDefaultSiteSettings(): StoredSiteSettings {
  return {
    allowRegistrations: true,
    allowAnonymousPastes: true,
    readOnlyMode: false,
    maxPasteLength: DEFAULT_MAX_PASTE_LENGTH,
    blockedKeywords: [],
  };
}

const ALLOWED_SITE_THEMES = new Set<StoredSiteTheme['theme']>([
  'normal',
  'christmas',
  'new_years',
  'halloween',
  'easter',
  'valentines',
  'autumn',
]);

function createDefaultSiteTheme(): StoredSiteTheme {
  return { theme: 'christmas' };
}

const MAX_BOT_LOGS = 120;

function createDefaultBotSettings(): StoredBotSettings {
  return {
    welcomeBotEnabled: true,
    welcomeTitle: 'Welcome to WDNC',
    welcomeMessage: 'Thanks for joining! Create your first paste, explore trending posts, or customize your profile.',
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
}

function addBotLog(
  bot: StoredBotLogItem['bot'],
  action: string,
  target: string
): void {
  dbCache.botLogs.unshift({
    id: `bot_${crypto.randomBytes(5).toString('hex')}`,
    bot,
    action: action.slice(0, 120),
    target: target.slice(0, 100),
    createdAt: new Date().toISOString(),
  });
  if (dbCache.botLogs.length > MAX_BOT_LOGS) {
    dbCache.botLogs = dbCache.botLogs.slice(0, MAX_BOT_LOGS);
  }
}

function detectAutoModFlags(
  title: string,
  content: string,
  settings: StoredBotSettings
): string[] {
  const combined = `${title}\n${content}`;
  const flags: string[] = [];

  if (settings.autoModSecrets) {
    const secretPatterns: { re: RegExp; label: string }[] = [
      { re: /-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----/, label: 'Possible private key' },
      { re: /\bsk-(?:proj-|ant-)?[A-Za-z0-9_-]{24,}\b/, label: 'Possible API key (sk-)' },
      { re: /\b(?:sk|rk)_live_[A-Za-z0-9]{20,}\b/, label: 'Possible live Stripe key' },
      { re: /\b(?:ghp|gho|ghu|ghs)_[A-Za-z0-9]{30,}\b|\bgithub_pat_[A-Za-z0-9_]{30,}\b/, label: 'Possible GitHub token' },
      { re: /\bAKIA[0-9A-Z]{16}\b/, label: 'Possible AWS access key (AKIA)' },
      { re: /\bAIza[0-9A-Za-z_-]{35}\b/, label: 'Possible Google API key (AIza)' },
      { re: /\bxox[baprs]-[A-Za-z0-9-]{20,}\b/, label: 'Possible Slack token' },
      { re: /\b(?:postgres(?:ql)?|mysql|mongodb(?:\+srv)?|redis):\/\/[^:\s/]+:[^@\s]{6,}@[^\s/]+/i, label: 'Database URI with credentials' },
    ];
    for (const p of secretPatterns) {
      if (p.re.test(combined)) {
        flags.push(p.label);
        if (flags.length >= 2) break;
      }
    }
  }

  if (settings.autoModSpam) {
    if (/(.)\1{28,}/.test(combined)) {
      flags.push('Repeated character flood');
    }
    const urlMatches = combined.match(/https?:\/\/\S+/gi);
    if (urlMatches && urlMatches.length > 15) {
      flags.push(`High link density (${urlMatches.length} links)`);
    }
    const shortenerMatches = combined.match(/https?:\/\/(?:bit\.ly|tinyurl\.com|cutt\.ly|rb\.gy|is\.gd|t\.co)\/\S+/gi);
    if (shortenerMatches && shortenerMatches.length >= 3) {
      flags.push(`Shortened link burst (${shortenerMatches.length})`);
    }
    if (/\b(?:free\s+nitro|crypto\s+giveaway|double\s+your\s+(?:btc|eth|crypto)|claim\s+free\s+(?:robux|gift\s*card)|verify\s+your\s+wallet|seed\s+phrase\s+required)\b/i.test(combined)) {
      flags.push('Possible scam or phishing phrase');
    }
    const lines = content
      .split(/\r?\n/)
      .map((l) => l.trim().toLowerCase())
      .filter((l) => l.length >= 10);
    if (lines.length >= 8) {
      const uniqueRatio = new Set(lines).size / lines.length;
      if (uniqueRatio <= 0.35) {
        flags.push('Repetitive line-flood spam');
      }
    }
  }

  return flags;
}

function shannonEntropy(input: string): number {
  if (!input) return 0;
  const freq = new Map<string, number>();
  for (let i = 0; i < input.length; i += 1) {
    const ch = input[i];
    freq.set(ch, (freq.get(ch) || 0) + 1);
  }
  let entropy = 0;
  const len = input.length;
  for (const count of freq.values()) {
    const p = count / len;
    entropy -= p * Math.log2(p);
  }
  return entropy;
}

function passesLuhn(digits: string): boolean {
  let sum = 0;
  let shouldDouble = false;
  for (let i = digits.length - 1; i >= 0; i -= 1) {
    let d = digits.charCodeAt(i) - 48;
    if (d < 0 || d > 9) return false;
    if (shouldDouble) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
    shouldDouble = !shouldDouble;
  }
  return sum > 0 && sum % 10 === 0;
}

function isPlaceholderToken(token: string): boolean {
  return /example|sample|placeholder|your[_-]|xxx+|test[_-]?key|changeme|dummy|replace[_-]?me|000000|123456/i.test(
    token
  );
}

function sigmoid(x: number): number {
  return 1 / (1 + Math.exp(-x));
}

function clamp(num: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, num));
}

const SEVERITY_SHORT_LABELS = [
  'Clean',
  'Low Risk',
  'Minor Issue',
  'Clear Violation',
  'Severe / Urgent',
];

const CATEGORY_LABELS: Record<string, string> = {
  clean: 'Clean',
  leaked_secrets: 'Leaked Secrets',
  spam_or_scam: 'Spam / Scam',
  phishing_or_malware: 'Phishing / Malware',
  doxxing_or_pii: 'Doxxing / PII',
  harassment_or_abuse: 'Harassment / Abuse',
  other_violation: 'Other Violation',
};

const ACTION_LABELS: Record<string, string> = {
  action_taken_remove: 'Remove paste',
  review_closely: 'Review closely',
  no_action: 'No action needed',
  dismiss_spam_report: 'Dismiss spam report',
};

function evaluateSmartModeration(
  report: StoredReport,
  paste: StoredPaste | null,
  baseCheck: StoredReportAutoModCheck
): {
  verdict: StoredReportAutoModCheck['verdict'];
  summary: string;
  aiSeverity: number;
  aiSeverityLabel: string;
  aiViolationProb: number;
  aiSpamReportProb: number;
  aiMatchesReasonProb: number;
  aiCategory: string;
  aiRecommendedAction: NonNullable<StoredReportAutoModCheck['aiRecommendedAction']>;
  aiConfidence: number;
  evidence: string[];
} {
  const isProtected = Boolean(paste?.passwordHash);
  const title = paste?.title || '';
  const rawContent = paste && !isProtected ? paste.content : '';
  const combined = `${title}\n${rawContent}`.slice(0, 24000);
  const lower = combined.toLowerCase();
  const reasonLower = report.reason.toLowerCase();
  const detailsLower = report.details.toLowerCase();

  const scores: Record<string, number> = {
    leaked_secrets: 0,
    spam_or_scam: 0,
    phishing_or_malware: 0,
    doxxing_or_pii: 0,
    harassment_or_abuse: 0,
    other_violation: 0,
  };
  const evidence: string[] = [];

  if (paste && !isProtected) {
    // 1. Leaked Secrets & Entropy Verification
    const secretChecks: { re: RegExp; weight: number; label: string; checkEntropy?: boolean }[] = [
      { re: /-----BEGIN (?:RSA |EC |OPENSSH |DSA |PGP )?PRIVATE KEY-----/, weight: 4.2, label: 'Private key header detected' },
      { re: /\bsk-(?:proj-|ant-)?[A-Za-z0-9_-]{24,}\b/, weight: 3.4, label: 'High-entropy API key (sk-)', checkEntropy: true },
      { re: /\b(?:sk|rk)_live_[A-Za-z0-9]{20,}\b/, weight: 4.0, label: 'Live payment API key', checkEntropy: true },
      { re: /\b(?:ghp|gho|ghu|ghs)_[A-Za-z0-9]{30,}\b|\bgithub_pat_[A-Za-z0-9_]{30,}\b/, weight: 3.8, label: 'GitHub access token', checkEntropy: true },
      { re: /\bAKIA[0-9A-Z]{16}\b/, weight: 3.7, label: 'AWS access key ID' },
      { re: /\bAIza[0-9A-Za-z_-]{35}\b/, weight: 3.3, label: 'Google API key', checkEntropy: true },
      { re: /\bxox[baprs]-[A-Za-z0-9-]{20,}\b/, weight: 3.5, label: 'Slack token', checkEntropy: true },
      { re: /\b[MN][A-Za-z\d]{23}\.[\w-]{6}\.[\w-]{27}\b/, weight: 3.8, label: 'Possible Discord bot token' },
      { re: /\b(?:postgres(?:ql)?|mysql|mongodb(?:\+srv)?|redis):\/\/[^:\s/]+:[^@\s]{6,}@[^\s/]+/i, weight: 3.9, label: 'Database connection URI with password' },
    ];
    for (const sc of secretChecks) {
      const match = combined.match(sc.re);
      if (match) {
        const token = match[0];
        if (isPlaceholderToken(token)) {
          evidence.push(`Ignored placeholder-looking key (${sc.label})`);
          continue;
        }
        if (sc.checkEntropy && shannonEntropy(token) < 3.4) {
          evidence.push(`Low-entropy sample token ignored (${sc.label})`);
          continue;
        }
        scores.leaked_secrets += sc.weight;
        evidence.push(sc.label);
      }
    }

    const envSecretLines = combined.match(
      /^[ \t]*(?:API_KEY|SECRET_KEY|ACCESS_TOKEN|PRIVATE_KEY|DB_PASSWORD|AWS_SECRET_ACCESS_KEY|STRIPE_SECRET)\s*[:=]\s*['"]?[A-Za-z0-9_/+=-]{14,}['"]?/gim
    );
    if (envSecretLines) {
      const realEnv = envSecretLines.filter((line) => {
        const rhs = line.split(/[:=]/).slice(1).join('=').replace(/['"\s]/g, '');
        return rhs.length >= 14 && !isPlaceholderToken(rhs) && shannonEntropy(rhs) >= 3.3;
      });
      if (realEnv.length > 0) {
        scores.leaked_secrets += Math.min(3.5, 1.8 + realEnv.length * 0.5);
        evidence.push(`${realEnv.length} .env credential assignment${realEnv.length === 1 ? '' : 's'}`);
      }
    }

    const jwtMatches = combined.match(/\beyJ[A-Za-z0-9_-]{12,}\.eyJ[A-Za-z0-9_-]{12,}\.[A-Za-z0-9_-]{16,}\b/g);
    if (jwtMatches && jwtMatches.length > 0 && !isPlaceholderToken(jwtMatches[0])) {
      scores.leaked_secrets += 2.2;
      evidence.push(`JWT token detected (${jwtMatches.length})`);
    }

    // 2. Doxxing / PII (SSN, Luhn cards, email:pass combos, address cues)
    const ssnMatch = combined.match(/\b(?!000|666|9\d\d)\d{3}-(?!00)\d{2}-(?!0000)\d{4}\b/);
    if (ssnMatch) {
      scores.doxxing_or_pii += 4.0;
      evidence.push('Possible SSN pattern detected');
    }

    const cardCandidates = combined.match(/\b(?:\d[ -]*?){13,16}\b/g) || [];
    let validLuhnCards = 0;
    for (const c of cardCandidates.slice(0, 12)) {
      const digits = c.replace(/\D/g, '');
      if (digits.length >= 13 && digits.length <= 16 && passesLuhn(digits)) {
        // Ignore common test cards (all same digit / sequential)
        if (!/^(\d)\1+$/.test(digits) && !/^4242424242424242$/.test(digits)) {
          validLuhnCards += 1;
        }
      }
    }
    if (validLuhnCards > 0) {
      scores.doxxing_or_pii += Math.min(4.2, 2.8 + validLuhnCards * 0.5);
      evidence.push(`Luhn-valid card number pattern (${validLuhnCards})`);
    }

    const comboMatches = combined.match(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}:[^\s]{5,}\b/g);
    if (comboMatches && comboMatches.length >= 3) {
      scores.doxxing_or_pii += Math.min(4.0, 2.0 + comboMatches.length * 0.15);
      evidence.push(`Email:password combo dump (${comboMatches.length} lines)`);
    }

    const phoneMatches = combined.match(/(?:\+?1[-.\s]?)?\(?\d{3}\)?[-.\s]\d{3}[-.\s]\d{4}\b/g) || [];
    const hasAddressCue = /\b(?:home\s+address|street|ave\.?|blvd\.?|apt\.?|zip\s*code|doxx?|doxed|ssn|ip\s*address|full\s*name|dob)\b/i.test(lower);
    if (phoneMatches.length >= 1 && hasAddressCue) {
      scores.doxxing_or_pii += 2.6;
      evidence.push('Phone number combined with personal info cues');
    } else if (phoneMatches.length >= 5) {
      scores.doxxing_or_pii += 2.1;
      evidence.push(`Multiple phone numbers (${phoneMatches.length})`);
    }

    // 3. Phishing / Malware / Obfuscated Execution
    const malwarePatterns: { re: RegExp; weight: number; label: string }[] = [
      { re: /(?:curl|wget)\s+[^\n|]{8,}\|\s*(?:sh|bash|zsh|sudo)/i, weight: 2.5, label: 'Remote shell pipe execution (curl/wget | sh)' },
      { re: /powershell(?:\.exe)?\s+.*(?:-enc|-encodedcommand|invoke-expression|\biex\b|downloadstring)/i, weight: 3.2, label: 'Suspicious PowerShell execution' },
      { re: /eval\s*\(\s*(?:atob|Buffer\.from)\s*\(/i, weight: 2.3, label: 'Obfuscated eval(atob/base64) payload' },
      { re: /https?:\/\/(?:canary\.|ptb\.)?discord(?:app)?\.com\/api\/webhooks\/\d+\/[A-Za-z0-9_-]+/i, weight: 3.0, label: 'Discord webhook URL (possible exfiltration)' },
      { re: /\b(?:keylogger|stealer|ransomware|mimikatz|credential\s+harvester|token\s+grabber|rat\s+payload)\b/i, weight: 2.9, label: 'Malware / stealer keyword' },
      { re: /\b(?:verify\s+your\s+(?:wallet|account\s+now)|seed\s+phrase|recovery\s+phrase|account\s+suspended.*click|urgent.*password\s+reset)\b/i, weight: 3.2, label: 'Phishing / credential-theft cue' },
    ];
    for (const mp of malwarePatterns) {
      if (mp.re.test(combined)) {
        scores.phishing_or_malware += mp.weight;
        evidence.push(mp.label);
      }
    }

    // 4. Spam & Scam Heuristics
    const urls = combined.match(/https?:\/\/\S+/gi) || [];
    if (urls.length > 15) {
      scores.spam_or_scam += Math.min(3.5, 1.5 + (urls.length - 15) * 0.1);
      evidence.push(`High link density (${urls.length} URLs)`);
    }
    const shorteners = combined.match(/https?:\/\/(?:bit\.ly|tinyurl\.com|cutt\.ly|rb\.gy|is\.gd|t\.co)\/\S+/gi) || [];
    if (shorteners.length >= 3) {
      scores.spam_or_scam += 2.2;
      evidence.push(`Shortened URL burst (${shorteners.length})`);
    }
    if (/(.)\1{28,}/.test(combined)) {
      scores.spam_or_scam += 2.3;
      evidence.push('Repeated character flood');
    }
    if (/\b(?:free\s+nitro|crypto\s+giveaway|double\s+your\s+(?:btc|eth|crypto)|claim\s+free\s+(?:robux|gift\s*card)|guaranteed\s+profit|dm\s+me\s+on\s+telegram|join\s+fast\s+limited)\b/i.test(combined)) {
      scores.spam_or_scam += 2.9;
      evidence.push('Scam / giveaway spam phrase');
    }
    const lines = rawContent
      .split(/\r?\n/)
      .map((l) => l.trim().toLowerCase())
      .filter((l) => l.length >= 10);
    if (lines.length >= 8) {
      const uniqueRatio = new Set(lines).size / lines.length;
      if (uniqueRatio <= 0.35) {
        scores.spam_or_scam += 2.4;
        evidence.push(`Repetitive line flood (${Math.round(uniqueRatio * 100)}% unique lines)`);
      }
    }
    const letters = rawContent.replace(/[^A-Za-z]/g, '');
    if (letters.length >= 80) {
      const upperRatio = (letters.match(/[A-Z]/g) || []).length / letters.length;
      if (upperRatio > 0.78) {
        scores.spam_or_scam += 1.0;
        evidence.push(`Excessive ALL-CAPS (${Math.round(upperRatio * 100)}%)`);
      }
    }

    // 5. Harassment / Abuse
    const abusePatterns: { re: RegExp; weight: number; label: string }[] = [
      { re: /\b(?:kill\s+yourself|kys|end\s+your\s+life|i\s+will\s+kill\s+you|swat\s+(?:him|her|them|you))\b/i, weight: 3.9, label: 'Severe threat / self-harm cue' },
      { re: /\b(?:dox\s+this\s+(?:kid|guy|idiot)|ruin\s+(?:his|her|their)\s+life|harass\s+this)\b/i, weight: 2.9, label: 'Targeted harassment cue' },
    ];
    for (const ap of abusePatterns) {
      if (ap.re.test(combined)) {
        scores.harassment_or_abuse += ap.weight;
        evidence.push(ap.label);
      }
    }

    // 6. Developer / Docs Context Dampening (reduces false positives on normal code!)
    const devSignals = [
      /\b(?:import|export|const|let|function|return|class|def|public\s+static|console\.log|print\(|SELECT\s+.*FROM)\b/.test(rawContent),
      /\b(?:example|tutorial|documentation|readme|mock|sample|placeholder|localhost|127\.0\.0\.1)\b/i.test(lower),
      Boolean(paste.tags?.some((t) => /^(?:code|js|ts|py|python|docs|notes|tutorial|guide|dev)$/i.test(t))),
    ].filter(Boolean).length;

    if (devSignals >= 2) {
      // Soften borderline heuristics on legitimate code/docs without ignoring hard secrets/PII
      scores.phishing_or_malware *= 0.65;
      scores.spam_or_scam *= 0.6;
      if (scores.leaked_secrets > 0 && scores.leaked_secrets < 2.5) {
        scores.leaked_secrets *= 0.7;
      }
      evidence.push('Developer/code context detected (false-positive dampening)');
    }
  } else if (isProtected) {
    evidence.push('Paste is password-protected — content cannot be scanned');
  } else {
    evidence.push('Reported paste not found or already deleted');
  }

  // Determine top violation category
  const rankedCategories = Object.entries(scores).sort(([, a], [, b]) => b - a);
  const [topCategory, topScore] = rankedCategories[0];
  const aiCategory = topScore >= 1.2 ? topCategory : 'clean';

  // Incorporate Layer 1 report rule flags
  if (baseCheck.pasteFlags.length > 0 && topScore < 1.8) {
    scores.other_violation += 1.6;
  }

  const maxViolationScore = Math.max(...Object.values(scores), baseCheck.pasteFlags.length > 0 ? 2.4 : 0);
  const violationProb = isProtected
    ? 0.35
    : clamp(sigmoid((maxViolationScore - 1.9) * 1.35), 0.03, 0.98);

  // Reason Cross-Matching: Does report.reason actually match detected signals?
  let reasonMatchScore = 0;
  if (/secret|key|token|leak|password|credential/i.test(reasonLower)) {
    reasonMatchScore = scores.leaked_secrets;
  } else if (/spam|scam|promo|ad|flood/i.test(reasonLower)) {
    reasonMatchScore = scores.spam_or_scam;
  } else if (/phish|malware|virus|malicious|hack/i.test(reasonLower)) {
    reasonMatchScore = scores.phishing_or_malware;
  } else if (/dox|pii|personal|private|address|phone/i.test(reasonLower)) {
    reasonMatchScore = scores.doxxing_or_pii;
  } else if (/harass|abuse|threat|hate/i.test(reasonLower)) {
    reasonMatchScore = scores.harassment_or_abuse;
  } else {
    reasonMatchScore = maxViolationScore * 0.75;
  }
  const matchesReasonProb = isProtected
    ? 0.5
    : clamp(sigmoid((reasonMatchScore - 1.2) * 1.25), 0.04, 0.97);

  // Bad-Faith / Spam Report Scoring
  let spamReportScore = -1.3;
  if (baseCheck.reportFlags.length > 0) {
    spamReportScore += baseCheck.reportFlags.length * 1.4;
    evidence.push(...baseCheck.reportFlags);
  }
  if (!isProtected && paste && violationProb < 0.16 && matchesReasonProb < 0.18) {
    spamReportScore += 1.6;
    if (detailsLower.length === 0) {
      spamReportScore += 0.5;
    }
    evidence.push('Paste appears clean and does not match the report reason');
  }
  if (report.details.trim().length >= 15 && baseCheck.reportFlags.length === 0) {
    spamReportScore -= 0.4;
  }
  const spamReportProb = clamp(sigmoid(spamReportScore), 0.02, 0.97);

  // Severity 0.0 – 4.0
  const rawSeverity = isProtected
    ? 1.5
    : clamp((maxViolationScore / 4.2) * 4, 0, 4);
  const aiSeverity = Math.round(rawSeverity * 10) / 10;
  const severityIdx = Math.max(0, Math.min(4, Math.round(aiSeverity)));
  const aiSeverityLabel = SEVERITY_SHORT_LABELS[severityIdx] || 'Low Risk';

  // Recommended Action & Verdict
  let aiRecommendedAction: NonNullable<StoredReportAutoModCheck['aiRecommendedAction']> = 'no_action';
  let verdict: StoredReportAutoModCheck['verdict'] = 'clean';

  if (isProtected) {
    aiRecommendedAction = 'review_closely';
    verdict = baseCheck.reportFlags.length > 0 ? 'spam_report' : 'clean';
  } else if (violationProb >= 0.65 || aiSeverity >= 2.2 || baseCheck.pasteFlags.length > 0) {
    aiRecommendedAction = aiSeverity >= 2.6 || violationProb >= 0.78 ? 'action_taken_remove' : 'review_closely';
    verdict = 'flagged';
  } else if (spamReportProb >= 0.68 || baseCheck.reportFlags.length > 0) {
    aiRecommendedAction = 'dismiss_spam_report';
    verdict = 'spam_report';
  } else if (violationProb >= 0.35) {
    aiRecommendedAction = 'review_closely';
    verdict = 'clean';
  } else {
    aiRecommendedAction = 'no_action';
    verdict = 'clean';
  }

  const aiConfidence = Math.round(
    clamp(
      Math.max(violationProb, 1 - violationProb, spamReportProb) * 100,
      52,
      98
    )
  );

  const catLabel = CATEGORY_LABELS[aiCategory] || aiCategory;
  const actLabel = ACTION_LABELS[aiRecommendedAction] || aiRecommendedAction;
  const summary = `${catLabel} · ${aiSeverityLabel} (${aiSeverity.toFixed(1)}/4) · Suggested: ${actLabel}`;

  return {
    verdict,
    summary,
    aiSeverity,
    aiSeverityLabel,
    aiViolationProb: Math.round(violationProb * 100),
    aiSpamReportProb: Math.round(spamReportProb * 100),
    aiMatchesReasonProb: Math.round(matchesReasonProb * 100),
    aiCategory,
    aiRecommendedAction,
    aiConfidence,
    evidence: [...new Set(evidence)].slice(0, 6),
  };
}

function isProtectedPasteForAutoMod(paste: StoredPaste): boolean {
  if (paste.author === 'WDNC-Bot' || paste.isPinned || paste.passwordHash) return true;
  if (paste.visibility === 'private') return true;
  const authorUser = dbCache.users.find((u) => u.usernameLower === paste.author.toLowerCase());
  if (authorUser && STAFF_RANKS.has(authorUser.rank)) return true;
  return false;
}

function maybeAutoResolveReport(
  report: StoredReport,
  paste: StoredPaste | null
): 'dismissed_spam' | 'quarantined_paste' | null {
  const settings = dbCache.botSettings;
  if (!settings.autoModEnabled || !settings.autoModCheckReports) return null;
  const am = report.autoModCheck;
  if (!am || !am.aiPowered) return null;

  const isAutoDismissCandidate =
    settings.autoModAutoDismissSpam &&
    report.reporter !== 'AutoMod [BOT]' &&
    am.verdict === 'spam_report' &&
    (am.aiViolationProb ?? 0) < 35 &&
    ((am.aiSpamReportProb ?? 0) >= 72 ||
      am.reportFlags.length >= 2 ||
      am.reportFlags.some((f) => f.startsWith('Duplicate report')));

  if (isAutoDismissCandidate) {
    dbCache.reports = dbCache.reports.filter((r) => r.id !== report.id);
    notifyReporterOfOutcome(
      report,
      'no_action',
      paste?.title,
      'Auto-closed by AutoMod (detected as duplicate or spam report).'
    );
    addBotLog(
      'AutoMod',
      'Auto-dismissed spam report',
      `${report.pasteId} by ${report.reporter}`
    );
    return 'dismissed_spam';
  }

  const isAutoQuarantineCandidate =
    settings.autoModAutoQuarantineCritical &&
    paste !== null &&
    !isProtectedPasteForAutoMod(paste) &&
    am.verdict === 'flagged' &&
    (am.aiSeverity ?? 0) >= 3.2 &&
    (am.aiViolationProb ?? 0) >= 85;

  if (isAutoQuarantineCandidate && paste) {
    const catLabel = am.aiCategory ? CATEGORY_LABELS[am.aiCategory] || am.aiCategory : 'critical violation';
    paste.visibility = 'private';
    paste.isPinned = false;
    paste.pinColor = undefined;
    paste.pinnedUntil = null;
    paste.quarantined = true;
    paste.quarantinedAt = new Date().toISOString();
    paste.quarantinedReason = `${catLabel} (${(am.aiSeverity ?? 0).toFixed(1)}/4)`;
    const matchingReports = dbCache.reports.filter((r) => r.pasteId === paste.id);
    dbCache.reports = dbCache.reports.filter((r) => r.pasteId !== paste.id);
    const titlesById = new Map<string, string>([[paste.id, paste.title]]);
    notifyReportersBatch(
      matchingReports,
      'action_taken',
      titlesById,
      'Auto-quarantined by AutoMod for critical policy or security risk.'
    );
    const authorUser = dbCache.users.find((u) => u.usernameLower === paste.author.toLowerCase());
    if (authorUser) {
      addNotification(
        authorUser.usernameLower,
        'report',
        'Paste Auto-Quarantined by AutoMod',
        `Your paste "${paste.title.slice(0, 60)}" was set to private automatically after a critical security/policy check. Contact staff via Tickets if this was a mistake.`,
        `/paste/${paste.id}`
      );
    }
    addBotLog(
      'AutoMod',
      `Auto-quarantined critical paste (${catLabel})`,
      `${paste.title} (${paste.id})`
    );
    return 'quarantined_paste';
  }

  return null;
}

async function runAiCheckOnReport(
  reportId: string,
  options?: { persist?: boolean; logEntry?: boolean; autoAct?: boolean }
): Promise<{
  report: StoredReport;
  latencyMs: number;
  autoAction: 'dismissed_spam' | 'quarantined_paste' | null;
}> {
  const report = dbCache.reports.find((r) => r.id === reportId);
  if (!report) {
    throw new Error('Report not found.');
  }
  const startedAt = Date.now();
  const paste = dbCache.pastes.find((p) => p.id === report.pasteId) || null;
  const baseCheck = runAutoModOnReport(report, paste);
  const scored = evaluateSmartModeration(report, paste, baseCheck);
  const latencyMs = Math.max(0, Date.now() - startedAt);

  report.autoModCheck = {
    ...baseCheck,
    verdict: scored.verdict,
    summary: scored.summary,
    checkedAt: new Date().toISOString(),
    aiPowered: true,
    aiModel: 'wdnc-smart-mod-v2',
    aiSeverity: scored.aiSeverity,
    aiSeverityLabel: scored.aiSeverityLabel,
    aiViolationProb: scored.aiViolationProb,
    aiSpamReportProb: scored.aiSpamReportProb,
    aiMatchesReasonProb: scored.aiMatchesReasonProb,
    aiCategory: scored.aiCategory,
    aiRecommendedAction: scored.aiRecommendedAction,
    aiConfidence: scored.aiConfidence,
    aiLatencyMs: latencyMs,
    aiError: undefined,
    evidence: scored.evidence,
  };

  if (options?.logEntry !== false) {
    const catLabel = CATEGORY_LABELS[scored.aiCategory] || scored.aiCategory;
    addBotLog(
      'AutoMod',
      `Smart ${scored.verdict}: ${catLabel} (${scored.aiSeverity.toFixed(1)}/4, ${latencyMs}ms)`,
      `${report.pasteId} by ${report.reporter}`
    );
  }

  const autoAction = options?.autoAct ? maybeAutoResolveReport(report, paste) : null;

  if (options?.persist !== false) {
    await saveDb();
  }
  return { report, latencyMs, autoAction };
}

async function runAiScanOnReportsBatch(
  reports: StoredReport[],
  options?: { autoAct?: boolean }
): Promise<{
  checked: number;
  flagged: number;
  spamReports: number;
  autoDismissed: number;
  autoQuarantined: number;
  failed: number;
  avgLatencyMs: number;
  errorSample?: string;
}> {
  const targets = [...reports].filter((r) => r.reporter !== 'AutoMod [BOT]');
  let checked = 0;
  let flagged = 0;
  let spamReports = 0;
  let autoDismissed = 0;
  let autoQuarantined = 0;
  let totalLatency = 0;

  for (const r of targets) {
    if (!dbCache.reports.some((open) => open.id === r.id)) continue;
    const res = await runAiCheckOnReport(r.id, {
      persist: false,
      logEntry: false,
      autoAct: Boolean(options?.autoAct),
    });
    checked += 1;
    totalLatency += res.latencyMs;
    const v = res.report.autoModCheck?.verdict;
    if (v === 'flagged') flagged += 1;
    else if (v === 'spam_report') spamReports += 1;
    if (res.autoAction === 'dismissed_spam') autoDismissed += 1;
    else if (res.autoAction === 'quarantined_paste') autoQuarantined += 1;
  }

  return {
    checked,
    flagged,
    spamReports,
    autoDismissed,
    autoQuarantined,
    failed: 0,
    avgLatencyMs: checked > 0 ? Math.round(totalLatency / checked) : 0,
  };
}

function ensureReportsAutoModerated(): boolean {
  const settings = dbCache.botSettings;
  if (!settings.autoModEnabled || !settings.autoModCheckReports || !settings.autoModAiEnabled) {
    return false;
  }
  const pending = dbCache.reports.filter(
    (r) =>
      r.reporter !== 'AutoMod [BOT]' &&
      r.autoModCheck?.aiModel !== 'wdnc-smart-mod-v2'
  );
  if (pending.length === 0) return false;

  let changed = false;
  for (const report of pending) {
    if (!dbCache.reports.some((open) => open.id === report.id)) continue;
    const startedAt = Date.now();
    const paste = dbCache.pastes.find((p) => p.id === report.pasteId) || null;
    const baseCheck = runAutoModOnReport(report, paste);
    const scored = evaluateSmartModeration(report, paste, baseCheck);
    const latencyMs = Math.max(0, Date.now() - startedAt);
    report.autoModCheck = {
      ...baseCheck,
      verdict: scored.verdict,
      summary: scored.summary,
      checkedAt: new Date().toISOString(),
      aiPowered: true,
      aiModel: 'wdnc-smart-mod-v2',
      aiSeverity: scored.aiSeverity,
      aiSeverityLabel: scored.aiSeverityLabel,
      aiViolationProb: scored.aiViolationProb,
      aiSpamReportProb: scored.aiSpamReportProb,
      aiMatchesReasonProb: scored.aiMatchesReasonProb,
      aiCategory: scored.aiCategory,
      aiRecommendedAction: scored.aiRecommendedAction,
      aiConfidence: scored.aiConfidence,
      aiLatencyMs: latencyMs,
      aiError: undefined,
      evidence: scored.evidence,
    };
    maybeAutoResolveReport(report, paste);
    changed = true;
  }
  return changed;
}

function detectReportSpamFlags(
  reason: string,
  details: string,
  reporter: string,
  pasteId: string,
  excludeReportId?: string
): string[] {
  const flags: string[] = [];
  const text = details.trim();

  if (text) {
    if (/(.)\1{18,}/.test(text)) {
      flags.push('Repeated character flood in report details');
    }
    const urlMatches = text.match(/https?:\/\/\S+/gi);
    if (urlMatches && urlMatches.length > 3) {
      flags.push(`Excessive links in report details (${urlMatches.length})`);
    }
    const words = text.toLowerCase().split(/\s+/).filter(Boolean);
    if (words.length >= 6) {
      const freq = new Map<string, number>();
      for (const w of words) freq.set(w, (freq.get(w) || 0) + 1);
      const maxRepeat = Math.max(...freq.values());
      if (maxRepeat / words.length >= 0.65) {
        flags.push('Repetitive spam text in report details');
      }
    }
    if (/\b(?:free\s+nitro|crypto\s+giveaway|click\s+here\s+free|telegram\.me\/\S*bot)\b/i.test(text)) {
      flags.push('Possible spam/phishing link in report details');
    }
  }

  if (reporter && reporter !== 'Anonymous' && reporter !== 'AutoMod [BOT]') {
    const duplicateCount = dbCache.reports.filter(
      (r) =>
        r.id !== excludeReportId &&
        r.pasteId === pasteId &&
        r.reporter.toLowerCase() === reporter.toLowerCase()
    ).length;
    if (duplicateCount >= 1) {
      flags.push(`Duplicate report (${duplicateCount + 1} open from same user)`);
    }
  }

  if (!reason.trim()) {
    flags.push('Missing report reason');
  }

  return flags;
}

function runAutoModOnReport(
  report: StoredReport,
  paste?: StoredPaste | null
): StoredReportAutoModCheck {
  const settings = dbCache.botSettings;
  const checkedAt = new Date().toISOString();
  if (!settings.autoModEnabled || !settings.autoModCheckReports) {
    const skipped: StoredReportAutoModCheck = {
      verdict: 'skipped',
      pasteFlags: [],
      reportFlags: [],
      summary: 'AutoMod report checking is disabled.',
      checkedAt,
    };
    report.autoModCheck = skipped;
    return skipped;
  }

  const pasteFlags =
    paste && !paste.passwordHash
      ? detectAutoModFlags(paste.title, paste.content, settings)
      : [];
  const reportFlags = detectReportSpamFlags(
    report.reason,
    report.details,
    report.reporter,
    report.pasteId,
    report.id
  );

  let verdict: StoredReportAutoModCheck['verdict'] = 'clean';
  let summary = 'No automated spam or secret flags detected.';
  if (pasteFlags.length > 0) {
    verdict = 'flagged';
    summary = `Paste flagged: ${pasteFlags.join(' · ')}`;
  } else if (reportFlags.length > 0) {
    verdict = 'spam_report';
    summary = `Possible spam report: ${reportFlags.join(' · ')}`;
  }

  const result: StoredReportAutoModCheck = {
    verdict,
    pasteFlags,
    reportFlags,
    summary,
    checkedAt,
  };
  report.autoModCheck = result;

  if (verdict !== 'clean') {
    const label = verdict === 'flagged' ? 'Checked report (flagged paste)' : 'Checked report (spam warning)';
    addBotLog('AutoMod', label, `${report.pasteId} by ${report.reporter}`);
  }
  return result;
}

function notifyReporterOfOutcome(
  report: StoredReport,
  outcome: 'action_taken' | 'no_action',
  pasteTitle?: string,
  note?: string
): boolean {
  if (!report.reporter || report.reporter === 'Anonymous' || report.reporter === 'AutoMod [BOT]') {
    return false;
  }
  const user = dbCache.users.find((u) => u.usernameLower === report.reporter.toLowerCase());
  if (!user) return false;

  const label = (pasteTitle || `/paste/${report.pasteId}`).slice(0, 60);
  const cleanNote = typeof note === 'string' && note.trim() ? ` Note: ${note.trim().slice(0, 90)}` : '';
  const pasteStillExists = dbCache.pastes.some((p) => p.id === report.pasteId);

  if (outcome === 'action_taken') {
    addNotification(
      user.usernameLower,
      'report',
      'Report Update: Action Taken',
      `Thanks for reporting "${label}". Our team reviewed your report and action was taken.${cleanNote}`,
      '/'
    );
  } else {
    addNotification(
      user.usernameLower,
      'report',
      'Report Update: No Action Taken',
      `We reviewed your report on "${label}" and no action was taken.${cleanNote}`,
      pasteStillExists ? `/paste/${report.pasteId}` : '/'
    );
  }
  return true;
}

function notifyReportersBatch(
  reports: StoredReport[],
  outcome: 'action_taken' | 'no_action',
  pasteTitlesById: Map<string, string>,
  note?: string
): number {
  const seen = new Set<string>();
  let sent = 0;
  for (const r of reports) {
    const key = `${r.reporter.toLowerCase()}::${r.pasteId}`;
    if (seen.has(key)) continue;
    seen.add(key);
    if (notifyReporterOfOutcome(r, outcome, pasteTitlesById.get(r.pasteId), note)) {
      sent += 1;
    }
  }
  return sent;
}

function runAutoModOnPaste(paste: StoredPaste, recordClean = false): boolean {
  const settings = dbCache.botSettings;
  if (!settings.autoModEnabled) return false;
  if (paste.author === 'WDNC-Bot') return false;
  const alreadyFlagged = dbCache.reports.some(
    (r) => r.pasteId === paste.id && r.reporter === 'AutoMod [BOT]'
  );
  if (alreadyFlagged) return false;

  const flags = detectAutoModFlags(paste.title, paste.content, settings);
  const nowIso = new Date().toISOString();

  if (settings.autoModAiEnabled) {
    const syntheticReport: StoredReport = {
      id: `rep_${crypto.randomBytes(5).toString('hex')}`,
      pasteId: paste.id,
      reason: 'AutoMod: Automated content & security scan',
      details: flags.length > 0 ? `[AutoMod Bot] ${flags.join(' · ')}` : '',
      reporter: 'AutoMod [BOT]',
      createdAt: nowIso,
    };
    const baseCheck: StoredReportAutoModCheck = {
      verdict: flags.length > 0 ? 'flagged' : 'clean',
      pasteFlags: flags,
      reportFlags: [],
      summary: flags.length > 0 ? `Paste flagged: ${flags.join(' · ')}` : 'Clean',
      checkedAt: nowIso,
    };
    const scored = evaluateSmartModeration(syntheticReport, paste, baseCheck);

    if (scored.verdict !== 'flagged' && flags.length === 0) {
      if (recordClean) {
        addBotLog('AutoMod', 'Scanned paste (clean)', paste.id);
      }
      return false;
    }

    syntheticReport.autoModCheck = {
      ...baseCheck,
      verdict: scored.verdict,
      summary: scored.summary,
      checkedAt: nowIso,
      aiPowered: true,
      aiModel: 'wdnc-smart-mod-v2',
      aiSeverity: scored.aiSeverity,
      aiSeverityLabel: scored.aiSeverityLabel,
      aiViolationProb: scored.aiViolationProb,
      aiSpamReportProb: scored.aiSpamReportProb,
      aiMatchesReasonProb: scored.aiMatchesReasonProb,
      aiCategory: scored.aiCategory,
      aiRecommendedAction: scored.aiRecommendedAction,
      aiConfidence: scored.aiConfidence,
      aiLatencyMs: 0,
      evidence: scored.evidence,
    };

    const catLabel = CATEGORY_LABELS[scored.aiCategory] || scored.aiCategory;
    if (
      settings.autoModAutoQuarantineCritical &&
      !isProtectedPasteForAutoMod(paste) &&
      scored.aiSeverity >= 3.2 &&
      scored.aiViolationProb >= 85
    ) {
      paste.visibility = 'private';
      paste.isPinned = false;
      paste.pinColor = undefined;
      paste.pinnedUntil = null;
      paste.quarantined = true;
      paste.quarantinedAt = nowIso;
      paste.quarantinedReason = `${catLabel} (${scored.aiSeverity.toFixed(1)}/4)`;
      const authorUser = dbCache.users.find((u) => u.usernameLower === paste.author.toLowerCase());
      if (authorUser) {
        addNotification(
          authorUser.usernameLower,
          'report',
          'Paste Auto-Quarantined by AutoMod',
          `Your paste "${paste.title.slice(0, 60)}" was set to private automatically after a critical ${catLabel.toLowerCase()} check. Contact staff via Tickets if this was a mistake.`,
          `/paste/${paste.id}`
        );
      }
      addBotLog(
        'AutoMod',
        `Auto-quarantined on publish (${catLabel}, ${scored.aiSeverity.toFixed(1)}/4)`,
        `${paste.title} (${paste.id})`
      );
      return true;
    }

    dbCache.reports.unshift(syntheticReport);
    addBotLog(
      'AutoMod',
      `Flagged: ${catLabel} (${scored.aiSeverity.toFixed(1)}/4)`,
      `${paste.title} (${paste.id})`
    );
    return true;
  }

  if (flags.length === 0) {
    if (recordClean) {
      addBotLog('AutoMod', 'Scanned paste (clean)', paste.id);
    }
    return false;
  }

  const newReport: StoredReport = {
    id: `rep_${crypto.randomBytes(5).toString('hex')}`,
    pasteId: paste.id,
    reason: 'AutoMod: Potential rule or secret issue',
    details: `[AutoMod Bot] ${flags.join(' · ')}`,
    reporter: 'AutoMod [BOT]',
    createdAt: nowIso,
    autoModCheck: {
      verdict: 'flagged',
      pasteFlags: flags,
      reportFlags: [],
      summary: `Paste flagged: ${flags.join(' · ')}`,
      checkedAt: nowIso,
    },
  };
  dbCache.reports.unshift(newReport);
  addBotLog('AutoMod', `Flagged: ${flags.join(', ')}`, `${paste.title} (${paste.id})`);
  return true;
}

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
    siteSettings: createDefaultSiteSettings(),
    siteTheme: createDefaultSiteTheme(),
    botSettings: createDefaultBotSettings(),
    botLogs: [],
    notifications: [],
    auditLogs: [],
    tickets: [],
    cloudFolders: [],
    cloudFiles: [],
    shortLinks: [],
    shortLinkDailyUsage: {},
  };
}

const MAX_TAGS = 5;
const TAG_RE = /^[a-z0-9][a-z0-9-]{0,19}$/;
const MENTION_RE = /@([a-zA-Z0-9_-]{3,24})/g;
const MAX_NOTIFICATIONS_GLOBAL = 2500;
const MAX_NOTIFICATIONS_PER_USER = 60;
const MAX_AUDIT_LOGS = 200;

function findBlockedKeyword(text: string, settings = dbCache.siteSettings): string | null {
  if (!text || !Array.isArray(settings?.blockedKeywords) || settings.blockedKeywords.length === 0) {
    return null;
  }
  const lower = text.toLowerCase();
  for (const rawKw of settings.blockedKeywords) {
    const kw = typeof rawKw === 'string' ? rawKw.trim().toLowerCase() : '';
    if (kw.length >= 2 && lower.includes(kw)) {
      return kw;
    }
  }
  return null;
}

function getEffectiveMaxPasteLength(): number {
  const configured = Number(dbCache.siteSettings?.maxPasteLength);
  if (!Number.isFinite(configured)) return DEFAULT_MAX_PASTE_LENGTH;
  return Math.min(DEFAULT_MAX_PASTE_LENGTH, Math.max(MIN_PASTE_LENGTH_LIMIT, Math.round(configured)));
}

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
    siteSettings: (() => {
      const defaults = createDefaultSiteSettings();
      const raw = parsed.siteSettings;
      if (!raw || typeof raw !== 'object') return defaults;
      const rawMax = Number(raw.maxPasteLength);
      const maxPasteLength = Number.isFinite(rawMax)
        ? Math.min(DEFAULT_MAX_PASTE_LENGTH, Math.max(MIN_PASTE_LENGTH_LIMIT, Math.round(rawMax)))
        : defaults.maxPasteLength;
      const seenKw = new Set<string>();
      const blockedKeywords: string[] = [];
      if (Array.isArray(raw.blockedKeywords)) {
        for (const item of raw.blockedKeywords) {
          if (typeof item !== 'string') continue;
          const cleaned = item.trim().slice(0, 60);
          const lower = cleaned.toLowerCase();
          if (cleaned.length >= 2 && !seenKw.has(lower)) {
            seenKw.add(lower);
            blockedKeywords.push(cleaned);
            if (blockedKeywords.length >= MAX_BLOCKED_KEYWORDS) break;
          }
        }
      }
      return {
        allowRegistrations:
          typeof raw.allowRegistrations === 'boolean'
            ? raw.allowRegistrations
            : defaults.allowRegistrations,
        allowAnonymousPastes:
          typeof raw.allowAnonymousPastes === 'boolean'
            ? raw.allowAnonymousPastes
            : defaults.allowAnonymousPastes,
        readOnlyMode:
          typeof raw.readOnlyMode === 'boolean' ? raw.readOnlyMode : defaults.readOnlyMode,
        maxPasteLength,
        blockedKeywords,
        updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : undefined,
        updatedBy: typeof raw.updatedBy === 'string' ? raw.updatedBy : undefined,
      };
    })(),
    siteTheme: (() => {
      const defaults = createDefaultSiteTheme();
      const raw = parsed.siteTheme;
      if (!raw || typeof raw !== 'object') return defaults;
      const candidate = typeof raw.theme === 'string' ? raw.theme : '';
      if (!ALLOWED_SITE_THEMES.has(candidate as StoredSiteTheme['theme'])) {
        return defaults;
      }
      return {
        theme: candidate as StoredSiteTheme['theme'],
        updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : undefined,
        updatedBy: typeof raw.updatedBy === 'string' ? raw.updatedBy : undefined,
      };
    })(),
    botSettings: (() => {
      const defaults = createDefaultBotSettings();
      const raw = parsed.botSettings;
      if (!raw || typeof raw !== 'object') return defaults;
      return {
        welcomeBotEnabled:
          typeof raw.welcomeBotEnabled === 'boolean'
            ? raw.welcomeBotEnabled
            : defaults.welcomeBotEnabled,
        welcomeTitle:
          typeof raw.welcomeTitle === 'string' && raw.welcomeTitle.trim()
            ? raw.welcomeTitle.trim().slice(0, 80)
            : defaults.welcomeTitle,
        welcomeMessage:
          typeof raw.welcomeMessage === 'string' && raw.welcomeMessage.trim()
            ? raw.welcomeMessage.trim().slice(0, 220)
            : defaults.welcomeMessage,
        welcomeLinkUrl:
          typeof raw.welcomeLinkUrl === 'string' && isSafeAnnouncementUrl(raw.welcomeLinkUrl.trim())
            ? raw.welcomeLinkUrl.trim()
            : defaults.welcomeLinkUrl,
        autoModEnabled:
          typeof raw.autoModEnabled === 'boolean' ? raw.autoModEnabled : defaults.autoModEnabled,
        autoModSecrets:
          typeof raw.autoModSecrets === 'boolean' ? raw.autoModSecrets : defaults.autoModSecrets,
        autoModSpam:
          typeof raw.autoModSpam === 'boolean' ? raw.autoModSpam : defaults.autoModSpam,
        autoModCheckReports:
          typeof raw.autoModCheckReports === 'boolean'
            ? raw.autoModCheckReports
            : defaults.autoModCheckReports,
        autoModAiEnabled:
          typeof raw.autoModAiEnabled === 'boolean'
            ? raw.autoModAiEnabled
            : defaults.autoModAiEnabled,
        autoModAutoDismissSpam:
          typeof raw.autoModAutoDismissSpam === 'boolean'
            ? raw.autoModAutoDismissSpam
            : defaults.autoModAutoDismissSpam,
        autoModAutoQuarantineCritical:
          typeof raw.autoModAutoQuarantineCritical === 'boolean'
            ? raw.autoModAutoQuarantineCritical
            : defaults.autoModAutoQuarantineCritical,
        digestBotEnabled:
          typeof raw.digestBotEnabled === 'boolean'
            ? raw.digestBotEnabled
            : defaults.digestBotEnabled,
        digestPinPost:
          typeof raw.digestPinPost === 'boolean' ? raw.digestPinPost : defaults.digestPinPost,
        digestLastRunAt:
          typeof raw.digestLastRunAt === 'string' ? raw.digestLastRunAt : undefined,
        updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : undefined,
        updatedBy: typeof raw.updatedBy === 'string' ? raw.updatedBy : undefined,
      };
    })(),
    botLogs: Array.isArray(parsed.botLogs) ? parsed.botLogs.slice(0, MAX_BOT_LOGS) : [],
    notifications: Array.isArray(parsed.notifications) ? parsed.notifications : [],
    auditLogs: Array.isArray(parsed.auditLogs) ? parsed.auditLogs : [],
    tickets: Array.isArray(parsed.tickets) ? parsed.tickets : [],
    nextTicketNumber:
      typeof parsed.nextTicketNumber === 'number' && parsed.nextTicketNumber >= 1
        ? parsed.nextTicketNumber
        : (Array.isArray(parsed.tickets) ? parsed.tickets.length : 0) + 1,
    cloudFolders: Array.isArray(parsed.cloudFolders) ? parsed.cloudFolders : [],
    cloudFiles: Array.isArray(parsed.cloudFiles) ? parsed.cloudFiles : [],
    shortLinks: Array.isArray(parsed.shortLinks) ? parsed.shortLinks : [],
    shortLinkDailyUsage:
      parsed.shortLinkDailyUsage && typeof parsed.shortLinkDailyUsage === 'object'
        ? parsed.shortLinkDailyUsage
        : {},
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
  for (const f of dbCache.cloudFiles) {
    if (f.ownerLower === usernameLower) {
      f.ownerRank = rankBadge;
    }
  }
  for (const link of dbCache.shortLinks) {
    if (link.ownerLower === usernameLower) {
      link.ownerRank = rankBadge;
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

function applyUsernameChange(user: StoredUser, nextUsername: string): string {
  const oldUsername = user.username;
  const oldLower = user.usernameLower;
  const nextLower = nextUsername.toLowerCase();
  user.username = nextUsername;
  user.usernameLower = nextLower;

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
  for (const u of dbCache.users) {
    if (Array.isArray(u.following) && u.following.includes(oldLower)) {
      u.following = Array.from(
        new Set(u.following.map((f) => (f === oldLower ? nextLower : f)))
      );
    }
  }
  for (const folder of dbCache.cloudFolders) {
    if (folder.ownerLower === oldLower) {
      folder.ownerLower = nextLower;
    }
  }
  for (const file of dbCache.cloudFiles) {
    if (file.ownerLower === oldLower) {
      file.owner = nextUsername;
      file.ownerLower = nextLower;
    }
  }
  for (const link of dbCache.shortLinks) {
    if (link.ownerLower === oldLower) {
      link.owner = nextUsername;
      link.ownerLower = nextLower;
    }
  }
  if (dbCache.shortLinkDailyUsage && dbCache.shortLinkDailyUsage[oldLower]) {
    dbCache.shortLinkDailyUsage[nextLower] = dbCache.shortLinkDailyUsage[oldLower];
    delete dbCache.shortLinkDailyUsage[oldLower];
  }
  return oldUsername;
}

function buildAdminStats() {
  const cutoff24h = Date.now() - 24 * 60 * 60 * 1000;
  let bannedUsers = 0;
  let staffUsers = 0;
  let newUsers24h = 0;
  for (const u of dbCache.users) {
    if (u.isBanned) bannedUsers += 1;
    if (STAFF_RANKS.has(u.rank)) staffUsers += 1;
    const createdMs = new Date(u.createdAt).getTime();
    if (Number.isFinite(createdMs) && createdMs >= cutoff24h) newUsers24h += 1;
  }

  let publicPastes = 0;
  let unlistedPastes = 0;
  let privatePastes = 0;
  let pinnedPastes = 0;
  let lockedPastes = 0;
  let newPastes24h = 0;
  let totalViews = 0;
  let totalUpvotes = 0;
  let totalComments = 0;
  for (const p of dbCache.pastes) {
    const vis = p.visibility || 'public';
    if (vis === 'public') publicPastes += 1;
    else if (vis === 'unlisted') unlistedPastes += 1;
    else if (vis === 'private') privatePastes += 1;
    if (p.isPinned) pinnedPastes += 1;
    if (p.passwordHash && p.passwordSalt) lockedPastes += 1;
    totalViews += Number(p.views) || 0;
    totalUpvotes += Array.isArray(p.upvotes) ? p.upvotes.length : 0;
    totalComments += Array.isArray(p.comments) ? p.comments.length : 0;
    const createdMs = new Date(p.createdAt).getTime();
    if (Number.isFinite(createdMs) && createdMs >= cutoff24h) newPastes24h += 1;
  }

  const activeSessionCutoff = Date.now() - 1000 * SESSION_MAX_AGE_SECONDS;
  const activeSessionsCount = dbCache.sessions.filter(
    (s) => s.createdAt > activeSessionCutoff
  ).length;

  let openTicketsCount = 0;
  let openAppealsCount = 0;
  for (const t of dbCache.tickets) {
    if (t.status === 'open') {
      openTicketsCount += 1;
      if (t.category === 'appeal') openAppealsCount += 1;
    }
  }

  let totalCloudBytes = 0;
  for (const cf of dbCache.cloudFiles) {
    totalCloudBytes += Math.max(0, Number(cf.sizeBytes) || 0);
  }

  return {
    totalUsers: dbCache.users.length,
    bannedUsers,
    staffUsers,
    activeSessionsCount,
    newUsers24h,
    totalPastes: dbCache.pastes.length,
    publicPastes,
    unlistedPastes,
    privatePastes,
    pinnedPastes,
    lockedPastes,
    newPastes24h,
    totalViews,
    totalUpvotes,
    totalComments,
    openReportsCount: dbCache.reports.length,
    pendingUpgradesCount: dbCache.upgradeRequests.filter((r) => r.status === 'pending').length,
    openTicketsCount,
    openAppealsCount,
    totalCloudFiles: dbCache.cloudFiles.length,
    totalCloudBytes,
    totalShortLinks: dbCache.shortLinks.length,
    totalShortLinkClicks: dbCache.shortLinks.reduce((sum, l) => sum + (Number(l.clicks) || 0), 0),
  };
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

const CLOUD_BYTES_PER_MB = 1024 * 1024;
const CLOUD_CHUNK_SIZE = 1024 * 1024;
const CLOUD_KV_PART_SIZE = 1024 * 1024;
const CLOUD_MAX_FOLDERS_PER_USER = 250;
const CLOUD_MAX_FILES_PER_USER = 1500;
const CLOUD_UPLOAD_TTL_MS = 30 * 60 * 1000;
const CLOUD_SIGNING_SECRET = (() => {
  const seed = (
    process.env.CLOUD_SIGNING_SECRET ||
    process.env.SESSION_SECRET ||
    process.env.KV_REST_API_TOKEN ||
    process.env.UPSTASH_REDIS_REST_TOKEN ||
    ''
  ).trim();
  if (seed) {
    return crypto.createHash('sha256').update(`wdnc_cloud_signing:${seed}`).digest('hex');
  }
  return crypto.randomBytes(32).toString('hex');
})();
const CLOUD_STORAGE_KEY_RE = /^blob_[a-f0-9]{24}$/;
const CLOUD_UPLOAD_ID_RE = /^up_[a-f0-9]{24}$/;

const CLOUD_RANK_QUOTAS_MB: Record<UserRank, number> = {
  Member: 100,
  VIP: 500,
  Criminal: 1024,
  Rich: 2560,
  Elite: 5120,
  Council: 10240,
  Mod: 10240,
  Manager: 10240,
  Admin: 10240,
};

// ==================== LINK SHORTENER HELPERS ====================
const SHORT_LINK_DAILY_LIMITS: Record<UserRank, number | null> = {
  Member: 5,
  VIP: 25,
  Criminal: 50,
  Rich: 100,
  Elite: 250,
  Council: null,
  Mod: null,
  Manager: null,
  Admin: null,
};

const SHORT_LINK_EXPIRATIONS = new Set<ShortLinkExpirationOption>([
  'never',
  '1h',
  '1d',
  '7d',
  '30d',
]);

const SHORT_LINK_ALIAS_RE = /^[a-zA-Z0-9_-]{3,32}$/;
const SHORT_LINK_CODE_ALPHABET =
  'abcdefghjkmnpqrstuvwxyz23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
const SHORT_LINK_RESERVED_CODES = new Set([
  'api',
  's',
  'l',
  'admin',
  'login',
  'register',
  'storage',
  'drive',
  'links',
  'shortener',
  'home',
  'upgrade',
  'support',
  'terms',
  'users',
  'paste',
  'u',
  'new',
]);

function getUtcDateKey(date = new Date()): string {
  return date.toISOString().slice(0, 10);
}

function getNextUtcMidnightIso(date = new Date()): string {
  return new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() + 1, 0, 0, 0, 0)
  ).toISOString();
}

function getShortLinkQuotaInfo(user: StoredUser) {
  const today = getUtcDateKey();
  const usage = dbCache.shortLinkDailyUsage?.[user.usernameLower];
  const usedToday = usage && usage.date === today ? Math.max(0, Number(usage.count) || 0) : 0;
  const dailyLimit =
    user.rank in SHORT_LINK_DAILY_LIMITS ? SHORT_LINK_DAILY_LIMITS[user.rank] : 5;
  const remainingToday = dailyLimit === null ? null : Math.max(0, dailyLimit - usedToday);
  const ownedLinks = dbCache.shortLinks.filter((l) => l.ownerLower === user.usernameLower);
  const activeLinksCount = ownedLinks.filter((l) => !isShortLinkUnavailable(l)).length;
  const totalClicks = ownedLinks.reduce((acc, l) => acc + (Number(l.clicks) || 0), 0);
  return {
    rank: user.rank,
    usedToday,
    dailyLimit,
    remainingToday,
    resetsAt: getNextUtcMidnightIso(),
    totalLinks: ownedLinks.length,
    activeLinksCount,
    totalClicks,
  };
}

function incrementShortLinkDailyUsage(usernameLower: string): void {
  const today = getUtcDateKey();
  if (!dbCache.shortLinkDailyUsage || typeof dbCache.shortLinkDailyUsage !== 'object') {
    dbCache.shortLinkDailyUsage = {};
  }
  const prev = dbCache.shortLinkDailyUsage[usernameLower];
  const nextCount = prev && prev.date === today ? Math.max(0, Number(prev.count) || 0) + 1 : 1;
  dbCache.shortLinkDailyUsage[usernameLower] = {
    date: today,
    count: nextCount,
  };
}

function generateShortLinkCode(length = 6): string {
  const existing = new Set(dbCache.shortLinks.map((l) => l.codeLower));
  for (let attempt = 0; attempt < 24; attempt++) {
    const bytes = crypto.randomBytes(length);
    let code = '';
    for (let i = 0; i < length; i++) {
      code += SHORT_LINK_CODE_ALPHABET[bytes[i] % SHORT_LINK_CODE_ALPHABET.length];
    }
    const lower = code.toLowerCase();
    if (!SHORT_LINK_RESERVED_CODES.has(lower) && !existing.has(lower)) {
      return code;
    }
  }
  return `w${crypto.randomBytes(4).toString('hex')}`;
}

function isDisallowedShortTargetHost(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (!host) return true;
  if (
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === '0.0.0.0' ||
    host === '::1' ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host.endsWith('.localhost')
  ) {
    return true;
  }
  const ipv4Match = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4Match) {
    const [a, b] = [Number(ipv4Match[1]), Number(ipv4Match[2])];
    if (a === 10 || a === 127 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 192 && b === 168) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
  }
  if (!host.includes('.')) return true;
  return false;
}

function validateShortTargetUrl(raw: unknown): { ok: true; url: string } | { ok: false; error: string } {
  if (typeof raw !== 'string') {
    return { ok: false, error: 'Destination URL is required.' };
  }
  let candidate = raw.trim();
  if (!candidate) {
    return { ok: false, error: 'Destination URL is required.' };
  }
  if (candidate.length > 2048) {
    return { ok: false, error: 'Destination URL must be 2,048 characters or fewer.' };
  }
  if (/[\x00-\x1f\x7f\s]/.test(candidate)) {
    return { ok: false, error: 'Destination URL contains invalid whitespace or control characters.' };
  }
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(candidate)) {
    if (!/^https?:\/\//i.test(candidate)) {
      return { ok: false, error: 'Only http:// and https:// URLs are allowed.' };
    }
  } else {
    candidate = `https://${candidate}`;
  }
  let parsed: URL;
  try {
    parsed = new URL(candidate);
  } catch {
    return { ok: false, error: 'Please enter a valid URL (e.g. https://example.com).' };
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { ok: false, error: 'Only http:// and https:// URLs are allowed.' };
  }
  if (isDisallowedShortTargetHost(parsed.hostname)) {
    return { ok: false, error: 'Local, private-network, or invalid hostnames cannot be shortened.' };
  }
  return { ok: true, url: parsed.toString() };
}

function getShortLinkUnavailableReason(
  link: StoredShortLink,
  nowMs = Date.now()
): 'disabled' | 'expired' | 'max_clicks' | null {
  if (!link.isActive) return 'disabled';
  if (link.expiresAt) {
    const expMs = new Date(link.expiresAt).getTime();
    if (Number.isFinite(expMs) && expMs <= nowMs) return 'expired';
  }
  if (link.maxClicks !== null && link.clicks >= link.maxClicks) {
    return 'max_clicks';
  }
  return null;
}

function isShortLinkUnavailable(link: StoredShortLink, nowMs = Date.now()): boolean {
  return getShortLinkUnavailableReason(link, nowMs) !== null;
}

function toPublicShortLink(link: StoredShortLink) {
  const unavailableReason = getShortLinkUnavailableReason(link);
  return {
    id: link.id,
    code: link.code,
    targetUrl: link.targetUrl,
    title: link.title,
    owner: link.owner,
    ownerRank: link.ownerRank,
    clicks: link.clicks,
    maxClicks: link.maxClicks,
    expirationOption: link.expirationOption,
    expiresAt: link.expiresAt,
    hasPassword: Boolean(link.passwordHash && link.passwordSalt),
    isActive: link.isActive,
    isExpired: unavailableReason === 'expired',
    isMaxClicksReached: unavailableReason === 'max_clicks',
    lastClickedAt: link.lastClickedAt,
    createdAt: link.createdAt,
    updatedAt: link.updatedAt,
  };
}

const CLOUD_TEXT_EXTENSIONS = new Set([
  '.txt', '.md', '.markdown', '.json', '.js', '.jsx', '.ts', '.tsx', '.mjs', '.cjs',
  '.py', '.rb', '.go', '.rs', '.java', '.c', '.cpp', '.h', '.hpp', '.cs', '.php',
  '.sh', '.bash', '.zsh', '.fish', '.ps1', '.sql', '.html', '.htm', '.css', '.scss',
  '.less', '.xml', '.svg', '.yaml', '.yml', '.toml', '.ini', '.conf', '.env', '.log',
  '.csv', '.tsv', '.gitignore', '.dockerfile',
]);

const CLOUD_SAFE_INLINE_MIMES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
  'image/avif',
  'application/pdf',
  'video/mp4',
  'video/webm',
  'audio/mpeg',
  'audio/mp3',
  'audio/ogg',
  'audio/wav',
  'audio/mp4',
  'audio/webm',
]);

interface PendingCloudUpload {
  uploadId: string;
  owner: string;
  ownerLower: string;
  ownerRank?: UserRank;
  name: string;
  mimeType: string;
  sizeBytes: number;
  chunkSize: number;
  totalChunks: number;
  receivedChunks: Set<number>;
  folderId: string | null;
  visibility: CloudFileVisibility;
  expirationOption: ExpirationOption;
  passwordSalt?: string;
  passwordHash?: string;
  tags: string[];
  notes: string;
  createdAtMs: number;
}

const activeCloudUploads = new Map<string, PendingCloudUpload>();

async function kvCommand(args: (string | number)[]): Promise<unknown> {
  const kv = getKvConfig();
  if (!kv) return null;
  try {
    const res = await fetch(kv.url, {
      method: 'POST',
      cache: 'no-store',
      headers: {
        Authorization: `Bearer ${kv.token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(args),
    });
    if (!res.ok) return null;
    const json = (await res.json()) as { result?: unknown };
    return json.result ?? null;
  } catch {
    return null;
  }
}

function getCloudDirs(): { blobsDir: string; uploadsDir: string } {
  const { dataDir } = getFilePaths();
  const blobsDir = path.resolve(dataDir, 'cloud-blobs');
  const uploadsDir = path.resolve(dataDir, 'cloud-uploads');
  return { blobsDir, uploadsDir };
}

function resolveBlobPath(storageKey: string): string {
  if (!CLOUD_STORAGE_KEY_RE.test(storageKey)) {
    throw new Error('Invalid cloud storage key');
  }
  const { blobsDir } = getCloudDirs();
  const target = path.resolve(blobsDir, storageKey);
  if (!target.startsWith(blobsDir + path.sep)) {
    throw new Error('Invalid blob path');
  }
  return target;
}

function resolveUploadChunkDir(uploadId: string): string {
  if (!CLOUD_UPLOAD_ID_RE.test(uploadId)) {
    throw new Error('Invalid upload ID');
  }
  const { uploadsDir } = getCloudDirs();
  const dir = path.resolve(uploadsDir, uploadId);
  if (!dir.startsWith(uploadsDir + path.sep)) {
    throw new Error('Invalid upload directory');
  }
  return dir;
}

function unlinkBlobSafe(storageKey: string): void {
  try {
    const p = resolveBlobPath(storageKey);
    void fsp.unlink(p).catch(() => {});
  } catch {
    // ignore invalid key
  }
}

async function deleteKvBlobParts(storageKey: string): Promise<void> {
  if (!getKvConfig() || !CLOUD_STORAGE_KEY_RE.test(storageKey)) return;
  try {
    const metaRaw = await kvCommand(['GET', `wdnc_blob:${storageKey}:meta`]);
    let totalParts = 0;
    if (typeof metaRaw === 'string' && metaRaw) {
      const parsed = JSON.parse(metaRaw) as { totalParts?: number };
      if (typeof parsed.totalParts === 'number' && parsed.totalParts > 0) {
        totalParts = Math.min(parsed.totalParts, 2000);
      }
    }
    const keys = [`wdnc_blob:${storageKey}:meta`];
    for (let i = 0; i < totalParts; i++) {
      keys.push(`wdnc_blob:${storageKey}:p:${i}`);
    }
    await kvCommand(['DEL', ...keys]);
  } catch {
    // ignore KV cleanup errors
  }
}

function deleteCloudBlob(storageKey: string): void {
  unlinkBlobSafe(storageKey);
  void deleteKvBlobParts(storageKey);
}

async function persistCloudBlob(storageKey: string, buffer: Buffer): Promise<void> {
  const { blobsDir } = getCloudDirs();
  await fsp.mkdir(blobsDir, { recursive: true });
  const dest = resolveBlobPath(storageKey);
  await fsp.writeFile(dest, buffer);

  if (!getKvConfig()) return;
  const totalParts = buffer.length === 0 ? 0 : Math.ceil(buffer.length / CLOUD_KV_PART_SIZE);
  const CONCURRENCY = 4;
  for (let i = 0; i < totalParts; i += CONCURRENCY) {
    const batch: Promise<unknown>[] = [];
    for (let j = i; j < Math.min(totalParts, i + CONCURRENCY); j++) {
      const slice = buffer.subarray(j * CLOUD_KV_PART_SIZE, (j + 1) * CLOUD_KV_PART_SIZE);
      batch.push(kvCommand(['SET', `wdnc_blob:${storageKey}:p:${j}`, slice.toString('base64')]));
    }
    await Promise.all(batch);
  }
  await kvCommand([
    'SET',
    `wdnc_blob:${storageKey}:meta`,
    JSON.stringify({ totalParts, sizeBytes: buffer.length }),
  ]);
}

async function ensureCloudBlobOnDisk(
  storageKey: string,
  expectedSizeBytes?: number
): Promise<{ blobPath: string; stat: fs.Stats } | null> {
  const blobPath = resolveBlobPath(storageKey);
  try {
    const stat = await fsp.stat(blobPath);
    return { blobPath, stat };
  } catch {
    // Not on local container disk; attempt restore from KV or materialize empty 0-byte blob
  }

  const { blobsDir } = getCloudDirs();
  if (getKvConfig()) {
    const metaRaw = await kvCommand(['GET', `wdnc_blob:${storageKey}:meta`]);
    if (typeof metaRaw === 'string' && metaRaw) {
      try {
        const meta = JSON.parse(metaRaw) as { totalParts?: number; sizeBytes?: number };
        const totalParts = Math.max(0, Number(meta.totalParts) || 0);
        const buffers: Buffer[] = [];
        const CONCURRENCY = 4;
        let missingPart = false;
        for (let i = 0; i < totalParts; i += CONCURRENCY) {
          const results = await Promise.all(
            Array.from({ length: Math.min(CONCURRENCY, totalParts - i) }, (_, offset) =>
              kvCommand(['GET', `wdnc_blob:${storageKey}:p:${i + offset}`])
            )
          );
          for (const item of results) {
            if (typeof item !== 'string') {
              missingPart = true;
              break;
            }
            buffers.push(Buffer.from(item, 'base64'));
          }
          if (missingPart) break;
        }
        if (!missingPart) {
          const fullBuf = Buffer.concat(buffers);
          await fsp.mkdir(blobsDir, { recursive: true });
          await fsp.writeFile(blobPath, fullBuf);
          const stat = await fsp.stat(blobPath);
          return { blobPath, stat };
        }
      } catch {
        // fall through
      }
    }
  }

  if (expectedSizeBytes === 0) {
    await fsp.mkdir(blobsDir, { recursive: true });
    await fsp.writeFile(blobPath, Buffer.alloc(0));
    const stat = await fsp.stat(blobPath);
    return { blobPath, stat };
  }

  return null;
}

async function saveUploadMetaKv(pending: PendingCloudUpload): Promise<void> {
  if (!getKvConfig()) return;
  const serializable = {
    ...pending,
    receivedChunks: Array.from(pending.receivedChunks),
  };
  await kvCommand([
    'SET',
    `wdnc_up_meta:${pending.uploadId}`,
    JSON.stringify(serializable),
    'EX',
    7200,
  ]);
}

async function getUploadSession(uploadId: string): Promise<PendingCloudUpload | null> {
  const cached = activeCloudUploads.get(uploadId);
  if (cached) return cached;
  if (!getKvConfig() || !CLOUD_UPLOAD_ID_RE.test(uploadId)) return null;
  const raw = await kvCommand(['GET', `wdnc_up_meta:${uploadId}`]);
  if (typeof raw !== 'string' || !raw) return null;
  try {
    const parsed = JSON.parse(raw) as Omit<PendingCloudUpload, 'receivedChunks'> & {
      receivedChunks?: number[];
    };
    const restored: PendingCloudUpload = {
      ...parsed,
      receivedChunks: new Set(Array.isArray(parsed.receivedChunks) ? parsed.receivedChunks : []),
    };
    activeCloudUploads.set(uploadId, restored);
    return restored;
  } catch {
    return null;
  }
}

async function saveUploadChunk(uploadId: string, chunkIndex: number, buf: Buffer): Promise<void> {
  const chunkDir = resolveUploadChunkDir(uploadId);
  await fsp.mkdir(chunkDir, { recursive: true });
  const partPath = path.resolve(chunkDir, `part_${chunkIndex}`);
  if (!partPath.startsWith(chunkDir + path.sep)) {
    throw new Error('Invalid chunk path.');
  }
  await fsp.writeFile(partPath, buf);
  if (getKvConfig()) {
    await kvCommand([
      'SET',
      `wdnc_up_chunk:${uploadId}:${chunkIndex}`,
      buf.toString('base64'),
      'EX',
      7200,
    ]);
  }
}

async function readUploadChunk(uploadId: string, chunkIndex: number): Promise<Buffer | null> {
  const chunkDir = resolveUploadChunkDir(uploadId);
  const partPath = path.resolve(chunkDir, `part_${chunkIndex}`);
  try {
    return await fsp.readFile(partPath);
  } catch {
    if (!getKvConfig()) return null;
    const raw = await kvCommand(['GET', `wdnc_up_chunk:${uploadId}:${chunkIndex}`]);
    if (typeof raw === 'string') {
      return Buffer.from(raw, 'base64');
    }
    return null;
  }
}

function cleanupUploadDirSafe(uploadId: string, totalChunks = 0): void {
  try {
    const dir = resolveUploadChunkDir(uploadId);
    void fsp.rm(dir, { recursive: true, force: true }).catch(() => {});
  } catch {
    // ignore
  }
  if (getKvConfig() && CLOUD_UPLOAD_ID_RE.test(uploadId)) {
    const keys = [`wdnc_up_meta:${uploadId}`];
    for (let i = 0; i < Math.min(totalChunks, 512); i++) {
      keys.push(`wdnc_up_chunk:${uploadId}:${i}`);
    }
    void kvCommand(['DEL', ...keys]);
  }
}

function cleanupStaleCloudUploads(): void {
  const now = Date.now();
  for (const [id, up] of activeCloudUploads) {
    if (now - up.createdAtMs > CLOUD_UPLOAD_TTL_MS) {
      activeCloudUploads.delete(id);
      cleanupUploadDirSafe(id, up.totalChunks);
    }
  }
}

function getUserCloudQuotaBytes(user: StoredUser): number {
  const overrideMb = Number(user.storageQuotaOverrideMb);
  if (Number.isFinite(overrideMb) && overrideMb > 0) {
    return Math.round(Math.min(102400, Math.max(1, overrideMb)) * CLOUD_BYTES_PER_MB);
  }
  const baseMb = CLOUD_RANK_QUOTAS_MB[user.rank] ?? 100;
  return baseMb * CLOUD_BYTES_PER_MB;
}

function sanitizeCloudFileName(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const base = path.basename(raw.trim()).replace(/[\x00-\x1f<>:"/\\|?*]+/g, '_').trim();
  return base.slice(0, 140);
}

function sanitizeCloudFolderName(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.trim().replace(/[\x00-\x1f/\\<>:"|?*]+/g, '_').slice(0, 80);
}

function inferCloudMimeAndCategory(
  fileName: string,
  rawMime: string
): { mimeType: string; category: CloudFileCategory; isTextEditable: boolean; isPreviewable: boolean } {
  const ext = path.extname(fileName).toLowerCase();
  let mime = (rawMime || '').split(';')[0].trim().toLowerCase();

  if (!mime || mime === 'application/octet-stream') {
    const extMimeMap: Record<string, string> = {
      '.png': 'image/png',
      '.jpg': 'image/jpeg',
      '.jpeg': 'image/jpeg',
      '.webp': 'image/webp',
      '.gif': 'image/gif',
      '.avif': 'image/avif',
      '.svg': 'image/svg+xml',
      '.mp4': 'video/mp4',
      '.webm': 'video/webm',
      '.mp3': 'audio/mpeg',
      '.ogg': 'audio/ogg',
      '.wav': 'audio/wav',
      '.pdf': 'application/pdf',
      '.zip': 'application/zip',
      '.tar': 'application/x-tar',
      '.gz': 'application/gzip',
      '.7z': 'application/x-7z-compressed',
      '.rar': 'application/vnd.rar',
      '.json': 'application/json',
      '.md': 'text/markdown',
      '.markdown': 'text/markdown',
      '.txt': 'text/plain',
      '.log': 'text/plain',
      '.csv': 'text/csv',
      '.ts': 'text/typescript',
      '.tsx': 'text/typescript',
      '.js': 'text/javascript',
      '.jsx': 'text/javascript',
      '.py': 'text/x-python',
      '.sh': 'text/x-shellscript',
      '.html': 'text/html',
      '.htm': 'text/html',
      '.css': 'text/css',
      '.sql': 'application/sql',
      '.yml': 'text/yaml',
      '.yaml': 'text/yaml',
      '.xml': 'application/xml',
    };
    mime = extMimeMap[ext] || 'application/octet-stream';
  }

  const isTextEditable =
    CLOUD_TEXT_EXTENSIONS.has(ext) ||
    mime.startsWith('text/') ||
    mime === 'application/json' ||
    mime === 'application/xml' ||
    mime === 'application/sql' ||
    mime === 'application/javascript';

  let category: CloudFileCategory = 'other';
  if (mime.startsWith('image/')) category = 'image';
  else if (mime.startsWith('video/')) category = 'video';
  else if (mime.startsWith('audio/')) category = 'audio';
  else if (
    ['.ts', '.tsx', '.js', '.jsx', '.py', '.rb', '.go', '.rs', '.java', '.c', '.cpp', '.h', '.cs', '.php', '.sh', '.sql', '.html', '.css', '.json', '.yaml', '.yml', '.toml', '.xml'].includes(ext) ||
    mime === 'application/json' ||
    mime === 'text/x-python' ||
    mime === 'text/x-shellscript'
  ) {
    category = 'code';
  } else if (
    mime === 'application/pdf' ||
    isTextEditable ||
    ['.doc', '.docx', '.xls', '.xlsx', '.ppt', '.pptx', '.rtf'].includes(ext)
  ) {
    category = 'document';
  } else if (
    ['.zip', '.rar', '.7z', '.tar', '.gz', '.bz2', '.xz'].includes(ext) ||
    mime.includes('zip') ||
    mime.includes('tar') ||
    mime.includes('compressed')
  ) {
    category = 'archive';
  }

  const isPreviewable =
    isTextEditable || CLOUD_SAFE_INLINE_MIMES.has(mime);

  return { mimeType: mime, category, isTextEditable, isPreviewable };
}

function computeUserQuotaInfo(user: StoredUser) {
  const userFiles = dbCache.cloudFiles.filter((f) => f.ownerLower === user.usernameLower);
  const userFolders = dbCache.cloudFolders.filter((f) => f.ownerLower === user.usernameLower);
  let usedBytes = 0;
  let trashedBytes = 0;
  const breakdown = {
    images: 0,
    media: 0,
    documents: 0,
    archives: 0,
    other: 0,
    trash: 0,
  };

  for (const f of userFiles) {
    const sz = Math.max(0, Number(f.sizeBytes) || 0);
    usedBytes += sz;
    if (f.trashed) {
      trashedBytes += sz;
      breakdown.trash += sz;
      continue;
    }
    if (f.category === 'image') breakdown.images += sz;
    else if (f.category === 'video' || f.category === 'audio') breakdown.media += sz;
    else if (f.category === 'document' || f.category === 'code') breakdown.documents += sz;
    else if (f.category === 'archive') breakdown.archives += sz;
    else breakdown.other += sz;
  }

  const quotaBytes = getUserCloudQuotaBytes(user);
  return {
    rank: user.rank,
    usedBytes,
    trashedBytes,
    quotaBytes,
    remainingBytes: Math.max(0, quotaBytes - usedBytes),
    fileCount: userFiles.filter((f) => !f.trashed).length,
    folderCount: userFolders.filter((f) => !f.trashed).length,
    customQuotaMb: user.storageQuotaOverrideMb ?? null,
    breakdown,
  };
}

function toPublicCloudFolder(folder: StoredCloudFolder) {
  return {
    id: folder.id,
    name: folder.name,
    parentId: folder.parentId,
    color: folder.color,
    starred: Boolean(folder.starred),
    trashed: Boolean(folder.trashed),
    trashedAt: folder.trashedAt,
    createdAt: folder.createdAt,
    updatedAt: folder.updatedAt,
  };
}

function toPublicCloudFile(file: StoredCloudFile, viewer: StoredUser | null, unlockedOverride = false) {
  const hasPassword = Boolean(file.passwordHash && file.passwordSalt);
  const canBypass =
    unlockedOverride ||
    Boolean(viewer && (file.ownerLower === viewer.usernameLower || STAFF_RANKS.has(viewer.rank)));
  const isLocked = hasPassword && !canBypass;
  const inferred = inferCloudMimeAndCategory(file.name, file.mimeType);
  return {
    id: file.id,
    name: file.name,
    mimeType: file.mimeType,
    category: file.category,
    sizeBytes: file.sizeBytes,
    sha256: file.sha256,
    folderId: file.folderId,
    owner: file.owner,
    ownerRank: file.ownerRank,
    visibility: file.visibility,
    hasPassword,
    isLocked,
    expirationOption: file.expirationOption,
    expiresAt: file.expiresAt,
    burnAfterDownload: Boolean(file.burnAfterDownload),
    starred: Boolean(file.starred),
    trashed: Boolean(file.trashed),
    trashedAt: file.trashedAt,
    tags: Array.isArray(file.tags) ? file.tags : [],
    notes: isLocked ? '' : file.notes || '',
    downloads: file.downloads || 0,
    views: file.views || 0,
    quarantined: Boolean(file.quarantined),
    quarantinedReason: file.quarantined ? file.quarantinedReason : undefined,
    createdAt: file.createdAt,
    updatedAt: file.updatedAt,
    lastAccessedAt: file.lastAccessedAt,
    isTextEditable: inferred.isTextEditable,
    isPreviewable: inferred.isPreviewable,
    dlToken: canBypass ? createCloudDownloadToken(file, 'o') : undefined,
  };
}

function createCloudDownloadToken(
  file: StoredCloudFile,
  scope: 'o' | 's' = 's'
): string {
  const exp = Date.now() + 15 * 60 * 1000;
  const sig = crypto
    .createHmac('sha256', CLOUD_SIGNING_SECRET)
    .update(`${file.id}:${file.storageKey}:${exp}:${scope}:${file.updatedAt}`)
    .digest('hex');
  return `${exp}.${scope}.${sig}`;
}

function verifyCloudDownloadToken(
  file: StoredCloudFile,
  token: string
): 'o' | 's' | null {
  if (!token || !token.includes('.')) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [expStr, scope, sig] = parts;
  if (scope !== 'o' && scope !== 's') return null;
  const exp = Number(expStr);
  if (!Number.isFinite(exp) || exp <= Date.now()) return null;
  if (!sig || !/^[a-f0-9]{64}$/.test(sig)) return null;
  const expected = crypto
    .createHmac('sha256', CLOUD_SIGNING_SECRET)
    .update(`${file.id}:${file.storageKey}:${exp}:${scope}:${file.updatedAt}`)
    .digest('hex');
  const a = Buffer.from(sig, 'hex');
  const b = Buffer.from(expected, 'hex');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  return scope;
}

function isCloudFileExpired(file: StoredCloudFile, nowMs = Date.now()): boolean {
  if (file.burned) return true;
  if (!file.expiresAt) return false;
  const ts = new Date(file.expiresAt).getTime();
  return Number.isFinite(ts) && ts <= nowMs;
}

function pruneExpiredCloudFiles(): boolean {
  const now = Date.now();
  const kept: StoredCloudFile[] = [];
  let changed = false;
  for (const file of dbCache.cloudFiles) {
    if (isCloudFileExpired(file, now)) {
      deleteCloudBlob(file.storageKey);
      changed = true;
    } else {
      kept.push(file);
    }
  }
  if (changed) {
    dbCache.cloudFiles = kept;
  }
  return changed;
}

function folderHasAncestor(
  candidateParentId: string,
  targetFolderId: string,
  ownerLower: string
): boolean {
  let cursor: string | null = candidateParentId;
  const visited = new Set<string>();
  while (cursor) {
    if (cursor === targetFolderId) return true;
    if (visited.has(cursor)) return true;
    visited.add(cursor);
    const f = dbCache.cloudFolders.find(
      (item) => item.id === cursor && item.ownerLower === ownerLower
    );
    cursor = f ? f.parentId : null;
  }
  return false;
}

async function readRawBodyBuffer(req: ApiRequest, maxBytes: number): Promise<Buffer> {
  if (Buffer.isBuffer(req.body)) {
    if (req.body.length > maxBytes) {
      const err = new Error('Payload too large') as Error & { status?: number };
      err.status = 413;
      throw err;
    }
    return req.body;
  }
  const chunks: Buffer[] = [];
  let total = 0;
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    total += buf.length;
    if (total > maxBytes) {
      const err = new Error('Payload too large') as Error & { status?: number };
      err.status = 413;
      throw err;
    }
    chunks.push(buf);
  }
  return Buffer.concat(chunks);
}

async function writeBlobWithHash(
  buffer: Buffer
): Promise<{ storageKey: string; sha256: string; sizeBytes: number }> {
  const storageKey = `blob_${crypto.randomBytes(12).toString('hex')}`;
  const sha256 = crypto.createHash('sha256').update(buffer).digest('hex');
  await persistCloudBlob(storageKey, buffer);
  return { storageKey, sha256, sizeBytes: buffer.length };
}

function getSafeDownloadMimeAndDisposition(
  file: StoredCloudFile,
  requestedMode: 'inline' | 'attachment'
): { contentType: string; disposition: string } {
  const safeName =
    file.name.replace(/[\r\n"\\]+/g, '_').replace(/[^a-zA-Z0-9._ -]+/g, '_') || 'download';
  const inferred = inferCloudMimeAndCategory(file.name, file.mimeType);
  if (requestedMode === 'inline') {
    if (CLOUD_SAFE_INLINE_MIMES.has(file.mimeType)) {
      return {
        contentType: file.mimeType,
        disposition: `inline; filename="${safeName}"`,
      };
    }
    if (inferred.isTextEditable) {
      // Serve any text/code (including HTML/JS/SVG) strictly as text/plain when inline to prevent XSS
      return {
        contentType: 'text/plain; charset=utf-8',
        disposition: `inline; filename="${safeName}"`,
      };
    }
  }
  return {
    contentType: 'application/octet-stream',
    disposition: `attachment; filename="${safeName}"`,
  };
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
  let followersCount = 0;
  for (const u of dbCache.users) {
    if (!u.isBanned && Array.isArray(u.following) && u.following.includes(user.usernameLower)) {
      followersCount += 1;
    }
  }
  const followingList = Array.isArray(user.following) ? user.following : [];
  const isSelf = Boolean(viewer && viewer.usernameLower === user.usernameLower);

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
    followersCount,
    followingCount: canSeePrivate ? followingList.length : 0,
    isFollowing: Boolean(
      viewer &&
        !isSelf &&
        Array.isArray(viewer.following) &&
        viewer.following.includes(user.usernameLower)
    ),
    ...(isSelf ? { following: followingList } : {}),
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
    hasBookmarked: Boolean(
      viewer && Array.isArray(viewer.bookmarks) && viewer.bookmarks.includes(paste.id)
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
    quarantined: Boolean(paste.quarantined),
    quarantinedAt: paste.quarantined ? paste.quarantinedAt : undefined,
    quarantinedReason: paste.quarantined ? paste.quarantinedReason : undefined,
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
    const pruned = pruneExpiredPastes();
    const prunedCloud = pruneExpiredCloudFiles();
    const autoModerated = ensureReportsAutoModerated();
    cleanupStaleCloudUploads();
    if (pruned || prunedCloud || autoModerated) {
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
      sendJson(res, 200, { user: toPublicUser(user, user) });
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
      if (!dbCache.siteSettings.allowRegistrations && !isInitialAdmin) {
        sendJson(res, 403, { error: 'New registrations are currently disabled by site administrators.' });
        return;
      }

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
      if (dbCache.botSettings.welcomeBotEnabled) {
        addNotification(
          usernameLower,
          'broadcast',
          dbCache.botSettings.welcomeTitle,
          dbCache.botSettings.welcomeMessage,
          dbCache.botSettings.welcomeLinkUrl || '/add'
        );
        addBotLog('WelcomeBot', 'Sent welcome notification', cleanUsername);
      }
      const token = createSessionToken(usernameLower);
      await saveDb();
      setSessionCookie(res, req, token);
      sendJson(res, 201, { token, user: toPublicUser(newUser, newUser) });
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
          isBanned: true,
          banReason: user.banReason || '',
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
      sendJson(res, 200, { token, user: toPublicUser(user, user) });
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
      sendJson(res, 200, { user: toPublicUser(user, user) });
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
      sendJson(res, 200, { user: toPublicUser(user, user) });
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

      user.usernameChangesUsed = used + 1;
      user.lastUsernameChangeAt = new Date().toISOString();
      applyUsernameChange(user, nextUsername);

      await saveDb();
      sendJson(res, 200, { user: toPublicUser(user, user) });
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

    // Seasonal Site Theme
    if (method === 'GET' && pathname === '/api/theme') {
      sendJson(res, 200, { siteTheme: dbCache.siteTheme });
      return;
    }

    if (method === 'PUT' && pathname === '/api/admin/theme') {
      const actor = getAuthenticatedUser(req, true);
      if (!actor || !ADMIN_MANAGER_RANKS.has(actor.rank)) {
        sendJson(res, 403, { error: 'Admin or Manager access required.' });
        return;
      }
      const body = await readJsonBody(req);
      const rawTheme = typeof body.theme === 'string' ? body.theme.trim() : '';
      if (!ALLOWED_SITE_THEMES.has(rawTheme as StoredSiteTheme['theme'])) {
        sendJson(res, 400, { error: 'Invalid site theme selected.' });
        return;
      }
      dbCache.siteTheme = {
        theme: rawTheme as StoredSiteTheme['theme'],
        updatedAt: new Date().toISOString(),
        updatedBy: actor.username,
      };
      addAuditLog(actor, 'Updated site theme', 'site-theme', rawTheme);
      await saveDb();
      sendJson(res, 200, { siteTheme: dbCache.siteTheme });
      return;
    }

    if (method === 'POST' && pathname === '/api/telemetry') {
      await ensureActivityLoaded();
      const body = await readJsonBody(req);
      const rawEvents = Array.isArray(body.events) ? body.events : [];
      if (rawEvents.length === 0) {
        sendJson(res, 200, { ok: true, accepted: 0 });
        return;
      }
      const actor = getAuthenticatedUser(req, false);
      const sessionId =
        typeof body.sessionId === 'string' && /^[a-zA-Z0-9_-]{6,64}$/.test(body.sessionId.trim())
          ? body.sessionId.trim()
          : '';
      if (!sessionId) {
        sendJson(res, 400, { error: 'Invalid session identifier.' });
        return;
      }
      const viewport =
        typeof body.viewport === 'string' && /^\d{2,5}x\d{2,5}$/.test(body.viewport.trim())
          ? body.viewport.trim()
          : '0x0';
      const rawDevice = typeof body.device === 'string' ? body.device.trim() : 'desktop';
      const device: 'desktop' | 'tablet' | 'mobile' =
        rawDevice === 'mobile' || rawDevice === 'tablet' ? rawDevice : 'desktop';

      const batch = rawEvents.slice(0, 60);
      let accepted = 0;
      const nowMs = Date.now();
      for (const item of batch) {
        if (!item || typeof item !== 'object') continue;
        const raw = item as Record<string, unknown>;
        const type = typeof raw.type === 'string' ? raw.type.trim() : '';
        if (!ALLOWED_ACTIVITY_TYPES.has(type)) continue;

        const pathRaw = typeof raw.path === 'string' ? raw.path.trim() : '/';
        const pathClean = sanitizeActivityPath(pathRaw);
        const label =
          typeof raw.label === 'string'
            ? raw.label.replace(/\s+/g, ' ').trim().slice(0, 120)
            : undefined;
        const target =
          typeof raw.target === 'string'
            ? raw.target.replace(/[^a-zA-Z0-9_.:#-]/g, '').slice(0, 40)
            : undefined;
        const xNum =
          typeof raw.x === 'number' && Number.isFinite(raw.x)
            ? Math.max(0, Math.min(100, Math.round(raw.x * 10) / 10))
            : undefined;
        const yNum =
          typeof raw.y === 'number' && Number.isFinite(raw.y)
            ? Math.max(0, Math.min(100, Math.round(raw.y * 10) / 10))
            : undefined;
        const scrollPct =
          typeof raw.scrollPct === 'number' && Number.isFinite(raw.scrollPct)
            ? Math.max(0, Math.min(100, Math.round(raw.scrollPct)))
            : undefined;
        const durationMs =
          typeof raw.durationMs === 'number' && Number.isFinite(raw.durationMs)
            ? Math.max(0, Math.min(86400000, Math.round(raw.durationMs)))
            : undefined;
        const tsNum =
          typeof raw.ts === 'number' && Number.isFinite(raw.ts)
            ? Math.min(nowMs + 5000, Math.max(nowMs - 86400000, raw.ts))
            : nowMs;

        const entry: StoredActivityEvent = {
          id: `ev_${crypto.randomBytes(6).toString('hex')}`,
          sessionId,
          username: actor?.username,
          userRank: actor?.rank,
          type: type as StoredActivityEvent['type'],
          path: pathClean,
          label: label || undefined,
          target: target || undefined,
          x: xNum,
          y: yNum,
          scrollPct,
          viewport,
          device,
          durationMs,
          createdAt: new Date(tsNum).toISOString(),
        };
        activityEvents.push(entry);
        accepted += 1;
      }

      if (activityEvents.length > MAX_ACTIVITY_EVENTS) {
        activityEvents = activityEvents.slice(activityEvents.length - MAX_ACTIVITY_EVENTS);
      }
      if (accepted > 0) {
        scheduleActivitySave();
      }
      sendJson(res, 200, { ok: true, accepted });
      return;
    }

    if (method === 'GET' && pathname === '/api/admin/activity') {
      const actor = getAuthenticatedUser(req, false);
      if (!actor || !ADMIN_MANAGER_RANKS.has(actor.rank)) {
        sendJson(res, 403, { error: 'Admin or Manager access required.' });
        return;
      }
      await ensureActivityLoaded();
      const reqParsedUrl = new URL(req.originalUrl || req.url || '/', 'http://localhost');
      const limitParam = Number(reqParsedUrl.searchParams.get('limit') || '500');
      const limit = Number.isFinite(limitParam)
        ? Math.max(50, Math.min(1000, Math.round(limitParam)))
        : 500;

      const now = Date.now();
      const activeCutoff = now - 2 * 60 * 1000;

      const sessionMap = new Map<
        string,
        {
          sessionId: string;
          username?: string;
          userRank?: UserRank;
          device: 'desktop' | 'tablet' | 'mobile';
          viewport: string;
          currentPath: string;
          firstSeenMs: number;
          lastSeenMs: number;
          pageViews: number;
          clicks: number;
          moves: number;
          maxScrollPct: number;
          errors: number;
          eventCount: number;
        }
      >();

      const pageMap = new Map<
        string,
        {
          path: string;
          views: number;
          sessions: Set<string>;
          clicks: number;
          moves: number;
          scrollSum: number;
          scrollCount: number;
          errors: number;
        }
      >();

      const targetCounts = new Map<
        string,
        { label: string; target: string; count: number; path: string }
      >();

      let totalPageViews = 0;
      let totalClicks = 0;
      let totalMoves = 0;
      let totalCopies = 0;
      let totalErrors = 0;
      let scrollSumAll = 0;
      let scrollCountAll = 0;

      const heatmapPoints: {
        path: string;
        type: 'click' | 'move';
        x: number;
        y: number;
        label?: string;
        createdAt: string;
      }[] = [];

      for (const ev of activityEvents) {
        const tsMs = new Date(ev.createdAt).getTime();
        let sess = sessionMap.get(ev.sessionId);
        if (!sess) {
          sess = {
            sessionId: ev.sessionId,
            username: ev.username,
            userRank: ev.userRank,
            device: ev.device || 'desktop',
            viewport: ev.viewport || '0x0',
            currentPath: ev.path,
            firstSeenMs: tsMs,
            lastSeenMs: tsMs,
            pageViews: 0,
            clicks: 0,
            moves: 0,
            maxScrollPct: 0,
            errors: 0,
            eventCount: 0,
          };
          sessionMap.set(ev.sessionId, sess);
        }
        sess.eventCount += 1;
        if (ev.username) {
          sess.username = ev.username;
          sess.userRank = ev.userRank;
        }
        if (tsMs <= sess.firstSeenMs) sess.firstSeenMs = tsMs;
        if (tsMs >= sess.lastSeenMs) {
          sess.lastSeenMs = tsMs;
          sess.currentPath = ev.path;
          if (ev.viewport) sess.viewport = ev.viewport;
          if (ev.device) sess.device = ev.device;
        }

        let page = pageMap.get(ev.path);
        if (!page) {
          page = {
            path: ev.path,
            views: 0,
            sessions: new Set<string>(),
            clicks: 0,
            moves: 0,
            scrollSum: 0,
            scrollCount: 0,
            errors: 0,
          };
          pageMap.set(ev.path, page);
        }
        page.sessions.add(ev.sessionId);

        if (ev.type === 'pageview') {
          sess.pageViews += 1;
          page.views += 1;
          totalPageViews += 1;
        } else if (ev.type === 'click') {
          sess.clicks += 1;
          page.clicks += 1;
          totalClicks += 1;
          if (ev.label) {
            const key = `${ev.path}|${ev.target || 'el'}|${ev.label}`;
            const existing = targetCounts.get(key);
            if (existing) {
              existing.count += 1;
            } else {
              targetCounts.set(key, {
                label: ev.label,
                target: ev.target || 'element',
                count: 1,
                path: ev.path,
              });
            }
          }
          if (ev.x !== undefined && ev.y !== undefined) {
            heatmapPoints.push({
              path: ev.path,
              type: 'click',
              x: ev.x,
              y: ev.y,
              label: ev.label,
              createdAt: ev.createdAt,
            });
          }
        } else if (ev.type === 'move') {
          sess.moves += 1;
          page.moves += 1;
          totalMoves += 1;
          if (ev.x !== undefined && ev.y !== undefined) {
            heatmapPoints.push({
              path: ev.path,
              type: 'move',
              x: ev.x,
              y: ev.y,
              createdAt: ev.createdAt,
            });
          }
        } else if (ev.type === 'scroll' && ev.scrollPct !== undefined) {
          if (ev.scrollPct > sess.maxScrollPct) sess.maxScrollPct = ev.scrollPct;
          page.scrollSum += ev.scrollPct;
          page.scrollCount += 1;
          scrollSumAll += ev.scrollPct;
          scrollCountAll += 1;
        } else if (ev.type === 'copy') {
          totalCopies += 1;
        } else if (ev.type === 'error') {
          sess.errors += 1;
          page.errors += 1;
          totalErrors += 1;
        }
      }

      const sessions = [...sessionMap.values()]
        .sort((a, b) => b.lastSeenMs - a.lastSeenMs)
        .slice(0, 100)
        .map((s) => ({
          sessionId: s.sessionId,
          username: s.username,
          userRank: s.userRank,
          device: s.device,
          viewport: s.viewport,
          currentPath: s.currentPath,
          firstSeenAt: new Date(s.firstSeenMs).toISOString(),
          lastSeenAt: new Date(s.lastSeenMs).toISOString(),
          pageViews: s.pageViews,
          clicks: s.clicks,
          moves: s.moves,
          maxScrollPct: s.maxScrollPct,
          errors: s.errors,
          eventCount: s.eventCount,
          isActiveNow: s.lastSeenMs >= activeCutoff,
        }));

      const pages = [...pageMap.values()]
        .sort((a, b) => b.views + b.clicks - (a.views + a.clicks))
        .slice(0, 50)
        .map((p) => ({
          path: p.path,
          views: p.views,
          uniqueSessions: p.sessions.size,
          clicks: p.clicks,
          moves: p.moves,
          avgScrollPct: p.scrollCount > 0 ? Math.round(p.scrollSum / p.scrollCount) : 0,
          errors: p.errors,
        }));

      const topTargets = [...targetCounts.values()]
        .sort((a, b) => b.count - a.count)
        .slice(0, 15);

      const recentEvents = activityEvents.slice(-limit).reverse();
      const recentHeatmapPoints = heatmapPoints.slice(-800);

      sendJson(res, 200, {
        events: recentEvents,
        sessions,
        pages,
        heatmapPoints: recentHeatmapPoints,
        topTargets,
        stats: {
          totalEvents: activityEvents.length,
          activeNow: sessions.filter((s) => s.isActiveNow).length,
          totalSessions: sessionMap.size,
          totalPageViews,
          totalClicks,
          totalMoves,
          totalCopies,
          totalErrors,
          avgScrollPct: scrollCountAll > 0 ? Math.round(scrollSumAll / scrollCountAll) : 0,
        },
      });
      return;
    }

    if (method === 'DELETE' && pathname === '/api/admin/activity') {
      const actor = getAuthenticatedUser(req, true);
      if (!actor || actor.rank !== 'Admin') {
        sendJson(res, 403, { error: 'Only full Admins can clear activity tracking data.' });
        return;
      }
      activityEvents = [];
      scheduleActivitySave(true);
      addAuditLog(actor, 'Cleared activity telemetry', 'activity');
      await saveDb();
      sendJson(res, 200, { ok: true });
      return;
    }

    // Transparent Utility Site Bots (WelcomeBot, AutoMod, DigestBot)
    if (method === 'GET' && pathname === '/api/admin/bots') {
      const actor = getAuthenticatedUser(req, false);
      if (!actor || !ADMIN_MANAGER_RANKS.has(actor.rank)) {
        sendJson(res, 403, { error: 'Admin or Manager access required.' });
        return;
      }
      const logs = dbCache.botLogs;
      sendJson(res, 200, {
        settings: dbCache.botSettings,
        logs,
        stats: {
          welcomesSent: logs.filter((l) => l.bot === 'WelcomeBot').length,
          flagsCreated: logs.filter((l) => l.bot === 'AutoMod' && l.action.startsWith('Flagged')).length,
          digestsPublished: logs.filter((l) => l.bot === 'DigestBot').length,
        },
      });
      return;
    }

    if (method === 'PUT' && pathname === '/api/admin/bots') {
      const actor = getAuthenticatedUser(req, true);
      if (!actor || !ADMIN_MANAGER_RANKS.has(actor.rank)) {
        sendJson(res, 403, { error: 'Admin or Manager access required.' });
        return;
      }
      const body = await readJsonBody(req);
      const current = dbCache.botSettings;
      const nextWelcomeUrl =
        typeof body.welcomeLinkUrl === 'string' && body.welcomeLinkUrl.trim()
          ? body.welcomeLinkUrl.trim()
          : current.welcomeLinkUrl;
      if (!isSafeAnnouncementUrl(nextWelcomeUrl)) {
        sendJson(res, 400, { error: 'Welcome link URL must start with /, https://, or http://.' });
        return;
      }

      dbCache.botSettings = {
        welcomeBotEnabled:
          typeof body.welcomeBotEnabled === 'boolean'
            ? body.welcomeBotEnabled
            : current.welcomeBotEnabled,
        welcomeTitle:
          typeof body.welcomeTitle === 'string' && body.welcomeTitle.trim()
            ? body.welcomeTitle.trim().slice(0, 80)
            : current.welcomeTitle,
        welcomeMessage:
          typeof body.welcomeMessage === 'string' && body.welcomeMessage.trim()
            ? body.welcomeMessage.trim().slice(0, 220)
            : current.welcomeMessage,
        welcomeLinkUrl: nextWelcomeUrl,
        autoModEnabled:
          typeof body.autoModEnabled === 'boolean' ? body.autoModEnabled : current.autoModEnabled,
        autoModSecrets:
          typeof body.autoModSecrets === 'boolean' ? body.autoModSecrets : current.autoModSecrets,
        autoModSpam:
          typeof body.autoModSpam === 'boolean' ? body.autoModSpam : current.autoModSpam,
        autoModCheckReports:
          typeof body.autoModCheckReports === 'boolean'
            ? body.autoModCheckReports
            : current.autoModCheckReports,
        autoModAiEnabled:
          typeof body.autoModAiEnabled === 'boolean'
            ? body.autoModAiEnabled
            : current.autoModAiEnabled,
        autoModAutoDismissSpam:
          typeof body.autoModAutoDismissSpam === 'boolean'
            ? body.autoModAutoDismissSpam
            : current.autoModAutoDismissSpam,
        autoModAutoQuarantineCritical:
          typeof body.autoModAutoQuarantineCritical === 'boolean'
            ? body.autoModAutoQuarantineCritical
            : current.autoModAutoQuarantineCritical,
        digestBotEnabled:
          typeof body.digestBotEnabled === 'boolean'
            ? body.digestBotEnabled
            : current.digestBotEnabled,
        digestPinPost:
          typeof body.digestPinPost === 'boolean' ? body.digestPinPost : current.digestPinPost,
        digestLastRunAt: current.digestLastRunAt,
        updatedAt: new Date().toISOString(),
        updatedBy: actor.username,
      };
      addAuditLog(actor, 'Updated bot settings', 'bots');
      await saveDb();
      const logs = dbCache.botLogs;
      sendJson(res, 200, {
        settings: dbCache.botSettings,
        logs,
        stats: {
          welcomesSent: logs.filter((l) => l.bot === 'WelcomeBot').length,
          flagsCreated: logs.filter((l) => l.bot === 'AutoMod' && l.action.startsWith('Flagged')).length,
          digestsPublished: logs.filter((l) => l.bot === 'DigestBot').length,
        },
      });
      return;
    }

    if (method === 'POST' && pathname === '/api/admin/bots/run-automod') {
      const actor = getAuthenticatedUser(req, true);
      if (!actor || !ADMIN_MANAGER_RANKS.has(actor.rank)) {
        sendJson(res, 403, { error: 'Admin or Manager access required.' });
        return;
      }
      let scanned = 0;
      let flagged = 0;
      for (const paste of dbCache.pastes) {
        if ((paste.visibility || 'public') === 'private') continue;
        if (paste.passwordHash) continue;
        scanned += 1;
        if (runAutoModOnPaste(paste, false)) flagged += 1;
      }
      let reportsChecked = 0;
      let reportsFlagged = 0;
      let aiChecked = 0;
      let aiFailed = 0;
      let autoDismissed = 0;
      let autoQuarantined = 0;
      let avgLatencyMs = 0;
      if (dbCache.botSettings.autoModAiEnabled) {
        const aiRes = await runAiScanOnReportsBatch(dbCache.reports, { autoAct: true });
        reportsChecked = aiRes.checked + aiRes.failed;
        reportsFlagged = aiRes.flagged + aiRes.spamReports;
        aiChecked = aiRes.checked;
        aiFailed = aiRes.failed;
        autoDismissed = aiRes.autoDismissed;
        autoQuarantined = aiRes.autoQuarantined;
        avgLatencyMs = aiRes.avgLatencyMs;
      } else {
        for (const report of dbCache.reports) {
          if (report.reporter === 'AutoMod [BOT]') continue;
          const targetPaste = dbCache.pastes.find((p) => p.id === report.pasteId);
          const check = runAutoModOnReport(report, targetPaste);
          if (check.verdict !== 'skipped') {
            reportsChecked += 1;
            if (check.verdict === 'flagged' || check.verdict === 'spam_report') {
              reportsFlagged += 1;
            }
          }
        }
      }
      addBotLog(
        'AutoMod',
        `Scan (${flagged} pastes, ${reportsFlagged} reports flagged, ${autoDismissed} auto-dismissed, ${autoQuarantined} auto-quarantined)`,
        `${scanned} pastes · ${reportsChecked} reports`
      );
      addAuditLog(
        actor,
        'Ran AutoMod scan',
        'bots',
        `${scanned} pastes (${flagged} flagged), ${reportsChecked} reports (${reportsFlagged} flagged, ${autoDismissed} dismissed, ${autoQuarantined} quarantined)`
      );
      await saveDb();
      sendJson(res, 200, {
        ok: true,
        scanned,
        flagged,
        reportsChecked,
        reportsFlagged,
        aiChecked,
        aiFailed,
        autoDismissed,
        autoQuarantined,
        avgLatencyMs,
      });
      return;
    }

    if (method === 'POST' && pathname === '/api/admin/bots/ai-scan-reports') {
      const actor = getAuthenticatedUser(req, true);
      if (!actor || !isStaff(actor)) {
        sendJson(res, 403, { error: 'Staff access required.' });
        return;
      }
      const result = await runAiScanOnReportsBatch(dbCache.reports, { autoAct: true });
      addBotLog(
        'AutoMod',
        `Smart batch scan: ${result.checked} checked, ${result.flagged} flagged, ${result.spamReports} spam, ${result.autoDismissed} auto-dismissed, ${result.autoQuarantined} auto-quarantined (${result.avgLatencyMs}ms avg)`,
        `${dbCache.reports.length} open reports`
      );
      addAuditLog(actor, 'Ran Smart AutoMod report scan', 'reports', `${result.checked} checked, ${result.flagged} flagged`);
      await saveDb();
      sendJson(res, 200, { ok: true, ...result });
      return;
    }

    if (method === 'POST' && pathname === '/api/admin/bots/publish-digest') {
      const actor = getAuthenticatedUser(req, true);
      if (!actor || !ADMIN_MANAGER_RANKS.has(actor.rank)) {
        sendJson(res, 403, { error: 'Admin or Manager access required.' });
        return;
      }
      const now = new Date();
      const displayDate = formatDisplayDate(now);
      const publicPastes = dbCache.pastes.filter(
        (p) => (p.visibility || 'public') === 'public' && p.author !== 'WDNC-Bot'
      );
      const totalViews = publicPastes.reduce((sum, p) => sum + p.views, 0);
      const totalUpvotes = publicPastes.reduce(
        (sum, p) => sum + (Array.isArray(p.upvotes) ? p.upvotes.length : 0),
        0
      );
      const totalComments = publicPastes.reduce((sum, p) => sum + p.commentsCount, 0);

      const topPastes = [...publicPastes]
        .sort(
          (a, b) =>
            (Array.isArray(b.upvotes) ? b.upvotes.length : 0) * 5 +
            b.views +
            b.commentsCount * 3 -
            ((Array.isArray(a.upvotes) ? a.upvotes.length : 0) * 5 +
              a.views +
              a.commentsCount * 3)
        )
        .slice(0, 5);

      const tagCounts = new Map<string, number>();
      for (const p of publicPastes) {
        if (!Array.isArray(p.tags)) continue;
        for (const t of p.tags) tagCounts.set(t, (tagCounts.get(t) || 0) + 1);
      }
      const topTags = [...tagCounts.entries()]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 6)
        .map(([tag, count]) => `\`#${tag}\` (${count})`);

      const lines = [
        `# WDNC Daily Digest — ${displayDate}`,
        '',
        '> Automated community recap generated by **WDNC-Bot** using live site stats.',
        '',
        '## Community Snapshot',
        `- **Public Pastes:** ${publicPastes.length}`,
        `- **Total Views:** ${totalViews.toLocaleString('en-US')}`,
        `- **Total Upvotes:** ${totalUpvotes.toLocaleString('en-US')}`,
        `- **Comments:** ${totalComments.toLocaleString('en-US')}`,
        `- **Registered Members:** ${dbCache.users.length}`,
        '',
        '## Top Pastes',
        ...(topPastes.length > 0
          ? topPastes.map(
              (p, i) =>
                `${i + 1}. **${p.title}** by ${p.author} — ${p.views} views, ${Array.isArray(p.upvotes) ? p.upvotes.length : 0} upvotes, ${p.commentsCount} comments`
            )
          : ['_No public pastes published yet._']),
        '',
        '## Popular Tags',
        topTags.length > 0 ? topTags.join(' · ') : '_No tags yet._',
        '',
        `---`,
        `*Published automatically at ${now.toISOString()} by WDNC-Bot.*`,
      ];

      const digestPaste: StoredPaste = {
        id: crypto.randomBytes(4).toString('hex'),
        title: `[BOT] WDNC Daily Digest — ${displayDate}`,
        content: lines.join('\n'),
        commentsCount: 0,
        comments: [],
        views: 1,
        author: 'WDNC-Bot',
        addedDate: displayDate,
        createdAt: now.toISOString(),
        isPinned: Boolean(dbCache.botSettings.digestPinPost),
        pinColor: dbCache.botSettings.digestPinPost ? 'blue' : undefined,
        mimeType: 'text/markdown',
        visibility: 'public',
        expiresAt: null,
        expirationOption: 'never',
        tags: ['digest', 'bot'],
      };
      dbCache.pastes.unshift(digestPaste);
      dbCache.botSettings.digestLastRunAt = now.toISOString();
      addBotLog('DigestBot', 'Published daily digest', digestPaste.title);
      addAuditLog(actor, 'Published bot digest', digestPaste.id, digestPaste.title);
      await saveDb();
      sendJson(res, 201, { ok: true, pasteId: digestPaste.id, title: digestPaste.title });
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
        siteSettings: dbCache.siteSettings,
        stats: buildAdminStats(),
        canManageUpgrades,
        canManageRoles: canManageUpgrades,
        isFullAdmin: user.rank === 'Admin',
      });
      return;
    }

    if (method === 'POST' && pathname === '/api/admin/pastes/bulk') {
      const actor = getAuthenticatedUser(req, true);
      if (!actor || !isStaff(actor)) {
        sendJson(res, 403, { error: 'Staff access required.' });
        return;
      }
      const body = await readJsonBody(req);
      const rawIds = Array.isArray(body.pasteIds) ? body.pasteIds : [];
      const pasteIds = Array.from(
        new Set(rawIds.filter((id): id is string => typeof id === 'string' && id.trim().length > 0))
      ).slice(0, 200);
      const action = typeof body.action === 'string' ? body.action : '';
      const allowedBulkActions = new Set([
        'delete',
        'pin',
        'unpin',
        'visibility-public',
        'visibility-unlisted',
        'visibility-private',
      ]);
      if (pasteIds.length === 0 || !allowedBulkActions.has(action)) {
        sendJson(res, 400, { error: 'Valid paste selection and bulk action are required.' });
        return;
      }
      const idSet = new Set(pasteIds);
      let affectedCount = 0;

      if (action === 'delete') {
        const deletedPastes = dbCache.pastes.filter((p) => idSet.has(p.id));
        const before = dbCache.pastes.length;
        dbCache.pastes = dbCache.pastes.filter((p) => !idSet.has(p.id));
        affectedCount = before - dbCache.pastes.length;
        if (affectedCount > 0) {
          const affectedReports = dbCache.reports.filter((r) => idSet.has(r.pasteId));
          const titlesById = new Map<string, string>();
          for (const p of deletedPastes) titlesById.set(p.id, p.title);
          dbCache.reports = dbCache.reports.filter((r) => !idSet.has(r.pasteId));
          if (affectedReports.length > 0) {
            notifyReportersBatch(affectedReports, 'action_taken', titlesById, 'Paste was removed by staff.');
          }
          for (const u of dbCache.users) {
            if (Array.isArray(u.bookmarks)) {
              u.bookmarks = u.bookmarks.filter((bid) => !idSet.has(bid));
            }
          }
        }
      } else {
        for (const p of dbCache.pastes) {
          if (!idSet.has(p.id)) continue;
          if (action === 'pin') {
            if ((p.visibility || 'public') === 'public') {
              p.isPinned = true;
              if (!p.pinColor) p.pinColor = 'orange';
              p.pinnedUntil = null;
              affectedCount += 1;
            }
          } else if (action === 'unpin') {
            if (p.isPinned) {
              p.isPinned = false;
              p.pinColor = undefined;
              p.pinnedUntil = null;
              affectedCount += 1;
            }
          } else if (action.startsWith('visibility-')) {
            const nextVis = action.replace('visibility-', '') as PasteVisibility;
            if ((p.visibility || 'public') !== nextVis) {
              p.visibility = nextVis;
              if (nextVis !== 'public') {
                p.isPinned = false;
                p.pinColor = undefined;
                p.pinnedUntil = null;
              } else {
                p.quarantined = false;
                p.quarantinedAt = undefined;
                p.quarantinedReason = undefined;
              }
              if (nextVis === 'unlisted' && p.quarantined) {
                p.quarantined = false;
                p.quarantinedAt = undefined;
                p.quarantinedReason = undefined;
              }
              affectedCount += 1;
            }
          }
        }
      }

      if (affectedCount > 0) {
        addAuditLog(
          actor,
          'Bulk paste action',
          `${affectedCount} paste(s)`,
          action
        );
        await saveDb();
      }
      sendJson(res, 200, { ok: true, affectedCount });
      return;
    }

    const adminPasteMatch = pathname.match(/^\/api\/admin\/pastes\/([^/]+)$/);
    if (method === 'GET' && adminPasteMatch) {
      const actor = getAuthenticatedUser(req, false);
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
      sendJson(res, 200, { paste: toPublicPaste(paste, actor, true) });
      return;
    }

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

      if (typeof body.title === 'string') {
        const nextTitle = body.title.trim();
        if (nextTitle.length > 120) {
          sendJson(res, 400, { error: 'Title must be 120 characters or fewer.' });
          return;
        }
        const resolvedTitle = nextTitle || 'Untitled Paste';
        if (resolvedTitle !== paste.title) {
          paste.title = resolvedTitle;
          changes.push('title');
        }
      }

      if (typeof body.author === 'string') {
        const cleanedAuthor = body.author.trim().replace(/^@/, '');
        if (!cleanedAuthor || cleanedAuthor.toLowerCase() === 'anonymous') {
          if (paste.author !== 'Anonymous') {
            paste.author = 'Anonymous';
            paste.authorRank = undefined;
            paste.authorColor = undefined;
            changes.push('author=Anonymous');
          }
        } else {
          const targetOwner = dbCache.users.find(
            (u) => u.usernameLower === cleanedAuthor.toLowerCase()
          );
          if (!targetOwner) {
            sendJson(res, 404, { error: `No account found named "${cleanedAuthor}".` });
            return;
          }
          if (paste.author.toLowerCase() !== targetOwner.usernameLower) {
            paste.author = targetOwner.username;
            paste.authorRank = targetOwner.rank !== 'Member' ? targetOwner.rank : undefined;
            paste.authorColor =
              targetOwner.customColor && HEX_COLOR_RE.test(targetOwner.customColor)
                ? targetOwner.customColor
                : undefined;
            changes.push(`author=${targetOwner.username}`);
          }
        }
      }

      if (body.tags !== undefined) {
        const nextTags = normalizeTags(body.tags);
        if (JSON.stringify(nextTags) !== JSON.stringify(paste.tags || [])) {
          paste.tags = nextTags;
          changes.push('tags');
        }
      }

      if (body.clearPassword === true && (paste.passwordHash || paste.passwordSalt)) {
        paste.passwordHash = undefined;
        paste.passwordSalt = undefined;
        changes.push('cleared-password');
      }

      if (body.clearComments === true && paste.comments.length > 0) {
        const removedCount = paste.comments.length;
        paste.comments = [];
        paste.commentsCount = 0;
        changes.push(`cleared-${removedCount}-comments`);
      }

      if (
        typeof body.visibility === 'string' &&
        ALLOWED_VISIBILITIES.has(body.visibility as PasteVisibility)
      ) {
        const nextVis = body.visibility as PasteVisibility;
        if ((paste.visibility || 'public') !== nextVis) {
          paste.visibility = nextVis;
          if (nextVis !== 'private' && paste.quarantined) {
            paste.quarantined = false;
            paste.quarantinedAt = undefined;
            paste.quarantinedReason = undefined;
            changes.push('quarantine-lifted');
          }
          changes.push(`visibility=${nextVis}`);
        }
      }
      if (typeof body.isPinned === 'boolean') {
        const nextPin = (paste.visibility || 'public') === 'public' && body.isPinned;
        if (paste.isPinned !== nextPin) {
          paste.isPinned = nextPin;
          paste.pinnedUntil = null;
          changes.push(nextPin ? 'pinned' : 'unpinned');
        }
      }
      if (paste.isPinned) {
        if (
          typeof body.pinColor === 'string' &&
          ALLOWED_PIN_COLORS.has(body.pinColor)
        ) {
          if (paste.pinColor !== body.pinColor) {
            paste.pinColor = body.pinColor as StoredPaste['pinColor'];
            changes.push(`color=${body.pinColor}`);
          }
        } else if (!paste.pinColor) {
          paste.pinColor = 'orange';
        }
      } else {
        paste.pinColor = undefined;
        paste.pinnedUntil = null;
      }

      if (changes.length > 0) {
        const now = new Date();
        paste.updatedAt = now.toISOString();
        paste.editedDate = formatDisplayDate(now);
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

    if (method === 'POST' && pathname === '/api/admin/reports/dismiss-all') {
      const actor = getAuthenticatedUser(req, true);
      if (!actor || !isStaff(actor)) {
        sendJson(res, 403, { error: 'Staff access required.' });
        return;
      }
      const dismissedCount = dbCache.reports.length;
      if (dismissedCount > 0) {
        const previousReports = [...dbCache.reports];
        const titlesById = new Map<string, string>();
        for (const p of dbCache.pastes) titlesById.set(p.id, p.title);
        dbCache.reports = [];
        notifyReportersBatch(previousReports, 'no_action', titlesById);
        addAuditLog(
          actor,
          'Dismissed all reports',
          `${dismissedCount} report(s)`
        );
        await saveDb();
      }
      sendJson(res, 200, { ok: true, dismissedCount });
      return;
    }

    const resolveReportMatch = pathname.match(/^\/api\/admin\/reports\/([^/]+)\/resolve$/);
    if (method === 'POST' && resolveReportMatch) {
      const actor = getAuthenticatedUser(req, true);
      if (!actor || !isStaff(actor)) {
        sendJson(res, 403, { error: 'Staff access required.' });
        return;
      }
      const reportId = decodeURIComponent(resolveReportMatch[1]);
      const report = dbCache.reports.find((r) => r.id === reportId);
      if (!report) {
        sendJson(res, 404, { error: 'Report not found.' });
        return;
      }
      const body = await readJsonBody(req);
      const outcome = body.outcome === 'action_taken' ? 'action_taken' : body.outcome === 'no_action' ? 'no_action' : null;
      if (!outcome) {
        sendJson(res, 400, { error: 'Outcome must be action_taken or no_action.' });
        return;
      }
      const note = typeof body.note === 'string' ? body.note.trim().slice(0, 120) : '';
      const targetPaste = dbCache.pastes.find((p) => p.id === report.pasteId);
      dbCache.reports = dbCache.reports.filter((r) => r.id !== reportId);
      const notified = notifyReporterOfOutcome(report, outcome, targetPaste?.title, note);
      addAuditLog(
        actor,
        outcome === 'action_taken' ? 'Resolved report (action taken)' : 'Resolved report (no action)',
        `/paste/${report.pasteId}`,
        note || report.reason
      );
      await saveDb();
      sendJson(res, 200, { ok: true, notified });
      return;
    }

    const aiCheckReportMatch = pathname.match(/^\/api\/admin\/reports\/([^/]+)\/ai-check$/);
    if (method === 'POST' && aiCheckReportMatch) {
      const actor = getAuthenticatedUser(req, true);
      if (!actor || !isStaff(actor)) {
        sendJson(res, 403, { error: 'Staff access required.' });
        return;
      }
      const reportId = decodeURIComponent(aiCheckReportMatch[1]);
      const exists = dbCache.reports.some((r) => r.id === reportId);
      if (!exists) {
        sendJson(res, 404, { error: 'Report not found.' });
        return;
      }
      const { report, autoAction } = await runAiCheckOnReport(reportId, {
        persist: true,
        logEntry: true,
        autoAct: true,
      });
      sendJson(res, 200, { ok: true, report, autoAction });
      return;
    }

    if (method === 'PUT' && pathname === '/api/admin/settings') {
      const actor = getAuthenticatedUser(req, true);
      if (!actor || !ADMIN_MANAGER_RANKS.has(actor.rank)) {
        sendJson(res, 403, { error: 'Admin or Manager access required.' });
        return;
      }
      const body = await readJsonBody(req);
      const next = { ...dbCache.siteSettings };
      const changes: string[] = [];

      if (typeof body.allowRegistrations === 'boolean') {
        if (next.allowRegistrations !== body.allowRegistrations) {
          next.allowRegistrations = body.allowRegistrations;
          changes.push(`registrations=${next.allowRegistrations ? 'on' : 'off'}`);
        }
      }
      if (typeof body.allowAnonymousPastes === 'boolean') {
        if (next.allowAnonymousPastes !== body.allowAnonymousPastes) {
          next.allowAnonymousPastes = body.allowAnonymousPastes;
          changes.push(`anonPastes=${next.allowAnonymousPastes ? 'on' : 'off'}`);
        }
      }
      if (typeof body.readOnlyMode === 'boolean') {
        if (next.readOnlyMode !== body.readOnlyMode) {
          next.readOnlyMode = body.readOnlyMode;
          changes.push(`readOnly=${next.readOnlyMode ? 'on' : 'off'}`);
        }
      }
      if (body.maxPasteLength !== undefined) {
        const parsedMax = Number(body.maxPasteLength);
        if (
          !Number.isFinite(parsedMax) ||
          parsedMax < MIN_PASTE_LENGTH_LIMIT ||
          parsedMax > DEFAULT_MAX_PASTE_LENGTH
        ) {
          sendJson(res, 400, {
            error: `Max paste length must be between ${MIN_PASTE_LENGTH_LIMIT.toLocaleString()} and ${DEFAULT_MAX_PASTE_LENGTH.toLocaleString()} characters.`,
          });
          return;
        }
        const rounded = Math.round(parsedMax);
        if (next.maxPasteLength !== rounded) {
          next.maxPasteLength = rounded;
          changes.push(`maxLen=${rounded}`);
        }
      }
      if (body.blockedKeywords !== undefined) {
        if (!Array.isArray(body.blockedKeywords)) {
          sendJson(res, 400, { error: 'blockedKeywords must be an array of strings.' });
          return;
        }
        const seen = new Set<string>();
        const cleanedList: string[] = [];
        for (const item of body.blockedKeywords) {
          if (typeof item !== 'string') continue;
          const kw = item.trim().slice(0, 60);
          const lower = kw.toLowerCase();
          if (kw.length >= 2 && !seen.has(lower)) {
            seen.add(lower);
            cleanedList.push(kw);
            if (cleanedList.length >= MAX_BLOCKED_KEYWORDS) break;
          }
        }
        if (JSON.stringify(next.blockedKeywords) !== JSON.stringify(cleanedList)) {
          next.blockedKeywords = cleanedList;
          changes.push(`keywords=${cleanedList.length}`);
        }
      }

      next.updatedAt = new Date().toISOString();
      next.updatedBy = actor.username;
      dbCache.siteSettings = next;
      if (changes.length > 0) {
        addAuditLog(actor, 'Updated site settings', 'settings', changes.join(', '));
      }
      await saveDb();
      sendJson(res, 200, { siteSettings: dbCache.siteSettings });
      return;
    }

    if (method === 'POST' && pathname === '/api/admin/broadcast') {
      const actor = getAuthenticatedUser(req, true);
      if (!actor || !ADMIN_MANAGER_RANKS.has(actor.rank)) {
        sendJson(res, 403, { error: 'Admin or Manager access required.' });
        return;
      }
      const body = await readJsonBody(req);
      const title = typeof body.title === 'string' ? body.title.trim() : '';
      const message = typeof body.message === 'string' ? body.message.trim() : '';
      const linkUrl = typeof body.linkUrl === 'string' ? body.linkUrl.trim() : '/';
      const targetGroup = typeof body.targetGroup === 'string' ? body.targetGroup.trim() : 'all';

      if (title.length < 2 || title.length > 80) {
        sendJson(res, 400, { error: 'Broadcast title must be 2-80 characters.' });
        return;
      }
      if (message.length < 2 || message.length > 200) {
        sendJson(res, 400, { error: 'Broadcast message must be 2-200 characters.' });
        return;
      }
      if (linkUrl && !isSafeAnnouncementUrl(linkUrl)) {
        sendJson(res, 400, { error: 'Link URL must start with https://, http://, or /.' });
        return;
      }
      if (
        targetGroup !== 'all' &&
        targetGroup !== 'staff' &&
        !ALL_RANKS.has(targetGroup as UserRank)
      ) {
        sendJson(res, 400, { error: 'Invalid broadcast target group.' });
        return;
      }

      const recipients = dbCache.users.filter((u) => {
        if (u.isBanned) return false;
        if (targetGroup === 'all') return true;
        if (targetGroup === 'staff') return STAFF_RANKS.has(u.rank);
        return u.rank === targetGroup;
      });
      for (const recipient of recipients) {
        addNotification(
          recipient.usernameLower,
          'broadcast',
          title,
          message,
          linkUrl || '/'
        );
      }
      addAuditLog(
        actor,
        'Sent broadcast',
        targetGroup,
        `${title} (${recipients.length} recipient${recipients.length === 1 ? '' : 's'})`
      );
      await saveDb();
      sendJson(res, 200, { ok: true, recipientCount: recipients.length });
      return;
    }

    if (method === 'DELETE' && pathname === '/api/admin/audit-logs') {
      const actor = getAuthenticatedUser(req, true);
      if (!actor || actor.rank !== 'Admin') {
        sendJson(res, 403, { error: 'Only full Admins can clear the audit log.' });
        return;
      }
      dbCache.auditLogs = [];
      addAuditLog(actor, 'Cleared audit log', 'auditLogs');
      await saveDb();
      sendJson(res, 200, { ok: true });
      return;
    }

    if (method === 'GET' && pathname === '/api/admin/export') {
      const actor = getAuthenticatedUser(req, false);
      if (!actor || actor.rank !== 'Admin') {
        sendJson(res, 403, { error: 'Only full Admins can export a database backup.' });
        return;
      }
      addAuditLog(actor, 'Exported backup', 'database');
      await saveDb();
      sendJson(res, 200, {
        exportedAt: new Date().toISOString(),
        exportedBy: actor.username,
        version: dbCache.version,
        users: dbCache.users.map((u) => ({
          id: u.id,
          username: u.username,
          rank: u.rank,
          bio: u.bio,
          customColor: u.customColor,
          isPrivate: Boolean(u.isPrivate),
          isBanned: Boolean(u.isBanned),
          banReason: u.banReason || '',
          bannedAt: u.bannedAt,
          bannedBy: u.bannedBy,
          joinedDate: u.joinedDate,
          createdAt: u.createdAt,
        })),
        pastes: dbCache.pastes.map((p) => ({
          id: p.id,
          title: p.title,
          content: p.content,
          author: p.author,
          authorRank: p.authorRank,
          visibility: p.visibility || 'public',
          mimeType: p.mimeType,
          tags: Array.isArray(p.tags) ? p.tags : [],
          isPinned: p.isPinned,
          pinColor: p.pinColor,
          views: p.views,
          upvotesCount: Array.isArray(p.upvotes) ? p.upvotes.length : 0,
          comments: p.comments,
          createdAt: p.createdAt,
          updatedAt: p.updatedAt,
          expiresAt: p.expiresAt,
          hasPassword: Boolean(p.passwordHash),
        })),
        reports: dbCache.reports,
        upgradeRequests: dbCache.upgradeRequests,
        tickets: dbCache.tickets,
        announcement: dbCache.announcement,
        siteLinks: dbCache.siteLinks,
        siteSettings: dbCache.siteSettings,
        siteTheme: dbCache.siteTheme,
        auditLogs: dbCache.auditLogs,
      });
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

    if (method === 'POST' && pathname === '/api/admin/users/bulk') {
      const actor = getAuthenticatedUser(req, true);
      if (!actor || !isStaff(actor)) {
        sendJson(res, 403, { error: 'Staff access required.' });
        return;
      }
      const body = await readJsonBody(req);
      const rawIds = Array.isArray(body.userIds) ? body.userIds : [];
      const userIds = Array.from(
        new Set(
          rawIds
            .map((id) => Number(id))
            .filter((id) => Number.isInteger(id) && id > 0)
        )
      ).slice(0, 200);
      const action = typeof body.action === 'string' ? body.action : '';
      const rawReason = typeof body.reason === 'string' ? body.reason.trim() : '';
      if (rawReason.length > 200) {
        sendJson(res, 400, { error: 'Ban reason must be 200 characters or fewer.' });
        return;
      }
      if (
        userIds.length === 0 ||
        (action !== 'ban' && action !== 'unban' && action !== 'revoke-sessions')
      ) {
        sendJson(res, 400, { error: 'Valid user selection and bulk action are required.' });
        return;
      }

      let affectedCount = 0;
      let skippedCount = 0;
      for (const uid of userIds) {
        const target = dbCache.users.find((u) => u.id === uid);
        if (!target) {
          skippedCount += 1;
          continue;
        }
        if (target.id === actor.id) {
          skippedCount += 1;
          continue;
        }
        if (actor.rank === 'Mod' && STAFF_RANKS.has(target.rank)) {
          skippedCount += 1;
          continue;
        }
        if (
          actor.rank === 'Manager' &&
          (target.rank === 'Admin' || target.rank === 'Manager')
        ) {
          skippedCount += 1;
          continue;
        }

        if (action === 'ban') {
          if (target.isBanned) {
            skippedCount += 1;
            continue;
          }
          if (target.rank === 'Admin') {
            const activeAdmins = dbCache.users.filter(
              (u) => u.rank === 'Admin' && !u.isBanned
            ).length;
            if (activeAdmins <= 1) {
              skippedCount += 1;
              continue;
            }
          }
          target.isBanned = true;
          target.banReason = rawReason;
          target.bannedAt = new Date().toISOString();
          target.bannedBy = actor.username;
          dbCache.sessions = dbCache.sessions.filter(
            (s) => s.usernameLower !== target.usernameLower
          );
          affectedCount += 1;
        } else if (action === 'unban') {
          if (!target.isBanned) {
            skippedCount += 1;
            continue;
          }
          target.isBanned = false;
          target.banReason = undefined;
          target.bannedAt = undefined;
          target.bannedBy = undefined;
          affectedCount += 1;
        } else if (action === 'revoke-sessions') {
          const before = dbCache.sessions.length;
          dbCache.sessions = dbCache.sessions.filter(
            (s) => s.usernameLower !== target.usernameLower
          );
          if (dbCache.sessions.length < before) {
            affectedCount += 1;
          } else {
            skippedCount += 1;
          }
        }
      }

      if (affectedCount > 0) {
        addAuditLog(
          actor,
          `Bulk user ${action}`,
          `${affectedCount} user(s)`,
          rawReason || undefined
        );
        await saveDb();
      }
      sendJson(res, 200, { ok: true, affectedCount, skippedCount });
      return;
    }

    const adminUserDetailsMatch = pathname.match(/^\/api\/admin\/users\/(\d+)\/details$/);
    if (method === 'GET' && adminUserDetailsMatch) {
      const actor = getAuthenticatedUser(req, false);
      if (!actor || !isStaff(actor)) {
        sendJson(res, 403, { error: 'Staff access required.' });
        return;
      }
      const targetId = Number(adminUserDetailsMatch[1]);
      const targetUser = dbCache.users.find((u) => u.id === targetId);
      if (!targetUser) {
        sendJson(res, 404, { error: 'User not found.' });
        return;
      }
      const activeSessionCutoff = Date.now() - 1000 * SESSION_MAX_AGE_SECONDS;
      const activeSessionsCount = dbCache.sessions.filter(
        (s) => s.usernameLower === targetUser.usernameLower && s.createdAt > activeSessionCutoff
      ).length;
      const pastes = dbCache.pastes
        .filter((p) => p.author !== 'Anonymous' && p.author.toLowerCase() === targetUser.usernameLower)
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
        .map((p) => ({ ...toPublicPaste(p, actor, true), content: '', comments: [] }));
      const tickets = sortTicketsForQueue(
        dbCache.tickets.filter((t) => t.authorLower === targetUser.usernameLower)
      ).map(toPublicTicket);
      const recentLogs = dbCache.auditLogs
        .filter(
          (l) =>
            l.target.toLowerCase() === targetUser.usernameLower ||
            l.actor.toLowerCase() === targetUser.usernameLower
        )
        .slice(0, 25);
      sendJson(res, 200, {
        user: toAdminUser(targetUser),
        activeSessionsCount,
        pastes,
        tickets,
        recentLogs,
      });
      return;
    }

    const adminUserRenameMatch = pathname.match(/^\/api\/admin\/users\/(\d+)\/username$/);
    if (method === 'PATCH' && adminUserRenameMatch) {
      const actor = getAuthenticatedUser(req, true);
      if (!actor || !ADMIN_MANAGER_RANKS.has(actor.rank)) {
        sendJson(res, 403, { error: 'Admin or Manager access required.' });
        return;
      }
      const targetId = Number(adminUserRenameMatch[1]);
      const targetUser = dbCache.users.find((u) => u.id === targetId);
      if (!targetUser) {
        sendJson(res, 404, { error: 'User not found.' });
        return;
      }
      if (
        actor.rank === 'Manager' &&
        (targetUser.rank === 'Admin' || targetUser.rank === 'Manager') &&
        targetUser.id !== actor.id
      ) {
        sendJson(res, 403, { error: 'Managers cannot rename Admin or Manager accounts.' });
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
      if (nextUsername === targetUser.username) {
        sendJson(res, 400, { error: 'Enter a different username.' });
        return;
      }
      if (
        dbCache.users.some((u) => u.id !== targetUser.id && u.usernameLower === nextLower)
      ) {
        sendJson(res, 409, { error: 'Username is already taken.' });
        return;
      }
      const oldName = applyUsernameChange(targetUser, nextUsername);
      addAuditLog(actor, 'Renamed user', nextUsername, `${oldName} → ${nextUsername}`);
      await saveDb();
      sendJson(res, 200, { user: toAdminUser(targetUser) });
      return;
    }

    const adminRevokeSessionsMatch = pathname.match(/^\/api\/admin\/users\/(\d+)\/revoke-sessions$/);
    if (method === 'POST' && adminRevokeSessionsMatch) {
      const actor = getAuthenticatedUser(req, true);
      if (!actor || !isStaff(actor)) {
        sendJson(res, 403, { error: 'Staff access required.' });
        return;
      }
      const targetId = Number(adminRevokeSessionsMatch[1]);
      const targetUser = dbCache.users.find((u) => u.id === targetId);
      if (!targetUser) {
        sendJson(res, 404, { error: 'User not found.' });
        return;
      }
      if (actor.rank === 'Mod' && STAFF_RANKS.has(targetUser.rank) && targetUser.id !== actor.id) {
        sendJson(res, 403, { error: 'Moderators cannot revoke staff sessions.' });
        return;
      }
      if (
        actor.rank === 'Manager' &&
        (targetUser.rank === 'Admin' || targetUser.rank === 'Manager') &&
        targetUser.id !== actor.id
      ) {
        sendJson(res, 403, { error: 'Managers cannot revoke Admin or Manager sessions.' });
        return;
      }
      const before = dbCache.sessions.length;
      dbCache.sessions = dbCache.sessions.filter(
        (s) => s.usernameLower !== targetUser.usernameLower
      );
      const revokedCount = before - dbCache.sessions.length;
      addAuditLog(
        actor,
        'Revoked sessions',
        targetUser.username,
        `${revokedCount} session${revokedCount === 1 ? '' : 's'}`
      );
      await saveDb();
      sendJson(res, 200, { ok: true, revokedCount });
      return;
    }

    const adminClearProfileMatch = pathname.match(/^\/api\/admin\/users\/(\d+)\/clear-profile$/);
    if (method === 'POST' && adminClearProfileMatch) {
      const actor = getAuthenticatedUser(req, true);
      if (!actor || !isStaff(actor)) {
        sendJson(res, 403, { error: 'Staff access required.' });
        return;
      }
      const targetId = Number(adminClearProfileMatch[1]);
      const targetUser = dbCache.users.find((u) => u.id === targetId);
      if (!targetUser) {
        sendJson(res, 404, { error: 'User not found.' });
        return;
      }
      if (actor.rank === 'Mod' && STAFF_RANKS.has(targetUser.rank) && targetUser.id !== actor.id) {
        sendJson(res, 403, { error: 'Moderators cannot clear staff profiles.' });
        return;
      }
      if (
        actor.rank === 'Manager' &&
        (targetUser.rank === 'Admin' || targetUser.rank === 'Manager') &&
        targetUser.id !== actor.id
      ) {
        sendJson(res, 403, { error: 'Managers cannot clear Admin or Manager profiles.' });
        return;
      }
      targetUser.bio = '';
      targetUser.avatarUrl = undefined;
      targetUser.customColor = undefined;
      syncUserColorAcrossContent(targetUser.usernameLower, undefined);
      addAuditLog(actor, 'Cleared profile', targetUser.username, 'bio, avatar, color');
      await saveDb();
      sendJson(res, 200, { user: toAdminUser(targetUser) });
      return;
    }

    const adminDeleteUserMatch = pathname.match(/^\/api\/admin\/users\/(\d+)$/);
    if (method === 'DELETE' && adminDeleteUserMatch) {
      const actor = getAuthenticatedUser(req, true);
      if (!actor || actor.rank !== 'Admin') {
        sendJson(res, 403, { error: 'Only full Admins can permanently delete user accounts.' });
        return;
      }
      const targetId = Number(adminDeleteUserMatch[1]);
      const targetIdx = dbCache.users.findIndex((u) => u.id === targetId);
      if (targetIdx === -1) {
        sendJson(res, 404, { error: 'User not found.' });
        return;
      }
      const targetUser = dbCache.users[targetIdx];
      if (targetUser.id === actor.id) {
        sendJson(res, 400, { error: 'You cannot delete your own account.' });
        return;
      }
      if (targetUser.rank === 'Admin') {
        const adminCount = dbCache.users.filter((u) => u.rank === 'Admin').length;
        if (adminCount <= 1) {
          sendJson(res, 400, { error: 'Cannot delete the last Admin account.' });
          return;
        }
      }
      const body = await readJsonBody(req);
      const deletePastes = Boolean(body.deletePastes);
      const targetLower = targetUser.usernameLower;

      dbCache.users.splice(targetIdx, 1);
      dbCache.sessions = dbCache.sessions.filter((s) => s.usernameLower !== targetLower);
      dbCache.notifications = dbCache.notifications.filter(
        (n) => n.recipientLower !== targetLower
      );
      for (const u of dbCache.users) {
        if (Array.isArray(u.following)) {
          u.following = u.following.filter((f) => f !== targetLower);
        }
      }

      let removedPasteIds = new Set<string>();
      if (deletePastes) {
        const keptPastes: StoredPaste[] = [];
        for (const p of dbCache.pastes) {
          if (p.author !== 'Anonymous' && p.author.toLowerCase() === targetLower) {
            removedPasteIds.add(p.id);
          } else {
            keptPastes.push(p);
          }
        }
        dbCache.pastes = keptPastes;
        if (removedPasteIds.size > 0) {
          dbCache.reports = dbCache.reports.filter((r) => !removedPasteIds.has(r.pasteId));
          for (const u of dbCache.users) {
            if (Array.isArray(u.bookmarks)) {
              u.bookmarks = u.bookmarks.filter((bid) => !removedPasteIds.has(bid));
            }
          }
        }
      } else {
        for (const p of dbCache.pastes) {
          if (p.author !== 'Anonymous' && p.author.toLowerCase() === targetLower) {
            p.author = 'Anonymous';
            p.authorRank = undefined;
            p.authorColor = undefined;
          }
        }
      }

      let removedCloudFilesCount = 0;
      const keptCloudFiles: StoredCloudFile[] = [];
      for (const cf of dbCache.cloudFiles) {
        if (cf.ownerLower === targetLower) {
          deleteCloudBlob(cf.storageKey);
          removedCloudFilesCount += 1;
        } else {
          keptCloudFiles.push(cf);
        }
      }
      dbCache.cloudFiles = keptCloudFiles;
      dbCache.cloudFolders = dbCache.cloudFolders.filter((f) => f.ownerLower !== targetLower);
      dbCache.shortLinks = dbCache.shortLinks.filter((l) => l.ownerLower !== targetLower);
      if (dbCache.shortLinkDailyUsage && dbCache.shortLinkDailyUsage[targetLower]) {
        delete dbCache.shortLinkDailyUsage[targetLower];
      }

      addAuditLog(
        actor,
        'Deleted user',
        targetUser.username,
        `${deletePastes ? `Deleted ${removedPasteIds.size} paste(s)` : 'Pastes anonymized'}${
          removedCloudFilesCount > 0 ? `, ${removedCloudFilesCount} cloud file(s) purged` : ''
        }`
      );
      await saveDb();
      sendJson(res, 200, { ok: true, deletedUsername: targetUser.username });
      return;
    }

    const followMatch = pathname.match(/^\/api\/users\/([^/]+)\/follow$/);
    if (method === 'POST' && followMatch) {
      const user = getAuthenticatedUser(req, true);
      if (!user) {
        sendJson(res, 401, { error: 'Sign in required to follow authors.' });
        return;
      }
      if (!checkRateLimit(res, 'follow', `u:${user.id}`, 30, 60 * 1000)) {
        return;
      }
      const targetLower = decodeURIComponent(followMatch[1]).trim().toLowerCase();
      const targetUser = dbCache.users.find((u) => u.usernameLower === targetLower);
      if (!targetUser) {
        sendJson(res, 404, { error: 'User not found.' });
        return;
      }
      if (targetUser.usernameLower === user.usernameLower) {
        sendJson(res, 400, { error: 'You cannot follow yourself.' });
        return;
      }
      if (targetUser.isBanned) {
        sendJson(res, 400, { error: 'Cannot follow a banned account.' });
        return;
      }
      if (!Array.isArray(user.following)) {
        user.following = [];
      }
      const idx = user.following.indexOf(targetUser.usernameLower);
      let isFollowing = false;
      if (idx >= 0) {
        user.following.splice(idx, 1);
      } else {
        user.following.push(targetUser.usernameLower);
        isFollowing = true;
        const alreadyUnread = dbCache.notifications.some(
          (n) =>
            n.recipientLower === targetUser.usernameLower &&
            n.type === 'follow' &&
            !n.read &&
            n.message.startsWith(`${user.username} `)
        );
        if (!alreadyUnread) {
          addNotification(
            targetUser.usernameLower,
            'follow',
            'New follower',
            `${user.username} started following you.`,
            `/u/${encodeURIComponent(user.username)}`
          );
        }
      }
      let followersCount = 0;
      for (const u of dbCache.users) {
        if (!u.isBanned && Array.isArray(u.following) && u.following.includes(targetUser.usernameLower)) {
          followersCount += 1;
        }
      }
      await saveDb();
      sendJson(res, 200, {
        username: targetUser.username,
        isFollowing,
        followersCount,
        following: user.following,
      });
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

    // Bookmarks
    if (method === 'GET' && pathname === '/api/bookmarks') {
      const user = getAuthenticatedUser(req, false);
      if (!user) {
        sendJson(res, 401, { error: 'Sign in required to view bookmarks.' });
        return;
      }
      const bookmarkIds = Array.isArray(user.bookmarks) ? user.bookmarks : [];
      const pasteMap = new Map(dbCache.pastes.map((p) => [p.id, p]));
      const results: ReturnType<typeof toPublicPaste>[] = [];
      const keptIds: string[] = [];
      for (const pid of bookmarkIds) {
        const paste = pasteMap.get(pid);
        if (!paste) continue;
        if ((paste.visibility || 'public') === 'private' && !isOwnerOrStaff(paste, user)) {
          continue;
        }
        keptIds.push(pid);
        results.push(toPublicPaste(paste, user));
      }
      if (keptIds.length !== bookmarkIds.length) {
        user.bookmarks = keptIds;
        await saveDb();
      }
      sendJson(res, 200, { pastes: results });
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
      const user = getAuthenticatedUser(req, true);
      if (dbCache.siteSettings.readOnlyMode && (!user || !isStaff(user))) {
        sendJson(res, 403, { error: 'Site is currently in read-only mode. Creating new pastes is disabled.' });
        return;
      }
      if (!dbCache.siteSettings.allowAnonymousPastes && !user) {
        sendJson(res, 401, { error: 'Anonymous pastes are disabled. Please sign in to create a paste.' });
        return;
      }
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
      const maxPasteLen = getEffectiveMaxPasteLength();
      if (!isNonEmptyString(content, maxPasteLen)) {
        sendJson(res, 400, {
          error: `Paste content is required (max ${maxPasteLen.toLocaleString()} chars).`,
        });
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
      if (!user || !isStaff(user)) {
        const hit = findBlockedKeyword(`${typeof title === 'string' ? title : ''}\n${content}`);
        if (hit) {
          sendJson(res, 400, { error: 'Paste contains blocked content and cannot be published.' });
          return;
        }
      }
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

      // Run transparent AutoMod bot check on public/unlisted unencrypted pastes
      if (resolvedVisibility !== 'private' && !pwdHash) {
        runAutoModOnPaste(newPaste, false);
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
      if (dbCache.botSettings.autoModEnabled && dbCache.botSettings.autoModCheckReports) {
        runAutoModOnReport(report, paste);
      }
      dbCache.reports.unshift(report);
      let autoAction: 'dismissed_spam' | 'quarantined_paste' | null = null;
      if (
        dbCache.botSettings.autoModEnabled &&
        dbCache.botSettings.autoModCheckReports &&
        dbCache.botSettings.autoModAiEnabled
      ) {
        const resCheck = await runAiCheckOnReport(report.id, {
          persist: false,
          logEntry: true,
          autoAct: true,
        });
        autoAction = resCheck.autoAction;
      }
      await saveDb();
      sendJson(res, 201, { ok: true, reportId: report.id, autoAction });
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

    const bookmarkMatch = pathname.match(/^\/api\/pastes\/([^/]+)\/bookmark$/);
    if (method === 'POST' && bookmarkMatch) {
      const user = getAuthenticatedUser(req, true);
      if (!user) {
        sendJson(res, 401, { error: 'Sign in required to bookmark pastes.' });
        return;
      }
      if (!checkRateLimit(res, 'bookmark', `u:${user.id}`, 30, 60 * 1000)) {
        return;
      }
      const pasteId = decodeURIComponent(bookmarkMatch[1]);
      const paste = dbCache.pastes.find((p) => p.id === pasteId);
      if (!paste) {
        sendJson(res, 404, { error: 'Paste not found.' });
        return;
      }
      if ((paste.visibility || 'public') === 'private' && !isOwnerOrStaff(paste, user)) {
        sendJson(res, 403, { error: 'This paste is private.' });
        return;
      }
      if (!Array.isArray(user.bookmarks)) {
        user.bookmarks = [];
      }
      const existingIdx = user.bookmarks.indexOf(paste.id);
      let hasBookmarked = false;
      if (existingIdx >= 0) {
        user.bookmarks.splice(existingIdx, 1);
      } else {
        user.bookmarks.unshift(paste.id);
        if (user.bookmarks.length > 200) {
          user.bookmarks = user.bookmarks.slice(0, 200);
        }
        hasBookmarked = true;
      }
      await saveDb();
      sendJson(res, 200, {
        pasteId: paste.id,
        hasBookmarked,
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
      if (dbCache.siteSettings.readOnlyMode && !isStaff(user)) {
        sendJson(res, 403, { error: 'Site is currently in read-only mode. Comments are disabled.' });
        return;
      }
      const { text, replyToId } = await readJsonBody(req);
      if (!isNonEmptyString(text, 500)) {
        sendJson(res, 400, { error: 'Comment must be 1-500 characters.' });
        return;
      }
      if (!isStaff(user) && findBlockedKeyword(text)) {
        sendJson(res, 400, { error: 'Comment contains blocked content.' });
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
      if (dbCache.siteSettings.readOnlyMode && !isStaff(user)) {
        sendJson(res, 403, { error: 'Site is currently in read-only mode. Editing comments is disabled.' });
        return;
      }
      const { text } = await readJsonBody(req);
      if (!isNonEmptyString(text, 500)) {
        sendJson(res, 400, { error: 'Comment must be 1-500 characters.' });
        return;
      }
      if (!isStaff(user) && findBlockedKeyword(text)) {
        sendJson(res, 400, { error: 'Comment contains blocked content.' });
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

        if (dbCache.siteSettings.readOnlyMode && !isStaff(user)) {
          sendJson(res, 403, { error: 'Site is currently in read-only mode. Editing pastes is disabled.' });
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

        const maxPasteLen = getEffectiveMaxPasteLength();
        if (content !== undefined) {
          if (!isNonEmptyString(content, maxPasteLen)) {
            sendJson(res, 400, {
              error: `Paste content is required (max ${maxPasteLen.toLocaleString()} chars).`,
            });
            return;
          }
        }
        if (title !== undefined) {
          if (typeof title !== 'string' || title.length > 120) {
            sendJson(res, 400, { error: 'Title must be 120 characters or fewer.' });
            return;
          }
        }
        if (!isStaff(user)) {
          const hit = findBlockedKeyword(
            `${typeof title === 'string' ? title : paste.title}\n${typeof content === 'string' ? content : paste.content}`
          );
          if (hit) {
            sendJson(res, 400, { error: 'Paste contains blocked content.' });
            return;
          }
        }
        if (content !== undefined) {
          paste.content = content;
        }
        if (title !== undefined) {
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
          const nextVis = visibility as PasteVisibility;
          if (paste.quarantined && nextVis !== 'private' && !isStaff(user)) {
            sendJson(res, 403, {
              error: 'This paste is quarantined by AutoMod and locked to private. Contact staff via Tickets to appeal.',
            });
            return;
          }
          paste.visibility = nextVis;
          if (paste.quarantined && nextVis !== 'private' && isStaff(user)) {
            paste.quarantined = false;
            paste.quarantinedAt = undefined;
            paste.quarantinedReason = undefined;
          }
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
        if (
          !isStaff(user) &&
          !paste.quarantined &&
          (paste.visibility || 'public') !== 'private' &&
          !paste.passwordHash
        ) {
          runAutoModOnPaste(paste, false);
        }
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
        const affectedReports = dbCache.reports.filter((r) => r.pasteId === paste.id);
        dbCache.reports = dbCache.reports.filter((r) => r.pasteId !== paste.id);
        if (!isOwner && STAFF_RANKS.has(user.rank) && affectedReports.length > 0) {
          const titlesById = new Map<string, string>([[paste.id, paste.title]]);
          notifyReportersBatch(affectedReports, 'action_taken', titlesById, 'Reported paste was removed by staff.');
        }
        for (const u of dbCache.users) {
          if (Array.isArray(u.bookmarks) && u.bookmarks.includes(paste.id)) {
            u.bookmarks = u.bookmarks.filter((bid) => bid !== paste.id);
          }
        }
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
        const targetPaste = dbCache.pastes.find((p) => p.id === removed.pasteId);
        notifyReporterOfOutcome(removed, 'no_action', targetPaste?.title);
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

    if (method === 'POST' && pathname === '/api/tickets/ban-appeal/status') {
      if (!checkRateLimit(res, 'ban-appeal-status', getClientIp(req), 10, 5 * 60 * 1000)) {
        return;
      }
      const body = await readJsonBody(req);
      const rawUser = typeof body.username === 'string' ? body.username.trim().toLowerCase() : '';
      const rawPass = typeof body.password === 'string' ? body.password : '';
      const user = dbCache.users.find((u) => u.usernameLower === rawUser);
      if (!user || !verifyPassword(rawPass, user.passwordSalt, user.passwordHash)) {
        sendJson(res, 401, { error: 'Invalid username or password.' });
        return;
      }
      if (!user.isBanned) {
        sendJson(res, 400, { error: 'This account is not banned. Please sign in normally.' });
        return;
      }
      const appeals = sortTicketsForQueue(
        dbCache.tickets.filter(
          (t) => t.authorLower === user.usernameLower && t.category === 'appeal'
        )
      ).map(toPublicTicket);
      sendJson(res, 200, { tickets: appeals });
      return;
    }

    if (method === 'POST' && pathname === '/api/tickets/ban-appeal') {
      if (!checkRateLimit(res, 'ban-appeal-create', getClientIp(req), 5, 15 * 60 * 1000)) {
        return;
      }
      const body = await readJsonBody(req);
      const rawUser = typeof body.username === 'string' ? body.username.trim().toLowerCase() : '';
      const rawPass = typeof body.password === 'string' ? body.password : '';
      const message = typeof body.message === 'string' ? body.message.trim() : '';

      const user = dbCache.users.find((u) => u.usernameLower === rawUser);
      if (!user || !verifyPassword(rawPass, user.passwordSalt, user.passwordHash)) {
        sendJson(res, 401, { error: 'Invalid username or password.' });
        return;
      }
      if (!user.isBanned) {
        sendJson(res, 400, {
          error: 'This account is not banned. Sign in to open a regular support ticket.',
        });
        return;
      }
      if (message.length < 10 || message.length > 2000) {
        sendJson(res, 400, { error: 'Appeal message must be between 10 and 2000 characters.' });
        return;
      }

      const activeAppeal = dbCache.tickets.find(
        (t) =>
          t.authorLower === user.usernameLower &&
          t.category === 'appeal' &&
          t.status !== 'closed'
      );
      if (activeAppeal) {
        sendJson(res, 409, {
          error: `You already have an active ban appeal (#${activeAppeal.number}). Check its status to view updates.`,
        });
        return;
      }

      const now = new Date().toISOString();
      const ticketNumber = dbCache.nextTicketNumber || dbCache.tickets.length + 1;
      dbCache.nextTicketNumber = ticketNumber + 1;

      const reasonPrefix = user.banReason ? `Ban reason on record: ${user.banReason}\n\n` : '';
      const ticket: StoredTicket = {
        id: `t-${crypto.randomBytes(4).toString('hex')}`,
        number: ticketNumber,
        author: user.username,
        authorLower: user.usernameLower,
        subject: `Ban Appeal: ${user.username}`,
        category: 'appeal',
        priority: 'high',
        status: 'open',
        createdAt: now,
        updatedAt: now,
        messages: [
          {
            id: crypto.randomBytes(5).toString('hex'),
            author: user.username,
            authorLower: user.usernameLower,
            isStaff: false,
            text: `${reasonPrefix}${message}`,
            createdAt: now,
          },
        ],
      };

      dbCache.tickets.unshift(ticket);
      if (dbCache.tickets.length > MAX_TICKETS) {
        const closedIdx = dbCache.tickets
          .map((t, i) => ({ t, i }))
          .reverse()
          .find((x) => x.t.status === 'closed');
        if (closedIdx) {
          dbCache.tickets.splice(closedIdx.i, 1);
        } else {
          dbCache.tickets.pop();
        }
      }

      notifyStaff(
        `Ban appeal #${ticket.number}`,
        `${user.username} submitted a ban appeal.`,
        '/admin',
        user.usernameLower
      );
      await saveDb();
      sendJson(res, 201, { ticket: toPublicTicket(ticket) });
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

    // ==================== CLOUD STORAGE ROUTES ====================
    if (method === 'GET' && pathname === '/api/storage') {
      const user = getAuthenticatedUser(req, false);
      if (!user) {
        sendJson(res, 401, { error: 'Sign in required to access Cloud Storage.' });
        return;
      }
      const folders = dbCache.cloudFolders
        .filter((f) => f.ownerLower === user.usernameLower)
        .map(toPublicCloudFolder);
      const files = dbCache.cloudFiles
        .filter((f) => f.ownerLower === user.usernameLower)
        .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
        .map((f) => toPublicCloudFile(f, user, true));
      sendJson(res, 200, {
        files,
        folders,
        quota: computeUserQuotaInfo(user),
      });
      return;
    }

    if (method === 'POST' && pathname === '/api/storage/folders') {
      const user = getAuthenticatedUser(req, true);
      if (!user) {
        sendJson(res, 401, { error: 'Sign in required.' });
        return;
      }
      if (dbCache.siteSettings.readOnlyMode && !isStaff(user)) {
        sendJson(res, 403, { error: 'Site is currently in read-only mode.' });
        return;
      }
      const userFolders = dbCache.cloudFolders.filter((f) => f.ownerLower === user.usernameLower);
      if (userFolders.length >= CLOUD_MAX_FOLDERS_PER_USER) {
        sendJson(res, 400, { error: `Folder limit reached (${CLOUD_MAX_FOLDERS_PER_USER}).` });
        return;
      }
      const body = await readJsonBody(req);
      const name = sanitizeCloudFolderName(body.name);
      if (!name) {
        sendJson(res, 400, { error: 'Folder name is required (1-80 characters).' });
        return;
      }
      const parentId =
        typeof body.parentId === 'string' && body.parentId.trim() ? body.parentId.trim() : null;
      if (
        parentId &&
        !dbCache.cloudFolders.some(
          (f) => f.id === parentId && f.ownerLower === user.usernameLower && !f.trashed
        )
      ) {
        sendJson(res, 404, { error: 'Parent folder not found.' });
        return;
      }
      const color =
        typeof body.color === 'string' && HEX_COLOR_RE.test(body.color.trim())
          ? body.color.trim()
          : undefined;
      const now = new Date().toISOString();
      const folder: StoredCloudFolder = {
        id: `fld_${crypto.randomBytes(6).toString('hex')}`,
        name,
        parentId,
        ownerLower: user.usernameLower,
        color,
        starred: false,
        trashed: false,
        createdAt: now,
        updatedAt: now,
      };
      dbCache.cloudFolders.push(folder);
      await saveDb();
      sendJson(res, 201, {
        folder: toPublicCloudFolder(folder),
        quota: computeUserQuotaInfo(user),
      });
      return;
    }

    const cloudFolderMatch = pathname.match(/^\/api\/storage\/folders\/([^/]+)$/);
    if (cloudFolderMatch) {
      const folderId = decodeURIComponent(cloudFolderMatch[1]);
      if (method === 'PATCH') {
        const user = getAuthenticatedUser(req, true);
        if (!user) {
          sendJson(res, 401, { error: 'Sign in required.' });
          return;
        }
        const folder = dbCache.cloudFolders.find(
          (f) => f.id === folderId && f.ownerLower === user.usernameLower
        );
        if (!folder) {
          sendJson(res, 404, { error: 'Folder not found.' });
          return;
        }
        const body = await readJsonBody(req);
        if (body.name !== undefined) {
          const nextName = sanitizeCloudFolderName(body.name);
          if (!nextName) {
            sendJson(res, 400, { error: 'Invalid folder name.' });
            return;
          }
          folder.name = nextName;
        }
        if (body.parentId !== undefined) {
          const nextParent =
            typeof body.parentId === 'string' && body.parentId.trim()
              ? body.parentId.trim()
              : null;
          if (nextParent) {
            const parentFolder = dbCache.cloudFolders.find(
              (f) => f.id === nextParent && f.ownerLower === user.usernameLower && !f.trashed
            );
            if (!parentFolder) {
              sendJson(res, 404, { error: 'Destination folder not found.' });
              return;
            }
            if (folderHasAncestor(nextParent, folder.id, user.usernameLower)) {
              sendJson(res, 400, { error: 'Cannot move a folder inside itself or its subfolders.' });
              return;
            }
          }
          folder.parentId = nextParent;
        }
        if (body.color !== undefined) {
          folder.color =
            typeof body.color === 'string' && HEX_COLOR_RE.test(body.color.trim())
              ? body.color.trim()
              : undefined;
        }
        if (typeof body.starred === 'boolean') {
          folder.starred = body.starred;
        }
        if (typeof body.trashed === 'boolean') {
          folder.trashed = body.trashed;
          folder.trashedAt = body.trashed ? new Date().toISOString() : undefined;
          // Propagate trash state to child files directly inside when trashing
          if (body.trashed) {
            for (const f of dbCache.cloudFiles) {
              if (f.ownerLower === user.usernameLower && f.folderId === folder.id && !f.trashed) {
                f.trashed = true;
                f.trashedAt = folder.trashedAt;
              }
            }
          }
        }
        folder.updatedAt = new Date().toISOString();
        await saveDb();
        sendJson(res, 200, {
          folder: toPublicCloudFolder(folder),
          quota: computeUserQuotaInfo(user),
        });
        return;
      }

      if (method === 'DELETE') {
        const user = getAuthenticatedUser(req, true);
        if (!user) {
          sendJson(res, 401, { error: 'Sign in required.' });
          return;
        }
        const folder = dbCache.cloudFolders.find(
          (f) => f.id === folderId && f.ownerLower === user.usernameLower
        );
        if (!folder) {
          sendJson(res, 404, { error: 'Folder not found.' });
          return;
        }
        const parsedUrl = new URL(req.originalUrl || req.url || '', 'http://localhost');
        const permanent = parsedUrl.searchParams.get('permanent') === 'true';

        // Gather descendant folders
        const toRemoveIds = new Set<string>([folder.id]);
        let added = true;
        while (added) {
          added = false;
          for (const candidate of dbCache.cloudFolders) {
            if (
              candidate.ownerLower === user.usernameLower &&
              candidate.parentId &&
              toRemoveIds.has(candidate.parentId) &&
              !toRemoveIds.has(candidate.id)
            ) {
              toRemoveIds.add(candidate.id);
              added = true;
            }
          }
        }

        if (permanent) {
          const keptFiles: StoredCloudFile[] = [];
          for (const f of dbCache.cloudFiles) {
            if (f.ownerLower === user.usernameLower && f.folderId && toRemoveIds.has(f.folderId)) {
              deleteCloudBlob(f.storageKey);
            } else {
              keptFiles.push(f);
            }
          }
          dbCache.cloudFiles = keptFiles;
          dbCache.cloudFolders = dbCache.cloudFolders.filter(
            (f) => !(f.ownerLower === user.usernameLower && toRemoveIds.has(f.id))
          );
        } else {
          const nowIso = new Date().toISOString();
          for (const fld of dbCache.cloudFolders) {
            if (fld.ownerLower === user.usernameLower && toRemoveIds.has(fld.id)) {
              fld.trashed = true;
              fld.trashedAt = nowIso;
              fld.updatedAt = nowIso;
            }
          }
          for (const f of dbCache.cloudFiles) {
            if (f.ownerLower === user.usernameLower && f.folderId && toRemoveIds.has(f.folderId)) {
              f.trashed = true;
              f.trashedAt = nowIso;
              f.updatedAt = nowIso;
            }
          }
        }
        await saveDb();
        sendJson(res, 200, { ok: true, quota: computeUserQuotaInfo(user) });
        return;
      }
    }

    if (method === 'POST' && pathname === '/api/storage/files/create-text') {
      const user = getAuthenticatedUser(req, true);
      if (!user) {
        sendJson(res, 401, { error: 'Sign in required.' });
        return;
      }
      if (!checkRateLimit(res, 'cloud-create', `u:${user.id}`, 30, 5 * 60 * 1000)) {
        return;
      }
      if (dbCache.siteSettings.readOnlyMode && !isStaff(user)) {
        sendJson(res, 403, { error: 'Site is currently in read-only mode.' });
        return;
      }
      const userFiles = dbCache.cloudFiles.filter((f) => f.ownerLower === user.usernameLower);
      if (userFiles.length >= CLOUD_MAX_FILES_PER_USER) {
        sendJson(res, 400, { error: `File limit reached (${CLOUD_MAX_FILES_PER_USER}).` });
        return;
      }

      const body = await readJsonBody(req);
      const name = sanitizeCloudFileName(body.name);
      if (!name) {
        sendJson(res, 400, { error: 'File name is required.' });
        return;
      }
      const content = typeof body.content === 'string' ? body.content : '';
      const buf = Buffer.from(content, 'utf8');
      const quotaInfo = computeUserQuotaInfo(user);
      if (buf.length > quotaInfo.remainingBytes) {
        sendJson(res, 413, {
          error: `Not enough storage space. Remaining: ${(quotaInfo.remainingBytes / CLOUD_BYTES_PER_MB).toFixed(2)} MB.`,
        });
        return;
      }

      if (!isStaff(user) && findBlockedKeyword(`${name}\n${content.slice(0, 8000)}`)) {
        sendJson(res, 400, { error: 'Content contains blocked keywords.' });
        return;
      }

      const folderId =
        typeof body.folderId === 'string' && body.folderId.trim() ? body.folderId.trim() : null;
      if (
        folderId &&
        !dbCache.cloudFolders.some(
          (f) => f.id === folderId && f.ownerLower === user.usernameLower && !f.trashed
        )
      ) {
        sendJson(res, 404, { error: 'Selected folder not found.' });
        return;
      }

      const rawVis = typeof body.visibility === 'string' ? body.visibility : 'private';
      const visibility: CloudFileVisibility = ALLOWED_VISIBILITIES.has(rawVis as CloudFileVisibility)
        ? (rawVis as CloudFileVisibility)
        : 'private';
      const rawExp =
        typeof body.expirationOption === 'string' &&
        ALLOWED_EXPIRATIONS.has(body.expirationOption as ExpirationOption)
          ? (body.expirationOption as ExpirationOption)
          : 'never';
      const exp = resolveExpiration(rawExp);

      let pwdSalt: string | undefined;
      let pwdHash: string | undefined;
      if (typeof body.password === 'string' && body.password.length > 0) {
        if (body.password.length > 128) {
          sendJson(res, 400, { error: 'Password must be 128 characters or fewer.' });
          return;
        }
        const hashed = hashPassword(body.password);
        pwdSalt = hashed.salt;
        pwdHash = hashed.hash;
      }

      const inferred = inferCloudMimeAndCategory(
        name,
        typeof body.mimeType === 'string' ? body.mimeType : 'text/plain'
      );
      const { storageKey, sha256, sizeBytes } = await writeBlobWithHash(buf);
      const now = new Date().toISOString();

      const file: StoredCloudFile = {
        id: `cf_${crypto.randomBytes(6).toString('hex')}`,
        name,
        mimeType: inferred.mimeType,
        category: inferred.category,
        sizeBytes,
        sha256,
        storageKey,
        folderId,
        owner: user.username,
        ownerLower: user.usernameLower,
        ownerRank: user.rank !== 'Member' ? user.rank : undefined,
        visibility,
        passwordSalt: pwdSalt,
        passwordHash: pwdHash,
        expirationOption: exp.expirationOption,
        expiresAt: exp.expiresAt,
        burnAfterDownload: exp.burnAfterReading,
        starred: false,
        trashed: false,
        tags: normalizeTags(body.tags),
        notes: typeof body.notes === 'string' ? body.notes.trim().slice(0, 600) : '',
        downloads: 0,
        views: 0,
        createdAt: now,
        updatedAt: now,
      };

      if (!isStaff(user) && visibility !== 'private' && !pwdHash) {
        const flags = detectAutoModFlags(file.name, content.slice(0, 12000), dbCache.botSettings);
        if (flags.length > 0) {
          file.visibility = 'private';
          file.quarantined = true;
          file.quarantinedAt = now;
          file.quarantinedReason = flags.join(' · ').slice(0, 120);
          addBotLog('AutoMod', `Auto-quarantined cloud file (${flags[0]})`, `${file.name} (${file.id})`);
        }
      }

      dbCache.cloudFiles.unshift(file);
      await saveDb();
      sendJson(res, 201, {
        file: toPublicCloudFile(file, user, true),
        quota: computeUserQuotaInfo(user),
      });
      return;
    }

    if (method === 'POST' && pathname === '/api/storage/uploads/init') {
      const user = getAuthenticatedUser(req, true);
      if (!user) {
        sendJson(res, 401, { error: 'Sign in required to upload files.' });
        return;
      }
      if (!checkRateLimit(res, 'cloud-upload-init', `u:${user.id}`, 40, 5 * 60 * 1000)) {
        return;
      }
      if (dbCache.siteSettings.readOnlyMode && !isStaff(user)) {
        sendJson(res, 403, { error: 'Site is currently in read-only mode.' });
        return;
      }
      const userFiles = dbCache.cloudFiles.filter((f) => f.ownerLower === user.usernameLower);
      if (userFiles.length >= CLOUD_MAX_FILES_PER_USER) {
        sendJson(res, 400, { error: `File limit reached (${CLOUD_MAX_FILES_PER_USER}).` });
        return;
      }

      const body = await readJsonBody(req);
      const name = sanitizeCloudFileName(body.name);
      if (!name) {
        sendJson(res, 400, { error: 'Valid file name is required.' });
        return;
      }
      const sizeBytes = Number(body.sizeBytes);
      if (!Number.isFinite(sizeBytes) || sizeBytes < 0 || sizeBytes > 102400 * CLOUD_BYTES_PER_MB) {
        sendJson(res, 400, { error: 'Invalid file size.' });
        return;
      }
      const quotaInfo = computeUserQuotaInfo(user);
      let pendingBytes = 0;
      for (const up of activeCloudUploads.values()) {
        if (up.ownerLower === user.usernameLower) pendingBytes += up.sizeBytes;
      }
      if (sizeBytes + pendingBytes > quotaInfo.remainingBytes) {
        sendJson(res, 413, {
          error: `Insufficient cloud storage space (${(quotaInfo.remainingBytes / CLOUD_BYTES_PER_MB).toFixed(2)} MB available of ${(quotaInfo.quotaBytes / CLOUD_BYTES_PER_MB).toFixed(0)} MB limit).`,
        });
        return;
      }

      if (!isStaff(user) && findBlockedKeyword(name)) {
        sendJson(res, 400, { error: 'Filename contains a blocked keyword.' });
        return;
      }

      const folderId =
        typeof body.folderId === 'string' && body.folderId.trim() ? body.folderId.trim() : null;
      if (
        folderId &&
        !dbCache.cloudFolders.some(
          (f) => f.id === folderId && f.ownerLower === user.usernameLower && !f.trashed
        )
      ) {
        sendJson(res, 404, { error: 'Target folder not found.' });
        return;
      }

      const rawVis = typeof body.visibility === 'string' ? body.visibility : 'private';
      const visibility: CloudFileVisibility = ALLOWED_VISIBILITIES.has(rawVis as CloudFileVisibility)
        ? (rawVis as CloudFileVisibility)
        : 'private';
      const rawExp =
        typeof body.expirationOption === 'string' &&
        ALLOWED_EXPIRATIONS.has(body.expirationOption as ExpirationOption)
          ? (body.expirationOption as ExpirationOption)
          : 'never';

      let passwordSalt: string | undefined;
      let passwordHash: string | undefined;
      if (typeof body.password === 'string' && body.password.length > 0) {
        if (body.password.length > 128) {
          sendJson(res, 400, { error: 'Password must be 128 characters or fewer.' });
          return;
        }
        const hashed = hashPassword(body.password);
        passwordSalt = hashed.salt;
        passwordHash = hashed.hash;
      }

      const totalChunks = sizeBytes === 0 ? 0 : Math.ceil(sizeBytes / CLOUD_CHUNK_SIZE);
      const uploadId = `up_${crypto.randomBytes(12).toString('hex')}`;
      const uploadDir = resolveUploadChunkDir(uploadId);
      await fsp.mkdir(uploadDir, { recursive: true });

      const inferred = inferCloudMimeAndCategory(
        name,
        typeof body.mimeType === 'string' ? body.mimeType : ''
      );

      const pendingUpload: PendingCloudUpload = {
        uploadId,
        owner: user.username,
        ownerLower: user.usernameLower,
        ownerRank: user.rank !== 'Member' ? user.rank : undefined,
        name,
        mimeType: inferred.mimeType,
        sizeBytes,
        chunkSize: CLOUD_CHUNK_SIZE,
        totalChunks,
        receivedChunks: new Set<number>(),
        folderId,
        visibility,
        expirationOption: rawExp,
        passwordSalt,
        passwordHash,
        tags: normalizeTags(body.tags),
        notes: typeof body.notes === 'string' ? body.notes.trim().slice(0, 600) : '',
        createdAtMs: Date.now(),
      };
      activeCloudUploads.set(uploadId, pendingUpload);
      await saveUploadMetaKv(pendingUpload);

      sendJson(res, 200, {
        uploadId,
        chunkSize: CLOUD_CHUNK_SIZE,
        totalChunks,
      });
      return;
    }

    const cloudChunkMatch = pathname.match(/^\/api\/storage\/uploads\/([^/]+)\/chunk\/(\d+)$/);
    if (method === 'PUT' && cloudChunkMatch) {
      const user = getAuthenticatedUser(req, true);
      if (!user) {
        sendJson(res, 401, { error: 'Sign in required.' });
        return;
      }
      const uploadId = decodeURIComponent(cloudChunkMatch[1]);
      const chunkIndex = Number(cloudChunkMatch[2]);
      const pending = await getUploadSession(uploadId);
      if (!pending || pending.ownerLower !== user.usernameLower) {
        sendJson(res, 404, { error: 'Upload session not found or expired.' });
        return;
      }
      if (!Number.isInteger(chunkIndex) || chunkIndex < 0 || chunkIndex >= pending.totalChunks) {
        sendJson(res, 400, { error: 'Invalid chunk index.' });
        return;
      }
      const buf = await readRawBodyBuffer(req, CLOUD_CHUNK_SIZE + 64 * 1024);
      const expectedLen =
        chunkIndex === pending.totalChunks - 1
          ? pending.sizeBytes - chunkIndex * pending.chunkSize
          : pending.chunkSize;
      if (buf.length !== expectedLen) {
        sendJson(res, 400, { error: 'Chunk byte length mismatch.' });
        return;
      }
      await saveUploadChunk(uploadId, chunkIndex, buf);
      pending.receivedChunks.add(chunkIndex);
      await saveUploadMetaKv(pending);
      sendJson(res, 200, { ok: true, receivedBytes: buf.length, index: chunkIndex });
      return;
    }

    const cloudUploadCompleteMatch = pathname.match(/^\/api\/storage\/uploads\/([^/]+)\/complete$/);
    if (method === 'POST' && cloudUploadCompleteMatch) {
      const user = getAuthenticatedUser(req, true);
      if (!user) {
        sendJson(res, 401, { error: 'Sign in required.' });
        return;
      }
      const uploadId = decodeURIComponent(cloudUploadCompleteMatch[1]);
      const pending = await getUploadSession(uploadId);
      if (!pending || pending.ownerLower !== user.usernameLower) {
        sendJson(res, 404, { error: 'Upload session not found or expired.' });
        return;
      }
      if (pending.receivedChunks.size !== pending.totalChunks) {
        sendJson(res, 400, { error: 'Upload is incomplete — missing one or more chunks.' });
        return;
      }

      const quotaInfo = computeUserQuotaInfo(user);
      if (pending.sizeBytes > quotaInfo.remainingBytes) {
        activeCloudUploads.delete(uploadId);
        cleanupUploadDirSafe(uploadId, pending.totalChunks);
        sendJson(res, 413, { error: 'Insufficient storage quota remaining.' });
        return;
      }

      const storageKey = `blob_${crypto.randomBytes(12).toString('hex')}`;
      const partBuffers: Buffer[] = [];
      let assembledSize = 0;
      for (let i = 0; i < pending.totalChunks; i++) {
        const chunkBuf = await readUploadChunk(uploadId, i);
        if (!chunkBuf) {
          activeCloudUploads.delete(uploadId);
          cleanupUploadDirSafe(uploadId, pending.totalChunks);
          sendJson(res, 400, { error: `Chunk ${i + 1} could not be read — please retry upload.` });
          return;
        }
        assembledSize += chunkBuf.length;
        partBuffers.push(chunkBuf);
      }

      activeCloudUploads.delete(uploadId);
      cleanupUploadDirSafe(uploadId, pending.totalChunks);

      if (assembledSize !== pending.sizeBytes) {
        sendJson(res, 400, { error: 'Assembled file size mismatch.' });
        return;
      }

      const assembledBuffer = Buffer.concat(partBuffers);
      const sha256 = crypto.createHash('sha256').update(assembledBuffer).digest('hex');
      await persistCloudBlob(storageKey, assembledBuffer);

      const inferred = inferCloudMimeAndCategory(pending.name, pending.mimeType);
      const exp = resolveExpiration(pending.expirationOption);
      const now = new Date().toISOString();

      const file: StoredCloudFile = {
        id: `cf_${crypto.randomBytes(6).toString('hex')}`,
        name: pending.name,
        mimeType: inferred.mimeType,
        category: inferred.category,
        sizeBytes: assembledSize,
        sha256,
        storageKey,
        folderId: pending.folderId,
        owner: user.username,
        ownerLower: user.usernameLower,
        ownerRank: user.rank !== 'Member' ? user.rank : undefined,
        visibility: pending.visibility,
        passwordSalt: pending.passwordSalt,
        passwordHash: pending.passwordHash,
        expirationOption: exp.expirationOption,
        expiresAt: exp.expiresAt,
        burnAfterDownload: exp.burnAfterReading,
        starred: false,
        trashed: false,
        tags: pending.tags,
        notes: pending.notes,
        downloads: 0,
        views: 0,
        createdAt: now,
        updatedAt: now,
      };

      if (
        !isStaff(user) &&
        file.visibility !== 'private' &&
        !file.passwordHash &&
        inferred.isTextEditable &&
        assembledSize <= 256 * 1024
      ) {
        const sampleText = assembledBuffer.toString('utf8');
        const flags = detectAutoModFlags(file.name, sampleText.slice(0, 12000), dbCache.botSettings);
        if (flags.length > 0) {
          file.visibility = 'private';
          file.quarantined = true;
          file.quarantinedAt = now;
          file.quarantinedReason = flags.join(' · ').slice(0, 120);
          addBotLog('AutoMod', `Auto-quarantined cloud file (${flags[0]})`, `${file.name} (${file.id})`);
        }
      }

      dbCache.cloudFiles.unshift(file);
      await saveDb();
      sendJson(res, 201, {
        file: toPublicCloudFile(file, user, true),
        quota: computeUserQuotaInfo(user),
      });
      return;
    }

    const cloudUploadCancelMatch = pathname.match(/^\/api\/storage\/uploads\/([^/]+)$/);
    if (method === 'DELETE' && cloudUploadCancelMatch) {
      const user = getAuthenticatedUser(req, true);
      if (!user) {
        sendJson(res, 401, { error: 'Sign in required.' });
        return;
      }
      const uploadId = decodeURIComponent(cloudUploadCancelMatch[1]);
      const pending = await getUploadSession(uploadId);
      if (pending && pending.ownerLower === user.usernameLower) {
        activeCloudUploads.delete(uploadId);
        cleanupUploadDirSafe(uploadId, pending.totalChunks);
      }
      sendJson(res, 200, { ok: true });
      return;
    }

    if (method === 'POST' && pathname === '/api/storage/bulk') {
      const user = getAuthenticatedUser(req, true);
      if (!user) {
        sendJson(res, 401, { error: 'Sign in required.' });
        return;
      }
      const body = await readJsonBody(req);
      const fileIds = Array.isArray(body.fileIds)
        ? body.fileIds.filter((x): x is string => typeof x === 'string')
        : [];
      const folderIds = Array.isArray(body.folderIds)
        ? body.folderIds.filter((x): x is string => typeof x === 'string')
        : [];
      const action = typeof body.action === 'string' ? body.action : '';
      const targetFolderId =
        typeof body.targetFolderId === 'string' && body.targetFolderId.trim()
          ? body.targetFolderId.trim()
          : null;

      if (action === 'move' && targetFolderId) {
        const dest = dbCache.cloudFolders.find(
          (f) => f.id === targetFolderId && f.ownerLower === user.usernameLower && !f.trashed
        );
        if (!dest) {
          sendJson(res, 404, { error: 'Destination folder not found.' });
          return;
        }
        for (const fid of folderIds) {
          if (folderHasAncestor(targetFolderId, fid, user.usernameLower)) {
            sendJson(res, 400, { error: 'Cannot move a folder into itself or a child folder.' });
            return;
          }
        }
      }

      const fileSet = new Set(fileIds);
      const folderSet = new Set(folderIds);
      const nowIso = new Date().toISOString();
      let affectedCount = 0;

      if (action === 'delete-permanent') {
        const keptFiles: StoredCloudFile[] = [];
        for (const f of dbCache.cloudFiles) {
          if (f.ownerLower === user.usernameLower && fileSet.has(f.id)) {
            deleteCloudBlob(f.storageKey);
            affectedCount += 1;
          } else {
            keptFiles.push(f);
          }
        }
        dbCache.cloudFiles = keptFiles;
        const keptFolders: StoredCloudFolder[] = [];
        for (const fld of dbCache.cloudFolders) {
          if (fld.ownerLower === user.usernameLower && folderSet.has(fld.id)) {
            affectedCount += 1;
          } else {
            keptFolders.push(fld);
          }
        }
        dbCache.cloudFolders = keptFolders;
        // Orphan any files left inside deleted folders to root or trash
        for (const f of dbCache.cloudFiles) {
          if (f.ownerLower === user.usernameLower && f.folderId && folderSet.has(f.folderId)) {
            f.folderId = null;
          }
        }
      } else {
        for (const f of dbCache.cloudFiles) {
          if (f.ownerLower !== user.usernameLower || !fileSet.has(f.id)) continue;
          if (action === 'move') f.folderId = targetFolderId;
          else if (action === 'trash') {
            f.trashed = true;
            f.trashedAt = nowIso;
          } else if (action === 'restore') {
            f.trashed = false;
            f.trashedAt = undefined;
          } else if (action === 'star') f.starred = true;
          else if (action === 'unstar') f.starred = false;
          else if (action === 'visibility-private') f.visibility = 'private';
          else if (action === 'visibility-unlisted') {
            if (!f.quarantined) f.visibility = 'unlisted';
          } else if (action === 'visibility-public') {
            if (!f.quarantined) f.visibility = 'public';
          }
          f.updatedAt = nowIso;
          affectedCount += 1;
        }
        for (const fld of dbCache.cloudFolders) {
          if (fld.ownerLower !== user.usernameLower || !folderSet.has(fld.id)) continue;
          if (action === 'move') fld.parentId = targetFolderId;
          else if (action === 'trash') {
            fld.trashed = true;
            fld.trashedAt = nowIso;
          } else if (action === 'restore') {
            fld.trashed = false;
            fld.trashedAt = undefined;
          } else if (action === 'star') fld.starred = true;
          else if (action === 'unstar') fld.starred = false;
          fld.updatedAt = nowIso;
          affectedCount += 1;
        }
      }

      await saveDb();
      sendJson(res, 200, { ok: true, affectedCount, quota: computeUserQuotaInfo(user) });
      return;
    }

    if (method === 'POST' && pathname === '/api/storage/empty-trash') {
      const user = getAuthenticatedUser(req, true);
      if (!user) {
        sendJson(res, 401, { error: 'Sign in required.' });
        return;
      }
      let removedFiles = 0;
      let reclaimedBytes = 0;
      const keptFiles: StoredCloudFile[] = [];
      for (const f of dbCache.cloudFiles) {
        if (f.ownerLower === user.usernameLower && f.trashed) {
          deleteCloudBlob(f.storageKey);
          removedFiles += 1;
          reclaimedBytes += Math.max(0, f.sizeBytes);
        } else {
          keptFiles.push(f);
        }
      }
      dbCache.cloudFiles = keptFiles;
      dbCache.cloudFolders = dbCache.cloudFolders.filter(
        (fld) => !(fld.ownerLower === user.usernameLower && fld.trashed)
      );
      await saveDb();
      sendJson(res, 200, {
        ok: true,
        removedFiles,
        reclaimedBytes,
        quota: computeUserQuotaInfo(user),
      });
      return;
    }

    const cloudUnlockMatch = pathname.match(/^\/api\/storage\/files\/([^/]+)\/unlock$/);
    if (method === 'POST' && cloudUnlockMatch) {
      if (!checkRateLimit(res, 'cloud-unlock', getClientIp(req), 20, 5 * 60 * 1000)) {
        return;
      }
      const fileId = decodeURIComponent(cloudUnlockMatch[1]);
      const viewer = getAuthenticatedUser(req, false);
      const file = dbCache.cloudFiles.find((f) => f.id === fileId);
      if (!file || file.trashed) {
        sendJson(res, 404, { error: 'File not found.' });
        return;
      }
      const isOwnerOrStaffUser = Boolean(
        viewer && (file.ownerLower === viewer.usernameLower || STAFF_RANKS.has(viewer.rank))
      );
      if (file.visibility === 'private' && !isOwnerOrStaffUser) {
        sendJson(res, 403, { error: 'This file is private.' });
        return;
      }
      const { password } = await readJsonBody(req);
      if (typeof password !== 'string' || !password) {
        sendJson(res, 400, { error: 'Password is required.' });
        return;
      }
      if (file.passwordHash && file.passwordSalt) {
        if (!verifyPassword(password, file.passwordSalt, file.passwordHash)) {
          sendJson(res, 403, { error: 'Incorrect file password.' });
          return;
        }
      }
      sendJson(res, 200, {
        file: toPublicCloudFile(file, viewer, true),
        dlToken: createCloudDownloadToken(file, isOwnerOrStaffUser ? 'o' : 's'),
      });
      return;
    }

    const cloudTextMatch = pathname.match(/^\/api\/storage\/files\/([^/]+)\/text$/);
    if (method === 'GET' && cloudTextMatch) {
      const fileId = decodeURIComponent(cloudTextMatch[1]);
      const viewer = getAuthenticatedUser(req, false);
      const file = dbCache.cloudFiles.find((f) => f.id === fileId);
      if (!file) {
        sendJson(res, 404, { error: 'File not found.' });
        return;
      }
      const parsedUrl = new URL(req.originalUrl || req.url || '', 'http://localhost');
      const dlToken = parsedUrl.searchParams.get('dlToken') || '';
      const tokenGrant = verifyCloudDownloadToken(file, dlToken);
      const isOwnerOrStaffUser = Boolean(
        viewer && (file.ownerLower === viewer.usernameLower || STAFF_RANKS.has(viewer.rank))
      );
      if ((file.trashed || file.visibility === 'private') && !isOwnerOrStaffUser && tokenGrant !== 'o') {
        sendJson(res, 403, { error: 'This file is private.' });
        return;
      }
      const hasPassword = Boolean(file.passwordHash && file.passwordSalt);
      if (hasPassword && !isOwnerOrStaffUser && !tokenGrant) {
        sendJson(res, 403, { error: 'Password unlock required.' });
        return;
      }
      const inferred = inferCloudMimeAndCategory(file.name, file.mimeType);
      if (!inferred.isTextEditable) {
        sendJson(res, 400, { error: 'Binary file is not text-editable.' });
        return;
      }
      const blobInfo = await ensureCloudBlobOnDisk(file.storageKey, file.sizeBytes);
      if (!blobInfo) {
        sendJson(res, 404, { error: 'Stored file data is missing. Please re-upload this file.' });
        return;
      }
      const MAX_PREVIEW_BYTES = 300 * 1024;
      const fh = await fsp.open(blobInfo.blobPath, 'r');
      try {
        const readLen = Math.min(blobInfo.stat.size, MAX_PREVIEW_BYTES);
        const buf = Buffer.alloc(readLen);
        if (readLen > 0) {
          await fh.read(buf, 0, readLen, 0);
        }
        sendJson(res, 200, {
          content: buf.toString('utf8'),
          truncated: blobInfo.stat.size > MAX_PREVIEW_BYTES,
        });
      } finally {
        await fh.close();
      }
      return;
    }

    const cloudDownloadMatch = pathname.match(/^\/api\/storage\/files\/([^/]+)\/download$/);
    if (method === 'GET' && cloudDownloadMatch) {
      const fileId = decodeURIComponent(cloudDownloadMatch[1]);
      const viewer = getAuthenticatedUser(req, false);
      const file = dbCache.cloudFiles.find((f) => f.id === fileId);
      if (!file) {
        sendJson(res, 404, { error: 'File not found.' });
        return;
      }
      const parsedUrl = new URL(req.originalUrl || req.url || '', 'http://localhost');
      const mode = parsedUrl.searchParams.get('mode') === 'inline' ? 'inline' : 'attachment';
      const dlToken = parsedUrl.searchParams.get('dlToken') || '';
      const tokenGrant = verifyCloudDownloadToken(file, dlToken);
      const isOwnerOrStaffUser = Boolean(
        viewer && (file.ownerLower === viewer.usernameLower || STAFF_RANKS.has(viewer.rank))
      );
      if ((file.trashed || file.visibility === 'private') && !isOwnerOrStaffUser && tokenGrant !== 'o') {
        sendJson(res, 403, { error: 'This file is private.' });
        return;
      }
      const hasPassword = Boolean(file.passwordHash && file.passwordSalt);
      if (hasPassword && !isOwnerOrStaffUser && !tokenGrant) {
        sendJson(res, 403, { error: 'Password unlock required.' });
        return;
      }

      const blobInfo = await ensureCloudBlobOnDisk(file.storageKey, file.sizeBytes);
      if (!blobInfo) {
        sendJson(res, 404, { error: 'Stored file data is missing. Please re-upload this file.' });
        return;
      }
      const { blobPath, stat } = blobInfo;

      const { contentType, disposition } = getSafeDownloadMimeAndDisposition(file, mode);
      res.statusCode = 200;
      res.setHeader('Content-Type', contentType);
      res.setHeader('Content-Length', String(stat.size));
      res.setHeader('Content-Disposition', disposition);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Content-Security-Policy', 'sandbox');
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0');

      const nowIso = new Date().toISOString();
      if (mode === 'attachment') {
        file.downloads = (file.downloads || 0) + 1;
        file.lastAccessedAt = nowIso;
      } else {
        file.views = (file.views || 0) + 1;
        file.lastAccessedAt = nowIso;
      }

      const stream = fs.createReadStream(blobPath);
      const shouldBurn =
        mode === 'attachment' &&
        file.burnAfterDownload &&
        (!viewer || viewer.usernameLower !== file.ownerLower);

      if (shouldBurn) {
        file.burned = true;
        dbCache.cloudFiles = dbCache.cloudFiles.filter((f) => f.id !== file.id);
        stream.on('close', () => {
          deleteCloudBlob(file.storageKey);
        });
      }
      await saveDb().catch(() => {});
      stream.pipe(res);
      return;
    }

    const cloudDuplicateMatch = pathname.match(/^\/api\/storage\/files\/([^/]+)\/duplicate$/);
    if (method === 'POST' && cloudDuplicateMatch) {
      const user = getAuthenticatedUser(req, true);
      if (!user) {
        sendJson(res, 401, { error: 'Sign in required.' });
        return;
      }
      const fileId = decodeURIComponent(cloudDuplicateMatch[1]);
      const source = dbCache.cloudFiles.find(
        (f) => f.id === fileId && f.ownerLower === user.usernameLower
      );
      if (!source) {
        sendJson(res, 404, { error: 'File not found.' });
        return;
      }
      const quotaInfo = computeUserQuotaInfo(user);
      if (source.sizeBytes > quotaInfo.remainingBytes) {
        sendJson(res, 413, { error: 'Not enough remaining cloud storage to duplicate this file.' });
        return;
      }
      const blobInfo = await ensureCloudBlobOnDisk(source.storageKey, source.sizeBytes);
      if (!blobInfo) {
        sendJson(res, 404, { error: 'Stored file data is missing. Please re-upload this file.' });
        return;
      }
      const rawCopyBuf = await fsp.readFile(blobInfo.blobPath);
      const newStorageKey = `blob_${crypto.randomBytes(12).toString('hex')}`;
      await persistCloudBlob(newStorageKey, rawCopyBuf);

      const ext = path.extname(source.name);
      const base = ext ? source.name.slice(0, -ext.length) : source.name;
      const copyName = `${base.slice(0, 110)} (Copy)${ext}`.slice(0, 140);
      const now = new Date().toISOString();
      const dup: StoredCloudFile = {
        ...source,
        id: `cf_${crypto.randomBytes(6).toString('hex')}`,
        name: copyName,
        storageKey: newStorageKey,
        visibility: 'private',
        downloads: 0,
        views: 0,
        trashed: false,
        trashedAt: undefined,
        createdAt: now,
        updatedAt: now,
        lastAccessedAt: undefined,
      };
      dbCache.cloudFiles.unshift(dup);
      await saveDb();
      sendJson(res, 201, {
        file: toPublicCloudFile(dup, user, true),
        quota: computeUserQuotaInfo(user),
      });
      return;
    }

    const cloudToPasteMatch = pathname.match(/^\/api\/storage\/files\/([^/]+)\/to-paste$/);
    if (method === 'POST' && cloudToPasteMatch) {
      const user = getAuthenticatedUser(req, true);
      if (!user) {
        sendJson(res, 401, { error: 'Sign in required.' });
        return;
      }
      const fileId = decodeURIComponent(cloudToPasteMatch[1]);
      const file = dbCache.cloudFiles.find(
        (f) => f.id === fileId && f.ownerLower === user.usernameLower
      );
      if (!file) {
        sendJson(res, 404, { error: 'File not found.' });
        return;
      }
      const inferred = inferCloudMimeAndCategory(file.name, file.mimeType);
      if (!inferred.isTextEditable) {
        sendJson(res, 400, { error: 'Only text and code files can be published as a paste.' });
        return;
      }
      const maxLen = getEffectiveMaxPasteLength();
      const blobInfo = await ensureCloudBlobOnDisk(file.storageKey, file.sizeBytes);
      if (!blobInfo) {
        sendJson(res, 404, { error: 'Stored file data is missing. Please re-upload this file.' });
        return;
      }
      const rawBuf = await fsp.readFile(blobInfo.blobPath);
      const content = rawBuf.toString('utf8').slice(0, maxLen);
      if (!content.trim()) {
        sendJson(res, 400, { error: 'File has no text content to export as a paste.' });
        return;
      }
      if (!isStaff(user) && findBlockedKeyword(`${file.name}\n${content}`)) {
        sendJson(res, 400, { error: 'File contains blocked content.' });
        return;
      }

      const body = await readJsonBody(req);
      const rawVis = typeof body.visibility === 'string' ? body.visibility : 'unlisted';
      const pasteVis: PasteVisibility = ALLOWED_VISIBILITIES.has(rawVis as PasteVisibility)
        ? (rawVis as PasteVisibility)
        : 'unlisted';

      const ext = path.extname(file.name).toLowerCase();
      let mimeType = 'text/plain';
      if (ext === '.py') mimeType = 'text/x-python';
      else if (ext === '.js' || ext === '.ts' || ext === '.jsx' || ext === '.tsx') mimeType = 'application/javascript';
      else if (ext === '.sh' || ext === '.bash') mimeType = 'text/x-shellscript';
      else if (ext === '.json') mimeType = 'application/json';
      else if (ext === '.html' || ext === '.htm') mimeType = 'text/html';
      else if ((ext === '.md' || ext === '.markdown') && MARKDOWN_RANKS.has(user.rank)) mimeType = 'text/markdown';

      const now = new Date();
      const newPaste: StoredPaste = {
        id: crypto.randomBytes(5).toString('hex'),
        title: file.name.slice(0, 120),
        content,
        commentsCount: 0,
        views: 0,
        author: user.username,
        authorRank: user.rank !== 'Member' ? user.rank : undefined,
        authorColor: user.customColor && HEX_COLOR_RE.test(user.customColor) ? user.customColor : undefined,
        addedDate: formatDisplayDate(now),
        createdAt: now.toISOString(),
        lastBumpedAt: now.toISOString(),
        isPinned: false,
        mimeType,
        visibility: pasteVis,
        expirationOption: 'never',
        expiresAt: null,
        burnAfterReading: false,
        tags: [...(file.tags || [])],
        upvotes: [],
        comments: [],
      };
      dbCache.pastes.unshift(newPaste);
      if (!isStaff(user) && pasteVis !== 'private') {
        runAutoModOnPaste(newPaste, false);
      }
      await saveDb();
      sendJson(res, 201, { paste: toPublicPaste(newPaste, user, true) });
      return;
    }

    const cloudFileMatch = pathname.match(/^\/api\/storage\/files\/([^/]+)$/);
    if (cloudFileMatch) {
      const fileId = decodeURIComponent(cloudFileMatch[1]);
      if (method === 'GET') {
        const viewer = getAuthenticatedUser(req, false);
        const file = dbCache.cloudFiles.find((f) => f.id === fileId);
        if (!file) {
          sendJson(res, 404, { error: 'File not found.' });
          return;
        }
        const isOwnerOrStaffUser = Boolean(
          viewer && (file.ownerLower === viewer.usernameLower || STAFF_RANKS.has(viewer.rank))
        );
        if ((file.trashed || file.visibility === 'private') && !isOwnerOrStaffUser) {
          sendJson(res, 403, { error: 'This file is private.' });
          return;
        }
        const dlToken = isOwnerOrStaffUser
          ? createCloudDownloadToken(file, 'o')
          : !(file.passwordHash && file.passwordSalt)
            ? createCloudDownloadToken(file, 's')
            : undefined;
        sendJson(res, 200, {
          file: toPublicCloudFile(file, viewer, isOwnerOrStaffUser),
          dlToken,
        });
        return;
      }

      if (method === 'PATCH') {
        const user = getAuthenticatedUser(req, true);
        if (!user) {
          sendJson(res, 401, { error: 'Sign in required.' });
          return;
        }
        const file = dbCache.cloudFiles.find((f) => f.id === fileId);
        if (!file) {
          sendJson(res, 404, { error: 'File not found.' });
          return;
        }
        const isOwner = file.ownerLower === user.usernameLower;
        if (!isOwner && !isStaff(user)) {
          sendJson(res, 403, { error: 'Permission denied.' });
          return;
        }

        const body = await readJsonBody(req);
        if (body.name !== undefined) {
          const nextName = sanitizeCloudFileName(body.name);
          if (!nextName) {
            sendJson(res, 400, { error: 'Invalid file name.' });
            return;
          }
          if (!isStaff(user) && findBlockedKeyword(nextName)) {
            sendJson(res, 400, { error: 'Filename contains blocked keyword.' });
            return;
          }
          file.name = nextName;
          const inferred = inferCloudMimeAndCategory(nextName, file.mimeType);
          file.mimeType = inferred.mimeType;
          file.category = inferred.category;
        }
        if (body.folderId !== undefined) {
          const nextFolderId =
            typeof body.folderId === 'string' && body.folderId.trim()
              ? body.folderId.trim()
              : null;
          if (
            nextFolderId &&
            !dbCache.cloudFolders.some(
              (fld) => fld.id === nextFolderId && fld.ownerLower === file.ownerLower && !fld.trashed
            )
          ) {
            sendJson(res, 404, { error: 'Destination folder not found.' });
            return;
          }
          file.folderId = nextFolderId;
        }
        if (
          typeof body.visibility === 'string' &&
          ALLOWED_VISIBILITIES.has(body.visibility as CloudFileVisibility)
        ) {
          const nextVis = body.visibility as CloudFileVisibility;
          if (file.quarantined && nextVis !== 'private' && !isStaff(user)) {
            sendJson(res, 403, {
              error: 'This file is quarantined by AutoMod and locked to private.',
            });
            return;
          }
          file.visibility = nextVis;
          if (file.quarantined && nextVis !== 'private' && isStaff(user)) {
            file.quarantined = false;
            file.quarantinedAt = undefined;
            file.quarantinedReason = undefined;
          }
        }
        if (
          typeof body.expirationOption === 'string' &&
          ALLOWED_EXPIRATIONS.has(body.expirationOption as ExpirationOption)
        ) {
          const exp = resolveExpiration(body.expirationOption as ExpirationOption);
          file.expirationOption = exp.expirationOption;
          file.expiresAt = exp.expiresAt;
          file.burnAfterDownload = exp.burnAfterReading;
          file.burned = false;
        }
        if (body.password !== undefined) {
          if (typeof body.password !== 'string' || body.password.length > 128) {
            sendJson(res, 400, { error: 'Password must be 128 characters or fewer.' });
            return;
          }
          if (body.password === '') {
            file.passwordSalt = undefined;
            file.passwordHash = undefined;
          } else {
            const hashed = hashPassword(body.password);
            file.passwordSalt = hashed.salt;
            file.passwordHash = hashed.hash;
          }
        }
        if (typeof body.starred === 'boolean') file.starred = body.starred;
        if (typeof body.trashed === 'boolean') {
          file.trashed = body.trashed;
          file.trashedAt = body.trashed ? new Date().toISOString() : undefined;
        }
        if (body.tags !== undefined) file.tags = normalizeTags(body.tags);
        if (typeof body.notes === 'string') file.notes = body.notes.trim().slice(0, 600);

        if (typeof body.content === 'string') {
          const inferred = inferCloudMimeAndCategory(file.name, file.mimeType);
          if (!inferred.isTextEditable) {
            sendJson(res, 400, { error: 'Binary file content cannot be edited as text.' });
            return;
          }
          if (!isStaff(user) && findBlockedKeyword(body.content.slice(0, 8000))) {
            sendJson(res, 400, { error: 'Content contains blocked keywords.' });
            return;
          }
          const nextBuf = Buffer.from(body.content, 'utf8');
          const ownerUser =
            dbCache.users.find((u) => u.usernameLower === file.ownerLower) || user;
          const quotaInfo = computeUserQuotaInfo(ownerUser);
          const availableWithSelf = quotaInfo.remainingBytes + file.sizeBytes;
          if (nextBuf.length > availableWithSelf) {
            sendJson(res, 413, { error: 'File exceeds available storage quota.' });
            return;
          }
          await persistCloudBlob(file.storageKey, nextBuf);
          file.sizeBytes = nextBuf.length;
          file.sha256 = crypto.createHash('sha256').update(nextBuf).digest('hex');
        }

        file.updatedAt = new Date().toISOString();
        await saveDb();
        const ownerUser =
          dbCache.users.find((u) => u.usernameLower === file.ownerLower) || user;
        sendJson(res, 200, {
          file: toPublicCloudFile(file, user, true),
          quota: computeUserQuotaInfo(ownerUser),
        });
        return;
      }

      if (method === 'DELETE') {
        const user = getAuthenticatedUser(req, true);
        if (!user) {
          sendJson(res, 401, { error: 'Sign in required.' });
          return;
        }
        const idx = dbCache.cloudFiles.findIndex((f) => f.id === fileId);
        if (idx === -1) {
          sendJson(res, 404, { error: 'File not found.' });
          return;
        }
        const file = dbCache.cloudFiles[idx];
        if (file.ownerLower !== user.usernameLower && !isStaff(user)) {
          sendJson(res, 403, { error: 'Permission denied.' });
          return;
        }
        const parsedUrl = new URL(req.originalUrl || req.url || '', 'http://localhost');
        const permanent = parsedUrl.searchParams.get('permanent') === 'true';

        if (permanent) {
          dbCache.cloudFiles.splice(idx, 1);
          deleteCloudBlob(file.storageKey);
        } else {
          file.trashed = true;
          file.trashedAt = new Date().toISOString();
          file.updatedAt = file.trashedAt;
        }
        await saveDb();
        sendJson(res, 200, { ok: true, quota: computeUserQuotaInfo(user) });
        return;
      }
    }

    // Admin Cloud Storage Overview & Controls
    if (method === 'GET' && pathname === '/api/admin/storage') {
      const user = getAuthenticatedUser(req, false);
      if (!user || !isStaff(user)) {
        sendJson(res, 403, { error: 'Staff access required.' });
        return;
      }
      let totalBytes = 0;
      let publicFiles = 0;
      let quarantinedFiles = 0;
      const usageMap = new Map<string, { usedBytes: number; fileCount: number }>();

      for (const cf of dbCache.cloudFiles) {
        totalBytes += Math.max(0, cf.sizeBytes);
        if (cf.visibility === 'public' && !cf.trashed) publicFiles += 1;
        if (cf.quarantined) quarantinedFiles += 1;
        const prev = usageMap.get(cf.ownerLower) || { usedBytes: 0, fileCount: 0 };
        prev.usedBytes += Math.max(0, cf.sizeBytes);
        prev.fileCount += 1;
        usageMap.set(cf.ownerLower, prev);
      }

      const userUsage = dbCache.users
        .map((u) => {
          const stats = usageMap.get(u.usernameLower) || { usedBytes: 0, fileCount: 0 };
          return {
            userId: u.id,
            username: u.username,
            rank: u.rank,
            usedBytes: stats.usedBytes,
            quotaBytes: getUserCloudQuotaBytes(u),
            fileCount: stats.fileCount,
            customQuotaMb: u.storageQuotaOverrideMb ?? null,
          };
        })
        .sort((a, b) => b.usedBytes - a.usedBytes || b.fileCount - a.fileCount);

      const recentFiles = [...dbCache.cloudFiles]
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
        .slice(0, 60)
        .map((f) => toPublicCloudFile(f, user, true));

      sendJson(res, 200, {
        totalFiles: dbCache.cloudFiles.length,
        totalFolders: dbCache.cloudFolders.length,
        totalBytes,
        publicFiles,
        quarantinedFiles,
        userUsage,
        recentFiles,
      });
      return;
    }

    const adminQuotaMatch = pathname.match(/^\/api\/admin\/users\/(\d+)\/storage-quota$/);
    if (method === 'PATCH' && adminQuotaMatch) {
      const actor = getAuthenticatedUser(req, true);
      if (!actor || !ADMIN_MANAGER_RANKS.has(actor.rank)) {
        sendJson(res, 403, { error: 'Admin or Manager access required.' });
        return;
      }
      const targetId = Number(adminQuotaMatch[1]);
      const targetUser = dbCache.users.find((u) => u.id === targetId);
      if (!targetUser) {
        sendJson(res, 404, { error: 'User not found.' });
        return;
      }
      const body = await readJsonBody(req);
      const rawMb = body.quotaMb;
      if (rawMb === null || rawMb === '') {
        targetUser.storageQuotaOverrideMb = null;
      } else {
        const num = Number(rawMb);
        if (!Number.isFinite(num) || num < 1 || num > 102400) {
          sendJson(res, 400, { error: 'Quota override must be between 1 MB and 102,400 MB (100 GB), or null for rank default.' });
          return;
        }
        targetUser.storageQuotaOverrideMb = Math.round(num);
      }
      addAuditLog(
        actor,
        'Updated storage quota',
        targetUser.username,
        targetUser.storageQuotaOverrideMb
          ? `${targetUser.storageQuotaOverrideMb} MB custom limit`
          : `Reset to ${targetUser.rank} default (${CLOUD_RANK_QUOTAS_MB[targetUser.rank]} MB)`
      );
      await saveDb();
      sendJson(res, 200, {
        ok: true,
        quotaBytes: getUserCloudQuotaBytes(targetUser),
        customQuotaMb: targetUser.storageQuotaOverrideMb ?? null,
      });
      return;
    }

    const adminCloudFileMatch = pathname.match(/^\/api\/admin\/storage\/files\/([^/]+)$/);
    if (method === 'POST' && adminCloudFileMatch) {
      const actor = getAuthenticatedUser(req, true);
      if (!actor || !isStaff(actor)) {
        sendJson(res, 403, { error: 'Staff access required.' });
        return;
      }
      const fileId = decodeURIComponent(adminCloudFileMatch[1]);
      const idx = dbCache.cloudFiles.findIndex((f) => f.id === fileId);
      if (idx === -1) {
        sendJson(res, 404, { error: 'Cloud file not found.' });
        return;
      }
      const file = dbCache.cloudFiles[idx];
      const body = await readJsonBody(req);
      const action = typeof body.action === 'string' ? body.action : '';

      if (action === 'quarantine') {
        file.visibility = 'private';
        file.quarantined = true;
        file.quarantinedAt = new Date().toISOString();
        file.quarantinedReason = 'Quarantined by staff';
        addAuditLog(actor, 'Quarantined cloud file', `${file.name} (${file.id})`, `Owner: ${file.owner}`);
      } else if (action === 'unquarantine') {
        file.quarantined = false;
        file.quarantinedAt = undefined;
        file.quarantinedReason = undefined;
        addAuditLog(actor, 'Unquarantined cloud file', `${file.name} (${file.id})`, `Owner: ${file.owner}`);
      } else if (action === 'delete') {
        dbCache.cloudFiles.splice(idx, 1);
        deleteCloudBlob(file.storageKey);
        addAuditLog(actor, 'Deleted cloud file', `${file.name} (${file.id})`, `Owner: ${file.owner}`);
      } else {
        sendJson(res, 400, { error: 'Invalid cloud moderation action.' });
        return;
      }
      await saveDb();
      sendJson(res, 200, { ok: true });
      return;
    }

    // ==================== LINK SHORTENER ROUTES ====================
    const shortRedirectMatch = pathname.match(/^\/api\/s\/([^/]+)$/);
    if (method === 'GET' && shortRedirectMatch) {
      const rawCode = decodeURIComponent(shortRedirectMatch[1]).trim();
      const link = dbCache.shortLinks.find((l) => l.codeLower === rawCode.toLowerCase());
      if (!link) {
        res.statusCode = 302;
        res.setHeader('Location', `/l/${encodeURIComponent(rawCode || 'missing')}`);
        res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0');
        res.end();
        return;
      }
      const unavailable = getShortLinkUnavailableReason(link);
      const hasPassword = Boolean(link.passwordHash && link.passwordSalt);
      if (unavailable || hasPassword) {
        res.statusCode = 302;
        res.setHeader('Location', `/l/${encodeURIComponent(link.code)}`);
        res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0');
        res.end();
        return;
      }
      link.clicks = (Number(link.clicks) || 0) + 1;
      link.lastClickedAt = new Date().toISOString();
      await saveDb().catch(() => {});
      res.statusCode = 302;
      res.setHeader('Location', link.targetUrl);
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0');
      res.setHeader('Referrer-Policy', 'no-referrer');
      res.end();
      return;
    }

    const shortResolveMatch = pathname.match(/^\/api\/shortener\/resolve\/([^/]+)$/);
    if (method === 'GET' && shortResolveMatch) {
      const rawCode = decodeURIComponent(shortResolveMatch[1]).trim();
      const link = dbCache.shortLinks.find((l) => l.codeLower === rawCode.toLowerCase());
      if (!link) {
        sendJson(res, 404, {
          status: 'not_found',
          code: rawCode,
        });
        return;
      }
      const unavailable = getShortLinkUnavailableReason(link);
      if (unavailable) {
        sendJson(res, 200, {
          status: unavailable,
          code: link.code,
          title: link.title,
          owner: link.owner,
          ownerRank: link.ownerRank,
          hasPassword: Boolean(link.passwordHash && link.passwordSalt),
          expiresAt: link.expiresAt,
          clicks: link.clicks,
          maxClicks: link.maxClicks,
        });
        return;
      }
      const hasPassword = Boolean(link.passwordHash && link.passwordSalt);
      if (hasPassword) {
        sendJson(res, 200, {
          status: 'locked',
          code: link.code,
          title: link.title,
          owner: link.owner,
          ownerRank: link.ownerRank,
          hasPassword: true,
          expiresAt: link.expiresAt,
          clicks: link.clicks,
          maxClicks: link.maxClicks,
        });
        return;
      }
      sendJson(res, 200, {
        status: 'ok',
        code: link.code,
        title: link.title,
        owner: link.owner,
        ownerRank: link.ownerRank,
        hasPassword: false,
        expiresAt: link.expiresAt,
        clicks: link.clicks,
        maxClicks: link.maxClicks,
        targetUrl: link.targetUrl,
      });
      return;
    }

    const shortUnlockMatch = pathname.match(/^\/api\/shortener\/([^/]+)\/unlock$/);
    if (method === 'POST' && shortUnlockMatch) {
      const rawCode = decodeURIComponent(shortUnlockMatch[1]).trim();
      const link = dbCache.shortLinks.find((l) => l.codeLower === rawCode.toLowerCase());
      if (!link) {
        sendJson(res, 404, { error: 'Short link not found.' });
        return;
      }
      const unavailable = getShortLinkUnavailableReason(link);
      if (unavailable) {
        sendJson(res, 410, {
          error:
            unavailable === 'expired'
              ? 'This short link has expired.'
              : unavailable === 'max_clicks'
                ? 'This short link has reached its maximum click limit.'
                : 'This short link has been disabled by its owner.',
        });
        return;
      }
      const { password } = await readJsonBody(req);
      if (link.passwordHash && link.passwordSalt) {
        if (typeof password !== 'string' || !password) {
          sendJson(res, 400, { error: 'Password is required.' });
          return;
        }
        if (!verifyPassword(password, link.passwordSalt, link.passwordHash)) {
          sendJson(res, 403, { error: 'Incorrect link password.' });
          return;
        }
      }
      link.clicks = (Number(link.clicks) || 0) + 1;
      link.lastClickedAt = new Date().toISOString();
      await saveDb();
      sendJson(res, 200, {
        targetUrl: link.targetUrl,
        clicks: link.clicks,
      });
      return;
    }

    if (method === 'GET' && pathname === '/api/shortener') {
      const user = getAuthenticatedUser(req, false);
      if (!user) {
        sendJson(res, 401, { error: 'Sign in required to manage short links.' });
        return;
      }
      const links = dbCache.shortLinks
        .filter((l) => l.ownerLower === user.usernameLower)
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
        .map(toPublicShortLink);
      sendJson(res, 200, {
        links,
        quota: getShortLinkQuotaInfo(user),
      });
      return;
    }

    if (method === 'POST' && pathname === '/api/shortener') {
      const user = getAuthenticatedUser(req, true);
      if (!user) {
        sendJson(res, 401, { error: 'Sign in required to create short links.' });
        return;
      }
      if (dbCache.siteSettings.readOnlyMode && !isStaff(user)) {
        sendJson(res, 403, { error: 'Site is currently in read-only mode.' });
        return;
      }

      const quota = getShortLinkQuotaInfo(user);
      if (quota.dailyLimit !== null && quota.usedToday >= quota.dailyLimit) {
        sendJson(res, 429, {
          error: `Daily short link limit reached (${quota.usedToday}/${quota.dailyLimit} used today). Upgrade your tier for more daily links or wait until 00:00 UTC.`,
          quota,
        });
        return;
      }

      const body = await readJsonBody(req);
      const urlCheck = validateShortTargetUrl(body.targetUrl);
      if (!urlCheck.ok) {
        sendJson(res, 400, { error: urlCheck.error });
        return;
      }

      const reqHost = typeof req.headers.host === 'string' ? req.headers.host.toLowerCase() : '';
      try {
        const parsedTarget = new URL(urlCheck.url);
        if (
          reqHost &&
          parsedTarget.host.toLowerCase() === reqHost &&
          parsedTarget.pathname.toLowerCase().startsWith('/s/')
        ) {
          sendJson(res, 400, { error: 'Cannot shorten a link that redirects back into /s/.' });
          return;
        }
      } catch {
        // ignore
      }

      const title =
        typeof body.title === 'string' ? body.title.trim().slice(0, 80) : '';

      let code = '';
      if (typeof body.customAlias === 'string' && body.customAlias.trim()) {
        const alias = body.customAlias.trim();
        if (!SHORT_LINK_ALIAS_RE.test(alias)) {
          sendJson(res, 400, {
            error: 'Custom alias must be 3-32 characters (letters, numbers, hyphens, underscores).',
          });
          return;
        }
        const aliasLower = alias.toLowerCase();
        if (SHORT_LINK_RESERVED_CODES.has(aliasLower)) {
          sendJson(res, 400, { error: 'That alias is reserved. Please pick another.' });
          return;
        }
        if (dbCache.shortLinks.some((l) => l.codeLower === aliasLower)) {
          sendJson(res, 409, { error: 'That custom alias is already taken.' });
          return;
        }
        code = alias;
      } else {
        code = generateShortLinkCode(6);
      }

      if (!isStaff(user) && findBlockedKeyword(`${urlCheck.url}\n${title}\n${code}`)) {
        sendJson(res, 400, { error: 'Link contains blocked content.' });
        return;
      }

      const rawExp =
        typeof body.expirationOption === 'string' &&
        SHORT_LINK_EXPIRATIONS.has(body.expirationOption as ShortLinkExpirationOption)
          ? (body.expirationOption as ShortLinkExpirationOption)
          : 'never';
      const resolvedExp = resolveExpiration(rawExp);

      let maxClicks: number | null = null;
      if (body.maxClicks !== undefined && body.maxClicks !== null && body.maxClicks !== '') {
        const parsedMax = Number(body.maxClicks);
        if (!Number.isFinite(parsedMax) || parsedMax < 1 || parsedMax > 1000000) {
          sendJson(res, 400, { error: 'Max clicks must be between 1 and 1,000,000.' });
          return;
        }
        maxClicks = Math.round(parsedMax);
      }

      let passwordSalt: string | undefined;
      let passwordHash: string | undefined;
      if (typeof body.password === 'string' && body.password.length > 0) {
        if (body.password.length > 128) {
          sendJson(res, 400, { error: 'Password must be 128 characters or fewer.' });
          return;
        }
        const hashed = hashPassword(body.password);
        passwordSalt = hashed.salt;
        passwordHash = hashed.hash;
      }

      const nowIso = new Date().toISOString();
      const createdLink: StoredShortLink = {
        id: `lnk_${crypto.randomBytes(6).toString('hex')}`,
        code,
        codeLower: code.toLowerCase(),
        targetUrl: urlCheck.url,
        title,
        owner: user.username,
        ownerLower: user.usernameLower,
        ownerRank: user.rank !== 'Member' ? user.rank : undefined,
        clicks: 0,
        maxClicks,
        expirationOption: rawExp,
        expiresAt: resolvedExp.expiresAt,
        passwordSalt,
        passwordHash,
        isActive: true,
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      dbCache.shortLinks.unshift(createdLink);
      incrementShortLinkDailyUsage(user.usernameLower);
      await saveDb();

      sendJson(res, 201, {
        link: toPublicShortLink(createdLink),
        quota: getShortLinkQuotaInfo(user),
      });
      return;
    }

    const shortLinkMatch = pathname.match(/^\/api\/shortener\/([^/]+)$/);
    if (shortLinkMatch) {
      const linkId = decodeURIComponent(shortLinkMatch[1]);
      if (method === 'PATCH') {
        const user = getAuthenticatedUser(req, true);
        if (!user) {
          sendJson(res, 401, { error: 'Sign in required.' });
          return;
        }
        const link = dbCache.shortLinks.find((l) => l.id === linkId);
        if (!link) {
          sendJson(res, 404, { error: 'Short link not found.' });
          return;
        }
        if (link.ownerLower !== user.usernameLower && !isStaff(user)) {
          sendJson(res, 403, { error: 'Permission denied.' });
          return;
        }

        const body = await readJsonBody(req);
        if (body.targetUrl !== undefined) {
          const urlCheck = validateShortTargetUrl(body.targetUrl);
          if (!urlCheck.ok) {
            sendJson(res, 400, { error: urlCheck.error });
            return;
          }
          if (!isStaff(user) && findBlockedKeyword(urlCheck.url)) {
            sendJson(res, 400, { error: 'Destination URL contains blocked content.' });
            return;
          }
          link.targetUrl = urlCheck.url;
        }
        if (typeof body.title === 'string') {
          const nextTitle = body.title.trim().slice(0, 80);
          if (!isStaff(user) && nextTitle && findBlockedKeyword(nextTitle)) {
            sendJson(res, 400, { error: 'Title contains blocked content.' });
            return;
          }
          link.title = nextTitle;
        }
        if (typeof body.isActive === 'boolean') {
          link.isActive = body.isActive;
        }
        if (
          typeof body.expirationOption === 'string' &&
          SHORT_LINK_EXPIRATIONS.has(body.expirationOption as ShortLinkExpirationOption)
        ) {
          const nextExp = body.expirationOption as ShortLinkExpirationOption;
          const resolvedExp = resolveExpiration(nextExp);
          link.expirationOption = nextExp;
          link.expiresAt = resolvedExp.expiresAt;
        }
        if (body.maxClicks !== undefined) {
          if (body.maxClicks === null || body.maxClicks === '') {
            link.maxClicks = null;
          } else {
            const parsedMax = Number(body.maxClicks);
            if (!Number.isFinite(parsedMax) || parsedMax < 1 || parsedMax > 1000000) {
              sendJson(res, 400, { error: 'Max clicks must be between 1 and 1,000,000.' });
              return;
            }
            link.maxClicks = Math.round(parsedMax);
          }
        }
        if (body.password !== undefined) {
          if (typeof body.password !== 'string' || body.password.length > 128) {
            sendJson(res, 400, { error: 'Password must be 128 characters or fewer.' });
            return;
          }
          if (body.password === '') {
            link.passwordSalt = undefined;
            link.passwordHash = undefined;
          } else {
            const hashed = hashPassword(body.password);
            link.passwordSalt = hashed.salt;
            link.passwordHash = hashed.hash;
          }
        }
        link.updatedAt = new Date().toISOString();
        await saveDb();
        sendJson(res, 200, {
          link: toPublicShortLink(link),
          quota: getShortLinkQuotaInfo(user),
        });
        return;
      }

      if (method === 'DELETE') {
        const user = getAuthenticatedUser(req, true);
        if (!user) {
          sendJson(res, 401, { error: 'Sign in required.' });
          return;
        }
        const idx = dbCache.shortLinks.findIndex((l) => l.id === linkId);
        if (idx === -1) {
          sendJson(res, 404, { error: 'Short link not found.' });
          return;
        }
        const link = dbCache.shortLinks[idx];
        if (link.ownerLower !== user.usernameLower && !isStaff(user)) {
          sendJson(res, 403, { error: 'Permission denied.' });
          return;
        }
        dbCache.shortLinks.splice(idx, 1);
        await saveDb();
        sendJson(res, 200, {
          ok: true,
          quota: getShortLinkQuotaInfo(user),
        });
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
