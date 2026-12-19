import express, { Express, Request, Response, NextFunction } from 'express';
import crypto from 'crypto';
import fsp from 'fs/promises';
import path from 'path';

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
const STAFF_RANKS = new Set<UserRank>(['Admin', 'Manager', 'Mod']);

const DEFAULT_DB: DatabaseSchema = {
  version: 1,
  nextUserId: 1,
  users: [],
  pastes: [],
  reports: [],
  sessions: [],
};

const KV_KEY = 'wdnc_db_v1';

// Check for optional Upstash Redis / Vercel KV REST credentials (zero extra deps)
function getKvConfig(): { url: string; token: string } | null {
  const rawUrl = (
    process.env.UPSTASH_REDIS_REST_URL ||
    process.env.KV_REST_API_URL ||
    ''
  ).trim();
  const token = (
    process.env.UPSTASH_REDIS_REST_TOKEN ||
    process.env.KV_REST_API_TOKEN ||
    ''
  ).trim();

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

// Resolve confined JSON file path for local dev / persistent Node servers (or /tmp on Vercel fallback)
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
    return structuredClone(DEFAULT_DB);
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

class JsonStore {
  private cache: DatabaseSchema = structuredClone(DEFAULT_DB);
  private loaded = false;
  private writeQueue: Promise<void> = Promise.resolve();

  get data(): DatabaseSchema {
    return this.cache;
  }

  get mode(): 'kv' | 'tmp' | 'file' {
    if (getKvConfig()) return 'kv';
    if (process.env.VERCEL) return 'tmp';
    return 'file';
  }

  async load(forceRemoteRefresh = false): Promise<DatabaseSchema> {
    const kv = getKvConfig();
    if (kv) {
      if (!this.loaded || forceRemoteRefresh) {
        const res = await fetch(`${kv.url}/get/${encodeURIComponent(KV_KEY)}`, {
          headers: { Authorization: `Bearer ${kv.token}` },
        });
        if (!res.ok) {
          throw new Error(`KV read failed (${res.status})`);
        }
        const json = (await res.json()) as { result?: string | null };
        if (typeof json.result === 'string' && json.result) {
          this.cache = normalizeDb(JSON.parse(json.result));
        } else {
          this.cache = structuredClone(DEFAULT_DB);
        }
        this.loaded = true;
      }
      return this.cache;
    }

    if (this.loaded && !process.env.VERCEL) {
      return this.cache;
    }

    const { dataDir, dbPath } = getFilePaths();
    await fsp.mkdir(dataDir, { recursive: true });
    try {
      const raw = await fsp.readFile(dbPath, 'utf8');
      this.cache = normalizeDb(JSON.parse(raw));
      this.loaded = true;
    } catch (err: unknown) {
      const code = (err as NodeJS.ErrnoException)?.code;
      if (code === 'ENOENT') {
        this.cache = structuredClone(DEFAULT_DB);
        this.loaded = true;
        await this.save();
      } else {
        throw err;
      }
    }
    return this.cache;
  }

  save(): Promise<void> {
    const snapshot = JSON.stringify(this.cache, null, 2);
    const kv = getKvConfig();

    this.writeQueue = this.writeQueue.then(async () => {
      if (kv) {
        const res = await fetch(`${kv.url}/set/${encodeURIComponent(KV_KEY)}`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${kv.token}`,
            'Content-Type': 'text/plain; charset=utf-8',
          },
          body: snapshot,
        });
        if (!res.ok) {
          throw new Error(`KV write failed (${res.status})`);
        }
        return;
      }

      const { dataDir, dbPath, tmpPath } = getFilePaths();
      await fsp.mkdir(dataDir, { recursive: true });
      await fsp.writeFile(tmpPath, snapshot, 'utf8');
      await fsp.rename(tmpPath, dbPath);
    });

    return this.writeQueue;
  }
}

export function createApiApp(): { app: Express; store: JsonStore } {
  const app = express();
  const store = new JsonStore();

  app.disable('x-powered-by');
  app.use(express.json({ limit: '512kb' }));

  const toPublicUser = (user: StoredUser) => {
    const db = store.data;
    let pastesCount = 0;
    let commentsCount = 0;
    for (const paste of db.pastes) {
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
      pastesCount,
      commentsCount,
      joinedDate: user.joinedDate,
    };
  };

  const getAuthenticatedUser = (req: Request): StoredUser | null => {
    const db = store.data;
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
    const token = authHeader.slice(7).trim();
    if (!token || token.length < 16) return null;
    const tokenHash = hashToken(token);
    const session = db.sessions.find((s) => s.tokenHash === tokenHash);
    if (!session) return null;
    const maxAgeMs = 1000 * 60 * 60 * 24 * 30;
    if (Date.now() - session.createdAt > maxAgeMs) {
      db.sessions = db.sessions.filter((s) => s.tokenHash !== tokenHash);
      void store.save();
      return null;
    }
    return db.users.find((u) => u.usernameLower === session.usernameLower) ?? null;
  };

  const createSessionToken = (usernameLower: string): string => {
    const db = store.data;
    const rawToken = crypto.randomBytes(32).toString('hex');
    db.sessions.push({
      tokenHash: hashToken(rawToken),
      usernameLower,
      createdAt: Date.now(),
    });
    const userSessions = db.sessions.filter((s) => s.usernameLower === usernameLower);
    if (userSessions.length > 10) {
      const keep = new Set(userSessions.slice(-10).map((s) => s.tokenHash));
      db.sessions = db.sessions.filter(
        (s) => s.usernameLower !== usernameLower || keep.has(s.tokenHash)
      );
    }
    return rawToken;
  };

  // Ensure DB is loaded (and refreshed when running on KV/serverless) before each /api request
  app.use('/api', async (_req: Request, res: Response, next: NextFunction) => {
    try {
      await store.load(store.mode === 'kv');
      next();
    } catch {
      res.status(503).json({ error: 'Storage is temporarily unavailable. Please try again.' });
    }
  });

  // Health / storage mode check (no secrets exposed)
  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true, storage: store.mode });
  });

  // --- Auth Routes ---
  app.get('/api/auth/me', (req: Request, res: Response) => {
    const user = getAuthenticatedUser(req);
    if (!user) {
      res.status(401).json({ error: 'Not authenticated' });
      return;
    }
    res.json({ user: toPublicUser(user) });
  });

  app.post('/api/auth/register', async (req: Request, res: Response) => {
    const db = store.data;
    const { username, password } = req.body ?? {};
    if (typeof username !== 'string' || !USERNAME_RE.test(username.trim())) {
      res.status(400).json({
        error: 'Username must be 3-24 characters (letters, numbers, _ or -).',
      });
      return;
    }
    if (typeof password !== 'string' || password.length < 6 || password.length > 128) {
      res.status(400).json({ error: 'Password must be 6-128 characters.' });
      return;
    }

    const cleanUsername = username.trim();
    const usernameLower = cleanUsername.toLowerCase();
    if (usernameLower === 'anonymous') {
      res.status(400).json({ error: 'That username is reserved.' });
      return;
    }
    if (db.users.some((u) => u.usernameLower === usernameLower)) {
      res.status(409).json({ error: 'Username is already taken.' });
      return;
    }

    const { salt, hash } = hashPassword(password);
    const now = new Date();
    const newUser: StoredUser = {
      id: db.nextUserId++,
      username: cleanUsername,
      usernameLower,
      rank: 'Member',
      bio: '',
      joinedDate: formatDisplayDate(now),
      createdAt: now.toISOString(),
      passwordSalt: salt,
      passwordHash: hash,
    };

    db.users.push(newUser);
    const token = createSessionToken(usernameLower);
    await store.save();

    res.status(201).json({ token, user: toPublicUser(newUser) });
  });

  app.post('/api/auth/login', async (req: Request, res: Response) => {
    const db = store.data;
    const { username, password } = req.body ?? {};
    if (typeof username !== 'string' || typeof password !== 'string') {
      res.status(400).json({ error: 'Username and password are required.' });
      return;
    }
    const usernameLower = username.trim().toLowerCase();
    const user = db.users.find((u) => u.usernameLower === usernameLower);
    if (!user || !verifyPassword(password, user.passwordSalt, user.passwordHash)) {
      res.status(401).json({ error: 'Invalid username or password.' });
      return;
    }

    const token = createSessionToken(usernameLower);
    await store.save();

    res.json({ token, user: toPublicUser(user) });
  });

  app.post('/api/auth/logout', async (req: Request, res: Response) => {
    const db = store.data;
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      const tokenHash = hashToken(authHeader.slice(7).trim());
      db.sessions = db.sessions.filter((s) => s.tokenHash !== tokenHash);
      await store.save();
    }
    res.json({ ok: true });
  });

  // --- Users Routes ---
  app.get('/api/users', (_req: Request, res: Response) => {
    const users = store.data.users.map(toPublicUser);
    res.json({ users });
  });

  app.get('/api/users/:username', (req: Request, res: Response) => {
    const target = String(req.params.username || '').trim().toLowerCase();
    const user = store.data.users.find((u) => u.usernameLower === target);
    if (!user) {
      res.status(404).json({ error: 'User not found' });
      return;
    }
    res.json({ user: toPublicUser(user) });
  });

  app.patch('/api/users/me/bio', async (req: Request, res: Response) => {
    const user = getAuthenticatedUser(req);
    if (!user) {
      res.status(401).json({ error: 'Sign in required' });
      return;
    }
    const { bio } = req.body ?? {};
    if (typeof bio !== 'string' || bio.length > 240) {
      res.status(400).json({ error: 'Bio must be 240 characters or fewer.' });
      return;
    }
    user.bio = bio.trim();
    await store.save();
    res.json({ user: toPublicUser(user) });
  });

  app.post('/api/users/me/upgrade', async (req: Request, res: Response) => {
    const user = getAuthenticatedUser(req);
    if (!user) {
      res.status(401).json({ error: 'Sign in required' });
      return;
    }
    const { tier } = req.body ?? {};
    if (typeof tier !== 'string' || !ALLOWED_UPGRADE_TIERS.has(tier as UserRank)) {
      res.status(400).json({ error: 'Invalid upgrade tier.' });
      return;
    }
    if (STAFF_RANKS.has(user.rank)) {
      res.status(400).json({ error: 'Staff accounts cannot be downgraded.' });
      return;
    }
    user.rank = tier as UserRank;
    for (const paste of store.data.pastes) {
      if (paste.author.toLowerCase() === user.usernameLower) {
        paste.authorRank = user.rank;
      }
      for (const comment of paste.comments) {
        if (comment.author.toLowerCase() === user.usernameLower) {
          comment.rank = user.rank;
        }
      }
    }
    await store.save();
    res.json({ user: toPublicUser(user) });
  });

  // --- Pastes Routes ---
  app.get('/api/pastes', (_req: Request, res: Response) => {
    const sorted = [...store.data.pastes].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
    res.json({ pastes: sorted });
  });

  app.get('/api/pastes/:id', (req: Request, res: Response) => {
    const paste = store.data.pastes.find((p) => p.id === req.params.id);
    if (!paste) {
      res.status(404).json({ error: 'Paste not found' });
      return;
    }
    res.json({ paste });
  });

  app.post('/api/pastes', async (req: Request, res: Response) => {
    const { title, content, mimeType, isPinned, pinColor } = req.body ?? {};
    if (!isNonEmptyString(content, 200000)) {
      res.status(400).json({ error: 'Paste content is required (max 200,000 chars).' });
      return;
    }
    if (title !== undefined && (typeof title !== 'string' || title.length > 120)) {
      res.status(400).json({ error: 'Title must be 120 characters or fewer.' });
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

    store.data.pastes.unshift(newPaste);
    await store.save();

    res.status(201).json({ paste: newPaste });
  });

  app.post('/api/pastes/:id/view', async (req: Request, res: Response) => {
    const paste = store.data.pastes.find((p) => p.id === req.params.id);
    if (!paste) {
      res.status(404).json({ error: 'Paste not found' });
      return;
    }
    paste.views += 1;
    await store.save();
    res.json({ views: paste.views });
  });

  app.delete('/api/pastes/:id', async (req: Request, res: Response) => {
    const user = getAuthenticatedUser(req);
    if (!user) {
      res.status(401).json({ error: 'Sign in required' });
      return;
    }
    const idx = store.data.pastes.findIndex((p) => p.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Paste not found' });
      return;
    }
    const paste = store.data.pastes[idx];
    const isOwner =
      paste.author !== 'Anonymous' && paste.author.toLowerCase() === user.usernameLower;
    if (!isOwner && !STAFF_RANKS.has(user.rank)) {
      res.status(403).json({ error: 'You do not have permission to delete this paste.' });
      return;
    }

    store.data.pastes.splice(idx, 1);
    store.data.reports = store.data.reports.filter((r) => r.pasteId !== paste.id);
    await store.save();
    res.json({ ok: true });
  });

  // --- Comments Routes ---
  app.post('/api/pastes/:id/comments', async (req: Request, res: Response) => {
    const user = getAuthenticatedUser(req);
    if (!user) {
      res.status(401).json({ error: 'Sign in required to comment.' });
      return;
    }
    const paste = store.data.pastes.find((p) => p.id === req.params.id);
    if (!paste) {
      res.status(404).json({ error: 'Paste not found' });
      return;
    }
    const { text } = req.body ?? {};
    if (!isNonEmptyString(text, 500)) {
      res.status(400).json({ error: 'Comment must be 1-500 characters.' });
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
    await store.save();

    res.status(201).json({ comment: newComment, paste });
  });

  app.delete('/api/pastes/:id/comments/:commentId', async (req: Request, res: Response) => {
    const user = getAuthenticatedUser(req);
    if (!user) {
      res.status(401).json({ error: 'Sign in required' });
      return;
    }
    const paste = store.data.pastes.find((p) => p.id === req.params.id);
    if (!paste) {
      res.status(404).json({ error: 'Paste not found' });
      return;
    }
    const idx = paste.comments.findIndex((c) => c.id === req.params.commentId);
    if (idx === -1) {
      res.status(404).json({ error: 'Comment not found' });
      return;
    }
    const comment = paste.comments[idx];
    const isOwner = comment.author.toLowerCase() === user.usernameLower;
    if (!isOwner && !STAFF_RANKS.has(user.rank)) {
      res.status(403).json({ error: 'You do not have permission to delete this comment.' });
      return;
    }

    paste.comments.splice(idx, 1);
    paste.commentsCount = paste.comments.length;
    await store.save();
    res.json({ paste });
  });

  // --- Reports Routes ---
  app.post('/api/pastes/:id/report', async (req: Request, res: Response) => {
    const paste = store.data.pastes.find((p) => p.id === req.params.id);
    if (!paste) {
      res.status(404).json({ error: 'Paste not found' });
      return;
    }
    const { reason, details } = req.body ?? {};
    if (typeof reason !== 'string' || !ALLOWED_REPORT_REASONS.has(reason)) {
      res.status(400).json({ error: 'Please select a valid reason.' });
      return;
    }
    if (details !== undefined && (typeof details !== 'string' || details.length > 300)) {
      res.status(400).json({ error: 'Details must be 300 characters or fewer.' });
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
    store.data.reports.unshift(report);
    await store.save();

    res.status(201).json({ ok: true, reportId: report.id });
  });

  app.get('/api/reports', (req: Request, res: Response) => {
    const user = getAuthenticatedUser(req);
    if (!user || !STAFF_RANKS.has(user.rank)) {
      res.status(403).json({ error: 'Forbidden' });
      return;
    }
    res.json({ reports: store.data.reports });
  });

  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'API route not found' });
  });

  app.use(
    (err: Error & { status?: number }, _req: Request, res: Response, _next: NextFunction) => {
      const status = err.status && err.status >= 400 && err.status < 600 ? err.status : 500;
      res
        .status(status)
        .json({ error: status === 400 ? 'Invalid JSON request body' : 'Server error' });
    }
  );

  return { app, store };
}
