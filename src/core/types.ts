export type Level = 'error' | 'warning' | 'notice' | 'debug';

export interface LogLine {
  /** 1-based line number in the text the user supplied */
  n: number;
  /** original text (may contain ANSI / timestamp) */
  raw: string;
  /** display text: like raw but without gh prefix/timestamp (ANSI codes kept for colouring) */
  disp: string;
  /** cleaned text: no ANSI, timestamp, BOM, job/step prefix, ##[error] marker */
  text: string;
  /** GitHub workflow command level (from ##[error] etc.) */
  level?: Level;
  /** true if this line is the echoed command/env block of a `##[group]Run ...` step (not program output) */
  echo?: boolean;
  /** job name when the log came from `gh run view --log-failed` (multiple jobs) */
  job?: string;
  /** index of the step region this line belongs to (see Region) */
  step?: number;
  /** set on a recognised non-GitHub step header (GitLab `$ cmd`, Jenkins `+ cmd`, CircleCI shebang, Azure `##[section]Starting:`) */
  stepTitle?: string;
}

/** CI system whose console format was recognised; undefined for plain tool output. */
export type CiSystem = 'github' | 'gitlab' | 'jenkins' | 'circleci' | 'azure';

export type Category =
  | 'dependency'
  | 'type-error'
  | 'compile'
  | 'test'
  | 'lint'
  | 'format'
  | 'build'
  | 'runtime'
  | 'infra'
  | 'config'
  | 'policy'
  | 'network'
  | 'unknown';

export interface Finding {
  /** parser id, e.g. "tsc" */
  parser: string;
  /** 3 = specific tool error, 2 = tool-level error / lint, 1 = generic wrapper */
  tier: 1 | 2 | 3;
  category: Category;
  title: string;
  /** stable rule code e.g. TS2322, ERESOLVE, E501 */
  code?: string;
  file?: string;
  line?: number;
  col?: number;
  /** index into lines[] of the root-cause line */
  root: number;
  /** inclusive index range of the block worth showing */
  start: number;
  end: number;
  /** the key message, one or two lines */
  message: string;
  /** plain English */
  explain: string;
  fix: string[];
  /** optional shell commands to copy */
  commands?: string[];
  docs?: string;
  /** how many other findings of the same group were collapsed into this one */
  more?: number;
  /** Additional log evidence used by cross-step notes, with inclusive source indices. */
  evidence?: { start: number; end: number; label: string }[];
}

export interface Region {
  start: number;
  end: number;
  title: string;
  job?: string;
}

export interface Analysis {
  lines: LogLine[];
  findings: Finding[];
  primary?: Finding;
  /** other distinct findings (after grouping) excluding primary */
  others: Finding[];
  /** primary + others, in rank order (stable list for the UI to pick from) */
  ranked: Finding[];
  regions: Region[];
  exitCode?: number;
  ms: number;
  lineCount: number;
  ci?: CiSystem;
}

export interface Ctx {
  lines: LogLine[];
  regions: Region[];
}

export type Parser = (ctx: Ctx) => Finding[];
