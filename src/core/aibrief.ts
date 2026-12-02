import type { Analysis, Finding } from './types';

/**
 * "AI-ready brief": a compact, secret-masked prompt that hands RedLight's deterministic finding to the
 * AI assistant or coding agent the user already uses. No model runs here; this only builds text.
 * The point: an assistant given the whole log spends context on noise and can invent line numbers;
 * given this brief it starts from verbatim evidence with real line numbers.
 */

interface SecretRule { kind: string; re: RegExp }

/** Common credential shapes. Conservative: each needs a distinctive prefix or structure. */
const SECRET_RULES: SecretRule[] = [
  { kind: 'private key', re: /-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z0-9 ]*PRIVATE KEY-----|$)/g },
  { kind: 'GitHub token', re: /\b(?:gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{40,})\b/g },
  { kind: 'AWS access key id', re: /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/g },
  { kind: 'Slack token', re: /\bxox[abposr]-[A-Za-z0-9-]{10,}\b/g },
  { kind: 'API key', re: /\b(?:sk-(?:proj-|ant-)?[A-Za-z0-9_-]{20,}|AIza[0-9A-Za-z_-]{35}|npm_[A-Za-z0-9]{36}|glpat-[A-Za-z0-9_-]{20,})\b/g },
  { kind: 'JWT', re: /\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/g },
  { kind: 'bearer token', re: /\b(Bearer|token)[ \t]+([A-Za-z0-9._~+/=-]{20,})/gi },
  { kind: 'URL credentials', re: /\b([a-z][a-z0-9+.-]*:\/\/)([^\s:/@]+):([^\s@/]{3,})@/gi },
  { kind: 'secret assignment', re: /\b([A-Z0-9_]*(?:SECRET|PASSWORD|PASSWD|TOKEN|API_KEY|APIKEY|PRIVATE_KEY)[A-Z0-9_]*)[ \t]*[=:][ \t]*(["']?)([^\s"'*]{8,})\2/g },
];

export interface Redaction { text: string; count: number; kinds: string[] }

/** Mask credential-looking substrings. Already-masked GitHub secrets (`***`) are left alone. */
export function redactSecrets(input: string): Redaction {
  let text = input;
  let count = 0;
  const kinds = new Set<string>();
  for (const { kind, re } of SECRET_RULES) {
    text = text.replace(re, (...m: string[]) => {
      count++;
      kinds.add(kind);
      if (kind === 'bearer token') return `${m[1]} [REDACTED]`;
      if (kind === 'URL credentials') return `${m[1]}[REDACTED]@`;
      if (kind === 'secret assignment') return `${m[1]}=[REDACTED]`;
      return `[REDACTED ${kind}]`;
    });
  }
  return { text, count, kinds: [...kinds] };
}

export interface Brief {
  text: string;
  /** secrets masked in the brief */
  redactions: number;
  redactionKinds: string[];
  /** characters in the full supplied log vs in the brief */
  logChars: number;
  briefChars: number;
  briefLines: number;
}

const clip = (s: string, n: number) => (s.length > n ? s.slice(0, n) + ' …' : s);

export function toAgentBrief(a: Analysis, f: Finding, source?: string): Brief {
  const label = f.tier === 3 ? 'Root cause (specific tool diagnostic)' : f.tier === 2 ? 'Likely cause (tool-level error)' : 'Best lead only (generic wrapper; real error may be elsewhere)';
  const from = Math.max(0, Math.min(f.start, f.root) - 4);
  let to = Math.min(a.lines.length - 1, Math.max(f.end, f.root) + 3);
  if (to - from > 30) to = from + 30;
  const block = a.lines.slice(from, to + 1).map((l) => `${String(l.n).padStart(5)}${l === a.lines[f.root] ? ' >' : '  '} ${clip(l.text, 300)}`);
  const loc = f.file ? `${f.file}${f.line ? ':' + f.line : ''}${f.col ? ':' + f.col : ''}` : '';
  const step = a.regions[0]?.title.split('\n')[0];
  const others = a.ranked.filter((x) => x !== f).slice(0, 3);
  const raw = [
    'I need help fixing a failing CI run. RedLight (a deterministic log parser, no AI) pre-triaged the log below.',
    'Treat the evidence lines as ground truth. Do not invent file names or line numbers that are not shown.',
    'If the evidence is not enough to decide the fix, say which file or extra log lines you need to see.',
    '',
    `## Finding: ${f.title}`,
    `- Confidence: ${label}`,
    `- Tool / parser: ${f.parser}${f.code ? ` (${f.code})` : ''}`,
    loc ? `- Location reported by the tool: ${loc}` : '',
    step ? `- Failing step: ${clip(step, 120)}` : '',
    a.exitCode !== undefined ? `- Exit code: ${a.exitCode}` : '',
    source ? `- Source: ${source}` : '',
    `- Log size: ${a.lineCount} lines; evidence below is lines ${a.lines[from].n}-${a.lines[to].n} (">" marks the key line ${a.lines[f.root].n})`,
    '',
    '## Evidence (verbatim log lines)',
    '```text',
    ...block,
    '```',
    '',
    '## Rule-based notes from RedLight (may be generic)',
    `- Why: ${f.explain}`,
    ...f.fix.map((s) => `- Fix idea: ${s}`),
    ...(f.commands ?? []).map((c) => `- Command: \`${c}\``),
    others.length ? '\n## Other findings in the same log (lower ranked)' : '',
    ...others.map((o) => `- ${o.title} (line ${a.lines[o.root].n}${o.file ? `, ${o.file}${o.line ? ':' + o.line : ''}` : ''})`),
    '',
    '## What I want',
    '1. Confirm or correct the root cause, citing the evidence line numbers.',
    '2. The smallest code or config change that fixes it (a diff if you can).',
    '3. How to verify the fix locally before pushing.',
  ].filter((x) => x !== '').join('\n');
  const r = redactSecrets(raw);
  const logChars = a.lines.reduce((n, l) => n + l.raw.length + 1, 0);
  return { text: r.text, redactions: r.count, redactionKinds: r.kinds, logChars, briefChars: r.text.length, briefLines: r.text.split('\n').length };
}
