import express, { Request, Response, NextFunction } from 'express';
import crypto from 'crypto';
import fs from 'fs';
import fsp from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

// Fixed, confined path for JSON data store (never constructed from user input)
const DATA_DIR = path.resolve(__dirname, 'data');
const DB_PATH = path.resolve(DATA_DIR, 'db.json');
const DB_TMP_PATH = path.resolve(DATA_DIR, 'db.json.tmp');

if (!DB_PATH.startsWith(DATA_DIR + path.sep) || !DB_TMP_PATH.startsWith(DATA_DIR + path.sep)) {
  throw new Error('Invalid database path configuration');
}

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

// In-memory cache + serialized atomic write queue
let dbCache: DatabaseSchema = structuredClone(DEFAULT_DB);
let writeQueue: Promise<void> = Promise.resolve();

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

async function ensureDbLoaded(): Promise<void> {
  await fsp.mkdir(DATA_DIR, { recursive: true });
  try {
    const raw = await fsp.readFile(DB_PATH, 'utf8');
    const parsed = JSON.parse(raw) as Partial<DatabaseSchema>;
    dbCache = {
      version: 1,
      nextUserId: typeof parsed.nextUserId === 'number' && parsed.nextUserId > 0 ? parsed.nextUserId : 1,
      users: Array.isArray(parsed.users) ? parsed.users : [],
      pastes: Array.isArray(parsed.pastes) ? parsed.pastes : [],
      reports: Array.isArray(parsed.reports) ? parsed.reports : [],
      sessions: Array.isArray(parsed.sessions) ? parsed.sessions : [],
    };
  } catch (err: unknown) {
    const code = (err as NodeJS.ErrnoException)?.code;
    if (code === 'ENOENT') {
      dbCache = structuredClone(DEFAULT_DB);
      await persistDb();
    } else {
      throw err;
    }
  }
}

function persistDb(): Promise<void> {
  const snapshot = JSON.stringify(dbCache, null, 2);
  writeQueue = writeQueue.then(async () => {
    await fsp.mkdir(DATA_DIR, { recursive: true });
    await fsp.writeFile(DB_TMP_PATH, snapshot, 'utf8');
    await fsp.rename(DB_TMP_PATH, DB_PATH);
  });
  return writeQueue;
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
    pastesCount,
    commentsCount,
    joinedDate: user.joinedDate,
  };
}

function getAuthenticatedUser(req: Request): StoredUser | null {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  if (!token || token.length < 16) return null;
  const tokenHash = hashToken(token);
  const session = dbCache.sessions.find((s) => s.tokenHash === tokenHash);
  if (!session) return null;
  const maxAgeMs = 1000 * 60 * 60 * 24 * 30; // 30 days
  if (Date.now() - session.createdAt > maxAgeMs) {
    dbCache.sessions = dbCache.sessions.filter((s) => s.tokenHash !== tokenHash);
    void persistDb();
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
  // Keep at most 10 active sessions per user to keep db.json compact
  const userSessions = dbCache.sessions.filter((s) => s.usernameLower === usernameLower);
  if (userSessions.length > 10) {
    const keep = new Set(userSessions.slice(-10).map((s) => s.tokenHash));
    dbCache.sessions = dbCache.sessions.filter(
      (s) => s.usernameLower !== usernameLower || keep.has(s.tokenHash)
    );
  }
  return rawToken;
}

function isNonEmptyString(value: unknown, maxLen: number): value is string {
  return typeof value === 'string' && value.trim().length > 0 && value.length <= maxLen;
}

async function startServer() {
  await ensureDbLoaded();

  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '512kb' }));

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
    if (dbCache.users.some((u) => u.usernameLower === usernameLower)) {
      res.status(409).json({ error: 'Username is already taken.' });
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
    await persistDb();

    res.status(201).json({ token, user: toPublicUser(newUser) });
  });

  app.post('/api/auth/login', async (req: Request, res: Response) => {
    const { username, password } = req.body ?? {};
    if (typeof username !== 'string' || typeof password !== 'string') {
      res.status(400).json({ error: 'Username and password are required.' });
      return;
    }
    const usernameLower = username.trim().toLowerCase();
    const user = dbCache.users.find((u) => u.usernameLower === usernameLower);
    if (!user || !verifyPassword(password, user.passwordSalt, user.passwordHash)) {
      res.status(401).json({ error: 'Invalid username or password.' });
      return;
    }

    const token = createSessionToken(usernameLower);
    await persistDb();

    res.json({ token, user: toPublicUser(user) });
  });

  app.post('/api/auth/logout', async (req: Request, res: Response) => {
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      const tokenHash = hashToken(authHeader.slice(7).trim());
      dbCache.sessions = dbCache.sessions.filter((s) => s.tokenHash !== tokenHash);
      await persistDb();
    }
    res.json({ ok: true });
  });

  // --- Users Routes ---
  app.get('/api/users', (_req: Request, res: Response) => {
    const users = dbCache.users.map(toPublicUser);
    res.json({ users });
  });

  app.get('/api/users/:username', (req: Request, res: Response) => {
    const target = String(req.params.username || '').trim().toLowerCase();
    const user = dbCache.users.find((u) => u.usernameLower === target);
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
    await persistDb();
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
    // Update authorRank on user's existing pastes so badges stay consistent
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
    await persistDb();
    res.json({ user: toPublicUser(user) });
  });

  // --- Pastes Routes ---
  app.get('/api/pastes', (_req: Request, res: Response) => {
    const sorted = [...dbCache.pastes].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
    res.json({ pastes: sorted });
  });

  app.get('/api/pastes/:id', (req: Request, res: Response) => {
    const paste = dbCache.pastes.find((p) => p.id === req.params.id);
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

    dbCache.pastes.unshift(newPaste);
    await persistDb();

    res.status(201).json({ paste: newPaste });
  });

  app.post('/api/pastes/:id/view', async (req: Request, res: Response) => {
    const paste = dbCache.pastes.find((p) => p.id === req.params.id);
    if (!paste) {
      res.status(404).json({ error: 'Paste not found' });
      return;
    }
    paste.views += 1;
    await persistDb();
    res.json({ views: paste.views });
  });

  app.delete('/api/pastes/:id', async (req: Request, res: Response) => {
    const user = getAuthenticatedUser(req);
    if (!user) {
      res.status(401).json({ error: 'Sign in required' });
      return;
    }
    const idx = dbCache.pastes.findIndex((p) => p.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Paste not found' });
      return;
    }
    const paste = dbCache.pastes[idx];
    const isOwner =
      paste.author !== 'Anonymous' && paste.author.toLowerCase() === user.usernameLower;
    if (!isOwner && !STAFF_RANKS.has(user.rank)) {
      res.status(403).json({ error: 'You do not have permission to delete this paste.' });
      return;
    }

    dbCache.pastes.splice(idx, 1);
    dbCache.reports = dbCache.reports.filter((r) => r.pasteId !== paste.id);
    await persistDb();
    res.json({ ok: true });
  });

  // --- Comments Routes ---
  app.post('/api/pastes/:id/comments', async (req: Request, res: Response) => {
    const user = getAuthenticatedUser(req);
    if (!user) {
      res.status(401).json({ error: 'Sign in required to comment.' });
      return;
    }
    const paste = dbCache.pastes.find((p) => p.id === req.params.id);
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
    await persistDb();

    res.status(201).json({ comment: newComment, paste });
  });

  app.delete('/api/pastes/:id/comments/:commentId', async (req: Request, res: Response) => {
    const user = getAuthenticatedUser(req);
    if (!user) {
      res.status(401).json({ error: 'Sign in required' });
      return;
    }
    const paste = dbCache.pastes.find((p) => p.id === req.params.id);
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
    await persistDb();
    res.json({ paste });
  });

  // --- Reports Routes ---
  app.post('/api/pastes/:id/report', async (req: Request, res: Response) => {
    const paste = dbCache.pastes.find((p) => p.id === req.params.id);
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
    dbCache.reports.unshift(report);
    await persistDb();

    res.status(201).json({ ok: true, reportId: report.id });
  });

  app.get('/api/reports', (req: Request, res: Response) => {
    const user = getAuthenticatedUser(req);
    if (!user || !STAFF_RANKS.has(user.rank)) {
      res.status(403).json({ error: 'Forbidden' });
      return;
    }
    res.json({ reports: dbCache.reports });
  });

  // Unknown API route handler
  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'API route not found' });
  });

  // Global error handler for malformed JSON etc.
  app.use((err: Error & { status?: number }, _req: Request, res: Response, _next: NextFunction) => {
    const status = err.status && err.status >= 400 && err.status < 600 ? err.status : 500;
    res.status(status).json({ error: status === 400 ? 'Invalid JSON request body' : 'Server error' });
  });

  // Vite middleware in dev, static dist in production
  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`WDNC server listening on http://0.0.0.0:${PORT} (JSON store: data/db.json)`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
