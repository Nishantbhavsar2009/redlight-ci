import { describe, it, expect } from 'vitest';
import { parseGithubUrl } from '../src/github';

describe('parseGithubUrl', () => {
  it('run url', () => expect(parseGithubUrl('https://github.com/vuejs/core/actions/runs/46138610387')).toEqual({ owner: 'vuejs', repo: 'core', runId: 46138610387, jobId: undefined }));
  it('job url', () => expect(parseGithubUrl('https://github.com/psf/requests/actions/runs/41486150842/job/125416920315')).toMatchObject({ runId: 41486150842, jobId: 125416920315 }));
  it('attempt url', () => expect(parseGithubUrl('github.com/a/b/actions/runs/5/attempts/2')).toMatchObject({ runId: 5 }));
  it('check run url', () => expect(parseGithubUrl('https://github.com/a/b/runs/987')).toMatchObject({ jobId: 987 }));
  it('pr checks url', () => expect(parseGithubUrl('https://github.com/a/b/pull/12/checks?check_run_id=345')).toMatchObject({ jobId: 345 }));
  it('rejects other hosts, junk and raw logs', () => {
    expect(parseGithubUrl('https://evil.com/a/b/actions/runs/1')).toBeNull();
    expect(parseGithubUrl('https://github.com.evil.com/a/b/actions/runs/1')).toBeNull();
    expect(parseGithubUrl('error TS2322: nope')).toBeNull();
    expect(parseGithubUrl('https://github.com/a/b')).toBeNull();
    expect(parseGithubUrl('')).toBeNull();
  });
});
