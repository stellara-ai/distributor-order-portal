/**
 * The classes of the parts of a `PillTrack` (owner, 2026-12-06): the chosen one white on the main
 * color's pill, semibold; the others muted, medium, darkening under a pointer. Colors ease over 200ms.
 */
export const pillSegment =
  'pressable relative flex min-h-11 items-center justify-center rounded-lg px-1.5 text-[0.9375rem] sm:px-3 text-center leading-tight transition-colors duration-200 motion-reduce:transition-none'
export const pillActive = 'font-semibold text-on-brand'
export const pillIdle = 'font-medium text-muted hover:text-ink'
