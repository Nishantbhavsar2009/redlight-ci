import { describe, expect, it } from 'vitest';
import { scrollBehavior } from '../src/ui/motion';

describe('scrollBehavior (reduced motion)', () => {
  it('uses an instant scroll when the user prefers reduced motion', () => {
    expect(scrollBehavior((q) => ({ matches: q === '(prefers-reduced-motion: reduce)' }))).toBe('auto');
  });
  it('keeps smooth scrolling otherwise', () => {
    expect(scrollBehavior(() => ({ matches: false }))).toBe('smooth');
  });
  it('falls back to smooth when matchMedia is unavailable', () => {
    expect(scrollBehavior(undefined)).toBe('smooth');
  });
});
