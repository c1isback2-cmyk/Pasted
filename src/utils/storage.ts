import { Paste, LanguageId, ExpirationOption } from '../types';

const STORAGE_KEY = 'bin0_pastes_v1';
const STARRED_KEY = 'bin0_starred_pastes';

export function generateId(): string {
  const chars = 'abcdefghjkmnpqrstuvwxyz23456789';
  let result = '';
  for (let i = 0; i < 7; i++) {
    result += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return result;
}

export function calculateExpirationDate(option: ExpirationOption): string | null {
  const now = new Date();
  switch (option) {
    case '1h':
      return new Date(now.getTime() + 60 * 60 * 1000).toISOString();
    case '1d':
      return new Date(now.getTime() + 24 * 60 * 60 * 1000).toISOString();
    case '7d':
      return new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000).toISOString();
    case '30d':
      return new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000).toISOString();
    case 'burn':
    case 'never':
    default:
      return null;
  }
}

export function formatByteSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatRelativeTime(dateStr: string): string {
  try {
    const past = new Date(dateStr).getTime();
    const now = Date.now();
    const diffSec = Math.floor((now - past) / 1000);

    if (diffSec < 45) return 'just now';
    if (diffSec < 90) return '1m ago';
    if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
    if (diffSec < 7200) return '1h ago';
    if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
    if (diffSec < 172800) return 'yesterday';
    return `${Math.floor(diffSec / 86400)}d ago`;
  } catch {
    return 'recently';
  }
}

const DEFAULT_PASTES: Paste[] = [
  {
    id: 'ts-result-pattern',
    title: 'TypeScript Result Pattern & Exhaustive Pattern Matching',
    language: 'typescript',
    author: 'alex.dev',
    createdAt: new Date(Date.now() - 1000 * 60 * 42).toISOString(),
    expiresAt: null,
    expirationOption: 'never',
    views: 318,
    visibility: 'public',
    isStarred: true,
    tags: ['typescript', 'patterns', 'fp'],
    lineCount: 38,
    charCount: 1140,
    sizeBytes: 1140,
    content: `export type Result<T, E = Error> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly error: E };

export const Ok = <T>(value: T): Result<T, never> => ({
  ok: true,
  value,
});

export const Err = <E>(error: E): Result<never, E> => ({
  ok: false,
  error,
});

export function match<T, E, R>(
  result: Result<T, E>,
  matcher: {
    Ok: (value: T) => R;
    Err: (error: E) => R;
  }
): R {
  return result.ok ? matcher.Ok(result.value) : matcher.Err(result.error);
}

// Example usage
export async function safeFetch<T>(url: string): Promise<Result<T, string>> {
  try {
    const res = await fetch(url);
    if (!res.ok) return Err(\`HTTP \${res.status}: \${res.statusText}\`);
    const data = (await res.json()) as T;
    return Ok(data);
  } catch (err) {
    return Err(err instanceof Error ? err.message : 'Unknown network failure');
  }
}`,
  },
  {
    id: 'docker-compose-stack',
    title: 'Production Docker Compose: PostgreSQL 16 & Redis Stack',
    language: 'yaml',
    author: 'sysops',
    createdAt: new Date(Date.now() - 1000 * 60 * 180).toISOString(),
    expiresAt: null,
    expirationOption: 'never',
    views: 184,
    visibility: 'public',
    isStarred: false,
    tags: ['docker', 'infrastructure', 'database'],
    lineCount: 34,
    charCount: 920,
    sizeBytes: 920,
    content: `version: '3.8'

services:
  postgres:
    image: postgres:16-alpine
    container_name: production_postgres
    restart: always
    environment:
      POSTGRES_DB: app_production
      POSTGRES_USER: \${DB_USER:-app_user}
      POSTGRES_PASSWORD: \${DB_PASSWORD:-secure_random_vault_pass}
    volumes:
      - pgdata:/var/lib/postgresql/data
    ports:
      - "5432:5432"
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U \${DB_USER:-app_user}"]
      interval: 10s
      timeout: 5s
      retries: 5

  redis:
    image: redis:7-alpine
    container_name: production_redis
    restart: always
    command: ["redis-server", "--appendonly", "yes", "--requirepass", "\${REDIS_PASS}"]
    volumes:
      - redisdata:/data
    ports:
      - "6379:6379"

volumes:
  pgdata:
  redisdata:`,
  },
  {
    id: 'py-rate-limiter',
    title: 'Python Async Token Bucket Rate Limiter with Sliding Window',
    language: 'python',
    author: 'clara_k',
    createdAt: new Date(Date.now() - 1000 * 60 * 60 * 14).toISOString(),
    expiresAt: null,
    expirationOption: 'never',
    views: 542,
    visibility: 'public',
    isStarred: true,
    tags: ['python', 'asyncio', 'algorithms'],
    lineCount: 35,
    charCount: 1110,
    sizeBytes: 1110,
    content: `import time
import asyncio
from typing import Optional

class TokenBucketRateLimiter:
    """Thread-safe token bucket rate limiter for asynchronous I/O."""

    def __init__(self, capacity: int, refill_rate_per_sec: float):
        self.capacity = float(capacity)
        self.tokens = float(capacity)
        self.refill_rate = refill_rate_per_sec
        self.last_update = time.monotonic()
        self._lock = asyncio.Lock()

    async def acquire(self, tokens: int = 1) -> bool:
        async with self._lock:
            now = time.monotonic()
            elapsed = now - self.last_update
            self.last_update = now

            # Replenish available tokens up to capacity
            self.tokens = min(self.capacity, self.tokens + elapsed * self.refill_rate)

            if self.tokens >= tokens:
                self.tokens -= tokens
                return True
            return False

    async def wait_for_token(self, tokens: int = 1, timeout: Optional[float] = 10.0) -> bool:
        start = time.monotonic()
        while True:
            if await self.acquire(tokens):
                return True
            if timeout and (time.monotonic() - start) > timeout:
                return False
            await asyncio.sleep(0.05)`,
  },
  {
    id: 'sql-search-schema',
    title: 'High-Performance Full-Text Search Schema & Generated Columns',
    language: 'sql',
    author: 'db_arch',
    createdAt: new Date(Date.now() - 1000 * 60 * 60 * 28).toISOString(),
    expiresAt: null,
    expirationOption: 'never',
    views: 260,
    visibility: 'public',
    isStarred: false,
    tags: ['postgresql', 'sql', 'indexing'],
    lineCount: 32,
    charCount: 1040,
    sizeBytes: 1040,
    content: `-- PostgreSQL schema for high-throughput paste search
CREATE TABLE IF NOT EXISTS pastes (
    id VARCHAR(32) PRIMARY KEY,
    title VARCHAR(255) NOT NULL,
    content TEXT NOT NULL,
    language VARCHAR(50) NOT NULL DEFAULT 'text',
    author VARCHAR(100) DEFAULT 'anonymous',
    visibility VARCHAR(20) DEFAULT 'public',
    is_starred BOOLEAN DEFAULT FALSE,
    views_count BIGINT DEFAULT 0,
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    expires_at TIMESTAMPTZ NULL,
    -- Generated tsvector for zero-overhead GIN text indexing
    tsv_search TSVECTOR GENERATED ALWAYS AS (
        setweight(to_tsvector('english', coalesce(title, '')), 'A') ||
        setweight(to_tsvector('english', coalesce(content, '')), 'B') ||
        setweight(to_tsvector('simple', coalesce(language, '')), 'C')
    ) STORED
);

-- Fast inverted index
CREATE INDEX IF NOT EXISTS idx_pastes_tsv ON pastes USING GIN(tsv_search);
CREATE INDEX IF NOT EXISTS idx_pastes_created ON pastes (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_pastes_lang ON pastes (language);`,
  },
  {
    id: 'bash-sys-audit',
    title: 'Zero-Dependency Linux Server Memory & Disk Audit Script',
    language: 'bash',
    author: 'ops_lead',
    createdAt: new Date(Date.now() - 1000 * 60 * 60 * 52).toISOString(),
    expiresAt: null,
    expirationOption: 'never',
    views: 412,
    visibility: 'public',
    isStarred: false,
    tags: ['bash', 'linux', 'sysadmin'],
    lineCount: 26,
    charCount: 780,
    sizeBytes: 780,
    content: `#!/usr/bin/env bash
set -euo pipefail

echo "=============================================="
echo " HOST AUDIT: $(hostname) [$(date -u +"%Y-%m-%d %H:%M:%SZ")]"
echo "=============================================="

# 1. Check load averages
echo "[+] CPU Load:"
uptime

# 2. Check RAM usage in MB
echo -e "\n[+] Memory Utilization:"
free -m -w

# 3. Check Disk Partitions over 85% full
echo -e "\n[+] Storage Invariants:"
df -h --output=source,pcent,target -x tmpfs -x devtmpfs | while read -r line; do
  pcent=$(echo "$line" | awk '{print $2}' | tr -d '%')
  if [[ "$pcent" =~ ^[0-9]+$ ]] && [ "$pcent" -ge 85 ]; then
    echo "  [WARN] Partition near capacity: $line"
  fi
done

echo "Audit run concluded with status 0."`,
  },
  {
    id: 'json-api-contract',
    title: 'Monochrome Design System Tokens Specification v2',
    language: 'json',
    author: 'design_team',
    createdAt: new Date(Date.now() - 1000 * 60 * 60 * 96).toISOString(),
    expiresAt: null,
    expirationOption: 'never',
    views: 671,
    visibility: 'public',
    isStarred: true,
    tags: ['design-system', 'json', 'tokens'],
    lineCount: 30,
    charCount: 890,
    sizeBytes: 890,
    content: `{
  "theme": "monochrome",
  "version": "2.1.0",
  "colors": {
    "dark": {
      "canvas": "#09090b",
      "surface": "#121214",
      "border": "#27272a",
      "textPrimary": "#fafafa",
      "textMuted": "#71717a"
    },
    "light": {
      "canvas": "#ffffff",
      "surface": "#f4f4f5",
      "border": "#e4e4e7",
      "textPrimary": "#09090b",
      "textMuted": "#71717a"
    }
  },
  "typography": {
    "sans": "Plus Jakarta Sans, sans-serif",
    "mono": "JetBrains Mono, monospace",
    "scale": {
      "xs": "12px",
      "sm": "14px",
      "base": "16px",
      "lg": "18px"
    }
  }
}`,
  },
];

export function loadPastes(): Paste[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(DEFAULT_PASTES));
      return DEFAULT_PASTES;
    }
    const parsed: Paste[] = JSON.parse(raw);
    const now = new Date().getTime();

    // Filter out expired pastes automatically
    const valid = parsed.filter((paste) => {
      if (paste.expiresAt) {
        return new Date(paste.expiresAt).getTime() > now;
      }
      return true;
    });

    if (valid.length !== parsed.length) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(valid));
    }

    return valid;
  } catch (e) {
    console.error('Failed to load pastes from localStorage', e);
    return DEFAULT_PASTES;
  }
}

export function savePaste(paste: Paste): void {
  const pastes = loadPastes();
  const existingIdx = pastes.findIndex((p) => p.id === paste.id);
  if (existingIdx >= 0) {
    pastes[existingIdx] = paste;
  } else {
    pastes.unshift(paste);
  }
  localStorage.setItem(STORAGE_KEY, JSON.stringify(pastes));
}

export function deletePaste(id: string): void {
  const pastes = loadPastes();
  const filtered = pastes.filter((p) => p.id !== id);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(filtered));
}

export function toggleStarPaste(id: string): boolean {
  const pastes = loadPastes();
  const target = pastes.find((p) => p.id === id);
  if (!target) return false;
  target.isStarred = !target.isStarred;
  localStorage.setItem(STORAGE_KEY, JSON.stringify(pastes));
  return target.isStarred;
}

export function incrementPasteViews(id: string): void {
  const pastes = loadPastes();
  const target = pastes.find((p) => p.id === id);
  if (!target) return;
  target.views = (target.views || 0) + 1;

  // Handle burn after reading
  if (target.burnAfterReading) {
    target.isBurned = true;
    // Remove it from persistent list
    const filtered = pastes.filter((p) => p.id !== id);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(filtered));
    return;
  }

  localStorage.setItem(STORAGE_KEY, JSON.stringify(pastes));
}

export function getPasteById(id: string): Paste | undefined {
  const pastes = loadPastes();
  return pastes.find((p) => p.id === id);
}

export function exportPastesJSON(): string {
  const pastes = loadPastes();
  return JSON.stringify(pastes, null, 2);
}

export function importPastesJSON(jsonString: string): number {
  try {
    const imported: Paste[] = JSON.parse(jsonString);
    if (!Array.isArray(imported)) throw new Error('Invalid format');
    const existing = loadPastes();
    const map = new Map<string, Paste>();
    existing.forEach((p) => map.set(p.id, p));
    let count = 0;
    imported.forEach((p) => {
      if (p.id && p.content) {
        map.set(p.id, p);
        count++;
      }
    });
    localStorage.setItem(STORAGE_KEY, JSON.stringify(Array.from(map.values())));
    return count;
  } catch {
    throw new Error('Failed to parse pastes JSON');
  }
}
