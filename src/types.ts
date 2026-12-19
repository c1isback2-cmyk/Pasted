export type UserRank = 'Admin' | 'Manager' | 'Mod' | 'Council' | 'Rich' | 'Elite' | 'VIP' | 'Criminal' | 'Member';

export interface PasteAuthor {
  username: string;
  rank?: UserRank;
}

export interface PasteComment {
  id: string;
  author: string;
  rank?: UserRank;
  createdAt: string;
  text: string;
}

export interface PasteItem {
  id: string;
  title: string;
  content: string;
  commentsCount: number;
  views: number;
  author: string;
  authorRank?: UserRank;
  addedDate: string; // e.g. "Sep 26, 2026"
  createdAt: string; // ISO
  isPinned?: boolean;
  pinColor?: 'orange' | 'blue' | 'purple' | 'gold' | 'red';
  mimeType?: string;
  passwordProtected?: boolean;
  password?: string;
  comments?: PasteComment[];
}

export interface UserProfile {
  id: number;
  username: string;
  rank: UserRank;
  pastesCount: number;
  commentsCount: number;
  joinedDate: string;
  bio?: string;
  avatarUrl?: string;
}

export type PageView =
  | 'home'
  | 'add_paste'
  | 'users'
  | 'upgrade'
  | 'hall_of_autism'
  | 'terms'
  | 'paste_detail'
  | 'profile';

export type LanguageId =
  | 'typescript'
  | 'javascript'
  | 'python'
  | 'json'
  | 'markdown'
  | 'html'
  | 'css'
  | 'sql'
  | 'bash'
  | 'rust'
  | 'go'
  | 'yaml'
  | 'text';

export type ExpirationOption = 'never' | '10m' | '1h' | '1d' | '1w' | 'burn';
export type VisibilityOption = 'public' | 'unlisted' | 'private';
export type ViewMode = 'create' | 'view' | 'explore' | 'favorites';

export interface Paste {
  id: string;
  title: string;
  content: string;
  language: LanguageId;
  createdAt: string;
  expiresAt: string | null;
  expirationOption: ExpirationOption;
  burnAfterReading?: boolean;
  isBurned?: boolean;
  views: number;
  visibility: VisibilityOption;
  isStarred?: boolean;
  author: string;
  isUserCreated?: boolean;
  passwordProtected?: boolean;
  passwordHash?: string;
  lineCount: number;
  charCount: number;
  sizeBytes: number;
  tags: string[];
}

