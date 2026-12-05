/**
 * Which of a screen's tools stand in its bottom toolbar and which wait under More (⋯). The tools
 * fill the slots in priority order (lowest number first); when they do not all fit, the last slot
 * is More and the rest go in it, in the same order. What cannot be undone (`final`) goes in More,
 * last, where it has its words. More holds two or more: a single tool left for it stands in the bar
 * as itself instead (owner, 2026-12-04), its own sheet asking before anything is done.
 */
export interface FitTool {
  priority: number
  /** Cannot be undone: in More, unless it would be alone there. */
  final?: boolean
}

export function fitTools<T extends FitTool>(tools: readonly T[], slots: number): { shown: T[]; more: T[] } {
  const byPriority = [...tools].sort((a, b) => a.priority - b.priority)
  const open = byPriority.filter((item) => !item.final)
  const final = byPriority.filter((item) => item.final)
  if (final.length === 0 && open.length <= slots) return { shown: open, more: [] }
  const room = Math.max(slots - 1, 0)
  const more = [...open.slice(room), ...final]
  if (more.length === 1) return { shown: [...open.slice(0, room), ...more], more: [] }
  return { shown: open.slice(0, room), more }
}
