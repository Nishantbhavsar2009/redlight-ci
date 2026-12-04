/** Pattern masking is a review aid, not a guarantee that text contains no secrets. */
interface SecretRule { kind: string; re: RegExp }
const SECRET_RULES: SecretRule[] = [
  { kind: 'private key', re: /-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z0-9 ]*PRIVATE KEY-----|$)/g },
  { kind: 'URL credentials', re: /\b([a-z][a-z0-9+.-]{0,31}:\/\/)([^\s:/@]+):([^\s@/]{3,})@/gi },
  { kind: 'secret assignment', re: /(["']?)\b([A-Z0-9_]{0,64}(?:SECRET|PASSWORD|PASSWD|TOKEN|API_KEY|APIKEY|PRIVATE_KEY)[A-Z0-9_]{0,64})\1[ \t]*([=:])[ \t]*("(?:\\[^\r\n]|[^"\\\r\n])*"|'(?:\\[^\r\n]|[^'\\\r\n])*'|[^\s"',;\]}]+)/gi },
  // curl/wget style basic auth; numeric uid:gid (docker run -u 1000:1000) is left alone
  { kind: 'basic auth', re: /(^|\s)(-u|--user)(=|[ \t]+)(["']?)(?!\d+:\d+(?:[\s"']|$))([^\s:"'@]+):([^\s"']+)\4/g },
  { kind: 'bearer token', re: /\b(Bearer|token)[ \t]+([A-Za-z0-9._~+/=-]{20,})/gi },
  { kind: 'GitHub token', re: /\b(?:gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{40,})\b/g },
  { kind: 'AWS access key id', re: /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/g },
  { kind: 'Slack token', re: /\bxox[abposr]-[A-Za-z0-9-]{10,}\b/g },
  { kind: 'API key', re: /\b(?:sk-(?:proj-|ant-)?[A-Za-z0-9_-]{20,}|AIza[0-9A-Za-z_-]{35}|npm_[A-Za-z0-9]{36}|glpat-[A-Za-z0-9_-]{20,})\b/g },
  { kind: 'JWT', re: /\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/g },
];

export interface Redaction {
  text: string;
  count: number;
  kinds: string[];
  /** Zero-based source line spans. Replacements preserve newlines and therefore source citations. */
  matches: { start: number; end: number; kind: string }[];
}

export function redactSecrets(input: string): Redaction {
  let text = input;
  const matches: Redaction['matches'] = [];
  for (const { kind, re } of SECRET_RULES) {
    let scanned = 0, sourceLine = 0;
    text = text.replace(re, (match: string, ...args: (string | number)[]) => {
      const groups = args.slice(0, -2) as string[];
      if (kind === 'secret assignment' && /^(?:["']?\*+["']?|\[REDACTED[^\r\n]*)$/.test(groups[3])) return match;
      const offset = args[args.length - 2] as number;
      const source = args[args.length - 1] as string;
      // Callbacks are ordered by offset: scan each source prefix once, even in credential-heavy logs.
      while (scanned < offset) { if (source.charCodeAt(scanned) === 10) sourceLine++; scanned++; }
      const start = sourceLine;
      const newlines = match.split('\n').length - 1;
      scanned = offset + match.length; sourceLine += newlines;
      matches.push({ start, end: start + newlines, kind });
      if (kind === 'bearer token') return `${groups[0]} [REDACTED]`;
      if (kind === 'URL credentials') return `${groups[0]}[REDACTED]@`;
      if (kind === 'basic auth') return `${groups[0]}${groups[1]}${groups[2]}${groups[3]}${groups[4]}:[REDACTED]${groups[3]}`;
      if (kind === 'secret assignment') return `${groups[0]}${groups[1]}${groups[0]}${groups[2]}[REDACTED]`;
      return Array(newlines + 1).fill(`[REDACTED ${kind}]`).join('\n');
    });
  }
  return { text, count: matches.length, kinds: [...new Set(matches.map((m) => m.kind))], matches };
}
