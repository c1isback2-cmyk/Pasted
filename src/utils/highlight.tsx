import React from 'react';

const JS_KEYWORDS = new Set([
  'async', 'await', 'break', 'case', 'catch', 'class', 'const', 'continue',
  'default', 'delete', 'do', 'else', 'export', 'extends', 'false', 'finally',
  'for', 'from', 'function', 'if', 'import', 'in', 'instanceof', 'let', 'new',
  'null', 'of', 'return', 'static', 'super', 'switch', 'this', 'throw', 'true',
  'try', 'typeof', 'undefined', 'var', 'void', 'while', 'with', 'yield',
]);

const PY_KEYWORDS = new Set([
  'and', 'as', 'assert', 'async', 'await', 'break', 'class', 'continue', 'def',
  'del', 'elif', 'else', 'except', 'False', 'finally', 'for', 'from', 'global',
  'if', 'import', 'in', 'is', 'lambda', 'None', 'nonlocal', 'not', 'or', 'pass',
  'raise', 'return', 'True', 'try', 'while', 'with', 'yield',
]);

const SH_KEYWORDS = new Set([
  'case', 'do', 'done', 'elif', 'else', 'esac', 'export', 'fi', 'for',
  'function', 'if', 'in', 'local', 'return', 'select', 'then', 'until', 'while',
  'echo', 'cd', 'ls', 'grep', 'curl', 'npm', 'node', 'git', 'sudo', 'exit',
]);

const TOKEN_COLORS = {
  comment: 'text-[#6a737d] italic',
  string: 'text-[#9ecbff]',
  keyword: 'text-[#f97583]',
  number: 'text-[#79b8ff]',
  tag: 'text-[#85e89d]',
  attr: 'text-[#b392f0]',
  key: 'text-[#79b8ff]',
  mention: 'text-[#00aaff] hover:underline font-medium cursor-pointer',
} as const;

type HighlightLang = 'js' | 'python' | 'bash' | 'json' | 'html' | 'plain';

export function resolveHighlightLang(mimeType?: string): HighlightLang {
  if (!mimeType) return 'plain';
  const m = mimeType.toLowerCase();
  if (m.includes('javascript') || m.includes('typescript')) return 'js';
  if (m.includes('python')) return 'python';
  if (m.includes('shell') || m.includes('bash')) return 'bash';
  if (m.includes('json')) return 'json';
  if (m.includes('html') || m.includes('xml')) return 'html';
  return 'plain';
}

export function renderTextWithMentions(
  text: string,
  knownUsernames: Map<string, string>,
  onSelectUser: (username: string) => void,
  keyPrefix = 'm'
): React.ReactNode[] {
  const parts: React.ReactNode[] = [];
  const regex = /(^|[\s([{"',;:!?])@([a-zA-Z0-9_-]{3,24})/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let idx = 0;

  while ((match = regex.exec(text)) !== null) {
    const lead = match[1];
    const rawUser = match[2];
    const matchStart = match.index + lead.length;
    const canonical = knownUsernames.get(rawUser.toLowerCase());

    if (matchStart > lastIndex) {
      parts.push(text.slice(lastIndex, matchStart));
    }

    if (canonical) {
      parts.push(
        <button
          key={`${keyPrefix}-${idx++}`}
          type="button"
          onClick={() => onSelectUser(canonical)}
          className={TOKEN_COLORS.mention}
        >
          @{rawUser}
        </button>
      );
    } else {
      parts.push(`@${rawUser}`);
    }
    lastIndex = matchStart + rawUser.length + 1;
  }

  if (lastIndex < text.length) {
    parts.push(text.slice(lastIndex));
  }

  return parts;
}

function getLineRegex(lang: HighlightLang): RegExp {
  switch (lang) {
    case 'js':
      return /(\/\/.*$)|("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`)|(\b\d+(?:\.\d+)?\b)|(\b[A-Za-z_]\w*\b)/g;
    case 'python':
    case 'bash':
      return /(#.*$)|("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')|(\b\d+(?:\.\d+)?\b)|(\b[A-Za-z_]\w*\b)/g;
    case 'json':
      return /("(?:\\.|[^"\\])*"(?=\s*:))|("(?:\\.|[^"\\])*")|(\b(?:true|false|null)\b)|(-?\b\d+(?:\.\d+)?\b)/g;
    case 'html':
      return /(<!--.*?-->)|(<\/?[A-Za-z][\w:-]*|\s*\/?>)|("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')|(\b[A-Za-z_:][\w:.-]*(?=\=))/g;
    default:
      return /$^/g;
  }
}

export function renderHighlightedLine(
  line: string,
  lang: HighlightLang,
  knownUsernames: Map<string, string>,
  onSelectUser: (username: string) => void,
  lineIdx: number
): React.ReactNode {
  if (!line) return '\u00a0';
  if (lang === 'plain') {
    return renderTextWithMentions(line, knownUsernames, onSelectUser, `l${lineIdx}`);
  }

  const regex = getLineRegex(lang);
  const nodes: React.ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let tokenIdx = 0;

  while ((match = regex.exec(line)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(line.slice(lastIndex, match.index));
    }

    const token = match[0];
    let cls: string | null = null;

    if (lang === 'json') {
      if (match[1]) cls = TOKEN_COLORS.key;
      else if (match[2]) cls = TOKEN_COLORS.string;
      else if (match[3]) cls = TOKEN_COLORS.keyword;
      else if (match[4]) cls = TOKEN_COLORS.number;
    } else if (lang === 'html') {
      if (match[1]) cls = TOKEN_COLORS.comment;
      else if (match[2]) cls = TOKEN_COLORS.tag;
      else if (match[3]) cls = TOKEN_COLORS.string;
      else if (match[4]) cls = TOKEN_COLORS.attr;
    } else {
      if (match[1]) cls = TOKEN_COLORS.comment;
      else if (match[2]) cls = TOKEN_COLORS.string;
      else if (match[3]) cls = TOKEN_COLORS.number;
      else if (match[4]) {
        const kwSet =
          lang === 'js' ? JS_KEYWORDS : lang === 'python' ? PY_KEYWORDS : SH_KEYWORDS;
        if (kwSet.has(token)) cls = TOKEN_COLORS.keyword;
      }
    }

    if (cls) {
      nodes.push(
        <span key={`t${lineIdx}-${tokenIdx++}`} className={cls}>
          {token}
        </span>
      );
    } else {
      nodes.push(token);
    }

    lastIndex = match.index + token.length;
  }

  if (lastIndex < line.length) {
    nodes.push(line.slice(lastIndex));
  }

  return nodes;
}
