/** Scroll behaviour that honours the user's reduced-motion preference (CSS media queries do not cover JS scrolls). */
export function scrollBehavior(matchMedia: ((q: string) => { matches: boolean }) | undefined = globalThis.matchMedia?.bind(globalThis)): ScrollBehavior {
  return matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
}
