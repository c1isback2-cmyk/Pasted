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

interface StoredUser {
  id: number;
  username: string;
  usernameLower: string;
  rank: UserRank;
  bio: string;
  avatarUrl?: string;
  joinedDate: string;
  createdAt: string;
  passwordSalt: string;
  passwordHash: string;
}

interface StoredComment {
  id: string;
  author: string;
  rank?: UserRank;
  createdAt: string;
  createdAtIso: string;
  text: string;
}

interface StoredPaste {
  id: string;
  title: string;
  content: string;
  commentsCount: number;
  views: number;
  author: string;
  authorRank?: UserRank;
  addedDate: string;
  createdAt: string;
  isPinned: boolean;
  pinColor?: 'orange' | 'blue' | 'purple' | 'gold' | 'red';
  mimeType: string;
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

interface StoredSession {
  tokenHash: string;
  usernameLower: string;
  createdAt: number;
}

interface DatabaseSchema {
  version: number;
  nextUserId: number;
  users: StoredUser[];
  pastes: StoredPaste[];
  reports: StoredReport[];
  sessions: StoredSession[];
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
]);

const ALLOWED_PIN_COLORS = new Set(['orange', 'blue', 'purple', 'gold', 'red']);
const ALLOWED_UPGRADE_TIERS = new Set<UserRank>(['VIP', 'Criminal', 'Rich', 'Elite']);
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
const KV_KEY = 'wdnc_db_v1';

function createEmptyDb(): DatabaseSchema {
  return {
    version: 1,
    nextUserId: 1,
    users: [],
    pastes: [],
    reports: [],
    sessions: [],
  };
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

  // Also support custom prefixes created by Vercel Storage / Marketplace integrations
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
    sessions: Array.isArray(parsed.sessions) ? parsed.sessions : [],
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
      // Safe fallback to in-memory cache if /tmp is unavailable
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

function sendJson(res: ApiResponse, statusCode: number, payload: unknown): void {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0');
  res.end(JSON.stringify(payload));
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

function toPublicUser(user: StoredUser) {
  let pastesCount = 0;
  let commentsCount = 0;
  for (const paste of dbCache.pastes) {
    if (paste.author.toLowerCase() === user.usernameLower) {
      pastesCount += 1;
    }
    for (const c of paste.comments) {
      if (c.author.toLowerCase() === user.usernameLower) {
        commentsCount += 1;
      }
    }
  }
  return {
    id: user.id,
    username: user.username,
    rank: user.rank,
    bio: user.bio,
    avatarUrl: user.avatarUrl || '',
    pastesCount,
    commentsCount,
    joinedDate: user.joinedDate,
  };
}

function getAuthenticatedUser(req: ApiRequest): StoredUser | null {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  if (!token || token.length < 16) return null;
  const tokenHash = hashToken(token);
  const session = dbCache.sessions.find((s) => s.tokenHash === tokenHash);
  if (!session) return null;
  const maxAgeMs = 1000 * 60 * 60 * 24 * 30;
  if (Date.now() - session.createdAt > maxAgeMs) {
    dbCache.sessions = dbCache.sessions.filter((s) => s.tokenHash !== tokenHash);
    void saveDb().catch(() => {});
    return null;
  }
  return dbCache.users.find((u) => u.usernameLower === session.usernameLower) ?? null;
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

function resolveApiPath(req: ApiRequest): string {
  const rawUrl = req.originalUrl || req.url || '/api';
  const parsed = new URL(rawUrl, 'http://localhost');
  const forwarded = parsed.searchParams.get('__wdnc_path');
  let pathname = parsed.pathname;

  if (forwarded !== null) {
    const clean = forwarded.replace(/^\/+/, '');
    pathname = `/api/${clean}`;
  }

  // Strip trailing slash except root /api
  if (pathname.length > 4 && pathname.endsWith('/')) {
    pathname = pathname.slice(0, -1);
  }
  // Ensure Express-mounted subpaths still normalize cleanly to /api/...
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
      const user = getAuthenticatedUser(req);
      if (!user) {
        sendJson(res, 401, { error: 'Not authenticated' });
        return;
      }
      sendJson(res, 200, { user: toPublicUser(user) });
      return;
    }

    if (method === 'POST' && pathname === '/api/auth/register') {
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

      const { salt, hash } = hashPassword(password);
      const now = new Date();
      const newUser: StoredUser = {
        id: dbCache.nextUserId++,
        username: cleanUsername,
        usernameLower,
        rank: 'Member',
        bio: '',
        joinedDate: formatDisplayDate(now),
        createdAt: now.toISOString(),
        passwordSalt: salt,
        passwordHash: hash,
      };
      dbCache.users.push(newUser);
      const token = createSessionToken(usernameLower);
      await saveDb();
      sendJson(res, 201, { token, user: toPublicUser(newUser) });
      return;
    }

    if (method === 'POST' && pathname === '/api/auth/login') {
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
      const token = createSessionToken(usernameLower);
      await saveDb();
      sendJson(res, 200, { token, user: toPublicUser(user) });
      return;
    }

    if (method === 'POST' && pathname === '/api/auth/logout') {
      const authHeader = req.headers.authorization;
      if (authHeader && authHeader.startsWith('Bearer ')) {
        const tokenHash = hashToken(authHeader.slice(7).trim());
        dbCache.sessions = dbCache.sessions.filter((s) => s.tokenHash !== tokenHash);
        await saveDb();
      }
      sendJson(res, 200, { ok: true });
      return;
    }

    // Users
    if (method === 'GET' && pathname === '/api/users') {
      sendJson(res, 200, { users: dbCache.users.map(toPublicUser) });
      return;
    }

    if (method === 'PATCH' && pathname === '/api/users/me/bio') {
      const user = getAuthenticatedUser(req);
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
      const user = getAuthenticatedUser(req);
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

    if (method === 'POST' && pathname === '/api/users/me/upgrade') {
      const user = getAuthenticatedUser(req);
      if (!user) {
        sendJson(res, 401, { error: 'Sign in required' });
        return;
      }
      const { tier } = await readJsonBody(req);
      if (typeof tier !== 'string' || !ALLOWED_UPGRADE_TIERS.has(tier as UserRank)) {
        sendJson(res, 400, { error: 'Invalid upgrade tier.' });
        return;
      }
      if (STAFF_RANKS.has(user.rank)) {
        sendJson(res, 400, { error: 'Staff accounts cannot be downgraded.' });
        return;
      }
      user.rank = tier as UserRank;
      for (const paste of dbCache.pastes) {
        if (paste.author.toLowerCase() === user.usernameLower) {
          paste.authorRank = user.rank;
        }
        for (const comment of paste.comments) {
          if (comment.author.toLowerCase() === user.usernameLower) {
            comment.rank = user.rank;
          }
        }
      }
      await saveDb();
      sendJson(res, 200, { user: toPublicUser(user) });
      return;
    }

    const userMatch = pathname.match(/^\/api\/users\/([^/]+)$/);
    if (method === 'GET' && userMatch) {
      const target = decodeURIComponent(userMatch[1]).trim().toLowerCase();
      const user = dbCache.users.find((u) => u.usernameLower === target);
      if (!user) {
        sendJson(res, 404, { error: 'User not found' });
        return;
      }
      sendJson(res, 200, { user: toPublicUser(user) });
      return;
    }

    // Pastes
    if (method === 'GET' && pathname === '/api/pastes') {
      const sorted = [...dbCache.pastes].sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
      sendJson(res, 200, { pastes: sorted });
      return;
    }

    if (method === 'POST' && pathname === '/api/pastes') {
      const body = await readJsonBody(req);
      const { title, content, mimeType, isPinned, pinColor } = body;
      if (!isNonEmptyString(content, 200000)) {
        sendJson(res, 400, { error: 'Paste content is required (max 200,000 chars).' });
        return;
      }
      if (title !== undefined && (typeof title !== 'string' || title.length > 120)) {
        sendJson(res, 400, { error: 'Title must be 120 characters or fewer.' });
        return;
      }

      const user = getAuthenticatedUser(req);
      const canPin = Boolean(user && user.rank !== 'Member');
      const resolvedMime =
        typeof mimeType === 'string' && ALLOWED_MIME_TYPES.has(mimeType)
          ? mimeType
          : 'text/plain (text/plain)';
      const resolvedPin = Boolean(canPin && isPinned === true);
      const resolvedPinColor =
        resolvedPin && typeof pinColor === 'string' && ALLOWED_PIN_COLORS.has(pinColor)
          ? (pinColor as StoredPaste['pinColor'])
          : undefined;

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
        addedDate: formatDisplayDate(now),
        createdAt: now.toISOString(),
        isPinned: resolvedPin,
        pinColor: resolvedPinColor,
        mimeType: resolvedMime,
      };
      dbCache.pastes.unshift(newPaste);
      await saveDb();
      sendJson(res, 201, { paste: newPaste });
      return;
    }

    const viewMatch = pathname.match(/^\/api\/pastes\/([^/]+)\/view$/);
    if (method === 'POST' && viewMatch) {
      const pasteId = decodeURIComponent(viewMatch[1]);
      const paste = dbCache.pastes.find((p) => p.id === pasteId);
      if (!paste) {
        sendJson(res, 404, { error: 'Paste not found' });
        return;
      }
      paste.views += 1;
      await saveDb();
      sendJson(res, 200, { views: paste.views });
      return;
    }

    const reportMatch = pathname.match(/^\/api\/pastes\/([^/]+)\/report$/);
    if (method === 'POST' && reportMatch) {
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
      const user = getAuthenticatedUser(req);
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

    const commentsMatch = pathname.match(/^\/api\/pastes\/([^/]+)\/comments$/);
    if (method === 'POST' && commentsMatch) {
      const user = getAuthenticatedUser(req);
      if (!user) {
        sendJson(res, 401, { error: 'Sign in required to comment.' });
        return;
      }
      const pasteId = decodeURIComponent(commentsMatch[1]);
      const paste = dbCache.pastes.find((p) => p.id === pasteId);
      if (!paste) {
        sendJson(res, 404, { error: 'Paste not found' });
        return;
      }
      const { text } = await readJsonBody(req);
      if (!isNonEmptyString(text, 500)) {
        sendJson(res, 400, { error: 'Comment must be 1-500 characters.' });
        return;
      }
      const now = new Date();
      const newComment: StoredComment = {
        id: crypto.randomBytes(6).toString('hex'),
        author: user.username,
        rank: user.rank !== 'Member' ? user.rank : undefined,
        createdAt: formatDisplayDate(now),
        createdAtIso: now.toISOString(),
        text: text.trim(),
      };
      paste.comments.push(newComment);
      paste.commentsCount = paste.comments.length;
      await saveDb();
      sendJson(res, 201, { comment: newComment, paste });
      return;
    }

    const commentItemMatch = pathname.match(/^\/api\/pastes\/([^/]+)\/comments\/([^/]+)$/);
    if (method === 'DELETE' && commentItemMatch) {
      const user = getAuthenticatedUser(req);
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
      await saveDb();
      sendJson(res, 200, { paste });
      return;
    }

    const pasteMatch = pathname.match(/^\/api\/pastes\/([^/]+)$/);
    if (pasteMatch) {
      const pasteId = decodeURIComponent(pasteMatch[1]);
      if (method === 'GET') {
        const paste = dbCache.pastes.find((p) => p.id === pasteId);
        if (!paste) {
          sendJson(res, 404, { error: 'Paste not found' });
          return;
        }
        sendJson(res, 200, { paste });
        return;
      }
      if (method === 'DELETE') {
        const user = getAuthenticatedUser(req);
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
        const isOwner =
          paste.author !== 'Anonymous' && paste.author.toLowerCase() === user.usernameLower;
        if (!isOwner && !STAFF_RANKS.has(user.rank)) {
          sendJson(res, 403, { error: 'You do not have permission to delete this paste.' });
          return;
        }
        dbCache.pastes.splice(idx, 1);
        dbCache.reports = dbCache.reports.filter((r) => r.pasteId !== paste.id);
        await saveDb();
        sendJson(res, 200, { ok: true });
        return;
      }
    }

    // Reports list (staff only)
    if (method === 'GET' && pathname === '/api/reports') {
      const user = getAuthenticatedUser(req);
      if (!user || !STAFF_RANKS.has(user.rank)) {
        sendJson(res, 403, { error: 'Forbidden' });
        return;
      }
      sendJson(res, 200, { reports: dbCache.reports });
      return;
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
