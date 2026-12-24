import { PageView } from '../types';

export interface AppRouteState {
  page: PageView;
  pasteId: string | null;
  username: string | null;
  fileId?: string | null;
  shortCode?: string | null;
}

const PAGE_TO_PATH: Record<
  Exclude<PageView, 'paste_detail' | 'profile' | 'storage_share' | 'short_gate'>,
  string
> = {
  home: '/',
  add_paste: '/new',
  storage: '/storage',
  links: '/links',
  users: '/users',
  upgrade: '/upgrade',
  hall_of_autism: '/hall-of-autism',
  support: '/support',
  terms: '/terms',
  admin: '/admin',
};

const PATH_TO_PAGE: Record<
  string,
  Exclude<PageView, 'paste_detail' | 'profile' | 'storage_share' | 'short_gate'>
> = {
  '/': 'home',
  '/home': 'home',
  '/new': 'add_paste',
  '/add': 'add_paste',
  '/add-paste': 'add_paste',
  '/add_paste': 'add_paste',
  '/storage': 'storage',
  '/drive': 'storage',
  '/cloud': 'storage',
  '/files': 'storage',
  '/links': 'links',
  '/shortener': 'links',
  '/shorten': 'links',
  '/users': 'users',
  '/upgrade': 'upgrade',
  '/hall-of-autism': 'hall_of_autism',
  '/hall_of_autism': 'hall_of_autism',
  '/hoa': 'hall_of_autism',
  '/support': 'support',
  '/tickets': 'support',
  '/help': 'support',
  '/terms': 'terms',
  '/admin': 'admin',
  '/staff': 'admin',
};

const VALID_QUERY_PAGES: PageView[] = [
  'home',
  'add_paste',
  'storage',
  'links',
  'users',
  'upgrade',
  'hall_of_autism',
  'support',
  'terms',
  'admin',
];

function safeDecode(segment: string): string {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}

export function buildRoutePath(
  page: PageView,
  pasteId: string | null = null,
  username: string | null = null,
  fileId: string | null = null,
  shortCode: string | null = null
): string {
  if (page === 'paste_detail' && pasteId) {
    return `/paste/${encodeURIComponent(pasteId)}`;
  }
  if (page === 'profile' && username) {
    return `/u/${encodeURIComponent(username)}`;
  }
  if (page === 'storage_share' && fileId) {
    return `/drive/${encodeURIComponent(fileId)}`;
  }
  if (page === 'short_gate' && shortCode) {
    return `/l/${encodeURIComponent(shortCode)}`;
  }
  if (
    page === 'paste_detail' ||
    page === 'profile' ||
    page === 'storage_share' ||
    page === 'short_gate'
  ) {
    return '/';
  }
  return PAGE_TO_PATH[page] ?? '/';
}

export function buildPasteUrl(pasteId: string): string {
  return `${window.location.origin}${buildRoutePath('paste_detail', pasteId, null)}`;
}

export function buildProfileUrl(username: string): string {
  return `${window.location.origin}${buildRoutePath('profile', null, username)}`;
}

export function buildCloudShareUrl(fileId: string): string {
  return `${window.location.origin}${buildRoutePath('storage_share', null, null, fileId)}`;
}

export function buildShortLinkUrl(code: string): string {
  return `${window.location.origin}/s/${encodeURIComponent(code)}`;
}

export function parseLocationRoute(
  pathname: string = window.location.pathname,
  search: string = window.location.search
): { route: AppRouteState; shouldNormalize: boolean } {
  const normalizedPath = pathname.length > 1 ? pathname.replace(/\/+$/, '') : '/';
  const params = new URLSearchParams(search);

  // Backwards compatibility for legacy query-string URLs (?id=, ?user=, ?page=)
  const legacyId = params.get('id');
  const legacyUser = params.get('user');
  const legacyPage = params.get('page') as PageView | null;

  if (legacyId) {
    return {
      route: { page: 'paste_detail', pasteId: legacyId, username: null, fileId: null, shortCode: null },
      shouldNormalize: true,
    };
  }
  if (legacyUser) {
    return {
      route: { page: 'profile', pasteId: null, username: legacyUser, fileId: null, shortCode: null },
      shouldNormalize: true,
    };
  }
  if (legacyPage && VALID_QUERY_PAGES.includes(legacyPage)) {
    return {
      route: { page: legacyPage, pasteId: null, username: null, fileId: null, shortCode: null },
      shouldNormalize: true,
    };
  }

  // Pretty paste routes: /paste/:id (and short alias /p/:id)
  const pasteMatch = normalizedPath.match(/^\/(?:paste|p)\/([^/]+)$/);
  if (pasteMatch) {
    const id = safeDecode(pasteMatch[1]).trim();
    if (id) {
      const canonical = buildRoutePath('paste_detail', id, null);
      return {
        route: { page: 'paste_detail', pasteId: id, username: null, fileId: null, shortCode: null },
        shouldNormalize: pathname !== canonical,
      };
    }
  }

  // Pretty shared cloud file routes: /drive/:id (or /file/:id)
  const fileMatch = normalizedPath.match(/^\/(?:drive|file)\/([^/]+)$/);
  if (fileMatch) {
    const fileId = safeDecode(fileMatch[1]).trim();
    if (fileId) {
      const canonical = buildRoutePath('storage_share', null, null, fileId);
      return {
        route: { page: 'storage_share', pasteId: null, username: null, fileId, shortCode: null },
        shouldNormalize: pathname !== canonical,
      };
    }
  }

  // Short link gate/password/unavailable route: /l/:code
  const shortGateMatch = normalizedPath.match(/^\/l\/([^/]+)$/);
  if (shortGateMatch) {
    const shortCode = safeDecode(shortGateMatch[1]).trim();
    if (shortCode) {
      const canonical = buildRoutePath('short_gate', null, null, null, shortCode);
      return {
        route: { page: 'short_gate', pasteId: null, username: null, fileId: null, shortCode },
        shouldNormalize: pathname !== canonical,
      };
    }
  }

  // Pretty user profile routes: /u/:username (and alias /user/:username)
  const userMatch = normalizedPath.match(/^\/(?:u|user)\/([^/]+)$/);
  if (userMatch) {
    const username = safeDecode(userMatch[1]).trim();
    if (username) {
      const canonical = buildRoutePath('profile', null, username);
      return {
        route: { page: 'profile', pasteId: null, username, fileId: null, shortCode: null },
        shouldNormalize: pathname !== canonical,
      };
    }
  }

  // Static page routes
  const matchedPage = PATH_TO_PAGE[normalizedPath.toLowerCase()];
  if (matchedPage) {
    const canonical = buildRoutePath(matchedPage);
    return {
      route: { page: matchedPage, pasteId: null, username: null, fileId: null, shortCode: null },
      shouldNormalize: pathname !== canonical,
    };
  }

  // Fallback to home for unknown paths
  return {
    route: { page: 'home', pasteId: null, username: null, fileId: null, shortCode: null },
    shouldNormalize: normalizedPath !== '/',
  };
}

export function writeRouteUrl(
  page: PageView,
  pasteId: string | null,
  username: string | null,
  replace = false,
  fileId: string | null = null,
  shortCode: string | null = null
) {
  const targetPath = buildRoutePath(page, pasteId, username, fileId, shortCode);
  const currentPath = window.location.pathname;
  const currentSearch = window.location.search;
  const currentHash = window.location.hash;

  // Preserve any unrelated query params? Clear legacy routing params only.
  const params = new URLSearchParams(currentSearch);
  params.delete('id');
  params.delete('user');
  params.delete('page');
  const nextSearch = params.toString() ? `?${params.toString()}` : '';
  const targetUrl = `${targetPath}${nextSearch}${currentHash}`;
  const currentUrl = `${currentPath}${currentSearch}${currentHash}`;

  if (targetUrl !== currentUrl) {
    if (replace) {
      window.history.replaceState({}, '', targetUrl);
    } else {
      window.history.pushState({}, '', targetUrl);
    }
  }
}
