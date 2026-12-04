/**
 * Which of a screen's tools stand in its bottom toolbar and which wait under More (⋯). The tools
 * fill the slots in priority order (lowest number first); when they do not all fit, the last slot
 * is More and the rest go in it, in the same order. What cannot be undone (`final`) is never a
 * bare icon under the thumb: it is always in More, last, where it has its words.
 */
export interface FitTool {
  priority: number
  /** Cannot be undone: always in More. */
  final?: boolean
}

export function fitTools<T extends FitTool>(tools: readonly T[], slots: number): { shown: T[]; more: T[] } {
  const byPriority = [...tools].sort((a, b) => a.priority - b.priority)
  const open = byPriority.filter((item) => !item.final)
  const final = byPriority.filter((item) => item.final)
  if (final.length === 0 && open.length <= slots) return { shown: open, more: [] }
  const room = Math.max(slots - 1, 0)
  return { shown: open.slice(0, room), more: [...open.slice(room), ...final] }
}
