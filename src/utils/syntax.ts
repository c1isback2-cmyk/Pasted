import { LanguageId } from '../types';

export interface LanguageInfo {
  id: LanguageId;
  name: string;
  extension: string;
  mime: string;
  sampleCode: string;
}

export const SUPPORTED_LANGUAGES: LanguageInfo[] = [
  {
    id: 'typescript',
    name: 'TypeScript',
    extension: '.ts',
    mime: 'text/typescript',
    sampleCode: `interface User {\n  id: string;\n  name: string;\n  role: 'admin' | 'member';\n}\n\nexport function formatUser(user: User): string {\n  return \`[\${user.role.toUpperCase()}] \${user.name}\`;\n}`,
  },
  {
    id: 'javascript',
    name: 'JavaScript',
    extension: '.js',
    mime: 'text/javascript',
    sampleCode: `async function fetchData(url) {\n  const response = await fetch(url);\n  if (!response.ok) throw new Error('Network error');\n  return response.json();\n}`,
  },
  {
    id: 'python',
    name: 'Python',
    extension: '.py',
    mime: 'text/x-python',
    sampleCode: `def fibonacci(n: int) -> list[int]:\n    \"\"\"Return first n Fibonacci numbers.\"\"\"\n    sequence = [0, 1]\n    while len(sequence) < n:\n        sequence.append(sequence[-1] + sequence[-2])\n    return sequence[:n]`,
  },
  {
    id: 'json',
    name: 'JSON',
    extension: '.json',
    mime: 'application/json',
    sampleCode: `{\n  \"name\": \"bin0-paste\",\n  \"version\": \"1.0.0\",\n  \"private\": true,\n  \"features\": [\"search\", \"monochrome\", \"mobile\"]\n}`,
  },
  {
    id: 'markdown',
    name: 'Markdown',
    extension: '.md',
    mime: 'text/markdown',
    sampleCode: `# Architecture Notes\n\n- Zero dependency tokenizer\n- High contrast monochrome UI\n- Mobile thumb-friendly controls\n\n> Paste snippets effortlessly.`,
  },
  {
    id: 'sql',
    name: 'SQL',
    extension: '.sql',
    mime: 'text/x-sql',
    sampleCode: `SELECT \n    u.id,\n    u.username,\n    COUNT(p.id) AS paste_count\nFROM users u\nLEFT JOIN pastes p ON p.author_id = u.id\nWHERE u.is_active = TRUE\nGROUP BY u.id, u.username\nORDER BY paste_count DESC\nLIMIT 25;`,
  },
  {
    id: 'bash',
    name: 'Shell / Bash',
    extension: '.sh',
    mime: 'text/x-shellscript',
    sampleCode: `#!/usr/bin/env bash\nset -euo pipefail\n\necho \"Deploying application to production...\"\ndocker compose down\ndocker compose pull\ndocker compose up -d --remove-orphans\n\necho \"Deployment complete!\"`,
  },
  {
    id: 'rust',
    name: 'Rust',
    extension: '.rs',
    mime: 'text/rust',
    sampleCode: `fn main() {\n    let numbers = vec![1, 2, 3, 4, 5];\n    let sum: i32 = numbers.iter().sum();\n    println!(\"Sum total is: {}\", sum);\n}`,
  },
  {
    id: 'go',
    name: 'Go',
    extension: '.go',
    mime: 'text/x-go',
    sampleCode: `package main\n\nimport (\n\t\"fmt\"\n\t\"net/http\"\n)\n\nfunc handler(w http.ResponseWriter, r *http.Request) {\n\tfmt.Fprintf(w, \"Hello from Bin0!\")\n}\n\nfunc main() {\n\thttp.HandleFunc(\"/\", handler)\n\thttp.ListenAndServe(\":8080\", nil)\n}`,
  },
  {
    id: 'html',
    name: 'HTML',
    extension: '.html',
    mime: 'text/html',
    sampleCode: `<!DOCTYPE html>\n<html lang=\"en\">\n<head>\n  <meta charset=\"UTF-8\">\n  <title>Snippet</title>\n</head>\n<body>\n  <main class=\"container\">\n    <h1>Clean Code</h1>\n  </main>\n</body>\n</html>`,
  },
  {
    id: 'css',
    name: 'CSS',
    extension: '.css',
    mime: 'text/css',
    sampleCode: `:root {\n  --bg-primary: #09090b;\n  --text-primary: #f4f4f5;\n}\n\n.code-block {\n  font-family: 'JetBrains Mono', monospace;\n  line-height: 1.6;\n}`,
  },
  {
    id: 'yaml',
    name: 'YAML',
    extension: '.yaml',
    mime: 'text/yaml',
    sampleCode: `version: '3.8'\nservices:\n  app:\n    image: node:20-alpine\n    ports:\n      - "3000:3000"\n    environment:\n      NODE_ENV: production`,
  },
  {
    id: 'text',
    name: 'Plain Text',
    extension: '.txt',
    mime: 'text/plain',
    sampleCode: `Welcome to Bin0.\nA clean, minimal, monochrome pastebin tool built for rapid sharing and search.`,
  },
];

export function getLanguageInfo(id: LanguageId): LanguageInfo {
  return SUPPORTED_LANGUAGES.find((lang) => lang.id === id) || SUPPORTED_LANGUAGES[0];
}

/**
 * Detect language based on simple pattern heuristics
 */
export function detectLanguage(text: string): LanguageId {
  const trimmed = text.trim();
  if (!trimmed) return 'text';

  // JSON check
  if ((trimmed.startsWith('{') && trimmed.endsWith('}')) || (trimmed.startsWith('[') && trimmed.endsWith(']'))) {
    try {
      JSON.parse(trimmed);
      return 'json';
    } catch {
      // not strict JSON, continue
    }
  }

  // Shell script
  if (trimmed.startsWith('#!/') || trimmed.includes('set -euo pipefail') || trimmed.includes('npm install') || trimmed.includes('docker run')) {
    return 'bash';
  }

  // HTML / XML
  if (trimmed.startsWith('<!DOCTYPE html>') || /<html[\s>]|<div[\s>]|<script[\s>]/i.test(trimmed)) {
    return 'html';
  }

  // SQL
  if (/\b(SELECT|INSERT INTO|CREATE TABLE|ALTER TABLE|DROP TABLE|UPDATE .+ SET)\b/i.test(trimmed)) {
    return 'sql';
  }

  // Rust
  if (/\bfn main\(\)|pub struct |impl |let mut |println!/i.test(trimmed)) {
    return 'rust';
  }

  // Go
  if (/package main|func main\(\)|import \(|fmt\.Print/.test(trimmed)) {
    return 'go';
  }

  // Python
  if (/def \w+\(.*\):|import (os|sys|math|typing)|class \w+\(.*\):|if __name__ == ['"]__main__['"]/.test(trimmed)) {
    return 'python';
  }

  // TypeScript / JavaScript
  if (/import\s+.*\s+from\s+['"].*['"]|export\s+(default\s+)?(function|const|class|interface|type)|const\s+\w+\s*:\s*\w+/.test(trimmed)) {
    if (/\b(interface|type\s+\w+\s*=|as\s+const|<[A-Z]\w*>)\b/.test(trimmed)) {
      return 'typescript';
    }
    return 'javascript';
  }

  // YAML
  if (/^version:\s*['"]?[\d.]+['"]?|^\w+:\s*\n\s+\w+:/m.test(trimmed)) {
    return 'yaml';
  }

  // Markdown
  if (/^#{1,6}\s+|^\s*[-*]\s+\[[ x]\]|^\s*>\s+/m.test(trimmed)) {
    return 'markdown';
  }

  return 'text';
}

export interface CodeToken {
  type: 'keyword' | 'string' | 'comment' | 'number' | 'type' | 'function' | 'operator' | 'punctuation' | 'text';
  value: string;
}

/**
 * Tokenizes a single line for high-contrast monochrome code presentation
 */
export function tokenizeLine(line: string, language: LanguageId): CodeToken[] {
  if (!line) {
    return [{ type: 'text', value: '' }];
  }

  if (language === 'text') {
    return [{ type: 'text', value: line }];
  }

  const tokens: CodeToken[] = [];
  let i = 0;
  const len = line.length;

  const KEYWORDS: Record<string, boolean> = {
    // JS/TS
    async: true, await: true, break: true, case: true, catch: true, class: true,
    const: true, continue: true, default: true, do: true, else: true, export: true,
    extends: true, finally: true, for: true, function: true, if: true, import: true,
    in: true, instanceof: true, let: true, new: true, return: true, super: true,
    switch: true, this: true, throw: true, try: true, typeof: true, var: true,
    void: true, while: true, with: true, yield: true, interface: true, type: true,
    enum: true, implements: true, private: true, protected: true, public: true,
    // Python
    def: true, elif: true, except: true, from: true, global: true, is: true,
    lambda: true, nonlocal: true, not: true, or: true, and: true, pass: true,
    raise: true, as: true, True: true, False: true, None: true,
    // SQL
    SELECT: true, FROM: true, WHERE: true, INSERT: true, UPDATE: true, DELETE: true,
    JOIN: true, LEFT: true, RIGHT: true, INNER: true, OUTER: true, GROUP: true,
    BY: true, ORDER: true, LIMIT: true, AND: true, OR: true, NOT: true, AS: true,
    TABLE: true, CREATE: true, DROP: true, ALTER: true, INTO: true, VALUES: true,
    // Rust & Go
    fn: true, struct: true, mut: true, impl: true, pub: true, use: true, match: true,
    package: true, func: true, nil: true, defer: true, go: true, chan: true, select: true,
  };

  while (i < len) {
    // Comments
    if (
      (line[i] === '/' && line[i + 1] === '/') ||
      (line[i] === '#' && language !== 'markdown') ||
      (line[i] === '-' && line[i + 1] === '-' && language === 'sql')
    ) {
      tokens.push({ type: 'comment', value: line.slice(i) });
      break;
    }

    // Strings (double quote, single quote, backtick)
    if (line[i] === '"' || line[i] === "'" || line[i] === '`') {
      const quote = line[i];
      let str = quote;
      i++;
      while (i < len && line[i] !== quote) {
        if (line[i] === '\\' && i + 1 < len) {
          str += line[i] + line[i + 1];
          i += 2;
        } else {
          str += line[i];
          i++;
        }
      }
      if (i < len) {
        str += line[i];
        i++;
      }
      tokens.push({ type: 'string', value: str });
      continue;
    }

    // Numbers
    if (/\d/.test(line[i])) {
      let num = '';
      while (i < len && /[\d.xXa-fA-F_]/.test(line[i])) {
        num += line[i];
        i++;
      }
      tokens.push({ type: 'number', value: num });
      continue;
    }

    // Words / Identifiers / Keywords
    if (/[a-zA-Z_$]/.test(line[i])) {
      let word = '';
      while (i < len && /[a-zA-Z0-9_$]/.test(line[i])) {
        word += line[i];
        i++;
      }

      if (KEYWORDS[word] || (language === 'sql' && KEYWORDS[word.toUpperCase()])) {
        tokens.push({ type: 'keyword', value: word });
      } else if (/^[A-Z][a-zA-Z0-9]*$/.test(word)) {
        // Likely Type or Class Name
        tokens.push({ type: 'type', value: word });
      } else if (i < len && line[i] === '(') {
        // Function call/definition
        tokens.push({ type: 'function', value: word });
      } else {
        tokens.push({ type: 'text', value: word });
      }
      continue;
    }

    // Punctuation and Operators
    const char = line[i];
    if (/[{}()[\]]/.test(char)) {
      tokens.push({ type: 'punctuation', value: char });
      i++;
    } else if (/[=+\-*/%&|^!<>?:;,]/.test(char)) {
      tokens.push({ type: 'operator', value: char });
      i++;
    } else {
      tokens.push({ type: 'text', value: char });
      i++;
    }
  }

  return tokens;
}
