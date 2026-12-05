/**
 * A phone's bottom toolbar keeps one shape on every screen (owner, 2026-12-04): back, the screen's
 * one lead tool, the raised Actions button in the middle, the bell, the person. Five, never more.
 * The lead stays in its place, greyed while it cannot be used, so nothing moves from one order to
 * the next; every other tool is in the Actions sheet. There they come by priority (lowest number
 * first), and what cannot be undone (`final`) comes last, set apart.
 */
export interface HubTool {
  priority: number
  /** Cannot be undone: last in the sheet, apart, in red. */
  final?: boolean
}

export function hubOrder<T extends HubTool>(tools: readonly T[]): { open: T[]; final: T[] } {
  const byPriority = [...tools].sort((a, b) => a.priority - b.priority)
  return { open: byPriority.filter((tool) => !tool.final), final: byPriority.filter((tool) => tool.final) }
}
