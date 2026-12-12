import type { OfficeShown, PastOrder } from './index'

/**
 * An order as its location's people are shown it (owner, 2026-12-12): where the business keeps the office's product
 * changes to itself, no line says what the office changed or added and the lines it took out are not listed; where it
 * keeps its day changes, no note says the day moved; where it keeps its answer to a cancel request, the request is not
 * shown. Only what is shown: changing the order still starts from the order as the server has it.
 */
export function asShown(order: PastOrder, shown: OfficeShown | undefined): PastOrder {
  if (!shown) return order
  const { moved, cancelRequest, ...rest } = order
  const bare = <T extends { quantity: number; change?: unknown; added?: unknown }>(lines: readonly T[]): T[] =>
    lines
      .filter((line) => !(line.change && line.quantity === 0))
      .map((line) => {
        const plain = { ...line }
        delete plain.change
        delete plain.added
        return plain
      })
  return {
    ...rest,
    lines: shown.products ? order.lines : bare(order.lines),
    requests: shown.products ? order.requests : bare(order.requests),
    ...(moved && shown.day ? { moved } : {}),
    ...(cancelRequest && (shown.kept || !cancelRequest.keptAt) ? { cancelRequest } : {}),
  }
}
