import React from 'react';
import { renderTextWithMentions } from './highlight';

function isSafeMarkdownUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return true;
  if (trimmed.startsWith('#')) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

const INLINE_RE =
  /(`[^`\n]+`)|(\[([^\]]+)\]\(([^)\s]+)\))|(\*\*([^*]+)\*\*)|(__([^_]+)__)|(~~([^~]+)~~)|(\*([^*\n]+)\*)|(_([^_\n]+)_)/g;

export function renderInlineMarkdown(
  text: string,
  knownUsernames: Map<string, string>,
  onSelectUser: (username: string) => void,
  keyPrefix: string
): React.ReactNode[] {
  const out: React.ReactNode[] = [];
  let lastIndex = 0;
  let tokenIdx = 0;
  INLINE_RE.lastIndex = 0;

  let match: RegExpExecArray | null;
  while ((match = INLINE_RE.exec(text)) !== null) {
    if (match.index > lastIndex) {
      const plain = text.slice(lastIndex, match.index);
      out.push(
        <React.Fragment key={`${keyPrefix}-p-${tokenIdx++}`}>
          {renderTextWithMentions(plain, knownUsernames, onSelectUser, `${keyPrefix}-m-${tokenIdx}`)}
        </React.Fragment>
      );
    }

    if (match[1]) {
      // Inline code
      out.push(
        <code
          key={`${keyPrefix}-c-${tokenIdx++}`}
          className="rounded bg-[#1a1a1a] border border-[#2b2b2b] px-1 py-0.5 font-mono text-[0.92em] text-[#e5e7eb]"
        >
          {match[1].slice(1, -1)}
        </code>
      );
    } else if (match[2]) {
      // Link [label](url)
      const label = match[3];
      const url = match[4];
      if (isSafeMarkdownUrl(url)) {
        const isExternal = /^https?:\/\//i.test(url);
        out.push(
          <a
            key={`${keyPrefix}-a-${tokenIdx++}`}
            href={url}
            target={isExternal ? '_blank' : undefined}
            rel={isExternal ? 'noopener noreferrer' : undefined}
            className="text-[#00aaff] hover:underline break-all"
          >
            {label}
          </a>
        );
      } else {
        out.push(
          <React.Fragment key={`${keyPrefix}-bad-${tokenIdx++}`}>{match[0]}</React.Fragment>
        );
      }
    } else if (match[5] || match[7]) {
      // Bold
      const inner = match[6] ?? match[8];
      out.push(
        <strong key={`${keyPrefix}-b-${tokenIdx++}`} className="font-semibold text-white">
          {renderTextWithMentions(inner, knownUsernames, onSelectUser, `${keyPrefix}-bm-${tokenIdx}`)}
        </strong>
      );
    } else if (match[9]) {
      // Strikethrough
      out.push(
        <del key={`${keyPrefix}-s-${tokenIdx++}`} className="text-[#888888] line-through">
          {renderTextWithMentions(match[10], knownUsernames, onSelectUser, `${keyPrefix}-sm-${tokenIdx}`)}
        </del>
      );
    } else if (match[11] || match[13]) {
      // Italic
      const inner = match[12] ?? match[14];
      out.push(
        <em key={`${keyPrefix}-i-${tokenIdx++}`} className="italic text-[#e5e5e5]">
          {renderTextWithMentions(inner, knownUsernames, onSelectUser, `${keyPrefix}-im-${tokenIdx}`)}
        </em>
      );
    }

    lastIndex = INLINE_RE.lastIndex;
  }

  if (lastIndex < text.length) {
    out.push(
      <React.Fragment key={`${keyPrefix}-tail`}>
        {renderTextWithMentions(
          text.slice(lastIndex),
          knownUsernames,
          onSelectUser,
          `${keyPrefix}-mt`
        )}
      </React.Fragment>
    );
  }

  return out;
}

export function renderSafeMarkdown(
  source: string,
  knownUsernames: Map<string, string>,
  onSelectUser: (username: string) => void,
  options: { compact?: boolean; keyPrefix?: string } = {}
): React.ReactNode {
  const { compact = false, keyPrefix = 'md' } = options;
  const lines = source.replace(/\r\n/g, '\n').split('\n');
  const blocks: React.ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    // Fenced code block ```
    if (line.trimStart().startsWith('```')) {
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !lines[i].trimStart().startsWith('```')) {
        codeLines.push(lines[i]);
        i += 1;
      }
      if (i < lines.length) i += 1;
      blocks.push(
        <pre
          key={`${keyPrefix}-code-${i}`}
          className={`overflow-x-auto rounded border border-[#222222] bg-[#0c0c0c] font-mono text-[#e5e7eb] ${
            compact ? 'p-2 text-[11px] leading-relaxed' : 'p-3 text-xs leading-relaxed'
          }`}
        >
          <code>{codeLines.join('\n')}</code>
        </pre>
      );
      continue;
    }

    // Blank line
    if (!line.trim()) {
      i += 1;
      continue;
    }

    // Horizontal rule
    if (/^\s*([-*_])\1\1+\s*$/.test(line)) {
      blocks.push(
        <hr key={`${keyPrefix}-hr-${i}`} className="border-t border-[#222222] my-2" />
      );
      i += 1;
      continue;
    }

    // Headings (# .. ###)
    const headingMatch = line.match(/^(#{1,4})\s+(.+)$/);
    if (headingMatch && !compact) {
      const level = headingMatch[1].length;
      const content = renderInlineMarkdown(
        headingMatch[2],
        knownUsernames,
        onSelectUser,
        `${keyPrefix}-h-${i}`
      );
      const cls =
        level === 1
          ? 'text-xl font-bold text-white mt-3 mb-1 border-b border-[#1f1f1f] pb-1.5'
          : level === 2
            ? 'text-lg font-bold text-white mt-3 mb-1'
            : level === 3
              ? 'text-base font-semibold text-white mt-2.5 mb-0.5'
              : 'text-sm font-semibold text-[#e5e5e5] mt-2';
      blocks.push(
        <div key={`${keyPrefix}-h-${i}`} className={cls}>
          {content}
        </div>
      );
      i += 1;
      continue;
    }

    // Blockquote
    if (line.trimStart().startsWith('>')) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trimStart().startsWith('>')) {
        quoteLines.push(lines[i].trimStart().replace(/^>\s?/, ''));
        i += 1;
      }
      blocks.push(
        <blockquote
          key={`${keyPrefix}-q-${i}`}
          className="border-l-2 border-[#333333] pl-3 text-[#aaaaaa] space-y-1"
        >
          {quoteLines.map((ql, idx) => (
            <p key={idx} className="leading-relaxed break-words">
              {renderInlineMarkdown(ql, knownUsernames, onSelectUser, `${keyPrefix}-ql-${i}-${idx}`)}
            </p>
          ))}
        </blockquote>
      );
      continue;
    }

    // Unordered list
    if (/^\s*[-*]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*[-*]\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*[-*]\s+/, ''));
        i += 1;
      }
      blocks.push(
        <ul key={`${keyPrefix}-ul-${i}`} className="list-disc pl-5 space-y-1 text-[#d4d4d8]">
          {items.map((item, idx) => (
            <li key={idx} className="leading-relaxed break-words">
              {renderInlineMarkdown(item, knownUsernames, onSelectUser, `${keyPrefix}-uli-${i}-${idx}`)}
            </li>
          ))}
        </ul>
      );
      continue;
    }

    // Ordered list
    if (/^\s*\d+\.\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*\d+\.\s+/, ''));
        i += 1;
      }
      blocks.push(
        <ol key={`${keyPrefix}-ol-${i}`} className="list-decimal pl-5 space-y-1 text-[#d4d4d8]">
          {items.map((item, idx) => (
            <li key={idx} className="leading-relaxed break-words">
              {renderInlineMarkdown(item, knownUsernames, onSelectUser, `${keyPrefix}-oli-${i}-${idx}`)}
            </li>
          ))}
        </ol>
      );
      continue;
    }

    // Paragraph (gather contiguous plain lines)
    const paraLines: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() &&
      !lines[i].trimStart().startsWith('```') &&
      !lines[i].trimStart().startsWith('>') &&
      !/^\s*[-*]\s+/.test(lines[i]) &&
      !/^\s*\d+\.\s+/.test(lines[i]) &&
      !/^\s*([-*_])\1\1+\s*$/.test(lines[i]) &&
      (compact || !/^#{1,4}\s+/.test(lines[i]))
    ) {
      paraLines.push(lines[i]);
      i += 1;
    }

    blocks.push(
      <p key={`${keyPrefix}-p-${i}`} className="leading-relaxed break-words whitespace-pre-wrap">
        {paraLines.map((pl, idx) => (
          <React.Fragment key={idx}>
            {renderInlineMarkdown(pl, knownUsernames, onSelectUser, `${keyPrefix}-pl-${i}-${idx}`)}
            {idx < paraLines.length - 1 ? '\n' : null}
          </React.Fragment>
        ))}
      </p>
    );
  }

  return (
    <div className={compact ? 'space-y-1.5 text-sm sm:text-xs text-[#bbbbbb]' : 'space-y-3 text-sm text-[#e4e4e7]'}>
      {blocks}
    </div>
  );
}
