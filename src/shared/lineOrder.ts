import type { AddedByOffice } from '@core/orderChanges'

interface Row {
  /** The product's or request's id within its order. */
  id: string
  added?: AddedByOffice
}

/** An order's rows with each product sent instead of another right after it. */
export function withSubstitutes<T extends Row>(rows: readonly T[]): T[] {
  const ids = new Set(rows.map((row) => row.id))
  const follows = (row: T) => row.added?.substitutes !== undefined && ids.has(row.added.substitutes)
  return rows
    .filter((row) => !follows(row))
    .flatMap((row) => [row, ...rows.filter((other) => follows(other) && other.added?.substitutes === row.id)])
}
