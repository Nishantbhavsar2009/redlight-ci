import { describe, it, expect } from 'vitest';
import { normalize, findRegions, stripAnsi } from '../src/core/normalize';

describe('normalize', () => {
  it('strips BOM, timestamps, ANSI (real and caret form) and ##[error]', () => {
    const raw = '﻿2026-11-30T17:27:40.4295113Z \x1b[31mhello\x1b[0m\n2026-11-30T17:27:41.0000000Z ##[error]Boom ^[[1mbold^[[0m\r\n';
    const l = normalize(raw);
    expect(l).toHaveLength(2);
    expect(l[0].text).toBe('hello');
    expect(l[1].text).toBe('Boom bold');
    expect(l[1].level).toBe('error');
    expect(l[1].n).toBe(2);
  });
  it('detects gh run view --log-failed prefix and captures job', () => {
    const raw = ['lint\tUNKNOWN STEP\t2026-11-02T16:55:21Z a', 'lint\tUNKNOWN STEP\t2026-11-02T16:55:22Z b', 'lint\tUNKNOWN STEP\t2026-11-02T16:55:23Z c'].join('\n');
    const l = normalize(raw);
    expect(l.map((x) => x.text)).toEqual(['a', 'b', 'c']);
    expect(l[0].job).toBe('lint');
  });
  it('flags echoed command blocks and strips BuildKit prefixes', () => {
    const raw = ['##[group]Run npm ci', 'echo ERROR: nope', '##[endgroup]', 'real output', '#12 3.45 npm error code E404'].join('\n');
    const l = normalize(raw);
    expect(l[1].echo).toBe(true);
    expect(l[3].echo).toBeUndefined();
    expect(l[4].text).toBe('npm error code E404');
  });
  it('keeps the last carriage-return segment', () => {
    expect(normalize('10%\r50%\r100% done')[0].text).toBe('100% done');
  });
  it('stripAnsi leaves plain text alone', () => {
    expect(stripAnsi('a [b] c')).toBe('a [b] c');
  });
});

describe('findRegions', () => {
  it('locates the failing step', () => {
    const raw = [
      '##[group]Run actions/checkout@v4', '##[endgroup]', 'ok',
      '##[group]Run npm test', 'npm test', '##[endgroup]', 'boom', '##[error]Process completed with exit code 1.', 'Post job cleanup.',
    ].join('\n');
    const l = normalize(raw);
    const { regions, exitCode } = findRegions(l);
    expect(exitCode).toBe(1);
    expect(regions).toHaveLength(1);
    expect(regions[0].title).toBe('npm test');
    expect(regions[0].start).toBe(3);
    expect(regions[0].end).toBe(7);
  });
  it('returns nothing for logs without GitHub markers', () => {
    expect(findRegions(normalize('just\nsome\noutput')).regions).toEqual([]);
  });
});
