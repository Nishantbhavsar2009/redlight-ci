/** GitHub Actions URL parsing + (optional) API access. The only host we talk to is api.github.com. */

export interface RunRef { owner: string; repo: string; runId?: number; jobId?: number; attempt?: number }

const NAME = '[A-Za-z0-9_.-]+';

export function parseGithubUrl(input: string): RunRef | null {
  const s = input.trim();
  if (!s || /\s/.test(s) || s.length > 400) return null;
  let u: URL;
  try { u = new URL(/^https?:\/\//i.test(s) ? s : 'https://' + s); } catch { return null; }
  if (u.hostname !== 'github.com' && u.hostname !== 'www.github.com') return null;
  const path = u.pathname;
  let m = new RegExp(`^/(${NAME})/(${NAME})/actions/runs/(\\d+)(?:/attempts/(\\d+))?(?:/job/(\\d+))?/?$`).exec(path);
  if (m) return { owner: m[1], repo: m[2], runId: Number(m[3]), jobId: m[5] ? Number(m[5]) : undefined, ...(m[4] ? { attempt: Number(m[4]) } : {}) };
  m = new RegExp(`^/(${NAME})/(${NAME})/runs/(\\d+)/?$`).exec(path); // check-run URL == job id
  if (m) return { owner: m[1], repo: m[2], jobId: Number(m[3]) };
  m = new RegExp(`^/(${NAME})/(${NAME})/pull/\\d+/checks$`).exec(path);
  const cr = u.searchParams.get('check_run_id');
  if (m && cr && /^\d+$/.test(cr)) return { owner: m[1], repo: m[2], jobId: Number(cr) };
  return null;
}

export interface Step { name: string; conclusion: string | null; number: number }
export interface Job { id: number; name: string; conclusion: string | null; html_url: string; steps: Step[]; started_at?: string; completed_at?: string }
export interface RunInfo { name: string; display_title: string; conclusion: string | null; head_branch: string; html_url: string; event: string; run_attempt: number; created_at: string }
export interface Annotation { path: string; start_line: number; end_line: number; message: string; title: string; annotation_level: string }

export class GhError extends Error {
  constructor(public kind: 'not-found' | 'rate-limit' | 'auth' | 'network' | 'forbidden' | 'other', msg: string) { super(msg); }
}

const API = 'https://api.github.com';

async function gh(path: string, token?: string, accept = 'application/vnd.github+json'): Promise<Response> {
  const headers: Record<string, string> = { Accept: accept, 'X-GitHub-Api-Version': '2022-11-28' };
  if (token) headers.Authorization = `Bearer ${token}`;
  let res: Response;
  try {
    res = await fetch(API + path, { headers });
  } catch {
    throw new GhError('network', 'Could not reach api.github.com (offline, blocked, or CORS).');
  }
  if (res.ok) return res;
  if (res.status === 404) throw new GhError('not-found', 'Not found. The repository may be private, or the run/job does not exist.');
  if (res.status === 401) throw new GhError('auth', 'GitHub rejected the token (401).');
  if (res.status === 403 || res.status === 429) {
    const rem = res.headers.get('x-ratelimit-remaining');
    if (rem === '0') throw new GhError('rate-limit', 'GitHub API rate limit reached (60 requests/hour without a token). Try again later or paste a log instead.');
    throw new GhError('forbidden', token ? 'GitHub denied access (403). The token may lack "Actions: read" on this repository.' : 'GitHub requires authentication for this request (403).');
  }
  throw new GhError('other', `GitHub API error ${res.status}.`);
}

const MAX_PAGES = 5;

async function pages<T>(path: string, key: string, token?: string): Promise<{ items: T[]; truncated: boolean }> {
  const out: T[] = [];
  for (let page = 1; page <= MAX_PAGES; page++) {
    const body = (await (await gh(`${path}${path.includes('?') ? '&' : '?'}per_page=100&page=${page}`, token)).json()) as Record<string, T[]> | T[];
    const items = (Array.isArray(body) ? body : body[key]) ?? [];
    out.push(...items);
    if (items.length < 100) return { items: out, truncated: false };
  }
  return { items: out, truncated: true }; // stopped at the request budget; more may exist
}

export async function fetchRun(ref: RunRef, token?: string): Promise<{ run?: RunInfo; jobs: Job[]; truncated: boolean }> {
  const base = `/repos/${ref.owner}/${ref.repo}`;
  if (ref.runId) {
    const runPath = ref.attempt ? `${base}/actions/runs/${ref.runId}/attempts/${ref.attempt}` : `${base}/actions/runs/${ref.runId}`;
    const run = (await (await gh(runPath, token)).json()) as RunInfo;
    // an explicit attempt lists that attempt's jobs; otherwise only the latest attempt
    const jobs = await pages<Job>(ref.attempt ? `${runPath}/jobs` : `${runPath}/jobs?filter=latest`, 'jobs', token);
    return { run, jobs: jobs.items, truncated: jobs.truncated };
  }
  const job = (await (await gh(`${base}/actions/jobs/${ref.jobId}`, token)).json()) as Job;
  return { jobs: [job], truncated: false };
}

export async function fetchAnnotations(ref: RunRef, jobId: number, token?: string): Promise<{ items: Annotation[]; error?: string; truncated?: boolean }> {
  try {
    return await pages<Annotation>(`/repos/${ref.owner}/${ref.repo}/check-runs/${jobId}/annotations`, '', token);
  } catch (e) {
    return { items: [], error: e instanceof Error ? e.message : String(e) };
  }
}

/** Needs a token: GitHub does not serve job logs to anonymous callers, even for public repos. */
export async function fetchJobLog(ref: RunRef, jobId: number, token: string): Promise<string> {
  const res = await gh(`/repos/${ref.owner}/${ref.repo}/actions/jobs/${jobId}/logs`, token, '*/*');
  return await res.text();
}
